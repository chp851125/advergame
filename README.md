# 那些廣告遊戲（Ad Games）

仿手機廣告小遊戲的合集，共 13 款，重點是「有動腦的難度」。純靜態網頁，部署於 GitHub Pages。

線上遊玩：https://chp851125.github.io/advergame/

## 遊戲

| 遊戲 | 類型 |
| --- | --- |
| 數字閘門跑酷（crowd-gates） | 無盡模式，成績為波數 |
| 水排序（water-sort） | 三難度各 30 關 |
| 停車場疏通（parking-jam） | 經典／紅車雙模式，三難度各 30 關 |
| 接水管（pipe-connect） | 三難度各 30 關 |
| 數字攻塔（number-tower） | 三難度各 30 關 |
| 黑洞吞噬（blackhole） | 三難度各 30 關，可選限時 |
| 拔針救人（pin-pull） | 三難度各 30 關，物理模擬 |
| 螺絲移洞（screw-puzzle） | 三難度各 30 關 |
| 螺絲收納盒（screw-box） | 三難度各 30 關 |
| 畫線保護（draw-shield） | 三難度各 30 關，物理模擬 |
| 箭頭解謎（arrow-out） | 三難度各 30 關 |
| 公車載客（bus-jam） | 三難度各 30 關 |
| 解繩子（rope-untangle） | 三難度各 30 關 |

邏輯類關卡皆由 seed 產生並以程式驗證有解；物理類關卡以物理模擬驗證有解。

## 技術

- Vite + TypeScript（strict）+ Phaser 3
- 設計解析度 720x1280（直式），手機與桌機皆置中顯示
- 美術全部程式繪製；音樂與音效以 Web Audio 原創合成，不使用任何圖檔或音檔
- 不使用 cookie / localStorage 等儲存，進度只存記憶體，重新整理即重置

## 開發

```bash
npm install
npm run dev      # 開發伺服器
npm run build    # 型別檢查並建置到 dist/
npm run preview  # 預覽建置結果
```

## 關卡驗證工具

```bash
node tools/<遊戲>/run.mjs           # 驗證關卡有解
node tools/<遊戲>/run.mjs search    # 重新搜尋關卡（改產生器或規則後）
```

`<遊戲>` 可為 blackhole、pin-pull、number-tower、screw、draw-shield、arrow-out、bus-jam、rope-untangle。

## 專案結構

```
src/core/     共用繪圖、UI、音訊、遊戲登錄（GameRegistry）
src/games/    各遊戲：<Id>Scene.ts 與 levels.ts
tools/        關卡驗證與搜尋工具
```

## 部署

推送到 `main` 後，GitHub Actions 會自動建置並部署到 GitHub Pages。
