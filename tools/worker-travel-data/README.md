# travel-data Worker：加上每趟行程分開存（2026-12-20）

這次只改一件事：同步服務多認得 `trip/<行程>/<項目>`，寫到 `cruise-votes/trips/<行程>/`。
沖繩原本的項目（`plan`、`images`…）照舊寫在 cruise-votes 根目錄，不受影響。
目前開放的行程：`sapporo-2027`（在 `worker.mjs` 的 `TRIPS`）。

`worker.mjs` 是從 Cloudflare 上 2026-12-20 部署中的版本整理出來的，只動了三處：
新增 `routeOf()`、讀寫時改用 `routeOf()` 找項目、提案檔判斷改看檔名最後一段（`leaf`）。
`gemini-route.js` 和 okinawa-cruise-2026 repo 的 tools/worker-gemini/gemini-route.js 相同，沒有改。
測試：`node --test tests/worker-routes.test.mjs`（不連網，用假的 GitHub 回應）。

## Mac 上的步驟（照順序做，每步回報結果）

1. 到 travel-data Worker 的專案資料夾（12/11 部署 gemini 路由時用的那個，裡面有 worker.mjs、gemini-route.js、wrangler 設定檔）。
2. 備份：`cp worker.mjs worker.mjs.bak-20261220`
3. 取得新版：`git clone --depth 1 https://github.com/a4623671/trips /tmp/trips-20261220`
4. 比對：`diff worker.mjs.bak-20261220 /tmp/trips-20261220/tools/worker-travel-data/worker.mjs`
   - 預期差異：開頭註解和 import 寫法、`__name(...)` 這類打包痕跡、新增 `TRIPS`／`routeOf`、`routes.get(...)` 改成 `routeOf(...)`、`filename === "proposals.json"` 改成 `leaf === "proposals.json"`。
   - 如果還有別的差異（例如路由清單、權限判斷不一樣），先停下來回報，不要部署。
5. 套用：`cp /tmp/trips-20261220/tools/worker-travel-data/worker.mjs worker.mjs`
6. 部署：`npx wrangler deploy`
7. 檢查（兩個都要回傳含 "sha" 的 JSON）：
   - 沖繩照舊：`curl -s -H 'Origin: https://a4623671.github.io' https://travel-data.coolfan.workers.dev/read/plan | head -c 120`
   - 札幌：`curl -s -H 'Origin: https://a4623671.github.io' https://travel-data.coolfan.workers.dev/read/trip/sapporo-2027/plan | head -c 120`
8. 有問題要還原：`cp worker.mjs.bak-20261220 worker.mjs && npx wrangler deploy`

部署前札幌網站照樣能看（直接讀 GitHub），只是分帳、排程的修改存不回去。
