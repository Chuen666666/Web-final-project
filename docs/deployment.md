# 部署

## 前端試閱站

前端已部署到 Cloudflare Workers Static Assets。網站網址為 [final.chuen666666.com](https://final.chuen666666.com)，使用 `web-final-project` Worker 的 Custom Domain。Cloudflare 管理該網域的 DNS 和 HTTPS，並直接供應 `frontend/` 內的靜態檔案。第一版使用 `main` 的 `c0e3f37` 內容。

目前以 Wrangler 手動發布。登入管理這個 Worker 的 Cloudflare 帳號後，在已同步的 `main` 工作目錄執行以下指令。部署設定記錄在 [`wrangler.jsonc`](../wrangler.jsonc)。

```sh
npx wrangler deploy
```

發布日記版後，開啟首頁與[情緒統計](https://final.chuen666666.com/?view=stats)，確認合成日記、示範分析及期間統計可正常使用。若有異常，可在 Cloudflare 的 Workers & Pages 介面檢查 `web-final-project` 的最新部署版本和 Custom Domain 設定。

## 後續部署

後端、資料庫、排程與推論服務待定。確認後再記錄各服務所需的環境變數、部署步驟和排程失敗時的檢查方式。

## Google 登入

網站透過 Firebase Authentication 的 Google 提供者登入，網站仍由 Cloudflare 提供。Firebase SDK 管理登入、登出及目前分頁工作階段。

1. 在專案的 [Firebase Console](https://console.firebase.google.com/) 註冊 Web 應用程式，並在 Authentication 的登入方式啟用 Google。
2. 將 `final.chuen666666.com` 加入 Authentication 的 Authorized domains。若要用獨立試閱網址測真實登入，另外授權該 hostname。
3. 將 Firebase 提供的公開 Web SDK 設定填入 [`frontend/firebase-config.js`](../frontend/firebase-config.js)。只需要 `apiKey`、`authDomain`、`projectId` 與 `appId`。Google OAuth client secret 及服務帳號金鑰由雲端管理。
4. 部署後使用 Google 帳號登入，確認日記頁可開啟；登出後確認回到登入頁。

整合方式參考 [Firebase 的 Google 登入文件](https://firebase.google.com/docs/auth/web/google-signin)。
