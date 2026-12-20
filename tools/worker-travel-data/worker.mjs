// travel-data Worker 主程式（2026-12-20 版：加上每趟行程分開存）
// 由 Cloudflare 上 2026-12-20 部署版本整理而來，只改了 routeOf（新增）、route 查找、leaf 三處。
// 舊版備份：project 檔案 trips-engine/worker-backup/travel-data-worker-mjs-part-deployed-20261220.js
import { handleGemini } from "./gemini-route.js";

var routes = new Map([
  ["plan", ["cruise-votes", "plan.json"]],
  ["plan-snapshot", ["cruise-votes", "history/plan-latest.json"]],
  ["geo", ["cruise-votes", "geo.json"]],
  ["votes", ["cruise-votes", "votes.json"]],
  ["comments", ["cruise-votes", "comments.json"]],
  ["images", ["cruise-votes", "images.json"]],
  ["proposals", ["cruise-votes", "proposals.json"]],
  ["shopping", ["cruise-votes", "shopping.json"]],
  ["admin-config", ["cruise-votes", "admin-cfg.json", "admin"]],
  ["publish-guide", ["okinawa-cruise-2026", "guide.html", "admin"]]
]);
// 每趟行程自己的資料夾：trip/<行程>/<項目> → cruise-votes/trips/<行程>/<檔名>（2026-12-20 為札幌加）
// 沖繩原本的項目名稱（plan、images…）照舊對到 cruise-votes 根目錄，不受影響。
var TRIPS = new Set(["sapporo-2027"]);
function routeOf(name) {
  if (routes.has(name)) return routes.get(name);
  const m = /^trip\/([a-z0-9-]+)\/([a-z-]+)$/.exec(name || "");
  if (!m || !TRIPS.has(m[1])) return void 0;
  const base = routes.get(m[2]);
  if (!base || base[0] !== "cruise-votes") return void 0;
  return ["cruise-votes", `trips/${m[1]}/${base[1]}`, base[2]];
}
var maxBytes = 7e5;
var encoder = new TextEncoder();
async function matches(actual, expected) {
  if (typeof expected !== "string" || expected.length < 32) return false;
  const [actualHash, expectedHash] = await Promise.all(
    [actual, expected].map((value) => crypto.subtle.digest("SHA-256", encoder.encode(value)))
  );
  const left = new Uint8Array(actualHash);
  const right = new Uint8Array(expectedHash);
  return left.reduce((difference, byte, index) => difference | byte ^ right[index], 0) === 0;
}
function reply(status, message, headers) {
  return Response.json({ message }, { status, headers });
}
async function readPayload(request) {
  const reader = request.body?.getReader();
  if (!reader) throw new Error("missing body");
  const decoder = new TextDecoder();
  let text = "";
  let length = 0;
  for (; ; ) {
    const { done, value } = await reader.read();
    if (done) break;
    length += value.byteLength;
    if (length > maxBytes) {
      await reader.cancel();
      throw new Error("body too large");
    }
    text += decoder.decode(value, { stream: true });
  }
  return JSON.parse(text + decoder.decode());
}
var worker_default = {
  async fetch(request, env) {
    const requestOrigin = request.headers.get("Origin");
    const path = new URL(request.url).pathname;
    const headers = {
      "Access-Control-Allow-Origin": requestOrigin || env.TRAVEL_ORIGIN,
      "Access-Control-Allow-Methods": "GET, PUT, OPTIONS, POST",
      "Access-Control-Allow-Headers": "Authorization, Content-Type",
      "Cache-Control": "no-store",
      Vary: "Origin"
    };
    const isAuthorized = async function(req) {
      const auth = req.headers.get("Authorization") || "";
      const m = auth.match(/^Bearer (\S{32,128})$/);
      if (!m) return false;
      if (env.TRAVEL_ADMIN_KEY && await matches(m[1], env.TRAVEL_ADMIN_KEY)) return true;
      if (env.TRAVEL_EDITOR_KEY && await matches(m[1], env.TRAVEL_EDITOR_KEY)) return true;
      return false;
    };
    if (path === "/gemini") {
      if (request.method === "OPTIONS") return new Response(null, { status: 204, headers });
      return handleGemini(request, env, headers, isAuthorized);
    }
    const origin = requestOrigin;
    if (!origin || origin !== env.TRAVEL_ORIGIN) return reply(403, "Origin not allowed");
    const reading = path.startsWith("/read/");
    const route = reading ? routeOf(path.slice(6)) : path.startsWith("/write/") && routeOf(path.slice(7));
    if (!route) return reply(404, "Unknown write operation", headers);
    if (request.method === "OPTIONS") return new Response(null, { status: 204, headers });
    const [repository, filename, role] = route;
    const leaf = filename.split("/").pop();
    const githubUrl = `https://api.github.com/repos/a4623671/${repository}/contents/${filename}`;
    const token = repository === "okinawa-cruise-2026" ? env.GITHUB_PUBLISH_TOKEN : env.GITHUB_DATA_TOKEN;
    if (reading) {
      if (request.method !== "GET") return reply(405, "Method not allowed", headers);
      if (!token) return reply(503, "Storage not configured", headers);
      try {
        const upstream = await fetch(githubUrl, {
          headers: {
            Accept: "application/vnd.github+json",
            Authorization: "Bearer " + token,
            "User-Agent": "travel-data-worker"
          },
          redirect: "error"
        });
        if (upstream.status === 404) return reply(404, "File not found", headers);
        if (!upstream.ok) return reply(502, "Storage unavailable", headers);
        const { sha, content } = await upstream.json();
        if (typeof sha !== "string" || typeof content !== "string") {
          return reply(502, "Invalid storage response", headers);
        }
        return Response.json({ sha, content }, { headers });
      } catch {
        return reply(502, "Storage unavailable", headers);
      }
    }
    if (request.method !== "PUT") return reply(405, "Method not allowed", headers);
    const key = request.headers.get("Authorization")?.match(/^Bearer (\S{32,128})$/)?.[1];
    const open = env.OPEN_EDIT === "1";
    if (!key && !(open && role !== "admin")) return reply(401, "Missing sync credential", headers);
    const admin = key ? await matches(key, env.TRAVEL_ADMIN_KEY) : false;
    if (!admin && (role === "admin" || !(open || await matches(key, env.TRAVEL_EDITOR_KEY)))) {
      return reply(403, "Write not authorized", headers);
    }
    if (!token) return reply(503, "Write service not configured", headers);
    let payload, data;
    try {
      payload = await readPayload(request);
      if (!payload || typeof payload.message !== "string" || payload.message.length > 250 || typeof payload.content !== "string" || !/^[A-Za-z0-9+/]+={0,2}$/.test(payload.content) || payload.sha !== void 0 && !/^[a-f0-9]{40}$/.test(payload.sha)) {
        throw new Error("invalid payload");
      }
      if (filename.endsWith(".json")) {
        const raw = Uint8Array.from(atob(payload.content), (char) => char.charCodeAt(0));
        data = JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(raw));
        if (!data || typeof data !== "object" || Array.isArray(data) !== (leaf === "proposals.json")) {
          throw new Error("invalid data");
        }
        if (filename.includes("plan") && (!data.items || typeof data.items !== "object" || Array.isArray(data.items))) {
          throw new Error("missing schedule");
        }
      }
    } catch {
      return reply(400, "Invalid write payload", headers);
    }
    const body = { message: payload.message, content: payload.content };
    if (payload.sha) body.sha = payload.sha;
    const upstreamHeaders = {
      Accept: "application/vnd.github+json",
      Authorization: "Bearer " + token,
      "Content-Type": "application/json",
      "User-Agent": "travel-data-worker"
    };
    try {
      if (leaf === "proposals.json" && !admin) {
        const current = await fetch(githubUrl, { headers: upstreamHeaders, redirect: "error" });
        if (!current.ok && current.status !== 404) return reply(502, "Storage unavailable", headers);
        const snapshot = current.ok ? await current.json() : null;
        const existing = snapshot ? JSON.parse(new TextDecoder().decode(Uint8Array.from(
          atob(snapshot.content.replace(/\s/g, "")),
          (char) => char.charCodeAt(0)
        ))) : [];
        if (snapshot?.sha !== payload.sha) return reply(409, "Proposals changed", headers);
        const submitted = data.at(-1);
        if (!Array.isArray(existing) || data.length !== existing.length + 1 || existing.some((proposal, index) => JSON.stringify(proposal) !== JSON.stringify(data[index])) || submitted?.status !== "confirmed" || typeof submitted.id !== "string" || existing.some((proposal) => proposal.id === submitted.id)) {
          return reply(403, "Editors can only submit new proposals", headers);
        }
      }
      const upstream = await fetch(githubUrl, {
        method: "PUT",
        headers: upstreamHeaders,
        body: JSON.stringify(body),
        redirect: "error"
      });
      if (upstream.status === 409 || upstream.status === 422) {
        return reply(upstream.status, "Write conflict or invalid revision", headers);
      }
      if (!upstream.ok) return reply(502, "Storage rejected the write", headers);
      const { content } = await upstream.json();
      if (!content?.sha) return reply(502, "Storage did not return a revision", headers);
      return Response.json({ content: { sha: content.sha } }, { status: upstream.status, headers });
    } catch {
      return reply(502, "Storage unavailable", headers);
    }
  }
};
export default worker_default;
