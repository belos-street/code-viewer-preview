import { describe, expect, it } from 'vitest'
import {
  computeOffsets,
  findLineIndexAtOffset,
  getLineHeight,
  getLineOffset,
  getScrollTopForLine,
  getTotalHeight,
  getVisibleRange,
  isAutoBoxHeight,
  shouldRenderLineBox
} from '../virtual-scroll'
import type { CodeLine, PluginMeta } from '../types'

const withMeta = (meta?: Partial<PluginMeta>) => ({ meta })

describe('virtual-scroll pure functions', () => {
  it('getLineHeight 兼容固定行高与 boxHeightMultiplier，并对非法倍数回退为 0', () => {
    expect(getLineHeight({}, 21)).toBe(21)
    expect(getLineHeight(withMeta({}), 21)).toBe(21)
    expect(getLineHeight(withMeta({ boxHeightMultiplier: 2 }), 21)).toBe(63)
    expect(getLineHeight(withMeta({ boxHeightMultiplier: 1 }), 20)).toBe(40)
    expect(getLineHeight(withMeta({ boxHeightMultiplier: -2 }), 21)).toBe(21)
    expect(getLineHeight(withMeta({ boxHeightMultiplier: Number.NaN }), 21)).toBe(21)
    expect(getLineHeight(withMeta({ boxHeightMultiplier: Number.POSITIVE_INFINITY }), 21)).toBe(21)
  })

  it('getLineHeight 优先使用合法非负 boxHeight，负值与非有限数安全回退到倍数', () => {
    expect(getLineHeight(withMeta({ boxHeight: 120 }), 21)).toBe(141)
    expect(getLineHeight(withMeta({ boxHeight: 100, boxHeightMultiplier: 4 }), 21)).toBe(121)
    expect(getLineHeight(withMeta({ boxHeight: 0, boxHeightMultiplier: 4 }), 21)).toBe(21)

    expect(getLineHeight(withMeta({ boxHeight: -10 }), 21)).toBe(21)
    expect(getLineHeight(withMeta({ boxHeight: -10, boxHeightMultiplier: 1 }), 21)).toBe(42)
    expect(getLineHeight(withMeta({ boxHeight: Number.NaN, boxHeightMultiplier: 2 }), 21)).toBe(63)
    expect(getLineHeight(withMeta({ boxHeight: Number.POSITIVE_INFINITY, boxHeightMultiplier: 2 }), 21)).toBe(63)
    expect(getLineHeight(withMeta({ boxHeight: Number.NEGATIVE_INFINITY }), 21)).toBe(21)
  })

  it('声明式自动高度：未测量时用估算值，实测后优先取实测值且固定数字 boxHeight 不被覆盖', () => {
    expect(getLineHeight(withMeta({ boxHeight: 'auto' }), 21)).toBe(21 + 63)
    expect(getLineHeight(withMeta({ boxData: [{ id: 'a' }] }), 21)).toBe(21 + 63)
    expect(getLineHeight(withMeta({ boxHeight: 'auto', boxEstimatedHeight: 90 }), 21)).toBe(111)
    expect(getLineHeight(withMeta({ boxHeight: 'auto', boxEstimatedHeight: -5 }), 21)).toBe(21 + 63)

    expect(getLineHeight(withMeta({ boxHeight: 'auto' }), 21, 132)).toBe(153)
    expect(getLineHeight(withMeta({ boxData: ['a'] }), 21, 0)).toBe(21)
    expect(getLineHeight(withMeta({ boxHeight: 50 }), 21, 140)).toBe(71)

    expect(isAutoBoxHeight({ boxHeight: 'auto' })).toBe(true)
    expect(isAutoBoxHeight({ boxData: [] })).toBe(true)
    expect(isAutoBoxHeight({ boxData: [], boxHeight: 48 })).toBe(false)
    expect(isAutoBoxHeight({ boxContent: {} })).toBe(false)
    expect(isAutoBoxHeight(undefined)).toBe(false)
  })

  it('shouldRenderLineBox 只在有 VNode、有纯数据 boxData 或有渲染器且显式声明盒子高度时返回 true', () => {
    expect(shouldRenderLineBox({}, true)).toBe(false)
    expect(shouldRenderLineBox({}, false)).toBe(false)
    expect(shouldRenderLineBox(withMeta({ boxContent: { type: 'vnode' } }), false)).toBe(true)
    expect(shouldRenderLineBox(withMeta({ boxData: 0 }), false)).toBe(true)
    expect(shouldRenderLineBox(withMeta({ boxData: [] }), false)).toBe(true)
    expect(shouldRenderLineBox(withMeta({ boxHeight: 'auto' }), false)).toBe(false)
    expect(shouldRenderLineBox(withMeta({ boxHeight: 'auto' }), true)).toBe(true)
    expect(shouldRenderLineBox(withMeta({ boxHeight: 60 }), true)).toBe(true)
    expect(shouldRenderLineBox(withMeta({ boxHeight: 60 }), false)).toBe(false)
  })

  it('computeOffsets 支持按行实测高度回调生成连续不重叠的前缀和', () => {
    const items: Array<{ id: string; meta?: Partial<PluginMeta> }> = [
      { id: 'l1', meta: { boxHeight: 'auto' } },
      { id: 'l2' },
      { id: 'l3', meta: { boxData: { count: 2 } } }
    ]
    const measured: Record<string, number> = { l1: 80, l3: 155 }
    const offsets = computeOffsets(items, 21, (item, defaultHeight) =>
      getLineHeight(item, defaultHeight, measured[item.id])
    )
    expect(offsets).toEqual([0, 101, 122, 298])
    expect(getTotalHeight(offsets)).toBe(298)
  })

  it('固定行高 computeOffsets / getTotalHeight / getLineOffset 直接命中前缀和', () => {
    const items = [{}, {}, {}]
    const offsets = computeOffsets(items, 20)
    expect(offsets).toEqual([0, 20, 40, 60])
    expect(getTotalHeight(offsets)).toBe(60)
    expect(getLineOffset(offsets, 0)).toBe(0)
    expect(getLineOffset(offsets, 2)).toBe(40)
    expect(getLineOffset(offsets, 3)).toBe(60)
    expect(getLineOffset(offsets, -1)).toBe(0)
    expect(getLineOffset(offsets, 99)).toBe(60)
    expect(getTotalHeight([0])).toBe(0)
  })

  it('可变行高 computeOffsets 计算混合前缀和，显式 getItemHeight 优先', () => {
    const items = [
      { id: 'a', content: 'a', index: 1 },
      { id: 'b', content: 'b', index: 2, meta: { boxHeightMultiplier: 1 } },
      { id: 'c', content: 'c', index: 3, meta: { boxHeight: 30, boxHeightMultiplier: 5 } }
    ]
    const offsets = computeOffsets(items, 20)
    expect(offsets).toEqual([0, 20, 60, 110])
    expect(getTotalHeight(offsets)).toBe(110)

    const custom = computeOffsets(items, 20, (_item, defaultHeight) => defaultHeight * 2)
    expect(custom).toEqual([0, 40, 80, 120])
  })

  it('findLineIndexAtOffset 二分边界正确（0、行交界、末尾及越界）', () => {
    const offsets = [0, 21, 42, 100]
    expect(findLineIndexAtOffset(offsets, -10)).toBe(0)
    expect(findLineIndexAtOffset(offsets, 0)).toBe(0)
    expect(findLineIndexAtOffset(offsets, 20.99)).toBe(0)
    expect(findLineIndexAtOffset(offsets, 21)).toBe(1)
    expect(findLineIndexAtOffset(offsets, 41)).toBe(1)
    expect(findLineIndexAtOffset(offsets, 42)).toBe(2)
    expect(findLineIndexAtOffset(offsets, 100)).toBe(2)
    expect(findLineIndexAtOffset(offsets, 999)).toBe(2)
    expect(findLineIndexAtOffset([0], 10)).toBe(0)
  })

  it('getVisibleRange 含 buffer 且不越界', () => {
    const offsets = computeOffsets(new Array(100).fill({}), 21)
    const [start, end] = getVisibleRange(offsets, 210, 105, 2)
    expect(start).toBe(8)
    expect(end).toBe(17)

    const [topStart, topEnd] = getVisibleRange(offsets, 0, 105, 10)
    expect(topStart).toBe(0)
    expect(topEnd).toBe(15)

    const [bottomStart, bottomEnd] = getVisibleRange(offsets, 99999, 105, 10)
    expect(bottomStart).toBeGreaterThanOrEqual(0)
    expect(bottomStart).toBeLessThan(bottomEnd)
    expect(bottomEnd).toBe(100)

    expect(getVisibleRange([0], 0, 100, 5)).toEqual([0, 0])
  })

  it('getVisibleRange 对非有限或负数输入钳制为 0，顶部零视口高度不产生可见行', () => {
    const offsets = [0, 21, 42, 63]
    expect(getVisibleRange(offsets, 0, 0, 0)).toEqual([0, 0])
    expect(getVisibleRange(offsets, -50, 21, -3)).toEqual([0, 1])
    expect(getVisibleRange(offsets, Number.NaN, Number.NaN, Number.NaN)).toEqual([0, 0])
    expect(getVisibleRange(offsets, Number.POSITIVE_INFINITY, 21, 0)).toEqual([0, 1])
    expect(getVisibleRange(offsets, 9999, 21, 0)).toEqual([2, 3])
  })

  it('getScrollTopForLine 对非有限行号与视口高度安全回退', () => {
    const offsets = [0, 21, 42, 63]
    expect(getScrollTopForLine(offsets, Number.NaN, 21)).toBe(0)
    expect(getScrollTopForLine(offsets, 3.8, Number.NaN)).toBe(42)
    expect(getScrollTopForLine(offsets, 2.9, -10)).toBe(21)
  })

  it('getScrollTopForLine 行号与底部滚动位置均正确钳制', () => {
    const offsets = [0, 21, 42, 63, 84]
    expect(getScrollTopForLine(offsets, 1, 42)).toBe(0)
    expect(getScrollTopForLine(offsets, 3, 42)).toBe(42)
    expect(getScrollTopForLine(offsets, 0, 42)).toBe(0)
    expect(getScrollTopForLine(offsets, -5, 42)).toBe(0)
    expect(getScrollTopForLine(offsets, 99, 42)).toBe(42)
    expect(getScrollTopForLine(offsets, 4, 0)).toBe(63)
    expect(getScrollTopForLine(offsets, 4, 100)).toBe(0)
    expect(getScrollTopForLine([0], 3, 40)).toBe(0)
  })

  it('10,000 行混合高度下前缀和、二分查找、可见切片与定位保持有界并记录耗时', () => {
    const rowCount = 10000
    const defaultHeight = 21
    const buffer = 10
    const viewportHeight = 210

    const items: CodeLine[] = Array.from({ length: rowCount }, (_, i) => {
      const line: CodeLine = { id: `l${i + 1}`, content: `const value${i} = ${i}`, index: i + 1 }
      if (i % 25 === 0) {
        line.meta = { boxHeight: 60 + (i % 50), boxHeightMultiplier: 4 }
      } else if (i % 11 === 0) {
        line.meta = { boxHeightMultiplier: 1.5 }
      }
      return line
    })

    const buildStart = performance.now()
    const offsets = computeOffsets(items, defaultHeight)
    const buildMs = performance.now() - buildStart

    expect(offsets).toHaveLength(rowCount + 1)
    expect(getLineHeight(items[0], defaultHeight)).toBe(defaultHeight + Number(items[0].meta?.boxHeight ?? 0))
    for (let i = 0; i < rowCount; i++) {
      expect(offsets[i + 1] - offsets[i]).toBeCloseTo(getLineHeight(items[i], defaultHeight), 8)
    }

    const totalHeight = getTotalHeight(offsets)
    expect(getLineOffset(offsets, 0)).toBe(0)
    expect(getLineOffset(offsets, rowCount)).toBe(totalHeight)

    const lookupStart = performance.now()
    const queryCount = 100000
    const lookupResults = new Int32Array(queryCount)
    for (let q = 0; q < queryCount; q++) {
      lookupResults[q] = findLineIndexAtOffset(offsets, (q * 7919) % totalHeight)
    }
    const lookupMs = performance.now() - lookupStart

    const sliceStart = performance.now()
    let maxSliceLength = 0
    let outOfBoundsCount = 0
    for (let s = 0; s < 10000; s++) {
      const scrollTop = (s / 10000) * totalHeight
      const [start, end] = getVisibleRange(offsets, scrollTop, viewportHeight, buffer)
      const sliceLength = end - start
      maxSliceLength = Math.max(maxSliceLength, sliceLength)
      if (start < 0 || end > rowCount || end < start) outOfBoundsCount++
      const targetScroll = getScrollTopForLine(offsets, end, viewportHeight)
      if (targetScroll < 0 || targetScroll > Math.max(0, totalHeight - viewportHeight)) outOfBoundsCount++
    }
    const sliceMs = performance.now() - sliceStart

    for (let q = 0; q < queryCount; q += 100) {
      const position = (q * 7919) % totalHeight
      const lineIndex = lookupResults[q]
      expect(offsets[lineIndex]).toBeLessThanOrEqual(position)
      expect(offsets[lineIndex + 1]).toBeGreaterThan(position)
    }
    expect(outOfBoundsCount).toBe(0)
    expect(maxSliceLength).toBeLessThanOrEqual(100)

    console.log(
      `[10k benchmark] rows=${rowCount}, totalHeight=${totalHeight}px, maxSliceLength=${maxSliceLength}, ` +
        `buildOffsets=${buildMs.toFixed(2)}ms, 100k binary lookups=${lookupMs.toFixed(2)}ms, ` +
        `10k range+scroll queries=${sliceMs.toFixed(2)}ms`
    )
  })
})
