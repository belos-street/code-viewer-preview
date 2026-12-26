---
name: code-viewer-architecture
description: 约束 code-viewer Monorepo 的分层边界、包依赖方向与子路径导出规范。在新增模块、跨包移动代码、新增包导出子路径或规划新框架适配层目录时使用。不单独用于插件内部合并规则细节。
---

# Code Viewer 架构分层与边界

维护「Core 纯数据引擎 + 薄框架适配层 + 数据驱动 Playground」边界。动手前先用本 skill 判断代码归属，避免把框架依赖或 DOM 耦合重新引回 Core。

## 目录与职责归属

| 层 | 路径 | 放什么 | 不放什么 |
|---|---|---|---|
| Core 纯 TS | `packages/core/src` | 类型、Engine、LineProcessor（LRU 行视图缓存）、PluginManager、前缀和虚拟滚动纯函数、`line-content.ts`（列高亮文本流切分）、`code-snapshot.ts`（适配层共用快照比较）、分词器、内置插件、search、event-bus（mitt）、纯 CSS | Vue/React/JSX/h()、VNode、DOM API、setTimeout 节流 DOM 监听、业务 demo 数据 |
| Vue 薄适配 | `packages/vue/src` | `code-viewer.vue`（订阅版本与转发 props/事件）、`render-line.ts`（LineViewModel → VNode）、`click-payload.ts`（DOM Range → CodeClickPayload）、`hooks/`（DOM scroll/rAF/ResizeObserver 绑定） | 业务规则、场景数据、分词正则实现、直接改 codeLine.vNode（该字段已不存在） |
| React 薄适配 | `packages/react/src` | `code-viewer.tsx`（`useSyncExternalStore` 订阅、`forwardRef` 5 项句柄、`renderBox`）、`render-line.tsx`（JSX 映射）、`click-payload.ts`、`hooks/`（虚拟滚动 / `ResizeObserver` 测高） | 任何 Vue import（运行时严禁）、业务规则、分词正则实现 |
| Playground 站点 | `src/` | `samples/`（?raw 文本样例）、`scenarios/`（场景配置与纯注册表）、`fixtures/`（定位器/生成器等纯函数）、`utils/`（公共纯工具）、`components/`（无场景硬编码的通用 UI）、`views/`（四分区组装） | 把 20+ 个场景逻辑全塞进一个视图 SFC、在组件里复制粘贴工具函数 |

放置口诀：**逻辑与数据规则下沉 Core 或纯函数模块；框架相关渲染与 DOM 副作用留在薄适配层；站点编排状态按场景拆独立小组件，不堆巨型视图。**

## 包依赖方向与导入路径

- 允许：`core` ← `vue` ← `@belos-street/code-viewer`，`core` ← `react` ← `@belos-street/code-viewer-react`；站点通过包名导入 `@belos-street/code-viewer` 和 `@belos-street/code-viewer/plugin`（或 `/plugins`、`/tokenizer`），以及 `@belos-street/code-viewer-core`。
- 禁止：`packages/core/**` import 任何其他 workspace 包；`packages/vue/**` 或 `packages/react/**`（运行时代码）import 根 `src/` 或互相 import；组件从根 `src/utils/...` 反向引用站点工具（通用纯函数若在适配层也要用，放 Core 或放各自包内部模块）。React 跨框架 DOM 对照测试只允许放在 `src/__tests__/cross-adapter.spec.tsx`（`tsconfig.build.json` 排除 `src/**/__tests__/**`，不进发布包）。
- `packages/core` 运行时代码只依赖 `mitt`；`packages/vue` `dependencies` 只有 `@belos-street/code-viewer-core`，`peerDependencies` 为 `vue`；`packages/react` `dependencies` 只有 `@belos-street/code-viewer-core`，`peerDependencies` 为 `react` / `react-dom`。
- **WASM 高亮加载器归属**：coder-mate WASM 的加载与降级实现放在 Core `packages/core/src/plugins/wasm-syntax-highlight.ts`，只使用 `globalThis` / `fetch` / `WebAssembly` / `new Function`，不使用 `window` / `document`，因此不新增浏览器专用子路径，直接随 `/plugins`（及 `/plugin`）转发给 Vue 与 React。`wasm_exec.js` 通过 `fetch(wasmExecUrl)` 取文本后在全局作用域用 `new Function` 执行（避免 Vite 把 `public/` 资源按模块导入拦截；也支持注入 `loadWasmExec` 适配 CSP），`.wasm` 通过 `fetch` + `instantiateStreaming` / `arrayBuffer` 实例化；测试注入 `loader` / `fetchImpl` / `loadWasmExec`，CI 不依赖真实二进制。`scripts/sync-wasm.mjs` 把编译产物写到已被 `.gitignore` 忽略的 `public/wasm/`，不入库（Pages 工作流构建前 checkout coder-mate-core 固定提交 + setup-go + 执行该脚本随 `dist/wasm/` 部署）；Playground 默认引擎为 coder-mate WASM（`DEFAULT_SITE_URL_STATE.engine = 'wasm'`），缺失或加载失败自动降级本地 JS，可用 URL `engine=local` 或控制栏切回本地 JS。

## 子路径入口现状与新增流程

Core、Vue、React 三包均支持 `.`、`./plugin`（兼容聚合）、`./plugins`、`./tokenizer`、`./style.css`、`./plugin/style.css`。

**构建与声明文件四条血泪规则（实测踩坑，违反即打包冒烟失败）**：
1. 各包 `tsconfig.build.json` 必须写 `"paths": {}` 覆盖开发 tsconfig 里的 `../core/src` 源码映射；否则 `tsc` emit d.ts 会把 Core 源码纳入 `rootDir` 报 TS6059，或让产物 d.ts 引用源码路径。
2. Core `src/plugin.ts` 必须写 `export * from './plugins-entry'` 与 `export * from './tokenizer-entry'`，不能写 `./plugins` 或 `./tokenizer`：在 `dist/` 里 Vite 产出了 `plugins.js` 和 `tokenizer.js` 文件，而聚合类型声明叫 `plugins-entry.d.ts` / `tokenizer-entry.d.ts`，`dist/plugin.d.ts` 若写 `./plugins` 会被 TS Bundler 优先解析到 `dist/plugins.js`（无对应 `.d.ts`）从而丢失所有 `LineNumberPlugin` 等导出类型（Vue/React `./plugin` 均受牵连）。
3. 严禁在 `packages/*/src/` 留下编译残留的 `.d.ts` 文件（`verify-gate.mjs` 已检查 Core `src` 无 `.d.ts`）。
4. Vite 8 转译 TSX 使用 `oxc: { jsx: { runtime: 'automatic' } }`（Vite 8 已切 Oxc，`esbuild.jsx` 不在配置类型里）；React `.tsx` 测试由 `packages/react/tsconfig.json` 的 `tsc --noEmit` 检查，根 `tsconfig.vitest.json` 的 `exclude` 已排除 `packages/react/**` 防止 `vue-tsc` 按 Vue tsconfig 误查 `.tsx`。

新增一个子路径（例如 `./themes`）必须按顺序同步 5 处：

1. 包内入口文件：若与同名目录冲突（如目录叫 `plugins/`），入口文件命名 `xxx-entry.ts`，内部写 `export * from './xxx/index'`；无同名目录冲突可直接 `xxx.ts`。
2. `packages/<pkg>/vite.config.ts` 的 `build.lib.entry` 增加对应 key（注意 `dist/<key>.js` 文件名与 tsc 生成的 `.d.ts` 文件名分别由 entry key 和源文件名决定）。
3. `packages/<pkg>/package.json` 的 `exports` 增加映射，`types` 精确指向实际生成的 `.d.ts` 相对路径（例如 `plugins-entry.d.ts` 或 `plugins.d.ts`），`import` 指向 `./dist/<key>.js`。
4. 根配置同步源码映射：根 `vite.config.ts` 的 `resolve.alias`（注意正则精确匹配 `^...$`，写在通用包名 alias 之前或并列精确匹配）、根 `tsconfig.app.json` 的 `paths`。若 Vue 包源码 import 该 Core 子路径且要求未 build 也能 type-check，还要在 `packages/vue/tsconfig.json` 的 `paths` 加上指向 `../core/src/...` 的映射（`packages/vue/tsconfig.build.json` 不加源码 paths，保证产物 d.ts 保留包名 specifier）。
5. 测试与验证：在对应包的 `src/__tests__/exports.spec.ts` 补导出断言；构建后运行脚本检查所有 `exports` 文件存在，并用 `node --input-type=module -e "import(...)"` 实测 dist 子路径可被 ESM 加载。

## CSS 与样式边界

- 两份 CSS 的职责：`style.css` = `var.css`（18 套外壳与滚动条变量：8 套通用 + 10 套 `cm-*` coder-mate 配套主题）+ `scroll.css` + `index.css`；`plugin/style.css` = `syntax-highlight.css` + `line-number.css` + `column-highlight.css`。由 Core `vite.config.ts` 的 `emitCssPlugin` 拼接复制到 Core `dist`，Vue 与 React 各自的 `copyCoreCssPlugin` 再复制到各自 `dist`（所以根脚本 `pnpm build:lib` 顺序固定为 Core → Vue → React；改了 Core CSS 必须重跑 `build:lib` 再重打 Vue/React tgz 才会带上新 CSS）。
- 新增 token 颜色类：在 `syntax-highlight.css` 补 `.token.xxx { color: var(--xxx-color) }` 并在各主题 `.token` 块定义 `--xxx-color`；不要写死单一颜色，否则暗色主题失效。
- 列高亮 `.column-highlight` 已从绝对定位 `ch` 覆盖层改为文本流内联 span（由 Core `splitLineContent` 生成片段，Vue/React `render-line` 统一映射），保留 `pointer-events: none`；不要在适配层重新引入 `left/width: Nch` 定位。
- 行内卡片（如缺陷盒子）若渲染在 `.code-viewer` 内，配色应跟随 `var(--code-viewer-bg-color)` / `var(--code-viewer-text-color)` 与 `[data-theme$='-dark']`，不要只绑站点级 `.dark` 变量（代码暗色与网站浅色可独立组合）。
