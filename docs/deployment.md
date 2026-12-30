# 部署

## 前端試閱站

前端已部署到 Cloudflare Workers Static Assets。網站網址為 [final.chuen666666.com](https://final.chuen666666.com)，使用 `web-final-project` Worker 的 Custom Domain。Cloudflare 管理該網域的 DNS 和 HTTPS，並直接供應 `frontend/` 內的靜態檔案。第一版使用 `main` 的 `c0e3f37` 內容。

目前以 Wrangler 手動發布。登入管理這個 Worker 的 Cloudflare 帳號後，在已同步的 `main` 工作目錄執行以下指令。部署設定記錄在 [`wrangler.jsonc`](../wrangler.jsonc)。

```sh
npx wrangler deploy
```

發布後，確認登出狀態下的首頁顯示產品介紹，且「查看使用說明」可開啟[使用說明](https://final.chuen666666.com/?view=guide)。用未登入視窗開啟日記和統計網址，應顯示公開介紹。用全新帳號登入後，確認日記列表從空白開始。若有異常，可在 Cloudflare 的 Workers & Pages 介面檢查 `web-final-project` 的最新部署版本和 Custom Domain 設定。

## 正式模型與資料庫

正式站由同一個 Worker 提供畫面、登入後的日記 API 和瀏覽器模型檔案。Cloudflare D1 在 APAC 區域保存帳號日記。ONNX Runtime Web 在使用者裝置執行公開 MacBERT 的量化版，分析時只將情緒結果傳回 API。原始日記仍透過登入 API 保存。

訪客可使用公開首頁與說明。登入或恢復既有登入後，同源 Web Worker 在背景準備模型，首次需約 94 MB 的權重、WASM 和分詞器。大型權重使用 Cache API，每次載入都驗證 SHA-256。權重準備成功且與正式模型清單相符時，Worker 清除同一網站模型快取裡的舊 ONNX 權重。其他版本化執行檔仍使用瀏覽器 HTTP 快取。清除網站資料或更換裝置之後，瀏覽器會在下次登入時再次準備模型。

```sh
npx wrangler d1 migrations apply DIARIES --remote
npx wrangler deploy
```

部署前確認[瀏覽器資產發行版](https://github.com/Chuen666666/Web-final-project/releases/tag/vad-browser-q8-2)的資產齊全。資產發行版 v2 將 ONNX 和 WASM 以 gzip 傳輸。更新權重時另發資產版，同步更新[模型版本資料](../frontend/model-metadata.js)的版本與雜湊。權重或產品推論方式有變動時提升世代。驗收時登入並確認模型準備狀態，建立合成日記等待自動分析，再測同代重判、全選舊代及失敗時保留結果。

[本機模型試閱](../README.md#在本機從前端跑模型)由 Python 載入[另一份 V2 ZIP](model.md#微調模型交接)。發佈該 ZIP 只會影響使用相應下載設定的 Python 環境。正式站仍載入 `vad-browser-q8-2` 的瀏覽器資產。

## Google 登入

網站透過 Firebase Authentication 的 Google 提供者登入，前端由 Cloudflare 提供。Firebase SDK 管理登入、登出及目前分頁工作階段。專案 `diary-chuen666666` 已啟用 Google 並授權 `final.chuen666666.com`。[Firebase Authentication 設定](https://console.firebase.google.com/project/diary-chuen666666/authentication/settings)

公開 Web SDK 設定放在 [`frontend/firebase-config.js`](../frontend/firebase-config.js)。Google OAuth client secret 及服務帳號金鑰由雲端管理。若要從獨立試閱網址測試真實登入，先在 Firebase 的 Authorized domains 授權該 hostname。

變更登入設定後，從自訂網域開啟首頁，測試導覽列右上角的「登入」。登入後確認日記列表與情緒概覽會顯示，「撰寫新日記」能開啟獨立表單。從帳號選單登出後，確認回到公開首頁。

整合方式參考 [Firebase 的 Google 登入文件](https://firebase.google.com/docs/auth/web/google-signin)。
