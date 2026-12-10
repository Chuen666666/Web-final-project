# crawler

從已確認可擷取、可用於模型訓練的來源蒐集日記，整理成研究語料，存成 JSON Lines。輸出欄位依照 [研究語料建議欄位](../docs/database.md#研究語料)，交給前處理與模型組使用。

實際來源尚未決定。每個來源都要先在設定檔記錄授權依據，爬蟲不會蒐集沒有 `usage_basis` 的來源。

## 使用方式

```bash
pip install -r requirements.txt

cp crawler/sources.example.json crawler/sources.json   # 改成實際來源
python -m crawler --sources crawler/sources.json --dataset-version v0.1
python -m crawler --sources crawler/sources.json --source my-source --limit 50 -o data/raw/corpus.jsonl
```

| 參數 | 說明 |
| --- | --- |
| `--sources` | 來源設定檔（必填） |
| `--dataset-version` | 這批語料的資料版本，寫入每筆紀錄（必填） |
| `--source` | 只蒐集指定的來源 id，可重複指定；預設全部 |
| `--limit` | 每個來源這次最多下載幾則，其餘留到下次 |
| `--interval` | 同一網站兩次請求的最小間隔秒數（預設 1） |
| `-o` | 輸出檔（預設 `data/raw/corpus.jsonl`）；`data/` 已加入 `.gitignore` |

結束時會印出每個來源新增、已蒐集過、內容重複、失敗的則數。全部失敗且沒有新增時，結束碼為 1，排程可以依此判斷要不要通知。

## 來源設定

設定檔是 JSON 陣列，格式見 [sources.example.json](sources.example.json)。

| 欄位 | 必填 | 說明 |
| --- | --- | --- |
| `id` | 是 | 小寫英數字、`-`、`_`，寫入 `source_id` |
| `name` | 是 | 來源名稱 |
| `usage_basis` | 是 | 允許擷取與訓練的依據，例如條款網址、授權方式或同意書編號 |
| `language` | 是 | 語言代碼，例如 `zh-Hant` |
| `urls` | 四選一以上 | 直接指定的日記網址 |
| `feeds` | | RSS 或 Atom 網址 |
| `sitemaps` | | sitemap.xml 網址；sitemap index 會往下讀（最多 10 個） |
| `listings` | | 日記列表頁，取出同網站的連結 |
| `link_pattern` | 否 | 列表頁只保留符合此正規表示式的連結 |
| `hosts` | 否 | 允許下載的網域；未填時由上面的網址推得 |

## 輸出欄位

| 欄位 | 說明 |
| --- | --- |
| `source_id` | 來源設定的 `id` |
| `source_item_id` | 來源列出的網址（轉址前）的路徑與查詢字串，同一來源內用來去重 |
| `source_url` | 實際下載的網址（跟隨轉址後） |
| `collected_at` | 蒐集時間（UTC，ISO 8601） |
| `usage_basis` | 來源設定的授權依據 |
| `dataset_version` | `--dataset-version` 的值 |
| `text` | 日記內文，段落以換行分隔；電子郵件、電話、網址已遮蔽為 `[EMAIL]`、`[PHONE]`、`[URL]` |
| `language` | 來源設定的語言 |
| `group_key`、`label` | 爬蟲留空（`null`），由前處理分組、由標註填入 |
| `content_sha256` | `text` 的雜湊，用來找出不同網址的相同內容 |

## 設計決定

- **授權依據必填**：來源缺少 `usage_basis`、`language` 或 `name` 時直接報錯，不會開始蒐集。
- **只下載來源內的網站**：不在 `hosts` 內的網址，或轉址到其他網站的頁面，記為失敗、不寫入。
- **robots.txt**：每個網站讀取一次並快取。404 視為沒有限制；401、403、5xx 或連線失敗時無法確認規則，保守處理為不爬。
- **頻率限制與重試**：同一網站兩次請求至少間隔 `--interval` 秒。429、5xx 或連線錯誤時最多重試 3 次，等待時間指數增加；有 `Retry-After` 時依照該值。4xx 不重試。
- **可安全重跑**：輸出檔已有相同 `(source_id, source_item_id)` 的日記不再下載；轉址前、後的網址都算已蒐集，所以網站轉址（例如補上結尾 `/`）時，`--limit` 不會一直卡在同幾則。內文和既有紀錄相同時也不寫入。每寫入一則就存檔，中斷後重跑會從沒做完的地方繼續。
- **取出內文**：在 `<article>`、`<main>` 或 `<body>` 內，依最近的區塊元素（`<p>`、`<div>`、`<li>` 等）分段，`<br>` 也會分段，所以內文放在 `<div>` 也抓得到。整段只有連結文字的區塊（例如「Login」、選單）視為導覽，不列入內文。
- **個資最小化**：移除導覽列、頁首頁尾、表單和留言區，只保存日記內文，不保存作者帳號；有固定格式的聯絡資訊在寫入前遮蔽。姓名、地點需要語意判斷，留給前處理。
- **限制**：內容由 JavaScript 產生的網頁抓不到內文，會記為失敗。列表頁不會自動翻頁，需要多頁時在 `listings` 列出多個網址。

## 測試

```bash
python -m unittest discover -s tests
```

測試使用合成日記與假的 HTTP session，不會連到真實網站。
