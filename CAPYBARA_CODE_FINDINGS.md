# Capybara 相關代碼查詢結果

## 1) Capybara 作為模型代號/別名的線索

- `main.tsx` 明確註解「Ant model aliases (capybara-fast etc.)」，指出 capybara 類別名會透過 `tengu_ant_model_override` 做解析。
- `utils/model/antModels.ts` 顯示 ant-only 模型來源來自 GrowthBook 的 `tengu_ant_model_override` 設定。
- `utils/model/model.ts` 註解用 `capybara-v2-fast` 作為 model codename 遮罩範例。

## 2) Capybara 對提示工程/穩定性的影響

- `constants/prompts.ts` 出現多段「Capybara v8」對策註解（例如避免過度註解、提升結果真實回報等）。
- `utils/messages.ts` 註解指出 capybara 在特定 prompt tail 會較高機率抽樣到 stop sequence，故加入保護邏輯。
- `utils/toolResultStorage.ts` 註解指出空的 tool_result 可能讓 capybara 提早終止回合，因此注入 placeholder 內容。

## 3) Capybara 也作為 Buddy 物種名稱

- `buddy/types.ts` 定義 `capybara` 物種常量，並加入 `SPECIES`。
- `buddy/sprites.ts` 提供 capybara 專屬 ASCII sprite。

## 4) 相關查詢命令

- `rg -n "capybara|CAPYBARA|ant_model_override|model alias|capy" src README.md ARCHITECTURE_PROFILE.md PROJECT_EFFICACY_ANALYSIS.md`

