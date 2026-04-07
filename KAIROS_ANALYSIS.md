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

---

## 8) 對照你提供的敘事（逐條技術驗證）

### A.「持續觀察 + 週期 tick + 無事則 Sleep」
**結論：大致成立（但屬於 Proactive/KAIROS 共用框架，不是只 KAIROS）。**

- 系統提示明確寫到會有週期性 `<tick>`，並要求在無事可做時呼叫 Sleep。
- SleepTool prompt 也明確描述 `<tick>` 是 periodic check-in。
- `Mailbox` 型別包含 `source: 'tick'`，顯示 tick 在訊息模型中是第一級來源。

### B.「失焦更自主、聚焦更協商」
**結論：部分成立，但目前可見程式碼證據主要在『焦點感知能力』，非直接 KAIROS 決策規則。**

- 專案有終端 focus/blur 狀態追蹤與訂閱機制。
- 例如 away-summary 會在 terminal blurred 一段時間後觸發，focused 時取消。
- 但在目前可見檔案中，尚未看到「KAIROS 專屬：blurred 就更激進、focused 就更保守」的硬編碼策略分支。

### C.「專屬工具集（Sleep / SendUserMessage / SendUserFile / PushNotification / SubscribePR / CronCreate）」
**結論：多數成立。**

- `tools.ts` 確實在 feature gates 下掛入 SleepTool、SendUserFileTool、PushNotificationTool、SubscribePRTool。
- CronCreateTool 來自 `AGENT_TRIGGERS` gate（屬排程觸發能力）。
- SendUserMessage 對應 BriefTool（工具名為 `SendUserMessage`），其啟用邏輯與 KAIROS/brief gate 綁定。

### D.「完整決策追蹤、每日 append-only 日誌」
**結論：『可追蹤性』有強證據；『每日 append-only 後台日誌』在目前可見碼中未找到直接實作。**

- 可追蹤性：有 analytics metadata（含 `kairosActive` / `is_assistant_mode`）與多處事件記錄。
- 但我目前沒有在可見檔案中看到一個明確命名為「KAIROS 每日日誌、append-only journal」的單一落地模組。

### E.「與 Daemon 模式協同，變成常駐後台執行」
**結論：成立。**

- CLI 入口有 `--daemon-worker` 快路徑，會啟動 daemon worker。
- Cron scheduler 註解也明確提到 daemon caller 的獨立運行路徑與行為差異（如 lockIdentity、dir、onFireTask）。

### F. 補充：KAIROS 真正的『工程重點』
從程式碼看，KAIROS 並不只是在「會主動說話」：
- 有啟用閘門（trust + GrowthBook + assistant mode）
- 有工具面切換（Brief / SendUserFile / Push / SubscribePR / Sleep）
- 有執行語義切換（Bash/PowerShell 阻塞命令自動背景化，維持主代理可回應）
- 有觀測語義切換（analytics assistant tags）
- 有記錄策略切換（assistant mode 下 compact 寫 reduced transcript segment）

=> 所以若要技術上準確描述，KAIROS 更像「跨層 runtime mode」，不是單一功能開關。
