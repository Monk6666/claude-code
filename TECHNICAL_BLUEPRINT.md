# 專案技術藍圖（Technical Blueprint）

> 目標：從「系統藍圖」層次描述此 repo 的技術骨架、控制流、資料流、擴充結構、非功能性策略與風險治理。

---

## 0. 藍圖摘要

此專案可視為一個 **Agent Runtime 平台**：
- 入口層做命令分流與模式切換（interactive / headless / daemon / bridge）。
- 編排層（main）負責初始化與組裝 capabilities（commands/tools/mcp/plugins/state）。
- 推理執行層（QueryEngine + query loop）負責 LLM 回合控制、工具呼叫與恢復。
- 運行支援層（services / transports / state）負責外部整合、穩定性與可觀測性。

---

## 1. 系統分層藍圖

## 1.1 Layered View

1. **Entry Layer**
   - `src/entrypoints/cli.tsx`
   - 職責：fast-path dispatch + 最小載入策略

2. **Orchestration Layer**
   - `src/main.tsx`, `src/entrypoints/init.ts`
   - 職責：初始化、設定載入、權限模式、工具/命令池組裝

3. **Execution Core Layer**
   - `src/QueryEngine.ts`, `src/query.ts`
   - 職責：對話回合、工具循環、compact/recovery、預算與狀態

4. **Capability Layer**
   - `src/commands.ts`, `src/tools.ts`, `src/plugins/*`, `src/services/mcp/*`
   - 職責：可呼叫能力來源整合與可用性治理

5. **Runtime Infrastructure Layer**
   - `src/state/*`, `src/bootstrap/state.ts`, `src/cli/transports/*`, `src/services/*`
   - 職責：狀態同步、傳輸可靠性、外部 API/協定整合

---

## 2. 啟動拓撲與時序藍圖

## 2.1 啟動拓撲（文字圖）

```text
[process argv]
   -> [entrypoints/cli.tsx]
        |- fast-path (version/daemon/bridge/bg/...)
        '- normal path -> import(main)

[main.tsx]
   -> early prefetch/profile (mdm/keychain)
   -> init() / setup()
   -> assemble commands + tools + agents + state
   -> interactive REPL OR non-interactive print pipeline
```

## 2.2 啟動策略設計重點

- **延遲載入**：大量 dynamic import / feature gate，避免非必要模組啟動成本。
- **平行化**：`setup()` 與 commands/agents 載入平行（特定條件下）。
- **前置 warming**：keychain、MDM、context、model strings 預取以降低首次等待。

---

## 3. 執行核心藍圖（Query Runtime）

## 3.1 回合控制

`QueryEngine.submitMessage()` 管理單會話多回合：
- 初始化回合環境（model/system prompt/context）
- 包裝工具權限判斷與拒絕追蹤
- 驅動 `query()` 生成器並累積訊息/使用量

## 3.2 Query Loop 狀態機

```text
while(true):
  build request context
  stream model output
  detect tool_use blocks
  run tools (serial/concurrent partition)
  append tool_result
  evaluate compact/recovery/budget/termination
```

### 狀態切面
- 訊息狀態（messages）
- 工具上下文（toolUseContext）
- compact/recovery 狀態
- turn counter / budget tracker
- hook/summary pending 狀態

---

## 4. 工具與命令能力藍圖

## 4.1 Command Plane

- `commands.ts` 聚合來源：bundled skills / plugin skills / skill dir / workflow / plugin commands / built-ins
- 透過 memoization + availability/isEnabled 做「快取 + 動態可用性」平衡
- 針對 remote/bridge 有安全 allowlist 策略

## 4.2 Tool Plane

- `tools.ts` 提供 base tool registry 與 feature-gated 能力注入
- `getTools()` 會做 mode-aware + deny-rule-aware 過濾
- `assembleToolPool()` 統一 built-in 與 MCP 工具合併，並維持 prompt cache 穩定性

## 4.3 Tool Execution Plane

- `toolOrchestration.ts` 以 `isConcurrencySafe` 將工具呼叫切成並發批次與串行批次
- `StreamingToolExecutor` 提供串流場景下的 queue + 中斷/錯誤語義（sibling abort / fallback）

---

## 5. 插件/MCP/傳輸藍圖

## 5.1 Plugin 子系統

- `plugins/builtinPlugins.ts`：內建插件 registry
- `PluginInstallationManager`：背景 reconcile marketplace，並透過 AppState 回報進度與 refresh needs

## 5.2 MCP 子系統

- `MCPConnectionManager` + hooks 提供 reconnect/toggle 控制接口
- MCP commands/tools/resources 與 app state 融合，進入模型可見能力池

## 5.3 Remote/Bridge 傳輸

- `HybridTransport` 採用 **WS 讀 + HTTP POST 寫**
- 寫路徑有批次緩衝、序列化、重試與關閉時排空策略，目標是減少併發寫衝突與遺失

---

## 6. 狀態與一致性藍圖

## 6.1 Local Store

- `createStore` 是簡單可預期的狀態容器（get/set/subscribe + onChange hook）

## 6.2 Side Effects 單點匯流

- `onChangeAppState` 負責把 state 變化轉為外部效果：
  - permission mode 外部同步
  - model 設定持久化
  - env re-apply
  - config sticky fields

> 這是「一致性控制匯流點」：集中管理有助降低 scattered side effects。

---

## 7. 非功能性藍圖（NFR）

## 7.1 Performance
- fast-path 啟動分流
- lazy import / feature DCE
- prefetch 與初始化平行化

## 7.2 Reliability
- 工具錯誤隔離（synthetic error / cancel reason）
- transport 重試與 backpressure
- config parse error 分流處理（interactive 與 non-interactive）

## 7.3 Security / Governance
- tool permission context + deny rules
- remote/bridge command allowlist
- 模式切換時 metadata 同步（避免外部狀態漂移）

---

## 8. 主要耦合點與技術債地圖

1. **`main.tsx` 編排責任過大**
   - 優點：入口清晰、跨模組協調集中
   - 風險：認知負載高、改動 blast radius 大

2. **`bootstrap/state.ts` 全域狀態面積大**
   - 優點：跨流程共享方便
   - 風險：長期容易成為隱式耦合中心

3. **feature gate 組合爆炸**
   - 優點：產品實驗彈性高
   - 風險：測試矩陣膨脹、邊界 bug 隱蔽

4. **多路徑啟動時序複雜**
   - fast-path / interactive / headless / bridge 需持續用契約測試守護

---

## 9. 建議的藍圖演進路線

1. **Orchestration 拆分**
   - 將 `main.tsx` 拆成「啟動 pipeline + mode adapters + capability assembler」

2. **State Domain 化**
   - 在 `bootstrap/state.ts` 之上建立 domain facade，降低跨模組直接讀寫

3. **Feature Matrix 測試策略**
   - 建立最小覆蓋矩陣（critical gates + critical modes）做 contract tests

4. **Execution Trace 標準化**
   - 對 query/tool loop 產生統一 trace schema，提升故障定位效率

---

## 10. 藍圖結論

從技術藍圖視角，這不是單純 CLI 工具，而是：
- 一個可擴充的 agent runtime 核心
- 一套把模型能力轉成工程執行流程的控制平面
- 一個可同時支援人機互動與自動化流水線的運行平台

整體成熟度高，但需要持續治理 orchestration 複雜度與 feature matrix 測試成本。
