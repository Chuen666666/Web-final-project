# 系統架構

以下是模組規劃。研究題目、資料來源、BERT 分類體系、後端、資料庫和排程平台待定。現有 Web 前端使用靜態 HTML、CSS 與 JavaScript，並以專案編寫的試閱文章驗證瀏覽與檢索流程。

## 資料流

```mermaid
flowchart LR
    source[外部文字來源] --> crawler[蒐集]
    crawler --> preprocess[清理與驗證]
    preprocess --> records[文字資料]
    records --> training[訓練與評估]
    training --> model[具版本的模型]
    records --> inference[BERT 文章分類]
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
| `backend/` | 提供文章檢索、條件篩選與管理介面所需的 API。 |
| `frontend/` | 呈現文章探索、搜尋、分類瀏覽、閱讀詳情與管理介面。 |
| `tests/` | 放置各模組與整合測試。 |

預計每日排程蒐集新資料、驗證並儲存，再對尚未分析的資料執行推論。流程應能安全重試，避免產生重複資料或預測。

前端目前以關鍵字檢索標題、摘要與可用的原始文本，BERT 分類資料則作為獨立的瀏覽與篩選欄位。若要加入語意搜尋，需另外設計 embedding 和檢索流程。
