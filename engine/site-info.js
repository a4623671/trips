/* 版本號與「管理」入口收進一顆小按鈕（頁面右上角），頁尾不再留一大塊空白。
 * 用法：<script src="site-info.js" data-ver="版本" data-anchor=".topbar" defer></script>
 *   data-ver    版本號；沒給就讀頁面的 window.VER
 *   data-anchor 放進這個元素的最右邊（例如頂部工具列）；沒給就固定在頁面右上角、跟著頁面捲走
 *   頁面裡有 [data-site-info] 的元素會被搬進彈出框（例如診斷訊息）
 */
(() => {
  const script = document.currentScript;
  const opts = script ? script.dataset : {};
  const css = `
.okc-info{position:relative;flex:none;margin-left:auto;z-index:40}
.okc-info.float{position:absolute;top:calc(12px + env(safe-area-inset-top));right:12px;margin:0}
.okc-info>button{width:36px;height:36px;border-radius:50%;border:1px solid var(--okc-info-line,rgba(127,140,155,.45));background:var(--okc-info-bg,rgba(255,255,255,.1));color:var(--okc-info-fg,currentColor);font:700 15px/1 Georgia,"Times New Roman",serif;display:grid;place-items:center;cursor:pointer;padding:0}
.okc-info>button:focus-visible{outline:3px solid var(--okc-info-focus,#d6a85a);outline-offset:2px}
.okc-info>button[aria-expanded="true"]{border-color:var(--okc-info-focus,#d6a85a)}
.okc-info .okc-pop{position:absolute;right:0;top:44px;width:max-content;min-width:180px;max-width:min(260px,calc(100vw - 24px));background:#fff;color:#10263a;border:1px solid #d8e0ea;border-radius:12px;box-shadow:0 8px 24px rgba(0,0,0,.22);padding:10px 12px;font:13px/1.6 -apple-system,"Noto Sans TC","PingFang TC","Microsoft JhengHei",sans-serif;text-align:left}
.okc-info .okc-pop[hidden]{display:none}
.okc-info .okc-pop p{margin:0;color:#4d5e6e;overflow-wrap:anywhere}
.okc-info .okc-pop p b{color:#10263a;font-weight:700}
.okc-info .okc-pop a{display:flex;align-items:center;gap:6px;min-height:40px;margin-top:6px;padding:0 10px;border-radius:9px;background:#f1f4f7;color:#10263a;font-weight:700;text-decoration:none}
.okc-info .okc-pop a:focus-visible{outline:2px solid #146b8c;outline-offset:2px}
.okc-info .okc-pop [data-site-info]{padding:0!important;margin-top:4px;font-size:12px;color:#6b7a8c;text-align:left!important}
body.dark .okc-info .okc-pop{background:#1b2733;color:#dbe4ec;border-color:#2c3a49}
body.dark .okc-info .okc-pop p,body.dark .okc-info .okc-pop p b{color:#dbe4ec}
body.dark .okc-info .okc-pop a{background:#24313f;color:#dbe4ec}
@media print{.okc-info{display:none}}`;

  function stamp() {
    const d = new Date(document.lastModified);
    if (isNaN(d)) return "";
    return (d.getMonth() + 1) + "/" + d.getDate() + " " + String(d.getHours()).padStart(2, "0") + ":" + String(d.getMinutes()).padStart(2, "0");
  }

  function mount() {
    if (document.querySelector(".okc-info")) return;
    const style = document.createElement("style");
    style.textContent = css;
    document.head.append(style);

    const wrap = document.createElement("div");
    wrap.className = "okc-info";
    wrap.innerHTML = '<button type="button" aria-haspopup="true" aria-expanded="false" aria-controls="okc-pop" title="版本與管理" aria-label="版本與管理">i</button>' +
      '<div class="okc-pop" id="okc-pop" role="group" aria-label="版本與管理" hidden>' +
      '<p class="okc-ver"></p><p class="okc-upd"></p>' +
      '<a href="admin.html">🔑 管理（主揪用）</a></div>';
    const button = wrap.querySelector("button");
    const pop = wrap.querySelector(".okc-pop");
    for (const el of document.querySelectorAll("[data-site-info]")) pop.insertBefore(el, pop.querySelector("a"));

    const anchor = opts.anchor && document.querySelector(opts.anchor);
    if (anchor) anchor.append(wrap);
    else { wrap.classList.add("float"); document.body.append(wrap); }

    const fill = () => {
      const ver = opts.ver || window.VER || "";
      wrap.querySelector(".okc-ver").innerHTML = ver ? "版本 <b></b>" : "";
      if (ver) wrap.querySelector(".okc-ver b").textContent = String(ver).split("（")[0];
      const when = stamp();
      wrap.querySelector(".okc-upd").textContent = when ? "網頁更新 " + when : "";
    };
    const close = () => { pop.hidden = true; button.setAttribute("aria-expanded", "false"); };
    button.addEventListener("click", event => {
      event.stopPropagation();
      if (pop.hidden) { fill(); pop.hidden = false; button.setAttribute("aria-expanded", "true"); }
      else close();
    });
    document.addEventListener("click", event => { if (!wrap.contains(event.target)) close(); });
    document.addEventListener("keydown", event => { if (event.key === "Escape" && !pop.hidden) { close(); button.focus(); } });
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", mount);
  else mount();
})();
