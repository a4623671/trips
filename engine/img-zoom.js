/* 全站圖片點擊放大（燈箱）
 * 任何頁面載入這支就好：點圖片 → 全螢幕看大圖。
 * - 開在最外層同網域視窗，嵌在 iframe 裡的圖片（採買、介紹）也是整個螢幕看
 * - 關閉：右上 ✕、點背景、手機返回鍵、Esc、往下滑
 * - 雙指縮放、雙擊放大、放大後拖曳；同一組有好幾張時左右滑或按箭頭換張
 * - 先顯示原本那張（離線時用已存的），有網路時再換成清楚一點的版本
 * - 點圖片不會觸發勾選、數量或卡片本身的按鈕
 * 不放大：連結裡的圖、本身就有點擊功能的圖、地圖圖磚、小圖示、載入失敗的圖、標了 data-nozoom 的圖
 */
(function () {
  "use strict";
  if (window.__imgZoomBound) return;
  window.__imgZoomBound = true;

  var MIN = 36; // 畫面上比這小的當作圖示，不放大
  var SKIP = "a[href], img[onclick], .leaflet-container, [data-nozoom], .ico, .logo, .brand, img[src*='app-icon'], img[src*='youtube-icon']";
  var GROUP = "[data-zoom-group], .catalog-gallery, .gallery, .photos, .pics, .mph-list";

  function zoomable(img) {
    if (!img || img.tagName !== "IMG") return false;
    if (img.closest(SKIP)) return false;
    if (img.hidden || !img.currentSrc && !img.src) return false;
    if (img.complete && !img.naturalWidth) return false;
    var r = img.getBoundingClientRect();
    if (r.width < MIN && r.height < MIN) return false;
    return true;
  }

  // 點擊攔在最前面，免得圖片外層的 label、按鈕先動作
  function onClick(ev) {
    if (ev.button) return;
    var img = ev.target && ev.target.closest ? ev.target.closest("img") : null;
    if (!zoomable(img)) return;
    ev.preventDefault();
    ev.stopPropagation();
    if (ev.stopImmediatePropagation) ev.stopImmediatePropagation();
    var list = [img], box = img.closest(GROUP) || img.parentElement;
    if (box) {
      var all = [].filter.call(box.querySelectorAll("img"), zoomable);
      if (all.length > 1 && all.indexOf(img) >= 0) list = all;
    }
    open(list.map(function (x) {
      return { src: x.currentSrc || x.src, alt: x.alt || x.getAttribute("aria-label") || "" };
    }), Math.max(0, list.indexOf(img)));
  }
  // label 會在 click 時切換勾選，所以在 click 的捕獲階段攔
  document.addEventListener("click", onClick, true);

  /* ---------- 燈箱本體（開在最外層同網域視窗） ---------- */
  function hostWin() {
    var w = window;
    try {
      while (w.parent && w.parent !== w && w.parent.document && w.parent.document.body) w = w.parent;
    } catch (e) {}
    return w;
  }

  function bigger(u) {
    // Wikimedia：換成較寬的版本；其他照原樣
    if (/commons\.wikimedia\.org\/wiki\/Special:FilePath\//.test(u)) {
      return /[?&]width=\d+/.test(u) ? u.replace(/([?&]width=)\d+/, "$11600") : u + (u.indexOf("?") < 0 ? "?" : "&") + "width=1600";
    }
    if (/upload\.wikimedia\.org\/.+\/thumb\/.+\/\d+px-/.test(u)) return u.replace(/\/\d+px-([^/]+)$/, "/1600px-$1");
    return u;
  }

  var CSS = [
    ".izd{position:fixed;inset:0;width:100%;height:100%;max-width:none;max-height:none;margin:0;padding:0;border:0;background:rgba(6,14,24,.94);color:#fff;overflow:hidden;touch-action:none;-webkit-user-select:none;user-select:none;z-index:2147483000}",
    ".izd::backdrop{background:rgba(6,14,24,.94)}",
    ".izd .izs{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;overflow:hidden}",
    ".izd .izs img{width:100%;height:100%;object-fit:contain;transform-origin:0 0;will-change:transform;-webkit-user-drag:none;pointer-events:none}",
    ".izd button{position:absolute;border:0;background:rgba(255,255,255,.16);color:#fff;font:600 22px/1 system-ui,sans-serif;width:44px;height:44px;border-radius:22px;cursor:pointer;display:flex;align-items:center;justify-content:center}",
    ".izd .izx{top:calc(10px + env(safe-area-inset-top,0px));right:12px}",
    ".izd .izp{left:8px;top:50%;margin-top:-22px}.izd .izn{right:8px;top:50%;margin-top:-22px}",
    ".izd .izc{position:absolute;left:0;right:0;bottom:calc(12px + env(safe-area-inset-bottom,0px));text-align:center;font:500 13px/1.4 system-ui,sans-serif;color:rgba(255,255,255,.85);padding:0 60px;pointer-events:none}",
    ".izd .izh{position:absolute;top:calc(18px + env(safe-area-inset-top,0px));left:14px;font:500 12px system-ui,sans-serif;color:rgba(255,255,255,.6);pointer-events:none}",
    ".izd [hidden]{display:none!important}"
  ].join("\n");

  var S = null; // 目前開著的燈箱狀態

  function open(items, idx) {
    var W = hostWin(), D = W.document;
    if (S) close(true);
    if (!D.getElementById("izcss")) {
      var st = D.createElement("style"); st.id = "izcss"; st.textContent = CSS; (D.head || D.documentElement).appendChild(st);
    }
    var dlg = D.createElement("dialog");
    dlg.className = "izd";
    dlg.setAttribute("aria-label", "放大圖片");
    dlg.innerHTML = '<div class="izs"><img alt=""></div>' +
      '<span class="izh">雙指可縮放</span>' +
      '<button type="button" class="izx" aria-label="關閉">✕</button>' +
      '<button type="button" class="izp" aria-label="上一張">‹</button>' +
      '<button type="button" class="izn" aria-label="下一張">›</button>' +
      '<div class="izc"></div>';
    D.body.appendChild(dlg);
    var st = { W: W, D: D, dlg: dlg, img: dlg.querySelector(".izs img"), stage: dlg.querySelector(".izs"),
      cap: dlg.querySelector(".izc"), items: items, i: idx, s: 1, x: 0, y: 0, pushed: false };
    S = st;
    dlg.querySelector(".izp").hidden = dlg.querySelector(".izn").hidden = items.length < 2;
    dlg.querySelector(".izx").addEventListener("click", function (e) { e.stopPropagation(); close(); });
    dlg.querySelector(".izp").addEventListener("click", function (e) { e.stopPropagation(); go(-1); });
    dlg.querySelector(".izn").addEventListener("click", function (e) { e.stopPropagation(); go(1); });
    dlg.addEventListener("cancel", function (e) { e.preventDefault(); close(); });
    dlg.addEventListener("keydown", function (e) {
      if (e.key === "ArrowLeft") go(-1); else if (e.key === "ArrowRight") go(1);
    });
    bindGestures(st);
    show(st);
    try { if (dlg.showModal) dlg.showModal(); else dlg.setAttribute("open", ""); } catch (e) { dlg.setAttribute("open", ""); }
    // 手機返回鍵：先關燈箱，不離開頁面
    try { W.history.pushState({ imgzoom: 1 }, ""); st.pushed = true; } catch (e) {}
    st.onPop = function () { if (S === st) { st.pushed = false; close(); } };
    W.addEventListener("popstate", st.onPop);
    st.hint = setTimeout(function () { var h = dlg.querySelector(".izh"); if (h) h.hidden = true; }, 2500);
  }

  function show(st) {
    var it = st.items[st.i];
    st.s = 1; st.x = 0; st.y = 0; apply(st);
    st.img.alt = it.alt;
    st.img.src = it.src;
    st.cap.textContent = (it.alt ? it.alt : "") + (st.items.length > 1 ? (it.alt ? "　" : "") + (st.i + 1) + " / " + st.items.length : "");
    var hi = bigger(it.src);
    if (hi !== it.src && navigator.onLine !== false) {
      var pre = new Image(), want = st.i;
      pre.onload = function () { if (S === st && st.i === want && pre.naturalWidth > (st.img.naturalWidth || 0)) st.img.src = hi; };
      pre.src = hi;
    }
  }

  function go(d) {
    var st = S; if (!st || st.items.length < 2) return;
    st.i = (st.i + d + st.items.length) % st.items.length;
    show(st);
  }

  function close(silent) {
    var st = S; if (!st) return;
    S = null;
    clearTimeout(st.hint);
    st.W.removeEventListener("popstate", st.onPop);
    try { if (st.dlg.open && st.dlg.close) st.dlg.close(); } catch (e) {}
    st.dlg.remove();
    if (st.pushed && !silent) {
      try { if (st.W.history.state && st.W.history.state.imgzoom) st.W.history.back(); } catch (e) {}
    }
  }

  function apply(st) {
    st.img.style.transform = "translate(" + st.x + "px," + st.y + "px) scale(" + st.s + ")";
  }

  // 以圖片原本（未縮放）位置為基準，算出讓 (cx,cy) 這點不動的位移
  function zoomAt(st, ns, cx, cy) {
    ns = Math.max(1, Math.min(5, ns));
    var r = st.img.getBoundingClientRect();
    var ox = r.left - st.x, oy = r.top - st.y; // 未位移時的左上角（transform-origin 0 0）
    var px = (cx - ox - st.x) / st.s, py = (cy - oy - st.y) / st.s;
    st.s = ns;
    st.x = cx - ox - px * ns;
    st.y = cy - oy - py * ns;
    if (ns === 1) { st.x = 0; st.y = 0; }
    apply(st);
  }

  // 圖片實際畫出來的範圍（object-fit: contain 之後）
  function picRect(st) {
    var b = st.img.getBoundingClientRect(), nw = st.img.naturalWidth, nh = st.img.naturalHeight;
    if (!nw || !nh) return b;
    var k = Math.min(b.width / nw, b.height / nh), w = nw * k, h = nh * k;
    var l = b.left + (b.width - w) / 2, t = b.top + (b.height - h) / 2;
    return { left: l, top: t, right: l + w, bottom: t + h };
  }

  function bindGestures(st) {
    var pts = {}, start = null, lastTap = 0, moved = false;
    var el = st.dlg;
    function list() { return Object.keys(pts).map(function (k) { return pts[k]; }); }
    el.addEventListener("pointerdown", function (e) {
      if (e.target.closest("button")) return;
      try { el.setPointerCapture(e.pointerId); } catch (x) {}
      pts[e.pointerId] = { x: e.clientX, y: e.clientY };
      var p = list();
      moved = false;
      if (p.length === 1) start = { x: e.clientX, y: e.clientY, sx: st.x, sy: st.y, t: Date.now() };
      if (p.length === 2) {
        var d = Math.hypot(p[0].x - p[1].x, p[0].y - p[1].y);
        start = { pinch: true, d: d, s: st.s, cx: (p[0].x + p[1].x) / 2, cy: (p[0].y + p[1].y) / 2 };
      }
    });
    el.addEventListener("pointermove", function (e) {
      if (!pts[e.pointerId] || !start) return;
      pts[e.pointerId] = { x: e.clientX, y: e.clientY };
      var p = list();
      if (start.pinch && p.length >= 2) {
        var d = Math.hypot(p[0].x - p[1].x, p[0].y - p[1].y);
        zoomAt(st, start.s * d / (start.d || 1), (p[0].x + p[1].x) / 2, (p[0].y + p[1].y) / 2);
        moved = true;
      } else if (!start.pinch) {
        var dx = e.clientX - start.x, dy = e.clientY - start.y;
        if (Math.abs(dx) + Math.abs(dy) > 8) moved = true;
        if (st.s > 1) { st.x = start.sx + dx; st.y = start.sy + dy; apply(st); }
        else { st.img.style.transform = "translate(" + dx * 0.6 + "px," + (Math.abs(dy) > Math.abs(dx) ? dy * 0.6 : 0) + "px)"; }
      }
    });
    function up(e) {
      if (!pts[e.pointerId]) return;
      delete pts[e.pointerId];
      var p = list();
      if (start && start.pinch) {
        if (p.length === 1) start = { x: p[0].x, y: p[0].y, sx: st.x, sy: st.y, t: Date.now() };
        else if (!p.length) start = null;
        return;
      }
      if (!start || p.length) return;
      var dx = e.clientX - start.x, dy = e.clientY - start.y;
      start = null;
      if (!moved) {
        var now = Date.now();
        if (now - lastTap < 300) { // 雙擊：放大／還原
          lastTap = 0;
          zoomAt(st, st.s > 1 ? 1 : 2.5, e.clientX, e.clientY);
          return;
        }
        lastTap = now;
        var r = picRect(st);
        var onImg = e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom;
        if (!onImg && st.s === 1) { setTimeout(function () { if (lastTap === now) close(); }, 300); }
        return;
      }
      if (st.s > 1) return;
      if (Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(dy) && st.items.length > 1) { go(dx < 0 ? 1 : -1); return; }
      if (dy > 90 && Math.abs(dy) > Math.abs(dx)) { close(); return; }
      apply(st); // 彈回
    }
    el.addEventListener("pointerup", up);
    el.addEventListener("pointercancel", up);
    el.addEventListener("wheel", function (e) {
      e.preventDefault();
      zoomAt(st, st.s * (e.deltaY < 0 ? 1.2 : 1 / 1.2), e.clientX, e.clientY);
    }, { passive: false });
  }

  window.ImgZoom = { open: open, close: close };
})();
