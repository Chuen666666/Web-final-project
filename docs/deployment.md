# 部署

## 前端試閱站

前端已部署到 Cloudflare Workers Static Assets。網站網址為 [final.chuen666666.com](https://final.chuen666666.com)，使用 `web-final-project` Worker 的 Custom Domain。Cloudflare 管理該網域的 DNS 和 HTTPS，並直接供應 `frontend/` 內的靜態檔案。第一版使用 `main` 的 `c0e3f37` 內容。

目前以 Wrangler 手動發布。登入管理這個 Worker 的 Cloudflare 帳號後，在已同步的 `main` 工作目錄執行以下指令。部署設定記錄在 [`wrangler.jsonc`](../wrangler.jsonc)。

```sh
npx wrangler deploy
```

發布日記版後，開啟首頁確認登入與示範入口。用[免登入示範模式](https://final.chuen666666.com/?mode=demo)和[示範情緒統計](https://final.chuen666666.com/?mode=demo&view=stats)確認範例、示範分析與期間統計可使用。登入帳號後確認日記從空白開始。若有異常，可在 Cloudflare 的 Workers & Pages 介面檢查 `web-final-project` 的最新部署版本和 Custom Domain 設定。

## 後續部署

模型串接可透過[本機模型試閱](../README.md#在本機從前端跑模型)測試。正式 Cloudflare 站現為靜態部署。正式推論須先選定能執行 PyTorch 的主機，並在同一網站來源提供有 Firebase 驗證的分析 API。資料庫和排程仍待確認。

## Google 登入

網站透過 Firebase Authentication 的 Google 提供者登入，前端由 Cloudflare 提供。Firebase SDK 管理登入、登出及目前分頁工作階段。專案 `diary-chuen666666` 已啟用 Google 並授權 `final.chuen666666.com`。[Firebase Authentication 設定](https://console.firebase.google.com/project/diary-chuen666666/authentication/settings)

公開 Web SDK 設定放在 [`frontend/firebase-config.js`](../frontend/firebase-config.js)。Google OAuth client secret 及服務帳號金鑰由雲端管理。若要從獨立試閱網址測試真實登入，先在 Firebase 的 Authorized domains 授權該 hostname。

變更登入設定後，從自訂網域確認首頁可直接以訪客使用，再點導覽列帳號圖示開啟 Google 登入。登入後檢查頭像與帳號日記，並從帳號選單登出，確認回到訪客工作區。

整合方式參考 [Firebase 的 Google 登入文件](https://firebase.google.com/docs/auth/web/google-signin)。
