# 旅行網站 trips

結構與新增行程的步驟見 README.md。

- 只改 `engine/` 和 `trips/<行程>/`，不要直接改 `_site/`（建置產物，不進 repo）。
- 改了 `engine/` 之後一定要跑 `tools/test.sh` 和 `tools/check-okinawa-parity.sh <沖繩舊站 clone>`：沖繩對照版必須和原本網站逐檔相同（`tools/okinawa-parity-allow.txt` 列的刻意差異除外）。
  要讓沖繩以外的行程不一樣，用 `⟪if:開關⟫…⟪/if:開關⟫`、`⟪鍵⟫` 或 `⟪block:名稱⟫`，沖繩那份填原本的內容。寫給維護者的註記用 `⟪# …⟫`，建置時會拿掉。
- 每趟的快取前綴（`cache.prefix`）和手機資料前綴（`ls`）不能重複。
- 每個頁面都要在 `</body>` 前載入 `site-update.js`（tests/sw-update.test.cjs 會擋）。
- 改完推上 main，Actions 會測試、比對、發布；發布後在手機寬度（500px）開線上版確認。
- 文字一律繁體中文（台灣用語）。
