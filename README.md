# code-viewer

[English README](./README.en.md) · [在线 Playground](https://belos-street.github.io/code-viewer-preview/) · [CI](https://github.com/belos-street/code-viewer-preview/actions/workflows/ci.yml)

[![CI](https://github.com/belos-street/code-viewer-preview/actions/workflows/ci.yml/badge.svg)](https://github.com/belos-street/code-viewer-preview/actions/workflows/ci.yml)

![code-viewer Playground 工作台（Rust 高亮 + coder-mate Monokai 主题）](./assets/playground.png)

一个「框架无关 Core + 薄框架适配层」的代码查看器。提供 Core（`@belos-street/code-viewer-core`）、Vue 3 组件包（`@belos-street/code-viewer`）与 React 薄适配包（`@belos-street/code-viewer-react`），三包版本统一锁步为 **`1.0.0`**；Core 引擎与插件契约不依赖任何框架。

内置能力：前缀和虚拟滚动（支持可变像素高盒子）、插件系统、7 种本地语法高亮（可插拔自定义 / WASM 分词引擎）、18 套主题（8 套通用 + 10 套 coder-mate 配套主题，支持自定义主题）、代码搜索、列高亮、行背景色、`code-click` 点击事件与行下方自定义内容盒子。配套的 Go FSM 高亮引擎 [coder-mate-core](https://github.com/belos-street/coder-mate-core) 可作为可选 WASM 高亮后端接入（`createWasmSyntaxHighlightPlugin`），加载失败自动降级本地 JS。

## 本地开发与预览

本仓库是 pnpm Monorepo：

```text
packages/core    @belos-street/code-viewer-core   纯 TS 引擎、类型、前缀和函数、分词器、内置插件、搜索与 CSS
packages/vue     @belos-street/code-viewer       Vue 3 薄适配层组件 CodeViewer 与转发入口
packages/react   @belos-street/code-viewer-react React 18/19 薄适配层 CodeViewer、renderBox 与句柄
src/             Playground 站点（工作台、场景示例、文档与 API 页，基于 Vue）
```

Core 作为独立纯 TS 引擎的子路径、Headless 用法与适配边界另见 [`packages/core/README.md`](./packages/core/README.md)。

常用命令（在仓库根目录执行）：

```bash
pnpm install          # 安装依赖
pnpm dev              # 启动本地 Playground：http://localhost:5173/code-viewer-preview/
pnpm test:unit --run  # 运行 Vitest 单测
pnpm test:coverage    # 运行全部单测并执行 Core 覆盖率门禁（语句/行 ≥90%、分支 ≥85%、函数 ≥95%）
pnpm type-check       # vue-tsc / tsc 类型检查（根 + 三包）
pnpm lint             # ESLint 检查并自动修复（只读检查用 pnpm exec eslint .）
pnpm build:lib        # 依次构建 Core、Vue、React 三个 npm 包到各自 dist/
pnpm build            # 构建 Playground 站点到根 dist/
pnpm sync:wasm        # 可选：从本地 ../coder-mate-core 编译 coder-mate.wasm 与匹配 wasm_exec.js 到 public/wasm/（产物不入库）
```

`pnpm sync:wasm` 默认读取仓库同级的 `../coder-mate-core`（可用 `--core <路径>` 或环境变量 `CODER_MATE_CORE_DIR` 覆盖），需要本机 Go 工具链（`wasm_exec.js` 取自 `$(go env GOROOT)/lib/wasm/wasm_exec.js`）。生成的 `public/wasm/*.wasm` 与 `public/wasm/wasm_exec.js` 已在 `.gitignore` 中忽略、不入库；`pnpm install` 与 CI 不依赖该脚本，Pages 工作流会在构建前 checkout `belos-street/coder-mate-core`（固定提交）+ `actions/setup-go`（Go 1.26.1）+ 执行 `pnpm sync:wasm --core ./coder-mate-core`，把 WASM 产物随 `dist/wasm/` 一起部署。**Playground 默认使用 coder-mate WASM 引擎**，WASM 产物缺失、加载失败或不支持当前语言时自动降级本地 JS 并展示降级原因，也可在控制栏切回本地 JS 对比耗时。

## 安装与样式引入

若后续发布到 npm，安装方式如下（Core 会作为依赖自动带入；**当前 npm 未发布，默认发布流程只发 GitHub Pages 与 GitHub Release**，本地 tgz 联调见下一小节）：

```bash
# Vue 3
pnpm add @belos-street/code-viewer

# React 18 / 19
pnpm add @belos-street/code-viewer-react
```

### 未发 npm 前的本地 tgz 联调

Core 未发 npm，外部工程只装 Vue / React tgz 会去 registry 拉 Core 而失败。先在本仓库打出三个本地 tgz：

```bash
pnpm install --frozen-lockfile
pnpm build:lib
mkdir -p /tmp/cv-packs
pnpm --filter @belos-street/code-viewer-core pack --pack-destination /tmp/cv-packs
pnpm --filter @belos-street/code-viewer pack --pack-destination /tmp/cv-packs
pnpm --filter @belos-street/code-viewer-react pack --pack-destination /tmp/cv-packs
```

然后在你的外部 pnpm 工程 `package.json` 声明所需适配包的 `file:` 依赖（如 `"@belos-street/code-viewer": "file:/tmp/cv-packs/belos-street-code-viewer-1.0.0.tgz"`，React 同理），并在**外部工程的 `pnpm-workspace.yaml`**（pnpm 12 忽略 `package.json` 的 `pnpm` 字段）写入 Core override：

```yaml
overrides:
  '@belos-street/code-viewer-core': file:/tmp/cv-packs/belos-street-code-viewer-core-1.0.0.tgz
```

随后在外部工程执行 `pnpm install` 即可。示例 tgz 文件名对应当前 `1.0.0` 版本，实际以 `pnpm pack` 输出为准。

### 显式引入两份 CSS

两份 CSS 需要显式引入（库不会自动注入 CSS）：

- `@belos-street/code-viewer/style.css`：外壳变量、18 套主题背景/边框/文字色、虚拟滚动布局与滚动条。
- `@belos-street/code-viewer/plugin/style.css`：语法高亮 token 配色变量、行号与列高亮样式（使用语法高亮、行号、列高亮插件时引入）。

React 包把前缀换成 `@belos-street/code-viewer-react`（`style.css` 与 `plugin/style.css`），纯 Core 用法换成 `@belos-street/code-viewer-core`，三个包的两份 CSS 内容完全一致。

## 包入口与子路径

三个包提供对称子路径，均可独立 tree-shake。下表以 Vue / Core 为例；React 将前缀换成 `@belos-street/code-viewer-react` 即可（根入口导出 React 版 `CodeViewer`，其余类型、函数与插件完全一致）：

| Vue 包子路径 | Core 包子路径 | 导出内容 |
|---|---|---|
| `@belos-street/code-viewer` | `@belos-street/code-viewer-core` | Vue 组件（Core 包无，React 包为 React 组件）+ 全部 Core 类型与纯函数：`Plugin` / `PluginManager`、`createCodeViewerEngine`、`computeOffsets` / `getLineHeight` 等虚拟滚动纯函数、`searchCodeLines`、事件总线（Core 根入口不含内置插件与分词器） |
| `@belos-street/code-viewer/plugins` | `@belos-street/code-viewer-core/plugins` | 4 个内置插件与工厂：`SyntaxHighlightPlugin` / `createSyntaxHighlightPlugin` / `createWasmSyntaxHighlightPlugin` / `loadCoderMateWasm` / Scope 与行 token 映射纯函数、`LineNumberPlugin`、`ColumnHighlightPlugin`、`LineBgColorPlugin` |
| `@belos-street/code-viewer/tokenizer` | `@belos-street/code-viewer-core/tokenizer` | `tokenizeLine`、`registerTokenizer`、各语言 `TokenizerFactory` 类与分词接口类型 |
| `@belos-street/code-viewer/plugin` | `@belos-street/code-viewer-core/plugin` | 向后兼容子路径：同时导出上面的 `plugins` 与 `tokenizer` 内容 |

内置插件保留在 Core 中并通过子路径分发，因为它们与 token CSS 类名契约严格同步且零额外依赖（gzip 约 3KB）；带 WASM 二进制或重型规则引擎的扩展插件建议由独立包或业务侧实现后传入组件。

## 30 秒上手（Vue 3）

`CodeViewer` 是受控组件：传 `:code`（不要写 `v-model:code`），外层容器必须给定明确高度（组件本身 `height: 100%`）。

```vue
<script setup lang="ts">
import { ref } from 'vue'
import { CodeViewer, CodeViewerTheme } from '@belos-street/code-viewer'
import { LineNumberPlugin, SyntaxHighlightPlugin } from '@belos-street/code-viewer/plugin'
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

## Props / Expose / 组件事件

### Props

| 名称 | 类型 | 默认值 | 说明 |
|---|---|---|---|
| `code` | `RawCodeLine[]`（`{ id, content, meta? }`） | `[]` | 受控代码行数组；组件内部重建 1-based `index`。支持替换数组或就地编辑行内容 |
| `plugins` | `Plugin[]` | `[]` | 启用的插件列表，动态增删即时生效，卸载无残留 |
| `language` | `LanguageProps`（本地内置 7 种或任意字符串） | `undefined`（generic） | 当前高亮语言，切换后失效行缓存重算；coder-mate WASM 另支持 10 种扩展语言，Playground 下拉与预设已列出全部 17 种 |
| `theme` | `CodeViewerThemeValue`（`CodeViewerTheme` 18 套或自定义字符串） | `CodeViewerTheme.VSCode` | 写入根元素 `data-theme`；切换主题不失效分词行缓存（CSS 变量换色，不重新分词） |
| `size` | `'small' \| 'medium' \| 'large'` | `'medium'` | 字号 / 默认行高：small 12/18、medium 14/21、large 16/24 |

### 实例 Expose（通过模板 ref 访问）

| 名称 | 签名 | 说明 |
|---|---|---|
| `pluginManager` | `PluginManager` | 插件管理器；直接调用 `registerPlugin` / `uninstallPlugin` 会自动重算视图 |
| `scrollToLine` | `(lineNumber: number) => void` | 滚动到指定 1-based 行号，支持可变高盒子与底部越界钳制；`prefers-reduced-motion` 下无平滑动画 |
| `search` | `(options: SearchOptions) => SearchResult[]` | 同步搜索当前代码行；支持 `keyword` / `useRegex` / `caseSensitive` / `wholeWord` / `maxResults`（`maxResults <= 0` 返回 `[]`，零宽正则安全退出） |
| `updateLinesMeta` | `(list: Array<{ id: string; meta: Partial<PluginMeta> }>) => Promise<void>` | 按行 id 动态定位（行集合重排也不会错位），对 `meta` 浅合并并只重算目标行；清除字段传 `undefined` 或空数组 |
| `refresh` | `() => Promise<void>` | 强制清空全部行处理缓存并重算当前可见行 |

### 组件事件：`code-click`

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

下面示例高亮所有包含 `TODO` 的行，并给标记词加下划线样式；注意行内容 `content` 输出为 `Token[]` 纯数据而非框架渲染节点，因此同一个插件未来可直接用于 React：

```ts
import type { Plugin, ProcessedResult, Token } from '@belos-street/code-viewer'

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

## 主题与自定义主题

内置 18 套主题枚举（`CodeViewerTheme`）：8 套通用主题 `VSCode`（`vscode`）、`Dracula`（`dracula`）、`Eva`（`eva`）、`Github`（`github`）及对应 `-dark` 后缀暗色（`VSCodeDark`、`DraculaDark`、`EvaDark`、`GithubDark`）；另加 10 套与 coder-mate-core 调色板对齐的配套主题（`data-theme` 以 `cm-` 前缀避免冲突）：`CoderMateDarkPlus`（`cm-dark-plus`）、`CoderMateGithubLight`（`cm-github-light`）、`CoderMateDracula`（`cm-dracula`）、`CoderMateOneDarkPro`（`cm-one-dark-pro`）、`CoderMateNord`（`cm-nord`）、`CoderMateMonokai`（`cm-monokai`）、`CoderMateMaterialOcean`（`cm-material-ocean`）、`CoderMateTokyoNight`（`cm-tokyo-night`）、`CoderMateSolarizedDark`（`cm-solarized-dark`）、`CoderMateSolarizedLight`（`cm-solarized-light`）。Playground 主题下拉按「浅色 / 暗色 / coder-mate 主题」分组列出全部 18 套。

Core CSS 变量分两层，自定义主题只需写 CSS 即可，**切换主题不重新分词**：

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

直接监听 `@code-click` 即可拿到行、列、命中的高亮区间、行 `meta` 与视口坐标，无需自己计算 DOM 偏移（也不要直接给 `.column-highlight` 绑点击，因为它设了 `pointer-events: none`）：

```vue
<script setup lang="ts">
import { onBeforeUnmount, onMounted, reactive, ref } from 'vue'
import { CodeViewer, EventName } from '@belos-street/code-viewer'
import { LineNumberPlugin, ColumnHighlightPlugin, SyntaxHighlightPlugin } from '@belos-street/code-viewer/plugin'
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

提示：上面示例已在 `onMounted` 订阅 `EventName.SCROLL` 让浮窗在代码滚动时自动关闭，并在组件卸载时移除监听；浮窗容器上的 `@click.stop` 防止点击浮窗内部按钮时被当成代码区点击。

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

适合接入你们另一个项目的 WASM 分词引擎（例如 `coder-mate-core` 或自研 Go/Rust FSM WASM）：

- WASM 文件与运行时的异步初始化放在插件工厂外层做一次性的 Promise 缓存（或在 `install` 中预热），`tokenize` 内 `await readyPromise` 后返回 `Token[]` 即可；Core 的 `LineProcessor` 原生 `await` 异步插件结果并做代次防竞态。
- 如果 WASM 分词依赖**前文语法状态**（多行注释/字符串跨行续接），请给 `cacheKey` 拼入当前文档版本号或内容版本 hash，避免缓存键只有「语言 + 单行文本」导致串状态。
- `Token.className` 映射到内置类名（如 `token keyword`、`token string`、`token comment`、`token function`、`token class-name` 等）即可复用全部内置主题配色；特殊颜色也可直接用 `Token.style` 内联样式（但内联样式不随主题自动换色）。

```ts
import { createSyntaxHighlightPlugin } from '@belos-street/code-viewer/plugins'
import type { Token } from '@belos-street/code-viewer'

// 伪代码：替换成你们 WASM 包的真实初始化与导出函数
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
// 使用时传给 :plugins="[WasmHighlightPlugin, LineNumberPlugin]"（不要同时再放内置 SyntaxHighlightPlugin，二者同名互斥）
```

### 3. 直接接入 `coder-mate-core` WASM：`createWasmSyntaxHighlightPlugin`

配套仓库 [coder-mate-core](https://github.com/belos-street/coder-mate-core) 的 WASM 入口已导出 `coderMate.codeToTokens(code, lang)`（返回按行分组的 `{ tokens: [{ text, scope, line, col }][] }` 或 `{ error }`，不含主题内联样式）。本仓库提供专用适配工厂，Vue / React / Core 用法完全一致：

```bash
pnpm sync:wasm   # 编译 coder-mate.wasm 与复制匹配 Go 工具链的 wasm_exec.js 到 public/wasm/（生成物不入库）
pnpm dev         # 打开 Playground，默认即 coder-mate WASM（可在控制栏切换本地 JS 对比耗时与降级演示）
```

```ts
import { createWasmSyntaxHighlightPlugin } from '@belos-street/code-viewer/plugins'
import { LineNumberPlugin } from '@belos-street/code-viewer/plugin'

const wasmHighlightPlugin = createWasmSyntaxHighlightPlugin({
  // 按部署 base 调整，例如 '/code-viewer-preview/wasm/coder-mate.wasm'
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

- **跨行状态**：按 `context.codeLines` 以 `\n` 拼接整文档一次调用 `codeToTokens`，再按 `line.index - 1` 切片映射到 `visibleLines`，多行注释 / 跨行模板字符串等 FSM 跨行状态正确；整文档结果按「语言 + 全文 hash」做有上限 LRU 缓存（`maxCacheSize` 默认 8 个文档），只对未缓存行生成 `ProcessedResult`。`install` 不会阻塞等待加载，`uninstall` 清空文档缓存并失效在途异步结果。
- **行对齐与 Scope 映射**：每行剔除末尾独立换行 token（`\n` / `\r\n`）并校验 token 拼接与 `line.content` 完全一致，不一致（如空行缺失数据、CRLF 边界差异）安全回退整行纯文本 token，避免列高亮与点击列错位；`scope` 映射到内置 `.token.*` 类名并附 `data: { scope }`，不写内联色，18 套主题（含 10 套 coder-mate 配套调色板）切换零重分词。`Token.col` 是 1 起始双端闭合的 **UTF-8 字节偏移**，渲染只按顺序拼接 `text`，不使用列号换算。
- **降级**：加载失败、超时（`timeoutMs` 默认 15000）、WASM 返回 `{ error }`、`codeToTokens` 抛出异常或未返回合法 `tokens` 时自动降级本地 `tokenizeLine`（可用 `fallbackTokenize` 覆盖），`onStatusChange` 可观测到 `local-js` 与原因；加载失败与单语言错误按插件实例/语言记忆，卸载重装后可重试，不向控制台输出 error。
- **语言支持**：coder-mate 支持 17 种语言（javascript / typescript / python / java / go / c / cpp / bash / csharp / css / html / json / markdown / php / rust / sql / yaml），本地 JS 内置其中 7 种。Playground 的语言下拉与预设已列出全部 17 种（7 种本地 JS + 10 种 coder-mate WASM 扩展），WASM 引擎下全部可高亮；在未修改的预设示例上切换语言下拉会自动加载对应语言预设并同步编辑器文件名与语言标签，手动编辑/上传自定义代码后切换语言只改变高亮语言并保留内容；切到本地 JS 时，非内置语种会提示已回退 `generic`。coder-mate 不支持或未指定语言时优先降级本地 JS / `generic`，状态栏给出降级原因。
- **自定义加载**：`loader` 可注入自定义 `CoderMateWasmEngine`（测试、非浏览器环境或自定义封装）；也可单独使用 `loadCoderMateWasm({ wasmUrl, wasmExecUrl, loadWasmExec, fetchImpl, timeoutMs })`，其内部按 URL 做模块级单例 Promise 缓存，初始化时优先 `WebAssembly.instantiateStreaming`（非 `application/wasm` MIME 或流式失败回退 `arrayBuffer` + `WebAssembly.instantiate`），失败后移除缓存允许下次重试。
- **Pages 线上说明**：GitHub Pages 工作流在 `pnpm build` 前 checkout `belos-street/coder-mate-core`（固定提交 SHA）、安装匹配的 Go 1.26.1 并执行 `pnpm sync:wasm --core ./coder-mate-core`，因此线上会部署 `.wasm` / `wasm_exec.js` 到 `dist/wasm/`，线上 Playground 默认引擎即真实 WASM 生效；本地未执行 `pnpm sync:wasm` 时仍会自动降级本地 JS 并展示原因。

## `PluginMeta` 与搜索参考

常用 `meta` 字段（`RawCodeLine.meta` 为 `Partial<PluginMeta>`）：

| 字段 | 类型 | 说明 |
|---|---|---|
| `columnHighlights` | `ColumnHighlight[]` | 列高亮 `{ startColumn, endColumn, style }`（0-based 列，`endColumn` 开区间） |
| `bgColor` | `string` | 行背景色（需启用 `LineBgColorPlugin`） |
| `boxData` | `unknown` | **声明式行盒子纯数据**（如缺陷数组），透传给 Vue `#line-box` 插槽或 React `renderBox`，无需 `h()` / `createElement` |
| `boxHeight` | `number \| 'auto'` | 固定像素高度优先；`'auto'` 或有 `boxData` 未给数字时由框架 `ResizeObserver` 自动测量真实高度并更新后续行位置 |
| `boxEstimatedHeight` | `number` | 自动高度首帧估算像素值（默认 `defaultHeight × 3`），实测后自动替换 |
| `boxContent` | `unknown` | 行下方盒子节点（Core 透传；Vue 传 `VNode` / 组件，React 传 `ReactNode`），存在时优先于插槽 / `renderBox` |
| `boxHeightMultiplier` | `number` | 盒子额外高度 = 默认行高 × 倍数（向后兼容） |
| `disableSyntaxHighlight` | `boolean` | 跳过该行语法高亮 |
| `hideLineNumber` | `boolean` | 隐藏该行行号 |

搜索 `SearchOptions`：`keyword`（必填，空白返回 `[]`）、`useRegex`（默认 false，非法正则不抛异常返回 `[]`）、`caseSensitive`（默认 false）、`wholeWord`（默认 false）、`maxResults`（默认不限，`<= 0` 返回 `[]`）。返回 `SearchResult[]`：`{ line, matches: [number, number][] }`，`matches` 为非空匹配的 `[start, end)` 偏移数组，单行多匹配全部保留。

## Vue 3 与 React 适配层对照（React 本地包已实现）

Core 引擎、插件、`Token[]`、主题 CSS、搜索、虚拟滚动纯函数完全框架无关；React 适配包 `@belos-street/code-viewer-react` 已在 `packages/react` 实现并通过 Vitest、Vue/React DOM 对照与三 tgz 全新工程安装/类型/构建/浏览器挂载冒烟，版本已与 Core / Vue 家族锁步至 **`1.0.0`**（**npm 默认不发布**，默认走 GitHub Release 发布；本地联调可用上方本地 tgz 方式）。本仓库内开发通过 Monorepo 包名引入（根 `vite.config.ts` / `tsconfig.app.json` 已配置源码映射）：

```tsx
import { useRef } from 'react'
import { CodeViewer, type CodeViewerHandle, type LineBoxRenderProps } from '@belos-street/code-viewer-react'
import { LineNumberPlugin, SyntaxHighlightPlugin } from '@belos-street/code-viewer-react/plugin'
import '@belos-street/code-viewer-react/style.css'
import '@belos-street/code-viewer-react/plugin/style.css'

// <CodeViewer ref={ref} code={code} plugins={[LineNumberPlugin, SyntaxHighlightPlugin]} renderBox={({ meta }) => ...} onCodeClick={...} />
```

| 维度 | Vue 3（`@belos-street/code-viewer`） | React（`@belos-street/code-viewer-react`，本地包已实现） |
|---|---|---|
| 组件 Props | `code` / `plugins` / `language` / `theme` / `size` | 同名 Props，另支持 `renderBox?: (props: LineBoxRenderProps) => ReactNode`（与 Vue `#line-box` 入参一致） |
| 引用与实例方法 | `ref` + `defineExpose`：`pluginManager` / `scrollToLine` / `search` / `updateLinesMeta` / `refresh` | `forwardRef` + `useImperativeHandle` 暴露同名 5 项 |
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

## v0.1 → v1.0 迁移要点（简要）

- 包名由本地别名改为 `@belos-street/code-viewer`（Vue）与 `@belos-street/code-viewer-core`（Core），不再依赖仓库内部别名；移除早期遗留目录结构。
- 需显式引入两份 CSS（库 JS 不再自动注入样式）。
- 插件上下文里的代码行与可见行由响应式 Ref 包装改为**纯数组快照**（直接遍历，去掉 `.value` 访问）。
- 行内容输出改为 `string | Token[]` 纯数据；自定义行下方组件推荐纯数据 `meta.boxData` 搭配声明式 `#line-box` / `renderBox` 自动测高，也兼容 `meta.boxContent` 配合固定像素 `boxHeight`；`CodeLine` 不再携带渲染节点字段。
- 事件总线收敛为 5 个内置 `EventName` 事件；组件新增 `code-click` 组件事件与完整的 5 项实例暴露。

## CI、覆盖率门禁与 GitHub Pages

### CI 与本地出口门禁

GitHub Actions CI（`.github/workflows/ci.yml`）在 `main` 推送、任意 PR 与手动触发（`workflow_dispatch`）时运行，环境为 Node `22.22.2` + pnpm `12.3.4`（满足根 `engines` 与 Vitest 版本要求），依次执行：

1. `pnpm install --frozen-lockfile`
2. `pnpm type-check`
3. `pnpm exec eslint .`（非写入检查；根脚本 `pnpm lint` 带 `--fix`，不在 CI 中作为验收门禁）
4. `pnpm test:coverage`（一次运行全部 Vitest 用例并检查 Core 覆盖率阈值）
5. `pnpm build:lib`
6. `pnpm build`（构建 Playground 到根 `dist/`）

Core 覆盖率门禁使用 `@vitest/coverage-v8`（与根 `vitest` 版本严格一致，`5.1.2`），`include` 统计 `packages/core/src/**/*.ts`（排除测试文件；Vitest 5 指定 `include` 后未被测试 import 的源文件也计入分母）：

- 门禁阈值：**语句 ≥ 90%、行 ≥ 90%、分支 ≥ 85%、函数 ≥ 95%**，高于计划 §5.4「Core 语句覆盖率 ≥ 70%」底线并留防回退余量。当前实测 Core 约为 **97.56% 语句 / 98.88% 行 / 91.88% 分支 / 98.71% 函数**。
- 报告输出到已 gitignore 的 `coverage/`（终端 text 摘要 + `json-summary`）。
- `vitest.config.ts` 关闭了 Vitest 5 的 `fsModuleCache`：本仓库 transform 占比很小，避免 pnpm peer 后缀变化或在开关 `--coverage` 之间切换时复用旧模块图导致 `vitest` 双实例。

本地提交前可直接跑确定性门禁脚本（额外检查 Core 纯净性、Core `src` 无 `.d.ts` 残留、三包 `exports` 文件存在、中英文 README 无过时契约）：

```bash
node .agents/skills/code-viewer-release-gate/scripts/verify-gate.mjs                # 库门禁
node .agents/skills/code-viewer-release-gate/scripts/verify-gate.mjs --site         # 加跑站点 pnpm build
node .agents/skills/code-viewer-release-gate/scripts/verify-gate.mjs --static-only  # 秒级静态检查
```

### GitHub Pages 自动部署

`.github/workflows/pages.yml` 在 `main` 推送或手动触发时构建并发布 GitHub Pages（上传 `dist` artifact，权限 `pages: write` + `id-token: write`）：

- 产物只取 `vite build` 的根 `dist/`，**不生成也不提交 `docs/`**（旧的 `scripts/build-docs.mjs` 与 `build:docs` 脚本已删除）。
- 部署 `base` 由构建时的 `BASE_URL` 环境变量控制：默认 `/code-viewer-preview/`；绑定自定义域名需要在仓库根路径部署时，在 GitHub 仓库 **Settings → Secrets and variables → Actions → Variables** 新增 `PAGES_BASE_URL=/` 即可（无需改代码）。本地也可用 `BASE_URL=/ pnpm build` 验证根路径构建。
- 工作流内 `configure-pages` 配置了 `enablement: true`；若组织策略限制 token 开启 Pages，可在首次推送后到仓库 **Settings → Pages → Build and deployment** 手动将 Source 选为 **GitHub Actions**，再重新运行 Pages 工作流。
- Pages 工作流（`.github/workflows/pages.yml`）在构建前额外 checkout `belos-street/coder-mate-core`（固定提交 SHA）、通过 `actions/setup-go@v6` 安装 Go `1.26.1`（与 `wasm_exec.js` 工具链版本匹配）并执行 `pnpm sync:wasm --core ./coder-mate-core`，让 `dist/wasm/` 随站点一起部署，线上可验证真实 WASM；`ci.yml` 仍不依赖 Go / WASM，缺失 WASM 产物时插件始终可降级本地 JS。

## 浏览器支持与发布状态

- **浏览器支持**：支持 ES2022 与 `ResizeObserver` 的现代桌面与移动浏览器（当前 Chrome、Edge、Firefox、Safari 主版本）；`scrollToLine` 平滑滚动遵循系统 `prefers-reduced-motion`。
- **版本与发布状态**：三个包（Core、Vue，以及确认随家族锁步发布的 React 适配层 `@belos-street/code-viewer-react`）版本统一为 **`1.0.0`**。默认发布流程为 GitHub Pages + GitHub Release：推送 `main` 后 CI 与 Pages 工作流自动运行，待远端 CI 与 Pages 跑绿后再打 `v1.0.0` tag 并创建 GitHub Release；**npm 默认不发布**（若后续决定发 npm，按 Core → Vue → React 依赖顺序发布）。

## 许可证

[MIT](LICENSE)
