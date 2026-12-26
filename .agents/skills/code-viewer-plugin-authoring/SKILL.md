---
name: code-viewer-plugin-authoring
description: 指导自定义插件编写、container 合并规则、缓存失效、高亮引擎注入与 WASM 接入。在新增或修改插件、语法高亮、列高亮、行内盒子、缺陷标注或 SAST 与 SCA 插件时使用。不用于修改 Core 包结构。
---

# Code Viewer 插件编写与引擎接入

编写或评审插件时严格遵守 Core 纯数据契约。插件必须做到「Vue 能用、未来 React 也能直接复用同一个插件对象」。

## 插件基本契约

- 实现 `Plugin`：`name`（全局唯一，同一 `name` 在 PluginManager 内互斥）、`install(context)`、`uninstall(context)`、`processedLines(context)`。支持 `async` 生命周期与异步 `processedLines`。
- `context.visibleLines` 与 `context.codeLines` 是 `readonly CodeLine[]` **纯数组快照**，直接 `for (const line of context.visibleLines)`，禁止 `.value`、禁止改 `line.content` / `line.index`。
- `visibleLines` 只包含「本次未命中行缓存的可见行」，不是全量可见行：插件必须是**按行独立产出**的（同一份行输入 + language/meta 应给出确定输出）；需要全量上下文计算（如跨行配对、文档 AST）的插件应同时参考 `context.codeLines` 并返回目标行 id 的结果。
- 返回 `ProcessedResult = Record<lineId, ProcessedItem[]>`；省略 `pluginName` 时 Core 会兜底填插件 `name`。

## 三种 container 合并规则与常见坑

Core `LineProcessor` 按 `plugins` 数组顺序把每个插件的 `ProcessedItem[]` 合并进该行 `LineViewModel`：

| container | 规则 | 常见坑 |
|---|---|---|
| `view-line-content` | 仅合并 `style`（浅合并） | 在这里返回 `content` 无效 |
| `line-number` | `content !== undefined` 时更新 `lineNumber`（Token[] 拼成纯文本） | 不要传 `lineNumber` 行号期望整数，字段是 `string` |
| `line-content` | `content !== undefined` 时覆盖行内容；`columnHighlights` 非空时覆盖 `columnHighlights` | 后执行的插件若传了 `content` 会盖掉前面 `SyntaxHighlightPlugin` 的 `Token[]`；只想叠加列高亮时**不要传 `content`** |

Token 渲染约定（`packages/vue/src/render-line.ts` 与 React `render-line.tsx` 共用 Core `splitLineContent`）：
- `token.text` 按文本插值输出（天然防 XSS，禁止自行拼 HTML 字符串）。
- `token.className` 直接透传到 `class`（内置类名带前缀形如 `'token keyword'`，对应 CSS `.token.keyword`）。
- `token.style` 透传到 span `style`；`token.data` 的每个 key 转 kebab-case 后映射为 `data-<key>` DOM 属性（例如 `data: { findingId: 'F1' }` → `data-finding-id="F1"`）。
- `columnHighlights` 按 UTF-16 列区间切分文本流，命中片段渲染为带 `column-highlight` 类的内联 span（保留原 token class/style/data，重叠区间按数组顺序合并样式）；不再使用绝对定位 `ch` 覆盖层，因此中文 / Tab / emoji 对齐且 `.column-highlight` 保持 `pointer-events: none`。

## 缓存失效与异步正确性

- `LineProcessor` 行视图模型缓存为 LRU（默认 4096 行，可由 `LineProcessorOptions.maxCacheSize` / `createCodeViewerEngine({ maxCacheSize })` / 组件 `maxCacheSize` prop 调整），命中 `getViewModel` 会刷新最近使用顺序；当前可见行始终保留（即使单批可见行数超过容量），超出容量的非可见行按最久未用淘汰；滚回被淘汰的行会重新执行可见行插件，上游分词器缓存仍可命中。
- 全量失效触发：`setCode`、`setLanguage`、`setPlugins`（实际增删/替换或顺序变化时）、`refresh()`、外部 `pluginManager.registerPlugin/uninstallPlugin`。
- 按行失效：`updateLinesMeta(list)` 按 `id` 在当前 `codeLines` 中动态定位行，浅合并 `meta`，只删目标行缓存并递增处理代次使在途旧批次失效；其他行 `LineViewModel` 引用不变。
- 不失效行缓存：`setTheme`（靠 CSS 变量换色）、`setSize`（只改行高字号，行内容无需重分词）。因此插件若把 `theme` 烧进行内容颜色（例如写死 `Token.style.color`），主题切换不会自动重算——优先用 `className` + CSS 变量，非用内联色不可时明确知晓此约束。
- 插件自身若维护额外闭包缓存（自定义高亮引擎缓存等），需在 `uninstall` 中清理，且其 key 要包含影响输出的所有变量（语言、上下文/文档版本号）。
- 不要在插件 `processedLines` 里注册持久 DOM 监听而不在 `uninstall` 清理；插件需要的动态交互优先走组件 `code-click` 事件或 `boxContent` 内组件自身事件。

## 行下方盒子（优先声明式 boxData + 插槽 / renderBox，兼容 boxContent）

- **首选声明式（推荐缺陷标注 / SAST 卡片使用）**：`meta.boxData` 放**纯数据**（如 `ResolvedDefect[]`，不要放 VNode），`meta.boxHeight: 'auto'`（有 `boxData` 不写数字高度时默认就是自动）。Vue 用户在模板写 `<template #line-box="{ meta }">`、React 用户传 `renderBox={({ meta }) => ...}`，完全不写 `h()` / `createElement`，也不用算像素高度。参考 `src/scenarios/items/defects.ts` 的 `buildDefectCode`（已无任何 Vue / `h()` import，只产纯 meta）与 `defect-usage-guide.vue` 三段示例。
- **自动高度原理**：适配层通过 `ResizeObserver` 测量 `.line-box` 自然高度并调 `engine.setMeasuredBoxHeight`（0.5px 死区去抖），Core 前缀和自动更新后续行 `top`；首帧未测前用 `meta.boxEstimatedHeight`（默认 `defaultHeight × 3`）估算。声明式卡片根元素样式用 `height: auto`（不要写死 `height: 100%`），条目用 `min-height` 而非死 `height`（参考 `src/components/defect-box.vue`），让内容换行或增减时真实撑开并被正确测到。
- **显式优先级**：显式固定数字 `meta.boxHeight`（非负有限数）最高，优先于一切测量值；`meta.boxContent`（Vue VNode / React ReactNode）存在时优先于插槽 / `renderBox` 渲染。
- **兼容命令式 `meta.boxContent`**：仍可用于压测等直接给节点的场景（如 `src/scenarios/items/large-file.ts` 的 `withLargeCodeBoxes`）。纯函数 fixtures（`src/fixtures/*`）永远不 import Vue 或 `.vue` 组件；`meta.boxHeight` 为数字时行总高 = `defaultHeight + boxHeight`，`boxHeightMultiplier` 向后兼容。

## 自定义分词与高亮引擎（含 WASM 接入）

三种方式按场景选：

1. **同步分词并想复用内置高亮插件与全局缓存**：调用 `registerTokenizer(language, factory)`（从 `/tokenizer` 导入）注册 `TokenizerFactory`，组件 `language` 传该语言字符串即可。重复注册会清实例与行缓存；语言未注册才回退 `generic`。
2. **异步或外部引擎（逐行 tokenize）**：用 `createSyntaxHighlightPlugin({ tokenize, cacheKey, maxCacheSize })` 创建插件并**替换** `:plugins` 中的 `SyntaxHighlightPlugin`（两者 name 都是 `'syntax-highlight'`，同名互斥，不要同时放）。
   - `tokenize(content, language)` 返回 `Token[]` 或 `Promise<Token[]>`；把 WASM 初始化做成模块级单例 Promise 在 `tokenize` 内 `await`，避免每行重复加载 wasm。
   - 未自定义 `tokenize` 时插件直接走 `tokenizeLine` 同步快路径；注入自定义 `tokenize` 时插件内部用闭包 `Map` 做 FIFO 缓存（默认 2000），所以实例缓存要按插件实例隔离。
   - 依赖跨行状态的引擎：在 `cacheKey(content, language)` 中拼入文档版本号（代码变更递增版本号），避免同文本行在新上下文里命中旧 token。
   - `Token.className` 映射到现有类名（`token keyword`、`token string`、`token comment`、`token number`、`token function`、`token class-name`、`token identifier` 等）即可自动适配 18 套主题（8 套通用 + 10 套 coder-mate 配套主题）。记得处理 `line.meta?.disableSyntaxHighlight`（若自行写插件而非用工厂，工厂已内置处理）。
3. **coder-mate-core WASM（跨行 FSM 状态，内置适配）**：直接用 `/plugins` 导出的 `createWasmSyntaxHighlightPlugin({ wasmUrl, wasmExecUrl, loader?, fallbackTokenize?, maxCacheSize?, maxChunkCacheSize?, chunkSize?, timeoutMs?, onStatusChange? })`，同样替换 `SyntaxHighlightPlugin`。
   - coder-mate WASM 契约：`coderMate.codeToTokens(code, lang)` 返回 `{ tokens: rows }`（按行分组的 `{ text, scope, line, col }`，行尾保留独立 `\n` / `\r\n` token，`col` 为 UTF-8 字节偏移）或 `{ error }`；分块接口 `coderMate.codeToTokensChunk(code, lang, { state?, startLine? })` 额外返回结束状态字符串 `state`（`cmd/wasm` 负责状态栈编解码）。WASM 入口在 `coder-mate-core/cmd/wasm`。
   - 该引擎有跨行状态，工厂优先用 `codeToTokensChunk` 分块按需分词：按可见行所在分块懒加载（`chunkSize` 默认 100 行），块间传递结束状态保证多行注释 / 跨行字符串正确；分块行数据按 `maxChunkCacheSize`（默认 16）LRU，状态链独立保留；远距离跳转到未分词分块时先按初始状态乐观渲染，前驱状态确认后自动升级或失效重算。仅提供 `codeToTokens` 的旧版/自定义引擎退回整文档拼接分词 + 按行切片 + 文档级 LRU（`maxCacheSize` 默认 8 个文档）。**不能**再用逐行 `createSyntaxHighlightPlugin` 包裹。全文拼接与 docKey 按 `codeLines` 数组引用 + 语言单槽缓存，滚动触发的新可见行批次不会重复 join/hash；engine 契约是 `setCode` 替换 `codeLines` 数组引用、`updateLinesMeta` 只改 `meta` 不改 `content`。
   - `mapCoderMateTokensToLineTokens` 会剔除行尾换行 token 并校验拼接结果与 `line.content` 完全一致，不一致时回退整行纯文本 token（防止列高亮 / 点击列错位）；`mapCoderMateScopeToClassName` 映射到内置 `.token.*` 类名并附 `data-scope`，切主题不重新分词。
   - 失败降级：加载失败 / 超时 / `{ error }` / 异常 / 未返回合法 `tokens` 或 `state` 自动降级本地 `tokenizeLine`，`onStatusChange` 上报 `loading | wasm | local-js` 及 `reason` / `initDurationMs` / `tokenizeDurationMs`（分块模式下为最近一块耗时）；不要把降级当异常抛给控制台。分块 0 的语言级错误按语言记忆，其余分块错误仅本次渲染降级。超大文档不再按长度降级：10k / 50k 压测仍使用真实 WASM 分块按需分词。
   - 本地验证先 `pnpm sync:wasm` 从同级 `../coder-mate-core` 生成被 gitignore 的 `public/wasm/coder-mate.wasm` 与匹配 `wasm_exec.js`（Go 1.24+ 在 `$(go env GOROOT)/lib/wasm/wasm_exec.js`）；`.wasm` 不入库，CI 不跑该脚本，`pages.yml` 会在构建前 checkout `belos-street/coder-mate-core`（固定提交）+ `actions/setup-go`（Go 1.26.1）+ `pnpm sync:wasm --core ./coder-mate-core` 随 `dist/wasm/` 部署；单测用 `loader` mock 覆盖路径。
   - Playground 默认引擎即 coder-mate WASM（可切本地 JS 对比耗时），语言下拉与预设覆盖 coder-mate 全部 17 种语言（7 本地 + 10 WASM 扩展），本地 JS 选中扩展语种时展示回退 generic 提示；WASM 缺失或加载失败自动降级本地 JS 并在状态栏展示原因；URL query `engine=local|wasm` 控制默认选择。

## 面向 SAST / SCA 的典型插件组合模式

写安全类展示插件时优先组合以下三件套，尽量不覆盖 `content`：
- 证据定位：`line-content` 的 `columnHighlights`（source/sink/CVE 区间分色）+ 可选 `view-line-content` 的 `bgColor`（严重度行底色）。
- 详情与动作：优先用声明式 `meta.boxData` 携带 finding 列表/详情纯数据 + 消费方 `#line-box` / `renderBox` 声明式卡片（规则/CWE/CVSS/CVE 修复版本/修复建议 + 操作按钮），`boxHeight: 'auto'` 自动测高；卡片按钮直接调工厂闭包传入的业务回调（如 `onApplyFix(findingId)`）。
- 行内文本徽标：用独立 `line-content` 的 `Token[]`（注意这会替换整行内容，若保留高亮则拆 `Token[]` 时保留原 token 或改用 `boxContent`/CSS 角标）；标记文本类点击用 `code-click` 的 `matchedRange` + `meta` 回调，不要绑 `.column-highlight`（其 `pointer-events: none`）。
