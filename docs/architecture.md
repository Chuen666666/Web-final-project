# 系統架構與協作分工

正式站、本機試閱和研究環境共用 MacBERT V2 的[情緒標籤](model.md#情緒標籤)。正式站在瀏覽器執行量化推論，透過 API 將日記與分析結果存入 D1。本機試閱由 Python 服務執行推論，日記與結果只暫存在目前分頁。研究環境獨立管理授權語料與合成案例。

## 環境與資料流

### 正式站系統架構圖

```mermaid
flowchart TB
    accTitle: 正式站系統架構
    accDescr: 使用者在瀏覽器撰寫日記並執行模型。Firebase 提供登入，Cloudflare Worker 驗證身分、供應模型資產並讀寫 D1。GitHub Releases 提供公開的模型檔案。

    user["使用者"] --> web

    subgraph device [使用者裝置]
        web["Web 前端<br/>撰寫、歷史、情緒統計"]
        inference["瀏覽器 Web Worker<br/>MacBERT V2 · ONNX INT8"]
        web <-->|"日記文字與分析結果"| inference
    end

    subgraph cloudflare [Cloudflare 正式站]
        api["Cloudflare Workers<br/>網頁、日記 API、模型檔"]
        db[("Cloudflare D1<br/>私人日記與分析結果")]
        api <-->|"依帳號 UID 讀寫"| db
    end

    auth["Firebase Authentication<br/>Google 登入"]
    release["GitHub Releases<br/>公開瀏覽器模型資產"]

    web <-->|"登入與 ID token"| auth
    web <-->|"載入網頁、存取日記與統計"| api
    inference <-->|"模型清單與檔案"| api
    api -->|"驗證 ID token"| auth
    release -->|"供應版本化模型檔"| api
```

1. 網頁由 Workers Static Assets 提供。使用者透過 Firebase Authentication 完成 Google 登入。前端呼叫日記 API 時附上 Firebase ID token。Cloudflare Worker 驗證憑證，以帳號 UID 限定資料查詢與寫入。
2. 登入後，瀏覽器 Web Worker 從同源載入模型，驗證編碼器與分類層的 SHA-256。Cloudflare Worker 提供目前模型清單，並轉送 GitHub Releases 的版本化模型檔。
3. 前端先經 API 儲存日記，再將日記文字交給瀏覽器 Web Worker 分析。推論留在裝置上。主要情緒、17 類分數與版本經 API 儲存至 D1，統計依目前日記版本的有效結果彙總。[正式站 API](api.md#正式站路徑)

### 研究環境與本機試閱

```mermaid
flowchart TB
    accTitle: 模型研究、發布與本機試閱
    accDescr: 授權來源經爬蟲與前處理進入私有研究環境，完成訓練與評估後公開模型資產，供正式站及本機 Python 使用。

    source["授權來源或資料集"] --> crawler["Python 爬蟲與前處理"]

    subgraph research [私有研究環境]
        datasets["版本化研究語料<br/>與合成訓練例"]
        training["微調 MacBERT<br/>訓練 V2 分類層"]
        evaluation["固定合成保留集評估"]
        datasets --> training --> evaluation
    end

    crawler -->|"去重、去識別與授權核對"| datasets
    training -->|"匯出模型"| release["公開 GitHub Releases<br/>ONNX 資產與模型 ZIP"]
    release -->|"ONNX 資產"| production["正式站 · 瀏覽器推論"]
    release -->|"Python 模型 ZIP"| python["本機 Python 模型"]
    python --> preview["登入試閱<br/>日記與結果暫存於分頁"]
    python --> demo["研究範例<br/>全文、逐句與每日平均"]
```

研究資料與正式站日記各自儲存。發布至 GitHub Releases 的是模型資產，授權研究資料留在私有環境。[資料與儲存設計](database.md)

正式站與本機登入試閱都按 85% 內文、15% 標題合併各類分數。標題無有效 token 時使用完整內文分數。Python 研究範例另提供逐句結果與每日平均。[本機分析 API](api.md#與本機分析器的銜接) · [本機模型用法](model.md#全文與段落)

## 工作分組與交付

| 工作 | 交付 | 交接 |
| --- | --- | --- |
| A．語料蒐集與前處理 | 可重跑的爬蟲、來源與授權紀錄、清理和去重規則、幾筆合成測試資料 | 依[語料欄位](database.md#研究語料)提供版本化資料給模型組 |
| B．模型訓練與評估 | 標籤指南、基線與候選模型評估、版本化模型及推論輸出 | 核對[本機模型](model.md#微調模型交接)與[瀏覽器模型](model.md#瀏覽器模型)的版本、權重與結果 |
| C．後端 API 與日記統計 | 私人日記存取、分析狀態、單篇結果及期間統計 | 與前端依 [API 文件](api.md)核對版本與統計分母 |
| D．日記前端 | 撰寫、編輯、歷史、分析結果及統計介面 | 依 [Web 流程](web-design.md)用合成日記驗證兩種環境 |

分組是四人協作的建議，負責人可由團隊指定。模型組與網站組交接時，分別記錄模型版本、世代與標籤版本。

## 開發驗收

- 爬蟲重跑後，同一則來源日記只留一筆。每筆語料有來源和授權依據。
- 模型組能以固定的資料版本重跑評估。推論回傳的標籤能對應標籤版本。
- 使用者可儲存日記、取得該版本的情緒結果，並在日期範圍內看到可解釋的比例。修改、刪除及重試後的統計一致。
- 帳號授權在後端執行。未登入首頁顯示公開介紹，使用說明可透過連結開啟。開發測試使用合成日記。
