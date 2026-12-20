// travel-data Worker 的路由：沖繩照舊、札幌走自己的資料夾（用假的 GitHub 回應測，不連網）
import assert from "node:assert/strict";
import { test } from "node:test";
import worker from "../tools/worker-travel-data/worker.mjs";

const ORIGIN = "https://a4623671.github.io";
const KEY = "k".repeat(40);
const env = { TRAVEL_ORIGIN: ORIGIN, TRAVEL_EDITOR_KEY: KEY, TRAVEL_ADMIN_KEY: "a".repeat(40), GITHUB_DATA_TOKEN: "t", GITHUB_PUBLISH_TOKEN: "p" };
let seen = [];
globalThis.fetch = async (url, opts = {}) => {
  seen.push({ url: String(url), method: opts.method || "GET" });
  if ((opts.method || "GET") === "GET") return Response.json({ sha: "a".repeat(40), content: btoa("[]") });
  return Response.json({ content: { sha: "b".repeat(40) } });
};
const req = (path, init = {}) => worker.fetch(new Request("https://travel-data.example" + path, { ...init, headers: { Origin: ORIGIN, ...(init.headers || {}) } }), env);
const b64 = v => Buffer.from(JSON.stringify(v)).toString("base64");

test("沖繩原本的項目照舊讀 cruise-votes 根目錄", async () => {
  seen = [];
  assert.equal((await req("/read/plan")).status, 200);
  assert.equal(seen[0].url, "https://api.github.com/repos/a4623671/cruise-votes/contents/plan.json");
});

test("札幌讀自己的資料夾", async () => {
  seen = [];
  assert.equal((await req("/read/trip/sapporo-2027/plan")).status, 200);
  assert.equal(seen[0].url, "https://api.github.com/repos/a4623671/cruise-votes/contents/trips/sapporo-2027/plan.json");
  seen = [];
  await req("/read/trip/sapporo-2027/plan-snapshot");
  assert.equal(seen[0].url, "https://api.github.com/repos/a4623671/cruise-votes/contents/trips/sapporo-2027/history/plan-latest.json");
});

test("沒列出的行程、發布頁面不開放", async () => {
  assert.equal((await req("/read/trip/other-trip/plan")).status, 404);
  assert.equal((await req("/read/trip/sapporo-2027/publish-guide")).status, 404);
});

test("札幌寫入帳本（images）要通行碼，寫到自己的資料夾", async () => {
  const body = JSON.stringify({ message: "splitbill", content: b64({ splitbill: {} }) });
  assert.equal((await req("/write/trip/sapporo-2027/images", { method: "PUT", body })).status, 401);
  seen = [];
  const ok = await req("/write/trip/sapporo-2027/images", { method: "PUT", body, headers: { Authorization: "Bearer " + KEY } });
  assert.equal(ok.status, 200);
  assert.equal(seen.at(-1).url, "https://api.github.com/repos/a4623671/cruise-votes/contents/trips/sapporo-2027/images.json");
});

test("札幌的提案檔照樣是陣列、只能新增", async () => {
  const body = JSON.stringify({ message: "p", sha: "a".repeat(40), content: b64([{ id: "x", status: "confirmed" }]) });
  const r = await req("/write/trip/sapporo-2027/proposals", { method: "PUT", body, headers: { Authorization: "Bearer " + KEY } });
  assert.equal(r.status, 200);
});

test("管理設定在札幌也只有管理者能寫", async () => {
  const body = JSON.stringify({ message: "cfg", content: b64({ auto: true }) });
  const r = await req("/write/trip/sapporo-2027/admin-config", { method: "PUT", body, headers: { Authorization: "Bearer " + KEY } });
  assert.equal(r.status, 403);
});
