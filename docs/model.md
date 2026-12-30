# 日記情緒模型與評估

目標是依日記文字辨識其中表達的情緒。情緒標籤供個人回顧及就診討論。對使用者健康狀況的評估與醫療處置，由醫師依專業判斷決定。

瀏覽器正式模型的參考分數、挑戰案例及重跑步驟見[日記情緒模型評估](model-evaluation.md)。

## 微調模型交接

安裝 `requirements-ml.txt` 後，從專案根目錄執行 `uv run --no-project python -m examples.model_demo`。微調版推論無須登入 GitHub 或取得私有訓練資料庫的權限。

1. 已有完整五檔的 `data/v002-va-5e-6/` 時直接載入。若要離線安裝，將原始 ZIP 放到 `data/`，保留檔名後再執行。
2. 首次安裝或升級舊版六檔快取且沒有新版 ZIP 時，下載器會從[主專案公開 Release](https://github.com/Chuen666666/Web-final-project/releases/tag/vad-v002-5e-6-context-v2-r2) 取得 `v002-va-5e-6-context-v2-ea8a7c0eff0f-r2.zip`（約 380 MB）。安裝前會驗證檔案大小和 SHA-256，再解壓到 Git 忽略的 `data/v002-va-5e-6/`。首次安裝預留約 800 MB 空間。
3. 設定 `HF_HUB_OFFLINE=1` 可禁止模型下載。明確指定 `EmotionModel.from_finetuned(directory)` 只讀該路徑。

遇到 404 時，請確認主專案的 Release 已公開發佈、標籤為 `vad-v002-5e-6-context-v2-r2`，並且附件名稱完全相符。請使用原始 ZIP，重新壓縮會改變雜湊。若目錄已存在但檔案不齊，請先備份並移開該目錄再重試。下載器不會覆寫這些檔案或改用原始模型。更新版本時同步修改[下載器](../inference/model_release.py)的標籤、檔名、大小和 SHA-256，並為新版本使用獨立快取目錄。公開發佈前請確認權重的散布授權，請勿附加訓練資料。

### 本機 MacBERT 17 類分類層

新版 ZIP 包含 `model.safetensors`、`config.json`、`tokenizer.json`、`tokenizer_config.json` 和 `mood-context-v2.npz`。啟動後確認版本包含 `context-v2:ea8a7c0eff0f`。升級舊快取時會核對四個共用檔案，再補上分類層。

發佈用 ZIP 長度為 380082628 bytes，SHA-256 為 `20df769016b4a81d0759ab1e592733284e5df614f4be9bbb35865366bbb15fd7`。請上傳原檔，勿重新壓縮。

新版固定已微調的 MacBERT，分別取第 4、8、11 層的有效 token 平均向量，扣除訓練集各層中心後做 L2 正規化，串接後由線性分類層一次比較 17 類。全文分類不使用人工關鍵詞、正負向或中性硬門檻。[V2 分類器](../inference/emotion_classifier.py) 負責標籤順序、線性分類與 Softmax 分數。版本字串包含權重及分類層雜湊前綴。

### Python 呼叫方式

訓練追溯資料見訓練端的 `training-report.json`，此檔不包含在推論 ZIP。本機使用 v002 單句與多句、學習率 5e-6、批次 8、種子 42 和第 1 輪最佳權重。該次資料快照以 SHA-256 識別。

```python
from inference.model import EmotionModel

model = EmotionModel.from_finetuned()
result = model.predict_emotion('今天收到好消息，我很開心。')
```

使用 `EmotionModel.from_finetuned()` 或 `inference.checkpoint.load_model()` 載入一次即可重複呼叫。`predict_emotion()` 接受非空文字，回傳 `emotion_id`、`emotion_name`、`emotion_scores`、`model_version` 和 `taxonomy_version`。沿用 `mood-meter-1` 的識別碼，以便讀取既有日記與分類層檔案。空白輸入會引發 `ValueError`。

## 每日平均情緒

V2 的 `predict_emotion()`、`analyze_emotions()` 全文與段落預測都附帶 `emotion_scores`。這個字典用 17 個中文情緒名稱當鍵。分數由分類層輸出經 Softmax 正規化而得，每篇合計為 1。分數反映模型對各類的相對偏好，尚未做機率校準，無法據此推算各情緒持續的時間。

```python
from inference.analyzer import DiaryAnalyzer
from inference.model import EmotionModel

analyzer = DiaryAnalyzer(EmotionModel.from_finetuned())
entries = [
    {'entry_date': '2026-12-05', 'body': '上台報告前，我的手一直發抖。'},
    {'entry_date': '2026-12-05', 'body': '報告結束了，終於鬆了一口氣。'},
]
for day in analyzer.analyze_daily_emotions(entries):
    print(day['entry_date'], day['entry_count'], day['emotion_name'], day['emotion_scores'])
```

一次傳入同一人的日記，每篇包含 `YYYY-MM-DD` 格式的日記日期與非空白內文。每篇只做一次全文分類。程式對當天各篇的同一類分數取算術平均，各篇等權，保留完整精度到顯示時才四捨五入。最高平均分數決定 `emotion_id` 和 `emotion_name`，完全同分時依分類層的標籤順序取第一個。結果依日期升序排列，略過無日記的日期，空輸入回傳 `[]`。日期或內文無效時會引發 `ValueError`。

## 本機推論現況

[文字切分](../preprocessing/chunker.py) 會合併換行，再按句號、問號、驚嘆號和分號切句。`paragraph_id` 表示句序。

[日記示範](../examples/diary_demo.py) 使用 `DiaryAnalyzer(model).analyze_emotions(text)`。微調版直接將正規化後的整篇文字與各句分別送入 V2。超長句按 256 tokens 的上限切塊，先按有效 token 數合併語意向量，每句仍只產生一個標籤。單句日記共用一次分類結果。讀取 `result['article']['emotion_name']` 和 `result['paragraphs'][i]['emotion_name']` 即可取得全文與段落情緒。此路徑略過 VAD 回歸、座標校準和格線判斷。

本機預覽的 `POST /api/v1/analysis` 使用第 3 代分析流程。服務分別計算內文與標題的 17 類分數，每類取內文 85% 加標題 15%，選出分數最高者。標題空白或無有效 token 時採用內文結果。回應只含主要情緒與版本，見 [API 文件](api.md)。

## 批次實驗

在私有庫 WebFinalProject_TrainingData 中執行 VA 研究實驗。原本的三軸預測、長句聚合、座標校準與格線分類位於 `experiments/vad/`。A、B、D 與 CUDA 效能測試支援 `--model base` 和 `--model finetuned`。研究資料探索與統計分別使用 `python -m corpus.dataset_demo` 和 `python -m reporting.statistics`。設定步驟見該庫 README。

## 訓練計畫

1. 確認目標語言、授權語料與資料涵蓋範圍。
2. 擬定標籤集與標註指南，涵蓋中性、混合情緒及難以判定的例子。先以小批樣本驗證標註一致性，再決定單標籤或多標籤。
3. 建立簡單文字分類基線，與適合目標語言的預訓練 BERT 系列或其他候選模型比較。同步考慮品質、推論時間與部署資源。
4. 以作者分組和近重複內容切分訓練、驗證及測試集。以 macro-F1、各情緒的 precision／recall／F1、混淆矩陣和未判定比例檢查表現。
5. 用未見日記檢查含混、反諷及混合情緒。記錄表現限制、訓練設定與資料版本，再選定可交付的模型版本。

## 訓練與推論的交接

正式站使用公開 checkpoint 的 ONNX INT8 版本。瀏覽器以 WASM 做推論，沿用 Mood Meter 的座標校準與格線。在 5 則合成測試輸入上，量化模型與 PyTorch 原版的 VAD 分數最大差約 0.05。這是轉換檢查，日記分類品質仍需獨立標註資料驗證。匯出程式位於私有庫的 `scripts/export_browser_model.py`。

- 訓練組交付模型、分詞或前處理設定、資料版本、模型版本與標籤集版本，以及可重現的評估摘要。
- 規劃中的後端推論介面接受一則日記文字，回傳主要情緒 `emotion_id`、`model_version`、`taxonomy_version` 和結果狀態。信心分數是否提供及如何設定未判定門檻，由評估結果決定。
- 第一版統計提議以每篇日記的一個主要情緒計入。若採用多標籤模型，保留逐篇標籤，並在接入圖表前定義主要情緒的選擇方式或改用明確的多標籤統計口徑。

本機登入試閱使用 V2，正式站使用瀏覽器模型。[本機模型試閱](../README.md#在本機從前端跑模型)

## 自行微調與匯出

訓練指令與資料規格見私有庫 WebFinalProject_TrainingData 的 README。在私有庫根目錄執行 `python -m scripts.export_browser_model --help` 查看匯出選項。
