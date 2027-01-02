# 系統架構與協作分工

正式站、本機試閱和研究環境共用 MacBERT V2 的[情緒標籤](model.md#情緒標籤)。正式站在瀏覽器執行量化推論，透過 API 將日記與分析結果存入 D1。本機試閱由 Python 服務執行推論，日記與結果只暫存在目前分頁。研究環境獨立管理授權語料與合成案例。

## 環境與資料流

```mermaid
flowchart TB
    subgraph production [正式站]
        writer[登入後撰寫日記] --> api[Cloudflare Worker 驗證身分與儲存日記]
        api --> db[(D1)]
        api -->|儲存成功| browser[瀏覽器執行 ONNX INT8 和 V2 分類層]
        browser -->|主要情緒、分數與版本| save[Worker 驗證分析結果]
        save --> db
        db --> summary[按篇彙總期間分布與每月趨勢]
    end
    subgraph research [私有研究環境]
        data[授權語料與合成訓練例] --> training[微調 MacBERT 與訓練分類層]
        training --> model[固定 V2 權重與分類層]
        held[340 筆合成保留集] --> checks[全文評估]
        model --> checks
    end
    subgraph local [本機 Python]
        release[公開 Release 五檔 ZIP] --> inference[MacBERT V2 分類器]
        preview[登入試閱的內文與標題] --> localapi[本機 API]
        localapi --> inference
        inference -->|試閱| result[加權後的主要情緒與分數暫存在分頁]
        demo[Python 日記分析器] --> inference
        inference -->|分析器| scores[全文及各句的 17 類分數]
        scores -->|依日期平均各篇全文分數| daily[每日主要情緒]
    end
    model --> release
```

- 在正式站，Firebase Authentication 提供登入身分。Worker 驗證 ID token，並以帳號 UID 限制資料存取。[正式站 API](api.md#正式站路徑)
- 正式站與本機試閱都按 85% 內文與 15% 標題合併各類分數。空白或無有效 token 的標題會將權重全數留給內文。[本機分析 API](api.md#與本機分析器的銜接)
- 本機 Python 範例可分析全文與各句，也可按日期計算每日平均分數。[本機模型用法](model.md#全文與段落)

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
