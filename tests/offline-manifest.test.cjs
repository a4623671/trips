const assert = require("node:assert/strict");
const { readFileSync, readdirSync, statSync } = require("node:fs");
const { createHash } = require("node:crypto");
const { resolve, join, relative } = require("node:path");
const { test } = require("node:test");

const root = resolve(__dirname, "..");
const manifest = JSON.parse(readFileSync(resolve(root, "offline-manifest.json"), "utf8"));
const skip = new Set(["admin.html", "sw.js", "offline-manifest.json"]);

function walk(dir) {
  return readdirSync(dir).flatMap(name => {
    const path = join(dir, name);
    return statSync(path).isDirectory() ? walk(path) : [relative(root, path).split("\\").join("/")];
  });
}

test("首頁下載清單涵蓋每個頁面、程式、樣式與圖片，內容和檔案一致", () => {
  const listed = new Map(manifest.files.map(f => [f.u, f]));
  const expected = readdirSync(root).filter(n => /\.(html|js|css)$/.test(n) && !skip.has(n)).concat(walk(resolve(root, "images")));
  const missing = expected.filter(u => !listed.has(u));
  assert.deepEqual(missing, [], "清單少了這些檔案，請執行 python3 tools/build-offline-manifest.py");
  const changed = [];
  for (const f of manifest.files) {
    if (f.u === "./") continue;
    const data = readFileSync(resolve(root, f.u));
    const h = createHash("sha1").update(data).digest("hex").slice(0, 12);
    if (h !== f.h || data.length !== f.s) changed.push(f.u);
  }
  assert.deepEqual(changed, [], "這些檔案改過但清單沒更新，請執行 python3 tools/build-offline-manifest.py");
  // 每趟都有的頁面一定要在清單裡；只有某趟才有的頁面（船上導航、三港討論區）有檔案就要在清單裡
  for (const page of ["index.html", "final.html", "itinerary.html", "prep.html", "split.html", "recap.html", "emergency.html"]) {
    assert.ok(listed.has(page), page);
  }
  for (const page of ["ship.html", "naha.html", "guide.html"]) {
    if (require("node:fs").existsSync(resolve(root, page))) assert.ok(listed.has(page), page);
  }
});
