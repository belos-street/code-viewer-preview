import type { ReactElement } from 'react'
import type { CSSProperties as ReactCSSProperties } from 'react'
import type { ColumnHighlight, CSSProperties, LineViewModel, Token } from '@belos-street/code-viewer-core'

const toKebabCase = (key: string): string => key.replace(/([a-z0-9])([A-Z])/g, '$1-$2').toLowerCase()

// Core 样式是宽松 Record<string, ...> 契约，此处边界收窄为 React 内联样式类型（只承载 CSS 键值）
const asReactStyle = (style?: CSSProperties): ReactCSSProperties | undefined =>
  style as ReactCSSProperties | undefined

const renderTokens = (tokens: Token[]): ReactElement[] =>
  tokens.map((token, index) => {
    const dataAttrs: Record<string, string> = {}
    if (token.data) {
      for (const [dataKey, value] of Object.entries(token.data)) {
        dataAttrs[`data-${toKebabCase(dataKey)}`] = value
      }
    }
    return (
      <span
        key={`token-${index}`}
        className={token.className}
        style={asReactStyle(token.style)}
        {...dataAttrs}
      >
        {token.text}
      </span>
    )
  })

const renderContent = (content: string | Token[]): Array<string | ReactElement> => {
  return Array.isArray(content) ? renderTokens(content) : [content]
}

const renderLineNumber = (lineNumber: string | undefined): ReactElement | null => {
  return lineNumber !== undefined ? <span className="line-number">{lineNumber}</span> : null
}

const renderColumnHighlights = (columnHighlights: ColumnHighlight[] | undefined): ReactElement[] => {
  if (!columnHighlights || columnHighlights.length === 0) return []
  return columnHighlights.map((highlight, index) => {
    const { startColumn, endColumn, style } = highlight
    return (
      <span
        className="column-highlight"
        key={`col-highlight-${index}`}
        style={{ left: `${startColumn}ch`, width: `${endColumn - startColumn}ch`, ...style }}
      />
    )
  })
}

export function renderLine(viewModel: LineViewModel, extraStyle?: ReactCSSProperties): ReactElement {
  const style = extraStyle
    ? asReactStyle({ ...viewModel.style, ...extraStyle })
    : asReactStyle(viewModel.style)

  return (
    <div style={style} className="view-line-content">
      {renderLineNumber(viewModel.lineNumber)}
      <div className="line-content">
        {renderColumnHighlights(viewModel.columnHighlights)}
        {renderContent(viewModel.content)}
      </div>
    </div>
  )
}
