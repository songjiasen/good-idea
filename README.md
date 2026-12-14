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
└── tests/
    ├── portal.test.mjs   # 导航页与子项目校验测试
    ├── dice.test.mjs     # 掷骰子引擎与页面校验测试
    └── orbit-sling.test.mjs # 星轨跃迁物理引擎、关卡与页面校验测试
```

## 以后如何新增一个新项目

1. 在仓库根目录新建一个小写英文子文件夹，例如 `dice/`。
2. 把新项目的单文件 `index.html` 放进去（`dice/index.html`）。
3. 在根目录 `index.html` 的 `.projects-grid` 里复制一张 `<a class="project-card" href="./dice/">...</a>` 卡片即可。
4. 注意：如果新页面使用了 `localStorage`，请使用独立的前缀键名（例如 `dice_config_v1`），避免与同域名下其他工具冲突。
