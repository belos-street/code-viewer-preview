import { StrictMode, createRef } from 'react'
import { act, cleanup, fireEvent, render } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  CodeViewerTheme,
  type CodeClickPayload,
  type LineBoxRenderProps,
  type Plugin,
  type ProcessedResult,
  type RawCodeLine
} from '../index'
import {
  ColumnHighlightPlugin,
  LineBgColorPlugin,
  LineNumberPlugin,
  SyntaxHighlightPlugin
} from '../plugin'
import { CodeViewer, type CodeViewerHandle } from '../code-viewer'

const makeCode = (count: number, prefix = 'const value'): RawCodeLine[] =>
  Array.from({ length: count }, (_, index) => ({
    id: `l${index + 1}`,
    content: `${prefix}${index + 1} = ${index + 1}`
  }))

const flushAsync = async () => {
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 0))
    await new Promise((resolve) => setTimeout(resolve, 0))
  })
}

describe('CodeViewer (React adapter)', () => {
  let originalClientHeight: PropertyDescriptor | undefined
  let mockClientHeight = 210

  beforeEach(() => {
    originalClientHeight = Object.getOwnPropertyDescriptor(Element.prototype, 'clientHeight')
    mockClientHeight = 210
    Object.defineProperty(Element.prototype, 'clientHeight', {
      configurable: true,
      get() {
        return mockClientHeight
      }
    })
  })

  afterEach(() => {
    cleanup()
    vi.restoreAllMocks()
    vi.unstubAllGlobals()
    if (originalClientHeight) {
      Object.defineProperty(Element.prototype, 'clientHeight', originalClientHeight)
    }
  })

  it('挂载渲染基础行 DOM class、data-theme、行高占位与根字号', async () => {
    const { container } = render(<CodeViewer code={makeCode(3)} />)
    await flushAsync()

    const root = container.querySelector('.code-viewer') as HTMLElement
    expect(root.getAttribute('data-theme')).toBe('vscode')
    expect(root.style.fontSize).toBe('14px')
    expect(container.querySelectorAll('.view-line')).toHaveLength(3)
    expect(container.querySelectorAll('.view-line-content')).toHaveLength(3)
    expect(container.querySelector('.line-content')?.textContent).toBe('const value1 = 1')
    expect(container.querySelector('.line-number')).toBeNull()
    expect((container.querySelector('.view-scroll-placeholder') as HTMLElement).style.height).toBe('63px')
  })

  it('Token[] 渲染 class、内联 style、data-* 属性，列高亮切分文本流并保留 token 属性', async () => {
    const tokensPlugin: Plugin = {
      ...SyntaxHighlightPlugin,
      name: 'token-stub',
      processedLines: (context): ProcessedResult => {
        const result: ProcessedResult = {}
        for (const line of context.visibleLines) {
          result[line.id] = [
            {
              container: 'line-content',
              pluginName: 'token-stub',
              content: [
                { text: 'const', className: 'token keyword', style: { color: 'rgb(1, 2, 3)' }, data: { tokenRole: 'kw' } },
                { text: line.content.slice(5) }
              ]
            }
          ]
        }
        return result
      }
    }
    const { container } = render(
      <CodeViewer
        code={[{ id: 'l1', content: 'const foo = 1', meta: { columnHighlights: [{ startColumn: 6, endColumn: 9, style: { backgroundColor: 'rgba(255,0,0,0.2)' } }] } }]}
        plugins={[ColumnHighlightPlugin, tokensPlugin]}
      />
    )
    await flushAsync()

    const token = container.querySelector('.token.keyword') as HTMLElement
    const highlight = container.querySelector('.column-highlight') as HTMLElement
    expect(token.textContent).toBe('const')
    expect(token.getAttribute('data-token-role')).toBe('kw')
    expect(token.style.color).toBe('rgb(1, 2, 3)')
    expect(highlight.textContent).toBe('foo')
    expect(highlight.style.left).toBe('')
    expect(highlight.style.width).toBe('')
    expect(highlight.style.backgroundColor).toBe('rgba(255, 0, 0, 0.2)')
    expect(container.querySelector('.line-content')?.textContent).toBe('const foo = 1')
  })

  it('props 受控更新：code / language / theme / size / plugins 均响应且切 theme 不重分词', async () => {
    const highlightSpy = vi.fn((context: Parameters<typeof SyntaxHighlightPlugin.processedLines>[0]) =>
      SyntaxHighlightPlugin.processedLines(context)
    )
    const trackedSyntax: Plugin = { ...SyntaxHighlightPlugin, processedLines: highlightSpy }
    const codeA = [{ id: 'l1', content: 'const value = 1' }]
    const codeB = [
      { id: 'l1', content: 'const value = 1' },
      { id: 'l2', content: 'const other = 2' }
    ]
    const { container, rerender } = render(
      <CodeViewer code={codeA} plugins={[LineNumberPlugin, trackedSyntax]} language="javascript" theme={CodeViewerTheme.VSCode} size="medium" />
    )
    await flushAsync()
    expect(container.querySelector('.token.keyword')?.textContent).toBe('const')
    expect(container.querySelector('.line-number')?.textContent).toBe('1')
    const callsBefore = highlightSpy.mock.calls.length

    rerender(
      <CodeViewer code={codeA} plugins={[LineNumberPlugin, trackedSyntax]} language="javascript" theme={CodeViewerTheme.GithubDark} size="medium" />
    )
    await flushAsync()

    expect((container.querySelector('.code-viewer') as HTMLElement).getAttribute('data-theme')).toBe('github-dark')
    expect(highlightSpy.mock.calls.length).toBe(callsBefore)

    rerender(
      <CodeViewer code={codeB} plugins={[LineNumberPlugin, trackedSyntax]} language="javascript" theme={CodeViewerTheme.GithubDark} size="large" />
    )
    await flushAsync()
    expect(container.querySelectorAll('.view-line')).toHaveLength(2)
    expect(container.querySelector('.line-number')?.textContent).toBe('1')
    expect(container.querySelectorAll('.line-number')[1]?.textContent).toBe('2')
    expect((container.querySelectorAll('.view-line')[0] as HTMLElement).style.height).toBe('24px')
    expect((container.querySelector('.code-viewer') as HTMLElement).style.fontSize).toBe('16px')

    rerender(<CodeViewer code={codeB} plugins={[]} language="python" theme={CodeViewerTheme.GithubDark} size="large" />)
    await flushAsync()
    expect(container.querySelector('.line-number')).toBeNull()
  })

  it('maxCacheSize 小于可见行数时仍完整渲染所有可见行，不丢失行号/高亮', async () => {
    const { container } = render(
      <CodeViewer
        code={makeCode(3)}
        plugins={[LineNumberPlugin, SyntaxHighlightPlugin]}
        language="javascript"
        maxCacheSize={1}
      />
    )
    await flushAsync()

    expect(container.querySelectorAll('.view-line')).toHaveLength(3)
    expect(Array.from(container.querySelectorAll('.line-number')).map((el) => el.textContent)).toEqual(['1', '2', '3'])
    expect(container.querySelectorAll('.token.keyword').length).toBeGreaterThan(0)
    expect(Array.from(container.querySelectorAll('.line-content')).map((el) => el.textContent)).toEqual([
      'const value1 = 1',
      'const value2 = 2',
      'const value3 = 3'
    ])
  })

  it('声明式 renderBox 直接消费纯数据 meta.boxData，boxData 引用替换后自动刷新', async () => {
    const makeLines = (tags: string[]): RawCodeLine[] => [
      { id: 'l1', content: 'line one', meta: { boxData: tags } },
      { id: 'l2', content: 'line two' }
    ]
    const renderBox = (props: LineBoxRenderProps) => {
      const tags = Array.isArray(props.meta.boxData) ? (props.meta.boxData as string[]) : []
      return <div className="react-decl-card" data-owner={props.line.id}>{tags.join(',')}</div>
    }

    const { container, rerender } = render(<CodeViewer code={makeLines(['A1', 'A2'])} renderBox={renderBox} />)
    await flushAsync()

    expect(container.querySelectorAll('.line-box')).toHaveLength(1)
    expect(container.querySelector('.react-decl-card')?.textContent).toBe('A1,A2')
    expect(container.querySelector('.react-decl-card')?.getAttribute('data-owner')).toBe('l1')
    expect((container.querySelector('.line-box') as HTMLElement).style.height).toBe('auto')

    rerender(<CodeViewer code={makeLines(['B9'])} renderBox={renderBox} />)
    await flushAsync()
    expect(container.querySelector('.react-decl-card')?.textContent).toBe('B9')
  })

  it('自动盒子高度通过 ResizeObserver 实测回写 Engine 并推动后续行 top 与总占位', async () => {
    type ObserverRecord = {
      callback: ResizeObserverCallback
      instance: FakeResizeObserver
      observed: Set<Element>
      disconnected: boolean
    }
    const observers: ObserverRecord[] = []

    class FakeResizeObserver {
      private record: ObserverRecord
      constructor(callback: ResizeObserverCallback) {
        this.record = { callback, instance: this, observed: new Set(), disconnected: false }
        observers.push(this.record)
      }
      observe(el: Element) {
        this.record.observed.add(el)
      }
      unobserve(el: Element) {
        this.record.observed.delete(el)
      }
      disconnect() {
        this.record.observed.clear()
        this.record.disconnected = true
      }
    }

    vi.stubGlobal('ResizeObserver', FakeResizeObserver)
    let boxHeight = 140
    const makeRect = (height: number): DOMRect => ({
      x: 0, y: 0, width: 300, height, top: 0, right: 300, bottom: height, left: 0, toJSON: () => ({})
    })
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (this: HTMLElement) {
      return makeRect(this.classList.contains('line-box') ? boxHeight : 21)
    })

    const { container, unmount } = render(
      <CodeViewer
        code={[
          { id: 'l1', content: 'line 1', meta: { boxData: [{ id: 'f1' }] } },
          { id: 'l2', content: 'line 2' }
        ]}
        renderBox={({ line }) => <div className="auto-box">{line.content}</div>}
      />
    )
    await flushAsync()

    const placeholder = container.querySelector('.view-scroll-placeholder') as HTMLElement
    const line1El = container.querySelector('.view-line[data-line-id="l1"]') as HTMLElement
    const line2El = container.querySelector('.view-line[data-line-id="l2"]') as HTMLElement
    const boxEl = container.querySelector('.line-box') as HTMLElement

    expect(line1El.style.height).toBe('161px')
    expect(line2El.style.top).toBe('161px')
    expect(placeholder.style.height).toBe('182px')

    boxHeight = 196
    const boxObserverRecord = observers.find((item) => item.observed.has(boxEl))
    expect(boxObserverRecord).toBeDefined()
    if (!boxObserverRecord) return
    const entries: ResizeObserverEntry[] = [
      { target: boxEl, borderBoxSize: [], contentBoxSize: [], devicePixelContentBoxSize: [], contentRect: makeRect(boxHeight) }
    ]
    act(() => {
      boxObserverRecord.callback(entries, boxObserverRecord.instance)
    })
    await flushAsync()

    expect(line1El.style.height).toBe('217px')
    expect(line2El.style.top).toBe('217px')
    expect(placeholder.style.height).toBe('238px')

    unmount()
    expect(observers.every((item) => item.disconnected)).toBe(true)
  })

  it('boxContent（ReactNode）优先于 renderBox，固定数字 boxHeight 保持像素高度', async () => {
    const { container } = render(
      <CodeViewer
        code={[
          { id: 'l1', content: 'l1', meta: { boxContent: <span className="vnode-node">fixed</span>, boxHeight: 50 } },
          { id: 'l2', content: 'l2', meta: { boxHeight: 40 } }
        ]}
        renderBox={({ line }) => <div className="slot-node">{line.content}</div>}
      />
    )
    await flushAsync()

    const boxes = container.querySelectorAll('.line-box')
    expect(boxes).toHaveLength(2)
    expect(boxes[0].querySelector('.vnode-node')?.textContent).toBe('fixed')
    expect(boxes[0].querySelector('.slot-node')).toBeNull()
    expect((boxes[0] as HTMLElement).style.height).toBe('50px')
    expect(boxes[1].querySelector('.slot-node')).toBeTruthy()
    expect((boxes[1] as HTMLElement).style.height).toBe('40px')
  })

  it('点击 .line-content 触发 onCodeClick 并返回行列、命中区间、坐标与 meta', async () => {
    const onCodeClick = vi.fn()
    const { container } = render(
      <CodeViewer
        code={[{ id: 'l1', content: 'const password = 1', meta: { columnHighlights: [{ startColumn: 6, endColumn: 14, style: {} }], tag: 'auth' } }]}
        onCodeClick={onCodeClick}
      />
    )
    await flushAsync()

    const lineContent = container.querySelector('.line-content') as HTMLElement
    const textNode = lineContent.firstChild as Text
    const range = document.createRange()
    range.setStart(textNode, 8)
    Object.defineProperty(document, 'caretRangeFromPoint', {
      configurable: true,
      value: vi.fn(() => range)
    })

    fireEvent.click(lineContent, { clientX: 120, clientY: 240 })
    expect(onCodeClick).toHaveBeenCalledTimes(1)
    const payload = onCodeClick.mock.calls[0][0] as CodeClickPayload
    expect(payload.lineId).toBe('l1')
    expect(payload.lineNumber).toBe(1)
    expect(payload.column).toBe(8)
    expect(payload.matchedRange).toEqual({ startColumn: 6, endColumn: 14 })
    expect(payload.position).toEqual({ x: 120, y: 240 })
    expect(payload.meta?.tag).toBe('auth')
  })

  it('ref 暴露固定 5 项句柄：pluginManager / scrollToLine / search / updateLinesMeta / refresh', async () => {
    const handleRef = createRef<CodeViewerHandle>()
    const { container } = render(<CodeViewer ref={handleRef} code={makeCode(30, 'const item')} plugins={[LineBgColorPlugin]} />)
    await flushAsync()

    const handle = handleRef.current
    expect(handle).not.toBeNull()
    if (!handle) return
    expect(Object.keys(handle).sort()).toEqual(['pluginManager', 'refresh', 'scrollToLine', 'search', 'updateLinesMeta'].sort())
    expect(handle.pluginManager).toBeDefined()

    const results = handle.search({ keyword: 'item5' })
    expect(results.length).toBeGreaterThanOrEqual(1)

    await act(async () => {
      await handle.updateLinesMeta([{ id: 'l1', meta: { bgColor: '#123456' } }])
    })
    const l1Content = container.querySelector('.view-line[data-line-id="l1"] .view-line-content') as HTMLElement
    expect(l1Content.style.backgroundColor).not.toBe('')

    const scrollSpy = vi.spyOn(HTMLElement.prototype, 'scrollTo')
    handle.scrollToLine(20)
    expect(scrollSpy).toHaveBeenCalled()
    await flushAsync()

    await act(async () => {
      await handle.refresh()
    })
    expect(container.querySelectorAll('.view-line').length).toBeGreaterThan(0)
  })

  it('React StrictMode 双挂载后引擎不被提前销毁，仍能正常渲染与更新', async () => {
    const installSpy = vi.fn()
    const uninstallSpy = vi.fn()
    const base = SyntaxHighlightPlugin
    const strictPlugin: Plugin = {
      ...base,
      name: 'strict-plugin',
      install: async (ctx) => {
        installSpy()
        await base.install?.(ctx)
      },
      uninstall: async (ctx) => {
        uninstallSpy()
        await base.uninstall?.(ctx)
      }
    }

    const { container, rerender } = render(
      <StrictMode>
        <CodeViewer code={[{ id: 'l1', content: 'const strict = 1' }]} plugins={[strictPlugin]} />
      </StrictMode>
    )
    await flushAsync()

    expect(container.querySelector('.view-line')?.getAttribute('data-line-id')).toBe('l1')
    expect(uninstallSpy).not.toHaveBeenCalled()

    rerender(
      <StrictMode>
        <CodeViewer code={[{ id: 'l1', content: 'const changed = 2' }]} plugins={[strictPlugin]} />
      </StrictMode>
    )
    await flushAsync()
    expect(container.querySelector('.line-content')?.textContent).toBe('const changed = 2')
  })

  it('真实卸载（非 StrictMode 模拟）最终卸载插件并清理资源', async () => {
    const uninstallSpy = vi.fn()
    const base = SyntaxHighlightPlugin
    const lifePlugin: Plugin = {
      ...base,
      name: 'life-plugin',
      uninstall: async (ctx) => {
        uninstallSpy()
        await base.uninstall?.(ctx)
      }
    }

    const { unmount } = render(<CodeViewer code={makeCode(2)} plugins={[lifePlugin]} />)
    await flushAsync()
    unmount()
    await new Promise((resolve) => setTimeout(resolve, 0))
    await new Promise((resolve) => setTimeout(resolve, 0))
    expect(uninstallSpy).toHaveBeenCalled()
  })

  it('10000 行大文件下 DOM .view-line 数量有界且总占位高度正确', async () => {
    const { container } = render(<CodeViewer code={makeCode(10000)} />)
    await flushAsync()

    const rendered = container.querySelectorAll('.view-line').length
    expect(rendered).toBeGreaterThan(0)
    expect(rendered).toBeLessThan(100)
    expect((container.querySelector('.view-scroll-placeholder') as HTMLElement).style.height).toBe('210000px')
  })
})
