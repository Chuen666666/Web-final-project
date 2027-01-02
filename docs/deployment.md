# 部署與維運

## 正式站發布

正式站使用 Cloudflare Worker `web-final-project`。Workers Static Assets 供應 `frontend/` 內的靜態檔案，Worker 處理日記 API 與模型資產。自訂網域、靜態路由與 D1 繫結以 [wrangler.jsonc](../wrangler.jsonc) 為準。[正式站](https://final.chuen666666.com/)

程式變更以 Wrangler 手動發布。使用有該 Worker 管理權限的 Cloudflare 帳號，從已通過 CI 且合併的 `main` 準備版本。先上傳，驗證版本 URL 後再切換流量。

```sh
npx wrangler versions upload --config wrangler.jsonc
npx wrangler versions deploy '<version-id>@100%' --config wrangler.jsonc
```

將 `<version-id>` 換成上傳指令回傳的版本 ID。版本 URL 可能共用正式環境的資料來源。驗收時使用合成日記與隔離的測試資料，避免對正式帳號資料寫入測試內容。[Cloudflare 版本與發布文件](https://developers.cloudflare.com/workers/versions-and-deployments/)

切換後以正式網域驗證首頁與使用說明。未登入時，日記 API 應回傳 `401`，而受保護的前端頁面會顯示公開介紹。用測試帳號確認登入、日記列表與登出流程。發現異常時，可在 Cloudflare Workers & Pages 核對目前版本與自訂網域。[正式站系統架構圖](architecture.md#正式站系統架構圖)

## 正式模型與資料庫

Cloudflare D1 保存帳號日記與分析結果。ONNX Runtime Web 在使用者裝置執行 MacBERT V2 的量化編碼器，前端將主要情緒、17 類分數與模型版本寫入日記 API。[資料與儲存設計](database.md#私人日記)

登入或恢復工作階段後，瀏覽器在背景準備模型。首次下載權重、分類層、WASM 和分詞器共約 88 MB。權重使用 Cache API，其他版本化資產可由 HTTP 快取重用。權重與分類層載入時都驗證 SHA-256。確認模型可用且符合正式版本清單後，瀏覽器才清除已淘汰的 ONNX 快取。[正式模型清單與雜湊](https://final.chuen666666.com/models/manifest.json)

初始化 D1 或發布資料表遷移時，先核對目標繫結及遷移清單。

```sh
npx wrangler d1 migrations apply DIARIES --remote
```

模型更新須另發版本化資產，並同步更新[模型版本設定](../frontend/model-metadata.js)的版本與雜湊。權重或網站推論方式變更時提升模型世代。ONNX 和 WASM 使用 gzip 傳輸。第 3 代的分數保存在既有 `analysis_result` JSON 欄位。[瀏覽器模型發行版](https://github.com/Chuen666666/Web-final-project/releases/tag/macbert-context-v2-browser-q8-1)

模型驗收涵蓋登入後下載、自動分析、17 類分數、每月分布、同世代重判與批次選取舊世代。重判失敗時，先前成功的結果應仍可讀取。

[本機模型試閱](../README.md#在本機從前端跑模型)由 Python 載入[V2 ZIP](model.md#微調模型交接)。瀏覽器資產以這份 ZIP [匯出](model.md#瀏覽器模型)，更新時需各自發佈對應資產。

## Google 登入

網站透過 Firebase Authentication 的 Google 提供者登入，前端由 Cloudflare 提供。Firebase SDK 管理登入、登出及目前分頁工作階段。專案 `diary-chuen666666` 已啟用 Google 並授權 `final.chuen666666.com`。[Firebase Authentication 設定](https://console.firebase.google.com/project/diary-chuen666666/authentication/settings)

公開 Web SDK 設定放在 [`frontend/firebase-config.js`](../frontend/firebase-config.js)。Google OAuth client secret 及服務帳號金鑰由雲端管理。若要從獨立試閱網址測試真實登入，先在 Firebase 的 Authorized domains 授權該 hostname。

變更登入設定後，從自訂網域開啟首頁，測試導覽列右上角的「登入」。登入後確認日記列表與情緒概覽會顯示，「撰寫新日記」能開啟獨立表單。從帳號選單登出後，確認回到公開首頁。

整合方式參考 [Firebase 的 Google 登入文件](https://firebase.google.com/docs/auth/web/google-signin)。
