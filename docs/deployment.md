# 部署

## 前端試閱站

前端已部署到 Cloudflare Workers Static Assets。網站網址為 [final.chuen666666.com](https://final.chuen666666.com)，使用 `web-final-project` Worker 的 Custom Domain。Cloudflare 管理該網域的 DNS 和 HTTPS，並直接供應 `frontend/` 內的靜態檔案。第一版使用 `main` 的 `c0e3f37` 內容。

目前以 Wrangler 手動發布。登入管理這個 Worker 的 Cloudflare 帳號後，在已同步的 `main` 工作目錄執行以下指令。部署設定記錄在 [`wrangler.jsonc`](../wrangler.jsonc)。

```sh
npx wrangler deploy
```

發布後開啟首頁與[帶篩選條件的搜尋結果](https://final.chuen666666.com/?view=search&category=method)，確認文章列表可正常載入。若有異常，可在 Cloudflare 的 Workers & Pages 介面檢查 `web-final-project` 的最新部署版本和 Custom Domain 設定。

## 後續部署

後端、資料庫、排程與推論服務待定。確認後再記錄各服務所需的環境變數、部署步驟和排程失敗時的檢查方式。
