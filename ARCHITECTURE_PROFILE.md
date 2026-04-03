# Claude Code Snapshot — 代碼架構側寫與分析

> 分析基準：以 `src/` 的實際程式碼為主，README 僅用於補充背景，不作為唯一依據。

## 1) 專案定位

### 可確認事實
- 這是一個「多入口 CLI 執行平台」：`src/entrypoints/cli.tsx` 先做 fast-path 分流（如 `--version`、`daemon`、`remote-control`、`ps/logs/attach/kill`），只有一般互動路徑才載入 `main`。 
- 互動主路徑會進入 `main.tsx`，並初始化 command/tool/state/MCP/plugin/skills 等子系統。 
- 核心對話引擎由 `QueryEngine` 與 `query()` 主迴圈負責，包含訊息持久、工具呼叫、權限、token 與 compact 等流程。 

### 推測
- 專案目標不是「單純聊天 CLI」，而是「可程式化的 agent runtime」：把工具執行、外部協議（MCP/LSP/Bridge）、多模式輸出（TUI/headless/remote）整合在同一執行核心。

### 系統邊界（推測 + 事實）
- 內部邊界：`commands`（語義操作）與 `tools`（可執行能力）分離；`QueryEngine/query` 負責回合控制；`state` 做 session 內狀態同步。
- 外部邊界：Anthropic API、MCP server、OAuth、Bridge/remote transport、LSP manager、plugin marketplace。

## 2) 技術棧與依賴

### 可確認事實
- 語言：TypeScript（大量 `.ts/.tsx`）。
- Runtime/Bundling 假設：廣泛使用 `bun:bundle` feature flag，表示 build-time dead code elimination 強依賴 Bun 生態。 
- CLI parser：`@commander-js/extra-typings`。
- 終端 UI：React + Ink 路徑（`main.tsx`、`screens/REPL.tsx`、`state/AppStateStore.ts`）。
- 模型/API：`@anthropic-ai/sdk` 型別深度滲透在 `Tool.ts`、`QueryEngine.ts`、`query.ts`。
- 協議/整合：MCP（`services/mcp/*`）、LSP（`services/lsp/*`）、Bridge transport（`cli/transports/*`）。

### 架構風格判斷（推測）
- 以「模組化單體（modular monolith）+ feature gate」為主，而非微服務。
- command/tool/plugin 的 registry 模式 + runtime capability assembly，接近「可擴充平台核心」。

## 3) 目錄與模組責任

### 核心模組
- `src/entrypoints/cli.tsx`：啟動分流與快路徑判斷。
- `src/main.tsx`：主啟動編排（init、setup、commands/tools、headless/interactive 分支）。
- `src/QueryEngine.ts`：session 級回合控制器（`submitMessage`）。
- `src/query.ts`：單回合 query loop 與 tool loop、compact/recovery。
- `src/Tool.ts` / `src/tools.ts`：工具抽象型別、工具池組裝與過濾。
- `src/commands.ts`：多來源 command 聚合、cache、能力過濾。
- `src/state/*`：AppState schema、store、onChange side effects。

### 支援模組
- `src/services/api/*`：模型 API 與重試/錯誤。
- `src/services/mcp/*`：MCP 連線、命令/工具/資源整合。
- `src/services/plugins/*`、`src/plugins/*`：plugin registry、安裝/重整。
- `src/cli/transports/*`：remote/bridge 傳輸策略（WS + HTTP 混合）。
- `src/bootstrap/state.ts`：全域 session/telemetry/flag 狀態容器（單例）。

## 4) 入口與執行流程

### 主入口
- `entrypoints/cli.tsx` 為最外層入口；視參數決定是否走 fast-path，否則 dynamic import `main`。 

### 初始化順序（可確認主幹）
1. `cli.tsx` 先做 fast-path 分派。
2. 一般路徑載入 `main.tsx`。
3. `main.tsx` 在頂層先做 profiling、MDM/keychain prefetch 等「重 I/O 前置」。
4. action 中先建 tool permission context，接著 `getTools()`，再 `setup()`。
5. `setup()` 與 `getCommands()`/agents 載入做平行化（在非 worktree 模式）。
6. 依是否 non-interactive 走 headless store + print pipeline，或 interactive REPL pipeline。

### 核心執行鏈路（文字流程圖）
```text
CLI args
  -> entrypoints/cli.tsx (fast-path dispatch)
  -> main.tsx (init/setup/commands/tools/state)
  -> QueryEngine.submitMessage()
  -> query() / queryLoop()
  -> 模型輸出 tool_use
  -> runTools()/StreamingToolExecutor
  -> tool_result 回填訊息
  -> 下一輪 query 或終止
```

### 事件流 / callback / queue
- Tool 執行支援並行與序列混合：`runTools` 會依 `isConcurrencySafe` 分批；serial/concurrent 路徑分離。
- Streaming tool executor 內部有 queue 與狀態機（queued/executing/completed/yielded），並處理 sibling abort/fallback。
- AppState 透過 `createStore` 與 `onChangeAppState` 做單點 side effects（例如 permission mode 外部同步、settings 寫回）。
- Bridge transport 使用 `SerialBatchEventUploader` 實作序列化寫入與重試/backpressure。

## 5) 核心抽象與設計模式

### 可確認存在
- Registry：
  - command registry（`commands.ts` 聚合 built-in + skills + plugin + workflows）。
  - tool registry（`tools.ts` 的 `getAllBaseTools/getTools/assembleToolPool`）。
  - built-in plugin registry（`plugins/builtinPlugins.ts` 的 map 註冊）。
- Strategy / Policy：
  - 工具可否並行由 `isConcurrencySafe(input)` 判定。
  - permission deny rules 在工具曝光前先做過濾（非僅執行時拒絕）。
- Context + DI-like 傳遞：
  - `ToolUseContext` 聚合 runtime 依賴（state getter/setter、permission、callbacks、mcp 資源）。
- Provider 模式：
  - `MCPConnectionManager` 用 React Context 暴露 reconnect/toggle。
- Feature-gated plugin-like loading：
  - 大量 `feature('...') ? require(...) : null` 與 dynamic import。

### 這些抽象解決的問題（推測）
- 降低啟動成本（延遲載入 + 快路徑）。
- 在單一二進位中承載多產品形態（interactive/headless/bridge/daemon）。
- 控制工具安全性與可見性（permission + deny rule + mode filtering）。

## 6) 代碼架構側寫

### 穩定骨架（推測）
- `entrypoints/cli.tsx`、`main.tsx`、`QueryEngine.ts`、`query.ts`、`Tool.ts`、`tools.ts`、`commands.ts`、`state/store.ts`。
- 這些模組定義了平台的「固定流程與抽象邊界」。

### 高變動邊界層（推測）
- `services/*`（尤其 MCP、plugins、analytics、remote transport）。
- `commands/*`、`tools/*` 的具體實作與 feature flag 開關。

### 擴充點（可確認）
- 新 command：接入 `commands.ts` 聚合路徑。
- 新 tool：實作 Tool contract 後接入 `tools.ts`。
- 新 plugin/skills：透過 plugin registry、skills 載入管道。
- 新 transport：`cli/transports/*` 策略可替換。

### 耦合點 / 風險點
- `main.tsx` 超大 orchestration 檔，跨越初始化、參數處理、interactive/headless 分歧，屬高認知負載。
- `bootstrap/state.ts` 為全域狀態單例，雖集中管理方便，但長期易形成「隱式耦合中心」。
- 大量 feature flag + dynamic require 使測試矩陣爆炸，錯誤常出現在組合邊界。
- `services/mcp/MCPConnectionManager.tsx` 出現編譯輸出形態與內嵌 source map，對可讀性與維護不利（snapshot 特性）。

### 可能技術債（推測）
- 啟動流程複雜且多分支，回歸測試成本高。
- 設定與 side effects 分散在 init/main/onChange/state，出現時序錯誤風險。

## 7) 閱讀路線（首次接觸建議 10 檔）

1. `src/entrypoints/cli.tsx`：先看全產品入口與 fast-path 分流。
2. `src/main.tsx`：理解主編排與 interactive/headless 分叉。
3. `src/entrypoints/init.ts`：初始化責任邊界（config/env/telemetry/network）。
4. `src/commands.ts`：命令來源與可用性策略。
5. `src/Tool.ts`：Tool 核心抽象與 `ToolUseContext`。
6. `src/tools.ts`：工具池組裝、權限過濾、MCP 合併。
7. `src/QueryEngine.ts`：回合生命週期與跨 turn 狀態。
8. `src/query.ts`：實際 query/tool loop 與 recovery 機制。
9. `src/services/tools/toolOrchestration.ts`：工具併發切分規則。
10. `src/state/onChangeAppState.ts`：狀態變更如何驅動外部副作用。

## 8) 總評

### 架構成熟度（推測）
- 高：具備明確分層（entrypoint/orchestration/engine/services）、可擴充抽象、性能導向設計（prefetch、lazy import、fast-path）。

### 維護性（推測）
- 中上：模組多，但主流程過於集中在 `main.tsx`，需要強工程規範與測試護欄。

### 擴充性（推測）
- 高：command/tool/plugin/mcp 多軌擴充點齊全。

### 測試性（推測）
- 中：抽象層可測，但 feature gate 組合使整體端到端測試成本偏高。

### 二次開發難度（推測）
- 中高：新功能有明確掛載點；但要安全改動核心流程需熟悉大量時序與模式切換。

## 簡化模組關係圖

```text
[entrypoints/cli]
      |
      v
   [main]
   /   |   \
[commands] [tools] [state]
    |        |       |
    |        v       v
    |    [QueryEngine] -> [query loop] -> [tool orchestration]
    |                               |             |
    v                               v             v
[skills/plugins]                 [services/api] [services/mcp/lsp/plugins]
                                      |
                                      v
                              [transports / remote bridge]
```
