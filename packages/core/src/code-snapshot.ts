import type { RawCodeLine } from './types'

/**
 * 生成适配层用于变更检测的行快照（纯数据引用，不深遍历 VNode / ReactNode）。
 * Vue 与 React 适配层共用，避免新增 meta 字段时两端不同步。
 */
export function getCodeLinesSnapshot(code: readonly RawCodeLine[]): unknown[] {
  const snapshot: unknown[] = []
  for (const line of code) {
    snapshot.push(
      line.id,
      line.content,
      line.meta?.boxHeight,
      line.meta?.boxEstimatedHeight,
      line.meta?.boxData,
      line.meta?.boxHeightMultiplier,
      line.meta?.bgColor,
      line.meta?.boxContent,
      line.meta?.columnHighlights,
      Boolean(line.meta?.hideLineNumber),
      Boolean(line.meta?.disableSyntaxHighlight)
    )
  }
  return snapshot
}

/** 逐项 Object.is 浅比较，用于快照与 plugins 元素引用比较 */
export function shallowEqualArray(a: readonly unknown[], b: readonly unknown[]): boolean {
  if (a.length !== b.length) return false
  for (let index = 0; index < a.length; index += 1) {
    if (!Object.is(a[index], b[index])) return false
  }
  return true
}
