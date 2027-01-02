# 日記情緒模型與評估

MacBERT V2 將日記文字分類為 17 種情緒，供個人回顧及就診討論。以下說明模型取得方式、輸出欄位、訓練設定與兩種執行環境的交付方式。健康評估與醫療處置由醫師依專業判斷決定。

Python 與瀏覽器共用 V2 分類層與標籤。Python 直接載入微調後的 MacBERT，瀏覽器使用 ONNX INT8 編碼器。兩者分別報告模型評估及適用範圍。[模型評估紀錄](model-evaluation.md)

## 微調模型交接

安裝 `requirements-ml.txt` 後，從專案根目錄執行 `uv run --no-project python -m examples.model_demo`。微調版推論無須登入 GitHub 或取得私有訓練資料庫的權限。

1. `data/v002-va-5e-6/` 已包含所需五個檔案時直接載入。若要離線安裝，將原始 ZIP 放到 `data/`，保留檔名後再執行。
2. 需要安裝或升級且本機沒有 ZIP 時，下載器會從[公開 Release](https://github.com/Chuen666666/Web-final-project/releases/tag/vad-v002-5e-6-context-v2-r2) 取得 `v002-va-5e-6-context-v2-ea8a7c0eff0f-r2.zip`（約 380 MB）。安裝前會驗證檔案大小和 SHA-256，再解壓到 Git 忽略的 `data/v002-va-5e-6/`。首次安裝預留約 800 MB 空間。
3. 設定 `HF_HUB_OFFLINE=1` 可禁止模型下載。明確指定 `EmotionModel.from_finetuned(directory)` 只讀該路徑。

遇到 404 時，請確認主專案的 Release 已公開發佈、標籤為 `vad-v002-5e-6-context-v2-r2`，並且附件名稱完全相符。請使用原始 ZIP，重新壓縮會改變雜湊。若檔案損毀或缺漏且無法自動升級，請先備份並移開該目錄再重試。下載器不會覆寫這些檔案或改用原始模型。更新版本時同步修改[下載器](../inference/model_release.py)的標籤、檔名、大小和 SHA-256，並為新版本使用獨立快取目錄。公開發佈前請確認權重的散布授權，請勿附加訓練資料。

### 本機 MacBERT 17 類分類層

新版 ZIP 包含 `model.safetensors`、`config.json`、`tokenizer.json`、`tokenizer_config.json` 和 `mood-context-v2.npz`。啟動後確認版本包含 `context-v2:ea8a7c0eff0f`。升級舊快取時會核對四個共用檔案，再補上分類層。

發佈用 ZIP 長度為 380082628 bytes，SHA-256 為 `20df769016b4a81d0759ab1e592733284e5df614f4be9bbb35865366bbb15fd7`。請上傳原檔，勿重新壓縮。

新版固定已微調的 MacBERT，分別取第 4、8、11 層的有效 token 平均向量，扣除訓練集各層中心後做 L2 正規化，串接後由線性分類層一次比較 17 類。全文分類不使用人工關鍵詞、正負向或中性硬門檻。[V2 分類器](../inference/emotion_classifier.py) 負責標籤順序、線性分類與 Softmax 分數。版本字串包含權重及分類層雜湊前綴。

### 訓練設定

1. 以 `Pectics/vad-macbert` 為起點，使用 v002 單句與多句資料微調（訓練 1,473 筆、驗證 368 筆）。學習率 `5e-6`、批次大小 8、隨機種子 42，採用第 1 輪權重。訓練端的 `training-report.json` 以資料快照雜湊追溯輸入，未放入推論 ZIP。
2. 固定微調後的編碼器，以 544 筆標註文字（每類 32 筆）訓練 17 類線性分類層。用訓練集四折交叉驗證和另外 136 筆開發資料選擇層組合與正則化係數。340 筆評估案例未參與擬合、選參、早停或校準。

### 情緒標籤

`mood-meter-1` 用 `vad-列-欄` 識別下表的 16 類，另有中性 `neutral`。例如「放鬆」為 `vad-3-2`。V2 保留這些識別碼供既有日記與前端查表，推論時直接比較 17 類分數，無須還原 VA 座標。

| 列 / 欄 | 0 | 1 | 2 | 3 |
| --- | --- | --- | --- | --- |
| 0 | 憤怒 | 焦慮 | 驚喜 | 興奮 |
| 1 | 煩躁 | 緊張 | 愉快 | 開心 |
| 2 | 悲傷 | 失落 | 平靜 | 滿足 |
| 3 | 沮喪 | 疲倦 | 放鬆 | 安心 |

### Python 呼叫方式

```python
from inference.model import EmotionModel

model = EmotionModel.from_finetuned()
result = model.predict_emotion('今天收到好消息，我很開心。')
print(result['emotion_name'], result['emotion_scores'])
```

使用 `EmotionModel.from_finetuned()` 或 `inference.checkpoint.load_model()` 載入一次即可重複呼叫。`predict_emotion()` 接受非空文字，回傳 `emotion_id`、`emotion_name`、`emotion_scores`、`model_version` 和 `taxonomy_version`。沿用 `mood-meter-1` 的識別碼，以便讀取既有日記與分類層檔案。空白輸入會引發 `ValueError`。

## 全文與段落

```python
from inference.analyzer import DiaryAnalyzer
from inference.model import EmotionModel

analyzer = DiaryAnalyzer(EmotionModel.from_finetuned())
result = analyzer.analyze_emotions('上台前我很緊張。報告結束後，終於鬆了一口氣。')
print(result['article']['emotion_name'])
for part in result['paragraphs']:
    print(part['paragraph_id'], part['text'], part['emotion_name'])
```

[文字切分](../preprocessing/chunker.py)先合併換行，再按句號、問號、驚嘆號及分號切句。`paragraph_id` 是從 1 開始的句序。全文與各句分開分類，全文不採用句子投票或平均。只有一句時重用全文結果。

每個輸入片段上限為 256 個 token，包含特殊 token。全文或單句過長時會分塊，排除補齊與特殊 token，按各塊有效 token 數加權合併語意向量，最後一次分類。分塊不會增加段落數。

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

例如同一天兩篇日記的「放鬆」分數為 0.8 和 0.3，當天的「放鬆」平均為 0.55。長文和短文各占一半。網站的[期間統計](api.md#情緒比例口徑)只計算各篇主要情緒的次數，無法由這些篇數還原每日平均分數。

## 本機推論現況

本機預覽的 `POST /api/v1/analysis` 使用第 3 代分析流程。服務分別計算內文與標題的 17 類分數，每類取內文 85% 加標題 15%，選出分數最高者。標題空白或無有效 token 時採用內文結果。回應包含主要情緒、分數與版本，見 [API 文件](api.md)。

## 批次實驗

在私有庫 WebFinalProject_TrainingData 中執行 VA 研究實驗。原本的三軸預測、長句聚合、座標校準與格線分類位於 `experiments/vad/`。A、B、D 與 CUDA 效能測試支援 `--model base` 和 `--model finetuned`。研究資料探索與統計分別使用 `python -m corpus.dataset_demo` 和 `python -m reporting.statistics`。設定步驟見該庫 README。

## 訓練計畫

後續取得授權日記後，先制定混合情緒、反諷與中性的標註指南，再檢查不同標註者的一致性。依作者與近重複內容分組切分資料，保留獨立盲測集。用相同測試集比較基線和候選模型，報告 Macro-F1、各類精確率與召回率、混淆矩陣及推論時間。

## 瀏覽器模型

正式站的第 3 代在 WASM 執行 MacBERT V2 的 ONNX INT8 編碼器。編碼器輸出指定層的有效 token 向量加總。瀏覽器彙整分塊後，套用同一份中心、L2 正規化與分類層，再將內文和標題的 Softmax 分數按 85% 和 15% 合併。超長單句在瀏覽器按 token 切塊。Python 使用文字邊界切割後重新分詞。量化和分塊都可能造成輸出差異，驗證方式見[模型評估](model-evaluation.md)。

重新匯出時，在模型環境安裝 `requirements-ml.txt`、`onnx` 和 `onnxruntime`，再執行匯出程式。

```sh
python -m scripts.export_browser_model data/model-assets
```

匯出器使用已驗證的 V2 ZIP，產出 ONNX、可傳輸的 gzip 版、分類層 JSON 及分詞器檔案。補上發行版使用的 ONNX Runtime Web、JavaScript 分詞器與授權檔後，用同一組合成案例執行 [Chromium 評估器](../evaluation/evaluate-diary.mjs) 及 Python `predict_emotion()`，比較逐筆主要情緒和 17 類分數。在新[版本化資產路徑](deployment.md#正式模型與資料庫)部署時更新雜湊、版本與世代。

本機和正式站的 `emotion_id` 都依 `taxonomy_version` 解讀。既有結果可以和新結果一起統計主要情緒。第 3 代分析結果保存 17 類分數，只有主要情緒的舊結果可重新分析，再在詳情查看分數。[瀏覽器模型載入流程](architecture.md#正式站系統架構圖)

## 自行微調與匯出

訓練指令與資料規格見私有庫 WebFinalProject_TrainingData 的 README。用本庫的[匯出程式](../scripts/export_browser_model.py)為更新後的 V2 模型準備瀏覽器版本。
