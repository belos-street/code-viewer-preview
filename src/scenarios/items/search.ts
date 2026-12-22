import { CodeViewerTheme } from '@belos-street/code-viewer-core'
import type { ColumnHighlight, RawCodeLine, SearchResult } from '@belos-street/code-viewer-core'
import { ColumnHighlightPlugin, LineBgColorPlugin, LineNumberPlugin, SyntaxHighlightPlugin } from '@belos-street/code-viewer/plugin'
import type { CodeViewerScenario } from '../types'

export type MatchSegment = {
  text: string
  highlight: boolean
}

/**
 * 把一行文本与匹配区间切分为纯数据片段（替代 v-html，渲染层用文本插值保证安全）。
 */
export function splitMatchSegments(text: string, matches: readonly [number, number][]): MatchSegment[] {
  const segments: MatchSegment[] = []
  const sorted = [...matches].sort((a, b) => a[0] - b[0])
  let cursor = 0

  for (const [rawStart, rawEnd] of sorted) {
    const start = Math.max(cursor, Math.max(0, rawStart))
    const end = Math.min(text.length, rawEnd)
    if (end <= start) continue
    if (start > cursor) {
      segments.push({ text: text.slice(cursor, start), highlight: false })
    }
    segments.push({ text: text.slice(start, end), highlight: true })
    cursor = end
  }

  if (cursor < text.length) {
    segments.push({ text: text.slice(cursor), highlight: false })
  }
  return segments
}

export function matchesToColumnHighlights(matches: readonly [number, number][], active = false): ColumnHighlight[] {
  const highlights: ColumnHighlight[] = []
  for (const [startColumn, endColumn] of matches) {
    if (endColumn <= startColumn) continue
    highlights.push({
      startColumn,
      endColumn,
      style: {
        backgroundColor: active ? 'rgba(249, 115, 22, 0.46)' : 'rgba(250, 204, 21, 0.32)',
        borderRadius: '2px'
      }
    })
  }
  return highlights
}

/**
 * 把搜索结果映射为带 columnHighlights 的代码行（当前选中行追加行背景与更强的命中色）。
 */
export function applySearchHighlights<T extends RawCodeLine>(
  lines: readonly T[],
  results: readonly SearchResult[],
  activeResultIndex: number
): T[] {
  const matchByLineId = new Map<string, { matches: [number, number][]; active: boolean }>()
  results.forEach((result, index) => {
    matchByLineId.set(result.line.id, { matches: result.matches, active: index === activeResultIndex })
  })

  return lines.map((line) => {
    const hit = matchByLineId.get(line.id)
    if (!hit) return line
    return {
      ...line,
      meta: {
        ...line.meta,
        columnHighlights: matchesToColumnHighlights(hit.matches, hit.active),
        ...(hit.active ? { bgColor: 'rgba(251, 146, 60, 0.14)' } : {})
      }
    }
  })
}

export const searchScenario: CodeViewerScenario = {
  id: 'search',
  title: '代码搜索与列高亮',
  summary: '关键字 / 正则 / 大小写 / 全词匹配，防抖搜索、命中计数、上下跳转与结果列表定位。',
  description:
    '输入关键字试试搜索 priority 或 TaskQueue。所有命中行应用列高亮，当前选中结果额外显示行背景；点击结果列表任意一行即可平滑定位到对应代码。',
  tags: ['搜索', '交互', '列高亮'],
  presetId: 'js-queue',
  language: 'javascript',
  theme: CodeViewerTheme.Github,
  size: 'medium',
  plugins: [LineNumberPlugin, SyntaxHighlightPlugin, ColumnHighlightPlugin, LineBgColorPlugin],
  showInPlayground: true,
  usageSnippet: `import { ref } from 'vue'
import { CodeViewer, searchCodeLines, type SearchResult } from '@belos-street/code-viewer'
import {
  LineNumberPlugin,
  ColumnHighlightPlugin,
  LineBgColorPlugin
} from '@belos-street/code-viewer/plugin'

const viewerRef = ref<InstanceType<typeof CodeViewer> | null>(null)
const results = ref<SearchResult[]>([])

function runSearch(keyword: string) {
  // 方式一：直接调用组件暴露的 search
  results.value = viewerRef.value?.search({ keyword, wholeWord: false }) ?? []
  // 方式二（纯函数）：searchCodeLines(codeLines, { keyword })
  if (results.value[0]) viewerRef.value?.scrollToLine(results.value[0].line.index)
}`
}
