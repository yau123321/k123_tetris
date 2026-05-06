# k123 俄羅斯方塊對戰

多人即時俄羅斯方塊對戰遊戲，支援 2-3 人同時線上對戰。

## 作者

許銘堯 老師

網站：https://yes.k123.tw

## 功能特點

- 🎮 多人即時對戰（2-3 人）
- 🏠 房間系統：建立房間、加入房間
- 🏆 英雄榜：記錄勝場與敗場排行
- 💥 攻擊機制：消行時可送垃圾行給對手
- 💾 排行榜資料持久化（JSON 儲存）
- 📦 可打包成 Windows 執行檔（無需安裝 Node.js）

## 安裝與執行

### 環境需求

- Node.js 18 以上

### 安裝依賴

```bash
npm install
```

### 啟動伺服器

```bash
node server.js
```

伺服器預設啟動於 `http://localhost:8009`

### 遊戲操作

| 按鍵 | 功能 |
|------|------|
| ← → | 左右移動 |
| ↑ | 旋轉方塊 |
| ↓ | 加速下落 |
| Space | 硬降（直接落底） |
| C | 暫存方塊 |

## 打包成 Windows 執行檔

使用 `zcompiler.bat` 腳本可將專案打包成獨立執行檔：

```bash
zcompiler.bat
```

打包完成後，執行檔與網頁資源會輸出至 `output` 資料夾。

## 技術架構

- **後端**：Node.js + Express + Socket.io
- **前端**：原生 HTML/CSS/JavaScript
- **即時通訊**：WebSocket（Socket.io）
- **打包工具**：pkg

## 遊戲規則

1. 玩家登入時輸入年級、班級、座號
2. 建立或加入房間（需 2-3 人）
3. 房主點擊「開始遊戲」
4. 消行時會送垃圾行給其他存活玩家
5. 最後存活的玩家獲勝

## 檔案結構

```
k123_tetris/
├── server.js           # 伺服器主程式
├── public/             # 前端網頁資源
│   ├── index.html      # 遊戲頁面
│   ├── game.js         # 遊戲邏輯
│   └── style.css       # 樣式表
├── data/               # 排行榜資料（自動產生）
├── zcompiler.bat       # 打包腳本
└── package.json        # 專案設定
```

## 授權

ISC License
