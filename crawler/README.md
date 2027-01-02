# crawler

從已確認可擷取、可用於模型訓練的來源蒐集日記，整理成研究語料，存成 JSON Lines。輸出欄位依照 [研究語料建議欄位](../docs/database.md#研究語料)，交給前處理與模型組使用。

每個來源都要先在設定檔記錄授權依據，爬蟲不會蒐集沒有 `usage_basis` 的來源。除了爬取網頁，也能直接下載授權允許訓練的已發布資料集（CSV）。

目前採用的來源記在 [sources.json](sources.json)：

| 來源 id | 內容 | 授權 |
| --- | --- | --- |
| `chinese-medd` | [Chinese Multi-Emotion Dialogue Dataset](https://huggingface.co/datasets/Johnson8187/Chinese_Multi-Emotion_Dialogue_Dataset)：4,159 則繁體中文短句，附 8 類情緒標籤（平淡、開心、關切、憤怒、驚奇、悲傷、厭惡、疑問） | MIT，固定在版本 `f3854f9` |

資料包含日常對話、電影對白與 AI 生成句。爬蟲將來源的 8 種標籤原樣寫入 `label`。網站使用 17 類 MacBERT V2 標籤，兩套分類未設定轉換規則。引用資料來源時註明 Lin, Cheng-Yen（2024），Chinese Multi-Emotion Dialogue Dataset（Chinese-MEDD），Hugging Face。[網站情緒標籤](../docs/model.md#情緒標籤)

## 使用方式

先依根目錄 README 的[訓練資料](../README.md#訓練資料)把私有資料 repo clone 到 `../WebFinalProject_TrainingData`，並閱讀它的 AGENTS.md。以下指令都在主專案根目錄執行。

```bash
pip install -r requirements.txt

python -m crawler --sources crawler/sources.json
python -m crawler --sources crawler/sources.json --source chinese-medd --batch 2026-12-10
python -m crawler --sources crawler/sources.json --source chinese-medd --limit 5 -o data/test/try.jsonl
```

依資料 repo 的規定，每個來源的原始輸出寫到 `../WebFinalProject_TrainingData/raw/<來源 id>/<批次>.jsonl`，資料 repo 的 Git 會忽略 `raw/`。新批次會略過同一來源先前批次已蒐集的日記，所以每個批次只放新內容。找不到資料 repo 時爬蟲直接報錯，不會另外建立資料夾。試爬可用 `-o` 寫到主專案的 `data/`，該目錄已加入 `.gitignore`，練習網站等測試輸出不要放進 `raw/`。原始輸出經前處理組清理、去識別並確認可分享後，才會放進資料 repo 的 `processed/vNNN/`。

| 參數 | 說明 |
| --- | --- |
| `--sources` | 來源設定檔（必填） |
| `--source` | 只蒐集指定的來源 id，可重複指定；預設全部 |
| `--batch` | 批次名稱，也是輸出檔名；只能用英數字、`.`、`-`、`_`（預設今天的 UTC 日期，例如 `2026-12-10`） |
| `--dataset-version` | 寫入每筆紀錄的 `dataset_version`（預設同批次名稱）；前處理交付時改為 `vNNN` |
| `--limit` | 每個來源這次最多下載幾則，其餘留到下次 |
| `--interval` | 同一網站兩次請求的最小間隔秒數（預設 1） |
| `-o` | 改成所有來源寫到同一個檔案，用於試爬；這時不讀取先前批次 |

結束時會印出各來源的新增、跳過、重複、失敗筆數和入口讀取失敗數。有任何失敗且沒有新增資料時，結束碼為 1。只遇到重複資料時可正常結束。

## 來源設定

設定檔是 JSON 陣列，格式見 [sources.example.json](sources.example.json)。

| 欄位 | 必填 | 說明 |
| --- | --- | --- |
| `id` | 是 | 小寫英數字、`-`、`_`，寫入 `source_id` |
| `name` | 是 | 來源名稱 |
| `usage_basis` | 是 | 允許擷取與訓練的依據，例如條款網址、授權方式或同意書編號 |
| `language` | 是 | 語言代碼，例如 `zh-Hant` |
| `urls` | 五選一以上 | 直接指定的日記網址 |
| `feeds` | | RSS 或 Atom 網址 |
| `sitemaps` | | sitemap.xml 網址；sitemap index 會往下讀（最多 10 個） |
| `listings` | | 日記列表頁，取出同網站的連結 |
| `datasets` | | 已發布資料集檔案，見下方說明 |
| `link_pattern` | 否 | 列表頁只保留符合此正規表示式的連結 |
| `hosts` | 否 | 允許下載的網域；未填時由上面的網址推得 |

`datasets` 的每一項是一個 UTF-8 CSV 檔，每列一則語料：

| 欄位 | 必填 | 說明 |
| --- | --- | --- |
| `url` | 是 | 檔案網址，請指向固定版本（例如 Hugging Face 的 `raw/<commit>/data.csv`），內容和列號才不會變 |
| `text_column` | 是 | 內文所在欄位 |
| `label_column` | 否 | 來源原有的情緒標籤欄位，寫入 `label` |

新增來源時，在 `sources.json` 加一筆並附上授權依據，連同變更一起開 PR，讓組員檢查授權。[sources.example.json](sources.example.json) 是網頁來源的格式範例。

## 輸出欄位

| 欄位 | 說明 |
| --- | --- |
| `source_id` | 來源設定的 `id` |
| `source_item_id` | 來源列出的網址（轉址前）的路徑與查詢字串；資料集為檔案路徑加 `#row-<列號>`。同一來源內用來去重 |
| `source_url` | 實際下載的網址（跟隨轉址後） |
| `collected_at` | 蒐集時間（UTC，ISO 8601） |
| `usage_basis` | 來源設定的授權依據 |
| `dataset_version` | `--dataset-version` 的值，未指定時為批次名稱 |
| `text` | 日記內文，段落以換行分隔；電子郵件、電話、網址已遮蔽為 `[EMAIL]`、`[PHONE]`、`[URL]` |
| `language` | 來源設定的語言 |
| `group_key`、`label` | 爬蟲留空（`null`），由前處理分組、由標註填入；資料集有 `label_column` 時，`label` 是來源原有的標籤 |
| `content_sha256` | `text` 的雜湊，用來找出不同網址的相同內容 |

## 設計決定

- **授權依據必填**：來源缺少 `usage_basis`、`language` 或 `name` 時直接報錯，不會開始蒐集。
- **只下載來源內的網站**：不在 `hosts` 內的網址，或轉址到其他網站的頁面，記為失敗、不寫入。
- **robots.txt**：每個網站讀取一次並快取。404 視為沒有限制；401、403、5xx 或連線失敗時無法確認規則，保守處理為不爬。
- **頻率限制與重試**：同一網站兩次請求至少間隔 `--interval` 秒。429、5xx 或連線錯誤時最多重試 3 次，等待時間指數增加；有 `Retry-After` 時依照該值。4xx 不重試。
- **可安全重跑**：輸出檔已有相同 `(source_id, source_item_id)` 的日記不再下載；轉址前、後的網址都算已蒐集，所以網站轉址（例如補上結尾 `/`）時，`--limit` 不會一直卡在同幾則。內文和既有紀錄相同時也不寫入。每寫入一則就存檔，中斷後重跑會從沒做完的地方繼續。
- **取出內文**：在 `<article>`、`<main>` 或 `<body>` 內，依最近的區塊元素（`<p>`、`<div>`、`<li>` 等）分段，`<br>` 也會分段，所以內文放在 `<div>` 也抓得到。整段只有連結文字的區塊（例如「Login」、選單）視為導覽，不列入內文。
- **個資最小化**：移除導覽列、頁首頁尾、表單和留言區，只保存日記內文，不保存作者帳號；有固定格式的聯絡資訊在寫入前遮蔽。姓名、地點需要語意判斷，留給前處理。
- **資料集**：從固定版本下載整個 CSV，依 UTF-8 解碼，每列成為一則語料。同樣遮蔽聯絡資訊、略過空白內文和重複內容，重跑時跳過已寫入的列。`--limit` 限制這次寫入的則數。
- **限制**：內容由 JavaScript 產生的網頁抓不到內文，會記為失敗。列表頁不會自動翻頁，需要多頁時在 `listings` 列出多個網址。

## 測試

```bash
python -m pip install -r requirements-dev.txt
python -m pytest -q tests/test_crawler.py
```

測試使用合成日記與假的 HTTP session，不會連到真實網站。
