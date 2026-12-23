import { describe, expect, it } from 'vitest'
import { measureLocalJsTokenizeMs } from '../local-highlight-benchmark'

describe('本地 JS 分词耗时测量', () => {
  it('内置语言返回实测非负毫秒值，未知或未指定语言返回 null', () => {
    const lines = ['const total = 42', 'function add(a, b) { return a + b }']
    const jsMs = measureLocalJsTokenizeMs(lines, 'javascript')
    expect(jsMs).toBeTypeOf('number')
    expect(jsMs).toBeGreaterThanOrEqual(0)
    expect(measureLocalJsTokenizeMs(lines, 'TypeScript')).toBeTypeOf('number')
    expect(measureLocalJsTokenizeMs(lines, 'rust')).toBeNull()
    expect(measureLocalJsTokenizeMs(lines, undefined)).toBeNull()
  })
})
