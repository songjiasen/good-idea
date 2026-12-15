# 6 个子工具「游戏说明」弹窗 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 为已上线的 6 个独立单页工具（`funny-bunny`、`dice`、`memory-match`、`whats-missing`、`pattern-train`、`listen-qa`）统一在右上角 `.top-actions` 添加 `?` 游戏说明按钮与居中规则弹窗，保持核心引擎与操作分区不变，并保证手机竖屏、手机横屏（`375–390px` 高度）及 iPad 横屏下的排版与交互安全。

**Architecture:** 6 个单文件 HTML 各自独立实现 `#btn-help` 圆形按钮与 `#modal-help` 无障碍弹窗（`role="dialog"`、`aria-modal="true"`、`max-height: min(84dvh, 540px); overflow-y: auto;`）。其中已有弹窗状态机的 `funny-bunny` 与含记忆倒计时的 `whats-missing` 在 `createAppController` 内管理 `showHelpModal`（实现弹窗互斥与倒计时暂停/恢复），其余 4 个工具在 `mountBrowserApp` 内绑定开关、遮罩点击与 `Escape` 关闭逻辑，并针对 Node VM 模拟 DOM 环境对 `document.addEventListener` 做存在性守卫。

**Tech Stack:** 原生 HTML5 / CSS3、Vanilla JS、Node.js 内置测试框架 (`node:test`, `node:assert/strict`)

**Spec:** [docs/superpowers/specs/2026-12-14-game-help-modal-design.md](file:///Users/song/Documents/Growth%20Lab/good-idea/docs/superpowers/specs/2026-12-14-game-help-modal-design.md)

## Global Constraints

- 保持各页面单文件 HTML、零外部 URL（除 SVG `xmlns` 外无 `http://` / `https://`）、不引入外链 JS/CSS。
- 保持原有「顶栏 → 中间主舞台 → 底部控制 / 选项 / 记录区」布局结构不变，不增加首屏强制弹窗或 `localStorage` 首次访问标记。
- 不修改尚未在首页启用的 `orbit-sling/index.html`，不修改 `index.html` 首页文案与各游戏核心引擎算法（`listen-qa` 题库保持 3/3/4 题不变）。
- 弹窗样式均设置 `z-index: 50`、`max-width: 440px`、`max-height: min(84dvh, 540px)`、`overflow-y: auto`，确保 `844×390` / `667×375` 短屏横屏下可内部滚动且不溢出视口。
- `document.addEventListener('keydown', ...)` 必须使用 `if (typeof document.addEventListener === 'function')` 守卫，以兼容 `tests/memory-match.test.mjs` 与 `tests/listen-qa.test.mjs` 中的轻量 `document` mock。
- 本计划工作区继续保持不执行 `git commit`，由用户统一决定何时提交。

## Review Focus

1. **`whats-missing` 打开说明弹窗期间记忆倒计时未暂停导致幕布偷偷合上**：若仅在 DOM 层展示 `#modal-help` 而不通知控制器，5 秒倒计时会在后台归零触发拉幕 → 已将 `openHelp()` 暂停 `memorizeTimerId`、`closeHelp()` 恢复剩余秒数倒计时的单元测试绑定到 Task 4。
2. **`funny-bunny` 顶栏从 3 个按钮扩充到 4 个按钮后在 `360–390px` 窄屏下挤压状态胶囊**：若 `.icon-btn` 维持 `40px` 且 `gap: 8px`，4 个按钮加胶囊会超过 `358px` 宽度 → 已将 `@media (max-width: 420px)` 下 `36px` 按钮与紧凑间距断言绑定到 Task 1。
3. **`dice` 三套桌布主题（`felt` / `ivory` / `obsidian`）下弹窗文字对比度不足**：若弹窗背景硬编码白色而文字继承 `--text-main`（深色主题下为 `#f8fafc`），会导致白底白字完全看不见 → 已将明确的高对比卡片配色变量或独立浅色/主题变量断言绑定到 Task 2。
4. **`listen-qa` / `memory-match` Node VM 挂载测试中 mock `document` 没有 `addEventListener` 方法**：若无守卫直接调用 `document.addEventListener('keydown', ...)` 会使既有挂载单测抛 `TypeError` → 已将安全挂载与 DOM 点击开关测试绑定到 Task 3 与 Task 6。
5. **`844×390` 手机横屏下说明弹窗被截断无法点到「我知道了」**：若弹窗卡片未设 `max-height` 与 `overflow-y: auto`，390px 高视口会裁掉底部按钮 → 已将 `overflow-y: auto` 与 `max-height` CSS 断言及实屏检查绑定到 Task 1–7。

---

### Task 1: 《兔子陷阱》（`funny-bunny/index.html`）说明按钮、窄屏顶栏保护与规则弹窗

**Files:**
- Modify: `funny-bunny/index.html:349-388,622-696,1130-1310,1330-1495`
- Test: `tests/portal.test.mjs` (文末追加 `test_funny_bunny_help_modal_markup_and_controller`)

**Interfaces:**
- Consumes: `funny-bunny/index.html` 既有 `.modal-backdrop`、`.modal-panel`、`.top-actions` 及 `FunnyBunnyApp.createAppController`。
- Produces: `#btn-help`、`#modal-help`、`#btn-help-close`、`@media (max-width: 420px)` 顶栏保护及控制器 `openHelp()` / `closeHelp()` 与 `vm.showHelpModal`。

- [ ] **Step 1: Write the failing test**

在 `tests/portal.test.mjs` 末尾追加测试 `test_funny_bunny_help_modal_markup_and_controller`：

```js
test('test_funny_bunny_help_modal_markup_and_controller', () => {
  const html = fs.readFileSync(BUNNY_INDEX, 'utf8');
  assert.ok(html.includes('id="btn-help"'), 'funny-bunny must include #btn-help button');
  assert.ok(html.includes('id="modal-help"'), 'funny-bunny must include #modal-help dialog');
  assert.ok(html.includes('id="btn-help-close"'), 'funny-bunny must include #btn-help-close button');
  assert.match(html, /id="modal-help"[^>]*role="dialog"[^>]*aria-modal="true"/, '#modal-help must be an accessible modal dialog');
  assert.match(html, /@media \(max-width:\s*420px\)[\s\S]*?\.icon-btn[\s\S]*?width:\s*36px/, 'narrow screens must shrink topbar icon buttons to fit 4 buttons');
  assert.match(html, /\.modal-panel[\s\S]*?overflow-y:\s*auto/, 'modal panel must allow scrolling on short landscape viewports');
  assert.ok(html.includes('1步 / 2步 / 3步') && html.includes('萝卜卡牌'), 'funny-bunny help copy must describe card types');
  assert.ok(html.includes('openHelp') && html.includes('closeHelp'), 'FunnyBunnyApp controller must expose openHelp and closeHelp');
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `node --test tests/portal.test.mjs`
Expected: FAIL on `test_funny_bunny_help_modal_markup_and_controller`

- [ ] **Step 3: Implement help modal in `funny-bunny/index.html`**

1. CSS：
   - `.modal-backdrop` 设 `z-index: 50`；`.modal-panel` 补充 `max-height: min(84dvh, 540px); overflow-y: auto; -webkit-overflow-scrolling: touch;`。
   - 新增 `.help-btn` 字符微调（`font-size: 16px; font-weight: 900;`）、`.help-list` / `.help-item` / `.help-tag` 样式。
   - 新增 `@media (max-width: 420px)`：`.icon-btn { width: 36px; height: 36px; font-size: 16px; }`、`.top-actions { gap: 6px; }`、`.status-pill { padding: 6px 11px; font-size: 13px; gap: 6px; }`。
2. HTML：
   - 在 `.top-actions` 末尾追加 `<button id="btn-help" class="icon-btn help-btn" type="button" aria-label="游戏说明" title="游戏说明">?</button>`。
   - 在 `#modal-settings` 后追加 `#modal-help`（`class="modal-backdrop"`、`role="dialog"`、`aria-modal="true"`、`aria-labelledby="help-title"`），写入设计文档 §3.1 的 4 条说明与 `#btn-help-close`（「我知道了」）。
3. JS：
   - 在 `createAppController` 增加 `let showHelpModal = false;`、`openHelp()`、`closeHelp()`（打开任一弹窗时将另外两个弹窗标志设为 `false`），`buildViewModel()` 返回 `showHelpModal`。
   - 在 `mountBrowserApp` 绑定 `#btn-help`、`#btn-help-close`、`#modal-help` 遮罩点击，以及 `if (typeof document.addEventListener === 'function')` 监听 `Escape` 键关闭弹窗；`renderDom` 同步 `elModalHelp.classList.toggle('is-open', vm.showHelpModal)`。

- [ ] **Step 4: Run test to verify it passes**

Run: `node --test tests/portal.test.mjs`
Expected: PASS

---

### Task 2: 《经典掷骰子》（`dice/index.html`）说明按钮与三主题适配规则弹窗

**Files:**
- Modify: `dice/index.html:780-816,1305-1435`
- Test: `tests/dice.test.mjs` (追加 `test_dice_help_modal_markup_and_theme_contrast`)

**Interfaces:**
- Consumes: `dice/index.html` 既有 `.top-actions`、`.icon-btn`、三套主题属性 `body[data-theme="felt"|"ivory"|"obsidian"]` 与 `mountBrowserApp`。
- Produces: `#btn-help`、`#modal-help`、`#btn-help-close`，以及不受主题文字反转影响的高对比规则弹窗。

- [ ] **Step 1: Write the failing test**

在 `tests/dice.test.mjs` 的布局测试之后追加 `test_dice_help_modal_markup_and_theme_contrast`：

```js
test('test_dice_help_modal_markup_and_theme_contrast', () => {
  const html = fs.readFileSync(DICE_INDEX, 'utf8');
  assert.ok(html.includes('id="btn-help"'), 'dice must include #btn-help button');
  assert.ok(html.includes('id="modal-help"'), 'dice must include #modal-help dialog');
  assert.ok(html.includes('id="btn-help-close"'), 'dice must include #btn-help-close button');
  assert.match(html, /id="modal-help"[^>]*role="dialog"[^>]*aria-modal="true"/, '#modal-help must be an accessible dialog');
  assert.match(html, /\.help-modal-panel[\s\S]*?overflow-y:\s*auto/, 'help modal panel must scroll on short viewports');
  assert.match(html, /\.help-modal-panel[\s\S]*?background:\s*#ffffff[\s\S]*?color:\s*#1e293b/, 'help modal panel must explicitly lock light high-contrast text colors across all 3 themes');
  assert.ok(html.includes('翡翠桌布') && html.includes('暖木象牙') && html.includes('暗夜鎏金'), 'dice help copy must match exact theme labels');
  assert.ok(html.includes('豹子'), 'dice help copy must mention all-same bonus tag');
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `node --test tests/dice.test.mjs`
Expected: FAIL on `test_dice_help_modal_markup_and_theme_contrast`

- [ ] **Step 3: Implement help modal in `dice/index.html`**

1. CSS：在 `</style>` 前添加 `.help-btn`、`.help-modal-backdrop`（`z-index: 50`）、`.help-modal-panel`（明确使用固定高对比亮底深字 `background: #ffffff; color: #1e293b; max-width: 440px; max-height: min(84dvh, 540px); overflow-y: auto;` 及按钮 `background: var(--seg-active-bg); color: var(--seg-active-text);` 呼应当前主题）。
2. HTML：在 `.top-actions` 追加 `#btn-help`，在 `</main>` 后追加 `#modal-help`（写入设计文档 §3.2 的 4 条说明与 `#btn-help-close`）。
3. JS：在 `mountBrowserApp` 绑定打开、关闭按钮、遮罩点击与 `Escape` 关闭（含 `typeof document.addEventListener === 'function'` 守卫）。

- [ ] **Step 4: Run test to verify it passes**

Run: `node --test tests/dice.test.mjs`
Expected: PASS

---

### Task 3: 《动物翻翻乐》（`memory-match/index.html`）说明按钮与规则弹窗

**Files:**
- Modify: `memory-match/index.html:700-776,1660-1860`
- Test: `tests/memory-match.test.mjs` (追加 `test_memory_match_help_modal_markup_and_dom_toggle`)

**Interfaces:**
- Consumes: `memory-match/index.html` 既有 `.top-actions`、`.icon-btn`、`.win-overlay`（`z-index: 20`）与 `mountBrowserApp`。
- Produces: `#btn-help`、`#modal-help`（`z-index: 50`）、`#btn-help-close` 与 DOM 挂载开关行为。

- [ ] **Step 1: Write the failing test**

在 `tests/memory-match.test.mjs` 末尾追加测试 `test_memory_match_help_modal_markup_and_dom_toggle`（静态检查 + Node VM 模拟点击 `#btn-help` / `#btn-help-close` 验证 `.is-open` 开关）：

```js
test('test_memory_match_help_modal_markup_and_dom_toggle', () => {
  const html = fs.readFileSync(MEMORY_INDEX, 'utf8');
  assert.ok(html.includes('id="btn-help"'), 'memory-match must include #btn-help button');
  assert.ok(html.includes('id="modal-help"'), 'memory-match must include #modal-help dialog');
  assert.ok(html.includes('id="btn-help-close"'), 'memory-match must include #btn-help-close button');
  assert.match(html, /id="modal-help"[^>]*role="dialog"[^>]*aria-modal="true"/, '#modal-help must be an accessible dialog');
  assert.match(html, /\.help-modal-panel[\s\S]*?overflow-y:\s*auto/, 'help modal panel must scroll on short viewports');
  assert.ok(html.includes('配对成功得分并继续连翻，翻错则换另一队'), 'memory-match help copy must explain PK turn rule');

  // Verify mount works safely with minimal mock document (no document.addEventListener) and toggles modal
  const domMap = new Map();
  for (const m of html.matchAll(/id="([^"]+)"/g)) {
    const id = m[1];
    const classes = new Set();
    const listeners = new Map();
    const styles = new Map();
    const node = {
      id,
      _innerHTML: '',
      children: [],
      classList: {
        add: (...c) => c.forEach((x) => classes.add(x)),
        remove: (...c) => c.forEach((x) => classes.delete(x)),
        toggle: (c, force) => {
          if (force === undefined) {
            if (classes.has(c)) classes.delete(c);
            else classes.add(c);
          } else if (force) classes.add(c);
          else classes.delete(c);
        },
        contains: (c) => classes.has(c),
      },
      style: { setProperty: (k, v) => styles.set(k, v) },
      setAttribute: () => {},
      getAttribute: () => null,
      querySelectorAll: () => [],
      addEventListener: (ev, fn) => {
        if (!listeners.has(ev)) listeners.set(ev, []);
        listeners.get(ev).push(fn);
      },
      dispatchClick: () => {
        for (const fn of listeners.get('click') || []) fn({ target: node });
      },
    };
    domMap.set(id, node);
  }
  const context = {
    globalThis: null, Math, JSON, Number, Array, Object, String, Boolean, Error, RangeError, Set, Map,
    localStorage: { getItem: () => null, setItem: () => {} },
    navigator: { vibrate: () => {} },
    document: { getElementById: (id) => domMap.get(id) || null },
    setTimeout: () => 1,
    clearTimeout: () => {},
  };
  context.globalThis = context;
  vm.createContext(context);
  vm.runInContext(extractScriptById(html, 'memory-engine'), context);
  vm.runInContext(extractScriptById(html, 'memory-art'), context);
  vm.runInContext(extractScriptById(html, 'app-ui'), context);

  const modal = domMap.get('modal-help');
  assert.equal(modal.classList.contains('is-open'), false);
  domMap.get('btn-help').dispatchClick();
  assert.equal(modal.classList.contains('is-open'), true);
  domMap.get('btn-help-close').dispatchClick();
  assert.equal(modal.classList.contains('is-open'), false);
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `node --test tests/memory-match.test.mjs`
Expected: FAIL on `test_memory_match_help_modal_markup_and_dom_toggle`

- [ ] **Step 3: Implement help modal in `memory-match/index.html`**

1. CSS：在 `</style>` 前添加 `.help-btn`、`.help-modal-backdrop`（`z-index: 50`）、`.help-modal-panel`（`max-width: 440px; max-height: min(84dvh, 540px); overflow-y: auto;`）与薄荷绿主按钮 `.help-close-btn`。
2. HTML：在 `.top-actions` 追加 `#btn-help`，在 `</main>` 后追加 `#modal-help`（写入设计文档 §3.3 的 4 条说明与 `#btn-help-close`）。
3. JS：在 `mountBrowserApp` 绑定打开/关闭/遮罩点击及带 `typeof document.addEventListener === 'function'` 守卫的 `Escape` 监听。

- [ ] **Step 4: Run test to verify it passes**

Run: `node --test tests/memory-match.test.mjs`
Expected: PASS

---

### Task 4: 《少了一个魔术盒》（`whats-missing/index.html`）说明按钮、倒计时暂停保护与规则弹窗

**Files:**
- Modify: `whats-missing/index.html:815-850,1460-1700,1780-1870`
- Test: `tests/whats-missing.test.mjs` (追加 `test_whats_missing_help_modal_pauses_and_resumes_memorize_countdown`)

**Interfaces:**
- Consumes: `whats-missing/index.html` 既有 `MissingApp.createAppController`、倒计时调度 `memorizeTimerId`、`memorizeRemainingSec` 及 `.top-actions`。
- Produces: `#btn-help`、`#modal-help`、`#btn-help-close` 与控制器 `openHelp()` / `closeHelp()`、`vm.showHelpModal`（并在打开说明时暂停 `memorize` 倒计时，关闭后恢复）。

- [ ] **Step 1: Write the failing test**

在 `tests/whats-missing.test.mjs` 末尾追加测试 `test_whats_missing_help_modal_pauses_and_resumes_memorize_countdown`：

```js
test('test_whats_missing_help_modal_pauses_and_resumes_memorize_countdown', () => {
  const { html, runtime } = loadMissingRuntime();
  assert.ok(html.includes('id="btn-help"'), 'whats-missing must include #btn-help button');
  assert.ok(html.includes('id="modal-help"'), 'whats-missing must include #modal-help dialog');
  assert.ok(html.includes('id="btn-help-close"'), 'whats-missing must include #btn-help-close button');
  assert.match(html, /id="modal-help"[^>]*role="dialog"[^>]*aria-modal="true"/, '#modal-help must be an accessible dialog');
  assert.match(html, /\.help-modal-panel[\s\S]*?overflow-y:\s*auto/, 'help modal panel must scroll on short viewports');
  assert.ok(html.includes('我记住啦！🪄'), 'whats-missing help copy must match exact ready button text');

  const { MissingEngine, MissingArt, MissingApp } = runtime;
  const timers = createFakeTimers();
  const storage = createMemoryStorage();
  let latestVm = null;
  const controller = MissingApp.createAppController({
    engineApi: MissingEngine,
    artApi: MissingArt,
    storage,
    scheduleTimer: timers.scheduleTimer,
    cancelTimer: timers.cancelTimer,
    rng: createSeededRng(42),
    onRender: (vm) => { latestVm = vm; },
  });

  controller.init();
  assert.equal(latestVm.game.phase, 'memorize');
  assert.equal(latestVm.memorizeRemainingSec, 5);
  assert.equal(timers.activeTimers().length, 1);

  // Tick 1 second -> 4s remaining
  timers.fireNext(MissingApp.COUNTDOWN_STEP_MS);
  assert.equal(latestVm.memorizeRemainingSec, 4);

  // Opening help pauses memorize countdown timer
  controller.openHelp();
  assert.equal(latestVm.showHelpModal, true);
  assert.equal(timers.activeTimers().length, 0, 'memorize countdown timer must pause while help modal is open');

  // Closing help resumes countdown from preserved remaining seconds
  controller.closeHelp();
  assert.equal(latestVm.showHelpModal, false);
  assert.equal(latestVm.memorizeRemainingSec, 4);
  assert.equal(timers.activeTimers().length, 1, 'memorize countdown timer must resume when help modal closes');
  timers.fireNext(MissingApp.COUNTDOWN_STEP_MS);
  assert.equal(latestVm.memorizeRemainingSec, 3);

  controller.dispose();
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `node --test tests/whats-missing.test.mjs`
Expected: FAIL on `test_whats_missing_help_modal_pauses_and_resumes_memorize_countdown`

- [ ] **Step 3: Implement help modal & countdown pause/resume in `whats-missing/index.html`**

1. CSS：在 `</style>` 前添加 `.help-btn`、`.help-modal-backdrop`（`z-index: 50`）、`.help-modal-panel`（暖奶油色 `background: #fffdf7; color: #312e81; border: 2.5px solid #fbbf24; max-width: 440px; max-height: min(84dvh, 540px); overflow-y: auto;`）与金色 `.help-close-btn`。
2. HTML：在 `.top-actions` 追加 `#btn-help`，在 `</main>` 后追加 `#modal-help`（写入设计文档 §3.4 的 3 条说明与 `#btn-help-close`）。
3. JS：
   - 在 `createAppController` 中添加 `let showHelpModal = false;`、`openHelp()`（若 `game && game.phase === 'memorize'` 则 `clearMemorizeTimer()`；设为 `true` 并 `render()`）、`closeHelp()`（若 `!showHelpModal` 返回；设为 `false`；若 `game && game.phase === 'memorize' && memorizeRemainingSec > 0` 则 `scheduleNextCountdownTick()`；`render()`），并在 `changeItemCount` / `handleRestart` 中把 `showHelpModal = false`；`buildViewModel()` 暴露 `showHelpModal`。
   - 在 `mountBrowserApp` 获取 `#btn-help`、`#modal-help`、`#btn-help-close`，绑定事件与 `Escape` 监听（`typeof document.addEventListener === 'function'`），并在 `renderDom` 更新 `elModalHelp.classList.toggle('is-open', vm.showHelpModal)`。

- [ ] **Step 4: Run test to verify it passes**

Run: `node --test tests/whats-missing.test.mjs`
Expected: PASS

---

### Task 5: 《规律小火车》（`pattern-train/index.html`）说明按钮与规则弹窗

**Files:**
- Modify: `pattern-train/index.html:670-705,1565-1725`
- Test: `tests/pattern-train.test.mjs` (追加 `test_pattern_train_help_modal_markup`)

**Interfaces:**
- Consumes: `pattern-train/index.html` 既有 `.top-actions`、`.icon-btn` 与 `mountBrowserApp`。
- Produces: `#btn-help`、`#modal-help`、`#btn-help-close` 与晴天铁道主题说明弹窗。

- [ ] **Step 1: Write the failing test**

在 `tests/pattern-train.test.mjs` 的布局测试之后追加 `test_pattern_train_help_modal_markup`：

```js
test('test_pattern_train_help_modal_markup', () => {
  const html = fs.readFileSync(TRAIN_INDEX, 'utf8');
  assert.ok(html.includes('id="btn-help"'), 'pattern-train must include #btn-help button');
  assert.ok(html.includes('id="modal-help"'), 'pattern-train must include #modal-help dialog');
  assert.ok(html.includes('id="btn-help-close"'), 'pattern-train must include #btn-help-close button');
  assert.match(html, /id="modal-help"[^>]*role="dialog"[^>]*aria-modal="true"/, '#modal-help must be an accessible dialog');
  assert.match(html, /\.help-modal-panel[\s\S]*?overflow-y:\s*auto/, 'help modal panel must scroll on short viewports');
  assert.ok(html.includes('形状、水果、动物、点数 4 大主题'), 'pattern-train help copy must match actual themes');
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `node --test tests/pattern-train.test.mjs`
Expected: FAIL on `test_pattern_train_help_modal_markup`

- [ ] **Step 3: Implement help modal in `pattern-train/index.html`**

1. CSS：在 `</style>` 前添加 `.help-btn`、`.help-modal-backdrop`（`z-index: 50`）、`.help-modal-panel`（`max-width: 440px; max-height: min(84dvh, 540px); overflow-y: auto;`）与天蓝主按钮 `.help-close-btn`。
2. HTML：在 `.top-actions` 追加 `#btn-help`，在 `</main>` 后追加 `#modal-help`（写入设计文档 §3.5 的 3 条说明与 `#btn-help-close`）。
3. JS：在 `mountBrowserApp` 绑定打开/关闭/遮罩点击及带 `typeof document.addEventListener === 'function'` 守卫的 `Escape` 监听。

- [ ] **Step 4: Run test to verify it passes**

Run: `node --test tests/pattern-train.test.mjs`
Expected: PASS

---

### Task 6: 《听句答一答》（`listen-qa/index.html`）说明按钮与规则弹窗

**Files:**
- Modify: `listen-qa/index.html:855-885,2635-2785`
- Test: `tests/listen-qa.test.mjs` (扩展校验并追加 `test_listen_qa_help_modal_markup_and_dom_toggle`)

**Interfaces:**
- Consumes: `listen-qa/index.html` 既有 `.top-actions`、`.icon-btn` 与 `mountBrowserApp`。
- Produces: `#btn-help`、`#modal-help`、`#btn-help-close`，说明文案写实为「每句共 3–4 题」，并兼容既有 `test_listen_browser_mount_binds_all_elements_and_flips_cleanly`。

- [ ] **Step 1: Write the failing test**

在 `tests/listen-qa.test.mjs` 的 `test_listen_qa_supports_tablet_and_ipad_landscape_layout` 之后追加 `test_listen_qa_help_modal_markup_and_dom_toggle`：

```js
test('test_listen_qa_help_modal_markup_and_dom_toggle', () => {
  const html = fs.readFileSync(GAME_INDEX, 'utf8');
  assert.ok(html.includes('id="btn-help"'), 'listen-qa must include #btn-help button');
  assert.ok(html.includes('id="modal-help"'), 'listen-qa must include #modal-help dialog');
  assert.ok(html.includes('id="btn-help-close"'), 'listen-qa must include #btn-help-close button');
  assert.match(html, /id="modal-help"[^>]*role="dialog"[^>]*aria-modal="true"/, '#modal-help must be an accessible dialog');
  assert.match(html, /\.help-modal-panel[\s\S]*?overflow-y:\s*auto/, 'help modal panel must scroll on short viewports');
  assert.ok(html.includes('每句共 3–4 题'), 'listen-qa help copy must accurately match 3/3/4 story bank counts');
});
```

同时在 `test_listen_browser_mount_binds_all_elements_and_flips_cleanly` 末尾补充 `#btn-help` → `#modal-help.is-open` → `#btn-help-close` 的点击验证断言。

- [ ] **Step 2: Run test to verify it fails**

Run: `node --test tests/listen-qa.test.mjs`
Expected: FAIL on `test_listen_qa_help_modal_markup_and_dom_toggle`

- [ ] **Step 3: Implement help modal in `listen-qa/index.html`**

1. CSS：在 `</style>` 前添加 `.help-btn`、`.help-modal-backdrop`（`z-index: 50`）、`.help-modal-panel`（`max-width: 440px; max-height: min(84dvh, 540px); overflow-y: auto;`）与暖橙主按钮 `.help-close-btn`。
2. HTML：在 `.top-actions` 追加 `#btn-help`，在 `</main>` 后追加 `#modal-help`（写入设计文档 §3.6 的 3 条说明与 `#btn-help-close`）。
3. JS：在 `mountBrowserApp` 绑定打开/关闭/遮罩点击及带 `typeof document.addEventListener === 'function'` 守卫的 `Escape` 监听。

- [ ] **Step 4: Run test to verify it passes**

Run: `node --test tests/listen-qa.test.mjs`
Expected: PASS

---

### Task 7: 全量自动化测试与多视口浏览器弹窗实测验收

**Files:**
- Verify only: 全部 6 个游戏 HTML 与 `tests/*.test.mjs`

- [ ] **Step 1: Run full automated test suite**

Run: `node --test tests/*.test.mjs`
Expected: PASS (0 failures across all original + new tests)

- [ ] **Step 2: Verify `#btn-help` & `#modal-help` across viewports in real browser**

启动只读本地静态 HTTP 服务，在 `390×844`、`844×390`、`1024×768` 逐页实测：
1. 顶栏 3–4 按钮与状态胶囊无挤压换行或裁切；
2. 点击 `#btn-help` 弹出 `#modal-help`，内容完整可读、高对比清晰（含 `dice` 3 套主题）、在 `844×390` 矮屏下底部「我知道了」按钮可通过弹窗内滚动操作且不溢出视口；
3. `whats-missing` 打开说明时倒计时停止、关闭后继续走秒；
4. 点击「我知道了」、遮罩空白或按 `Escape` 均能关闭弹窗。

- [ ] **Step 3: Check git status cleanly**

Run: `git status -s`
Expected: `orbit-sling/` 与无关文件未改动，工作区保持未提交状态由用户决定。
