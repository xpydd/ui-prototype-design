# ui-prototype-design

一套与具体业务、具体项目无关的 **UI 原型设计规范 Skill**。用于做 Web 管理后台、工作台 / 控制台、数据密集表格、表单弹窗，以及移动端 / 小程序原型时，保持设计语言一致、信息密度合理、交互可预期。

**它不规定任何具体色值、字体数值或项目路径**——这些从使用方项目的主题文件读取。本 Skill 只固化"怎么组织界面、怎么表达状态、哪些模式不能用"。

## 作为 Skill 使用

把本仓库目录放到你的 Agent skills 目录（例如 `.workbuddy/skills/ui-prototype-design/`），保留 `SKILL.md` 与 `references/`、`assets/`、`scripts/`。Agent 在制作或修改 UI 时会按 `SKILL.md` 的工作流加载相应参考文件。

## 目录结构

```
ui-prototype-design/
├── SKILL.md                          # 入口：触发场景、优先级、工作流、硬规则
├── references/
│   ├── design-tokens.md              # 令牌分类、字号/间距/圆角/高度尺度
│   ├── layout-and-components.md      # 页面骨架、导航、表格、表单弹窗、工作台、语义钩子
│   ├── anti-patterns.md              # 禁用模式、验收清单、常见误区
│   └── mobile.md                     # 移动端 / 小程序通用规则
├── assets/
│   └── page-skeleton.html            # 可复制的通用 Web 页面骨架
└── scripts/
    └── check-ui-contract.mjs         # 零依赖、规则可配置的 UI 契约校验器
```

## 契约校验器

内置规则都是通用反模式（`!important`、渐变、重阴影、微字号、任意字号、内联字号、空 classList token、运行时主题切换、缺少 sticky 操作列等），不含任何项目色值或路径断言。

```bash
# 检查当前目录下的 html/css/js（非递归）
node scripts/check-ui-contract.mjs

# 检查指定文件
node scripts/check-ui-contract.mjs src/pages/list.html src/css/app.css
```

项目特有的约束通过项目根目录的 `ui-contract.config.json` 注入（文件不存在则只用通用规则）：

```json
{
  "requiredAssets": ["js/theme-config.js", "css/design-system.css"],
  "bodyClass": "ui-system",
  "assetOrder": [["cdn.tailwindcss.com", "js/theme-config.js"]],
  "requiredTokens": ["--ds-primary:", "--ds-accent:"],
  "forbiddenColors": ["#123456"],
  "exclude": ["design.html"],
  "custom": [
    { "pattern": "\\bdebugger\\b", "message": "no debugger", "scope": "js" }
  ]
}
```

完整字段说明见 `scripts/check-ui-contract.mjs` 顶部注释。退出码 0 表示通过，1 表示有失败项。

## 设计原则摘要

1. 事实来源优先级：**实际生效的样式代码 > 设计文档 > 同赛道既有页面 > 生成产物**。
2. 语义令牌优先于硬编码数值；同一语义全站只有一个值。
3. 信息密度靠压缩间距与克制字号实现，不靠堆叠卡片或放大字号。
4. 状态语义色与文字并存；危险操作写明后果并二次确认。
5. 业务真实性优先——不为好看发明需求里没有的阶段、指标、状态或入口。

## License

MIT
