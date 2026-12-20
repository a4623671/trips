/* PARCO CITY「有興趣」投票：每個人在店上按 ❤，全團同步，再排成「分頭買清單」。
   資料放在共用資料區 cruise-votes/images.json 的 "parcovotes" 欄位，跟分帳（"splitbill"）同一個做法：
   同步服務只開放固定幾個檔案，所以沿用 images.json 和同一組通行碼，不加新的金鑰。
   guide.html 讀 images.json 時只認得卡片編號，"parcovotes" 對不到卡片會直接略過。
   格式：{v:1, votes:{"2F|一風堂":{"Fan":{ts:"…", on:true}}}}，每家店每個人各自取較新的那筆，兩支手機同時按不會互蓋。
   沒網路時先存在這支手機（ok_parco_pending_v1），連上網或回到畫面時再送。 */
(function (root) {
  "use strict";
  var API = "https://api.github.com/repos/a4623671/cruise-votes/contents/images.json";
  var SLOT = "parcovotes";
  var LS_DOC = "ok_parco_votes_v1", LS_PEND = "ok_parco_pending_v1", LS_OK = "ok_parco_ok_v1";
  /* ?pvlocal=1：測試用，按的 ❤ 只存在這支手機、不送到共用資料 */
  var LOCAL = typeof location !== "undefined" && /[?&]pvlocal=1/.test(location.search);
  if (LOCAL) { LS_DOC += "_t"; LS_PEND += "_t"; LS_OK += "_t"; }
  var NAME_KEY = "discuss_name_v1", NAMES_KEY = "discuss_names_v1", LS_SPLIT = "ok_split_doc_v1", LS_VOTERS = "ok_split_voters_v1";

  /* ---------- 純計算 ---------- */
  function empty() { return { v: 1, votes: {} }; }
  function okName(x) { return typeof x === "string" && !!x.trim() && x.length <= 12 && !/[<>\x00-\x1f\x7f]/.test(x); }
  function norm(d) {
    var o = empty();
    if (!d || typeof d !== "object" || !d.votes || typeof d.votes !== "object") return o;
    Object.keys(d.votes).forEach(function (k) {
      var m = d.votes[k];
      if (!m || typeof m !== "object" || k.length > 80) return;
      Object.keys(m).forEach(function (n) {
        var r = m[n];
        if (!okName(n) || !r || typeof r !== "object") return;
        (o.votes[k] = o.votes[k] || {})[n] = { ts: String(r.ts || ""), on: !!r.on };
      });
    });
    return o;
  }
  function merge(a, b) {
    a = norm(a); b = norm(b);
    var o = norm(a);
    Object.keys(b.votes).forEach(function (k) {
      Object.keys(b.votes[k]).forEach(function (n) {
        var cur = o.votes[k] && o.votes[k][n], nx = b.votes[k][n];
        if (!cur || nx.ts > cur.ts) (o.votes[k] = o.votes[k] || {})[n] = nx;
      });
    });
    return o;
  }
  function whoOf(doc, k) {
    var m = doc.votes[k] || {};
    return Object.keys(m).filter(function (n) { return m[n].on; }).sort(function (x, y) { return m[x].ts.localeCompare(m[y].ts); });
  }
  var core = { empty: empty, norm: norm, merge: merge, whoOf: whoOf, okName: okName };
  if (typeof module !== "undefined" && module.exports) { module.exports = core; return; }
  root.ParcoVotesCore = core;

  /* ---------- 存取 ---------- */
  function load(k, d) { try { var v = JSON.parse(localStorage.getItem(k)); return v == null ? d : v; } catch (e) { return d; } }
  function save(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} }
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function b64d(s) { return decodeURIComponent(escape(atob(String(s).replace(/\s/g, "")))); }
  function b64e(s) { return btoa(unescape(encodeURIComponent(s))); }
  function now() { return new Date().toISOString(); }
  function me() { try { var n = localStorage.getItem(NAME_KEY) || ""; return okName(n) ? n.trim() : ""; } catch (e) { return ""; } }
  function setMe(n) {
    try { localStorage.setItem(NAME_KEY, n); } catch (e) {}
    var list = load(NAMES_KEY, []); if (!Array.isArray(list)) list = [];
    list = [n].concat(list.filter(function (x) { return x !== n; })).slice(0, 12); save(NAMES_KEY, list);
  }

  var remote = norm(load(LS_DOC, null)), pending = norm(load(LS_PEND, null));
  var doc = function () { return merge(remote, pending); };
  var hasPending = function () { return Object.keys(pending.votes).length > 0; };
  var lastOk = load(LS_OK, ""), syncing = false, syncMsg = "", syncBad = false, splitNames = [], listeners = [];
  function changed() { listeners.forEach(function (f) { try { f(); } catch (e) {} }); }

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
    var body = { message: "parcovotes " + now(), content: b64e(JSON.stringify(data)) };
    if (sha) body.sha = sha;
    return TripData.write(API, { method: "PUT", headers: { Accept: "application/vnd.github+json", "Content-Type": "application/json" }, body: JSON.stringify(body) }).then(function (r) {
      if (r.status === 409 || r.status === 422) { var e = new Error("conflict"); e.conflict = true; throw e; }
      if (r.status === 401 || r.status === 403) { var a = new Error("需要通行碼才能送出"); a.auth = true; throw a; }
      if (!r.ok) throw new Error("送出失敗（" + r.status + "）");
      return r;
    });
  }
  /* 分帳成員也從同一份檔案拿，當作選名字的清單 */
  function takeSplit(data) {
    var sb = data && data.splitbill, m = sb && sb.members;
    if (!m || typeof m !== "object") return;
    splitNames = Object.keys(m).filter(function (n) { return okName(n) && m[n] && !m[n].del; })
      .sort(function (x, y) { return String(m[x].ts).localeCompare(String(m[y].ts)); });
  }
  (function () { var sd = load(LS_SPLIT, null); if (sd) takeSplit({ splitbill: sd }); })();

  function sync() {
    if (syncing || !root.TripData) return;
    syncing = true; syncMsg = hasPending() ? "送出中…" : ""; syncBad = false; changed();
    var sent = norm(JSON.parse(JSON.stringify(pending)));
    function attempt(left) {
      return getFile().then(function (f) {
        takeSplit(f.data);
        var merged = merge(f.data[SLOT], sent);
        if (!Object.keys(sent.votes).length) return merged;
        if (LOCAL) { var le = new Error("測試模式：只存在這支手機"); le.local = true; throw le; }
        var data = Object.assign({}, f.data); data[SLOT] = merged;
        return putFile(data, f.sha).then(function () { return merged; });
      }).catch(function (e) { if (e.conflict && left > 0) return attempt(left - 1); throw e; });
    }
    attempt(2).then(function (merged) {
      remote = merged; save(LS_DOC, remote);
      /* 送出期間又按的留著，下次再送 */
      var still = norm(pending);
      Object.keys(sent.votes).forEach(function (k) {
        Object.keys(sent.votes[k]).forEach(function (n) {
          if (still.votes[k] && still.votes[k][n] && still.votes[k][n].ts === sent.votes[k][n].ts) delete still.votes[k][n];
        });
        if (still.votes[k] && !Object.keys(still.votes[k]).length) delete still.votes[k];
      });
      pending = still; save(LS_PEND, pending);
      lastOk = now(); save(LS_OK, lastOk); syncMsg = ""; syncBad = false;
    }).catch(function (e) {
      syncBad = true;
      syncMsg = e.local ? e.message : e.auth ? "需要通行碼才能送出" : (navigator.onLine === false ? "沒網路，先存在這支手機" : (e.message || "同步失敗"));
      if (e.auth && TripData.askKey && !sync.asked) { sync.asked = true; setTimeout(function () { if (TripData.askKey()) sync(); }, 50); }
    }).then(function () {
      syncing = false; changed();
      if (!syncBad && hasPending()) sync();
    });
  }
  addEventListener("online", function () { sync(); });
  addEventListener("trip-sync-settings-changed", function () { sync.asked = false; sync(); });
  document.addEventListener("visibilitychange", function () { if (!document.hidden) sync(); });
  /* 開著頁面時每分鐘看一下別人有沒有新按的 */
  setInterval(function () { if (!document.hidden && navigator.onLine !== false && !hasPending()) sync(); }, 60000);

  function readShared(name) {
    return TripData.read("https://api.github.com/repos/a4623671/cruise-votes/contents/" + name + "?t=" + Date.now(), { headers: { Accept: "application/vnd.github+json" }, cache: "no-store" })
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (j) { if (!j || !j.content) return null; try { return JSON.parse(b64d(j.content)); } catch (e) { return null; } })
      .catch(function () { return null; });
  }
  var otherNames = load(LS_VOTERS, []);
  if (!Array.isArray(otherNames)) otherNames = [];
  function loadOtherNames() {
    if (!root.TripData) return;
    Promise.all([readShared("votes.json"), readShared("comments.json")]).then(function (r) {
      var v = r[0], c = r[1], seen = {}, list = [];
      function add(n) { if (okName(n) && !seen[n.trim()]) { seen[n.trim()] = 1; list.push(n.trim()); } }
      if (v && typeof v === "object") Object.keys(v).forEach(function (k) { if (Array.isArray(v[k])) v[k].forEach(add); });
      if (c && typeof c === "object") Object.keys(c).forEach(function (k) { if (Array.isArray(c[k])) c[k].forEach(function (x) { if (x) add(x.n); }); });
      if (!v && !c) return;
      otherNames = list; changed();
    });
  }
  function allNames() {
    var seen = {}, out = [];
    function add(n) { if (okName(n) && !seen[n.trim()]) { seen[n.trim()] = 1; out.push(n.trim()); } }
    splitNames.forEach(add);
    var d = doc(); Object.keys(d.votes).forEach(function (k) { Object.keys(d.votes[k]).forEach(add); });
    otherNames.forEach(add);
    var mine = load(NAMES_KEY, []); if (Array.isArray(mine)) mine.forEach(add);
    return out;
  }

  /* ---------- 給地圖用的介面 ---------- */
  function keyOf(s) { return s.f + "|" + s.ja; }
  var picking = null;
  var V = {
    count: function (s) { return whoOf(doc(), keyOf(s)).length; },
    who: function (s) { return whoOf(doc(), keyOf(s)); },
    mine: function (s) { var n = me(); return !!n && whoOf(doc(), keyOf(s)).indexOf(n) >= 0; },
    toggle: function (s) {
      var n = me();
      if (!n) { picking = s; openPicker(); return; }
      var on = !V.mine(s), k = keyOf(s);
      (pending.votes[k] = pending.votes[k] || {})[n] = { ts: now(), on: on };
      save(LS_PEND, pending); changed(); sync();
    }
  };

  /* ---------- 畫面 ---------- */
  var CSS = '\
.pv-bar{margin:10px 12px 0;display:flex;align-items:center;gap:8px;flex-wrap:wrap;font-size:13.5px;color:var(--muted)}\
.pv-bar .who{border:1px solid var(--line);background:var(--card);color:var(--ink);border-radius:20px;padding:6px 12px;font-size:14px;font-weight:700;min-height:36px}\
.pv-bar .go{margin-left:auto;border:1.5px solid var(--heart);background:var(--heart);color:#fff;border-radius:20px;padding:6px 14px;font-size:14.5px;font-weight:700;min-height:38px}\
.pv-bar .go[disabled]{background:var(--card);color:var(--muted);border-color:var(--line)}\
.pv-sync{font-size:12.5px}.pv-sync.err{color:var(--accent);text-decoration:underline}\
.pv-sheet{position:fixed;inset:0;z-index:50;background:rgba(10,18,28,.45);display:flex;align-items:flex-end;justify-content:center}\
.pv-sheet[hidden]{display:none}\
.pv-pan{background:var(--bg);color:var(--ink);width:100%;max-width:640px;max-height:88vh;overflow:auto;border-radius:16px 16px 0 0;padding:14px 14px calc(18px + env(safe-area-inset-bottom));-webkit-overflow-scrolling:touch}\
.pv-pan h2{font-size:18px;margin:0 0 4px;display:flex;align-items:center;gap:8px}.pv-pan h2 button{margin-left:auto;width:36px;height:36px;border:1px solid var(--line);border-radius:50%;background:var(--card);font-size:15px;color:var(--ink)}\
.pv-pan .lead{font-size:13.5px;color:var(--muted);line-height:1.5;margin:0 0 10px}\
.pv-tabs{display:flex;gap:6px;margin:0 0 10px}.pv-tabs button{flex:1;border:1px solid var(--line);background:var(--card);color:var(--ink);border-radius:10px;padding:8px;font-size:14.5px;font-weight:700}.pv-tabs button[aria-pressed=true]{background:var(--ink);color:var(--bg);border-color:var(--ink)}\
.pv-fl{font-size:16px;font-weight:800;margin:14px 0 4px}\
.pv-zn{display:inline-block;font-size:12.5px;font-weight:800;border-radius:6px;padding:1px 7px;margin:8px 0 2px;border:1px solid var(--line)}\
.pv-zn.o{color:#b36a0a;border-color:#e8b870}.pv-zn.g{color:#557d1f;border-color:#a9cd7a}.pv-zn.b{color:#1d6fa3;border-color:#8bc0e3}\
.pm.dark .pv-zn.o{color:#f3b35e}.pm.dark .pv-zn.g{color:#a9d46e}.pm.dark .pv-zn.b{color:#7cc0ee}\
.pv-it{display:flex;align-items:flex-start;gap:10px;width:100%;text-align:left;border:0;border-bottom:1px solid var(--line);background:none;color:var(--ink);padding:9px 2px;min-height:46px}\
.pv-it .tx{flex:1;min-width:0}.pv-it b{display:block;font-size:15px;line-height:1.3}.pv-it small{display:block;font-size:12.5px;color:var(--muted);margin-top:2px;line-height:1.4}\
.pv-it .n{flex:none;color:var(--heart);font-weight:800;font-size:14px}\
.pv-pp{margin:12px 0 0;padding:10px 12px;background:var(--card);border:1px solid var(--line);border-radius:12px}\
.pv-pp h3{font-size:15.5px;margin:0 0 4px}.pv-pp p{font-size:13.5px;line-height:1.6;margin:0;color:var(--ink)}.pv-pp p span{color:var(--muted)}\
.pv-empty{font-size:14px;color:var(--muted);line-height:1.6;padding:12px 0}\
.pv-names{display:flex;flex-wrap:wrap;gap:8px;margin:8px 0}\
.pv-names button{border:1px solid var(--line);background:var(--card);color:var(--ink);border-radius:20px;padding:8px 16px;font-size:15.5px;font-weight:700;min-height:42px}\
.pv-names button[aria-pressed=true]{background:var(--ink);color:var(--bg);border-color:var(--ink)}\
.pv-new{display:flex;gap:8px;margin-top:10px}.pv-new input{flex:1;min-width:0;border:1px solid var(--line);background:var(--card);color:var(--ink);border-radius:10px;padding:9px 10px;font-size:16px}\
.pv-new button{border:0;background:var(--ink);color:var(--bg);border-radius:10px;padding:0 14px;font-size:15px;font-weight:700}\
.pv-err{color:var(--accent);font-size:13px;margin-top:6px}';

  var el, map, bar, sheet, mode = "", tab = "place";
  var ZN = { o: "橘區", g: "綠區", b: "藍區" };
  function shops() { return root.ParcoMap.shops; }
  function title(s) { return root.ParcoMap.title(s); }
  function liked() { return shops().filter(function (s) { return V.count(s); }); }

  function paintBar() {
    if (!bar) return;
    var n = me(), k = liked().length, t = lastOk ? new Date(lastOk) : null;
    var st = syncMsg ? '<span class="pv-sync' + (syncBad ? ' err" role="button" tabindex="0" data-pv="retry' : '') + '">' + esc(syncMsg) + '</span>'
      : (t ? '<span class="pv-sync">已同步 ' + (t.getMonth() + 1) + "/" + t.getDate() + " " + t.getHours() + ":" + String(t.getMinutes()).padStart(2, "0") + "</span>" : "");
    bar.innerHTML = '<button type="button" class="who" data-pv="name">' + (n ? "我是 " + esc(n) + " ▾" : "選我是誰") + "</button>" + st
      + '<button type="button" class="go" data-pv="plan"' + (k ? "" : " disabled") + ">分頭買清單 " + k + " 家</button>";
  }
  function openSheet(m) { mode = m; paintSheet(); sheet.hidden = false; document.documentElement.style.overflow = "hidden"; }
  function closeSheet() { sheet.hidden = true; mode = ""; document.documentElement.style.overflow = ""; }
  function openPicker() { openSheet("name"); }

  function paintSheet() {
    if (!sheet || !mode) return;
    var o = "";
    if (mode === "name") {
      var names = allNames(), n = me();
      o = '<h2>你是誰？<button type="button" data-pv="close" aria-label="關閉">✕</button></h2><p class="lead">選一次就好，之後這支手機按 ❤ 都記在這個名字，大家看得到誰對哪家店有興趣。</p>'
        + (names.length ? '<div class="pv-names">' + names.map(function (x) { return '<button type="button" data-pv-n="' + esc(x) + '" aria-pressed="' + (x === n) + '">' + esc(x) + "</button>"; }).join("") + "</div>" : "")
        + '<div class="pv-new"><input id="pvnew" maxlength="12" placeholder="' + (names.length ? "不在上面？輸入名字" : "輸入你的名字") + '" autocomplete="off" enterkeyhint="done"><button type="button" data-pv="add">好</button></div><div class="pv-err" id="pverr"></div>';
    } else {
      var L = liked();
      o = '<h2>分頭買清單<button type="button" data-pv="close" aria-label="關閉">✕</button></h2>';
      if (!L.length) o += '<p class="pv-empty">還沒有人按 ❤。在地圖上點店名，按「♡ 有興趣」就會出現在這裡。</p>';
      else {
        var people = {};
        L.forEach(function (s) { V.who(s).forEach(function (p) { (people[p] = people[p] || []).push(s); }); });
        o += '<p class="lead">' + L.length + " 家店、" + Object.keys(people).length + " 個人標了有興趣。照位置排，同一區的可以一起逛；按店名回地圖。</p>"
          + '<div class="pv-tabs"><button type="button" data-pv-t="place" aria-pressed="' + (tab === "place") + '">按位置</button><button type="button" data-pv-t="people" aria-pressed="' + (tab === "people") + '">按人</button></div>';
        if (tab === "place") {
          root.ParcoMap.floors.forEach(function (f) {
            var fs = L.filter(function (s) { return s.f === f; });
            if (!fs.length) return;
            o += '<div class="pv-fl">' + f + "・" + fs.length + " 家</div>";
            ["o", "g", "b"].forEach(function (z) {
              var zs = fs.filter(function (s) { return s.zone === z; }).sort(function (a, b) { return V.count(b) - V.count(a); });
              if (!zs.length) return;
              o += '<span class="pv-zn ' + z + '">' + ZN[z] + "</span>" + zs.map(function (s) {
                return '<button type="button" class="pv-it" data-pv-i="' + s.i + '"><span class="tx"><b>' + esc(title(s)) + "</b><small>" + esc(s.d) + "・" + V.who(s).map(esc).join("、") + '</small></span><span class="n">❤ ' + V.count(s) + "</span></button>";
              }).join("");
            });
          });
        } else {
          Object.keys(people).sort(function (a, b) { return people[b].length - people[a].length; }).forEach(function (p) {
            var ss = people[p].slice().sort(function (a, b) { return a.f.localeCompare(b.f) || a.zone.localeCompare(b.zone); });
            var where = {}; ss.forEach(function (s) { where[s.f + " " + ZN[s.zone]] = 1; });
            o += '<div class="pv-pp"><h3>' + esc(p) + "・" + ss.length + " 家</h3><p>" + ss.map(function (s) { return esc(s.lab || s.zh || s.ja) + " <span>" + s.f + ZN[s.zone].slice(0, 1) + "</span>"; }).join("、") + '</p><p style="margin-top:4px"><span>會去：' + Object.keys(where).join("、") + "</span></p></div>";
          });
        }
      }
    }
    /* 同步回來會重畫，正在打的名字和游標要留著 */
    var inp = sheet.querySelector("#pvnew"), keep = inp ? inp.value : "", foc = inp && document.activeElement === inp;
    var pan = sheet.querySelector(".pv-pan"), top = pan.scrollTop;
    pan.innerHTML = o; pan.scrollTop = top;
    inp = sheet.querySelector("#pvnew");
    if (inp && keep) inp.value = keep;
    if (inp && foc) { inp.focus(); try { inp.setSelectionRange(keep.length, keep.length); } catch (e) {} }
  }

  function mount(host, m) {
    el = host; map = m;
    var stl = document.createElement("style"); stl.textContent = CSS; document.head.appendChild(stl);
    bar = document.createElement("div"); bar.className = "pv-bar";
    el.insertBefore(bar, el.querySelector(".pm-map"));
    sheet = document.createElement("div"); sheet.className = "pv-sheet"; sheet.hidden = true;
    sheet.innerHTML = '<div class="pv-pan" role="dialog" aria-modal="true"></div>'; el.appendChild(sheet);
    listeners.push(function () { paintBar(); paintSheet(); if (map) map.refresh(); });
    paintBar();
    el.addEventListener("click", function (ev) {
      var t = ev.target;
      if (t === sheet) { closeSheet(); picking = null; return; }
      t = t.closest("[data-pv],[data-pv-n],[data-pv-i],[data-pv-t]");
      if (!t || !el.contains(t)) return;
      var a = t.getAttribute("data-pv");
      if (a === "name") return openPicker();
      if (a === "plan") return openSheet("plan");
      if (a === "close") { closeSheet(); picking = null; return; }
      if (a === "retry") { sync.asked = false; return sync(); }
      if (t.hasAttribute("data-pv-t")) { tab = t.getAttribute("data-pv-t"); return paintSheet(); }
      if (t.hasAttribute("data-pv-i")) { closeSheet(); map.select(+t.getAttribute("data-pv-i"), false); return; }
      var nm = t.hasAttribute("data-pv-n") ? t.getAttribute("data-pv-n") : null;
      if (a === "add") {
        var v = (sheet.querySelector("#pvnew").value || "").trim();
        if (!okName(v)) { sheet.querySelector("#pverr").textContent = "名字 1 到 12 個字，不能有 < >"; return; }
        nm = v;
      }
      if (nm) {
        setMe(nm); closeSheet(); changed();
        if (picking) { var s = picking; picking = null; V.toggle(s); }
      }
    });
    el.addEventListener("keydown", function (ev) {
      if (ev.key === "Enter" && ev.target && ev.target.id === "pvnew") { ev.preventDefault(); var b = sheet.querySelector('[data-pv="add"]'); if (b) b.click(); }
      if (ev.key === "Escape" && !sheet.hidden) { closeSheet(); picking = null; }
    });
    sync(); loadOtherNames();
  }
  root.ParcoVotes = { votes: V, mount: mount, sync: sync };
})(typeof window !== "undefined" ? window : globalThis);
