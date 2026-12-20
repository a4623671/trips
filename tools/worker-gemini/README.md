# 拍收據辨識改成不需要通行碼（給 Mac 上的 Claude Code 照做）

目的：手機按「📷 拍收據自動填」時，不再跳出「輸入同步通行碼」視窗。
金鑰照舊只存在 Cloudflare Worker 的 secret `GEMINI_KEY`，網頁看不到。
記帳的 `/write/*` 照舊要通行碼，**不要動它**。

新的 `gemini-route.js` 改用這三層保護：
1. 只接受 `Origin: https://a4623671.github.io` 的請求，其他回 403。
2. 每個 IP 每分鐘最多 6 次（用 Cloudflare 的限流綁定 `GEMINI_LIMIT`；沒綁也能跑，會退回記憶體計數）。
3. 整個 Worker 每分鐘最多 30 次。超過回 429「辨識太頻繁，等一分鐘再試」。

**不要把金鑰寫進任何檔案、指令紀錄或 git。** 這次不需要重新設定金鑰。

## 步驟

1. 到 travel-data Worker 的原始碼資料夾（上次放 `gemini-route.js` 的那個）。
2. 先備份：開 `backup/before-gemini-nopass` 分支並推上去（沒有 git 就整個資料夾複製一份）。
3. 先在這個網站 repo `git pull` 拿最新版，再用本資料夾的 `gemini-route.js` 整個蓋掉 Worker 專案裡的同名檔案。
4. 主程式裡那行呼叫可以不改，也可以改成：
   ```js
   if (url.pathname === "/gemini") return handleGemini(request, env, corsHeaders);
   ```
   多傳 `isAuthorized` 沒關係，新版不會用到。**`/read`、`/write` 的程式一個字都不要改。**
5. 加限流綁定。看 Worker 用的是哪種設定檔，只加一種。**`namespace_id` 一定要有雙引號，寫成字串 `"1001"`，不能寫成數字 `1001`**（Cloudflare 規定是字串，寫成數字 deploy 會失敗）：
   - `wrangler.toml`，加在檔案最後，整段照抄：
     ```toml
     [[ratelimits]]
     name = "GEMINI_LIMIT"
     namespace_id = "1001"

       [ratelimits.simple]
       limit = 6
       period = 60
     ```
   - `wrangler.jsonc` 或 `wrangler.json`，在最外層物件加（`period` 只能是 10 或 60）：
     ```json
     "ratelimits": [
       { "name": "GEMINI_LIMIT", "namespace_id": "1001", "simple": { "limit": 6, "period": 60 } }
     ]
     ```
   若檔案裡已經有 `namespace_id` 是 `"1001"` 的別的限流，改用 `"1002"`。
   需要 wrangler 4.36.0 以上（`npx wrangler --version` 看）。
6. 部署：`npx wrangler deploy`
   - 如果部署失敗、錯誤訊息跟 `ratelimits` 有關：把第 5 步加的那段拿掉，再部署一次，回報時附上第一次的錯誤原文。程式沒綁定也能用。
   - 其他錯誤：停下來回報錯誤原文，不要繞路。
7. 驗證（都不需要金鑰或通行碼；`{}` 這種空內容不會呼叫 Gemini，不花額度）：
   ```sh
   W=https://travel-data.a4623671-97c.workers.dev
   O="Origin: https://a4623671.github.io"
   # 7a 預檢：應該是 204，有 access-control-allow-origin: https://a4623671.github.io
   curl -s -i -X OPTIONS $W/gemini -H "$O" -H "Access-Control-Request-Method: POST" -H "Access-Control-Request-Headers: content-type" | head -12
   # 7b 網站來的、沒通行碼：應該是 400，內容 {"proxy":true,"ok":false,"status":400,"message":"缺 contents"}（不是 401 就代表不擋了）
   curl -s -i -X POST $W/gemini -H "$O" -H "Content-Type: application/json" -d '{}' | grep -i -E "^HTTP|access-control-allow-origin|proxy"
   # 7c 別的網站來的：應該是 403「只接受行程網站的請求」
   curl -s -X POST $W/gemini -H "Origin: https://evil.example" -H "Content-Type: application/json" -d '{}'; echo
   # 7d 每秒打 1 次、共 20 次：前面 400，之後應該出現 429「辨識太頻繁」
   #    Cloudflare 的限流是各機房先在本地計數、背景再同步，一口氣連打可能全部放行，所以要隔一秒慢慢打
   for i in $(seq 1 20); do curl -s -X POST $W/gemini -H "$O" -H "Content-Type: application/json" -d '{}' | grep -o '"status":[0-9]*'; sleep 1; done
   ```
8. 確認讀取沒壞：
   ```sh
   curl -s $W/read/votes -H "$O" | head -c 200; echo
   ```
   應該看到投票資料（JSON，有 content 欄位）。**不要用 curl 測 `/write/*`**，那會改到大家的共用資料。
9. 回報：改了哪些檔案、有沒有加上限流綁定、第 6～8 步每一步的實際輸出（不要貼出金鑰或通行碼）。

## 不要做
- 不要把金鑰放進 `wrangler.toml` 的 `[vars]`、程式碼或任何 commit。
- 不要改 `/read`、`/write` 原本的行為與通行碼檢查。
- 不要重新執行 `wrangler secret put`，金鑰已經設好了。
- 失敗就停下來回報錯誤訊息原文，不要繞路。

## 補做：只重綁限流（第一次部署時 `namespace_id` 少了雙引號）

1. 在 Worker 設定檔找第 5 步那段；沒有就照第 5 步加上。確認是 `namespace_id = "1001"`（toml）或 `"namespace_id": "1001"`（json），**有雙引號**。
2. `npx wrangler --version`，記下版本。
3. `npx wrangler deploy`。成功的話輸出的 bindings 清單裡要看得到 `GEMINI_LIMIT`。
   失敗就**停下來**，回報錯誤訊息原文（整段），不要再拿掉綁定重新部署、不要改別的地方。
4. 只重跑第 7b 和 7d，回報實際輸出。7d 要看到 429 才算成功；20 次都沒有 429 也照實回報。
