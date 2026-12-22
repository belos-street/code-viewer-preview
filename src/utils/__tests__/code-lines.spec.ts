import { describe, expect, it } from 'vitest'
import {
  estimateCodeFrameHeight,
  extractWordAt,
  splitSourceToCodeLines,
  toSnippetLines
} from '../code-lines'

describe('code-lines 工具函数', () => {
  it('splitSourceToCodeLines 生成 1 起始 index、默认 l 前缀 id 与完整内容', () => {
    const lines = splitSourceToCodeLines('const a = 1\nconst b = 2\n')
    expect(lines).toEqual([
      { id: 'l1', index: 1, content: 'const a = 1' },
      { id: 'l2', index: 2, content: 'const b = 2' },
      { id: 'l3', index: 3, content: '' }
    ])

    const custom = splitSourceToCodeLines('x\ny', 'row-')
    expect(custom.map((line) => line.id)).toEqual(['row-1', 'row-2'])
  })

  it('toSnippetLines 去除首尾空行并按指定前缀编号，空文本返回空数组', () => {
    const lines = toSnippetLines('\nconst a = 1\nconst b = 2\n', 'u')
    expect(lines).toEqual([
      { id: 'u1', content: 'const a = 1' },
      { id: 'u2', content: 'const b = 2' }
    ])
    expect(toSnippetLines('   \n  ')).toEqual([])
    expect(toSnippetLines('abc')[0]?.id).toBe('doc-1')
  })

  it('estimateCodeFrameHeight 按 21px 行高加 28px 间距估算并受 max 上限约束', () => {
    const threeLines = 'a\nb\nc'
    expect(estimateCodeFrameHeight(threeLines)).toBe(`${3 * 21 + 28}px`)
    expect(estimateCodeFrameHeight('a\nb\nc\nd\ne', 100)).toBe('100px')
    expect(estimateCodeFrameHeight('')).toBe('28px')
  })

  it('extractWordAt 支持词中取值、词尾后一位回溯与分隔符兜底', () => {
    const line = 'const user-name = $token'
    const nameCol = line.indexOf('name') + 1
    expect(extractWordAt(line, nameCol)).toBe('user-name')
    expect(extractWordAt(line, line.indexOf('user-name') + 'user-name'.length)).toBe('user-name')
    expect(extractWordAt(line, nameCol + 4)).toBe('')
    expect(extractWordAt(line, line.indexOf('$token') + 2)).toBe('$token')
    expect(extractWordAt('a + b', 2)).toBe('')
    expect(extractWordAt('', 0)).toBe('')
    expect(extractWordAt('abc', 999)).toBe('abc')
  })
})
