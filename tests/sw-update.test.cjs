// sw.js：網路太慢先給了手機存的舊檔，網路後來拿到不一樣的內容時，要通知頁面（okc-stale）
const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const { resolve } = require("node:path");
const { test } = require("node:test");
const vm = require("node:vm");

const ORIGIN = "https://example.test";
const SCOPE = ORIGIN + "/okinawa-cruise-2026/";
// 快取名稱每趟不同（沖繩 okc-、札幌 spk-），從 sw.js 讀出來
const CACHE_NAME = readFileSync(resolve(__dirname, "..", "sw.js"), "utf8").match(/const CACHE = "([^"]+)"/)[1];

function load({ net }) {
  const src = readFileSync(resolve(__dirname, "..", "sw.js"), "utf8").replace("const NET_WAIT = 6000;", "const NET_WAIT = 40;");
  const stores = new Map();
  const open = name => {
    if (!stores.has(name)) stores.set(name, new Map());
    const m = stores.get(name);
    return {
      async match(key) { const hit = m.get(String(key)); return hit ? new Response(hit.body, { headers: hit.headers }) : undefined; },
      async put(key, res) { m.set(String(key.url || key), { body: await res.arrayBuffer(), headers: [...res.headers] }); },
      async keys() { return [...m.keys()].map(u => ({ url: u })); },
      async delete(key) { return m.delete(String(key.url || key)); },
    };
  };
  const messages = [];
  const handlers = {};
  const self = {
    location: new URL(SCOPE + "sw.js"),
    registration: { scope: SCOPE },
    clients: { async get(id) { return id === "page-1" ? { postMessage: m => messages.push(m) } : undefined; }, claim() {} },
    addEventListener(type, fn) { handlers[type] = fn; },
    skipWaiting() {},
  };
  const caches = { open: async name => open(name), keys: async () => [...stores.keys()], delete: async n => stores.delete(n) };
  const fetch = async request => {
    const r = await net(request);
    if (r instanceof Error) throw r;
    // 模擬同站回應（type basic）
    Object.defineProperty(r, "type", { value: "basic" });
    return r;
  };
  vm.runInNewContext(src, { self, caches, fetch, Request, Response, URL, Headers, setTimeout, clearTimeout, Promise, Uint8Array, console });
  async function get(path) {
    const waits = [];
    let responded;
    const event = {
      request: new Request(SCOPE + path),
      clientId: "page-1",
      resultingClientId: "",
      respondWith(p) { responded = p; },
      waitUntil(p) { waits.push(p); },
    };
    handlers.fetch(event);
    const res = await responded;
    const body = await res.text();
    // waitUntil 可能在 respondWith 之後才加進來
    for (let i = 0; i < waits.length; i++) await waits[i];
    return body;
  }
  return { get, messages, stores, cache: name => open(name) };
}

const delay = ms => new Promise(r => setTimeout(r, ms));
const KEY = SCOPE + "trip-data.js";

async function seed(sw, body) {
  await (await sw.cache(CACHE_NAME)).put(KEY, new Response(body));
}

test("網路慢、新版不一樣：先給舊檔，之後通知頁面，並存好新版", async () => {
  const sw = load({ net: async () => { await delay(120); return new Response("new"); } });
  await seed(sw, "old");
  assert.equal(await sw.get("trip-data.js?v=1"), "old");
  assert.deepEqual(JSON.parse(JSON.stringify(sw.messages)), [{ type: "okc-stale", file: KEY }]);
  const saved = await (await sw.cache(CACHE_NAME)).match(KEY);
  assert.equal(await saved.text(), "new");
});

test("網路慢、內容一樣：不通知", async () => {
  const sw = load({ net: async () => { await delay(120); return new Response("same"); } });
  await seed(sw, "same");
  assert.equal(await sw.get("trip-data.js"), "same");
  assert.deepEqual(sw.messages, []);
});

test("網路快：直接給新版，不通知", async () => {
  const sw = load({ net: async () => new Response("new") });
  await seed(sw, "old");
  assert.equal(await sw.get("trip-data.js"), "new");
  assert.deepEqual(sw.messages, []);
});

test("斷線：給存下的，不通知", async () => {
  const sw = load({ net: async () => new TypeError("offline") });
  await seed(sw, "old");
  assert.equal(await sw.get("trip-data.js"), "old");
  assert.deepEqual(sw.messages, []);
});

test("核心檔案清單含 site-update.js，而且每個頁面都有載入", () => {
  const root = resolve(__dirname, "..");
  assert.match(readFileSync(resolve(root, "sw.js"), "utf8"), /"site-update\.js"/);
  const pages = require("node:fs").readdirSync(root).filter(n => n.endsWith(".html") && !["admin.html", "offline.html"].includes(n));
  const missing = pages.filter(p => !readFileSync(resolve(root, p), "utf8").includes("site-update.js"));
  assert.deepEqual(missing, []);
});
