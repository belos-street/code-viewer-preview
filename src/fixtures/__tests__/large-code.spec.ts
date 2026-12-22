import { describe, expect, it } from 'vitest'
import { generateLargeCode } from '../large-code'

describe('generateLargeCode 确定性大文件生成器', () => {
  it('相同 { count, seed } 两次输出逐行相等，不同 seed 输出不同', () => {
    const a = generateLargeCode({ count: 500, seed: 7 })
    const b = generateLargeCode({ count: 500, seed: 7 })
    const c = generateLargeCode({ count: 500, seed: 8 })
    expect(a.rawLines).toEqual(b.rawLines)
    expect(a.source).toBe(b.source)
    expect(a.source).not.toBe(c.source)
  })

  it.each([1000, 10000, 50000])('count=%i 时行数精确、id 唯一、index 严格递增', (count) => {
    const { rawLines, source } = generateLargeCode({ count, seed: 42 })
    expect(rawLines).toHaveLength(count)
    expect(source.split('\n')).toHaveLength(count)
    expect(new Set(rawLines.map((line) => line.id)).size).toBe(count)
    expect(rawLines.every((line, i) => line.index === i + 1 && line.content.length > 0)).toBe(true)
  })

  it('按 boxEvery 注入有限正像素 boxHeight，其余行不带 boxHeight', () => {
    const boxEvery = 20
    const { rawLines } = generateLargeCode({ count: 200, seed: 42, boxEvery })
    const withBox = rawLines.filter((line) => line.meta?.boxHeight !== undefined)
    const withoutBox = rawLines.filter((line) => line.meta?.boxHeight === undefined)

    expect(withBox).toHaveLength(200 / boxEvery)
    expect(withBox.every((line, i) => line.index === (i + 1) * boxEvery)).toBe(true)
    expect(withBox.every((line) => typeof line.meta?.boxHeight === 'number' && line.meta.boxHeight > 0)).toBe(true)
    expect(withoutBox.every((line) => line.meta?.boxHeight === undefined)).toBe(true)

    const noBoxes = generateLargeCode({ count: 100, boxEvery: 0 })
    expect(noBoxes.rawLines.every((line) => line.meta?.boxHeight === undefined)).toBe(true)
  })
})
