# @belos-street/code-viewer-react

React 18 / 19 薄适配层组件 `CodeViewer`，基于纯 TypeScript 的 `@belos-street/code-viewer-core`。提供虚拟滚动、插件系统、语法高亮（本地 JS / coder-mate WASM）、18 套主题（8 套通用 + 10 套 coder-mate 配套主题）、代码搜索、列高亮、行背景色、`code-click` / `onCodeClick` 与 `renderBox` 声明式行盒子。

## 安装

```bash
pnpm add @belos-street/code-viewer-react
```

`react` 与 `react-dom` 为 peerDependencies（`^18.0.0 || ^19.0.0`），Core 作为依赖自动安装。

## 使用

```tsx
import { useRef } from 'react'
import {
  CodeViewer,
  type CodeViewerHandle
} from '@belos-street/code-viewer-react'
import { LineNumberPlugin, SyntaxHighlightPlugin } from '@belos-street/code-viewer-react/plugin'
import '@belos-street/code-viewer-react/style.css'
import '@belos-street/code-viewer-react/plugin/style.css'

export function Demo() {
  const ref = useRef<CodeViewerHandle>(null)
  return (
    <CodeViewer
      ref={ref}
      code="const answer = 42"
      language="typescript"
      theme="vscode"
      plugins={[LineNumberPlugin, SyntaxHighlightPlugin]}
    />
  )
}
```

两份 CSS 需显式引入（库运行时不注入 CSS）。子路径：`/plugins` 导出 4 个内置插件与 `createSyntaxHighlightPlugin`；`/tokenizer` 导出 `tokenizeLine` 与 `registerTokenizer`；`/plugin` 保留兼容。

## 完整文档与示例

- [仓库 README 与完整 API 文档](https://github.com/belos-street/code-viewer-preview#readme)
- [在线 Playground](https://belos-street.github.io/code-viewer-preview/)
- [Core 包文档](https://www.npmjs.com/package/@belos-street/code-viewer-core)

## 许可证

[MIT](https://github.com/belos-street/code-viewer-preview/blob/main/LICENSE)
