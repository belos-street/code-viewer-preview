import { createRef } from 'react'
import { cleanup, fireEvent, render } from '@testing-library/react'
import { mount } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { CodeClickPayload, RawCodeLine } from '@belos-street/code-viewer-core'
import { CodeViewer as VueCodeViewer } from '@belos-street/code-viewer'
import {
  ColumnHighlightPlugin,
  LineNumberPlugin,
  SyntaxHighlightPlugin
} from '@belos-street/code-viewer/plugin'
import { CodeViewer as ReactCodeViewer, type CodeViewerHandle } from '../index'

const code: RawCodeLine[] = [
  { id: 'l1', content: 'export const alpha: number = 1' },
  { id: 'l2', content: 'function greet() { return alpha }' },
  { id: 'l3', content: '// comment line' }
]

const plugins = [LineNumberPlugin, SyntaxHighlightPlugin, ColumnHighlightPlugin]

const flushAsync = async () => {
  await new Promise((resolve) => setTimeout(resolve, 0))
  await new Promise((resolve) => setTimeout(resolve, 0))
}

const extractLineShape = (root: ParentNode) => {
  return Array.from(root.querySelectorAll('.view-line')).map((lineEl) => ({
    lineId: lineEl.getAttribute('data-line-id'),
    lineNumber: lineEl.querySelector('.line-number')?.textContent ?? null,
    lineText: lineEl.querySelector('.line-content')?.textContent,
    tokenClasses: Array.from(lineEl.querySelectorAll('.token')).map((el) => el.getAttribute('class'))
  }))
}

const createReactContainer = (): HTMLDivElement => {
  const el = document.createElement('div')
  document.body.appendChild(el)
  return el
}

describe('Vue 与 React 适配层跨框架一致性对照（测试层）', () => {
  let originalClientHeight: PropertyDescriptor | undefined

  beforeEach(() => {
    originalClientHeight = Object.getOwnPropertyDescriptor(Element.prototype, 'clientHeight')
    Object.defineProperty(Element.prototype, 'clientHeight', {
      configurable: true,
      get() {
        return 210
      }
    })
  })

  afterEach(() => {
    cleanup()
    document.body.innerHTML = ''
    vi.restoreAllMocks()
    Reflect.deleteProperty(document, 'caretRangeFromPoint')
    if (originalClientHeight) {
      Object.defineProperty(Element.prototype, 'clientHeight', originalClientHeight)
    }
  })

  it('同一组 code + 插件 + 主题下，Vue 与 React 渲染出的行结构、行号、文本与 token class 完全一致', async () => {
    const vueWrapper = mount(VueCodeViewer, {
      attachTo: document.body,
      props: { code, plugins, language: 'typescript', theme: 'vscode-dark', size: 'medium' }
    })
    render(
      <ReactCodeViewer code={code} plugins={plugins} language="typescript" theme="vscode-dark" size="medium" />,
      { container: createReactContainer() }
    )
    await flushAsync()

    const vueRoot = vueWrapper.find('.code-viewer').element as HTMLElement
    const reactRoot = document.querySelectorAll('.code-viewer')[1] as HTMLElement

    expect(reactRoot.getAttribute('data-theme')).toBe(vueRoot.getAttribute('data-theme'))
    expect(reactRoot.style.fontSize).toBe(vueRoot.style.fontSize)
    expect(extractLineShape(reactRoot)).toEqual(extractLineShape(vueRoot))
    expect(extractLineShape(reactRoot)).toHaveLength(3)
    expect(extractLineShape(reactRoot)[0].tokenClasses.length).toBeGreaterThan(0)

    vueWrapper.unmount()
  })

  it('相同 caret 偏移下点击代码词，Vue @code-click 与 React onCodeClick 产生同构负载与列偏移', async () => {
    const vueEvents: CodeClickPayload[] = []
    const reactEvents: CodeClickPayload[] = []
    const vueWrapper = mount(VueCodeViewer, {
      attachTo: document.body,
      props: {
        code,
        plugins,
        onCodeClick: (payload: CodeClickPayload) => {
          vueEvents.push(payload)
        }
      }
    })
    render(
      <ReactCodeViewer
        code={code}
        plugins={plugins}
        onCodeClick={(payload) => {
          reactEvents.push(payload)
        }}
      />,
      { container: createReactContainer() }
    )
    await flushAsync()

    const vueLineContent = vueWrapper.find('.view-line[data-line-id="l2"] .line-content').element as HTMLElement
    const reactLineContent = document.querySelectorAll('.view-line[data-line-id="l2"] .line-content')[1] as HTMLElement
    const vueText = document.createTreeWalker(vueLineContent, NodeFilter.SHOW_TEXT).nextNode()
    const reactText = document.createTreeWalker(reactLineContent, NodeFilter.SHOW_TEXT).nextNode()
    expect(vueText).not.toBeNull()
    expect(reactText).not.toBeNull()
    if (!vueText || !reactText) return

    const vueRange = document.createRange()
    vueRange.setStart(vueText, 4)
    const reactRange = document.createRange()
    reactRange.setStart(reactText, 4)
    Object.defineProperty(document, 'caretRangeFromPoint', {
      configurable: true,
      value: vi.fn().mockReturnValueOnce(vueRange).mockReturnValueOnce(reactRange)
    })

    fireEvent.click(vueLineContent, { clientX: 50, clientY: 60 })
    fireEvent.click(reactLineContent, { clientX: 50, clientY: 60 })
    await flushAsync()

    expect(vueEvents).toHaveLength(1)
    expect(reactEvents).toHaveLength(1)
    expect(vueEvents[0].column).toBe(4)
    expect(reactEvents[0].column).toBe(4)
    expect(reactEvents[0].lineId).toBe(vueEvents[0].lineId)
    expect(reactEvents[0].lineNumber).toBe(vueEvents[0].lineNumber)
    expect(reactEvents[0].content).toBe(vueEvents[0].content)
    expect(reactEvents[0].position).toEqual(vueEvents[0].position)

    vueWrapper.unmount()
  })

  it('React ref 句柄暴露的 5 个接口与 Vue 实例暴露一致', async () => {
    const vueWrapper = mount(VueCodeViewer, { props: { code, plugins } })
    const ref = createRef<CodeViewerHandle>()
    render(<ReactCodeViewer ref={ref} code={code} plugins={plugins} />, { container: createReactContainer() })
    await flushAsync()

    expect(Object.keys(ref.current ?? {}).sort()).toEqual([
      'pluginManager',
      'refresh',
      'scrollToLine',
      'search',
      'updateLinesMeta'
    ])
    expect(vueWrapper.vm.pluginManager).toBeDefined()

    vueWrapper.unmount()
  })
})
