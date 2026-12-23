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

- [ ] 自行架設 Server（Apache + PHP + MySQL）
- [ ] 用 PHP + MySQL 存日記與分析結果
- [ ] 用 Ajax 串接前端與後端
- [ ] 情緒統計的資料視覺化圖表
- [ ] 確認有互動式頁面且至少 2 個功能（進行中）
- [ ] 錄製 Final Project Video（作業 5，腳本初稿見 [專題影片腳本與分鏡](docs/video-script.md)）
- [ ] 2027/01/01 前完成並找老師 demo
- [x] 前端部署到 Cloudflare（final.chuen666666.com）
- [ ] 推論服務與排程部署

### 專題

**A 語料蒐集與前處理**

- [ ] 確認候選日記來源的條款、robots.txt 與訓練許可（進行中）
- [ ] 爬蟲輸出改成語料欄位，寫到訓練資料 repo 的 `raw/`（`feature/diary-crawler`）（進行中）
- [ ] 前處理：清理、去重、去識別
- [ ] 交付 `processed/v001/` 的 `diaries.jsonl` 與 `manifest.json`
- [ ] Push `feature/diary-crawler` 未推送的 commit 並開 PR

**B 模型訓練與評估**

- [ ] 擬定情緒標籤集與標註指南
- [ ] 建立簡單文字分類基線
- [ ] 比較 BERT 系列候選模型（macro-F1、混淆矩陣）
- [ ] 交付版本化推論器（`emotion_id`、`model_version`、`taxonomy_version`）

**C 後端 API 與統計**

- [ ] 選定後端與資料庫（課程要求 PHP + MySQL，需和組員討論）
- [ ] 實作日記 CRUD API 與 Firebase ID token 驗證
- [ ] 分析狀態與重試流程
- [ ] 期間情緒統計 API（`emotion-summary`）

**D 日記前端**

- [x] Google 登入與免登入示範模式
- [x] 寫日記、編輯、篩選與期間統計試閱
- [ ] 把 `diary.js` 資料介面接到後端 API
- [ ] 就診或諮詢分享頁（後續）

### 系統架構圖

- [ ] 畫系統架構圖（Server、PHP／MySQL、模型推論、前端）
- [ ] 畫資料流程圖（語料 → 模型 → 推論 → 統計）

## 在本機開啟現有試閱

在儲存庫根目錄執行以下指令。

```sh
python -m http.server 8000 --bind 127.0.0.1 --directory frontend
```

開啟 [本機 Web 試閱](http://127.0.0.1:8000/)或[本機免登入示範](http://127.0.0.1:8000/?mode=demo)。

## 協作文件

每次改動都要更新根目錄的 `README.md` 和 `AGENTS.md`。在 `README.md` 記錄變更與影響，在 `AGENTS.md` 記錄接手工作需要的狀態、決策或操作指引。

PR 合併後，確認分支最新改動已納入、沒有其他開啟中的 PR 使用該分支，再清理 GitHub 和本機的已合併分支。保留受保護分支、仍在使用的分支與未合併的改動。詳細規則見 [Git 工作流程](AGENTS.md#git-workflow)。

各模組可視需要新增自己的 `AGENTS.md`，適用於該資料夾和它的子目錄。給人閱讀的文件可整理使用方式、系統設計和決策，給 Agent 的文件可整理實作規範、交接與驗證。共用資訊可用連結互相參照。

- [資料流、工作分組與交付接口](docs/architecture.md)
- [資料來源、私人日記與儲存規劃](docs/database.md)
- [模型訓練、評估與推論](docs/model.md)
- [日記介面與後續前端工作](docs/web-design.md)
- [前後端 API 草案](docs/api.md)
- [小論文架構](docs/thesis-outline.md)
- [部署規劃](docs/deployment.md)
- [專題影片腳本與分鏡](docs/video-script.md)
- [開發與協作規範](AGENTS.md)
- [MIT 授權](LICENSE)
