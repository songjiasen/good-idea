# Good Idea · 奇思妙想小工具合集

一个统一托管多个单页创意小工具的静态网页合集仓库（部署于 GitHub Pages）。

## 目录结构

```text
good-idea/
├── index.html            # 合集导航首页（访问 https://songjiasen.github.io/good-idea/）
├── funny-bunny/
│   └── index.html        # 《兔子陷阱》抽牌器（访问 https://songjiasen.github.io/good-idea/funny-bunny/）
├── dice/
│   └── index.html        # 经典掷骰子（访问 https://songjiasen.github.io/good-idea/dice/）
├── orbit-sling/
│   └── index.html        # 《星轨跃迁》引力弹射（访问 https://songjiasen.github.io/good-idea/orbit-sling/）
├── memory-match/
│   └── index.html        # 《动物翻翻乐》记忆翻牌（访问 https://songjiasen.github.io/good-idea/memory-match/）
├── whats-missing/
│   └── index.html        # 《少了一个魔术盒》观察记忆（访问 https://songjiasen.github.io/good-idea/whats-missing/）
├── pattern-train/
│   └── index.html        # 《规律小火车》逻辑规律（访问 https://songjiasen.github.io/good-idea/pattern-train/）
├── listen-qa/
│   └── index.html        # 《听句答一答》听觉记忆问答（访问 https://songjiasen.github.io/good-idea/listen-qa/）
├── schulte-grid/
│   └── index.html        # 《舒尔特方格》按序找数字（访问 https://songjiasen.github.io/good-idea/schulte-grid/）
├── eagle-eye/
│   └── index.html        # 《火眼金睛》观察力
├── reverse/
│   └── index.html        # 《反着来》反应力
├── music-memory/
│   └── index.html        # 《音乐记忆大师》听觉记忆
├── mouse-maze/
│   └── index.html        # 《小鼠走迷宫》路径规划
├── little-coder/
│   └── index.html        # 《小小程序员》编程思维
├── mini-market/
│   └── index.html        # 《小小超市》生活数学
├── traffic/
│   └── index.html        # 《交通大营救》逻辑推理
├── tangram/
│   └── index.html        # 《七巧板》空间想象
├── kids-encyclopedia/
│   ├── index.html        # 《口袋儿童百科》12 大主题、303 张翻面知识卡
│   ├── images/           # 本地高分辨率 WebP 封面
│   ├── thumbnails/       # 目录专用缩略图
│   ├── cover-prompts.json # 本轮新增封面的生成提示词
│   └── update-covers.mjs # 同步页面里的图片目录
└── tests/
    ├── portal.test.mjs   # 导航页与子项目校验测试
    ├── dice.test.mjs     # 掷骰子引擎与页面校验测试
    ├── orbit-sling.test.mjs # 星轨跃迁物理引擎、关卡与页面校验测试
    ├── memory-match.test.mjs # 动物翻翻乐引擎、美术与控制器测试
    ├── whats-missing.test.mjs # 少了一个魔术盒引擎、美术与控制器测试
    ├── pattern-train.test.mjs # 规律小火车引擎、美术与控制器测试
    ├── listen-qa.test.mjs # 听句答一答引擎、美术与控制器测试
    └── kids-encyclopedia.test.mjs # 口袋儿童百科数据、插画、引擎与控制器测试
```

## 儿童百科封面

封面是 AI 生成的写实示意图，并非实拍照片。`images/` 保存从原图压制的高质量 WebP，大多数长边为 1536 或 1672 像素，分辨率较低的原图保留原始尺寸；`thumbnails/` 里的小图只用于目录。页面和图片均使用本地相对路径，可离线打开。

新增横向封面时，以词条 ID 作为文件名，从原图生成长边不超过 1536 像素的图片（原图较小时不要放大），并另存目录缩略图，再同步页面。例如原图宽度大于 1536 像素时：

```sh
cwebp -resize 1536 0 -q 88 -m 6 原始图片.png -o kids-encyclopedia/images/词条ID.webp
cwebp -resize 360 0 -q 84 kids-encyclopedia/images/词条ID.webp -o kids-encyclopedia/thumbnails/词条ID.webp
node kids-encyclopedia/update-covers.mjs
node --test tests/*.test.mjs
```

运行 `node kids-encyclopedia/update-covers.mjs --check` 可以检查封面目录与页面是否同步。

## 以后如何新增一个新项目

1. 在仓库根目录新建一个小写英文子文件夹，例如 `dice/`。
2. 把新项目的单文件 `index.html` 放进去（`dice/index.html`）。
3. 在根目录 `index.html` 的 `.projects-grid` 里复制一张 `<a class="project-card" href="./dice/">...</a>` 卡片即可。
4. 注意：如果新页面使用了 `localStorage`，请使用独立的前缀键名（例如 `dice_config_v1`），避免与同域名下其他工具冲突。
