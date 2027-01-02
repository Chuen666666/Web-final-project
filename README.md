<img src="frontend/favicon.png" width="64" height="64" alt="日記與情緒圖示" />

# 日記情緒分析平台

以私人日記為主的四人專題。登入後可記錄日常、查看 MacBERT V2 分析出的主要情緒與 17 類模型分數，並按日期回顧情緒分布。

[![線上使用](https://img.shields.io/badge/Demo-Live-274b39?logo=cloudflare&logoColor=white)](https://final.chuen666666.com/)
[![main 分支自動化驗證](https://github.com/Chuen666666/Web-final-project/actions/workflows/pr-checks.yml/badge.svg?branch=main&event=push)](https://github.com/Chuen666666/Web-final-project/actions/workflows/pr-checks.yml?query=branch%3Amain)
[![MIT 授權](https://img.shields.io/badge/License-MIT-475569)](LICENSE)

[線上使用說明](https://final.chuen666666.com/?view=guide#guide) · [文件索引](#文件索引) · [回報問題](https://github.com/Chuen666666/Web-final-project/issues)

## 宣傳影片

宣傳影片發布後，將在此提供 YouTube 觀看入口。

<!--
影片上架後，移除上方預留文案，將下方的 VIDEO_ID 換成影片 ID，再移除此註解標記。

[![在 YouTube 觀看日記情緒分析平台宣傳影片](https://i.ytimg.com/vi/VIDEO_ID/hqdefault.jpg)](https://www.youtube.com/watch?v=VIDEO_ID)
-->

## 主要功能

- 登入後可**撰寫與管理私人日記**，並按日期或情緒篩選。未送出的草稿暫存在目前分頁。
- **單篇分析**在儲存後自動開始。內文占 85%，標題占 15%。缺少有效標題時只採內文。詳情顯示主要情緒、17 類分數和模型世代。
- **情緒統計**按每篇日記的主要情緒計算指定期間的篇數、比例與每月趨勢。比例以該區間內有有效結果的篇數為分母。
- **重新分析**可單篇或批次執行，也可以一次選取所有舊世代結果。同一日記版本的舊結果會保留到重判成功。

正式站在瀏覽器執行 ONNX INT8 推論。日記與分析結果經登入後的 API 儲存到 Cloudflare D1。授權研究語料由私有儲存庫另外管理。[正式站系統架構圖](docs/architecture.md#正式站系統架構圖)

> 情緒結果供日記回顧與就診討論。醫療診斷、治療與處置以醫師的專業判斷為準。

## 快速開始

請在儲存庫根目錄執行下列命令。靜態試閱只需要 Python。本機推論範例使用 Python 3.12 和 `uv`。

### 在本機開啟現有試閱

```sh
python -m http.server 8000 --bind 127.0.0.1 --directory frontend
```

開啟[靜態試閱](http://127.0.0.1:8000/)，可查看公開首頁和使用說明。

### 微調模型的本機推論

```powershell
if (-not (Test-Path .\.venv)) { uv venv --python 3.12 }
uv pip install -r requirements-ml.txt
uv run --no-project python -m examples.model_demo
```

首次執行會從公開 GitHub Release 下載約 380 MB 的模型 ZIP，核對大小與 SHA-256 後安裝到 `data/v002-va-5e-6/`。此範例可直接使用公開權重。已安裝 CUDA 版 PyTorch 時，先查看[真實模型測試的套件檢查](#真實模型測試)。[模型檔案、版本與離線安裝](docs/model.md#微調模型交接)

### 在本機從前端跑模型

安裝推論套件後，停止占用 8000 連接埠的靜態伺服器，再啟動本機模型服務。

```sh
uv run --no-project python -m backend.analysis_server
```

開啟[本機模型試閱](http://localhost:8000/)。使用 Google 登入前，需在 Firebase 專案的 Authorized domains 加入 `localhost`。本機日記與結果暫存在目前分頁，重新整理後清除。[Firebase 與網站部署設定](docs/deployment.md#google-登入)

## 目前進度

| 執行環境 | 推論與資料 |
| --- | --- |
| 正式網站 | Firebase Authentication 驗證帳號。瀏覽器執行第 3 代 MacBERT V2 推論，Cloudflare Worker 提供日記 API，D1 儲存日記與結果 |
| 本機登入試閱 | Python 服務執行第 3 代推論流程，日記與結果暫存在瀏覽器分頁 |
| 本機 Python | 支援全文、逐句與每日平均分數，適合用合成日記驗證模型與前處理 |

正式站與本機使用同一套 [17 類情緒標籤](docs/model.md#情緒標籤)。瀏覽器量化版與 Python 環境各有版本字串和評估紀錄。[模型評估與適用範圍](docs/model-evaluation.md)

## 單篇日記分析與測試

`examples.diary_demo` 顯示各句與全文結果，`examples.daily_demo` 彙整同一天的單篇分數，`examples.chunker_demo` 檢查文字切分。安裝推論套件後，可用 `uv run --no-project python -m examples.diary_demo` 執行。[Python 呼叫範例](docs/model.md#全文與段落)

### 離線功能測試

Node.js 24 用於 JavaScript 測試。CI 使用 Python 3.10 執行 Ruff 和 pytest。以下測試使用合成資料與模擬推論，可在安裝依賴後離線執行。

```powershell
if (-not (Test-Path .\.venv)) { uv venv --python 3.12 }
uv pip install -r requirements-dev.txt
uv run --no-project python -m ruff check .
uv run --no-project python -m pytest -q tests
node --test tests/*.test.mjs
```

### 真實模型測試

GPU 環境先選擇相容的 PyTorch 版本。用 `uv pip install --dry-run -r requirements-dev.txt -r requirements-ml.txt` 檢查套件變動，再安裝依賴。環境確認後，用 `uv pip check` 檢查依賴，也可執行 `uv run --no-project python scripts/check_cuda.py` 確認裝置。

```powershell
$env:RUN_VAD_MODEL = '1'
try { uv run --no-project python -m pytest -q tests/test_analyzer.py }
finally { Remove-Item Env:RUN_VAD_MODEL }
```

這組測試載入真實 MacBERT V2 驗證推論流程，模型表現另以[固定評估案例](docs/model-evaluation.md)檢查。

## 訓練資料

經授權的研究語料、訓練與批次研究流程存放在 [WebFinalProject_TrainingData](https://github.com/Chuen666666/WebFinalProject_TrainingData)。有存取權限的組員可在主專案根目錄建立相鄰的工作副本。

```sh
git clone https://github.com/Chuen666666/WebFinalProject_TrainingData.git ../WebFinalProject_TrainingData
```

1. 爬蟲將原始資料寫入 `../WebFinalProject_TrainingData/raw/`，由該庫的 Git 忽略規則排除。
2. 確認授權後，將清理、去重與去識別化的批次存入 `processed/vNNN/`，一併交付 `diaries.jsonl` 和 `manifest.json`。
3. 訓練與評估時記錄資料批次與 commit。公開儲存庫的開發、測試與展示使用合成日記。

[語料蒐集與爬蟲指令](crawler/README.md) · [資料庫與語料欄位](docs/database.md)

## 文件索引

| 文件 | 內容 |
| --- | --- |
| [系統架構](docs/architecture.md) | Mermaid 架構圖，說明正式站的登入、推論與儲存，以及研究資料和模型的發布流程 |
| [日記 API](docs/api.md) | 驗證、版本衝突、分析結果與統計口徑 |
| [資料與儲存](docs/database.md) | 帳號日記、分析結果與研究語料 |
| [Web 介面](docs/web-design.md) | 頁面、操作流程與驗收要點 |
| [模型與推論](docs/model.md) | 權重來源、標籤、Python 範例與瀏覽器匯出 |
| [模型評估](docs/model-evaluation.md) | 案例範圍、指標、歷次結果與重跑方式 |
| [部署與維運](docs/deployment.md) | Cloudflare Worker、D1、模型資產與 Google 登入 |
| [小論文架構](docs/thesis-outline.md) · [影片腳本](docs/video-script.md) | 專題報告和影片的準備文件 |

## 協作與授權

網站頁尾的「到 GitHub 回報問題」會另開公開專案儲存庫。回報時可附操作步驟、預期結果、實際結果與瀏覽器版本，並用合成文字重現日記問題。[建立 Issue](https://github.com/Chuen666666/Web-final-project/issues/new)

變更以 PR 提交至 `main`，附上驗證結果，並同步相關文件。分支清理與測試規則見 [AGENTS.md](AGENTS.md)。程式碼以 [MIT 授權](LICENSE)發布。

## 期末專案待辦

課程要求繳交 Thesis、Poster、Website，網站盡可能用到 HTML、CSS、JavaScript、PHP、MySQL、Ajax 與資料視覺化，需有互動式頁面和至少 2 個功能，自行架設 Server（課程使用 Apache + PHP + MySQL），並提供系統架構圖。**2027/01/01 截止並找老師 demo，2027/01/08 聯合展覽。**

個人勾選可用[線上待辦清單](https://claude.ai/artifact/PrrcZ8PZeiXuRaD1v4FBLF)，勾選只存在各自的瀏覽器，不會同步給組員，全組進度以這份清單為準。完成一項就在 PR 中把 `[ ]` 改成 `[x]`。進行中的項目標註「進行中」。

<details>
<summary>展開課程交付與小組分工</summary>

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
- [x] 實作多項互動功能，包含撰寫與編輯日記、篩選與情緒統計
- [ ] 錄製 Final Project Video（作業 5，腳本初稿見 [專題影片腳本與分鏡](docs/video-script.md)）
- [ ] 2027/01/01 前完成並找老師 demo
- [x] 前端部署到 Cloudflare（final.chuen666666.com）
- [x] 正式站在瀏覽器執行推論，儲存日記後自動分析

### 專題

**A 語料蒐集與前處理**

- [ ] 確認候選日記來源的條款、robots.txt 與訓練許可（進行中）
- [x] 爬蟲以 JSON Lines 輸出語料欄位，預設寫到訓練資料儲存庫的 `raw/` |
- [ ] 前處理：清理、去重、去識別
- [ ] 交付 `processed/v001/` 的 `diaries.jsonl` 與 `manifest.json`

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

- [x] 繪製[正式站 Mermaid 架構圖](docs/architecture.md#正式站系統架構圖)及[研究與本機試閱資料流](docs/architecture.md#研究環境與本機試閱)
- [ ] 課程後端要求確認後，定稿報告與海報用架構圖

</details>
