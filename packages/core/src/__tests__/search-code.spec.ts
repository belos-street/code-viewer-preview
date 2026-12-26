import { afterEach, describe, expect, it, vi } from 'vitest'
import { searchCodeLines, type SearchOptions } from '../search-code'
import type { CodeLine } from '../types'

const makeLines = (contents: string[]): CodeLine[] =>
  contents.map((content, index) => ({
    id: `line-${index + 1}`,
    content,
    index: index + 1
  }))

const runSearch = (contents: string[], options: SearchOptions) => searchCodeLines(makeLines(contents), options)

describe('searchCodeLines', () => {
  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('匹配普通关键字并返回单行多匹配的位置偏移', () => {
    const results = runSearch(['foo bar foo', 'nothing'], { keyword: 'foo' })
    expect(results).toHaveLength(1)
    expect(results[0].line.id).toBe('line-1')
    expect(results[0].matches).toEqual([
      [0, 3],
      [8, 11]
    ])
  })

  it('默认忽略大小写，caseSensitive 为 true 时区分大小写', () => {
    const insensitive = runSearch(['foo FOO Foo'], { keyword: 'Foo' })
    expect(insensitive[0].matches).toEqual([
      [0, 3],
      [4, 7],
      [8, 11]
    ])

    const sensitive = runSearch(['foo FOO Foo'], { keyword: 'Foo', caseSensitive: true })
    expect(sensitive[0].matches).toEqual([[8, 11]])
  })

  it('wholeWord 为 true 时只做全词匹配', () => {
    const results = runSearch(['foo food bar foo'], { keyword: 'foo', wholeWord: true })
    expect(results[0].matches).toEqual([
      [0, 3],
      [13, 16]
    ])
  })

  it('useRegex 支持正则匹配与正则 + 大小写组合', () => {
    const numbers = runSearch(['x = 12 + 345'], { keyword: '\\d+', useRegex: true })
    expect(numbers[0].matches).toEqual([
      [4, 6],
      [9, 12]
    ])

    const caseInsensitive = runSearch(['ABC def'], { keyword: '[a-z]+', useRegex: true })
    expect(caseInsensitive[0].matches).toEqual([
      [0, 3],
      [4, 7]
    ])

    const caseSensitive = runSearch(['ABC def'], { keyword: '[a-z]+', useRegex: true, caseSensitive: true })
    expect(caseSensitive[0].matches).toEqual([[4, 7]])
  })

  it('非正则模式下转义正则特殊字符', () => {
    const results = runSearch(['a.b(c) axb(c)'], { keyword: 'a.b(c)' })
    expect(results[0].matches).toEqual([[0, 6]])
  })

  it('非法正则不抛异常、不污染控制台并返回空数组', () => {
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {})
    let results: ReturnType<typeof searchCodeLines> = []
    expect(() => {
      results = runSearch(['abc'], { keyword: '[unclosed', useRegex: true })
    }).not.toThrow()
    expect(results).toEqual([])
    expect(errorSpy).not.toHaveBeenCalled()
  })

  it('maxResults 按行数截断结果', () => {
    const results = runSearch(['hit', 'hit', 'hit'], { keyword: 'hit', maxResults: 2 })
    expect(results.map((item) => item.line.id)).toEqual(['line-1', 'line-2'])
  })

  it('maxResults 为 0 或负数时直接返回空数组', () => {
    expect(runSearch(['hit'], { keyword: 'hit', maxResults: 0 })).toEqual([])
    expect(runSearch(['hit'], { keyword: 'hit', maxResults: -3 })).toEqual([])
  })

  it('空白关键字返回空数组', () => {
    expect(runSearch(['abc'], { keyword: '' })).toEqual([])
    expect(runSearch(['abc'], { keyword: '   ' })).toEqual([])
  })

  it('零宽正则（^ 与 a*）不会死循环且不产生空匹配区间', () => {
    const anchorResults = runSearch(['abc', 'def'], { keyword: '^', useRegex: true })
    expect(anchorResults).toEqual([])

    const starResults = runSearch(['bbb', 'aaa'], { keyword: 'a*', useRegex: true })
    expect(starResults).toHaveLength(1)
    expect(starResults[0].line.id).toBe('line-2')
    expect(starResults[0].matches).toEqual([[0, 3]])
  })
})
