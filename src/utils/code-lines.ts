import type { CodeLine, RawCodeLine } from '@belos-street/code-viewer'

/** 把源码字符串按行拆成带自增 index 与 `${idPrefix}${行号}` id 的 CodeLine 数组 */
export function splitSourceToCodeLines(source: string, idPrefix = 'l'): CodeLine[] {
  return source.split('\n').map((content, index) => ({
    id: `${idPrefix}${index + 1}`,
    index: index + 1,
    content
  }))
}

/** 去掉首尾空白后把代码片段转为 RawCodeLine[]，供说明文档 / 用法示例展示 */
export function toSnippetLines(text: string, idPrefix = 'doc-'): RawCodeLine[] {
  const trimmed = text.trim()
  const lines = trimmed ? trimmed.split('\n') : []
  return lines.map((content, index) => ({
    id: `${idPrefix}${index + 1}`,
    content
  }))
}

/** 按 medium 行高 21px 估算代码块外框高度，返回带 px 单位的 CSS 高度字符串 */
export function estimateCodeFrameHeight(text: string, max = 460): string {
  const trimmed = text.trim()
  const lineTotal = trimmed ? trimmed.split('\n').length : 0
  return `${Math.min(lineTotal * 21 + 28, max)}px`
}

/** 提取指定列偏移处所在的词（支持 $、- 与字母数字下划线），光标落在分隔符且左侧非词时返回空串 */
export function extractWordAt(text: string, col: number): string {
  const isWordChar = (ch: string) => /[\w$-]/.test(ch)
  const anchor = Math.min(Math.max(0, col), Math.max(0, text.length - 1))
  let wordAnchor = anchor
  if (!isWordChar(text[anchor] ?? '')) {
    if (isWordChar(text[col - 1] ?? '')) {
      wordAnchor = col - 1
    } else {
      return ''
    }
  }
  let start = wordAnchor
  let end = wordAnchor + 1
  while (start > 0 && isWordChar(text[start - 1] ?? '')) start--
  while (end < text.length && isWordChar(text[end] ?? '')) end++
  return text.slice(start, end)
}
