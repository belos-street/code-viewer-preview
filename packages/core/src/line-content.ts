import type { ColumnHighlight, CSSProperties, Token } from './types'

/**
 * 一行内容按列高亮区间切分后的文本片段。
 * highlighted 为 true 时，适配层在对应 span 上追加 column-highlight 类并应用合并后的 style。
 */
export type LineContentSegment = {
  text: string
  className?: string
  style?: CSSProperties
  data?: Record<string, string>
  highlighted: boolean
}

type TokenRun = {
  start: number
  end: number
  text: string
  className?: string
  style?: CSSProperties
  data?: Record<string, string>
}

type NormalizedRange = {
  start: number
  end: number
  style: CSSProperties
}

const buildRuns = (content: string | Token[]): TokenRun[] => {
  if (typeof content === 'string') {
    return content.length > 0 ? [{ start: 0, end: content.length, text: content }] : []
  }

  const runs: TokenRun[] = []
  let cursor = 0
  for (const token of content) {
    if (!token.text) continue
    const start = cursor
    const end = start + token.text.length
    runs.push({
      start,
      end,
      text: token.text,
      ...(token.className !== undefined ? { className: token.className } : {}),
      ...(token.style !== undefined ? { style: token.style } : {}),
      ...(token.data !== undefined ? { data: token.data } : {})
    })
    cursor = end
  }
  return runs
}

const normalizeRanges = (highlights: readonly ColumnHighlight[] | undefined, length: number): NormalizedRange[] => {
  if (!highlights || highlights.length === 0 || length === 0) return []
  const ranges: NormalizedRange[] = []
  for (const highlight of highlights) {
    if (!Number.isFinite(highlight.startColumn) || !Number.isFinite(highlight.endColumn)) continue
    const start = Math.max(0, Math.min(length, Math.trunc(highlight.startColumn)))
    const end = Math.max(0, Math.min(length, Math.trunc(highlight.endColumn)))
    if (end <= start) continue
    ranges.push({ start, end, style: highlight.style ?? {} })
  }
  return ranges
}

/**
 * 按 UTF-16 列区间把行内容切成连续片段，保留 Token 的 className / style / data，
 * 并把重叠列高亮的样式按数组顺序合并到每个片段上。片段 text 顺序拼接后与原文逐字相等。
 */
export function splitLineContent(
  content: string | Token[],
  columnHighlights?: readonly ColumnHighlight[]
): LineContentSegment[] {
  const runs = buildRuns(content)
  if (runs.length === 0) return []

  const totalLength = runs[runs.length - 1].end
  const ranges = normalizeRanges(columnHighlights, totalLength)

  const boundarySet = new Set<number>([0, totalLength])
  for (const run of runs) {
    boundarySet.add(run.start)
    boundarySet.add(run.end)
  }
  for (const range of ranges) {
    boundarySet.add(range.start)
    boundarySet.add(range.end)
  }
  const boundaries = Array.from(boundarySet).sort((a, b) => a - b)

  const segments: LineContentSegment[] = []
  let runIndex = 0
  for (let index = 0; index < boundaries.length - 1; index += 1) {
    const start = boundaries[index]
    const end = boundaries[index + 1]
    if (end <= start) continue

    while (runIndex < runs.length && runs[runIndex].end <= start) runIndex += 1
    const run = runs[runIndex]
    if (!run || run.start > start) continue

    const activeRanges = ranges.filter((range) => range.start < end && range.end > start)
    const highlighted = activeRanges.length > 0
    let mergedStyle: CSSProperties | undefined = run.style
    if (highlighted) {
      const highlightStyle: CSSProperties = {}
      for (const range of activeRanges) {
        Object.assign(highlightStyle, range.style)
      }
      mergedStyle = { ...(run.style ?? {}), ...highlightStyle }
    }

    segments.push({
      text: run.text.slice(start - run.start, end - run.start),
      ...(run.className !== undefined ? { className: run.className } : {}),
      ...(mergedStyle !== undefined ? { style: mergedStyle } : {}),
      ...(run.data !== undefined ? { data: run.data } : {}),
      highlighted
    })
  }
  return segments
}
