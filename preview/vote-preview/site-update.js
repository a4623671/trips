/* 網站有新版時，讓手機換上新版，不用自己把 App 關掉重開再下拉。
 * 用法：每個頁面放 <script src="site-update.js" defer></script>
 *
 * 什麼時候算「有新版」：
 *   1. sw.js 等網路等太久（船上、漫遊網路慢）先拿手機存的舊檔給頁面，網路後來拿到的內容不一樣 → sw.js 通知（okc-stale）
 *   2. 從背景切回來、從上一頁返回、每 5 分鐘、恢復連線時，看 offline-manifest.json 的版本跟剛打開時不一樣，
 *      或伺服器上這一頁比畫面上的新（Last-Modified）
 *   3. 換了新的 sw.js 且確認內容有變
 * 怎麼換：
 *   剛打開（30 秒內還沒點過）或剛從背景切回來 → 直接重新整理（先跟伺服器抓好新版，再重開）
 *   正在用 → 底部出現「網站有新版本　更新」，按了才換，不會在手指底下跳掉
 *   正在打字時一律只提示；20 秒內重新整理過就不再自動重開，以免一直跳
 * 在 final.html 的 iframe 裡時，交給外層頁面處理，整頁一起換新。
 */
(() => {
  if (window.__okcUpdate) return;
  const script = document.currentScript;
  const scope = new URL("./", (script && script.src) || location.href);
  const MANIFEST = scope.href + "offline-manifest.json";
  const KEY = "okc-upd-reload-at";
  const loadedAt = Date.now();
  const sw = "serviceWorker" in navigator ? navigator.serviceWorker : null;

  let parentApi = null;
  try {
    if (window.top !== window && window.top.location.origin === location.origin) parentApi = window.top;
  } catch {}

  // 在 iframe 裡：自己不檢查，訊息和「點過」轉給外層
  if (parentApi) {
    const forward = (fn, ...args) => {
      const api = parentApi.__okcUpdate;
      if (api) { api[fn](...args); return true; }
      return false;
    };
    window.__okcUpdate = { found: r => forward("found", r) || location.reload(), touch() {} };
    ["pointerdown", "keydown"].forEach(t => addEventListener(t, () => forward("touch"), { capture: true, passive: true }));
    if (sw) sw.addEventListener("message", e => { if (e.data && e.data.type === "okc-stale") window.__okcUpdate.found("stale"); });
    return;
  }

  let baseline = null;
  let hiddenAt = document.hidden ? Date.now() : 0;
  let interacted = false;
  let busy = false;
  let toast = null;
  let dismissed = false;
  const hadController = !!(sw && sw.controller);

  const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
  const timeout = ms => (typeof AbortSignal !== "undefined" && AbortSignal.timeout ? AbortSignal.timeout(ms) : undefined);

  function editing(doc) {
    const el = doc.activeElement;
    if (!el) return false;
    if (el.tagName === "IFRAME") {
      try { return editing(el.contentDocument); } catch { return false; }
    }
    return el.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName);
  }

  function recentlyReloaded() {
    try { return Date.now() - Number(sessionStorage.getItem(KEY) || 0) < 20000; } catch { return false; }
  }

  // 有網路時抓最新的整站清單版本（每次部署都會變）；不經過 sw.js、不吃瀏覽器快取
  async function latestVersion() {
    try {
      const res = await fetch(MANIFEST + "?t=" + Date.now(), {
        cache: "no-store", headers: { "x-okc-pack": "1" }, signal: timeout(8000),
      });
      if (!res.ok) return null;
      const m = await res.json();
      return (m && m.version) || null;
    } catch { return null; }
  }

  // 伺服器上這一頁比畫面上顯示的新？（畫面是手機存的舊檔時會發生）
  async function pageOlder() {
    const shown = new Date(document.lastModified).getTime();
    // 沒有 Last-Modified 時瀏覽器給「現在」，這種情況不判斷
    if (!shown || shown > Date.now() - 5000) return false;
    try {
      const res = await fetch(location.href.split("#")[0], { method: "HEAD", cache: "no-store", signal: timeout(8000) });
      const lm = res.ok && res.headers.get("Last-Modified");
      if (!lm) return false;
      return new Date(lm).getTime() > shown + 1000;
    } catch { return false; }
  }

  async function check(reason) {
    if (busy || navigator.onLine === false) return;
    busy = true;
    try {
      if (sw && sw.getRegistration) sw.getRegistration().then(r => r && r.update()).catch(() => {});
      const v = await latestVersion();
      let changed = false;
      if (v) {
        if (baseline === null) baseline = v;
        else if (v !== baseline) changed = true;
      }
      if (!changed) changed = await pageOlder();
      if (changed) found(reason);
    } finally {
      busy = false;
    }
  }

  function found(reason) {
    const fresh = Date.now() - loadedAt < 30000 && !interacted;
    const auto = reason === "resume" || ((reason === "load" || reason === "stale" || reason === "sw") && fresh);
    if (auto && !editing(document) && !recentlyReloaded()) reload();
    else if (!dismissed || reason === "resume") showToast();
  }

  // 先跟伺服器抓好這頁（和 iframe 裡的頁面）的新版，sw.js 會順便存起來，再重開
  async function reload() {
    try { sessionStorage.setItem(KEY, String(Date.now())); } catch {}
    showToast(true);
    const urls = [location.href.split("#")[0]];
    for (const f of document.querySelectorAll("iframe[src]")) {
      try {
        const u = new URL(f.src, location.href);
        if (u.origin === location.origin) urls.push(u.href);
      } catch {}
    }
    await Promise.race([
      Promise.all(urls.map(u => fetch(u, { cache: "reload" }).then(r => r.arrayBuffer()).catch(() => {}))),
      wait(8000),
    ]);
    location.reload();
  }

  function showToast(updating) {
    if (!document.body) return;
    if (!toast) {
      const style = document.createElement("style");
      style.textContent = `
.okc-newver{position:fixed;left:12px;right:76px;bottom:calc(16px + env(safe-area-inset-bottom,0px));max-width:360px;z-index:2147483000;display:flex;align-items:center;gap:8px;padding:8px 8px 8px 14px;border-radius:14px;background:#13263d;color:#fff;box-shadow:0 8px 28px rgba(0,0,0,.3);font:600 14px/1.4 -apple-system,"Noto Sans TC","PingFang TC","Microsoft JhengHei",sans-serif}
.okc-newver[hidden]{display:none}
.okc-newver span{flex:1;min-width:0}
.okc-newver button{flex:none;min-height:40px;border:0;border-radius:10px;font:inherit;cursor:pointer}
.okc-newver .go{padding:0 14px;background:#d6a85a;color:#13263d;font-weight:700}
.okc-newver .x{width:40px;background:transparent;color:#cfd8e3;font-size:18px}
.okc-newver button:focus-visible{outline:3px solid #fff;outline-offset:2px}
@media print{.okc-newver{display:none}}`;
      document.head.append(style);
      toast = document.createElement("div");
      toast.className = "okc-newver";
      toast.setAttribute("role", "status");
      toast.innerHTML = '<span></span><button type="button" class="go">更新</button><button type="button" class="x" aria-label="先不要">×</button>';
      toast.querySelector(".go").addEventListener("click", reload);
      toast.querySelector(".x").addEventListener("click", () => { toast.hidden = true; dismissed = true; });
      document.body.append(toast);
    }
    toast.hidden = false;
    toast.querySelector("span").textContent = updating ? "正在換上新版…" : "網站有新版本";
    toast.querySelector(".go").hidden = !!updating;
    toast.querySelector(".x").hidden = !!updating;
  }

  window.__okcUpdate = { found, touch() { interacted = true; }, check };

  ["pointerdown", "keydown"].forEach(t => addEventListener(t, () => { interacted = true; }, { capture: true, passive: true }));
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) { hiddenAt = Date.now(); return; }
    if (hiddenAt && Date.now() - hiddenAt > 10000) check("resume");
    hiddenAt = 0;
  });
  addEventListener("pageshow", e => { if (e.persisted) check("resume"); });
  addEventListener("online", () => check("online"));
  setInterval(() => { if (!document.hidden) check("poll"); }, 5 * 60 * 1000);
  if (sw) {
    sw.addEventListener("message", e => { if (e.data && e.data.type === "okc-stale") found("stale"); });
    sw.addEventListener("controllerchange", () => { if (hadController) check("sw"); });
  }
  const start = () => setTimeout(() => check("load"), 1500);
  if (document.readyState === "complete") start();
  else addEventListener("load", start, { once: true });
})();
