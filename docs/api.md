# 日記 API 與本機分析

正式站的 Cloudflare Worker 提供日記 CRUD、分析結果儲存與統計。Python 試閱服務只提供本機模型推論。兩種服務的受保護端點皆接收 `Authorization: Bearer <Firebase ID token>`，並以 JSON 回傳資料。日記與分析回應帶有 `Cache-Control: no-store`。

## 與本機分析器的銜接

[本機試閱](../README.md#在本機從前端跑模型)在網頁同源提供 `POST /api/v1/analysis`。JSON 本文包含必填 `body` 與選填 `title`。內文上限為 5,000 字元，標題上限為 80 字元，整個請求本文上限為 32,768 bytes。此端點只回傳分析結果，日記由前端暫存在目前分頁。

第 3 代流程使用 MacBERT V2。對 17 類分數逐類加權，內文占 85%，標題占 15%。標題缺少有效 token 時，內文占 100%。前端將回應綁定啟動推論時的日記版本。

下列 JSON 示範成功回應的欄位結構，分數使用示意值。[本機分析函式](../backend/analysis_server.py)

```json
{
  "emotion_id": "vad-3-2",
  "emotion_name": "放鬆",
  "model_version": "v002-va-5e-6:81fe4b579eee:context-v2:ea8a7c0eff0f",
  "model_generation": 3,
  "taxonomy_version": "mood-meter-1",
  "emotion_scores": [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0]
}
```

`model_generation` 表示分析流程世代，`model_version` 中的 `context-v2` 標識分類層版本。`emotion_id` 支援 `neutral`（中性）與 `vad-<row>-<column>`（列欄從 0 起算）。`emotion_scores` 依 4×4 標籤表先列後欄排列，最後一項為中性。17 個分數介於 0 和 1，總和約為 1。[情緒識別碼與標籤](model.md#情緒標籤)

錯誤回應包含 `code`。無效請求回傳 400，缺少或無效的登入憑證回傳 401，超出請求大小回傳 413，推論失敗與驗證服務暫時無法連線分別回傳 500 和 503。

## 正式站路徑

正式站由第 3 代 MacBERT V2 瀏覽器模型執行分析，透過下表的 `analyses` 端點儲存結果。正式站無須啟動 Python 服務或下載本機 V2 ZIP。

| 方法與路徑 | 用途 |
| --- | --- |
| `POST /api/v1/diaries` | 建立個人日記並回傳日記識別碼、版本及分析狀態 |
| `GET /api/v1/diaries?after=<id>` | 回傳含完整內文的分頁列表，每頁最多 50 篇 |
| `GET /api/v1/diaries/history` | 回傳最近 25 則符合條件的摘要、下一頁游標 `after` 及帳號整體情緒概覽。接受 `from`、`to`、`emotion`、`after` |
| `GET /api/v1/diaries/summary` | 由資料庫回傳日期範圍的情緒統計與最近 24 個有結果的月份。接受 `from`、`to` |
| `GET /api/v1/diaries/{id}` | 取得本人的日記內容、目前版本和分析結果 |
| `PATCH /api/v1/diaries/{id}` | 修改日記並建立新版本 |
| `DELETE /api/v1/diaries/{id}` | 刪除 D1 中的日記與其分析結果 |
| `GET /api/v1/diaries/older-analyses` | 回傳目前帳號已使用舊世代分析的日記 ID、日記版本與下一頁游標 `after` |
| `POST /api/v1/diaries/{id}/analyses` | 儲存瀏覽器結果 `{version, emotion_id, model_version, taxonomy_version, model_generation, emotion_scores}`，或用 `{version, failed: true}` 記錄尚未成功的分析 |

分頁端點回傳 `entries` 與 `after`。最後一頁的 `after` 為 `null`，其餘頁面請原樣傳回上一個 `after`。`history` 額外回傳整個帳號的 `summary`，不受該頁篩選條件限制。

## 請求與狀態

- 伺服器驗證 ID token 所屬 Firebase 專案並以帳號 UID 限制每筆查詢與更新。私人回應禁止快取。
- 建立與修改以 `application/json` 傳送 `entry_date`、`body` 和選填的 `title`。日期格式為 `YYYY-MM-DD`。去除首尾空白後，內文須有內容且最多 5,000 個 UTF-16 單位，標題最多 80 個。請求本文最多 32,768 bytes。修改、刪除及寫入分析都需帶上目前的 `version`。
- 網站的日記列表每篇只傳前 110 個字元與主要情緒。17 類分數在單篇詳情提供。開啟日記或編輯時才請求完整內文。`history` 依日記日期、建立時間與識別碼降冪排序，下一頁沿用回應提供的游標。整體情緒概覽涵蓋登入帳號全部日記。
- 瀏覽器在裝置內分析，伺服器核對模型與標籤集版本、分數格式，以及主要情緒是否與最高分相符。`pending` 是分頁內暫時狀態，`unclassified` 是彙整時使用的分類。D1 儲存 `not_requested`、`failed` 與 `succeeded`。
- 儲存新日記或修訂版後，前端會自動分析。重判已有結果的日記時傳 `previous_analysis_id`，舊資料尚未有分析 ID 時傳 `null`。Worker 核對日記版本和前次分析 ID，成功後才替換該筆結果。

版本衝突回傳 HTTP `409`，並以 JSON 的 `code` 標示原因。

| 錯誤碼 | 用戶端處理 |
| --- | --- |
| `stale_diary` | 重新取得日記版本，再決定是否重試 |
| `stale_analysis` | 重新取得最新結果與 `analysis_id`，避免覆蓋其他分頁完成的分析 |
| `model_outdated` | 重新載入網站以取得目前模型版本，再執行分析 |

## 瀏覽器模型資產

公開 `GET /models/manifest.json` 回傳資產路徑 `assets`、模型世代 `generation`、解壓後 ONNX 編碼器的 `sha256` 及分類層的 `head_sha256`。瀏覽器在 `/models/` 下下載版本化的資產，並檢查編碼器與分類層的雜湊。此路徑不傳送日記或分析內容。[正式站系統架構圖](architecture.md#正式站系統架構圖)

## 情緒比例口徑

`GET /api/v1/diaries/summary` 按每篇主要情緒計算期間與月份的篇數比例。單篇模型分數與 [Python 的每日平均](model.md#每日平均情緒)各有獨立口徑。

- 以日記的 `entry_date` 篩選。起訖日包含在範圍內，統計涵蓋整個範圍內的本人日記。
- 分母為期間內、目前版本有有效主要情緒結果的日記篇數。同一篇若曾重新分析，使用最新的有效結果。每篇日記計入一次，`count` 為該情緒的篇數，`ratio` 為 `count / analyzed_count`。
- 回傳 `total_diaries`、`analyzed_count`、`distribution` 與 `statuses`。`distribution` 按情緒列出 `id`、`name`、`count` 與 `ratio`。分母為零時回傳空分布。
- `trend` 按月份升序回傳最近 24 個有有效結果的月份，包含 `month`、該月的 `analyzed_count` 與 `distribution`。只計入範圍內有有效結果的日記，沒有有效結果的月份不列入。
- 統計使用一致的標籤集版本。若日後並存不同標籤集，先約定可比對的映射或分開呈現，再加總比例。刪除、待分析、失敗、未判定和過期結果皆依其狀態處理。
