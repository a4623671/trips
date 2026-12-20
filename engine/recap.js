/* 旅程回顧：讀共用排程（cruise-votes plan.json）和分帳本（images.json 的 splitbill），
   整理每天走過的點、跳過的點和花費。只讀不寫；計算沿用 split.js 的 SplitCore（類別、分攤、合併）。
   打開時抓最新；沒網路時用這支手機存過的排程（ok_plan_v1）、帳本（ok_split_doc_v1）或上次的回顧資料。 */
(function () {
  "use strict";
  var S = window.SplitCore;
  var API = "⟪data.api⟫";
  var RAW = "⟪data.rawBase⟫";
  var LS = "⟪ls⟫ok_recap_v1", LS_FX = "ok_split_fx_v1";
  var $ = function (id) { return document.getElementById(id); };
  var esc = function (s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); };

⟪block:recap-days⟫  var DAYNAME = {};
  DAYS.forEach(function (x) { DAYNAME[x.d] = x.name; });
  var WK = "日一二三四五六";
  var KIND = { food: ["吃", "k-food"], shop: ["買", "k-shop"], spot: ["逛", "k-spot"], feat: ["⟪recap.featLabel⟫", "k-feat"] };
  var CATC = { shop: "c-shop", food: "c-food", move: "c-move", fun: "c-fun", other: "c-other" };
  var PAL = ["#c4512f", "#2d68ad", "#9a6f0c", "#a3305f", "#1c7f66", "#5b7a19", "#7a5636", "#27819a"];

  function load(k) { try { return JSON.parse(localStorage.getItem(k) || "null"); } catch (e) { return null; } }
  function save(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} }
  function b64d(s) { return decodeURIComponent(escape(atob(String(s).replace(/\s/g, "")))); }
  function withTimeout(p, ms) { return Promise.race([p, new Promise(function (_, no) { setTimeout(function () { no(new Error("timeout")); }, ms); })]); }

  /* 讀共用檔：先走 travel-data Worker（TripData.read），不行再讀 GitHub raw（斷線時 sw.js 會給存下的那份） */
  function readShared(name) {
    var viaApi = window.TripData ? TripData.read(API + name + "?t=" + Date.now(), { headers: { Accept: "application/vnd.github+json" }, cache: "no-store" })
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (j) { return j && j.content ? JSON.parse(b64d(j.content)) : null; }) : Promise.resolve(null);
    return withTimeout(viaApi, 9000).catch(function () { return null; }).then(function (v) {
      if (v) return v;
      return withTimeout(fetch(RAW + name + "?t=" + Date.now(), { cache: "no-store" }).then(function (r) { return r.ok ? r.json() : null; }), 9000).catch(function () { return null; });
    });
  }

  function fmtY(x) { return "¥" + Math.round(x).toLocaleString("zh-TW"); }
  function fmtT(x) { return "NT$" + Math.round(x).toLocaleString("zh-TW"); }
  function md(d) { var p = d.split("-"); return +p[1] + "/" + +p[2]; }
  function wk(d) { var t = new Date(d + "T12:00:00"); return isNaN(t) ? "" : "週" + WK[t.getDay()]; }
  function mins(m) { m = +m || 0; if (!m) return ""; var h = Math.floor(m / 60), r = m % 60; return h ? h + " 小時" + (r ? " " + r + " 分" : "") : r + " 分"; }
  function cleanTitle(t) { return String(t || "").replace(/✅/g, "").replace(/\s+/g, " ").trim(); }
  function splitTitle(t) {
    var m = t.match(/^(.+?)（(.+)）$/);
    return m ? { main: m[1].trim(), sub: m[2].trim() } : { main: t, sub: "" };
  }

  /* ---------- 每天的點 ---------- */
  function stopsOf(plan, d) {
    var day = plan && plan.items && plan.items[d], out = [];
    if (!day || !day.slots) return out;
    ["morning", "afternoon", "evening"].forEach(function (k) {
      (day.slots[k] || []).forEach(function (o) { if (o && o.t) out.push(o); });
    });
    return out;
  }

  /* 路線示意：依經緯度排出相對位置。離得近的點會被拉開（距離開根號再微調），所以是示意圖、不照比例；
     跳過的點畫成空心灰點，太遠的跳過點不畫，免得把走過的點擠成一團 */
  function sketch(stops, label) {
    var all = stops.filter(function (o) { return isFinite(+o.lat) && isFinite(+o.lng) && +o.lat && +o.lng; });
    var went = all.filter(function (o) { return !o.skip; });
    if (went.length < 2) return "";
    var lat0 = went.reduce(function (s, o) { return s + +o.lat; }, 0) / went.length;
    var lng0 = went.reduce(function (s, o) { return s + +o.lng; }, 0) / went.length, kx = Math.cos(lat0 * Math.PI / 180);
    function raw(o) { var x = (+o.lng - lng0) * kx, y = -(+o.lat - lat0), r = Math.sqrt(x * x + y * y); var f = r ? Math.sqrt(r) / r : 0; return { x: x * f, y: y * f }; }
    var rw = went.map(raw), maxR = Math.max.apply(null, rw.map(function (p) { return Math.max(Math.abs(p.x), Math.abs(p.y)); }));
    var pts = all.map(function (o) { var q = raw(o); return { o: o, x: q.x, y: q.y }; })
      .filter(function (p) { return !p.o.skip || (Math.abs(p.x) <= maxR * 1.15 && Math.abs(p.y) <= maxR * 1.15); });
    var W = 320, H = 130, P = 18;
    var xs = pts.map(function (p) { return p.x; }), ys = pts.map(function (p) { return p.y; });
    var minX = Math.min.apply(null, xs), maxX = Math.max.apply(null, xs), minY = Math.min.apply(null, ys), maxY = Math.max.apply(null, ys);
    var sc = Math.min((W - 2 * P) / Math.max(maxX - minX, 1e-6), (H - 2 * P) / Math.max(maxY - minY, 1e-6));
    var offX = (W - (maxX - minX) * sc) / 2, offY = (H - (maxY - minY) * sc) / 2;
    pts.forEach(function (p) { p.x = offX + (p.x - minX) * sc; p.y = offY + (p.y - minY) * sc; });
    /* 互相推開，號碼圈不重疊 */
    for (var it = 0; it < 60; it++) {
      for (var i = 0; i < pts.length; i++) for (var j = i + 1; j < pts.length; j++) {
        var a = pts[i], b = pts[j], dx = b.x - a.x, dy = b.y - a.y, d = Math.sqrt(dx * dx + dy * dy), need = 22;
        if (d >= need) continue;
        if (d < 0.01) { dx = 1; dy = 0.3; d = 1.04; }
        var m = (need - d) / 2, ux = dx / d, uy = dy / d;
        a.x -= ux * m; a.y -= uy * m; b.x += ux * m; b.y += uy * m;
      }
      pts.forEach(function (p) { p.x = Math.min(W - 11, Math.max(11, p.x)); p.y = Math.min(H - 11, Math.max(11, p.y)); });
    }
    var line = pts.filter(function (p) { return !p.o.skip; }).map(function (p, i) { return (i ? "L" : "M") + p.x.toFixed(1) + " " + p.y.toFixed(1); }).join(" ");
    var n = 0, dots = pts.map(function (p) {
      if (p.o.skip) return '<circle class="sk" cx="' + p.x.toFixed(1) + '" cy="' + p.y.toFixed(1) + '" r="5"/>';
      n++;
      return '<g class="pt"><circle cx="' + p.x.toFixed(1) + '" cy="' + p.y.toFixed(1) + '" r="9"/><text x="' + p.x.toFixed(1) + '" y="' + (p.y + 3.6).toFixed(1) + '">' + n + "</text></g>";
    });
    /* 第 1 站畫在最上層 */
    return '<svg class="map" viewBox="0 0 ' + W + " " + H + '" role="img" aria-label="' + esc(label) + '"><path class="rt" d="' + line + '"/>' + dots.reverse().join("") + "</svg>";
  }

  function renderDays(plan, daySpend) {
    var visited = 0, skipped = 0;
    var html = DAYS.map(function (D) {
      var stops = stopsOf(plan, D.d), n = 0;
      var went = stops.filter(function (o) { return !o.skip; });
      if (D.jp) { visited += went.length; skipped += stops.length - went.length; }
      var items = stops.map(function (o) {
        var t = splitTitle(cleanTitle(o.t)), k = KIND[o.kind] || ["點", "k-spot"];
        if (o.skip) return '<li class="st skip"><span class="no" aria-hidden="true">–</span><span class="kd ' + k[1] + '">' + k[0] + '</span><span class="nm"><b>' + esc(t.main) + "</b>" + (t.sub ? "<small>" + esc(t.sub) + "</small>" : "") + '</span><span class="tg">沒去</span></li>';
        n++;
        return '<li class="st"><span class="no" aria-hidden="true">' + n + '</span><span class="kd ' + k[1] + '">' + k[0] + '</span><span class="nm"><b>' + esc(t.main) + "</b>" + (t.sub ? "<small>" + esc(t.sub) + "</small>" : "") + '</span><span class="du">' + esc(mins(o.min)) + "</span></li>";
      }).join("");
      var sp = daySpend[D.d];
      var spend = sp ? '<p class="dsp"><span>這天記帳</span><b>' + fmtY(sp.amt) + "</b><span>" + sp.n + " 筆，" + esc(sp.top) + "最多</span></p>" : "";
      var skipNote = stops.length > went.length ? '<p class="skn">排程上有 ' + (stops.length - went.length) + " 個點標了跳過，灰色那幾個。</p>" : "";
      return '<article class="day" id="d' + D.d.slice(-2) + '"><header class="dh"><div class="dd"><b>' + md(D.d) + "</b><span>" + wk(D.d) + "</span></div><div><h3>" + esc(D.name) + "</h3>"
        + '<p class="dm">' + (D.jp ? "走了 " + went.length + " 個點" : esc(D.note || "")) + "</p></div></header>"
        + (D.jp ? (function (svg) { return svg ? svg + '<p class="mcap">路線示意，不照比例' + (stops.length > went.length ? "；灰圈是跳過的點" : "") + "</p>" : ""; })(sketch(stops, D.name + "走過的路線示意，" + went.length + " 個點")) : "")
        + (items ? '<ol class="stops">' + items + "</ol>" : "")
        + skipNote + spend + "</article>";
    }).join("");
    $("days").innerHTML = html;
    return { visited: visited, skipped: skipped };
  }

  /* ---------- 花費 ---------- */
  function ledger(doc) {
    var ents = S.liveEntries(doc).filter(function (e) { return !e.stl; });
    var names = [];
    ents.forEach(function (e) { [e.payer].concat(Object.keys(e.parts || {})).forEach(function (n) { if (n && names.indexOf(n) < 0) names.push(n); }); });
    /* 顏色跟分帳頁一樣：帳本外自動加進來的人在前，再依加入順序 */
    var mem = S.liveMembers(doc), order = names.filter(function (n) { return mem.indexOf(n) < 0; }).concat(mem.filter(function (n) { return names.indexOf(n) >= 0; }));
    var colors = {};
    order.forEach(function (n, i) { colors[n] = PAL[i % PAL.length]; });
    return { ents: ents, people: order, colors: colors };
  }

  function catName(c) { var x = S.CATS.filter(function (z) { return z[0] === c; })[0]; return x ? x[1] : "其他"; }

  function renderSpend(L, fx) {
    var ents = L.ents.filter(function (e) { return e.cur === "JPY"; }), other = L.ents.length - ents.length;
    if (!ents.length) { $("spend").innerHTML = '<p class="empty">帳本還讀不到，連上網路後再打開一次。</p>'; return {}; }
    var tot = 0, cat = {}, cnt = {}, day = {}, paid = {}, mine = {}, twd = 0, twdMiss = 0;
    ents.forEach(function (e) {
      var c = S.catOf(e);
      tot += e.amt; cat[c] = (cat[c] || 0) + e.amt; cnt[c] = (cnt[c] || 0) + 1;
      var dk = e.date || "";
      day[dk] = day[dk] || { amt: 0, n: 0, cat: {} };
      day[dk].amt += e.amt; day[dk].n++; day[dk].cat[c] = (day[dk].cat[c] || 0) + e.amt;
      paid[e.payer] = (paid[e.payer] || 0) + e.amt;
      var s = S.shares(e);
      Object.keys(s).forEach(function (n) { mine[n] = (mine[n] || 0) + s[n]; });
      var r = fx && (fx[e.date] || S.fxPick(fx, e.date));
      if (r && r.JPY > 0) twd += e.amt * r.JPY; else twdMiss++;
    });
    var cats = S.CATS.map(function (x) { return x[0]; }).filter(function (c) { return cnt[c]; }).sort(function (a, b) { return cat[b] - cat[a]; });
    var pct = function (v) { return tot > 0 ? Math.round(v / tot * 100) : 0; };
    var people = L.people.filter(function (n) { return paid[n] || mine[n]; });
    var maxP = Math.max.apply(null, people.map(function (n) { return Math.max(mine[n] || 0, paid[n] || 0); }).concat([1]));
    var dayKeys = Object.keys(day).sort(), maxD = Math.max.apply(null, dayKeys.map(function (k) { return day[k].amt; }).concat([1]));

    var h = '<div class="tot"><div><span class="lb">整趟記帳</span><b>' + fmtY(tot) + "</b>"
      + (twd && !twdMiss ? '<span class="tw">約 ' + fmtT(twd) + "</span>" : "") + "</div>"
      + '<p>' + ents.length + " 筆，" + people.length + " 個人分" + (twd && !twdMiss ? "。台幣用每筆那天的匯率換算" : "") + "</p></div>"
      + '<h3 class="sh">花在哪裡</h3><div class="cbar" aria-hidden="true">' + cats.map(function (c) { return '<i class="' + CATC[c] + '" style="flex-grow:' + cat[c] + '"></i>'; }).join("") + "</div>"
      + '<ul class="rows">' + cats.map(function (c) {
        return '<li><i class="sw ' + CATC[c] + '" aria-hidden="true"></i><span class="rn">' + catName(c) + "<small>" + cnt[c] + ' 筆</small></span><b>' + fmtY(cat[c]) + '</b><span class="rp">' + pct(cat[c]) + "%</span></li>";
      }).join("") + "</ul>"
      + '<h3 class="sh">每天花多少</h3><ul class="bars">' + dayKeys.map(function (k) {
        return '<li><span class="bl">' + (k ? md(k) : "沒填日期") + "<small>" + esc(DAYNAME[k] || "") + '</small></span><span class="bt"><i style="width:' + (day[k].amt / maxD * 100).toFixed(1) + '%"></i></span><b>' + fmtY(day[k].amt) + "</b></li>";
      }).join("") + "</ul>"
      + '<h3 class="sh">每個人</h3><p class="hint">「自己的份」是分到自己頭上的錢，「先付」是當下掏錢的金額，差額已經在分帳頁結清。</p><ul class="ppl">' + people.map(function (n) {
        var c = L.colors[n] || "#6b7785";
        return '<li style="--c:' + c + '"><span class="av" aria-hidden="true">' + esc(Array.from(n)[0]) + '</span><span class="pnm">' + esc(n) + "</span>"
          + '<span class="pb"><span class="pr"><i class="me" style="width:' + ((mine[n] || 0) / maxP * 100).toFixed(1) + '%"></i></span><span class="pr"><i class="pd" style="width:' + ((paid[n] || 0) / maxP * 100).toFixed(1) + '%"></i></span></span>'
          + '<span class="pv"><b>' + fmtY(mine[n] || 0) + "</b><small>先付 " + fmtY(paid[n] || 0) + "</small></span></li>";
      }).join("") + "</ul>"
      + '<p class="lgd"><span><i class="me"></i>自己的份</span><span><i class="pd"></i>先付</span></p>'
      + (other ? '<p class="hint">另有 ' + other + " 筆不是日圓，沒算進上面。</p>" : "");
    $("spend").innerHTML = h;

    /* 給每天的小計用：這天最多的類別 */
    var daySpend = {};
    dayKeys.forEach(function (k) {
      var top = Object.keys(day[k].cat).sort(function (a, b) { return day[k].cat[b] - day[k].cat[a]; })[0];
      daySpend[k] = { amt: day[k].amt, n: day[k].n, top: catName(top) };
    });

    /* 下次參考：全部從帳本算出來 */
    var notes = [];
    if (cats[0]) notes.push(catName(cats[0]) + "佔最多，" + pct(cat[cats[0]]) + "%（" + fmtY(cat[cats[0]]) + "）。");
    var big = ents.slice().sort(function (a, b) { return b.amt - a.amt; })[0];
    if (big) notes.push("最大一筆是「" + esc(big.title) + "」" + fmtY(big.amt) + "。");
    if (cnt.move) {
      var taxi = ents.filter(function (e) { return S.catOf(e) === "move" && /計程車|taxi|タクシー/i.test(e.title || ""); });
      notes.push("交通 " + cnt.move + " 筆共 " + fmtY(cat.move) + (taxi.length === cnt.move ? "，全部是計程車" : taxi.length ? "，其中 " + taxi.length + " 筆是計程車" : "") + "。");
    }
    var topDay = dayKeys.slice().sort(function (a, b) { return day[b].amt - day[a].amt; })[0];
    if (topDay) notes.push("花最多的一天是 " + md(topDay) + (DAYNAME[topDay] ? " " + DAYNAME[topDay] : "") + "，" + fmtY(day[topDay].amt) + "。");
    var portDays = dayKeys.filter(function (k) { return DAYS.some(function (D) { return D.d === k && D.jp; }); });
    if (portDays.length && people.length) {
      var portSum = portDays.reduce(function (s, k) { return s + day[k].amt; }, 0);
      notes.push("⟪recap.jpDaysLabel⟫平均每人每天約 " + fmtY(portSum / portDays.length / people.length) + "（記進帳本的部分）。");
    }
    $("notes").innerHTML = notes.map(function (t) { return "<li>" + t + "</li>"; }).join("");
    $("notesBox").hidden = !notes.length;

    return { daySpend: daySpend, tot: tot, n: ents.length };
  }

  /* ---------- 匯率：跟分帳頁共用同一份手機快取，缺哪天才去抓 ---------- */
  function fxFetch(date) {
    var urls = ["https://cdn.jsdelivr.net/npm/@fawazahmed0/currency-api@" + date + "/v1/currencies/twd.json",
      "https://" + date + ".currency-api.pages.dev/v1/currencies/twd.json"];
    function next(i) {
      if (i >= urls.length) return Promise.resolve(null);
      return withTimeout(fetch(urls[i], { cache: "no-store" }).then(function (r) { if (!r.ok) throw 0; return r.json(); }), 8000)
        .then(function (j) { var r = S.fxFromTwd(j); if (!r) throw 0; return r; }).catch(function () { return next(i + 1); });
    }
    return next(0);
  }
  function fxEnsure(dates) {
    var cache = load(LS_FX) || {};
    if (typeof cache !== "object") cache = {};
    var miss = dates.filter(function (d) { return d && !cache[d]; });
    if (!miss.length || navigator.onLine === false) return Promise.resolve(cache);
    return Promise.all(miss.map(fxFetch)).then(function (rs) {
      var fresh = load(LS_FX) || {};
      rs.forEach(function (r) { if (r && r.d) fresh[r.d] = r; });
      save(LS_FX, fresh);
      return fresh;
    });
  }

  /* ---------- 組起來 ---------- */
  var state = { plan: null, bill: null, ts: 0, live: false, loading: true };
  function localBill() {
    return S.merge(load("⟪ls⟫ok_split_doc_v1"), load("⟪ls⟫ok_split_pending_v1"));
  }
  function paint(fx) {
    var doc = S.merge(state.bill, load("⟪ls⟫ok_split_pending_v1"));
    var L = ledger(doc);
    var sp = renderSpend(L, fx || load(LS_FX));
    var dv = renderDays(state.plan, sp.daySpend || {});
    $("stStops").textContent = dv.visited || "–";
    $("stSkip").textContent = dv.skipped ? "另有 " + dv.skipped + " 個跳過" : "";
    $("stSpend").textContent = sp.tot ? fmtY(sp.tot) : "–";
    var when = state.ts ? new Date(state.ts) : null;
    $("src").textContent = state.loading ? "正在抓最新的排程和帳本…" : state.live ? "資料剛剛從共用排程和分帳本抓的，之後有人補帳，重新打開就會更新。"
      : when ? "現在連不上網路，先顯示 " + (when.getMonth() + 1) + "/" + when.getDate() + " " + String(when.getHours()).padStart(2, "0") + ":" + String(when.getMinutes()).padStart(2, "0") + " 存在這支手機的資料。"
      : "現在讀不到共用資料，連上網路後再打開一次。";
    return L;
  }

  function start() {
    var cached = load(LS);
    if (cached && cached.plan) { state.plan = cached.plan; state.bill = cached.bill; state.ts = cached.ts; }
    else {
      var p = load("⟪ls⟫ok_plan_v1");
      if (p && p.p) { state.plan = p.p; state.ts = p.ts || 0; }
      state.bill = localBill();
    }
    if (state.plan || state.bill) paint();
    Promise.all([readShared("plan.json"), readShared("images.json")]).then(function (r) {
      var plan = r[0] && r[0].items ? r[0] : null, img = r[1];
      var bill = img && typeof img === "object" && img.splitbill ? S.merge(img.splitbill, null) : null;
      state.loading = false;
      if (plan) state.plan = plan;
      if (bill) state.bill = bill;
      if (plan && bill) { state.live = true; state.ts = Date.now(); save(LS, { ts: state.ts, plan: plan, bill: bill }); }
      if (!state.bill) state.bill = localBill();
      var L = paint();
      var dates = []; L.ents.forEach(function (e) { if (e.date && dates.indexOf(e.date) < 0) dates.push(e.date); });
      return fxEnsure(dates).then(function (fx) { paint(fx); });
    }).catch(function () { state.loading = false; paint(); });
  }
  start();
})();
