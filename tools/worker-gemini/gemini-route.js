/* travel-data Worker：拍收據辨識的代理路由（金鑰只放在 Worker 的 secret GEMINI_KEY）
 *
 * 網頁 split.js 會這樣呼叫：
 *   POST {Worker}/gemini
 *   Content-Type: application/json
 *   body：Gemini generateContent 的請求內容（contents、generationConfig）
 *
 * 辨識不需要同步通行碼（2026-12-11 Fan 要求不要擋）。改用三層保護避免額度被刷：
 *   1. 只接受網站 https://a4623671.github.io 送來的請求（看 Origin 標頭）
 *   2. 每個 IP 每分鐘最多 PER_IP_PER_MIN 次（有綁 env.GEMINI_LIMIT 用 Cloudflare 的限流；沒綁就用記憶體粗略計數）
 *   3. 整個 Worker 每分鐘最多 ALL_PER_MIN 次（記憶體計數，每個執行個體各算）
 *   記帳的 /write/* 一樣要通行碼，這個檔案不動它。
 *
 * 回應一律是 JSON，而且一定帶 proxy:true，網頁靠這個判斷代理已經上線：
 *   成功：{ proxy: true, ok: true, model, data: <Gemini 原始回應> }
 *   失敗：{ proxy: true, ok: false, status, message }
 *
 * 整合方式（呼叫寫法和之前一樣，第 4 個參數已經不用，留著也沒關係）：
 *   if (url.pathname === "/gemini") return handleGemini(request, env, corsHeaders);
 */
const MODELS = ["gemini-3.5-flash-lite", "gemini-3.1-flash-lite"];
const SITE = "https://a4623671.github.io";
const MAX_BODY = 4 * 1024 * 1024; // 網頁會先把照片縮到最長邊 1600px，正常 < 1MB
const PER_IP_PER_MIN = 6;
const ALL_PER_MIN = 30;

/* 記憶體計數：同一個執行個體內有效，Worker 重啟就歸零；只是第二道保險 */
const hits = new Map();
function overLimit(name, limit) {
  const now = Date.now(), win = now - 60000;
  const list = (hits.get(name) || []).filter((t) => t > win);
  if (list.length >= limit) { hits.set(name, list); return true; }
  list.push(now);
  hits.set(name, list);
  if (hits.size > 2000) for (const k of hits.keys()) { hits.delete(k); if (hits.size < 1000) break; }
  return false;
}

export async function handleGemini(request, env, corsHeaders) {
  /* CORS：沿用 Worker 原本的標頭；萬一沒有給網站的 Allow-Origin，就只對網站本身補上 */
  const origin = request.headers.get("Origin");
  const cors = Object.assign({}, corsHeaders || {});
  const has = (k) => Object.keys(cors).some((h) => h.toLowerCase() === k);
  if (!has("access-control-allow-origin") && origin === SITE) cors["Access-Control-Allow-Origin"] = SITE;
  if (!has("vary")) cors["Vary"] = "Origin";
  corsHeaders = cors;

  /* 瀏覽器送 JSON 會先發 OPTIONS 預檢，這裡直接回 204，不靠 Worker 其他地方處理 */
  if (request.method === "OPTIONS") {
    return new Response(null, {
      status: 204,
      headers: Object.assign({}, corsHeaders, {
        "Access-Control-Allow-Methods": "POST, OPTIONS",
        "Access-Control-Allow-Headers": "Content-Type, Authorization",
        "Access-Control-Max-Age": "86400",
      }),
    });
  }

  const reply = (obj, status = 200) =>
    new Response(JSON.stringify(Object.assign({ proxy: true }, obj)), {
      status,
      headers: Object.assign({ "Content-Type": "application/json", "Cache-Control": "no-store" }, corsHeaders),
    });

  if (request.method !== "POST") return reply({ ok: false, status: 405, message: "只接受 POST" }, 405);
  if (origin !== SITE) return reply({ ok: false, status: 403, message: "只接受行程網站的請求" }, 403);

  const ip = request.headers.get("CF-Connecting-IP") || "?";
  let ipOver = false;
  if (env.GEMINI_LIMIT && typeof env.GEMINI_LIMIT.limit === "function") {
    try { ipOver = !(await env.GEMINI_LIMIT.limit({ key: "gemini:" + ip })).success; } catch { ipOver = overLimit("ip:" + ip, PER_IP_PER_MIN); }
  } else ipOver = overLimit("ip:" + ip, PER_IP_PER_MIN);
  if (ipOver || overLimit("all", ALL_PER_MIN)) return reply({ ok: false, status: 429, message: "辨識太頻繁，等一分鐘再試" }, 429);
  if (!env.GEMINI_KEY) return reply({ ok: false, status: 503, message: "Worker 還沒設定 GEMINI_KEY" }, 503);

  const len = +(request.headers.get("Content-Length") || 0);
  if (len > MAX_BODY) return reply({ ok: false, status: 413, message: "照片太大" }, 413);
  const text = await request.text();
  if (text.length > MAX_BODY) return reply({ ok: false, status: 413, message: "照片太大" }, 413);
  let body;
  try { body = JSON.parse(text); } catch { return reply({ ok: false, status: 400, message: "格式不對" }, 400); }
  if (!body || !Array.isArray(body.contents)) return reply({ ok: false, status: 400, message: "缺 contents" }, 400);
  /* 只轉送這兩個欄位，其他一律不收 */
  const payload = JSON.stringify({ contents: body.contents, generationConfig: body.generationConfig || {} });

  let last = { status: 502, message: "連不上 Gemini" };
  for (let i = 0; i < MODELS.length; i++) {
    let r;
    try {
      r = await fetch("https://generativelanguage.googleapis.com/v1beta/models/" + MODELS[i] + ":generateContent", {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-goog-api-key": env.GEMINI_KEY },
        body: payload,
      });
    } catch (e) { last = { status: 502, message: "連不上 Gemini" }; continue; }
    if (r.ok) return reply({ ok: true, model: MODELS[i], data: await r.json() });
    last = { status: r.status, message: "Gemini 回應 " + r.status };
    /* 找不到型號、額度用完、Google 暫時出錯 → 換下一個型號；其他錯誤（像金鑰失效）直接回報 */
    if (!(r.status === 404 || r.status === 429 || r.status >= 500)) break;
  }
  /* 不把 Google 的錯誤內文傳回網頁，避免帶出任何金鑰相關訊息 */
  return reply({ ok: false, status: last.status, message: last.message }, 200);
}
