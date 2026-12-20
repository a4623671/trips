/* 我的採買（札幌站）
   排行沿用沖繩站的資料和畫面（../okinawa-2026/ 的 shopping-*.js），只留全日本都買得到的品項。
   清單存在 cruise-votes/trips/sapporo-2027/shopping.json：{ lists: { 名字: { items: { id: 品項 } } } }
   品項 { t 品名, p 自填單價日圓（0＝沒填）, q 數量, w 在哪買, b 已買, ts 修改時間, del 已刪, r 排行品名, g 排行分類 }
   兩支手機同時改：每個品項各自看 ts，新的贏；刪除留下 del 記號。和北海道站舊的採買頁同一份格式。 */
(function () {
  "use strict";
  var API = "⟪data.api⟫shopping.json";
  var VOTES = "⟪data.api⟫votes.json";
  var P = "hokkaido-2027:"; // 和北海道站同一組手機資料，搬站後清單還在
  var NAME_KEY = "hokkaido_name_v1", NAMES_KEY = "hokkaido_names_v1";
  var LS_LIST = P + "shop_list_v1:", LS_DIRTY = P + "shop_dirty_v1:", LS_CLOUD = P + "shop_names_v1";
  var LS_TWD = P + "shop_twd_v1", LS_RATE = P + "shop_rate_v1", LS_RATE_MINE = P + "shop_rate_mine_v1", LS_OK = P + "shop_ok_v1", LS_ONLY = P + "shop_only_todo_v1";
  var OKI = "../okinawa-2026/";

  /* ---------- 排行：只留全日本買得到的 ---------- */
  var LOCAL = /沖繩|沖縄|那霸|那覇|國際通|石垣|宮古|琉球|紅芋|紅いも|泡盛|Orion|オリオン|風獅爺|シーサー|壺屋|久米島|香檸|シークヮーサー|塔可|豬肉蛋|朝蕎麥|滷豬|炸甜球|サーターアンダギー|A&W|黑糖|黒糖|金楚糕|ちんすこう|Blue Seal|BLUE SEAL|ブルーシール|月桃|首里|雪鹽|雪塩|島辣椒|八重山|南風堂|御菓子御殿|さんぴん|香片茶|海葡萄|苦瓜|ゴーヤ|美ら海|ちゅら/i;
  var HIDE = { snacks: 1 };
  var R = OkinawaShoppingRanks;
  var H = window.HokkaidoShopping; // 伴手禮、酒類換成北海道版（hokkaido-shopping-data.js）
  if (H) {
    Object.keys(H.sources).forEach(function (k) { R.sources["hk_" + k] = H.sources[k]; });
    Object.keys(H.tags).forEach(function (k) { R.tags[k] = H.tags[k]; });
  }
  R.groups.forEach(function (g) {
    var hk = H && H.groups[g.id];
    if (hk) {
      g.label = hk.label; g.focus = hk.focus; g.sourceLabels = hk.sourceLabels;
      ["video", "taiwan"].forEach(function (s) { g[s] = (hk[s] || []).map(function (e) { return [e[0], "hk_" + e[1], e[2]]; }); });
      return;
    }
    if (HIDE[g.id] || g.id === "food" || g.id === "liquor") { g.hidden = true; return; }
    ["video", "taiwan"].forEach(function (s) {
      if (!Array.isArray(g[s])) return;
      g[s] = g[s].filter(function (e) {
        if (LOCAL.test(e.join(" "))) return false;
        // 沖繩在地頻道介紹的多半是沖繩限定款
        if (s === "video") { try { var v = R.youtube(e[1], e[2]); if (v && LOCAL.test(String(v.author || ""))) return false; } catch (x) {} }
        return true;
      });
    });
    if (g.id === "goods") g.focus = "3COINS 等全日本都有的輕便旅行用品";
  });
  var groupOf = new Map(); // 排行品名 → 分類
  R.groups.forEach(function (g) { if (g.hidden) return; ["video", "taiwan"].forEach(function (s) { (g[s] || []).forEach(function (e) { if (!groupOf.has(e[0])) groupOf.set(e[0], g.group); }); }); });
  // 照片放在沖繩站的資料夾
  OkinawaShoppingPhotos.forEach(function (v) { if (v && v.url && !/^(https?:|\/|\.\.\/)/.test(v.url)) v.url = OKI + v.url; });
  if (H) H.photos.forEach(function (p) { OkinawaShoppingPhotos.set(p[0], p[1]); });
  function photoOf(title) { return title ? OkinawaShoppingPhotos.get(title) || null : null; }
  function pricing(it) {
    if (!it.r) return null;
    try { var p = OkinawaShoppingPrices.forItem({ title: it.r, group: it.g || groupOf.get(it.r) || "" }, it.r, ""); return p.offers.length ? p : null; } catch (e) { return null; }
  }

  /* ---------- 小工具 ---------- */
  function $(id) { return document.getElementById(id); }
  function load(k, d) { try { var v = JSON.parse(localStorage.getItem(k)); return v == null ? d : v; } catch (e) { return d; } }
  function save(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch (e) { return false; } }
  // 「預覽」是測試用的名字，不當成成員，也不會用它寫進共用清單
  var RESERVED = { "預覽": 1 };
  function okName(x) { return typeof x === "string" && !!x.trim() && x.trim().length <= 12 && !/[<>\x00-\x1f\x7f]/.test(x) && !RESERVED[x.trim()]; }
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function now() { return new Date().toISOString(); }
  function newId() { return Date.now().toString(36) + Math.random().toString(36).slice(2, 7); }
  function yen(n) { return "¥" + Math.round(n).toLocaleString("zh-TW"); }
  function b64d(t) { return new TextDecoder().decode(Uint8Array.from(atob(String(t).replace(/\s/g, "")), function (c) { return c.charCodeAt(0); })); }
  function b64e(s) { var b = new TextEncoder().encode(s), bin = ""; for (var i = 0; i < b.length; i += 8192) bin += String.fromCharCode.apply(null, b.subarray(i, i + 8192)); return btoa(bin); }
  function toast(t) { var el = $("toast"); el.textContent = t; clearTimeout(toast.t); toast.t = setTimeout(function () { el.textContent = ""; }, 2200); }

  var name = (function () { try { var n = localStorage.getItem(NAME_KEY) || ""; return okName(n) ? n.trim() : ""; } catch (e) { return ""; } })();
  var list = { items: {} }, dirty = {};
  var cloudNames = load(LS_CLOUD, []), voters = [];
  var twdOn = load(LS_TWD, false), rate = load(LS_RATE, 0), rateMine = load(LS_RATE_MINE, 0), rateDay = "";
  var onlyTodo = load(LS_ONLY, false);
  var syncing = false, syncMsg = "", syncBad = false, lastOk = load(LS_OK, "");
  var editing = "";

  function cleanItem(x) {
    if (!x || typeof x !== "object" || typeof x.ts !== "string") return null;
    var t = String(x.t || "").slice(0, 40);
    if (!t.trim() && !x.del) return null;
    var o = { t: t, p: Math.max(0, Math.min(9999999, Math.round(+x.p || 0))), q: Math.max(1, Math.min(99, Math.round(+x.q || 1))), w: String(x.w || "").slice(0, 24), b: !!x.b, ts: x.ts, del: x.del ? 1 : 0 };
    if (typeof x.r === "string" && x.r) o.r = x.r.slice(0, 60);
    if (typeof x.g === "string" && x.g) o.g = x.g.slice(0, 20);
    return o;
  }
  function cleanList(l) {
    var out = { items: {} };
    if (l && l.items && typeof l.items === "object") Object.keys(l.items).forEach(function (k) { var c = cleanItem(l.items[k]); if (c && /^[a-z0-9]{4,24}$/.test(k)) out.items[k] = c; });
    return out;
  }
  function merge(a, b) {
    var out = { items: {} };
    [a.items, b.items].forEach(function (m) { Object.keys(m).forEach(function (k) { if (!out.items[k] || String(m[k].ts) > String(out.items[k].ts)) out.items[k] = m[k]; }); });
    return out;
  }
  function sortKeys(l) { var o = {}; Object.keys(l.items).sort().forEach(function (k) { o[k] = l.items[k]; }); return o; }
  function same(a, b) { return JSON.stringify(sortKeys(a)) === JSON.stringify(sortKeys(b)); }
  function live() { return Object.keys(list.items).filter(function (k) { return !list.items[k].del; }).map(function (k) { return Object.assign({ id: k }, list.items[k]); }); }
  function openList() { list = cleanList(load(LS_LIST + name, null)); dirty = load(LS_DIRTY + name, {}); }
  function change(id, item) {
    item.ts = now();
    list.items[id] = item;
    dirty[id] = 1;
    save(LS_LIST + name, list); save(LS_DIRTY + name, dirty);
    render();
    clearTimeout(change.t); change.t = setTimeout(sync, 1200);
  }

  /* ---------- 同步 ---------- */
  function readCloud() {
    return TripData.read(API + "?t=" + Date.now(), { headers: { Accept: "application/vnd.github+json" }, cache: "no-store" }).then(function (r) {
      if (r.status === 404) return { data: { lists: {} }, sha: undefined };
      if (!r.ok) throw new Error("read " + r.status);
      return r.json().then(function (j) {
        var data = JSON.parse(b64d(j.content));
        if (!data || typeof data !== "object" || Array.isArray(data)) data = {};
        if (!data.lists || typeof data.lists !== "object" || Array.isArray(data.lists)) data.lists = {};
        return { data: data, sha: j.sha };
      });
    });
  }
  function sync() {
    if (!name || syncing) return;
    if (!navigator.onLine) { syncMsg = Object.keys(dirty).length ? "沒網路，先存在這支手機" : ""; syncBad = false; paintSync(); return; }
    syncing = true; syncMsg = "同步中…"; syncBad = false; paintSync();
    var who = name, tries = 0;
    (function attempt() {
      tries++;
      readCloud().then(function (res) {
        cloudNames = Object.keys(res.data.lists).filter(okName); save(LS_CLOUD, cloudNames);
        var remote = cleanList(res.data.lists[who]);
        var merged = merge(list, remote);
        if (same(merged, remote)) return { merged: merged };
        res.data.lists[who] = merged;
        return TripData.write(API, { body: JSON.stringify({ sha: res.sha, message: "shopping " + who + " " + now(), content: b64e(JSON.stringify(res.data)) }) }).then(function (w) {
          if (w.ok) return { merged: merged };
          if ((w.status === 409 || w.status === 422) && tries < 3) return "retry";
          throw new Error("write " + w.status);
        });
      }).then(function (out) {
        if (out === "retry") return attempt();
        syncing = false;
        if (who !== name) return;
        list = merge(out.merged, list);
        var sent = out.merged.items;
        Object.keys(dirty).forEach(function (k) { if (sent[k] && list.items[k] && sent[k].ts === list.items[k].ts) delete dirty[k]; });
        save(LS_LIST + who, list); save(LS_DIRTY + who, dirty);
        lastOk = now(); save(LS_OK, lastOk);
        syncMsg = ""; syncBad = false;
        render(); paintSync();
        if (Object.keys(dirty).length) setTimeout(sync, 800);
      }).catch(function () {
        syncing = false; syncBad = true;
        syncMsg = Object.keys(dirty).length ? "還沒送出，點這裡重試" : "沒連上，點這裡重試";
        paintSync();
      });
    })();
  }
  function paintSync() {
    var el = $("sync");
    el.className = "sync" + (syncBad ? " err" : "");
    el.disabled = !syncBad;
    if (syncMsg) el.textContent = syncMsg;
    else if (lastOk) { var t = new Date(lastOk); el.textContent = "已同步 " + (t.getMonth() + 1) + "/" + t.getDate() + " " + t.getHours() + ":" + String(t.getMinutes()).padStart(2, "0"); }
    else el.textContent = "";
  }
  $("sync").onclick = function () { if (syncBad) sync(); };
  window.addEventListener("online", sync);
  document.addEventListener("visibilitychange", function () { if (!document.hidden) sync(); });

  /* ---------- 台幣 ---------- */
  function curRate() { return rateMine > 0 ? rateMine : rate; }
  function fetchRate() {
    var urls = ["https://cdn.jsdelivr.net/npm/@fawazahmed0/currency-api@latest/v1/currencies/jpy.json", "https://latest.currency-api.pages.dev/v1/currencies/jpy.json"];
    (function next(i) {
      if (i >= urls.length) {
        fetch("https://open.er-api.com/v6/latest/JPY", { cache: "no-store" }).then(function (r) { return r.json(); }).then(function (j) {
          var v = j && j.rates && +j.rates.TWD; if (v > 0) { rate = Math.round(v * 10000) / 10000; save(LS_RATE, rate); rateDay = ""; render(); }
        }).catch(function () {});
        return;
      }
      fetch(urls[i], { cache: "no-store" }).then(function (r) { if (!r.ok) throw 0; return r.json(); }).then(function (j) {
        var v = j && j.jpy && +j.jpy.twd; if (!(v > 0)) throw 0;
        rate = Math.round(v * 10000) / 10000; rateDay = j.date || ""; save(LS_RATE, rate); render();
      }).catch(function () { next(i + 1); });
    })(0);
  }
  function twd(y) { var r = curRate(); return twdOn && r > 0 ? "≈NT$" + Math.round(y * r).toLocaleString("zh-TW") : ""; }

  /* ---------- 單價：自己填的優先，其次是查過的最低網路價 ---------- */
  function unit(it) {
    if (it.p > 0) return { yen: it.p, own: true };
    var pr = pricing(it);
    if (pr) { var nums = pr.offers.map(function (o) { return +o[1]; }).filter(function (n) { return n > 0; }); if (nums.length) return { yen: Math.min.apply(null, nums) }; }
    return null;
  }
  var CAT = { beauty: "藥妝", supplements: "藥妝", cosmetics: "藥妝", conbini: "零食・超商", snacks: "零食・超商", electronics: "電器", smallGoods: "小物", gift: "伴手禮", liquor: "酒類" };
  var ORDER = ["伴手禮", "酒類", "藥妝", "零食・超商", "電器", "小物", "自己記的"];
  function catOf(it) { return it.r ? CAT[it.g || groupOf.get(it.r)] || "自己記的" : "自己記的"; }

  /* ---------- 畫面 ---------- */
  function setTab(t) {
    var ranks = t === "ranks";
    $("tab-list").setAttribute("aria-selected", String(!ranks));
    $("tab-ranks").setAttribute("aria-selected", String(ranks));
    $("pane-list").hidden = ranks;
    $("ranks").hidden = !ranks;
    $("addBtn").hidden = ranks;
    if (location.hash !== (ranks ? "#ranks" : "#shopping")) history.replaceState(null, "", ranks ? "#ranks" : "#shopping");
  }
  $("tab-list").onclick = function () { setTab("list"); };
  $("tab-ranks").onclick = function () { setTab("ranks"); };

  function render() {
    $("who").textContent = name ? "👤 " + name : "👤 選名字";
    paintSync();
    if (!name) { showGate(); paintRankButtons(); return; }
    $("gate").hidden = true; $("listMain").hidden = false;
    var items = live(), todo = items.filter(function (x) { return !x.b; }), done = items.filter(function (x) { return x.b; });
    $("todoN").textContent = todo.length ? String(todo.length) : "";
    var all = 0, spent = 0, unpriced = 0;
    items.forEach(function (x) { var u = unit(x); if (!u) { unpriced++; return; } all += u.yen * x.q; if (x.b) spent += u.yen * x.q; });
    function cell(v, label) { var t = twd(v); return "<div><b>" + yen(v) + "</b>" + (t ? "<span class=\"tw\">" + t + "</span>" : "") + "<span>" + label + "</span></div>"; }
    $("sum").innerHTML = cell(all, "全部預估") + cell(spent, "已買") + cell(all - spent, "還要花");
    $("fx").innerHTML = "<button type=\"button\" class=\"tg\" id=\"twdTg\" aria-pressed=\"" + !!twdOn + "\">💱 台幣換算</button>" +
      (twdOn ? (curRate() > 0 ? "<button type=\"button\" class=\"rt\" id=\"rateBtn\">1 日圓 ≈ " + curRate() + " 台幣" + (rateMine > 0 ? "（自己填的）" : rateDay ? "（" + rateDay.slice(5).replace("-", "/") + " 中間價）" : "") + "・點改</button>" : "<span class=\"muted\">抓匯率中…</span>") : "") +
      "<label><input type=\"checkbox\" id=\"onlyTodo\"" + (onlyTodo ? " checked" : "") + "> 只看待買</label>" +
      (unpriced ? "<span class=\"muted\" style=\"flex-basis:100%\">" + unpriced + " 項還沒有價格，沒算進去</span>" : "");
    $("twdTg").onclick = function () { twdOn = !twdOn; save(LS_TWD, twdOn); if (twdOn && !rate) fetchRate(); render(); };
    $("onlyTodo").onchange = function () { onlyTodo = this.checked; save(LS_ONLY, onlyTodo); render(); };
    if ($("rateBtn")) $("rateBtn").onclick = function () {
      var v = prompt("回國換台幣用的匯率（1 日圓換多少台幣，例：0.2120）。留空改回自動。", rateMine > 0 ? String(rateMine) : "");
      if (v === null) return;
      var n = parseFloat(v);
      rateMine = n > 0 && n < 5 ? n : 0; save(LS_RATE_MINE, rateMine); render();
    };

    var box = $("list");
    if (!items.length) {
      box.innerHTML = "<div class=\"empty\"><div class=\"ico\">🧺</div><p>清單還是空的。去推薦排行按「＋ 加入採買」，或按右下「＋ 記一筆」。</p><button type=\"button\" class=\"btn pri\" id=\"goRanks\">🛍 去看推薦排行</button></div>";
      $("goRanks").onclick = function () { setTab("ranks"); window.scrollTo(0, 0); };
      paintRankButtons();
      return;
    }
    var groups = {};
    items.forEach(function (x) { if (onlyTodo && x.b) return; var c = catOf(x); (groups[c] = groups[c] || []).push(x); });
    var html = ORDER.filter(function (c) { return groups[c]; }).map(function (c) {
      var g = groups[c].sort(function (a, b) { return (a.b - b.b) || String(a.ts).localeCompare(String(b.ts)); });
      return "<div class=\"grp\">" + esc(c) + "<small>" + g.filter(function (x) { return !x.b; }).length + " 件待買</small></div>" + g.map(row).join("");
    }).join("");
    box.innerHTML = html || "<div class=\"empty\"><div class=\"ico\">🎉</div><p>清單上的都買齊了。取消「只看待買」可以看已買的。</p></div>";
    paintRankButtons();
  }
  function row(x) {
    var ph = photoOf(x.r), u = unit(x), pr = pricing(x);
    var meta = [x.w, x.r && x.r !== x.t ? x.r : ""].filter(Boolean).join("・");
    var h = "<div class=\"it" + (x.b ? " done" : "") + (ph ? "" : " nophoto") + "\">";
    h += "<button type=\"button\" class=\"ck\" data-ck=\"" + x.id + "\" role=\"checkbox\" aria-checked=\"" + x.b + "\" aria-label=\"" + esc(x.t) + (x.b ? " 已買" : " 還沒買") + "\">" + (x.b ? "✓" : "") + "</button>";
    if (ph) h += "<img class=\"th\" src=\"" + esc(ph.url) + "\" alt=\"\" loading=\"lazy\" decoding=\"async\" onerror=\"this.style.visibility='hidden'\">";
    h += "<span class=\"nm\"><b>" + esc(x.t) + "</b>" + (meta || dirty[x.id] ? "<small>" + esc(meta) + (dirty[x.id] ? "<span class=\"wt\">" + (meta ? "・" : "") + "還沒送出</span>" : "") + "</small>" : "") + "</span>";
    h += "<div class=\"ctl\"><span class=\"qty\"><button type=\"button\" data-qty=\"" + x.id + "\" data-step=\"-1\" aria-label=\"減少" + esc(x.t) + "數量\"" + (x.q <= 1 ? " disabled" : "") + ">−</button><b aria-label=\"數量\">" + x.q + "</b><button type=\"button\" data-qty=\"" + x.id + "\" data-step=\"1\" aria-label=\"增加" + esc(x.t) + "數量\">＋</button></span>";
    h += "<button type=\"button\" class=\"pr" + (u ? "" : " none") + "\" data-price=\"" + x.id + "\">" + (u ? (u.own ? "自填 " : "約 ") + yen(u.yen) + (x.q > 1 ? " × " + x.q + " = <b>" + yen(u.yen * x.q) + "</b>" : "") + (twd(u.yen * x.q) ? "<span class=\"tw\">" + twd(u.yen * x.q) + "</span>" : "") : "＋ 填價格") + "</button>";
    h += "<button type=\"button\" class=\"ed\" data-ed=\"" + x.id + "\" aria-label=\"修改 " + esc(x.t) + "\">改</button></div>";
    if (pr) {
      h += "<details><summary>網路比價<small>" + pr.offers.length + " 筆・" + esc(pr.spec || "") + "</small></summary>";
      h += pr.offers.slice().sort(function (a, b) { return a[1] - b[1]; }).map(function (o) {
        return "<div class=\"prow\"><span>" + (o[3] ? "<a class=\"text-link\" href=\"" + esc(o[3]) + "\" target=\"_blank\" rel=\"noopener\">" + esc(o[0]) + " ↗</a>" : esc(o[0])) + (o[4] ? "<small>" + esc(o[4]) + "</small>" : "") + "</span><b>" + yen(o[1]) + "</b></div>";
      }).join("") + "<p class=\"muted\" style=\"margin:6px 0 0\">" + esc(OkinawaShoppingPrices.checked) + " 查的價格，到店以標價為準。</p></details>";
    }
    return h + "</div>";
  }

  /* ---------- 排行的「加入採買」 ---------- */
  function rankItem(title) { return live().filter(function (x) { return x.r === title; })[0]; }
  function paintRankButtons() {
    document.querySelectorAll("#rank-list [data-rank-title]").forEach(function (b) {
      var have = !!rankItem(b.dataset.rankTitle);
      b.disabled = false;
      b.setAttribute("aria-pressed", String(have));
      b.textContent = have ? "✓ 已加入採買" : "＋ 加入採買";
    });
  }
  document.addEventListener("click", function (e) {
    var rb = e.target.closest("#rank-list [data-rank-title]");
    if (rb) {
      if (!name) { setTab("list"); toast("先選你的名字"); window.scrollTo(0, 0); return; }
      var title = rb.dataset.rankTitle, have = rankItem(title);
      if (have) { change(have.id, Object.assign({}, list.items[have.id], { del: 1 })); toast("已從清單移除"); }
      else { change(newId(), { t: title, p: 0, q: 1, w: "", b: false, r: title, g: groupOf.get(title) || "" }); toast("已加入「" + title + "」"); }
      return;
    }
    var ck = e.target.closest("[data-ck]"), qb = e.target.closest("[data-qty]"), pb = e.target.closest("[data-price]"), ed = e.target.closest("[data-ed]");
    if (ck) { var it = list.items[ck.dataset.ck]; if (it) change(ck.dataset.ck, Object.assign({}, it, { b: !it.b })); }
    else if (qb) { var iq = list.items[qb.dataset.qty]; if (iq) change(qb.dataset.qty, Object.assign({}, iq, { q: Math.max(1, Math.min(99, iq.q + (+qb.dataset.step))) })); }
    else if (pb) {
      var ip = list.items[pb.dataset.price]; if (!ip) return;
      var v = prompt("「" + ip.t + "」一個多少日圓？留空改回自動估價。", ip.p > 0 ? String(ip.p) : "");
      if (v === null) return;
      var n = Math.round(parseFloat(String(v).replace(/[,¥円\s]/g, "")));
      change(pb.dataset.price, Object.assign({}, ip, { p: n > 0 ? Math.min(9999999, n) : 0 }));
    }
    else if (ed) openForm(ed.dataset.ed);
  });

  /* ---------- 記一筆／修改 ---------- */
  function openForm(id) {
    if (!name) { setTab("list"); toast("先選你的名字"); return; }
    editing = id || "";
    var it = id ? list.items[id] : null;
    $("dTitle").textContent = it ? "修改" : "記一筆";
    $("fName").value = it ? it.t : ""; $("fPrice").value = it && it.p ? it.p : ""; $("fQty").value = it ? it.q : 1; $("fWhere").value = it ? it.w : "";
    $("fDel").hidden = !it; $("fErr").textContent = "";
    $("dlg").showModal();
  }
  $("addBtn").onclick = function () { openForm(""); };
  $("fCancel").onclick = function () { $("dlg").close(); };
  $("form").onsubmit = function (e) {
    var t = $("fName").value.trim();
    if (!t) { e.preventDefault(); $("fErr").textContent = "先寫要買什麼。"; return; }
    var base = editing && list.items[editing] ? list.items[editing] : { b: false };
    change(editing || newId(), Object.assign({}, base, { t: t.slice(0, 40), p: Math.max(0, Math.round(+$("fPrice").value || 0)), q: Math.max(1, Math.min(99, Math.round(+$("fQty").value || 1))), w: $("fWhere").value.trim().slice(0, 24) }));
    toast(editing ? "已修改" : "已加入「" + t + "」");
  };
  $("fDel").onclick = function () {
    var it = list.items[editing]; if (!it) return;
    if (!confirm("從清單刪掉「" + it.t + "」？")) return;
    change(editing, Object.assign({}, it, { del: 1 }));
    $("dlg").close();
  };

  /* ---------- 選名字 ---------- */
  function showGate() {
    $("listMain").hidden = true; $("gate").hidden = false; $("todoN").textContent = "";
    var seen = {}, opts = [];
    [].concat(load(NAMES_KEY, []), cloudNames, voters).forEach(function (n) { if (okName(n) && !seen[n.trim()]) { seen[n.trim()] = 1; opts.push(n.trim()); } });
    $("gateNames").innerHTML = opts.length ? opts.map(function (n) { return "<button type=\"button\" class=\"chip\" data-name=\"" + esc(n) + "\">" + esc(n) + "</button>"; }).join("") : "<span class=\"muted\">還沒有人登記名字，直接輸入就好。</span>";
    paintSync();
  }
  function setName(n) {
    if (!okName(n)) { $("gateErr").textContent = RESERVED[String(n).trim()] ? "這個名字不能用，換一個。" : "名字 1 到 12 個字。"; return; }
    name = n.trim();
    try { localStorage.setItem(NAME_KEY, name); } catch (e) {}
    var names = load(NAMES_KEY, []); if (names.indexOf(name) < 0) { names.push(name); save(NAMES_KEY, names); }
    $("gateErr").textContent = ""; $("gateInput").value = "";
    openList(); render(); sync();
  }
  $("gateNames").onclick = function (e) { var b = e.target.closest("[data-name]"); if (b) setName(b.dataset.name); };
  $("gateOk").onclick = function () { setName($("gateInput").value); };
  $("gateInput").onkeydown = function (e) { if (e.key === "Enter") setName($("gateInput").value); };
  $("who").onclick = function () { name = ""; setTab("list"); render(); loadNames(); };
  function loadNames() {
    TripData.read(VOTES + "?t=" + Date.now(), { headers: { Accept: "application/vnd.github+json" }, cache: "no-store" })
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (j) {
        if (!j || !j.content) return;
        var v = JSON.parse(b64d(j.content)), out = [];
        if (v && typeof v === "object") Object.keys(v).forEach(function (k) { if (Array.isArray(v[k])) v[k].forEach(function (n) { if (okName(n) && out.indexOf(n.trim()) < 0) out.push(n.trim()); }); });
        voters = out; if (!name) showGate();
      }).catch(function () {});
    readCloud().then(function (r) { cloudNames = Object.keys(r.data.lists).filter(okName); save(LS_CLOUD, cloudNames); if (!name) showGate(); }).catch(function () {});
  }

  /* ---------- 商品照放大 ---------- */
  var pd = $("rank-photo-dialog");
  pd.addEventListener("click", function (e) { if (e.target === pd || e.target.closest("[data-close]")) pd.close(); });

  /* ---------- 開始 ---------- */
  HokkaidoRankView(paintRankButtons, function () { return null; });
  if (name) openList();
  if (twdOn || !rate) fetchRate();
  setTab(location.hash === "#ranks" ? "ranks" : "list");
  setTimeout(function () { window.scrollTo(0, 0); }, 0);
  render();
  if (name) sync(); else loadNames();
})();
