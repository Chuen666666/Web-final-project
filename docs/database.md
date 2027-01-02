# 資料與儲存設計

產品日記存放於正式站的 Cloudflare D1。研究語料由獨立的私有儲存庫管理，依來源與授權條件處理。

## 研究語料

先確認候選來源適合日記情緒研究，並記錄允許擷取及模型訓練的依據。爬蟲遵守來源條款、授權、`robots.txt`、存取限制和合理頻率。公開可讀性、擷取權限、訓練許可和再散布條件各自確認。遇到許可不明的內容，等待來源條件釐清後再列入語料。

| 語料欄位 | 用途 |
| --- | --- |
| `source_id`、`source_item_id` | 來源及原始項目識別，供去重和重跑 |
| `source_url`、`collected_at` | 追溯來源與蒐集時間 |
| `usage_basis`、`dataset_version` | 來源授權或同意依據及資料版本 |
| `text`、`language` | 清理後、適合標註和訓練的文字及語言 |
| `group_key`、`label` | 在許可範圍內為相同作者或近重複內容分組，並保存訓練標註 |

[爬蟲](../crawler/README.md)輸出 JSON Lines，依 `(source_id, source_item_id)` 與內文雜湊去重，並遮蔽電子郵件、電話和網址。`group_key` 由前處理補齊。資料集有設定 `label_column` 時，`label` 保留來源原有的標籤，其他紀錄由後續標註流程處理。姓名和精確地點等可識別資訊由前處理去除。

原始輸出留在本機 `raw/`。經確認可分享及訓練的去識別批次，放在私有儲存庫的 `processed/vNNN/`。公開專案使用合成資料開發與測試。[WebFinalProject_TrainingData](https://github.com/Chuen666666/WebFinalProject_TrainingData)

## 私人日記

`diaries` 以 `(owner_id, id)` 為主鍵，`owner_id` 為 Firebase 帳號 UID。Worker 驗證帳號身分，再以 UID 限制讀取與寫入。欄位與初始值以 [D1 遷移檔](../migrations/0001_diaries.sql)為準。

| 資料 | 欄位或計算方式 |
| --- | --- |
| 日記 | `owner_id`、`id`、`entry_date`、`title`、`body`、`created_at` 和 `version`。`entry_date` 為使用者選擇的日曆日期，`created_at` 使用 UTC |
| 情緒分析 | `analysis_status` 儲存 `not_requested`、`failed` 或 `succeeded`。成功時，`analysis_result` 存放主要情緒、分析識別碼、模型世代、模型版本及標籤版本。第 3 代起含 17 類模型分數。早期結果可能沒有世代或分析識別碼 |
| 統計 | 查詢時彙總指定期間內的本人日記。每篇採用目前版本的一個有效主要情緒，並回傳涵蓋篇數與分布 |

編輯會遞增 `version` 並清除該列的舊分析結果。刪除會移除使用中的資料列，後續列表與統計也會排除該篇。備份保留與還原依 Cloudflare 帳號設定。[版本與分析狀態](api.md#請求與狀態)

私人日記預設供本人使用。研究用途需另行取得明確、自願的授權。未來若開放就診或諮詢分享，將另行設計分享對象、期間、欄位範圍及撤回機制。
