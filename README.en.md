# code-viewer

[中文文档](./README.md) · [Live Playground](https://belos-street.github.io/code-viewer-preview/) · [CI](https://github.com/belos-street/code-viewer-preview/actions/workflows/ci.yml)

[![CI](https://github.com/belos-street/code-viewer-preview/actions/workflows/ci.yml/badge.svg)](https://github.com/belos-street/code-viewer-preview/actions/workflows/ci.yml)

![code-viewer Playground workbench (Rust highlighting + coder-mate Monokai theme)](./assets/playground.png)

A **framework-agnostic Core + thin framework adapters** code viewer. The repository ships three packages at lockstep version **`1.0.0`**: Core (`@belos-street/code-viewer-core`), Vue 3 (`@belos-street/code-viewer`), and React 18/19 (`@belos-street/code-viewer-react`). All three are verified with unit tests, cross-framework DOM parity tests, and local tarball (`pnpm pack`) smoke tests; the default release channel is **GitHub Pages + GitHub Release**, and **they are not published to npm**.

Built-in capabilities: prefix-sum virtual scrolling with variable-height line boxes, plugin system, 7 local syntax tokenizers plus `generic` (pluggable custom / WASM tokenizer functions), 18 built-in themes (8 general + 10 coder-mate palettes) plus custom CSS themes, code search, column highlights, line background colors, `code-click` events with line/column/range/coordinates, and declarative line boxes (`meta.boxData`). The companion Go FSM engine [coder-mate-core](https://github.com/belos-street/coder-mate-core) can be plugged in as an optional WASM highlighting backend (`createWasmSyntaxHighlightPlugin`) with automatic fallback to local JS.

## Packages and local development

This repository is a pnpm monorepo (`pnpm@12.3.4`, Node `^22.22.2 || ^24.15.0 || >=26.0.0`):

```text
packages/core    @belos-street/code-viewer-core   Pure TS engine, types, virtual-scroll math, tokenizers, plugins, search and CSS
packages/vue     @belos-street/code-viewer        Vue 3 thin adapter CodeViewer and forwarding entry points
packages/react   @belos-street/code-viewer-react  React 18/19 thin adapter CodeViewer, renderBox and imperative handle
src/             Playground site (workbench, scenario examples, docs and API pages, built with Vue)
```

Common commands (run from the repository root):

```bash
pnpm install --frozen-lockfile  # Install dependencies
pnpm dev                        # Start local Playground: http://localhost:5173/code-viewer-preview/
pnpm test:unit --run            # Run Vitest unit tests once
pnpm test:coverage              # Run all unit tests and enforce the Core coverage gate
pnpm type-check                 # Type checking with vue-tsc / tsc (root + all 3 packages)
pnpm exec eslint .              # Read-only ESLint check (pnpm lint also applies --fix)
pnpm build:lib                  # Build Core, Vue and React npm packages into their dist/ folders
pnpm build                      # Build the Playground site into the root dist/
pnpm preview                    # Preview the built Playground site locally
pnpm sync:wasm                  # Optional: compile coder-mate.wasm + matching wasm_exec.js into public/wasm/ (gitignored)
```

`pnpm sync:wasm` reads the sibling `../coder-mate-core` repository by default (override with `--core <path>` or `CODER_MATE_CORE_DIR`) and requires a local Go toolchain (`wasm_exec.js` is copied from `$(go env GOROOT)/lib/wasm/wasm_exec.js`). Generated `public/wasm/*.wasm` and `public/wasm/wasm_exec.js` are gitignored and never committed; `pnpm install` and CI do not depend on this script, while the Pages workflow checks out `belos-street/coder-mate-core` (pinned commit), installs Go 1.26.1 via `actions/setup-go`, and runs `pnpm sync:wasm --core ./coder-mate-core` before building so `dist/wasm/` ships with the site. **The Playground uses coder-mate WASM as its default engine** and automatically falls back to local JS highlighting with a visible reason when WASM assets are missing, fail to load or do not support the current language; you can also switch back to local JS in the control bar to compare timings.

## Installation and styles

### npm installation (after packages are published)

If the packages are published to npm in the future, install the adapter package for your framework (Core is installed automatically as a dependency). **npm is not published right now** — the default release channel is GitHub Pages + GitHub Release:

```bash
# Vue 3
pnpm add @belos-street/code-viewer

# React 18 / 19
pnpm add @belos-street/code-viewer-react
```

### Trying locally before npm release (local tgz + overrides)

Because Core is not on the npm registry yet, installing only the Vue or React tarball in an external project would make pnpm try to fetch Core from the registry. Use local tarballs plus `overrides` in `pnpm-workspace.yaml`:

```bash
# In this repository
pnpm install --frozen-lockfile
pnpm build:lib
mkdir -p /tmp/cv-packs
pnpm --filter @belos-street/code-viewer-core pack --pack-destination /tmp/cv-packs
pnpm --filter @belos-street/code-viewer pack --pack-destination /tmp/cv-packs
pnpm --filter @belos-street/code-viewer-react pack --pack-destination /tmp/cv-packs
```

In your consumer project (a standalone pnpm project with `vue` or `react` / `react-dom` installed):

```json
{
  "dependencies": {
    "@belos-street/code-viewer": "file:/tmp/cv-packs/belos-street-code-viewer-1.0.0.tgz",
    "@belos-street/code-viewer-react": "file:/tmp/cv-packs/belos-street-code-viewer-react-1.0.0.tgz"
  }
}
```

```yaml
# Consumer project's pnpm-workspace.yaml (pnpm 12 ignores the "pnpm" field in package.json)
overrides:
  '@belos-street/code-viewer-core': file:/tmp/cv-packs/belos-street-code-viewer-core-1.0.0.tgz
```

The `file:` filenames above match the current `1.0.0` versions; always check the actual filenames printed by `pnpm pack`. Run `pnpm install` in the consumer project.

### Explicit CSS imports

The JavaScript runtime never injects CSS. Import both stylesheets explicitly:

- `.../style.css`: shell CSS variables, 18 theme background/border/text palettes, virtual-scroll layout and scrollbars.
- `.../plugin/style.css`: syntax token color variables, line numbers, line backgrounds and column highlight styles (import when using syntax highlighting, line numbers, or column highlights).

For Vue use `@belos-street/code-viewer/style.css` and `@belos-street/code-viewer/plugin/style.css`; for React replace the package prefix with `@belos-street/code-viewer-react`; for pure Core with `@belos-street/code-viewer-core`. The CSS files are byte-for-byte identical across adapters.

## Package entry points and subpaths

All three packages share the same subpath layout and support tree-shaking:

| Subpath (shown with the Vue package name) | Export contents |
|---|---|
| `@belos-street/code-viewer` | Framework component (`CodeViewer`, absent from Core) + all public Core types and pure functions: `Plugin` / `PluginManager`, `createCodeViewerEngine`, `computeOffsets` / `getLineHeight` / `getVisibleRange`, `searchCodeLines`, event bus (the root entry does **not** bundle the built-in plugins or tokenizers) |
| `@belos-street/code-viewer/plugins` | The 4 built-in plugins and factories: `SyntaxHighlightPlugin` / `createSyntaxHighlightPlugin` / `createWasmSyntaxHighlightPlugin` / `loadCoderMateWasm` / scope and line-token mapping helpers, `LineNumberPlugin`, `ColumnHighlightPlugin`, `LineBgColorPlugin` |
| `@belos-street/code-viewer/tokenizer` | `tokenizeLine`, `registerTokenizer`, `clearTokenizeCache`, language `TokenizerFactory` classes and tokenizer types |
| `@belos-street/code-viewer/plugin` | Backward-compatible subpath exporting both `plugins` and `tokenizer` contents |
| `@belos-street/code-viewer/style.css` and `/plugin/style.css` | Explicit CSS entry points |

Replace the package prefix with `@belos-street/code-viewer-core` or `@belos-street/code-viewer-react` for the corresponding package (for Core, omit `CodeViewer`). Built-in plugins live in Core and are distributed via subpaths because they share the exact `.token.*` class contract and have zero extra dependencies beyond `mitt`.

## 30-second quickstart

`CodeViewer` is a controlled component: pass `code` (`:code` in Vue — do not use `v-model:code`), and give the outer wrapper an explicit height (the component root uses `height: 100%` and `box-sizing: border-box`).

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
| `code` | `RawCodeLine[]` (`{ id, content, meta? }`) | `[]` | Controlled code lines; the engine rebuilds 1-based `index`. Replacing the array or editing line objects in place is supported |
| `plugins` | `Plugin[]` | `[]` | Enabled plugins; adding, removing or reordering takes effect immediately with clean uninstall |
| `language` | `LanguageProps` (7 local built-ins or any custom string) | `undefined` (`generic`) | Highlight language; changing it invalidates line caches and re-tokenizes. coder-mate WASM adds 10 more languages; the Playground select and presets list all 17 |
| `theme` | `CodeViewerThemeValue` (18 enum values or custom string) | `CodeViewerTheme.VSCode` | Written to root `data-theme`; switching themes only swaps CSS variables and does **not** re-tokenize |
| `size` | `'small' \| 'medium' \| 'large'` | `'medium'` | Font size / default line height: small 12/18, medium 14/21, large 16/24 |

### Instance handle (template `ref` / `forwardRef`)

Both Vue `defineExpose` and React `useImperativeHandle` expose the same five members (`CodeViewerHandle` on React):

| Name | Signature | Description |
|---|---|---|
| `pluginManager` | `PluginManager` | Plugin manager; calling `registerPlugin` / `uninstallPlugin` directly also invalidates and recomputes the view |
| `scrollToLine` | `(lineNumber: number) => void` | Scroll to a 1-based line number with variable box heights and bottom clamping; instant (no smooth animation) when `prefers-reduced-motion` is set |
| `search` | `(options: SearchOptions) => SearchResult[]` | Synchronous search over current code lines (`keyword` / `useRegex` / `caseSensitive` / `wholeWord` / `maxResults`; `maxResults <= 0` returns `[]`, zero-width regexes exit safely) |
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

Note on TypeScript types: `pluginName` is typed as `string` on `ProcessedItem` in TypeScript, and Core also fills `plugin.name` at runtime if a plain-JavaScript plugin omits it. Prefer passing `plugin.name` explicitly in TypeScript plugins.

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

## Themes and custom themes

Built-in `CodeViewerTheme` values (18): 8 general themes `vscode` (`VSCode`), `dracula` (`Dracula`), `eva` (`Eva`), `github` (`Github`), plus dark variants `vscode-dark` (`VSCodeDark`), `dracula-dark` (`DraculaDark`), `eva-dark` (`EvaDark`), `github-dark` (`GithubDark`); plus 10 coder-mate-core-aligned themes prefixed with `cm-`: `CoderMateDarkPlus` (`cm-dark-plus`), `CoderMateGithubLight` (`cm-github-light`), `CoderMateDracula` (`cm-dracula`), `CoderMateOneDarkPro` (`cm-one-dark-pro`), `CoderMateNord` (`cm-nord`), `CoderMateMonokai` (`cm-monokai`), `CoderMateMaterialOcean` (`cm-material-ocean`), `CoderMateTokyoNight` (`cm-tokyo-night`), `CoderMateSolarizedDark` (`cm-solarized-dark`), `CoderMateSolarizedLight` (`cm-solarized-light`). The Playground theme select groups all 18 under light / dark / coder-mate themes.

Themes are driven entirely by CSS variables, so **switching `theme` never re-runs tokenization**:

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

Registered tokenizers automatically use Core's tokenizer instance reuse and per-line `Token[]` cache. Language names are normalized to lowercase (`registerTokenizer` with an empty string maps to `generic`).

### 2. `createSyntaxHighlightPlugin`: inject custom or async WASM tokenizers

Ideal for external WASM engines (e.g. Go/Rust FSM WASM builds):

- Cache WASM initialization in a module-level Promise (or pre-warm in `install`) and `await` it inside `tokenize`. Core awaits async `processedLines` results and guards against stale generations.
- If the WASM tokenizer depends on **prior-line syntax state** (multi-line comments/strings), include a document version or content hash in `cacheKey` so state does not bleed across documents.
- Map token kinds to built-in classes (`token keyword`, `token string`, `token comment`, `token function`, `token class-name`, etc.) to reuse all built-in themes. Inline `Token.style` works too, but inline colors do not adapt when `theme` changes.
- Do not mount `WasmHighlightPlugin` together with the default `SyntaxHighlightPlugin` at the same time — they share the name `'syntax-highlight'` and are mutually exclusive by name in `setPlugins`.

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
// Pass :plugins="[WasmHighlightPlugin, LineNumberPlugin]" (do not also include SyntaxHighlightPlugin)
```

### 3. Plugging in `coder-mate-core` WASM: `createWasmSyntaxHighlightPlugin`

The companion [coder-mate-core](https://github.com/belos-street/coder-mate-core) repository exports `coderMate.codeToTokens(code, lang)` from its WASM entry (rows of `{ text, scope, line, col }`, no inline theme styles, or `{ error }`). This repository ships a dedicated adapter factory shared by Vue, React and pure Core:

```bash
pnpm sync:wasm   # Compile coder-mate.wasm + matching wasm_exec.js into public/wasm/ (generated files are gitignored)
pnpm dev         # Open the Playground — coder-mate WASM is the default engine (switch to local JS in the control bar to compare)
```

```ts
import { createWasmSyntaxHighlightPlugin } from '@belos-street/code-viewer/plugins'
import { LineNumberPlugin } from '@belos-street/code-viewer/plugin'

const wasmHighlightPlugin = createWasmSyntaxHighlightPlugin({
  // Adjust to your deployment base, e.g. '/code-viewer-preview/wasm/coder-mate.wasm'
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

- **Cross-line state**: joins `context.codeLines` with `\n` and calls `codeToTokens` once per document, then slices rows by `line.index - 1` for `visibleLines` (multi-line comments and template strings keep FSM state). Whole-document results are cached in a bounded LRU keyed by language + full-text hash (`maxCacheSize` defaults to 8 documents); only uncached visible lines produce `ProcessedResult`. `install` never blocks on loading; `uninstall` clears caches and invalidates in-flight async results.
- **Line alignment and scope mapping**: strips a trailing standalone newline token (`\n` / `\r\n`) per row and verifies token text joins back to `line.content`; mismatches (missing blank-line data, CRLF edge cases) safely fall back to one plain token so column highlights and click columns stay aligned. Scopes map to built-in `.token.*` classes plus `data: { scope }` (no inline colors), so switching among the 18 themes (including the 10 coder-mate palettes) never re-tokenizes. `Token.col` is a 1-based inclusive **UTF-8 byte range**; rendering concatenates `text` in order and does not rely on column math.
- **Fallback**: load failures, timeouts (`timeoutMs` default 15000), `{ error }` results, thrown exceptions or missing `tokens` automatically fall back to local `tokenizeLine` (override via `fallbackTokenize`) and report `local-js` plus a reason through `onStatusChange`. Load failures and per-language errors are remembered per plugin instance/language and retried after reinstall; no console errors are emitted.
- **Language support**: coder-mate ships 17 languages (javascript / typescript / python / java / go / c / cpp / bash / csharp / css / html / json / markdown / php / rust / sql / yaml), 7 of which are also built into local JS. The Playground language select and presets list all 17 (7 local JS + 10 coder-mate WASM extensions) and highlight all of them through WASM; changing the language select on an unmodified preset loads that language's preset and updates the editor file name and language tag, while custom edited/uploaded code only changes the highlight language and keeps its content; switching to local JS shows a hint and falls back to `generic` for non-built-in languages. Languages unsupported by coder-mate or omitted fall back to local JS / `generic` with a visible reason.
- **Custom loading**: inject a `loader` returning a custom `CoderMateWasmEngine` (tests, non-browser environments, custom wrappers), or call `loadCoderMateWasm({ wasmUrl, wasmExecUrl, loadWasmExec, fetchImpl, timeoutMs })` directly. It caches a module-level singleton Promise per URL pair, prefers `WebAssembly.instantiateStreaming` (falls back to `arrayBuffer` + `WebAssembly.instantiate` for non-`application/wasm` MIME or stream failure), and clears the cache on failure so the next call can retry.
- **GitHub Pages note**: the Pages workflow checks out `belos-street/coder-mate-core` (pinned commit), installs Go 1.26.1 matching `wasm_exec.js`, and runs `pnpm sync:wasm --core ./coder-mate-core` before `pnpm build`, so `dist/wasm/` ships with the site and the online Playground runs real WASM as its default engine. Local builds without running `pnpm sync:wasm` still fall back to local JS and show the reason.

## `PluginMeta` and search reference

Common `meta` fields (`RawCodeLine.meta` is `Partial<PluginMeta>`):

| Field | Type | Description |
|---|---|---|
| `columnHighlights` | `ColumnHighlight[]` | `{ startColumn, endColumn, style }` (0-based columns, `endColumn` exclusive) |
| `bgColor` | `string` | Line background color (requires `LineBgColorPlugin`) |
| `boxData` | `unknown` | **Declarative line-box data** (e.g. defect list) passed to Vue `#line-box` or React `renderBox` — no `h()` or `createElement` needed |
| `boxHeight` | `number \| 'auto'` | Numeric pixel height takes priority; `'auto'` (or having `boxData` without a numeric height) uses adapter `ResizeObserver` measurement to update downstream line positions |
| `boxEstimatedHeight` | `number` | First-frame estimated pixel height for auto boxes (default `defaultHeight * 3`), replaced once measured |
| `boxContent` | `unknown` | Pre-built line-box node (`VNode` / component in Vue, `ReactNode` in React); takes precedence over slot / `renderBox` |
| `boxHeightMultiplier` | `number` | Extra box height = default line height × multiplier (backward compatible) |
| `disableSyntaxHighlight` | `boolean` | Skip syntax highlighting for this line |
| `hideLineNumber` | `boolean` | Hide the line number for this line (with `LineNumberPlugin`) |

### Declarative line boxes (Vue and React)

Put pure serializable data into `meta.boxData` and render it declaratively. Both frameworks receive the same `LineBoxRenderProps` shape (including `line`, `meta`, `lineNumber`) and support automatic height measurement when `boxHeight` is `'auto'` or omitted with `boxData` present:

- **Vue 3**: `<template #line-box="{ meta, line }">...</template>`
- **React**: `renderBox={({ meta, line }) => ...}`

Keep `meta.boxContent` only for legacy imperative VNode / ReactNode content; prefer `boxData` + slot / `renderBox` for cross-framework plugins.

### Search

`SearchOptions`: `keyword` (required; whitespace-only returns `[]`), `useRegex` (default `false`, invalid regex returns `[]` without throwing), `caseSensitive` (default `false`), `wholeWord` (default `false`), `maxResults` (default unlimited, `<= 0` returns `[]`). Returns `SearchResult[]` shaped `{ line, matches: [number, number][] }`, where `matches` are non-empty `[start, end)` offsets and multiple matches per line are all preserved.

## Vue 3 vs React adapters

Core engine, plugins, `Token[]`, theme CSS, search and virtual-scroll math are 100% framework-free. Both thin adapters are implemented locally (npm not published yet).

| Aspect | Vue 3 (`@belos-street/code-viewer`) | React (`@belos-street/code-viewer-react`) |
|---|---|---|
| Component props | `code` / `plugins` / `language` / `theme` / `size` | Same props + `renderBox?: (props: LineBoxRenderProps) => ReactNode` |
| Ref / instance handle | `ref` + `defineExpose` (`pluginManager` / `scrollToLine` / `search` / `updateLinesMeta` / `refresh`) | `forwardRef` + `useImperativeHandle` exposing the same 5 members (`CodeViewerHandle`) |
| Code click | `<CodeViewer @code-click="handler" />` | `<CodeViewer onCodeClick={handler} />` (same `CodeClickPayload`) |
| Line-bottom boxes | `meta.boxData` + `#line-box` slot (auto height); fallback `meta.boxContent` VNode | `meta.boxData` + `renderBox` (auto height); fallback `meta.boxContent` ReactNode |
| Engine subscription | `engine.subscribe` / `engine.getVersion` with Vue `shallowRef` | `useSyncExternalStore(engine.subscribe, engine.getVersion)` |
| Plugins and CSS | `.../plugins` or `.../plugin` + 2 stylesheets | Identical plugin objects and identical 2 stylesheets (same subpath layout) |

### Using pure Core directly (custom frameworks, Svelte, vanilla DOM)

Core's `package.json` is dependency-pure (no `vue`, `react` or `pinia`). See [`packages/core/README.md`](./packages/core/README.md) for Core-only usage:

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

## CI, coverage gate and GitHub Pages

### CI and local release gate

GitHub Actions CI (`.github/workflows/ci.yml`) runs on pushes to `main`, pull requests and manual dispatch on Node `22.22.2` + pnpm `12.3.4`:

1. `pnpm install --frozen-lockfile`
2. `pnpm type-check`
3. `pnpm exec eslint .` (read-only; root `pnpm lint` runs with `--fix`)
4. `pnpm test:coverage`
5. `pnpm build:lib`
6. `pnpm build` (builds the Playground into root `dist/`)

Core coverage gate (`@vitest/coverage-v8`, exact same version as `vitest`): `include` covers all `packages/core/src/**/*.ts` runtime files (excluding tests, including files not imported by tests). Thresholds exceed the v1.0 plan floor of ≥70% statements:

- Statements ≥ **90%**, Lines ≥ **90%**, Branches ≥ **85%**, Functions ≥ **95%** (current measured Core baseline: ~97.56% statements / ~98.88% lines / ~91.88% branches / ~98.71% functions).
- `fsModuleCache` is disabled in `vitest.config.ts` so pnpm peer-suffix changes or toggling `--coverage` never reuse a stale module graph.

Before committing locally you can run the full deterministic release gate script (Core purity, subpath `exports` target existence, no `.d.ts` leftovers in `core/src`, README contract checks):

```bash
node .agents/skills/code-viewer-release-gate/scripts/verify-gate.mjs          # Core + Vue + React gate
node .agents/skills/code-viewer-release-gate/scripts/verify-gate.mjs --site   # Also runs pnpm build
node .agents/skills/code-viewer-release-gate/scripts/verify-gate.mjs --static-only
```

### GitHub Pages

`.github/workflows/pages.yml` deploys on pushes to `main` (or `workflow_dispatch`) using GitHub Pages Actions artifacts — the repository never commits or builds into `docs/`:

- Uploads the root `dist/` artifact (`actions/upload-pages-artifact`) and deploys with `actions/deploy-pages` under `permissions: pages: write` + `id-token: write`.
- `base` is controlled by the `BASE_URL` environment variable at build time: defaults to `/code-viewer-preview/`; for a custom domain root path set repository variable `PAGES_BASE_URL=/` (Settings → Secrets and variables → Actions → Variables) or build locally with `BASE_URL=/ pnpm build`.
- The Pages workflow (`.github/workflows/pages.yml`) additionally checks out `belos-street/coder-mate-core` (pinned commit SHA), installs Go `1.26.1` via `actions/setup-go@v6` (matching the `wasm_exec.js` toolchain), and runs `pnpm sync:wasm --core ./coder-mate-core` before building so `dist/wasm/` ships with the site and real WASM can be verified online. `ci.yml` still does not depend on Go or WASM, and the plugin always falls back to local JS when assets are missing.

## Browser support and release status

- **Browser support**: modern evergreen desktop and mobile browsers supporting ES2022 and `ResizeObserver` (current Chrome, Edge, Firefox and Safari releases). Smooth scrolling respects `prefers-reduced-motion`.
- **Release status**: all three packages (`@belos-street/code-viewer-core`, `@belos-street/code-viewer`, and `@belos-street/code-viewer-react`) share the lockstep version **`1.0.0`** (React ships together with Core and Vue in family lockstep). The default release flow is GitHub Pages + GitHub Release: pushing `main` runs CI and the Pages workflow first, and only after both CI and Pages are green is the `v1.0.0` tag created and a GitHub Release published. **npm publishing is off by default** (if ever enabled, publish in Core → Vue → React dependency order).

## Migrating from v0.1 to v1.0

- **Package names**: local aliases were replaced by `@belos-street/code-viewer` (Vue) and `@belos-street/code-viewer-core` (Core), plus `@belos-street/code-viewer-react` (React). Import plugins from `/plugins` (or legacy `/plugin`) and tokenizers from `/tokenizer`.
- **Explicit CSS**: the library JS no longer imports CSS. Always import `.../style.css` and, when using highlighting/line-number/column plugins, `.../plugin/style.css`.
- **Plain arrays in `PluginContext`**: `codeLines` and `visibleLines` are plain readonly arrays instead of Vue Ref wrappers — iterate them directly without unwrapping `.value`. `eventBus` only accepts the 5 `EventName` enum keys; use factory closures for custom plugin messaging.
- **Pure data rendering (`Token[]` and `boxData`)**: line content output is `string | Token[]` instead of framework VNodes, and `CodeLine` no longer carries render-node fields. Use `meta.boxData` + `#line-box` / `renderBox` with automatic height measurement for line-bottom boxes; legacy `meta.boxContent` still works with numeric `boxHeight`. `Token` now supports `style` and `data` fields.
- **Events and handle**: `CodeViewer` now emits `code-click` (`onCodeClick` in React) with `CodeClickPayload` and exposes a consistent 5-member instance handle.

## License

[MIT](LICENSE)
