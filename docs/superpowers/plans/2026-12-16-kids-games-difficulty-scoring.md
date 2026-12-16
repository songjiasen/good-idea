# 三款儿童益智游戏「难度升档与积分惩罚系统」Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 将《动物翻翻乐》、《少了一个魔术盒》、《规律小火车》三款游戏的原最高难度降为新最简单档并各新增两档更高难度，同时落地统一的“连击加分 + 错误即时倒扣分与清连击 + 星级/最高分持久化”积分惩罚体系，同步更新首页卡片描述与全量测试。

**Architecture:** 三款游戏严格保持各自独立的单文件 HTML 架构（零外部脚本/样式/图片 URL），分别在各自内联 `<script id="*-engine">`、`<script id="*-art">` 与 `<script id="app-ui">` 中升级 `GRID_CONFIGS` / `ITEM_CONFIGS` / `TIERS`、扩充内联 SVG 图库（翻翻乐 12 种动物、魔术盒 16 种物品、小火车扩至 6 元素/8 点数/9 种双属性 Token）及加入防盲点刷分的积分惩罚状态机，并在响应式 CSS 中新增多列棋盘与 4/6 备选项网格断点。

**Tech Stack:** 原生 HTML5 / CSS3、Vanilla JS、Web Audio API、Node.js 内置测试框架 (`node:test`, `node:assert/strict`)

**Spec:** [docs/superpowers/specs/2026-12-16-kids-games-difficulty-scoring-design.md](file:///Users/song/Documents/Growth%20Lab/good-idea/docs/superpowers/specs/2026-12-16-kids-games-difficulty-scoring-design.md)

## Global Constraints

- 保持三款子游戏和首页均为单文件 HTML、零外部 URL（除 SVG `xmlns` 外无 `http://` / `https://`）、不引入外链 JS/CSS。
- 维持 `100dvh` 不滚动锁定、`viewport-fit=cover`、`touch-action: manipulation`、`prefers-reduced-motion` 与安全区内边距。
- 错误惩罚统一采用柔和扣分 + 清零连击 + 低星评定，不设扣光生命直接淘汰重来的 Game Over 机制；所有积分与最高分下限保底为 `0`。
- 选择题类（魔术盒、小火车）只要本轮有过失误，过关基础分折减为 `Math.floor(base * 0.3)`（`30%`），确保哪怕只错 1 次单题净得分仍严格 `< 0`。
- `localStorage` 继续使用各游戏既有独立键名（`memory_match_config_v1`、`whats_missing_config_v1`、`pattern_train_config_v1`），新增 `bestScore` 并平滑迁移旧版难度配置。
- `mountBrowserApp` 中任何新 DOM 节点访问（如有）必须做空值守卫，且 `document.addEventListener` 保持 `typeof document.addEventListener === 'function'` 守卫，兼容单测轻量 `document` mock。
- 本计划工作区保持不自动执行 `git commit`，待用户统一验收决定。

## Review Focus

1. **旧版 `localStorage` 配置迁移失败**：用户本地若存有旧的 `'2x3'` / `'3x4'`（翻翻乐）或 `4` / `5`（魔术盒）或缺少 `bestScore`，直接读取会导致初始化抛出异常或出现 `NaN` 积分 → 已将旧配置迁移与缺失字段回退测试分别绑定到 Task 1、Task 2、Task 3。
2. **`memory-match` 单人中途刷高分后弃局或后半段扣分产生虚高 `bestScore` & PK 胜负错判为比对数**：若在单对配对时即持久化 `bestScore` 或 PK 仍按 `pairCounts` 判胜，会导致未完赛假纪录及“对数多但被扣分反超”错判 → 已将中途不改 `bestScore`、仅完赛结算 `isNewRecord` 以及 PK 低对数高积分获胜单测绑定到 Task 1。
3. **`whats-missing` `10` 物品 / `6` 选项与 `memory-match` `4×6` 在竖屏手机与矮横屏下溢出裁剪**：若不针对 `10` 物品、`6` 选项和 `24` 张牌收紧网格列数与卡片高度，会突破 `100dvh` → 已将 CSS 响应式断点断言绑定到 Task 1–3，并在 Task 4 做 `390×844`、`844×390`、`1024×768` 浏览器实机验证。
4. **`pattern-train` 切档白嫖高连击、`🔄` 跳过难题保连击、以及 `DUAL_ATTR` 干扰项缺少单属性陷阱**：若 `changeTier` 不清零 `score`/`streak`、未解跳过不清零 `streak` 或 `DUAL_ATTR` 随机抽干扰项未强制包含同色异形/同形异色项，玩家可跨档刷分或只看颜色蒙题 → 已将防刷分规则与双属性陷阱校验测试绑定到 Task 3。
5. **连续试错后得分下限穿底成负数或净收益仍为正**：若扣分后未做 `Math.max(0, ...)` 或折算比例大于惩罚分，会出现负分显示或盲点仍赚分 → 已将 0 分保底与单次失误净分严格 `< 0` 断言绑定到 Task 2 与 Task 3。

---

### Task 1: 《动物翻翻乐》难度升档、12 种动物图库与积分星级惩罚系统

**Files:**
- Modify: `memory-match/index.html:340-520,648-920,1082-1445,1451-1713,1826-2255`
- Test: `tests/memory-match.test.mjs`

**Interfaces:**
- Consumes: `memory-match/index.html` 既有 `#card-board`、`#grid-pills`、`#mode-pills`、`#solo-banner`、`#pk-scoreboard`、`#win-overlay`、`#modal-help` 挂载结构。
- Produces (`MemoryEngine`):
  - `DEFAULT_GRID_ID = '4x4'`
  - `GRID_CONFIGS`: `'4x4'` (`cols: 4, rows: 4, pairs: 8, cards: 16, basePoints: 20, mismatchPenalty: 5, threeStarMoves: 14, twoStarMoves: 18`), `'4x5'` (`4, 5, 10, 20, 25, 8, 17, 23`), `'4x6'` (`4, 6, 12, 24, 30, 10, 20, 27`)
  - `ANIMAL_IDS`: 12 种（含新增 `'panda'`, `'fox'`, `'lion'`, `'owl'`）
  - `createGameState({ gridId, playerMode, bestScore, rng })` 返回含 `score`, `combo`, `mistakes`, `bestScore`, `isNewRecord`, `starRating`, `pairCounts`, `teamCombos`, `scores`
  - `resolveTurn(state)` 返回 `{ resolved, isMatch, pointsDelta, ... , state }`
  - `safeLoadConfig(storage, key)` / `safeSaveConfig(storage, key, payload)` 返回 `{ gridId, playerMode, soundEnabled, bestScore }`（旧 `'2x3'` / `'3x4'` 迁移为 `'4x4'`）
- Produces (`MemoryArt`): `ANIMALS`（12 种，各自唯一 `bgColor`）与 `renderAnimalSvg(id)`

- [ ] **Step 1: Update and write failing tests in `tests/memory-match.test.mjs`**

更新 [tests/memory-match.test.mjs](file:///Users/song/Documents/Growth%20Lab/good-idea/tests/memory-match.test.mjs) 中的旧网格断言并补充新需求单测（同时在浏览器挂载测试中更新默认网格卡数为 `16` 张及按钮列表 `['4x4', '4x5', '4x6']`）：
1. `test_memory_match_page_is_standalone_single_file_with_relative_home_link`：校验页面包含 `4×4`、`4×5`、`4×6` 按钮，不含旧 `2×3` / `3×4` 按钮。
2. `test_memory_match_supports_tablet_and_ipad_landscape_grid_reflow` 与 `test_memory_match_supports_short_and_mobile_landscape_layout`：校验 iPad 横屏将 `4x5` 重排为 5 列 × 4 行、`4x6` 重排为 6 列 × 4 行；手机矮横屏将 `4x5` 重排为 10 列 × 2 行、`4x6` 重排为 8 列 × 3 行。
3. `test_memory_engine_validates_grids_and_player_modes`：校验 `DEFAULT_GRID_ID === '4x4'`，三档配置值为 `4x4`（8 对，+20/-5）、`4x5`（10 对，+25/-8）、`4x6`（12 对，+30/-10），拒绝 `'2x3'` 与 `'3x4'`。
4. `test_memory_engine_create_deck_produces_exact_pairs_and_shuffles`：校验 `ANIMAL_IDS.length === 12` 及 `pairCount` 为 `8 / 10 / 12` 时的精确配对洗牌。
5. `test_memory_engine_resolve_turn_handles_solo_and_pk_scoring_turns_and_winners`：
   - 验证单人 `4x4`：连对第 1 对 `+20`、第 2 对 `+30`（总 `50`）；翻错一次扣 `5` 分剩 `45` 分且 `combo` 归 `0`、`mistakes === 1`；再连续扣分不低于 `0` 分；步数 `<= 14` 评 `3` 星、`15..18` 评 `2` 星、`>= 19` 评 `1` 星。
   - 验证单人 `bestScore`：中途配对即使当前 `score > bestScore` 也不刷新 `bestScore` 与 `isNewRecord`，直到 `isComplete === true` 才比较结算并刷新 `bestScore`（若随后翻错使最终得分低于原 `bestScore` 则不触发新纪录）。
   - 验证 PK 模式：对数较少但连续配对且少失误的队伍得分高于对数多但频繁翻错扣分的队伍，最终按总积分判胜，同积分判平。
6. `test_memory_engine_safe_storage_handles_corruption_and_valid_persistence`：校验旧配置 `{ gridId: '2x3', playerMode: 'pk', soundEnabled: false }` 读取时自动迁移为 `{ gridId: '4x4', playerMode: 'pk', soundEnabled: false, bestScore: 0 }`，以及 `bestScore` 正常读写与异常值回退。
7. `test_memory_art_renders_12_distinct_animals_and_card_back_svgs`：校验 12 种动物（含 `panda`, `fox`, `lion`, `owl`）拥有各自唯一 `bgColor`、唯一 SVG 与中文名。
8. `test_memory_app_controller_locks_during_timers_cancels_on_restart_and_persists_settings`：校验控制器初始化加载 `bestScore`、中途不覆盖存储的 `bestScore`、仅单人完赛破纪录时持久化新 `bestScore`、PK 完赛不覆盖单人 `bestScore`。

- [ ] **Step 2: Run tests to verify they fail**

Run: `node --test tests/memory-match.test.mjs`
Expected: FAIL on old `2x3`/`3x4` assertions and missing scoring / 12-animal behavior.

- [ ] **Step 3: Implement difficulty upgrade, 4 new SVG animals, scoring & responsive layout in `memory-match/index.html`**

1. **HTML**：
   - 将 `#grid-pills` 三个按钮更新为 `data-grid="4x4"` (`4×4`)、`data-grid="4x5"` (`4×5`)、`data-grid="4x6"` (`4×6`)，默认选中 `4x4`。
   - 更新 `#solo-pairs-chip` / `#hud-message` 初始文案及 `#modal-help` 说明文案（写明 `4×4` / `4×5` / `4×6`、连对加分、翻错扣分清连击及单人星级/PK 比分规则）。
2. **CSS**：
   - 新增 `.board-grid[data-grid="4x5"]` 与 `[data-grid="4x6"]` 竖屏默认规则（紧缩 `gap: 6px`/`5px`、圆角 `12px`/`11px`、`.card-label` `clamp(9.5px, 2.4vw, 12px)` / `clamp(9px, 2.2vw, 11.5px)`）。
   - 新增 `.solo-banner` 最高分/连击提示徽章样式（若放在 `#solo-pairs-chip` 或新增紧凑徽章 `span.solo-score-chip`，保持高度 `42px` 与溢出省略不挤压）。
   - 在 `@media (orientation: landscape) and (max-height: 539px)` 与 `min-width: 560px` 中添加 `4x5`（10 列 × 2 行）与 `4x6`（8 列 × 3 行）布局；在 iPad 横屏 `@media (orientation: landscape) and (min-width: 768px) and (min-height: 540px)` 中将 `4x5` 重排为 5 列 × 4 行、`4x6` 重排为 6 列 × 4 行。
3. **JS (`MemoryEngine`, `MemoryArt`, `MemoryApp`)**：
   - `MemoryEngine`：实现新 `GRID_CONFIGS`、12 种 `ANIMAL_IDS`、积分与惩罚状态机、完赛星级评定、`bestScore` 仅在单人完赛结算更新、`safeLoadConfig` 旧档迁移。
   - `MemoryArt`：实现 `panda`、`fox`、`lion`、`owl` 四种卡通动物路径与唯一样式，保持与原有 8 种画风统一。
   - `MemoryApp`：传递 `pointsDelta` 到 `lastEvent`，在 `mountBrowserApp` 渲染分数、连击提示、PK 分数与对数、动态结算星级与 `🎉 新纪录！`，确保仅使用已有 DOM ID 或对可选节点判空以兼容现有单测 mock。

- [ ] **Step 4: Run tests to verify Task 1 passes**

Run: `node --test tests/memory-match.test.mjs`
Expected: PASS (all tests in `tests/memory-match.test.mjs` pass)

---

### Task 2: 《少了一个魔术盒》难度升档、16 种物品图库与 3–6 选 1 积分惩罚系统

**Files:**
- Modify: `whats-missing/index.html:148-360,510-960,976-1475,1590-2068`
- Test: `tests/whats-missing.test.mjs`

**Interfaces:**
- Consumes: `whats-missing/index.html` 既有 `#items-stage`、`#tray-area`、`#difficulty-pills`、`#status-round`、`#status-best`、`#modal-help`。
- Produces (`MissingEngine`):
  - `VALID_ITEM_COUNTS = [6, 8, 10]`, `DEFAULT_ITEM_COUNT = 6`
  - `DIFFICULTY_CONFIGS`: `6` (`itemCount: 6, label: '6个 · 简单', memorizeSec: 5, choiceCount: 3, basePoints: 30, wrongPenalty: 15`), `8` (`8, '8个 · 进阶', 4, 4, 50, 20`), `10` (`10, '10个 · 挑战', 4, 6, 80, 25`)
  - `ITEM_IDS`: 16 种（新增 `'star'`, `'robot'`, `'crown'`, `'train'`, `'butterfly'`, `'clock'`）
  - `createRound({ itemCount, roundNumber, streak, bestStreak, roundsSolved, score, bestScore }, rng)` 生成对应 `choiceCount`（3/4/6 个）不重复选项且干扰项均不在 `shownItems` 中，并含 `score`, `bestScore`, `memorizeSec`, `lastRoundDelta`, `lastRoundStars`
  - `submitGuess(state, itemId)`：猜错立即 `score = Math.max(0, score - wrongPenalty)`、`streak = 0`、`hadMistakeThisRound = true`、`lastRoundDelta = -wrongPenalty`；猜对若 `hadMistakeThisRound` 则加 `Math.floor(basePoints * 0.3)`（`9 / 15 / 24`）并按 `wrongGuesses.length === 1 ? 2 : 1` 评星；无失误则 `streak += 1`、加 `basePoints + Math.min(streak - 1, 5) * 10` 并评 `3` 星；更新 `bestStreak` 与 `bestScore`
  - `setItemCount(state, nextCount, rng)` 重置 `score = 0`, `streak = 0`, `roundNumber = 1`, `roundsSolved = 0`，保留 `bestStreak`, `bestScore`
  - `safeLoadConfig` / `safeSaveConfig` 返回 `{ itemCount, soundEnabled, bestStreak, bestScore }`（旧 `4` / `5` 自动迁移为 `6`）
- Produces (`MissingArt`): `ITEMS` (16 种), `DIFFICULTY_OPTIONS` (`6个 · 简单`, `8个 · 进阶`, `10个 · 挑战`)

- [ ] **Step 1: Update and write failing tests in `tests/whats-missing.test.mjs`**

更新 [tests/whats-missing.test.mjs](file:///Users/song/Documents/Growth%20Lab/good-idea/whats-missing/index.html) 对应单测：
1. `test_whats_missing_page_is_standalone_single_file_with_required_ui_shell`：校验 `6个 · 简单`、`8个 · 进阶`、`10个 · 挑战` 按钮及新响应式 CSS（`data-choice-count="4"`、`data-choice-count="6"` 与 `data-count="7"`..`"10"`）。
2. `test_missing_engine_validates_item_counts_6_8_10`：校验 `VALID_ITEM_COUNTS` 为 `[6, 8, 10]`、`DEFAULT_ITEM_COUNT === 6`，拒绝 `4`、`5`、`7`、`9`。
3. `test_missing_engine_create_round_guarantees_valid_subsets_and_distractors`：校验 `6` 物品生成 `3` 选项、`8` 物品生成 `4` 选项、`10` 物品生成 `6` 选项，且每档的干扰项均严格不在 `shownItems` 中、全量无重复。
4. `test_missing_engine_phase_transitions_and_guess_scoring`：
   - 验证 `6 / 8 / 10` 三档下：**哪怕只猜错 1 次后猜对，单题净得分均严格 `< 0`**（分别为 `-15 + 9 = -6`、`-20 + 15 = -5`、`-25 + 24 = -1`），在 `score` 为 `0` 时扣分不穿底为负数；
   - 验证首次猜对的连对奖励公式（`base + 10 * min(streak - 1, 5)`）与 `3 / 2 / 1` 星评级；
   - 验证 `setItemCount` 重置 `score = 0` 与 `streak = 0` 且保留 `bestStreak` 与 `bestScore`。
5. `test_missing_engine_safe_storage_handles_corruption_and_valid_persistence`：校验旧配置 `{ itemCount: 4, soundEnabled: false, bestStreak: 3 }` 自动迁移为 `{ itemCount: 6, soundEnabled: false, bestStreak: 3, bestScore: 0 }`，以及 `bestScore` 持久化。
6. `test_missing_art_renders_all_16_distinct_inline_svgs_and_cards`：校验 16 种物品唯一 SVG 与中文名。
7. `test_missing_app_controller_countdown_curtain_guess_and_reveal_flow`：校验 `6` 物品倒计时 `5` 秒、`8`/`10` 物品倒计时 `4` 秒；打开说明暂停后恢复保留剩余秒数；猜错扣分更新并刷新 `bestScore` 持久化。

- [ ] **Step 2: Run tests to verify they fail**

Run: `node --test tests/whats-missing.test.mjs`
Expected: FAIL on old `[4, 5, 6]` counts, 10 items, and missing scoring assertions.

- [ ] **Step 3: Implement difficulty upgrade, 6 new SVG items, scoring & responsive layout in `whats-missing/index.html`**

1. **HTML**：
   - 更新 `#difficulty-pills` 为 `data-count="6"` (`6个 · 简单`)、`8` (`8个 · 进阶`)、`10` (`10个 · 挑战`)。
   - 更新 `#modal-help` 说明文案（写明 `6 / 8 / 10` 个物品与 `5 / 4 / 4` 秒记忆、`3 / 4 / 6` 选 1、猜错立即扣分断连对与 30% 低分结算规则）。
2. **CSS**：
   - 为 `.items-stage[data-count="7"]`..`[data-count="10"]` 新增手机竖屏（4 列 × 2~3 行，卡片高度 `clamp(66px, 11.2dvh, 92px)`）、手机矮横屏（5 列 × 2 行）与 iPad 横屏（5 列 × 2 行）规则。
   - 为 `.choice-grid[data-choice-count="3" | "4" | "6"]` 添加列数与紧凑卡片尺寸规则（`4` 为 4 列 1 行；`6` 在手机竖屏为 3 列 × 2 行、`min-height: 66px`，在 iPad 横屏与矮横屏下按空间自动切换 6 列 × 1 行或 3×2）。
   - 新增错误扣分提示条/徽章样式（`.tray-prompt.is-penalty` 警示色及 reveal 星级显示）。
3. **JS (`MissingEngine`, `MissingArt`, `MissingApp`)**：
   - `MissingEngine`：更新配置表、16 个 `ITEM_IDS`、加分/扣分/星级/迁移逻辑。
   - `MissingArt`：新增 `star`, `robot`, `crown`, `train`, `butterfly`, `clock` 6 组矢量插画及 `DIFFICULTY_OPTIONS`。
   - `MissingApp`：根据当前 `game.itemCount` 决定每次 `beginMemorizePhase()` 的 `memorizeTotalSec`（5 或 4）；`handleRestart` 与 `changeItemCount` 重置局内 `score = 0` 保留 `bestScore`；`renderDom` 渲染积分、扣分反馈、星级及最高分。

- [ ] **Step 4: Run tests to verify Task 2 passes**

Run: `node --test tests/whats-missing.test.mjs`
Expected: PASS (all tests in `tests/whats-missing.test.mjs` pass)

---

### Task 3: 《规律小火车》难度升档、双属性复合规律与 3–6 选 1 积分惩罚系统

**Files:**
- Modify: `pattern-train/index.html:390-690,890-1440,1525-1856`
- Test: `tests/pattern-train.test.mjs`

**Interfaces:**
- Consumes: `pattern-train/index.html` 既有 `#train-consist`、`#choice-grid`、`#tier-bar`、`#status-pill`、`#prompt-pill`、`#theme-chip`、`#modal-help`。
- Produces (`TrainEngine`):
  - `TIER_CONFIGS`: `easy` (`label: 'ABC 基础', choiceCount: 3, basePoints: 20, wrongPenalty: 10`), `medium` (`'四元进阶', 4, 35, 15`), `hard` (`'推理挑战', 6, 50, 20`)
  - `THEMES`: `shapes` (6 tokens), `fruits` (6 tokens), `animals` (6 tokens), `dots` (8 tokens: `dot-1..dot-8`), `dual` (9 tokens: `{red,blue,yellow} × {circle,star,tri}`)
  - `PATTERN_TYPES`:
    - `easy`: `'ABC'`, `'COUNT_1234'`, `'AABB'`
    - `medium`: `'ABCD'`, `'AABBCC'`, `'MIRROR_ABCBA'`, `'MIRROR_ABCCBA'`, `'COUNT_DOWN'`
    - `hard`: `'STEP_2'`, `'GROW_123'`, `'DUAL_ATTR'`
  - `generatePuzzle(tier, rng, options)` 返回含 `choiceCount`, `choices` (长度 3/4/6 无重复；`DUAL_ATTR` 干扰项必含同色异形及同形异色干扰项), `answerId`, `sequence`, `missingIndex`
  - `createGameState({ tier, stars, score, bestScore, streak, trainsSolved, perfectCount }, rng)`
  - `pickChoice(state, tokenId)`：选错 `score = Math.max(0, score - wrongPenalty)`、`streak = 0`、`lastDelta = -wrongPenalty`；答对若无失误 `streak += 1`、加 `basePoints + Math.min(streak - 1, 5) * 10` 并 `stars += 1`、`perfectCount += 1`；若有失误则加 `Math.floor(basePoints * 0.3)`（`6 / 10 / 15`）、`stars` 不变、`streak = 0`；破纪录刷新 `bestScore`
  - `advanceToNextTrain(state, rng)`：若调用前 `state.status === 'playing'`（未解题跳过）则 `streak = 0`；若 `state.status === 'solved'` 则保留 `streak`
  - `changeTier(state, nextTier, rng)`：重置 `score = 0` 与 `streak = 0`，保留 `stars` 与 `bestScore`
  - `safeLoadConfig` / `safeSaveConfig` 返回 `{ tier, soundEnabled, stars, bestScore }`
- Produces (`TrainArt`): 全部新增 Token 的 `TOKEN_META`、`TOKEN_DRAWINGS`（共 `6+6+6+8+9 = 35` 个清晰唯一 SVG）与新 `TIER_META`

- [ ] **Step 1: Update and write failing tests in `tests/pattern-train.test.mjs`**

更新 [tests/pattern-train.test.mjs](file:///Users/song/Documents/Growth%20Lab/good-idea/tests/pattern-train.test.mjs) 中的旧难度断言并新增核心验证：
1. `test_pattern_train_page_is_standalone_single_file_with_required_ui_shell`：校验新难度标签 `ABC 基础`、`四元进阶`、`推理挑战` 及 `data-choice-count` 布局样式。
2. `test_train_engine_validates_tiers_and_generates_unambiguous_puzzles_for_all_tiers`：
   - 验证 `easy` 仅生成 `ABC / COUNT_1234 / AABB` 且 `choices.length === 3`；
   - 验证 `medium` 覆盖 `ABCD / AABBCC / MIRROR_ABCBA / MIRROR_ABCCBA / COUNT_DOWN`，`choices.length === 4`，且每道题的 `sequence` 和 `missingIndex` 均满足严格逻辑唯一性（如 `ABCD` 缺失位 `>= 4`、`AABBCC` 缺失位在 `1/3/5`、回文与倒数校验通过）；
   - 验证 `hard` 覆盖 `STEP_2 / GROW_123 / DUAL_ATTR`，`choices.length === 6`，`STEP_2` 等差序列合法（步长 `+2` 或 `-2`）、`GROW_123` 满足 `[A,B,B,C,C,C]` 且缺失位在 `1/3/5`、`DUAL_ATTR` 满足颜色周期 3 × 形状周期 2 且 6 个备选项中同时存在**至少 1 个同色不同形**和**至少 1 个同形不同色**干扰项。
3. `test_train_engine_pick_choice_handles_scoring_penalties_skip_and_tier_reset`：
   - 验证各档选错后即便答对：**净得分严格 `< 0`**（`easy`: `-10+6=-4`, `medium`: `-15+10=-5`, `hard`: `-20+15=-5`），`score` 保底 `>= 0`，且 **`stars` 不增加、`streak` 清零**；
   - 验证首次答对累计 `streak` 与连击加分（最高 `+50`）并 `+1 ⭐`、刷新 `bestScore`；
   - 验证 `advanceToNextTrain`：当 `status === 'playing'` 时跳过会清零 `streak`，当 `status === 'solved'` 时进入下一列保留 `streak`；
   - 验证 `changeTier` 重置 `score = 0` 和 `streak = 0` 且保留 `stars` 和 `bestScore`。
4. `test_train_engine_safe_storage_handles_missing_corrupt_and_valid_payloads`：校验旧配置无 `bestScore` 时平滑补 `0` 及完整持久化读写。
5. `test_train_art_renders_distinct_crisp_svgs_for_locomotive_missing_slot_and_all_tokens`：校验全部 35 个 Token（`shapes` 6、`fruits` 6、`animals` 6、`dots` 8、`dual` 9）均有唯一 SVG 与合法元数据。
6. `test_train_app_controller_handles_depart_timer_double_tap_lock_tier_switch_and_storage`：校验错误扣分警示反馈、`bestScore` 持久化、切档重置分/连击及未解跳过清连击。

- [ ] **Step 2: Run tests to verify they fail**

Run: `node --test tests/pattern-train.test.mjs`
Expected: FAIL on new patterns, 35 tokens, and penalty/scoring behavior.

- [ ] **Step 3: Implement difficulty upgrade, expanded themes/dual-attr art, scoring & responsive layout in `pattern-train/index.html`**

1. **HTML**：
   - 更新 `#tier-bar` 按钮文案为 `ABC 基础`、`四元进阶`、`推理挑战`。
   - 更新 `#modal-help` 说明文案（写明三档新规律、双属性推理、选错扣分清连击且不发星星、首次答对累计连击与星星）。
2. **CSS**：
   - 补充 `.prompt-pill.is-penalty` 警示态（红粉底边框，提示扣分）。
   - 为 `.choice-grid[data-choice-count="4"]` 与 `[data-choice-count="6"]` 新增样式（`4` 为 4 列；`6` 在手机竖屏为 3 列 × 2 行、`min-height: 62px`，车厢 SVG `width: min(74px, 21vw)`；在 iPad 横屏与矮横屏下适配 `6` 列或紧凑布局防溢出）；新增 `@media (max-width: 420px)` 收紧顶栏按钮与 `#status-pill` 间距字号（`34px` 按钮、`12px` 字号及 `text-overflow: ellipsis`），容纳 `第 X 列 · Y 分 · ⭐ Z` 不截断。
3. **JS (`TrainEngine`, `TrainArt`, `TrainApp`)**：
   - `TrainEngine`：扩充主题池与 `dual` 主题，实现全部新规律生成器与双属性陷阱干扰项生成，实现连击/扣分/30% 折减/防刷分重置及存储迁移。
   - `TrainArt`：绘制新增形状（`purple-diamond`, `orange-hex`）、水果（`orange`, `strawberry`）、动物（`bunny`, `panda`）、点数（`dot-5..8`）与双属性 9 组合图形（`dual-*`）。
   - `TrainApp`：渲染顶栏积分、星星、连击/最高分标签、错题扣分即时提示，设置 `#choice-grid` 的 `data-choice-count`。

- [ ] **Step 4: Run tests to verify Task 3 passes**

Run: `node --test tests/pattern-train.test.mjs`
Expected: PASS (all tests in `tests/pattern-train.test.mjs` pass)

---

### Task 4: 首页卡片文案同步、全量测试与多视口浏览器验证

**Files:**
- Modify: `index.html:522-625`
- Modify: `tests/portal.test.mjs`

**Interfaces:**
- Consumes: Task 1–3 完成的 `memory-match/index.html`、`whats-missing/index.html`、`pattern-train/index.html`。
- Produces: 同步后的 `index.html` 卡片简介与 `tests/portal.test.mjs` 回归守卫。

- [ ] **Step 1: Update `tests/portal.test.mjs` to assert updated card descriptions**

在 [tests/portal.test.mjs](file:///Users/song/Documents/Growth%20Lab/good-idea/tests/portal.test.mjs) 的 `test_portal_registers_kids_games_and_updates_count_and_readme`（或新增测试）中校验首页不再显示过时的 `2×3 到 4×4`，并体现新的难度/积分玩法描述。

- [ ] **Step 2: Run test to verify it fails**

Run: `node --test tests/portal.test.mjs`
Expected: FAIL on outdated portal card text.

- [ ] **Step 3: Update the 3 game card descriptions in `index.html`**

更新 [index.html](file:///Users/song/Documents/Growth%20Lab/good-idea/index.html) 中《动物翻翻乐》、《少了一个魔术盒》、《规律小火车》的 `.card-desc` 简介，与三档新难度和积分扣分机制一致。

- [ ] **Step 4: Run full repository test suite**

Run: `node --test tests/portal.test.mjs tests/dice.test.mjs tests/memory-match.test.mjs tests/whats-missing.test.mjs tests/pattern-train.test.mjs tests/listen-qa.test.mjs`
Expected: ALL PASS (0 failures across all 6 active tools and portal)

- [ ] **Step 5: Browser multi-viewport & interactive verification**

启动本地静态服务器，用浏览器在以下视口验证三款游戏的最高难度、扣分惩罚、跨端排版与零控制台报错：
1. **手机竖屏 (`390×844`)**：
   - `memory-match`: 切到 `4×6`，翻错 1 次确认扣分且连击清零，配对确认加分；
   - `whats-missing`: 切到 `10个 · 挑战`，等待/跳过记忆，点错 1 次确认扣 `-25` 分、点对后结算 `+24` 且不溢屏；
   - `pattern-train`: 切到 `推理挑战`，确认 6 备选项整齐 3×2 排列、选错扣 `-20` 分且选对不涨星星。
2. **手机矮横屏 (`844×390`) & iPad 横屏 (`1024×768`)**：
   - 核对三款游戏最高难度（`4×6` 8×3/6×4 重排、10 物品 6 选 1、小火车 6 选 1）均在 `100dvh` 内无裁剪溢出，说明弹窗可正常打开关闭。
