/* 我的採買（北海道冬旅）
   清單存在共用資料區 cruise-votes/trips/sapporo-2027/shopping.json：{ lists: { 名字: { items: { id: 品項 } } } }
   品項 { t 品名, p 單價日圓（0＝沒填）, q 數量, w 在哪買, b 已買, ts 修改時間, del 已刪 }
   兩支手機同時改：每個品項各自看 ts，新的贏；刪除留下 del 記號，才不會被舊手機加回來。
   名字和討論區、分帳共用（hokkaido_name_v1）。 */
(function () {
  "use strict";
  var API = "https://api.github.com/repos/a4623671/cruise-votes/contents/trips/sapporo-2027/shopping.json";
  var VOTES = "https://api.github.com/repos/a4623671/cruise-votes/contents/trips/sapporo-2027/votes.json";
  var P = "hokkaido-2027:";
  var NAME_KEY = "hokkaido_name_v1", NAMES_KEY = "hokkaido_names_v1";
  var LS_LIST = P + "shop_list_v1:", LS_DIRTY = P + "shop_dirty_v1:", LS_CLOUD = P + "shop_names_v1";
  var LS_TWD = P + "shop_twd_v1", LS_RATE = P + "shop_rate_v1", LS_RATE_MINE = P + "shop_rate_mine_v1", LS_OK = P + "shop_ok_v1";

  var PICKS = [
    ["甜點伴手禮", ["白色戀人", "ROYCE' 生巧克力", "ROYCE' 洋芋片巧克力", "六花亭 奶油葡萄夾心餅", "LeTAO 雙層起司蛋糕", "柳月 三方六", "北菓樓 開拓米果", "花畑牧場 生牛奶糖"]],
    ["零食", ["Calbee 薯條三兄弟", "夕張哈密瓜果凍", "干貝乾（帆立貝柱）", "日高昆布"]],
    ["酒類", ["札幌經典啤酒（北海道限定）", "Nikka 余市威士忌", "男山 日本酒"]],
    ["生活小物", ["北見薄荷油", "北海道馬油"]]
  ];

  function $(id) { return document.getElementById(id); }
  function load(k, d) { try { var v = JSON.parse(localStorage.getItem(k)); return v == null ? d : v; } catch (e) { return d; } }
  function save(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch (e) { return false; } }
  function okName(x) { return typeof x === "string" && !!x.trim() && x.trim().length <= 12 && !/[<>\x00-\x1f\x7f]/.test(x); }
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function now() { return new Date().toISOString(); }
  function newId() { return Date.now().toString(36) + Math.random().toString(36).slice(2, 7); }
  function yen(n) { return "¥" + Math.round(n).toLocaleString("zh-TW"); }
  function b64d(t) { return new TextDecoder().decode(Uint8Array.from(atob(String(t).replace(/\s/g, "")), function (c) { return c.charCodeAt(0); })); }
  function b64e(s) { var b = new TextEncoder().encode(s), bin = ""; for (var i = 0; i < b.length; i += 8192) bin += String.fromCharCode.apply(null, b.subarray(i, i + 8192)); return btoa(bin); }

  var name = (function () { try { var n = localStorage.getItem(NAME_KEY) || ""; return okName(n) ? n.trim() : ""; } catch (e) { return ""; } })();
  var list = { items: {} }, dirty = {};
  var cloudNames = load(LS_CLOUD, []), voters = [];
  var twdOn = load(LS_TWD, false), rate = load(LS_RATE, 0), rateMine = load(LS_RATE_MINE, 0), rateDay = "";
  var syncing = false, syncMsg = "", syncBad = false, lastOk = load(LS_OK, "");
  var editing = "";

  function cleanItem(x) {
    if (!x || typeof x !== "object" || typeof x.ts !== "string") return null;
    var t = String(x.t || "").slice(0, 40);
    if (!t.trim() && !x.del) return null;
    return { t: t, p: Math.max(0, Math.min(9999999, Math.round(+x.p || 0))), q: Math.max(1, Math.min(99, Math.round(+x.q || 1))), w: String(x.w || "").slice(0, 24), b: !!x.b, ts: x.ts, del: x.del ? 1 : 0 };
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
  function same(a, b) { return JSON.stringify(sortKeys(a)) === JSON.stringify(sortKeys(b)); }
  function sortKeys(l) { var o = {}; Object.keys(l.items).sort().forEach(function (k) { o[k] = l.items[k]; }); return o; }
  function live() { return Object.keys(list.items).filter(function (k) { return !list.items[k].del; }).map(function (k) { return Object.assign({ id: k }, list.items[k]); }); }

  function openList() {
    list = cleanList(load(LS_LIST + name, null));
    dirty = load(LS_DIRTY + name, {});
  }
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
        var names = Object.keys(res.data.lists).filter(okName);
        cloudNames = names; save(LS_CLOUD, names);
        var remote = cleanList(res.data.lists[who]);
        var merged = merge(list, remote);
        if (same(merged, remote)) return { merged: merged, wrote: false };
        res.data.lists[who] = merged;
        return TripData.write(API, { body: JSON.stringify({ sha: res.sha, message: "shopping " + who + " " + now(), content: b64e(JSON.stringify(res.data)) }) }).then(function (w) {
          if (w.ok) return { merged: merged, wrote: true };
          if ((w.status === 409 || w.status === 422) && tries < 3) return "retry";
          throw new Error("write " + w.status);
        });
      }).then(function (out) {
        if (out === "retry") return attempt();
        if (who !== name) { syncing = false; return; }
        // 送出期間又改了的品項，保留本機較新的
        list = merge(out.merged, list);
        var sent = out.merged.items;
        Object.keys(dirty).forEach(function (k) { if (sent[k] && list.items[k] && sent[k].ts === list.items[k].ts) delete dirty[k]; });
        save(LS_LIST + who, list); save(LS_DIRTY + who, dirty);
        lastOk = now(); save(LS_OK, lastOk);
        syncing = false; syncMsg = ""; syncBad = false;
        render();
        if (Object.keys(dirty).length) setTimeout(sync, 800);
      }).catch(function () {
        syncing = false; syncBad = true;
        syncMsg = Object.keys(dirty).length ? "還沒送出，點這裡重試" : "沒連上共用資料，點這裡重試";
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

  /* ---------- 匯率（台幣換算） ---------- */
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
  function twd(y) { var r = curRate(); return r > 0 ? "約 NT$" + Math.round(y * r).toLocaleString("zh-TW") : ""; }

  /* ---------- 畫面 ---------- */
  function render() {
    if (!name) { showGate(); return; }
    $("gate").hidden = true; $("main").hidden = false;
    $("who").hidden = false;
    $("who").innerHTML = "<span>" + esc(name) + " 的清單</span><button type=\"button\" id=\"swap\">換人</button>";
    $("swap").onclick = function () { name = ""; render(); loadVoters(); };

    var items = live(), todo = items.filter(function (x) { return !x.b; }), done = items.filter(function (x) { return x.b; });
    function tot(a) { return a.reduce(function (s, x) { return s + x.p * x.q; }, 0); }
    var all = tot(items), spent = tot(done), unpriced = items.filter(function (x) { return !x.p; }).length;
    var showTw = twdOn && curRate() > 0;
    function cell(v, label) { return "<div><b>" + yen(v) + "</b>" + (showTw ? "<span class=\"tw\">" + twd(v) + "</span>" : "") + "<span>" + label + "</span></div>"; }
    $("sum").innerHTML = cell(all, "全部預估") + cell(spent, "已買") + cell(all - spent, "還要花");
    $("fx").innerHTML = "<button type=\"button\" class=\"tg\" id=\"twdTg\" aria-pressed=\"" + !!twdOn + "\">💱 台幣換算</button>" +
      (twdOn ? (curRate() > 0 ? "<button type=\"button\" class=\"rt\" id=\"rateBtn\">1 日圓 ≈ " + curRate() + " 台幣" + (rateMine > 0 ? "（自己填的）" : rateDay ? "（" + rateDay.slice(5).replace("-", "/") + " 中間價）" : "") + "・點改</button>" : "<span class=\"muted\">抓匯率中…</span>") : "") +
      (unpriced ? "<span class=\"muted\">" + unpriced + " 項沒填價格，沒算進去</span>" : "");
    $("twdTg").onclick = function () { twdOn = !twdOn; save(LS_TWD, twdOn); if (twdOn && !rate) fetchRate(); render(); };
    if ($("rateBtn")) $("rateBtn").onclick = function () {
      var v = prompt("回國換台幣用的匯率（1 日圓換多少台幣，例：0.2120）。留空改回自動。", rateMine > 0 ? String(rateMine) : "");
      if (v === null) return;
      var n = parseFloat(v);
      rateMine = n > 0 && n < 5 ? n : 0; save(LS_RATE_MINE, rateMine); render();
    };

    $("cnt").textContent = items.length ? "待買 " + todo.length + "／共 " + items.length + " 項" : "";
    function row(x) {
      var meta = [x.q > 1 ? x.q + " 個" + (x.p ? "・每個 " + yen(x.p) : "") : "", x.w].filter(Boolean).join("・");
      return "<div class=\"it" + (x.b ? " done" : "") + (dirty[x.id] ? " wait" : "") + "\">" +
        "<button type=\"button\" class=\"ck\" data-ck=\"" + x.id + "\" role=\"checkbox\" aria-checked=\"" + x.b + "\" aria-label=\"" + esc(x.t) + (x.b ? " 已買" : " 還沒買") + "\">" + (x.b ? "✓" : "") + "</button>" +
        "<span class=\"nm\"><b>" + esc(x.t) + "</b>" + (meta || dirty[x.id] ? "<small>" + esc(meta) + (dirty[x.id] ? "<span class=\"wt\">" + (meta ? "・" : "") + "還沒送出</span>" : "") + "</small>" : "") + "</span>" +
        "<span class=\"pr\">" + (x.p ? yen(x.p * x.q) + (showTw ? "<span class=\"tw\">" + twd(x.p * x.q) + "</span>" : "") : "") + "</span>" +
        "<button type=\"button\" class=\"ed\" data-ed=\"" + x.id + "\" aria-label=\"修改 " + esc(x.t) + "\">改</button></div>";
    }
    function byTs(a, b) { return String(a.ts).localeCompare(String(b.ts)); }
    todo.sort(byTs); done.sort(byTs);
    $("todo").innerHTML = todo.length ? todo.map(row).join("") : "<p class=\"empty\">" + (items.length ? "全部買齊了 🎉" : "清單還是空的。從下面的北海道必買點一下，或自己加一項。") + "</p>";
    $("boughtBox").hidden = !done.length;
    $("boughtSum").textContent = "已買 " + done.length + " 項";
    $("bought").innerHTML = done.map(row).join("");

    var have = {};
    items.forEach(function (x) { have[x.t] = 1; });
    $("picks").innerHTML = PICKS.map(function (g) {
      return "<div class=\"grp\">" + esc(g[0]) + "</div><div class=\"chips\">" + g[1].map(function (t) {
        return "<button type=\"button\" class=\"chip\" data-pick=\"" + esc(t) + "\" aria-pressed=\"" + !!have[t] + "\">" + esc(t) + "</button>";
      }).join("") + "</div>";
    }).join("");
    paintSync();
  }

  function toast(t) { var el = $("toast"); el.textContent = t; clearTimeout(toast.t); toast.t = setTimeout(function () { el.textContent = ""; }, 2200); }

  document.addEventListener("click", function (e) {
    var ck = e.target.closest("[data-ck]"), ed = e.target.closest("[data-ed]"), pk = e.target.closest("[data-pick]");
    if (ck) { var id = ck.dataset.ck, it = list.items[id]; if (it) change(id, Object.assign({}, it, { b: !it.b })); }
    else if (ed) openEdit(ed.dataset.ed);
    else if (pk) {
      var t = pk.dataset.pick, found = live().filter(function (x) { return x.t === t; })[0];
      if (found) { toast("「" + t + "」已經在清單裡"); return; }
      change(newId(), { t: t, p: 0, q: 1, w: "", b: false });
      toast("已加入「" + t + "」");
    }
  });

  $("addForm").onsubmit = function (e) {
    e.preventDefault();
    var t = $("aName").value.trim(), p = $("aPrice").value, q = $("aQty").value;
    if (!t) { $("aErr").textContent = "先寫要買什麼。"; $("aName").focus(); return; }
    if (p !== "" && !(+p >= 0)) { $("aErr").textContent = "價格要是數字。"; return; }
    $("aErr").textContent = "";
    change(newId(), { t: t.slice(0, 40), p: Math.round(+p || 0), q: Math.max(1, Math.min(99, Math.round(+q || 1))), w: $("aWhere").value.trim().slice(0, 24), b: false });
    $("aName").value = ""; $("aPrice").value = ""; $("aQty").value = "1"; $("aWhere").value = "";
    toast("已加入「" + t + "」");
  };

  function openEdit(id) {
    var it = list.items[id]; if (!it) return;
    editing = id;
    $("eName").value = it.t; $("ePrice").value = it.p || ""; $("eQty").value = it.q; $("eWhere").value = it.w; $("eErr").textContent = "";
    $("dlg").showModal();
  }
  $("editForm").onsubmit = function (e) {
    var t = $("eName").value.trim();
    if (!t) { e.preventDefault(); $("eErr").textContent = "品名不能空白。"; return; }
    var it = list.items[editing]; if (!it) return;
    change(editing, Object.assign({}, it, { t: t.slice(0, 40), p: Math.round(+$("ePrice").value || 0), q: Math.max(1, Math.min(99, Math.round(+$("eQty").value || 1))), w: $("eWhere").value.trim().slice(0, 24) }));
  };
  $("eCancel").onclick = function () { $("dlg").close(); };
  $("eDel").onclick = function () {
    var it = list.items[editing]; if (!it) return;
    if (!confirm("從清單刪掉「" + it.t + "」？")) return;
    change(editing, Object.assign({}, it, { del: 1 }));
    $("dlg").close();
  };

  /* ---------- 選名字 ---------- */
  function showGate() {
    $("main").hidden = true; $("who").hidden = true; $("gate").hidden = false;
    var seen = {}, opts = [];
    [].concat(load(NAMES_KEY, []), cloudNames, voters).forEach(function (n) { if (okName(n) && !seen[n.trim()]) { seen[n.trim()] = 1; opts.push(n.trim()); } });
    $("gateNames").innerHTML = opts.length ? opts.map(function (n) { return "<button type=\"button\" class=\"chip\" data-name=\"" + esc(n) + "\">" + esc(n) + "</button>"; }).join("") : "<span class=\"muted\">還沒有人登記名字，直接輸入就好。</span>";
    paintSync();
  }
  function setName(n) {
    if (!okName(n)) { $("gateErr").textContent = "名字 1 到 12 個字。"; return; }
    name = n.trim();
    try { localStorage.setItem(NAME_KEY, name); } catch (e) {}
    var names = load(NAMES_KEY, []); if (names.indexOf(name) < 0) { names.push(name); save(NAMES_KEY, names); }
    $("gateErr").textContent = ""; $("gateInput").value = "";
    openList(); render(); sync();
  }
  $("gateNames").onclick = function (e) { var b = e.target.closest("[data-name]"); if (b) setName(b.dataset.name); };
  $("gateOk").onclick = function () { setName($("gateInput").value); };
  $("gateInput").onkeydown = function (e) { if (e.key === "Enter") setName($("gateInput").value); };

  function loadVoters() {
    TripData.read(VOTES + "?t=" + Date.now(), { headers: { Accept: "application/vnd.github+json" }, cache: "no-store" })
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (j) {
        if (!j || !j.content) return;
        var v = JSON.parse(b64d(j.content)), out = [];
        if (v && typeof v === "object") Object.keys(v).forEach(function (k) { if (Array.isArray(v[k])) v[k].forEach(function (n) { if (okName(n) && out.indexOf(n.trim()) < 0) out.push(n.trim()); }); });
        voters = out; if (!name) showGate();
      }).catch(function () {});
  }

  if (name) openList();
  if (twdOn || !rate) fetchRate();
  render();
  if (name) sync();
  else { loadVoters(); readCloud().then(function (r) { cloudNames = Object.keys(r.data.lists).filter(okName); save(LS_CLOUD, cloudNames); if (!name) showGate(); }).catch(function () {}); }
})();
