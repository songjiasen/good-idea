# 6 个子工具「游戏说明」弹窗设计文档

**日期**：2026-12-14  
**状态**：待确认  
**适用范围**：已上线的 6 个独立单页工具（`funny-bunny`、`dice`、`memory-match`、`whats-missing`、`pattern-train`、`listen-qa`）

---

## 1. 背景与目标

### 1.1 现状问题
- 合集首页 [index.html](file:///Users/song/Documents/Growth%20Lab/good-idea/index.html) 的卡片仅提供两行简介，进入各个子工具后只有简短的一行状态提示（如「轻触牌堆，抽取第一张」「口头回答后，点一点下面的卡片核对答案」），缺少完整的玩法说明、规则解释和模式/按钮介绍。
- 直接转发或收藏子页面链接打开时，家长或初次使用的玩家无法快速了解牌型含义、双人 PK 计分规则、难度差异或隐藏快捷功能（如重洗、换桌布、提前准备、再听一遍）。

### 1.2 设计目标
1. **统一入口、零侵入主界面**：在 6 个子工具右上角 `.top-actions` 统一增加圆形 `?` 按钮（`id="btn-help"`），保持 `100dvh` 主舞台与上下操作分区完全不变。
2. **随时点开、不打扰熟手**：默认不自动强弹首次引导，仅在用户主动点击 `?` 时打开居中说明弹窗；支持点击「知道了」按钮、点击遮罩空白处或按 `Escape` 键关闭。
3. **规则文案严格对齐真实代码**：每款游戏的说明只写实际实现的功能与数值，面向陪玩家长与大童清晰易懂。
4. **全终端与暗/亮主题兼容**：弹窗在手机竖屏、手机横屏（`375–390px` 高度）及 iPad 横竖屏下均支持 `max-height` 限高与内部滚动不裁切，视觉风格贴合各页面主题。

### 1.3 非目标
- **不包含 `orbit-sling`**：尚未在首页启用的 [orbit-sling/index.html](file:///Users/song/Documents/Growth%20Lab/good-idea/orbit-sling/index.html) 暂不修改。
- **不做复杂图文引导轮播或首次强制弹窗**：不引入 `localStorage` 首次访问标记，不画额外多步引导图。
- **不修改首页卡片文案与各游戏核心引擎算法**。

---

## 2. 交互与视觉统一规范

### 2.1 顶栏 `?` 按钮
- 位置：放在各页面 `<header class="topbar">` 的 `.top-actions` 最右侧（作为最后一个 `.icon-btn`），样式沿用各页面既有的 `.icon-btn`（在 `whats-missing`、`dice` 等深色主题下自动继承文字与边框配色）。
- 标记：`button#btn-help.icon-btn[type="button"][aria-label="游戏说明"][title="游戏说明"]`，内容为 `?`（加粗清晰字符，适配浅色与深色背景）。
- **`funny-bunny` 窄屏顶栏防挤压**：`funny-bunny` 的 `.top-actions` 从 3 个按钮增加到 4 个后，在 `@media (max-width: 420px)` 下将 `.icon-btn` 微调为 `36×36px`、`.top-actions` `gap: 6px`、`.status-pill` `padding: 6px 11px; font-size: 13px;`，确保 360–390px 窄屏手机上不挤压或裁切。

### 2.2 说明弹窗（Modal）结构与样式
- 复用并扩展 `funny-bunny` 既有的 `.modal-backdrop` / `.modal-panel` 模式（其他 5 个页面新增对应通用 `.help-modal-backdrop` / `.help-modal-panel` 样式，避免与 `memory-match` 既有的 `.win-overlay` 冲突）：
  - 容器：`div#modal-help.help-modal-backdrop[role="dialog"][aria-modal="true"][aria-labelledby="help-title"]`（在 `funny-bunny` 中沿用 `.modal-backdrop` 类名以保持既有弹窗风格统一）。
  - 层级：`z-index: 50`（高于 `memory-match` 的 `.win-overlay` `z-index: 20` 与 `funny-bunny` `.toast` `z-index: 30`）。
  - 视口自适应：`max-width: 440px; width: 100%; max-height: min(84dvh, 540px); overflow-y: auto; -webkit-overflow-scrolling: touch;`，确保在 `844×390` / `667×375` 手机横屏下弹窗内可滚动且不溢出屏幕。
  - 内容结构：
    1. 标题 `#help-title`（如 `《兔子陷阱》怎么玩`）+ 副标题一句话概括玩法目标；
    2. 3–4 条要点列表（每条带简明标签/图标 + 1–2 句说明，涵盖操作方法、模式/难度说明与辅助功能）；
    3. 底部全宽主按钮 `#btn-help-close`（「我知道了」）。
  - 主题适配：
    - 浅色系页面（`funny-bunny`、`memory-match`、`pattern-train`、`listen-qa`）：白底圆角卡片 + 各自主题强调色按钮。
    - `dice`（含 `felt` / `ivory` / `obsidian` 三套桌布主题）：使用基于当前主题 CSS 变量或高对比卡片色（深色背景用深色/亮文字或统一高对比亮卡片配当前主色按钮），确保三套主题下文字对比度均清晰。
    - `whats-missing`（深紫夜幕舞台）：深紫半透明遮罩 + 暖奶油色卡片（呼应魔术盒舞台色调）配金色确认按钮。

### 2.3 开关逻辑与边界保护
- **打开**：点击 `#btn-help` 打开弹窗。
- **关闭**：点击 `#btn-help-close`、点击遮罩空白处（`e.target === elModalHelp`）、或按下 `Escape` 键时关闭弹窗。
- **`whats-missing` 倒计时暂停保护**：在 `whats-missing/index.html` 的 `createAppController` 中增加 `openHelp()` / `closeHelp()` 与 `showHelpModal` 状态：
  - 若打开说明时正处于 `memorize` 记忆倒计时阶段，立即暂停 `memorizeTimerId`（保留当前 `memorizeRemainingSec`）；
  - 关闭说明时若仍处于 `memorize` 且 `memorizeRemainingSec > 0`，继续恢复倒计时；
  - 切换难度或重新开始时自动重置 `showHelpModal = false`。
- **`funny-bunny` 弹窗互斥**：在 `funny-bunny/index.html` 的 `createAppController` 中补充 `openHelp()` / `closeHelp()` 与 `showHelpModal`，打开任一弹窗时其余弹窗保持关闭态。

---

## 3. 各游戏说明文案（对齐实际代码逻辑）

### 3.1 《兔子陷阱》抽牌器 [funny-bunny/index.html](file:///Users/song/Documents/Growth%20Lab/good-idea/funny-bunny/index.html)
- **标题**：`《兔子陷阱》抽牌说明`
- **要点**：
  1. **点击抽牌**：轻触中央牌堆即可翻开一张牌，代替实体桌游卡牌使用。
  2. **牌面含义**：`1步 / 2步 / 3步` 卡表示兔兔向前走对应步数；`萝卜卡牌` 表示转动中间的大萝卜。
  3. **自动重洗**：默认共 48 张（18 张 1 步、12 张 2 步、6 张 3 步、12 张萝卜），抽完后再次点击会自动洗好新一轮。
  4. **顶部按钮**：`🔊` 开关音效、`🔀` 手动提前重洗、`⚙️` 自定义四种牌的数量。

### 3.2 《经典掷骰子》 [dice/index.html](file:///Users/song/Documents/Growth%20Lab/good-idea/dice/index.html)
- **标题**：`《经典掷骰子》玩法说明`
- **要点**：
  1. **点击掷骰**：轻触桌面托盘任意位置即可掷出全部骰子，动画结束后显示点数。
  2. **多颗统计**：下方可切换 `1–6` 颗骰子；2 颗及以上会计算总点数，若全部点数相同还会提示「豹子！」。
  3. **最近记录**：底部保留最近 8 次掷骰结果，方便桌游或口算核对。
  4. **切换桌布**：点击右上角 `🎨` 可在「翡翠桌布 / 暖木象牙 / 暗夜鎏金」三套主题间切换。

### 3.3 《动物翻翻乐》 [memory-match/index.html](file:///Users/song/Documents/Growth%20Lab/good-idea/memory-match/index.html)
- **标题**：`《动物翻翻乐》玩法说明`
- **要点**：
  1. **配对规则**：每次翻开 2 张卡片，若动物相同就配对成功并保持翻开；不同则会合回背面，请记住位置。
  2. **棋盘大小**：支持 `2×3`（3 对）、`3×4`（6 对）、`4×4`（8 对）三种难度（iPad 横屏下 `3×4` 会自动排成 4 列 3 行）。
  3. **单人 vs 亲子 PK**：「单人闯关」记录总步数；「亲子 PK」由红队和蓝队轮流翻牌——**配对成功得分并继续连翻，翻错则换另一队**。
  4. **快捷操作**：右上角 `🔄` 可随时重开一局，`🔊` 控制翻牌音效。

### 3.4 《少了一个魔术盒》 [whats-missing/index.html](file:///Users/song/Documents/Growth%20Lab/good-idea/whats-missing/index.html)
- **标题**：`《少了一个魔术盒》玩法说明`
- **要点**：
  1. **先记住宝贝**：每轮开始有 5 秒记忆时间，记住后也可直接点「我记住啦！🪄」提前开始变魔术。
  2. **找出少掉的**：红色幕布拉合再拉开后，桌上会悄悄少掉 1 件物品，从下方 3 个选项中点出它。
  3. **难度与连对**：顶部可切换 `4个 · 简单`、`5个 · 标准`、`6个 · 挑战`；一次猜对会累计「连对」并刷新「最佳」纪录，点开本说明会暂停记忆倒计时。

### 3.5 《规律小火车》 [pattern-train/index.html](file:///Users/song/Documents/Growth%20Lab/good-idea/pattern-train/index.html)
- **标题**：`《规律小火车》玩法说明`
- **要点**：
  1. **找出缺失车厢**：观察列车从车厢到车头的排列规律，从下方 3 节备选车厢里选出缺少的那一节。
  2. **鸣笛开动**：选对后车厢会自动接上，小火车鸣笛开出并奖励 `⭐ 1` 颗星星；选错可继续再试。
  3. **三种难度**：`AB 简单`（红黄交替等）、`AAB 进阶`（双节重复规律）、`ABC 挑战`（三元素循环或 1-2-3-4 递增），涵盖形状、水果、动物、点数 4 大主题。

### 3.6 《听句答一答》 [listen-qa/index.html](file:///Users/song/Documents/Growth%20Lab/good-idea/listen-qa/index.html)
- **标题**：`《听句答一答》玩法说明`
- **要点**：
  1. **亲子共读听句**：第 1 页先由大人朗读句子（支持点击 `🗣️ 读一遍` 用语音播报），让宝宝记住「谁、和谁、去哪、干什么」等细节。
  2. **翻页答题**：记好后点「我听完啦 · 翻页答题 →」，逐题口头回答再点卡片核对答案；忘了可以点 `👂 再听一遍` 偷看回听。
  3. **难度与星星**：「3要素 · 简单」「4要素 · 进阶」「5要素 · 挑战」对应句子里的关键信息量（每句共 3–4 题），全部答完获得 `⭐ 1` 颗星星（一次全对得 3 颗小星星评价）。

---

## 4. 留给实施者的细节与验证策略

### 4.1 留给实施者的细节
- 各页面弹窗列表行距、徽章圆角、阴影以及按钮内边距按对应页面既有视觉体系微调。
- 键盘 `Escape` 监听在浏览器环境挂载，不破坏 Node VM 纯 JS 单测中无 `document` 的运行环境。

### 4.2 验证策略
1. **自动化单测扩展**：
   - 在 6 个对应测试文件（`tests/portal.test.mjs`、`tests/dice.test.mjs`、`tests/memory-match.test.mjs`、`tests/whats-missing.test.mjs`、`tests/pattern-train.test.mjs`、`tests/listen-qa.test.mjs`）增加测试：
     - 校验页面包含 `#btn-help`、`#modal-help`、`#btn-help-close`、`role="dialog"`、`aria-modal="true"` 及无外部链接；
     - 在 `funny-bunny` 与 `whats-missing` 的控制器单测中实测 `openHelp()` / `closeHelp()` 状态切换及 **`whats-missing` 打开说明时记忆倒计时确实暂停、关闭后才恢复**；
     - 在已有的 browser-mount 测试（如 `memory-match`、`listen-qa`）或新增 DOM 交互校验中验证点击 `#btn-help` 打开、点击关闭/遮罩/ESC 关闭；
   - 运行全量 `node --test tests/*.test.mjs` 确保全部通过。
2. **实机视口弹窗检查**：
   - 本地静态服务启动后，在 `390×844`、`844×390`、`1024×768` 检查各页 `?` 按钮不挤压顶栏，弹窗打开后居中清晰且在 `844×390` 矮横屏下不溢出屏幕、可正常关闭。
