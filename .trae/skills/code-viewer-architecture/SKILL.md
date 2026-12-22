---
name: code-viewer-architecture
description: 约束 code-viewer Monorepo 的分层边界、包依赖方向与子路径导出规范。在新增模块、跨包移动代码、新增包导出子路径或规划新框架适配层目录时使用。不单独用于插件内部合并规则细节。
---

# Code Viewer 架构分层与边界

维护「Core 纯数据引擎 + 薄框架适配层 + 数据驱动 Playground」边界。动手前先用本 skill 判断代码归属，避免把框架依赖或 DOM 耦合重新引回 Core。

## 目录与职责归属

| 层 | 路径 | 放什么 | 不放什么 |
|---|---|---|---|
| Core 纯 TS | `packages/core/src` | 类型、Engine、LineProcessor、PluginManager、前缀和虚拟滚动纯函数、分词器、内置插件、search、event-bus（mitt）、纯 CSS | Vue/React/JSX/h()、VNode、DOM API、setTimeout 节流 DOM 监听、业务 demo 数据 |
| Vue 薄适配 | `packages/vue/src` | `code-viewer.vue`（订阅版本与转发 props/事件）、`render-line.ts`（LineViewModel → VNode）、`click-payload.ts`（DOM Range → CodeClickPayload）、`hooks/`（DOM scroll/rAF/ResizeObserver 绑定） | 业务规则、场景数据、分词正则实现、直接改 codeLine.vNode（该字段已不存在） |
| Playground 站点 | `src/` | `samples/`（?raw 文本样例）、`scenarios/`（场景配置与纯注册表）、`fixtures/`（定位器/生成器等纯函数）、`utils/`（公共纯工具）、`components/`（无场景硬编码的通用 UI）、`views/`（四分区组装） | 把 20+ 个场景逻辑全塞进一个视图 SFC、在组件里复制粘贴工具函数 |

放置口诀：**逻辑与数据规则下沉 Core 或纯函数模块；框架相关渲染与 DOM 副作用留在薄适配层；站点编排状态按场景拆独立小组件，不堆巨型视图。**

## 包依赖方向与导入路径

- 允许：`core` ← `vue` ← `@belos-street/code-viewer`；站点通过包名导入 `@belos-street/code-viewer` 和 `@belos-street/code-viewer/plugin`（或 `/plugins`、`/tokenizer`），以及 `@belos-street/code-viewer-core`。
- 禁止：`packages/core/**` import 任何其他 workspace 包；`packages/vue/**` import 根 `src/`；组件从根 `src/utils/...` 反向引用站点工具（通用纯函数若在适配层也要用，放 Core 或放 Vue 包自己的模块）。
- `packages/core` 运行时代码只依赖 `mitt`；`packages/vue` `dependencies` 只有 `@belos-street/code-viewer-core`，`peerDependencies` 为 `vue`。

## 子路径入口现状与新增流程

当前两包均支持 `.`、`./plugin`（兼容聚合）、`./plugins`、`./tokenizer`、`./style.css`、`./plugin/style.css`。

新增一个子路径（例如 `./themes`）必须按顺序同步 5 处：

1. 包内入口文件：若与同名目录冲突（如目录叫 `plugins/`），入口文件命名 `xxx-entry.ts`，内部写 `export * from './xxx/index'`；无同名目录冲突可直接 `xxx.ts`。
2. `packages/<pkg>/vite.config.ts` 的 `build.lib.entry` 增加对应 key（注意 `dist/<key>.js` 文件名与 tsc 生成的 `.d.ts` 文件名分别由 entry key 和源文件名决定）。
3. `packages/<pkg>/package.json` 的 `exports` 增加映射，`types` 精确指向实际生成的 `.d.ts` 相对路径（例如 `plugins-entry.d.ts` 或 `plugins.d.ts`），`import` 指向 `./dist/<key>.js`。
4. 根配置同步源码映射：根 `vite.config.ts` 的 `resolve.alias`（注意正则精确匹配 `^...$`，写在通用包名 alias 之前或并列精确匹配）、根 `tsconfig.app.json` 的 `paths`。若 Vue 包源码 import 该 Core 子路径且要求未 build 也能 type-check，还要在 `packages/vue/tsconfig.json` 的 `paths` 加上指向 `../core/src/...` 的映射（`packages/vue/tsconfig.build.json` 不加源码 paths，保证产物 d.ts 保留包名 specifier）。
5. 测试与验证：在对应包的 `src/__tests__/exports.spec.ts` 补导出断言；构建后运行脚本检查所有 `exports` 文件存在，并用 `node --input-type=module -e "import(...)"` 实测 dist 子路径可被 ESM 加载。

## CSS 与样式边界

- 两份 CSS 的职责：`style.css` = `var.css`（8 套外壳与滚动条变量）+ `scroll.css` + `index.css`；`plugin/style.css` = `syntax-highlight.css` + `line-number.css` + `column-highlight.css`。由 Core `vite.config.ts` 的 `emitCssPlugin` 拼接复制到 Core `dist`，Vue `copyCoreCssPlugin` 再复制到 Vue `dist`（所以 Vue `build:lib` 必须先于或跟随 Core build，根脚本 `pnpm build:lib` 已保证顺序）。
- 新增 token 颜色类：在 `syntax-highlight.css` 补 `.token.xxx { color: var(--xxx-color) }` 并在各主题 `.token` 块定义 `--xxx-color`；不要写死单一颜色，否则暗色主题失效。
- 行内卡片（如缺陷盒子）若渲染在 `.code-viewer` 内，配色应跟随 `var(--code-viewer-bg-color)` / `var(--code-viewer-text-color)` 与 `[data-theme$='-dark']`，不要只绑站点级 `.dark` 变量（代码暗色与网站浅色可独立组合）。
