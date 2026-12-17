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

Web 試閱已提供寫日記、編輯、篩選、示範分析和期間統計。使用 Google 帳號登入後從空白日記開始。也可開啟[免登入示範模式](https://final.chuen666666.com/?mode=demo)，以預載的合成日記試用相同操作。兩個模式各自在頁面記憶體中保存內容，重新整理後會重設。語料爬蟲（`crawler/`）已可從設定好授權依據的來源蒐集日記，輸出研究語料欄位，原始輸出預設依來源與批次寫到資料 repo 的 `raw/<來源>/<批次>.jsonl`，用法見 [crawler/README.md](crawler/README.md)；第一個來源是 MIT 授權的中文情緒對話資料集，設定見 [crawler/sources.json](crawler/sources.json)；仍在尋找授權允許的日記來源。爬蟲已用公開練習網站與 RSS 測試，測試輸出不納入訓練語料。模型、私人儲存與後端 API 待接入。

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
