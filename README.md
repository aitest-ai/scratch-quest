# 星光遊戲工作室｜Scratch 小學徒（scratch-quest）

國小五年級 Scratch 遊戲製作課的學習平臺。學生以「遊戲工作室小學徒」的身分接委託，在同一個頁面看引導步驟、在內嵌的 Scratch 編輯器裡動手做、被即時檢查；老師在後台看到每位學生每一關的星星、錯誤與提示次數、作品與企劃單。

- 第 1 單元 工作室報到：遊戲四要素、遊戲種類、認識工作台、移動、方向鍵、變數
- 第 2 單元 水果攤的委託：接水果（分身、全域變數、抓 Bug、強化模組、交貨）
- 第 3 單元 太空站的委託：躲隕石（碰撞、計時、廣播、難度設計、交貨）
- 第 4 單元 我的第一款遊戲：企劃單、自由創作、自我試玩、出師交件

課程文字與檢查規則都在 `public/js/data.js`。

## 授權與來源

- 內嵌的 Scratch 編輯器來自 [scratchfoundation/scratch-editor](https://github.com/scratchfoundation/scratch-editor)（AGPL-3.0），不修改上游原始碼，固定 commit 見 `scripts/build-editor.sh`。本專案也以 AGPL-3.0 公開。
- Scratch 名稱、標誌與貓咪角色是 Scratch Foundation 的商標，本專案不使用、也不以此背書。

## 本機開發

```bash
npm install
bash scripts/build-editor.sh       # 建置編輯器到 public/editor（約 5～10 分鐘）
python3 tools/make_projects.py     # 產生各關起始作品 public/projects/*.sb3
node scripts/dev.mjs 8610          # 本機伺服器＋API（資料存在 /tmp/scratch-quest-store，管理員密碼 admin1234）
```

## 部署（Vercel）

推到 `main` 即自動部署。需要的環境變數：`BLOB_READ_WRITE_TOKEN`（連接 Vercel Blob 自動產生）、`SESSION_SECRET`、`ADMIN_PASSWORD`（管理員初始密碼，登入後台可改）。

## 角色與場景圖片

放在 `public/img/`，檔名見 `docs/ASSETS.md`。沒有圖片時會自動用表情符號代替。
