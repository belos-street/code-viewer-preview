# code-viewer

[English README](./README.en.md) · [在线 Playground](https://belos-street.github.io/code-viewer-preview/)

![code-viewer Playground 工作台（Rust 高亮 + coder-mate Monokai 主题）](./assets/playground.png)

一个「框架无关 Core + 薄框架适配层」的代码查看器，提供三个 npm 包：

- `@belos-street/code-viewer-core`：纯 TypeScript 引擎、类型契约、虚拟滚动纯函数、分词器、插件与样式，零框架依赖。
- `@belos-street/code-viewer`：Vue 3 薄适配层组件 `CodeViewer`。
- `@belos-street/code-viewer-react`：React 18 / 19 薄适配层组件 `CodeViewer`。

内置能力：前缀和虚拟滚动（支持可变像素高盒子）、插件系统、7 种本地语法高亮（可插拔自定义 / WASM 分词引擎）、18 套主题（8 套通用 + 10 套 coder-mate 配套主题，支持自定义主题）、代码搜索、列高亮、行背景色、`code-click` 点击事件与行下方自定义内容盒子。配套的 Go FSM 高亮引擎 [coder-mate-core](https://github.com/belos-street/coder-mate-core) 可作为可选 WASM 高亮后端接入（`createWasmSyntaxHighlightPlugin`），加载失败自动降级本地 JS。

## 安装与样式引入

```bash
# Vue 3
pnpm add @belos-street/code-viewer

# React 18 / 19
pnpm add @belos-street/code-viewer-react

# 纯 Core（框架无关）
pnpm add @belos-street/code-viewer-core
```

`@belos-street/code-viewer-core` 会作为适配包的依赖自动安装；`react` / `react-dom`（`^18.0.0 || ^19.0.0`）与 `vue`（`^3.5.0`）为对应包的 peerDependencies。

两份 CSS 需要显式引入（库不会自动注入 CSS）：

- `.../style.css`：外壳变量、18 套主题背景/边框/文字色、虚拟滚动布局与滚动条。
- `.../plugin/style.css`：语法高亮 token 配色变量、行号与列高亮样式（使用语法高亮、行号、列高亮插件时引入）。

Vue 包使用 `@belos-street/code-viewer/style.css` 和 `@belos-street/code-viewer/plugin/style.css`；React 包把前缀换成 `@belos-street/code-viewer-react`；纯 Core 换成 `@belos-street/code-viewer-core`。三个包的两份 CSS 内容完全一致。

## 包入口与子路径

三个包提供对称子路径，均可独立 tree-shake。下表以 Vue / Core 为例；React 将前缀换成 `@belos-street/code-viewer-react` 即可（根入口导出 React 版 `CodeViewer`，其余类型、函数与插件完全一致）：

| Vue 包子路径 | Core 包子路径 | 导出内容 |
|---|---|---|
| `@belos-street/code-viewer` | `@belos-street/code-viewer-core` | Vue 组件（Core 包无，React 包为 React 组件）+ 全部 Core 类型与纯函数：`Plugin` / `PluginManager`、`createCodeViewerEngine`、`computeOffsets` / `getLineHeight` 等虚拟滚动纯函数、`searchCodeLines`、`splitLineContent`、`getCodeLinesSnapshot` / `shallowEqualArray`、事件总线（Core 根入口不含内置插件与分词器） |
| `@belos-street/code-viewer/plugins` | `@belos-street/code-viewer-core/plugins` | 4 个内置插件与工厂：`SyntaxHighlightPlugin` / `createSyntaxHighlightPlugin` / `createWasmSyntaxHighlightPlugin` / `loadCoderMateWasm` / Scope 与行 token 映射纯函数、`LineNumberPlugin`、`ColumnHighlightPlugin`、`LineBgColorPlugin` |
| `@belos-street/code-viewer/tokenizer` | `@belos-street/code-viewer-core/tokenizer` | `tokenizeLine`、`registerTokenizer`、各语言 `TokenizerFactory` 类与分词接口类型 |
| `@belos-street/code-viewer/plugin` | `@belos-street/code-viewer-core/plugin` | 向后兼容子路径：同时导出上面的 `plugins` 与 `tokenizer` 内容 |

内置插件保留在 Core 中并通过子路径分发，因为它们与 token CSS 类名契约严格同步且零额外依赖（gzip 约 3KB）；带 WASM 二进制或重型规则引擎的扩展插件建议由独立包或业务侧实现后传入组件。Core 的独立用法与子路径说明见 [`packages/core/README.md`](./packages/core/README.md)。

## 快速开始

`CodeViewer` 是受控组件：传 `:code` / `code`（不要写 `v-model:code`），外层容器必须给定明确高度（组件本身 `height: 100%`）。

### Vue 3

```vue
<script setup lang="ts">
import { ref } from 'vue'
import { CodeViewer, CodeViewerTheme } from '@belos-street/code-viewer'
import { LineNumberPlugin, SyntaxHighlightPlugin } from '@belos-street/code-viewer/plugins'
import '@belos-street/code-viewer/style.css'
import '@belos-street/code-viewer/plugin/style.css'

const code = ref([
  { id: 'l1', content: 'const message = "Hello, code-viewer"' },
  { id: 'l2', content: 'console.log(message)' }
])
const plugins = [LineNumberPlugin, SyntaxHighlightPlugin]
</script>

<template>
  <div style="height: 320px">
    <CodeViewer
      :code="code"
      :plugins="plugins"
      language="javascript"
      :theme="CodeViewerTheme.VSCodeDark"
    />
  </div>
</template>
```

### React

```tsx
import { useRef } from 'react'
import { CodeViewer, type CodeViewerHandle } from '@belos-street/code-viewer-react'
import { LineNumberPlugin, SyntaxHighlightPlugin } from '@belos-street/code-viewer-react/plugins'
import '@belos-street/code-viewer-react/style.css'
import '@belos-street/code-viewer-react/plugin/style.css'

const code = [
  { id: 'l1', content: 'const message = "Hello, code-viewer"' },
  { id: 'l2', content: 'console.log(message)' }
]
const plugins = [LineNumberPlugin, SyntaxHighlightPlugin]

export function Demo() {
  const viewerRef = useRef<CodeViewerHandle>(null)
  return (
    <div style={{ height: 320 }}>
      <CodeViewer ref={viewerRef} code={code} plugins={plugins} language="javascript" theme="vscode-dark" />
    </div>
  )
}
```

## Props / Expose / 组件事件

### Props

| 名称 | 类型 | 默认值 | 说明 |
|---|---|---|---|
| `code` | `RawCodeLine[]`（`{ id, content, meta? }`） | `[]` | 受控代码行数组；`id` 必须全局唯一（缺失时自动生成 `line-<index>` 并聚合告警，重复 id 会共享缓存并告警）；组件内部重建 1-based `index`，支持替换数组或就地编辑行内容 |
| `plugins` | `Plugin[]` | `[]` | 启用的插件列表，按数组元素引用浅比较（Vue / React 一致），动态增删即时生效，卸载无残留 |
| `language` | `LanguageProps`（本地内置 7 种或任意字符串） | `undefined`（generic） | 当前高亮语言，切换后失效行缓存重算；coder-mate WASM 另支持 10 种扩展语言 |
| `theme` | `CodeViewerThemeValue`（`CodeViewerTheme` 18 套或自定义字符串） | `CodeViewerTheme.VSCode` | 写入根元素 `data-theme`；切换主题不失效分词行缓存（CSS 变量换色，不重新分词） |
| `size` | `'small' \| 'medium' \| 'large'` | `'medium'` | 字号 / 默认行高：small 12/18、medium 14/21、large 16/24 |
| `maxCacheSize` | `number` | `4096` | 行视图模型 LRU 缓存上限（初始化时生效），当前可见行始终保留，超出容量的非可见行按最久未用淘汰；一般无需调整 |

### 实例 Expose（通过模板 ref 访问）

| 名称 | 签名 | 说明 |
|---|---|---|
| `pluginManager` | `PluginManager` | 插件管理器；直接调用 `registerPlugin` / `uninstallPlugin` 会自动重算视图 |
| `scrollToLine` | `(lineNumber: number) => void` | 滚动到指定 1-based 行号，支持可变高盒子与底部越界钳制；`prefers-reduced-motion` 下无平滑动画 |
| `search` | `(options: SearchOptions) => SearchResult[]` | 同步搜索当前代码行；支持 `keyword` / `useRegex` / `caseSensitive` / `wholeWord` / `maxResults` |
| `updateLinesMeta` | `(list: Array<{ id: string; meta: Partial<PluginMeta> }>) => Promise<void>` | 按行 id 动态定位（行集合重排也不会错位），对 `meta` 浅合并并只重算目标行；清除字段传 `undefined` 或空数组 |
| `refresh` | `() => Promise<void>` | 强制清空全部行处理缓存并重算当前可见行 |

### 组件事件：`code-click`（Vue）/ `onCodeClick`（React）

点击代码文本区域（`.line-content`）时触发，负载为纯数据 `CodeClickPayload`（点击行号或行下方盒子区域不触发）：

| 字段 | 类型 | 说明 |
|---|---|---|
| `lineId` | `string` | 行 id |
| `lineNumber` | `number` | 1-based 行号 |
| `column` | `number` | 0-based 点击位置的行内字符列偏移 |
| `content` | `string` | 该行原始文本 |
| `matchedRange` | `{ startColumn: number; endColumn: number }`（可选） | 若点击位置落在当前生效的列高亮区间内（含插件合并结果），返回该区间 |
| `position` | `{ x: number; y: number }` | 视口 `clientX` / `clientY` 坐标，可直接用于 `position: fixed` 浮窗定位 |
| `meta` | `Partial<PluginMeta>`（可选） | 该行 `meta` 原样透传，方便携带业务字段（如 `meta: { findingId: 'SEC-42' }`） |

## 主题与自定义主题

内置 18 套主题，`theme` 接受 `CodeViewerTheme` 枚举值或对应 `data-theme` 字符串：

- 通用主题（8 套）：`vscode` / `vscode-dark`、`dracula` / `dracula-dark`、`eva` / `eva-dark`、`github` / `github-dark`。
- coder-mate 配套主题（10 套，`cm-` 前缀）：`cm-dark-plus`、`cm-github-light`、`cm-dracula`、`cm-one-dark-pro`、`cm-nord`、`cm-monokai`、`cm-material-ocean`、`cm-tokyo-night`、`cm-solarized-dark`、`cm-solarized-light`。

主题配色完全由 CSS 变量驱动，**切换主题不重新分词**。

### 方式 A：覆盖内置主题的 CSS 变量（推荐）

在指定外层容器 class 下覆盖，不影响页面其他 CodeViewer 实例：

- 外壳变量（定义在 `[data-theme]` 元素即 `.code-viewer` 上）：`--code-viewer-bg-color`、`--code-viewer-border-color`、`--code-viewer-text-color`、`--code-viewer-scrollbar-thumb-color`、`--code-viewer-scrollbar-thumb-hover-color`。即使不安装 `SyntaxHighlightPlugin`，外壳配色也会生效。
- Token 变量（定义在 `[data-theme] .token` 上）及对应类名：

| Token CSS 变量 | 对应类名 | 含义 |
|---|---|---|
| `--keyword-color` | `.token.keyword` | 关键字 |
| `--string-color` | `.token.string` | 字符串 |
| `--comment-color` | `.token.comment` | 注释 |
| `--number-color` | `.token.number` | 数字 |
| `--class-name-color` | `.token.class-name` | 类名 |
| `--function-color` | `.token.function` | 函数名 |
| `--identifier-color` | `.token.identifier` | 标识符 |
| `--punctuation-color` | `.token.punctuation` | 标点 |
| `--operator-color` | `.token.operator` | 运算符 |
| `--regex-color` / `--boolean-color` / `--variable-color` / `--property-color` | `.token.regex` / `.boolean` / `.variable` / `.property` | 其他内置高亮分类 |
| `--tag-color` / `--attr-name-color` / `--attr-value-color` / `--namespace-color` | `.token.tag` / `.attr-name` / `.attr-value` / `.namespace` | 标签与属性类分类 |

```css
/* 例如在我的容器内定制 VS Code Dark 为 Tokyo Night 风格 */
.my-skin .code-viewer[data-theme='vscode-dark'] {
  --code-viewer-bg-color: #1a1b26;
  --code-viewer-border-color: #2f354d;
  --code-viewer-text-color: #c0caf5;
}
.my-skin .code-viewer[data-theme='vscode-dark'] .token {
  --keyword-color: #bb9af7;
  --string-color: #9ece6a;
  --comment-color: #565f89;
  --function-color: #7aa2f7;
}
```

### 方式 B：新增独立的 `data-theme` 主题名

`theme` 类型已放宽为 `CodeViewerTheme | (string & {})`，可以直接传任意自定义主题字符串：

```vue
<CodeViewer :code="code" theme="my-solarized-dark" :plugins="[SyntaxHighlightPlugin]" />
```

配套 CSS：

```css
[data-theme='my-solarized-dark'] {
  --code-viewer-bg-color: #002b36;
  --code-viewer-border-color: #073642;
  --code-viewer-text-color: #839496;
}
[data-theme='my-solarized-dark'] .token {
  --keyword-color: #859900;
  --string-color: #2aa198;
  --comment-color: #586e75;
}
```

## 代码点击 `code-click` 与自定义浮窗

直接监听 `@code-click`（Vue）或 `onCodeClick`（React）即可拿到行、列、命中的高亮区间、行 `meta` 与视口坐标，无需自己计算 DOM 偏移（也不要直接给 `.column-highlight` 绑点击，因为它设了 `pointer-events: none`）：

```vue
<script setup lang="ts">
import { onBeforeUnmount, onMounted, reactive, ref } from 'vue'
import { CodeViewer, EventName } from '@belos-street/code-viewer'
import { LineNumberPlugin, ColumnHighlightPlugin, SyntaxHighlightPlugin } from '@belos-street/code-viewer/plugins'
import type { CodeClickPayload } from '@belos-street/code-viewer'

const code = [
  {
    id: 'l1',
    content: 'const token = "hardcoded-secret"',
    meta: { findingId: 'SEC-1001', columnHighlights: [{ startColumn: 14, endColumn: 31, style: { backgroundColor: 'rgba(239,68,68,0.35)' } }] }
  }
]
const plugins = [LineNumberPlugin, SyntaxHighlightPlugin, ColumnHighlightPlugin]
const viewerRef = ref<InstanceType<typeof CodeViewer> | null>(null)
const floatBox = reactive({ visible: false, x: 0, y: 0, text: '', metaInfo: '' })
let bus: NonNullable<InstanceType<typeof CodeViewer>['pluginManager']['options']['eventBus']> | undefined

const onCodeClick = (payload: CodeClickPayload) => {
  floatBox.text = payload.matchedRange
    ? payload.content.slice(payload.matchedRange.startColumn, payload.matchedRange.endColumn)
    : `第 ${payload.lineNumber} 行第 ${payload.column + 1} 列`
  floatBox.metaInfo = payload.meta?.findingId ? `业务 ID：${String(payload.meta.findingId)}` : ''
  floatBox.x = Math.min(payload.position.x + 12, window.innerWidth - 300)
  floatBox.y = Math.min(payload.position.y + 12, window.innerHeight - 160)
  floatBox.visible = true
}
const closeFloat = () => { floatBox.visible = false }
const onKeydown = (e: KeyboardEvent) => { if (e.key === 'Escape') closeFloat() }

onMounted(() => {
  bus = viewerRef.value?.pluginManager.options.eventBus
  bus?.on(EventName.SCROLL, closeFloat)
  window.addEventListener('keydown', onKeydown)
})
onBeforeUnmount(() => {
  bus?.off(EventName.SCROLL, closeFloat)
  window.removeEventListener('keydown', onKeydown)
})
</script>

<template>
  <div style="height: 360px">
    <CodeViewer ref="viewerRef" :code="code" :plugins="plugins" language="javascript" @code-click="onCodeClick" />
  </div>
  <Teleport to="body">
    <div v-if="floatBox.visible" class="finding-popover" :style="{ position: 'fixed', left: floatBox.x + 'px', top: floatBox.y + 'px', zIndex: 9999 }" @click.stop>
      <strong>{{ floatBox.text }}</strong>
      <p v-if="floatBox.metaInfo">{{ floatBox.metaInfo }}</p>
      <button type="button" @click="closeFloat">关闭</button>
    </div>
  </Teleport>
</template>
```

上面示例已在 `onMounted` 订阅 `EventName.SCROLL` 让浮窗在代码滚动时自动关闭，并在组件卸载时移除监听；浮窗容器上的 `@click.stop` 防止点击浮窗内部按钮时被当成代码区点击。

## 自定义分词器与接入 WASM 高亮引擎

### 1. `registerTokenizer`：注册同步自定义语言分词器

注册后可继续使用内置 `SyntaxHighlightPlugin` 与 `tokenizeLine` 的行缓存；语言字符串传入 `language` 即可（类型已支持任意字符串）：

```ts
import { registerTokenizer } from '@belos-street/code-viewer/tokenizer'
import type { TokenizerFactory } from '@belos-street/code-viewer/tokenizer'

const rustLikeFactory: TokenizerFactory = {
  create() {
    return {
      tokenize(content: string) {
        return [{ text: content, className: 'token keyword' }]
      }
    }
  }
}

registerTokenizer('rust', rustLikeFactory) // 之后 language="rust" 即走该工厂
```

### 2. `createSyntaxHighlightPlugin`：注入自定义或异步 WASM 分词函数

适合接入自研或第三方的 WASM 分词引擎：

- WASM 文件与运行时的异步初始化放在插件工厂外层做一次性的 Promise 缓存（或在 `install` 中预热），`tokenize` 内 `await readyPromise` 后返回 `Token[]` 即可；Core 的 `LineProcessor` 原生 `await` 异步插件结果并做代次防竞态。
- 如果 WASM 分词依赖**前文语法状态**（多行注释/字符串跨行续接），请给 `cacheKey` 拼入当前文档版本号或内容版本 hash，避免缓存键只有「语言 + 单行文本」导致串状态。
- `Token.className` 映射到内置类名（如 `token keyword`、`token string`、`token comment`、`token function`、`token class-name` 等）即可复用全部内置主题配色；特殊颜色也可直接用 `Token.style` 内联样式（但内联样式不随主题自动换色）。
- 不要与内置 `SyntaxHighlightPlugin` 同时挂载，二者同名（`syntax-highlight`）互斥。

```ts
import { createSyntaxHighlightPlugin } from '@belos-street/code-viewer/plugins'
import type { Token } from '@belos-street/code-viewer'

// 伪代码：替换成你的 WASM 包的真实初始化与导出函数
declare function loadWasmTokenizer(): Promise<{ tokenizeLine: (code: string, lang: string) => Array<{ text: string; kind: string }> }>

const wasmReady = loadWasmTokenizer() // 模块级单例 Promise，只初始化一次

const KIND_CLASS_MAP: Record<string, string> = {
  keyword: 'token keyword',
  string: 'token string',
  comment: 'token comment',
  number: 'token number',
  function: 'token function',
  type: 'token class-name'
}

let docVersion = 0
export const bumpDocVersion = () => { docVersion += 1 }

export const WasmHighlightPlugin = createSyntaxHighlightPlugin({
  async tokenize(content, language): Promise<Token[]> {
    const engine = await wasmReady
    const rawTokens = engine.tokenizeLine(content, language ?? 'generic')
    return rawTokens.map((item) => ({
      text: item.text,
      className: KIND_CLASS_MAP[item.kind] ?? 'token identifier'
    }))
  },
  cacheKey: (content, language) => `wasm:${docVersion}:${language ?? 'generic'}:${content}`,
  maxCacheSize: 2000
})
// 使用时传给 :plugins="[WasmHighlightPlugin, LineNumberPlugin]"
```

### 3. 直接接入 `coder-mate-core` WASM：`createWasmSyntaxHighlightPlugin`

配套仓库 [coder-mate-core](https://github.com/belos-street/coder-mate-core) 的 WASM 入口导出 `coderMate.codeToTokens(code, lang)` 与分块接口 `coderMate.codeToTokensChunk(code, lang, { state?, startLine? })`（返回按行分组的 `{ tokens: [{ text, scope, line, col }][] }`，分块接口另返回结束状态 `state` 以跨块保持 FSM 状态；均不含主题内联样式）。本库提供专用适配工厂，Vue / React / Core 用法完全一致：

```ts
import { createWasmSyntaxHighlightPlugin } from '@belos-street/code-viewer/plugins'
import { LineNumberPlugin } from '@belos-street/code-viewer/plugin'

const wasmHighlightPlugin = createWasmSyntaxHighlightPlugin({
  // 将 coder-mate.wasm 与 wasm_exec.js 部署到对应静态资源路径（按部署 base 调整）
  wasmUrl: '/wasm/coder-mate.wasm',
  // 必须与编译 .wasm 的 Go 工具链版本一致（$(go env GOROOT)/lib/wasm/wasm_exec.js）
  wasmExecUrl: '/wasm/wasm_exec.js',
  onStatusChange: (status) => {
    // phase: 'idle' | 'loading' | 'wasm' | 'local-js'
    // 降级时 reason 给出原因；initDurationMs / tokenizeDurationMs 为实测毫秒值
    console.log(status.phase, status.reason, status.initDurationMs, status.tokenizeDurationMs)
  }
})

// 与内置 SyntaxHighlightPlugin 同名（syntax-highlight）互斥，二选一
const plugins = [LineNumberPlugin, wasmHighlightPlugin]
```

行为约定：

- **跨行状态与分块按需分词**：引擎提供 `codeToTokensChunk` 时，插件按可见行所在分块懒加载（`chunkSize` 默认每块 100 行），块间传递 FSM 结束状态，多行注释 / 跨行模板字符串等跨行状态正确；分块行数据按 `maxChunkCacheSize`（默认 16 块）做 LRU 缓存，状态链独立保留；远距离跳转到尚未分词的分块时先以初始状态乐观渲染该块，待相邻分块状态确认后自动升级为精确状态或失效重算。文档级缓存仍按「语言 + 全文 hash」做有上限 LRU（`maxCacheSize` 默认 8 个文档）。仅提供 `codeToTokens` 的旧版或自定义引擎退回整文档分词 + 按行切片 + 文档级 LRU。`install` 不会阻塞等待加载，`uninstall` 清空缓存并失效在途异步结果。
- **行对齐与 Scope 映射**：每行剔除末尾独立换行 token（`\n` / `\r\n`）并校验 token 拼接与 `line.content` 完全一致，不一致（如空行缺失数据、CRLF 边界差异）安全回退整行纯文本 token，避免列高亮与点击列错位；`scope` 映射到内置 `.token.*` 类名并附 `data: { scope }`，不写内联色，18 套主题切换零重分词。`Token.col` 是 1 起始双端闭合的 **UTF-8 字节偏移**，渲染只按顺序拼接 `text`，不使用列号换算。
- **降级**：加载失败、超时（`timeoutMs` 默认 15000）、WASM 返回 `{ error }`、分块/整文档分词抛出异常或未返回合法 `tokens` / `state` 时自动降级本地 `tokenizeLine`（可用 `fallbackTokenize` 覆盖），`onStatusChange` 可观测到 `local-js` 与原因；加载失败与单语言错误按插件实例/语言记忆，卸载重装后可重试，不向控制台输出 error。超大文档无需因长度降级：分块按需分词只处理可见分块（Playground 的 10k / 50k 压测仍使用真实 WASM）。
- **语言支持**：coder-mate 支持 17 种语言（javascript / typescript / python / java / go / c / cpp / bash / csharp / css / html / json / markdown / php / rust / sql / yaml），本地 JS 内置其中 7 种；coder-mate 不支持或未指定语言时自动降级本地 JS / `generic`。
- **自定义加载**：`loader` 可注入自定义 `CoderMateWasmEngine`（测试、非浏览器环境或自定义封装；实现可选 `codeToTokensChunk` 即可启用分块懒加载）；也可单独使用 `loadCoderMateWasm({ wasmUrl, wasmExecUrl, loadWasmExec, fetchImpl, timeoutMs })`，其内部按 URL 做模块级单例 Promise 缓存，初始化时优先 `WebAssembly.instantiateStreaming`（非 `application/wasm` MIME 或流式失败回退 `arrayBuffer` + `WebAssembly.instantiate`），失败后移除缓存允许下次重试。

## 插件开发指南（Core 新契约，Vue / React 通用）

### 接口定义

```ts
export type Plugin = {
  name: string
  install: (context: PluginContext) => Promise<void> | void
  uninstall: (context: PluginContext) => Promise<void> | void
  processedLines: (context: PluginContext) => Promise<ProcessedResult> | ProcessedResult
} & Record<string, any>

export type PluginContext = {
  codeLines: readonly CodeLine[]      // 当前全量行只读快照（纯数组）
  visibleLines: readonly CodeLine[]   // 本次需要处理的行（未命中行缓存的可见行，纯数组，直接遍历）
  language?: LanguageProps
  theme: CodeViewerThemeValue
  size: CodeItemSize
  eventBus: Emitter<EventPayloads>    // 仅支持 EventName 枚举中的 5 个内置事件键
}

export type Token = {
  text: string
  className?: string                  // 内置分词类名形如 'token keyword'，也可自定义类名
  style?: CSSProperties               // 可选内联样式，直接作用到渲染的 span
  data?: Record<string, string>       // 可选业务属性，映射为 DOM 上的 data-<key>（驼峰自动转 kebab-case）
}

export type ProcessedItem = {
  container: 'view-line-content' | 'line-number' | 'line-content'
  style?: CSSProperties
  content?: string | Token[]
  columnHighlights?: ColumnHighlight[]
  pluginName: string                  // 自定义插件省略时 Core 会自动兜底填插件 name
}

export type ProcessedResult = Record<string, ProcessedItem[]> // key 为行 id
```

### 三种 container 的合并规则（按 `plugins` 数组顺序依次合并）

| `container` | 合并行为 | 适用场景 |
|---|---|---|
| `'view-line-content'` | `style` 逐层浅合并到行外层容器样式（如 `backgroundColor`） | 行背景色、整行边框/透明度 |
| `'line-number'` | 当 `content !== undefined` 时更新行号文本（`Token[]` 会拼接纯文本） | 自定义行号、隐藏默认行号替换标记 |
| `'line-content'` | **仅当 `content !== undefined` 时**覆盖行内容（会覆盖语法高亮 Token！）；`columnHighlights` 非空数组时更新列高亮区间 | 语法高亮输出 `content: Token[]`；列高亮只传 `columnHighlights` 不传 `content`，即可叠加在语法高亮之上不覆盖它 |

### 缓存与生命周期规则

- Core 行处理器为每一行缓存合并后的视图模型。每次 `processVisibleLines` 只把「当前可见但未命中缓存」的行放进 `context.visibleLines` 传给插件；**不要假设 `visibleLines` 永远是全量可见行，更不要修改行对象内容**。
- 会全量失效行缓存的动作：替换 `code`、切换 `language`、增删/替换 `plugins`、调用 `refresh()`、外部 `pluginManager.registerPlugin / uninstallPlugin`。
- `updateLinesMeta` 只失效传入 id 对应的行（其他行视图模型保持不变）；`theme` 与 `size` 变化不失效分词/行内容缓存（主题靠 CSS 变量换色）。
- 即使插件对所有行都返回空结果，Core 也会生成基础视图模型（`content = line.content`），因此卸载插件后旧行号、旧背景或旧 token 不会残留。
- `processedLines` 支持返回 `Promise<ProcessedResult>`；Core 有代次保护，慢响应的旧异步批次不会覆盖新结果。请在 `uninstall` 中清理插件自有定时器、缓存或订阅。

### 自定义插件完整示例（纯数据 Token[] + 列高亮）

下面示例高亮所有包含 `TODO` 的行，并给标记词加上下划线样式；行内容 `content` 输出为 `Token[]` 纯数据而非框架渲染节点，因此同一个插件可直接用于 Vue、React 或纯 Core：

```ts
import type { Plugin, ProcessedResult } from '@belos-street/code-viewer'

export function createTodoHighlightPlugin(): Plugin {
  return {
    name: 'todo-highlight',
    install() {
      // 可选：预热分词引擎或建立索引（支持 async install）
    },
    uninstall() {
      // 清理插件自己的缓存或资源
    },
    processedLines(context): ProcessedResult {
      const result: ProcessedResult = {}
      for (const line of context.visibleLines) {
        const idx = line.content.indexOf('TODO')
        if (idx === -1) continue
        result[line.id] = [
          {
            container: 'view-line-content',
            style: { backgroundColor: 'rgba(245, 158, 11, 0.10)' },
            pluginName: 'todo-highlight'
          },
          {
            container: 'line-content',
            // 不传 content，只传 columnHighlights：保留语法高亮 Token，同时叠加列高亮
            columnHighlights: [
              { startColumn: idx, endColumn: idx + 4, style: { backgroundColor: 'rgba(245,158,11,0.38)' } }
            ],
            pluginName: 'todo-highlight'
          }
        ]
      }
      return result
    }
  }
}
```

如果插件只需要高亮关键词本身并改变文字样式（会替换该行内容），可在自己的 `line-content` 项中输出 `content: Token[]`（分段拼接完整原文，保证所有 `token.text` 拼起来等于原行文本）：

```ts
// 把 'call TODO now' 转成 Token[]，text 拼接仍为原文：
const tokens: Token[] = [
  { text: 'call ', className: 'token identifier' },
  { text: 'TODO', className: 'token keyword', style: { textDecoration: 'underline' }, data: { action: 'open-todo' } },
  { text: ' now', className: 'token identifier' }
]
```

### 插件动态挂载与通信

- 声明式挂载：`<CodeViewer :plugins="[myPlugin]" />`（切换数组或增删插件自动装卸、即时刷新）。
- 命令式挂载：`viewerRef.value?.pluginManager.registerPlugin(myPlugin)` / `uninstallPlugin('name')`，同样自动重算视图。
- `eventBus` 是强类型 `mitt` 实例，只接受 `EventName` 中 5 个内置事件键（`SCROLL`、`THEME_CHANGED`、`LANGUAGE_CHANGED`、`PLUGIN_INSTALLED`、`PLUGIN_UNINSTALLED`），不能 `emit` 任意自定义字符串事件。插件与业务方之间的自定义通信，推荐使用**工厂函数闭包参数传入回调**（例如 `createMyPlugin({ onApplyFix: (id) => ... })`）或外部状态管理，简单且类型安全。

## `PluginMeta` 与搜索参考

常用 `meta` 字段（`RawCodeLine.meta` 为 `Partial<PluginMeta>`）：

| 字段 | 类型 | 说明 |
|---|---|---|
| `columnHighlights` | `ColumnHighlight[]` | 列高亮 `{ startColumn, endColumn, style }`（0-based UTF-16 列，`endColumn` 开区间）；渲染时切分为文本流内联片段，中文 / Tab / emoji 也能对齐，重叠区间按数组顺序合并样式 |
| `bgColor` | `string` | 行背景色（需启用 `LineBgColorPlugin`） |
| `boxData` | `unknown` | **声明式行盒子纯数据**（如缺陷数组），透传给 Vue `#line-box` 插槽或 React `renderBox`，无需 `h()` / `createElement` |
| `boxHeight` | `number \| 'auto'` | 固定像素高度优先；`'auto'` 或有 `boxData` 未给数字时由框架 `ResizeObserver` 自动测量真实高度并更新后续行位置 |
| `boxEstimatedHeight` | `number` | 自动高度首帧估算像素值（默认 `defaultHeight × 3`），实测后自动替换 |
| `boxContent` | `unknown` | 行下方盒子节点（Core 透传；Vue 传 `VNode` / 组件，React 传 `ReactNode`），存在时优先于插槽 / `renderBox` |
| `boxHeightMultiplier` | `number` | 盒子额外高度 = 默认行高 × 倍数（向后兼容） |
| `disableSyntaxHighlight` | `boolean` | 跳过该行语法高亮 |
| `hideLineNumber` | `boolean` | 隐藏该行行号 |

行下方自定义盒子推荐使用纯数据 `meta.boxData`：

- Vue 3：`<template #line-box="{ meta, line }">...</template>`
- React：`renderBox={({ meta, line }) => ...}`

两者入参均为 `LineBoxRenderProps`，当 `boxHeight` 为 `'auto'` 或省略时自动测量真实高度。

搜索 `SearchOptions`：`keyword`（必填，空白返回 `[]`）、`useRegex`（默认 false，非法正则不抛异常、不输出控制台并返回 `[]`）、`caseSensitive`（默认 false）、`wholeWord`（默认 false）、`maxResults`（限制**结果行数**，默认不限，`<= 0` 返回 `[]`）。返回 `SearchResult[]`：`{ line, matches: [number, number][] }`，`matches` 为非空匹配的 `[start, end)` 偏移数组，单行多匹配全部保留（单行匹配数量不设上限，超长高重复行建议由宿主先截断行或限制行数）。

## Vue 3 与 React 适配层对照

Core 引擎、插件、`Token[]`、主题 CSS、搜索、虚拟滚动纯函数完全框架无关；Vue 与 React 适配层提供一致的 Props、5 项实例句柄与事件语义：

| 维度 | Vue 3（`@belos-street/code-viewer`） | React（`@belos-street/code-viewer-react`） |
|---|---|---|
| 组件 Props | `code` / `plugins` / `language` / `theme` / `size` | 同名 Props，另支持 `renderBox?: (props: LineBoxRenderProps) => ReactNode`（与 Vue `#line-box` 入参一致） |
| 引用与实例方法 | `ref` + `defineExpose`：`pluginManager` / `scrollToLine` / `search` / `updateLinesMeta` / `refresh` | `forwardRef` + `useImperativeHandle` 暴露同名 5 项（`CodeViewerHandle`） |
| 点击代码事件 | `<CodeViewer @code-click="handler" />` | `<CodeViewer onCodeClick={handler} />`（同一 `CodeClickPayload`） |
| 行下方自定义盒子 | 声明式：`meta.boxData` + `<template #line-box="{ meta }">`（自动测高）；兼容：`meta.boxContent` VNode | 声明式：`meta.boxData` + `renderBox={({ meta }) => ...}`（入参同为 `LineBoxRenderProps`）；兼容：`meta.boxContent` ReactNode |
| 内部引擎订阅 | `engine.subscribe` / `engine.getVersion` + `shallowRef` | `useSyncExternalStore(engine.subscribe, engine.getVersion)`（Core 方法已绑定 `this` 可直接解绑传入） |
| 插件与主题 CSS | `import '.../plugins'` 或 `.../plugin` + 两份 CSS | 相同插件对象与相同两份 CSS（子路径结构一致） |

如果你要在其他框架写适配层，Core 纯 TS 引擎可直接使用：

```ts
import { createCodeViewerEngine } from '@belos-street/code-viewer-core'
import { LineNumberPlugin, SyntaxHighlightPlugin } from '@belos-street/code-viewer-core/plugins'

const engine = createCodeViewerEngine({ code: [{ id: 'l1', content: 'const a = 1' }], language: 'javascript' })
const unsubscribe = engine.subscribe(() => {
  // 通知外部框架重渲染：调用 engine.getVersion() 取最新单调版本号
})
await engine.setPlugins([LineNumberPlugin, SyntaxHighlightPlugin])
await engine.processVisibleLines(engine.getCodeLines())
// 外部框架根据 engine.getLineViewModel(lineId) 渲染 LineViewModel（content 为 string 或 Token[]）
// 卸载时：unsubscribe(); await engine.destroy()
```

## 适用范围与限制

- 本组件是**只读代码展示与标注组件**，不是代码编辑器；文本输入、自动补全、撤销重做等编辑能力由宿主实现。
- 内置 7 种本地 JS 分词器是逐行正则兜底，不保留跨行块注释 / 多行字符串状态；需要完整跨行状态时请接入 coder-mate WASM 引擎或自定义分词器。
- 搜索的 `maxResults` 限制的是**结果行数**而非单行匹配次数；超长或高度重复的文本行在无上限收集匹配区间时可能占用较多内存，建议宿主按需限制行内容长度或使用 `maxResults`。
- 行视图模型默认 LRU 缓存 4096 行；可通过 `maxCacheSize` 调整。当前可见行始终保留（即使单批可见行数超过容量），超出容量的非可见行按最久未用淘汰；缓存淘汰后滚回会重新执行可见行插件（上游分词器仍有自己的缓存）。
- coder-mate WASM 分块按需分词只对可见行所在分块调用 WASM（默认每块 100 行，约 10-20ms），首屏与远距离跳转不会触发整文档分词；顺序滚完整篇超大文档仍会逐块完成全部行的 FSM 分词（这是保留精确跨行状态的代价，按块摊销、不产生整文档一次性阻塞），远距离跳转的乐观分块会在前驱状态确认后自动校正。

## 浏览器支持

支持 ES2022 与 `ResizeObserver` 的现代桌面与移动浏览器（当前 Chrome、Edge、Firefox、Safari 主版本）；`scrollToLine` 平滑滚动遵循系统 `prefers-reduced-motion`。

## 许可证

[MIT](LICENSE)
