# 日記情緒模型與評估

目標是依日記文字辨識其中表達的情緒。情緒標籤供個人回顧及就診討論。對使用者健康狀況的評估與醫療處置，由醫師依專業判斷決定。

瀏覽器正式模型的參考分數、挑戰案例及重跑步驟見[日記情緒模型評估](model-evaluation.md)。

## 本機推論現況

[分析器](../inference/analyzer.py) 使用 [VADModel](../inference/model.py) 載入公開的 `Pectics/vad-macbert`。模型卡記錄以字幕語料擬合三個 VAD 分數，本 repo 未附以專案日記語料另行訓練的 checkpoint 或獨立標註的日記測試集結果。真實權重測試可驗證推論流程，日記分類的準確度仍需另行評估。[公開模型卡](https://huggingface.co/Pectics/vad-macbert)

1. 整理換行後按標點切句。欄位 `paragraph_id` 和 `paragraph_count` 實際代表句序和句數，換行不構成獨立段落。
2. 每個片段最多 256 個 token（含特殊符號）。[聚合器](../inference/aggregation.py) 依有效 token 數加權求出句子 VAD，再對各句等權平均。短句與長句在全文層各占一票。
3. 對全文和每句分別套用[校準公式](../inference/calibration.py)。愉悅度為 `(V - 3.0911) × 1.5865`，喚醒度為 `(A - 3.2706) × 1.8126`，各限制在 ±2。支配度保留原始分數，不參與分類。
4. [分類器](../inference/mood_meter.py) 將距原點不超過 0.25 的座標判為中性，其餘依兩軸門檻分到 16 格。校準常數與門檻的實驗依據仍待補記。分類測試可驗證邊界行為，模型準確度另需獨立標註資料。

第 2 代網站推論分別彙總內文與標題的原始分數，在校準前以內文 85%、標題 15% 合併愉悅度與喚醒度。沒有可用標題時，直接使用內文分數。這是產品的加權設定。既有合成評估使用內文樣本，標題帶來的效果仍可另用成對標註案例檢查。

| 回傳欄位 | 解讀 |
| --- | --- |
| `aggregation.article` | 全文原始 VAD、校準座標和情緒，直接從全文平均分數分類 |
| `aggregation.paragraphs` | 各句分數、座標和情緒 |
| `distribution` | 同一篇中各情緒的句數與占比，分母是句數 |
| `trajectory` | 依句序排列的座標、情緒與格位，中性格位為空 |

分析器還會回傳原文、正規化文字及片段。私人日記的完整回傳值不可寫入公開紀錄。繪圖由 [visualization/mood_meter.py](../visualization/mood_meter.py) 負責，沿用分類器的門檻。

## 批次實驗

下表列出程式入口。執行前先確認私有資料庫的 `processed/<版本>/diaries.jsonl`、授權、版本與筆數。輸出位置相對於私有資料庫的 `scratch/`，每個實驗寫入 `predictions.jsonl`。

| 實驗 | 執行指令 | 方法 | 輸出目錄 |
| --- | --- | --- | --- |
| A | `python -m inference.batch_analyzer` | v001 原文整則批次推論 | `vad_v001/experiment_a/` |
| B | `python -m inference.batch_hierarchical` | v001 逐篇呼叫分析器，在篇內分批後聚合 | `vad_v001/experiment_b/` |
| D | `python -m inference.experiment_d` | v002 沿用 A 的整則推論函式 | `vad_v002/experiment_d/` |

- A、D 遇到任一超長輸入會中止整批。B 可切割長句，輸出保留句數、片段數和全文 VAD。比較 A 與 B 時須按 `source_id` 和 `source_item_id` 配對，並考量換行正規化差異。分數差異只能說明策略敏感度。
- 三個入口都拒絕覆寫既有預測。B 在完成推論後才開檔，請先確認輸出不存在。載入器會跳過空行，尚未自動核對 manifest、唯一鍵及完整欄位。請另記資料 commit、模型 revision、執行參數與成功筆數。
- `python -m evaluation.statistics` 讀取 A 的預測，匯出整體摘要、各標籤平均值、標準差、中位數與相關矩陣。`python -m evaluation.visualization` 同樣只讀取 A，在 `figures/` 產生直方圖、散點圖與群中心圖。重跑可能覆寫同名 CSV 和 PNG。現有腳本尚未產生 A/B 配對報告。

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

[訓練入口](../training/finetune_vad.py)預設從正式站使用的公開 MacBERT checkpoint 開始微調。準備已取得訓練授權的 UTF-8 JSONL，先按已知作者或近重複群組切好訓練集和驗證集。每列需要 `text` 以及使用同一數值尺度標註的 `valence`、`arousal`、`dominance`。已知群組時請填 `group_key`。格式如下，分數為示意值。

```json
{"text":"回到家後，總算有時間休息。","valence":3.8,"arousal":2.4,"dominance":3.2,"group_key":"writer-01"}
```

私有資料庫的 v001 提供八類情緒標籤。要用這個 VAD 入口，需準備三軸標註；單一類別標籤無法直接作為三軸回歸目標。資料、checkpoint 和匯出模型請放在忽略的 `data/` 或私有語料庫的 `scratch/`。

```sh
python -m pip install -r requirements-ml.txt
python -m training.finetune_vad --train data/train.jsonl --validation data/validation.jsonl --dataset-ref v003@COMMIT --output data/vad-finetuned
python -m pip install onnx==1.24.0 onnxruntime==1.32.0
python -m scripts.export_browser_model data/vad-finetuned-q8.onnx --checkpoint data/vad-finetuned --gzip
```

以實際資料版本與提交替換 `v003@COMMIT`。程式儲存驗證集平均絕對誤差最低的 checkpoint、分詞器和 `training-report.json`，其中記錄資料雜湊與訓練參數。要發布自己訓練的版本，先以獨立日記測試集檢查三軸分數、情緒校準與量化誤差，再依[部署說明](deployment.md#正式模型與資料庫)更新瀏覽器資產和版本。執行訓練或匯出指令時，正式站仍在使用已發布的模型。
