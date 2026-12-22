import { h, type VNode } from 'vue'
import type { ColumnHighlight, LineViewModel, Token } from '@belos-street/code-viewer-core'

const renderTokens = (tokens: Token[]): VNode[] =>
  tokens.map((token, index) =>
    h('span', token.className ? { key: `token-${index}`, class: token.className } : { key: `token-${index}` }, token.text)
  )

const renderContent = (content: string | Token[]): Array<string | VNode> => {
  return Array.isArray(content) ? renderTokens(content) : [content]
}

const renderLineNumber = (lineNumber: string | undefined): VNode[] => {
  return lineNumber !== undefined ? [h('span', { class: 'line-number' }, lineNumber)] : []
}

const renderColumnHighlights = (columnHighlights: ColumnHighlight[] | undefined): VNode[] => {
  if (!columnHighlights || columnHighlights.length === 0) return []
  return columnHighlights.map((highlight, index) => {
    const { startColumn, endColumn, style } = highlight
    return h('span', {
      class: 'column-highlight',
      key: `col-highlight-${index}`,
      style: {
        left: `${startColumn}ch`,
        width: `${endColumn - startColumn}ch`,
        ...style
      }
    })
  })
}

/**
 * 纯渲染函数：把 Core 的 LineViewModel 映射为与 v0.1 一致的 DOM 结构与 class，不含任何缓存逻辑。
 */
export function renderLine(viewModel: LineViewModel): VNode {
  const lineContent = h('div', { class: 'line-content' }, [
    ...renderColumnHighlights(viewModel.columnHighlights),
    ...renderContent(viewModel.content)
  ])

  return h('div', { style: viewModel.style, class: 'view-line-content' }, [
    ...renderLineNumber(viewModel.lineNumber),
    lineContent
  ])
}
