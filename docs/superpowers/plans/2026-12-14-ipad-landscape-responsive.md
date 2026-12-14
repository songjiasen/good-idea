# iPad 横屏自适应 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 为合集首页及 6 个已上线单页工具实现 iPad 横屏响应式适配（并兼顾 iPad 竖屏与 Safari 分屏），同时保持原有纵向操作分区、手机竖屏体验与所有游戏引擎逻辑不变。

**Architecture:** 在 7 个独立单文件 HTML（[index.html](file:///Users/song/Documents/Growth%20Lab/good-idea/index.html) 与 6 个子工具）中按移动优先顺序追加平板竖屏/分屏过渡断点与 iPad 横屏断点，按各工具内容形态放宽壳层 `max-width` 并解除内部卡牌、骰子、动物网格、物品卡、火车车厢与绘本元素上限；对 `pattern-train` 拆分防拉伸天空/铁轨 SVG。所有任务不改动任何 JS 引擎状态机与 `localStorage` 键名，并通过扩展既有 `node --test` 单测与多分辨率浏览器截图完成验证。

**Tech Stack:** 原生 HTML5 / CSS3 (`@media`, CSS Grid, Flexbox, `dvh`, `clamp()`, `min()`)、内联 SVG、Node.js 内置测试框架 (`node:test`, `node:assert/strict`)

**Spec:** [docs/superpowers/specs/2026-12-14-ipad-landscape-responsive-design.md](file:///Users/song/Documents/Growth%20Lab/good-idea/docs/superpowers/specs/2026-12-14-ipad-landscape-responsive-design.md)

## Global Constraints

- 严格保留既有「顶栏 → 中间主舞台 → 底部控制 / 选项 / 记录区」操作分区顺序，不引入侧边栏或左右分栏。
- 所有页面保持纯静态单文件 HTML、零外部 URL（`http://` / `https://` 仅允许 SVG `xmlns`）、不引入外链 JS/CSS。
- 所有页面继续保留 `viewport-fit=cover`、`100dvh` 视口约束、`touch-action: manipulation` 与 `prefers-reduced-motion` 支持。
- 不修改尚未在首页启用的 `orbit-sling/index.html`，不修改任何游戏核心引擎逻辑、DOM `id`、或 `localStorage` 键名。
- 统一断点分层：默认手机竖屏规则 → 平板竖屏/分屏半窗 `@media (min-width: 600px) and (min-height: 620px)` → iPad 横屏主断点 `@media (orientation: landscape) and (min-width: 768px) and (min-height: 540px)`（首页为 `min-width: 900px`）。
- 工作区当前存在用户尚未提交的新增游戏目录与修改（`README.md`、`index.html`、`tests/portal.test.mjs` 等），本计划各任务**暂不执行 `git commit`**，避免混入或切分用户既有未提交改动。

## Review Focus

1. **Safari 多栏工具栏压缩可视高度（620–665px）**：`pattern-train` 与 `listen-qa` 原有 `@media (max-height: 660px/670px)` 若排在新增断点之后，会在 iPad 横屏开启书签栏时反压字号与按钮 → 已将排序断言 `indexOf(ipadMedia) > indexOf(shortHeightMedia)` 绑定到 Task 6 与 Task 7 的测试中。
2. **大屏手机横屏（如 `932×430` / `844×390`）误触发平板大号规则导致纵向溢出**：若横屏断点缺失 `and (min-height: 540px)`，手机横屏将撑爆 `100dvh` → 已将 `min-height: 540px` 约束断言绑定到 Task 1–7 每一页的测试中。
3. **`whats-missing` 在 5 项/6 项猜谜态下的高度溢出**：`1024×660` 视口下两行 3 列物品不能撑破舞台 → 已将 `data-count="3"/"4"` 单行横排及 `data-count="5"/"6"` 限高（`clamp(102px, 18dvh, 176px)`）断言绑定到 Task 5 的测试中。
4. **`memory-match` JS 运行时通过内联 `style.setProperty('--cols', ...)` 控制列数**：若 iPad 横屏未在 `.board-grid[data-grid="3x4"]` 上显式覆盖 `grid-template-columns` / `grid-template-rows`，`3×4` 仍会保持 3 列 4 行 → 已将显式 `repeat(4, ...)` / `repeat(3, ...)` 规则断言绑定到 Task 4 的测试中。
5. **`pattern-train` 宽屏下太阳/云朵与枕木 SVG 被拉伸变形**：`preserveAspectRatio="none"` 在 `960px` 宽舞台会把太阳压成椭圆 → 已将 `.scenery-sky`（`xMidYMin meet` / `xMaxYMin meet`）与 `.track-bed svg`（`viewBox="0 0 960 52"` + `xMidYMid slice`）断言绑定到 Task 6 的测试中。

---

### Task 1: 合集首页（`index.html`）iPad 横屏 3 列与宽屏适配

**Files:**
- Modify: `index.html:288-296` (在 `</style>` 前追加宽屏响应式样式)
- Test: `tests/portal.test.mjs:113` (文末追加首页响应式结构测试)

**Interfaces:**
- Consumes: `index.html` 既有 `.page-shell`、`.projects-grid`、`.placeholder-card` 类名与 6 张活跃工具卡片结构。
- Produces: 保持 `640px` 2 列、`1080px–1120px` 3 列布局与横跨底部的 `.placeholder-card` 样式；零外部资源与相对路径链接不变。

- [ ] **Step 1: Write the failing test**

在 `tests/portal.test.mjs` 末尾追加测试 `test_portal_supports_ipad_landscape_three_column_layout`：

```js
test('test_portal_supports_ipad_landscape_three_column_layout', () => {
  const html = fs.readFileSync(PORTAL_INDEX, 'utf8');
  const styleMatch = html.match(/<style>([\s\S]*?)<\/style>/);
  assert.ok(styleMatch, 'index.html must contain inline style block');
  const css = styleMatch[1];

  const ipadMedia = '@media (orientation: landscape) and (min-width: 900px) and (min-height: 540px)';
  assert.ok(css.includes(ipadMedia), 'portal must define iPad landscape breakpoint with min-height: 540px guard');
  const afterBreakpoint = css.slice(css.indexOf(ipadMedia));
  assert.match(afterBreakpoint, /max-width:\s*1120px/, 'portal must widen .page-shell to 1120px on iPad landscape');
  assert.match(afterBreakpoint, /repeat\(3,\s*minmax\(0,\s*1fr\)\)/, 'portal must switch .projects-grid to 3 columns');
  assert.match(afterBreakpoint, /\.placeholder-card[\s\S]*?grid-column:\s*1\s*\/\s*-1/, 'placeholder card must span full row');
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `node --test tests/portal.test.mjs`
Expected: FAIL on `test_portal_supports_ipad_landscape_three_column_layout` (`portal must define iPad landscape breakpoint...`)

- [ ] **Step 3: Implement iPad landscape styles in `index.html`**

在 `index.html` 第 295 行 `</style>` 前追加 `@media (orientation: landscape) and (min-width: 900px) and (min-height: 540px), (min-width: 1080px)`（注意保持规则块首行为 `@media (orientation: landscape) and (min-width: 900px) and (min-height: 540px)` 以便覆盖所有 iPad 横屏与桌面宽屏）：
- `.page-shell`: `max-width: 1120px; gap: 20px; padding: max(26px, calc(env(safe-area-inset-top) + 18px)) 28px max(28px, calc(env(safe-area-inset-bottom) + 20px));`
- `.projects-grid`: `grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 18px;`
- `.placeholder-card`: `grid-column: 1 / -1; flex-direction: row; flex-wrap: wrap; align-items: center; gap: 10px 18px; padding: 16px 22px;`（同时设 `.placeholder-desc { flex: 1 1 280px; }` 让标题、说明与目录标签横排协调）

- [ ] **Step 4: Run test to verify it passes**

Run: `node --test tests/portal.test.mjs`
Expected: PASS (all tests in `tests/portal.test.mjs` pass)

---

### Task 2: 《兔子陷阱》抽牌器（`funny-bunny/index.html`）平板与 iPad 横屏适配

**Files:**
- Modify: `funny-bunny/index.html:505-513` (在 `</style>` 前追加断点样式)
- Test: `tests/portal.test.mjs` (在末尾追加 `funny-bunny` 响应式校验测试)

**Interfaces:**
- Consumes: `funny-bunny/index.html` 既有 `.app-shell`、`.card-button`、`.card-frame`、`.card-title-badge`、`.card-sub-text`、`.tap-hint`、`.history-bar`、`.modal-panel` 类名与 `FunnyBunnyDeck` 引擎。
- Produces: 平板竖屏/分屏 `max-width: 580px`、iPad 横屏 `max-width: 680px` 与 `520px` 卡牌宽度上限，原有嵌入式 base64 卡图与引擎不变。

- [ ] **Step 1: Write the failing test**

在 `tests/portal.test.mjs` 末尾追加测试 `test_funny_bunny_supports_tablet_and_ipad_landscape_layout`：

```js
test('test_funny_bunny_supports_tablet_and_ipad_landscape_layout', () => {
  const html = fs.readFileSync(BUNNY_INDEX, 'utf8');
  const styleMatch = html.match(/<style>([\s\S]*?)<\/style>/);
  assert.ok(styleMatch, 'funny-bunny/index.html must contain inline style block');
  const css = styleMatch[1];

  const splitMedia = '@media (min-width: 600px) and (min-height: 620px)';
  const ipadMedia = '@media (orientation: landscape) and (min-width: 768px) and (min-height: 540px)';
  assert.ok(css.includes(splitMedia), 'funny-bunny must include tablet portrait/split breakpoint');
  assert.ok(css.includes(ipadMedia), 'funny-bunny must include iPad landscape breakpoint with min-height: 540px');
  assert.ok(css.indexOf(ipadMedia) > css.indexOf(splitMedia), 'iPad landscape rules must cascade after tablet split rules');

  const afterSplit = css.slice(css.indexOf(splitMedia), css.indexOf(ipadMedia));
  assert.match(afterSplit, /max-width:\s*580px/, 'tablet portrait/split must widen .app-shell to 580px');

  const afterIpad = css.slice(css.indexOf(ipadMedia));
  assert.match(afterIpad, /max-width:\s*680px/, 'iPad landscape must widen .app-shell to 680px');
  assert.match(afterIpad, /520px/, 'iPad landscape must raise .card-button cap to 520px');
  assert.match(afterIpad, /\.modal-panel[\s\S]*?max-width:\s*420px/, 'iPad landscape must widen .modal-panel to 420px');
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `node --test tests/portal.test.mjs`
Expected: FAIL on `test_funny_bunny_supports_tablet_and_ipad_landscape_layout`

- [ ] **Step 3: Implement tablet & iPad landscape styles in `funny-bunny/index.html`**

在 `funny-bunny/index.html` 第 512 行 `</style>` 前依次追加两个断点块：
1. `@media (min-width: 600px) and (min-height: 620px)`:
   - `.app-shell { max-width: 580px; }`
   - `.card-button { width: min(82vw, 450px, calc((100dvh - 220px - env(safe-area-inset-top) - env(safe-area-inset-bottom)) * 260 / 320 + 20px)); }`
2. `@media (orientation: landscape) and (min-width: 768px) and (min-height: 540px)`:
   - `.app-shell { max-width: 680px; padding: max(18px, env(safe-area-inset-top)) 24px max(18px, env(safe-area-inset-bottom)); gap: 12px; }`
   - `.card-button { width: min(76vw, 520px, calc((100dvh - 236px - env(safe-area-inset-top) - env(safe-area-inset-bottom)) * 260 / 320 + 20px)); }`
   - `.card-frame { border-radius: 30px; padding: 14px; }`
   - `.card-title-badge { font-size: 17px; padding: 5px 14px; }`
   - `.card-sub-text { font-size: 15px; }`
   - `.tap-hint { font-size: 14px; padding: 6px 16px; }`
   - `.history-bar { padding: 10px 14px; }`
   - `.modal-panel { max-width: 420px; }`

- [ ] **Step 4: Run test to verify it passes**

Run: `node --test tests/portal.test.mjs`
Expected: PASS

---

### Task 3: 《经典掷骰子》（`dice/index.html`）平板与 iPad 横屏适配

**Files:**
- Modify: `dice/index.html:627-636` (在 `</style>` 前追加断点样式)
- Test: `tests/dice.test.mjs:59` (在页面检查区域追加响应式布局测试)

**Interfaces:**
- Consumes: `dice/index.html` 既有 `.app-shell`、`.dice-tray-btn`、`.dice-arena[data-count="1".."6"]`、`.count-btn`、`.result-banner`、`.history-bar` 样式与 `DiceEngine`。
- Produces: 平板竖屏/分屏 `max-width: 600px`、iPad 横屏 `max-width: 860px`、`760px` 托盘高度与放大后的 `--die-size` 档位。

- [ ] **Step 1: Write the failing test**

在 `tests/dice.test.mjs` 的 `test_dice_page_is_standalone_single_file_with_relative_home_link` 之后追加测试 `test_dice_supports_tablet_and_ipad_landscape_layout`：

```js
test('test_dice_supports_tablet_and_ipad_landscape_layout', () => {
  const html = fs.readFileSync(DICE_INDEX, 'utf8');
  const styleMatch = html.match(/<style>([\s\S]*?)<\/style>/);
  assert.ok(styleMatch, 'dice/index.html must contain inline style block');
  const css = styleMatch[1];

  const splitMedia = '@media (min-width: 600px) and (min-height: 620px)';
  const ipadMedia = '@media (orientation: landscape) and (min-width: 768px) and (min-height: 540px)';
  assert.ok(css.includes(splitMedia), 'dice must include tablet portrait/split breakpoint');
  assert.ok(css.includes(ipadMedia), 'dice must include iPad landscape breakpoint with min-height: 540px');
  assert.ok(css.indexOf(ipadMedia) > css.indexOf(splitMedia), 'iPad landscape rules must cascade after tablet split rules');

  const afterSplit = css.slice(css.indexOf(splitMedia), css.indexOf(ipadMedia));
  assert.match(afterSplit, /max-width:\s*600px/, 'tablet portrait/split must widen .app-shell to 600px');

  const afterIpad = css.slice(css.indexOf(ipadMedia));
  assert.match(afterIpad, /max-width:\s*860px/, 'iPad landscape must widen .app-shell to 860px');
  assert.match(afterIpad, /\.dice-tray-btn[\s\S]*?max-height:\s*760px/, 'iPad landscape must raise tray max-height to 760px');
  assert.match(afterIpad, /data-count="1"[\s\S]*?196px/, 'iPad landscape must raise 1-die size limit');
  assert.match(afterIpad, /data-count="6"[\s\S]*?124px/, 'iPad landscape must raise 5-6 dice size limit');
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `node --test tests/dice.test.mjs`
Expected: FAIL on `test_dice_supports_tablet_and_ipad_landscape_layout`

- [ ] **Step 3: Implement tablet & iPad landscape styles in `dice/index.html`**

在 `dice/index.html` 第 636 行 `</style>` 前追加：
1. `@media (min-width: 600px) and (min-height: 620px)`:
   - `.app-shell { max-width: 600px; }`
2. `@media (orientation: landscape) and (min-width: 768px) and (min-height: 540px)`:
   - `.app-shell { max-width: 860px; padding: max(16px, env(safe-area-inset-top)) 24px max(16px, env(safe-area-inset-bottom)); gap: 12px; }`
   - `.dice-tray-btn { max-height: 760px; border-radius: 34px; padding: 14px; }`
   - `.tray-well { border-radius: 24px; padding: 20px 18px 16px; }`
   - `.dice-arena[data-count="1"] { --die-size: min(196px, 24vw, 32dvh); }`
   - `.dice-arena[data-count="2"] { --die-size: min(168px, 21vw, 28dvh); --arena-gap: 32px; }`
   - `.dice-arena[data-count="3"] { --die-size: min(142px, 18vw, 26dvh); --arena-gap: 28px; max-width: none; }`
   - `.dice-arena[data-count="4"] { --die-size: min(132px, 17vw, 21dvh); --arena-gap: 26px; max-width: calc((var(--die-size) + 12px) * 2 + var(--arena-gap) * 2); }`
   - `.dice-arena[data-count="5"], .dice-arena[data-count="6"] { --die-size: min(124px, 16vw, 20dvh); --arena-gap: 22px; max-width: calc((var(--die-size) + 10px) * 3 + var(--arena-gap) * 3); }`
   - `.count-bar { padding: 7px 12px; }`
   - `.count-label, .history-label { font-size: 13.5px; }`
   - `.count-btn { width: 48px; height: 38px; font-size: 15px; }`
   - `.result-banner { padding: 8px 18px; font-size: 15px; }`
   - `.history-bar { padding: 9px 14px; }`

- [ ] **Step 4: Run test to verify it passes**

Run: `node --test tests/dice.test.mjs`
Expected: PASS

---

### Task 4: 《动物翻翻乐》（`memory-match/index.html`）平板与 iPad 横屏适配及 `3×4 → 4×3` 重排

**Files:**
- Modify: `memory-match/index.html:626-638` (在 `</style>` 前追加断点样式)
- Test: `tests/memory-match.test.mjs:124` (追加横屏网格与尺寸测试)

**Interfaces:**
- Consumes: `memory-match/index.html` 既有 `.app-shell`、`.board-grid`（`data-grid="2x3"|"3x4"|"4x4"`）、`.animal-art`、`.card-label`、`.seg-btn`、`.win-card` 及 `MemoryEngine.GRID_CONFIGS`。
- Produces: 纯 CSS 驱动 iPad 横屏 `3×4 → 4×3` 棋盘重排与图标/字号放大，同时保持 JS `GRID_CONFIGS` 与 `.card-inner`/`.card-scene` 回归测试完全通过。

- [ ] **Step 1: Write the failing test**

在 `tests/memory-match.test.mjs` 的 `test_memory_match_page_is_standalone_single_file_with_relative_home_link` 之后追加测试 `test_memory_match_supports_tablet_and_ipad_landscape_grid_reflow`：

```js
test('test_memory_match_supports_tablet_and_ipad_landscape_grid_reflow', () => {
  const html = fs.readFileSync(MEMORY_INDEX, 'utf8');
  const styleMatch = html.match(/<style>([\s\S]*?)<\/style>/);
  assert.ok(styleMatch, 'memory-match/index.html must contain inline style block');
  const css = styleMatch[1];

  const splitMedia = '@media (min-width: 600px) and (min-height: 620px)';
  const ipadMedia = '@media (orientation: landscape) and (min-width: 768px) and (min-height: 540px)';
  assert.ok(css.includes(splitMedia), 'memory-match must include tablet portrait/split breakpoint');
  assert.ok(css.includes(ipadMedia), 'memory-match must include iPad landscape breakpoint with min-height: 540px');
  assert.ok(css.indexOf(ipadMedia) > css.indexOf(splitMedia), 'iPad landscape rules must cascade after tablet split rules');

  const afterSplit = css.slice(css.indexOf(splitMedia), css.indexOf(ipadMedia));
  assert.match(afterSplit, /max-width:\s*620px/, 'tablet portrait/split must widen .app-shell to 620px');

  const afterIpad = css.slice(css.indexOf(ipadMedia));
  assert.match(afterIpad, /max-width:\s*900px/, 'iPad landscape must widen .app-shell to 900px');
  assert.match(
    afterIpad,
    /\.board-grid\[data-grid="3x4"\][\s\S]*?grid-template-columns:\s*repeat\(4,\s*minmax\(0,\s*1fr\)\)[\s\S]*?grid-template-rows:\s*repeat\(3,\s*minmax\(0,\s*1fr\)\)/,
    '3x4 grid must reflow via CSS to 4 columns by 3 rows in iPad landscape'
  );
  assert.match(afterIpad, /\.animal-art[\s\S]*?max-width:\s*124px/, 'iPad landscape must raise .animal-art cap to 124px');
  assert.match(afterIpad, /\.win-card[\s\S]*?max-width:\s*400px/, 'iPad landscape must widen .win-card to 400px');
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `node --test tests/memory-match.test.mjs`
Expected: FAIL on `test_memory_match_supports_tablet_and_ipad_landscape_grid_reflow`

- [ ] **Step 3: Implement tablet & iPad landscape styles in `memory-match/index.html`**

在 `memory-match/index.html` 第 638 行 `</style>` 前追加：
1. `@media (min-width: 600px) and (min-height: 620px)`:
   - `.app-shell { max-width: 620px; }`
2. `@media (orientation: landscape) and (min-width: 768px) and (min-height: 540px)`:
   - `.app-shell { max-width: 900px; padding: max(14px, env(safe-area-inset-top)) 22px max(16px, env(safe-area-inset-bottom)); gap: 10px; }`
   - `.seg-btn { padding: 7px 14px; font-size: 14px; }`
   - `.solo-banner { height: 46px; font-size: 14.5px; padding: 0 18px; }`
   - `.pk-scoreboard { height: 48px; gap: 12px; }`
   - `.team-card { font-size: 14.5px; padding: 0 16px; }`
   - `.board-grid[data-grid="2x3"] { max-width: min(100%, 760px); max-height: min(100%, 520px); gap: 16px; }`
   - `.board-grid[data-grid="3x4"] { grid-template-columns: repeat(4, minmax(0, 1fr)); grid-template-rows: repeat(3, minmax(0, 1fr)); max-width: min(100%, 860px); max-height: min(100%, 600px); gap: 14px; }`
   - `.board-grid[data-grid="4x4"] { max-width: min(100%, 720px); max-height: min(100%, 640px); gap: 11px; }`
   - `.animal-art { max-width: 124px; max-height: 124px; }`
   - `.card-label { font-size: clamp(13px, 1.8vw, 18px); }`
   - `.board-grid[data-grid="2x3"] .card-label { font-size: clamp(16px, 2.2vw, 22px); }`
   - `.board-grid[data-grid="4x4"] .card-label { font-size: clamp(12px, 1.6vw, 16px); }`
   - `.win-card { max-width: 400px; padding: 28px 24px 24px; }`

- [ ] **Step 4: Run test to verify it passes**

Run: `node --test tests/memory-match.test.mjs`
Expected: PASS

---

### Task 5: 《少了一个魔术盒》（`whats-missing/index.html`）平板与 iPad 横屏适配

**Files:**
- Modify: `whats-missing/index.html:579-585` (在 `</style>` 前追加断点样式)
- Test: `tests/whats-missing.test.mjs:109` (追加横屏网格、限高防溢出与托盘样式测试)

**Interfaces:**
- Consumes: `whats-missing/index.html` 既有 `.app-shell`、`.diff-btn`、`.items-stage[data-count="3"|"4"|"5"|"6"]`、`.stage-item`、`.item-art`、`.choice-art`、`.item-label`、`.tray-area`、`.choice-grid`、`.choice-btn`、`.primary-action-btn` 及 `MissingEngine`。
- Produces: iPad 横屏 `max-width: 920px`，3–4 项单行横排、5–6 项两行 3 列（高度 `clamp(102px, 18dvh, 176px)` 防 660px 矮屏溢出）与放大后的托盘选项按钮。

- [ ] **Step 1: Write the failing test**

在 `tests/whats-missing.test.mjs` 的 `test_whats_missing_page_is_standalone_single_file_with_required_ui_shell` 之后追加测试 `test_whats_missing_supports_tablet_and_ipad_landscape_layout`：

```js
test('test_whats_missing_supports_tablet_and_ipad_landscape_layout', () => {
  const html = fs.readFileSync(MISSING_INDEX, 'utf8');
  const styleMatch = html.match(/<style>([\s\S]*?)<\/style>/);
  assert.ok(styleMatch, 'whats-missing/index.html must contain inline style block');
  const css = styleMatch[1];

  const splitMedia = '@media (min-width: 600px) and (min-height: 620px)';
  const ipadMedia = '@media (orientation: landscape) and (min-width: 768px) and (min-height: 540px)';
  assert.ok(css.includes(splitMedia), 'whats-missing must include tablet portrait/split breakpoint');
  assert.ok(css.includes(ipadMedia), 'whats-missing must include iPad landscape breakpoint with min-height: 540px');
  assert.ok(css.indexOf(ipadMedia) > css.indexOf(splitMedia), 'iPad landscape rules must cascade after tablet split rules');

  const afterSplit = css.slice(css.indexOf(splitMedia), css.indexOf(ipadMedia));
  assert.match(afterSplit, /max-width:\s*620px/, 'tablet portrait/split must widen .app-shell to 620px');

  const afterIpad = css.slice(css.indexOf(ipadMedia));
  assert.match(afterIpad, /max-width:\s*920px/, 'iPad landscape must widen .app-shell to 920px');
  assert.match(afterIpad, /\.stage-item[\s\S]*?clamp\(102px,\s*18dvh,\s*176px\)/, '5-6 items must cap height to fit 660px viewports');
  assert.match(afterIpad, /data-count="3"[\s\S]*?max-width:\s*220px/, '3-item stage must size for horizontal row');
  assert.match(afterIpad, /data-count="4"[\s\S]*?width:\s*calc\(25%\s*-\s*14px\)/, '4-item stage must arrange in single horizontal row');
  assert.match(afterIpad, /\.choice-grid[\s\S]*?max-width:\s*720px/, 'iPad landscape must center choice grid within 720px');
  assert.match(afterIpad, /\.primary-action-btn[\s\S]*?max-width:\s*520px/, 'iPad landscape must cap primary action button width');
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `node --test tests/whats-missing.test.mjs`
Expected: FAIL on `test_whats_missing_supports_tablet_and_ipad_landscape_layout`

- [ ] **Step 3: Implement tablet & iPad landscape styles in `whats-missing/index.html`**

在 `whats-missing/index.html` 第 585 行 `</style>` 前追加：
1. `@media (min-width: 600px) and (min-height: 620px)`:
   - `.app-shell { max-width: 620px; }`
2. `@media (orientation: landscape) and (min-width: 768px) and (min-height: 540px)`:
   - `.app-shell { max-width: 920px; padding: max(14px, env(safe-area-inset-top)) 22px max(16px, env(safe-area-inset-bottom)); gap: 12px; }`
   - `.diff-btn { padding: 9px 8px; font-size: 14px; }`
   - `.stage-title { font-size: clamp(17px, 2vw, 21px); }`
   - `.items-stage { gap: 16px; max-height: 100%; }`
   - `.stage-item { width: calc(33.33% - 14px); max-width: 210px; height: clamp(102px, 18dvh, 176px); border-radius: 24px; gap: 5px; }`
   - `.items-stage[data-count="3"] .stage-item { width: calc(30% - 14px); max-width: 220px; height: clamp(132px, 24dvh, 210px); }`
   - `.items-stage[data-count="4"] .stage-item { width: calc(25% - 14px); max-width: 196px; height: clamp(132px, 24dvh, 210px); }`
   - `.item-art, .choice-art { width: clamp(68px, 9.5dvh, 96px); height: clamp(68px, 9.5dvh, 96px); }`
   - `.item-label { font-size: clamp(13px, 1.8vw, 15px); padding: 2px 9px; }`
   - `.tray-area { padding: 14px 18px; gap: 10px; }`
   - `.tray-prompt { font-size: 16px; }`
   - `.choice-grid { max-width: 720px; gap: 14px; }`
   - `.choice-btn { min-height: 116px; }`
   - `.primary-action-btn, .curtain-wait-pill { max-width: 520px; min-height: 62px; }`

- [ ] **Step 4: Run test to verify it passes**

Run: `node --test tests/whats-missing.test.mjs`
Expected: PASS

---

### Task 6: 《规律小火车》（`pattern-train/index.html`）SVG 防拉伸重构与平板/iPad 横屏适配

**Files:**
- Modify: `pattern-train/index.html:143-151,195-210,483-583` (拆分天空太阳云朵 SVG 与宽幅铁轨 SVG，并在 `max-height: 660px` 之后追加平板与 iPad 横屏断点)
- Test: `tests/pattern-train.test.mjs:138` (追加 SVG 防拉伸与断点级联顺序测试)

**Interfaces:**
- Consumes: `pattern-train/index.html` 既有 `.app-shell`、`.stage-card`、`.train-consist[data-car-count="4"|"5"|"6"]`、`.choice-panel`、`.choice-grid`、`.choice-btn`、`.tier-bar`、`.tier-btn` 及 `TrainEngine`。
- Produces: 不拉伸的 `.scenery-sky`（太阳/云朵）与宽幅 `xMidYMid slice` 枕木铁轨、横屏 `max-width: 960px` 火车舞台；且新断点排在 `@media (max-height: 660px)` 之后。

- [ ] **Step 1: Write the failing test**

在 `tests/pattern-train.test.mjs` 的 `test_pattern_train_page_is_standalone_single_file_with_required_ui_shell` 之后追加测试 `test_pattern_train_supports_ipad_landscape_and_non_distorting_scenery`：

```js
test('test_pattern_train_supports_ipad_landscape_and_non_distorting_scenery', () => {
  const html = fs.readFileSync(TRAIN_INDEX, 'utf8');
  const styleMatch = html.match(/<style>([\s\S]*?)<\/style>/);
  assert.ok(styleMatch, 'pattern-train/index.html must contain inline style block');
  const css = styleMatch[1];

  const shortMedia = '@media (max-height: 660px)';
  const splitMedia = '@media (min-width: 600px) and (min-height: 620px)';
  const ipadMedia = '@media (orientation: landscape) and (min-width: 768px) and (min-height: 540px)';
  assert.ok(css.includes(shortMedia), 'pattern-train must keep short-height breakpoint');
  assert.ok(css.includes(splitMedia), 'pattern-train must include tablet portrait/split breakpoint');
  assert.ok(css.includes(ipadMedia), 'pattern-train must include iPad landscape breakpoint with min-height: 540px');
  assert.ok(
    css.indexOf(splitMedia) > css.indexOf(shortMedia) && css.indexOf(ipadMedia) > css.indexOf(splitMedia),
    'tablet and iPad landscape rules must cascade after short-height rule'
  );

  const afterSplit = css.slice(css.indexOf(splitMedia), css.indexOf(ipadMedia));
  assert.match(afterSplit, /max-width:\s*620px/, 'tablet portrait/split must widen .app-shell to 620px');

  const afterIpad = css.slice(css.indexOf(ipadMedia));
  assert.match(afterIpad, /max-width:\s*960px/, 'iPad landscape must widen .app-shell to 960px');
  assert.match(afterIpad, /data-car-count="4"[\s\S]*?118px/, 'iPad landscape must scale up 4-car train width');
  assert.match(afterIpad, /data-car-count="6"[\s\S]*?94px/, 'iPad landscape must scale up 6-car train width');
  assert.match(afterIpad, /\.choice-grid[\s\S]*?max-width:\s*740px/, 'iPad landscape must cap choice-grid at 740px');
  assert.match(afterIpad, /\.tier-bar[\s\S]*?max-width:\s*740px/, 'iPad landscape must cap tier-bar at 740px');

  assert.match(html, /class="scenery-sky"[^>]*preserveAspectRatio="xMidYMin meet"/, 'sky SVG must preserve aspect ratio');
  assert.match(html, /class="track-bed"[\s\S]*?viewBox="0 0 960 52"[^>]*preserveAspectRatio="xMidYMid slice"/, 'track-bed SVG must cover 960px width without stretching sleepers');
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `node --test tests/pattern-train.test.mjs`
Expected: FAIL on `test_pattern_train_supports_ipad_landscape_and_non_distorting_scenery`

- [ ] **Step 3: Refactor scenery/track SVGs and implement tablet & iPad landscape styles in `pattern-train/index.html`**

1. **SVG 防拉伸改造（HTML + CSS 第 143–151, 526–582 行）**：
   - 将原本 `.scenery-svg` 中的太阳与云朵移到独立的 `<svg class="scenery-sky" viewBox="0 0 800 180" preserveAspectRatio="xMidYMin meet" aria-hidden="true">`（样式 `position: absolute; inset: 0 0 auto 0; width: 100%; height: 50%; pointer-events: none; display: block; z-index: 1;`，置于 `.stage-header` 的 `z-index: 2` 之下；太阳放右侧 `cx="688" cy="52" r="26"` / `r="17"`，云朵左右错落分布），原 `.scenery-svg` 仅保留草地山丘与花朵（`preserveAspectRatio="none"`）。
   - 将 `.track-bed` 内 `<svg>` 改为 `viewBox="0 0 960 52" preserveAspectRatio="xMidYMid slice"`，用步长 `26` 从 `x=8` 铺满枕木到 `x=944`，轨道条 `width="960"`。
2. **追加断点（严格放在第 495 行 `@media (max-height: 660px)` 之后、`@media (prefers-reduced-motion: reduce)` 之前或之后）**：
   - `@media (min-width: 600px) and (min-height: 620px)`:
     - `.app-shell { max-width: 620px; }`
   - `@media (orientation: landscape) and (min-width: 768px) and (min-height: 540px)`:
     - `.app-shell { max-width: 960px; padding: max(14px, env(safe-area-inset-top)) 22px max(16px, env(safe-area-inset-bottom)); gap: 12px; }`
     - `.prompt-pill { font-size: 16px; padding: 8px 16px; }`
     - `.theme-chip { font-size: 13.5px; padding: 6px 12px; }`
     - `.train-consist[data-car-count="4"] { --car-w: clamp(78px, 10vw, 118px); --loco-w: clamp(94px, 12vw, 140px); }`
     - `.train-consist[data-car-count="5"] { --car-w: clamp(68px, 9vw, 106px); --loco-w: clamp(82px, 11vw, 128px); }`
     - `.train-consist[data-car-count="6"] { --car-w: clamp(58px, 8vw, 94px); --loco-w: clamp(72px, 9.6vw, 114px); }`
     - `.choice-panel { padding: 12px 18px; }`
     - `.choice-grid { max-width: 740px; margin: 0 auto; gap: 14px; }`
     - `.choice-btn { min-height: 112px; padding: 10px 8px; }`
     - `.choice-btn svg { width: min(124px, 13vw); }`
     - `.tier-bar { max-width: 740px; margin: 0 auto; }`
     - `.tier-btn { height: 44px; font-size: 15px; }`

- [ ] **Step 4: Run test to verify it passes**

Run: `node --test tests/pattern-train.test.mjs`
Expected: PASS

---

### Task 7: 《听句答一答》（`listen-qa/index.html`）平板与 iPad 横屏适配

**Files:**
- Modify: `listen-qa/index.html:621-649` (在 `@media (max-height: 670px)` 之后追加平板与 iPad 横屏断点)
- Test: `tests/listen-qa.test.mjs:78` (追加断点级联顺序与字号图标放大测试)

**Interfaces:**
- Consumes: `listen-qa/index.html` 既有 `.app-shell`、`.tier-bar`、`.tier-btn`、`.book-page`、`.ear-hero`、`.sentence-bubble`、`.sentence-text`、`.primary-cta`、`.question-box`、`.question-text`、`.options-grid`、`.option-icon-wrap`、`.option-label`、`.summary-recap` 及 `ListenEngine`。
- Produces: 平板竖屏/分屏 `max-width: 620px`、iPad 横屏 `max-width: 900px` 且排在 `@media (max-height: 670px)` 之后，正反翻页 3D 结构与全部交互元素 ID 不变。

- [ ] **Step 1: Write the failing test**

在 `tests/listen-qa.test.mjs` 的 `test_listen_qa_page_is_standalone_single_file_with_required_ui_shell` 之后追加测试 `test_listen_qa_supports_tablet_and_ipad_landscape_layout`：

```js
test('test_listen_qa_supports_tablet_and_ipad_landscape_layout', () => {
  const html = fs.readFileSync(GAME_INDEX, 'utf8');
  const styleMatch = html.match(/<style>([\s\S]*?)<\/style>/);
  assert.ok(styleMatch, 'listen-qa/index.html must contain inline style block');
  const css = styleMatch[1];

  const shortMedia = '@media (max-height: 670px)';
  const splitMedia = '@media (min-width: 600px) and (min-height: 620px)';
  const ipadMedia = '@media (orientation: landscape) and (min-width: 768px) and (min-height: 540px)';
  assert.ok(css.includes(shortMedia), 'listen-qa must keep short-height breakpoint');
  assert.ok(css.includes(splitMedia), 'listen-qa must include tablet portrait/split breakpoint');
  assert.ok(css.includes(ipadMedia), 'listen-qa must include iPad landscape breakpoint with min-height: 540px');
  assert.ok(
    css.indexOf(splitMedia) > css.indexOf(shortMedia) && css.indexOf(ipadMedia) > css.indexOf(splitMedia),
    'tablet and iPad landscape rules must cascade after short-height rule'
  );

  const afterSplit = css.slice(css.indexOf(splitMedia), css.indexOf(ipadMedia));
  assert.match(afterSplit, /max-width:\s*620px/, 'tablet portrait/split must widen .app-shell to 620px');

  const afterIpad = css.slice(css.indexOf(ipadMedia));
  assert.match(afterIpad, /max-width:\s*900px/, 'iPad landscape must widen .app-shell to 900px');
  assert.match(afterIpad, /\.ear-hero[\s\S]*?170px/, 'iPad landscape must raise .ear-hero cap to 170px');
  assert.match(afterIpad, /\.sentence-bubble[\s\S]*?max-width:\s*720px/, 'iPad landscape must center .sentence-bubble within 720px');
  assert.match(afterIpad, /\.primary-cta[\s\S]*?max-width:\s*520px/, 'iPad landscape must cap .primary-cta width at 520px');
  assert.match(afterIpad, /\.option-icon-wrap[\s\S]*?112px/, 'iPad landscape must raise option icon cap to 112px');
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `node --test tests/listen-qa.test.mjs`
Expected: FAIL on `test_listen_qa_supports_tablet_and_ipad_landscape_layout`

- [ ] **Step 3: Implement tablet & iPad landscape styles in `listen-qa/index.html`**

在 `listen-qa/index.html` 第 637 行 `@media (max-height: 670px) { ... }` 之后追加：
1. `@media (min-width: 600px) and (min-height: 620px)`:
   - `.app-shell { max-width: 620px; }`
2. `@media (orientation: landscape) and (min-width: 768px) and (min-height: 540px)`:
   - `.app-shell { max-width: 900px; padding: max(14px, env(safe-area-inset-top)) 22px max(16px, env(safe-area-inset-bottom)); gap: 12px; }`
   - `.tier-bar { gap: 8px; padding: 6px; }`
   - `.tier-btn { height: 42px; font-size: 14.5px; }`
   - `.book-page { padding: 22px 26px 24px; border-radius: 32px; }`
   - `.ear-hero { width: clamp(124px, 16dvh, 170px); height: clamp(124px, 16dvh, 170px); }`
   - `.sentence-bubble { max-width: 720px; padding: 24px 28px; gap: 10px; }`
   - `.sentence-text { font-size: clamp(25px, 3vw, 33px); }`
   - `.sentence-tip { font-size: 14.5px; }`
   - `.primary-cta { max-width: 520px; margin: 0 auto; min-height: 64px; font-size: 20px; }`
   - `.question-box { padding: 18px 24px; }`
   - `.question-text { font-size: clamp(22px, 2.7vw, 30px); }`
   - `.feedback-hint { font-size: 14.5px; }`
   - `.options-grid { gap: 16px; max-height: 290px; }`
   - `.option-card { gap: 12px; padding: 14px 10px; }`
   - `.option-icon-wrap { width: clamp(78px, 11dvh, 112px); height: clamp(78px, 11dvh, 112px); }`
   - `.option-label { font-size: clamp(16px, 2vw, 22px); }`
   - `.summary-recap { max-width: 680px; font-size: 17px; }`

- [ ] **Step 4: Run test to verify it passes**

Run: `node --test tests/listen-qa.test.mjs`
Expected: PASS

---

### Task 8: 全量单测与多分辨率浏览器视口实测验收

**Files:**
- Verify only: `index.html`, `funny-bunny/index.html`, `dice/index.html`, `memory-match/index.html`, `whats-missing/index.html`, `pattern-train/index.html`, `listen-qa/index.html`, `tests/*.test.mjs`

**Interfaces:**
- Consumes: Task 1–7 全部已完成的页面与单测。
- Produces: 全量 63+ 项自动化单测通过结果 + 本地静态预览下 iPad 标准横屏(`1024×768`)、Safari 书签栏横屏(`1024×660`)、iPad Pro 横屏(`1366×1024`)、iPad 竖屏(`768×1024`)、分屏半窗(`507×768`)、手机竖屏(`390×844`) 与手机横屏(`844×390`) 的无溢出/不误触视觉核查结果。

- [ ] **Step 1: Run the entire automated test suite**

Run: `node --test tests/*.test.mjs`
Expected: PASS (`0 fail`, including all 56 original tests + 7 new responsive layout tests)

- [ ] **Step 2: Serve locally and inspect all 7 pages across target viewports in a real browser**

启动只读本地静态 HTTP 服务，并用内置浏览器在以下视口逐页验证无横向/纵向裁切、太阳/枕木不变形、`3×4` 横屏呈 4 列 3 行、按钮未拉满全屏失调：
1. `1024×768` & `1024×660` (iPad 横屏 & 带书签栏横屏)
2. `1366×1024` (iPad Pro 横屏)
3. `768×1024` & `507×768` (iPad 竖屏 & Safari 分屏半窗)
4. `390×844` & `844×390` (手机竖屏 & 手机横屏防误触)

- [ ] **Step 3: Check git status & diff cleanliness**

Run: `git status`
Expected: 仅修改目标 7 个 HTML 与对应测试文件（及 spec/plan 文档），未改动 `orbit-sling/`，工作区原有未提交文件保持原样。
