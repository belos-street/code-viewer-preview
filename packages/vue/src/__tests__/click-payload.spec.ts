import { afterEach, describe, expect, it, vi } from 'vitest'
import type { CodeLine, ColumnHighlight, LineViewModel } from '@belos-street/code-viewer-core'
import { createCodeClickPayload } from '../click-payload'

const text = 'const password = "admin123"'
const style = { backgroundColor: 'rgba(255,0,0,0.2)' }

const makeLine = (meta?: CodeLine['meta']): CodeLine => ({
  id: 'l1',
  index: 1,
  content: text,
  ...(meta ? { meta } : {})
})

const makeViewModel = (columnHighlights?: ColumnHighlight[]): LineViewModel => ({
  id: 'l1',
  index: 1,
  content: text,
  ...(columnHighlights ? { columnHighlights } : {})
})

const setupLineContentEl = (lineText = text) => {
  const el = document.createElement('div')
  el.className = 'line-content'
  const textNode = document.createTextNode(lineText)
  el.appendChild(textNode)
  document.body.appendChild(el)
  return { el, textNode }
}

const mockCaretRangeFromPoint = (startContainer: Node | null, startOffset = 0) => {
  Object.defineProperty(document, 'caretRangeFromPoint', {
    configurable: true,
    value: vi.fn(() => {
      if (!startContainer) return null
      const range = document.createRange()
      range.setStart(startContainer, startOffset)
      return range
    })
  })
}

afterEach(() => {
  vi.restoreAllMocks()
  Reflect.deleteProperty(document, 'caretRangeFromPoint')
  Reflect.deleteProperty(document, 'caretPositionFromPoint')
  document.body.innerHTML = ''
})

describe('createCodeClickPayload 点击负载构造', () => {
  it('caret 在 lineContentEl 内时按 Range 文本长度计算列偏移', () => {
    const { el, textNode } = setupLineContentEl()
    mockCaretRangeFromPoint(textNode, 6)

    const payload = createCodeClickPayload(makeLine(), undefined, el, { clientX: 30, clientY: 40 })
    expect(payload.column).toBe(6)
    expect(payload.lineId).toBe('l1')
    expect(payload.lineNumber).toBe(1)
    expect(payload.content).toBe(text)
  })

  it('支持回退 caretPositionFromPoint', () => {
    const { el, textNode } = setupLineContentEl()
    Reflect.deleteProperty(document, 'caretRangeFromPoint')
    Object.defineProperty(document, 'caretPositionFromPoint', {
      configurable: true,
      value: vi.fn(() => ({ offsetNode: textNode, offset: 10 }))
    })

    const payload = createCodeClickPayload(makeLine(), undefined, el, { clientX: 0, clientY: 0 })
    expect(payload.column).toBe(10)
  })

  it('caret 缺失或节点不在 lineContentEl 内时回退为行文本长度', () => {
    const { el } = setupLineContentEl()
    mockCaretRangeFromPoint(null)
    expect(createCodeClickPayload(makeLine(), undefined, el, { clientX: 0, clientY: 0 }).column).toBe(text.length)

    mockCaretRangeFromPoint(document.body, 0)
    expect(createCodeClickPayload(makeLine(), undefined, el, { clientX: 0, clientY: 0 }).column).toBe(text.length)

    Reflect.deleteProperty(document, 'caretRangeFromPoint')
    expect(createCodeClickPayload(makeLine(), undefined, el, { clientX: 0, clientY: 0 }).column).toBe(text.length)
  })

  it('Range.setEnd 抛异常时捕获并回退为行文本长度', () => {
    const { el, textNode } = setupLineContentEl()
    mockCaretRangeFromPoint(textNode, 5)
    vi.spyOn(Range.prototype, 'setEnd').mockImplementation(() => {
      throw new Error('invalid offset')
    })

    const payload = createCodeClickPayload(makeLine(), undefined, el, { clientX: 1, clientY: 2 })
    expect(payload.column).toBe(text.length)
  })

  it('优先使用 viewModel.columnHighlights 匹配区间，空数组也覆盖 meta 高亮', () => {
    const { el, textNode } = setupLineContentEl()
    mockCaretRangeFromPoint(textNode, 7)
    const metaHighlights: ColumnHighlight[] = [{ startColumn: 0, endColumn: 3, style }]
    const vmHighlights: ColumnHighlight[] = [{ startColumn: 6, endColumn: 14, style }]

    const fromVm = createCodeClickPayload(
      makeLine({ columnHighlights: metaHighlights }),
      makeViewModel(vmHighlights),
      el,
      { clientX: 1, clientY: 2 }
    )
    expect(fromVm.matchedRange).toEqual({ startColumn: 6, endColumn: 14 })

    const emptyVmHighlights = createCodeClickPayload(
      makeLine({ columnHighlights: metaHighlights }),
      makeViewModel([]),
      el,
      { clientX: 1, clientY: 2 }
    )
    expect(emptyVmHighlights.matchedRange).toBeUndefined()

    const fromMeta = createCodeClickPayload(
      makeLine({ columnHighlights: metaHighlights }),
      makeViewModel(undefined),
      el,
      { clientX: 1, clientY: 2 }
    )
    expect(fromMeta.column).toBe(7)
    expect(fromMeta.matchedRange).toBeUndefined()

    mockCaretRangeFromPoint(textNode, 1)
    const metaMatched = createCodeClickPayload(
      makeLine({ columnHighlights: metaHighlights }),
      undefined,
      el,
      { clientX: 1, clientY: 2 }
    )
    expect(metaMatched.matchedRange).toEqual({ startColumn: 0, endColumn: 3 })
  })

  it('原样透传点击视口坐标与行 meta', () => {
    const { el, textNode } = setupLineContentEl()
    mockCaretRangeFromPoint(textNode, 0)
    const meta = { findingId: 'F-42', severity: 'error' }

    const payload = createCodeClickPayload(makeLine(meta), undefined, el, { clientX: 128, clientY: 256 })
    expect(payload.position).toEqual({ x: 128, y: 256 })
    expect(payload.meta).toBe(meta)
  })
})
