# 日記 API 與本機分析

正式站使用 D1 儲存各帳號的日記及分析結果。登入前端使用 Firebase ID token 及 `Authorization: Bearer` 呼叫同源端點。

## 與本機分析器的銜接

[本機試閱](../README.md#在本機從前端跑模型)在同一個來源提供 `POST /api/v1/analysis`。前端傳送 `Authorization: Bearer <Firebase ID token>` 與 JSON 本文 `{"body":"日記文字","title":"選填標題"}`，內文最多 5,000 字，標題最多 80 字。整個 JSON 請求本文上限為 32,768 bytes。此端點不儲存日記。第 3 代本機預覽使用 MacBERT V2，對 17 類分數逐類加權，內文占 85%，標題占 15%。標題空白或沒有有效 token 時使用完整內文分數。

成功回應包含 `emotion_id`、`emotion_name`、`model_version`、`model_generation`、`taxonomy_version` 及 `emotion_scores`。中性的識別碼是 `neutral`，Mood Meter 的格子用 `vad-<row>-<column>`，列欄從 0 起算。回應設定為禁止快取。前端將回應綁定發送推論時的日記版本，期間統計每篇日記至多計一次。

例如用合成內文 `{"body":"今天坐在窗邊喝茶，感覺很放鬆。"}` 呼叫本機分析，對應的[分析函式](../backend/analysis_server.py)可回傳如下結構。範例分數用簡化數字示意。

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

`model_generation` 表示分析流程世代。`model_version` 中的 `context-v2` 才是分類層版本。`vad-3-2` 是[情緒識別碼](model.md#情緒標籤)。`emotion_scores` 依 4×4 標籤表先列後欄排列，最後一項為中性。17 個有限值介於 0 和 1，總和約為 1。逐句分數可從 [Python 分析器](model.md#全文與段落)取得。

錯誤回應包含 `code`。無效請求回傳 400，缺少或無效的登入憑證回傳 401，超出請求大小回傳 413，推論失敗與驗證服務暫時無法連線分別回傳 500 和 503。

## 正式站路徑

正式站由第 3 代 MacBERT V2 瀏覽器模型執行分析，透過下表的 `analyses` 端點儲存結果。正式站無須啟動 Python 服務或下載本機 V2 ZIP。

| 方法與路徑 | 用途 |
| --- | --- |
| `POST /api/v1/diaries` | 建立個人日記並回傳日記識別碼、版本及分析狀態 |
| `GET /api/v1/diaries?after=<id>` | 原有逐頁完整列表介面，支援既有呼叫者 |
| `GET /api/v1/diaries/history` | 回傳最近 25 則符合條件的摘要、下一頁游標 `after` 及帳號整體情緒概覽。接受 `from`、`to`、`emotion`、`after` |
| `GET /api/v1/diaries/summary` | 由資料庫回傳日期範圍的情緒統計與最近 24 個有結果的月份。接受 `from`、`to` |
| `GET /api/v1/diaries/{id}` | 取得本人的日記內容、目前版本和分析結果 |
| `PATCH /api/v1/diaries/{id}` | 修改日記並建立新版本 |
| `DELETE /api/v1/diaries/{id}` | 移除日記及對應分析在產品中的可見性 |
| `GET /api/v1/diaries/older-analyses` | 回傳目前帳號已使用舊世代分析的日記 ID、日記版本與下一頁游標 `after` |
| `POST /api/v1/diaries/{id}/analyses` | 儲存瀏覽器結果 `{version, emotion_id, model_version, taxonomy_version, model_generation, emotion_scores}`，或用 `{version, failed: true}` 記錄尚未成功的分析 |

## 請求與狀態

- 伺服器驗證 ID token 所屬 Firebase 專案並以帳號 UID 限制每筆查詢與更新。私人回應禁止快取。
- 建立與修改以 JSON 傳送 `entry_date`、`body` 和可選的 `title`，修改和刪除也需傳送目前的 `version`。版本衝突回傳 409。
- 網站的日記列表每篇只傳前 110 個字元與主要情緒。17 類分數在單篇詳情提供。開啟日記或編輯時才請求完整內文。`history` 依日記日期、建立時間與識別碼降冪排序，下一頁沿用回應提供的游標。整體情緒概覽涵蓋登入帳號全部日記。
- 瀏覽器在裝置內分析，伺服器核對模型與標籤集版本、分數格式，以及主要情緒是否與最高分相符。分析中是分頁內的暫時狀態，失敗後可重試。
- 儲存新日記或修訂版後會自動分析。已成功的結果可用 `previous_analysis_id` 明確要求重判，舊資料尚未有分析 ID 時傳 `null`。伺服器同時核對日記版本和上次結果 ID，置換成功時才寫入新世代。模型與日記版本不符或結果已被其他分頁更新時回傳 409。

## 情緒比例口徑

`GET /api/v1/diaries/summary` 按每篇主要情緒計算期間與月份的篇數比例。單篇模型分數與 [Python 的每日平均](model.md#每日平均情緒)各有獨立口徑。

- 以日記的 `entry_date` 篩選。起訖日包含在範圍內，統計涵蓋整個範圍內的本人日記。
- 分母為期間內、目前版本有有效主要情緒結果的日記篇數。同一篇若曾重新分析，使用最新的有效結果。每篇日記計入一次，`count` 為該情緒的篇數，`ratio` 為 `count / analyzed_count`。
- 回傳 `total_diaries`、`analyzed_count` 及各未納入分母的狀態篇數。分母為零時回傳空分布，前端顯示尚未有可用的分析。
- `trend` 回傳月份、該月有效結果數及各情緒的篇數與比例。日期範圍只涵蓋月內部分時，該月只計入指定日期。
- 統計使用一致的標籤集版本。若日後並存不同標籤集，先約定可比對的映射或分開呈現，再加總比例。刪除、待分析、失敗、未判定和過期結果皆依其狀態處理。
