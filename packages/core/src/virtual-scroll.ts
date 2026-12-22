import type { PluginMeta } from './types'

type LineWithMeta = { meta?: Partial<PluginMeta> }

export const DEFAULT_AUTO_BOX_HEIGHT_ESTIMATE_LINES = 3

const isValidBoxPixels = (value: unknown): value is number =>
  typeof value === 'number' && Number.isFinite(value) && value >= 0

/**
 * 判断盒子是否采用自动高度测量：显式 boxHeight === 'auto'，
 * 或存在 boxData 且未给合法固定像素 boxHeight。
 */
export function isAutoBoxHeight(meta?: Partial<PluginMeta>): boolean {
  if (!meta) return false
  if (meta.boxHeight === 'auto') return true
  return meta.boxData !== undefined && !isValidBoxPixels(meta.boxHeight)
}

/**
 * 判断一行是否渲染行盒子区域：
 * 1. meta.boxContent 真值（兼容既有 VNode / ReactNode 用法）；
 * 2. meta.boxData !== undefined（声明式纯数据载荷）；
 * 3. 调用方提供盒子渲染器（插槽 / renderBox）且行显式指定了 boxHeight（数字或 'auto'）。
 */
export function shouldRenderLineBox(line: LineWithMeta, hasBoxRenderer = false): boolean {
  const meta = line.meta
  if (!meta) return false
  if (meta.boxContent) return true
  if (meta.boxData !== undefined) return true
  return hasBoxRenderer && meta.boxHeight !== undefined
}

/**
 * 计算盒子额外高度（优先级从高到低）：
 * 1. 显式固定像素 meta.boxHeight；
 * 2. 自动高度模式下的实测高度 measuredBoxHeight；
 * 3. 自动高度估算（meta.boxEstimatedHeight 或 defaultHeight × 3）；
 * 4. boxHeightMultiplier 倍数（默认 0）。
 */
export function getBoxExtraHeight(
  meta: Partial<PluginMeta> | undefined,
  defaultHeight: number,
  measuredBoxHeight?: number
): number {
  const fixedBoxHeight = meta?.boxHeight
  if (isValidBoxPixels(fixedBoxHeight)) {
    return fixedBoxHeight
  }

  if (isAutoBoxHeight(meta)) {
    if (isValidBoxPixels(measuredBoxHeight)) {
      return measuredBoxHeight
    }
    const estimatedHeight = meta?.boxEstimatedHeight
    if (isValidBoxPixels(estimatedHeight)) {
      return estimatedHeight
    }
    return defaultHeight * DEFAULT_AUTO_BOX_HEIGHT_ESTIMATE_LINES
  }

  const rawMultiplier = meta?.boxHeightMultiplier
  const safeMultiplier =
    typeof rawMultiplier === 'number' && Number.isFinite(rawMultiplier) ? Math.max(0, rawMultiplier) : 0
  return defaultHeight * safeMultiplier
}

/**
 * 计算行总高度：defaultHeight + 盒子额外高度（规则见 getBoxExtraHeight）。
 */
export function getLineHeight(line: LineWithMeta, defaultHeight: number, measuredBoxHeight?: number): number {
  return defaultHeight + getBoxExtraHeight(line.meta, defaultHeight, measuredBoxHeight)
}

/**
 * 构建前缀和数组 offsets（长度 n + 1）：offsets[i] 为第 i 行（0-based）顶部位置，offsets[n] 为总高度。
 */
export function computeOffsets<T>(
  items: readonly T[],
  defaultHeight: number,
  getItemHeight?: (item: T, defaultHeight: number) => number
): number[] {
  const offsets = new Array<number>(items.length + 1)
  offsets[0] = 0
  for (let i = 0; i < items.length; i++) {
    const height = getItemHeight
      ? getItemHeight(items[i], defaultHeight)
      : getLineHeight(items[i] as LineWithMeta, defaultHeight)
    offsets[i + 1] = offsets[i] + height
  }
  return offsets
}

export function getTotalHeight(offsets: readonly number[]): number {
  return offsets.length > 0 ? offsets[offsets.length - 1] : 0
}

export function getLineOffset(offsets: readonly number[], index: number): number {
  if (offsets.length === 0) return 0
  const safeIndex = Number.isFinite(index) ? Math.trunc(index) : 0
  const clamped = Math.max(0, Math.min(safeIndex, offsets.length - 1))
  return offsets[clamped]
}

/**
 * 二分查找 position 所在行的下标（0-based），结果钳制在 [0, n - 1]。
 * 行交界处（position === offsets[i]）返回第 i 行；末尾及之后返回最后一行下标。
 */
export function findLineIndexAtOffset(offsets: readonly number[], position: number): number {
  const count = offsets.length - 1
  if (count <= 0 || position <= 0) return 0

  let low = 0
  let high = count - 1
  while (low <= high) {
    const mid = Math.floor((low + high) / 2)
    if (offsets[mid] <= position) {
      low = mid + 1
    } else {
      high = mid - 1
    }
  }
  return Math.max(0, Math.min(high, count - 1))
}

/**
 * 计算带 buffer 的可见区间 [start, end)，不越界。
 */
export function getVisibleRange(
  offsets: readonly number[],
  scrollTop: number,
  viewportHeight: number,
  buffer = 0
): [number, number] {
  const count = Math.max(0, offsets.length - 1)
  if (count === 0) return [0, 0]

  const safeScrollTop = Number.isFinite(scrollTop) ? Math.max(0, scrollTop) : 0
  const safeViewportHeight = Number.isFinite(viewportHeight) ? Math.max(0, viewportHeight) : 0
  const safeBuffer = Number.isFinite(buffer) ? Math.max(0, Math.floor(buffer)) : 0

  const firstVisible = findLineIndexAtOffset(offsets, safeScrollTop)
  const endOffset = safeScrollTop + safeViewportHeight
  // 找最后一个顶部位置 < endOffset 的行作为末尾（交界点不额外多吃一行）
  let lastVisibleExclusive = count
  if (endOffset <= offsets[0]) {
    lastVisibleExclusive = 0
  } else if (endOffset < offsets[count]) {
    let low = 0
    let high = count
    while (low < high) {
      const mid = Math.floor((low + high) / 2)
      if (offsets[mid] < endOffset) {
        low = mid + 1
      } else {
        high = mid
      }
    }
    lastVisibleExclusive = low
  }

  const start = Math.max(0, firstVisible - safeBuffer)
  const end = Math.min(count, Math.max(start, lastVisibleExclusive + safeBuffer))
  return [start, end]
}

/**
 * 计算滚动到指定 1-based 行号时的目标 scrollTop，并钳制到 [0, max(0, totalHeight - viewportHeight)]。
 */
export function getScrollTopForLine(
  offsets: readonly number[],
  lineNumber: number,
  viewportHeight = 0
): number {
  const count = Math.max(0, offsets.length - 1)
  if (count === 0) return 0

  const safeLineNumber = Number.isFinite(lineNumber) ? Math.floor(lineNumber) : 1
  const clampedLine = Math.max(1, Math.min(safeLineNumber, count))
  const targetTop = getLineOffset(offsets, clampedLine - 1)
  const safeViewportHeight = Number.isFinite(viewportHeight) ? Math.max(0, viewportHeight) : 0
  const maxScrollTop = Math.max(0, getTotalHeight(offsets) - safeViewportHeight)
  return Math.max(0, Math.min(targetTop, maxScrollTop))
}
