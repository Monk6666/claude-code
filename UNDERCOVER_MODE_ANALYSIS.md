# Undercover Mode 分析

## 1) Undercover mode 是什麼

Undercover mode 是一個「防洩漏保護模式」，用來避免在公開/開源倉庫中把內部模型代號、內部專案資訊、AI attribution 等寫進 commit/PR 文案。

核心目的：**防止內部資訊外洩**（尤其 model codename 與內部 repo/Slack 文本）。

---

## 2) 啟用規則

- 強制開啟：`CLAUDE_CODE_UNDERCOVER=1`
- 自動模式（預設）：只要 repo 沒被確認為 internal allowlist，就維持 undercover ON。
- 沒有 force-off：設計上是 fail-safe（不確定時寧可開著）。

`setup.ts` 會在啟動時預熱 repo classification cache，供 auto-undercover 判定。

---

## 3) 核心實作點

- `utils/undercover.ts`
  - `isUndercover()`：決定是否啟用
  - `getUndercoverInstructions()`：注入「不要洩漏內部資訊」的強約束提示
  - `shouldShowUndercoverAutoNotice()`：一次性自動模式說明對話框

- `utils/commitAttribution.ts`
  - 內建 internal repo allowlist，用於 repo classification（internal / external / none）
  - 註解特別強調：即使在 anthropics org，也可能有公開 repo，不能一概關掉 undercover

---

## 4) 對 commit/PR 流程的影響

### `/commit`
- 若 undercover 啟用，會在 prompt 前綴加上 undercover 指令（禁止內部代號與 attribution）。

### `/commit-push-pr`
- 同樣注入 undercover 指令。
- 並移除 reviewer/changelog/slack 推送等內部流程元素（在該路徑下置空）。

=> Undercover 並非只顯示警語，而是實際改寫 commit/PR 生成行為。

---

## 5) 對 Bash/系統提示的影響

- `tools/BashTool/prompt.ts`：即使使用者關掉 git 指引，也保留 undercover 段落（defense in depth）。
- `constants/prompts.ts`：引入 `isUndercover`，表示系統提示組裝路徑可感知此模式。

---

## 6) 對 attribution 與 UI 的影響

- `utils/attribution.ts`：undercover 時 commit/pr attribution 直接清空。
- UI 會顯示 `undercover` 標籤；REPL 也有 one-time `undercover-callout` 對話框。
- config 有 `hasSeenUndercoverAutoNotice` 記錄是否看過提示。

---

## 7) 架構判讀

Undercover mode 的本質是跨層安全控制：
1. 啟動期判定（repo classification cache）
2. 提示詞層硬約束（undercover instructions）
3. 產物層去識別化（attribution strip）
4. UI 層可見提示（footer + callout）

這是一個偏「安全策略模式」的實作，而不是單點功能。
