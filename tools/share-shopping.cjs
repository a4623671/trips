/* 把沖繩站採買排行的資料和用得到的商品照，複製一份到別趟行程的輸出資料夾（檔名加 jp-）。
   這樣那趟自己的 sw.js 和「整站離線」才存得到，斷網也打得開。由 tools/build.py 依 trip.json 的 shareShopping 執行。
   用法：node tools/share-shopping.cjs <來源 extra 資料夾> <輸出資料夾> <不要的分類,逗號分隔> */
const fs = require("node:fs"), path = require("node:path"), vm = require("node:vm");
const [src, out, skipArg = ""] = process.argv.slice(2);
const skip = new Set(skipArg.split(",").filter(Boolean));
const FILES = ["shopping-photos.js", "shopping-ranks-data.js", "shopping-price-list.js", "shopping-prices.js"];
for (const f of FILES) fs.copyFileSync(path.join(src, f), path.join(out, "jp-" + f));
const read = f => fs.readFileSync(path.join(src, f), "utf8");
const { photos, groups } = vm.runInNewContext(read(FILES[0]) + "\n" + read(FILES[1]) + "\n({ photos: OkinawaShoppingPhotos, groups: OkinawaShoppingRanks.groups })", {});
const urls = new Set();
for (const g of groups) {
  if (skip.has(g.id)) continue;
  for (const k of ["video", "taiwan"]) for (const [title] of g[k] || []) {
    const p = photos.get(title);
    if (p && p.url && /^images\/[\w./-]+$/.test(p.url) && !p.url.includes("..")) urls.add(p.url);
  }
}
for (const u of urls) {
  fs.mkdirSync(path.dirname(path.join(out, u)), { recursive: true });
  fs.copyFileSync(path.join(src, u), path.join(out, u));
}
console.log(`採買排行共用：${FILES.length} 個資料檔、${urls.size} 張商品照`);
