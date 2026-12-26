# 日記情緒分析平台

四人協作專案。使用者可在平台撰寫自己的日記，查看單篇日記的情緒分析，以及指定期間的情緒分布。結果可由本人選擇帶到就診或諮詢時討論，幫助專業人員理解日記中的情緒表達。

> 本平台僅供日記回顧與醫療輔助理解。醫療診斷、治療和處置應以醫師的專業判斷為準。

## 工作項目

1. 撰寫爬蟲，從允許擷取及用於模型訓練的來源整理日記語料。
2. 訓練與評估 BERT 或其他適合的情緒分類模型，記錄標籤定義和版本。
3. 讓使用者撰寫私人日記、取得單篇情緒結果，並查看依期間計算的情緒比例。

研究語料用於模型開發，使用者日記預設僅供本人使用及其要求的分析。語料與私人日記採不同的儲存和存取流程。

## 訓練資料

研究語料存放在 [WebFinalProject_TrainingData（私有 GitHub repo）](https://github.com/Chuen666666/WebFinalProject_TrainingData)。組員接受邀請後，在 `Web-final-project` 根目錄執行以下指令，把資料 repo clone 到旁邊。

```sh
git clone https://github.com/Chuen666666/WebFinalProject_TrainingData.git ../WebFinalProject_TrainingData
```

1. **爬蟲組**把原始輸出寫到 `../WebFinalProject_TrainingData/raw/`。Git 會忽略這個目錄裡的資料。
2. **前處理組**確認來源允許組內分享及訓練後，把清理、去重、去識別的資料放進資料 repo 的 `processed/v001/`，一併交付 `diaries.jsonl` 和 `manifest.json`。後續批次使用新版本目錄。
3. **訓練組**在資料 repo 執行 `git pull`，選定要使用的 `processed/` 版本，並記錄資料版本與 commit。

欄位與合成檔案範例見[資料 repo 使用說明](https://github.com/Chuen666666/WebFinalProject_TrainingData#readme)。主專案的開發與測試使用合成資料。

## 目前進度

Web 試閱已提供寫日記、編輯、篩選、示範分析和期間統計。使用 Google 帳號登入後從空白日記開始。也可開啟[免登入示範模式](https://final.chuen666666.com/?mode=demo)，以預載的合成日記試用相同操作。兩個模式各自在頁面記憶體中保存內容，重新整理後會重設。模型、私人儲存與後端 API 待接入。

## 單篇日記分析與測試

[DiaryAnalyzer](inference/analyzer.py) 已可在本機分析單篇日記。它會整理換行、按標點分句，將過長的句子切成每段最多 256 個 token（含特殊符號）。同一句內依有效 token 數加權，再將各句等權平均，輸出整篇與逐句的 VAD（愉悅度、喚醒度、支配度）。本機還會將愉悅度與喚醒度轉換為 4×4 Mood Meter 座標，提供中性判定、句子情緒分布及變化軌跡。網頁仍使用示範分析。

在專案根目錄的 Python 虛擬環境中執行下列指令。CI 使用 Python 3.10 和 pytest，同時收集原有 unittest 文件測試與分析器測試。安裝套件後，預設測試以合成文字、逐字分詞和模擬分數檢查分析流程，可離線執行，無需 GPU、模型權重或私有語料。

```sh
python -m pip install -r requirements-dev.txt
python -m ruff check .
python -m pytest -q tests
```

只需要 NumPy 時可安裝 `requirements.txt`。開發測試用的 `requirements-dev.txt` 和推論分析用的 `requirements-ml.txt` 都會引入這份基礎清單。後者包含 PyTorch、Transformers，以及批次分析用的 pandas 和 tqdm。

要測試真實模型，建議使用 Python 3.12。在 GPU 環境中先選好適合硬體的 PyTorch 版本，清單未指定 CUDA 來源。使用 uv 時先預覽，確認不會替換所需的 PyTorch 版本後再安裝。

```powershell
uv pip install --dry-run -r requirements-dev.txt -r requirements-ml.txt
uv pip install -r requirements-dev.txt -r requirements-ml.txt
uv pip check
```
本機使用 Python 3.12、PyTorch 2.16.0+cu132 和 Transformers 5.27.1。首次載入 Pectics/vad-macbert 可能需要下載權重，CUDA 不可用時會使用 CPU。

```powershell
python scripts/check_cuda.py
$env:RUN_VAD_MODEL = '1'
try { python -m pytest -q tests/test_analyzer.py }
finally { Remove-Item Env:RUN_VAD_MODEL }
```

## 本機示範與批次實驗

從專案根目錄執行。先安裝 `requirements-ml.txt`，其中已包含繪圖用的 Matplotlib 和 Seaborn。

```powershell
# 用合成短句檢查原始 VAD 輸出
python -m examples.model_demo

# 驗證切割與換行，再查看合成日記的逐句軌跡
python -m examples.chunker_demo
python -m examples.diary_demo

# 僅限 CUDA 環境，測量不同批次大小的速度與顯示記憶體用量
python -m evaluation.benchmark
```

| 目錄 | 用途 |
| --- | --- |
| `preprocessing/` | 讀取研究資料、正規化、分句及長句切割 |
| `inference/` | 模型、聚合、座標校準、情緒分類和批次實驗 |
| `examples/` | 單篇示範與資料探索。只有 `python -m examples.dataset_demo` 需要私有 v001 語料 |
| `scripts/` | CUDA 環境檢查 |
| `evaluation/` | GPU 效能測試、實驗 A 的分組統計與研究圖表 |
| `visualization/` | 單篇日記的 Mood Meter 圖 |
| `tests/` | Python 與前端自動化測試 |

批次實驗須使用獲授權的相鄰私有資料庫。先查閱[實驗入口與輸出規則](docs/model.md#批次實驗)，確認資料版本和輸出目錄。單篇示範不需要私有語料。

## 在本機開啟現有試閱

在儲存庫根目錄執行以下指令。

```sh
python -m http.server 8000 --bind 127.0.0.1 --directory frontend
```

開啟 [本機 Web 試閱](http://127.0.0.1:8000/)或[本機免登入示範](http://127.0.0.1:8000/?mode=demo)。

## 協作文件

每次改動都要更新根目錄的 `README.md` 和 `AGENTS.md`。在 `README.md` 記錄變更與影響，在 `AGENTS.md` 記錄接手工作需要的狀態、決策或操作指引。

各模組可視需要新增自己的 `AGENTS.md`，適用於該資料夾和它的子目錄。給人閱讀的文件可整理使用方式、系統設計和決策，給 Agent 的文件可整理實作規範、交接與驗證。共用資訊可用連結互相參照。

- [資料流、工作分組與交付接口](docs/architecture.md)
- [資料來源、私人日記與儲存規劃](docs/database.md)
- [模型訓練、評估與推論](docs/model.md)
- [日記介面與後續前端工作](docs/web-design.md)
- [前後端 API 草案](docs/api.md)
- [部署規劃](docs/deployment.md)
- [開發與協作規範](AGENTS.md)
- [MIT 授權](LICENSE)
