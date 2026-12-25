# code-viewer v1.0 升级计划：框架无关 Core + Vue 3 组件库

> 状态：v1.0.0 已发布（tag `v1.0.0` + GitHub Release），npm 未发布（默认不发）—— V1-P0 / P1 / P2、§10–§13 与 §14 纯本地工程收口全部完成。经用户确认 Core / Vue / React 三包家族锁步 **`1.0.0`** 并授权先推远端跑 CI / Pages：`main` 上远端 **CI 与 Pages 均已 `success`**，线上 <https://belos-street.github.io/code-viewer-preview/> 已自动部署并通过真实浏览器桌面 / 375px 移动 / 交互 / 0 console error 验收（详见 §15）。随后用户选择「落库 plan 后打 tag 和 Release（推荐）」：本笔 `docs(plan)` 推送且 CI 通过后打 `v1.0.0` tag 并发布 GitHub Release（执行命令与 Release 地址记录于 §15.7）；可选 V1-P3 WASM 本体未做
> 基线：v0.1.0（main @ 1c22b4d）
> 目标版本：v1.0.0（Core + Vue 3 + React 三包家族锁步 `1.0.0`；React 发布节奏已由用户确认提前并入 `1.0.0`）
> 定位：框架无关的代码查看器 Core（虚拟滚动、插件引擎、语法分词、搜索、主题）+ Vue 3 组件适配层 + React 薄适配层，三端共享同一 Core 契约。
> 最近更新：2026-12-23（完成 §15：`1.0.0` 三包锁步 bump、本地门禁与三包 tgz 全新工程冒烟通过；按用户授权执行 `git push`；首轮远端暴露 macOS 大小写掩盖 `./app.vue`→`App.vue`、干净 clone `type-check` 早于 `build:lib` 导致 Vue 包自引用 `dist/*.d.ts` 缺失、Pages 仍为 legacy `/docs` Jekyll 源三处问题，全部修复后将 Pages `build_type` 切为 `workflow`；推送 `3962fcc` 后远端 CI `51366474012` 与 Pages `51366474008` 均全绿，线上 Pages 浏览器实测 0 console error。§15 回填留在工作区未提交）

---

## 0. 结论先行

v0.1.0 已经具备核心能力（虚拟滚动、插件系统、4 个内置插件、8 套主题、搜索），但它现在是「能跑 demo 的原型」，还不是「能被别人安装、也能跨框架复用的组件库」。v1.0 要解决五个阻塞问题：

1. **包不可发布**：没有 lib 构建、`package.json` 是 `private: true`、没有 `exports/main/module/types`；README 里的包名导入实际不可用；库源码还依赖 demo 的 `lib/*` 别名
2. **核心与 Vue 深度耦合**：`CodeLine.vNode`、`PluginContext` 的 `Ref` / `ComputedRef`、`ProcessedItem.content` 的 `VNode[]`、8 个 tokenizer 的 `h()` 输出、插件行缓存直接写 VNode，导致核心逻辑无法被 React 等框架直接复用
3. **核心响应式与性能缺陷**：`code` / `language` / `size` / `plugins` 等 props 变化后不更新；`pluginManager` 未暴露但 README 写了用法；虚拟滚动定位是 O(n) 每行调用，大文件退化；语法高亮每行新建 tokenizer 且无行级缓存
4. **Playground 简陋**：11 个静态示例平铺在侧栏，代码写死不可编辑；语言 / 主题 / 插件 / 字号 / 搜索无法在统一界面交互；视觉与信息架构不像组件库官网
5. **工程化空白**：0 测试、无 CI、无自动 deploy、无英文 README、`llm-prompt.md` 为空、`docs/` 产物入库、主题外壳变量散落在语法高亮插件里

v1.0 的完成标志：

- pnpm Monorepo 下有两个可构建、可本地 `pnpm pack` 验证的包：
  - `@belos-street/code-viewer-core`：**零框架依赖**（不依赖 Vue / React / Pinia）的纯 TS Core，包含类型、PluginManager、headless Engine、缓存与行视图模型、前缀和虚拟滚动纯函数、输出 `Token[]` 的分词器与 4 个内置插件、搜索、主题与样式 CSS
  - `@belos-street/code-viewer`：Vue 3 薄适配层（沿用已确认的 Vue 包名与导入路径），re-export Core 公共类型与搜索，并通过 `./plugin` 转发内置插件
- 在全新 Vue 3 + Vite 工程中通过本地两个 tgz（配合本地 override）安装后，`CodeViewer`、4 个内置插件、两份 CSS 均可正常使用
- Playground 可实时编辑、切换语言 / 主题 / 插件 / 尺寸并演示大文件与缺陷标注；Core 与 Vue 适配层有单测与 CI 门禁；GitHub Pages 自动部署
- Core 已按 React `useSyncExternalStore` / `useImperativeHandle` 消费模型设计，v1.1 新增 React 包时**不需要改动 Core 契约**

---

## 1. 现状评估（基于代码实测，v0.1.0）

### 1.1 功能与结构

- 组件：`lib/core/code-viewer.vue`（124 行）；虚拟滚动 `lib/core/hooks/use-virtual-scroll.ts`；插件管理 `lib/core/plugin/`；搜索 `lib/core/search-code.ts`
- 插件：`syntax-highlight`（7 种语言 + generic tokenizer + CSS 主题）、`line-number`、`column-highlight`、`line-bg-color`
- 主题：`CodeViewerTheme` 8 套（vscode / dracula / eva / github × 明暗）
- Demo：`src/App.vue` + `src/example/*`（App 挂载 11 个示例，另有未挂载的 `meta-usage-demo.vue`）+ `src/code-examples/*.txt`；`docs/` 是 `build:docs` 手动生成的 Pages 产物

### 1.2 问题清单

| 类别 | 发现 | 位置 | 影响 |
|---|---|---|---|
| 发布 | 无 lib 模式构建；无 `main/module/exports/types/files`；`private: true`；`pinia` 在 dependencies 但只有 demo 使用 | `package.json`、`vite.config.ts` | 不能被安装引用；包体依赖不干净 |
| 发布 | 库源码 import `'lib/core'` / `'lib/plugin'` 等 demo 别名 | `lib/plugin/*/index.ts`、`token/index.ts`、`types.ts`、示例 | 脱离本仓库构建即失败 |
| 发布 | `llm-prompt.md` 0 字节；`docs/` 生成产物入库；`build:docs` 强依赖 pnpm 且无 CI | 仓库根目录、`scripts/build-docs.mjs` | 仓库噪音；Pages 只能手动更新 |
| 响应式 | `codeLines` 只在初始化时从 `props.code` 拷贝一次；`code` 变化不更新 | `lib/core/code-viewer.vue:53-59` | 不能作为受控组件使用 |
| 响应式 | `language` 只在构造 PluginManager 时传入一次；`theme` 仅靠 `data-theme` CSS | `lib/core/code-viewer.vue:91-96` | 切换语言 / 主题后高亮不重算或外壳配色缺失 |
| 响应式 | `props.plugins` 仅在初始化时注册；`registerPlugin` 后不触发 `updateProcessedLines` | `lib/core/code-viewer.vue:97`、`lib/core/plugin/index.ts:19-35` | 动态增删插件无效 |
| 响应式 | `processedLineCache` Set 只有 `updateLinesMeta` 会清；语言 / 插件变化后旧行缓存不失效 | `lib/core/plugin/use-process-lines.ts:17, 142-156` | 显示过期内容 |
| API | `pluginManager` 未出现在 `defineExpose`，但 README 写了 `codeViewerRef.value.pluginManager` | `code-viewer.vue:119-123` vs README | 文档与实现不一致 |
| API | `LineIdToIndexMap` 在初始化时一次性计算，行集合变化后索引失效 | `use-process-lines.ts:19-22` | 编辑 / 替换 code 后 `updateLinesMeta` 错位 |
| 性能 | `getLinePosition` 每次 O(n) 累加；渲染每个可见行 + `totalHeight` 都重复调用 | `use-virtual-scroll.ts:33-67` | 大文件 + 可变行高时 O(n²) 退化 |
| 性能 | 语法高亮每行调用 `tokenizerFactory.create()` 新建实例；无行级缓存 | `lib/plugin/syntax-highlight/index.ts:16`、`token/index.ts:43-53` | 可见行刷新时重复开销 |
| 性能 | 虚拟滚动示例只有 1000 行；无大文件 / 编辑实时刷新基准 | `src/example/virtual-scroll-demo.vue` | 无法证明性能卖点 |
| 主题 | 各主题的外壳变量（背景 / 边框 / 文本色）定义在 syntax-highlight 插件 CSS；核心 `var.css` 只有 vscode 一套 | `lib/plugin/syntax-highlight/styles.css:4-73`、`lib/styles/var.css` | 不装高亮插件时暗色主题失效；主题职责耦合 |
| 主题 | `styles.css` 中 `.token` 规则重复；tokenizer 覆盖语言有限（7 种 + generic） | `syntax-highlight/styles.css:75-83` | 样式冗余；语言覆盖落后于引擎 |
| Playground | `App.vue` 只有左侧 demo 列表 + 右侧固定示例；无实时编辑、无统一控制栏、无文档导航 | `src/App.vue` | 展示力弱，访客难以 30 秒理解能力 |
| Playground | 搜索示例的 `maxResults` 有状态无 UI；`highlightMatches` / `escapeHtml` 实际被模板使用（详见 §1.3 修正） | `src/example/search-code-demo.vue` | 功能展示不完整 |
| Playground | 缺陷示例把 `h()` 节点和样式写死在 27 个数据条目里（约 220 行）；颜色 / 文案全内联 | `src/example/code-defect-demo.vue` | 难维护，也难在 Playground 里做开关 |
| 工程 | 0 个测试文件（装了 vitest / @vue/test-utils 但没用）；无 `.github/workflows` | 仓库 | 改动无回归保障 |
| 文档 | README 377 行但以「用法片段」为主，缺安装说明、完整 Props / Events / 暴露方法表；仅中文；缺演示截图 / GIF | `README.md` | 新用户上手路径不清晰 |

### 1.3 核对结论与补充（2026-12-21）

已对照代码逐项核对 §1.2：

- **属实**：§1.2 表中除下方「修正」外的条目均属实。
- **修正（原评估不属实项）**：
  - `src/example/search-code-demo.vue` 的 `highlightMatches` / `escapeHtml` 不是死代码：`highlightMatches` 在模板中通过 `v-html` 使用（L294），`escapeHtml` 被其调用；`maxResults` 有状态无 UI 属实。P2 重构时迁移这两段逻辑而非直接删除。
  - `src/example/code-defect-demo.vue` 是 27 个数据条目（约 220 行），不是「27 行数据」。
- **遗漏 / 需补充处理**：

| 类别 | 补充发现 | 位置 | 处理阶段 |
|---|---|---|---|
| 响应式 | `size` 也不响应：`useItemSize(props.size)` 把字符串值捕获进 `computed`，修改 `size` 不生效 | `lib/core/hooks/use-item-size.ts`、`code-viewer.vue:62` | V1-P1 |
| 响应式 | `useVirtualScroll` 的 `items` / `itemHeight` 是普通值快照；只补 `watch` 重建 `codeLines` 时，虚拟滚动仍读旧数组 / 旧行高 | `code-viewer.vue:72-80`、`use-virtual-scroll.ts:24` | V1-P1 |
| 缓存 | `useProcessedLines` 初始化时 `const plugins = pluginManager.getPlugins()` 复制快照，动态注册的插件永远不会进入 `processedLines` | `use-process-lines.ts:24` | V1-P1 |
| 缓存 | 插件卸载 / meta 清空后该行无 `processedResult`，`processedLines` 直接 `continue`，旧 vNode 残留；仅清缓存不够，需要为失效行重建基础视图 | `use-process-lines.ts:146-155` | V1-P1 |
| 搜索 | `/g` 正则匹配零宽（`^`、`a*`）时 `RegExp.exec` 不推进 `lastIndex` 会死循环；`maxResults: 0` 会返回 1 条；`!searchRegex.global` 为死分支；`includeLineNumber` 声明未实现 | `search-code.ts:37-97` | V1-P1（修前三项，保留接口） |
| 虚拟滚动 | 卸载时 `containerRef.value` 可能已置空导致监听 / observer 未清理；rAF 未取消；无 ResizeObserver 环境无兜底；`scroll.css` 的 `scroll-behavior: smooth` 未适配 `prefers-reduced-motion` | `use-virtual-scroll.ts:116-169`、`lib/styles/scroll.css` | V1-P1（样式 media query 随 P0 CSS 迁移收口） |
| 死代码 / 杂项 | `src/example/meta-usage-demo.vue` 是未被 `App.vue` 引用的第 12 个示例；`lib/utils/throttle.ts`、`lib/utils/index.ts` 无引用；`--code-viewer-line-box-bg` 定义未使用；tokenizer 输出的 `builtin` / `builtin-type` / `annotation` / `preprocessor` 类无配色规则；`src/main.ts` 注册 pinia 但无 store；`lib/plugin/README.md` 仍用 `lib/*` 路径 | 多处 | V1-P0/P1 清理死代码（未挂载示例逻辑留到 P2），其余记录 |
| 环境 | 本机 Node 24.20.0 / pnpm 12.3.4；P0 实测 pnpm 12 三项差异：① 构建审批字段为 `pnpm-workspace.yaml` 的 `allowBuilds`（`pnpm approve-builds esbuild` 写入，`onlyBuiltDependencies` 未生效导致 `ERR_PNPM_IGNORED_BUILDS`）；② `package.json` 的 `pnpm` 字段已被废弃忽略，`overrides` 必须写在 `pnpm-workspace.yaml`；③ `vite-plugin-dts` 选用 `^4.5.4`（5.x 改用 `unplugin-dts` 期望 Volar `language-core ^3.1.5`，与现有 `vue-tsc@2.2.x` 错位） | 仓库根 | V1-P0 已按此落地 |

#### `src/example` 与 `src/code-examples` 素材专项核对（2026-12-22）

| 问题 | 实测证据 | 影响 |
|---|---|---|
| 样例文件逐字节重复 | `src/code-examples/syntax-highlight-code.txt` 与 `line-number-code.txt` 的 sha256 完全相同（`03fff01f...`）；同一文件还被 `syntax-highlight-demo`、`search-code-demo`、`theme-switch-demo` 三个场景共用 | 高亮、行号、搜索、主题示例没有各自针对性的素材 |
| 零引用死素材 | `src/code-examples/virtual-scroll-code.txt` 在 `src/` 无任何 import；内容只有 11 行（`// ... 更多行 ...` + line1～3 + line999～1000）；实际 `virtual-scroll-demo.vue` 在组件里循环生成 1000 行 | 仓库噪音；文件名误导维护者以为它驱动虚拟滚动示例 |
| 示例职能重叠 / 未挂载 | `src/example/` 共 12 个 `.vue`（11 个挂载 + 未挂载的 `meta-usage-demo.vue`）；`column-highlight-demo.vue` 与 `meta-usage-demo.vue` 都演示列高亮但写法两套；`simple` 与 `virtual-scroll` 都是无插件纯文本只差行数 | 维护面大，收敛时不知道以哪份为准 |
| `.txt` 素材形态与内容不佳 | `.txt` 在 IDE 无语法高亮；各语言文件是「这是一个 XX 示例」式教科书片段（C++ 达 209 行、注释冗长）；`simple-code.txt` 名为简单代码却含 `name: string` TS 类型注解 | 不够真实，首屏抓不住价值；作者编辑易错 |
| 缺陷标注列号硬编码且已偏移 | 手写 `startColumn` / `endColumn`：实测第 15 项附近 `startColumn: 6, endColumn: 37` 截出的文本是 `userData.password === 'admin123`（漏掉右引号） | 代码一编辑列号全部失效，无法直接复用到可实时编辑的 Playground |
| 缺陷盒子与高度硬编码 | `code-defect-demo.vue`（258 行）大量重复 `h('div', { class })` 与 `ml-12` 硬凑缩进；`boxHeightMultiplier: 4` 把高度绑定为行高的倍数（字号切换时盒子像素高度随之缩放，且 `ml-12` 在行号位数或字号变化后与代码错位） | 视觉粗糙，维护成本高 |
| 容器尺寸与全局样式不统一 | 各示例容器高度混用 `h-80` / `h-96` / `h-[600px]` / `h-300px`；`src/assets/base.css` 仍是 create-vue 脚手架默认变量；`App.vue` 硬编码蓝色顶栏 + 灰底侧栏 | 不像统一组件库站点；移动端与暗色适配困难 |

### 1.4 跨框架耦合点评估（2026-12-22）

为支持「Core 框架无关 + 多框架薄适配层」，实测耦合分布如下：

| 耦合位置 | 现状 | 解耦方式 | 难度 |
|---|---|---|---|
| `lib/core/types.ts` | `ComputedRef` / `Ref` / `VNode` / `CSSProperties` 均从 `vue` 导入；`CodeLine.vNode`、`ProcessedItem.content?: string \| VNode[]` | 定义 Core 自有 `Token`、`CSSProperties` 结构类型与 `LineViewModel`；`PluginContext` 改纯数据快照；`meta.boxContent` 类型改 `unknown` 由适配层解释 | 中 |
| `lib/core/plugin/use-process-lines.ts` | 用 `h()` 拼 VNode 并写回可变的 `codeLine.vNode`；缓存以行 id 标记「已生成 VNode」 | 拆成 Core 纯数据 `LineProcessor`（产出 `LineViewModel` 并管理缓存失效）+ 适配层纯渲染函数（`LineViewModel` → VNode / JSX） | 中 |
| `lib/core/code-viewer.vue` | SFC + `h()` 初始化 `vNode` + Vue 生命周期里直接驱动插件处理 | 移入 `packages/vue`，改为订阅 Core Engine 版本号的薄壳组件 | 中 |
| `lib/core/hooks/use-virtual-scroll.ts`、`use-item-size.ts` | 前缀和数学被包在 `shallowRef` / `computed` / `onMounted` 里 | Core 提供纯函数与尺寸常量；各框架 hook 只管理 DOM scroll / resize / rAF 与响应式绑定 | 低 |
| `token/*.ts`（8 个分词器） | 正则分词是纯 JS，但每步 push `h('span', ...)`，返回 `VNode[]` | 改为返回 `Token[] = { text, className? }[]`；渲染 `<span>` 交给适配层 | 低（机械替换） |
| `lib/plugin/*` 4 个内置插件 | 除 syntax-highlight 产生 VNode 外，其余 3 个已基本输出纯字符串 / 样式数据，只是 context 用了 `visibleLines.value` | 移入 Core，统一消费纯数据 `PluginContext` | 低 |
| 可直接复用的资产 | `search-code.ts`（纯函数）、`PluginManager` 生命周期与回滚逻辑、`mitt`、前缀和数学、分词正则与类名规则、全部 CSS 与 8 套主题变量、DOM class 与 `data-theme` 约定 | 基本原样迁入 Core | 极低 |

结论：约 60%～70% 的逻辑与 100% 的 CSS 可沉入 Core；Vue 适配层保留组件模板、DOM 事件绑定与 VNode 渲染映射，代码量控制在薄壳规模（约 150～250 行）。React 适配层在 v1.1 复用同一结构（对标 TanStack Virtual 的 `virtual-core` + `react-virtual` / `vue-virtual` 模式）。

> 范围界定：这里的「跨框架 / 全平台」指 **Web 浏览器端跨 UI 框架**（Vue 3、React，未来可扩 Svelte/Solid）。React Native、小程序使用非 DOM 渲染器，且依赖 `div` 绝对定位、`ch` 单位、`ResizeObserver` 与原生滚动容器，不在本架构共享视图层的范围内。

---

## 2. v1.0 目标与非目标

### 2.1 目标

- **框架无关 Core（v1.0 交付）**：`@belos-street/code-viewer-core` 零 Vue / React / Pinia 依赖，提供类型、PluginManager、headless Engine（订阅 + 版本号）、缓存与行视图模型、虚拟滚动纯函数、`Token[]` 分词与 4 个内置插件、搜索、事件总线与样式 CSS
- **Vue 3 薄适配层（v1.0 交付）**：`@belos-street/code-viewer` 提供 `CodeViewer` 组件与 `/plugin`、`/style.css`、`/plugin/style.css` 导出，README 主要导入路径保持可用
- **React 就绪契约**：Core 的状态订阅（`subscribe` + `getVersion`）、命令式方法（`scrollToLine` 计算、`search`、`updateLinesMeta`、`refresh`、`pluginManager`）和 `LineViewModel` 可直接被 React `useSyncExternalStore` / `useImperativeHandle` 消费（v1.1 实现 React 组件）
- **响应式正确**：`code` / `language` / `theme` / `size` / `plugins` 变化都能正确更新，支持通过 `props.plugins` 或 `pluginManager` 动态注册 / 卸载插件
- **插件接口框架无关**：`PluginContext` 不再暴露 Vue `Ref` / `ComputedRef`，`ProcessedItem` 不再要求 `VNode`
- **性能可证**：前缀和 + 二分虚拟滚动、tokenizer 按语言复用与 `Token[]` 行级缓存、增量处理未缓存可见行；10k 行级示例流畅交互
- **Playground 与 `src/` 展示层重构（Vue 版）**：由统一「场景注册表（Scenario Registry）+ 真实源码样例 `src/samples/`」驱动，交付单一交互式工作台 + 主题示例页 + 文档 / API 页，验收后删除旧 `src/example/` 与 `src/code-examples/`
- **工程闭环**：Vitest 单测（Core 为主）+ GitHub Actions（type-check / lint / test / build / Pages）+ v1.0.0 tag 与 Release

### 2.2 非目标

- **v1.0 不实现 React 组件包**（React 适配层列入 v1.1，见 §9）；v1.0 不创建 `packages/react` 空包，也不安装任何 `react` / `react-dom` 依赖
- 不做 Svelte / Solid / Angular / 原生 JS 组件封装（Core 已为未来适配保留可能，但不投入 v1.0/v1.1 交付）
- 不做 React Native / 小程序原生视图渲染器
- 不做在线 IDE（不引入 Monaco / 文件系统 / 多标签编辑）
- 不新增危险的通用执行能力；插件保持展示层
- 不在 v1.0 做协同编辑、远程加载远端代码等网络能力

---

## 3. 改造项

### 3.1 Monorepo 结构与包构建（V1-P0）

采用 pnpm workspace，独立包管理依赖与 peerDependencies，避免单包里 `vue` / `react` 互相污染。

```text
code-viewer-preview/
├── pnpm-workspace.yaml          # packages: ['packages/*']
├── package.json                 # private workspace 根：聚合脚本 + 共享 devDependencies + 根 Vue demo 脚本
├── vite.config.ts               # 根 Vue demo 开发/构建配置（dev/demo 通过 alias 指向 packages/*/src）
├── vitest.config.ts             # 覆盖 packages/*/src/**/__tests__ 与 src/**/__tests__
├── tsconfig*.json               # paths 指向 packages/*/src，去除 lib/* 别名
├── packages/
│   ├── core/                    # @belos-street/code-viewer-core（纯 TS，无 .vue、无 vue import）
│   │   ├── package.json
│   │   ├── vite.config.ts
│   │   ├── tsconfig.json
│   │   └── src/
│   │       ├── index.ts         # Core 公共入口（类型、Engine、PluginManager、搜索、虚拟滚动纯函数、事件）
│   │       ├── plugin.ts        # ./plugin 子入口（4 个内置插件 + tokenizeLine 等）
│   │       ├── types.ts
│   │       ├── event-bus.ts
│   │       ├── search-code.ts
│   │       ├── plugin-manager.ts
│   │       ├── plugins/         # 4 个内置插件，每个一个 .ts 文件，输出纯 ProcessedItem
│   │       ├── tokenizer/       # 8 个分词器 + index.ts + types.ts，输出 Token[]
│   │       ├── utils/debounce.ts
│   │       └── styles/          # var.css、scroll.css、index.css、syntax-highlight.css 等
│   └── vue/                     # @belos-street/code-viewer（Vue 3 适配层）
│       ├── package.json
│       ├── vite.config.ts
│       ├── tsconfig.json
│       └── src/
│           ├── index.ts         # 导出 CodeViewer + export * from '@belos-street/code-viewer-core'
│           ├── plugin.ts        # re-export '@belos-street/code-viewer-core/plugin'
│           ├── code-viewer.vue
│           ├── render-line.ts   # LineViewModel / Token[] → Vue VNode（P1 收敛）
│           └── hooks/           # Vue 版 use-virtual-scroll、use-item-size
├── src/                         # 现有根 Vue demo 与 11 个示例（原地保留到 V1-P2 原地重构，避免两次搬动）
└── scripts/build-docs.mjs       # P0 暂留，V1-P4 改为 Pages 构建 dist 用途
```

**包命名、版本与依赖关系**：

| 目录 | 包名 | 交付阶段 | 运行时依赖 / peerDependencies | 说明 |
|---|---|---|---|---|
| `packages/core` | `@belos-street/code-viewer-core` | v1.0（V1-P0 建包） | `dependencies: { "mitt": "^3.0.1" }`；无 peerDependencies（`mitt` 构建时 external，不重复内联，由包管理器安装一次） | Core 纯 TS；内置 4 个插件与分词器都在 Core（它们只产出纯数据，与框架无关），未来 React 包直接复用 |
| `packages/vue` | `@belos-street/code-viewer` | v1.0（V1-P0 建包） | `dependencies: { "@belos-street/code-viewer-core": "workspace:*" }`；`peerDependencies: { "vue": "^3.5.0" }`；不含 `pinia` | 沿用已确认的 Vue 包名；README 的 `import { CodeViewer } from '@belos-street/code-viewer'` 与 `from '@belos-street/code-viewer/plugin'` 不变 |
| `packages/react` | `@belos-street/code-viewer-react` | v1.1 新增 | 见 §9（v1.0 不建目录、不加依赖） | 预留对称命名 |

- 版本策略：Core 与 Vue 包在 P0 / P1 期间均为 `0.1.0`，V1-P4 同步升为 `1.0.0`（家族锁步版本，降低本地 `workspace:*` 与 tgz 验证复杂度）。
- 根 `package.json`：保留 `"private": true`（workspace 根永不发布，**移除 `private` 的是 `packages/core` 与 `packages/vue`**），`name` 改为 `"code-viewer-workspace"`（或保持私有标识），补 `"packageManager": "pnpm@12.3.4"`。
- 根脚本（确保用户约定的 4 个出口命令在仓库根目录直接可跑）：
  - `"build:lib": "pnpm --filter @belos-street/code-viewer-core build && pnpm --filter @belos-street/code-viewer build"`（先 Core 后 Vue，保证 Vue dts 引用到 Core 声明）
  - `"type-check": "vue-tsc --build && pnpm -r --filter './packages/*' type-check"`（根 demo/配置 + 各包 src 与测试）
  - `"lint": "eslint . --fix"`（忽略 `dist`、`coverage`；各包源码与测试均纳入）
  - `"test:unit": "vitest"`（`vitest.config.ts` 统一跑 packages 与 src 下的测试）
  - 保留根 demo 的 `dev`、`build`、`build-only`、`preview`、`format`、`build:docs`（P4 调整）。
- 依赖归属：
  - `pinia` 已彻底移除（升级栈时发现根 demo 没有任何 store，只是空调用 `createPinia()`，已从依赖与 `src/main.ts` 一并去掉，见 §7.4）。
  - 共用构建与测试工具（vite、vitest、eslint、typescript、vue-tsc、@vue/test-utils、jsdom、unocss 等）统一保留在根 `devDependencies`；**不使用 `vite-plugin-dts`**（类型声明改由 `tsc` / `vue-tsc` 直接生成，避免 Volar 版本耦合与 api-extractor 传递依赖）。
  - 根 `package.json` 声明 `"engines": { "node": "^22.22.2 || ^24.15.0 || >=26.0.0" }`（对齐 jsdom 31 与 Vitest 5；CI 用 Node 24）。
  - `packages/vue` 声明 `vue` 为 peerDependencies，并在自身 `devDependencies` 声明 `vue`（本地构建/类型检查解析）。
  - 发布包的 `package.json` 补全 `main`、`module`、`types`、`exports`、`files: ["dist"]`、`sideEffects: ["**/*.css"]`、`publishConfig.access: "public"`（`private` 不设置或为 false）。

**构建与导出细节**：

- `packages/core` 构建脚本：`vite build && tsc -p tsconfig.build.json` —— Vite lib 模式负责 JS 入口 `{ index, plugin }`（ES + sourcemap，`external: ['mitt']`，`closeBundle` 小插件产出两份合并 CSS）；随后 `tsc` 以 `declaration: true, emitDeclarationOnly: true, rootDir: "src", outDir: "dist"` 直接生成全部 `.d.ts`（排除测试，且 `tsconfig.build.json` 不 include 根外 `env.d.ts` 以守住 `rootDir`）。
- `packages/vue` 构建脚本：`vite build && vue-tsc -p tsconfig.build.json` —— Vite lib 模式 + `@vitejs/plugin-vue`（不启用 devtools），`external: ['vue', /^@belos-street\/code-viewer-core/]`（避免 Core 重复打包及双实例问题），随后 `vue-tsc` 直出 `.vue` 与 `.ts` 的 `.d.ts`（`tsconfig.build.json` 不配到 Core 源码的 `paths`，保证声明里引用包名 `@belos-street/code-viewer-core`；`build:lib` 先构建 Core 所以类型已存在）。Vue 包 `plugin.js` 是纯 re-export，Rolldown 不为其生成 sourcemap（无独立逻辑需映射）。
- CSS 产物与显式引入策略：
  - Core `src/styles/` 下保留源文件；core `vite.config.ts` 用一个轻量 `closeBundle` 内联插件读取 `var.css` + `scroll.css` + `index.css` 拼接为无外部 `@import` 的 `dist/style.css`，并把 3 个有样式的插件 CSS 拼接为 `dist/plugin/style.css`（不新增 vite-plugin-css 类依赖，避免多 CSS 拷贝后 `@import` 相对路径断裂）。
  - Vue 包构建时把 Core 产出的这两份 CSS 复制到 `packages/vue/dist/`，因此 Vue 包也导出 `./style.css` 与 `./plugin/style.css`。
  - **JS 不隐式 import CSS**（利于 tree-shaking、双框架一致，也避免 CSS 顺序问题）；使用方显式执行 `import '@belos-street/code-viewer/style.css'` 和（按需）`import '@belos-street/code-viewer/plugin/style.css'`。根 demo 在 `src/main.ts` 统一显式引入这两份 CSS（开发态指向 packages 源码样式），11 个示例组件无需逐个加样式 import。
- 包 `exports`（Core 与 Vue 同构）：

```json
{
  ".": { "types": "./dist/index.d.ts", "import": "./dist/index.js" },
  "./plugin": { "types": "./dist/plugin.d.ts", "import": "./dist/plugin.js" },
  "./style.css": "./dist/style.css",
  "./plugin/style.css": "./dist/plugin/style.css",
  "./package.json": "./package.json"
}
```

- 源码迁移与别名清理：
  - 删除整个 `lib/` 目录（文件迁移到 `packages/core` / `packages/vue` 后清理空壳）。
  - `packages/**` 内部一律相对路径 import，禁止 `lib/*` 或跨包深层源码路径引用（Vue 包 import Core 一律用包名 `'@belos-street/code-viewer-core'` 或 `'/plugin'`）。
  - 根 `vite.config.ts`、`vitest.config.ts`、`tsconfig.app.json` 配置包名 → `packages/*/src` 源码的 alias / paths（仅开发、测试、demo 用，精确匹配子路径避免前缀误匹配）；删除 `lib` / `lib/*` 别名。这样 `pnpm test:unit --run` 和根 demo 不需要先 `build:lib` 也能跑源码。
  - 11 个示例（外加未挂载但参与 type-check 的 `meta-usage-demo.vue`）只机械替换 import：组件/类型/搜索来自 `'@belos-street/code-viewer'`，插件来自 `'@belos-street/code-viewer/plugin'`；示例场景、props 用法与数据保持原样到 V1-P2。`line-bg-color-demo.vue` 的 `LineBgColorPlugin` 顺带改到 `/plugin`。
- P0 必须同步完成的 Core 最小去 Vue 化（确保 **P0 出口时 Core 就已经零 Vue 依赖**，不留「Core 先依赖 Vue、P1 再拆」的返工中间态）：
  - `types.ts` 移入 Core 并去 Vue 类型：`Token`、`LineViewModel`、Core 自有 `CSSProperties`（`Record<string, string | number | undefined>`）、`CodeLine` 去掉 `vNode`、`PluginMeta.boxContent?: unknown`、`ProcessedItem.content?: string | Token[]`、`PluginContext` 改纯数据（见 §3.2）。
  - 8 个 tokenizer 的 `h('span', { class }, text)` 机械替换为 `{ text, className }` / `{ text }`（正则与 token 类名规则不变）；`TokenizerInterface.tokenize` 返回 `Token[]`。
  - 4 个内置插件迁入 `packages/core/src/plugins/`：`syntax-highlight` 输出 `Token[]` content，其余 3 个改读 `context.visibleLines`（数组而非 `.value`）。
  - `PluginManager` 迁入 Core 去 Vue 类型：去掉成功 `console.log`，保留重复 / 不存在警告与 install 失败回滚，成功注册 / 卸载 emit 事件。
  - P0 过渡渲染：Vue 包 `line-processor.ts` 先负责把 Core 插件返回的 `ProcessedItem`（含 `Token[]`）转成 Vue VNode 并维持现有组件可跑（旧缓存逻辑暂在 Vue 过渡层，P1 由 Core `LineProcessor` 取代，不在 Core 出现 `vue` import）。

### 3.2 框架无关 Core 契约、响应式与正确性（契约 P0 落地，实现 V1-P1）

**1. 纯数据类型契约（`packages/core/src/types.ts`）**

```ts
export interface Token {
  text: string
  className?: string
}

export type CSSProperties = Record<string, string | number | undefined>

export interface LineViewModel {
  id: string
  index: number // 1-based 行号
  content: string | Token[] // line-content 内容，默认原始文本
  lineNumber?: string
  style?: CSSProperties
  columnHighlights?: ColumnHighlight[]
}

export type PluginContext = {
  codeLines: readonly CodeLine[] // 当前全量行快照
  visibleLines: readonly CodeLine[] // 本次需要处理的行（未命中缓存的可见行）
  language?: LanguageProps
  theme: CodeViewerTheme
  size: CodeItemSize
  eventBus: Emitter<EventPayloads>
} & Record<string, any>
```

- `ProcessedItem`：`container` 仍为 `'view-line-content' | 'line-number' | 'line-content'`，`content?: string | Token[]`，`style?: CSSProperties`，`columnHighlights?: ColumnHighlight[]`，`pluginName: string`（`pluginName` 改为必填类型与实际一致；若自定义插件省略则 Core 合并时兜底填插件 name）。
- `CodeLine` = `RawCodeLine & { index: number }`（**删除 `vNode`**）；`CodeItemSize` 定义在 Core 并由 `CODE_SIZE_MAP`（small 18/12、medium 21/14、large 24/16）提供尺寸纯数据。
- `meta.boxContent`：Core 只透传不渲染（类型 `unknown`）；Vue 适配层继续支持 VNode / 组件渲染（保持现有示例与 Vue 用法可用），React v1.1 使用 `renderBox?: (line: CodeLine) => ReactNode` prop（同时若 `meta.boxContent` 为 ReactNode 也可由 React 适配层解释）。
- `PluginMeta.boxHeight?: number`（V1-P1 新增可选字段，向后兼容）：表示**盒子区域自身的像素高度**（不是整行总高度），与现有 `boxHeightMultiplier`（额外高度 = 行高倍数）语义对齐且优先级更高，精确计算规则见 §3.3 `getLineHeight`。

**2. Headless Engine（`packages/core/src/engine.ts`，纯 TS，无 DOM 依赖也可测试）**

导出 `createCodeViewerEngine(options)` / `CodeViewerEngine`，统一管理原组件里分散的状态与副作用：

- 内部持有：`codeLines` 响应数据（普通数组 + 版本通知，不依赖 Vue ref）、`options`（`language` / `theme` / `size` / `plugins`）、`PluginManager`、`eventBus`、`LineProcessor`、单调递增 `version`。
- 订阅接口（跨框架关键设计）：
  - `subscribe(listener: () => void): () => void`
  - `getVersion(): number`（版本号在每次状态或视图模型变化时 +1；原始 number 天然满足 React `useSyncExternalStore(subscribe, getVersion)` 的快照稳定性要求，无需维护复杂不可变对象）
  - Vue 适配层用 `shallowRef(engine.getVersion())` 在 `subscribe` 回调中同步，触发组件重渲染。
- 选项同步方法（供 Vue `watch` / React `useEffect` 调用）：
  - `setCode(rawLines)`：重建 `CodeLine[]`（`index = i + 1`；缺 `id` 时按 `line-${i+1}` 兜底并在 dev 警告）→ `LineProcessor.invalidateAll()` → 重算当前可见行 → `notify()`。
  - `setLanguage(language)`：更新 `language` → `invalidateAll()` → emit `LANGUAGE_CHANGED` → 重算并 `notify()`。
  - `setTheme(theme)`：更新 `theme` → emit `THEME_CHANGED` → `notify()`。**不失效分词/行处理缓存**：token 配色由 CSS 变量驱动，主题切换不需要重新跑插件分词（仅在模板/属性上更新 `data-theme`）。
  - `setSize(size)`：更新 `size` 并 `notify()`（行高由虚拟滚动 hook 响应 `size` 变化重算，行内容无需重新分词）。
  - `setPlugins(plugins)`：按插件 `name` 对比新旧集合（同名同实例忽略，避免父组件每次 render 传字面量数组导致重复装卸）；卸载移除项、注册新增项（同名不同实例先卸旧再装新），完成后统一失效重算。
- 插件处理入口：
  - `processVisibleLines(visibleLines: readonly CodeLine[])`：记录当前可见行并调用 `LineProcessor.process(visibleLines)`，有新行被处理后 `notify()`。
  - `updateLinesMeta(list)` / `refresh()` / `search(options)`：代理到 `LineProcessor` / `searchCodeLines`；`refresh` 执行 `invalidateAll()` 并重算当前可见行。
  - 外部直接调用 `engine.pluginManager.registerPlugin()` / `uninstallPlugin()` 时，`PluginManager` emit 的 `PLUGIN_INSTALLED` / `PLUGIN_UNINSTALLED` 事件被 Engine 监听 → 统一 `invalidateAll()` + 重算当前可见行 + `notify()`。
- `destroy()`：置销毁标记、取消订阅与事件监听、调用 `pluginManager.destroy()`、清空 `LineProcessor` 缓存。

**3. 纯数据行处理器（`packages/core/src/line-processor.ts`）**

由原 `use-process-lines.ts` 去掉 `h()` 与 `vNode` 后迁入 Core：

- 缓存：`processedLineCache: Set<string>` + `viewModels = new Map<string, LineViewModel>()`（存纯数据，不存框架节点）。
- `LineIdToIndexMap`：改为每次从当前 `codeLines` 动态获取的 `Map<string, number>`（记录数组下标），行替换/重排后 `updateLinesMeta` 不会错位。
- 实时插件列表：每次 `process` 都调用 `pluginManager.getPlugins()`，不再初始化时快照。
- 增量处理：只把「可见但未命中缓存」的行通过 `context.visibleLines` 传给插件；收集结果时按 `ProcessedItem` 合并为 `LineViewModel`（`view-line-content` 合并 `style`、`line-number` 写 `lineNumber`、`line-content` 写 `content` 与 `columnHighlights`）。
- **无处理结果也生成基础 `LineViewModel`**（`content = line.content`，其余字段清空）：彻底根治卸载插件或清除 meta 后旧行号 / 旧 token / 旧背景残留的问题。
- 统一失效入口：`invalidateAll()`（清缓存与视图模型 Map + 递增处理代次）与按行失效（`updateLinesMeta` 只失效对应行 id）；异步 `processVersion` 防竞态，过期 Promise 结果直接丢弃；`destroy` 后不再处理。
- `LineViewModel` → 框架节点的转换在各适配层：`packages/vue/src/render-line.ts` 把 `Token[]` 映射为 `h('span', ...)`、行号映射为 `.line-number` span、列高亮映射为 `.column-highlight` span；React 适配层未来写对应的 `.tsx` 渲染器。

**4. Vue 适配层（`packages/vue/src/code-viewer.vue`）**

- 模板保持现有 DOM class 与 `data-theme` 结构（`code-viewer` / `code-viewer-content` / `view-scroll-placeholder` / `view-lines` / `view-line` / `line-box`），确保 CSS 与视觉不变；每行渲染由当前 `LineViewModel` 派生的 VNode 决定（替换旧的 `codeLine.vNode` 可变引用）。
- `watch` `props.code` / `language` / `theme` / `size` / `plugins` 分别调用 engine 对应 `setXxx` 方法（避免在每次 render 时全量重置）。
- 监听 `visibleLines`（Vue hook 计算）调用 `engine.processVisibleLines(lines)`；`onMounted` 先 `setPlugins` 初始插件完成后再首次 `processVisibleLines`。
- `onBeforeUnmount`：先 `engine.destroy()`（内部已先取消订阅）并清理虚拟滚动资源。
- `defineExpose` 对齐文档与 Core：`{ pluginManager: engine.pluginManager, scrollToLine, search, updateLinesMeta, refresh }`（`refresh` 调 engine）。

**5. 主题 CSS 收口与样式清理（随 V1-P0 CSS 迁移一次完成）**

- 8 套主题外壳变量（border / bg / text / scrollbar thumb 及 hover）全部移入 Core `var.css`，合并 `:root` 默认值与重复 `[data-theme='vscode']` 块；删除未使用的 `--code-viewer-line-box-bg`。
- 插件 `syntax-highlight.css` 只保留 token 配色变量（`[data-theme='...'] .token`）与 `.token.xxx` 规则；删除外壳变量块和两处重复的 `.token { display: inline }`。
- `scroll.css` 增加 `@media (prefers-reduced-motion: reduce) { .code-viewer-content { scroll-behavior: auto; } }`。
- 效果：即使不安装 `SyntaxHighlightPlugin`，切换 8 套主题外壳背景 / 边框 / 文字色仍正确（列入验收）。

**6. 事件总线（`packages/core/src/event-bus.ts`）**

- 只保留实际 emit 的事件并补齐负载类型：
  - `SCROLL` → `{ scrollTop: number; visibleLines: readonly CodeLine[] }`（适配层滚动回调里 emit）
  - `LANGUAGE_CHANGED` → `LanguageProps | undefined`（Engine emit）
  - `THEME_CHANGED` → `CodeViewerTheme`（Engine emit）
  - `PLUGIN_INSTALLED` → `Plugin`、`PLUGIN_UNINSTALLED` → `Plugin`（PluginManager emit）
- 删除未实现的 `LINE_CHANGED` / `LINE_ADDED` / `LINE_REMOVED` / `SELECTION_CHANGED` / `CURSOR_MOVED` 枚举项，避免误导。`eventBus` 从 Core 根入口导出，方便插件与使用方订阅。

### 3.3 虚拟滚动与性能（V1-P1）

- Core 纯函数模块 `packages/core/src/virtual-scroll.ts`（零 Vue / DOM 依赖）：
  - `getLineHeight(line, defaultHeight)`（统一行高纯函数，供 Core 与适配层共用）：`extraHeight = 合法正数 meta.boxHeight ? max(0, meta.boxHeight) : defaultHeight * max(0, meta.boxHeightMultiplier ?? 0)`，返回 `defaultHeight + extraHeight`（对 `NaN` / 非有限数 / 负值做安全回退）。`getBoxStyle` 的盒子高度 = `getLineHeight(line) - defaultHeight`（即 `extraHeight`），与原 `boxHeightMultiplier` 行为完全兼容，同时支持像素级 `boxHeight`。
  - `computeOffsets(items, defaultHeight, getItemHeight?)`：返回长度 `n + 1` 的前缀和数组（`offsets[0] = 0`，`offsets[i]` 为第 i 行起始位置，`offsets[n]` 为总高度），构建 O(n) 一次完成；默认 `getItemHeight` 使用上述 `getLineHeight`（显式传自定义函数时以自定义为准）。
  - `getTotalHeight(offsets)` O(1)、`getLineOffset(offsets, index)` O(1)、`findLineIndexAtOffset(offsets, position)` 二分 O(log n)、`getVisibleRange(offsets, scrollTop, viewportHeight, buffer)` O(log n) 返回 `[start, end)`。
  - `getScrollTopForLine(offsets, lineNumber, viewportHeight)`：行号钳制到 `[1, n]`，位置钳制到 `[0, max(0, totalHeight - viewportHeight)]`。
- Vue 薄 hook `packages/vue/src/hooks/use-virtual-scroll.ts`：
  - `items` / `itemHeight` 支持 `MaybeRefOrGetter`（`toValue` 解包），传 getter 后替换 `codeLines` 或修改 `size` / `meta.boxHeight` / `boxHeightMultiplier` 都能触发 `computed offsets` 重建（行 meta 是响应式对象时，读取这些字段也会被 computed 追踪）。
  - 只负责 `scrollTop` / `containerHeight` 状态、scroll 事件 rAF 合并、`ResizeObserver`（含 `typeof ResizeObserver !== 'undefined'` 兜底）、卸载时移除监听 / disconnect / `cancelAnimationFrame`（挂载时缓存 `container` 元素引用，不依赖卸载时可能已置空的 `containerRef.value`）。
  - `visibleLines` 切片、保持原有返回字段（`visibleLines`、`totalHeight`、`scrollTop`、`scrollToLine`、`getLinePosition`、`getLineStyle`、`getBoxStyle`）以便兼容和测试；`getLinePosition` 直接读前缀和 O(1)。
  - `scrollToLine` 用 Core 计算的位置调用 `container.scrollTo`；根据 `window.matchMedia?.('(prefers-reduced-motion: reduce)').matches` 选择 `behavior: 'auto'`（配合 CSS media query 立即滚动）或 `'smooth'`。
- `use-item-size.ts`（Vue 适配层）：改为 `useItemSize(size: MaybeRefOrGetter<CodeItemSize>)`，`computed(() => CODE_SIZE_MAP[toValue(size)])`，修复 `size` 不响应。
- 语法高亮缓存（Core `packages/core/src/tokenizer/index.ts`）：
  - tokenizer 实例按语言懒加载缓存复用（`Map<string, TokenizerInterface>`），不再每行 `factory.create()`。
  - `Token[]` 行级缓存：key 为 `` `${lang}\0${content}` ``，容量上限（如 2000 条）FIFO 淘汰；`Token[]` 视为只读纯数据，命中缓存直接复用数组引用，**不需要 `cloneVNode`**；分词结果只与 `language + content` 有关，与 theme 无关。
  - 模块内导出 `clearTokenizeCache()` 供测试隔离使用（不进包根公共 API）。
- 搜索（Core `search-code.ts`）：
  - 保持同步 API `searchCodeLines` 与 `SearchOptions` 兼容。
  - 修复 `/g` 零宽匹配死循环（空匹配时手动推进 `lastIndex` 并跳过空结果，到末尾安全退出）；`maxResults !== undefined && maxResults <= 0` 直接返回 `[]`；移除永不执行的 `!searchRegex.global` 分支；非法正则保持不抛异常返回 `[]`（可降级为 `console.warn` 或保持 `console.error`，测试中 spy 断言）。
  - `includeLineNumber` 未实现：保留在类型中兼容或标注保留字段，不新增隐式行为。
- 大文件基准：10,000 / 50,000 行混合可变高盒子用例，验证 DOM 仅存在可视区 + buffer 行，记录首屏、滚动、`scrollToLine` 实测耗时（测试中输出记录，不设易受机器波动影响的严格毫秒阈值）。

### 3.4 `src/` 展示层与 Playground 重构（V1-P2，Vue 版，位于根 `src/`）

目标：打开页面 30 秒内看懂这个组件能干什么，并能亲手改。`src/example` 和 `src/code-examples` 不做表面修补，而是换成**「场景注册表 + 真实源码样例 + 标注定位器」的数据驱动做法**，让首屏工作台、主题示例页、文档代码片段与测试夹具共用同一份数据源。

> 前置门禁（两道）：
> 1. V1-P1 完成（否则切 props / 开关插件的交互无法正常工作）。
> 2. **动手前先单独输出信息架构与视觉方案（含页面布局图/分区、色板与设计 token、交互细节），等用户确认后再写代码**。

#### 1. `src/` 目标目录结构

```text
src/
├── main.ts                       # 引入站点 design tokens、UnoCSS、CodeViewer 核心与插件 CSS
├── App.vue                       # 薄站点壳：顶部导航 + 分区切换 + URL 同步（不引 vue-router）
├── assets/
│   ├── tokens.css                # 站点级 design tokens（亮/暗背景、文字、边框、品牌色、圆角、阴影、间距）
│   └── main.css                  # 基础 reset 与全局排版（替换 create-vue 脚手架 base.css）
├── samples/                      # ★ 真实扩展名的代码样例（IDE 有语法高亮）
│   ├── javascript/queue.js
│   ├── typescript/queue.ts
│   ├── python/queue.py
│   ├── java/JobQueue.java
│   ├── go/queue.go
│   ├── c/queue.c
│   ├── cpp/queue.cpp
│   └── javascript/buggy-auth.js  # 故意包含典型缺陷的代码（仅缺陷标注场景用）
├── scenarios/                    # ★ 场景注册表（纯 TS，单一数据源）
│   ├── types.ts                  # Scenario / CodePreset / DefectSpec 等类型
│   ├── presets.ts                # 用 import.meta.glob 汇总 samples 原始文本 + 语言/展示名元数据
│   ├── registry.ts               # scenarios 列表、按 id 查找、URL query 读写辅助
│   └── items/                    # 每个主题场景一个纯数据/纯函数文件（不散落页面组件里）
│       ├── basics.ts
│       ├── search.ts
│       ├── defects.ts            # 缺陷规则（target 文本定位，不写死列号）+ 场景配置
│       ├── large-file.ts
│       └── custom-plugin.ts      # 自定义插件示例（如 TODO 行标记插件）及其源码说明
├── fixtures/                     # 纯函数工具（可单测、不依赖 Vue）
│   ├── large-code.ts             # 固定 seed 伪随机大文件生成器（1k / 10k / 50k，混合像素高盒子）
│   └── annotations.ts            # 标注定位器：按目标子串/正则动态计算行号与列区间，产出纯 meta
├── components/                   # 通用展示层 UI 组件（不含具体场景硬编码）
│   ├── ScenarioCard.vue          # 统一场景卡外壳（标题、说明、标签、控制区 slot、CodeViewer、用法代码折叠面板）
│   ├── CodeEditorPane.vue        # 受控 textarea 编辑器（等宽字体、行号对齐可选、粘贴/上传 .txt 或代码文件、Tab 缩进处理）
│   ├── ControlBar.vue            # 语言 / 主题 / 尺寸 / 插件开关统一控制栏
│   ├── SearchBar.vue             # 关键字、正则/大小写/全词、防抖、上一个/下一个、命中计数
│   └── DefectBox.vue             # 结构化缺陷详情盒子组件（接收 defect props，替代 27 段内联 h()）
└── views/                        # 四个主分区视图（由 App.vue 按当前分区切换渲染）
    ├── PlaygroundView.vue        # 首屏工作台（左编辑 / 右预览 / 顶控制栏 / 搜索栏）
    ├── ExamplesView.vue          # 主题场景页（遍历 registry 渲染 ScenarioCard）
    ├── DocsView.vue              # 使用指南、插件开发指南、迁移说明（结构化数据渲染）
    └── ApiView.vue               # Props / Expose / Events / 类型 / 主题与插件表（结构化数组驱动）
```

#### 2. 场景注册表契约（`src/scenarios/`）

核心思想：**一个场景是一份配置 + 少量纯函数，而不是一个复制粘贴页面的 `.vue` 组件**。统一外壳样式、暗色适配、加载/空态、代码片段折叠展示都只在 `ScenarioCard.vue` 写一次。

```ts
export interface CodePreset {
  id: string                 // 'js-queue'、'ts-queue' 等
  label: string              // 下拉展示名，如 'JavaScript · 任务队列'
  language: LanguageProps
  fileName: string           // 'queue.js'
  source: string             // ?raw 原始文本（不含行尾多余空行由加载器 trimEnd）
}

export interface DefectSpec {
  id: string                 // 稳定 id，用于开关与搜索去重
  severity: 'error' | 'warning' | 'info' | 'quality'
  lineMatch?: string | RegExp // 按内容匹配所在行（优先），找不到再退回 lineNumber
  lineNumber?: number        // 兜底行号（1-based）
  target: string | RegExp    // 在该行文本中定位列区间的子串或正则
  occurrence?: number        // target 第几次出现（默认第 1 次，避免同名变量标错）
  title: string
  description: string
  suggestion: string
  boxHeight?: number         // 盒子像素高度（配合 Core meta.boxHeight）
}

export interface CodeViewerScenario {
  id: string                 // 'basics' | 'search' | 'defects' | 'large-file' | 'custom-plugin'
  title: string
  summary: string            // 一句话说清解决什么问题
  description: string        // 2～3 句场景说明与操作提示
  tags: string[]             // 用于筛选与 URL 同步
  presetId?: string          // 默认载入的 CodePreset
  language?: LanguageProps
  theme?: CodeViewerTheme
  size?: CodeItemSize
  plugins: Plugin[]          // 默认启用的插件实例/引用
  showInPlayground: boolean  // 是否作为 Playground 的预设模板
  usageSnippet: string       // 面向用户的接入代码片段（纯字符串，可复制）
}
```

- 消费方：
  - `PlaygroundView.vue` 读取 `presets` 与 `scenarios.filter(s => s.showInPlayground)` 作为下拉模板（选中场景模板后把它的 `language` / `plugins` / `theme` 等同步到工作台状态）。
  - `ExamplesView.vue` 遍历 `scenarios` 渲染 `ScenarioCard`，每个场景卡内部仅保留少量差异控制逻辑（如大文件档位、缺陷开关），代码内容与 meta 生成函数来自 `scenarios/items/*` 与 `fixtures/*`。
  - `DocsView` / `ApiView` 直接引用结构化表格数据渲染，并在示例代码块里使用 `CodeViewer` 高亮 `usageSnippet`（自举展示）。

#### 3. 代码样例 `src/samples/` 规范（替换全部 `.txt`）

- **真实扩展名**：文件名与语言一致（`.js` / `.ts` / `.py` / `.java` / `.go` / `.c` / `.cpp`），IDE 打开有语法高亮、缩进规范；删除现有 10 个 `.txt`。
- **统一加载**：`src/scenarios/presets.ts` 使用一次 `import.meta.glob('../samples/**/*.{js,ts,py,java,go,c,cpp}', { query: '?raw', import: 'default', eager: true })` 读取原始文本，按路径映射到 `LanguageProps` 与展示元数据，**禁止在多个 `.vue` 里手写 7 个重复的 import**。
- **排除出项目类型检查与 lint（关键）**：因为 `src/samples/` 含故意有缺陷或类型不严谨的业务片段，必须防止 `vue-tsc` / ESLint 把它们当项目源码检查：
  - `tsconfig.app.json` 的 `exclude` 加入 `"src/samples/**"`（外部 `?raw` 导入仍由 `vite/client` 的 `*?raw` 声明提供 `string` 类型，不受影响；Vite 也只做文本打包，不执行这些文件）。
  - `eslint.config.ts` 的 `globalIgnores` 加入 `'src/samples/**'`。
  - 阶段验收必须实跑 `pnpm type-check` 和 `pnpm lint` 验证没有漏网。
- **内容标准**：7 个语言预设围绕**同一个连贯业务小主题**（例如「带优先级与并发限制的任务队列」在各语言中的核心实现），每个 **25～45 行**（首屏看全貌 + 可轻微滚动、搜索有足够命中），覆盖现有分词器真正能高亮的元素（行/块注释、字符串、数字、关键字、类名/标识符、函数、运算符、标点，以及一条超长行用于展示横向滚动）；不写「这是一个 XX 示例」空洞注释和 `// ... 更多行 ...` 占位。
- `src/samples/javascript/buggy-auth.js` 单独作为缺陷演示预设（40～60 行），与通用语言高亮素材解耦。

#### 4. 旧 11+1 个示例的收敛映射与删除时机

**节奏（已确认）**：
- V1-P0 / V1-P1：保留现有 `src/example/*.vue` 与 `src/code-examples/*.txt` 原样，P0 只机械替换 import 包名并在 `src/main.ts` 引入 CSS，P1 不改这些示例（用于回归核心行为）。
- V1-P2：先实现新的 `views/` + `scenarios/` + `samples/` + `fixtures/` + `components/`，把 `src/App.vue` 切换为新站点壳；浏览器验收通过后，**在同一 V1-P2 阶段内整体删除 `src/example/` 和 `src/code-examples/` 两个目录**，不长期保留双套示例。

| 原示例文件（`src/example/`） | 收敛去向 |
|---|---|
| `simple-code-demo.vue`、`line-number-demo.vue`、`theme-switch-demo.vue`、`syntax-highlight-demo.vue` | Playground 预设模板 + 场景 1 `basics.ts`（多语言切换、8 套主题、行号开关；语言预设即点即看，不再一页平铺 7 个 400px 高的大框） |
| `search-code-demo.vue`、`column-highlight-demo.vue`、`line-bg-color-demo.vue` | 场景 2 `search.ts`（关键字/正则/大小写/全词/显式 `maxResults` 输入、上一个/下一个、命中计数、当前匹配列高亮 + 行背景、点击结果列表跳转；原 `highlightMatches` / `escapeHtml` 预览改用安全的 VNode 分段文本渲染，不用 `v-html` 拼字符串） |
| `code-defect-demo.vue`、`box-height-demo.vue`、未挂载的 `meta-usage-demo.vue` | 场景 3 `defects.ts`（缺陷标注与自定义盒子：`DefectSpec` + 定位器 + `DefectBox` + `meta.boxHeight`，显示/隐藏标注开关、严重程度筛选；行高亮 `bgColor`、隐藏行号等 meta 开关一并在这里演示） |
| `virtual-scroll-demo.vue` | 场景 4 `large-file.ts`（1k / 10k / 50k 档位、固定 seed 生成、混合 `meta.boxHeight` 盒子、显示生成耗时 / 首屏耗时 / 当前 DOM `.view-line` 数量） |
| 原仓库未系统展示的「自定义插件」能力 | 场景 5 `custom-plugin.ts`（一个 20～30 行的自定义插件示例，如「TODO / FIXME 行尾标记与行背景」插件，展示如何编写 `Plugin` 与 `Token[]`/纯文本输出；同时展示通过 `pluginManager.registerPlugin` 动态装卸） |

#### 5. 缺陷标注定位器与盒子方案（`fixtures/annotations.ts` + `DefectBox.vue`）

- 定位器纯函数接口：
  - 输入：`source: string`（当前编辑器里的最新源码文本）、`specs: DefectSpec[]`、当前 `lineHeight`（或 `size`）。
  - 行定位：优先用 `lineMatch` 在各行中查找首个匹配行；未提供或未命中时回退到 `lineNumber`（需在 `1..lines.length` 范围内，否则记为未命中）。
  - 列定位：在行文本中按 `target`（字符串 `indexOf` 第 `occurrence` 次出现，或 `RegExp` `match`）计算真实的 `startColumn` 与 `endColumn = start + matchedText.length`；零宽正则跳过并记为未命中。**不写死列号，右引号漏半截这类问题自然消失**。
  - 输出：`{ lineMetas: Array<{ lineNumber: number; meta: Partial<PluginMeta> }>, resolved: ResolvedDefect[], unresolved: DefectSpec[] }`，其中 `lineMetas` 供调用方映射成当前源码行 id 后通过 `updateLinesMeta` / `code` 更新应用（含 `bgColor`、`columnHighlights`、`boxHeight` 以及交给 `DefectBox` 渲染的结构化缺陷数据）；`unresolved` 在场景卡底部显示「当前代码中有 N 条标注未命中目标文本」提示，**不静默画错位置**。
  - **编辑跟随效果**：用户在工作台/缺陷场景里修改或增删代码行 → 重新跑 locator → 列区间按当前文本重算、目标行按 `lineMatch` 跟随移动、目标被删掉的标注自动隐藏并计数。这直接演示了组件受控更新能力。
- `DefectBox.vue`：接收 `defects: ResolvedDefect[]` 与 `indent?: number` 等结构化 props，内部用普通 `<template>` 渲染标题、描述、建议与 severity 徽章；配色走站点 CSS 变量（错误红 / 警告橙 / 信息蓝 / 质量灰），支持站点暗色模式；不再出现 27 段重复的 `h('div', ...)`。
- 盒子的像素高度与缩进：
  - `boxHeight` 由 `DefectSpec.boxHeight`（或按同组缺陷卡片行数估算的固定像素，如 88 / 112 px）给出，配合 Core `meta.boxHeight`，切换 `size` 时卡片内容不会被压扁或留大白边。
  - 去掉写死的 `ml-12`：用 `em` / CSS 变量按行号列宽计算缩进（例如 `padding-left: calc(2.5em + 1rem)` 相对字号自适应），使盒子与代码起始列对齐。

#### 6. 大文件生成器（`fixtures/large-code.ts`）

- 删除假数据 `virtual-scroll-code.txt`，改为纯函数 `generateLargeCode({ count, seed = 42, boxEvery = 25 }): { source: string; rawLines: RawCodeLine[] }`。
- 使用固定 seed 的轻量 PRNG（如 mulberry32，20 行以内）确定性生成逼真代码行（函数声明、import、类型、日志、条件分支等），**同样输入必然生成同样行内容与盒子位置**，保证压测指标与单测可复现。
- 每 `boxEvery` 行或固定伪随机间隔生成一条性能诊断/调用栈盒子 meta（`boxHeight` 固定像素值），用于验证混合行高前缀和定位；不在 `.txt` 或 `.ts` 源码里预置几千行字符串。

#### 7. 信息架构、视觉与响应式（P2 动手前再出细化视觉稿确认）

- 顶部栏：Logo / 包名与版本号 / 在线链接与 GitHub / 站点明暗切换 / 语言切换（中 / 英）。
- 主导航：`Playground`（默认首屏）/ `示例` / `文档` / `API` 四个分区（顶部 Tab 或侧栏，hash / URL query 同步当前分区，不引 vue-router）。
- Playground 工作台（首屏）：
  - 左：可编辑代码区（`CodeEditorPane` 受控 textarea，支持粘贴 / 上传本地代码文件（用 `File.text()` 读文本并尽量推断语言）/ 示例预设下拉 / 一键重置）。
  - 右：`CodeViewer` 实时预览（验证 Core + Vue 响应式链路）。
  - 控制栏：语言选择（7 种本地；接入 WASM 后扩展）、主题选择（8 套含明暗）、尺寸（small / medium / large）、插件开关（行号 / 语法高亮 / 列高亮 / 行背景 / 缺陷标注——其中缺陷标注开关在当前代码支持时附加预置 `DefectSpec`）。
  - 搜索框：关键字 + 正则 / 大小写 / 全词选项 + 防抖（约 150～200ms）+ 上一个 / 下一个 + 命中计数（绑定 `search` / `scrollToLine` / `updateLinesMeta`）。
  - 大文件压测快捷入口：工作台可一键载入 10k / 50k 行并展示耗时与可见 DOM 行数指标。
  - 状态同步：URL query（`view` / `preset` / `lang` / `theme` / `plugins` / `size` 等）可分享；复制链接按钮。
- 站点明暗模式与 UnoCSS 配合：`uno.config.ts` 当前 `presetUno()` 默认使用 `.dark` class 策略，因此站点切换明暗时必须同步切换 `document.documentElement.classList` 的 `.dark`（并更新本地存储与 `<meta>` 颜色），不能只用 UnoCSS `dark:` 却不加 `.dark` 类。CodeViewer 自身的 `theme` 与站点外壳明暗解耦（默认联动为相近明/暗主题，但用户可单独选 8 套任意 CodeViewer 主题）。
- 视觉设计 token：新建 `src/assets/tokens.css` 与 `main.css` 替换脚手架 `base.css`（统一背景、表面、边框、主文字/次文字、品牌强调色、圆角、阴影、间距与等宽字体栈）；`ScenarioCard` 统一预览区高度（如桌面 `420px`、缺陷场景 `520px`），不再出现 `h-80` / `h-96` / `h-[600px]` / `h-300px` 混用。
- 响应式：桌面双栏（编辑 / 预览并排）、平板与手机（≥375px）上下排布，控制栏 flex-wrap 折行，不出现横向页面溢出；retina 屏边框与字号清晰。
- 可访问性：所有按钮/控件键盘可聚焦且有可见 focus 环；搜索框和 select 有 `<label>` 或 `aria-label`；遵循 `prefers-reduced-motion`；文字与背景对比度达标；编辑区变更公告适度使用 `aria-live`（仅用于搜索结果计数，避免每次按键刷屏）。
- v1.1 可选联动（不计入 v1.0 验收）：React 包完成后在 Playground 增加「Vue / React 同一 Core」预览切换，作为跨框架实证。

### 3.5 高亮引擎升级：可选接入 coder-mate-core WASM（V1-P3，已完成，见 §16）

现状：7 个手写语言分词器（+ generic），语言和主题扩展成本高；`coder-mate-core` 已有 17 语言 / 10 主题的 Go FSM 引擎与 WASM 入口（v1.0.0 已发布，含 `coder-mate.wasm` 预构建产物）。

> 状态（2026-12-24）：已按 §16 落地并持续增强：实际 API 为 `createWasmSyntaxHighlightPlugin` / `loadCoderMateWasm`（不依赖 coder-mate-core v1.1 npm 包，直接由 Go 源码编译 `.wasm`），Playground 默认 WASM 引擎，支持全部 17 种语言与 18 套主题（10 套 coder-mate 配套调色板），加载失败自动降级本地 JS，Pages 工作流构建时生成 WASM；npm 仍未发布。

计划（原始规划保留作记录）：

- 高亮插件抽象为「引擎可插拔」：`SyntaxHighlightPlugin` 默认用本地 JS 引擎（零依赖、同步、开箱即用）；新增可选 WASM 引擎配置（如 `createSyntaxHighlightPlugin({ engine: 'wasm', ... })`）
- **Core `Token[]` 契约的协同收益**：本地分词器与插件已经统一输出 `Token[]`，WASM 的 `codeToTokens`（或按行 token 导出）只需直接映射成 `Token[]`，不再需要整段 HTML 解析或 VNode 转换；WASM 插件放在 Core 后，Vue 与未来的 React 包可同时受益
- 依赖 coder-mate-core v1.1 的 token 导出；若 v1.1 未就绪，v1.0 先交付本地引擎，WASM 插件顺延（在 V1-P3 前再确认）
- 接入细节：动态加载 `coder-mate.wasm` + `wasm_exec.js`（支持 `wasmUrl` / `wasmExecUrl` 配置）；异步初始化（插件 `processedLines` 已支持 Promise）；加载失败自动降级本地 JS；主题 / token 类型映射到现有 `.token.*` 类名或内联色值；按行 / 内容 hash 缓存（复用 Core 缓存层）
- 联动收益：code-viewer-preview 的 Playground 作为 coder-mate-core 的浏览器真实用例；两个仓库 README 互相引用，演示区展示引擎切换（JS vs WASM 耗时对比）

### 3.6 文档、演示与发布（V1-P4）

- README 重构（不额外制造重复文档文件）：
  - 根 `README.md`：项目定位（Core + Vue 3 + React 适配层，React 本地实现见 §13，npm 暂未发布）、在线 Playground 链接、截图（`assets/playground.png`）、`pnpm add @belos-street/code-viewer` 安装说明（Core 由 Vue 包自动带入）、显式引入两份 CSS 说明、30 秒示例、Props / Events / Expose 表、4 个插件列表、18 套主题列表、浏览器支持、Monorepo 开发与贡献命令（`pnpm build:lib` / 测试 / 本地 pack 冒烟）。
  - 自定义插件章节更新为新 `PluginContext`（纯数组 `visibleLines`）与 `Token[]` 示例；补充「v0.1.0 → v1.0 迁移说明」：包内目录收敛、插件 context 去 `Ref`、去 `VNode`、显式 CSS 引入、`EventName` 收敛。
  - `packages/core/README.md` 简述 Core 独立用途（纯 TS 引擎、自定义分词与插件、供未来 React/Svelte 适配使用）；删除或更新原 `lib/plugin/README.md`、`token/README.md` 里的 `lib/*` 过时示例。
- 新增英文 `README.en.md`，配合 GitHub 英文 About / topics 做海外曝光。
- 文档站：Playground 同站包含文档页与 API 页；`docs/` 产物已在 P0 移出仓库，P4 删除或改造 `scripts/build-docs.mjs` 使构建直接产出 `dist/` 供 Pages 上传；GitHub Actions 自动构建部署（`base` 由环境变量控制：默认 `/code-viewer-preview/`，自定义域名可 `/`）。
- 本地 `pnpm pack` 冒烟流程（**Monorepo 未发 npm 时的关键细节**）：
  - `pnpm build:lib` 后分别执行 `pnpm --filter @belos-street/code-viewer-core pack` 与 `pnpm --filter @belos-street/code-viewer pack`，确认两个 tgz 内 `package.json` 的 `workspace:*` 已被 pnpm 重写为具体版本（如 `0.1.0` / `1.0.0`）。
  - 因为 Core 尚未发布到 npm，外部临时工程单独安装 Vue tgz 会尝试从 registry 拉取 Core 而失败。临时消费工程需：
    1. 用 `file:` 依赖同时声明两个本地 tgz（或只声明 Vue tgz）；
    2. 在临时工程的 **`pnpm-workspace.yaml`** 中配置（pnpm 12 已不读 `package.json` 的 `pnpm` 字段；若临时工程也是 esbuild 等构建脚本被拦，可在同一文件加 `allowBuilds: { esbuild: true }`）：

       ```yaml
       overrides:
         '@belos-street/code-viewer-core': file:<core.tgz 绝对路径>
       ```
  - 该冒烟在 V1-P0 与 V1-P4 都执行。
- 发布流程：`pnpm build:lib` → 双 tgz `pnpm pack` 冒烟 → Core 与 Vue 版本同步改 `1.0.0` → tag `v1.0.0` → Release notes（breaking changes / 新 API / Core 跨框架说明 / Playground 截图）；如决定公开发布 npm，按依赖顺序先 Core 后 Vue 发布并补 `release.yml` 与 `NPM_TOKEN`（默认仍不发 npm）。截至 §16.13：GitHub Release `v1.0.0` 已发布，npm 仍未发布；当前 `main` 在 `v1.0.0` tag 之后已包含 V1-P3 等更新但未 bump 版本，正式发版策略待用户确认。

### 3.7 测试与 CI

- Vitest 分两层（目标：Core 核心模块语句覆盖率 ≥ 70%，冲击 80%+；Vue 适配层覆盖关键交互路径）：
  - **Core 纯逻辑测试（占大头，运行快、无需挂载组件）**：`search-code`、虚拟滚动纯函数（前缀和 / 二分 / 可见区间 / 滚动位置计算）、`PluginManager`、`LineProcessor`（缓存命中、失效、无结果回退、meta 映射、防竞态）、`Engine`（订阅通知、选项 diff、事件 emit、动态插件注册刷新、`theme` 不失效分词缓存、`destroy`）、`tokenizer`（各语言代表性片段 `Token[]` 结构、实例复用、行缓存命中）。
  - **Vue 适配层测试（@vue/test-utils + jsdom）**：Vue `useVirtualScroll` DOM 绑定、`CodeViewer` 组件挂载 / props 更新 / 插件动态开关 / `defineExpose` / 大文件 DOM 有界 / 卸载清理。
  - v1.1 再加 React 适配层测试（见 §9，v1.0 不引入 `@testing-library/react`）。
- CI（`.github/workflows/ci.yml`）：`pnpm install --frozen-lockfile` → `pnpm type-check` → `pnpm lint` → `pnpm test:unit --run` → `pnpm build:lib` → `pnpm build`（构建 demo 到 `dist`，不再生成或提交 `docs/`）；PR 与 main 都跑。
- 部署（`.github/workflows/pages.yml`）：main 推送（或 CI 通过后）自动构建并发布 Pages（上传 `dist` artifact，配置 `permissions: pages: write` 与 `id-token: write`）。
- 死代码清理：`llm-prompt.md`（P0 提交删除）、`docs/`（P0 删除并 gitignore）、无引用的 `lib/utils/throttle.ts` 与 `lib/utils/index.ts`（迁移时不带入新包，直接删除）、`--code-viewer-line-box-bg` 与重复 `.token` 规则；V1-P2 新 `src/` 页面验收通过后整体删除旧 `src/example/` 与 `src/code-examples/`（含零引用的 `virtual-scroll-code.txt` 与重复的 `line-number-code.txt`）。确保 `pnpm lint` 无 error。

---

## 4. 阶段划分

| 阶段 | 内容 | 出口 |
|---|---|---|
| V1-P0 Monorepo 与 Core 纯数据骨架 | pnpm workspace；`packages/core`（`@belos-street/code-viewer-core`）与 `packages/vue`（`@belos-street/code-viewer`）包骨架、lib 构建、d.ts、CSS 独立导出、peerDependencies / `workspace:*` 元数据、`packageManager`；`lib/` 代码按归属迁移并删除 `lib/*` 别名；tokenizer / 类型 / 4 个插件完成最小去 Vue 化（Core 出口即零 Vue 依赖）；主题外壳变量收口与样式去重（随 CSS 迁移）；11 个示例改包名 import 且可用；删除 `llm-prompt.md` 与 `docs/` 产物并 gitignore；补双包导出冒烟单测 | 根目录 `type-check` / `lint` / `test:unit --run` / `build:lib` 全绿；Core 产物 grep 无 `vue`；双 tgz `pnpm pack` + 本地 override 在临时 Vue 工程安装渲染通过；分批 commit（不 push） |
| V1-P1 Core 引擎与核心性能 | Core `LineProcessor`（`LineViewModel` + 缓存与统一失效）、Headless Engine（订阅/版本号、props 对应 setter、动态插件 diff、事件、`refresh`）、前缀和 + 二分虚拟滚动纯函数（含 `getLineHeight` 支持 `meta.boxHeight` 像素高度）、`Token[]` 行缓存与 tokenizer 复用、搜索边界 bug 修复；Vue 适配层薄壳化（响应式 hook + `render-line.ts` + `defineExpose` 对齐）；旧示例保持回归可用 | 根目录四项检查全绿；Core + Vue 单测全绿（含 `boxHeight` 优先级与兼容用例）；10k 行混合高度定位与 DOM 有界验证通过；分批 commit（不 push） |
| V1-P2 `src/` 与 Playground 重构（Vue 版） | 先输出信息架构与视觉方案并等用户确认；确认后落地 `src/scenarios` 场景注册表 + `src/samples` 真实扩展名样例（`?raw` glob，排除出 tsconfig/eslint）+ `src/fixtures`（标注定位器、固定 seed 大文件生成器）+ 首屏工作台 + 5 个主题场景卡（统一 `ScenarioCard` 外壳）+ 文档 / API 页 + 站点 tokens / 暗色 class / 响应式 / 可访问性；验收通过后整体删除 `src/example/` 与 `src/code-examples/` | 根目录四项检查 + `pnpm build` 全绿；`src/samples` 不触发 type-check/lint 报错；locator 与大文件生成器单测通过；浏览器验收清单通过；移动端 375px 无横向溢出；无 console error；旧两目录已删除 |
| V1-P3 WASM 高亮（已完成，见 §16） | 引擎可插拔 + coder-mate-core WASM 插件（输出 `Token[]`）+ 失败降级本地 JS + 映射与对比展示；实际落地 `createWasmSyntaxHighlightPlugin` / `loadCoderMateWasm`，默认 WASM 引擎，17 语言与 18 主题 | 已不再依赖 coder-mate-core v1.1 npm 包（直接从 Go 源码编译 `.wasm`）；加载失败自动降级本地引擎，Pages 线上实测通过 |
| V1-P4 工程与发布 v1.0.0（已完成，见 §14/§15） | 覆盖率门禁与补齐、CI、Pages Actions 部署（base 环境变量）、README / README.en.md / 迁移说明、双包版本升 `1.0.0`、Release v1.0.0 | 三包锁步 `1.0.0`；CI 全绿；GitHub Pages 自动更新（§16.10 起线上含真实 WASM）；三包 tgz 冒烟通过；tag `v1.0.0` 与 Release 已发布 |
| v1.1 React 适配层（不属于 v1.0 出口；§13 已完成本地实现并锁步 1.0.0） | 新建 `packages/react`（`@belos-street/code-viewer-react`）薄适配层、React 单测、React 示例与冒烟（见 §9） | 本地包不改 Core 契约即可渲染与交互，Vue 既有测试不回退；独立 v1.1 版本演进与 npm 发布未开始 |

依赖关系：V1-P1 先于 V1-P2（Playground 切 props / 开关插件依赖 Engine 与 Vue 适配层响应式正确）；V1-P3 可选且依赖 coder-mate-core v1.1 的 token 导出，可独立拆出；V1-P4 贯穿补齐，最后发布 v1.0.0；v1.1 React 适配层依赖 v1.0 稳定的 Core `Engine` 与 `LineViewModel`。

---

## 5. 验收标准

### 5.1 构建与消费

- `pnpm build:lib` 产出 `packages/core/dist/` 与 `packages/vue/dist/`，两者均包含 ESM（`index.js`、`plugin.js` + sourcemap）、`.d.ts`（`index.d.ts`、`plugin.d.ts` 及引用类型）、`style.css` 与 `plugin/style.css`。
- Core 纯净性：
  - `packages/core/package.json` 无 `vue`、`react`、`pinia` 的 dependencies / peerDependencies
  - `packages/core/dist/*.js` 与 `.d.ts` 中 grep 不到 `from 'vue'` / `from 'react'`（或 `import ... 'vue'`）
- Vue 包：
  - `rollup` external 配置使 Vue 运行时未被打入 `dist/*.js`；`peerDependencies` 含 `vue`，`dependencies` 含 `@belos-street/code-viewer-core`，不含 `pinia` / `react`
  - `import { CodeViewer } from '@belos-street/code-viewer'`、`import { SyntaxHighlightPlugin, LineNumberPlugin, ColumnHighlightPlugin, LineBgColorPlugin } from '@belos-street/code-viewer/plugin'` 均可用
- 本地 `pnpm pack` 冒烟：Core 与 Vue 各打出 tgz，在全新 Vue 3 + Vite 临时工程中通过本地 `file:` + `pnpm-workspace.yaml` 的 `overrides` 安装后：
  - 显式引入 `style.css`（及使用高亮插件时的 `plugin/style.css`）可正常渲染代码、行号与语法高亮
  - 不安装 `SyntaxHighlightPlugin` 时切换 18 套 `theme`，背景 / 边框 / 文字色仍正确
  - 消费工程 `vue-tsc` 类型检查通过
- 仓库内无 `lib/` 目录与 `lib/*` 别名残留；`docs/` 不再被 git 跟踪。

### 5.2 核心功能与回归

| 场景 | 期望 |
|---|---|
| 修改 `:code` | 行内容 / 行号 / 总高度更新；`updateLinesMeta` 仍按 id 在新行集合中正确定位 |
| 切换 `language` | 高亮立即按新语言重算（行缓存失效） |
| 切换 `size` | 字号与默认行高更新，总高度与虚拟滚动位置同步重算 |
| 切换 `theme` | 外壳变量 + token 配色同时生效（即使未装高亮插件外壳仍正确）；**不触发重新分词** |
| 动态增删 `plugins`（props 或 `pluginManager`） | 样式与处理结果即时更新，卸载后无旧行号 / 旧高亮残留 |
| `codeViewerRef.pluginManager` | 可访问；`registerPlugin` / `uninstallPlugin` 后视图自动更新 |
| `refresh()` | 清空行缓存并重算当前可见行 |
| `scrollToLine`（含可变高盒子） | 目标行定位准确，不越界；`prefers-reduced-motion` 下无平滑动画 |
| `meta.boxHeight` 与 `boxHeightMultiplier` | `boxHeight`（像素）设置时盒子额外高度精确等于该像素值并优先于 `boxHeightMultiplier`；未设 `boxHeight` 时按倍数 × 行高回退；非有限数/负值不产非法负高度 |
| 搜索 | 关键字 / 正则 / 大小写 / 全词 / `maxResults`（含 0）结果正确；非法正则不抛异常；零宽正则不卡死 |
| 自定义插件接口 | `context.visibleLines` 为数组（插件内不写 `.value`），返回 `ProcessedItem` 可只含纯字符串或 `Token[]` |
| 10,000 行 + 混合盒子 | 只有可视区 + buffer 行在 DOM；定位 O(1) / 查找 O(log n)；首屏与滚动耗时有实测记录 |

### 5.3 Playground 验收

- 信息架构与视觉方案在动手前已确认
- `src/` 新结构落地：`scenarios` 场景注册表被 Playground 预设、主题示例卡与文档代码片段共用；`src/samples` 为真实扩展名文件，经一次 `import.meta.glob('?raw')` 加载，无手写重复 import
- 旧目录已清理：`src/example/` 与 `src/code-examples/`（含全部 `.txt`）在新页验收通过后删除，仓库不再残留旧示例；`meta-usage-demo.vue` 等有用能力已映射进场景 3
- `src/samples/**` 已被 `tsconfig.app.json` exclude 与 eslint `globalIgnores` 排除，`pnpm type-check` 与 `pnpm lint` 不因故意有缺陷的样例文件报错
- 实时编辑：改代码 → 预览即时更新（含语法高亮 / 行号 / 搜索高亮）
- 控制栏所有开关可用：语言（17 种 coder-mate 支持语言，含 10 种 WASM 扩展样例）、主题（18 套：8 套通用 + 10 套 coder-mate 配套主题）、尺寸、高亮引擎（默认 coder-mate WASM，失败自动降级本地 JS）、插件开关、搜索（防抖 + `maxResults` + 上一个/下一个 + 命中计数）、缺陷标注开关、大文件档位（1k / 10k / 50k）
- 缺陷标注：不再写死列号（全部由 locator 按 `target` 计算）；增删/移动代码行后标注跟随目标代码移动，找不到目标的条目标记为未命中且不画错位高亮；盒子使用 `meta.boxHeight` 像素高度与自适应缩进，切换 `size` 不错位
- 主题与暗色：站点切换 `.dark` class 后 UnoCSS `dark:` 与站点 tokens 同时生效；CodeViewer 的 18 套 `theme`（含 10 套 coder-mate 配套主题）独立可切
- 首屏有清晰的定位文案、安装命令、GitHub 与文档入口；桌面与 375px 宽度下无横向溢出
- 无 console error；WASM 已默认接入并部署到线上 Pages：加载成功时高亮结果与本地引擎一致，加载失败自动降级，展示引擎耗时对比

### 5.4 工程门禁

- 在仓库根目录执行并通过：`pnpm type-check`、`pnpm lint`、`pnpm test:unit --run`、`pnpm build:lib`（另加 demo 构建 `pnpm build` 验证 Pages 产物可生成）
- Core 核心模块单测语句覆盖率 ≥ 70%（CI 统计并门禁）
- GitHub Actions 在 PR 与 main 上运行全部检查；main 推送自动部署 GitHub Pages（不依赖仓库内 `docs/`）
- v1.0.0 tag + Release notes 发布（Core 与 Vue 包版本同步 `1.0.0`）；根 README / README.en.md 与迁移说明更新完毕

---

## 6. 风险与缓解

| 风险 | 缓解 |
|---|---|
| Core 抽象过度设计，为了假想的 React 而增加 v1.0 复杂度 | 严守 Core 只放「当前 Vue 也用得着」的引擎与纯函数；v1.0 只写 `packages/core` + `packages/vue`，不提前写 React hook 或通用渲染器工厂 |
| Core 引擎与 Vue 响应式协作出现循环更新 / 多次重算 | Engine 只做版本号通知，Vue 用 `shallowRef` 接收版本并 `watch` props 调 setter；加并发版本号防旧异步覆盖新结果；单测覆盖连续切换 props 与插件场景 |
| `PluginContext` 与 `Token[]` 破坏性变更影响示例或文档 | v0.1.0 未发布 npm，允许收敛；内置 4 插件与 11 个示例在 P0/P1 同步适配；README 与 Release notes 明确列迁移表 |
| 卸载插件 / 清 meta 后视图残留 | Core 输出 `LineViewModel` 纯数据，无处理结果也生成基础模型，Vue 每行 VNode 完全由当前模型渲染（废弃持久 `vNode` 引用） |
| Monorepo 本地 `pnpm pack` 因 Core 未发 npm 导致临时工程解析失败 | P0 出口已用双 tgz + 临时工程 `pnpm-workspace.yaml` `overrides` 跑通；注意 pnpm 12 不再读取 `package.json` 的 `pnpm` 字段 |
| 虚拟滚动重写引入定位错位 | Core 纯函数单测覆盖前缀和、边界二分、可变高与 `scrollToLine` 钳制；Vue hook 测试与现有示例回归；保留 `scrollToLine` 签名 |
| P0 迁移 + 去 Vue 化范围过大导致中间态编译不过 | 先建空包与构建配置并跑通空入口构建，再分批迁入纯模块 → 分词器与插件 → Vue 组件与示例 import；P0 出口统一验收 |
| Playground 范围膨胀 | 动手前先出信息架构与视觉方案确认；冻结为「单工作台 + 3～5 个专题示例」，不引入 Monaco / 路由框架 |
| WASM 交付复杂度（异步、体积、兼容） | 作为可选插件 + 动态加载 + 失败降级到本地 `Token[]` 引擎；不阻塞 v1.0 本地引擎交付 |
| Pages 构建路径差异 | `base` 走环境变量；本地开发、Actions 部署分别配置；产物只取 `vite build` 的 `dist`，不回写 `docs/` |
| 真实扩展名样例被误当项目源码做类型检查 / lint | `src/samples/` 内文件只通过 `?raw` 作为字符串引入，不执行；在 `tsconfig.app.json` exclude 与 eslint `globalIgnores` 同步排除该目录，并在 P2 出口实跑两条命令验证 |
| 标注定位器在用户改代码后匹配不到目标 | 优先 `lineMatch` + `target` 定位，未命中项进入 `unresolved` 列表计数展示，不生成错位高亮；单测覆盖移动行、改名、删除目标、同名多次出现（`occurrence`）场景 |
| 场景注册表只做「数据套壳」导致专题交互反而僵硬 | `ScenarioCard` 只统一外壳（标题/说明/标签/预览框/代码折叠），每个场景的差异控制区通过 slot 或 `items/*.ts` 工厂函数组合，允许场景内持有局部交互状态 |

---

## 7. 决策记录

### 7.1 2026-12-22 跨框架架构决策（本轮已确认）

- **是否做跨框架 Core**：确认把核心抽成框架无关 Core，分别用薄适配层提供框架组件；这里的「全平台」限定为 Web 跨框架（Vue 3、React 等），不含 React Native / 小程序原生渲染器。
- **交付节奏**：现在抽 Core；**v1.0 先交付 Core + Vue 3**；**React 组件包放 v1.1**。v1.0 不创建 `packages/react` 空包、不安装 React 相关依赖、不加 `@testing-library/react`。
- **仓库与包结构**：采用 pnpm Monorepo 独立包。
  - `packages/core` → `@belos-street/code-viewer-core`（纯 TS，含框架无关的 4 个内置插件与 tokenizer）
  - `packages/vue` → **`@belos-street/code-viewer`**（Vue 3 主包，沿用 2026-12-21 已确认的包名，保持 README 导入路径不变）
  - v1.1 预留 `packages/react` → `@belos-street/code-viewer-react`（命名对称；若发布前希望 Vue 包也叫 `-vue` 并以根名做兼容别名，可在 V1-P4 发布前最后确认一次，默认不改）
- **插件接口破坏性收敛**：确认允许 v1.0 将自定义插件接口改为框架无关契约（`PluginContext` 去 `Ref` / `ComputedRef` 改只读数组，`ProcessedItem.content` 为 `string | Token[]`，移除 `CodeLine.vNode` 与 Core 内 `VNode` 类型）；Vue 富节点通过 Vue 适配层（`meta.boxContent` / slot）承载，React 未来通过 `renderBox` 承载。
- **派生落地约定（本次按最小复杂度原则确定）**：
  - Core 订阅模型采用 `subscribe(listener)` + `getVersion(): number`（版本号单调递增），同时天然兼容 Vue `shallowRef` 与 React `useSyncExternalStore`。
  - 主题色全部由 CSS 变量驱动，`setTheme` 不失效分词/行处理缓存。
  - JS 不隐式 import CSS；CSS 通过两份 `exports` 文件显式引入，根 demo 在 `src/main.ts` 统一引入。
  - Core 与 Vue 包版本锁步（P0/P1 为 `0.1.0`，V1-P4 同步 `1.0.0`）；内置插件放在 Core 以便未来多框架直接复用，Vue 包通过 `./plugin` 再导出保持兼容。

### 7.2 2026-12-21 决策（沿用与被取代情况）

- **包名 `@belos-street/code-viewer`**：仍有效 → 现在作为 Vue 主包名（见 §7.1）。
- **先不发 npm、用 `pnpm pack` 本地验证；`version` 到发布阶段再升 `1.0.0`**：仍有效（执行方式调整为双包 tgz + 本地 `overrides` 冒烟，两包同步升版本）。
- **`docs/` 生成产物从仓库移除、改为 Actions Pages 部署**：仍有效（提前到 V1-P0 删除并 gitignore，V1-P4 接 Actions）。
- **删除空 `llm-prompt.md`**：仍有效（工作区已删，V1-P0 提交）。
- **原「根入口 `lib/index.ts` 收敛为只导出 core」**：已被 Monorepo 包结构取代（不再有 `lib/` 入口，改由 `packages/vue/src/index.ts` 与 `packages/core/src/index.ts` 承担对应职责；插件仍只走 `/plugin` 子路径）。
- **WASM 高亮（coder-mate-core）**：仍默认可选、依赖 coder-mate-core v1.1 的 token 导出；在 V1-P3 前再确认是否纳入。
- **Playground 技术选型**：默认继续 Vue 3 + Vite + UnoCSS，不引入 Monaco / vue-router；V1-P2 动手前先输出信息架构与视觉方案确认；是否增加 Playwright 截图 / GIF 自动化待 P4 前确认。

### 7.3 2026-12-22 `src/` 与示例素材体系决策（本轮已确认）

- **改造判断**：现有 `src/example` 和 `src/code-examples` 不只是「简陋」，而是存在逐字节重复文件（`syntax-highlight-code.txt` 与 `line-number-code.txt` 同 sha256）、零引用死文件（`virtual-scroll-code.txt`）、未挂载示例（`meta-usage-demo.vue`）、错位硬编码列号与重复 `h()` 内联节点等问题，需要**换做法**（详见 §1.3 专项核对与 §3.4），而不是继续往 `.txt` 里补几行代码。
- **旧目录去留时间**：V1-P0 / P1 保留旧 11 个挂载示例与 `.txt` 素材（P0 仅改 import 包名 + `main.ts` 引 CSS），用于核心回归；**V1-P2 新场景页与工作台浏览器验收通过后，在同一 P2 阶段内整体删除 `src/example/` 与 `src/code-examples/`**，不长期保留两套示例。
- **代码样例格式**：弃用 `.txt`，改用 `src/samples/` 下的真实扩展名源码文件（`.js` / `.ts` / `.py` / `.java` / `.go` / `.c` / `.cpp`）+ 一次 `import.meta.glob('?raw')` 自动加载；**必须把 `src/samples/**` 加入 `tsconfig.app.json` exclude 和 eslint `globalIgnores`**，避免故意有缺陷的样例代码导致 `type-check` / `lint` 失败；7 个语言样例围绕同一业务小主题、每个 25～45 行。
- **架构方式**：采用「场景注册表（`src/scenarios`）+ 统一外壳组件（`ScenarioCard`）+ 薄分区视图（`src/views`）」替代 12 个碎片示例页；`App.vue` 只做导航壳与 URL 同步，不引入 vue-router。
- **标注定位与盒子高度**：确认同时做两项：
  1. 标注定位器纯函数（`src/fixtures/annotations.ts`）：按目标子串 / 正则动态计算 `startColumn` / `endColumn`、按 `lineMatch` 跟随代码行移动，未命中项显式计数不画错位高亮；详情卡片用 `DefectBox.vue` 结构化渲染。
  2. Core `PluginMeta` 新增可选 `meta.boxHeight`（盒子自身像素高度，优先于 `boxHeightMultiplier`，向后兼容），随 V1-P1 的 `getLineHeight` 一并实现并补单测。

### 7.4 2026-12-22 技术栈升级决策（用户授权酌情升级 / 变更，已完成并验证）

在 V1-P0 提交后、V1-P1 大量单测编写前执行，避免 P1 测试写完再适配新工具链：

| 领域 | 原版本 | 升级后版本 | 说明 |
|---|---|---|---|
| Vue | `^3.5.13` | `^3.5.48` | 3.5 最新稳定；3.6 仍为 RC，不追 |
| Vite / 插件 | `vite ^6.2.4` / `plugin-vue ^5.2.3` / `devtools ^7.7.2` | `vite ^8.4.5` / `plugin-vue ^6.1.2` / `devtools ^8.2.1` | Vite 8（Rolldown）稳定线；三者 peer 明确兼容 Vite 8；保留开发时 devtools 体验 |
| 测试 | `vitest ^3.1.1` / `jsdom ^26` / `@vue/test-utils ^2.4.6` | `vitest ^5.1.2` / `jsdom ^31.3.0` / `@vue/test-utils ^2.6.0` | Vitest 5 peer 明确支持 Vite 8；jsdom 31 要求 Node `^24.15.0`，本机 24.20 满足 |
| TypeScript / 类型检查 | `typescript ~5.8.0` / `vue-tsc ^2.2.8` | `typescript ~6.0.3` / `vue-tsc ^3.4.4` | `typescript-eslint@8.77` 支持上限 `<6.1.0`，同时满足新版 `@vitest/eslint-plugin` 的 `>=6.0.0`；**不追 TypeScript 7.x**（原生编译器大改版，生态尚未全部跟上） |
| Lint / 格式化 | `eslint ^9.22.0` 等 | `eslint ^10.17.0` / `eslint-plugin-vue ^10.14.0` / `config-typescript ^14.9.0` / `vitest-eslint ^1.6.28` / `prettier 3.10.3` | 所有插件 peer 均声明支持 ESLint 10；Node 24 原生加载 `eslint.config.ts`，无需 `jiti` |
| 类型声明构建 | `vite-plugin-dts` | **移除**，改为 Core `tsc` / Vue `vue-tsc` 直接 emitDeclarationOnly | 去掉 Volar 版本耦合、`@microsoft/api-extractor` 等传递依赖；实测声明结构与 exports 完全匹配 |
| 依赖精简 | 含 `pinia`、`npm-run-all2`、`@vitejs/plugin-vue-jsx`、UnoCSS `presetWebFonts` / `presetTypography` | **全部移除** | 项目无 JSX/TSX 文件、无 store；`build` 改为 `pnpm type-check && vite build`；`presetWebFonts` 会在构建时请求 Google Fonts，弱网/CI 易抖动且项目未用其字体工具类 |
| Node 要求 | 未声明 | `engines.node` = `^22.22.2 \|\| ^24.15.0 \|\| >=26.0.0` | 后续 CI `setup-node` 使用 `node-version: 24` |
| pnpm 供应链策略 | 无 | `pnpm-workspace.yaml` 自动维护 `minimumReleaseAgeExclude`（pnpm 12 最小发布时间冷却机制） | 与 lockfile 同步提交，保证 `--frozen-lockfile` 在严格策略环境可复现 |

---

## 8. 实施清单（V1-P0 / V1-P1 执行清单 + V1-P2 `src/` 文件清单，均未落码）

### 8.1 V1-P0 改动文件清单（Monorepo 骨架 + Core 纯数据契约 + 迁移）

| 类别 | 文件 / 目录 | 操作 | 内容要点 |
|---|---|---|---|
| Workspace 根配置 | `pnpm-workspace.yaml` | 新增 | `packages: ['packages/*']` 及 `allowBuilds: { esbuild: true }`（pnpm 12 构建审批字段，保证 `pnpm install --frozen-lockfile` 退出 0） |
| | `package.json`（根） | 修改 | 改为 `"private": true`、`name: "code-viewer-workspace"`、`packageManager: "pnpm@12.3.4"`、`engines`（见 §7.4）；按 §3.1 配置 `build:lib`、`type-check`、`test:unit`、demo `build`；不含 `pinia` / `vite-plugin-dts`；根不设置发布用 `"exports"` |
| | `.gitignore` | 修改 | 加 `*.tgz`、`/docs`、`packages/*/dist`（保留原有 `dist`） |
| | `vite.config.ts` | 修改 | 移除 `lib` alias；加 `@belos-street/code-viewer` / `@belos-street/code-viewer/plugin` / `@belos-street/code-viewer-core` / `@belos-street/code-viewer-core/plugin` 指向 `packages/*/src` 对应入口的精确 alias（开发 demo 直接用源码） |
| | `vitest.config.ts` | 修改 | 继承 alias；`include` 明确包含 `packages/**/__tests__/**/*.spec.ts` 与 `src/**/__tests__/**/*.spec.ts`（P0 先不加 setup 文件，P1 引入） |
| | `tsconfig.app.json`、`tsconfig.node.json`、`tsconfig.vitest.json` | 修改 | `tsconfig.app.json` 去掉 `lib/*` paths，加 4 个包名 → `packages/*/src` 映射，include `src` 与 `env.d.ts`，exclude `**/__tests__/*`；`tsconfig.node.json` include 覆盖 `packages/*/vite.config.ts`；`tsconfig.vitest.json` include `packages/**/__tests__/*`、`src/**/__tests__/*`、`env.d.ts` |
| | `eslint.config.ts` | 修改 | vitest 规则 `files` 改为 `['src/**/__tests__/*', 'packages/**/__tests__/*']`；确认 `**/dist/**` ignore 覆盖各包 dist |
| Core 包 | `packages/core/package.json` | 新增 | `name: "@belos-street/code-viewer-core"`、`version: "0.1.0"`、`type: "module"`、无 `private`；`main/module/types/exports/files/sideEffects/publishConfig` 按 §3.1；`dependencies: { "mitt": "^3.0.1" }`；**不含 vue/react/pinia**；scripts `build`、`type-check` |
| | `packages/core/vite.config.ts` | 新增 | lib 双入口 `index` / `plugin`，ES + sourcemap，`external: ['mitt']`；内联 `closeBundle` 小插件生成无外部 `@import` 的 `dist/style.css` 与合并的 `dist/plugin/style.css`（d.ts 由包脚本中的 `tsc -p tsconfig.build.json` 生成） |
| | `packages/core/tsconfig.json` | 新增 | 纯 TS（extends `@tsconfig/node22` 或合适 DOM lib 配置，target ESNext、moduleResolution Bundler、strict）；include `src/**/*.ts`（含 `__tests__` 供 `type-check`），`noEmit: true` |
| | `packages/core/src/types.ts` | 新增（自 `lib/core/types.ts` 迁入改造） | 按 §3.2 定义 `Token`、`CSSProperties`、`LineViewModel`、新 `PluginContext`、`ProcessedItem`、`CodeLine`（去 `vNode`）、`PluginMeta`（`boxContent?: unknown`）、`CodeItemSize` 与 `CODE_SIZE_MAP`、`CodeViewerTheme`、`LanguageProps`、`Plugin` 等 |
| | `packages/core/src/event-bus.ts` | 新增（自 `lib/core/event-bus.ts` 迁入精简） | 保留 5 个真实事件与负载类型（见 §3.2 第 6 点） |
| | `packages/core/src/plugin-manager.ts` | 新增（自 `lib/core/plugin/index.ts` 迁入） | 使用 Core `PluginContext`；`install`/`uninstall` context 由 options 快照（或 getter）组装；去 `console.log`；注册 / 卸载成功 emit `PLUGIN_INSTALLED` / `PLUGIN_UNINSTALLED`；install 失败回滚抛错；`destroy` 卸载全部 |
| | `packages/core/src/search-code.ts` | 新增（自 `lib/core/search-code.ts` 迁入） | 类型改从 `./types` 引入（P0 原逻辑先保留可用，边界 bug 修复列在 P1，或顺手同改并在 P1 测试覆盖——本清单按 P1 统一修边界） |
| | `packages/core/src/tokenizer/*` | 新增（自 `lib/plugin/syntax-highlight/token/*` 迁移） | `types.ts` 中 `tokenize` 返回 `Token[]`、去 `import type { VNode } from 'vue'`；8 个分词器把 `h('span', ...)` 机械替换为 `{ text, className }` / `{ text }`；`index.ts` 内部 `'lib/core'` 改相对 `../types`，保留 `tokenizeLine` 与工厂导出（行缓存 P1 加） |
| | `packages/core/src/plugins/*` | 新增（自 `lib/plugin/*/index.ts` 迁入） | 4 个插件每个一个文件（`syntax-highlight.ts` 输出 `Token[]` content；`line-number.ts`、`column-highlight.ts`、`line-bg-color.ts` 改读 `context.visibleLines` 数组），`plugins/index.ts` 统一导出；内部类型改从 `../types` 相对导入 |
| | `packages/core/src/utils/debounce.ts` | 新增（自 `lib/utils/debounce.ts` 迁入） | 原样迁移；`throttle.ts` 与 `utils/index.ts` 不迁移（删除） |
| | `packages/core/src/styles/*` | 新增（自 `lib/styles/*` 与插件 CSS 迁入） | `var.css` 收口 8 套外壳变量并删重复块与 `--code-viewer-line-box-bg`；`index.css`、`scroll.css`（加 reduced-motion media query）、`syntax-highlight.css`（去外壳块与重复 `.token`）、`line-number.css`、`column-highlight.css` |
| | `packages/core/src/index.ts`、`src/plugin.ts` | 新增 | `index.ts` 导出 Core 类型、`PluginManager`、搜索、事件、`CODE_SIZE_MAP` 等（P1 再导出 Engine 与虚拟滚动纯函数）；`plugin.ts` 导出 4 个内置插件与 tokenizer 公共 API |
| Vue 包 | `packages/vue/package.json` | 新增 | `name: "@belos-street/code-viewer"`、`version: "0.1.0"`、`type: "module"`、无 `private`；exports 同 Core 结构；`files: ["dist"]`、`sideEffects: ["**/*.css"]`、`publishConfig`；`dependencies: { "@belos-street/code-viewer-core": "workspace:*" }`、`peerDependencies: { "vue": "^3.5.0" }`、`devDependencies` 声明 `vue`（`^3.5.48`）；`build` 为 `vite build && vue-tsc -p tsconfig.build.json`，`type-check` 为 `vue-tsc --noEmit -p tsconfig.json` |
| | `packages/vue/vite.config.ts` | 新增 | `vue()` 插件；lib 双入口 `index` / `plugin`；ES + sourcemap；`external: ['vue', /^@belos-street\/code-viewer-core/]`；`closeBundle` 把 Core `dist/style.css` 与 `dist/plugin/style.css` 复制到本包 `dist/`（d.ts 由 `vue-tsc` 生成） |
| | `packages/vue/tsconfig.json` | 新增 | extends Vue dom tsconfig，`paths` 映射 Core 包名到 `../core/src`（便于包内独立 type-check 源码），include `src/**/*`（含测试），`noEmit: true` |
| | `packages/vue/src/code-viewer.vue` | 迁移自 `lib/core/code-viewer.vue` | P0 适配新 `LineViewModel` / 插件 context（`visibleLines` 传数组）；初始 `line` 视图改由 Vue 渲染函数 / computed 生成而不写 `CodeLine.vNode`；保留 `defineExpose` 原有 3 项 + 确保构建通过（P1 补齐 `pluginManager`/`refresh` 与完整响应式） |
| | `packages/vue/src/line-processor.ts`（P0 过渡文件） | 新增 | P0 暂承接把 Core 插件 `ProcessedResult`（含 `Token[]`）转为 Vue VNode 的逻辑，使现有静态 demo 与构建正常；P1 删除此文件，由 Core `LineProcessor` + Vue `render-line.ts` 取代 |
| | `packages/vue/src/hooks/*` | 迁移自 `lib/core/hooks/*` | P0 平移 `use-virtual-scroll.ts`、`use-item-size.ts`、`index.ts`（P1 重写为 Core 纯函数绑定）；不 import 已删除的 `lib/*` |
| | `packages/vue/src/index.ts`、`src/plugin.ts` | 新增 | `index.ts`：`import CodeViewer from './code-viewer.vue'; export { CodeViewer }; export * from '@belos-street/code-viewer-core'`；`plugin.ts`：`export * from '@belos-street/code-viewer-core/plugin'` |
| 根 demo 与清理 | `src/main.ts` | 修改 | 显式引入两份 CSS（开发态相对 / 包名源码路径：核心样式与插件样式各一行），保证 11 个示例不装隐式 CSS 也正常显示 |
| | `src/example/*.vue`（11 个挂载示例 + `meta-usage-demo.vue`） | 修改 import 行 | `'lib/index'` / `'lib/core'` / `'lib/core/types'` / `'lib/core/search-code'` 统一改为 `'@belos-street/code-viewer'`，`'lib/plugin'` / 内置插件导入统一改为 `'@belos-street/code-viewer/plugin'`；其余代码不动，`src/code-examples/*.txt` 也原样保留到 V1-P2 再删除 |
| | `lib/`（整个目录） | 删除 | 迁移完成后删除，确保仓库无 `lib/*` 残留 |
| | `docs/`（23 个跟踪文件） | 删除 | 从 git 移除并靠 `.gitignore` 防回流；`scripts/build-docs.mjs` 暂留 P4 处理 |
| | `llm-prompt.md` | 提交删除 | 工作区已是 0 字节删除状态，纳入 P0 提交 |
| P0 测试与锁文件 | `packages/core/src/__tests__/exports.spec.ts` | 新增 | 验证 Core 根入口导出类型对应运行时值（`CodeViewerTheme`、`CODE_SIZE_MAP`、`PluginManager`、`searchCodeLines`）与 `./plugin` 入口 4 个插件（均纯数据） |
| | `packages/vue/src/__tests__/exports.spec.ts` | 新增 | 验证 Vue 包入口导出 `CodeViewer` 且 re-export `CodeViewerTheme` / `searchCodeLines`，`plugin` 入口导出 4 个插件 |
| | `pnpm-lock.yaml` | 更新 | `pnpm install` 后更新（`workspace:*` 链接） |

### 8.2 V1-P1 改动文件清单（Core 引擎 + 前缀和性能 + Vue 薄壳）

| 模块 | 文件 | 操作 | 内容要点 |
|---|---|---|---|
| Core 行处理 | `packages/core/src/line-processor.ts` | 新增（承接旧 `use-process-lines.ts` 的非渲染职责） | 纯 TS 实现：`processedLineCache` + `Map<string, LineViewModel>`；动态 `Map<string, number>` 行 id 映射；每次实时 `getPlugins()`；仅对未缓存可见行调插件（context 带本次行数组）；`ProcessedItem` 合并为 `LineViewModel`（`Token[]` 原样保留）；无结果行生成基础模型；统一 `invalidateAll` 与按行失效；异步代次防竞态；`destroy` 标记 |
| Core 引擎 | `packages/core/src/engine.ts` | 新增 | `createCodeViewerEngine`：内部 `PluginManager`、`eventBus`、`LineProcessor`；`subscribe` / `getVersion` 版本号通知；`processVisibleLines` 记录当前可见行并增量处理；`setCode` / `setLanguage` / `setTheme`（不失效分词缓存）/ `setSize` / `setPlugins`（按 name diff）；监听 `PLUGIN_INSTALLED/UNINSTALLED` 自动失效重算；`updateLinesMeta` / `search` / `refresh` / `destroy` |
| Core 类型补充 | `packages/core/src/types.ts` | 修改 | `PluginMeta` 显式新增 `boxHeight?: number` 注释字段（盒子自身像素高度，优先于 `boxHeightMultiplier`） |
| Core 虚拟滚动 | `packages/core/src/virtual-scroll.ts` | 新增 | `getLineHeight`（`boxHeight` 合法非负数时盒子额外高度 = `boxHeight`，否则 `max(0, boxHeightMultiplier ?? 0) * defaultHeight`，行总高 = `defaultHeight + extra`；对 NaN/Infinity 安全回退）、`computeOffsets`（长度 n+1 前缀和）、`getTotalHeight`、`getLineOffset`、`findLineIndexAtOffset`（二分）、`getVisibleRange`、`getScrollTopForLine`（越界钳制）全部纯函数 |
| Core 分词性能 | `packages/core/src/tokenizer/index.ts` | 修改 | tokenizer 实例按语言懒加载复用（`Map<string, TokenizerInterface>`）；`Token[]` 行级缓存（`lang\0content` key、FIFO 上限 2000、只读复用）；导出内部 `clearTokenizeCache()` 供测试清理 |
| Core 搜索修复 | `packages/core/src/search-code.ts` | 修改 | 修 `/g` 零宽匹配死循环、`maxResults <= 0` 返回 `[]`、删 `!searchRegex.global` 死分支；保留非法正则返回 `[]` 不抛异常 |
| Core 导出与插件 | `packages/core/src/index.ts` | 修改 | 追加导出 `engine`、`line-processor`（`LineProcessor` 类或工厂类型）、`virtual-scroll` 纯函数 |
| | `packages/core/src/plugins/syntax-highlight.ts` | 确认 / 小改 | 确认只读 `context.visibleLines`（数组）与 `context.language`，行 meta `disableSyntaxHighlight` 仍生效，返回 `Token[]` content |
| Vue 适配层 | `packages/vue/src/code-viewer.vue` | 重构为薄壳 | 创建 `engine`（`new` / `createCodeViewerEngine`）；订阅 `engine.subscribe` 更新 `shallowRef` 版本号驱动渲染；`watch` 5 个 props 调 engine `setXxx`；`visibleLines` 变化调 `engine.processVisibleLines` 并 emit `SCROLL`；初始插件就绪后处理；渲染 `visibleLines` 对应的 `LineViewModel`（由 `render-line.ts` 转 VNode）+ `meta.boxContent`；`defineExpose({ pluginManager: engine.pluginManager, scrollToLine, search, updateLinesMeta, refresh })`；卸载先 `engine.destroy()` |
| | `packages/vue/src/render-line.ts` | 新增（取代并删除 P0 过渡文件 `line-processor.ts`） | 纯函数：`LineViewModel` → Vue VNode（`Token[]` → `.token.*` span、默认字符串原样文本、行号 `.line-number`、列高亮 `.column-highlight` span、外层 `.view-line-content` 与 style）；不含缓存逻辑 |
| | `packages/vue/src/hooks/use-virtual-scroll.ts` | 修改 | 基于 Core `computeOffsets` / `getVisibleRange` / `getScrollTopForLine` / `getLineHeight` 实现（默认高度计算走 Core `getLineHeight` 以支持 `boxHeight`）；`items` / `itemHeight` 支持 `MaybeRefOrGetter` + `toValue`；维护原返回字段签名（含 `getBoxStyle` 高度 = `getLineHeight - itemHeight`）；rAF / scroll 监听 / ResizeObserver 完整清理与兜底；`scrollToLine` 按 `prefers-reduced-motion` 降级 |
| | `packages/vue/src/hooks/use-item-size.ts` | 修改 | `MaybeRefOrGetter<CodeItemSize>` + `toValue` + Core `CODE_SIZE_MAP` 的 `computed` |
| | `packages/vue/src/hooks/index.ts` | 确认 | 导出上述 hooks |
| 测试工程 | `vitest.setup.ts` | 新增 | jsdom 补齐 `ResizeObserver` 可控 mock、`requestAnimationFrame` / `cancelAnimationFrame` 稳定实现（如环境缺失）、`HTMLElement.prototype.scrollTo` 桩 |
| | `vitest.config.ts` | 修改 | `test.setupFiles` 引入 `vitest.setup.ts` |
| | `tsconfig.node.json` / `tsconfig.vitest.json` / `eslint.config.ts` | 修改（如需） | 确保 `vitest.setup.ts` 与新增测试被 `type-check` 与 eslint vitest 规则覆盖 |

### 8.3 V1-P2 `src/` 与示例体系文件清单（先确认信息架构与视觉方案，再执行）

> 执行顺序：① 输出并确认信息架构与视觉方案 → ② 建 `samples/` 与排除规则 → ③ 写 `scenarios/` 与 `fixtures/` 纯函数及单测 → ④ 写 `components/` 与 `views/` → ⑤ 切换 `App.vue` → ⑥ 浏览器验收通过后删除旧 `src/example/` 与 `src/code-examples/`。

| 类别 | 文件 / 目录 | 操作 | 内容要点 |
|---|---|---|---|
| 代码样例 | `src/samples/javascript/queue.js`、`src/samples/typescript/queue.ts`、`src/samples/python/queue.py`、`src/samples/java/JobQueue.java`、`src/samples/go/queue.go`、`src/samples/c/queue.c`、`src/samples/cpp/queue.cpp` | 新增 | 7 种语言统一写「带并发限制的任务队列」核心逻辑，每个 25～45 行；覆盖当前分词器支持的关键字 / 字符串 / 注释 / 数字 / 类名 / 函数 / 运算符 + 一条长行；无空洞教学注释 |
| | `src/samples/javascript/buggy-auth.js` | 新增 | 40～60 行典型缺陷代码（空引用、SQL 拼接、硬编码凭证、资源未释放、未用变量），供缺陷标注场景与「编辑代码标注跟随」演示 |
| 场景注册表 | `src/scenarios/types.ts` | 新增 | `CodePreset`、`DefectSpec`、`CodeViewerScenario`、`ResolvedDefect` 等纯 TS 类型 |
| | `src/scenarios/presets.ts` | 新增 | 用一次 `import.meta.glob('../samples/**/*.{js,ts,py,java,go,c,cpp}', { query: '?raw', import: 'default', eager: true })` 读取全部样例，映射 `language` / 展示名 / `source`（`trimEnd()`）；禁止在组件里逐个 import |
| | `src/scenarios/registry.ts` | 新增 | 汇总 `scenarios` 列表、`getScenarioById` / `getPresetById`、`presets` 按语言分组；URL query 参数解析与序列化纯函数（非法参数回退默认并忽略） |
| | `src/scenarios/items/basics.ts`、`search.ts`、`defects.ts`、`large-file.ts`、`custom-plugin.ts` | 新增 | 5 个主题场景配置（标题/说明/标签/默认插件/预设/`usageSnippet`/`showInPlayground`）；`search.ts` 提供把 `matches` 转为安全 VNode 文本分段的纯函数（替代 `v-html`）；`defects.ts` 放结构化 `DefectSpec[]`（`target` 子串/正则定位，不写死列号）；`custom-plugin.ts` 放一个 TODO/FIXME 标记示例插件与说明 |
| 纯函数夹具 | `src/fixtures/annotations.ts` | 新增 | `resolveAnnotations(source, specs, options)`：按 `lineMatch` 优先定位行、回退 `lineNumber`；按 `target` + `occurrence`（或 `RegExp`）计算真实 `startColumn` / `endColumn`；输出 `{ lineMetas, resolved, unresolved }`；零宽正则与越界行号安全进 `unresolved`；不 import Vue |
| | `src/fixtures/large-code.ts` | 新增 | `generateLargeCode({ count, seed = 42, boxEvery = 25 })`：固定 seed PRNG（mulberry32）生成逼真代码行，按间隔注入 `meta.boxHeight`（像素值）盒子 meta；同输入同输出，支持 1k / 10k / 50k |
| 通用组件 | `src/components/ScenarioCard.vue` | 新增 | 统一场景外壳：标题 / 一句话 summary / 标签 / 描述 / 控制区 slot / 固定高度预览容器（props 传 `height` 默认 `420px`）/ 内置 `CodeViewer` / 底部「查看接入代码」折叠面板（`usageSnippet` 用 `CodeViewer` 高亮展示 + 复制按钮） |
| | `src/components/CodeEditorPane.vue` | 新增 | 受控 `<textarea>` 编辑器（`modelValue` / `update:modelValue`）：等宽字体、Tab 键插入两个空格而不跳焦点、粘贴、上传本地文件（`File.text()`）、字体大小跟随 `size`；样式与预览面板同高对齐 |
| | `src/components/ControlBar.vue` | 新增 | 语言 select、主题 select（8 套含明暗分组）、尺寸分段按钮（small / medium / large）、插件开关 checkbox 组；全部带 `<label>` / `aria-label`，flex-wrap 适配窄屏 |
| | `src/components/SearchBar.vue` | 新增 | 关键字输入（回车立即搜）、正则/大小写/全词、`maxResults` 数字输入、150～200ms 防抖、上一个/下一个循环导航、`当前第 x / 共 y 条` 计数（`aria-live="polite"`）与清除按钮；把命中转为 `columnHighlights` 通过 `updateLinesMeta` 应用（切换结果时先清旧高亮） |
| | `src/components/DefectBox.vue` | 新增 | 接收结构化 `defects` 与 `severityFilter` props，用普通 template 渲染 severity 徽章、标题、描述、修复建议；配色用 CSS 变量支持亮/暗；内部无 `h()` 堆叠样式；缩进用 `em` / CSS 变量相对字号计算，不写死 `ml-12` |
| 分区视图 | `src/views/PlaygroundView.vue` | 新增 | 首屏工作台：加载预设/场景模板下拉、左 `CodeEditorPane` 右 `CodeViewer`（同步 `language` / `theme` / `size` / `plugins`）、`ControlBar`、`SearchBar`、可选缺陷标注附加开关、10k / 50k 快速压测按钮与耗时/DOM 行数指标、复制分享 URL 按钮 |
| | `src/views/ExamplesView.vue` | 新增 | 遍历 `scenarios` 渲染 `ScenarioCard`（支持标签筛选）；每个场景的差异控制（如大文件档位、缺陷开关、结果列表点击跳转）放对应场景小面板或组合式函数中，外层结构完全复用 `ScenarioCard` |
| | `src/views/DocsView.vue` | 新增 | 安装与两份 CSS 引入、30 秒上手、插件接口（新 `PluginContext` 数组契约 + `Token[]` 示例）、自定义插件开发、主题列表、v0.1 → v1.0 迁移说明（与 README 同源要点） |
| | `src/views/ApiView.vue` | 新增 | 结构化数据数组驱动的 Props / Expose / Events / `PluginMeta`（含 `boxHeight`）/ `SearchOptions` / `SearchResult` 表格；移动端表格容器横向滚动且页面不溢出 |
| 站点壳与样式 | `src/App.vue` | 重写为薄壳 | 顶部品牌/版本/GitHub/明暗切换/中英文切换 + `Playground` / `示例` / `文档` / `API` 导航 + 当前视图渲染；`hash` 或 `location.search` 同步分区与分享参数（`popstate` / `hashchange` 监听并在卸载移除）；明暗切换同步 `document.documentElement.classList.toggle('dark')` 与 `localStorage` |
| | `src/assets/tokens.css`、`src/assets/main.css` | 新增 / 重写 | `tokens.css` 定义亮/暗（`:root` 与 `.dark`）站点颜色、间距、圆角、阴影 tokens；`main.css` 提供轻量 reset（含 `box-sizing: border-box`）、背景/文字色应用与排版；替代并删除脚手架 `src/assets/base.css`（确认无其他 import 后删） |
| | `src/main.ts` | 修改 | 引入新的 `./assets/tokens.css` 与 `./assets/main.css`（以及保留的 CodeViewer 核心/插件 CSS、`virtual:uno.css`）；保留 `createPinia()`（根 devDependencies）即可 |
| | `uno.config.ts` | 修改 | 保留 `presetUno()`（默认 `.dark` class 策略，与站点切换对齐）；清理旧 `demo-container` / `demo-title` / `code-box` 硬编码白底 shortcuts，换成基于 CSS 变量的站点 shortcuts |
| 配置排除规则 | `tsconfig.app.json` | 修改 | `exclude` 增加 `"src/samples/**"`（保留原有 exclude 项，含 `**/__tests__/*`） |
| | `eslint.config.ts` | 修改 | `globalIgnores` 增加 `'src/samples/**'`（并确认忽略各包 `dist` 与根 `dist`） |
| 旧目录清理 | `src/example/`（12 个 `.vue`）、`src/code-examples/`（10 个 `.txt`）、`src/assets/base.css` | 删除 | **在新页面浏览器验收通过后**整体删除两个旧目录；`logo.svg` 若新站点未引用则一并清理 |

### 8.4 测试计划（Vitest）

P0 冒烟测试：`packages/core/src/__tests__/exports.spec.ts`、`packages/vue/src/__tests__/exports.spec.ts`（见 §8.1，保证 P0 执行 `pnpm test:unit --run` 有真实用例可跑且通过）。

P1 测试清单：

| 测试文件 | 核心用例 |
|---|---|
| `packages/core/src/__tests__/search-code.spec.ts` | 普通关键字、大小写敏感 / 不敏感、全词匹配、正则、正则 + 大小写、非法正则返回 `[]` 不抛异常、`maxResults` 截断、`maxResults: 0` 返回 `[]`、空白关键字、特殊字符转义、单行多匹配位置偏移、`^` / `a*` 零宽正则不死循环 |
| `packages/core/src/__tests__/virtual-scroll.spec.ts` | 固定行高 offsets 与总高度；可变行高（含 `boxHeightMultiplier`）前缀和正确；`meta.boxHeight` 像素额外高度计算及优先于 `boxHeightMultiplier`（仅设 `boxHeight`、两者同时设、0、负值、NaN / Infinity 回退安全）；`getLineOffset` / `getTotalHeight` 任意 index 直接命中前缀和；二分 `findLineIndexAtOffset` 边界（0、行交界、末尾外）；`getVisibleRange` 含 buffer 且不越界；`getScrollTopForLine` 正常 / 小于 1 / 超过总行数 / 底部钳制；10,000 行混合高度校验（记录耗时，不设脆弱阈值） |
| `packages/core/src/__tests__/plugin-manager.spec.ts` | 注册调用 `install`；重复注册警告不重复 install；install 抛错回滚并 rethrow；卸载调用 `uninstall` 并移除；卸载不存在警告不抛；卸载抛错 rethrow；`destroy` 卸载全部；`PLUGIN_INSTALLED/UNINSTALLED` 事件携带插件对象；不再输出成功 `console.log` |
| `packages/core/src/__tests__/line-processor.spec.ts` | 缓存命中（插件只处理一次）；无处理结果的行也生成基础 `LineViewModel`；插件卸载 / `invalidateAll` 后旧 `lineNumber` / `style` / `content` 被重置为基础内容；`updateLinesMeta` 仅失效目标行；`codeLines` 替换 / 重排后 `updateLinesMeta` 按 id 命中新位置；动态 `registerPlugin` 后新插件进入处理；异步插件慢响应不会覆盖更新的代次；`destroy` 后不再处理 |
| `packages/core/src/__tests__/engine.spec.ts` | `subscribe` / `getVersion` 在状态变化时递增并通知、退订后不再通知；`setCode` 触发缓存失效与行重建（含缺 id dev 警告兜底）；`setLanguage` 失效并 emit `LANGUAGE_CHANGED`；`setTheme` emit 事件且**不清分词行缓存**；`setSize` 更新尺寸不触发重分词；`setPlugins` 增删 diff（重复传同内容新数组不重复装卸）；外部 `engine.pluginManager.registerPlugin` 触发缓存失效与重算并 bump 版本；`refresh` 强制重算；`search` 与 `updateLinesMeta` 代理正确；`destroy` 调用插件卸载并停止通知 |
| `packages/core/src/__tests__/tokenizer.spec.ts` | 代表性语言片段输出的 `Token[]` 文本拼接等于原文且类名符合预期（js/ts/py/java/go/c/cpp/generic）；同语言多次 `tokenizeLine` 只创建一次实例（spy factory `create` 或 tokenizer `tokenize`）；相同 `language + content` 命中行缓存（spy `tokenize` 调用次数不增加）；不同 `language` 同 `content` 不串缓存；`clearTokenizeCache()` 后重新分词 |
| `packages/vue/src/__tests__/use-virtual-scroll.spec.ts` | Vue hook DOM 集成：mock `clientHeight` 后可见切片与 buffer 行数正确；scroll 事件经 rAF 更新 `scrollTop` 与 `visibleLines`；响应式替换 `items`（getter/ref）与修改 `itemHeight` 后总高度与位置更新；`getLineStyle` / `getBoxStyle` 数值正确；`scrollToLine` 调用 `scrollTo` 且可变高下位置准确、行号越界钳制、`prefers-reduced-motion` 下 behavior 为 `auto`；卸载移除 scroll 监听并 disconnect observer、取消挂起 rAF |
| `packages/vue/src/__tests__/code-viewer.spec.ts` | 挂载渲染基础行与 class；替换 `code` 后文本 / 行数 / 占位总高度更新且 `updateLinesMeta` 定位正确；切换 `language` 触发 `SyntaxHighlightPlugin` token 类名变化（js → python 等）；切换 `theme` 更新 `data-theme` 且不重跑分词插件；切换 `size` 改根字号与行高；动态增删 `plugins` 行号即时出现 / 消失且卸载无残留；外部 `pluginManager.registerPlugin/uninstallPlugin` 自动刷新视图；`defineExpose` 含 `pluginManager` / `scrollToLine` / `search` / `updateLinesMeta` / `refresh` 且调用有效；自定义插件读取数组 `context.visibleLines` 正常；`meta.boxContent` 的 Vue 盒子正常渲染；设置 / 更新 `meta.boxHeight` 后行位置与总高度按像素精确变化且 `scrollToLine` 目标行可见；1000+ 行只渲染可视区 + buffer 行；卸载调用插件 `uninstall` 且无 console error |

测试辅助约定：
- 渲染 `LineViewModel` 断言时优先通过组件挂载或 Vue `render` / 测试宿主组件检查真实 DOM（`.text()`、`.find('.line-number')`、属性），避免硬编码比较 VNode 内部结构导致脆弱测试。
- 测试不依赖真实计时阈值做「快慢断言」，只验证算法行为（调用次数、前缀和值、DOM 行数上界）；性能耗时打印输出用于记录基线。

P2 纯函数与素材测试清单（随 P2 实现同步编写）：

| 测试文件 | 核心用例 |
|---|---|
| `src/fixtures/__tests__/annotations.spec.ts` | `target` 为字符串时 `startColumn` / `endColumn` 精确包裹完整目标（含右引号等边界）；`occurrence` 第 N 次匹配正确；`target` 为正则时按 `match[0].length` 计算；`lineMatch` 优先于 `lineNumber` 且在插入新行后跟随到新的行号；`lineNumber` 兜底生效；目标被删、行号超界、零宽正则进入 `unresolved` 且不产错误 `meta`；返回结果含 `boxHeight` 与 `columnHighlights` 纯数据 |
| `src/fixtures/__tests__/large-code.spec.ts` | 相同 `{ count, seed }` 两次输出逐行相等；不同 `seed` 输出不同；`count` 为 1000 / 10000 / 50000 时行数精确、id 唯一、`index` 递增；按 `boxEvery` 注入的 `meta.boxHeight` 为有限正数且其余行不带盒子 |
| `src/scenarios/__tests__/registry.spec.ts` | `import.meta.glob` 加载出的 7 个语言 preset 齐全、`language` 与扩展名映射正确、`source` 非空且无 `更多行` 占位注释；`buggy-auth.js` 存在；`getScenarioById` / `getPresetById` 命中与未命中行为明确；URL query 解析对合法参数正确恢复、对未知语言/主题/尺寸安全回退默认 |

### 8.5 阶段出口与提交批次

前置（仅首次）：`pnpm install` 安装 workspace 依赖并生成更新后的 `pnpm-lock.yaml`。

**V1-P0 出口（全部在仓库根目录执行）**：

1. `pnpm type-check` —— 通过（0 error）
2. `pnpm lint` —— 通过（0 error）
3. `pnpm test:unit --run` —— P0 冒烟测试全绿
4. `pnpm build:lib` —— 先 Core 后 Vue 构建成功，`packages/core/dist` 与 `packages/vue/dist` 各有 JS / map / d.ts / 两份 CSS
5. Core 纯净性检查：`grep -R "from 'vue'\|from \"vue\"" packages/core/dist` 无匹配；检查两个包产物无 `pinia`
6. 双 tgz `pnpm pack` 冒烟：
   - 打包 Core 与 Vue（确认包内 `package.json` 的 `workspace:*` 被重写为 `0.1.0`）
   - 在 `/tmp`（或系统临时目录，工作区外）创建最小 Vue 3 + Vite + TypeScript 工程，配置本地 `file:` 依赖与 `pnpm-workspace.yaml` `overrides`（非 `package.json` 的 `pnpm` 字段）指向 core tgz，`pnpm install` 后写一个挂载 `CodeViewer`（分别带 4 个插件组合、切换 `theme`）的最小 SFC，运行 `vue-tsc` 类型检查、`vite build` 及 jsdom 客户端挂载渲染验证可消费
   - 清理临时 tgz（`.gitignore` 已忽略 `*.tgz`）与临时工程
7. 按逻辑分批 commit（不 push），然后汇报四项命令与 pack 冒烟的实际输出。

**V1-P1 出口（全部在仓库根目录执行）**：

1. `pnpm type-check` —— 通过
2. `pnpm lint` —— 通过
3. `pnpm test:unit --run` —— Core + Vue 单测全绿
4. `pnpm build:lib` —— 通过（Core / Vue 类型与 CSS 导出正常）
5. 附 10k 行混合高度单测的定位 / 切片有界结果与耗时记录；按逻辑分批 commit（不 push），汇报实际输出。

**V1-P2 出口（动手前须先确认信息架构与视觉方案）**：

1. `pnpm type-check` —— 通过（验证 `src/samples` 已正确 exclude，同时 `?raw` 导入类型正常）
2. `pnpm lint` —— 通过（验证 `src/samples` 不被 eslint 扫描）
3. `pnpm test:unit --run` —— 通过（含 Core/Vue 回归 + P2 fixtures / registry 新测试）
4. `pnpm build:lib` —— 通过；另执行 `pnpm build` 确认站点构建通过
5. 浏览器实测验收（对照 §5.3 清单：实时编辑、控制栏、搜索防抖与计数、缺陷标注跟随移动与未命中提示、1k/10k/50k 档位与 DOM 行数指标、URL 分享恢复、站点暗色与 CodeViewer 8 主题、375px 与桌面宽度、键盘聚焦与 label、无 console error）
6. 浏览器验收通过后删除 `src/example/` 与 `src/code-examples/`（以及不再使用的 `src/assets/base.css`），再次运行第 1～4 项命令确认全绿，然后分批 commit（不 push）并贴结果。

**提交批次规划**：

- V1-P0（均在出口检查通过后按批次提交）：
  - `chore(workspace): 初始化 pnpm monorepo 与双包构建配置`
  - `refactor(core): 抽离框架无关类型分词器与内置插件`
  - `feat(vue): 迁移 Vue 适配层并切换示例到包名导入`
  - `chore: 移除空 llm-prompt 与已入库 docs 构建产物`
- V1-P1：
  - `feat(core): 实现 headless 引擎与纯数据行缓存失效`
  - `perf(core): 增加前缀和虚拟滚动纯函数与高亮行缓存`
  - `refactor(vue): 将 Vue 组件收敛为 Core 薄适配层`
  - `fix(core): 修复搜索零宽匹配与 maxResults 边界`
  - `test: 补齐 Core 与 Vue 适配层单元测试`
- V1-P2（出口与浏览器验收全过后）：
  - `feat(demo): 新增场景注册表与真实源码样例库`
  - `feat(demo): 实现标注定位器与确定性大文件生成器`
  - `feat(demo): 落地工作台与主题场景组件并重构站点壳`
  - `chore(demo): 移除旧 example 与 code-examples 目录`
- `upgrade/` 计划文档与本地未要求的产物不纳入上述代码提交（除非用户另行要求提交计划文档）。

### 8.6 执行状态

- [x] V1-P0：`pnpm install`、workspace 配置与双包构建元数据
- [x] V1-P0：Core 纯数据类型、tokenizer `Token[]` 化、4 个插件去 Vue 化与 CSS 迁移收口
- [x] V1-P0：Vue 包迁移、根 demo import / CSS 调整、删除 `lib/`、`llm-prompt.md` 与 `docs/`
- [x] V1-P0 出口四项检查 + Core 无 Vue 校验 + 双 tgz `pnpm pack` 临时工程冒烟 + 分批 commit
- [x] V1-P1：Core `LineProcessor` 与 Headless `Engine`
- [x] V1-P1：Core 前缀和虚拟滚动纯函数、tokenizer 复用与 `Token[]` 行缓存、搜索边界修复
- [x] V1-P1：Vue `code-viewer.vue` 薄壳化、`render-line.ts`、响应式虚拟滚动 hook、`defineExpose` 补齐
- [x] V1-P1：Vitest setup 与 Core / Vue 全套单测
- [x] V1-P1：Core `getLineHeight` / `meta.boxHeight` 支持（含 types 补充与单测）
- [x] V1-P1 出口四项检查 + 10k 基准记录 + 分批 commit
- [x] V1-P2：单独输出信息架构与视觉方案并等用户确认（未确认不动 P2 代码）
- [x] V1-P2：`src/samples` 真实源码样例 + tsconfig / eslint 排除规则 + `src/scenarios` 注册表
- [x] V1-P2：`src/fixtures` 标注定位器与大文件生成器及单测
- [x] V1-P2：`src/components` 通用组件、`src/views` 四分区、站点 tokens / 暗色 class / 响应式 / URL 同步
- [x] V1-P2 浏览器验收通过后删除 `src/example/` 与 `src/code-examples/`，复跑四项检查 + `pnpm build` 并分批 commit

### 8.7 V1-P0 出口实测记录（2026-12-22）

本地提交（未 push；`upgrade/` 按计划不纳入提交）：
- `4a51a69` `chore(workspace): 初始化 pnpm monorepo 与双包构建配置`
- `4b01d04` `refactor(core): 抽离框架无关类型分词器与内置插件`
- `56135bb` `feat(vue): 迁移 Vue 适配层并切换示例到包名导入`
- `f4cb603` `chore: 移除空 llm-prompt 与已入库 docs 构建产物`

出口命令结果（仓库根目录依次执行）：
- `pnpm install --frozen-lockfile`：退出码 0（`allowBuilds: { esbuild: true }` 生效）
- `pnpm type-check`：退出码 0（根 `vue-tsc --build` + core `tsc` + vue `vue-tsc` 均无 error）
- `pnpm lint`：退出码 0（`eslint . --fix` 无 error）
- `pnpm test:unit --run`：退出码 0（2 个测试文件、4 个用例全过，Duration 604ms）
- `pnpm build:lib`：退出码 0；Core `index.js` 3.61 kB / `plugin.js` 14.90 kB，Vue `index.js` 8.06 kB / `plugin.js` 0.09 kB，均含 `.map`、`.d.ts`、`style.css` 与 `plugin/style.css`
- 附加 `pnpm build`（根 demo 含 11 个示例）：通过（vite build 996ms + type-check 全绿）
- Core 纯净性：`packages/core/dist` grep `from 'vue'` / `pinia` / `lib/` 均无匹配，产物 CSS 无残留 `@import`

双 tgz `pnpm pack` 冒烟（`/tmp` 独立 Vue 3 + Vite 工程）：
- 确认两个 tgz 内 `package.json` 的 `workspace:*` 被重写为 `"0.1.0"`，包含 `dist` 与 `LICENSE`
- 临时工程 `pnpm-workspace.yaml` 配 `overrides` 指向本地 core tgz（实测 `package.json` 的 `pnpm` 字段在 pnpm 12 被忽略并触发 registry 404，改到 `pnpm-workspace.yaml` 后通过）
- `pnpm type-check`（vue-tsc）与 `pnpm build`（vite build）均通过；Core 链接指向本地 tgz 路径
- 对安装后的包做 jsdom 客户端挂载渲染验证（含 4 个内置插件）：`.line-number` 2 个、`.token.keyword` 1 个、`.column-highlight` 1 个、首行 `background-color` style 正确生效（该验证曾发现并修复 P0 过渡层 `viewStyle` 未包进 `style` prop 的 bug）；临时目录已清理

**P0 后技术栈升级验证记录（2026-12-22，提交 `a6109ee`）**：

- 升级内容与精简清单见 §7.4；安装依赖变化 `+232 / -413`（净减 181 个包），锁文件供应链校验条目从 578 降到 480。
- 四项出口复跑：`pnpm type-check`、`pnpm lint`、`pnpm test:unit --run`（Vitest 5.1.2，2 文件 4 用例通过，Duration 441ms）、`pnpm build:lib` 全部退出码 0；`pnpm install --frozen-lockfile` 退出码 0。
- `pnpm build:lib` 在 Vite 8 下 Core 构建 18ms、Vue 构建 102ms；Core `index.js` 3.03 kB / `plugin.js` 11.99 kB；根 demo `pnpm build` 通过（Vite 8 387ms，CSS 由 24.72 kB 降至 18.48 kB，无 Google Fonts 网络请求）。
- 类型声明改用 `tsc` / `vue-tsc` 直出后重做双 tgz 冒烟：临时消费工程（`typescript 6.0.3` + `vue-tsc 3.4.4` + `vite 8.4.5`）`pnpm type-check` 与 `vite build` 通过，jsdom 客户端挂载 4 插件渲染（行号 / token / 列高亮 / 背景色）全部通过。临时目录已清理。
- 后续 CI 注意：`actions/setup-node` 使用 `node-version: 24`；`vitest.config.ts` 已改为 `import viteConfig from './vite.config.ts'` 并开启 `allowImportingTsExtensions` 以兼容未来 Vite 默认 `configLoader: 'native'`。

### 8.8 V1-P1 出口实测记录（2026-12-22）

本地提交（未 push；`upgrade/` 按计划不纳入代码提交）：
- `3f8392f` `feat(core): 实现 headless 引擎与纯数据行缓存失效`
- `aac1523` `perf(core): 增加前缀和虚拟滚动纯函数与高亮行缓存`
- `472b1f6` `refactor(vue): 将 Vue 组件收敛为 Core 薄适配层`
- `261458c` `fix(core): 修复搜索零宽匹配与 maxResults 边界`
- `5f08bdb` `test: 补齐 Core 与 Vue 适配层单元测试`

出口命令结果（仓库根目录依次执行，全部退出码 0）：
- `pnpm type-check`：`vue-tsc --build` + core `tsc --noEmit` + vue `vue-tsc --noEmit` 全部 0 error
- `pnpm lint`：`eslint . --fix` 0 error
- `pnpm test:unit --run`：10 个测试文件、72 个用例全过（其中 P1 新增 8 个文件、68 个用例，P0 原有 4 个），Duration 1.09s
- `pnpm build:lib`：Core `index.js` 12.23 kB / `plugin.js` 12.42 kB（vite 20ms + tsc d.ts），Vue `index.js` 5.74 kB / `plugin.js` 0.05 kB（vite 103ms + vue-tsc d.ts）；两者均含 `.map`、完整 `.d.ts`、`style.css` 与 `plugin/style.css`
- 附加 `pnpm build`（根 demo 11 个挂载示例）：type-check + vite build 通过（194ms）

补充校验与 10k 基准：
- Core 纯净性：`packages/core/src` 与 `packages/core/dist` grep `from 'vue' | from 'pinia' | from 'react' | lib/` 均无匹配；包根 `index.js` / `index.d.ts` 不含 `clearTokenizeCache`（仅模块内部与 `/plugin` 子路径导出供测试隔离）；`packages/core/package.json` 仅依赖 `mitt`
- 构建产物直接消费：纯 Node ESM 分别 import `packages/core/dist/index.js` 与 `packages/vue/dist/index.js`，`createCodeViewerEngine` 行处理、`computeOffsets` 与 `CodeViewer` 导出均正常
- 10,000 行混合高度单测实测输出（计时段内不含 `expect` 断言开销，正确性断言在计时后抽样校验）：
  - `[10k benchmark] rows=10000, totalHeight=266499.5px, maxSliceLength=31, buildOffsets=1.01ms, 100k binary lookups=22.62ms, 10k range+scroll queries=5.83ms`
  - 切片 `[start, end)` 全程满足 `0 <= start <= end <= 10000`，最大渲染切片长度 31 行（含 buffer=10）；2000 行组件挂载测试 DOM 仅渲染可视区 + buffer 行（<100 行）

实现细节补充说明（与 §3.2 / §3.3 契约一致的小幅明确化）：
- `updateLinesMeta` 对 `meta` 采用浅合并（`{ ...codeLine.meta, ...item.meta }`，入参本身为 `Partial<PluginMeta>`），局部更新 `boxHeight` / `columnHighlights` 不会误删已有 `boxContent` / `bgColor`；清除字段传 `undefined` 或空数组（如 `columnHighlights: []`）并触发按行缓存失效与基础模型重建，无旧样式残留
- `Engine.setPlugins` 维护 `activePlugins` 列表（按目标 `plugins` 数组顺序排列，外部直接 `pluginManager.registerPlugin` 时同步 Map 顺序），避免同名替换实例后 Map 插入顺序漂移导致合并优先级变化；无增删且顺序未变时跳过 `invalidateAll`，避免重复传字面量数组触发重分词
- `subscribe` 与 `getVersion` 定义为箭头实例属性，可直接解绑传给 React `useSyncExternalStore(engine.subscribe, engine.getVersion)`；`getVisibleRange` 末尾按「行顶 < 视口底边」精确二分，交界点不多算一行

### 8.9 V1-P2 出口实测记录（2026-12-23）

方案确认：动手前单独输出了信息架构、布局分区、色板/设计 token 与交互方案，用户通过确认选项「确认方案，直接做完 P2（推荐）」批准后才写代码。

本地提交（未 push；`upgrade/` 按计划不纳入代码提交）：
- `5552675` `feat(demo): 新增场景注册表与真实源码样例库`
- `e6a4c7e` `feat(demo): 实现标注定位器与确定性大文件生成器`
- `2f00f12` `feat(demo): 落地工作台与主题场景组件并重构站点壳`
- `ef90668` `chore(demo): 移除旧 example 与 code-examples 目录`

浏览器验收通过后删除的文件（24 个，删除后 `git status` 无旧引用）：
- `src/example/`（12 个 `.vue`）、`src/code-examples/`（10 个 `.txt`，含零引用与重复文件）、`src/assets/base.css`、`src/assets/logo.svg`（均确认零外部引用后删除）。删除后首次 `vue-tsc --build` 因增量 `.tsbuildinfo` 缓存报错 `TS6053`，清理 `node_modules/.tmp/*.tsbuildinfo` 后全部通过。

删除后出口命令结果（仓库根目录依次执行，全部退出码 0）：
- `pnpm type-check`：退出码 0（根 `vue-tsc --build` + core `tsc` + vue `vue-tsc` 0 error；`src/samples/**` 已 exclude 不参与类型检查，`?raw` 导入正常）
- `pnpm lint`：退出码 0（`src/samples/**` 已在 `eslint.config.ts` globalIgnores 排除）
- `pnpm test:unit --run`：退出码 0（13 个测试文件、89 个用例全过，含 P2 新增 3 个纯函数测试文件 17 个用例；Duration 1.05s；10k 基准 `buildOffsets=0.79ms, 100k binary lookups=24.89ms, 10k range+scroll queries=6.13ms`）
- `pnpm build:lib`：退出码 0（Core `index.js` 12.23 kB / `plugin.js` 12.42 kB，Vue `index.js` 5.98 kB / `plugin.js` 0.05 kB，含 `.map`、`.d.ts` 与两份 CSS）
- `pnpm build`：退出码 0（Vite 8 236ms，单一主包 `174.74 kB` / gzip `63.56 kB`，CSS `33.11 kB`，无任何旧示例 chunk）

真实 Chrome 浏览器验收记录（Chrome DevTools MCP，`http://localhost:4173/code-viewer-preview/` 生产构建 + `http://localhost:5173/code-viewer-preview/` 开发服务双端验证，0 console error）：
- 实时编辑与响应式：编辑器输入 4 行 JS 后预览文本、行号 `1..4` 与关键字 `const/function/return` 立即同步；语言 js → python 后 `const/function` 关键字消失仅剩 `return`；切主题 `dracula-dark` 更新 `data-theme` 且不失效高亮缓存；切 `large` 根字号 `16px`；关闭行号/语法高亮后 DOM 节点数为 0 无残留且外壳主题仍正确。
- 搜索：`maxResults: 3` 精确截断为 3 行、计数 `1 / 3`、命中行 3 处列高亮；连点「下一个」计数变为 `3 / 3`；输入与切换选项带 160ms 防抖；结果列表用 `<span>` 分段文本渲染（`v-html` 完全未用，页内无额外 HTML 标签）。
- 缺陷标注：预置 9 条 `DefectSpec` 在 `buggy-auth.js` 全部命中，首条 `'admin123'` 列区间精确为 `[20, 30)`；Playground 顶部插入 3 行后目标从第 2 行跟随到第 5 行；改掉目标文本后底部显示「当前代码中有 1 条标注未命中目标文本」且对应盒子/行背景消失；单个缺陷盒子 `boxHeight` 恒为 `124px`（`108px` item + `16px` padding），切 `medium → large` 字号变化时盒子高度不变、内部 `scrollHeight <= clientHeight` 无裁切，所在行总高由 `145px` 精确变为 `148px`。
- 大文件实测（生产构建）：压测模式下完整行直接渲染进 CodeViewer，左侧编辑器仅显示前 30 行只读预览（避免原生 `<textarea>` 塞 50k 行产生 ~105 万像素高度文本层导致光栅化数秒）。实测：10k 载入+首屏 `65.7ms`、50k 稳态载入+首屏 `177.5ms`（DOM `.view-line` 30~37 行）；示例卡 50k 生成 `12.6ms`、载入首屏 `229.1ms`、DOM 28 行；50k 跳到底部精确落位最后行（`line-50000` / `l50000`）。
- 自定义插件与暴露方法：外部 `pluginManager.registerPlugin` 注册 TODO 插件后状态变「已注册」、行 2 上 `TODO` 与 `FIXME` 共 2 处列高亮与行背景出现且不覆盖语法高亮 Token；`uninstallPlugin` 后样式 0 残留、行号等其他插件不受影响；`updateLinesMeta` 按钮对第 3 行下发背景即时生效。
- 主题 / 暗色 / 国际化 / 无障碍 / 移动端：站点暗色切 `html.dark`（背景 `#0d1117`）、持久化 `localStorage`、更新 `meta[name=theme-color]` 并联动 CodeViewer 明/暗对应主题；中英文切换同步 `html.lang` 与导航文案；`prefers-reduced-motion: reduce` 模拟下 `scroll-behavior: auto` 生效；375×812 移动视口下 Playground / 示例 / 文档 / API 四个视图 `document.documentElement.scrollWidth === innerWidth === 375` 无横向溢出，移动端单栏排布，0 个无 `<label>`/`aria-label` 的表单控件；URL query 深链恢复与浏览器后退 `popstate` 恢复均已实测通过。

本地浏览入口：dev 服务已在后台运行于 `http://localhost:5173/code-viewer-preview/`（用户可直接实时编辑与压测；GitHub Pages 自动部署属 V1-P4）。

**P2 后体验反馈调整（2026-12-23，本地提交 `2a6a29d`）**：
- Playground 默认预设改为 `js-buggy-auth`（缺陷认证代码），默认开启缺陷标注与 4 个配套插件（行号/高亮/列高亮/行背景），首屏即展示最丰富的标注与盒子。
- `DefectBox` 配色改为直接读取 CodeViewer 自身的 `--code-viewer-bg-color` / `--code-viewer-text-color` 并按 `[data-theme$='-dark']` 切换暗色变量（不再只跟站点外壳 `.dark`），解决「代码暗色主题 + 网站浅色外壳」等交叉模式下白盒/对比度问题；卡片高度 item `108 → 68px`、上下留白 `8 → 4px`、间距 `8 → 5px`，去掉 `space-between` 大空隙，单缺陷盒子高度 `124 → 76px`（实测内部无裁切）。
- 新增 `DefectUsageGuide.vue`（`完整 demo 示例（Vue SFC）` / `数据结构定义（TS 类型）` 两个 Tab + 高亮代码块与复制按钮，demo 仅使用包公开 API）：在 Playground 开启缺陷标注时以及示例页缺陷卡片下方展示；缺陷示例卡的 `usageSnippet` 同步升级为完整 SFC 调用示例。复跑 `type-check` / `lint` / `test:unit`（89 通过）/ `build` 全绿，浏览器实测暗色卡片与 375px 无溢出、0 console error。

---

## 9. v1.1 React 适配层预留契约（不在 V1-P0 / P1 / v1.0 执行）

本节最初用于固化 Core 预留的对接方式。后续用户已明确确认 React 版本要开发，并已在 §13 于本地提前实现 `packages/react`（未混入 v1.0 npm 发布，npm 仍未发布）。文件名与 `renderBox` 签名以 §13 定稿为准（已同步更新下方文字）。

- **包位置与名称**：`packages/react` → `@belos-street/code-viewer-react`（复用根 `vite.config` / `vitest` workspace 配置或加 React lib 配置）。
- **依赖声明**：
  - `dependencies: { "@belos-street/code-viewer-core": "workspace:*" }`
  - `peerDependencies: { "react": "^18.0.0 || ^19.0.0", "react-dom": "^18.0.0 || ^19.0.0" }`
  - devDependencies（届时才安装）：`react`、`react-dom`、`@types/react`、`@types/react-dom`、`@testing-library/react`、可选 `@vitejs/plugin-react`（lib 构建 JSX 也可用 Vite 自带 esbuild `jsx: 'automatic'`）
- **组件实现要点（薄壳）**：
  - `code-viewer.tsx`（`forwardRef<CodeViewerHandle, CodeViewerProps>`，kebab-case 命名）：内部 `useState(() => createCodeViewerEngine(initialOptions))` 每实例创建一次，用 `useSyncExternalStore(engine.subscribe, engine.getVersion)` 订阅版本；props 变化通过无依赖数组浅比较 effect 调 `engine.setCode` / `setLanguage` / `setTheme` / `setSize` / `setPlugins`；按可见行 id key 触发 `engine.processVisibleLines`（Core 该方法非幂等）。
  - React 版 `useVirtualScroll` 薄 hook：复用 Core `computeOffsets` / `getVisibleRange` / `getScrollTopForLine`，只用 React `useState` / `useRef` / `useEffect` 管理 DOM scroll / ResizeObserver / rAF，行为与 Vue hook 对齐。
  - `render-line.tsx`：把 `LineViewModel` 与 `Token[]` 渲染为与 Vue 完全相同的 DOM 标签和 class 名（`code-viewer`、`view-line`、`view-line-content`、`line-content`、`line-number`、`column-highlight`、`token ...`），自定义盒子通过 `renderBox?: (props: LineBoxRenderProps) => ReactNode` 声明式渲染（与 Vue `#line-box` 入参一致）。
  - `useImperativeHandle` 暴露与 Vue 完全一致的 5 项：`pluginManager`、`scrollToLine`、`search`、`updateLinesMeta`、`refresh`；点击代码区对应 React 事件 prop `onCodeClick?: (payload: CodeClickPayload) => void`（与 Vue 的 `@code-click` 同一 payload）。
  - `./plugin` 子路径直接 re-export `@belos-street/code-viewer-core/plugin`；CSS 复用 Core 同两份文件（构建复制或直接从 core 包路径导出）。
- **验收方式（v1.1）**：
  - React Testing Library 镜像执行 §5.2 全部核心场景用例。
  - 同一组固定 `code` + 插件配置下，对比 Vue 适配层与 React 适配层渲染出的 DOM 结构（class、data-line-id、行号文本、token 文本与类名）一致。
  - React 包 `pnpm pack`（同样配合本地 Core tgz override）在全新 React + Vite 工程安装渲染通过；Core 源码零改动或仅有纯 bugfix。
  - 可选：在 Playground 增加「Vue / React 切换预览同一配置」演示，直观展示跨框架能力。

---

## 10. 扩展性、点击交互与文档契约补齐（用户 2026-12-23 确认「先落地到 plan 再依次实现」）

### 10.1 背景与范围边界

源于用户对 6 个问题的评审反馈：tokenizer 与 WASM 接入解耦度、内置插件放哪、自定义插件/主题文档现状、Vue/React 文档分层、SAST/SCA 插件生态方向、点击列词弹自定义浮窗。

**本批目标（做）**：
1. 交互闭环：Vue 组件新增原生 `code-click` 事件（带行列号、命中区间、坐标、meta）；`Token` 支持 `style` 与 `data-*` 属性透传。
2. WASM / 自定义高亮铺路：`LanguageProps` 与 `theme` 类型放宽支持自定义字符串；新增 `createSyntaxHighlightPlugin({ tokenize, cacheKey, maxCacheSize })` 支持注入同步/异步分词函数（WASM 引擎只需包成该函数即可接入，无需改 Core 异步链路）；新增 `registerTokenizer`；理顺 `./plugins`、`./tokenizer` 导出子路径（保留 `./plugin` 完全兼容）。
3. 文档纠错与补全：立即修正根 `README.md` 全部 v0.1 过时内容；补齐插件合并规则、自定义主题、自定义分词/高亮引擎、`code-click` 浮窗示例文档；站内 Docs/API 页加 `Vue 3 | React` 切换（React 标注 v1.1 预览契约）；Playground 提供可现场体验的 `code-click` 浮窗演示。

**本批非目标（不做，避免跨阶段膨胀）**：
- 不接入 WASM 二进制本体与 `coder-mate-core` 依赖（属 V1-P3 另行确认后实施；本批只保证接口层可正常承接）。
- 不实现 React 包代码、不拆第三个内置插件 npm 包（内置插件继续放 Core `./plugins` 子路径分发，重型 WASM/业务插件由外部独立包或用户侧承载）。
- 不做版本号 bump `1.0.0`、GitHub Actions / Pages 自动部署、npm 发布与英文 README（属 V1-P4）；本批只提前修 P4 中根 `README.md` 的错误与契约文档缺口。

### 10.2 类型与数据契约（Core `types.ts` / `event-bus.ts` / `engine.ts`）

```ts
export type BuiltInLanguage = 'javascript' | 'typescript' | 'python' | 'java' | 'go' | 'c' | 'cpp'
export type LanguageProps = BuiltInLanguage | (string & {}) // 保留 7 种补全，同时允许任意已注册语言 / WASM 语言 ID

export type CodeViewerThemeValue = CodeViewerTheme | (string & {}) // 放宽 theme 类型，兼容自定义 data-theme

export type Token = {
  text: string
  className?: string
  style?: CSSProperties                 // 可选内联样式，render-line.ts 透传到 span style
  data?: Record<string, string>         // 可选业务属性，render-line.ts 映射为 data-<key> DOM 属性
}

export interface CodeClickPayload {
  lineId: string
  lineNumber: number                    // 1-based 行号
  column: number                        // 0-based 行内字符列偏移
  content: string                       // 该行原始文本 line.content
  matchedRange?: { startColumn: number; endColumn: number } // 命中的列高亮区间（startColumn <= col < endColumn）
  position: { x: number; y: number }    // 视口 clientX / clientY，可直接用于 fixed 浮窗定位
  meta?: Partial<PluginMeta>            // 行 meta 原样透传（使用者可在 meta 中携带 findingId / 业务对象）
}
```
- `PluginContext.theme`、`PluginManagerOptions.theme`、`EventPayloads[EventName.THEME_CHANGED]`、`CodeViewerEngineOptions.theme`、`CodeViewerEngine.setTheme/getTheme`、Vue `props.theme` 统一改用 `CodeViewerThemeValue`（默认 `CodeViewerTheme.VSCode` 不变，现有枚举赋值与测试完全兼容）。
- Core 事件总线 `EventPayloads` 仍只保留 5 个 `EventName` 内置键（mitt 强类型禁止 emit 任意未声明字符串）；`code-click` 走框架组件事件层（Vue `emit('code-click', payload)`），不进 Core `eventBus`，避免 DOM 坐标类语义污染 Core 插件总线。

### 10.3 `code-click` 事件实现规则（Vue 适配层）
- 事件名：`code-click`，文档与模板写法 `<CodeViewer @code-click="onCodeClick" />`；React v1.1 对应 prop 约定 `onCodeClick?: (payload: CodeClickPayload) => void`（同步补记到 §9 React 契约，未来 React 包直接对齐）。
- 触发区域：点击目标在 `.line-content` 内部（点在行号、留白或下方盒子区域不触发，避免无意义列偏移）。
- 列号计算（纯 Vue 适配层 DOM 逻辑，Core 只定义纯数据类型，保持 Core 零 DOM 依赖可测）：
  - 优先 `document.caretRangeFromPoint?.(clientX, clientY)`；兼容 `caretPositionFromPoint` 转 Range 或缺失时回退；
  - 校验 `caret` 节点属于当前 `.line-content`，用 `Range.selectNodeContents(lineContentEl)` 后 `setEnd(caret.startContainer, caret.startOffset)`，`range.toString().length` 得精确字符列（不受绝对定位且 `pointer-events: none` 的 `.column-highlight` span 干扰）。
- `matchedRange`：优先从 `engine.getLineViewModel(line.id)?.columnHighlights`（含插件合并结果）取首个覆盖 `column` 的区间，回退 `line.meta?.columnHighlights`；未命中则 `undefined`（字段缺省，不带 `undefined` 冗余属性）。
- `codeViewerRef` 现有 `defineExpose` 5 项保持不变。

### 10.4 高亮引擎注入与分词器注册（Core）
- `createSyntaxHighlightPlugin(options?: CreateSyntaxHighlightPluginOptions): Plugin`：
  ```ts
  export type SyntaxHighlightTokenizeFn = (content: string, language?: LanguageProps) => Token[] | Promise<Token[]>
  export interface CreateSyntaxHighlightPluginOptions {
    tokenize?: SyntaxHighlightTokenizeFn // 自定义/异步（WASM）分词函数；不传默认用内置 tokenizeLine
    cacheKey?: (content: string, language?: LanguageProps) => string // 自定义缓存 key（默认 `${language ?? 'generic'}\0${content}`）；有前文状态的 WASM 引擎可拼入文档版本号
    maxCacheSize?: number                 // 注入自定义 tokenize 时的插件级 FIFO 缓存容量，默认 2000
  }
  ```
  - 无参 `createSyntaxHighlightPlugin()` 与现有 `SyntaxHighlightPlugin` 行为一致（`name` 恒为 `'syntax-highlight'`，内部直接调 `tokenizeLine` 复用全局实例与缓存；`SyntaxHighlightPlugin` 常量本身改为由该工厂无参创建）。
  - 注入自定义 `tokenize` 时启用闭包级 `Map<string, Token[]>` FIFO 缓存（各插件实例隔离），`processedLines` 变为 `async`，支持 `Promise<Token[]>`；命中缓存复用数组引用。
  - 保留 `line.meta?.disableSyntaxHighlight` 跳过逻辑；`uninstall` 清空插件级缓存。
- `registerTokenizer(language: string, factory: TokenizerFactory): void`（`tokenizer/index.ts`）：注册/替换 `tokenizerMap[lang]`，同时清理 `tokenizerInstances` 与 `lineTokenCache` 避免旧引擎缓存串数据。`tokenizeLine` 已注册语言直接使用，未注册语言回退 `generic`。

### 10.5 包子路径导出与工程配置
- **Core**：新增入口文件 `src/plugins-entry.ts`（`export * from './plugins/index'`）与 `src/tokenizer-entry.ts`（`export * from './tokenizer/index'`），刻意避开与同名目录 `./plugins` / `./tokenizer` 的模块解析冲突。
  - `packages/core/vite.config.ts` `lib.entry` 增加 `plugins`、`tokenizer` 两个入口（产物 `dist/plugins.js` / `dist/tokenizer.js` + `.d.ts`）。
  - `packages/core/package.json` `exports` 新增 `"./plugins"` 与 `"./tokenizer"`（types + import）；`"./plugin"` 保持导出 `plugins + tokenizer` 不变（向后兼容）。
- **Vue**：新增 `src/plugins.ts`（`export * from '@belos-street/code-viewer-core/plugins'`）与 `src/tokenizer.ts`（`export * from '@belos-street/code-viewer-core/tokenizer'`）；`vite.config.ts` 与 `package.json` 同样加 `./plugins`、`./tokenizer` 映射（产物 `dist/plugins.js` / `dist/tokenizer.js`）。
- **源码别名**：根 `vite.config.ts` alias、根 `tsconfig.app.json` paths、`packages/vue/tsconfig.json` paths 同步补齐 `/plugins` 与 `/tokenizer` 子路径（本地开发、Vitest、type-check 直接走源码）。
- 包入口测试（`packages/core/src/__tests__/exports.spec.ts`、`packages/vue/src/__tests__/exports.spec.ts`）补充新子路径断言。

### 10.6 文档与站内演示
- **根 `README.md` 全面修订**（不改动版本发布信息，只修错与补契约）：
  - 包名全部统一 `@belos-street/code-viewer` 与 `@belos-street/code-viewer/plugin`（及新增 `/plugins`、`/tokenizer`）；显式引入 `style.css` 与 `plugin/style.css`。
  - 插件章节重写为新契约：`PluginContext` 纯数组 `readonly CodeLine[]`（删除 `Ref` / `ComputedRef` / `.value`）、`ProcessedItem.content?: string | Token[]`（删除 `VNode[]`）、`pluginName` 合并兜底、三种 `container` 合并优先级规则表（`view-line-content` 合并 style、`line-number` 写文本、`line-content` 仅在 `content !== undefined` 时覆盖内容、`columnHighlights` 非空时更新）、`processedLines` 支持 Promise 异步与按行缓存失效规则、`eventBus` 仅 5 个 `EventName` 严格事件键（删除 `emit('custom-event')` 错误示例，改为推荐插件工厂闭包回调通信）。
  - 项目结构章节改为 pnpm Monorepo（`packages/core`、`packages/vue`、`src/` Playground）并附 `pnpm dev` / `pnpm build:lib` / `pnpm test:unit --run` 命令；删除 `lib/`、`src/example/*` 描述。
  - 新增章节：完整 Props / Expose（含 `pluginManager`、`refresh`）/ `PluginMeta`（含 `boxHeight`）表；自定义主题两种方式（覆盖内置主题 CSS 变量——外壳 `--code-viewer-*` + token `--keyword-color` 等完整变量清单表；自定义字符串 `data-theme`）；`code-click` 点击词弹自定义浮窗完整可复制 SFC 示例；高亮引擎注入（`createSyntaxHighlightPlugin` 接 WASM/自定义分词）与 `registerTokenizer` 自定义语言示例；「Vue 3（当前）与 React（v1.1 规划）契约对照」小节。
  - 验收断言：README 不再出现 `'code-viewer'` 包名导入、`visibleLines.value`、`ComputedRef`、`VNode[]`（在迁移说明语境里提及除外则避免直接代码示例使用）或 `lib/core`。
- **站内 `DocsView.vue` 与 `ApiView.vue`**：
  - 两页顶部加 `Vue 3` / `React（v1.1 预览）` 切换按钮组（共享一个局部或各自的框架状态；Docs 与 Api 各自独立 state 即可）。
  - `DocsView` 新增 3 个章节：「代码点击 `code-click` 与自定义浮窗」（完整事件 payload 表 + 可复制 SFC 示例代码块）、「自定义主题」（CSS 变量表 + CSS 覆盖代码块）、「自定义分词与 WASM 高亮引擎接入」（`createSyntaxHighlightPlugin` + `registerTokenizer` 代码示例）；`Vue 3 / React` 切换控制安装命令代码块与上手示例代码块（React 片段写 §9 约定的 `CodeViewer.tsx` `useRef` / `onCodeClick` 用法并注明 v1.1 规划）。
  - `ApiView` 新增 `CodeClickPayload` 表与 `Token` 字段表，`Events` 区补充组件事件 `code-click`（Vue emit / React 对应 `onCodeClick`），Expose 表随框架切换显示 Vue `ref` 与 React `useRef` 访问说明。
- **Playground `code-click` 浮窗演示**：
  - 在 Playground 预览区支持原生 `code-click` 浮窗演示（默认开启，仅点击代码文本区时弹出）：浮窗显示行号 `L{lineNumber}`、列区间（命中 `matchedRange` 时高亮区间，否则显示点击列 `column`）、点击位置所在词（按 `/[\w$-]/` 向两侧扩展取词）、若行 meta 带信息一并展示；提供「复制该行」与「关闭」按钮；滚动预览区（`EventName.SCROLL`）、按 `Esc` 或点击页面空白处时自动关闭；在 `onBeforeUnmount` 完整清理监听。浮窗用 `Teleport to="body"` + `position: fixed` 按 `payload.position` 定位并做视口右/下边界简单防溢出钳制。

### 10.7 测试、出口门禁与本地提交批次
- **新增 / 更新单测**：
  - Core（随对应代码提交）：
    - `tokenizer.spec.ts` 追加：`registerTokenizer` 注册新语言（如 `'rust'`）后 `tokenizeLine` 正确调用新 factory 实例且不落到 generic；重复注册同语言替换实例且旧行缓存被清空；清空缓存函数不破坏已注册 map 条目语义明确。
    - 新增 `plugins/syntax-highlight` 单测文件（或并入 `exports.spec` 同级 `syntax-highlight.spec.ts`）：默认插件行为与原一致且尊重 `disableSyntaxHighlight`；注入同步 `tokenize` 被调用并缓存（第二次同行不重复调）；注入异步 `tokenize` 返回 `Promise<Token[]>` 正常 await 合并；自定义 `cacheKey`（带版本号）使同 content 不同版本重新分词；`uninstall` 后插件缓存清空。
    - `engine.spec.ts` 追加：`setTheme` 接受自定义字符串主题并 emit `THEME_CHANGED` 携带该字符串、不失效行缓存。
    - `exports.spec.ts` 追加 `./plugins` 与 `./tokenizer` 子路径导出断言。
  - Vue：
    - 新增 `render-line` 相关断言或并入 `code-viewer.spec.ts`：`Token` 带 `style` 与 `data` 时真实 DOM span 的 `style` 与 `data-<key>` 属性存在。
    - `code-viewer.spec.ts` 追加：`code-click` 事件——mock `document.caretRangeFromPoint` 指向目标文本节点指定 offset，触发 `.line-content` 点击，断言 emit payload 的 `lineId`、`lineNumber`、`column`、`content`、`matchedRange`、`position`、`meta` 精确正确；点在 `.line-number` 或行外不 emit；`theme` 传自定义字符串 `'my-theme'` 时根元素 `data-theme="my-theme"` 正常渲染。
    - `exports.spec.ts` 补充 Vue `/plugins`、`/tokenizer` 子路径断言。
- **出口门禁（全部在仓库根目录执行）**：`pnpm type-check`、`pnpm lint`、`pnpm test:unit --run`、`pnpm build:lib`、`pnpm build` 全部退出码 0；Core `dist` 继续 grep 无 `vue` / `react` / `pinia` 依赖；`README.md` 无过时契约残留 grep 校验。
- **浏览器实测（Chrome DevTools MCP，localhost 5173 / 4173）**：默认页点击代码行文本弹出浮窗并显示正确行号列号与词、滚动/Esc 关闭；Docs/API 页 `Vue 3 / React` 切换正常显示对应代码与 API 说明；新子路径在 Vite 构建与 type-check 下消费正常；375px 无横向溢出、0 console error。
- **提交批次（本地 commit，不 push，`upgrade/` 不纳入代码提交）**：
  1. `feat(core): 支持高亮引擎注入与自定义语言主题类型`
  2. `feat(vue): 增加 code-click 事件与 Token 样式数据透传`
  3. `docs: 修正 README 过时契约并补齐扩展与主题说明`
  4. `feat(demo): 增加代码点击浮窗演示与文档框架切换`
- **执行状态**：
  - [x] §10 方案已落地到 plan 文档（先写 plan 后写代码）
  - [x] Core：类型放宽、`Token` 扩展、`CodeClickPayload`、`createSyntaxHighlightPlugin`、`registerTokenizer`、子路径与 Core 单测
  - [x] Vue：`code-click` 事件、`render-line` 透传、Vue 子路径与 Vue 单测
  - [x] 文档：根 `README.md` 全面修订、`DocsView.vue` / `ApiView.vue` 补章节与 `Vue 3 | React` 切换
  - [x] Playground `code-click` 浮窗演示 + 五项出口检查 + 浏览器实测 + 本地分批 commit + 回填实测记录

### 10.8 §10 出口实测记录（2026-12-23）

本地提交（未 push，按 4 个批次提交）：
- `91cb79e` `feat(core): 支持高亮引擎注入与自定义语言主题类型`
- `a67e443` `feat(vue): 增加 code-click 事件与 Token 样式数据透传`
- `a9a402b` `docs: 修正 README 过时契约并补齐扩展与主题说明`
- `a43599b` `feat(demo): 增加代码点击浮窗演示与文档框架切换`

出口命令结果（仓库根目录依次执行，退出码全部 0）：
- `pnpm type-check`：`vue-tsc --build` + core `tsc` + vue `vue-tsc` 全部 0 error。
- `pnpm lint`：`eslint . --fix` 0 error。
- `pnpm test:unit --run`：14 个测试文件、101 个用例全过（较 §10 前 89 用例新增 12 个：`createSyntaxHighlightPlugin` 5 个、`registerTokenizer` 2 个、子路径导出断言扩充、`code-click` / `Token.style+data` / 自定义主题字符串等 3 个新 Vue 用例与引擎自定义主题断言；Duration 1.24s）。
- `pnpm build:lib`：通过。多入口构建（`index`、`plugin`、`plugins`、`tokenizer`）采用 Vite 自动抽取共享 chunk（`tokenizer-*.js`、`column-highlight-*.js` 等共享代码块与 map 正常产出）；已用 Node ESM 直接 import 两包 `dist/plugins.js` 与 `dist/tokenizer.js` 验证运行正常，并用脚本逐一检查两个 `package.json` 的所有 `exports` 映射目标（JS 与 `types` 声明文件，含 `plugins-entry.d.ts` / `tokenizer-entry.d.ts`）在 `dist` 全部存在。
- `pnpm build`：退出码 0（type-check 全绿 + Vite 8 built in 250ms，单主包 `197.96 kB` / gzip `71.75 kB`，CSS `37.75 kB`）。
- Core 纯净性：Core `dist` 根与入口无 `vue` / `react` / `pinia` 依赖；`README.md` grep `visibleLines.value` / `ComputedRef` / `'code-viewer'` / `lib/core` / `src/example` / `custom-event` 零残留。

实现细节补充（均在 plan §10 契约内明确）：
- `Token.data` 的 key 在 `render-line.ts` 中经 `toKebabCase` 转换后拼成 `data-<key>`（如 `findingId` → `data-finding-id`），避免直接写驼峰被 HTML 属性小写化（已由真实 DOM 单测覆盖 `data-finding-id`）。
- 内置 `SyntaxHighlightPlugin` 无参工厂走同步快路径直接复用 `tokenizeLine`；只有注入自定义 `tokenize` 时才启用插件实例闭包内的独立 FIFO 缓存，不同实例缓存隔离、`uninstall` 清空、`cacheKey` 可带文档版本号。
- SFC 内嵌展示用的 SFC 代码示例字符串里的 `</script>` 写成 `<\/script>` 转义，避免 SFC 编译器提前闭合 `<script setup>` 块（运行时字符串不变）。

真实浏览器验收记录（Chrome DevTools MCP，`http://localhost:5173/code-viewer-preview/`）：
- 点击预览第 3 行 `'admin123'` token 中心（真实鼠标 click）：弹出浮窗 `[data-testid="code-click-popup"]`，精确显示 `L3 : 26`（点击字符列 25 → 1-based 26）、词 `admin123`、命中列高亮区间 `[20, 30)`，fixed 定位在鼠标右下方，带「复制该行」与关闭按钮；右上角「点击浮窗」勾选框可开关；按 `Escape` 后浮窗消失（`popupStillExists: false`）。截图目检布局干净。
- Docs 页 `Vue 3（当前） / React（v1.1 预览）` 切换：React 模式下显示 v1.1 预览提示横幅、`@belos-street/code-viewer-react` 安装预览与 `onCodeClick` 片段，`Core 通用` 标记保留 4 处，页面无横向溢出；API 页切换 React 后 Expose 提示切到 `useImperativeHandle`、显示 `onCodeClick` prop 说明，共 9 张表（新增 `CodeClickPayload`、`Plugin/Token`、`高亮引擎注入 API` 表）。
- 全程 `list_console_messages(types=['error'])` 返回无错误（0 console error）；dev 服务继续在后台运行于 `http://localhost:5173/code-viewer-preview/` 供直接浏览。

---

## 11. AI 协作体系初始化与代码组织质量优化（2026-12-23，用户确认执行）

### 11.1 AI 协作初始化（参考 `/Users/belos/code/personal/stock-analytics-skill`）
- 参考项目结构为「根 `AGENTS.md`（环境自检 Bootstrap、命令、Skill 列表与场景路由表、工作流）+ 各目录 `SKILL.md`」。初始落地时按 Trae 原生技能目录放在 `.agents/skills/`；随后于 2026-12-23 按用户要求迁移到跨工具通用目录 `.agents/skills/`（与 grimoire 默认安装目标一致，详见 §11.4），采用**技能文件只存一份放 `.agents/skills/`、根 `AGENTS.md` 写 Skill 列表与场景路由表直接链接**的方案（不用重复副本或符号链接）。
- 根 `AGENTS.md` 章节：概述与当前状态 / 环境自检与 Bootstrap（Node engines、pnpm 12 的 `pnpm-workspace.yaml` `allowBuilds` 与 `overrides` 约定）/ 仓库命令速查 / 架构铁律（Core 零框架依赖、包依赖方向、CSS 显式引入、子路径 exports 一致性、DOM class 契约）/ Skill 列表与场景路由表 / 编码与测试约定 / Git 与提交边界 / 验收与浏览器实测规范。
- 5 个项目级 skills（frontmatter 只写 `name` 与单行无引号 `description`，不含 `: `、`<`、`>`，name 与目录名一致）：
  1. `code-viewer-architecture`：包分层与放置决策（何时放 Core / Vue / src；新增子路径的完整配置步骤；DOM class 与 CSS 契约）。
  2. `code-viewer-plugin-authoring`：插件编写、`container` 合并规则、缓存失效与异步防竞态、WASM/自定义分词接入（`createSyntaxHighlightPlugin` / `registerTokenizer`）、SAST/SCA 常见插件模式。
  3. `code-viewer-adapter-patterns`：Vue 薄适配层写法、`engine.subscribe/getVersion` 消费模型、虚拟滚动 hook、Token 渲染与 `code-click` / 5 项 expose 对齐（未来 React 适配层照此对齐）。
  4. `code-viewer-release-gate`：出口门禁与打包冒烟流程，附确定性脚本 `scripts/verify-gate.mjs`（无第三方依赖，跑 type-check、非写入式 eslint、test:unit --run、build:lib、可选 `--site` build + Core 纯净 grep + 两包 `package.json` exports 文件存在校验 + README 过时契约检查）。脚本必须实际执行一次通过。
  5. `code-viewer-plan-workflow`：按 `upgrade/v1.0/upgrade_plan.md` 推进阶段（门禁确认 → 落码与单测 → 出口实测回填 → 本地分批 commit 不 push、`upgrade_plan.md` 提交遵守用户当次要求）。
- AI 协作文件单独一个本地 commit 提交（`AGENTS.md` + `.agents/skills/**`），`upgrade_plan.md` 本身不混入代码提交。

### 11.2 代码组织与质量优化清单（依据新 AGENTS 与 skills 规则执行）
1. **Core tokenizer 修复与去重**（实测确认的真实缺陷）：
   - `generic.ts` 正则 `/[\\w$]+/` 中双反斜杠在正则字面量里只匹配反斜杠字符或 `w`，导致普通英文标识符被拆成单字符碎片 → 改为 `[\w$]+`。
   - `javascript.ts` 与 `c.ts` 的 `keywords` 私有数组不支持子类扩展，导致 `TypeScriptTokenizer` / `CppTokenizer` 只是空调 `super.tokenize`（TS 的 `interface/type/enum/implements`、C++ 的 `class/namespace/template` 无 keyword 高亮）→ 两基类构造函数接收可选 `extraKeywords: string[] = []`，keyword 判断为 `this.keywords.includes(text) || this.extraKeywords.includes(text)`；`typescript.ts` / `cpp.ts` 传各自语言额外关键字数组给 `super(...)` 并删除无意义的 `tokenize` 重写（Factory 保持原类名导出与无参创建兼容）。
   - `c.ts` 正则中 `\b[\w]+\b` 放在字符串规则之前，导致双引号字符串内单词被当标识符吃掉、字符串拼不成 `token string` → 调整正则分支顺序（预处理 `#`、注释、字符串/字符、数字、标识符、标点/运算符、空白、兜底），标识符分支利用 `content.slice(regex.lastIndex)` 紧跟 `(` 判断函数名输出 `token function`（原代码 lookahead `(?=\s*\()` 写在已切好的纯词 `text` 上永远不命中）。
   - 单测追加覆盖以上 4 点，保持原有 roundtrip 与关键 token 断言全绿。
2. **Vue 薄壳瘦身**：把 `code-viewer.vue` 里的 `getClickColumn` 与 `handleContentClick` 数据组装抽到 `packages/vue/src/click-payload.ts` 纯函数 `createCodeClickPayload(line, viewModel, lineContentEl, event)`，SFC 只保留事件转发 `emit('code-click', payload)`；新增 `packages/vue/src/__tests__/click-payload.spec.ts` 单测边界（caret 缺失/越界、setEnd 异常回退、viewModel 高亮优先于 meta 高亮）。
3. **`src/` 公共工具去重**：新建 `src/utils/code-lines.ts`（`splitSourceToCodeLines`、`toSnippetLines`、`estimateCodeFrameHeight`、`extractWordAt`）与 `src/utils/clipboard.ts`（`copyTextToClipboard` 返回 boolean），替换 `PlaygroundView`、`ScenarioCard`、`DefectUsageGuide`、`DocsView` 等处的重复实现；新建 `src/utils/__tests__/code-lines.spec.ts`。
4. **示例页组件拆分降耦合**：把 `ExamplesView.vue` 中 5 层嵌套三元 prop 绑定拆为 `src/views/examples/` 下 5 个独立场景卡片组件（`BasicsScenarioCard.vue`、`SearchScenarioCard.vue`、`DefectsScenarioCard.vue`、`LargeFileScenarioCard.vue`、`CustomPluginScenarioCard.vue`），各自管理本地 state 与 `siteDark` 主题联动；`ExamplesView.vue` 仅保留标签筛选与卡片列表渲染，标签筛选用 `v-show` 保持已挂载卡片内部状态（顺便修复筛选切换导致卡片内部输入/滚动状态丢失的小问题）。
5. **浮窗组件化**：新建自包含 `src/components/CodeClickPopup.vue`（`v-model` 控制显隐 + `payload` prop 展示词/区间/行内容复制 + 内部 Esc/外部点击监听自清理），`PlaygroundView` 只保留 `codeClickPayload` 与 SCROLL 关闭回调，去掉散落的弹窗 DOM 监听逻辑。
6. **验证与提交**：跑全部出口检查 + `verify-gate.mjs --site` + 浏览器回归（默认页点击浮窗、示例页筛选/5 张卡交互、Docs 切换、C/TS/C++ 高亮效果、375px 无溢出、0 console error），然后按 3 个逻辑批次本地 commit（不 push），回填 §11 结果并在最终汇报中给出对 v0.1 架构的客观评价。

### 11.3 实测与提交回填（2026-12-23）

#### 完成清单核对
- [x] §11.1 根 `AGENTS.md` + `.agents/skills/` 5 个 skill（frontmatter 合规）+ `verify-gate.mjs` 确定性门禁脚本（支持默认、`--site`、`--static-only`），实跑通过后单独本地提交。
- [x] §11.2-1 Core tokenizer 修复（`generic.ts` 正则 `[\w$]+`、`javascript.ts`/`c.ts` 构造函数 `extraKeywords` 与 `super([...])` 传参、TS/C++ 删除空 `tokenize` 重写、`c.ts` 正则分支顺序与后随 `(` 函数名识别）+ 4 项新增单测。
- [x] §11.2-2 Vue 薄壳瘦身（`packages/vue/src/click-payload.ts` 导出 `createCodeClickPayload`，SFC 只负责定位行与 `emit`；新增 `click-payload.spec.ts` 6 个用例覆盖 caret 容器内外、缺失、`setEnd` 异常回退、`viewModel` 高亮优先与空数组覆盖、坐标/meta 透传）。
- [x] §11.2-3 `src/utils/code-lines.ts`（`splitSourceToCodeLines` / `toSnippetLines` / `estimateCodeFrameHeight` / `extractWordAt`）与 `src/utils/clipboard.ts`（`copyTextToClipboard` 返回 boolean），替换 `ScenarioCard`、`DefectUsageGuide`、`PlaygroundView`、`DocsView`、`App.vue` 重复实现；新增 `code-lines.spec.ts`（4 项）与 `clipboard.spec.ts`（2 项）。
- [x] §11.2-4 `ExamplesView.vue` 拆为 `src/views/examples/` 下 5 个独立场景卡组件（各自管理本地状态、`siteDark` 主题映射与 scoped CSS），父视图只保留标签筛选 + `<component :is>` + `v-show` 列表渲染，消除 5 层嵌套三元 prop 绑定并保留筛选时卡片内部状态。
- [x] §11.2-5 自包含 `src/components/CodeClickPopup.vue`（`v-model` + `payload`，内部 Esc/外部 `pointerdown` 监听随显隐挂载与卸载清理），`PlaygroundView` 只保留 `codeClickPayload`、显隐布尔值与 SCROLL 关闭回调。

#### 行数与规模变化（对比 `a43599b`）
- `src/views/ExamplesView.vue`：730 行 → 103 行（-85.9%），模板嵌套三元全部消除；5 个子卡片各 129～208 行自包含。
- `packages/vue/src/code-viewer.vue`：257 行 → 205 行（新增 63 行 `click-payload.ts` 独立承载 DOM Range 逻辑）。
- `src/views/PlaygroundView.vue`：922 行 → 782 行（内联浮窗状态/DOM 监听/样式移除，逻辑迁入 164 行 `CodeClickPopup.vue`）。

#### 提交列表（仅本地 commit，未 push）
- `5708ffe` `chore: 初始化 AI 协作 AGENTS 指南与项目级 skills`（7 文件，+567 行）
- `830d36f` `fix(core): 修复通用与 C 分词边界并补齐 TS 与 C++ 关键字`（7 文件）
- `6f8b992` `refactor(vue): 抽取代码点击负载构造函数保持组件薄壳`（3 文件）
- `8c3337d` `refactor(demo): 拆分场景卡片组件并抽取公共工具降低耦合`（16 文件，+1215 / -871）
- 按约定 `upgrade/v1.0/upgrade_plan.md` 未混入上述代码提交，修改保留在工作区。

#### 出口门禁实测（`node .agents/skills/code-viewer-release-gate/scripts/verify-gate.mjs --site`，退出码 0）
- `pnpm type-check`：退出码 0（根 `vue-tsc --build` + Core `tsc` + Vue `vue-tsc`）。
- `pnpm exec eslint .`（非写入）：退出码 0。
- `pnpm test:unit --run`：17 个测试文件全部通过，117 项用例通过（基线 14 文件 / 101 用例 → +3 文件 / +16 用例），Duration 1.31s；10k benchmark：`rows=10000, totalHeight=266499.5px, maxSliceLength=31, buildOffsets=0.71ms, 100k binary lookups=24.76ms, 10k range+scroll queries=6.75ms`。
- `pnpm build:lib`：Core 与 Vue 均构建成功（Core `index.js` 12.23 kB / gzip 3.76 kB，Vue `index.js` 7.57 kB / gzip 3.07 kB）。
- 静态门禁：Core `package.json` 与 `dist` 33 个 JS/d.ts 文件均无 vue/react/pinia 依赖或导入；两包各 11 个 `exports` 目标文件存在；Vue 包无 pinia/react 依赖；README 无过时契约。
- `pnpm build`（站点生产构建）：退出码 0，`dist/assets/index-*.js` 200.26 kB（gzip 72.49 kB），CSS 38.62 kB（gzip 7.56 kB），Vite 构建 262ms。

#### 浏览器实测证据（Chrome DevTools MCP，`http://localhost:5173/code-viewer-preview/`）
- **默认页与点击浮窗**：默认加载 `JavaScript · 缺陷认证代码`（模板 `缺陷标注与自定义盒子`），点击第 3 行 `'admin123'` 弹出 `[data-testid="code-click-popup"]`，词 `admin123`、区间文案 `命中列高亮区间 [20, 30)`、标题 `L3 : 26`；`Escape` 关闭成功；取消勾选 `点击浮窗` 后点击代码不弹窗，重新勾选后点击代码弹窗、点击浮窗外部区域关闭成功。
- **C / C++ / TS 高亮**：C 预设 `strings` 命中 `"\"%s\""` 整体字符串、`functions` 命中 `queue_init/queue_push/snprintf/queue_pop`、`preprocessors` 命中 `#include/#define`；C++ 预设 `class/public/operator/bool` 命中 `token keyword`；TS 预设 `type/private/readonly` 命中 `token keyword`（`interface/namespace` 等未在预设源码中出现的词由 Core 单测覆盖断言）。
- **示例页 5 卡与筛选状态保留**：初始挂载且可见 `.scenario-card` 均为 5；首条缺陷状态 `已命中 9 条缺陷标注...首条 L3 列区间 [20, 30)`；筛选「搜索」后可见卡片 1 张、隐藏 4 张（仍在 DOM）；恢复「全部」后基础卡主题仍为 `dracula`（`data-theme="dracula"`）、搜索框仍为 `TaskQueue`，证明 `v-show` 保留内部状态。
- **自定义插件与大文件交互**：点击注册 TODO 插件 → `状态：已注册` 且预览出现 1 行内联样式标记，再点击卸载 → `状态：未注册` 且内联样式行数回到 `0`（无残留）；大文件切 `10k 行` 并 `跳到中部` → 总行数 `10,000`、首个可见行 `data-line-id="line-4990"`、DOM `.view-line` 实测 36 行。缺陷卡 `改掉硬编码令牌文本` → `defect-unresolved` 显示 `当前代码中有 1 条标注未命中目标文本：硬编码管理员令牌`，`恢复示例代码` 恢复 `defect-resolved`。
- **暗色与文档切换**：开启站点暗色后 5 张卡片 `data-theme` 依次为 `dracula-dark / github-dark / vscode-dark / vscode-dark / github-dark`，暗色缺陷盒子配色与间距正常；文档页切到 `React（v1.1 预览）` 后预览横幅出现，30 秒上手代码切换为 `code-viewer-react` 片段，代码框高度 `511px`（23 行 × 21 + 28）与实际高度一致。
- **移动端与控制台**：375×812（mobile/touch）模拟下，Docs、Examples、Playground 三页在布局稳定后均为 `documentElement.scrollWidth = clientWidth = innerWidth = 375`（无横向溢出），`main` 内表单控件无标签数量为 0；全程 `list_console_messages(types=['error'], includePreservedMessages=true)` 为空。

#### 过程中发现并修复的问题
- 门禁在 type-check 阶段拦截了 3 处子卡片将 `CodeViewerTheme` 以 `import type` 导入却当值使用 `CodeViewerTheme.VSCodeDark` 的问题，改为值导入后通过。
- `extractWordAt` 新单测首跑偏移量越过空格落在 `=` 上，核对函数行为正确后修正测试边界断言（紧邻词尾回溯词、跨空白分隔符返回空串）。
- 浏览器移动端实测发现既有 `DefectUsageGuide.vue` 的 `.guide-tabs` 两个按钮不换行，在 375px 下把布局撑到 403px；补上 `flex-wrap: wrap` 与 `min-width: 0` 后三页移动端均严格 `scrollWidth = 375`，修复包含在 `8c3337d` 中。

### 11.4 技能目录迁移（`.trae/skills` → `.agents/skills`，2026-12-23，用户要求）

- 用户决策：`.agents` 命名比 `.trae` 更通用，且与用户的 `@belos-street/grimoire`（`skill-kit` 仓库）CLI 默认安装目录 `.agents/skills` 完全一致，后续可直接用 grimoire 安装、同步与检查外部技能。
- 迁移内容：用 `git mv .trae .agents` 整体迁移已跟踪的 5 个项目自有 skill（含 `verify-gate.mjs`），保留 git rename 记录；同步更新根 `AGENTS.md` 的 Skill 表、场景路由说明、门禁脚本路径，以及 `code-viewer-release-gate`、`code-viewer-plan-workflow` 两个 skill 内的路径引用与本节命令路径。
- 加载机制：改为通过根 `AGENTS.md` 路由表显式加载（入口可能是项目自有的 `SKILL.md`，也可能是 grimoire 技能的小写 `skill.md`）；项目规则冲突时一律以根 `AGENTS.md` 为准（grimoire 个人默认习惯如 Bun/oxfmt 不作为本项目硬约束）。

### 11.5 接入 grimoire 外部通用技能（belos-street + vue，2026-12-23，用户确认）

- 背景：`/Users/belos/code/personal/skill-kit` 即 `@belos-street/grimoire` v1.0.0，默认安装目标就是 `.agents/skills` 并写 `.grimoire.json` 清单。候选 11 个技能先经 `grimoire lint --json` 全部验证 `0 error / 0 warning`，结合本仓库技术栈与架构铁律筛选（排除 pinia / vue-router / ant-design-vue / bun / 强触发的 vue-best-practices / 含分支推送与 worktree 流程的 superpowers / 会重建规则目录的 ai-collab-system-bootstrap 等）。
- 用户确认安装组合：`belos-street` + `vue`（均 copy 模式，非 `--link` 软链，保证仓库自包含）。执行 `grimoire add belos-street vue --to .agents/skills` 生成 `belos-street/skill.md` + `reference/`（13 篇）、`vue/skill.md` + `references/`（3 篇）与 `.agents/skills/.grimoire.json`。
- 冲突防呆：在根 `AGENTS.md` 新增「外部通用 skill 适用边界与本项目覆盖规则」（优先级：根 `AGENTS.md` > 项目自有 `code-viewer-*` > 外部 skill），明确覆盖 Bun / oxfmt / oxlint / `.vue` 强制 kebab-case / Pinia 与 Vue Router / `main+dev+push` Git 流 / zod 依赖与显式降级不算吞错 / E2E 比例，并把两个外部 skill 登记进 Skill 表与场景路由表。
- 实测结果：`grimoire lint belos-street vue --json` 返回 `ok: true, errorCount: 0, warningCount: 0`；`grimoire status --to .agents/skills --json` 返回 `ok: true`，`belos-street` 与 `vue` 均为 `ok`（`copy` 模式），5 个手写 `code-viewer-*` 在 `untracked` 列表中属预期（`sync` 只处理清单内技能）；`node .agents/skills/code-viewer-release-gate/scripts/verify-gate.mjs --static-only` 通过；`AGENTS.md` 中 7 个 `.agents/skills/*.md` 链接全部存在。
- 提交记录（本地未 push）：`ecca873 chore: 将项目技能目录迁移到通用 .agents/skills`（先于本批安装提交，纯 rename 保留历史）+ `89fa4f7 chore: 通过 grimoire 接入 belos-street 与 vue 通用技能`；`upgrade_plan.md` 按约定不混入代码提交。

---

## 12. kebab-case 统一、适配层技能精选与声明式缺陷标注（2026-12-23，用户确认执行）

> 本节为用户三项新要求的落地记录：① 全仓 kebab-case 命名；② 从 `skill-kit` 的 `react-best-practices` / `vue-best-practices` 选入适合内容，并明确 React 版本要开发；③ 缺陷标注支持声明式写法，Vue 与 React 同理。前文 §1～§11 中提到的 `PlaygroundView.vue` / `ExamplesView.vue` / `ScenarioCard.vue` / `DefectBox.vue` 等 PascalCase 文件名均已在本次改名为 kebab-case，以仓库当前文件为准。

### 12.1 全仓源码与组件 kebab-case（commit `f7822c7`）

- `git mv` 重命名 17 个 `.vue` 文件：`src/App.vue` → `src/app.vue`（两步避开 macOS 大小写不敏感临时冲突）；`src/components/` 下 7 个组件改为 `code-click-popup.vue` / `code-editor-pane.vue` / `control-bar.vue` / `defect-box.vue` / `defect-usage-guide.vue` / `scenario-card.vue` / `search-bar.vue`；`src/views/` 4 个视图改为 `api-view.vue` / `docs-view.vue` / `examples-view.vue` / `playground-view.vue`；`src/views/examples/` 5 张场景卡改为 `basics-scenario-card.vue` 等 5 个 kebab-case 文件。
- 代码内 import 变量与模板组件标签保持 PascalCase（如 `import ScenarioCard from '../../components/scenario-card.vue'` + `<ScenarioCard />`），与 belos-street `naming-conventions.md` 示例完全一致。同时更新 `src/scenarios/items/defects.ts` 示例字符串中的组件路径、`AGENTS.md` 与 skill 内路径引用；清理遗留空目录 `src/example` 与 3 个游离 `.DS_Store`。
- 保留的命名例外（已写进 `AGENTS.md`）：标准元文件（`README.md`、`AGENTS.md`、`LICENSE`）、skill 规范入口 `SKILL.md`（grimoire 外部技能自带的小写 `skill.md` 原样保留）、`src/samples/**` 真实源码样例（Java public class 语言规定文件名须与类名一致，如 `JobQueue.java`）。
- `AGENTS.md` 覆盖规则 #3 由「`src/` 保留 PascalCase」改为与 belos-street 一致的**全仓 kebab-case**，并在「编码与测试约定」写明命名规则。`verify-gate.mjs --site` 全绿（改名批量替换时后缀子串 `ScenarioCard.vue` 曾把 `BasicsScenarioCard.vue` 替换坏，被门禁 type-check 当场拦截并修正，未流入提交）。

### 12.2 React 明确开发立项与最佳实践精选（commit `5a0c8c7`、`b6bde4e`）

- 用 grimoire CLI 以 copy 模式安装精简 `react`（3 篇参考，含 `useSyncExternalStore`、`forwardRef`、Portals），记入 `.agents/skills/.grimoire.json`（`grimoire status` 中 `belos-street` / `vue` / `react` 三个均为 `ok`）。
- 未整包照搬 1.2M / 180 篇的 `vue-best-practices` 和 632K / 62 篇的 `react-best-practices`（它们强触发词覆盖 Pinia / Vue Router / SSR / Next.js / Redux 等本项目无关场景），而是新建项目自有技能 `.agents/skills/code-viewer-component-practices/`：
  - 精选 `references/vue/` 16 篇（`shallowRef` / `markRaw` / 外部状态源接入 Vue / 深 watch 性能 / props 解构 watch / computed 副作用与原地排序 / `v-html` XSS / `v-if`+`v-for` / `v-if` vs `v-show` / scoped CSS 插槽归属 / 模板 ref 与 emits 类型等）与 `references/react/` 22 篇（Props TS 类型 / 不可变与默认 props 引用 / 批处理与函数式更新 / `useEffect` 清理、漏依赖、async 模式、空依赖、布局时机 / `useMemo` 取舍与引用稳定 / `useCallback` deps / `useRef` DOM、forwardRef、持久化最新回调 / memo 与虚拟化 / 事件清理）。
  - 保留原文未改动，附带两份上游 MIT `LICENSE.md`（置于 `licenses/`）与来源说明，自写干净无强触发的 `SKILL.md` 索引与「Core 禁用框架 API」边界。
  - 其中 3 篇上游原名 `useRef-*.md` 含大写 `R`，在 `b6bde4e` 单独改为 `use-ref-*.md` 以符合 kebab-case 规范。
- `AGENTS.md` 概述与路由表明确更新：**React 适配层（`packages/react`）已确认要开发**（目标 v1.1），登记 `react` 与 `code-viewer-component-practices` 并给出具体场景路由。

### 12.3 声明式行盒子 / 缺陷标注与自动高度测量（commit `e8d2cff`）

**契约设计（Core 纯 TS、框架无关，Vue 与 React 同源）**
- `PluginMeta` 新增/扩展：`boxData?: unknown`（声明式纯数据载荷，如缺陷数组）、`boxHeight?: number | 'auto'`、`boxEstimatedHeight?: number`（auto 首帧估算高度，默认 `defaultHeight × 3`）；保留 `boxContent?: unknown`（VNode / ReactNode，优先级高于插槽 / `renderBox`）与 `boxHeightMultiplier`。
- 新增 Core 类型 `LineBoxRenderProps = { line: CodeLine; meta: Partial<PluginMeta>; viewModel?: LineViewModel }`（Vue `#line-box` 插槽 props 与 React `renderBox` 入参同构）。
- Core 纯函数（`virtual-scroll.ts` 导出，经根入口与 Vue 包自动 re-export，无需新增子路径）：`shouldRenderLineBox(line, hasBoxRenderer)`、`isAutoBoxHeight(meta)`、`getBoxExtraHeight(meta, defaultHeight, measuredBoxHeight?)`、`getLineHeight(line, defaultHeight, measuredBoxHeight?)`。额外高度优先级：显式固定数字 `boxHeight` > auto 实测高度 > auto 估算高度 > `boxHeightMultiplier`。
- Engine 新增 `setMeasuredBoxHeight(lineId, height)` / `getMeasuredBoxHeight(lineId)`：0.1px 取整 + 0.5px 死区去抖，仅在值变化时写 Map 并 `notify()` 递增 version；`setCode` 清理已删除行的测量项，`destroy` 清空。DOM 测量不进 Core。
- 渲染优先级：`meta.boxContent` 真值优先渲染节点；否则有 `boxData !== undefined`（或有插槽且显式写了 `boxHeight`）时渲染盒子区域交给插槽 / `renderBox`。

**Vue 适配层实现**
- `packages/vue/src/hooks/use-line-box-measure.ts`：按 `lineId` 缓存稳定函数 ref（避免每次渲染 unobserve/observe 抖动），`ResizeObserver` 监听尺寸变化（内容增减、容器变窄换行都会触发），只上报 `> 0` 高度（跳过 jsdom 0 与 `v-show` 隐藏状态），卸载 `disconnect()` 并清理 Map，无 `ResizeObserver` 时在 `onUpdated` 兜底重测。
- `code-viewer.vue` 新增 `defineSlots` 的 `'line-box'` 插槽；传 `getItemHeight` 给 `useVirtualScroll` 结合 `engine.getMeasuredBoxHeight`；auto 行 `.line-box` style 为 `{ height: 'auto' }`，代码行 `.view-line-content` 用 `cloneVNode` 固定默认行高 `height` 与 `flexShrink: 0` 防首帧挤压；`getCodeSnapshot` 补 `boxData` / `boxEstimatedHeight` 引用比较；Core CSS `.line-box` 补 `flex-shrink: 0`。`defineExpose` 仍严格保持原 5 项不变。

**示例、文档与 React 同源契约**
- `defects.ts` 删除 `import { h } from 'vue'` 与 `DefectBox` import，`buildDefectCode` 只产出纯数据 `meta.boxData = lineDefects`、`meta.boxHeight = 'auto'` 与估算初值 `boxEstimatedHeight`，成为零 Vue 依赖纯数据模块；新增 `getLineBoxDefects` 纯函数类型守卫。
- `playground-view.vue` 直接在 `<CodeViewer>` 写 `<template #line-box="{ meta }"><DefectBox :defects="getLineBoxDefects(meta)" /></template>`；`scenario-card.vue` 通用转发 `#line-box` 插槽，`defects-scenario-card.vue` 同样在插槽中声明式渲染 `<DefectBox>`。`defect-box.vue` 条目改 `min-height`、容器 `height: auto`，支持自然高度变化。
- `defect-usage-guide.vue` 改为三 tab：「Vue 声明式（SFC）」（`demo`）「React 声明式（JSX）」（`react`）「数据结构定义（TS 类型）」（`types`），全部无 `h()` / `React.createElement`。
- `docs-view.vue` 新增第 5 章「声明式行盒子与缺陷标注（免 h()、自动测高）」（Vue / React 代码片段随框架开关切换），后续章节编号顺延为 6～10；`api-view.vue` 新增行盒子渲染契约表并更新 `PluginMeta` 行；`README.md` 修正 `boxHeight` 类型、`renderBox` 旧签名 `(line: CodeLine)` 为 `LineBoxRenderProps` 并把 React 状态改为「已确认开发」。
- `.agents/skills/code-viewer-adapter-patterns/SKILL.md` 补充 Vue 自动测高不变量与 React `renderBox?: (props: LineBoxRenderProps) => ReactNode` 实现契约（`useSyncExternalStore` 订阅同一 Engine、`useLayoutEffect` + `ResizeObserver` 调同一 `engine.setMeasuredBoxHeight`、共用 `shouldRenderLineBox` 与 DOM class）；`code-viewer-plugin-authoring` 改为优先声明式 `boxData` 并更新缺陷场景描述。React 包本体 `packages/react` 排入已确认的 v1.1 开发任务（本次已完成其声明式契约、Core 底层能力与技能准备）。

#### 出口门禁实测（`verify-gate.mjs --site`，退出码 0）
- `pnpm type-check`、非写入 `pnpm exec eslint .` 均退出码 0。
- `pnpm test:unit --run`：17 个测试文件、**125 项用例**全部通过（较上轮 117 项 +8：Core 虚拟滚动 +3、Engine +1、Vue 组件 +3、场景注册表 +1），Duration 1.24s；10k benchmark `maxSliceLength=31`、切片上界断言通过。
- `pnpm build:lib` 通过：Core `index.js` 13.26 kB（gzip 4.09 kB）、Vue `index.js` 9.38 kB（gzip 3.68 kB）；Core `dist` 33 个 JS/d.ts 无 vue/react/pinia 导入；两包各 11 个 exports 文件齐全；README 契约检查通过。
- `pnpm build` 通过：`dist/assets/index-*.js` 214.94 kB（gzip 77.11 kB），Vite 构建 259ms。

#### 浏览器实测证据（Chrome DevTools MCP，dev `http://localhost:5173/code-viewer-preview/`）
- **默认 Playground 声明式缺陷盒子**：可见 19 行中 `.line-box` 6 个，内部均为 `[data-testid="defect-box"]`（6/6），`.line-box` inline style 全部为 `height: auto`；按真实 `getBoundingClientRect()` 排序后**相邻行重叠数 `0`、最小间距 `minGapPx = 0`**，卡片超出所属行底部计数 `0`；用法指南出现 `demo` / `react` / `types` 三个 tab，切 React tab 后片段包含 `@belos-street/code-viewer-react` 且无 `import { h }`。
- **压测 VNode 盒子与插槽共存**：点击 `10k` 压测 → 总行数 `10,000`、DOM 渲染 30 行（有界），`.line-box` 1 个且为固定像素 `px` 高度（VNode `boxContent` 优先于插槽），内部缺陷卡数量 `0`（无插槽串扰），行重叠 `0`。
- **示例页插槽转发与动态增删**：缺陷卡「顶部插入注释行」后首条缺陷从 L3 移到 **L4**（`data-line-number="4"`、`[20, 30)` 区间保持），可见盒子重叠 `0`；关闭「详情盒子」后 `.line-box` 数量 `0`、总占位高度精确回到 `903px`（43 行 × 21px，无残留）；重新开启后 7 个可见盒子的 `.line-box` 高度与内部卡片真实 DOM 高度最大差值 **`0px`**，重叠 `0`。
- **文档与移动端**：Docs 出现第 5 章声明式章节，目录编号 1～10 连续；切到 React 后片段首屏含 `renderBox` / `LineBoxRenderProps` 且无 Vue `<script setup>`；375×812 移动视口下默认 Playground（6 个盒子 0 重叠）与 Examples（5 张卡挂载）均 `scrollWidth = clientWidth = 375`（无横向溢出）；恢复桌面与全新导航后 `list_console_messages(types=['error'])` 为空（0 console error）。

#### 本地提交列表（均未 push）
- `f7822c7` `style: 统一全仓库源码与组件文件为 kebab-case 命名`
- `5a0c8c7` `chore: 预装 react 技能并精选沉淀适配层最佳实践参考`
- `b6bde4e` `style: 修正精选参考文件名中的大写字符为 kebab-case`
- `e8d2cff` `feat: 新增声明式行盒子与自动测高能力并同步示例文档`
- 按约定 `upgrade/v1.0/upgrade_plan.md` 未混入上述提交，保留在工作区。

---

## 13. React 薄适配层本地实现与打包冒烟（2026-12-23，用户选择「本地实现 React 适配包」）

### 13.1 交付范围与架构边界
- 新建发布包 `@belos-street/code-viewer-react`（`packages/react`，版本 `0.1.0` 与 Core/Vue 当前锁步一致，**npm 未发布、未打 tag**）。文件名全部 kebab-case：`src/code-viewer.tsx`、`render-line.tsx`、`click-payload.ts`、`hooks/use-item-size.ts`、`use-virtual-scroll.ts`、`use-line-box-measure.ts`（含 `hooks/index.ts`）、`index.ts`、`plugin.ts` / `plugins.ts` / `tokenizer.ts`；测试位于 `src/__tests__/`（`code-viewer.spec.tsx`、`exports.spec.ts`、`cross-adapter.spec.tsx`、测试专用不发布的 `vue-shims.d.ts`）。
- 依赖声明：`dependencies` 仅 `@belos-street/code-viewer-core: workspace:*`，`peerDependencies` 为 `react` / `react-dom`（`^18.0.0 || ^19.0.0`）；`devDependencies` 含 `react` / `react-dom`（实测安装 `19.3.1`）、`@types/react` / `@types/react-dom`、`@testing-library/react`（`16.3.3`），全部经 pnpm 供应链冷却检查通过。测试 devDeps 只装在 `packages/react`，根 `package.json` devDeps 保持原有列表不引入 React。
- 引擎与运行时行为：`useState(() => createCodeViewerEngine(...))` + `useSyncExternalStore(engine.subscribe, engine.getVersion)`；DOM 结构与 class 与 Vue 完全一致（`.code-viewer[data-theme]` → `.code-viewer-content` → `.view-scroll-placeholder` + `.view-lines` → `.view-line[data-line-id]` → `.view-line-content` 与 `.line-box`）；5 项句柄（`pluginManager` / `scrollToLine` / `search` / `updateLinesMeta` / `refresh`）经 `forwardRef` + `useImperativeHandle` 暴露；`onCodeClick` 输出同一 `CodeClickPayload`（内部 `createCodeClickPayload` DOM Range 逻辑在 React 包内实现）。
- 声明式行盒子与自动测高：`renderBox?: (props: LineBoxRenderProps) => ReactNode`，与 Vue `#line-box` 入参同构；Core `shouldRenderLineBox` / `isAutoBoxHeight` / `getLineHeight` 同源判断，`meta.boxContent` 优先，`boxHeight: 'auto'`（或有 `boxData` 默认）经 React 测高 hook 用 `useLayoutEffect` + `ResizeObserver` + 稳定函数 ref 测量调 `engine.setMeasuredBoxHeight`；DOM 测量全部在适配层。
- React 特有生命周期防护（已写入 `code-viewer-adapter-patterns` skill）：StrictMode 模拟卸载重挂载用 `mountCountRef` + `queueMicrotask` 延迟 `engine.destroy()`，避免引擎在模拟卸载后被永久销毁；Core `processVisibleLines` 非幂等，仅在 `visibleIdsKey` 变化且初始插件就绪后调用；props 用无依赖数组 effect + 浅快照比较（`plugins` 按元素引用比较）避免重复 `setPlugins` 与动态数组依赖长度告警。
- **Core 契约零改动**：Engine、`LineViewModel`、`types.ts`、虚拟滚动数学全部 0 改动；Core 源码仅对两个构建/样式出口文件做了独立 bugfix 提交（见 §13.2）。

### 13.2 真实 `pnpm pack` 冒烟抓出并修复的发布级问题（本次最大附加价值）
常规 `verify-gate.mjs` 只检查 `exports` 文件是否存在，本次严格执行三包 `pnpm pack` 并在全新外部工程安装，抓出三个静态文件检查抓不到的 bug：
1. **Core `./plugin` 子路径 `.d.ts` 导出类型全丢（连 Vue 包也中招）**：`src/plugin.ts` 写 `export * from './plugins'` / `'./tokenizer'`，编译出的 `dist/plugin.d.ts` 内同名相对引用在 `dist` 下被 TS Bundler 优先解析到 Vite 生成的 **`dist/plugins.js` / `dist/tokenizer.js` 文件**（而非目录 `plugins/index.d.ts`，且其类型文件实际叫 `plugins-entry.d.ts` / `tokenizer-entry.d.ts`）。用 `tsc --traceResolution` 实测定位后，将 `src/plugin.ts` 改为显式转发 `./plugins-entry` 与 `./tokenizer-entry`，产物 `dist/plugin.d.ts` 变为 `export * from './plugins-entry'` 后修复。
2. **`packages/core/src/` 混入 26 个未跟踪 `.d.ts` 编译残留**：清理后 `Core dist` 由 33 个文件回归干净的 32 个；在 `verify-gate.mjs` 静态门禁新增「Core `src` 目录无 `.d.ts` 残留」检查防复发。
3. **外部工程 `.code-viewer` `content-box` 溢出遮挡下方元素**：Core `.code-viewer` 写 `height: 100%` + `padding: 12px` + `border: 1px` 但自身未设 `box-sizing`；在没有全局 `* { box-sizing: border-box }` 的外部工程里，`height: 240px` 容器下的 `.code-viewer` 外框变成 `266px` 遮挡下方按钮。给 `.code-viewer` 补 `box-sizing: border-box`（本站全局本就有 border-box，对站内零影响；外部工程实测外框精确为 `240px`）。
4. **工具链 / 环境踩坑记录**（已沉淀到 `AGENTS.md`、`architecture` / `release-gate` skills）：
   - Vite 8 转译 JSX 用 `oxc: { jsx: { runtime: 'automatic' } }`（`esbuild.jsx` 在 Vite 8 类型中已移除）。
   - 各包 `tsconfig.build.json` 必须显式 `"paths": {}` 覆盖开发 paths，否则 tsc emit d.ts 报 TS6059 `rootDir` 或把 Core 源码路径写进产物 d.ts。
   - 根 `tsconfig.vitest.json` `exclude` 加入 `packages/react/**`（React `.tsx` 源码与测试由 `packages/react` 自带 `tsc --noEmit` 严格检查，已包含在根 `pnpm type-check` 中），避免根 `vue-tsc` 按 Vue tsconfig 误查 `.tsx`。
   - pnpm 12.3.4 在根 importer 与包子包混装同名带 peer 的包（`@testing-library/react`）时，根 importer 写入无 peer 后缀版本号但 snapshots 只有带后缀键导致根链接悬空且 `--force` / remove+add 均难自愈（仅当出现并行 Edit 覆盖 `package.json` 与根级重复声明时）；解法为测试 devDeps 只留在适配包内并用 `pnpm remove/add` 串行清理根，改依赖后先 `--lockfile-only` 再 `install`。
   - TS 6 在临时工程缺 `vite/client` 类型时会对 CSS side-effect import 报 TS2882（临时工程补 `src/vite-env.d.ts`）；冒烟临时 HTML 补 `<link rel="icon" href="data:,">` 消除 favicon 404 干扰 console 零错误断言。

### 13.3 出口门禁与测试实测
- `node .agents/skills/code-viewer-release-gate/scripts/verify-gate.mjs --site` 全绿（退出码 0）：`pnpm type-check`（根 `vue-tsc` + Core/Vue/React 三包 `type-check`）、非写入 `pnpm exec eslint .`、20 个测试文件 **141 项用例全过**（上轮 125 → 141，新增 3 个测试文件 16 项：React 组件契约 11 项 + 导出面 2 项 + 跨框架 DOM/点击/句柄对照 3 项）、`pnpm build:lib`、`pnpm build` 全过。
- 静态门禁：Core `package.json` 与 `dist` 32 个文件零 `vue` / `react` / `pinia`；三包各 11 个 `exports` 目标文件全部存在；React 包 `dependencies` / `peerDependencies` 不含 `vue` / `pinia`；Core `src` 无 `.d.ts` 残留。
- 包体积（gzip 前 / 后）：Core `index.js` 13.26 kB / 4.09 kB；Vue `index.js` 9.38 kB / 3.68 kB；React `index.js` **9.84 kB / 3.74 kB**（与 Vue 薄壳几乎同量级，React 被 external 未打进包内）；产物 d.ts 全部指向包名 `@belos-street/code-viewer-core`（grep 零 `../core` / `core/src` 泄漏，无测试 d.ts 入 dist）。
- 站点 `pnpm build`：JS 215.21 kB（gzip 77.15 kB），CSS 38.69 kB（gzip 7.59 kB）。

### 13.4 三 tgz 安装与真实浏览器运行时冒烟
- 打包 `core` / `vue` / `react` 三个 `0.1.0` tgz 到 `/tmp`（核对 tarball 内 `workspace:*` 已被 pnpm 重写、只含 `dist` 与 `LICENSE` / `package.json`）。
- **全新外部 React + Vite 工程**：用 `file:` 依赖 React tgz + `pnpm-workspace.yaml` 中 `overrides` 指向本地 Core tgz 安装，`tsc --noEmit` 通过（覆盖根入口、`./plugin`、`./tokenizer`、两份 CSS、`CodeViewerHandle` ref 类型、`renderBox` / `onCodeClick` 类型），`vite build` 通过。
- **全新外部 Vue + Vite 工程**：同样用本地 tgz + Core override 安装，`vue-tsc --noEmit` 与 `vite build` 通过（确认 Core `plugin.d.ts` 修复后 Vue `./plugin` 类型完整可用）。
- **Chrome DevTools 真实运行生产构建 React 包**（`vite preview` 端口 4199，包在 `<StrictMode>` 下）：
  - 正常挂载渲染：`.code-viewer[data-theme="vscode-dark"]` 根字号 14px，2 行代码与行号 `1`、`2`；`.token.keyword` 文本 `const` 且计算样式颜色 `rgb(86, 156, 214)`（证明两份 CSS 从 tgz 正确加载生效）。
  - 声明式 `renderBox` 自动测高：`[data-testid="smoke-box"]` 文本 `硬编码密钥` 渲染在 `.line-box` 内，`height: auto`；卡片底部与 `.line-box` 底部差 `0px`，下一行 `top` 与上一行 `bottom` 间距 `0px`（零重叠）。
  - `code-click` 真实点击 `"secret-123"`：`#click-result` 更新为 `CLICK:L1:20:const token = "secret-123"`（行列与内容准确）。
  - `box-sizing: border-box` 修复后组件外框高度精确 `240px`，紧贴下方的 `search` 按钮不再被遮挡，真实点击后 `ref.current.search({ keyword: 'console' })` 回写 `SEARCH:1`（`forwardRef` 句柄在生产包可用）。
  - 加 data URI favicon 后全新导航与交互 `list_console_messages(types=['error'])` 为空（0 console error）。
- **本站回归**：dev 服务（重启在 `http://localhost:5173/code-viewer-preview/`，后台运行）默认页 `.code-viewer` `border-box` 外框高度 438px 完全收在 472px 容器内，6 个声明式盒子 `0` 重叠，`const` 关键字蓝色 `rgb(0, 0, 255)` 正常，桌面无横向溢出，0 console error。
- 所有临时冒烟服务器进程与 `/tmp/cv-react-smoke`、`/tmp/cv-vue-smoke` 目录均已清理；包根目录无 `.tgz` 残留。

### 13.5 本地提交列表（仅本地 commit，未 push）
- `1bdbb86` `docs(plan): 回填第11与12章实测记录并确认React适配开发立项`（用户明确要求单独提交 plan 文档，先行提交）
- `50eaf88` `fix(core): 修复 plugin 子路径声明文件解析与根节点盒模型`
- `76205e9` `feat(react): 新增 React 薄适配层包并通过跨框架与打包冒烟`（34 文件，+1679 / -44）
- 本节 §13 回填后的 `upgrade_plan.md` 默认留在工作区未提交（待用户指示是否再单独落库）。

### 13.6 下一步可选项（待用户决定，不自动执行）
- **P4 本地工程收口（推荐紧接着做）**：Core 覆盖率门禁（`@vitest/coverage-v8`，Core ≥ 70%）+ `.github/workflows/ci.yml` 与 `pages.yml`（本地校验 YAML 与命令，GitHub 实际运行需用户手动 `git push`）+ `README.en.md` + `scripts/build-docs.mjs` 清理 + 决定版本号策略（React 是否随家族一起发布、版本锁步）与 tag。
- **V1-P3 WASM 高亮**：前置核查已确认隔壁 `/Users/belos/code/personal/coder-mate-core` 有 `cmd/wasm` 工程和 Go `CodeToTokens` 能力，但其当前 WASM JS API 只导出 HTML 字符串（`{ html }`），需先获授权跨到该仓库在 `cmd/wasm` 暴露 token 流导出并编译 `.wasm`，再回本项目接 `Token[]` 插件与降级。

---

## 14. V1-P4 纯本地工程收口（2026-12-23，用户指令「开始 P4 的『纯本地工程收口』」）

### 14.1 范围与明确不做清单

本次只做 P4 中可在本地完成的工程收口，**零远端副作用**：不 `git push` / 不 `git pull` / 不 rebase、不升版本号（三包保持 `0.1.0`）、不打 `v1.0.0` tag、不创建 GitHub Release、不发布 npm。对应地，§3.6 / §4 V1-P4 行 / §5.4 中的「版本升 `1.0.0`」「GitHub Actions 远端跑绿」「GitHub Pages 线上自动更新」「tag 与 Release 发布」「双 tgz 冒烟后正式发版」均**保留未完成状态**，留待用户确认后再执行（计划 §3.6 的本地 `pnpm pack` 冒烟在 V1-P0、P1 与 §13 均已执行并通过，本批又对文档中新增的本地 tgz 安装说明重新实测了 pack 文件名与包内文件清单）。

本地完成的交付项：

1. **Core 覆盖率门禁**：安装 `@vitest/coverage-v8@5.1.2`（与根 `vitest@5.1.2` 精确一致；其发布于 2026-11-02，直接通过 pnpm 供应链冷却检查，无需 `minimumReleaseAgeExclude` 放行）。根 `package.json` 新增 `"test:coverage": "vitest run --coverage"`；`vitest.config.ts` 配置 `test.coverage`（`provider: 'v8'`，`reporter: ['text', 'json-summary']`，`include: ['packages/core/src/**/*.ts']` 且排除 `__tests__`，`skipFull: true`）。Vitest 5 已移除 `coverage.all` 类型字段（`CoverageV8Options` 直接继承 `CoverageOptions`），指定 `include` 后默认把未被任何测试 import 的源文件也计入分母（基线实测未使用的 `utils/debounce.ts` 以 0% 计入总分母，验证属实）。阈值设为**语句 ≥ 90%、行 ≥ 90%、分支 ≥ 85%、函数 ≥ 95%**（高于 §5.4「Core 语句 ≥ 70%」底线，冲击并稳定超过 80%，同时留足防误伤余量）。`verify-gate.mjs` 将原「单元测试 `pnpm test:unit --run`」升级为「单元测试与 Core 覆盖率门禁 `pnpm test:coverage`」，一次执行全部用例并检查阈值，不在本地门禁与 CI 中重复跑两遍测试；`coverage/` 已在 `.gitignore` 与 eslint `globalIgnores` 中忽略。
2. **CI 与 Pages 工作流**：新建 `.github/workflows/ci.yml` 与 `.github/workflows/pages.yml`。所有 action 大版本经 `git ls-remote` 和拉取远端 `action.yml` 逐一核对存在性与 input/output 参数，且运行时均为 `node24`（`upload-pages-artifact` 为 `composite`）：`actions/checkout@v6`、`pnpm/action-setup@v6`（显式 `version: 12.3.4`）、`actions/setup-node@v6`（`node-version: '22.22.2'`，匹配根 `engines` 下限与 Vitest engines，开启 `cache: pnpm`）、`actions/configure-pages@v6`、`actions/upload-pages-artifact@v4`、`actions/deploy-pages@v5`。
   - `ci.yml`：`push`（`main`）、`pull_request`、`workflow_dispatch` 触发，`permissions: contents: read`，`concurrency` 按 ref 取消旧 run。步骤依次为 `pnpm install --frozen-lockfile` → `pnpm type-check` → `pnpm exec eslint .`（注释注明根 `pnpm lint` 带 `--fix`，CI 禁用）→ `pnpm test:coverage` → `pnpm build:lib` → `pnpm build`（产出根 `dist/`）。
   - `pages.yml`：`push`（`main`）与 `workflow_dispatch` 触发，`concurrency.group: pages`（`cancel-in-progress: false`），拆 `build` 与 `deploy` 两 job。`build` 通过环境变量传入 `BASE_URL: ${{ vars.PAGES_BASE_URL || '/code-viewer-preview/' }}` 执行 `pnpm build`，随后 `configure-pages`（`enablement: true`）与上传根目录 `dist` artifact；`deploy` 使用 `environment: { name: github-pages, url: ${{ steps.deployment.outputs.page_url }} }` 和最小权限 `contents: read` + `pages: write` + `id-token: write` 调用 `deploy-pages`。
   - `vite.config.ts` 增加 `BASE_URL` 环境变量支持（补前导 `/` 与尾部 `/`，`./` 原样保留），未设置时默认仍为 `/code-viewer-preview/`，本地 `dev` / `preview` / 既有行为完全不变；`src/app.vue` 的 URL 同步本来就基于 `window.location.pathname`，不绑定写死的子路径，因此根路径自定义域名开箱可用。
3. **文档与旧构建脚本收口**：
   - 删除 `scripts/build-docs.mjs`（DeleteFile）与根 `package.json` 的 `build:docs` 脚本（`preview:docs` 在 P0 已不存在），空 `scripts/` 目录已 `rmdir` 清理；`docs/` 目录早已删除且保持 gitignore。
   - 新增英文 `README.en.md`（完整对齐当前 Core + Vue + React 三包现状：npm 未发布说明与本地 tgz + `pnpm-workspace.yaml` `overrides` 可复现安装步骤、显式两份 CSS、`plugins` / `tokenizer` / `plugin` 子路径表、Vue 与 React 双 30 秒上手、Props / Expose / `code-click`、插件契约与 `container` 合并规则与缓存生命周期、主题 CSS 变量与自定义主题、`code-click` 浮窗 SFC 示例、`registerTokenizer` 与 WASM `createSyntaxHighlightPlugin` 示例、`PluginMeta` 与声明式 `boxData` / `#line-box` / `renderBox` 自动测高、搜索、Vue/React 对照表与纯 Core 用法、CI 与覆盖率门禁、Pages 与 `BASE_URL`/`PAGES_BASE_URL` 说明、浏览器支持、发布状态与 v0.1→v1.0 迁移要点）。与 `README.md` 互相链接。
   - 新增 `packages/core/README.md`（计划 §3.6 要求）：简述 Core 独立纯 TS 用途、6 个子路径表、最小 Headless `createCodeViewerEngine` 用法、框架适配边界与本地 pack 状态；实测 `pnpm pack` 确认 Core tarball 自动包含 `package/README.md` 与 `package/LICENSE`。
   - 更新根 `README.md`：顶部加入 English README / 在线 Playground / CI badge 链接，补 Core README 链接、三包本地 tgz + overrides 安装步骤、React 对称子路径与 CSS 说明、`test:coverage` 与只读 eslint 命令说明、CI/Pages/覆盖率门禁、`BASE_URL` / `PAGES_BASE_URL` 自定义域名配置步骤、浏览器支持、发布状态（明确 `0.1.0` 未发布，bump `1.0.0` 与远端动作待确认）。三包内 `package.json` 的 `version` 均未改动。
   - 扩展 `verify-gate.mjs` 静态门禁：同时检查 `README.md` 与 `README.en.md` 存在且无过时契约字样（沿用 `visibleLines.value`、`ComputedRef`、`from 'code-viewer'`、`lib/core`、`src/example` 黑名单）；检查 `scripts/build-docs.mjs` 不存在且根 `package.json` 无 `build:docs` / `preview:docs`。
   - 同步 `AGENTS.md`（顶部状态行、`test:coverage` 与 `BASE_URL` 命令说明、CI/Pages 约定段落、P4 发布边界、`README.en.md` 命名例外、`coverage/` 不入库）、`code-viewer-release-gate` SKILL 与脚本（覆盖率门禁说明、`fsModuleCache` 坑、仓库卫生与新静态检查）、`code-viewer-plan-workflow` SKILL（出口门禁说明与 P4 远端/发布动作需单独授权护栏）。未修改 grimoire 托管的外部技能文件。

### 14.2 覆盖率基线与补齐明细

- **补齐前基线**（原 20 文件 / 141 用例）：Core 语句 `648/700 = 92.57%`、分支 `356/418 = 85.16%`、函数 `108/114 = 94.73%`、行 `609/648 = 93.98%`。整体已远超 70%，但 `utils/debounce.ts` 未被任何测试触达（0%），`go.ts`（语句 70.58% / 分支 65.51%）与 `java.ts`（语句 70% / 分支 65.38%）贴着底线，`LineNumberPlugin` 的 `hideLineNumber` 分支（50% 分支）、`createColumnHighlightPlugin` 工厂、`setPlugins` 同名替换实例分支（`engine.ts:192`）、`Engine` 插件异常兜底（`engine.ts:261`）、`subscribe` 在 `destroy` 后空退订函数分支均有真实未覆盖行为。
- **补齐原则与内容**（只写行为断言，不凑无意义执行次数；每个 `it` 顶层直接含 `expect`，通过 `@vitest/eslint-plugin` 检查）：
  - 新增 `packages/core/src/__tests__/debounce.spec.ts`（3 项，`vi.useFakeTimers`）：连续触发只执行最后一次且参数最新、触发后重置计时器重新计时、`this` 上下文保留（断言 `mock.contexts[0]`）。
  - 扩展 5 个既有测试文件共 +16 项：
    - `tokenizer.spec.ts`（+5）：Go（builtin-type / builtin / 反引号原始字符串 / 单引号字符 / 注释 / 数字 / 运算符 / 标点 / `@` 兜底无类名且 `text` 拼接还原原文）、Java（`@Override` 注解、类名、字符字面量、块注释、小数、`@`/`#` 兜底）、Python（三引号文档字符串按注释、内置函数、标点与 `$` 兜底）、C（`#pragma` 预处理指令、`#custom` 未知指令无类名兜底、字符字面量、语言大小写归一）、`registerTokenizer` 大小写归一与空字符串落入 `generic`（测试末尾恢复原 `GenericTokenizerFactory` 不污染同文件后续用例）。
    - `syntax-highlight.spec.ts`（+3）：自定义缓存 `maxCacheSize: 0.4` 向下取整并最小钳制为 1（FIFO 淘汰后需重新分词）、`maxCacheSize: NaN` 回退默认容量不提前淘汰、未传 `language` 时默认缓存键归入 `generic` 且同内容只调一次 `tokenize`。
    - `virtual-scroll.spec.ts`（+2）：`getVisibleRange` 对负值/`NaN`/`Infinity` 的 `scrollTop`/`viewportHeight`/`buffer` 钳制与顶部零视口高度返回 `[0, 0]`、`getScrollTopForLine` 对 `NaN` 行号与视口高度的回退。
    - `line-processor.spec.ts`（+3）：同批次重复行 id 只处理一次 + 纯 JS 省略 `pluginName` 时 Core 兜底合并空容器项不写入脏字段、`LineNumberPlugin` 尊重 `hideLineNumber` 且 `ColumnHighlightPlugin` 过滤非数组/空数组并浅拷贝 `style`（改结果 style 不改原 `meta`）、`destroy` 后 `updateLinesMeta` 忽略写入。
    - `engine.spec.ts`（+3）：`setPlugins` 同名不同实例卸载旧实例并装新实例（新实例输出写入 `line-content` 验证来源）、`destroy` 后 `subscribe` 返回空函数可调用且不注册监听、插件 `processedLines` 抛错时引擎捕获 `console.error('Error processing lines:', ...)` 且卸载坏插件后后续处理恢复正常。
- **补齐后实测**：**21 个测试文件 / 160 项用例全部通过**（141 → 160，+19 项）。Core 覆盖率：
  - 语句：**97.71%**（`684/700`）
  - 行：**98.76%**（`640/648`）
  - 分支：**94.01%**（`393/418`）
  - 函数：**100%**（`114/114`）
  - 所有非纯 re-export 运行时代码文件语句覆盖率均在 **90.32% 以上**（最低的 `python.ts` 90.32%，`go.ts` 94.11%，`java.ts` 96.66%，`debounce.ts` 100%，四个内置插件 100%）。

### 14.3 出口门禁与命令实测记录

- **最终全量门禁** `node .agents/skills/code-viewer-release-gate/scripts/verify-gate.mjs --site`：退出码 `0`（在批次 1 提交前与批次 2 提交前各跑过一次完整门禁，均 `exit=0`）。输出要点：
  - `pnpm type-check`（根 `vue-tsc --build` + Core/Vue/React 三包 `tsc`/`vue-tsc --noEmit`）退出码 0。
  - 非写入 `pnpm exec eslint .` 退出码 0。
  - `pnpm test:coverage`：21 个文件 160 项通过，`Duration 2.05s`（environment 66%，transform 15%，tests 9%）；覆盖率行 `All files | 97.71 | 94.01 | 100 | 98.76`；10k benchmark：`rows=10000, totalHeight=266499.5px, maxSliceLength=31, buildOffsets=1.40ms, 100k binary lookups=44.62ms, 10k range+scroll queries=10.31ms`（V8 覆盖率插桩下数值，未设毫秒阈值断言）。
  - 非覆盖率模式 `pnpm test:unit --run` 单独复跑退出码 0：21 文件 160 项全过，`Duration 1.84s`；10k benchmark 非插桩值 `buildOffsets=0.76ms, 100k binary lookups=24.52ms, 10k range+scroll queries=6.63ms`（`maxSliceLength=31`）。
  - `pnpm build:lib` 通过：Core `index.js` 13.26 kB（gzip 4.09 kB）、Vue `index.js` 9.38 kB（gzip 3.68 kB）、React `index.js` 9.84 kB（gzip 3.74 kB），与 §13 相比运行时零改动体积不变。
  - 静态检查全 `[PASS]`：Core 依赖与 dist 32 个 JS/d.ts 无 vue/react/pinia；Core `src` 无 `.d.ts` 残留；三包各 11 个 `exports` 目标文件全部存在；React/Vue 依赖边界正确；`README.md` 与 `README.en.md` 均存在且无过时契约残留；无旧 `build-docs.mjs` / `build:docs` 残留。
  - 站点 `pnpm build` 通过：JS `dist/assets/index-DVRBjtwk.js` 215.21 kB（gzip 77.15 kB），CSS `dist/assets/index-BkCz8Nel.css` 38.69 kB（gzip 7.59 kB），Vite 构建 255ms。

### 14.4 工作流 YAML、命令序列、pack 与双 base 浏览器实测

- **YAML 语法与结构校验**（本机 PyYAML `yaml.BaseLoader`，避免 YAML 1.1 把键名 `on` 解析成布尔值）：
  - `.github/workflows/ci.yml` 解析为 dict，`triggers=['push', 'pull_request', 'workflow_dispatch']`，`jobs=['verify']`，每个 job 有 `runs-on` 且每个 step 均含 `uses` 或 `run`。
  - `.github/workflows/pages.yml` 解析为 dict，`triggers=['push', 'workflow_dispatch']`，`jobs=['build', 'deploy']`（`deploy` `needs: build`）。
  - 从 YAML 实际抽出的 `run` 命令数组与本地逐条跑通的命令完全一致：CI 为 `['pnpm install --frozen-lockfile', 'pnpm type-check', 'pnpm exec eslint .', 'pnpm test:coverage', 'pnpm build:lib', 'pnpm build']`（`pnpm install --frozen-lockfile` 另跑输出 `Lockfile is up to date ... Done in 34ms` 退出码 0）；Pages `build` 为 `['pnpm install --frozen-lockfile', 'pnpm build']`。
- **文档中的 pack 步骤实测**：按英文/中文 README 写的命令实际打包三包到 `/tmp/cv-pack-name-check`，实测文件名恰为 `belos-street-code-viewer-core-0.1.0.tgz`、`belos-street-code-viewer-0.1.0.tgz`、`belos-street-code-viewer-react-0.1.0.tgz`；解包列表核对 Core 含 `package/dist/**`、`package/LICENSE`、`package/package.json`、`package/README.md`（无 `src/` 残留）；核对后已删除临时目录 `/tmp/cv-pack-name-check`。
- **两种 `BASE_URL` 构建与生产 preview 浏览器实测（Chrome DevTools MCP，严格每次单条调用）**：
  - **默认子路径 `BASE_URL=/code-viewer-preview/`**：`dist/index.html` 引用 `src="/code-viewer-preview/assets/index-DVRBjtwk.js"` 与 `href="/code-viewer-preview/assets/index-BkCz8Nel.css"`。`vite preview`（端口 `4178`）打开 `http://localhost:4178/code-viewer-preview/`：
    - 桌面：`.code-viewer` 存在，渲染行数 `55`，`.line-box` 6 个按真实 `getBoundingClientRect` 排序后重叠数 `0`；`scrollWidth=1425 <= innerWidth=1440`（无横向溢出）；表单控件/按钮未标注计数 `unlabeledControls=0`；Performance resource 确认 JS/CSS 均从 `http://localhost:4178/code-viewer-preview/assets/...` 加载。
    - 375×812 移动模拟（`viewport: '375x812x2,mobile,touch'`）：`innerWidth=clientWidth=scrollWidth=375`（无横向溢出），6 个盒子重叠 `0`，`unlabeledControls=0`；测后恢复桌面视口。
    - Docs 视图 `http://localhost:4178/code-viewer-preview/?view=docs`：无横向溢出，正文含 `renderBox` 与 `code-click` 说明，标题数 `11`；随后 `list_console_messages(types=['error'])` 返回 `<no console messages found>`（0 console error）。
  - **自定义域名根路径 `BASE_URL=/`**：`BASE_URL=/ pnpm build` 后 `dist/index.html` 引用 `src="/assets/index-DVRBjtwk.js"` 与 `href="/assets/index-BkCz8Nel.css"`。`BASE_URL=/ vite preview`（端口 `4179`）打开 `http://localhost:4179/`：`.code-viewer` 正常挂载（55 行、6 个盒子 0 重叠），`scrollWidth=1425 <= innerWidth=1440`，Performance resource 确认资源全部从根 `http://localhost:4179/assets/...` 加载（无 `/code-viewer-preview/` 404），`list_console_messages(types=['error'])` 为 0。
  - **清理**：两个 preview 进程均已停止（`lsof` 确认 4178、4179 端口已释放），并重新执行不带 `BASE_URL` 的默认 `pnpm build` 恢复本地根 `dist/` 默认子路径产物；仓库根目录与各包目录均无 `.tgz` 残留。

### 14.5 执行中踩坑与修复记录（后续 Agent 防复发）

1. **Vitest 5 新增 `fsModuleCache`（默认 `true`）串用另一份 pnpm peer 后缀的 `vitest` 模块图（本次最隐蔽问题）**：
   - 现象：安装 `@vitest/coverage-v8` 并新增 `debounce.spec.ts` 后，该文件单独跑或以原配置跑 `vitest run` 必现收集期 `TypeError: Cannot read properties of undefined (reading 'config')`（0 tests，报错位置指向 `describe` 行），但**同样字节内容复制成 `timer-util.spec.ts` 却通过**；改一下 `vitest.config.ts` 内容又能短暂通过，恢复内容后又失败。
   - 根因：pnpm 为 `@vitest/coverage-v8`（peer `vitest@5.1.2`）生成了带 `_@vitest+coverage-v8@5.1.2_` 后缀的新 `vitest` 目录作为根 `node_modules/vitest` 目标，同时 `.pnpm` 里保留了无 `coverage-v8` 后缀的旧 `vitest` 实例（供 `@vitest/eslint-plugin` 等 peer 上下文使用）。Vitest 5 默认把转换后的 SSR 模块代码持久化到 **`node_modules/.vitest-cache`**（不是 `node_modules/.vite`）：缓存清单把 `debounce.spec.ts` 缓存成了 `import ... from "/node_modules/.pnpm/vitest@5.1.2_..._jsdom.../dist/index.js"`（无后缀实例绝对路径），而 worker 的测试收集器（`clearCollectorContext` 里设置模块内变量 `runner`）运行在有后缀实例里，两套 `run.*.js` 模块变量互相隔离，导致无后缀实例 `runner` 恒为 `undefined` 并在 `runner.config.tags` 抛错；因文件 mtime 与 lockfile hash 未变，坏 manifest 条目一直命中缓存。
   - 修法：在 `vitest.config.ts` 显式设置 `test.fsModuleCache: false` 并删除一次旧 `node_modules/.vitest-cache`。本仓库 `transform` 仅占总测试时间约 6–8%（关闭缓存后全量 Duration 仍约 1.8s / 2.05s，几乎无感），换来跨 `--coverage` 开关、跨依赖安装与 pnpm peer 后缀变化的 100% 确定性测试。已写入 `AGENTS.md` 与 `code-viewer-release-gate` skill 防复发。
2. **Vitest 5 类型收紧与运行时契约差异**：`mergeConfig` 报参数不兼容根因是 `coverage` 中写了 Vitest 4 遗留的 `all: true`（Vitest 5 已移除该字段类型），去掉后即通过；`ProcessedItem.pluginName` 在 `types.ts` 为必填（`Plugin['name']`），测试运行时 `??` 兜底分支用单断言 `pluginName: undefined as never` 构造（未使用禁用的 `as unknown as`），并在 `README.en.md` 明确提示 TS 插件应显式传 `plugin.name`。
3. **本地文档 tgz 安装细节**：pnpm 12 打包 scoped 包文件名不带 `@` 与 `/`（形如 `belos-street-code-viewer-0.1.0.tgz`），且 `package.json` 的 `files: ["dist"]` 不会阻止 pnpm 自动打入根 `README.md` 与 `LICENSE`。已在英文 README 写对准确文件名并实跑验证，避免读者照抄 `file:` 路径 404。

### 14.6 本地提交列表与剩余待用户决策项

- **本地提交（均在本地 `main` 分支，未 push）**：
  - `a607260` `test(core): 接入 Core 覆盖率门禁并补齐核心模块行为用例`（13 文件，+427 / -16）
  - `371f846` `ci: 配置 CI 与 Pages 工作流并收口英文文档与旧构建脚本`（12 文件，+916 / -68；含 `.github/` 两工作流、三份 README 变更/新增、`build-docs.mjs` 删除与门禁/技能同步）
  - 与 §13 一致，`upgrade/v1.0/upgrade_plan.md`（含原 §13 回填与本节 §14）保留在工作区未提交，未混入上述代码/CI commit。
- **剩余待用户明确决策后再做的事（本次刻意未做）**：
  1. **版本号策略确认**：三包当前统一 `0.1.0`。发布 v1.0 时需决定 Core 与 Vue 升 `1.0.0` 时，React 包 `@belos-street/code-viewer-react` 是否也随家族锁步升 `1.0.0`，还是维持 `0.x` 待 v1.1 单独发版（默认建议：既然 React 本地包已完整实现且 npm 未发布，可在用户确认「React 提前随 v1.0 一起发」或「v1.0 只发 Core+Vue」后一次性改齐版本与依赖锁步）。
  2. **`git push` 授权与远端首次实跑**：只有用户明确说「推送」后才执行 `git push`（以及是否单独先提交 `docs(plan)`）。推上 GitHub 后：`ci.yml` 会在 `main` 自动跑完整检查；`pages.yml` 会自动构建 `dist` 并部署到 `https://belos-street.github.io/code-viewer-preview/`（若组织权限限制 `enablement: true`，按 README 指引在 Settings → Pages 选 Source = GitHub Actions 后重跑 Pages 工作流即可）。远端真实跑绿后，§5.4 的「GitHub Actions 在 PR 与 main 上运行全部检查 / main 推送自动部署 GitHub Pages」才算完全闭环。
  3. **正式发布**：`v1.0.0` tag、GitHub Release notes、是否发 npm（若发 npm 默认仍不发，按 Core → Vue → React 依赖顺序加 `release.yml` + `NPM_TOKEN`）均需用户再次明确确认。

---

## 15. V1-P4 `1.0.0` 锁步发布推进：推送远端与 CI / Pages 全绿实测（2026-12-23）

### 15.1 用户确认的发布决策

用户对 §14 末尾三项待确认事项明确答复：
1. **版本策略**：「`1.0.0` 发布」—— Core（`@belos-street/code-viewer-core`）、Vue（`@belos-street/code-viewer`）与 **React（`@belos-street/code-viewer-react`）三包家族锁步统一升到 `1.0.0`**（React 不等到 v1.1 再发）。
2. **plan 落库与推送**：「按照你的建议」—— 先单独落一笔 `docs(plan)` 提交，然后执行 `git push` 让 CI 与 Pages 在 GitHub 上实际运行（明确授权 `git push origin main`）。
3. **发布先后顺序**：「先 ci/pages 跑完」—— 先等 GitHub 远端 CI 与 Pages 跑完并验证线上 Pages，**本轮不打 `v1.0.0` tag、不建 GitHub Release**；npm 延续项目既有默认「不发 npm」（发布渠道为 GitHub Pages + GitHub Release）。

### 15.2 本地 `1.0.0` 版本升级与发布前门禁 / 三包 tgz 冒烟

- **版本 bump 与文档同步**：`packages/core/package.json`、`packages/vue/package.json`、`packages/react/package.json` 的 `version` 全部从 `0.1.0` 改为 `1.0.0`（内部依赖保持 `workspace:*` 协议）；根私有 workspace `version` 不影响发布未改。同步更新 `README.md`、`README.en.md`、`packages/core/README.md`、`AGENTS.md` 中的 tgz 示例文件名（改为 `belos-street-code-viewer-1.0.0.tgz` 等）、安装说明、React 版本口径（删除「等 v1.1 发布」表述）与发布状态说明（版本统一 `1.0.0`，默认发布 GitHub Pages + GitHub Release，npm 默认不发布）。
- **lockfile 与本地门禁**：`pnpm install --lockfile-only` 后 `pnpm install --frozen-lockfile` 通过（锁文件无需变更，34ms 完成）。`node .agents/skills/code-viewer-release-gate/scripts/verify-gate.mjs --site` 退出码 `0`：21 个测试文件 160 项全过，Core 覆盖率 97.71% / 98.76% / 94.01% / 100%，`build:lib` 与站点 `build` 全过。
- **计划 §3.6 要求的三包 tgz `1.0.0` 全新外部工程安装冒烟**（未只查 exports 文件存在，全部真打真装真跑）：
  - `pnpm build:lib` 后打包三个 tgz 到 `/tmp/cv-v1-packs`：`belos-street-code-viewer-core-1.0.0.tgz`、`belos-street-code-viewer-1.0.0.tgz`、`belos-street-code-viewer-react-1.0.0.tgz`。解包读取 `package/package.json` 核对：三包 `version` 均为 `1.0.0`，Vue / React 包内依赖 `"@belos-street/code-viewer-core"` 已由 `workspace:*` 重写为精确版本 `"1.0.0"`，`peerDependencies` 分别保留 `vue ^3.5.0` 与 `react`/`react-dom ^18 || ^19`。
  - **两个全新隔离消费工程**（在 `/tmp/cv-v1-smoke` 下从零生成 `package.json` / `tsconfig.json` / `vite.config.ts` / `index.html` / `src/`，`pnpm-workspace.yaml` 配置 `overrides` 指向本地 Core `1.0.0` tgz + `mitt@3.0.1` 与 `allowBuilds: { esbuild: true }`）：
    - 依赖版本锁定为本机 pnpm store 已缓存的精确版本（Vue `3.5.48`、Vite `8.4.5`、`typescript 6.0.3`、`vue-tsc 3.4.4`、`@vitejs/plugin-vue 6.1.2`；React `19.3.1`、`react-dom 19.3.1`、`@types/react 19.3.4`、`@types/react-dom 19.3.0`），`pnpm install` 均快速成功；通过 `createRequire` 从适配包目录解析 `@belos-street/code-viewer-core/package.json` 确认 `core` 实际解析路径位于 `.pnpm/@belos-street+code-viewer-core@file+...tgz` 且版本为 `1.0.0`（确为本地 tgz 而非 registry）。
    - **类型检查（`tsconfig.json` 显式 `skipLibCheck: false` 严格校验全部包内 `.d.ts` 内部相对引用）**：Vue 工程 `pnpm exec vue-tsc --noEmit` 通过（覆盖根入口 `CodeViewer`/`CodeViewerTheme`/`RawCodeLine`/`CodeClickPayload`、`/plugins`、`/tokenizer`、`/plugin` 旧兼容子路径与两份 CSS side-effect import）；React 工程 `pnpm exec tsc --noEmit` 通过（覆盖 `CodeViewerHandle` ref 类型、`LineBoxRenderProps` renderBox、`RawCodeLine`、`/plugin` 子路径与两份 CSS）。随后两者 `pnpm exec vite build` 均构建成功（Vite 230ms / 276ms）。
    - **Chrome DevTools MCP 生产 preview 真实挂载与点击冒烟**（Vue 在 `http://localhost:4181/`，React 包在 `<StrictMode>` 下在 `http://localhost:4182/`）：
      - 初始渲染（两框架数值一致）：`.code-viewer[data-theme="vscode-dark"]` 外框高度精确 `260px` 等于容器 `260px`（`border-box`）；行号 `["1","2","3"]`；`.token.keyword` 文本 `const`、计算颜色 `rgb(86, 156, 214)`（两份 CSS 正确加载生效）；`.line-box` inline 高度 `height: auto`，内部 `[data-testid="smoke-box"]` 文本 `硬编码密钥风险`、真实高度 `37px`，可见行按位置排序后重叠数 `0`；Vue 子路径断言标记 `data-entry-ok="true"`。
      - 真实 `click` 点击第 1 行 `"secret-123"` token 与 `search` 按钮（非脚本模拟）：Vue 与 React 的 DOM 结果**逐字节一致**——`#click-result` 变为 `CLICK:L1:C20:const token = "secret-123"`（`code-click` / `onCodeClick` 负载行列准确），`#search-result` 变为 `SEARCH:1`（`defineExpose` / `forwardRef` 的 `search` 句柄在生产包可用）。
      - 两页 `list_console_messages(types=['error'])` 均为 `<no console messages found>`（0 console error）。
  - **清理**：4181 / 4182 两个 preview 进程均已停止并确认端口释放，`/tmp/cv-v1-smoke` 与 `/tmp/cv-v1-packs` 已删除，仓库内无 `.tgz` 残留。
  - 顺手修正 `code-viewer-release-gate` skill 中两处过时写法（macOS `readlink` 不支持 `-f` 且 pnpm 隔离布局不把间接 Core 软链到消费工程顶层 `node_modules`，改用 `createRequire` 解析校验；tgz 文件名去掉硬编码 `0.1.0` 与 `@/`）。

### 15.3 提交、首次 `git push` 与远端首轮暴露的三个真实问题及修复

**已执行的全部本地提交（现均已在 `origin/main`）**：
- 本地收口阶段（§14）两笔：`a607260`（Core 覆盖率门禁）、`371f846`（CI/Pages 工作流与英文文档清理）。
- 本轮新增四笔：
  - `3d1645b` `chore(release): 三包版本锁步升级至 1.0.0 并同步发布文档`（8 文件）
  - `506ee7b` `docs(plan): 回填第13与14章实测记录并确认1.0.0发布节奏`（单独提交 plan，符合用户第 2 点确认）
  - `985789a` `fix(ci): 修正根组件小写文件名与 Vue 包自引用路径映射以适配 Linux 全新环境`
  - `3962fcc` `style(src): 根组件重命名为 src/app.vue 对齐 kebab-case 与 import 路径`（`rename src/{App.vue => app.vue}`，当前远端 `main` HEAD）

**推送记录**（使用单次命令级 `git -c credential.helper= -c credential.helper='!gh auth git-credential' push origin main`，不改 git 全局/仓库 config，确保使用已登录且带 `repo`/`workflow` scope 的 `gh` token）：
- 首次推送：`git fetch origin main` 核对本地领先 20 笔、远端领先 0 笔（纯快进，不 rebase），推送 `629118b..506ee7b main -> main` 成功（exit 0），远端 `refs/heads/main` 与本地 HEAD 一致。
- 修复后推送：`506ee7b..985789a` 与 `985789a..3962fcc` 均快进成功（exit 0），最终远端 `main` = `3962fccd89485ab67a2636052112177e6765bb63`。

**首轮远端运行暴露的三个问题与根因修复**（这正体现了本地 macOS 环境无法替代 GitHub Linux + 干净 clone + GitHub Pages 配置实跑的价值）：

1. **Pages 仍为旧 `legacy` 模式（`main` 分支 `/docs` 目录）导致 Jekyll 误报失败**：
   - 现象：`gh api repos/.../pages` 返回 `{"build_type":"legacy","source":{"branch":"main","path":"/docs"},"status":"errored"}`。因为 Pages Source 还是分支 `/docs` 目录，每次 `git push` GitHub 都会额外触发内置 `pages-build-deployment`（`event: dynamic`）去跑 `jekyll-build-pages`，在 `Build with Jekyll` 失败（`docs/` 在 P0 已删除）。首轮它先于我们的工作流出现在列表中，一度掩盖了 CI 运行的定位。
   - 修复：执行 `gh api -X PUT repos/belos-street/code-viewer-preview/pages -f build_type=workflow` 将 Pages 构建方式切换为 **GitHub Actions `workflow`**（复查 API 返回 `"build_type":"workflow"`）。切换后推送 `3962fcc` 时**不再产生任何 legacy Jekyll 运行**，HEAD 的 check-runs 只剩我们自己的 CI 与 Pages 三个 job。
2. **macOS 大小写不敏感掩盖 `./app.vue` 引用 `src/App.vue`（Linux CI 报 TS2307）**：
   - 现象：首轮远端 CI（run `51365548390`）与 Pages（run `51365548804`）均在 `Type check` / `Build site into dist` 步骤以相同错误快速失败：`src/main.ts(8,17): error TS2307: Cannot find module './app.vue' or its corresponding type declarations.`（本地 macOS 跑 `type-check` 和 `build` 一直是绿的）。
   - 根因：git 索引里根组件是大写 PascalCase `src/App.vue`（也违反项目 kebab-case 命名约定），而 `src/main.ts` 写的是小写 `./app.vue`。macOS APFS 默认不区分大小写所以本地一直正常解析，Linux 区分大小写直接找不到文件。
   - 修复与踩坑细节：按 kebab-case 规范将文件正名为 `src/app.vue`（`src/main.ts` 无需改）。第一次在两步 `git mv` 后执行 `git add -A -- src/app.vue src/App.vue`（同时传了小写新名与大写旧名两个 pathspec），macOS 大小写不敏感导致 git 把索引里的名字**重新还原回 `src/App.vue`**——提交 `985789a` 时从提交文件数只有 3 个（预期 5 个）察觉不对，`git ls-tree` 核实 `src/App.vue` 未被重命名。第二次改用两步 `git mv src/App.vue src/app-tmp-rename.vue && git mv src/app-tmp-rename.vue src/app.vue` 后**直接 `git commit` 已暂存内容（不再 `git add`）**，提交输出明确为 `rename src/{App.vue => app.vue}`，`git ls-tree` 确认远端树为 `src/app.vue`（`3962fcc`）。
3. **干净 clone 下 `type-check` 早于 `build:lib` 导致包自引用解析到不存在的 `dist/*.d.ts`**：
   - 发现方式（**未等到远端第二次失败，本地主动模拟 Linux 干净环境提前抓出**）：修复第 2 点后，在本机用 `hdiutil` 挂载 **Case-sensitive APFS** 临时卷，`rsync`（排除 `node_modules`、`.git`、所有 `dist`、`coverage`）源码副本并执行全新 `pnpm install --frozen-lockfile`，在其中按 CI 顺序跑全部命令。
   - 现象：区分大小写卷上的全新副本在 `pnpm type-check` 抓到第二个 macOS 本机被旧 `dist/` 掩盖的错误：`packages/vue/src/__tests__/code-viewer.spec.ts(14,99): error TS2307: Cannot find module '@belos-street/code-viewer/plugin' or its corresponding type declarations.`（注意测试里用了包名 `@belos-street/code-viewer/plugin` 而非相对路径）。
   - 根因：CI 顺序是先 `pnpm type-check` 后 `pnpm build:lib`，全新 clone 时各包 `dist/` 完全不存在。根 `tsconfig.app.json` 的 `paths` 已映射到源码所以根 `vue-tsc` 过了，但 `packages/vue/tsconfig.json` 的 `paths` **只映射了 `@belos-street/code-viewer-core` 四子路径，漏了自身包 `@belos-street/code-viewer` 与 `/plugin`、`/plugins`、`/tokenizer`**，导致 `packages/vue` 自己的测试导入自身包名时落到 `package.json` `exports` 的 `./dist/plugin.d.ts`（本机磁盘残留旧 `dist/` 所以一直没暴露）。
   - 修复：在 `packages/vue/tsconfig.json` `paths` 增加 `@belos-street/code-viewer` → `./src/index.ts` 及 `plugin` / `plugins` / `tokenizer` → `./src/*.ts` 四条源码映射，使 `type-check` 完全不依赖预构建 `dist`。同步在 `AGENTS.md`（规则 #3 补充自身包 `paths` 约束、命名约定补充 import 路径大小写逐字一致要求）与 `code-viewer-release-gate` skill（新增「Linux CI 可移植性」条目，记录大小写两步 `git mv`、自包 `paths` 禁依赖 `dist` 及 Case-sensitive APFS 验证方法）沉淀防复发规则。
   - 复验：在 Case-sensitive APFS 临时卷干净副本中**完整按序实跑 CI 全部 6 条命令**：`pnpm install --frozen-lockfile`（exit 0，8.1s）→ `pnpm type-check`（exit 0，三包全过）→ `pnpm exec eslint .`（exit 0）→ `pnpm test:coverage`（exit 0，21 文件 160 项与覆盖率门禁全过）→ `pnpm build:lib`（exit 0）→ `pnpm build`（exit 0，Vite 496ms）**全部退出码 0**。卷已卸载、`/tmp` 镜像与临时目录已删除。

### 15.4 远端 CI 与 Pages 全绿结果（提交 `3962fcc`）

在 `main @ 3962fccd89485ab67a2636052112177e6765bb63` 上触发的两次正式 `push` 运行均已跑至终态：

- **CI（`.github/workflows/ci.yml`，workflow name `CI`，run ID `51366474012`）**：
  - URL：<https://github.com/belos-street/code-viewer-preview/actions/runs/51366474012>
  - `status: completed`，`conclusion: success`；`gh run watch --exit-status` 退出码 `0`。
  - Job `Type check, lint, Core coverage and builds`（job ID `158699869804`）耗时 `42s`（`2026-12-23T15:16:50Z` → `15:17:32Z`），10 个执行步骤全部 ✓：`Checkout`、`Setup pnpm`、`Setup Node.js`、`Install dependencies`、`Type check`、`Lint (read-only)`、`Unit tests and Core coverage gate`、`Build library packages`、`Build playground site` 及收尾缓存步骤。
  - 远端 `ubuntu-latest`（Node `22.22.2`）真实测试与覆盖率输出：`Test Files 21 passed (21)`、`Tests 160 passed (160)`、`Duration 6.32s`；`All files | 97.71 | 94.01 | 100 | 98.76`（与本地数值完全一致，Core 覆盖率门禁 90/90/85/95 在 CI 实跑生效）；远端 10k benchmark 行：`rows=10000, totalHeight=266499.5px, maxSliceLength=31, buildOffsets=8.65ms, 100k binary lookups=74.32ms, 10k range+scroll queries=20.38ms`。
- **Pages（`.github/workflows/pages.yml`，workflow name `Pages`，run ID `51366474008`）**：
  - URL：<https://github.com/belos-street/code-viewer-preview/actions/runs/51366474008>
  - `status: completed`，`conclusion: success`；`gh run watch --exit-status` 退出码 `0`。
  - `build` job（ID `158700009495`）全部步骤 ✓（`Build site into dist` 带 `BASE_URL=/code-viewer-preview/`、`Configure GitHub Pages`（`enablement: true`）、`Upload Pages artifact (dist)`）；`deploy` job（ID `158700485194`）耗时 `11s`，`Deploy to GitHub Pages` ✓。
  - 非阻塞提示记录：`build` 有一条 GitHub Actions ANNOTATION 警告，说明 `actions/upload-pages-artifact@v4` 内部固定的 `actions/upload-artifact` commit 目标为 Node 20、被 runner 强制在 Node 24 下运行（属于 GitHub 官方 action 内部依赖提示，不影响执行与结果，本轮不为消除提示改动已验证工作流）。
- **分支检查与部署状态核验（`gh api` 实时查询）**：
  - `GET repos/belos-street/code-viewer-preview/commits/main/check-runs`：`total_count: 3`，恰好只有 3 个 check-run（CI `Type check, lint, Core coverage and builds`、Pages `build`、Pages `deploy`），三者 `status` 全部为 `completed`、`conclusion` 全部为 `success`（旧 legacy Jekyll check 已彻底消失）。
  - Pages deployment `id: 8795019460`（`environment: github-pages`，`sha: 3962fcc...`）最新 status 为 `state: "success"`，`environment_url: "https://belos-street.github.io/code-viewer-preview/"`。
  - `curl -sL https://belos-street.github.io/code-viewer-preview/` 返回 `HTTP_STATUS=200`，HTML `<script src>` 为 `/code-viewer-preview/assets/index-DVRBjtwk.js`、CSS `<link href>` 为 `/code-viewer-preview/assets/index-BkCz8Nel.css`，与当前提交本地构建出的文件名 hash **完全一致**。

### 15.5 线上 GitHub Pages 真实浏览器验收（Chrome DevTools MCP）

在真实 Chrome 中访问线上地址 `https://belos-street.github.io/code-viewer-preview/`（非本地 preview）：

- **桌面端（`innerWidth=1440`）**：
  - 页面标题 `code-viewer · 跨框架代码查看器 Playground`，`.code-viewer` 挂载成功且 `data-theme="vscode"`（默认亮色 VS Code 主题），渲染行数 `.view-line` 共 `55` 行，声明式 `.line-box` 6 个、按 `getBoundingClientRect()` 排序后相邻重叠数 `0`。
  - `.token.keyword` 文本 `const`，计算颜色 `rgb(0, 0, 255)`（默认 `vscode` 主题关键字蓝，证明从线上域名加载的 CSS 变量与两份样式表均生效）。
  - Performance resource 确认脚本与样式均来自线上域名 `https://belos-street.github.io/code-viewer-preview/assets/index-DVRBjtwk.js` 与 `.../index-BkCz8Nel.css`。
  - `document.documentElement.scrollWidth = 1425 <= window.innerWidth = 1440`（无横向溢出），表单控件与按钮可访问性未标注计数 `unlabeledControls = 0`。
- **375px 移动视口（`emulate` `375x812x2,mobile,touch`）**：`innerWidth = clientWidth = scrollWidth = 375`（`noOverflow: true`），6 个声明式盒子重叠数仍为 `0`；测后已恢复桌面视口。
- **真实交互与 URL 子路径保持**：用 MCP `click` 真实点击顶部导航「文档」按钮，SPA 同文档跳转到 `https://belos-street.github.io/code-viewer-preview/?view=docs&preset=js-buggy-auth&lang=javascript&theme=vscode&size=medium&plugins=line-number%2Csyntax-highlight%2Ccolumn-highlight%2Cline-bg-color`——**`location.pathname` 精确保持 `/code-viewer-preview/`**（子路径部署下 URL query 自管理无路由根路径硬编码问题）；Docs 正文包含 `renderBox` 与 `code-click` 说明，桌面 `scrollWidth=1425 <= innerWidth=1440` 无横向溢出。
- **控制台零错误**：`list_console_messages(types=['error'], includePreservedMessages=true)` 返回 `<no console messages found>`（覆盖初始加载与 SPA 切换全过程，0 console error）。

### 15.6 对照 §5.4 工程门禁的最终状态

| §5.4 条目 | 当前状态 |
|---|---|
| 根目录 `type-check` / `lint` / `test:unit --run` / `build:lib` / `build` 通过 | ✅ 本地与远端 CI（只读 `eslint` + `test:coverage`）均通过 |
| Core 核心模块单测语句覆盖率 ≥ 70%（CI 统计并门禁） | ✅ 已在 CI 实跑门禁（门槛 90%，远端实测 **97.71%** 语句） |
| GitHub Actions 在 PR 与 main 上运行全部检查；main 推送自动部署 GitHub Pages（不依赖仓库内 `docs/`） | ✅ **`main` 推送触发与 Pages 自动部署已全绿实测**（`ci.yml` 已配置 `pull_request` 触发器；仓库当前无开放 PR，本次未为测试专门建 PR 分支，后续任一 PR 会自动触发该同一 job） |
| 根 README / README.en.md 与迁移说明更新 | ✅ 已更新并同步 `1.0.0` 三包锁步与 GitHub Release 发布说明 |
| `v1.0.0` tag + Release notes 发布（Core/Vue 升 `1.0.0`） | ✅ 已于 §15.7 完成：tag `v1.0.0` 指向发布提交 `891c8f6`，GitHub Release 已发布（默认**不发 npm**；npm 发布仍待用户确认） |

### 15.7 tag 与 GitHub Release 执行记录（用户已确认「落库 plan 后打 tag 和 Release（推荐）」）

- 用户在 CI / Pages 全绿后选择：先将含 §15 的 `upgrade_plan.md` 单独提交 `docs(plan)` 并推送 `main`，待该最新提交的 CI 通过后打 **`v1.0.0`** annotated tag 推送并创建 **GitHub Release**（**不发 npm**）。
- 执行顺序与核对项：① `docs(plan): 回填第15章远端 CI 与 Pages 实测记录` 提交并 `git push`；② `gh run watch --exit-status` 等待新 SHA 对应的 CI（与 Pages）跑绿；③ 显式 `git tag -a v1.0.0 <新SHA>` 并 `git push origin v1.0.0`（仅推送该 tag，不使用 `--tags` 通配；`ci.yml` / `pages.yml` 仅监听 `branches: [main]`，tag 推送不会重复触发工作流）；④ `gh release create v1.0.0 --title "v1.0.0" --notes-file ...` 发布 Release notes（含跨框架架构亮点、声明式行盒子与 `code-click`、WASM/自定义分词注入、子路径与 CSS 契约、v0.1→v1.0 迁移要点、安装方式与 npm 未发布说明、验证数据与线上 Playground 链接），并用 `gh release view v1.0.0` 核验非草稿状态。

**实际执行结果（已全部核验）**：
- `docs(plan)` 提交：`891c8f6ccafdf134ac1e0fd4a2734fe693dbfb3a`（`docs(plan): 回填第15章远端 CI 与 Pages 实测记录`），已推送 `main`（`3962fcc..891c8f6`）。该提交上的 CI run `51368159745`（`conclusion: success`）与 Pages run `51368159478`（`conclusion: success`，`deploy` job `158706087248`）均跑绿（CI 观察中遇到一次本机到 GitHub API 的 TLS 握手瞬时超时，改用容错轮询确认远端 CI 状态为 `success`）。
- Annotated tag：`v1.0.0`（tag 对象 `0259f040cdeb06dbf6870a7dd081f121c4ad2929`，`^{}` 解引用精确指向提交 `891c8f6ccafdf134ac1e0fd4a2734fe693dbfb3a`），已通过 `git push origin refs/tags/v1.0.0` 推送（仅推送该 tag，未使用 `--tags`）。
- GitHub Release：<https://github.com/belos-street/code-viewer-preview/releases/tag/v1.0.0>，`gh release view` 核验 `isDraft: false`、`isPrerelease: false`、`tagName: "v1.0.0"`、`publishedAt: 2026-12-23T15:26:24Z`，Release notes 正文 6181 字完整上传；源码归档 `https://github.com/belos-street/code-viewer-preview/archive/refs/tags/v1.0.0.tar.gz` `curl` 跟随重定向返回 **HTTP 200** 可下载。
- 发布后状态：本地与远端 `main` 工作区干净，本状态说明收尾提交不改变 `v1.0.0` tag 指向（tag 固定在已验证发布提交 `891c8f6`）；**npm 未发布、未打其他 tag**。v1.0.0 发布目标至此全部达成。

## 16. V1-P3 coder-mate WASM 高亮接入与实测（2026-12-23）

本轮按 §3.5 / §5.3 落地可选 coder-mate WASM 高亮引擎：Go 仓库新增 token 流导出并编译 `.wasm`，主仓库实现整文档 WASM 高亮插件、自动降级、Playground JS / WASM 引擎切换与耗时对比、`sync:wasm` 脚本、文档与 skills 同步。以下所有提交均**仅本地 commit、未 push**；`v1.0.0` tag 未触碰（仍指向 `891c8f6`），`upgrade_plan.md` 留在工作区不提交。

### 16.1 提交列表（本地，未 push）

`coder-mate-core`（分支 `main`，未 push，`v1.0.0` tag 未动）：

- `3570791` `feat(wasm): 导出 codeToTokens Token 流接口`（`cmd/wasm/main.go`、`coder-mate.d.ts`、`main_test.go`、中英文 README、`07-wasm-entry.md`，含双仓库互链）
- `a816ad1` `perf(wasm): 手写 token JSON 编码以控制 WASM 体积`（替换 `encoding/json`，raw 体积从 4.18 MB 降回 3.80 MB）

`code-viewer-preview`（分支 `main`，未 push，`v1.0.0` tag 未动）：

- `413ae4b` `feat(core): 新增 coder-mate WASM 高亮插件与降级封装`（Core `/plugins` 新增 `coder-mate-scope.ts`、`wasm-syntax-highlight.ts`、三包 exports 断言与 23 个专项单测）
- `698280b` `feat(demo): 接入 JS 与 WASM 引擎切换、耗时对比与 sync-wasm 脚本`（Playground 控制栏引擎选择、状态与耗时展示、URL `engine` 参数、`local-highlight-benchmark`、`scripts/sync-wasm.mjs`、`.gitignore` / eslint 忽略 `public/wasm/**`）
- `a9e029e` `docs: 补充 coder-mate WASM 接入说明与双仓库互链`（根中英文 README、`AGENTS.md`、`packages/core/README.md`、两个项目 skill）

### 16.2 WASM 导出契约与行切分约定

`coderMate.codeToTokens(code, lang)`（默认 Highlighter，带语言规范化与 LRU 缓存）：

```ts
interface WasmToken {
  text: string
  scope: string
  line: number
  col: [number, number] // 1 起始、双端闭合，UTF-8 字节偏移
}
type TokensResult = { tokens?: WasmToken[][]; error?: string }
```

- 返回 `{ tokens }` 或 `{ error }`（不抛异常）；空代码返回 `{ tokens: [] }`；参数类型错误、空语言、未注册语言返回 `{ error: '...' }`。
- token 不含主题内联 `Style`（主题无关，供前端按 scope 映射 `.token.*`），Go 侧手写 JSON 字符串后经 `JSON.parse` 转为 JS 对象（避免 `syscall/js` 逐 token 反射与 `encoding/json` 体积膨胀）。
- **行切分约定**（Go/WASM 单测锁定）：`tokens` 为按源码行分组的二维数组；每行末尾保留独立换行 token（`"\n"` 或 `"\r\n"`，scope 为 `default`）；末行无换行符时不补；空行产生仅含换行 token 的行。拼接某行 token 文本可还原行内容（含末尾换行符，如有）。
- 主仓库 `mapCoderMateTokensToLineTokens(tokens, content)` 剔除行尾独立换行 token 后校验拼接文本与 `line.content` **完全一致**，一致则映射为 `Token[]`（含 `data: { scope }`），不一致（空行缺失行数据、CRLF 边界差异等）安全回退整行纯文本 token，避免 `code-click` 列号与列高亮错位。渲染只按顺序拼接 `text`，不做列偏移换算。
- `mapCoderMateScopeToClassName(scope)` 映射摘要：`comment.*` → `token comment`；`keyword.*` → `token keyword`；`string.*` → `token string`；`constant.numeric.*` → `token number`；`constant.language.boolean.*` → `token boolean`；`constant.language.*` → `token keyword`；其余 `constant.*` → `token number`；`variable.identifier.*` → `token identifier`；`variable.*` → `token variable`；`entity.name.function.*` / `entity.name.macro.*` / `support.function.*` → `token function`；`entity.name.tag.*` → `token tag`；`entity.name.*` / `support.*` → `token class-name`；`entity.other.attribute-name.*` / `meta.attribute.*` → `token attr-name`；`entity.other.*` → `token property`；`meta.decorator/annotation.*` → `token function`；`meta.preprocessor.*` → `token keyword`；`meta.tag.*` → `token tag`；`meta.structure.*` → `token punctuation`；`operator.*` → `token operator`；`punctuation.*` → `token punctuation`；`markup.heading.*` / `markup.task.*` → `token keyword`；`markup.quote.*` / `markup.strikethrough.*` → `token comment`；`markup.link.url.*` / `markup.reference.link.url.*` / `markup.image.*` / `markup.code.*` / `markup.fenced-code.*` / `markup.inline.raw.*` → `token string`；`markup.link.punctuation.*` / `markup.hr.*` / `markup.list.*` / `markup.table.separator.*` → `token punctuation`；其余 `markup.*` 与 `markup.link.label.*` → `token identifier`；`default` / `text.plain` / 未知 scope → `undefined`（无额外类名，走默认文字色）。

### 16.3 Spike 结论（三个关键坑）

1. **跨行 FSM 状态与整文档切片**：Go 侧实测 JavaScript `const a = 1;\n/* comment line 1\n   comment line 2\n*/ const b = 2;` 输出 4 行，第 2、3 行 token scope 均为 `comment.block.js`（第 3 行首 token 文本 `   comment line 2`，`line=3`，`col=[1,17]`）；`\n` / `\r\n` 是独立末尾 token；无尾换行时末行无换行 token；空行独立成行；空代码返回 0 行。插件按 `context.codeLines` 用 `\n` 拼接整文档一次调 `codeToTokens`，再按 `line.index - 1` 切片，只对 `context.visibleLines` 中未缓存行产出结果；非连续可见行（如第 2/3/5 行）切片正确。
2. **UTF-8 字节列**：`const 标题 = '你好😀世界';` 中 `标` 的 `col=[7,9]`、`你好😀世界'` 的 `col=[17,33]`，确认 `Col` 为 UTF-8 字节偏移而非 UTF-16 列；Go WASM 单测显式断言 `标` `[7,9]`。插件不依赖 `col` 做渲染列计算，因此无需 UTF-16 换算，顺序拼接 `text` 即还原原文。
3. **加载、版本匹配与降级**：本机 Go 1.26.1 的 `wasm_exec.js` 在 `$(go env GOROOT)/lib/wasm/wasm_exec.js`（`misc/wasm` 兼容回退），与 `.wasm` 同工具链复制；`go.run(instance)` 长期不 resolve 不能 `await`，实测 Go 1.26 在调用后 `globalThis.coderMate` 同步就绪（实现同时兼容一个微任务后置检查）；**实测踩坑**：Vite dev 会拦截对 `public/` 下 `wasm_exec.js` 的动态 `import()`（500 `This file is in /public...`），改为默认 `fetch(wasmExecUrl)` 取文本后用 `new Function` 在全局作用域执行（不触碰 DOM，保持 Core 纯净），同时保留 `loadWasmExec` 注入给 CSP 受限或非浏览器环境；`.wasm` 优先 `WebAssembly.instantiateStreaming`（要求 `content-type: application/wasm`），非该 MIME 或流式失败回退 `arrayBuffer` + `WebAssembly.instantiate`；模块级按 URL 缓存单例 Promise，失败移除缓存可重试；插件状态机 `idle → loading → wasm | local-js`，加载失败、超时（默认 15000ms）、返回 `{ error }`、未返回 tokens、同步异常均降级本地 `tokenizeLine` 且通过 `onStatusChange` 上报 `reason` / `initDurationMs` / `tokenizeDurationMs`，不输出 console.error。

### 16.4 体积与构建实测

- `pnpm sync:wasm`（`go build -ldflags="-s -w" -o public/wasm/coder-mate.wasm ./cmd/wasm/`，Go 1.26.1 darwin/arm64）：**`coder-mate.wasm` raw 3,801,397 B / gzip 1,040,548 B**（脚本内置 `zlib.gzipSync` 统计；`gzip -c | wc -c` 为 1,038,505 B）。曾用 `encoding/json` 版本为 raw 4,175,346 B / gzip 1,130,321 B，已由 `a816ad1` 手写 JSON 编码替代。`wasm_exec.js` 16,992 B。
- `build:lib` Core 入口体积：`dist/plugins.js` 11.30 kB（gzip 3.86 kB）、`dist/index.js` 13.26 kB（gzip 4.09 kB）、`dist/plugin.js` 1.10 kB（gzip 0.40 kB）；站点 `dist/assets/index-*.js` 228.56 kB（gzip 81.37 kB）。
- 生成物 `public/wasm/*.wasm` 与 `public/wasm/wasm_exec.js` 已加入 `.gitignore`（`git ls-files public/wasm` 为 0），`eslint.config.ts` 同步忽略 `public/wasm/**` 防止本地 `sync:wasm` 后 lint 误报；`pnpm install --frozen-lockfile` 通过且未改动 lockfile。

### 16.5 测试与出口门禁实测

- Go 侧（`coder-mate-core`）：`go test ./...` 全部通过；`env -i HOME="$HOME" PATH="$PATH" GOOS=js GOARCH=wasm go test -exec="$(go env GOROOT)/lib/wasm/go_js_wasm_exec" ./cmd/wasm` 通过（普通 shell 环境变量过大时 Go wasm_exec 会报 `total length of command line and environment variables exceeds limit`，已写入 README 说明）。
- 主仓库最终门禁 `node .agents/skills/code-viewer-release-gate/scripts/verify-gate.mjs --site` **退出码 0**（`[PASS] 全部出口门禁通过`）：`type-check`、`eslint .`、`test:coverage`、`build:lib`、Core 纯净性 / exports / README 检查、`pnpm build` 全通过。
  - 单测：**23 个测试文件 / 185 个用例全部通过**（Duration 2.19s），其中新增 `packages/core/src/__tests__/wasm-syntax-highlight.spec.ts` 23 个用例 + `src/utils/__tests__/local-highlight-benchmark.spec.ts` 1 个 + registry 新增 1 个。
  - Core 覆盖率：**语句 97.53% / 分支 91.88% / 函数 98.71% / 行 98.87%**（阈值 语句/行 ≥90%、分支 ≥85%、函数 ≥95%）；新增文件：`wasm-syntax-highlight.ts` 97.14% 语句 / 84.42% 分支 / 94.59% 函数 / 99.06% 行，`coder-mate-scope.ts` 96.55% / 92.59% / 100% / 100%。
- `pnpm pack` 冒烟（`/tmp` 临时工程，测完已清理）：Core + Vue tgz 外部工程 `vue-tsc --noEmit` 与 `vite build` 通过（index.js 99.50 kB / gzip 36.11 kB）；Core + React tgz 外部工程 `tsc --noEmit` 与 `vite build` 通过（index.js 253.32 kB / gzip 78.87 kB）；均验证 `/plugins` 能找到 `createWasmSyntaxHighlightPlugin` / `loadCoderMateWasm` / `mapCoderMateScopeToClassName` / `mapCoderMateTokensToLineTokens` 等新导出与类型，Core 经 `pnpm-workspace.yaml` overrides 解析到本地 tgz（`file+` 路径）。

### 16.6 JS vs WASM 实测耗时（本地 dev Chrome，仅展示实测值，测试不断言脆弱毫秒阈值）

| 场景（`http://localhost:5173/code-viewer-preview/`） | 本地 JS（全新分词器实例逐行） | coder-mate WASM（整文档） |
|---|---|---|
| `buggy-auth.js` 52 行（首次加载文档） | 0.3 ms | 17.3 ms（含首次 Go 运行时 / regexp 预热与 JSON 转换） |
| 编辑为 5 行含多行注释文档后 | 0.0 ms | 0.3 ms |
| 全新页面导航复测 52 行 | 0.2 ms | 17.1 ms |
| WASM 初始化（fetch `wasm_exec.js` + fetch `.wasm` + instantiate + Go 启动） | — | 65.9 ms（首次）/ 67.9 ms（重新导航复测） |

结论如实记录：小文档首次调用时 Go WASM 受运行时预热、主题样式与 JSON 转换开销影响，耗时高于本地 JS；同一页面后续文档（5 行）WASM 0.3 ms 与本地 JS 0.0 ms 接近。Playground 状态栏只显示实测毫秒值，不伪造对比数据；性能不设毫秒断言。

### 16.7 真实浏览器验收证据（Chrome DevTools MCP，dev `http://localhost:5173/code-viewer-preview/`）

- **WASM 正常生效**：URL `?view=playground&preset=js-buggy-auth&lang=javascript&theme=vscode&...&engine=wasm`；`[data-testid="engine-status"]` 文本 `coder-mate WASM 生效 ... 本地 JS 分词：0.3 ms ... WASM 初始化：65.9 ms ... WASM 分词：17.3 ms`，`data-engine-mode="wasm"`、`data-engine-phase="wasm"`；`.view-line .token.keyword` 文本 `const`、class `token keyword`、`data-scope="keyword.declaration.js"`、计算色 `rgb(0, 0, 255)`，共 55 个 `.view-line` DOM 行。
- **主题切换零重分词**：控制栏主题 `VS Code` → `VS Code Dark` 后 `.code-viewer[data-theme="vscode-dark"]`，keyword 计算色变为 `rgb(86, 156, 214)`，`data-scope` 保留，状态栏 `WASM 初始化：65.9 ms` / `WASM 分词：17.3 ms` 完全不变（未重新加载或重分词）。
- **跨行注释状态**：编辑器替换为 `const a = 1;\n/* comment line 1\n   comment line 2\n*/\nconst b = 2;` 后 5 行 `.view-line` top 依次为 541/562/583/604/625（21px 步进无重叠）；第 2/3/4 行所有 span 均为 `token comment` 且 `data-scope="comment.block.js"`（中间行 `   comment line 2` 保持注释高亮），WASM 分词更新为 0.3 ms。
- **失败自动降级（不触发网络 404）**：临时把 `public/wasm/wasm_exec.js` 替换为 49 B 无操作脚本（HTTP 200），全新导航 `engine=wasm` 后 `data-engine-mode="wasm"`、`data-engine-phase="local-js"`，状态文本 `已降级本地 JS：coder-mate WASM 加载失败：wasm_exec.js 未注册全局 Go 构造函数（请确认 wasmExecUrl 与 .wasm 工具链版本匹配）`，`WASM 初始化：9.6 ms`，本地 JS 高亮仍有 `token keyword`（无 `data-scope` 属性），`list_console_messages(types=['error'])` 为空；恢复 `wasm_exec.js` 后重新完整导航 `engine=wasm` 复测回到 `phase=wasm`（init 67.9 ms / wasm 17.1 ms / JS 0.2 ms），console error 0。
- **桌面与移动布局**：桌面 `document.documentElement.scrollWidth=1425 <= window.innerWidth=1440`；`emulate 375x812x2,mobile,touch` 下 `scrollWidth=375=innerWidth`，状态栏仍可见（`phase=wasm`）；所有 `input/select/textarea/button` 均有 `<label>` / `aria-label` / 按钮文本（未标注控件数 0），引擎选择控件 `aria-label="选择高亮引擎"`。
- 本地 dev 服务（端口 5173）已保留给用户预览；临时测试文件与 `/tmp` 冒烟目录已清理。

### 16.8 §3.5 / §5.3 对应状态与限制说明

- §3.5 高亮引擎升级：已完成——新增 `createWasmSyntaxHighlightPlugin({ wasmUrl, wasmExecUrl, loadWasmExec, fetchImpl, loader, fallbackTokenize, maxCacheSize, timeoutMs, onStatusChange })`；Core `Token[]` 映射协同（Scope → `.token.*` + `data-scope`，不做 HTML 解析）；coder-mate token 导出（未走 npm v1.1 包，直接从本地 `coder-mate-core` 编译 `.wasm`）；异步加载、`wasmUrl` / `wasmExecUrl` 配置、超时/error/异常降级本地 JS、文档级 LRU 缓存（`maxCacheSize` 默认 8）；Playground 引擎切换与 JS/WASM 耗时对比、状态展示、17 语言 vs 本地 7 语言提示、文档/API/skills 同步与两仓库 README 互链。
- §5.3 WASM 验收项：已完成——加载成功时高亮依据 coder-mate scope 映射到与本地一致的内置类名（跨行注释正确）；加载失败自动降级并在 UI 明确展示原因且高亮仍正常；展示引擎耗时对比；无 console error。
- 限制与未改项（本节为 16.8 当时记录；后续变更见 §16.9～§16.13，当前最终状态如下）：
  - 未发布 npm、未 bump 版本（三包仍锁步 `1.0.0`）；V1-P3 及后续提交已 push 到 `main`，未动 `v1.0.0` tag；当前 `main` 领先 tag，如需纳入正式版本待用户确认新版本与新 tag。
  - `.wasm` 与 `wasm_exec.js` 不入库，本地需 Go 工具链执行 `pnpm sync:wasm` 生成；离线/无 WASM 环境自动降级本地 JS。
  - Pages 工作流已在 §16.10 按用户确认增加 checkout `belos-street/coder-mate-core` 固定提交 + `actions/setup-go`（Go 1.26.1）+ `pnpm sync:wasm --core ./coder-mate-core`，线上已部署真实 WASM 并通过实测；`ci.yml` 仍不依赖 Go / WASM，无产物时自动降级本地 JS。
  - Playground 语言下拉与预设已在 §16.11 扩展为 coder-mate 全部 17 种语言（7 本地 + 10 WASM 扩展，含真实样例），本地 JS 选扩展语种会提示回退 `generic`；主题已在 §16.13 扩展为 18 套（8 套通用 + 10 套 coder-mate 配套主题），WASM 与本地 JS 共用 CSS 变量且切主题不重分词。
  - `go test` 的 WASM runner 在超大环境变量 shell 中需 `env -i HOME="$HOME" PATH="$PATH"` 精简环境后执行，已写入 coder-mate-core 中英文 README。

### 16.9 后续调整：Playground 默认引擎改为 coder-mate WASM（2026-12-23）

按用户确认「项目默认用 wasm，加载失败再用 js 方案；文档/playground 也同步变更」完成调整（本地 commit，未 push，`v1.0.0` tag 未动）：

- `b00fb62` `feat(demo): 默认启用 coder-mate WASM 引擎并在失败时回退本地 JS`
  - `DEFAULT_SITE_URL_STATE.engine` 由 `'local'` 改为 `'wasm'`；`parseSiteQuery` 仅 `engine=local` 时选本地，缺省/未知值回退默认 `wasm`；`ControlBar` 默认 engine 与 `resetWorkbench` 重置值同步为 `wasm`。
  - Playground 状态栏提示、Docs/API 页、场景 `usageSnippet` 与中英文 i18n 文案同步说明「默认 coder-mate WASM，缺失/加载失败自动降级本地 JS」。
  - `registry.spec.ts` 更新默认 engine 断言并补充 `?engine=local|wasm` 解析用例。
- `a5f3a73` `docs: 同步 Playground 默认 WASM 引擎与降级说明`（根中英文 README、`AGENTS.md`、plugin-authoring / architecture skill；明确 Pages 线上无 WASM 文件时默认引擎会自动降级本地 JS 并展示原因）。
- 验证：`verify-gate.mjs --site` 退出码 0（23 测试文件 / 185 用例通过，Core 覆盖率不变：97.53% / 91.88% / 98.71% / 98.87%）；真实浏览器不带 `engine` 参数全新打开 dev 页面，控制栏引擎默认显示 `coder-mate WASM`，状态栏 `mode=wasm` / `phase=wasm`（WASM 初始化 64.5 ms / WASM 分词 16.4 ms / 本地 JS 分词 0.1 ms），`.token.keyword` 带 `data-scope`，console error 0。

### 16.10 线上 Pages 启用 WASM 构建与远端实测（2026-12-24）

用户确认选择「修改 pages.yml 线上构建 WASM（推荐）」，让线上 Pages 也能验证真实 WASM 加载：

- `code-viewer-preview` 本地提交 `8337e81` `ci(pages): 线上构建时编译并部署 coder-mate WASM`（已 push 到 `origin/main`，`a5f3a73..8337e81`）：
  - `.github/workflows/pages.yml` 在 `pnpm build` 前新增 `actions/checkout@v6` 拉取 `belos-street/coder-mate-core` 固定提交 `a816ad11fce7d006ab1776852e8f0002f82a5d83` 到 `coder-mate-core`，`actions/setup-go@v6` 固定 Go `1.26.1`（与 `wasm_exec.js` 匹配），安装依赖后执行 `pnpm sync:wasm --core ./coder-mate-core`，使 `dist/wasm/` 随 Pages artifact 一起部署；`ci.yml` 保持不依赖 Go / WASM。
  - 同步更新根中英文 README、`AGENTS.md` 与 skills 中 Pages 构建 WASM 的说明。
- `coder-mate-core` 将本地 `a816ad1` 推送到 `origin/main`（`3570791..a816ad1`），保证 Pages 固定 SHA 可 checkout 到含 `codeToTokens` 的版本；未动 `v1.0.0` tag。
- 远端工作流实测：CI run `51378738811` `success`；Pages run `51378738506` `success`（build job 45s：Checkout coder-mate-core → Setup Go → Install → Sync coder-mate WASM assets → Build site → Upload artifact；deploy job 9s）。
- 线上浏览器实测（Chrome DevTools MCP，`https://belos-street.github.io/code-viewer-preview/` 不带 `engine` 参数）：引擎下拉默认 `coder-mate WASM`，状态栏 `mode=wasm` / `phase=wasm`，`performance` 资源列表包含 `.../wasm/wasm_exec.js` 与 `.../wasm/coder-mate.wasm`，`WASM 初始化：1492.8 ms`（含 3.8 MB `.wasm` 网络加载）、`WASM 分词：16.9 ms`、`本地 JS 分词：0.0 ms`，`.token.keyword` 带 `data-scope="keyword.declaration.js"`，`list_console_messages(types=['error'])` 为空。
- 说明：`upgrade_plan.md` 本文件的改动仍留在工作区未提交；本地 `public/wasm/` 仍为 gitignore 不入库，线上产物由 Pages 工作流构建生成。

### 16.11 Playground 语言与示例扩展至 coder-mate 全部 17 种语言（2026-12-24）

用户反馈「CodeMate 引擎支持很多种语言，而 Playground 演示示例只有几种」后补齐：

- `817b45f` `feat(demo): Playground 语言与预设覆盖 coder-mate 全部 17 种语言`（已 push `origin/main`）：
  - `src/scenarios/registry.ts` 拆分 `LOCAL_LANGUAGES`（7 种本地 JS）与 `WASM_ONLY_LANGUAGES`（10 种 coder-mate 扩展：bash / csharp / css / html / json / markdown / php / rust / sql / yaml），`LANGUAGES` 合并为 17 种并用于 URL `lang` 校验（现在 `?lang=rust` 等可正确恢复）。
  - ControlBar 语言下拉用两个 `optgroup` 区分「本地 JS + WASM」与「coder-mate WASM 扩展」；Playground 在 `engine=local` 且选中 WASM 扩展语种时显示黄色提示「当前语言不在本地 JS 内置分词器中（已回退 generic）；切换到 coder-mate WASM 可使用完整高亮」。
  - 新增 10 个真实源码样例（`src/samples/{bash,csharp,css,html,json,markdown,php,rust,sql,yaml}/...`，每个 30–45 行）与对应预设（预设下拉共 17 语言 18 项），`presets.ts` raw glob 与 `inferLanguageFromFileName` 扩展至 17 种扩展名；`vitest.config.ts` 开启 `test.css: true` 使 `?raw` 导入 `.css` 样例在 Vitest 中不返回空字符串（实测基础构建 raw 正常，Vitest 默认 css:false 会把它 stub 成空串）；更新 `registry.spec.ts` 为 17 种语言断言并补 `?lang=rust&engine=local` 解析用例；Docs/API 页与 `basics` 场景说明同步。
- `d7237d6` `docs: 同步 Playground 17 种语言支持说明`（根中英文 README、`AGENTS.md`、plugin-authoring skill；明确 17 种语言列表、本地 7 种与扩展 10 种差异及本地回退提示）。
- 验证：`verify-gate.mjs --site` 退出码 0（23 测试文件 / 185 用例通过，Core 覆盖率不变 97.53% / 91.88% / 98.71% / 98.87%）；构建产物 `dist/assets/index-*.js` 包含 CSS 样例原文，`dist/wasm/{coder-mate.wasm,wasm_exec.js}` 正常；dev 浏览器验证 `?preset=rust-queue&lang=rust` 下语言下拉 17 项 / 预设 19 项（含占位）、WASM `phase=wasm`、Rust token 带 `data-scope="keyword.declaration.rust"` 等 scope；`?preset=css-theme&lang=css&engine=local` 下 CSS 样例 30 行正常显示并出现本地回退 generic 黄色提示，桌面 `scrollWidth=1425<=1440`、375px `375<=375` 无横向溢出、console error 0。
- 远端 CI run `51380526817` success、Pages run `51380526876` success；线上 `https://belos-street.github.io/code-viewer-preview/?preset=rust-queue&lang=rust` 实测语言下拉 17 项（两个 optgroup）、预设下拉 19 项、`phase=wasm`（初始化 76.1 ms / 分词 33.3 ms）、`use std::collections::VecDeque;` 高亮为 `keyword.declaration.rust` / `entity.name.namespace.rust` / `comment.line.double-slash.rust`，console error 0。

### 16.12 修复切换语言下拉后编辑器仍显示旧预设语言（2026-12-24）

用户反馈「语言下拉切换为其他语言后代码编辑器仍显示 Rust」：根因是 Playground 的 `onLanguageUpdate` 只更新了 `language` 高亮语言并同步 URL `lang`，没有切换对应语言预设/源码/文件名，导致 `preset=rust-queue`、编辑器 `queue.rs` 与 Rust 源码残留，而 ControlBar 语言与预览高亮已变成新语言。

- 提交 `0f06442` `fix(demo): 修复切换语言后编辑器仍显示旧预设语言`（已 push 到 `origin/main`，`d7237d6..0f06442`）：
  - `presets.ts` / `registry.ts` 新增 `getPresetByLanguage(language)`（按语言取默认演示预设，跳过 `js-buggy-auth`），`basics-scenario-card.vue` 复用该函数。
  - Playground `onLanguageUpdate`：当前处于「未修改预设状态」（非压测且 `source === currentPreset.source`）时，切换语言会调用 `applyPreset(getPresetByLanguage(nextLang).id)`，同步切换源码、文件名、预设下拉与 URL `preset/lang`；用户手动编辑或上传自定义代码后切换语言仅改变高亮语言并保留内容。`applyPreset` 在无匹配场景模板时清空 `selectedTemplateId`，避免模板下拉残留旧场景。
  - `code-editor-pane.vue` 编辑器工具栏新增当前语言标签（`data-testid="editor-language"`），自定义代码切换语言时也能明确看到当前高亮语言。
  - `registry.spec.ts` 补充 `getPresetByLanguage` 断言；README / README.en / Docs 页同步行为说明。
- 自测与远端验证：
  - dev 浏览器按用户路径真实交互：从 `?preset=rust-queue&lang=rust` 通过语言下拉选择 `python` 后，URL 变为 `preset=py-queue&lang=python`，预设下拉 `py-queue`、语言下拉 `python`、编辑器文件名 `queue.py`、语言标签 `python`、首行变为 Python 样例 `# Priority task queue with bounded concurrency using asyncio primitives.`，预览首 token `token comment` / `comment.line.number-sign.python`、`phase=wasm`，console error 0。
  - `verify-gate.mjs --site` 退出码 0（23 测试文件 / 185 用例通过，Core 覆盖率不变 97.53% / 91.88% / 98.71% / 98.87%）。
  - 远端 CI run `51381810108` success、Pages run `51381810140` success；线上 `https://belos-street.github.io/code-viewer-preview/?preset=rust-queue&lang=rust` 切到 `python` 后同样得到 `preset=py-queue`、`queue.py`、语言标签 `python`、Python 首行样例，console error 0。

### 16.13 主题同步 coder-mate 10 套主题（2026-12-24）

用户反馈「主题也没有同步，coder-mate 主题也有很多」：将 coder-mate-core 的 10 套主题调色板以 `cm-` 前缀加入 code-viewer 内置 CSS 主题与 `CodeViewerTheme` 枚举，Playground 主题下拉分组列出 8 套通用主题 + 10 套 coder-mate 配套主题：

- `d52bf7d` `feat(core): 内置 10 套 coder-mate 配套主题调色板`（已 push `origin/main`）：
  - `packages/core/src/types.ts` 的 `CodeViewerTheme` 新增 10 个枚举成员：`CoderMateDarkPlus`（`cm-dark-plus`）、`CoderMateGithubLight`（`cm-github-light`）、`CoderMateDracula`（`cm-dracula`）、`CoderMateOneDarkPro`（`cm-one-dark-pro`）、`CoderMateNord`（`cm-nord`）、`CoderMateMonokai`（`cm-monokai`）、`CoderMateMaterialOcean`（`cm-material-ocean`）、`CoderMateTokyoNight`（`cm-tokyo-night`）、`CoderMateSolarizedDark`（`cm-solarized-dark`）、`CoderMateSolarizedLight`（`cm-solarized-light`）；保留原有 8 套通用主题与既有 `dracula` 等 ID 不破坏兼容，使用 `cm-` 前缀避免冲突。
  - `packages/core/src/styles/var.css` 增加 10 套外壳变量（背景/边框/文字/滚动条，取自 coder-mate presets 的 Background/DefaultStyle/Foreground/Border）；`syntax-highlight.css` 增加 10 套 `.token` 变量块（Comment/Keyword/TypeName/Callable/Warning/Number/Variable/String 等字段映射到 `.token.*` 的 17 个颜色变量），WASM 与本地 JS 共用同一套 scope→class 映射，切换主题不重新分词。
- `025613b` `feat(demo): 主题下拉同步 coder-mate 10 套主题并分组展示`（已 push `origin/main`）：
  - `registry.ts` 的 `THEMES` 扩为 18 套并加 `group: 'builtin' | 'coder-mate'`；`THEME_DARK_COUNTERPART` / `THEME_LIGHT_COUNTERPART` 补齐 10 套映射（`cm-github-light ↔ cm-dark-plus`、`cm-solarized-light ↔ cm-solarized-dark`，其余暗色主题切换站点明暗保持自身）；`parseSiteQuery` 通过 `Object.values(CodeViewerTheme)` 自动接受 `cm-*` URL theme；ControlBar 主题下拉新增「coder-mate 主题」分组；`defect-box.vue` 暗色样式选择器扩展到 `:is(..., cm-* 暗色主题)`。
  - `registry.spec.ts` 新增主题注册表用例（18 套、暗色映射、`?theme=cm-monokai` 解析）；`docs-view.vue` 主题列表与标题、`api-view.vue` 枚举表、`basics` 场景说明、README / README.en / core README 与 skills 同步更新为 18 套（8 通用 + 10 coder-mate 配套），coverage 基线更新为 97.56% / 98.88% / 91.88% / 98.71%。
- 自测与验证：
  - dev 浏览器真实交互：`?preset=rust-queue&lang=rust` 下将主题下拉从 `VS Code Dark` 切到 `Monokai (coder-mate)`：URL 变为 `theme=cm-monokai`，`data-theme=cm-monokai`，背景 `rgb(39, 40, 34)`（#272822）、文字 `rgb(248, 248, 242)`、keyword `rgb(249, 38, 114)`（#F92672）、comment `rgb(117, 113, 94)`（#75715E），与 coder-mate Monokai 调色板一致；再切到 `Solarized Light (coder-mate)`：背景 `rgb(253, 246, 227)`（#FDF6E3）、keyword `rgb(38, 139, 210)`（#268BD2）；两次切换状态栏 `WASM 初始化：66.0 ms` / `WASM 分词：32.8 ms` 完全不变（主题切换零重分词）；主题下拉 18 项、3 个 optgroup、375px 无横向溢出、console error 0。
  - `verify-gate.mjs --site` 退出码 0（23 测试文件 / 186 用例通过，Core 覆盖率 97.56% / 91.88% / 98.71% / 98.88%）。
  - 远端 CI run `51383774286` success、Pages run `51383774336` success；线上 `https://belos-street.github.io/code-viewer-preview/?preset=rust-queue&lang=rust&theme=cm-monokai` 实测 `data-theme=cm-monokai`、背景 `rgb(39, 40, 34)`、keyword `rgb(249, 38, 114)`、主题下拉 18 项（3 组）、`phase=wasm`、console error 0。

### 16.14 可选收尾：GitHub About、README 截图与计划状态同步（2026-12-24）

按用户指令「计划中提到但非阻塞的可选收尾按建议自行实现」完成以下收尾：

- **GitHub About 更新**：`gh repo edit belos-street/code-viewer-preview` 更新 description 为「Framework-agnostic code viewer: TypeScript Core + Vue 3 / React adapters. Virtual scrolling, plugin system, 17-language highlighting (local JS + coder-mate WASM), 18 themes, search & column highlights.」，topics 新增 `react`、`wasm`、`webassembly`（共 15 个），homepage 保持线上 Pages 地址；`coder-mate-core` About 保持原描述（已含 17 languages / 10 themes / WASM）。
- **README 截图**：用本机 headless Chrome 对线上 Playground（Rust 预设 + cm-monokai + WASM 引擎）截取 1440×1070 页面图，保存为 `assets/playground.png`（211 KB），根 README.md / README.en.md 顶部加入截图展示。
- **计划过时章节同步**：§3.5 标注 V1-P3 已完成与实际 API/17 语言/18 主题；§3.6 更新项目定位、18 套主题、截图与 npm 未发布状态；§4 的 V1-P3 / V1-P4 / v1.1 React 行更新实际落地与完成状态；§5.1 / §5.3 的 8 套主题更新为 18 套、控制栏补 17 语言与默认 WASM；§15.6 的 v1.0.0 tag 行改为已完成（见 §15.7）；§16.8 限制说明更新为最终状态（已 push、Pages 构建 WASM、17 语言、18 主题）。
- **仍待用户确认/未做的事项**：
  - npm 发布：需用户提供 npm 登录（`npm whoami` 当前 `ENEEDAUTH`，本地 registry 为 npmmirror 需用官方 `https://registry.npmjs.org` 发布）、确认 `@belos-street` scope 归属与版本策略（当前三包 `1.0.0`，`main` 已领先 `v1.0.0` tag；或升 `1.1.0` 新建 tag / Release）、确认发布范围（三包或仅 Core+Vue）及 2FA/OTP 方式；准备就绪后按 Core → Vue → React 顺序发布。
  - `pull_request` 触发路径仍为配置就绪状态：按项目 AGENTS 不在仓库额外建分支/PR 测试，待后续首个真实 PR 自动验证（`ci.yml` 已含 `pull_request` 触发器）。
  - React 适配层独立 v1.1 演进属于后续版本立项，不在本轮收尾范围。

---

## 17. v1.1.0 版本升级、GitHub Release 与 npm 首发记录（2026-12-25）

用户确认：npm 已登录（`aa1213889`，`belos-street` org owner）；版本策略选「升 1.1.0 并 tag/Release 后发布」；发布范围选「三包全部发布」。

### 17.1 版本升级与发布准备

- 提交 `a219989` `chore(release): 三包锁步升级 1.1.0 并准备 npm 发布`（已 push `origin/main`）：
  - `packages/core/package.json`、`packages/vue/package.json`、`packages/react/package.json` 版本由 `1.0.0` 升到 `1.1.0`，并补充 `homepage` / `repository.directory` / `bugs` / `keywords` 元数据；每包新增 `LICENSE`（MIT）副本，`packages/vue/README.md` 与 `packages/react/README.md` 补齐包级 README（`packages/core/README.md` 更新版本与 npm 发布状态）。
  - 根 `README.md` / `README.en.md`、`AGENTS.md`、`packages/core/README.md`、Docs / API 场景片段、skills（release-gate / plan-workflow）同步 1.1.0 与 npm 已发布状态。
  - 本机 `pnpm install --frozen-lockfile` 通过（lockfile 未变），`verify-gate.mjs --site` 退出码 0（23 文件 / 186 用例，Core 覆盖率 97.56% 语句 / 98.88% 行 / 91.88% 分支 / 98.71% 函数）。
  - `pnpm pack` 三包 tarball 校验：`@belos-street/code-viewer-core-1.1.0.tgz`（57.8 kB / 213.1 kB unpacked / 42 files）、`@belos-street/code-viewer-1.1.0.tgz`（21 kB / 21 files）、`@belos-street/code-viewer-react-1.1.0.tgz`（22 kB / 21 files）；`workspace:*` 已重写为 `@belos-street/code-viewer-core: "1.1.0"`，均含 `LICENSE`、`README.md`、`dist/style.css`、`dist/plugin/style.css`。
- 远端 CI run `51729575017` success、Pages run `51729574955` success（均对应 `a219989`）。
- 发布前已核查 `gh repo view`：About 描述与 topics 已在 §16.14 更新；`v1.0.0` tag 未触碰。

### 17.2 tag 与 GitHub Release

- annotated tag `v1.1.0` 指向 `a219989`，已推送 `origin v1.1.0`（未使用 `--tags` 通配，`v1.0.0` 保持指向 `891c8f6`）。
- GitHub Release `v1.1.0` 已发布：<https://github.com/belos-street/code-viewer-preview/releases/tag/v1.1.0>，notes 包含 coder-mate WASM、17 语言、18 主题、默认 WASM/降级、Pages WASM 部署、兼容性与验证数据。

### 17.3 npm 首发记录

- 首次直接用网页登录态发布 Core 被 2FA 拦截（PUT 返回 403，提示需 OTP 或 bypass 2FA 的 granular token）。
- 用户在本地工作区 `.env` 提供 granular npm token（`.env` 已加入 `.gitignore`，不入库；token 未出现在提交或输出中），通过临时 `--userconfig` + `${ENV}` 展开方式注入，未写入仓库。
- 按依赖顺序发布三包（`--registry=https://registry.npmjs.org --access public`）：
  - `@belos-street/code-viewer-core@1.1.0` → PUT 202 Accepted（npm 异步处理，约 5 分钟后 registry 可查）
  - `@belos-street/code-viewer@1.1.0` → PUT 202 Accepted
  - `@belos-street/code-viewer-react@1.1.0` → PUT 202 Accepted
- 官方 registry 核验（`npm view ...@1.1.0 --registry=https://registry.npmjs.org`）：
  - 三包 `version = 1.1.0`、`dist-tags.latest = 1.1.0`（registry 同时含 npm 异步发布产生的 `0.0.0-stage` 占位版本，`latest` 正确指向 `1.1.0`）。
  - Core `dependencies.mitt = ^3.0.1`；Vue `dependencies.@belos-street/code-viewer-core = 1.1.0`、`peerDependencies.vue = ^3.5.0`；React 核心依赖同上、`peerDependencies.react / react-dom = ^18.0.0 || ^19.0.0`；三包 `license = MIT`、`repository.directory` 与 `homepage` 正确。
- 全新临时工程 `npm install --registry=https://registry.npmjs.org @belos-street/code-viewer@1.1.0 @belos-street/code-viewer-react@1.1.0 react@19 react-dom@19 vue@3.5` 成功（added 30 packages in 14s），`@belos-street/code-viewer` / `@belos-street/code-viewer-react` 均为 `1.1.0`，依赖解析到的 `@belos-street/code-viewer-core` 版本为 `1.1.0`（来自官方 npm，无本地 override）。
- 临时文件 `/tmp/cv-release-110`、`/tmp/npmrc-cv-publish`、发布说明临时文件与冒烟目录均已清理；`.gitignore` 新增 `.env` 忽略规则并随收尾提交入库。
