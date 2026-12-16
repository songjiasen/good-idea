# 三款儿童益智游戏「难度升档与积分惩罚系统」设计文档

**日期**：2026-12-16  
**状态**：待确认  
**适用范围**：[memory-match/index.html](file:///Users/song/Documents/Growth%20Lab/good-idea/memory-match/index.html)（动物翻翻乐）、[whats-missing/index.html](file:///Users/song/Documents/Growth%20Lab/good-idea/whats-missing/index.html)（少了一个魔术盒）、[pattern-train/index.html](file:///Users/song/Documents/Growth%20Lab/good-idea/pattern-train/index.html)（规律小火车）、合集首页 [index.html](file:///Users/song/Documents/Growth%20Lab/good-idea/index.html) 文案及对应测试文件

---

## 1. 背景、意图与目标

### 1.1 现状问题
1. **整体难度偏低**：三款益智游戏原面向低龄启蒙，最高难度上限较低——翻翻乐最高仅 `4×4`（8 对）、魔术盒最多仅 6 个物品且固定 5 秒记忆与 3 选 1、规律小火车最高仅为 `ABC` 6 节或 `1-2-3-4` 3 选 1。
2. **试错零惩罚、可盲点过关**：
   - 翻翻乐单人模式只计步数且过关恒给 3 颗星，PK 模式翻错只换边不扣分；
   - 魔术盒猜错只把错误按钮变灰，继续乱点直至点对依然算过关；
   - 规律小火车选错只灰掉错误车厢，点到正确答案照样奖励 `⭐ +1`。

### 1.2 设计目标
1. **难度整体上移一阶**：三款游戏均将**原最高难度降为新的最简单档**，在其上新增两档更高难度（进阶、挑战），从信息容量、推理深度和干扰项数量三个维度真实拉开差距。
2. **引入统一的“扣分 + 断连击 + 准确率星级”积分惩罚体系**：选错立即倒扣分并清零连击，大幅压缩瞎点试错的收益（在魔术盒和小火车中盲猜试错甚至会导致单题净负分且无法获得星级奖励），同时保留能答完当前关卡的柔和游戏体验。
3. **保持单文件零依赖与全终端适配**：继续维持每款游戏独立的单 HTML 文件、零外部脚本/样式/图片 URL、`100dvh` 不滚动及手机竖屏/横屏、iPad 横竖屏布局兼容，平稳迁移旧版 `localStorage` 配置。

### 1.3 非目标与反向目标
- **不做血条归零直接 Game Over 重来（Anti-goal）**：按用户确认的方案 A，采用积分惩罚、断连击与低星评定，不在单次或数次失误后强制踢回第一关。
- **不抽离公共外部 JS 模块**：禁止引入跨文件 `shared/*.js` 引用，以免破坏仓库的单文件独立性与现有离线/子路径约束。
- **不修改其余工具**（`funny-bunny`、`dice`、`listen-qa`、`orbit-sling`）。

---

## 2. 备选方案与选型

| 方案 | 做法 | 优点 | 缺点 | 结论 |
| --- | --- | --- | --- | --- |
| **方案 1：单文件内难度升阶 + 扩充图库/备选项 + 连击扣分体系** | 各游戏各自扩展到 12–16 种 SVG 素材、新增高阶题型并把 3 选 1 扩到 4–6 选 1，同时在各自引擎中落地统一的连击加分、错误倒扣分与星级评定 | 真正提升观察与逻辑难度，彻底堵死 3 选 1 瞎点白拿星，保留柔和过关体验，且兼容全终端尺寸 | 需补充多套矢量素材并重构三套引擎状态、响应式网格及单元测试 | **采用** |
| **方案 2：仅压缩时间 + 扣光爱心淘汰** | 不扩充动物/物品图库和备选项数，只把倒计时压到 1–2 秒并限制 1–2 次失误即重开 | 无需画新插画和改选项网格 | 3 选 1 依然极易盲猜，且重复 8 个动物/10 个物品易腻，挫败感偏强 | 放弃 |
| **方案 3：抽离公共外部计分库 `shared/scoring.js`** | 三个游戏通过 `<script src="../shared/scoring.js">` 共享一套得分函数 | 计分逻辑无需重复编写 | 违反单文件独立约束，直接被仓库零外部脚本门禁拦截 | 放弃 |

---

## 3. 统一积分与惩罚规则总览

三款游戏共享同一套直觉一致的规则语义（数值按各自单局节奏校准）：
1. **得分下限保护**：个人/队伍当前积分 `score`（与最高分 `bestScore`）最低保底为 `0` 分，不会出现负数显示。
2. **错误即时惩罚**：每次翻错/猜错立即扣除对应惩罚分，并**清空当前连击 `streak` / `combo`**。
3. **瞎点不赚反亏**：
   - 在 **魔术盒** 和 **小火车** 这类“排除法选择题”中，只要本轮出现过失误，过关基础分折减为 `30%`（且魔术盒重置连对、小火车不发 `⭐`）；结合每错一次扣除的惩罚分，哪怕仅失误 1 次、单题净收益也严格为负数（`< 0` 分），彻底消除“瞎点试错还能净涨分”的漏洞。
   - 在 **翻翻乐** 中，每次翻错倒扣分并清零连对倍率，且单人模式最终星级严格按总步数与总对数的比值（准确率）评定 1–3 星，盲翻会掉至 1 星且几乎无净得分。
4. **最高分持久化**：三款游戏在各自既有 `localStorage` 键中新增 `bestScore`（非负整数，默认 `0`）保存历史最高分。其中翻翻乐为整局完成结算时刷新 `bestScore`，魔术盒与小火车为每道完整小题过关时刷新 `bestScore`。

---

## 4. 各游戏详细设计

### 4.1 《动物翻翻乐》 [memory-match/index.html](file:///Users/song/Documents/Growth%20Lab/good-idea/memory-match/index.html)

#### 4.1.1 难度分档与旧档迁移
- **新三档定义**（原最高档 `4x4` 变为新最简单档）：
  - `4x4`（按钮文案 `4×4`）：4 列 × 4 行，**8 对（16 张）** — 新「简单」默认档
  - `4x5`（按钮文案 `4×5`）：4 列 × 5 行，**10 对（20 张）** — 新「进阶」档
  - `4x6`（按钮文案 `4×6`）：4 列 × 6 行，**12 对（24 张）** — 新「挑战」档
- **`DEFAULT_GRID_ID`**：改为 `'4x4'`。
- **旧配置迁移**：`safeLoadConfig` 读取到旧版 `'2x3'` 或 `'3x4'` 时自动回落至 `'4x4'`，同时保留既有 `playerMode`、`soundEnabled` 与新增 `bestScore`。

#### 4.1.2 动物图库扩充（8 → 12 种）
在现有 8 种动物（`cat`、`dog`、`bunny`、`bear`、`frog`、`duck`、`pig`、`dino`）基础上新增 4 种动物，保证每种拥有**严格唯一的 `bgColor`**、独立轮廓与中文名称：
1. `panda`（熊猫）：`bgColor: '#f1f5f9'`, `borderColor: '#64748b'`, `accentColor: '#334155'`
2. `fox`（狐狸）：`bgColor: '#fed7aa'`, `borderColor: '#f97316'`, `accentColor: '#c2410c'`
3. `lion`（狮子）：`bgColor: '#fef3c7'`, `borderColor: '#d97706'`, `accentColor: '#92400e'`
4. `owl`（猫头鹰）：`bgColor: '#ede9fe'`, `borderColor: '#8b5cf6'`, `accentColor: '#6d28d9'`

#### 4.1.3 积分、连击与星级规则
按棋盘档位设定单对基础分与翻错扣分：

| 棋盘 | 总对数 | 配对基础分 | 连对递增奖励（每次） | 翻错扣分 | 3 星步数上限 | 2 星步数上限 |
| --- | --- | --- | --- | --- | --- | --- |
| `4x4` | 8 对 | `+20` | `+10 × (combo - 1)` | `-5` | `<= 14` 步 | `<= 18` 步 |
| `4x5` | 10 对 | `+25` | `+10 × (combo - 1)` | `-8` | `<= 17` 步 | `<= 23` 步 |
| `4x6` | 12 对 | `+30` | `+10 × (combo - 1)` | `-10` | `<= 20` 步 | `<= 27` 步 |

- **单人模式（`solo`）**：
  - 状态新增 `score`（初始 `0`）、`combo`（初始 `0`）、`mistakes`（初始 `0`）、`bestScore`（来自存储，**仅在整局全部配对完成 `isComplete === true` 且 `score > bestScore` 时刷新并持久化**，同时记录 `isNewRecord` 标志供结算弹窗使用，避免中途翻对刷高分后又弃局或后续扣分产生虚高纪录）、`starRating`（过关时按步数计算 `3 / 2 / 1`）。
  - 配对成功：`combo += 1`、`score += basePair + (combo - 1) * 10`。
  - 翻错：`combo = 0`、`mistakes += 1`、`score = Math.max(0, score - mismatchPenalty)`。
  - **界面展示**：
    - 顶栏 `#status-text`：`剩 X 对 · Y 分`（过关后 `完成 · Y 分`）；
    - `#solo-banner`：左侧显示即时反馈（如 `连续配对 ×3！+40 分`、`翻错啦 -5 分，记住位置哦`），右侧徽章展示当前 `最高 Z 分` 与进度 `matched/total 对`；
    - 胜利浮层 `#win-overlay`：动态显示实际星数（`⭐` / `⭐⭐` / `⭐⭐⭐`）、`总得分`、`步数 / 失误次数`，破纪录时提示 `🎉 新纪录！`。
- **亲子 PK 模式（`pk`）**：
  - `scores` 改为两队积分 `[0, 0]`，同步保留 `pairCounts: [0, 0]` 与 `teamCombos: [0, 0]`。
  - 配对成功：当前队 `pairCounts[p] += 1`、`teamCombos[p] += 1`、`scores[p] += basePair + (teamCombos[p] - 1) * 10`，继续连翻。
  - 翻错：当前队 `teamCombos[p] = 0`、`scores[p] = Math.max(0, scores[p] - mismatchPenalty)`，切换至对方队伍。
  - 胜负判定：全部配对完成时比较 `scores[0]` 与 `scores[1]`（而非仅比配对数），高分获胜，同分判平。记分板卡片显示 `红队 135分 (5对)`；PK 胜利结算不刷新单人 `bestScore`。

#### 4.1.4 多端网格布局适配
- **手机竖屏（默认）**：`4x4`（4×4）、`4x5`（4×5）、`4x6`（4×6）；针对 `4x5`、`4x6` 缩小 `gap`（`6px`/`5px`）、圆角（`12px`/`11px`）与 `.card-label` 字号，保持卡片和 SVG 在 `100dvh` 内不裁剪。
- **手机/矮屏横屏（`@media (orientation: landscape) and (max-height: 539px) and (min-width: 560px)`）**：
  - `4x4`：8 列 × 2 行；
  - `4x5`：10 列 × 2 行（保持竖向卡牌比例不压扁）；
  - `4x6`：8 列 × 3 行（`max-width: 860px; max-height: 310px; gap: 5px;`）。
- **iPad 横屏（`@media (orientation: landscape) and (min-width: 768px) and (min-height: 540px)`）**：
  - `4x4`：4 列 × 4 行（`max-width: 720px`）；
  - `4x5`：自动重排为 **5 列 × 4 行**（`max-width: 820px; max-height: 620px; gap: 10px;`）；
  - `4x6`：自动重排为 **6 列 × 4 行**（`max-width: 880px; max-height: 600px; gap: 9px;`）。

---

### 4.2 《少了一个魔术盒》 [whats-missing/index.html](file:///Users/song/Documents/Growth%20Lab/good-idea/whats-missing/index.html)

#### 4.2.1 难度分档与旧档迁移
- **新三档定义**（原最高 `6 个` 变为新最简单档）：

| 档位 ID (`itemCount`) | 按钮文案 | 展示物品数 | 记忆时间 | 备选区选项数 (`choiceCount`) |
| --- | --- | --- | --- | --- |
| `6` | `6个 · 简单` | 6 件 | `5 秒` | 3 选 1 |
| `8` | `8个 · 进阶` | 8 件 | `4 秒` | 4 选 1 |
| `10` | `10个 · 挑战` | 10 件 | `4 秒` | 6 选 1 |

- **`VALID_ITEM_COUNTS`**：改为 `[6, 8, 10]`；**`DEFAULT_ITEM_COUNT`**：改为 `6`。
- **倒计时按档读取**：控制器在 `beginMemorizePhase()` 与每轮显示时，根据当前 `itemCount` 的配置（`5s / 4s / 4s`）设置 `memorizeTotalSec` 与 `memorizeRemainingSec`。
- **旧配置迁移**：`safeLoadConfig` 读取到旧版 `4` 或 `5` 时自动映射到 `6`，保留 `soundEnabled`、`bestStreak` 并补齐 `bestScore`（默认 `0`）。

#### 4.2.2 物品图库扩充（10 → 16 种）
在挑战档中，台上展示 `10` 件 + 备选区需 `5` 个**未上台**的干扰项，最少需要 `15` 种物品。在现有 10 种（`apple`、`banana`、`car`、`ball`、`sun`、`cake`、`rocket`、`flower`、`umbrella`、`icecream`）基础上新增 **6 种**独特插画：
- `star`（小星星）、`robot`（机器人）、`crown`（小皇冠）、`train`（小火车）、`butterfly`（花蝴蝶）、`clock`（小闹钟），各自配独立柔和底色 `tint`、边框 `border` 与唯一内联 SVG。

#### 4.2.3 积分与惩罚规则
| 档位 | 猜对基础分 | 首次猜对连对奖励 | 每次猜错即时扣分 | 本轮有错时猜对结算分（30%） |
| --- | --- | --- | --- | --- |
| `6` 个 | `+30` | `+10 × min(streak - 1, 5)` | `-15` | `+9`（净 `-6` 起） |
| `8` 个 | `+50` | `+10 × min(streak - 1, 5)` | `-20` | `+15`（净 `-5` 起） |
| `10` 个 | `+80` | `+10 × min(streak - 1, 5)` | `-25` | `+24`（净 `-1` 起） |

- **惩罚逻辑**：
  - 每次选错立即 `score = Math.max(0, score - penalty)`，标记 `hadMistakeThisRound = true` 并清空连对（`streak = 0`）。
  - 在结果揭晓阶段（`reveal`）：若本轮 0 失误（`wrongGuesses.length === 0`），得 `base + comboBonus`（并附带 `⭐⭐⭐` 评级）；若本轮失误 1 次得 `⭐⭐`、失误 2 次及以上得 `⭐`，且只得 `Math.floor(base * 0.3)`（`9 / 15 / 24` 分，严格低于单次扣分 `15 / 20 / 25`）。
  - 状态新增 `score`、`bestScore`、`lastRoundDelta`（本轮最终加分或最近扣分值，用于在托盘区给出清晰数字反馈，如 `猜错 -20 分！再想想少的是谁？` 或 `一次猜中！+60 分（连对 2）`）。
  - 切换难度或点击重新开始（`handleRestart`）时：`roundNumber = 1`、`score = 0`、`streak = 0`、`roundsSolved = 0`，保留 `bestStreak` 与 `bestScore`；破纪录时立即持久化 `bestScore`。
- **顶栏展示**：`#status-round` 显示 `第 X 轮 · Y 分`（或 `第 X 轮 · Y 分 · 连对 Z` 视宽度自适应省略），`#status-best` 显示 `最高 W 分`。

#### 4.2.4 多物品与多选项布局适配
- **舞台区 `.items-stage`**：
  - `data-count="5"` / `"6"`：3 列 × 2 行；
  - `data-count="7"` / `"8"`（8 个记忆或 9 个选 8）：4 列 × 2 行（`width: calc(25% - 8px); max-width: 108px;`）；
  - `data-count="9"` / `"10"`（10 个记忆或 9 个猜测）：手机竖屏采用 4 列 × 3 行（`height: clamp(66px, 11.2dvh, 92px)`），iPad 横屏与宽屏（`>= 768px`）采用 5 列 × 2 行（`width: calc(20% - 10px)`）；手机矮横屏（`max-height: 500px`）采用 5 列 × 2 行压缩卡片高度，避免溢出。
- **底部选项区 `.choice-grid`**：
  - 通过 `data-choice-count="3 | 4 | 6"` 控制：
    - `3`：3 列 × 1 行；
    - `4`：4 列 × 1 行；
    - `6`：手机竖屏 **3 列 × 2 行**（按钮紧凑 `min-height: 66px`，图标 `40px`），iPad 横屏 **6 列 × 1 行**（或 `3×2` 视高度适配：在 `max-height: 645px` 矮 iPad 横屏中改为 6 列 × 1 行省出垂直空间给舞台）。

---

### 4.3 《规律小火车》 [pattern-train/index.html](file:///Users/song/Documents/Growth%20Lab/good-idea/pattern-train/index.html)

#### 4.3.1 难度分档与题型升级
**新三档定义**（原 `hard` 降为新 `easy`）：
- **`easy`（`ABC 基础` · 3 选 1）**：
  - 题型：`ABC`（6 节三元素循环）、`COUNT_1234`（4 节 `dot-1..4`）、`AABB`（6 节双节重复）。
- **`medium`（`四元进阶` · 4 选 1）**：
  - 题型（全部保证**从可见车厢即可唯一确定答案**）：
    1. `ABCD`（6 节：`[A, B, C, D, A, B]`，缺失位 `4` 或 `5`，前 4 节已完整给出 A-B-C-D）；
    2. `AABBCC`（6 节：`[A, A, B, B, C, C]`，缺失位 `1`、`3` 或 `5`）；
    3. `MIRROR_ABCBA`（5 节回文：`[A, B, C, B, A]`，缺失位 `3` 或 `4`）与 `MIRROR_ABCCBA`（6 节回文：`[A, B, C, C, B, A]`，缺失位 `4` 或 `5`）；
    4. `COUNT_DOWN`（5 节倒数：`[dot-5, dot-4, dot-3, dot-2, dot-1]` 或 `[dot-6, dot-5, dot-4, dot-3, dot-2]`，缺失位 `2`、`3` 或 `4`）。
- **`hard`（`推理挑战` · 6 选 1）**：
  - 题型（全部逻辑唯一无二义性）：
    1. `STEP_2`（等差跳步数数，4 节）：`[dot-1, dot-3, dot-5, dot-7]`、`[dot-2, dot-4, dot-6, dot-8]`、`[dot-8, dot-6, dot-4, dot-2]`（缺失位 `2` 或 `3`）；
    2. `GROW_123`（递增重复数，6 节：`[A, B, B, C, C, C]`，1 个 A、2 个 B、3 个 C，缺失位 `1`、`3` 或 `5`）；
    3. `DUAL_ATTR`（**颜色 × 形状双属性复合周期**，6 节）：从 3 种颜色（红 `#ef4444`、蓝 `#3b82f6`、黄 `#eab308`）× 3 种形状（圆 `circle`、星 `star`、三角 `tri`）组成的 9 个双属性 Token 中生成——颜色按周期 3 循环（如红→蓝→黄→红→蓝→黄），形状按周期 2 交替（如圆→星→圆→星→圆→星），缺失位取 `4` 或 `5`（前 4 节已同时唯一锁定颜色周期 3 与形状周期 2）；**6 个备选项必含同色异形与同形异色干扰项**，堵死单靠看颜色或单靠看形状蒙对！

#### 4.3.2 主题与图库扩充
- 现有 `shapes`、`fruits`、`animals` 三个主题各从 4 个元素扩至 **6 个元素**（支持 `4 选 1` 与 `6 选 1` 同主题干扰项）：
  - `shapes` 新增：`purple-diamond`（紫菱形）、`orange-hex`（橙六边形）
  - `fruits` 新增：`orange`（橙子）、`strawberry`（草莓）
  - `animals` 新增：`bunny`（小兔）、`panda`（熊猫）
- `dots` 主题从 `dot-1..4` 扩至 **`dot-1..dot-8`**（清晰骰子点阵布局）。
- 新增 `dual`（双属性工坊）主题：3 色 × 3 形共 **9 个复合 Token**（如 `dual-red-circle`、`dual-blue-star` 等），供 `hard` 档 `DUAL_ATTR` 题型使用。

#### 4.3.3 积分、星星与惩罚规则
| 档位 | 首次答对基础分 | 连对递增奖励 | 每次选错扣分 | 有错后答对得分（30%） | 完美星星奖励 |
| --- | --- | --- | --- | --- | --- |
| `easy` | `+20` | `+10 × min(streak - 1, 5)` | `-10` | `+6`（净 `-4` 起，无星） | `⭐ +1` |
| `medium` | `+35` | `+10 × min(streak - 1, 5)` | `-15` | `+10`（净 `-5` 起，无星） | `⭐ +1` |
| `hard` | `+50` | `+10 × min(streak - 1, 5)` | `-20` | `+15`（净 `-5` 起，无星） | `⭐ +1` |

- **惩罚闭环**：
  - 选错立即 `score = Math.max(0, score - penalty)`、`streak = 0`，提示文案立即反馈 `选错啦 -15 分，再仔细观察规律！`（`#prompt-pill` 短暂高亮警示态），且该题随后答对**不发 `⭐` 星星**、基础分降为 `Math.floor(base * 0.3)`（`6 / 10 / 15` 分，严格低于扣分）。
  - 只有一次答对才增加 `stars`（`+1`）、累计 `streak` 并获取完整加分；破纪录时更新并持久化 `bestScore`。
  - **切档与跳过防刷分规则（设计拍板）**：切换难度（`changeTier`）时重置当前积分 `score = 0` 与连击 `streak = 0`（保留累计 `stars` 与 `bestScore`），与魔术盒保持一致，防止在简单档攒满 5 连击后切到挑战档白拿首题高倍分；点击右上角 `🔄 换一列`（`nextTrain`）若当前题尚未答对（`status === 'playing'`），**清零 `streak = 0`**（防止跳过难题保连击），若已答对正在离场动画中则保留连击。
- **界面与存储**：
  - 顶栏 `#status-pill` 展示 `第 X 列 · Y 分 · ⭐ Z`（窄屏 `<= 400px` 紧凑字号防截断），并在 `#theme-chip` 或舞台副标签提示当前 `连对 ×N` / `最高 W 分`。
  - 底部 `.choice-grid` 通过 `data-choice-count="3 | 4 | 6"` 自适应：3 选 1（3 列）、4 选 1（4 列）、6 选 1（手机竖屏 3 列 × 2 行，`min-height: 62px`，iPad 横屏 6 列 × 1 行）。
  - `pattern_train_config_v1` 新增 `bestScore`（默认 `0`），并兼容读取旧版配置（无 `bestScore` 时平滑补 `0`）。

---

## 5. 辅助更新（说明弹窗与首页文案）

1. **三款游戏的 `?` 说明弹窗**：同步更新难度名称、新增规则（如双属性规律、镜像对称）、备选项数量与最新积分/扣分/连击/星级机制，保证文案与真实代码 100% 一致。
2. **合集首页 [index.html](file:///Users/song/Documents/Growth%20Lab/good-idea/index.html)**：同步微调三张卡片的简短描述（如翻翻乐去掉“专为 4～5 岁设计”及旧的 `2×3 到 4×4` 描述，改为 `4×4 到 4×6` 与积分连击描述），避免页面文案与新玩法冲突。

---

## 6. 留给实施者的细节与验证策略

### 6.1 留给实施者的细节
- 新增 SVG 动物、物品、火车车厢元素的具体贝塞尔路径、配色细节与错误扣分抖动动画时长按各页面既有画风微调；
- 翻翻乐 `4×5` / `4×6`、`whats-missing` `8/10` 物品与 `6` 选项、小火车 `6` 选项的具体字号和内边距在对应媒体查询内按不裁剪原则调整；
- 破纪录与连击音效可复用各页面现有 `Web Audio API` 合成器扩展轻微扣分/升级音色，保持 `AudioContext` 异常安全捕获。

### 6.2 验证策略
1. **自动化单测重写与扩展**：
   - 更新并扩充 [tests/memory-match.test.mjs](file:///Users/song/Documents/Growth%20Lab/good-idea/tests/memory-match.test.mjs)、[tests/whats-missing.test.mjs](file:///Users/song/Documents/Growth%20Lab/good-idea/tests/whats-missing.test.mjs)、[tests/pattern-train.test.mjs](file:///Users/song/Documents/Growth%20Lab/good-idea/tests/pattern-train.test.mjs)：
     - 校验新难度档位、旧配置迁移（`2x3`/`3x4` -> `4x4`、`4/5` -> `6`）、12 种动物与 16 种物品独立 SVG 与唯一配色、`pattern-train` 所有新增规律（`ABCD`、`AABBCC`、`MIRROR`、`COUNT_DOWN`、`STEP_2`、`GROW_123`、`DUAL_ATTR`）的数学唯一性及 3/4/6 选项不重复；
     - 校验三款游戏的扣分下限 `0`、断连击、哪怕仅错 1 次单题净收益仍严格 `< 0`（小火车与魔术盒）、小火车切档重置分/连击及跳过未解题清连击、翻翻乐星级门槛、整局完成才刷新 `bestScore` 与 PK 积分扣分胜负判定、`bestScore` 持久化；
     - 校验 iPad 横屏与手机窄屏 CSS 断点及说明弹窗文案。
   - 运行 `node --test tests/portal.test.mjs tests/dice.test.mjs tests/memory-match.test.mjs tests/whats-missing.test.mjs tests/pattern-train.test.mjs tests/listen-qa.test.mjs` 全量通过。
2. **多视口浏览器实机验证**：
   - 在手机竖屏（`390×844`）、手机横屏（`844×390`）及 iPad 横屏（`1024×768`）下逐一实测三款游戏的最高难度（`4×6`、10 物品 6 选 1、双属性 6 选 1），确认无溢出裁剪、错题即时扣分与结算正常、控制台零报错。
