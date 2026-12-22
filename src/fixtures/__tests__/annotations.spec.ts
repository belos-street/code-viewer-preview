import { describe, expect, it } from 'vitest'
import { computeDefectGroupBoxHeight, resolveAnnotations } from '../annotations'
import type { DefectSpec } from '../../scenarios/types'

const makeSpec = (overrides: Partial<DefectSpec> = {}): DefectSpec => ({
  id: 'spec-1',
  severity: 'error',
  lineNumber: 1,
  target: 'password',
  title: '标题',
  description: '描述',
  suggestion: '建议',
  ...overrides
})

describe('resolveAnnotations 标注定位器（纯函数）', () => {
  it('字符串 target 精确包裹完整目标（含右引号）', () => {
    const source = "const token = 'admin123'\nconst other = 1"
    const { lineMetas, resolved, unresolved } = resolveAnnotations(source, [
      makeSpec({ lineMatch: 'token =', target: "'admin123'", lineNumber: 99 })
    ])

    expect(unresolved).toHaveLength(0)
    expect(resolved).toHaveLength(1)
    const item = resolved[0]
    expect(item.lineNumber).toBe(1)
    const targetLine = source.split('\n')[item.lineNumber - 1]
    expect(targetLine.slice(item.startColumn, item.endColumn)).toBe("'admin123'")
    expect(item.matchedText).toBe("'admin123'")

    expect(lineMetas).toHaveLength(1)
    expect(lineMetas[0].lineNumber).toBe(1)
    expect(lineMetas[0].meta.columnHighlights?.[0]).toMatchObject({
      startColumn: item.startColumn,
      endColumn: item.endColumn
    })
    expect(typeof lineMetas[0].meta.boxHeight).toBe('number')
    expect(lineMetas[0].meta.boxHeight).toBeGreaterThan(0)
    expect('boxContent' in lineMetas[0].meta).toBe(false)
  })

  it('occurrence 指定第 N 次出现位置', () => {
    const source = 'password = password + password'
    const first = resolveAnnotations(source, [makeSpec({ target: 'password', occurrence: 1 })]).resolved[0]
    const third = resolveAnnotations(source, [makeSpec({ target: 'password', occurrence: 3 })]).resolved[0]
    expect(first.startColumn).toBe(0)
    expect(third.startColumn).toBe(22)
    expect(third.matchedText).toBe('password')
  })

  it('RegExp target 按 match[0].length 计算列宽并跳过零宽正则', () => {
    const source = 'const userName = value'
    const hit = resolveAnnotations(source, [makeSpec({ target: /user[A-Za-z]+/ })]).resolved[0]
    expect(hit.matchedText).toBe('userName')
    expect(source.slice(hit.startColumn, hit.endColumn)).toBe('userName')

    const zeroWidth = resolveAnnotations(source, [
      makeSpec({ id: 'zw-1', target: /^/ }),
      makeSpec({ id: 'zw-2', target: /x*/g }),
      makeSpec({ id: 'str-empty', target: '' })
    ])
    expect(zeroWidth.resolved).toHaveLength(0)
    expect(zeroWidth.unresolved.map((item) => item.id)).toEqual(['zw-1', 'zw-2', 'str-empty'])
    expect(zeroWidth.lineMetas).toHaveLength(0)
  })

  it('lineMatch 优先于 lineNumber 且在顶部插入代码行后跟随移动到新行号', () => {
    const spec = makeSpec({ lineMatch: 'targetFunction(', target: 'targetFunction', lineNumber: 2 })
    const original = resolveAnnotations('line A\ntargetFunction()\nline C', [spec])
    expect(original.resolved[0].lineNumber).toBe(2)

    const edited = resolveAnnotations('// added 1\n// added 2\nline A\ntargetFunction()\nline C', [spec])
    expect(edited.resolved[0].lineNumber).toBe(4)
    expect(edited.lineMetas[0].lineNumber).toBe(4)

    const regexLineMatch = resolveAnnotations('foo\nconst targetValue = 1\nbar', [
      makeSpec({ lineMatch: /targetValue/g, target: /targetValue/ })
    ])
    expect(regexLineMatch.resolved[0].lineNumber).toBe(2)
  })

  it('lineMatch 未提供或未命中时回退合法 lineNumber，越界行号进入 unresolved', () => {
    const fallback = resolveAnnotations('aaa\nbbb target\nccc', [makeSpec({ lineNumber: 2, lineMatch: 'missing', target: 'target' })])
    expect(fallback.unresolved).toHaveLength(0)
    expect(fallback.resolved[0].lineNumber).toBe(2)

    const fallbackOnly = resolveAnnotations('aaa\nbbb target', [makeSpec({ lineNumber: 2, target: 'target' })])
    expect(fallbackOnly.resolved[0].lineNumber).toBe(2)

    const outOfRange = resolveAnnotations('only one line', [
      makeSpec({ id: 'too-big', lineNumber: 99 }),
      makeSpec({ id: 'zero', lineNumber: 0 }),
      makeSpec({ id: 'neg', lineNumber: -3 })
    ])
    expect(outOfRange.resolved).toHaveLength(0)
    expect(outOfRange.unresolved.map((item) => item.id)).toEqual(['too-big', 'zero', 'neg'])
    expect(outOfRange.lineMetas).toHaveLength(0)
  })

  it('目标被删除时进入 unresolved 且不产错位 meta，其余命中行正常合并多缺陷高度', () => {
    const specs = [
      makeSpec({ id: 'd1', lineMatch: 'alpha', target: 'alpha', severity: 'warning' }),
      makeSpec({ id: 'd2', lineMatch: 'alpha', target: 'beta', severity: 'error' }),
      makeSpec({ id: 'gone', lineMatch: 'line2', target: 'gamma' })
    ]
    const result = resolveAnnotations('alpha beta\nline2-deleted', specs)
    expect(result.resolved.map((item) => item.id)).toEqual(['d1', 'd2'])
    expect(result.unresolved.map((item) => item.id)).toEqual(['gone'])
    expect(result.lineMetas).toHaveLength(1)
    expect(result.lineMetas[0].meta.columnHighlights).toHaveLength(2)
    expect(result.lineMetas[0].meta.boxHeight).toBe(computeDefectGroupBoxHeight(result.resolved))
    expect(result.lineMetas[0].meta.severity).toBe('error')
  })
})
