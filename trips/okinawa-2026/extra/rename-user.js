/* 使用者改名：把雲端所有共用資料裡的舊名字換成新名字。
   新名字已有人用時兩邊合併（投票去重、分帳成員舊名標刪除、採買清單合併）。 */
(function () {
  var REPO = "https://api.github.com/repos/a4623671/cruise-votes/contents/";
  var FILES = ["votes.json", "comments.json", "plan.json", "proposals.json", "images.json", "shopping.json"];

  function b64d(s) { return new TextDecoder().decode(Uint8Array.from(atob(String(s).replace(/\s/g, "")), function (c) { return c.charCodeAt(0); })); }
  function b64e(s) {
    var bytes = new TextEncoder().encode(s), bin = "";
    for (var i = 0; i < bytes.length; i += 8192) bin += String.fromCharCode.apply(null, bytes.subarray(i, i + 8192));
    return btoa(bin);
  }

  /* 值等於舊名字、或鍵等於舊名字的地方換掉；字串陣列去重。回傳 [新值, 改了幾處] */
  function swap(value, from, to) {
    var count = 0;
    function walk(o) {
      if (Array.isArray(o)) {
        var list = o.map(walk);
        if (list.every(function (x) { return typeof x === "string"; })) list = list.filter(function (x, i) { return list.indexOf(x) === i; });
        return list;
      }
      if (o && typeof o === "object") {
        var out = {};
        Object.keys(o).forEach(function (k) {
          var key = k === from ? to : k, v = walk(o[k]);
          if (key !== k) count++;
          if (Object.prototype.hasOwnProperty.call(out, key)) {
            if (Array.isArray(out[key]) && Array.isArray(v)) v = out[key].concat(v.filter(function (x) { return out[key].indexOf(x) < 0; }));
            else if (typeof out[key] === "number" && typeof v === "number") v = Math.max(out[key], v);
            else if (out[key] && v && typeof out[key] === "object" && typeof v === "object") v = Object.assign({}, v, out[key]);
          }
          out[key] = v;
        });
        return out;
      }
      if (o === from) { count++; return to; }
      return o;
    }
    return [walk(value), count];
  }

  function swapSplit(sb, from, to, stamp) {
    var count = 0;
    if (!sb || typeof sb !== "object") return [sb, 0];
    var out = Object.assign({}, sb), entries = Object.assign({}, sb.entries || {}), members = Object.assign({}, sb.members || {});
    Object.keys(entries).forEach(function (id) {
      var r = swap(entries[id], from, to);
      if (r[1]) { r[0].ts = stamp; entries[id] = r[0]; count += r[1]; }
    });
    if (members[from] && !members[from].del) {
      members[from] = { ts: stamp, del: true };
      if (!members[to] || members[to].del) members[to] = { ts: stamp };
      count++;
    }
    out.entries = entries; out.members = members;
    return [out, count];
  }

  function transform(file, data, from, to, stamp) {
    if (file === "images.json") {
      var copy = Object.assign({}, data), n = 0;
      Object.keys(copy).forEach(function (k) {
        var r = k === "splitbill" ? swapSplit(copy[k], from, to, stamp) : swap(copy[k], from, to);
        copy[k] = r[0]; n += r[1];
      });
      return [copy, n];
    }
    if (file === "shopping.json") {
      var lists = Object.assign({}, data.lists || {}), mine = lists[from];
      if (!mine) return [data, 0];
      var theirs = lists[to];
      if (theirs) {
        var merged = Object.assign({}, theirs, mine);
        Object.keys(merged).forEach(function (k) {
          if (mine[k] && theirs[k] && typeof mine[k] === "object" && typeof theirs[k] === "object" && !Array.isArray(mine[k])) merged[k] = Object.assign({}, theirs[k], mine[k]);
        });
        mine = merged;
      }
      mine = Object.assign({}, mine, { updated: Date.now() });
      delete lists[from]; lists[to] = mine;
      return [Object.assign({}, data, { lists: lists }), 1];
    }
    return swap(data, from, to);
  }

  function renameFile(file, from, to, stamp, left) {
    var url = REPO + file;
    return TripData.read(url + "?t=" + Date.now(), { cache: "no-store" }).then(function (r) {
      if (r.status === 404) return 0;
      if (!r.ok) throw new Error("讀不到 " + file + "（" + r.status + "）");
      return r.json().then(function (j) {
        var res = transform(file, JSON.parse(b64d(j.content)), from, to, stamp);
        if (!res[1]) return 0;
        return TripData.write(url, { body: JSON.stringify({ sha: j.sha, message: "rename user", content: b64e(JSON.stringify(res[0])) }) }).then(function (w) {
          if ((w.status === 409 || w.status === 422) && left > 0) return renameFile(file, from, to, stamp, left - 1);
          if (!w.ok) throw new Error("寫不進 " + file + "（" + w.status + "）");
          return res[1];
        });
      });
    });
  }

  /* 手機裡的資料也一起換：名字、用過的名字、採買清單、分帳暫存 */
  function renameLocal(from, to, stamp) {
    try {
      var ls = localStorage;
      if (ls.getItem("discuss_name_v1") === from) ls.setItem("discuss_name_v1", to);
      var names = JSON.parse(ls.getItem("discuss_names_v1") || "[]");
      if (Array.isArray(names)) ls.setItem("discuss_names_v1", JSON.stringify(swap(names, from, to)[0]));
      var oldKey = "okinawa-shopping-v1:" + from, newKey = "okinawa-shopping-v1:" + to, mine = ls.getItem(oldKey);
      if (mine) {
        var theirs = JSON.parse(ls.getItem(newKey) || "null"), m = JSON.parse(mine);
        ls.setItem(newKey, JSON.stringify(transform("shopping.json", { lists: theirs ? { a: m, b: theirs } : { a: m } }, "a", "b", stamp)[0].lists.b));
        ls.removeItem(oldKey);
      }
      ["ok_split_doc_v1", "ok_split_pending_v1"].forEach(function (k) {
        var v = JSON.parse(ls.getItem(k) || "null");
        if (v) ls.setItem(k, JSON.stringify(swapSplit(v, from, to, stamp)[0]));
      });
    } catch (e) {}
  }

  function run(from, to) {
    var stamp = new Date().toISOString(), total = 0;
    var chain = Promise.resolve();
    FILES.forEach(function (f) {
      /* 提案只有管理者能改舊紀錄，寫不進去就略過（只影響提案人欄位） */
      chain = chain.then(function () { return renameFile(f, from, to, stamp, 2).catch(function (e) { if (f === "proposals.json") return 0; throw e; }); }).then(function (n) { total += n; });
    });
    return chain.then(function () { renameLocal(from, to, stamp); return total; });
  }

  var api = { run: run, swap: swap, swapSplit: swapSplit, transform: transform };
  if (typeof module !== "undefined") module.exports = api;
  else window.RenameUser = api;
})();
