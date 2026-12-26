import { h, type VNode } from 'vue'
import { splitLineContent, type LineViewModel } from '@belos-street/code-viewer-core'

const toKebabCase = (key: string): string => key.replace(/([a-z0-9])([A-Z])/g, '$1-$2').toLowerCase()

const renderContent = (
  content: LineViewModel['content'],
  columnHighlights: LineViewModel['columnHighlights']
): Array<string | VNode> => {
  const segments = splitLineContent(content, columnHighlights)
  const sourceIsTokens = Array.isArray(content)
  return segments.map((segment, index) => {
    const needsSpan =
      sourceIsTokens ||
      segment.highlighted ||
      segment.className !== undefined ||
      segment.style !== undefined ||
      segment.data !== undefined
    if (!needsSpan) return segment.text

    const props: Record<string, unknown> = { key: `segment-${index}` }
    const className = [segment.className, segment.highlighted ? 'column-highlight' : '']
      .filter(Boolean)
      .join(' ')
    if (className) props.class = className
    if (segment.style !== undefined) props.style = segment.style
    if (segment.data) {
      for (const [dataKey, value] of Object.entries(segment.data)) {
        props[`data-${toKebabCase(dataKey)}`] = value
      }
    }
    return h('span', props, segment.text)
  })
}

const renderLineNumber = (lineNumber: string | undefined): VNode[] => {
  return lineNumber !== undefined ? [h('span', { class: 'line-number' }, lineNumber)] : []
}

/**
 * 纯渲染函数：把 Core 的 LineViewModel 映射为与 v0.1 一致的 DOM 结构与 class，不含任何缓存逻辑。
 */
export function renderLine(viewModel: LineViewModel): VNode {
  const lineContent = h('div', { class: 'line-content' }, renderContent(viewModel.content, viewModel.columnHighlights))

  return h('div', { style: viewModel.style, class: 'view-line-content' }, [
    ...renderLineNumber(viewModel.lineNumber),
    lineContent
  ])
}
