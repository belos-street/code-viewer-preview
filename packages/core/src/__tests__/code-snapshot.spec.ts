import { describe, expect, it } from 'vitest'
import { getCodeLinesSnapshot, shallowEqualArray } from '../code-snapshot'
import type { RawCodeLine } from '../types'

describe('code snapshot helpers', () => {
  it('getCodeLinesSnapshot 收集行 id、content 与受支持 meta 字段，忽略未知扩展字段', () => {
    const boxContent = { type: 'node' }
    const columnHighlights = [{ startColumn: 0, endColumn: 1, style: { color: 'red' } }]
    const lines: RawCodeLine[] = [
      {
        id: 'l1',
        content: 'const a = 1',
        meta: {
          boxHeight: 'auto',
          boxEstimatedHeight: 60,
          boxData: [{ id: 'd1' }],
          boxHeightMultiplier: 2,
          bgColor: '#fff',
          boxContent,
          columnHighlights,
          hideLineNumber: true,
          disableSyntaxHighlight: true,
          customLabel: 'ignored'
        }
      }
    ]

    expect(getCodeLinesSnapshot(lines)).toEqual([
      'l1',
      'const a = 1',
      'auto',
      60,
      lines[0].meta?.boxData,
      2,
      '#fff',
      boxContent,
      columnHighlights,
      true,
      true
    ])
  })

  it('shallowEqualArray 按 Object.is 比较长度与元素引用', () => {
    const token = { text: 'a' }
    expect(shallowEqualArray([], [])).toBe(true)
    expect(shallowEqualArray([token], [token])).toBe(true)
    expect(shallowEqualArray([token], [{ text: 'a' }])).toBe(false)
    expect(shallowEqualArray([1], [1, 2])).toBe(false)
    expect(shallowEqualArray([Number.NaN], [Number.NaN])).toBe(true)
  })
})
