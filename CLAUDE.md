# 那些廣告遊戲（Ad Games v2）

仿手機廣告小遊戲的合集，共 9 款，重點是「有動腦的難度」。部署於 GitHub Pages（純靜態）。

## 技術
- Vite + TypeScript（strict）+ Phaser 3（物理類用內建 Matter）
- 設計解析度 720x1280（直式），Scale.FIT + CENTER_BOTH，手機與桌機皆置中顯示
- 美術全部用程式繪製（Graphics / generateTexture），不使用圖檔
- 風格：明亮扁平手遊風，圓角、漸層、柔和陰影、粒子特效；角色以圓潤 Q 版為主，火柴人只是其中一種

## Git 流程（必須遵守）
- main = 線上版本，禁止直接在 main 上修改或 commit
- 每個任務開新分支：feat/xxx、fix/xxx、chore/xxx
- 任務完成後自動走完整個流程，已預先授權，不詢問、不停下來等使用者再說一次：commit → push 分支 → 開 PR（必須輸入 title 與 description）→ 直接 merge 到 main → 刪除該功能分支（遠端與本地）→ 切回 main 並 `git pull`
- 最終狀態：專案只保留 main 分支
- `npm run build` 未通過或 merge 有衝突時，不得 merge，先回報使用者
- 禁止：force push、改動與本任務無關的分支
- commit 訊息一行內，格式 `feat: 簡述`
- 每步完成前，先更新本檔「進度清單」打勾，再 commit

## 省 token 守則
- 一次只做 prompt 指定的任務，不順手重構、不加未要求的功能
- 完成後只回報：改了哪些檔、build 是否通過，3 行內
- 只讀需要的檔案，不整個資料夾掃描
- 驗證只跑 `npm run build`，不反覆啟動 dev server、不截圖
- 新增 npm 套件前先詢問，預設只用 phaser
- 註解只寫必要處

## 專案規則
- 介面文字一律繁體中文（台灣）
- 不使用 cookie / localStorage / sessionStorage / IndexedDB；進度與模式只存記憶體，重新整理即重置
- 每款遊戲都要有「重新開始」按鈕（取代 RESET）
- 每款遊戲結構：`src/games/<id>/` 內含 `<Id>Scene.ts`（繼承 BaseGameScene）與 `levels.ts`
- 新遊戲要在 `src/core/GameRegistry.ts` 登錄並把 status 改為 `ready`
- 共用繪圖與 UI 放 `src/core/`，不要在各遊戲重複實作
- 純靜態，不得有任何伺服器端程式
- crowd-gates 為無盡模式：無關卡、無過關，玩到死為止，成績為波數；每波 10 列加 1 個 BOSS，打倒後走一小段空路接下一波
- 即時進行的遊戲要有「暫停」鈕（BaseGameScene `supportsPause()`），確認／暫停視窗統一用 `src/core/dialog.ts`
- 上一頁防呆（`src/core/backGuard.ts`）：遊戲中按上一頁先詢問是否回大廳，大廳按上一頁先詢問是否離開
- 大數字用中文單位（萬、億、兆…）顯示；crowd-gates 每波結算時人數滿 1 兆就除以 1 兆重新輪迴

## 模式
- 難度在進入遊戲後選擇（`DifficultyScene`），大廳不放模式切換；各遊戲的難度選項定義於 `GameRegistry` 的 `difficulties`（型別在 `src/core/mode.ts`），不適合分難度的遊戲給空陣列
- 預設兩檔：casual（休閒）完全無限制，無限時、無限步數、無墨水量限制；normal（一般）套用關卡資料中的 `limits`（例如步數上限、墨水量），上限要寬鬆（最佳解的 1.5 倍以上）
- crowd-gates 用三檔：簡單 / 普通 / 困難
- 只有玩法本質需要時才有時間限制（例如畫線保護的「撐過 N 秒」），其餘不得加入限時
- 不提供快轉鈕

## 關卡設計硬規則
1. 不能一眼看出答案：教學只有前 2 到 3 關，之後每關至少需要 2 到 3 個有意義的決策
2. 每關有一個「直覺解法會失敗」的陷阱或取捨
3. 不得讓玩家乾等：物理結果一確定立即判定勝敗；物理模擬最長 4 秒後強制判定；物件掉落時間 3 秒內（調高重力）
4. 失敗到重新開始 1 秒內完成
5. 不得出現無解或卡死的關卡：邏輯類關卡一律用程式驗證有解；步驟類遊戲提供「復原」鈕
6. 邏輯類（數字閘門、水排序、停車場、接水管、數字攻塔）用 seed 產生關卡並驗證有解，各 20 關以上，難度參數隨關卡遞增
7. 物理類（黑洞吞噬、拔針救人、螺絲拆解、畫線保護）手工設計 8 到 10 關，資料放 `levels.ts`

## 遊戲清單（id）
1. crowd-gates 數字閘門跑酷（產生）　2. water-sort 水排序（產生）　3. parking-jam 停車場疏通（產生）
4. pipe-connect 接水管（產生）　5. number-tower 數字攻塔（產生）　6. blackhole 黑洞吞噬（手工）
7. pin-pull 拔針救人（手工）　8. screw-puzzle 螺絲拆解（手工）　9. draw-shield 畫線保護（手工）

## 進度清單
- [x] 步驟 1：專案框架 + 大廳 + 模式切換 + 共用元件 + 部署檔（分支 feat/lobby-framework）
- [x] 步驟 2a：crowd-gates（無盡跑酷版）
- [x] 試玩修正：難度改為進遊戲選、10 列一波、×0 陷阱、數字單位、上一頁防呆
- [x] 試玩修正 2：兆輪迴、普通與困難加速
- [x] 試玩修正 3：第 1 波每列簡單 3 秒／普通 2 秒／困難 1 秒、每波快 2%（上限 1.3 倍）、暫停功能
- [x] 試玩修正 4：第 1 波每列簡單 2.9 秒／普通 1.8 秒／困難 1 秒、每波快 3% 且無上限（後改為 5%）
- [ ] 步驟 2b：number-tower
- [ ] 步驟 3：water-sort、pipe-connect
- [ ] 步驟 4：parking-jam、blackhole
- [ ] 步驟 5：pin-pull、screw-puzzle
- [ ] 步驟 6：draw-shield + 整體美術與手感調整
