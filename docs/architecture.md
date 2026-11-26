# 系統架構

以下是模組規劃。研究題目、資料來源、情緒分類方式、前後端框架、資料庫和排程平台待定。

## 資料流

```mermaid
flowchart LR
    source[外部文字來源] --> crawler[蒐集]
    crawler --> preprocess[清理與驗證]
    preprocess --> records[文字資料]
    records --> training[訓練與評估]
    training --> model[具版本的模型]
    records --> inference[情緒推論]
    model --> inference
    inference --> results[分析結果]
    records --> backend[後端查詢]
    results --> backend
    backend --> frontend[網站]
```

## 模組分工

| 目錄 | 規劃用途 |
| --- | --- |
| `crawler/` | 蒐集文字和來源中繼資料，處理網路錯誤與重試。 |
| `preprocessing/` | 清理、去重、驗證，並準備訓練或推論所需資料。 |
| `training/` | 管理訓練、評估與模型產物。 |
| `inference/` | 載入指定模型版本，分析新增資料並記錄模型版本。 |
| `backend/` | 提供前端查詢可展示的文字資料及分析結果。 |
| `frontend/` | 呈現查詢介面與分析結果。 |
| `tests/` | 放置各模組與整合測試。 |

預計每日排程蒐集新資料、驗證並儲存，再對尚未分析的資料執行推論。流程應能安全重試，避免產生重複資料或預測。
