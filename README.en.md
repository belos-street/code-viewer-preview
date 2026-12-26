# code-viewer

[中文文档](./README.md) · [Live Playground](https://belos-street.github.io/code-viewer-preview/)

![code-viewer Playground workbench (Rust highlighting + coder-mate Monokai theme)](./assets/playground.png)

A **framework-agnostic Core + thin framework adapters** code viewer, shipped as three npm packages:

- `@belos-street/code-viewer-core`: pure TypeScript engine, type contracts, virtual-scroll math, tokenizers, plugins and styles with zero framework dependencies.
- `@belos-street/code-viewer`: Vue 3 thin adapter component `CodeViewer`.
- `@belos-street/code-viewer-react`: React 18 / 19 thin adapter component `CodeViewer`.

Built-in capabilities: prefix-sum virtual scrolling with variable-height line boxes, plugin system, 7 local syntax tokenizers (pluggable custom / WASM tokenizer functions), 18 built-in themes (8 general + 10 coder-mate palettes, plus custom CSS themes), code search, column highlights, line background colors, `code-click` events and declarative line-bottom boxes. The companion Go FSM engine [coder-mate-core](https://github.com/belos-street/coder-mate-core) can be plugged in as an optional WASM highlighting backend (`createWasmSyntaxHighlightPlugin`) with automatic fallback to local JS.

## Installation and styles

```bash
# Vue 3
pnpm add @belos-street/code-viewer

# React 18 / 19
pnpm add @belos-street/code-viewer-react

# Pure Core (framework-agnostic)
pnpm add @belos-street/code-viewer-core
```

`@belos-street/code-viewer-core` is installed automatically as a dependency of the adapter packages; `vue` (`^3.5.0`) and `react` / `react-dom` (`^18.0.0 || ^19.0.0`) are peerDependencies of their respective packages.

The JavaScript runtime never injects CSS. Import both stylesheets explicitly:

- `.../style.css`: shell CSS variables, 18 theme background/border/text palettes, virtual-scroll layout and scrollbars.
- `.../plugin/style.css`: syntax token color variables, line numbers, line backgrounds and column highlight styles (import when using syntax highlighting, line numbers, or column highlights).

Use `@belos-street/code-viewer/style.css` and `@belos-street/code-viewer/plugin/style.css` for Vue; replace the prefix with `@belos-street/code-viewer-react` for React or `@belos-street/code-viewer-core` for pure Core. The two CSS files are identical across all three packages.

## Package entry points and subpaths

All three packages share the same subpath layout and support tree-shaking. The table uses the Vue / Core names; for React, replace the prefix with `@belos-street/code-viewer-react` (the root entry exports the React `CodeViewer`; all other types, functions and plugins are identical):

| Subpath (Vue package) | Subpath (Core package) | Export contents |
|---|---|---|
| `@belos-street/code-viewer` | `@belos-street/code-viewer-core` | Framework component (`CodeViewer`, absent from Core) + all public Core types and pure functions: `Plugin` / `PluginManager`, `createCodeViewerEngine`, `computeOffsets` / `getLineHeight` / virtual-scroll helpers, `searchCodeLines`, `splitLineContent`, `getCodeLinesSnapshot` / `shallowEqualArray`, event bus (the root entry does **not** bundle built-in plugins or tokenizers) |
| `@belos-street/code-viewer/plugins` | `@belos-street/code-viewer-core/plugins` | The 4 built-in plugins and factories: `SyntaxHighlightPlugin` / `createSyntaxHighlightPlugin` / `createWasmSyntaxHighlightPlugin` / `loadCoderMateWasm` / scope and line-token mapping helpers, `LineNumberPlugin`, `ColumnHighlightPlugin`, `LineBgColorPlugin` |
| `@belos-street/code-viewer/tokenizer` | `@belos-street/code-viewer-core/tokenizer` | `tokenizeLine`, `registerTokenizer`, language `TokenizerFactory` classes and tokenizer types |
| `@belos-street/code-viewer/plugin` | `@belos-street/code-viewer-core/plugin` | Backward-compatible subpath exporting both `plugins` and `tokenizer` contents |

Built-in plugins live in Core and are distributed via subpaths because they share the exact `.token.*` class contract and have zero extra dependencies (about 3 KB gzipped).

## Quickstart

`CodeViewer` is a controlled component: pass `:code` / `code` (do not use `v-model:code`), and give the outer wrapper an explicit height (the component root uses `height: 100%`).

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

## Props / Exposed handle / Events

### Props

| Name | Type | Default | Description |
|---|---|---|---|
| `code` | `RawCodeLine[]` (`{ id, content, meta? }`) | `[]` | Controlled code lines; `id` must be globally unique (missing ids get fallback `line-<index>` with an aggregated warning; duplicate ids share cache keys and emit a warning); the engine rebuilds 1-based `index`, and replacing the array or editing line objects in place is supported |
| `plugins` | `Plugin[]` | `[]` | Enabled plugins; compared by array element reference (same semantics in Vue and React), adding/removing/reordering takes effect immediately with clean uninstall |
| `language` | `LanguageProps` (7 local built-ins or any custom string) | `undefined` (`generic`) | Highlight language; changing it invalidates line caches and re-tokenizes. coder-mate WASM adds 10 more languages |
| `theme` | `CodeViewerThemeValue` (18 enum values or custom string) | `CodeViewerTheme.VSCode` | Written to root `data-theme`; switching themes only swaps CSS variables and does **not** re-tokenize |
| `size` | `'small' \| 'medium' \| 'large'` | `'medium'` | Font size / default line height: small 12/18, medium 14/21, large 16/24 |
| `maxCacheSize` | `number` | `4096` | Line view-model LRU cache capacity (read at initialization); currently visible lines are always retained while non-visible entries are evicted LRU; rarely needs tuning |

### Instance handle (template `ref` / `forwardRef`)

Both Vue `defineExpose` and React `useImperativeHandle` expose the same five members (`CodeViewerHandle` on React):

| Name | Signature | Description |
|---|---|---|
| `pluginManager` | `PluginManager` | Plugin manager; calling `registerPlugin` / `uninstallPlugin` directly also invalidates and recomputes the view |
| `scrollToLine` | `(lineNumber: number) => void` | Scroll to a 1-based line number with variable box heights and bottom clamping; instant (no smooth animation) when `prefers-reduced-motion` is set |
| `search` | `(options: SearchOptions) => SearchResult[]` | Synchronous search over current code lines (`keyword` / `useRegex` / `caseSensitive` / `wholeWord` / `maxResults`) |
| `updateLinesMeta` | `(list: Array<{ id: string; meta: Partial<PluginMeta> }>) => Promise<void>` | Locates lines by id (safe after reordering), shallow-merges `meta` and recomputes only those lines; pass `undefined` or `[]` to clear fields |
| `refresh` | `() => Promise<void>` | Clears all line-processor caches and recomputes the current visible lines |

### Code click event: `code-click` (Vue) / `onCodeClick` (React)

Fired when clicking the code text area (`.line-content`). Clicking line numbers or the line-bottom box area does not trigger it. The payload is plain data (`CodeClickPayload`):

| Field | Type | Description |
|---|---|---|
| `lineId` | `string` | Line id |
| `lineNumber` | `number` | 1-based line number |
| `column` | `number` | 0-based character column offset clicked within the line |
| `content` | `string` | Raw text of that line |
| `matchedRange` | `{ startColumn: number; endColumn: number }` (optional) | Present when the click lands inside an active column highlight range (including plugin-merged ranges) |
| `position` | `{ x: number; y: number }` | Viewport `clientX` / `clientY` coordinates ready for a `position: fixed` popover |
| `meta` | `Partial<PluginMeta>` (optional) | Pass-through of the line's `meta` (e.g. `{ findingId: 'SEC-42' }`) |

## Themes and custom themes

18 themes are built in. `theme` accepts a `CodeViewerTheme` enum value or the corresponding `data-theme` string:

- General themes (8): `vscode` / `vscode-dark`, `dracula` / `dracula-dark`, `eva` / `eva-dark`, `github` / `github-dark`.
- coder-mate palettes (10, `cm-` prefix): `cm-dark-plus`, `cm-github-light`, `cm-dracula`, `cm-one-dark-pro`, `cm-nord`, `cm-monokai`, `cm-material-ocean`, `cm-tokyo-night`, `cm-solarized-dark`, `cm-solarized-light`.

Themes are driven entirely by CSS variables, so **switching `theme` never re-runs tokenization**.

### Option A: override CSS variables under a wrapper class (recommended)

Shell variables (defined on `[data-theme]`, i.e. `.code-viewer`): `--code-viewer-bg-color`, `--code-viewer-border-color`, `--code-viewer-text-color`, `--code-viewer-scrollbar-thumb-color`, `--code-viewer-scrollbar-thumb-hover-color`. Shell variables apply even without `SyntaxHighlightPlugin`.

Token variables (defined on `[data-theme] .token`):

| Token CSS variable | Class | Meaning |
|---|---|---|
| `--keyword-color` | `.token.keyword` | Keywords |
| `--string-color` | `.token.string` | Strings |
| `--comment-color` | `.token.comment` | Comments |
| `--number-color` | `.token.number` | Numbers |
| `--class-name-color` | `.token.class-name` | Class names |
| `--function-color` | `.token.function` | Function names |
| `--identifier-color` | `.token.identifier` | Identifiers |
| `--punctuation-color` | `.token.punctuation` | Punctuation |
| `--operator-color` | `.token.operator` | Operators |
| `--regex-color` / `--boolean-color` / `--variable-color` / `--property-color` | `.token.regex` / `.boolean` / `.variable` / `.property` | Other highlight groups |
| `--tag-color` / `--attr-name-color` / `--attr-value-color` / `--namespace-color` | `.token.tag` / `.attr-name` / `.attr-value` / `.namespace` | Markup tag and attribute groups |

```css
/* Tokyo Night-inspired override scoped to .my-skin */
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

### Option B: add your own `data-theme` name

`theme` accepts `CodeViewerTheme | (string & {})`, so any custom string works:

```vue
<CodeViewer :code="code" theme="my-solarized-dark" :plugins="[SyntaxHighlightPlugin]" />
```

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

## `code-click` and custom popovers

Bind `@code-click` (Vue) or `onCodeClick` (React) to receive line, column, matched range, line `meta` and viewport coordinates — no manual DOM offset math needed. Do not attach click handlers to `.column-highlight` because it sets `pointer-events: none`.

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
    : `Line ${payload.lineNumber}, col ${payload.column + 1}`
  floatBox.metaInfo = payload.meta?.findingId ? `Finding: ${String(payload.meta.findingId)}` : ''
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
      <button type="button" @click="closeFloat">Close</button>
    </div>
  </Teleport>
</template>
```

Subscribing to `EventName.SCROLL` closes the popover when the code scrolls; `@click.stop` prevents clicks inside the popover from bubbling into code-click handling.

## Custom tokenizers and WASM highlighting engines

### 1. `registerTokenizer`: synchronous custom language tokenizer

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

registerTokenizer('rust', rustLikeFactory) // Afterwards language="rust" uses this factory
```

Registered tokenizers automatically use Core's tokenizer instance reuse and per-line `Token[]` cache.

### 2. `createSyntaxHighlightPlugin`: inject custom or async WASM tokenizers

Ideal for plugging in your own or third-party WASM engines:

- Cache WASM initialization in a module-level Promise (or pre-warm in `install`) and `await` it inside `tokenize`. Core awaits async `processedLines` results and guards against stale generations.
- If the WASM tokenizer depends on **prior-line syntax state** (multi-line comments/strings), include a document version or content hash in `cacheKey` so state does not bleed across documents.
- Map token kinds to built-in classes (`token keyword`, `token string`, `token comment`, `token function`, `token class-name`, etc.) to reuse all built-in themes. Inline `Token.style` works too, but inline colors do not adapt when `theme` changes.
- Do not mount the plugin together with the built-in `SyntaxHighlightPlugin` — they share the name `'syntax-highlight'` and are mutually exclusive by name.

```ts
import { createSyntaxHighlightPlugin } from '@belos-street/code-viewer/plugins'
import type { Token } from '@belos-street/code-viewer'

// Placeholder: replace with your WASM package's real loader and export
declare function loadWasmTokenizer(): Promise<{ tokenizeLine: (code: string, lang: string) => Array<{ text: string; kind: string }> }>

const wasmReady = loadWasmTokenizer() // Singleton Promise initialized once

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
// Pass :plugins="[WasmHighlightPlugin, LineNumberPlugin]"
```

### 3. Plugging in `coder-mate-core` WASM: `createWasmSyntaxHighlightPlugin`

The companion [coder-mate-core](https://github.com/belos-street/coder-mate-core) repository exports `coderMate.codeToTokens(code, lang)` and the chunked API `coderMate.codeToTokensChunk(code, lang, { state?, startLine? })` from its WASM entry (rows of `{ text, scope, line, col }` without inline theme styles; the chunked API also returns an opaque end `state` to carry FSM state across chunks). This library ships a dedicated adapter factory shared by Vue, React and pure Core:

```ts
import { createWasmSyntaxHighlightPlugin } from '@belos-street/code-viewer/plugins'
import { LineNumberPlugin } from '@belos-street/code-viewer/plugin'

const wasmHighlightPlugin = createWasmSyntaxHighlightPlugin({
  // Deploy coder-mate.wasm and wasm_exec.js as static assets at these URLs (adjust to your base path)
  wasmUrl: '/wasm/coder-mate.wasm',
  // Must match the Go toolchain that compiled .wasm ($(go env GOROOT)/lib/wasm/wasm_exec.js)
  wasmExecUrl: '/wasm/wasm_exec.js',
  onStatusChange: (status) => {
    // phase: 'idle' | 'loading' | 'wasm' | 'local-js'
    // reason is set on fallback; initDurationMs / tokenizeDurationMs are measured milliseconds
    console.log(status.phase, status.reason, status.initDurationMs, status.tokenizeDurationMs)
  }
})

// Shares the name 'syntax-highlight' with the built-in SyntaxHighlightPlugin — mount one or the other
const plugins = [LineNumberPlugin, wasmHighlightPlugin]
```

Behavior contract:

- **Cross-line state and lazy chunking**: when the engine exposes `codeToTokensChunk`, the plugin lazily tokenizes only the chunks covering visible lines (`chunkSize` defaults to 100 lines per chunk) and passes the FSM end state between chunks, so multi-line comments, template strings and other cross-line constructs stay exact. Chunk rows are cached in an LRU bounded by `maxChunkCacheSize` (default 16 chunks) while the state chain is kept separately. A far jump into an untokenized chunk first renders it optimistically from the initial state and automatically upgrades or invalidates/re-tokenizes it once adjacent chunk states are confirmed. Document-level caching remains a bounded LRU keyed by language + full-text hash (`maxCacheSize` defaults to 8 documents). Engines that only expose `codeToTokens` fall back to whole-document tokenization + row slicing + document LRU. `install` never blocks on loading; `uninstall` clears caches and invalidates in-flight async results.
- **Line alignment and scope mapping**: strips a trailing standalone newline token (`\n` / `\r\n`) per row and verifies token text joins back to `line.content`; mismatches (missing blank-line data, CRLF edge cases) safely fall back to one plain token so column highlights and click columns stay aligned. Scopes map to built-in `.token.*` classes plus `data: { scope }` (no inline colors), so switching among the 18 themes never re-tokenizes. `Token.col` is a 1-based inclusive **UTF-8 byte range**; rendering concatenates `text` in order and does not rely on column math.
- **Fallback**: load failures, timeouts (`timeoutMs` default 15000), `{ error }` results, thrown exceptions or missing `tokens` / `state` automatically fall back to local `tokenizeLine` (override via `fallbackTokenize`) and report `local-js` plus a reason through `onStatusChange`. Load failures and per-language errors are remembered per plugin instance/language and retried after reinstall; no console errors are emitted. Large documents no longer need a length-based fallback: lazy chunking only touches visible chunks, so the Playground's 10k / 50k stress tests stay on real WASM.
- **Language support**: coder-mate ships 17 languages (javascript / typescript / python / java / go / c / cpp / bash / csharp / css / html / json / markdown / php / rust / sql / yaml), 7 of which are also built into local JS; unsupported or omitted languages fall back to local JS / `generic`.
- **Custom loading**: inject a `loader` returning a custom `CoderMateWasmEngine` (tests, non-browser environments, custom wrappers; implement the optional `codeToTokensChunk` to enable lazy chunking), or call `loadCoderMateWasm({ wasmUrl, wasmExecUrl, loadWasmExec, fetchImpl, timeoutMs })` directly. It caches a module-level singleton Promise per URL pair, prefers `WebAssembly.instantiateStreaming` (falls back to `arrayBuffer` + `WebAssembly.instantiate` for non-`application/wasm` MIME or stream failure), and clears the cache on failure so the next call can retry.

## Plugin authoring guide (Core contract, shared by Vue and React)

### Types

```ts
export type Plugin = {
  name: string
  install: (context: PluginContext) => Promise<void> | void
  uninstall: (context: PluginContext) => Promise<void> | void
  processedLines: (context: PluginContext) => Promise<ProcessedResult> | ProcessedResult
} & Record<string, any>

export type PluginContext = {
  codeLines: readonly CodeLine[]      // Read-only snapshot of all code lines (plain array)
  visibleLines: readonly CodeLine[]   // Lines to process this pass (visible lines missing from cache; plain array)
  language?: LanguageProps
  theme: CodeViewerThemeValue
  size: CodeItemSize
  eventBus: Emitter<EventPayloads>    // Only accepts the 5 built-in EventName keys
}

export type Token = {
  text: string
  className?: string                  // e.g. 'token keyword' for built-in themes, or your own class
  style?: CSSProperties               // Optional inline style applied to the rendered span
  data?: Record<string, string>       // Optional data-<key> attributes on the span (camelCase converted to kebab-case)
}

export type ProcessedItem = {
  container: 'view-line-content' | 'line-number' | 'line-content'
  style?: CSSProperties
  content?: string | Token[]
  columnHighlights?: ColumnHighlight[]
  pluginName: string                  // Pass plugin.name explicitly; Core also fills it at runtime if omitted in JS
}

export type ProcessedResult = Record<string, ProcessedItem[]> // keyed by line id
```

### Container merge rules (merged in `plugins` array order)

| `container` | Merge behavior | Use cases |
|---|---|---|
| `'view-line-content'` | `style` is shallow-merged into the outer line wrapper style (e.g. `backgroundColor`) | Line background color, row border/opacity |
| `'line-number'` | When `content !== undefined`, updates line number text (`Token[]` concatenates plain text) | Custom line labels or diagnostic badges |
| `'line-content'` | **Only when `content !== undefined`** replaces line content (overwrites syntax `Token[]`!); a non-empty `columnHighlights` array updates highlight ranges | Syntax highlighter outputs `content: Token[]`; a highlight-only plugin passes only `columnHighlights` so it layers on top of syntax tokens without replacing them |

### Caching and lifecycle

- Core's `LineProcessor` caches each line's merged `LineViewModel`. Each `processVisibleLines` passes only visible lines **not yet in cache** via `context.visibleLines`. Do not assume `visibleLines` is always the full visible set, and never mutate line objects in plugins.
- Actions that invalidate all line caches: replacing `code`, changing `language`, adding/removing/replacing `plugins`, calling `refresh()`, or external `pluginManager.registerPlugin` / `uninstallPlugin`.
- `updateLinesMeta` invalidates only the specified line ids. `theme` and `size` changes do **not** invalidate token/line caches (themes recolor via CSS variables).
- Even when plugins return nothing for a line, Core creates a base view model (`content = line.content`), so uninstalling a plugin leaves no stale line numbers, backgrounds or tokens behind.
- `processedLines` may return a `Promise<ProcessedResult>`. Core uses generation tokens so slow stale async batches never overwrite newer results. Clean up timers, caches or subscriptions in `uninstall`.

### Custom plugin example (plain `Token[]` + column highlights)

Highlight lines containing `TODO` and underline the marker without replacing syntax-highlighted tokens:

```ts
import type { Plugin, ProcessedResult } from '@belos-street/code-viewer'

export function createTodoHighlightPlugin(): Plugin {
  return {
    name: 'todo-highlight',
    install() {
      // Optional: warm up a tokenizer engine or build an index (async install is supported)
    },
    uninstall() {
      // Clean up plugin-owned caches or resources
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

If you also output `content: Token[]` in `line-content`, concatenate all `token.text` values so they reconstruct the full original line text exactly.

### Dynamic mounting and communication

- Declarative: pass `:plugins="[myPlugin]"` (Vue) or `plugins={[myPlugin]}` (React).
- Imperative: `viewerRef.pluginManager.registerPlugin(myPlugin)` / `uninstallPlugin('name')`.
- `eventBus` is a typed `mitt` instance accepting only the 5 built-in `EventName` keys (`SCROLL`, `THEME_CHANGED`, `LANGUAGE_CHANGED`, `PLUGIN_INSTALLED`, `PLUGIN_UNINSTALLED`). For plugin-to-app custom messages, pass callbacks into a plugin factory closure (e.g. `createMyPlugin({ onApplyFix: (id) => ... })`) or use external state.

## `PluginMeta` and search reference

Common `meta` fields (`RawCodeLine.meta` is `Partial<PluginMeta>`):

| Field | Type | Description |
|---|---|---|
| `columnHighlights` | `ColumnHighlight[]` | `{ startColumn, endColumn, style }` (0-based UTF-16 columns, `endColumn` exclusive); rendered as inline text-flow segments so CJK / Tab / emoji stay aligned, with overlapping ranges merging styles in array order |
| `bgColor` | `string` | Line background color (requires `LineBgColorPlugin`) |
| `boxData` | `unknown` | **Declarative line-box data** (e.g. defect list) passed to Vue `#line-box` or React `renderBox` — no `h()` or `createElement` needed |
| `boxHeight` | `number \| 'auto'` | Numeric pixel height takes priority; `'auto'` (or having `boxData` without a numeric height) uses adapter `ResizeObserver` measurement to update downstream line positions |
| `boxEstimatedHeight` | `number` | First-frame estimated pixel height for auto boxes (default `defaultHeight * 3`), replaced once measured |
| `boxContent` | `unknown` | Pre-built line-box node (`VNode` / component in Vue, `ReactNode` in React); takes precedence over slot / `renderBox` |
| `boxHeightMultiplier` | `number` | Extra box height = default line height × multiplier (backward compatible) |
| `disableSyntaxHighlight` | `boolean` | Skip syntax highlighting for this line |
| `hideLineNumber` | `boolean` | Hide the line number for this line (with `LineNumberPlugin`) |

For declarative line boxes, prefer pure `meta.boxData`:

- Vue 3: `<template #line-box="{ meta, line }">...</template>`
- React: `renderBox={({ meta, line }) => ...}`

Both receive the same `LineBoxRenderProps` and measure the real height automatically when `boxHeight` is `'auto'` or omitted.

`SearchOptions`: `keyword` (required; whitespace-only returns `[]`), `useRegex` (default `false`, invalid regex returns `[]` without throwing or logging to the console), `caseSensitive` (default `false`), `wholeWord` (default `false`), `maxResults` (limits **result lines**, default unlimited, `<= 0` returns `[]`). Returns `SearchResult[]` shaped `{ line, matches: [number, number][] }`, where `matches` are non-empty `[start, end)` offsets and multiple matches per line are all preserved (matches per line are not capped; truncate very long / highly repetitive lines or limit result lines in the host when needed).

## Vue 3 vs React adapters

Core engine, plugins, `Token[]`, theme CSS, search and virtual-scroll math are completely framework-free. The Vue and React adapters expose consistent props, the same five-member imperative handle and the same event semantics:

| Aspect | Vue 3 (`@belos-street/code-viewer`) | React (`@belos-street/code-viewer-react`) |
|---|---|---|
| Component props | `code` / `plugins` / `language` / `theme` / `size` | Same props + `renderBox?: (props: LineBoxRenderProps) => ReactNode` |
| Ref / instance handle | `ref` + `defineExpose` (`pluginManager` / `scrollToLine` / `search` / `updateLinesMeta` / `refresh`) | `forwardRef` + `useImperativeHandle` exposing the same five members (`CodeViewerHandle`) |
| Code click | `<CodeViewer @code-click="handler" />` | `<CodeViewer onCodeClick={handler} />` (same `CodeClickPayload`) |
| Line-bottom boxes | `meta.boxData` + `#line-box` slot (auto height); fallback `meta.boxContent` VNode | `meta.boxData` + `renderBox` (auto height); fallback `meta.boxContent` ReactNode |
| Engine subscription | `engine.subscribe` / `engine.getVersion` with Vue `shallowRef` | `useSyncExternalStore(engine.subscribe, engine.getVersion)` |
| Plugins and CSS | `.../plugins` or `.../plugin` + 2 stylesheets | Identical plugin objects and identical 2 stylesheets (same subpath layout) |

### Using pure Core directly (custom frameworks, Svelte, vanilla DOM)

Core has no framework dependencies. See [`packages/core/README.md`](./packages/core/README.md) for Core-specific documentation:

```ts
import { createCodeViewerEngine } from '@belos-street/code-viewer-core'
import { LineNumberPlugin, SyntaxHighlightPlugin } from '@belos-street/code-viewer-core/plugins'

const engine = createCodeViewerEngine({ code: [{ id: 'l1', content: 'const a = 1' }], language: 'javascript' })
const unsubscribe = engine.subscribe(() => {
  // Notify the host renderer; read engine.getVersion() for the monotonic version
})
await engine.setPlugins([LineNumberPlugin, SyntaxHighlightPlugin])
await engine.processVisibleLines(engine.getCodeLines())
// Render engine.getLineViewModel(lineId) for each visible line; `content` is string | Token[]
// On teardown: unsubscribe(); await engine.destroy()
```

## Scope and limitations

- This component is a **read-only code display and annotation viewer**, not a code editor; text input, autocomplete, undo/redo and other editing features belong to the host application.
- The 7 local JS tokenizers are line-by-line regex fallbacks and do not preserve cross-line block comment / multi-line string state; use the coder-mate WASM engine or a custom tokenizer when full cross-line state is required.
- Search `maxResults` limits **result lines**, not matches per line; collecting matches on extremely long or highly repetitive lines without a per-line cap can use significant memory, so truncate long lines or limit result lines in the host when needed.
- Line view models are cached in an LRU of 4096 lines by default (`maxCacheSize`). Currently visible lines are always retained (even if a single visible batch exceeds the capacity), while non-visible entries are evicted LRU; after eviction, scrolling back re-runs visible-line plugins (upstream tokenizers still keep their own caches).
- Lazy chunked coder-mate WASM tokenization only calls WASM for chunks covering visible lines (100 lines per chunk by default, roughly 10-20 ms each), so initial render and far jumps never trigger whole-document tokenization. Scrolling sequentially through an entire huge document still tokenizes every line chunk by chunk (the cost of exact cross-line state, amortized per chunk without a single whole-document freeze); optimistic chunks from far jumps self-correct once predecessor states are confirmed.

## Browser support

Modern evergreen desktop and mobile browsers supporting ES2022 and `ResizeObserver` (current Chrome, Edge, Firefox and Safari releases). Smooth scrolling respects `prefers-reduced-motion`.

## License

[MIT](LICENSE)
