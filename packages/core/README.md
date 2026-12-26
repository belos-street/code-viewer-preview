# @belos-street/code-viewer-core

`code-viewer` 的框架无关核心包：纯 TypeScript 实现，零 `vue` / `react` / `pinia` 依赖，不直接操作 DOM，供 Vue、React 等薄适配层或自定义框架渲染器复用。

内置能力：

- Headless 引擎 `createCodeViewerEngine`（`subscribe` / `getVersion` 版本号订阅、受控代码与插件 diff、代次防竞态、`destroy`）。
- 行处理器 `LineProcessor` 与 `PluginManager`（行视图模型 LRU 缓存默认 4096 行并支持 `maxCacheSize` 调整，当前可见行始终保留、超出容量的非可见行按最久未用淘汰、统一失效、三容器合并规则、异步插件结果兜底）。
- 前缀和 + 二分虚拟滚动纯函数（`computeOffsets` / `getLineHeight` / `getVisibleRange` / `getScrollTopForLine` 等，支持可变像素高盒子与自动测高参数）。
- 列高亮文本流切分纯函数 `splitLineContent`（按 UTF-16 列区间切分 string / Token[]，保留 token 属性、合并重叠样式，适配层据此渲染内联 `.column-highlight` 片段）。
- 适配层共用变更检测纯函数 `getCodeLinesSnapshot` / `shallowEqualArray`。
- 代码搜索 `searchCodeLines`（关键字 / 正则 / 大小写 / 全词 / `maxResults` 限制结果行数，零宽正则与非法正则安全处理且不输出控制台）。
- 7 种内置语言分词器 + generic 回退、行级 Token 缓存、`registerTokenizer` 自定义语言注册。
- 4 个内置插件与语法高亮注入工厂 `createSyntaxHighlightPlugin`（支持同步或异步 WASM 分词函数）。
- coder-mate-core WASM 专用适配工厂 `createWasmSyntaxHighlightPlugin` 与 `loadCoderMateWasm`（优先 `codeToTokensChunk` 分块按需分词：默认每块 100 行、块间传递 FSM 状态保留跨行状态、行数据 LRU（`maxChunkCacheSize`）与独立状态链、远距离跳转乐观渲染并在前驱确认后自动校正；旧版引擎退回整文档分词 + 文档级 LRU；Scope 映射 `.token.*`；加载/超时/`{ error }` 自动降级本地 JS 并回调状态与耗时；纯标准全局 API，无 DOM 依赖）。
- 两份 CSS：外壳主题变量与布局（`style.css`）、Token 配色与行号/列高亮样式（`plugin/style.css`）。

## 子路径入口

| 子路径 | 内容 |
|---|---|
| `@belos-street/code-viewer-core` | 核心类型、`createCodeViewerEngine`、`LineProcessor`、`PluginManager`、虚拟滚动纯函数、`splitLineContent`、`getCodeLinesSnapshot` / `shallowEqualArray`、`searchCodeLines`、事件总线（不含内置插件与分词器，便于 tree-shake） |
| `@belos-street/code-viewer-core/plugins` | 4 个内置插件、`createSyntaxHighlightPlugin`、`createWasmSyntaxHighlightPlugin`、`loadCoderMateWasm`、`mapCoderMateScopeToClassName`、`mapCoderMateTokensToLineTokens` 与相关类型 |
| `@belos-street/code-viewer-core/tokenizer` | `tokenizeLine`、`registerTokenizer`、`clearTokenizeCache` 与各语言 `TokenizerFactory` |
| `@belos-street/code-viewer-core/plugin` | 向后兼容子路径：等价合并导出 `plugins` 与 `tokenizer` 的全部内容 |
| `@belos-street/code-viewer-core/style.css` | 外壳与 18 套主题（8 套通用 + 10 套 coder-mate 配套主题）CSS 变量（需显式 import） |
| `@belos-street/code-viewer-core/plugin/style.css` | Token、行号与列高亮 CSS（需显式 import） |

## 最小 Headless 用法

```ts
import { createCodeViewerEngine } from '@belos-street/code-viewer-core'
import { LineNumberPlugin, SyntaxHighlightPlugin } from '@belos-street/code-viewer-core/plugins'
import '@belos-street/code-viewer-core/style.css'
import '@belos-street/code-viewer-core/plugin/style.css'

const engine = createCodeViewerEngine({
  code: [{ id: 'l1', content: 'const answer = 42' }],
  language: 'javascript',
  // 可选：行视图模型 LRU 上限，默认 4096 行
  maxCacheSize: 4096
})

const unsubscribe = engine.subscribe(() => {
  const version = engine.getVersion()
  // 通知宿主框架重渲染，并从 engine.getLineViewModel(lineId) 读取纯数据 LineViewModel
  void version
})

await engine.setPlugins([LineNumberPlugin, SyntaxHighlightPlugin])
await engine.processVisibleLines(engine.getCodeLines())

// 卸载时：unsubscribe(); await engine.destroy()
```

## 宿主适配边界

- Core 只输出纯数据（`LineViewModel`、`string | Token[]`、`CodeClickPayload` 之外的行列与区间数据）；DOM 事件、`Range` 列计算、`ResizeObserver` 测高、模板插槽 / JSX 渲染均由各框架适配层实现。
- `meta.boxData` 声明式行盒子与 `boxHeight: 'auto'` 实测高度回写（`engine.setMeasuredBoxHeight`）可直接被任意框架适配层复用，详见仓库根目录 `README.md` 与 `README.en.md`。

## 发布状态

当前包版本 `1.2.0`（GitHub Release `v1.2.0`），与 `@belos-street/code-viewer`、`@belos-street/code-viewer-react` 锁步发布；npm 最新发布版本为 `1.1.0`。

## 许可证

[MIT](https://github.com/belos-street/code-viewer-preview/blob/main/LICENSE)
