/* 投票板：大家提議想去的地點，每項每人一票（可以投很多項），全團同步。
 * 資料（cruise-votes 這趟的資料夾，經 travel-data Worker 讀寫）：
 *   proposals.json  候選地點 [{id, ts, by, kind: food|spot|shop, place, title, intro, where, reason, status}]
 *   votes.json      {候選 id: [投票人名字…]}（和沖繩、排程板、每日行程同一種格式）
 * 沒網路或同步失敗時，投票和提議先存在這支手機，有網路再補送。
 */
(function () {
  "use strict";

  var KINDS = { food: "吃", spot: "玩", shop: "買" };

  /* ---------- 純邏輯（tests/vote.test.cjs 會測） ---------- */

  function cleanName(n) { return String(n == null ? "" : n).trim().slice(0, 12); }

  // 把一票加上或拿掉；回傳新的 votes 物件，不動原本的
  function applyVote(votes, id, name, on) {
    var out = {};
    Object.keys(votes || {}).forEach(function (k) { if (Array.isArray(votes[k])) out[k] = votes[k].slice(); });
    var arr = out[id] || [];
    var at = arr.indexOf(name);
    if (on && at < 0) arr.push(name);
    if (!on && at >= 0) arr.splice(at, 1);
    if (arr.length) out[id] = arr; else delete out[id];
    return out;
  }

  // 手機上還沒送出的投票疊到伺服器的 votes 上。
  // 每筆 {id, name, on}，鍵是「id + 換行 + 名字」（同一支手機可能幫好幾個人投）；舊格式鍵是 id、值 {name, on}
  function pendKey(id, name) { return id + "\n" + name; }
  function withPending(votes, pending) {
    var v = votes || {};
    Object.keys(pending || {}).forEach(function (k) {
      var p = pending[k];
      if (p && p.name) v = applyVote(v, p.id || k, p.name, !!p.on);
    });
    return v;
  }

  // 舊版只存在手機的票（{id: [名字…]}）變成待送出的票；已在伺服器上的不重送
  function legacyPending(legacy, server, known) {
    var out = {};
    Object.keys(legacy || {}).forEach(function (id) {
      if (known && known.indexOf(id) < 0) return;
      (Array.isArray(legacy[id]) ? legacy[id] : []).forEach(function (n) {
        n = cleanName(n);
        if (n && ((server || {})[id] || []).indexOf(n) < 0) out[pendKey(id, n)] = { id: id, name: n, on: true };
      });
    });
    return out;
  }

  // 寫在網站裡的起始候選＋大家提議的（同 id 以提議的為準）
  function mergeSeed(seed, props) {
    var list = Array.isArray(props) ? props.slice() : [];
    var ids = {}; list.forEach(function (p) { if (p) ids[p.id] = 1; });
    (Array.isArray(seed) ? seed : []).forEach(function (p) { if (p && !ids[p.id]) list.push(p); });
    return list;
  }

  // 前三名（同票同名次）：{id: 1|2|3}
  function podium(list, votes) {
    var out = {}, rank = 0, last = -1, seen = 0;
    ranked(list, votes).forEach(function (p) {
      var n = ((votes || {})[p.id] || []).length; seen++;
      if (!n) return;
      if (n !== last) { rank = seen; last = n; }
      if (rank <= 3) out[p.id] = rank;
    });
    return out;
  }

  function visibleProposals(list) {
    return (Array.isArray(list) ? list : []).filter(function (p) {
      return p && typeof p.id === "string" && p.title && p.status !== "rejected" && p.status !== "removed";
    });
  }

  // 票多的在前；同票數時先提議的在前
  function ranked(list, votes) {
    var n = function (p) { return ((votes || {})[p.id] || []).length; };
    return list.slice().sort(function (a, b) {
      return n(b) - n(a) || String(a.ts || "").localeCompare(String(b.ts || "")) || a.id.localeCompare(b.id);
    });
  }

  function makeProposal(fields, by, place, now, rand) {
    if (fields.place) place = fields.place;
    var title = String(fields.title || "").trim().slice(0, 40);
    if (!title) throw new Error("請寫地點名稱");
    var kind = KINDS[fields.kind] ? fields.kind : "spot";
    return {
      id: "p" + (rand || Math.random().toString(36).slice(2, 10)),
      ts: (now || new Date()).toISOString(),
      by: by,
      kind: kind,
      place: place,
      title: title,
      intro: String(fields.intro || "").trim().slice(0, 140),
      where: String(fields.where || "").trim().slice(0, 40),
      reason: "",
      status: "confirmed",
    };
  }

  // 新提議接在伺服器最新清單後面（Worker 只收「多一筆、前面不動」）；同名的不重複加
  function appendProposal(remote, p) {
    var list = Array.isArray(remote) ? remote.slice() : [];
    var dup = list.some(function (x) { return x && (x.id === p.id || String(x.title || "").trim() === p.title); });
    if (!dup) list.push(p);
    return { list: list, added: !dup };
  }

  var api = { KINDS: KINDS, cleanName: cleanName, applyVote: applyVote, withPending: withPending, pendKey: pendKey,
    legacyPending: legacyPending, mergeSeed: mergeSeed, podium: podium,
    visibleProposals: visibleProposals, ranked: ranked, makeProposal: makeProposal, appendProposal: appendProposal };
  if (typeof module !== "undefined" && module.exports) { module.exports = api; return; }
  window.VoteBoard = api;

  /* ---------- 頁面 ---------- */

  var cfg = Object.assign({}, window.VOTE_CFG || {}, window.VOTE_EXTRA || {}); // VOTE_EXTRA：每趟自己的分頁和起始候選
  var LS = cfg.ls || "";
  // 名字預設和分帳、沖繩討論區共用；北海道站用它原本的名字鍵，舊使用者不用重填
  var NAME_KEY = cfg.nameKey || "discuss_name_v1", NAMES_KEY = cfg.namesKey || "discuss_names_v1";
  // 分頁：有 cfg.tabs 就照地區（proposal.place）分，沒有就照吃／玩／買分
  var TABS = cfg.tabs && cfg.tabs.length ? [["all", "全部"]].concat(cfg.tabs) : [["all", "全部"], ["food", "吃"], ["spot", "玩"], ["shop", "買"]];
  var BY_AREA = !!(cfg.tabs && cfg.tabs.length);
  function groupOf(p) { return BY_AREA ? p.place : (KINDS[p.kind] ? p.kind : "spot"); }
  function areaName(k) { var t = TABS.filter(function (x) { return x[0] === k; })[0]; return t ? t[1] : ""; }
  var K_PROPS = LS + "vote_props_v1", K_VOTES = LS + "vote_votes_v1", K_PEND = LS + "vote_pending_v1",
    K_PEND_P = LS + "vote_pending_props_v1", K_OK = LS + "vote_ok_v1";
  var PAL = ["#1d3557", "#b8432f", "#2f7a5b", "#8a5a00", "#6b4fa0", "#27819a", "#a3305f", "#5b7a19"];

  function load(k, d) { try { var v = JSON.parse(localStorage.getItem(k)); return v == null ? d : v; } catch (e) { return d; } }
  function save(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} }
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function $(id) { return document.getElementById(id); }
  function me() { try { return localStorage.getItem(NAME_KEY) || ""; } catch (e) { return ""; } }
  function knownNames() { var l = load(NAMES_KEY, []); return Array.isArray(l) ? l : []; }
  function setMe(n) {
    try { localStorage.setItem(NAME_KEY, n); } catch (e) {}
    var l = knownNames().filter(function (x) { return x !== n; }); l.push(n); save(NAMES_KEY, l.slice(-8));
  }

  var state = {
    props: load(K_PROPS, []), votes: load(K_VOTES, {}), pending: load(K_PEND, {}), pendProps: load(K_PEND_P, []),
    sha: { votes: null, props: null }, loaded: false, failed: false, tab: "all", open: null,
    ok: load(K_OK, ""), syncing: false, authNeeded: false,
  };
  var hadCache = Array.isArray(state.props) && state.props.length > 0;

  function decode(j) { return JSON.parse(decodeURIComponent(escape(atob(String(j.content || "").replace(/\s/g, ""))))); }
  function encode(v) { return btoa(unescape(encodeURIComponent(JSON.stringify(v, null, 1)))); }

  function readFile(name) {
    return TripData.read(cfg.api + name + "?t=" + Date.now(), { headers: { Accept: "application/vnd.github+json" }, cache: "no-store" })
      .then(function (r) {
        if (r.status === 404) return { data: null, sha: undefined };
        if (!r.ok) throw new Error("read " + r.status);
        return r.json().then(function (j) { return { data: decode(j), sha: j.sha }; });
      });
  }
  function writeFile(name, data, sha, msg) {
    var body = { message: msg + " " + new Date().toISOString(), content: encode(data) };
    if (sha) body.sha = sha;
    return TripData.write(cfg.api + name, { body: JSON.stringify(body) }).then(function (r) {
      if (r.status === 401 || r.status === 403) { var e = new Error("auth"); e.auth = true; throw e; }
      if (r.status === 409 || r.status === 422) { var c = new Error("conflict"); c.conflict = true; throw c; }
      if (!r.ok) throw new Error("write " + r.status);
      return r.json().then(function (j) { return j && j.content && j.content.sha; });
    });
  }
  // 沒有 Worker 也沒有 GitHub API 時（離線），用網站離線包存的原始檔
  function readRaw(name) {
    return fetch(cfg.raw + name + "?t=" + Date.now(), { cache: "no-store" }).then(function (r) {
      if (!r.ok) throw new Error("raw " + r.status); return r.json();
    });
  }

  function refresh() {
    return Promise.all([
      readFile("proposals.json").catch(function () { return readRaw("proposals.json").then(function (d) { return { data: d, sha: null, raw: true }; }); }),
      readFile("votes.json").catch(function () { return readRaw("votes.json").then(function (d) { return { data: d, sha: null, raw: true }; }); }),
    ]).then(function (res) {
      state.props = Array.isArray(res[0].data) ? res[0].data : [];
      state.votes = res[1].data && typeof res[1].data === "object" ? res[1].data : {};
      state.sha.props = res[0].sha; state.sha.votes = res[1].sha;
      save(K_PROPS, state.props); save(K_VOTES, state.votes);
      state.loaded = true; state.keep = null;
      state.failed = !!(res[0].raw || res[1].raw);
      if (!state.failed) { state.ok = new Date().toISOString(); save(K_OK, state.ok); }
    }).catch(function () {
      state.loaded = true; state.failed = true;
    }).then(function () { render(); return flush(); });
  }

  // 送出手機上還沒送的提議和投票；每次都先讀最新的再改，撞到別人同時改就重來
  function flush() {
    var pp = state.pendProps.slice(), pv = Object.keys(state.pending);
    if ((!pp.length && !pv.length) || state.syncing) return Promise.resolve();
    state.syncing = true; render();
    var chain = Promise.resolve();
    pp.forEach(function (p) {
      chain = chain.then(function () { return tryTimes(3, function () {
        return readFile("proposals.json").then(function (cur) {
          var r = appendProposal(cur.data, p);
          if (!r.added) return cur.data;
          return writeFile("proposals.json", r.list, cur.sha, "propose").then(function () { return r.list; });
        });
      }); }).then(function (list) {
        state.props = list; save(K_PROPS, list);
        state.pendProps = state.pendProps.filter(function (x) { return x.id !== p.id; }); save(K_PEND_P, state.pendProps);
      });
    });
    if (pv.length) {
      chain = chain.then(function () { return tryTimes(3, function () {
        return readFile("votes.json").then(function (cur) {
          var next = withPending(cur.data || {}, state.pending);
          return writeFile("votes.json", next, cur.sha, "votes").then(function () { return next; });
        });
      }); }).then(function (v) {
        state.votes = v; save(K_VOTES, v);
        pv.forEach(function (id) { delete state.pending[id]; }); save(K_PEND, state.pending);
      });
    }
    return chain.then(function () {
      state.failed = false; state.authNeeded = false; state.ok = new Date().toISOString(); save(K_OK, state.ok);
    }).catch(function (e) {
      state.failed = true; state.authNeeded = !!(e && e.auth);
    }).then(function () {
      state.syncing = false; render();
      if (!state.failed && pendingCount()) return flush(); // 送出時又投了新的
    });
  }
  function tryTimes(n, fn) {
    return fn().catch(function (e) { if (n <= 1 || (e && e.auth)) throw e; return tryTimes(n - 1, fn); });
  }

  /* ---------- 畫面 ---------- */

  function view() {
    var votes = withPending(state.votes, state.pending);
    var list = visibleProposals(mergeSeed(cfg.seed, state.props.concat(state.pendProps.filter(function (p) {
      return !state.props.some(function (x) { return x.id === p.id; });
    }))));
    return { votes: votes, list: list };
  }
  function colorOf(n, names) { var i = names.indexOf(n); return PAL[(i < 0 ? 0 : i) % PAL.length]; }
  function first(n) { return esc(Array.from(String(n || "?"))[0]); }
  function ago(iso) {
    if (!iso) return "";
    var m = Math.round((Date.now() - new Date(iso).getTime()) / 60000);
    if (m < 1) return "剛剛"; if (m < 60) return m + " 分鐘前"; if (m < 1440) return Math.round(m / 60) + " 小時前";
    var d = new Date(iso); return (d.getMonth() + 1) + "/" + d.getDate();
  }
  function pendingCount() { return Object.keys(state.pending).length + state.pendProps.length; }

  var ICON = {
    food: '<path d="M7 3v8a3 3 0 0 0 6 0V3M10 3v18M17 3c-1.7 0-3 2.2-3 6s1.3 5 3 5v7"/>',
    spot: '<path d="M12 21s-6-5.6-6-11a6 6 0 0 1 12 0c0 5.4-6 11-6 11z"/><circle cx="12" cy="10" r="2.2"/>',
    shop: '<path d="M5 8h14l-1.2 12H6.2z"/><path d="M9 8V6a3 3 0 0 1 6 0v2"/>',
  };
  function icon(kind) {
    return '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + (ICON[kind] || ICON.spot) + "</svg>";
  }

  function render() {
    var v = view(), name = me();
    var names = [];
    v.list.forEach(function (p) { (v.votes[p.id] || []).forEach(function (n) { if (names.indexOf(n) < 0) names.push(n); }); });
    if (name && names.indexOf(name) < 0) names.unshift(name); else if (name) { names.splice(names.indexOf(name), 1); names.unshift(name); }

    var who = $("who");
    who.textContent = name ? Array.from(name)[0] : "?";
    who.setAttribute("aria-label", name ? "用「" + name + "」投票，按此換人" : "還沒選名字，按此選");

    // 分類
    var counts = { all: v.list.length };
    v.list.forEach(function (p) { var g = groupOf(p); counts[g] = (counts[g] || 0) + 1; });
    $("tabs").innerHTML = TABS.map(function (t) {
      return '<button type="button" class="tab" data-tab="' + t[0] + '" aria-pressed="' + (state.tab === t[0]) + '">' + t[1] + ' <span class="n">' + (counts[t[0]] || 0) + "</span></button>";
    }).join("");

    // 同步狀態
    var pc = pendingCount();
    var st = $("sync");
    if (state.syncing) st.innerHTML = '<span class="dot busy"></span>同步中…';
    else if (pc) st.innerHTML = '<span class="dot warn"></span>' + pc + " 筆還沒送出";
    else if (state.failed) st.innerHTML = '<span class="dot warn"></span>' + (state.ok ? "顯示 " + ago(state.ok) + "的資料" : "沒連上");
    else if (state.loaded) st.innerHTML = '<span class="dot ok"></span>已同步・' + ago(state.ok);
    else st.innerHTML = '<span class="dot busy"></span>載入中…';

    // 沒送出的提示
    var bn = $("banner");
    if (pc && !state.syncing && state.failed) {
      bn.hidden = false;
      bn.innerHTML = '<svg viewBox="0 0 22 22" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="11" cy="11" r="9"/><path d="M11 6v6M11 15.5v.5"/></svg><div><b>你的 ' + pc + " 筆先存在這支手機</b><p>" +
        (state.authNeeded ? "共用寫入需要同步通行碼。輸入一次後會自動補送。" : "有網路時會自動補送，不用重投。畫面上的票數是上次同步的。") +
        '</p><button type="button" class="ghost" id="retry">' + (state.authNeeded ? "輸入通行碼" : "現在重試") + "</button></div>";
    } else bn.hidden = true;

    // 清單
    var box = $("list");
    if (!state.loaded && !hadCache) {
      box.setAttribute("aria-busy", "true");
      box.innerHTML = [1, 2, 3].map(function () {
        return '<li class="row sk" aria-hidden="true"><span class="th"></span><span class="bd"><i style="width:60%"></i><i style="width:35%;height:10px"></i><i style="height:4px"></i></span><span class="vb"></span></li>';
      }).join("");
      return;
    }
    box.removeAttribute("aria-busy");
    var shown = ranked(v.list.filter(function (p) { return state.tab === "all" || groupOf(p) === state.tab; }), v.votes);
    // 剛按的那一項不要從手指底下跳走：投票時維持原本順序，重新載入或換分類時才重排
    if (state.keep) {
      var at = {}; state.keep.forEach(function (id, i) { at[id] = i; });
      shown.sort(function (a, b) { return (a.id in at ? at[a.id] : -1) - (b.id in at ? at[b.id] : -1); });
    }
    state.keep = shown.map(function (p) { return p.id; });
    if (!shown.length) {
      box.innerHTML = '<li class="empty"><svg viewBox="0 0 44 44" width="44" height="44" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="8" y="12" width="28" height="22" rx="3"/><path d="M15 12V8h14v4M16 23l4 4 8-8"/></svg><h2>' +
        (v.list.length ? "這一類還沒有候選" : "還沒有候選地點") + "</h2><p>想去的店或景點，按右下「提議」加進來，大家就能投票。</p>" +
        '<button type="button" class="pri" data-act="propose">' + (v.list.length ? "提議一個" : "提議第一個地點") + "</button></li>";
      return;
    }
    var top = podium(shown, v.votes);
    var max = 1;
    v.list.forEach(function (p) { max = Math.max(max, (v.votes[p.id] || []).length); });
    box.innerHTML = shown.map(function (p, i) {
      var vs = v.votes[p.id] || [], on = !!name && vs.indexOf(name) >= 0, n = vs.length;
      var kind = KINDS[p.kind] ? p.kind : "spot";
      var rk = top[p.id];
      var open = state.open === p.id;
      var waiting = Object.keys(state.pending).some(function (k) { return (state.pending[k].id || k) === p.id; }) || state.pendProps.some(function (x) { return x.id === p.id; });
      var th = p.img ? '<img src="' + esc(p.img) + '" alt="" loading="lazy" referrerpolicy="no-referrer">' : icon(kind);
      var av = vs.slice(0, 6).map(function (x) { return '<span class="av" style="--c:' + colorOf(x, names) + '">' + first(x) + "</span>"; }).join("") + (vs.length > 6 ? '<span class="av more">+' + (vs.length - 6) + "</span>" : "");
      var meta = KINDS[kind] + (BY_AREA && state.tab === "all" && areaName(p.place) ? "・" + esc(areaName(p.place)) : "") + (p.where ? "・" + esc(p.where) : "");
      var POPW = { 3: "高", 2: "中", 1: "一般" };
      var lv = p.pop && POPW[p.pop.lv] ? p.pop.lv : 0;
      var badges = (lv ? '<span class="pop" aria-label="人氣' + POPW[lv] + '">人氣<span class="dots" aria-hidden="true">' +
          [1, 2, 3].map(function (k) { return "<i" + (k <= lv ? ' class="on"' : "") + "></i>"; }).join("") + "</span>" + POPW[lv] + "</span>" : "") +
        (p.book === "need" ? '<span class="bk need">需預約</span>' : p.book === "same" ? '<span class="bk need">當天預約</span>' : p.book === "no" ? '<span class="bk">不用預約</span>' : "");
      var det = "";
      if (open) {
        det = '<div class="det" id="det-' + esc(p.id) + '">' + (p.intro ? "<p>" + esc(p.intro) + "</p>" : "") +
          ((p.by || n) ? '<p class="sub">' + [p.by ? esc(p.by) + " 提議" : "", n ? vs.map(esc).join("、") + " 投了" : ""].filter(Boolean).join("・") + "</p>" : "") +
          (lv ? '<p class="sub">人氣依據：' + esc(p.pop.src || "") + " " + esc(p.pop.score) + " 分・" + esc(String(p.pop.n)) + " 則評論</p>" : "") +
          (p.bookNote ? '<p class="sub">預約：' + esc(p.bookNote) + "</p>" : "") +
          '<a class="map" target="_blank" rel="noopener" href="https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(p.title + " " + (p.where || cfg.mapHint || "")) + '">在地圖上看</a>' +
          (p.img && p.imgSrc ? '<p class="credit">' + (p.imgNote ? "照片為" + esc(p.imgNote) + "・" : "照片：") + '<a target="_blank" rel="noopener" href="' + esc(p.imgSrc) + '">Wikimedia Commons（作者與授權）</a></p>' : "") + "</div>";
      }
      return '<li class="row' + (open ? " open" : "") + '" data-id="' + esc(p.id) + '">' +
        (p.img ? '<button type="button" class="th zoom k-' + kind + '" data-act="zoom" aria-label="放大看「' + esc(p.title) + '」的照片">' + th + "</button>"
          : '<span class="th k-' + kind + '">' + th + "</span>") +
        '<span class="bd"><button type="button" class="nm" data-act="open" aria-expanded="' + open + '" aria-controls="det-' + esc(p.id) + '">' +
        (rk ? '<span class="lead r' + rk + '">第 ' + rk + "</span>" : "") + "<span>" + esc(p.title) + "</span></button>" +
        '<span class="meta">' + meta + badges + (waiting ? '<span class="wait">待送出</span>' : "") + "</span>" +
        '<span class="bar" aria-hidden="true"><span style="width:' + Math.round(n / max * 100) + '%"></span></span>' +
        '<span class="who">' + av + '<span class="cnt">' + (n ? n + " 票" : "還沒人投") + "</span></span>" + det + "</span>" +
        '<button type="button" class="vb' + (on ? " on" : "") + '" data-act="vote" aria-pressed="' + on + '" aria-label="' + (on ? "取消投給" : "投給") + esc(p.title) + '">' +
        '<span class="mk" aria-hidden="true">' + (on ? "✓" : "＋") + "</span><span>" + (on ? "已投" : "投票") + "</span></button></li>";
    }).join("");
  }

  /* 點小圖放大：先用小圖墊著，大圖載好再換；大圖沒有就留小圖 */
  var lbBack = null;
  function bigOf(url) { return String(url || "").replace(/\/330px-/, "/960px-"); }
  function openZoom(id, from) {
    var p = view().list.filter(function (x) { return x.id === id; })[0];
    if (!p || !p.img) return;
    var lb = $("lightbox");
    if (!lb) {
      lb = document.createElement("div");
      lb.id = "lightbox"; lb.className = "lb"; lb.hidden = true;
      lb.setAttribute("role", "dialog"); lb.setAttribute("aria-modal", "true");
      lb.innerHTML = '<button type="button" class="lb-x" data-lb-close aria-label="關閉照片">×</button>' +
        '<figure><img alt=""><figcaption><b></b><span class="credit"></span></figcaption></figure>';
      document.body.appendChild(lb);
    }
    var img = lb.querySelector("img"), big = bigOf(p.img);
    img.src = p.img; img.alt = p.title;
    if (big !== p.img) {
      var pre = new Image();
      pre.referrerPolicy = "no-referrer";
      pre.onload = function () { if (img.getAttribute("data-for") === id) img.src = big; };
      pre.src = big;
    }
    img.setAttribute("data-for", id);
    img.referrerPolicy = "no-referrer";
    lb.setAttribute("aria-label", p.title + " 的照片");
    lb.querySelector("b").textContent = p.title;
    lb.querySelector(".credit").innerHTML = p.imgSrc ? (p.imgNote ? "照片為" + esc(p.imgNote) + "・" : "照片：") +
      '<a target="_blank" rel="noopener" href="' + esc(p.imgSrc) + '">Wikimedia Commons（作者與授權）</a>' : "";
    lbBack = from || null;
    lb.hidden = false;
    document.body.classList.add("sheet-open");
    lb.querySelector(".lb-x").focus();
  }
  function closeZoom() {
    var lb = $("lightbox");
    if (!lb || lb.hidden) return false;
    lb.hidden = true;
    lb.querySelector("img").removeAttribute("data-for");
    document.body.classList.remove("sheet-open");
    if (lbBack && document.contains(lbBack)) lbBack.focus();
    lbBack = null;
    return true;
  }

  var toastT = 0;
  function toast(msg) {
    var t = $("toast"); t.textContent = msg; t.hidden = false;
    clearTimeout(toastT); toastT = setTimeout(function () { t.hidden = true; }, 2200);
  }

  function vote(id) {
    var name = me();
    if (!name) { askName(function () { vote(id); }); return; }
    var v = view();
    var on = (v.votes[id] || []).indexOf(name) < 0;
    state.pending[pendKey(id, name)] = { id: id, name: name, on: on }; save(K_PEND, state.pending);
    render();
    var p = v.list.filter(function (x) { return x.id === id; })[0];
    var n = (withPending(state.votes, state.pending)[id] || []).length;
    toast(on ? "已投給「" + (p ? p.title : "") + "」・" + n + " 票" : "已取消投給「" + (p ? p.title : "") + "」");
    flush();
  }

  /* 名字 */
  var afterName = null;
  function askName(cb) {
    afterName = cb || null;
    var names = knownNames().slice().reverse();
    Object.keys(state.votes).forEach(function (k) { (state.votes[k] || []).forEach(function (n) { if (names.indexOf(n) < 0) names.push(n); }); });
    (cfg.roster || []).forEach(function (n) { if (names.indexOf(n) < 0) names.push(n); });
    $("names").innerHTML = names.slice(0, 10).map(function (n) { return '<button type="button" class="chip" data-name="' + esc(n) + '">' + esc(n) + "</button>"; }).join("");
    $("nameInput").value = me();
    openSheet("nameSheet");
  }
  function pickName(n) {
    n = cleanName(n);
    if (!n) { $("nameInput").focus(); return; }
    setMe(n); closeSheet("nameSheet"); render();
    var cb = afterName; afterName = null; if (cb) cb();
  }

  /* 提議 */
  function openPropose() {
    if (!me()) { askName(openPropose); return; }
    $("pTitle").value = ""; $("pWhere").value = ""; $("pIntro").value = ""; $("pErr").hidden = true;
    if (BY_AREA) { setArea(state.tab === "all" ? TABS[1][0] : state.tab); setKind("spot"); }
    else setKind(state.tab === "all" ? "food" : state.tab);
    openSheet("propSheet");
  }
  var pKind = "food";
  function setKind(k) {
    pKind = k;
    Array.prototype.forEach.call(document.querySelectorAll("#pKinds button"), function (b) { b.setAttribute("aria-pressed", String(b.getAttribute("data-k") === k)); });
  }
  var pArea = "";
  function setArea(k) {
    pArea = k;
    Array.prototype.forEach.call(document.querySelectorAll("#pAreas button"), function (b) { b.setAttribute("aria-pressed", String(b.getAttribute("data-a") === k)); });
  }
  function submitPropose(ev) {
    ev.preventDefault();
    var p;
    try { p = makeProposal({ title: $("pTitle").value, where: $("pWhere").value, intro: $("pIntro").value, kind: pKind, place: BY_AREA ? pArea : "" }, me(), cfg.place); }
    catch (e) { $("pErr").textContent = e.message; $("pErr").hidden = false; $("pTitle").focus(); return; }
    var exists = view().list.some(function (x) { return String(x.title).trim() === p.title; });
    if (exists) { $("pErr").textContent = "「" + p.title + "」已經在清單上了，直接投票就好。"; $("pErr").hidden = false; return; }
    state.pendProps.push(p); save(K_PEND_P, state.pendProps);
    state.pending[pendKey(p.id, me())] = { id: p.id, name: me(), on: true }; save(K_PEND, state.pending); // 提議的人先投自己一票
    closeSheet("propSheet");
    state.tab = "all"; state.keep = null; render();
    toast("已提議「" + p.title + "」，也幫你投了一票");
    flush();
  }

  /* 底部面板 */
  var lastFocus = null;
  function openSheet(id) {
    lastFocus = document.activeElement;
    var s = $(id); s.hidden = false; document.body.classList.add("sheet-open");
    var f = s.querySelector("input,button"); if (f) setTimeout(function () { f.focus(); }, 30);
  }
  function closeSheet(id) {
    $(id).hidden = true; document.body.classList.remove("sheet-open");
    if (lastFocus && lastFocus.focus) lastFocus.focus();
  }

  // 舊版只存在這支手機的票，第一次打開時排進待送出（之後照常補送）
  function importLegacy() {
    if (!cfg.legacyVotesKey || load(LS + "vote_legacy_done_v1", false)) return;
    var known = (cfg.seed || []).map(function (p) { return p.id; });
    var add = legacyPending(load(cfg.legacyVotesKey, {}), state.votes, known);
    Object.keys(add).forEach(function (k) { if (!state.pending[k]) state.pending[k] = add[k]; });
    save(K_PEND, state.pending); save(LS + "vote_legacy_done_v1", true);
  }

  function init() {
    if (BY_AREA && $("pAreas")) {
      $("pAreas").innerHTML = TABS.slice(1).map(function (t) { return '<button type="button" data-a="' + esc(t[0]) + '" aria-pressed="false">' + esc(t[1]) + "</button>"; }).join("");
      $("pAreaWrap").hidden = false;
    }
    importLegacy();
    render();
    document.addEventListener("click", function (e) {
      var lb = $("lightbox");
      if (lb && !lb.hidden && lb.contains(e.target)) { if (!e.target.closest("a")) closeZoom(); return; }
      var t = e.target.closest("[data-tab],[data-act],[data-name],#retry,#who,[data-close],#pKinds button,#pAreas button");
      if (!t) { if (e.target.classList && e.target.classList.contains("sheet")) closeSheet(e.target.id); return; }
      if (t.hasAttribute("data-tab")) { state.tab = t.getAttribute("data-tab"); state.open = null; state.keep = null; render(); return; }
      if (t.hasAttribute("data-name")) { pickName(t.getAttribute("data-name")); return; }
      if (t.hasAttribute("data-close")) { closeSheet(t.getAttribute("data-close")); return; }
      if (t.id === "who") { askName(); return; }
      if (t.id === "retry") { if (state.authNeeded && !TripData.askKey()) return; flush(); return; }
      if (t.parentNode && t.parentNode.id === "pKinds") { setKind(t.getAttribute("data-k")); return; }
      if (t.parentNode && t.parentNode.id === "pAreas") { setArea(t.getAttribute("data-a")); return; }
      var act = t.getAttribute("data-act"), row = t.closest("[data-id]"), id = row && row.getAttribute("data-id");
      if (act === "zoom" && id) { openZoom(id, t); return; }
      if (act === "vote" && id) vote(id);
      else if (act === "open" && id) { state.open = state.open === id ? null : id; render(); var b = document.querySelector('[data-id="' + id + '"] .nm'); if (b) b.focus(); }
      else if (act === "propose") openPropose();
    });
    $("nameForm").addEventListener("submit", function (e) { e.preventDefault(); pickName($("nameInput").value); });
    $("propForm").addEventListener("submit", submitPropose);
    document.addEventListener("keydown", function (e) {
      if (e.key !== "Escape") return;
      if (closeZoom()) return;
      ["nameSheet", "propSheet"].forEach(function (id) { if (!$(id).hidden) closeSheet(id); });
    });
    window.addEventListener("online", function () { flush(); });
    window.addEventListener("trip-sync-settings-changed", function () { flush(); });
    document.addEventListener("visibilitychange", function () { if (!document.hidden) refresh(); });
    refresh();
    if (!me()) setTimeout(function () { if (!me()) askName(); }, 400);
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init); else init();
})();
