# 日記情緒模型與評估

目標是依日記文字辨識其中表達的情緒。情緒標籤供個人回顧及就診討論。對使用者健康狀況的評估與醫療處置，由醫師依專業判斷決定。

瀏覽器正式模型的參考分數、挑戰案例及重跑步驟見[日記情緒模型評估](model-evaluation.md)。

## 微調模型交接

安裝 `requirements-ml.txt` 後，從專案根目錄執行 `uv run --no-project python -m examples.model_demo`。微調版推論無須登入 GitHub 或取得私有訓練資料庫的權限。

1. 已有完整七檔的 `data/v002-va-5e-6/` 時直接載入。若要離線安裝，將原始 ZIP 放到 `data/`，保留檔名後再執行。
2. 首次安裝或升級舊版六檔快取且沒有新版 ZIP 時，下載器會從[主專案公開 Release](https://github.com/Chuen666666/Web-final-project/releases/tag/vad-v002-5e-6-context-v2) 取得 `v002-va-5e-6-context-v2-ea8a7c0eff0f.zip`（約 381 MB）。安裝前會驗證檔案大小和 SHA-256，再解壓到 Git 忽略的 `data/v002-va-5e-6/`。首次安裝預留約 800 MB 空間。
3. 設定 `HF_HUB_OFFLINE=1` 可禁止模型下載。明確指定 `VADModel.from_finetuned(directory)` 只讀該路徑。使用 `--model base` 會載入原始模型，略過微調版下載。

遇到 404 時，請確認主專案的 Release 已公開發佈、標籤為 `vad-v002-5e-6-context-v2`，並且附件名稱完全相符。請使用原始 ZIP，重新壓縮會改變雜湊。若目錄已存在但檔案不齊，請先備份並移開該目錄再重試。下載器不會覆寫這些檔案或改用原始模型。更新版本時同步修改[下載器](../inference/model_release.py)的標籤、檔名、大小和 SHA-256，並為新版本使用獨立快取目錄。公開發佈前請確認權重的散布授權，請勿附加訓練資料。

### 本機 MacBERT 17 類分類層

新版 ZIP 包含原本六個檔案和 `mood-context-v2.npz`。啟動後確認版本包含 `context-v2:ea8a7c0eff0f`。已有舊版六檔時，下載器驗證新版 ZIP，逐一核對舊檔後僅補上分類層。若檔案不同，會停止並保留原檔。自訂模型或舊版可用 `VADModel.from_finetuned(directory)` 明確指定本機目錄，略過自動安裝。

發佈用 ZIP 長度為 381366247 bytes，SHA-256 為 `b14e20f26efce7a88b084ac60db3b2d1ea75061cbfc1c3798501b5be2842293c`。請上傳原檔，勿重新壓縮。

新版固定已微調的 MacBERT，分別取第 4、8、11 層的有效 token 平均向量，扣除訓練集各層中心後做 L2 正規化，串接後由線性分類層一次比較 17 類。全文分類不使用人工關鍵詞、正負向或中性硬門檻。逐句座標和三軸預測仍沿用原有流程。版本字串包含權重及分類層雜湊前綴。

### 原始 Release

原始版本需要以下六個檔案。

- MacBERT 微調權重與分詞器使用 `model.safetensors`、`config.json`、`tokenizer.json`、`tokenizer_config.json`。
- 正負向及中性使用 `mood-thresholds-polarity-v2.json`。語意原型使用 `mood-semantic-b.npz`。載入時會檢查權重、分詞器與兩份設定的配對。
- 訓練追溯資料見訓練端的 `training-report.json`，此檔不包含在推論 ZIP。本機使用 v002 單句與多句、學習率 5e-6、批次 8、種子 42 和第 1 輪最佳權重。該次資料快照以 SHA-256 識別。

```python
from inference.model import VADModel

model = VADModel.from_finetuned()
result = model.predict_emotion('今天收到好消息，我很開心。')
```

沿用 `VADModel`，載入一次後可重複呼叫。`predict()` 與 `predict_batch()` 提供三軸分數，`predict_emotion()` 提供 17 類情緒。每次呼叫傳入一篇非空文字，回傳 `emotion_id`、`emotion_name`、`model_version`、`taxonomy_version`。空白輸入會引發 `ValueError`。原始版本包含權重與語意檔雜湊前綴以及關鍵詞門檻。標籤沿用 `mood-meter-1` 的 16 格與中性。

原始版本先用全文校準座標判斷中性（中心 0.14、−1.59，半徑 0.30）及正負向（愉悅度分界 −0.25）。其餘日記依 MacBERT 第 4、8、11 層的平均餘弦相似度，在同方向的八類中排序。前兩名差距至多 0.06，且只有第二名獲得未被否定的關鍵詞支持時，才採用第二名。驗證範圍為本機 PyTorch 推論。

## 本機推論現況

[分析器](../inference/analyzer.py) 接受 [VADModel](../inference/model.py) 實例。示範預設載入上方的本機微調模型（`finetuned`）。加上 `--model base` 可載入固定版本的公開模型 `Pectics/vad-macbert`。公開模型卡記錄以字幕語料擬合三個 VAD 分數，本 repo 未附以專案日記語料另行訓練的 checkpoint 或獨立標註的日記測試集結果。真實權重測試可驗證推論流程，日記分類的準確度仍需另行評估。[公開模型卡](https://huggingface.co/Pectics/vad-macbert)

1. 整理換行後按標點切句。欄位 `paragraph_id` 和 `paragraph_count` 實際代表句序和句數，換行不構成獨立段落。
2. 每個片段最多 256 個 token（含特殊符號）。[聚合器](../inference/aggregation.py) 依有效 token 數加權求出句子 VAD，再對各句等權平均。短句與長句在全文層各占一票。
3. 對全文和每句分別套用[校準公式](../inference/calibration.py)。愉悅度為 `(V - 3.0911) × 1.5865`，喚醒度為 `(A - 3.2706) × 1.8126`，各限制在 ±2。支配度保留原始分數，不參與分類。
4. [分類器](../inference/mood_meter.py) 將距原點不超過 0.25 的座標判為中性，其餘依兩軸門檻分到 16 格。校準常數與門檻的實驗依據仍待補記。分類測試可驗證邊界行為，模型準確度另需獨立標註資料。

第 2 代網站推論分別彙總內文與標題的原始分數，在校準前以內文 85%、標題 15% 合併愉悅度與喚醒度。沒有可用標題時，直接使用內文分數。這是產品的加權設定。既有合成評估使用內文樣本，標題帶來的效果仍可另用成對標註案例檢查。

| 回傳欄位 | 解讀 |
| --- | --- |
| `aggregation.article` | 全文原始 VAD、校準座標和情緒，公開版依座標分類，微調版依實際載入的分類層判斷 |
| `aggregation.paragraphs` | 各句分數、座標和情緒，兩版均使用原本的座標格線 |
| `distribution` | 同一篇中各情緒的句數與占比，分母是句數 |
| `trajectory` | 依句序排列的座標、情緒與格位，中性格位為空 |

分析器還會回傳原文、正規化文字及片段。私人日記的完整回傳值不可寫入公開紀錄。繪圖由 [visualization/mood_meter.py](../visualization/mood_meter.py) 負責。星號顯示全文座標，微調版的語意標籤可能與星號所在格不同。

## 批次實驗

批次實驗 A、B、D 與 CUDA 效能測試已移至私有庫 WebFinalProject_TrainingData，執行方式見該庫 README。以下統計指令仍在主專案執行。

- `python -m evaluation.statistics` 讀取公開版 A 的預測，匯出整體摘要、各標籤平均值、標準差、中位數與相關矩陣。`python -m evaluation.visualization` 同樣只讀取公開版 A，在 `figures/` 產生直方圖、散點圖與群中心圖。重跑可能覆寫同名 CSV 和 PNG。現有腳本尚未產生 A/B 配對報告。

## 訓練計畫

1. 確認目標語言、授權語料與資料涵蓋範圍。
2. 擬定標籤集與標註指南，涵蓋中性、混合情緒及難以判定的例子。先以小批樣本驗證標註一致性，再決定單標籤或多標籤。
3. 建立簡單文字分類基線，與適合目標語言的預訓練 BERT 系列或其他候選模型比較。同步考慮品質、推論時間與部署資源。
4. 以作者分組和近重複內容切分訓練、驗證及測試集。以 macro-F1、各情緒的 precision／recall／F1、混淆矩陣和未判定比例檢查表現。
5. 用未見日記檢查含混、反諷及混合情緒。記錄表現限制、訓練設定與資料版本，再選定可交付的模型版本。

## 訓練與推論的交接

正式站使用公開 checkpoint 的 ONNX INT8 版本。瀏覽器以 WASM 做推論，沿用 Mood Meter 的座標校準與格線。在 5 則合成測試輸入上，量化模型與 PyTorch 原版的 VAD 分數最大差約 0.05。這是轉換檢查，日記分類品質仍需獨立標註資料驗證。[可重現的匯出程式](../scripts/export_browser_model.py)

- 訓練組交付模型、分詞或前處理設定、資料版本、模型版本與標籤集版本，以及可重現的評估摘要。
- 規劃中的後端推論介面接受一則日記文字，回傳主要情緒 `emotion_id`、`model_version`、`taxonomy_version` 和結果狀態。信心分數是否提供及如何設定未判定門檻，由評估結果決定。
- 第一版統計提議以每篇日記的一個主要情緒計入。若採用多標籤模型，保留逐篇標籤，並在接入圖表前定義主要情緒的選擇方式或改用明確的多標籤統計口徑。

本機登入試閱已接上固定版本的 VAD 權重，沿用分類器的 16 格與中性標籤。正式站在登入後於瀏覽器執行量化 ONNX 模型。下一個驗收點是以獨立標註的目標日記評估分類結果。[本機模型試閱](../README.md#在本機從前端跑模型)

## 自行微調與匯出

訓練指令與資料規格見私有庫 WebFinalProject_TrainingData 的 README。瀏覽器模型匯出工具仍在主專案的 [scripts/export_browser_model.py](../scripts/export_browser_model.py)。
