# 部署

## 前端試閱站

前端已部署到 Cloudflare Workers Static Assets。網站網址為 [final.chuen666666.com](https://final.chuen666666.com)，使用 `web-final-project` Worker 的 Custom Domain。Cloudflare 管理該網域的 DNS 和 HTTPS，並直接供應 `frontend/` 內的靜態檔案。第一版使用 `main` 的 `c0e3f37` 內容。

目前以 Wrangler 手動發布。登入管理這個 Worker 的 Cloudflare 帳號後，在已同步的 `main` 工作目錄執行以下指令。部署設定記錄在 [`wrangler.jsonc`](../wrangler.jsonc)。

```sh
npx wrangler deploy
```

發布日記版後，開啟首頁確認登入與示範入口。用[免登入示範模式](https://final.chuen666666.com/?mode=demo)和[示範情緒統計](https://final.chuen666666.com/?mode=demo&view=stats)確認範例、示範分析與期間統計可使用。登入帳號後確認日記從空白開始。若有異常，可在 Cloudflare 的 Workers & Pages 介面檢查 `web-final-project` 的最新部署版本和 Custom Domain 設定。

## 正式模型與資料庫

正式站由同一個 Worker 提供畫面、登入後的日記 API 和瀏覽器模型檔案。Cloudflare D1 在 APAC 區域保存帳號日記。ONNX Runtime Web 在使用者裝置執行量化版 MacBERT，分析時只將情緒結果傳回 API。原始日記仍透過登入 API 保存。模型檔來自固定的 GitHub Release，Worker 提供同源下載。首次下載包含約百 MB 的模型權重及 WASM 執行檔。

```sh
npx wrangler d1 migrations apply DIARIES --remote
npx wrangler deploy
```

部署前確認 [瀏覽器模型發行版](https://github.com/Chuen666666/Web-final-project/releases/tag/vad-browser-q8-1) 的資產齊全。更新模型時另發版本，並同步更新 Worker 下載路徑及 [模型版本資料](../frontend/model-metadata.js) 中的雜湊。基本驗收為登入後建立合成測試日記、完成分析、重新整理後確認文章及結果仍在，再刪除該筆測試日記。訪客模式仍可獨立操作。

Python 同源推論仍可用於[本機模型試閱](../README.md#在本機從前端跑模型)。

## Google 登入

網站透過 Firebase Authentication 的 Google 提供者登入，前端由 Cloudflare 提供。Firebase SDK 管理登入、登出及目前分頁工作階段。專案 `diary-chuen666666` 已啟用 Google 並授權 `final.chuen666666.com`。[Firebase Authentication 設定](https://console.firebase.google.com/project/diary-chuen666666/authentication/settings)

公開 Web SDK 設定放在 [`frontend/firebase-config.js`](../frontend/firebase-config.js)。Google OAuth client secret 及服務帳號金鑰由雲端管理。若要從獨立試閱網址測試真實登入，先在 Firebase 的 Authorized domains 授權該 hostname。

變更登入設定後，從自訂網域確認首頁可直接以訪客使用，再點導覽列帳號圖示開啟 Google 登入。登入後檢查頭像與帳號日記，並從帳號選單登出，確認回到訪客工作區。

整合方式參考 [Firebase 的 Google 登入文件](https://firebase.google.com/docs/auth/web/google-signin)。
