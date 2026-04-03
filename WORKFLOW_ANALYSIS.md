# 專案 Workflow 系統分析

> 範圍：分析此 repo 中「workflow」相關技術路徑（命令註冊、工具調度、任務模型、UI 顯示、權限與 SDK 事件）

## 1) Workflow 在此專案中的定位

此專案中的 workflow 並非單一功能，而是「可被命令與工具雙重入口觸發的任務類型」。
- 命令面：`/workflows`（feature gate）
- 工具面：`WorkflowTool`（feature gate）
- 任務面：`TaskType = local_workflow`

這表示 workflow 被設計為 runtime 的一級能力，而不是僅文檔或腳本模板。

---

## 2) 註冊與啟用路徑

### 2.1 命令層
- `commands.ts` 在 `WORKFLOW_SCRIPTS` 開啟時載入 `commands/workflows/index.js`。
- `COMMANDS()` 會把 workflows 命令加入內建命令集合。
- 另外 `getWorkflowCommands(cwd)` 會把 workflow 命令動態合併進 `loadAllCommands` 的來源池。

### 2.2 工具層
- `tools.ts` 在 `WORKFLOW_SCRIPTS` 開啟時載入 `WorkflowTool`，並呼叫 bundled workflows 初始化。
- `getAllBaseTools()` 會把 WorkflowTool 放進可用工具池。

=> 結果：workflow 同時存在「slash command 入口」與「模型可用工具入口」。

---

## 3) Runtime 任務模型

### 3.1 任務型別
- `TaskType` 含 `local_workflow`。
- task id prefix 為 `w`，顯示 workflow 被當作長生命周期背景任務管理。

### 3.2 SDK 事件
- 任務啟動事件 `task_started` 帶 `task_type`，若為 workflow 可附 `workflow_name`。
- SDK schema 對 `workflow_name` 有明確語義：來自 workflow script 的 `meta.name`。

=> 結果：workflow 不是 UI-only，對外部 SDK/觀測管道可見。

---

## 4) UI 與操作語義

- 背景任務面板會把 `local_workflow` 單獨分組（Workflows 區塊）。
- 支援 workflow 細節對話框與控制操作（kill/skip agent/retry agent）。
- 狀態列文字也有獨立顯示：`1 background workflow`。

=> 結果：workflow 有獨立的人機操作心智模型（不是普通 agent/bash 任務）。

---

## 5) 權限模型

- `PermissionRequest.tsx` 針對 `WorkflowTool` 映射 `WorkflowPermissionRequest`。

=> 結果：workflow 具備專屬 permission UI/策略接點，符合高風險操作可審批設計。

---

## 6) Workflow 配置來源

- `markdownConfigLoader.ts` 把 `workflows` 列為 Claude config 目錄之一。

=> 推測：workflow 可透過 markdown/frontmatter 的形式被宣告與載入（類似 skills/commands 的配置化路線）。

---

## 7) 與 GitHub Actions workflow 的關係（注意同名異義）

此 repo 另有「GitHub Actions workflow 檔案安裝流程」（`install-github-app/setupGitHubActions.ts`）：
- 會建立 `.github/workflows/claude.yml`、`.github/workflows/claude-code-review.yml`。

這是 CI/CD workflow（GitHub）層面的功能，與 runtime 的 `local_workflow` 任務是不同概念。

---

## 8) 架構判讀：此專案使用的 workflow 風格

綜合判斷，此專案 workflow 風格是：

1. **Feature-gated platform capability**：以編譯/執行開關控制是否啟用。
2. **Dual-surface access**：命令與工具雙入口。
3. **Task-oriented execution**：以背景任務模型統一管理生命週期。
4. **Observable by design**：透過 SDK `task_started` 事件暴露 workflow metadata。
5. **Permission-aware**：具專屬審批介面。
6. **Config-driven potential**：存在 `workflows` 配置目錄，具配置化可演進性。

---

## 9) 目前可見性限制（重要）

在此 snapshot 中，實際 `src/tools/WorkflowTool/*` 與 `src/commands/workflows/*` 檔案未完整出現（import 路徑存在，但對應檔案不在目前檔案列表）。

因此：
- 可確定的是「workflow 已被整合進平台骨架（入口、任務、UI、權限、SDK schema）」。
- 無法在本 snapshot 內完整驗證 workflow script DSL、實際執行器細節、錯誤恢復細節。

