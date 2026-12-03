# 模型與評估

目前優先評估 BERT 系列模型。研究題目、資料來源、分類方式、標籤、預訓練模型與實作框架待定。選型時會考慮來源語言、領域與標註資源。

Web 試閱使用人工示範標記的情緒與內容分類。情緒標籤與其正向、中性或負向傾向來自資料定義。模型設定、推論與實際評估結果由後續的訓練流程提供。

- 依資料來源與取樣方式規劃訓練、驗證與測試切分，避免資料洩漏。
- 依分類任務選擇評估指標。若資料類別不平衡，評估 macro-F1 和各類別表現。
- 訓練與推論分開。每筆推論結果應記錄使用的模型版本。

技術參考為 [EmotionalClassification_and_Math_DiscordBot](https://github.com/Chuen666666/EmotionalClassification_and_Math_DiscordBot) 的 Python 和 BERT 實作。
