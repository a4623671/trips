/* 「今天是第幾天」和每日天氣：首頁的今天卡和行程頁共用。
   網址加 ?d=2027-02-16 可以模擬某一天（測試用）。
   天氣來自 Open-Meteo（免金鑰），只給 16 天內的預報；存一份在手機，斷網顯示上次抓到的。 */
(function () {
  "use strict";
  var DATES = ["2027-02-12", "2027-02-13", "2027-02-14", "2027-02-15", "2027-02-16", "2027-02-17", "2027-02-18", "2027-02-19", "2027-02-20", "2027-02-21"];
  var CITY = {
    sapporo: ["札幌", 43.06, 141.35], otaru: ["小樽", 43.19, 140.99], tomamu: ["Tomamu", 43.06, 142.63], furano: ["富良野", 43.34, 142.38],
    asahikawa: ["旭川", 43.77, 142.48], biei: ["美瑛", 43.59, 142.46], shikotsu: ["支笏湖", 42.77, 141.40], chitose: ["新千歲機場", 42.78, 141.69]
  };
  // 行程頁每個方案（plan 的 id）看哪裡的天氣
  var PLAN_CITY = { day0: "sapporo", day1A: "otaru", day1B: "sapporo", day2: "tomamu", day3A: "tomamu", day3B: "furano", day4A: "tomamu", day4B: "asahikawa", day5A: "tomamu", day5B: "biei", day6: "tomamu", day7: "sapporo", day8: "shikotsu", day9: "chitose" };
  var LS = "hokkaido-2027:wx_v1", LS_STATE = "hokkaido-2027:itin_v1", FRESH = 3 * 3600e3, AHEAD = 15;

  function dateIn(tz, t) { return new Intl.DateTimeFormat("en-CA", { timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit" }).format(t || new Date()); }
  // 出發前照台灣日期，2/12 起照日本日期
  function today() {
    var q = (location.search.match(/[?&]d=(\d{4}-\d{2}-\d{2})/) || [])[1];
    if (q) return q;
    var tw = dateIn("Asia/Taipei");
    return tw < DATES[0] ? tw : dateIn("Asia/Tokyo");
  }
  function addDays(d, n) { return new Date(Date.parse(d + "T00:00:00Z") + n * 864e5).toISOString().slice(0, 10); }
  function diff(a, b) { return Math.round((Date.parse(a + "T00:00:00Z") - Date.parse(b + "T00:00:00Z")) / 864e5); }
  function md(d) { return (+d.slice(5, 7)) + "/" + (+d.slice(8, 10)); }
  function label(d) { return md(d) + "（" + "日一二三四五六"[new Date(d + "T00:00:00Z").getUTCDay()] + "）"; }
  function load(k, d) { try { var v = JSON.parse(localStorage.getItem(k)); return v && typeof v === "object" ? v : d; } catch (e) { return d; } }
  function save(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} }

  function icon(c) {
    c = +c;
    if (c === 0) return ["☀️", "晴"]; if (c <= 2) return ["🌤", "晴時多雲"]; if (c === 3) return ["☁️", "陰"]; if (c <= 48) return ["🌫", "霧"];
    if (c <= 57) return ["🌦", "毛毛雨"]; if (c <= 67) return ["🌧", "雨"]; if (c <= 77) return ["🌨", "雪"]; if (c <= 82) return ["🌧", "陣雨"]; if (c <= 86) return ["🌨", "陣雪"]; return ["⛈", "雷雨"];
  }
  var KEYS = Object.keys(CITY);
  function parse(j) {
    var arr = Array.isArray(j) ? j : [j], out = {};
    if (arr.length !== KEYS.length) throw new Error("wx");
    arr.forEach(function (x, i) {
      var d = x && x.daily, o = out[KEYS[i]] = {};
      if (!d || !Array.isArray(d.time)) throw new Error("wx");
      d.time.forEach(function (t, k) {
        if (DATES.indexOf(t) < 0 || d.temperature_2m_max[k] == null) return;
        o[t] = { c: d.weather_code[k], hi: Math.round(d.temperature_2m_max[k]), lo: Math.round(d.temperature_2m_min[k]), sn: Math.round(d.snowfall_sum[k] || 0), g: Math.round(d.wind_gusts_10m_max[k] || 0) };
      });
    });
    return out;
  }
  // 回傳 {ts, data}；旅程還超過 15 天或已結束就不抓
  var running = null;
  function weather() {
    var c = load(LS, null), t = today();
    if (diff(DATES[0], t) > AHEAD || t > DATES[9]) return Promise.resolve(c);
    if (c && Date.now() - c.ts < FRESH && c.day === dateIn("Asia/Tokyo")) return Promise.resolve(c);
    if (running) return running;
    var url = "https://api.open-meteo.com/v1/forecast?latitude=" + KEYS.map(function (k) { return CITY[k][1]; }).join(",") + "&longitude=" + KEYS.map(function (k) { return CITY[k][2]; }).join(",") +
      "&daily=weather_code,temperature_2m_max,temperature_2m_min,snowfall_sum,wind_gusts_10m_max&timezone=Asia%2FTokyo&forecast_days=16";
    var ctl = window.AbortController ? new AbortController() : null, tm = setTimeout(function () { if (ctl) ctl.abort(); }, 10000);
    running = fetch(url, { cache: "no-store", signal: ctl ? ctl.signal : undefined }).then(function (r) { if (!r.ok) throw new Error("wx " + r.status); return r.json(); })
      .then(function (j) { var n = { ts: Date.now(), day: dateIn("Asia/Tokyo"), data: parse(j) }; save(LS, n); return n; })
      .catch(function () { return c ? Object.assign({ old: true }, c) : { fail: true }; })
      .then(function (r) { clearTimeout(tm); running = null; return r; });
    return running;
  }
  // 一行文字：{icon, text, warn}
  function line(city, date, w) {
    var name = CITY[city][0], x = w && w.data && w.data[city] && w.data[city][date], t = today();
    if (x) {
      var ic = icon(x.c), at = w.old ? new Date(w.ts) : null;
      return { icon: ic[0], text: name + " " + ic[1] + "，" + x.lo + "～" + x.hi + "°C" + (x.sn ? "・降雪約 " + x.sn + " cm" : "") + (x.g >= 40 ? "・陣風 " + x.g + " km/h" : "") + (at ? "（" + (at.getMonth() + 1) + "/" + at.getDate() + " 抓的）" : ""),
        warn: x.g >= 60 || x.sn >= 15 ? "風雪可能很大，出門前先看 JR 和路況" : "" };
    }
    if (diff(date, t) > AHEAD) return { icon: "🌤", text: name + "預報約 " + md(addDays(date, -AHEAD)) + " 起會出現・2 月均溫約 -8～-3°C", warn: "" };
    if (date < t) return null;
    return { icon: "🌤", text: name + "預報" + (w && w.fail ? "抓不到，連上網路再打開一次" : w ? "還沒出來" : "讀取中…"), warn: "" };
  }

  // 行程頁記住的選擇：{plan:{1:"A"}, off:{"D1 薄野晚餐":1}, on:{…}}
  function state() { var s = load(LS_STATE, {}); return { plan: s.plan || {}, off: s.off || {}, on: s.on || {} }; }
  window.TripDay = { DATES: DATES, CITY: CITY, PLAN_CITY: PLAN_CITY, today: today, diff: diff, md: md, label: label, weather: weather, line: line, parse: parse, state: state, saveState: function (s) { save(LS_STATE, s); } };
})();
