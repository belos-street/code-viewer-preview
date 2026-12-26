import { describe, expect, it } from 'vitest'
import { splitLineContent } from '../line-content'
import type { ColumnHighlight, Token } from '../types'

const joinSegments = (segments: ReturnType<typeof splitLineContent>): string =>
  segments.map((segment) => segment.text).join('')

describe('splitLineContent', () => {
  it('纯文本无高亮时返回单个片段，保留原文', () => {
    expect(splitLineContent('const a = 1')).toEqual([
      { text: 'const a = 1', highlighted: false }
    ])
  })

  it('空内容或空 Token 返回空数组', () => {
    expect(splitLineContent('')).toEqual([])
    expect(splitLineContent([])).toEqual([])
    expect(splitLineContent([{ text: '' }])).toEqual([])
  })

  it('按列区间切分 Token[] 并保留 className / style / data，高亮样式覆盖合并', () => {
    const tokens: Token[] = [
      { text: 'const', className: 'token keyword', style: { color: 'blue' }, data: { scope: 'keyword.js' } },
      { text: ' foo = 1', style: { fontWeight: 600 } }
    ]
    const highlights: ColumnHighlight[] = [
      { startColumn: 2, endColumn: 10, style: { backgroundColor: 'red' } }
    ]
    const segments = splitLineContent(tokens, highlights)

    expect(joinSegments(segments)).toBe('const foo = 1')
    expect(segments).toEqual([
      {
        text: 'co',
        className: 'token keyword',
        style: { color: 'blue' },
        data: { scope: 'keyword.js' },
        highlighted: false
      },
      {
        text: 'nst',
        className: 'token keyword',
        style: { color: 'blue', backgroundColor: 'red' },
        data: { scope: 'keyword.js' },
        highlighted: true
      },
      {
        text: ' foo ',
        style: { fontWeight: 600, backgroundColor: 'red' },
        highlighted: true
      },
      {
        text: '= 1',
        style: { fontWeight: 600 },
        highlighted: false
      }
    ])
  })

  it('中文、Tab、emoji 混合文本按 UTF-16 列号切分且拼接后逐字相等', () => {
    const line = '// 中文\t🙂 const a = 1'
    const startColumn = line.indexOf('const')
    const endColumn = startColumn + 'const'.length
    const segments = splitLineContent(line, [
      { startColumn, endColumn, style: { backgroundColor: 'rgba(1,2,3,0.3)' } }
    ])

    expect(joinSegments(segments)).toBe(line)
    expect(segments.filter((segment) => segment.highlighted)).toEqual([
      {
        text: 'const',
        style: { backgroundColor: 'rgba(1,2,3,0.3)' },
        highlighted: true
      }
    ])
  })

  it('重叠区间按边界切分并按数组顺序合并样式', () => {
    const segments = splitLineContent('abcdefgh', [
      { startColumn: 1, endColumn: 5, style: { backgroundColor: 'red', fontWeight: 500 } },
      { startColumn: 3, endColumn: 7, style: { backgroundColor: 'blue' } }
    ])

    expect(joinSegments(segments)).toBe('abcdefgh')
    expect(segments.map((segment) => [segment.text, segment.highlighted])).toEqual([
      ['a', false],
      ['bc', true],
      ['de', true],
      ['fg', true],
      ['h', false]
    ])
    expect(segments[1].style).toEqual({ backgroundColor: 'red', fontWeight: 500 })
    expect(segments[2].style).toEqual({ backgroundColor: 'blue', fontWeight: 500 })
    expect(segments[3].style).toEqual({ backgroundColor: 'blue' })
  })

  it('越界区间 clamp、空区间与非法数值忽略', () => {
    const segments = splitLineContent('abcd', [
      { startColumn: -5, endColumn: 2, style: { backgroundColor: 'red' } },
      { startColumn: 3, endColumn: 99, style: { backgroundColor: 'blue' } },
      { startColumn: 1, endColumn: 1, style: { backgroundColor: 'green' } },
      { startColumn: Number.NaN, endColumn: 3, style: { backgroundColor: 'yellow' } },
      { startColumn: 5, endColumn: 6, style: { backgroundColor: 'purple' } }
    ])

    expect(joinSegments(segments)).toBe('abcd')
    expect(segments.map((segment) => [segment.text, segment.highlighted])).toEqual([
      ['ab', true],
      ['c', false],
      ['d', true]
    ])
    expect(segments[0].style).toEqual({ backgroundColor: 'red' })
    expect(segments[2].style).toEqual({ backgroundColor: 'blue' })
  })
})
