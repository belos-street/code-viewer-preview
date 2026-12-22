import type { ColumnHighlight, PluginMeta } from '@belos-street/code-viewer-core'
import type { DefectSeverity, DefectSpec, ResolvedDefect } from '../scenarios/types'

export const DEFAULT_DEFECT_ITEM_HEIGHT = 108
export const DEFECT_ITEM_GAP = 8
export const DEFECT_BOX_PADDING_Y = 8

export const SEVERITY_RANK: Record<DefectSeverity, number> = {
  error: 4,
  warning: 3,
  info: 2,
  quality: 1
}

export const SEVERITY_PALETTE: Record<
  DefectSeverity,
  { lineBg: string; highlightBg: string; accent: string }
> = {
  error: { lineBg: 'rgba(220, 38, 38, 0.10)', highlightBg: 'rgba(239, 68, 68, 0.30)', accent: '#dc2626' },
  warning: { lineBg: 'rgba(217, 119, 6, 0.11)', highlightBg: 'rgba(245, 158, 11, 0.32)', accent: '#d97706' },
  info: { lineBg: 'rgba(37, 99, 235, 0.10)', highlightBg: 'rgba(59, 130, 246, 0.28)', accent: '#2563eb' },
  quality: { lineBg: 'rgba(100, 116, 139, 0.10)', highlightBg: 'rgba(100, 116, 139, 0.28)', accent: '#64748b' }
}

export type LineMetaEntry = {
  lineNumber: number
  meta: Partial<PluginMeta>
}

export type AnnotationResult = {
  lineMetas: LineMetaEntry[]
  resolved: ResolvedDefect[]
  unresolved: DefectSpec[]
}

/**
 * 计算一组缺陷卡片所需的盒子像素高度（与 DefectBox 的 padding / gap / item 高度严格对齐）。
 */
export function computeDefectGroupBoxHeight(items: ReadonlyArray<{ boxHeight?: number }>): number {
  if (items.length === 0) return 0
  const itemsHeight = items.reduce((sum, item) => sum + (item.boxHeight ?? DEFAULT_DEFECT_ITEM_HEIGHT), 0)
  return itemsHeight + (items.length - 1) * DEFECT_ITEM_GAP + DEFECT_BOX_PADDING_Y * 2
}

const toNonGlobalRegExp = (pattern: RegExp): RegExp => new RegExp(pattern.source, pattern.flags.replace(/g/g, ''))

const lineMatches = (text: string, lineMatch: string | RegExp): boolean => {
  if (typeof lineMatch === 'string') return text.includes(lineMatch)
  return toNonGlobalRegExp(lineMatch).test(text)
}

const findOccurrence = (text: string, target: string, occurrence: number): number => {
  if (!target) return -1
  const nth = Number.isFinite(occurrence) ? Math.max(1, Math.floor(occurrence)) : 1
  let fromIndex = 0
  let found = -1
  for (let i = 0; i < nth; i++) {
    found = text.indexOf(target, fromIndex)
    if (found === -1) return -1
    fromIndex = found + target.length
  }
  return found
}

const locateColumn = (
  text: string,
  target: string | RegExp,
  occurrence: number
): { startColumn: number; endColumn: number; matchedText: string } | undefined => {
  if (typeof target === 'string') {
    const startColumn = findOccurrence(text, target, occurrence)
    if (startColumn === -1 || target.length === 0) return undefined
    return { startColumn, endColumn: startColumn + target.length, matchedText: target }
  }

  const match = toNonGlobalRegExp(target).exec(text)
  if (!match || match[0].length === 0) return undefined
  return { startColumn: match.index, endColumn: match.index + match[0].length, matchedText: match[0] }
}

/**
 * 标注定位器（纯函数，不依赖 Vue）：
 * 优先按 lineMatch 定位首个匹配行，回退 lineNumber；按 target + occurrence 计算真实列区间。
 * 未命中目标或零宽正则进入 unresolved，不产错位 meta。
 */
export function resolveAnnotations(source: string, specs: readonly DefectSpec[]): AnnotationResult {
  const lines = source.split(/\r?\n/)
  const resolved: ResolvedDefect[] = []
  const unresolved: DefectSpec[] = []

  for (const spec of specs) {
    let lineNumber: number | undefined
    if (spec.lineMatch !== undefined) {
      const matchedIndex = lines.findIndex((lineText) => lineMatches(lineText, spec.lineMatch!))
      if (matchedIndex !== -1) lineNumber = matchedIndex + 1
    }
    if (lineNumber === undefined && spec.lineNumber !== undefined) {
      const candidate = Math.floor(spec.lineNumber)
      if (Number.isFinite(candidate) && candidate >= 1 && candidate <= lines.length) {
        lineNumber = candidate
      }
    }

    if (lineNumber === undefined) {
      unresolved.push(spec)
      continue
    }

    const columnRange = locateColumn(lines[lineNumber - 1], spec.target, spec.occurrence ?? 1)
    if (!columnRange) {
      unresolved.push(spec)
      continue
    }

    resolved.push({
      ...spec,
      lineNumber,
      startColumn: columnRange.startColumn,
      endColumn: columnRange.endColumn,
      matchedText: columnRange.matchedText
    })
  }

  const byLine = new Map<number, ResolvedDefect[]>()
  for (const item of resolved) {
    const group = byLine.get(item.lineNumber) || []
    group.push(item)
    byLine.set(item.lineNumber, group)
  }

  const lineMetas: LineMetaEntry[] = Array.from(byLine.entries())
    .sort((a, b) => a[0] - b[0])
    .map(([num, items]) => {
      const sortedBySeverity = [...items].sort((a, b) => SEVERITY_RANK[b.severity] - SEVERITY_RANK[a.severity])
      const topSeverity = sortedBySeverity[0].severity
      const palette = SEVERITY_PALETTE[topSeverity]
      const columnHighlights: ColumnHighlight[] = items.map((item) => ({
        startColumn: item.startColumn,
        endColumn: item.endColumn,
        style: {
          backgroundColor: SEVERITY_PALETTE[item.severity].highlightBg,
          boxShadow: `inset 0 -2px 0 ${SEVERITY_PALETTE[item.severity].accent}`
        }
      }))

      return {
        lineNumber: num,
        meta: {
          bgColor: palette.lineBg,
          columnHighlights,
          boxHeight: computeDefectGroupBoxHeight(items),
          defectIds: items.map((item) => item.id),
          severity: topSeverity
        }
      }
    })

  return { lineMetas, resolved, unresolved }
}
