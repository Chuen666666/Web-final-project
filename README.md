# 文章索引與分類平台

四人協作專案。預計定期蒐集文章、清理文字並使用 BERT 分類，再透過網站提供搜尋、篩選與閱讀。

## 目前進度

Web 前端已提供文章探索、關鍵字搜尋、分類瀏覽、文章詳情與管理試閱。試閱文本由專案編寫，分類與發布日期供介面測試。管理變更只保存在目前的瀏覽器。實際文章來源、分類體系、模型、資料庫與擷取流程仍在規劃中。

## 在本機開啟 Web

在儲存庫根目錄執行以下指令。

```sh
python -m http.server 8000 --bind 127.0.0.1 --directory frontend
```

開啟 [本機文章索引](http://127.0.0.1:8000/)。前端可直接由靜態伺服器提供，搜尋與篩選條件會保留在網址中。

## 文件

- [系統架構與模組分工](docs/architecture.md)
- [Web 資訊架構與設計](docs/web-design.md)
- [API 規劃](docs/api.md)
- [資料與資料庫規劃](docs/database.md)
- [模型與評估](docs/model.md)
- [部署規劃](docs/deployment.md)
- [開發與協作規範](AGENTS.md)
- [MIT 授權](LICENSE)
