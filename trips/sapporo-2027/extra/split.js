/* 分帳：帳本存在共用資料區 cruise-votes/images.json 的 "splitbill" 欄位。
   同步服務（travel-data Worker）只開放固定幾個檔案，沒有獨立的分帳檔，所以暫放在 images.json；
   guide.html 讀 images.json 時只認得卡片編號（像 naha#3），"splitbill" 對不到卡片會直接略過。
   之後同步服務若加了自己的分帳檔，只要改下面的 API 網址與 SLOT。 */
(function () {
  "use strict";
  var API = "https://api.github.com/repos/a4623671/cruise-votes/contents/trips/sapporo-2027/images.json";
  var SLOT = "splitbill";
  var CURS = { JPY: "日圓", TWD: "台幣", USD: "美元" };
  var SYM = { JPY: "¥", TWD: "NT$", USD: "US$" };

  /* ---------- 純計算（測試會直接呼叫） ---------- */
  function empty() { return { v: 1, members: {}, rates: { ts: "", JPY: 0, USD: 0 }, settle: { ts: "", cur: "JPY" }, entries: {} }; }
  function norm(doc) {
    var d = empty();
    if (!doc || typeof doc !== "object") return d;
    if (doc.members && typeof doc.members === "object") d.members = Object.assign({}, doc.members);
    if (doc.rates && typeof doc.rates === "object") d.rates = Object.assign(d.rates, doc.rates);
    if (doc.settle && typeof doc.settle === "object") d.settle = Object.assign(d.settle, doc.settle);
    if (doc.entries && typeof doc.entries === "object") d.entries = Object.assign({}, doc.entries);
    return d;
  }
  function newer(a, b) { return !a ? b : !b ? a : String(b.ts || "") > String(a.ts || "") ? b : a; }
  /* 兩份帳本合在一起：每筆帳、每個成員各自取較新的那份，所以兩支手機同時記帳不會蓋掉對方 */
  function merge(a, b) {
    a = norm(a); b = norm(b);
    var out = empty();
    [a.members, b.members].forEach(function (m) { Object.keys(m).forEach(function (k) { out.members[k] = newer(out.members[k], m[k]); }); });
    [a.entries, b.entries].forEach(function (m) { Object.keys(m).forEach(function (k) { out.entries[k] = newer(out.entries[k], m[k]); }); });
    out.rates = newer(a.rates, b.rates) || out.rates;
    out.settle = newer(a.settle, b.settle) || out.settle;
    return out;
  }
  function liveEntries(doc) {
    return Object.keys(doc.entries).map(function (k) { return doc.entries[k]; })
      .filter(function (e) { return e && !e.del && e.amt > 0 && e.payer; });
  }
  function liveMembers(doc) {
    return Object.keys(doc.members).filter(function (k) { return doc.members[k] && !doc.members[k].del; })
      .sort(function (x, y) { return String(doc.members[x].ts).localeCompare(String(doc.members[y].ts)); });
  }
  /* 一筆帳每個人該出多少（原幣別） */
  function shares(e) {
    var parts = e.parts || {}, names = Object.keys(parts).filter(function (n) { return +parts[n] > 0; }), out = {};
    if (!names.length) return out;
    if (e.mode === "amt") { names.forEach(function (n) { out[n] = +parts[n]; }); return out; }
    var w = names.map(function (n) { return e.mode === "shr" ? +parts[n] : 1; }), tot = w.reduce(function (s, x) { return s + x; }, 0);
    names.forEach(function (n, i) { out[n] = e.amt * w[i] / tot; });
    return out;
  }
  /* 換算：rates 是 1 單位外幣值多少台幣 */
  function rateOf(rates, cur) { return cur === "TWD" ? 1 : +rates[cur] || 0; }
  function convert(x, from, to, rates) {
    if (from === to) return x;
    var a = rateOf(rates, from), b = rateOf(rates, to);
    if (!a || !b) return NaN;
    return x * a / b;
  }
  /* rateFor(e)：這筆帳要用的匯率（每筆用它自己那天的匯率）；沒給就用帳本裡的匯率 */
  function balances(doc, cur, rateFor) {
    var bal = {}, missing = {};
    liveMembers(doc).forEach(function (n) { bal[n] = 0; });
    liveEntries(doc).forEach(function (e) {
      var k = convert(1, e.cur, cur, (rateFor && rateFor(e)) || doc.rates);
      if (isNaN(k)) { missing[e.cur === cur ? cur : (e.cur === "TWD" ? cur : e.cur)] = true; return; }
      bal[e.payer] = (bal[e.payer] || 0) + e.amt * k;
      var s = shares(e);
      Object.keys(s).forEach(function (n) { bal[n] = (bal[n] || 0) - s[n] * k; });
    });
    return { bal: bal, missing: Object.keys(missing) };
  }
  /* 最少轉帳：欠最多的先給收最多的 */
  function settle(bal, unit) {
    unit = unit || 1;
    var cr = [], db = [], pays = [], half = unit / 2;
    /* 用沒四捨五入的數字配對，只把每筆轉帳金額取整，避免差一塊錢 */
    Object.keys(bal).forEach(function (n) {
      var v = bal[n];
      if (v >= half) cr.push({ n: n, v: v }); else if (v <= -half) db.push({ n: n, v: -v });
    });
    cr.sort(function (a, b) { return b.v - a.v; }); db.sort(function (a, b) { return b.v - a.v; });
    var i = 0, j = 0;
    while (i < db.length && j < cr.length) {
      var x = Math.min(db[i].v, cr[j].v), amt = Math.round(x / unit) * unit;
      if (amt >= unit) pays.push({ from: db[i].n, to: cr[j].n, amt: Math.round(amt * 100) / 100 });
      db[i].v -= x; cr[j].v -= x;
      if (db[i].v < half) i++;
      if (cr[j].v < half) j++;
    }
    return pays;
  }
  /* 匯率快取 cache：{ "2026-12-10": { d, JPY, USD } }（1 單位外幣值多少台幣）。
     有那天的就用那天；沒有就用那天以前最近的一天；再沒有就用最早的一天 */
  function fxPick(cache, date) {
    var ds = Object.keys(cache || {}).filter(function (d) { var r = cache[d]; return r && r.JPY > 0 && r.USD > 0; }).sort();
    if (!ds.length) return null;
    var best = null;
    ds.forEach(function (d) { if (!date || d <= date) best = d; });
    return cache[best || ds[0]];
  }
  /* 匯率資料（以台幣為基準：1 台幣 = 多少外幣）換成 1 外幣 = 多少台幣 */
  function fxFromTwd(j) {
    var t = j && j.twd, jp = t && +t.jpy, us = t && +t.usd;
    if (!(jp > 0 && us > 0) || !/^\d{4}-\d{2}-\d{2}$/.test(j.date || "")) return null;
    return { d: j.date, JPY: Math.round(1e6 / jp) / 1e6, USD: Math.round(1e4 / us) / 1e4 };
  }
  /* 類別：沒自己選時依名稱猜（交通先猜，免得「去唐吉軻德的計程車」被當購物） */
  var CATS = [["food", "餐飲", "🍣"], ["move", "交通", "🚕"], ["shop", "購物", "🛍️"], ["fun", "玩樂", "🎟️"], ["other", "其他", "📦"]];
  var CAT_RE = [
    /* 名稱像景點或店家的先認，免得「雪上摩托車」被當交通、「白色戀人公園」被當購物 */
    ["fun", /滑雪|雪板|雪具|雪票|雪場|リフト|lift|纜車|ロープウェイ|ゴンドラ|雪上|摩托車|香蕉船|雪筏|泛舟|騎馬|溜冰|冰釣|冰村|冰濤|雪燈|溫泉(?!蛋)|泡湯|動物園|白色戀人公園|遊樂|課程|教練|展望|夜景/i],
    ["food", /成吉思汗|ジンギスカン|咖[哩喱]|カレー|啤酒|ビール|市場|拉麵|ラーメン|丼|螃蟹|蟹|海膽|生蠔|牡蠣|扇貝|鍋|定食|自助餐|buffet|霜淇淋|牛奶/i],
    ["move", /\bJR|計程車|的士|taxi|uber|タクシー|巴士|公車|バス|電車|單軌|モノレール|ゆいレール|地鐵|地下鉄|新幹線|特急|エアポート|suica|kitaca|接駁|包車|租車|雪胎|高速|過路費|\bETC\b|加油|ガソリン|停車|渡輪|船票|機票|車資|交通/i],
    ["fun", /門票|入場|水族館|體驗|浮潛|潛水|樂園|博物館|美術館|ticket|觀光|遊覽/i],
    ["shop", /白色戀人|royce|六花亭|北菓樓|letao|柳月|三方六|薯條三兄弟|哈密瓜果凍|outlet|暖暖包|冰爪|手套|毛帽|雪靴|唐吉|ドン|藥妝|伴手禮|紀念品|超市|超商|便利|7-?11|全家|lawson|seicomart|セコマ|購物|免稅|衣服|鞋|化妝|零食|保養|面膜|防曬|乳液|松本清|マツキヨ|3\s?coins?|daiso|大創|無印|muji|uniqlo|chiikawa|吉伊卡哇|thank\s?you\s?mart|mart|娃包|毛巾|玩偶|公仔|周邊|吊飾|文具|唐吉軻德/i],
    ["food", /\bA&?W\b|麥當勞|mcdonald|摩斯|吉野家|星巴克|starbucks|blue\s?seal|冰淇淋|布丁|tacos|塔可|辣椒油|醬油|調味|餐|飯|麵|燒|串|蝦|魚|肉|壽司|咖啡|飲料|茶|酒|冰|甜點|蛋糕|吃|喝|食|居酒屋|章魚|牛|豬|雞|披薩|漢堡|便當|早午|午茶/i]
  ];
  function guessCat(title) {
    var t = String(title || "");
    for (var i = 0; i < CAT_RE.length; i++) if (CAT_RE[i][1].test(t)) return CAT_RE[i][0];
    return "other";
  }
  function catOf(e) {
    var c = e && e.cat;
    return CATS.some(function (x) { return x[0] === c; }) ? c : guessCat(e && e.title);
  }
  /* 全部結清：把結算算出的每筆「誰給誰」記成一筆還款帳（付的人＝還錢的人，只算收錢的人的份），
     同一次結清共用一個 stl 編號，復原時整批標成刪除。原本的帳目一筆都不動。 */
  function settleEntries(pays, cur, batch, by, date) {
    return pays.map(function (p, i) {
      var parts = {}; parts[p.to] = p.amt;
      return { id: "s" + batch.replace(/\D/g, "") + i, ts: batch, created: batch, by: by || "", title: p.from + " 還給 " + p.to, amt: p.amt, cur: cur, date: date, payer: p.from, mode: "amt", parts: parts, stl: batch };
    });
  }
  /* 還款帳依結清批次分組，新的在前 */
  function stlBatches(ents) {
    var g = {};
    ents.forEach(function (e) { if (e.stl) (g[e.stl] = g[e.stl] || []).push(e); });
    return Object.keys(g).sort().reverse().map(function (k) { return { id: k, list: g[k] }; });
  }
  var core = { settleEntries: settleEntries, stlBatches: stlBatches, CATS: CATS, guessCat: guessCat, catOf: catOf, fxPick: fxPick, fxFromTwd: fxFromTwd, empty: empty, merge: merge, shares: shares, convert: convert, balances: balances, settle: settle, liveMembers: liveMembers, liveEntries: liveEntries };
  if (typeof module !== "undefined") { module.exports = core; return; }
  window.SplitCore = core;

  /* ---------- 畫面 ---------- */
  var LS_DOC = "hokkaido-2027:ok_split_doc_v1", LS_PEND = "hokkaido-2027:ok_split_pending_v1", NAME_KEY = "hokkaido_name_v1", NAMES_KEY = "hokkaido_names_v1";
  var $ = function (id) { return document.getElementById(id); };
  var esc = function (s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); };
  function load(k, d) { try { var v = JSON.parse(localStorage.getItem(k)); return v == null ? d : v; } catch (e) { return d; } }
  function save(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch (e) { return false; } }
  function now() { return new Date().toISOString(); }
  function uid() { return "e" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6); }
  function me() { try { return localStorage.getItem(NAME_KEY) || ""; } catch (e) { return ""; } }

  var remote = norm(load(LS_DOC, null));
  var pending = norm(load(LS_PEND, null));
  var hasPending = function () { return Object.keys(pending.entries).length || Object.keys(pending.members).length || pending.rates.ts || pending.settle.ts; };
  /* 成員：投過票、留過言的人自動算進來（不寫進帳本，刪掉時才記一筆刪除） */
  var LS_VOTERS = "hokkaido-2027:ok_split_voters_v1", voters = load(LS_VOTERS, []);
  if (!Array.isArray(voters)) voters = [];
  var view = function () {
    var d = merge(remote, pending);
    var mine = me(), auto = voters.slice();
    if (mine && auto.indexOf(mine) < 0) auto.unshift(mine);
    auto.forEach(function (n) { if (n && n.length <= 12 && !/[<>\x00-\x1f\x7f]/.test(n) && !d.members[n]) d.members[n] = { ts: "0", auto: 1 }; });
    return d;
  };
  var syncing = false, syncMsg = "", syncBad = false, lastOk = load("hokkaido-2027:ok_split_ok_v1", "");

  function change(fn) {
    fn(pending);
    save(LS_PEND, pending);
    render();
    sync();
    setTimeout(fxRefresh, 0);
  }

  /* 讀寫 images.json（GitHub contents 格式：base64 + sha） */
  function b64d(s) { return decodeURIComponent(escape(atob(String(s).replace(/\s/g, "")))); }
  function b64e(s) { return btoa(unescape(encodeURIComponent(s))); }
  function getFile() {
    return TripData.read(API + "?t=" + Date.now(), { headers: { Accept: "application/vnd.github+json" }, cache: "no-store" }).then(function (r) {
      if (r.status === 404) return { sha: null, data: {} };
      if (!r.ok) throw new Error("讀取失敗（" + r.status + "）");
      return r.json().then(function (j) {
        var data = {};
        try { data = JSON.parse(b64d(j.content)) || {}; } catch (e) { data = {}; }
        if (typeof data !== "object" || Array.isArray(data)) throw new Error("共用資料格式不對，先不寫入");
        return { sha: j.sha || null, data: data };
      });
    });
  }
  function putFile(data, sha) {
    var body = { message: "splitbill " + now(), content: b64e(JSON.stringify(data)) };
    if (sha) body.sha = sha;
    return TripData.write(API, { method: "PUT", headers: { Accept: "application/vnd.github+json", "Content-Type": "application/json" }, body: JSON.stringify(body) }).then(function (r) {
      if (r.status === 409 || r.status === 422) { var e = new Error("conflict"); e.conflict = true; throw e; }
      if (r.status === 401 || r.status === 403) { var a = new Error("需要通行碼才能送出"); a.auth = true; throw a; }
      if (!r.ok) throw new Error("送出失敗（" + r.status + "）");
      return r;
    });
  }
  function sync() {
    if (syncing) return;
    syncing = true; syncMsg = hasPending() ? "送出中…" : "更新中…"; syncBad = false; paintSync();
    var sent = norm(JSON.parse(JSON.stringify(pending)));
    function attempt(left) {
      return getFile().then(function (f) {
        var merged = merge(f.data[SLOT], sent);
        if (!hasPending()) return merged;
        var data = Object.assign({}, f.data); data[SLOT] = merged;
        return putFile(data, f.sha).then(function () { return merged; });
      }).catch(function (e) {
        if (e.conflict && left > 0) return attempt(left - 1);
        throw e;
      });
    }
    attempt(2).then(function (merged) {
      remote = merged; save(LS_DOC, remote);
      /* 送出期間又記的帳留著，下次再送 */
      var still = norm(pending);
      Object.keys(sent.entries).forEach(function (k) { if (still.entries[k] && still.entries[k].ts === sent.entries[k].ts) delete still.entries[k]; });
      Object.keys(sent.members).forEach(function (k) { if (still.members[k] && still.members[k].ts === sent.members[k].ts) delete still.members[k]; });
      if (still.rates.ts === sent.rates.ts) still.rates = empty().rates;
      if (still.settle.ts === sent.settle.ts) still.settle = empty().settle;
      pending = still; save(LS_PEND, pending);
      lastOk = now(); save("hokkaido-2027:ok_split_ok_v1", lastOk);
      setTimeout(fxRefresh, 0);
      syncMsg = ""; syncBad = false;
    }).catch(function (e) {
      syncBad = true;
      syncMsg = e.auth ? "需要通行碼才能送出" : (navigator.onLine === false ? "沒網路，先存在這支手機" : (e.message || "同步失敗"));
      if (e.auth && TripData.askKey && !sync.asked) { sync.asked = true; setTimeout(function () { if (TripData.askKey()) sync(); }, 50); }
    }).then(function () {
      syncing = false; render();
      if (!syncBad && hasPending()) sync();
    });
  }
  function okName(x) { return typeof x === "string" && !!x.trim() && x.length <= 12 && !/[<>\x00-\x1f\x7f]/.test(x); }
  function readShared(name) {
    return TripData.read("https://api.github.com/repos/a4623671/cruise-votes/contents/trips/sapporo-2027/" + name + "?t=" + Date.now(), { headers: { Accept: "application/vnd.github+json" }, cache: "no-store" })
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (j) { if (!j || !j.content) return null; try { return JSON.parse(b64d(j.content)); } catch (e) { return null; } })
      .catch(function () { return null; });
  }
  function loadVoters() {
    Promise.all([readShared("votes.json"), readShared("comments.json")]).then(function (r) {
      var v = r[0], c = r[1], seen = {}, list = [];
      function add(n) { if (okName(n) && !seen[n]) { seen[n] = 1; list.push(n.trim()); } }
      if (v && typeof v === "object") Object.keys(v).forEach(function (k) { if (Array.isArray(v[k])) v[k].forEach(add); });
      if (c && typeof c === "object") Object.keys(c).forEach(function (k) { if (Array.isArray(c[k])) c[k].forEach(function (x) { if (x) add(x.n); }); });
      if (!v && !c) return;
      voters = list; save(LS_VOTERS, voters); render();
    });
  }
  window.addEventListener("online", sync);
  window.addEventListener("trip-sync-settings-changed", function () { sync.asked = false; sync(); });
  document.addEventListener("visibilitychange", function () { if (!document.hidden) sync(); });

  function fmt(x, cur) {
    var d = cur === "JPY" ? 0 : cur === "TWD" ? 0 : 2;
    var v = Math.round(Math.abs(x) * Math.pow(10, d)) / Math.pow(10, d);
    return SYM[cur] + v.toLocaleString("zh-TW", { minimumFractionDigits: 0, maximumFractionDigits: d });
  }
  function paintSync() {
    var el = $("sync"), n = hasPending() ? (Object.keys(pending.entries).length) : 0;
    el.className = "sync" + (syncBad ? " err" : "");
    if (syncMsg) el.textContent = syncMsg + (syncBad && n ? "（" + n + " 筆）" : "");
    else if (lastOk) { var t = new Date(lastOk); el.textContent = "已同步 " + (t.getMonth() + 1) + "/" + t.getDate() + " " + t.getHours() + ":" + String(t.getMinutes()).padStart(2, "0"); }
    else el.textContent = "";
    el.onclick = syncBad ? function () { sync.asked = false; sync(); } : null;
  }

  /* 每個人一個固定顏色和頭像（名字第一個字），帳目、結算都用同一套 */
  var PAL = ["#c4512f", "#2d68ad", "#9a6f0c", "#a3305f", "#1c7f66", "#5b7a19", "#7a5636", "#27819a"], colors = {};
  function setColors(members, ents) {
    colors = {}; var i = 0;
    function put(n) { if (n && !colors[n]) colors[n] = PAL[i++ % PAL.length]; }
    members.forEach(put);
    ents.forEach(function (e) { put(e.payer); Object.keys(e.parts || {}).forEach(put); });
  }
  function colorOf(n) { return colors[n] || "#6b7785"; }
  function av(n, cls) { return '<span class="av' + (cls ? " " + cls : "") + '" style="--c:' + colorOf(n) + '" aria-hidden="true">' + esc(Array.from(String(n || "?"))[0]) + "</span>"; }

  function sumBy(list, fn) { var o = {}; list.forEach(function (e) { o[e.cur] = (o[e.cur] || 0) + (+fn(e) || 0); }); return o; }
  /* 台幣約略值：有自己填的回國匯率就用它（只存在這支手機），不然用最近一天的國際中間價 */
  var LS_TWD = "ok_split_twdrate_v1";
  function myRate() { var v = parseFloat(load(LS_TWD, "")); return v > 0 && v < 10 ? v : 0; }
  function twdRate() {
    var t = fxPick(fxCache, localDate()), m = myRate();
    if (m) return { JPY: m, USD: t ? t.USD : 0, src: "你填的匯率" };
    return t ? { JPY: t.JPY, USD: t.USD, src: t.d.slice(5).replace("-", "/").replace(/^0/, "").replace("/0", "/") + " 國際中間價" } : null;
  }
  function toTwd(x, cur) { var r = twdRate(); return cur === "TWD" ? x : r && r[cur] > 0 ? x * r[cur] : NaN; }
  function twdTag(x, cur) { if (cur === "TWD") return ""; var v = toTwd(x, cur); return isNaN(v) ? "" : '<small class="tw">≈ ' + fmt(v, "TWD") + "</small>"; }
  function twdSum(o) {
    var k = Object.keys(o); if (!k.length || (k.length === 1 && k[0] === "TWD")) return "";
    var t = 0; for (var i = 0; i < k.length; i++) { var v = toTwd(o[k[i]], k[i]); if (isNaN(v)) return ""; t += v; }
    return '<small class="tw">≈ ' + fmt(t, "TWD") + "</small>";
  }
  function fmtSum(o) { var k = Object.keys(o); return k.length ? k.map(function (c) { return fmt(o[c], c); }).join("＋") : "¥0"; }
  var LS_FILT = "hokkaido-2027:ok_split_filter_v1", filt = load(LS_FILT, {});
  if (!filt || typeof filt !== "object") filt = {};
  $("filters").onclick = function (ev) {
    var b = ev.target.closest("[data-fwho],[data-fday]"); if (!b) return;
    if (b.hasAttribute("data-fwho")) filt.who = b.dataset.fwho; else filt.day = b.dataset.fday;
    save(LS_FILT, filt); render();
  };
  $("who").onclick = function (ev) {
    var b = ev.target.closest("[data-fmode]"); if (!b) return;
    filt.mode = b.dataset.fmode; save(LS_FILT, filt); render();
  };
  var askSettle = false;
  $("settleAct").onclick = function (ev) {
    var b = ev.target.closest("[data-sa]"); if (!b) return;
    var a = b.dataset.sa;
    if (a === "ask") { askSettle = true; render(); return; }
    if (a === "no") { askSettle = false; render(); return; }
    if (a === "go") {
      askSettle = false;
      var doc = view(), cur = doc.settle.cur || "JPY", r = balances(doc, cur, rateFor), pays = settle(r.bal, cur === "USD" ? 0.01 : 1);
      if (!pays.length || r.missing.length) { render(); return; }
      var list = settleEntries(pays, cur, now(), me(), localDate());
      change(function (p) { list.forEach(function (e) { p.entries[e.id] = e; }); });
      return;
    }
    if (a === "undo") {
      var bid = b.dataset.batch, t = now();
      var batch = stlBatches(liveEntries(view())).filter(function (x) { return x.id === bid; })[0];
      if (!batch) return;
      change(function (p) { batch.list.forEach(function (e) { p.entries[e.id] = Object.assign({}, e, { del: true, ts: t }); }); });
    }
  };
  $("cats").onclick = function (ev) {
    var b = ev.target.closest("[data-fcat]"); if (!b) return;
    filt.cat = filt.cat === b.dataset.fcat ? "" : b.dataset.fcat; save(LS_FILT, filt); render();
  };
  function catInfo(k) { for (var i = 0; i < CATS.length; i++) if (CATS[i][0] === k) return CATS[i]; return CATS[CATS.length - 1]; }

  function render() {
    var doc = view(), cur = doc.settle.cur || "JPY", members = liveMembers(doc), ents = liveEntries(doc);
    setColors(members, ents);
    paintSync();
    document.querySelectorAll("[data-settle]").forEach(function (b) { b.setAttribute("aria-pressed", String(b.dataset.settle === cur)); });
    /* 結算 */
    var r = balances(doc, cur, rateFor), miss = $("rateMissing");
    miss.hidden = !r.missing.length;
    if (r.missing.length) miss.textContent = "有 " + r.missing.map(function (c) { return CURS[c]; }).join("、") + "的帳目還沒抓到匯率，先沒算進去。連上網路就會自動補上。";
    var pays = settle(r.bal, cur === "USD" ? 0.01 : 1);
    var tr = twdRate();
    $("settleNote").textContent = ents.length ? (cur === "TWD" ? "每筆用當天匯率換成台幣" : cur === "USD" ? "以美元計" : "以日圓計") : "";
    $("twdNote").hidden = !(ents.length && cur !== "TWD" && tr);
    if (tr) $("twdNote").textContent = "灰色小字是台幣約略值：1 日圓 ≈ " + tr.JPY.toFixed(4) + " 台幣（" + tr.src + "）";
    $("pays").innerHTML = !ents.length ? '<p class="empty">還沒有帳目。按右下「＋ 記一筆」開始。</p>' :
      !pays.length ? '<p class="empty">目前大家都扯平了。</p>' :
      pays.map(function (p) { return '<div class="pay">' + av(p.from) + '<span class="pn">' + esc(p.from) + '</span><span class="arw" aria-label="給">→</span>' + av(p.to) + '<span class="pn">' + esc(p.to) + '</span><span style="flex:1"></span><b class="amt">' + fmt(p.amt, cur) + twdTag(p.amt, cur) + "</b></div>"; }).join("");
    $("bals").innerHTML = Object.keys(r.bal).map(function (n) {
      var v = r.bal[n], rv = Math.round(v);
      return '<div class="bal"><span class="pn">' + av(n) + esc(n) + '</span><span class="' + (rv > 0 ? "pos" : rv < 0 ? "neg" : "") + '">' + (rv > 0 ? "該收 " : rv < 0 ? "該付 " : "") + fmt(v, cur) + (Math.abs(v) >= 10 ? twdTag(v, cur) : "") + "</span></div>";
    }).join("") || '<p class="empty">還沒有成員。</p>';
    /* 帳目，新的在上面，依日期分組 */
    /* 結清按鈕與還款紀錄（還款帳不列在下面的帳目、篩選和小計裡） */
    var batches = stlBatches(ents);
    ents = ents.filter(function (e) { return !e.stl; });
    var canSettle = pays.length && !r.missing.length;
    if (!canSettle) askSettle = false;
    $("settleAct").innerHTML = (canSettle ? (askSettle
        ? '<div class="sask"><p>把上面 ' + pays.length + ' 筆「誰給誰」都記成已還，結算會歸零。帳目不會刪，之後按「復原」就回來。</p><div class="srow"><button type="button" class="btn pri" data-sa="go">確定結清</button><button type="button" class="btn" data-sa="no">取消</button></div></div>'
        : '<button type="button" class="btn pri wide" data-sa="ask">全部結清</button>') : "")
      + batches.map(function (bt) {
        var t = new Date(bt.id), when = isNaN(t) ? "" : (t.getMonth() + 1) + "/" + t.getDate() + " " + String(t.getHours()).padStart(2, "0") + ":" + String(t.getMinutes()).padStart(2, "0");
        var who = bt.list[0].by;
        return '<div class="sdone"><div class="sh"><span>✓ ' + esc(when) + " 已結清" + (who ? "・" + esc(who) + " 按的" : "") + '</span><button type="button" class="btn sm" data-sa="undo" data-batch="' + esc(bt.id) + '">復原</button></div>'
          + bt.list.map(function (e) { var to = Object.keys(e.parts || {})[0]; return '<div class="sl">' + av(e.payer) + esc(e.payer) + ' <span class="arw">→</span> ' + av(to) + esc(to) + '<b class="amt">' + fmt(e.amt, e.cur) + twdTag(e.amt, e.cur) + "</b></div>"; }).join("") + "</div>";
      }).join("");
    ents.sort(function (a, b) { return String(b.date).localeCompare(String(a.date)) || String(b.created || b.ts).localeCompare(String(a.created || a.ts)); });
    var tot = {}; ents.forEach(function (e) { tot[e.cur] = (tot[e.cur] || 0) + e.amt; });
    $("cnt").textContent = ents.length ? ents.length + " 筆，共 " + Object.keys(tot).map(function (c) { return fmt(tot[c], c); }).join("＋") : "";
    /* 篩選：看哪一天、看誰（只記在這支手機） */
    var days = [];
    ents.forEach(function (e) { if (days.indexOf(e.date) < 0) days.push(e.date); });
    if (filt.day && days.indexOf(filt.day) < 0) filt.day = "";
    if (filt.who && !colors[filt.who]) filt.who = "";
    var fWho = filt.who, fDay = filt.day, fMode = filt.mode === "in" ? "in" : "paid";
    $("fWho").innerHTML = members.length > 1 ? '<button type="button" class="fc t" data-fwho="" aria-pressed="' + !fWho + '">所有人</button>' + members.map(function (n) {
      return '<button type="button" class="fc" data-fwho="' + esc(n) + '" aria-pressed="' + (fWho === n) + '">' + av(n) + esc(n) + "</button>";
    }).join("") : "";
    $("fDay").innerHTML = days.length > 1 ? '<button type="button" class="fc t" data-fday="" aria-pressed="' + !fDay + '">全部日期</button>' + days.map(function (d) {
      return '<button type="button" class="fc t" data-fday="' + esc(d) + '" aria-pressed="' + (fDay === d) + '">' + esc(dayLabel(d)) + "</button>";
    }).join("") : "";
    var inDay = ents.filter(function (e) { return !fDay || e.date === fDay; });
    var paidL = inDay.filter(function (e) { return e.payer === fWho; });
    var inL = inDay.filter(function (e) { return +shares(e)[fWho] > 0; });
    var shown = !fWho ? inDay : fMode === "in" ? inL : paidL;
    var whoBox = $("who");
    whoBox.hidden = !fWho;
    if (fWho) {
      var paid = sumBy(paidL, function (e) { return e.amt; }), owe = sumBy(inL, function (e) { return shares(e)[fWho]; }), diff = {};
      Object.keys(paid).concat(Object.keys(owe)).forEach(function (c) { diff[c] = (paid[c] || 0) - (owe[c] || 0); });
      /* 看整趟時，已結清的還款也算進差額 */
      var stlDone = 0;
      if (!fDay) batches.forEach(function (bt) { bt.list.forEach(function (e) {
        var to = Object.keys(e.parts || {})[0];
        if (e.payer === fWho) { diff[e.cur] = (diff[e.cur] || 0) + e.amt; stlDone++; }
        if (to === fWho) { diff[e.cur] = (diff[e.cur] || 0) - e.amt; stlDone++; }
      }); });
      var dv = Object.keys(diff).filter(function (c) { return Math.abs(diff[c]) >= 0.5; });
      var dTxt = !dv.length ? "剛好" : dv.map(function (c) { return (diff[c] > 0 ? "多付 " : "少付 ") + fmt(diff[c], c); }).join("、");
      var dTw = {}; dv.forEach(function (c) { dTw[c] = Math.abs(diff[c]); });
      whoBox.style.setProperty("--c", colorOf(fWho));
      whoBox.innerHTML = '<div class="wh">' + av(fWho, "lg") + "<b>" + esc(fWho) + "</b><span class=\"note\">" + (fDay ? esc(dayLabel(fDay)) : "整趟") + "</span></div>"
        + '<div class="nums"><div>自己掏錢<b>' + fmtSum(paid) + twdSum(paid) + "</b>" + paidL.length + ' 筆</div><div>自己該分<b>' + fmtSum(owe) + twdSum(owe) + "</b>" + inL.length + ' 筆有份</div><div>差額<b>' + esc(dTxt) + (dv.length === 1 ? twdSum(dTw) : "") + "</b>" + (dv.length ? (diff[dv[0]] > 0 ? "別人該補" : "該補給別人") : stlDone ? "已結清" : "不用補") + "</div></div>"
        + '<div class="seg" role="group" aria-label="列出哪些"><button type="button" data-fmode="paid" aria-pressed="' + (fMode === "paid") + '">' + esc(fWho) + " 付的 " + paidL.length + '</button><button type="button" data-fmode="in" aria-pressed="' + (fMode === "in") + '">有' + esc(fWho) + "的份 " + inL.length + "</button></div>";
    }
    /* 分類小計：跟著上面選的哪天、誰走；看「有X的份」時算他分到的錢 */
    var catBase = shown, catAmt = fWho && fMode === "in" ? function (e) { return +shares(e)[fWho] || 0; } : function (e) { return e.amt; };
    var cSum = {}, cCnt = {}, cTot = 0, cMiss = 0;
    catBase.forEach(function (e) {
      var k = convert(1, e.cur, cur, rateFor(e) || doc.rates);
      if (isNaN(k)) { cMiss++; return; }
      var c = catOf(e), v = catAmt(e) * k;
      cSum[c] = (cSum[c] || 0) + v; cCnt[c] = (cCnt[c] || 0) + 1; cTot += v;
    });
    var cKeys = CATS.map(function (x) { return x[0]; }).filter(function (c) { return cCnt[c]; }).sort(function (a, b) { return cSum[b] - cSum[a]; });
    if (filt.cat && !cCnt[filt.cat]) filt.cat = "";
    var fCat = filt.cat;
    $("cats").hidden = !cKeys.length;
    $("cats").innerHTML = !cKeys.length ? "" : '<div class="ch"><b>分類小計</b><span class="note">' + (fWho ? esc(fWho) + (fMode === "in" ? " 分到的" : " 付的") : "大家") + (fDay ? "・" + esc(dayLabel(fDay)) : "・整趟") + "</span></div>"
      + '<div class="cbar" aria-hidden="true">' + cKeys.map(function (c, i) { return '<i class="s' + i + '" style="flex-grow:' + Math.max(cSum[c], 0) + '"></i>'; }).join("") + "</div>"
      + cKeys.map(function (c, i) {
        var ci = catInfo(c), pct = cTot > 0 ? Math.round(cSum[c] / cTot * 100) : 0;
        return '<button type="button" class="crow" data-fcat="' + c + '" aria-pressed="' + (fCat === c) + '"><i class="s' + i + '" aria-hidden="true"></i><span class="ce" aria-hidden="true">' + ci[2] + '</span><span class="cn">' + ci[1] + '<small>' + cCnt[c] + ' 筆</small></span><b>' + fmt(cSum[c], cur) + '</b><span class="cp">' + pct + "%</span></button>";
      }).join("")
      + (cMiss ? '<p class="note">有 ' + cMiss + " 筆還沒抓到匯率，先沒算進去。</p>" : "")
      + (fCat ? '<p class="note">下面只列「' + catInfo(fCat)[1] + "」，再點一次取消。</p>" : '<p class="note">點一類就只看那一類。</p>');
    if (fCat) shown = shown.filter(function (e) { return catOf(e) === fCat; });
    $("list").classList.toggle("focus", !!fWho);
    var html = "", groups = {};
    shown.forEach(function (e) { (groups[e.date] = groups[e.date] || []).push(e); });
    days.forEach(function (d) {
      var g = groups[d]; if (!g) return;
      var sub = !fWho ? sumBy(g, function (e) { return e.amt; }) : fMode === "in" ? sumBy(g, function (e) { return shares(e)[fWho]; }) : sumBy(g, function (e) { return e.amt; });
      html += '<div class="day"><span>' + esc(dayLabel(d)) + "</span><small>" + g.length + " 筆・" + (fWho ? esc(fWho) + (fMode === "in" ? " 分 " : " 付 ") : "") + fmtSum(sub) + "</small></div>";
      g.forEach(function (e) {
        var s = shares(e), who = Object.keys(s), self = who.indexOf(e.payer) >= 0;
        var how = who.length === 1 ? "全部算 " + who[0] + " 的"
          : e.mode === "eq" ? (who.length === members.length && members.length > 1 ? "全員平分" : who.length + " 人平分")
          : e.mode === "shr" ? "按份數 " + who.map(function (n) { return n + " " + (+e.parts[n]); }).join("：")
          : "各自金額";
        var tks = who.map(function (n) {
          return '<span class="tk' + (n === fWho ? " hl" : "") + '" style="--c:' + colorOf(n) + '" title="' + esc(n) + " 分 " + fmt(s[n], e.cur) + '">' + av(n) + '<span class="sr">' + esc(n) + " 分</span>" + fmt(s[n], e.cur) + "</span>";
        }).join("");
        var bar = who.map(function (n) { return '<i style="flex-grow:' + (+s[n] || 0) + ";--c:" + colorOf(n) + '"></i>'; }).join("");
        html += '<div class="ent' + (pending.entries[e.id] ? " wait" : "") + '"><div class="t"><span class="ti">' + esc(e.title || "（沒寫名稱）") + '</span><span class="am">' + fmt(e.amt, e.cur) + '</span></div>'
          + '<div class="flow"><span class="lb">付</span><div class="pr' + (e.payer === fWho ? " hl" : "") + '">' + av(e.payer, "lg") + "<b>" + esc(e.payer) + '</b><span class="note">' + (self ? "先付全額" : "代墊，自己沒分") + "</span></div>"
          + '<span class="lb">分</span><div class="tks">' + (tks || '<span class="note">沒選分攤的人</span>') + "</div>"
          + (who.length > 1 ? '<span></span><div class="bar" aria-hidden="true">' + bar + "</div>" : "") + "</div>"
          + itemsHtml(e.items, e.cur, true)
          + '<div class="ft"><span class="m">' + catInfo(catOf(e))[2] + " " + catInfo(catOf(e))[1] + "・" + esc(how) + (e.by ? "・" + esc(e.by) + " 記" : "") + '</span><button class="btn sm" type="button" data-edit="' + esc(e.id) + '">修改</button></div></div>';

      });
    });
    $("list").innerHTML = html || (ents.length ? '<p class="empty">' + (fWho ? esc(fWho) + (fMode === "in" ? " 沒有分到" : " 沒有付過") : "沒有") + (fDay ? "這天的" : "") + (fCat ? "「" + catInfo(fCat)[1] + "」" : "") + "帳目。</p>" : '<p class="empty">還沒有帳目。</p>');
    /* 成員 */
    var used = {}; ents.forEach(function (e) { used[e.payer] = 1; Object.keys(e.parts || {}).forEach(function (n) { used[n] = 1; }); });
    $("members").innerHTML = members.map(function (n) {
      return '<button type="button" class="chip" data-member="' + esc(n) + '" aria-pressed="' + (n === me()) + '" title="' + (used[n] ? "有帳目，不能刪" : "點一下可刪除") + '">' + esc(n) + (n === me() ? "（我）" : "") + "</button>";
    }).join("") || '<p class="empty">先加入一起出遊的人。</p>';
    $("members").dataset.used = JSON.stringify(Object.keys(used));
    /* 匯率（自動） */
    var today = fxPick(fxCache, localDate());
    $("fxNow").innerHTML = today ? "1 日圓 ≈ <b>" + today.JPY.toFixed(4) + "</b> 台幣　1 美元 ≈ <b>" + today.USD.toFixed(2) + "</b> 台幣<br><small>" + esc(dayLabel(today.d)) + " 的匯率</small>"
      : (fxLoading ? "抓匯率中…" : "還沒抓到匯率，連上網路就會自動抓。");
    var mr = myRate();
    if (document.activeElement !== $("myRate")) $("myRate").value = mr ? String(mr) : "";
    $("myRateClr").hidden = !mr;
  }
  $("myRate").addEventListener("change", function () {
    var v = parseFloat(this.value);
    save(LS_TWD, v > 0 && v < 10 ? String(v) : ""); render();
  });
  $("myRateClr").onclick = function () { save(LS_TWD, ""); $("myRate").value = ""; render(); };
  function dayLabel(d) {
    if (!d) return "沒填日期";
    var p = d.split("-"), w = "日一二三四五六"[new Date(+p[0], +p[1] - 1, +p[2]).getDay()];
    return (+p[1]) + "/" + (+p[2]) + "（" + w + "）";
  }

  /* ---------- 成員、匯率、結算幣別 ---------- */
  function addMember(n) {
    n = String(n || "").trim();
    if (!n || n.length > 12 || /[<>\x00-\x1f\x7f]/.test(n)) return false;
    if (liveMembers(view()).indexOf(n) >= 0) return true;
    change(function (p) { p.members[n] = { ts: now() }; });
    return true;
  }
  $("addMember").onclick = function () { var i = $("newMember"); if (addMember(i.value)) i.value = ""; else i.focus(); };
  $("newMember").onkeydown = function (e) { if (e.key === "Enter") { e.preventDefault(); $("addMember").click(); } };
  $("members").onclick = function (e) {
    var b = e.target.closest("[data-member]"); if (!b) return;
    var n = b.dataset.member, used = JSON.parse($("members").dataset.used || "[]");
    if (used.indexOf(n) >= 0) { alert(n + " 還有帳目，先把相關帳目改掉才能刪。"); return; }
    if (!confirm("把 " + n + " 從成員刪掉？")) return;
    change(function (p) { p.members[n] = { ts: now(), del: true }; });
  };
  /* ---------- 匯率：自動抓每筆帳那天的匯率（不用手動填） ----------
     來源：fawazahmed0 currency-api（每天一份，可查過去日期）；抓不到再用 open.er-api.com 的最新匯率。
     存在這支手機，沒網路時用最近抓過的那天。 */
  var LS_FX = "ok_split_fx_v1", fxCache = load(LS_FX, {}), fxLoading = false, fxTried = {};
  if (!fxCache || typeof fxCache !== "object") fxCache = {};
  function rateFor(e) {
    /* 抓不到時回 null，改用帳本裡以前手動填過的匯率（如果有） */
    return fxCache[e.date] || fxPick(fxCache, e.date) || null;
  }
  function getJson(u) { return fetch(u, { cache: "no-store" }).then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); }); }
  function fxFetch(date) {
    var tag = date || "latest";
    var tries = [
      "https://cdn.jsdelivr.net/npm/@fawazahmed0/currency-api@" + tag + "/v1/currencies/twd.json",
      "https://" + tag + ".currency-api.pages.dev/v1/currencies/twd.json"
    ];
    function next(i) {
      if (i >= tries.length) return Promise.reject(new Error("fx"));
      return getJson(tries[i]).then(function (j) { var r = fxFromTwd(j); if (!r) throw new Error("bad"); return r; }).catch(function () { return next(i + 1); });
    }
    return next(0);
  }
  function fxLatestBackup() {
    return getJson("https://open.er-api.com/v6/latest/TWD").then(function (j) {
      if (!j || j.result !== "success" || !j.rates) throw new Error("bad");
      var d = new Date((+j.time_last_update_unix || 0) * 1000), day = isNaN(d) || !+j.time_last_update_unix ? localDate() : d.toISOString().slice(0, 10);
      return fxFromTwd({ date: day, twd: { jpy: j.rates.JPY, usd: j.rates.USD } });
    });
  }
  function fxStore(r) { if (r && r.d) { fxCache[r.d] = r; save(LS_FX, fxCache); } return r; }
  /* 需要的日期：今天＋每筆帳的日期；已經有那天的就不再抓（今天的每次開頁面都更新一次） */
  function fxRefresh() {
    if (navigator.onLine === false) { render(); return; }
    var today = localDate(), want = {};
    want[today] = 1;
    liveEntries(view()).forEach(function (e) { if (e.date && e.date < today && e.cur !== "TWD") want[e.date] = 1; });
    var jobs = Object.keys(want).filter(function (d) { return (d === today || !fxCache[d]) && !fxTried[d]; });
    if (!jobs.length) return;
    fxLoading = true; render();
    Promise.all(jobs.map(function (d) {
      fxTried[d] = 1;
      /* 今天的那份可能還沒出，先抓最新的 */
      var p = d === today ? fxFetch(null).catch(fxLatestBackup) : fxFetch(d).catch(function () { return null; });
      return p.then(fxStore).catch(function () { return null; });
    })).then(function () { fxLoading = false; render(); });
  }
  window.addEventListener("online", function () { fxTried = {}; fxRefresh(); });
  document.querySelectorAll("[data-settle]").forEach(function (b) {
    b.onclick = function () { var c = b.dataset.settle; change(function (p) { p.settle = { ts: now(), cur: c }; }); };
  });

  /* ---------- 記一筆／修改 ---------- */
  var editing = null, mode = "eq", parts = {};
  function openForm(id) {
    var doc = view(), members = liveMembers(doc);
    if (!members.length) {
      var n = me() || prompt("先加入一起出遊的人。你的名字是？");
      if (!n || !addMember(n)) return;
      doc = view(); members = liveMembers(doc);
    }
    var e = id ? doc.entries[id] : null;
    editing = e ? JSON.parse(JSON.stringify(e)) : null;
    $("dlgTitle").textContent = e ? "修改這筆" : "記一筆";
    $("fTitle").value = e ? e.title : "";
    $("fCat").value = e && e.cat && CATS.some(function (x) { return x[0] === e.cat; }) ? e.cat : "";
    $("fAmt").value = e ? e.amt : "";
    $("fCur").value = e ? e.cur : (load("ok_split_cur_v1", "JPY") || "JPY");
    $("fDate").value = e ? e.date : localDate();
    var payers = members.slice(); if (e && payers.indexOf(e.payer) < 0) payers.push(e.payer);
    $("fPayer").innerHTML = payers.map(function (n) { return "<option>" + esc(n) + "</option>"; }).join("");
    $("fPayer").value = e ? e.payer : (members.indexOf(me()) >= 0 ? me() : members[0]);
    mode = e ? e.mode : "eq";
    parts = {};
    if (e) Object.keys(e.parts || {}).forEach(function (n) { parts[n] = e.parts[n]; });
    else members.forEach(function (n) { parts[n] = 1; });
    $("fDel").hidden = !e; $("fErr").textContent = "";
    scanned = null; paintScanItems(); scanMsg("照片會傳給 Google Gemini 辨識金額和品項，填好後再自己看一眼。");
    paintParts();
    $("dlg").showModal();
    if (!e) $("fTitle").focus();
  }
  function localDate() { var d = new Date(); return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0"); }
  function paintParts() {
    var members = liveMembers(view()), names = members.slice();
    Object.keys(parts).forEach(function (n) { if (names.indexOf(n) < 0) names.push(n); });
    document.querySelectorAll("[data-mode]").forEach(function (b) { b.setAttribute("aria-pressed", String(b.dataset.mode === mode)); });
    var cur = $("fCur").value;
    $("parts").innerHTML = names.map(function (n) {
      var on = +parts[n] > 0;
      if (mode === "eq") return '<div class="prow"><label class="nm"><input type="checkbox" data-p="' + esc(n) + '"' + (on ? " checked" : "") + "> " + esc(n) + "</label></div>";
      return '<div class="prow"><span class="nm">' + esc(n) + '</span><input type="number" inputmode="decimal" min="0" step="' + (mode === "shr" ? "0.5" : "any") + '" data-p="' + esc(n) + '" value="' + (on ? +parts[n] : "") + '" placeholder="' + (mode === "shr" ? "份數" : CURS[cur]) + '" aria-label="' + esc(n) + (mode === "shr" ? " 的份數" : " 的金額") + '"></div>';
    }).join("");
    paintSum();
  }
  function paintSum() {
    var amt = parseFloat($("fAmt").value) || 0, cur = $("fCur").value, el = $("partSum"), on = Object.keys(parts).filter(function (n) { return +parts[n] > 0; });
    el.className = "sum";
    if (!on.length) { el.textContent = "至少選一個人"; el.className = "sum bad"; return; }
    if (mode === "amt") {
      var s = on.reduce(function (t, n) { return t + +parts[n]; }, 0), diff = Math.round((amt - s) * 100) / 100;
      el.textContent = diff === 0 ? "加起來剛好 " + fmt(amt, cur) : (diff > 0 ? "還差 " : "多了 ") + fmt(diff, cur) + "（總額 " + fmt(amt, cur) + "）";
      if (diff !== 0) el.className = "sum bad";
      return;
    }
    if (!amt) { el.textContent = on.length + " 人分"; return; }
    var sh = shares({ amt: amt, mode: mode, parts: parts });
    el.textContent = on.map(function (n) { return n + " " + fmt(sh[n], cur); }).join("、");
  }
  $("parts").addEventListener("input", function (e) {
    var t = e.target; if (!t.dataset.p) return;
    parts[t.dataset.p] = t.type === "checkbox" ? (t.checked ? 1 : 0) : (parseFloat(t.value) || 0);
    paintSum();
  });
  $("fAmt").addEventListener("input", paintSum);
  $("fCur").addEventListener("change", paintParts);
  document.querySelectorAll("[data-mode]").forEach(function (b) {
    b.onclick = function () {
      var m = b.dataset.mode; if (m === mode) return;
      var on = Object.keys(parts).filter(function (n) { return +parts[n] > 0; });
      var amt = parseFloat($("fAmt").value) || 0;
      var sh = shares({ amt: amt, mode: mode, parts: parts });
      parts = {};
      on.forEach(function (n) { parts[n] = m === "amt" ? Math.round((sh[n] || 0) * 100) / 100 : 1; });
      mode = m; paintParts();
    };
  });
  $("fCancel").onclick = function () { $("dlg").close(); };
  $("fDel").onclick = function () {
    if (!editing || !confirm("刪除「" + (editing.title || "這筆") + "」？")) return;
    var id = editing.id;
    change(function (p) { p.entries[id] = Object.assign({}, editing, { del: true, ts: now(), by: me() || editing.by }); });
    $("dlg").close();
  };
  $("form").addEventListener("submit", function (ev) {
    ev.preventDefault();
    var err = $("fErr"), amt = parseFloat($("fAmt").value), cur = $("fCur").value;
    var on = {}; Object.keys(parts).forEach(function (n) { if (+parts[n] > 0) on[n] = +parts[n]; });
    if (!$("fTitle").value.trim()) { err.textContent = "寫一下買了什麼"; $("fTitle").focus(); return; }
    if (!(amt > 0)) { err.textContent = "金額要大於 0"; $("fAmt").focus(); return; }
    if (!Object.keys(on).length) { err.textContent = "至少選一個人"; return; }
    if (mode === "amt") {
      var s = Object.keys(on).reduce(function (t, n) { return t + on[n]; }, 0);
      if (Math.abs(s - amt) > 0.005) { err.textContent = "每個人的金額加起來要等於總額"; return; }
    }
    var id = editing ? editing.id : uid(), t = now();
    var e = { id: id, ts: t, created: editing ? (editing.created || editing.ts) : t, by: me() || (editing && editing.by) || "", title: $("fTitle").value.trim().slice(0, 40), amt: amt, cur: cur, date: $("fDate").value || localDate(), payer: $("fPayer").value, mode: mode, parts: on };
    if ($("fCat").value) e.cat = $("fCat").value;
    var its = scanned || (editing && editing.items);
    if (its && its.length) e.items = its;
    save("ok_split_cur_v1", cur);
    change(function (p) { p.entries[id] = e; });
    $("dlg").close();
  });
  /* ---------- 拍收據自動填（Google Gemini） ----------
     金鑰不放在程式裡（網站是公開的）：每支手機自己貼一次，只存在這支手機。 */
  var LS_GKEY = "ok_gemini_key_v1", MODELS = ["gemini-3.5-flash-lite", "gemini-3.1-flash-lite"], scanned = null;
  function itemsHtml(items, cur, fold) {
    if (!Array.isArray(items) || !items.length) return "";
    var rows = items.map(function (it) {
      return "<div><span>" + esc(it.zh || it.n || "") + (it.zh && it.n && it.zh !== it.n ? " <small>" + esc(it.n) + "</small>" : "") + "</span><span>" + (it.q > 1 ? "×" + it.q + " " : "") + (it.p ? fmt(it.p, cur) : "") + "</span></div>";
    }).join("");
    return fold ? '<details><summary>收據明細 ' + items.length + ' 項</summary><div class="its">' + rows + "</div></details>" : rows;
  }
  function paintScanItems() {
    var d = $("scanItems"), it = scanned || (editing && editing.items) || null;
    d.hidden = !(it && it.length);
    if (!d.hidden) { d.querySelector("summary").textContent = "收據明細 " + it.length + " 項"; d.querySelector(".its").innerHTML = itemsHtml(it, $("fCur").value, false); }
  }
  function scanMsg(t, bad) { var m = $("scanMsg"); m.textContent = t; m.className = "muted" + (bad ? " bad" : ""); }
  function askGKey(again) {
    var k = load(LS_GKEY, "");
    if (k && !again) return k;
    var v = prompt((again ? "換一把" : "第一次用要貼上") + " Gemini API 金鑰（到 Google AI Studio 申請，只存在這支手機，不會傳給其他人）：", "");
    if (v == null) return "";
    v = v.trim();
    if (!/^[A-Za-z0-9_\-]{20,}$/.test(v)) { alert("看起來不像 API 金鑰，請整串貼上。"); return ""; }
    save(LS_GKEY, v);
    return v;
  }
  function shrink(file) {
    return new Promise(function (ok, no) {
      var url = URL.createObjectURL(file), img = new Image();
      img.onload = function () {
        var max = 1600, w = img.naturalWidth, h = img.naturalHeight, k = Math.min(1, max / Math.max(w, h));
        var c = document.createElement("canvas"); c.width = Math.round(w * k); c.height = Math.round(h * k);
        c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
        URL.revokeObjectURL(url);
        ok(c.toDataURL("image/jpeg", 0.85).split(",")[1]);
      };
      img.onerror = function () { URL.revokeObjectURL(url); no(new Error("img")); };
      img.src = url;
    });
  }
  var SCHEMA = { type: "OBJECT", properties: {
    store: { type: "STRING" }, date: { type: "STRING" }, currency: { type: "STRING", enum: ["JPY", "TWD", "USD"] }, total: { type: "NUMBER" },
    items: { type: "ARRAY", items: { type: "OBJECT", properties: { name: { type: "STRING" }, name_zh: { type: "STRING" }, qty: { type: "NUMBER" }, price: { type: "NUMBER" } }, required: ["name", "price"] } }
  }, required: ["total", "items"] };
  var ASK = "這是一張收據或發票的照片。請讀出：store＝店名（原文）；date＝日期，格式 YYYY-MM-DD，看不到就留空；currency＝幣別 JPY、TWD 或 USD；total＝實際付款總額（含稅、扣掉折扣）；items＝每個品項，name 是收據上的原文，name_zh 是繁體中文翻譯，qty 是數量，price 是這個品項的小計金額。稅、折扣也各列一項。看不清楚的不要猜。";
  function cleanScan(j) {
    var num = function (x) { x = +x; return isFinite(x) && x > 0 ? Math.round(x * 100) / 100 : 0; };
    var str = function (x, n) { return typeof x === "string" ? x.replace(/[\x00-\x1f\x7f]/g, " ").trim().slice(0, n) : ""; };
    var items = (Array.isArray(j.items) ? j.items : []).slice(0, 40).map(function (it) {
      it = it || {};
      return { n: str(it.name, 40), zh: str(it.name_zh, 40), q: Math.min(999, Math.round(+it.qty || 0)) || 1, p: isFinite(+it.price) ? Math.round(+it.price * 100) / 100 : 0 };
    }).filter(function (it) { return it.n || it.zh; });
    return { store: str(j.store, 40), date: /^\d{4}-\d{2}-\d{2}$/.test(j.date || "") ? j.date : "", cur: CURS[j.currency] ? j.currency : "", total: num(j.total), items: items };
  }
  function scan(file) {
    var key = "";
    if (!navigator.onLine) { scanMsg("現在沒有網路，連上後再拍，或先手動填。", true); return; }
    $("scanBtn").disabled = true; scanMsg("辨識中…");
    /* 先用 3.5 Flash-Lite；找不到、額度用完或暫時出錯就改用 3.1 Flash-Lite */
    function reqBody(data) {
      return JSON.stringify({ contents: [{ parts: [{ inline_data: { mime_type: "image/jpeg", data: data } }, { text: ASK }] }],
        generationConfig: { responseMimeType: "application/json", responseSchema: SCHEMA, temperature: 0 } });
    }
    function fail(st) { var e = new Error("http"); e.status = st; e.body = ""; throw e; }
    /* 先走同步服務（金鑰放在 Worker，不在網頁）；服務還沒有這條路時才用手機自己的金鑰 */
    function viaProxy(data) {
      if (!window.TripData || !TripData.gemini) return Promise.resolve(null);
      return TripData.gemini(reqBody(data)).then(function (res) {
        if (!res) return null;
        if (res.ok) return res.data;
        /* 辨識不跳通行碼視窗：服務還沒更新（回 401）或沒設金鑰（503）時，改看手機有沒有自己的金鑰 */
        if (res.status === 401 || res.status === 403 || res.status === 503) return null;
        return fail(res.status);
      });
    }
    function viaOwnKey(data) {
      key = load(LS_GKEY, "");
      if (!key) { var e = new Error("nokey"); e.nokey = true; throw e; }
      return ask(data, 0);
    }
    function ask(data, i) {
      return fetch("https://generativelanguage.googleapis.com/v1beta/models/" + MODELS[i] + ":generateContent", {
        method: "POST", headers: { "Content-Type": "application/json", "x-goog-api-key": key },
        body: JSON.stringify({ contents: [{ parts: [{ inline_data: { mime_type: "image/jpeg", data: data } }, { text: ASK }] }],
          generationConfig: { responseMimeType: "application/json", responseSchema: SCHEMA, temperature: 0 } })
      }).then(function (r) {
        if (r.ok) return r.json();
        return r.text().then(function (t) {
          if (i + 1 < MODELS.length && (r.status === 404 || r.status === 429 || r.status >= 500)) return ask(data, i + 1);
          var e = new Error("http"); e.status = r.status; e.body = t; throw e;
        });
      });
    }
    shrink(file).then(function (data) {
      return viaProxy(data).then(function (j) { return j || viaOwnKey(data); });
    }).then(function (j) {
      var t = j && j.candidates && j.candidates[0] && j.candidates[0].content && j.candidates[0].content.parts || [];
      var txt = t.map(function (p) { return p.text || ""; }).join("");
      var s = cleanScan(JSON.parse(txt));
      if (!s.total && !s.items.length) { scanMsg("這張照片讀不出金額，換個角度再拍一次，或手動填。", true); return; }
      if (s.store && !$("fTitle").value.trim()) $("fTitle").value = s.store;
      if (s.total) $("fAmt").value = s.total;
      if (s.cur) $("fCur").value = s.cur;
      if (s.date) $("fDate").value = s.date;
      scanned = s.items;
      paintParts(); paintScanItems();
      scanMsg("填好了" + (s.total ? "：總額 " + fmt(s.total, s.cur || $("fCur").value) : "") + "，" + s.items.length + " 個品項。請對一下金額再儲存。");
    }).catch(function (e) {
      var b = String(e && e.body || "");
      if (e && e.nokey) scanMsg("辨識服務暫時不能用，先手動填，晚點再試。", true);
      else if (e && e.message === "img") scanMsg("這個檔案打不開，請用相機拍或選一張照片。", true);
      else if (e && (e.status === 400 && /API_KEY|api key/i.test(b) || e.status === 401 || e.status === 403)) scanMsg("金鑰不能用，按「換金鑰」重新貼一次。", true);
      else if (e && e.status === 429) scanMsg("辨識太頻繁或用量到上限了，等一分鐘再試，或先手動填。", true);
      else if (e && e.status === 404) scanMsg("找不到辨識模型，先手動填。", true);
      else if (e && e.status) scanMsg("辨識失敗（代碼 " + e.status + "），先手動填。", true);
      else if (e instanceof SyntaxError) scanMsg("辨識結果看不懂，再拍一次或手動填。", true);
      else scanMsg("連不上 Gemini，檢查網路後再試，或先手動填。", true);
    }).then(function () { $("scanBtn").disabled = false; $("scanFile").value = ""; });
  }
  $("scanBtn").onclick = function () { $("scanFile").click(); };
  $("scanKey").onclick = function () { if (askGKey(true)) scanMsg("金鑰已換好，只存在這支手機。"); };
  /* 辨識走 Worker，不用自己的金鑰；只有以前存過自己金鑰的手機才顯示「換金鑰」 */
  $("scanKey").hidden = !load(LS_GKEY, "");
  $("scanFile").onchange = function () { if (this.files && this.files[0]) scan(this.files[0]); };

  $("addBtn").onclick = function () { openForm(null); };
  $("list").onclick = function (e) { var b = e.target.closest("[data-edit]"); if (b) openForm(b.dataset.edit); };

  /* 成員還沒有時，先帶入這支手機用過的身分 */
  (function seed() {
    var names = load(NAMES_KEY, []), n = me();
    if (n && names.indexOf(n) < 0) names.unshift(n);
    if (!liveMembers(merge(remote, pending)).length && names.length) {
      var t = Date.now();
      names.filter(function (x) { return typeof x === "string" && x && x.length <= 12; }).slice(0, 12).forEach(function (x, i) {
        pending.members[x] = { ts: new Date(t + i).toISOString() };
      });
      save(LS_PEND, pending);
    }
  })();
  render();
  sync();
  loadVoters();
  fxRefresh();
})();
