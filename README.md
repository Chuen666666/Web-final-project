# 日記情緒分析平台

四人協作專案。使用者可在平台撰寫自己的日記，查看單篇日記的情緒分析，以及指定期間的情緒分布。結果可由本人選擇帶到就診或諮詢時討論，幫助專業人員理解日記中的情緒表達。

> 本平台僅供日記回顧與醫療輔助理解。醫療診斷、治療和處置應以醫師的專業判斷為準。

## 工作項目

1. 撰寫爬蟲，從允許擷取及用於模型訓練的來源整理日記語料。
2. 訓練與評估 BERT 或其他適合的情緒分類模型，記錄標籤定義和版本。
3. 讓使用者撰寫私人日記、取得單篇情緒結果，並查看依期間計算的情緒比例。

研究語料用於模型開發，使用者日記預設僅供本人使用及其要求的分析。語料與私人日記採不同的儲存和存取流程。

## 訓練資料

只要執行模型，可直接跳到[微調模型的本機推論](#微調模型的本機推論)。以下設定供蒐集語料、訓練及研究實驗使用。

研究語料存放在 [WebFinalProject_TrainingData（私有 GitHub repo）](https://github.com/Chuen666666/WebFinalProject_TrainingData)。組員接受邀請後，在 `Web-final-project` 根目錄執行以下指令，把資料 repo clone 到旁邊。

```sh
git clone https://github.com/Chuen666666/WebFinalProject_TrainingData.git ../WebFinalProject_TrainingData
```

1. **爬蟲組**把原始輸出寫到 `../WebFinalProject_TrainingData/raw/`。Git 會忽略這個目錄裡的資料。
2. **前處理組**確認來源允許組內分享及訓練後，把清理、去重、去識別的資料放進資料 repo 的 `processed/v001/`，一併交付 `diaries.jsonl` 和 `manifest.json`。後續批次使用新版本目錄。
3. **訓練組**在資料 repo 執行 `git pull`，選定要使用的 `processed/` 版本，並記錄資料版本與 commit。

欄位與合成檔案範例見[資料 repo 使用說明](https://github.com/Chuen666666/WebFinalProject_TrainingData#readme)。主專案的開發與測試使用合成資料。

## 目前進度

| 使用情境 | 情緒如何產生 | 可以取得的結果 |
| --- | --- | --- |
| [本機 Python](#微調模型的本機推論) | 微調後的 MacBERT V2 直接分類 | 全文、各句的 17 類分數及主要情緒，也能按日平均 |
| [本機登入試閱](#在本機從前端跑模型) | 第 3 代 API 合併 V2 內文與標題分數 | 單篇主要情緒、17 類分數與版本，日記暫存在分頁 |
| [正式網站](docs/deployment.md#正式模型與資料庫) | 第 3 代瀏覽器模型以 ONNX INT8 執行 MacBERT V2 | 日記、主要情緒與分數存入 D1，按篇彙整期間分布與每月趨勢 |

三者共用 [17 類情緒標籤](docs/model.md#情緒標籤)。V2 是本機分類層版本，與網站顯示的模型世代分開編號。

導覽列左上角以打開的日記作為網站標誌，點擊可回到首頁。瀏覽器分頁以墨綠色日記圖示識別網站。

網站頁尾的「到 GitHub 回報問題」會另開公開專案儲存庫，可在 Issues 回報問題，也可提交 PR。[公開專案儲存庫](https://github.com/Chuen666666/Web-final-project)

未登入時，首頁介紹日記、情緒分析與回顧功能。點「查看使用說明」可查閱操作步驟、分析規格、統計方式與資料保存資訊。點右上角的「登入」並完成 Google 驗證後，即可開啟「我的日記」。情緒統計和使用說明可從導覽列開啟。登出會回到公開首頁。

正式站登入後在背景準備裝置上的 MacBERT V2。瀏覽器驗證新版 ONNX 權重與分類層後，才清除網站快取中的舊 ONNX 權重。新增或編輯日記會在儲存成功時自動分析。第 3 代逐類合併內文 85% 和標題 15% 的模型分數，缺少有效標題時只採內文。詳情可展開「各情緒的模型分數」。統計頁按主要情緒計算期間分布與每月趨勢。[部署與模型下載說明](docs/deployment.md)

日記會顯示上次分析的模型世代。每篇可在詳情隨時重新分析，也可在列表勾選多篇。「全選舊模型結果」涵蓋所有分頁。既有結果會保留到新分析成功。舊世代仍可按主要情緒統計，重新分析後會附上 17 類分數。

微調、批次實驗及 CUDA 效能測試請在私有庫 WebFinalProject_TrainingData 執行，設定方式見該庫 README。

登入後的「我的日記」顯示日記列表與情緒概覽。點「撰寫新日記」進入獨立寫作頁。草稿會在同一分頁內切換頁面時保留，重新整理或登出會清除尚未儲存的內容。套用篩選會移到日記列表，從單篇或寫作頁返回時會保留篩選條件。手機上的情緒結果與分析按鈕顯示在內文前。

語料爬蟲（`crawler/`）已可從設定好授權依據的來源蒐集日記，輸出研究語料欄位，原始輸出預設依來源與批次寫到資料 repo 的 `raw/<來源>/<批次>.jsonl`，用法見 [crawler/README.md](crawler/README.md)；第一個來源是 MIT 授權的中文情緒對話資料集，設定見 [crawler/sources.json](crawler/sources.json)；仍在尋找授權允許的日記來源。爬蟲已用公開練習網站與 RSS 測試，測試輸出不納入訓練語料。正式站使用瀏覽器 MacBERT 與 D1，Python 推論版仍可在本機測試。

## 期末專案待辦

課程要求繳交 Thesis、Poster、Website，網站盡可能用到 HTML、CSS、JavaScript、PHP、MySQL、Ajax 與資料視覺化，需有互動式頁面和至少 2 個功能，自行架設 Server（課程使用 Apache + PHP + MySQL），並提供系統架構圖。**2027/01/01 截止並找老師 demo，2027/01/08 聯合展覽。**

個人勾選可用[線上待辦清單](https://claude.ai/artifact/PrrcZ8PZeiXuRaD1v4FBLF)，勾選只存在各自的瀏覽器，不會同步給組員，全組進度以這份清單為準。完成一項就在 PR 中把 `[ ]` 改成 `[x]`。進行中的項目標註「進行中」。

### Thesis

章節架構草案見 [小論文架構](docs/thesis-outline.md)，列出各節重點、圖表清單與參考文獻。尚無結果的部分標示【待補】。

- [ ] 決定 Thesis 格式與章節（動機、方法、系統、結果）
- [ ] 撰寫研究動機與相關研究
- [ ] 撰寫語料蒐集、模型方法與評估結果
- [ ] 撰寫系統設計與實作（附系統架構圖）

### Poster

海報設計稿見 [Canva 海報](https://www.canva.com/design/DAHejSQjGMo/aZI8N3XdmLLiv9K0fMqp-g/edit)（僅供檢視）。

- [ ] 設計 Poster 版面
- [ ] 準備 Poster 圖表（情緒分布、模型評估、架構圖）
- [ ] 準備 2027/01/08 聯合展覽

### Website

正式站目前採用 Cloudflare Worker 和 D1。以下 Apache、PHP 與 MySQL 項目列為課程要求，需另確認現有部署是否符合。

- [ ] 自行架設 Server（Apache + PHP + MySQL）
- [ ] 用 PHP + MySQL 存日記與分析結果
- [x] 用 Ajax 串接前端與後端（Fetch API）
- [x] 情緒統計的資料視覺化圖表
- [ ] 確認有互動式頁面且至少 2 個功能（進行中）
- [ ] 錄製 Final Project Video（作業 5，腳本初稿見 [專題影片腳本與分鏡](docs/video-script.md)）
- [ ] 2027/01/01 前完成並找老師 demo
- [x] 前端部署到 Cloudflare（final.chuen666666.com）
- [x] 正式站在瀏覽器執行推論，儲存日記後自動分析

### 專題

**A 語料蒐集與前處理**

- [ ] 確認候選日記來源的條款、robots.txt 與訓練許可（進行中）
- [ ] 爬蟲輸出改成語料欄位，寫到訓練資料 repo 的 `raw/`（`feature/diary-crawler`）（進行中）
- [ ] 前處理：清理、去重、去識別
- [ ] 交付 `processed/v001/` 的 `diaries.jsonl` 與 `manifest.json`
- [ ] Push `feature/diary-crawler` 未推送的 commit 並開 PR

**B 模型訓練與評估**

- [x] 交付 MacBERT V2 分類層、公開下載與本機離線推論
- [x] 實作逐句、全文與每日平均情緒分析
- [x] 在 340 筆合成保留集上驗證 17 類準確率與 Macro-F1
- [x] 統一 17 類情緒標籤及識別碼
- [ ] 完成混合情緒、反諷與中性的標註指南
- [ ] 建立簡單文字分類基線
- [ ] 比較 BERT 系列候選模型（macro-F1、混淆矩陣）
- [x] 交付版本化推論器（`emotion_id`、`model_version`、`taxonomy_version`）

**C 後端 API 與統計**

- [ ] 向老師確認 Worker 與 D1 是否符合課程要求
- [x] 實作日記 CRUD API 與 Firebase ID token 驗證
- [x] 分析狀態與重試流程
- [x] 期間情緒統計 API（`GET /api/v1/diaries/summary`）

**D 日記前端**

- [x] Google 登入與公開使用說明
- [x] 寫日記、編輯、篩選與期間統計
- [x] 正式站透過 `persistent-diary.js` 串接日記 API，本機試閱保留 `diary.js` 暫存
- [ ] 就診或諮詢分享頁（後續）

### 系統架構圖

- [x] 繪製[現行架構與資料流程圖](docs/architecture.md)，區分正式站、本機試閱和模型訓練
- [ ] 課程後端要求確認後，定稿報告與海報用架構圖

## 微調模型的本機推論

從主專案根目錄開啟 PowerShell。新環境先建立 `.venv` 並安裝推論套件。已有可用環境可直接執行最後一行，預設使用 `finetuned`。若已裝 CUDA 版 PyTorch，請先依[測試步驟](#真實模型測試)預覽套件變動。

```powershell
if (-not (Test-Path .\.venv)) { uv venv --python 3.12 }
uv pip install -r requirements-ml.txt
uv run --no-project python -m examples.model_demo
```

首次推論若沒有可用的本機模型或 ZIP，程式會從主專案的公開 GitHub Release 下載約 380 MB 的 ZIP，驗證大小和 SHA-256 後安裝到 `data/v002-va-5e-6/`。無須登入 GitHub、取得私有語料或重新訓練。看到版本含 `context-v2:ea8a7c0eff0f` 即載入本版分類層。後續會重用本機檔案，離線安裝與舊快取升級見[模型交接](docs/model.md#微調模型交接)。

## 單篇日記分析與測試

[本機 V2 評估](docs/model-evaluation.md#本機-v2-評估)在 340 筆合成短日記上得到 17 類準確率 **90.00%**（306/340）、Macro-F1 **0.9008**。這是只用內文的全文分類結果。[瀏覽器評估](docs/model-evaluation.md#瀏覽器模型評估)使用另一批 34 筆參考案例，另測反諷、混合情緒和長文。兩組分數不能直接比較。

執行 `uv run --no-project python -m examples.diary_demo` 可查看每段及全文的情緒。[DiaryAnalyzer](inference/analyzer.py) 的 `analyze_emotions(text)` 會用 `preprocessing/chunker.py` 正規化文字、依標點切句。微調版直接用 V2 對各句和整篇日記獨立分類。超過 256 tokens 的文字會分塊，合併各塊的語意向量後再分類。

V2 的 `emotion_scores` 提供 17 類 Softmax 分數。用 `DiaryAnalyzer(model).analyze_daily_emotions(entries)` 可依 `entry_date` 彙整同一人的日記。每篇 `body` 的全文分數占相同權重，最高平均分數對應當日主要情緒。輸入格式與分數解讀見[每日平均情緒](docs/model.md#每日平均情緒)。

本機 Python 推論使用 [V2 分類器](inference/emotion_classifier.py)。舊版 Python 的三軸預測、座標校準、格線分類與相關實驗保留在私有庫的 `experiments/vad/`。

### 離線功能測試

在專案根目錄的 Python 虛擬環境中執行下列指令。CI 使用 Python 3.10 和 pytest，同時收集原有 unittest 文件測試與分析器測試。安裝套件後，預設測試以合成文字、模擬模型和分數檢查分析流程，可離線執行，無需 GPU、模型權重或私有語料。

```powershell
if (-not (Test-Path .\.venv)) { uv venv --python 3.12 }
uv pip install -r requirements-dev.txt
uv run --no-project python -m ruff check .
uv run --no-project python -m pytest -q tests
```

只需要 NumPy 時可安裝 `requirements.txt`。開發測試用的 `requirements-dev.txt` 和推論分析用的 `requirements-ml.txt` 都會引入這份基礎清單。後者包含 PyTorch、Transformers，以及批次分析用的 pandas 和 tqdm。

### 真實模型測試

建議使用 Python 3.12。在 GPU 環境中先選好適合硬體的 PyTorch 版本，清單未指定 CUDA 來源。使用 uv 時先預覽，確認不會替換所需的 PyTorch 版本後再安裝。

```powershell
uv pip install --dry-run -r requirements-dev.txt -r requirements-ml.txt
uv pip install -r requirements-dev.txt -r requirements-ml.txt
uv pip check
```

`RUN_VAD_MODEL` 沿用舊名稱。設為 `1` 會讓分析器測試載入真正的 V2 模型，CUDA 不可用時使用 CPU。這組測試檢查推論流程，準確率另以保留集計算。

```powershell
uv run --no-project python scripts/check_cuda.py
$env:RUN_VAD_MODEL = '1'
try { uv run --no-project python -m pytest -q tests/test_analyzer.py }
finally { Remove-Item Env:RUN_VAD_MODEL }
```

## 本機示範與批次實驗

安裝 `requirements-ml.txt` 後，從專案根目錄執行。四個示範共用模型快取。`chunker_demo` 只載入分詞器，其餘三個示範使用 V2 分類器。

```powershell
# 查看每篇合成短文的 17 類分數
uv run --no-project python -m examples.model_demo

# 驗證切割與換行，再查看合成日記的段落與全文情緒
uv run --no-project python -m examples.chunker_demo
uv run --no-project python -m examples.diary_demo

# 查看兩天合成日記的主要情緒與 17 類平均分數
uv run --no-project python -m examples.daily_demo
```

| 目錄 | 用途 |
| --- | --- |
| `preprocessing/` | 正規化、分句及長句切割 |
| `inference/` | V2 模型、情緒分類與每日平均 |
| `examples/` | 單篇、分段與每日情緒示範 |
| `scripts/` | CUDA 環境檢查 |
| `evaluation/` | 瀏覽器模型評估 |
| `tests/` | Python 與前端自動化測試 |

批次實驗入口與輸出規則見私有庫 README。單篇示範不需要私有語料。

## 在本機開啟現有試閱

在儲存庫根目錄執行以下指令。

```sh
python -m http.server 8000 --bind 127.0.0.1 --directory frontend
```

開啟[本機 Web 試閱](http://127.0.0.1:8000/)查看首頁介紹，再點「查看使用說明」。要從本機前端執行情緒分析，請啟動下方的模型服務。

## 在本機從前端跑模型

停止前面的靜態伺服器後，在專案根目錄的 Python 虛擬環境執行下列指令。本機服務與示範共用 V2 權重。內文占 85%，標題占 15%，缺少有效標題時只使用內文。

```powershell
uv pip install -r requirements-ml.txt
uv run --no-project python -m backend.analysis_server
```

開啟 [本機模型試閱](http://localhost:8000/)。Firebase 的 Authorized domains 須包含 `localhost` 才能在這個網址使用 Google 登入。登入後儲存一篇日記，會由本機服務自動分析，結果可用於這個分頁的篩選與統計。本機日記暫存在分頁，重新整理後清除。模型來源、限制和 API 欄位見[模型說明](docs/model.md)及 [API 文件](docs/api.md)。

## 協作文件

程式碼以清楚的命名和結構為主，註解保留給重要限制、相容性及不易從程式看出的原因。Python 使用 Ruff 檢查並格式化，Web 檔案使用 Prettier。

每次改動都要更新根目錄的 `README.md` 和 `AGENTS.md`。在 `README.md` 記錄變更與影響，在 `AGENTS.md` 記錄接手工作需要的狀態、決策或操作指引。

PR 合併後，確認分支最新改動已納入、沒有其他開啟中的 PR 使用該分支，再清理 GitHub 和本機的已合併分支。保留受保護分支、仍在使用的分支與未合併的改動。詳細規則見 [Git 工作流程](AGENTS.md#git-workflow)。

各模組可視需要新增自己的 `AGENTS.md`，適用於該資料夾和它的子目錄。給人閱讀的文件可整理使用方式、系統設計和決策，給 Agent 的文件可整理實作規範、交接與驗證。共用資訊可用連結互相參照。

- [資料流、工作分組與交付接口](docs/architecture.md)
- [資料來源、私人日記與儲存規劃](docs/database.md)
- [模型訓練、評估與推論](docs/model.md)
- [日記介面與後續前端工作](docs/web-design.md)
- [正式站與本機試閱 API](docs/api.md)
- [小論文架構](docs/thesis-outline.md)
- [部署規劃](docs/deployment.md)
- [專題影片腳本與分鏡](docs/video-script.md)
- [開發與協作規範](AGENTS.md)
- [MIT 授權](LICENSE)
