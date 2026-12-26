import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { h, nextTick } from 'vue'
import { mount } from '@vue/test-utils'
import {
  CodeViewerTheme,
  computeOffsets,
  getScrollTopForLine,
  type LineBoxRenderProps,
  type Plugin,
  type PluginContext,
  type ProcessedResult,
  type RawCodeLine
} from '@belos-street/code-viewer-core'
import { ColumnHighlightPlugin, LineBgColorPlugin, LineNumberPlugin, SyntaxHighlightPlugin } from '@belos-street/code-viewer/plugin'
import CodeViewer from '../code-viewer.vue'

const makeCode = (count: number, prefix = 'const value'): RawCodeLine[] =>
  Array.from({ length: count }, (_, i) => ({
    id: `l${i + 1}`,
    content: `${prefix}${i + 1} = ${i + 1}`
  }))

const flushAsync = async () => {
  await new Promise((resolve) => setTimeout(resolve, 0))
  await nextTick()
  await new Promise((resolve) => setTimeout(resolve, 0))
  await nextTick()
}

const normalizeColor = (color: string): string => {
  const el = document.createElement('div')
  el.style.backgroundColor = color
  return el.style.backgroundColor
}

describe('CodeViewer (Vue adapter)', () => {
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
    vi.restoreAllMocks()
    vi.unstubAllGlobals()
    if (originalClientHeight) {
      Object.defineProperty(Element.prototype, 'clientHeight', originalClientHeight)
    }
  })

  it('挂载渲染基础行与 class、data-theme 与行高占位', async () => {
    const wrapper = mount(CodeViewer, {
      props: { code: makeCode(3) }
    })
    await flushAsync()

    expect(wrapper.find('.code-viewer').exists()).toBe(true)
    expect(wrapper.attributes('data-theme')).toBe('vscode')
    expect((wrapper.element as HTMLElement).style.fontSize).toBe('14px')
    expect(wrapper.findAll('.view-line')).toHaveLength(3)
    expect(wrapper.findAll('.view-line-content')).toHaveLength(3)
    expect(wrapper.find('.line-content').text()).toBe('const value1 = 1')
    expect(wrapper.find('.line-number').exists()).toBe(false)
    expect((wrapper.find('.view-scroll-placeholder').element as HTMLElement).style.height).toBe('63px')
  })

  it('替换 code 后文本 / 行号 / 占位高度更新，updateLinesMeta 在新行集合中按 id 正确定位', async () => {
    const wrapper = mount(CodeViewer, {
      props: {
        code: makeCode(3),
        plugins: [LineNumberPlugin, LineBgColorPlugin]
      }
    })
    await flushAsync()

    await wrapper.vm.updateLinesMeta([{ id: 'l2', meta: { bgColor: '#ff0000' } }])
    await flushAsync()
    const l2Box = wrapper.find('.view-line[data-line-id="l2"] .view-line-content').element as HTMLElement
    expect(l2Box.style.backgroundColor).toBe(normalizeColor('#ff0000'))

    const nextCode: RawCodeLine[] = [
      { id: 'l3', content: 'gamma first' },
      { id: 'l1', content: 'alpha moved' },
      { id: 'l4', content: 'new fourth line' }
    ]
    await wrapper.setProps({ code: nextCode })
    await flushAsync()

    expect(wrapper.findAll('.view-line')).toHaveLength(3)
    expect(wrapper.findAll('.line-number').map((el) => el.text())).toEqual(['1', '2', '3'])
    expect(wrapper.findAll('.line-content').map((el) => el.text())).toEqual([
      'gamma first',
      'alpha moved',
      'new fourth line'
    ])
    expect((wrapper.find('.view-scroll-placeholder').element as HTMLElement).style.height).toBe('63px')

    await wrapper.vm.updateLinesMeta([{ id: 'l1', meta: { bgColor: '#0000ff' } }])
    await wrapper.vm.updateLinesMeta([{ id: 'removed-id', meta: { bgColor: '#00ff00' } }])
    await flushAsync()

    const movedL1Box = wrapper.find('.view-line[data-line-id="l1"] .view-line-content').element as HTMLElement
    const firstL3Box = wrapper.find('.view-line[data-line-id="l3"] .view-line-content').element as HTMLElement
    expect(movedL1Box.style.backgroundColor).toBe(normalizeColor('#0000ff'))
    expect(firstL3Box.style.backgroundColor).toBe('')
  })

  it('切换 language 触发 SyntaxHighlightPlugin 按新语言重算 token 类名', async () => {
    const wrapper = mount(CodeViewer, {
      props: {
        code: [{ id: 'l1', content: 'const value = 1' }],
        plugins: [SyntaxHighlightPlugin],
        language: 'javascript'
      }
    })
    await flushAsync()
    expect(wrapper.find('.token.keyword').text()).toBe('const')

    await wrapper.setProps({ language: 'python' })
    await flushAsync()
    expect(wrapper.find('.token.keyword').exists()).toBe(false)
    expect(wrapper.find('.token.identifier').text()).toBe('const')
    expect(wrapper.find('.line-content').text()).toBe('const value = 1')
  })

  it('切换 theme 更新 data-theme 且不重跑分词插件', async () => {
    const highlightSpy = vi.fn((context: PluginContext) => SyntaxHighlightPlugin.processedLines(context))
    const trackedPlugin: Plugin = { ...SyntaxHighlightPlugin, processedLines: highlightSpy }
    const wrapper = mount(CodeViewer, {
      props: {
        code: makeCode(2),
        plugins: [trackedPlugin],
        language: 'javascript',
        theme: CodeViewerTheme.VSCode
      }
    })
    await flushAsync()
    const callsBefore = highlightSpy.mock.calls.length
    expect(callsBefore).toBeGreaterThan(0)

    await wrapper.setProps({ theme: CodeViewerTheme.GithubDark })
    await flushAsync()

    expect(wrapper.attributes('data-theme')).toBe('github-dark')
    expect(highlightSpy.mock.calls.length).toBe(callsBefore)
  })

  it('切换 size 更新根字号、行高与总高度', async () => {
    const wrapper = mount(CodeViewer, {
      props: {
        code: makeCode(4, 'line'),
        size: 'medium'
      }
    })
    await flushAsync()
    expect((wrapper.element as HTMLElement).style.fontSize).toBe('14px')
    expect((wrapper.find('.view-line').element as HTMLElement).style.height).toBe('21px')

    await wrapper.setProps({ size: 'large' })
    await flushAsync()
    expect((wrapper.element as HTMLElement).style.fontSize).toBe('16px')
    const largeLine = wrapper.find('.view-line').element as HTMLElement
    expect(largeLine.style.height).toBe('24px')
    expect(largeLine.style.lineHeight).toBe('24px')
    expect((wrapper.find('.view-scroll-placeholder').element as HTMLElement).style.height).toBe('96px')

    await wrapper.setProps({ size: 'small' })
    await flushAsync()
    expect((wrapper.element as HTMLElement).style.fontSize).toBe('12px')
    expect((wrapper.find('.view-line').element as HTMLElement).style.height).toBe('18px')
  })

  it('动态增删 plugins 时行号与高亮即时出现 / 消失且无残留', async () => {
    const wrapper = mount(CodeViewer, {
      props: {
        code: [{ id: 'l1', content: 'const a = 1' }],
        plugins: [LineNumberPlugin, SyntaxHighlightPlugin],
        language: 'javascript'
      }
    })
    await flushAsync()
    expect(wrapper.findAll('.line-number')).toHaveLength(1)
    expect(wrapper.findAll('.token.keyword').length).toBeGreaterThan(0)

    await wrapper.setProps({ plugins: [SyntaxHighlightPlugin] })
    await flushAsync()
    expect(wrapper.findAll('.line-number')).toHaveLength(0)
    expect(wrapper.findAll('.token.keyword').length).toBeGreaterThan(0)

    await wrapper.setProps({ plugins: [] })
    await flushAsync()
    expect(wrapper.findAll('.line-number')).toHaveLength(0)
    expect(wrapper.findAll('.token.keyword')).toHaveLength(0)
    expect(wrapper.find('.line-content').text()).toBe('const a = 1')
  })

  it('maxCacheSize 小于可见行数时仍完整渲染所有可见行，不丢失行号/高亮且不循环处理', async () => {
    const wrapper = mount(CodeViewer, {
      props: {
        code: makeCode(3),
        plugins: [LineNumberPlugin, SyntaxHighlightPlugin],
        language: 'javascript',
        maxCacheSize: 1
      }
    })
    await flushAsync()

    expect(wrapper.findAll('.view-line')).toHaveLength(3)
    expect(wrapper.findAll('.line-number').map((el) => el.text())).toEqual(['1', '2', '3'])
    expect(wrapper.findAll('.token.keyword').length).toBeGreaterThan(0)
    expect(wrapper.findAll('.line-content').map((el) => el.text())).toEqual([
      'const value1 = 1',
      'const value2 = 2',
      'const value3 = 3'
    ])
  })

  it('外部 pluginManager.registerPlugin / uninstallPlugin 自动刷新视图', async () => {
    const wrapper = mount(CodeViewer, {
      props: { code: makeCode(2, 'value') }
    })
    await flushAsync()
    expect(wrapper.find('.line-number').exists()).toBe(false)

    await wrapper.vm.pluginManager.registerPlugin(LineNumberPlugin)
    await flushAsync()
    expect(wrapper.findAll('.line-number').map((el) => el.text())).toEqual(['1', '2'])

    await wrapper.vm.pluginManager.uninstallPlugin('line-number')
    await flushAsync()
    expect(wrapper.find('.line-number').exists()).toBe(false)
    expect(wrapper.findAll('.line-content').map((el) => el.text())).toEqual(['value1 = 1', 'value2 = 2'])
  })

  it('defineExpose 暴露 5 项 API 且均可用（scrollToLine / search / updateLinesMeta / refresh / pluginManager）', async () => {
    mockClientHeight = 100
    const code = makeCode(50, 'row')
    code[24].content = 'const specialNeedle = 99'
    const wrapper = mount(CodeViewer, {
      props: { code, plugins: [LineNumberPlugin, LineBgColorPlugin], language: 'javascript' }
    })
    await flushAsync()

    expect(wrapper.vm.pluginManager).toBeTruthy()
    expect(typeof wrapper.vm.scrollToLine).toBe('function')
    expect(typeof wrapper.vm.search).toBe('function')
    expect(typeof wrapper.vm.updateLinesMeta).toBe('function')
    expect(typeof wrapper.vm.refresh).toBe('function')

    const results = wrapper.vm.search({ keyword: 'specialNeedle' })
    expect(results).toHaveLength(1)
    expect(results[0].line.id).toBe('l25')

    const scrollToSpy = vi.spyOn(HTMLElement.prototype, 'scrollTo')
    wrapper.vm.scrollToLine(25)
    await flushAsync()
    expect(scrollToSpy).toHaveBeenCalled()
    expect(wrapper.find('.view-line[data-line-id="l25"]').exists()).toBe(true)

    await wrapper.vm.updateLinesMeta([{ id: 'l25', meta: { bgColor: '#123456' } }])
    await flushAsync()
    const targetContent = wrapper.find('.view-line[data-line-id="l25"] .view-line-content').element as HTMLElement
    expect(targetContent.style.backgroundColor).toBe(normalizeColor('#123456'))

    await wrapper.vm.refresh()
    await flushAsync()
    expect(wrapper.find('.view-line[data-line-id="l25"]').exists()).toBe(true)
  })

  it('自定义插件读取数组 context.visibleLines 并返回纯字符串内容', async () => {
    const seenArrayFlags: boolean[] = []
    const customPlugin: Plugin = {
      name: 'upper-case',
      install: () => {},
      uninstall: () => {},
      processedLines(context: PluginContext): ProcessedResult {
        const lines = context.visibleLines
        seenArrayFlags.push(Array.isArray(lines))
        const result: ProcessedResult = {}
        for (const line of lines) {
          result[line.id] = [{ container: 'line-content', content: line.content.toUpperCase(), pluginName: 'upper-case' }]
        }
        return result
      }
    }
    const wrapper = mount(CodeViewer, {
      props: {
        code: [
          { id: 'l1', content: 'hello world' },
          { id: 'l2', content: 'second line' }
        ],
        plugins: [customPlugin]
      }
    })
    await flushAsync()

    expect(seenArrayFlags.length).toBeGreaterThan(0)
    expect(seenArrayFlags.every(Boolean)).toBe(true)
    expect(wrapper.findAll('.line-content').map((el) => el.text())).toEqual(['HELLO WORLD', 'SECOND LINE'])
  })

  it('meta.boxContent 正常渲染 Vue 盒子，boxHeight 优先于倍数并在更新后精确改变行位置', async () => {
    const boxNode = h('div', { class: 'custom-box-inner' }, 'Box detail text')
    const code: RawCodeLine[] = [
      { id: 'l1', content: 'line 1' },
      { id: 'l2', content: 'line 2', meta: { boxContent: boxNode, boxHeight: 60, boxHeightMultiplier: 5 } },
      { id: 'l3', content: 'line 3' },
      { id: 'l4', content: 'line 4' },
      { id: 'l5', content: 'line 5' }
    ]
    mockClientHeight = 100
    const wrapper = mount(CodeViewer, {
      props: { code, plugins: [LineNumberPlugin] }
    })
    await flushAsync()

    const boxEl = wrapper.find('.line-box').element as HTMLElement
    expect(wrapper.find('.custom-box-inner').text()).toBe('Box detail text')
    expect(boxEl.style.height).toBe('60px')

    const line2El = wrapper.find('.view-line[data-line-id="l2"]').element as HTMLElement
    const line3El = wrapper.find('.view-line[data-line-id="l3"]').element as HTMLElement
    expect(line2El.style.height).toBe('81px')
    expect(line3El.style.top).toBe('102px')
    expect((wrapper.find('.view-scroll-placeholder').element as HTMLElement).style.height).toBe('165px')

    await wrapper.vm.updateLinesMeta([{ id: 'l2', meta: { boxHeight: 100 } }])
    await flushAsync()

    expect(wrapper.find('.custom-box-inner').text()).toBe('Box detail text')
    expect(boxEl.style.height).toBe('100px')
    expect(line2El.style.height).toBe('121px')
    expect(line3El.style.top).toBe('142px')
    expect((wrapper.find('.view-scroll-placeholder').element as HTMLElement).style.height).toBe('205px')

    const scrollToSpy = vi.spyOn(HTMLElement.prototype, 'scrollTo')
    wrapper.vm.scrollToLine(3)
    await flushAsync()
    const expectedTop = getScrollTopForLine(
      computeOffsets(
        [
          { meta: undefined },
          { meta: { boxHeight: 100 } },
          { meta: undefined },
          { meta: undefined },
          { meta: undefined }
        ],
        21
      ),
      3,
      100
    )
    expect(scrollToSpy).toHaveBeenCalledWith(expect.objectContaining({ top: expectedTop }))
    expect(wrapper.find('.view-line[data-line-id="l3"]').exists()).toBe(true)
  })

  it('2000 行时 DOM 只渲染可视区 + buffer 行，滚动后切片移动', async () => {
    const wrapper = mount(CodeViewer, {
      props: { code: makeCode(2000, 'line') }
    })
    await flushAsync()

    const initialRendered = wrapper.findAll('.view-line')
    expect(initialRendered.length).toBeLessThan(100)
    expect(initialRendered[0].attributes('data-line-id')).toBe('l1')
    expect((wrapper.find('.view-scroll-placeholder').element as HTMLElement).style.height).toBe(`${2000 * 21}px`)

    const scroller = wrapper.find('.code-viewer-content').element as HTMLElement
    scroller.scrollTop = 21000
    scroller.dispatchEvent(new Event('scroll'))
    await new Promise((resolve) => setTimeout(resolve, 20))
    await nextTick()

    const scrolledRendered = wrapper.findAll('.view-line')
    expect(scrolledRendered.length).toBeLessThan(100)
    const firstIndex = Number(scrolledRendered[0].attributes('data-line-id')?.slice(1))
    expect(firstIndex).toBeGreaterThan(950)
    expect(firstIndex).toBeLessThan(1001)
  })

  it('theme 传入自定义字符串时原样设置到根元素 data-theme', async () => {
    const wrapper = mount(CodeViewer, {
      props: { code: makeCode(2), theme: 'my-custom-skin' }
    })
    await flushAsync()
    expect(wrapper.attributes('data-theme')).toBe('my-custom-skin')

    await wrapper.setProps({ theme: CodeViewerTheme.DraculaDark })
    await flushAsync()
    expect(wrapper.attributes('data-theme')).toBe('dracula-dark')
  })

  it('插件返回带 style 与 data 字段的 Token 时透传到真实 DOM span 属性', async () => {
    const tokenPlugin: Plugin = {
      name: 'rich-token',
      install: () => {},
      uninstall: () => {},
      processedLines: () => ({
        l1: [
          {
            container: 'line-content',
            pluginName: 'rich-token',
            content: [
              {
                text: 'keywordWord',
                className: 'token custom',
                style: { color: 'rgb(255, 0, 170)' },
                data: { kind: 'keyword', findingId: 'f-1' }
              }
            ]
          }
        ]
      })
    }
    const wrapper = mount(CodeViewer, {
      props: { code: [{ id: 'l1', content: 'keywordWord' }], plugins: [tokenPlugin] }
    })
    await flushAsync()

    const span = wrapper.find('.line-content span[data-kind="keyword"]')
    expect(span.exists()).toBe(true)
    expect(span.attributes('data-finding-id')).toBe('f-1')
    expect(span.classes()).toContain('token')
    expect((span.element as HTMLElement).style.color).toBe('rgb(255, 0, 170)')
    expect(span.text()).toBe('keywordWord')
  })

  it('点击代码文本触发 code-click 并携带精确行列号、命中区间、坐标与 meta；点行号不触发', async () => {
    const code = [
      {
        id: 'l1',
        content: 'const hello = world',
        meta: {
          findingId: 'SEC-42',
          columnHighlights: [{ startColumn: 6, endColumn: 11, style: { backgroundColor: '#ff0' } }]
        }
      }
    ]
    const wrapper = mount(CodeViewer, {
      props: { code, plugins: [LineNumberPlugin, ColumnHighlightPlugin] }
    })
    await flushAsync()

    const lineContentEl = wrapper.find('.line-content').element as HTMLElement
    const highlightEl = lineContentEl.querySelector('.column-highlight') as HTMLElement
    expect(highlightEl.textContent).toBe('hello')
    expect(highlightEl.style.left).toBe('')
    expect(highlightEl.style.width).toBe('')
    expect(highlightEl.style.backgroundColor).toBe('rgb(255, 255, 0)')
    const textNode = highlightEl.firstChild as Text
    expect(textNode).toBeTruthy()

    const originalCaret = (document as Document & { caretRangeFromPoint?: unknown }).caretRangeFromPoint
    Object.defineProperty(document, 'caretRangeFromPoint', {
      configurable: true,
      value: (x: number, y: number) => {
        void x
        void y
        return { startContainer: textNode, startOffset: 2, endContainer: textNode, endOffset: 2 }
      }
    })

    try {
      lineContentEl.dispatchEvent(new MouseEvent('click', { bubbles: true, clientX: 123, clientY: 456 }))
      await nextTick()

      const emitted = wrapper.emitted('code-click')
      expect(emitted).toHaveLength(1)
      const payload = emitted![0][0] as {
        lineId: string
        lineNumber: number
        column: number
        content: string
        matchedRange?: { startColumn: number; endColumn: number }
        position: { x: number; y: number }
        meta?: Record<string, unknown>
      }
      expect(payload.lineId).toBe('l1')
      expect(payload.lineNumber).toBe(1)
      expect(payload.column).toBe(8)
      expect(payload.content).toBe('const hello = world')
      expect(payload.matchedRange).toEqual({ startColumn: 6, endColumn: 11 })
      expect(payload.position).toEqual({ x: 123, y: 456 })
      expect(payload.meta?.findingId).toBe('SEC-42')

      const lineNumberEl = wrapper.find('.line-number').element as HTMLElement
      lineNumberEl.dispatchEvent(new MouseEvent('click', { bubbles: true }))
      await nextTick()
      expect(wrapper.emitted('code-click')).toHaveLength(1)
    } finally {
      if (originalCaret === undefined) {
        delete (document as unknown as Record<string, unknown>).caretRangeFromPoint
      } else {
        Object.defineProperty(document, 'caretRangeFromPoint', { configurable: true, value: originalCaret })
      }
    }
  })

  it('卸载时调用已注册插件 uninstall 且不产生 console.error', async () => {
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {})
    const uninstallSpy = vi.fn()
    const customPlugin: Plugin = {
      name: 'cleanup-check',
      install: () => {},
      uninstall: uninstallSpy,
      processedLines: () => ({})
    }
    const wrapper = mount(CodeViewer, {
      props: { code: makeCode(3), plugins: [customPlugin, LineNumberPlugin, SyntaxHighlightPlugin] }
    })
    await flushAsync()

    wrapper.unmount()
    await flushAsync()

    expect(uninstallSpy).toHaveBeenCalledTimes(1)
    expect(errorSpy).not.toHaveBeenCalled()
  })

  it('#line-box 插槽直接消费纯数据 meta.boxData 渲染声明式卡片，boxData 引用替换自动刷新', async () => {
    const makeLines = (firstTags: string[]): RawCodeLine[] => [
      { id: 'l1', content: 'const a = 1', meta: { boxData: firstTags } },
      { id: 'l2', content: 'const b = 2' },
      { id: 'l3', content: 'const c = 3', meta: { boxData: ['SEC-3'] } }
    ]

    const wrapper = mount(CodeViewer, {
      props: { code: makeLines(['SEC-1', 'SEC-2']) },
      slots: {
        'line-box': (props: LineBoxRenderProps) => {
          const tags = Array.isArray(props.meta.boxData) ? (props.meta.boxData as string[]) : []
          return h('div', { class: 'decl-card', 'data-owner-line': props.line.id }, tags.join(','))
        }
      }
    })
    await flushAsync()

    expect(wrapper.findAll('.line-box')).toHaveLength(2)
    expect(wrapper.findAll('.decl-card').map((el) => el.text())).toEqual(['SEC-1,SEC-2', 'SEC-3'])
    expect(wrapper.findAll('.line-content').map((el) => el.text())).toEqual(['const a = 1', 'const b = 2', 'const c = 3'])
    expect((wrapper.find('.view-scroll-placeholder').element as HTMLElement).style.height).toBe(`${3 * 21 + 2 * 63}px`)

    await wrapper.setProps({ code: makeLines(['SEC-1-updated']) })
    await flushAsync()
    expect(wrapper.findAll('.decl-card').map((el) => el.text())).toEqual(['SEC-1-updated', 'SEC-3'])
  })

  it('自动盒子高度通过 ResizeObserver 实测写回 Engine，后续行 top 与占位高度精确跟随且无重叠', async () => {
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
    let measuredBoxHeight = 140
    const makeRect = (height: number): DOMRect => ({
      x: 0, y: 0, width: 300, height, top: 0, right: 300, bottom: height, left: 0, toJSON: () => ({})
    })
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (this: HTMLElement) {
      return makeRect(this.classList.contains('line-box') ? measuredBoxHeight : 21)
    })

    const wrapper = mount(CodeViewer, {
      props: {
        code: [
          { id: 'l1', content: 'line 1', meta: { boxData: [{ id: 'f1' }], boxHeight: 'auto' } },
          { id: 'l2', content: 'line 2' },
          { id: 'l3', content: 'line 3' }
        ]
      },
      slots: {
        'line-box': (props: LineBoxRenderProps) => h('div', { class: 'auto-card' }, props.line.content)
      }
    })
    await flushAsync()

    const placeholder = wrapper.find('.view-scroll-placeholder').element as HTMLElement
    const line1El = wrapper.find('.view-line[data-line-id="l1"]').element as HTMLElement
    const line2El = wrapper.find('.view-line[data-line-id="l2"]').element as HTMLElement
    const line3El = wrapper.find('.view-line[data-line-id="l3"]').element as HTMLElement
    const boxEl = wrapper.find('.line-box').element as HTMLElement

    expect(wrapper.find('.auto-card').exists()).toBe(true)
    expect(boxEl.style.height).toBe('auto')
    expect(line1El.style.height).toBe(`${21 + 140}px`)
    expect(line2El.style.top).toBe(`${21 + 140}px`)
    expect(line3El.style.top).toBe(`${2 * 21 + 140}px`)
    expect(placeholder.style.height).toBe(`${3 * 21 + 140}px`)

    measuredBoxHeight = 196
    const firstObserver = observers[0]
    expect(firstObserver).toBeTruthy()
    expect(firstObserver.observed.has(boxEl)).toBe(true)
    const entries: ResizeObserverEntry[] = [
      {
        target: boxEl,
        borderBoxSize: [],
        contentBoxSize: [],
        devicePixelContentBoxSize: [],
        contentRect: makeRect(measuredBoxHeight)
      }
    ]
    firstObserver.callback(entries, firstObserver.instance)
    await flushAsync()

    expect(line1El.style.height).toBe(`${21 + 196}px`)
    expect(line2El.style.top).toBe(`${21 + 196}px`)
    expect(line3El.style.top).toBe(`${2 * 21 + 196}px`)
    expect(placeholder.style.height).toBe(`${3 * 21 + 196}px`)

    wrapper.unmount()
    expect(firstObserver.disconnected).toBe(true)
  })

  it('boxContent 优先于 #line-box 插槽，固定数字 boxHeight 保持像素高度样式', async () => {
    const wrapper = mount(CodeViewer, {
      props: {
        code: [
          { id: 'l1', content: 'line 1', meta: { boxContent: h('div', { class: 'vnode-only-box' }, 'V'), boxHeight: 60 } },
          { id: 'l2', content: 'line 2', meta: { boxHeight: 44 } },
          { id: 'l3', content: 'line 3', meta: { boxData: ['declared'] } }
        ]
      },
      slots: {
        'line-box': (props: LineBoxRenderProps) => h('div', { class: 'slot-card' }, props.line.content)
      }
    })
    await flushAsync()

    const boxes = wrapper.findAll('.line-box')
    expect(boxes).toHaveLength(3)
    expect(boxes[0].find('.vnode-only-box').exists()).toBe(true)
    expect(boxes[0].find('.slot-card').exists()).toBe(false)
    expect((boxes[0].element as HTMLElement).style.height).toBe('60px')

    expect(boxes[1].find('.slot-card').exists()).toBe(true)
    expect((boxes[1].element as HTMLElement).style.height).toBe('44px')

    expect(boxes[2].find('.slot-card').exists()).toBe(true)
    expect((boxes[2].element as HTMLElement).style.height).toBe('auto')
  })
})
