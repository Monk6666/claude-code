# KAIROS 模式分析

## 1) KAIROS 是什麼

KAIROS 在此專案中是「assistant mode」核心 feature gate。
它不只是 UI 樣式，而是會影響：
- 啟用條件與信任流程
- 工具可用集合（Brief / SendUserFile / PushNotification / Sleep 等）
- 任務執行策略（長命令自動背景化）
- telemetry metadata 與 compact/記錄策略

---

## 2) 啟用機制（main.tsx）

- `kairosEnabled` 在啟動期一次性計算。
- 條件包含：feature gate、assistant mode 判定、信任檢查、GrowthBook gate。
- 啟用後會：
  1. 強制 `--brief` 行為
  2. `setKairosActive(true)`
  3. 初始化 assistant team context

此外 CLI 選項層面有 KAIROS 專屬旗標：`--assistant`、`--channels`、`--dangerously-load-development-channels`。

---

## 3) 狀態模型

- 全域 bootstrap state 有 `kairosActive` getter/setter。
- AppState 有 session 級 `kairosEnabled`（預設 false），供 REPL/headless 路徑讀取。

=> 架構上採「全域啟用旗標 + session 狀態旗標」雙軌。

---

## 4) 對工具與命令面的影響

### 4.1 命令層
- `commands.ts` 會在 KAIROS 或相關 gates 下注入 assistant/brief/proactive 等命令。

### 4.2 工具層
- `tools.ts` 會在 KAIROS 下注入 SendUserFile/PushNotification/SubscribePR 等工具。
- BriefTool 的 entitlement / enabled 邏輯也以 KAIROS 與 GrowthBook gate 為主。

---

## 5) 執行語義：保持主代理可回應

KAIROS 對 Bash / PowerShell 有關鍵策略：
- 若命令阻塞超過 budget，且符合條件，會自動轉背景任務。
- 目的不是中斷工作，而是維持 assistant mode 主回合可持續協調。

---

## 6) 對觀測與行為的影響

- analytics metadata 會在 KAIROS active 時附加 `kairosActive` / `is_assistant_mode`。
- compact 會在 KAIROS 路徑下寫 reduced transcript segment。
- autoDream 在 KAIROS active 時會關閉（改走 KAIROS 專屬 disk-skill 路線）。

---

## 7) 架構判讀

KAIROS 不是單點 feature，而是跨層模式：
1. **啟動層**：啟用與授權/信任
2. **能力層**：命令與工具集合切換
3. **執行層**：阻塞任務背景化策略
4. **觀測層**：指標與事件語意
5. **記錄/記憶層**：compact/transcript/dream 行為切換

這使它更接近「運行模式（runtime mode）」而非「單功能開關」。
