# 那些廣告遊戲（Ad Games v2）

仿手機廣告小遊戲的合集，共 13 款，重點是「有動腦的難度」。部署於 GitHub Pages（純靜態）。

## 技術
- Vite + TypeScript（strict）+ Phaser 3（物理類用內建 Matter）
- 設計解析度 720x1280（直式），Scale.FIT + CENTER_BOTH，手機與桌機皆置中顯示
- 美術全部用程式繪製（Graphics / generateTexture），不使用圖檔（網站 icon 為手寫的 `public/favicon.svg`）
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
- 不使用 cookie / localStorage / sessionStorage / IndexedDB；進度只存記憶體，重新整理即重置
- 每款遊戲都要有「重新開始」按鈕（取代 RESET）
- 每款遊戲結構：`src/games/<id>/` 內含 `<Id>Scene.ts`（繼承 BaseGameScene）與 `levels.ts`
- 新遊戲要在 `src/core/GameRegistry.ts` 登錄並把 status 改為 `ready`
- 共用繪圖與 UI 放 `src/core/`，不要在各遊戲重複實作
- 純靜態，不得有任何伺服器端程式
- crowd-gates 為無盡模式：無關卡、無過關，玩到死為止，成績為波數；每波 10 列加 1 個 BOSS，打倒後走一小段空路接下一波
- 音樂與音效一律由 `src/core/audio.ts` 以 Web Audio 合成（原創旋律，不使用音檔、取樣或他人曲目），音量偏小；音樂、音效可分開開關（預設開，只存記憶體），開關在大廳頂部、遊戲頂部列喇叭鈕與遊戲選單（`src/core/soundButtons.ts`）；新音效加在 `SOUNDS`，以 `playSound` 播放
- 遊戲中按 ESC（`src/core/escKey.ts`）叫出選單：繼續玩、重新開始、回選關、回大廳，與暫停鈕共用；再按一次關閉
- 可捲動的頁面用 `src/core/scroll.ts`（拖曳、慣性、滾輪）
- 即時進行的遊戲要有「暫停」鈕（BaseGameScene `supportsPause()`），確認／暫停視窗統一用 `src/core/dialog.ts`
- blackhole 仿廣告常見的 All in Hole：關卡制，分簡單/中等/困難各 30 關（9 個手工關在 `levels.ts`，其餘由 `generate.ts` 依 `seeds.ts` 產生；改產生器、版面或規則後需重新搜尋，規則在 `sim.ts`）；按住時黑洞就在指標位置，移動途中掃過的東西一樣吞下，倒數內吞完指定目標即過關，吞東西升級變大，吞到炸彈或時間到即失敗；「限時」開關可改為不限時間（預設開，切換即重開本關，只存記憶體，通關記錄不分）；炸彈牆缺口限制能鑽過的大小；第一次移動才開始倒數；有暫停鈕、無復原；用 `node tools/blackhole/run.mjs` 驗證有解，`node tools/blackhole/run.mjs search 秒數` 重新搜尋
- 上一頁防呆（`src/core/backGuard.ts`）：遊戲中按上一頁先詢問是否回大廳，大廳按上一頁先詢問是否離開
- 大數字用中文單位（萬、億、兆…）顯示；crowd-gates 每波結算時人數滿 1 兆就除以 1 兆重新輪迴
- 有選關的遊戲在 GameRegistry 設定 levelSelect（難度分組），進入順序為 大廳 → LevelSelectScene → LevelGridScene → 遊戲場景；通關記錄只存記憶體，重新整理即清空；選關遊戲沒有失敗判定，只判定成功（blackhole、number-tower、draw-shield、arrow-out 例外）
- parking-jam 分簡單/中等/困難各 30 關，同一批關卡有兩種玩法：經典（預設，車子只能往車頭開，全部開走）與紅車（車子沿車身前後滑，紅車開出出口）；用模式鈕切換，通關記錄依模式分開；關卡 seed 存於 `seeds.ts`（改產生器需重新搜尋），兩種玩法皆須有解；復原每關 3 次
- pin-pull 分簡單/中等/困難各 30 關；井道版型由 `layout.ts` 依關卡描述組出（二／三直管、上層水槽、四種井底、左右翻轉）；`data.ts` 由 `node tools/pin-pull/run.mjs` 搜尋產生，每關經物理模擬確認有解（改版型、物理或規則後需重新搜尋）；物理規則在 `sim.ts`（Matter、固定步長，同順序必得同結果）；岩漿遇水變石頭、岩漿燒掉寶藏與怪物；寶藏進屋達七成即過關，岩漿或怪物進屋即失敗；場面靜止（最長 4 秒）後才能拔下一根；簡單關也至少要拔對 3 根，不放送分關
- number-tower 仿廣告常見的勇者攻塔：分簡單/中等/困難各 30 關（簡單前 3 關為手工教學）；把勇者拖進（或點）房間，戰力大於怪物才打得贏並吸收其數字，另有加值、倍數、扣值與折半陷阱；整座塔清空才前往下一座（右側預覽），最後打倒魔王；打不過即失敗；復原每關 3 次；關卡由 seed 即時產生，每塔以子集合 DP 保證有解，且直覺玩法會失敗；用 `node tools/number-tower/run.mjs` 驗證
- screw-puzzle（螺絲移洞）分簡單/中等/困難各 30 關（簡單前 3 關手工教學）；按住螺絲可直接拖到空孔（拖曳時顯示連線與可否插入），也可點螺絲再點空孔；沒螺絲的木板掉落，只剩一顆的往下擺、會被其他螺絲擋住；插進對齊的板孔會再釘住；全部掉落過關；復原每關 3 次；規則在 `levels.ts`
- screw-box（螺絲收納盒）分簡單/中等/困難各 30 關（簡單前 3 關手工教學）；拆下的螺絲同色 3 顆裝滿一盒（同時 2 盒），其餘進 5 格暫存；上層木板擋住下層螺絲，只剩一顆的木板往下擺；拆光過關；復原每關 3 次
- 兩款螺絲遊戲共用 `src/core/plate.ts`、`screwArt.ts`；關卡由 `seeds.ts` 產生，用 `node tools/screw/run.mjs` 驗證有解且直覺玩法會失敗，改產生器或規則後用 `node tools/screw/run.mjs search` 重新搜尋
- draw-shield（畫線保護）仿廣告常見的畫線救狗：分簡單/中等/困難各 30 關（簡單前 2 關教學）；按住畫一筆（墨水有限，線不能穿過地形、狗狗、蜂窩、石頭），放開後線受重力落下、蜜蜂出動並會繞路鑽縫，撐過 4 秒過關；被螫、被石頭砸到或掉進岩漿即失敗；有暫停鈕、無復原；規則在 `sim.ts`（Matter、固定步長）；版型在 `tools/draw-shield/templates.ts`，用 `node tools/draw-shield/run.mjs` 驗證（解線稍微偏移仍可過、頭上畫短橫線會失敗），改版型、物理或規則後用 `node tools/draw-shield/run.mjs search` 重新產生 `data.ts`
- arrow-out（箭頭解謎）仿廣告常見的箭頭滑出：分簡單/中等/困難各 30 關（簡單前 2 關教學）；點箭頭讓整支沿箭頭方向滑出盤面，前方整條路被擋住即撞擊扣心，3 顆心扣完失敗；全部清空過關；無復原；關卡由 seed 即時產生（依移除順序反向放置，保證有解），用 `node tools/arrow-out/run.mjs` 驗證
- bus-jam（公車載客）仿廣告常見的色彩乘客上車：分簡單/中等/困難各 30 關（簡單前 2 關教學）；點走得到公車站的乘客，同色上車、坐滿 3 人發車，其餘進 5 格候車區，到站同色自動上車；公車全部坐滿發車即過關；復原每關 3 次；關卡由 `seeds.ts` 產生，用 `node tools/bus-jam/run.mjs` 驗證有解且直覺玩法會失敗，改產生器或規則後用 `node tools/bus-jam/run.mjs search` 重新搜尋
- rope-untangle（解繩子）仿廣告常見的解開繩結：分簡單/中等/困難各 30 關（簡單前 2 關教學）；拖曳（或點選）繩頭到橢圓上的空洞，沒有任何交叉的繩子立即解開消失，全部解開過關；部分繩頭釘死不能動；步數上限在教學關以外等於最少步數，用完只能復原或重新開始（不判失敗）；復原每關 3 次；關卡由 `seeds.ts` 產生，用 `node tools/rope-untangle/run.mjs` 驗證有解且直覺玩法會失敗，改產生器或規則後用 `node tools/rope-untangle/run.mjs search` 重新搜尋
- water-sort 分簡單/中等/困難，各 30 關，用逆向倒水產生以保證有解；復原每關 3 次；倒水支援點選與拖曳
- pipe-connect 分簡單/中等/困難，各 30 關；點水管順時針轉 90 度，全部格子通水且沒有缺口才過關（沒有十字管）；由生成樹打亂產生以保證有解；復原每關 3 次

## 模式
- 已取消全域休閒/一般模式，難度內建於各遊戲的關卡設計
- crowd-gates 用三檔：簡單 / 普通 / 困難，進入遊戲後選擇（`DifficultyScene`，選項定義於 `GameRegistry` 的 `difficulties`，型別在 `src/core/mode.ts`）
- 只有玩法本質需要時才有時間限制（例如畫線保護的「撐過 N 秒」、黑洞吞噬的倒數），其餘不得加入限時
- 不提供快轉鈕

## 關卡設計硬規則
1. 不能一眼看出答案：教學只有前 2 到 3 關，之後每關至少需要 2 到 3 個有意義的決策
2. 每關有一個「直覺解法會失敗」的陷阱或取捨
3. 不得讓玩家乾等：物理結果一確定立即判定勝敗；物理模擬最長 4 秒後強制判定；物件掉落時間 3 秒內（調高重力）
4. 失敗到重新開始 1 秒內完成
5. 不得出現無解或卡死的關卡：邏輯類關卡一律用程式驗證有解；步驟類遊戲提供「復原」鈕
6. 邏輯類（數字閘門、水排序、停車場、接水管、數字攻塔、兩款螺絲、箭頭解謎、公車載客、解繩子）用 seed 產生關卡並驗證有解，各 20 關以上，難度參數隨關卡遞增
7. 物理類（黑洞吞噬、拔針救人、畫線保護）各難度 30 關，由版型產生並以物理模擬驗證有解

## 遊戲清單（id）
1. crowd-gates 數字閘門跑酷（產生）　2. water-sort 水排序（產生）　3. parking-jam 停車場疏通（產生）
4. pipe-connect 接水管（產生）　5. number-tower 數字攻塔（產生）　6. blackhole 黑洞吞噬（手工）
7. pin-pull 拔針救人（手工）　8. screw-puzzle 螺絲移洞（產生）　9. screw-box 螺絲收納盒（產生）　10. draw-shield 畫線保護（產生）　11. arrow-out 箭頭解謎（產生）　12. bus-jam 公車載客（產生）　13. rope-untangle 解繩子（產生）

## 進度清單
- [x] 步驟 1：專案框架 + 大廳 + 共用元件 + 部署檔
- [x] 步驟 2a：crowd-gates（無盡跑酷版）
- [x] 步驟 2b：water-sort（三難度選關）
- [x] 試玩修正：water-sort 拖曳倒水、各難度增為 30 關、選關格子改 5 欄
- [x] 步驟 3a：pipe-connect（三難度各 30 關）
- [x] 步驟 3b：parking-jam（經典／紅車雙模式，三難度各 30 關）
- [x] 步驟 4a：blackhole（三難度各 3 關）
- [x] 步驟 4b：pin-pull（三難度各 3 關）
- [x] 試玩修正：pin-pull 各難度增為 30 關、版型多樣化、難度提高、岩漿重畫
- [x] 試玩修正：blackhole 改為廣告玩法（拖曳黑洞、限時吞目標、避炸彈）
- [x] 試玩修正：blackhole 各難度增為 30 關、黑洞緊跟指標位置
- [x] 試玩修正：blackhole 加「限時」開關，可選不限時間
- [x] 步驟 5a：螺絲拆解兩款 screw-puzzle（移洞）、screw-box（收納盒），各三難度 30 關
- [x] 步驟 5b：draw-shield（三難度各 30 關）
- [x] 試玩修正：screw-puzzle 可直接拖曳螺絲、加拖曳提示
- [x] 步驟 6a：number-tower（三難度各 30 關）
- [x] 步驟 6b：整體美術與手感調整
- [x] 試玩修正：draw-shield 上方文字不再壓到場地、ESC 叫出遊戲選單
- [x] 網站 icon
- [x] 步驟 7a：arrow-out（三難度各 30 關）
- [x] 步驟 7b：bus-jam（三難度各 30 關）
- [x] 步驟 7c：rope-untangle（三難度各 30 關）
- [x] 試玩修正：過關視窗移除星星、大廳卡片只在未完成時標示「即將推出」
- [x] 步驟 8：原創合成背景音樂與音效（可分開開關）
- [x] 補上 README
