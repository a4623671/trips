# 旅行網站（一套程式，換資料就能用）

網址：https://a4623671.github.io/trips/<行程>/，例如 `sapporo-2027/`。

## 資料夾

- `engine/`：每趟共用的頁面和程式（首頁倒數、每日行程、分帳、回顧、天氣、離線、準備清單、緊急資訊、排程板、退稅）。檔案裡的 `⟪…⟫` 由每趟的資料填入。
- `trips/<行程>/`：一趟行程的全部資料
  - `trip.json`：名稱、日期、地點、快取名稱、資料位置、開關（`features`）
  - `blocks/`：大段內容（每天的地點、首頁卡片、準備清單、緊急聯絡…）
  - `extra/`：只有這趟才有的檔案（圖示、這趟才有的頁面）
- `tools/build.py`：組成網站，輸出到 `_site/<行程>/`
- `tools/test.sh`：每趟各建一份來跑 `tests/`，另外測同步服務路由
- `tools/check-okinawa-parity.sh`：確認 `okinawa-2026` 組出來和原本的沖繩網站逐檔相同
- `tools/worker-travel-data/`：同步服務（travel-data Worker）新版程式與部署步驟

推上 main 後 GitHub Actions 會測試、比對、建置並發布。

## 新增一趟行程

1. 複製 `trips/sapporo-2027/` 成新資料夾，改 `trip.json`：`id`、日期、`cache.prefix`（每趟不同，例如 `spk`）、`ls`（手機存資料的前綴，例如 `sapporo-2027:`）、`data` 的資料夾路徑、`app` 名稱與圖示。
2. 改 `blocks/` 裡的每天地點（`itin-days.js`、`plan-days.js`、`recap-days.js`、`home-route.html`）和內容。
3. 在 `cruise-votes` 開 `trips/<行程>/` 放空白資料（照 `sapporo-2027` 那份）。
4. 同步服務的 `TRIPS` 加上行程名稱後重新部署（`tools/worker-travel-data/README.md`）。
5. `home/index.html` 加一個入口。

## 開關（trip.json 的 features）

- `cruise`：郵輪用語（下船、上船、啟航、碼頭）。陸上行程設 false。
- `shipNav`：船上導航。`cardIntro`：行程卡介紹（trip-intro.js）。
- `guidePages`：沖繩的三港討論區頁面。`shopping`：沖繩的採買頁。

## 注意

- 同一個網域底下有好幾趟網站，快取和手機存的資料都要用各趟自己的前綴；`sw.js` 只清自己前綴的舊快取。
- 原本的沖繩網站（okinawa-cruise-2026）的 `sw.js` 會清掉所有不認得的快取；那邊如果改版 `sw.js`，要一起改成只清 `okc-` 開頭的，不然會清掉札幌的離線資料。
