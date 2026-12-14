# iPad 横屏自适应设计文档

**日期**：2026-12-14  
**状态**：待确认  
**适用范围**：`index.html` 与已上线的 6 个独立单页工具（`funny-bunny`、`dice`、`memory-match`、`whats-missing`、`pattern-train`、`listen-qa`）

---

## 1. 背景与目标

### 1.1 现状问题
- 合集首页 [index.html](file:///Users/song/Documents/Growth%20Lab/good-idea/index.html) 已具备基础响应式能力（`max-width: 820px`，`640px` 以上为 2 列），但在 iPad 横屏（`1024×768` 至 `1366×1024`）下仍有较多左右留白，6 张工具卡片在 2 列下需要纵向滚动。
- 已上线的 6 个子工具（`funny-bunny`、`dice`、`memory-match`、`whats-missing`、`pattern-train`、`listen-qa`）全部将 `.app-shell` 锁死在 `max-width: 480px; height: 100dvh;`，且内部卡牌、骰子、物品卡、火车车厢、插画图标和网格行列都带有面向窄屏手机的硬上限（如卡牌限宽 `390px`、`3×4` 竖向棋盘、车厢限宽 `56–72px`）。在 iPad 横屏下画面只占屏幕中间一条，两侧留白过大、视觉偏小。

### 1.2 设计目标
1. **保持现有操作分区不变**：所有子工具严格保留既有的「顶栏 → 中间主舞台 → 底部控制 / 选项 / 记录区」纵向操作顺序，不引入侧边栏或左右分栏，保证家长和孩子的肌肉记忆一致。
2. **iPad 横屏饱满舒适**：针对 iPad 横屏（全屏及常见 Safari 工具栏高度）按每个工具的内容形态分段放宽壳层宽度，并解除或提高舞台内部元素尺寸上限。
3. **不破坏现有体验**：手机竖屏保持原样；手机横屏（短高度场景）不触发平板大尺寸规则导致溢出；iPad 竖屏与 Safari 分屏窄窗也获得温和加宽过渡。
4. **纯静态零依赖**：保持各页面单文件 HTML、零外部资源、既有 DOM ID / 存储键 / 游戏引擎接口完全不变。

### 1.3 非目标与反向目标
- **不包含 `orbit-sling`**：尚未在首页启用的 [orbit-sling/index.html](file:///Users/song/Documents/Growth%20Lab/good-idea/orbit-sling/index.html) 逻辑世界宽度写死为 `WORLD_WIDTH = 390`，本次不修改其布局或物理边界。
- **不做无上限全屏拉伸（Anti-goal）**：不在 12.9 寸 iPad 横屏把单张卡牌或 3 选 1 按钮拉满 1300px 导致控件扁平、手指扫视跨度过大。
- **不改游戏核心逻辑**：不修改洗牌、物理、计数、题库、音效与 `localStorage` 持久化逻辑。

---

## 2. 备选方案与选型

| 方案 | 做法 | 优点 | 缺点 | 结论 |
| --- | --- | --- | --- | --- |
| **方案 A：按工具特性分段放宽 + 舞台内部适配** | 保留上下分区，按工具形态分别设置横屏上限（首页 `1120px` 3 列、横向/网格型工具 `860–960px`、单卡类 `680px`），同步放大内部元素、`3×4 → 4×3` 重排及修正 SVG 拉伸 | 比例协调、大屏清晰易点、不同内容不过度失调 | 需逐页微调 CSS 断点与 `pattern-train` 背景 SVG | **采用** |
| **方案 B：全屏拉满（92%–100% 宽度）** | 6 个工具统一放开宽度铺满 iPad 整个视口 | 完全消除两侧留白 | 12.9 寸屏上底栏、选项按钮和单卡页面被拉得过宽分散 | 放弃 |
| **方案 C：仅统一改外框 `max-width`** | 只放大 `.app-shell` 到约 `720px`，不动内部限制 | 改动最少 | 内部元素仍被 `390px`/`122px`/`3×4` 锁死，且火车背景太阳会拉扁，改善有限 | 放弃 |

---

## 3. 全局约束与断点策略

所有页面继续保留 `<meta name="viewport" ... viewport-fit=cover">`、`100dvh` 视口约束、`touch-action: manipulation`、`prefers-reduced-motion` 支持与安全区 `env(safe-area-inset-*)`。

### 3.1 统一断点分层
采用移动优先（Mobile-First）级联覆盖，所有新增媒体查询**必须置于既有 `@media (max-height: 660px/670px)` 规则之后**（防止 iPad 横屏打开较多 Safari 工具栏导致高度落在 `620–670px` 时被旧短屏规则反向缩小），避免大屏手机横屏（如 `932×430`）误触发平板大号布局：
1. **默认样式（手机竖屏 / 小分屏）**：保留现有 `480px` 单栏样式不变。
2. **平板竖屏 / iPad 分屏半窗**：
   `@media (min-width: 600px) and (min-height: 620px)`
   将子工具 `.app-shell` 温和放宽至 `max-width: 600px–620px`（`funny-bunny` 为 `580px`），改善 iPad 竖屏和 12.9 寸 50/50 分屏体验。
3. **iPad 横屏主断点**：
   `@media (orientation: landscape) and (min-width: 768px) and (min-height: 540px)`
   覆盖全系 iPad 横屏（含 iPad mini `1133×744`、标准/Air `1024×768`~`1194×834`、Pro 12.9" `1366×1024`，且扣除 Safari 标签栏/书签栏后可用高度仍 `>= 540px`），同时通过 `min-height: 540px` 排除高度仅 `375–430px` 的手机横屏。

---

## 4. 各页面详细设计

### 4.1 合集首页 [index.html](file:///Users/song/Documents/Growth%20Lab/good-idea/index.html)
- 保留现有 `640px` 2 列规则，新增 `@media (orientation: landscape) and (min-width: 900px) and (min-height: 540px)`（以及宽屏桌面 `min-width: 960px` 兼容）：
  - `.page-shell`：`max-width: 1120px`，`padding` 适度放宽。
  - `.projects-grid`：`grid-template-columns: repeat(3, minmax(0, 1fr))`，使 6 张活跃工具卡片正好排成 **2 行 × 3 列**。
  - `.placeholder-card`（第 7 张占位卡片）：在 3 列下设置 `grid-column: 1 / -1; flex-direction: row; align-items: center; justify-content: space-between;`，以横向条状横跨底部，避免第 3 行出现孤立 1/3 卡片。

### 4.2 《兔子陷阱》抽牌器 [funny-bunny/index.html](file:///Users/song/Documents/Growth%20Lab/good-idea/funny-bunny/index.html)
- 壳层：平板竖屏/分屏 `max-width: 580px`；iPad 横屏 `max-width: 680px`（单卡内容克制放宽，保持视觉集中）。
- 牌面尺寸：iPad 横屏下将 `.card-button` 宽度上限从 `390px` 放宽至 `520px`：
  `width: min(76vw, 520px, calc((100dvh - 236px - env(safe-area-inset-top) - env(safe-area-inset-bottom)) * 260 / 320 + 20px));`
- 细节微调：`.card-frame` 圆角与内边距适度增大（`border-radius: 30px; padding: 14px;`），`.card-title-badge`、`.card-sub-text`、`.tap-hint` 字号微增，弹窗 `.modal-panel` 放宽至 `max-width: 420px`。

### 4.3 《经典掷骰子》 [dice/index.html](file:///Users/song/Documents/Growth%20Lab/good-idea/dice/index.html)
- 壳层：平板竖屏/分屏 `max-width: 600px`；iPad 横屏 `max-width: 860px`。
- 骰盘：在 iPad 横屏放开 `.dice-tray-btn` 的 `max-height: 580px` 限制（改为 `max-height: 760px`），让桌面托盘充分利用垂直空间。
- 骰子尺寸与排列（保持 1–3 颗横排、4 颗 `2×2`、5–6 颗 `3×2`）：
  - `data-count="1"`：`--die-size: min(196px, 24vw, 32dvh)`
  - `data-count="2"`：`--die-size: min(168px, 21vw, 28dvh); --arena-gap: 32px`
  - `data-count="3"`：`--die-size: min(142px, 18vw, 26dvh); --arena-gap: 28px; max-width: none`
  - `data-count="4"`：`--die-size: min(132px, 17vw, 21dvh); --arena-gap: 26px`（保持 `2×2` 限宽公式）
  - `data-count="5"], [data-count="6"`：`--die-size: min(124px, 16vw, 20dvh); --arena-gap: 22px`（保持 `3×2` 限宽公式）
- 底栏：`.count-btn` 放大至 `width: 48px; height: 38px; font-size: 15px;`，`.history-bar` 与 `.result-banner` 字号同步适度放大。

### 4.4 《动物翻翻乐》 [memory-match/index.html](file:///Users/song/Documents/Growth%20Lab/good-idea/memory-match/index.html)
- 壳层：平板竖屏/分屏 `max-width: 620px`；iPad 横屏 `max-width: 900px`。
- **棋盘横屏重排（纯 CSS，不改动 JS `GRID_CONFIGS` 以兼容既有单测）**：
  - `data-grid="2x3"`：已是 3 列 2 行，放宽 `max-width: min(100%, 760px); max-height: min(100%, 520px); gap: 16px;`。
  - `data-grid="3x4"`：在 iPad 横屏断点下直接覆盖网格模板为 **4 列 × 3 行**：
    `grid-template-columns: repeat(4, minmax(0, 1fr)); grid-template-rows: repeat(3, minmax(0, 1fr));`
    并放宽为 `max-width: min(100%, 860px); max-height: min(100%, 600px); gap: 14px;`。
  - `data-grid="4x4"`：`max-width: min(100%, 720px); max-height: min(100%, 640px); gap: 11px;`（避免过宽导致卡牌扁平）。
- 卡牌内部：解除 `.animal-art` 的 `90px` 死上限（提升至 `124px`），`.card-label` 放大至 `clamp(13px, 1.8vw, 18px)`（`2×3` 与 `4×4` 对应按比例微调），`.seg-btn` 增大触控内边距，胜利弹窗 `.win-card` 放宽至 `max-width: 400px`。

### 4.5 《少了一个魔术盒》 [whats-missing/index.html](file:///Users/song/Documents/Growth%20Lab/good-idea/whats-missing/index.html)
- 壳层：平板竖屏/分屏 `max-width: 620px`；iPad 横屏 `max-width: 920px`。
- 舞台物品网格（兼顾记忆/揭晓态 `4/5/6` 项与猜谜态 `3/4/5` 项）：
  - `data-count="3"` 与 `data-count="4"`（4 项模式全流程及 5 项猜谜态）：改为单行横向居中排布（`data-count="3"` 单张 `width: calc(30% - 14px); max-width: 220px;`；`data-count="4"` 单张 `width: calc(25% - 14px); max-width: 196px;`；`height: clamp(132px, 24dvh, 210px)`）。
  - `data-count="5"` 与 `data-count="6"`：排成平衡 3 列两行（`width: calc(33.33% - 14px); max-width: 210px; height: clamp(102px, 18dvh, 176px);`，确保 `1024×660` 扣栏高度下两行依然不溢出）。
- 图标与底部托盘：`.item-art, .choice-art` 提升至 `clamp(68px, 9.5dvh, 96px)`；`.choice-grid` 限宽 `720px` 居中，`.choice-btn` `min-height: 116px`，`.primary-action-btn` 限宽 `520px` 居中防止按钮过宽。

### 4.6 《规律小火车》 [pattern-train/index.html](file:///Users/song/Documents/Growth%20Lab/good-idea/pattern-train/index.html)
- 壳层：平板竖屏/分屏 `max-width: 620px`；iPad 横屏 `max-width: 960px`。
- 火车车厢放大（在宽舞台上横向舒展）：
  - `data-car-count="4"`：`--car-w: clamp(78px, 10vw, 118px); --loco-w: clamp(94px, 12vw, 140px);`
  - `data-car-count="5"`：`--car-w: clamp(68px, 9vw, 106px); --loco-w: clamp(82px, 11vw, 128px);`
  - `data-car-count="6"`：`--car-w: clamp(58px, 8vw, 94px); --loco-w: clamp(72px, 9.6vw, 114px);`
- **背景与轨道 SVG 抗拉伸修正**（同时改善竖屏和宽屏比例）：
  - 将 `.scenery-svg` 拆分为两层：草地山丘保留 `preserveAspectRatio="none"` 全宽铺满；太阳与云朵移入独立的顶部对齐 `<svg class="scenery-sky" viewBox="0 0 800 180" preserveAspectRatio="xMidYMin meet">`，保证宽屏下太阳始终保持正圆、云朵不被压扁。
  - 将 `.track-bed svg` 扩展为更宽画幅并设置 `preserveAspectRatio="xMidYMid slice"`（加密枕木序列），防止宽屏下枕木被拉宽。
- 底部交互区：`.choice-grid` 与 `.tier-bar` 均限宽 `740px` 居中，`.choice-btn` `min-height: 112px`，`.choice-btn svg` 放大至 `min(124px, 13vw)`，`.tier-btn` 高度 `44px`。

### 4.7 《听句答一答》 [listen-qa/index.html](file:///Users/song/Documents/Growth%20Lab/good-idea/listen-qa/index.html)
- 壳层：平板竖屏/分屏 `max-width: 620px`；iPad 横屏 `max-width: 900px`。
- 绘本卡片（保持正反面 3D 翻页与内部结构）：
  - `.book-page` 增加内边距（`22px 26px 24px`）和圆角（`32px`）。
  - 正面（听句子）：`.ear-hero` 放大至 `clamp(124px, 16dvh, 170px)`；`.sentence-bubble` 限宽 `720px` 居中并加大内边距；`.sentence-text` 放大至 `clamp(25px, 3vw, 33px)`；`.primary-cta` 限宽 `520px` 居中且 `min-height: 64px`。
  - 背面（问答与总结）：`.question-box` 与 `.question-text` 同步放大（`clamp(22px, 2.7vw, 30px)`）；`.options-grid` 间距增至 `16px`；`.option-icon-wrap` 放大至 `clamp(78px, 11dvh, 112px)`；`.option-label` 放大至 `clamp(16px, 2vw, 22px)`；`.summary-recap` 限宽 `680px`。

---

## 5. 留给实施者的边界与验证方案

### 5.1 留给实施者决定的细节
- 具体过渡圆角、阴影微调、弹窗内边距以及各断点内的具体 `gap`/`padding` 数值微调（保证视觉均衡与无溢出）。
- 各页面内部如存在小号提示文字或徽章的字号微调（如 `.status-pill`、`.stage-title`、`@media (max-height: 660px/670px)` 的互斥范围，确保不会在 iPad 横屏中误覆盖）。

### 5.2 验证策略
1. **自动化回归测试**：运行 `node --test tests/*.test.mjs`，确保全部 56 项现有测试通过，并补充针对新布局断点的结构断言测试（校验各页面包含 iPad 横屏断点且不破坏 `100dvh`、无外部链接、`.card-inner` 等回归守卫）。
2. **真机比例浏览器验证**（本地启动静态服务并用无头/内置浏览器截图检查）：
   - iPad 标准横屏 `1024×768`（含扣除浏览器栏后的 `1024×660`）
   - iPad Pro 横屏 `1366×1024`
   - iPad Safari 分屏半窗 `507×768` 与 iPad 竖屏 `768×1024`
   - 手机竖屏 `390×844` 与手机横屏 `844×390`（验证不溢出且手机横屏不误触平板规则）
