/* 只有札幌站（有 trip-day.js）才跑：分帳類別、天氣解析、斷網要先存的檔案 */
const assert = require("node:assert/strict");
const { existsSync, readFileSync } = require("node:fs");
const { resolve } = require("node:path");
const { test } = require("node:test");
const vm = require("node:vm");
const root = resolve(__dirname, "..");
const on = existsSync(resolve(root, "trip-day.js"));

test("分帳類別認得北海道常見的帳目", { skip: !on }, () => {
  const { guessCat } = require(resolve(root, "split.js"));
  const want = {
    move: ["JR快速エアポート", "包車", "去唐吉軻德的計程車", "租車雪胎"], food: ["達摩成吉思汗", "湯咖哩", "海鮮丼", "二條市場早餐", "札幌啤酒園", "溫泉蛋烏龍麵"],
    fun: ["滑雪板租借", "藻岩山纜車", "雪上摩托車", "白色戀人公園門票", "機場溫泉"], shop: ["白色戀人", "Royce 生巧克力", "藥妝"], other: ["房費差額"],
  };
  for (const k of Object.keys(want)) for (const t of want[k]) assert.equal(guessCat(t), k, t);
});

function load(search) {
  const store = new Map();
  const c = { window: {}, location: { search }, localStorage: { getItem: k => store.get(k) ?? null, setItem: (k, v) => store.set(k, v) }, Intl, Date, JSON, Promise, setTimeout, clearTimeout, fetch: () => Promise.reject(new Error("x")) };
  vm.runInNewContext(readFileSync(resolve(root, "trip-day.js"), "utf8"), c);
  return c.window.TripDay;
}
test("天氣：有預報、太早、風雪提醒", { skip: !on }, () => {
  const T = load("?d=2027-02-13"), n = Object.keys(T.CITY).length;
  const daily = { time: ["2027-02-13"], weather_code: [75], temperature_2m_max: [-2.4], temperature_2m_min: [-8.6], snowfall_sum: [22], wind_gusts_10m_max: [70] };
  const w = { ts: Date.now(), data: T.parse(Array.from({ length: n }, () => ({ daily }))) };
  assert.match(T.line("otaru", "2027-02-13", w).text, /小樽 雪，-9～-2°C・降雪約 22 cm・陣風 70/);
  assert.ok(T.line("otaru", "2027-02-13", w).warn);
  assert.equal(T.line("otaru", "2027-02-12", w), null);
  assert.match(load("?d=2026-12-22").line("sapporo", "2027-02-12", null).text, /1\/28 起會出現/);
});
test("sw.js 先存的檔案都在", { skip: !on }, () => {
  const core = /const CORE = \[([\s\S]*?)\];/.exec(readFileSync(resolve(root, "sw.js"), "utf8"))[1];
  for (const [, f] of core.matchAll(/"([^"]+)"/g)) if (f !== "./") assert.ok(existsSync(resolve(root, f)), f);
  assert.match(core, /emergency\.html/);
});
