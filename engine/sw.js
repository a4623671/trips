/* 離線用 service worker
 * 頁面與程式：先上網拿最新版，拿不到（或 6 秒沒回應且手上有舊的）就用存下的。
 * 圖片與地圖元件：先用存下的，沒有才上網。
 * 站外圖片（Wikimedia、YouTube 封面）用 CORS 拿，只存確定成功的；拿不到就照原樣給瀏覽器、不存，
 * 以免把伺服器一時的錯誤（例如 429 太多請求）存成「永遠載入失敗」。
 * 存檔失敗（手機空間不足）只是不存，照樣把拿到的檔案給頁面。
 * 共用資料（排程、投票、留言）：先上網拿，拿不到才用上次存下的，回應加 x-okc-cached 標記存下的時間。
 * 天氣、路線、地圖圖磚不經過這裡，由頁面自己逾時並用手機裡存的資料。
 * 首頁「下載整個網站」把清單 offline-manifest.json 裡的檔案存進 PACK（offline-pack.js），
 * PACK 不跟版本號一起清掉；上網拿到新版時，PACK 裡有的檔案也一起換新。
 * 等網路超過 6 秒先給了存下的舊檔時，網路拿到的內容若不一樣，通知那個頁面（okc-stale），
 * site-update.js 收到後重新整理或提示「網站有新版本」。
 * 改了核心檔案清單或策略時，把 CACHE 版本號加一。
 */
const CACHE = "⟪cache.prefix⟫-v30"; // v30：慢網路先給舊檔後，拿到新版會通知頁面換新（site-update.js）
// 舊註記 // v29：行程頁加「我在這裡」、浮動倒數框不蓋卡片；v28：接駁車上車處加編號；v19：頁面和程式上網時一律跟伺服器確認新舊，不吃瀏覽器 10 分鐘快取
const IMG_CACHE = "⟪cache.prefix⟫-img-v2"; // v2：不再存看不出成敗的不透明圖片
const PACK = "⟪cache.prefix⟫-pack-v1"; // 和 offline-pack.js 同名
const DATA = "⟪cache.prefix⟫-data-v1"; // 和 offline-pack.js 同名
const DATA_PREFIX = "⟪data.rawBase⟫";
const IMG_MAX = 160;
const NET_WAIT = 6000;

const CORE = [
  "./",
  "index.html",
  "final.html",
  "final.js",
  "naha.css",
  "itinerary.html",
  "trip-data.js",
  "trip-timing.js",
  "offline-export.js",
⟪block:sw-core-extra⟫  "site-info.js",
  "offline-pack.js",
  "prep.html",
  "img-zoom.js",
  "site-update.js",
];
const VENDOR = [
  "https://unpkg.com/leaflet@1.9.4/dist/leaflet.js",
  "https://unpkg.com/leaflet@1.9.4/dist/leaflet.css",
];
const IMG_HOSTS = ["commons.wikimedia.org", "upload.wikimedia.org", "thumb.wikimedia.org", "i.ytimg.com"];

self.addEventListener("install", event => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    // 一個檔案失敗不影響其他檔案
    await Promise.all(CORE.map(async path => {
      try {
        const res = await fetch(new Request(path, { cache: "reload" }));
        if (res.ok) await cache.put(keyOf(new URL(path, self.registration.scope)), res);
      } catch {}
    }));
    await Promise.all(VENDOR.map(async url => {
      try {
        const res = await fetch(url, { mode: "cors", cache: "reload" });
        if (res.ok) await cache.put(url, res);
      } catch {}
    }));
    await self.skipWaiting();
  })());
});

self.addEventListener("activate", event => {
  event.waitUntil((async () => {
    const keep = new Set([CACHE, IMG_CACHE, PACK, DATA]);
    // 同一個網域（a4623671.github.io）底下還有別趟行程的網站，只清自己這趟的舊快取
    for (const name of await caches.keys()) if (!keep.has(name) && name.startsWith("⟪cache.prefix⟫-")) await caches.delete(name);
    await self.clients.claim();
  })());
});

// 同站檔案不分 ?v= ?t=，都存成同一份
function keyOf(url) {
  const u = new URL(url);
  let path = u.pathname;
  if (path.endsWith("/")) path += "index.html";
  return u.origin + path;
}

function sameOrigin(url) {
  return url.origin === self.location.origin;
}

function isImage(request, url) {
  return request.destination === "image" || /\.(png|jpe?g|webp|gif|svg)$/i.test(url.pathname);
}

self.addEventListener("fetch", event => {
  const request = event.request;
  if (request.method !== "GET") return;
  // 首頁下載整站時自己存檔，不經過這裡
  if (request.headers.has("x-okc-pack")) return;
  const url = new URL(request.url);

  if (sameOrigin(url)) {
    if (!url.pathname.startsWith(new URL(self.registration.scope).pathname)) return;
    if (isImage(request, url)) event.respondWith(staleWhileRevalidate(event, request, keyOf(url)));
    else event.respondWith(networkFirst(event, request, keyOf(url)));
    return;
  }
  if (request.url.startsWith(DATA_PREFIX) && url.pathname.endsWith(".json")) {
    event.respondWith(networkData(request, DATA_PREFIX + url.pathname.split("/main/")[1]));
    return;
  }
  if (url.hostname === "unpkg.com") {
    event.respondWith(cacheFirst(request, CACHE, request.url));
    return;
  }
  if (IMG_HOSTS.includes(url.hostname) && request.destination === "image") {
    event.respondWith(externalImage(event, request));
  }
  // 其他（排程、天氣、路線、地圖圖磚）不攔
});

// 上網拿頁面和程式時跳過瀏覽器自己的 HTTP 快取（GitHub Pages 給 10 分鐘），每次跟伺服器確認；沒變只回 304，很省流量
function fetchFresh(request) {
  const opts = { cache: "no-cache", credentials: "same-origin" };
  if (request.mode === "navigate") {
    return fetch(request.url, opts).then(res => (res.redirected ? fetch(request) : res));
  }
  return fetch(new Request(request, opts));
}

async function networkFirst(event, request, key) {
  const cache = await caches.open(CACHE);
  const network = fetchFresh(request).then(async res => {
    if (res.ok && res.type === "basic") await saveBoth(cache, key, res);
    return res;
  });
  network.catch(() => {});
  event.waitUntil(network.catch(() => {})); // 先給了舊檔時，網路那份照樣存完
  const cached = await matchBoth(cache, key);
  if (!cached) {
    try { return await network; }
    catch { return offlineFallback(request, cache); }
  }
  let timer, timedOut = false;
  const slow = new Promise(resolve => {
    timer = setTimeout(() => { timedOut = true; resolve(cached); }, NET_WAIT);
  });
  let result;
  try {
    result = await Promise.race([network.catch(() => cached), slow]);
  } finally {
    clearTimeout(timer);
  }
  // 網路太慢先給了舊檔：等網路那份到了比一比，不一樣就通知頁面
  if (result === cached && timedOut) {
    const shown = cached.clone();
    event.waitUntil(network.then(async res => {
      if (res.ok && res.type === "basic" && await differs(shown, res)) await tellStale(event, key);
    }).catch(() => {}));
  }
  return result;
}

async function differs(a, b) {
  try {
    const [x, y] = await Promise.all([a.arrayBuffer(), b.arrayBuffer()]);
    if (x.byteLength !== y.byteLength) return true;
    const u = new Uint8Array(x), v = new Uint8Array(y);
    for (let i = 0; i < u.length; i++) if (u[i] !== v[i]) return true;
    return false;
  } catch { return false; }
}

// 通知用到這個檔案的頁面；剛開的頁面可能還沒建好，等一下再試
async function tellStale(event, key) {
  const id = event.resultingClientId || event.clientId;
  if (!id) return;
  for (let i = 0; i < 20; i++) {
    const client = await self.clients.get(id);
    if (client) { client.postMessage({ type: "okc-stale", file: key }); return; }
    await new Promise(resolve => setTimeout(resolve, 500));
  }
}

async function offlineFallback(request, cache) {
  if (request.mode === "navigate") {
    const page = await matchBoth(cache, keyOf(new URL("offline.html", self.registration.scope)));
    if (page) return page;
  }
  return new Response("離線中，這個檔案還沒存到手機。", {
    status: 503,
    headers: { "Content-Type": "text/plain; charset=utf-8" },
  });
}

async function cacheFirst(request, cacheName, key) {
  const cache = await caches.open(cacheName);
  const hit = await matchBoth(cache, key);
  if (hit) return hit;
  let res;
  try { res = await fetch(request); }
  catch { return new Response("", { status: 504 }); }
  if (res.ok || res.type === "opaque") await safePut(cache, key, res.clone());
  return res;
}

// 站外圖片：有確定成功的存檔就用；否則上網用 CORS 拿，成功才存（不透明的檔案看不出是不是錯誤頁）
async function externalImage(event, request) {
  const key = request.url;
  const cache = await caches.open(IMG_CACHE);
  const hit = await matchBoth(cache, key);
  if (hit && hit.type !== "opaque" && hit.ok) return hit;
  try {
    const res = await fetch(key, { mode: "cors", credentials: "omit" });
    if (res.ok) {
      event.waitUntil(safePut(cache, key, res.clone()).then(() => trim(cache)));
      return res;
    }
    if (hit) return hit; // 伺服器一時回錯，先用舊的
    return res;
  } catch {
    // CORS 不通或斷線：有舊的用舊的，沒有就照瀏覽器原本的方式拿，不存
    if (hit) return hit;
    try { return await fetch(request); }
    catch { return new Response("", { status: 504 }); }
  }
}

// 存檔失敗（例如手機空間不足）不影響把檔案給頁面
async function safePut(cache, key, res) {
  try { await cache.put(key, res); return true; } catch { return false; }
}

// 同站圖片：先給存下的，背景再上網更新（換了同名圖片也會跟上）
async function staleWhileRevalidate(event, request, key) {
  const cache = await caches.open(IMG_CACHE);
  const hit = await matchBoth(cache, key);
  const update = fetch(request).then(async res => {
    if (res.ok) { await saveBoth(cache, key, res.clone()); trim(cache); }
    return res;
  });
  if (hit) {
    event.waitUntil(update.catch(() => {}));
    return hit;
  }
  try { return await update; }
  catch { return new Response("", { status: 504 }); }
}

// 先找一般快取，再找首頁下載的整站包
async function matchBoth(cache, key) {
  return (await cache.match(key)) || (await (await caches.open(PACK)).match(key));
}

// 存進一般快取；整站包裡已有這個檔案就一起換新
async function saveBoth(cache, key, res) {
  try {
    const pack = await caches.open(PACK);
    const inPack = await pack.match(key);
    await cache.put(key, res.clone());
    if (inPack) await pack.put(key, res.clone());
  } catch {}
}

// 共用資料：先上網；成功就存一份（記下存的時間），斷線才用存下的那份
async function networkData(request, key) {
  const cache = await caches.open(DATA);
  try {
    const res = await fetch(request);
    if (res.ok) {
      const body = await res.clone().arrayBuffer();
      await safePut(cache, key, new Response(body, {
        headers: { "Content-Type": "application/json; charset=utf-8", "x-okc-saved": String(Date.now()) },
      }));
    }
    return res;
  } catch (error) {
    const hit = await cache.match(key);
    if (!hit) throw error;
    return new Response(await hit.arrayBuffer(), {
      headers: {
        "Content-Type": "application/json; charset=utf-8",
        "Access-Control-Allow-Origin": "*",
        "Access-Control-Expose-Headers": "x-okc-cached",
        "x-okc-cached": hit.headers.get("x-okc-saved") || "0",
      },
    });
  }
}

async function trim(cache) {
  try {
    const keys = await cache.keys();
    for (let i = 0; i < keys.length - IMG_MAX; i++) await cache.delete(keys[i]);
  } catch {}
}
