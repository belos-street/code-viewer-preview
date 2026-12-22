import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { defineComponent, nextTick, reactive, ref, type MaybeRefOrGetter } from 'vue'
import { mount } from '@vue/test-utils'
import { computeOffsets, getScrollTopForLine } from '@belos-street/code-viewer-core'
import { useVirtualScroll } from '../hooks/use-virtual-scroll'

type HarnessItem = {
  id: string
  meta?: {
    boxHeight?: number
    boxHeightMultiplier?: number
  }
}

const makeItems = (count: number): HarnessItem[] =>
  Array.from({ length: count }, (_, i) => ({ id: `item-${i}` }))

describe('useVirtualScroll (Vue hook)', () => {
  let originalClientHeight: PropertyDescriptor | undefined
  let mockClientHeight = 200

  beforeEach(() => {
    originalClientHeight = Object.getOwnPropertyDescriptor(Element.prototype, 'clientHeight')
    mockClientHeight = 200
    Object.defineProperty(Element.prototype, 'clientHeight', {
      configurable: true,
      get() {
        return mockClientHeight
      }
    })
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
  })

  afterEach(() => {
    vi.useRealTimers()
    vi.restoreAllMocks()
    if (originalClientHeight) {
      Object.defineProperty(Element.prototype, 'clientHeight', originalClientHeight)
    }
  })

  const mountHook = (options: {
    items: MaybeRefOrGetter<readonly HarnessItem[]>
    itemHeight: MaybeRefOrGetter<number>
    buffer?: number
    onScroll?: (scrollTop: number, visibleLines: HarnessItem[]) => void
  }) => {
    let api!: ReturnType<typeof useVirtualScroll<HarnessItem>>
    const Host = defineComponent({
      setup() {
        const containerRef = ref<HTMLElement | null>(null)
        api = useVirtualScroll<HarnessItem>({
          containerRef,
          items: options.items,
          itemHeight: options.itemHeight,
          buffer: options.buffer,
          onScroll: options.onScroll
        })
        return { containerRef }
      },
      template: '<div ref="containerRef" class="scroll-container"></div>'
    })
    const wrapper = mount(Host)
    const containerEl = wrapper.find('.scroll-container').element as HTMLElement
    return { wrapper, containerEl, getApi: () => api }
  }

  it('mock clientHeight 后可见切片与 buffer 行数正确，scroll 事件经 rAF 合并更新', () => {
    const onScroll = vi.fn()
    const { containerEl, getApi } = mountHook({
      items: makeItems(100),
      itemHeight: 20,
      buffer: 5,
      onScroll
    })
    const api = getApi()
    expect(api.totalHeight.value).toBe(2000)
    expect(api.scrollTop.value).toBe(0)
    expect(api.visibleLines.value[0].id).toBe('item-0')
    expect(api.visibleLines.value.length).toBeLessThanOrEqual(20)

    containerEl.scrollTop = 400
    containerEl.dispatchEvent(new Event('scroll'))
    containerEl.dispatchEvent(new Event('scroll'))
    expect(api.scrollTop.value).toBe(0)
    expect(onScroll).not.toHaveBeenCalled()

    vi.runOnlyPendingTimers()
    expect(api.scrollTop.value).toBe(400)
    expect(onScroll).toHaveBeenCalledTimes(1)
    expect(onScroll).toHaveBeenCalledWith(400, api.visibleLines.value)
    expect(api.visibleLines.value[0].id).toBe('item-15')
    expect(api.visibleLines.value.some((item) => item.id === 'item-20')).toBe(true)
    expect(api.visibleLines.value[api.visibleLines.value.length - 1].id).toBe('item-34')
  })

  it('响应式替换 items 与修改 itemHeight / meta.boxHeight 后总高度与位置更新', async () => {
    const itemsRef = ref<HarnessItem[]>(makeItems(50))
    const heightRef = ref(20)
    const { getApi } = mountHook({
      items: () => itemsRef.value,
      itemHeight: heightRef
    })
    const api = getApi()
    expect(api.totalHeight.value).toBe(1000)

    itemsRef.value = makeItems(80)
    await nextTick()
    expect(api.totalHeight.value).toBe(1600)

    heightRef.value = 25
    await nextTick()
    expect(api.totalHeight.value).toBe(2000)
    expect(api.getLinePosition(4)).toBe(100)

    const reactiveItems = reactive<HarnessItem[]>(makeItems(5))
    const reactiveMount = mountHook({
      items: () => reactiveItems,
      itemHeight: 20
    })
    expect(reactiveMount.getApi().totalHeight.value).toBe(100)
    reactiveItems[1].meta = { boxHeight: 60 }
    await nextTick()
    expect(reactiveMount.getApi().totalHeight.value).toBe(160)
    expect(reactiveMount.getApi().getLinePosition(2)).toBe(100)
  })

  it('getLineStyle 与 getBoxStyle 对 boxHeight 与 boxHeightMultiplier 计算正确', () => {
    const { getApi } = mountHook({
      items: makeItems(10),
      itemHeight: 20
    })
    const api = getApi()

    const boxItem: HarnessItem = { id: 'b1', meta: { boxHeight: 50, boxHeightMultiplier: 4 } }
    expect(api.getLineStyle(boxItem, 2)).toEqual({
      top: '40px',
      height: '70px',
      lineHeight: '20px'
    })
    expect(api.getBoxStyle(boxItem)).toEqual({ height: '50px' })

    const multiplierItem: HarnessItem = { id: 'm1', meta: { boxHeightMultiplier: 1.5 } }
    expect(api.getLineStyle(multiplierItem, 0).height).toBe('50px')
    expect(api.getBoxStyle(multiplierItem)).toEqual({ height: '30px' })
  })

  it('scrollToLine 在可变高下位置准确、越界钳制，prefers-reduced-motion 下 behavior 为 auto', () => {
    const items: HarnessItem[] = [
      { id: 'item-0' },
      { id: 'item-1', meta: { boxHeight: 100 } },
      ...makeItems(18).map((item, index) => ({ ...item, id: `item-${index + 2}` }))
    ]
    const { containerEl, getApi } = mountHook({
      items,
      itemHeight: 20
    })
    const scrollToSpy = vi.spyOn(containerEl, 'scrollTo')
    const api = getApi()
    const offsets = computeOffsets(items, 20)

    api.scrollToLine(3)
    expect(scrollToSpy).toHaveBeenLastCalledWith({ top: 140, behavior: 'smooth' })
    expect(api.scrollTop.value).toBe(140)
    expect(api.visibleLines.value.some((item) => item.id === 'item-2')).toBe(true)

    api.scrollToLine(0)
    expect(scrollToSpy).toHaveBeenLastCalledWith({ top: 0, behavior: 'smooth' })

    api.scrollToLine(999)
    const expectedBottom = getScrollTopForLine(offsets, 999, 200)
    expect(scrollToSpy).toHaveBeenLastCalledWith({ top: expectedBottom, behavior: 'smooth' })
    expect(expectedBottom).toBeLessThan(getScrollTopForLine(offsets, 999, 0))

    vi.spyOn(window, 'matchMedia').mockImplementation(
      (query: string) =>
        ({
          matches: query === '(prefers-reduced-motion: reduce)',
          media: query,
          onchange: null,
          addListener: () => {},
          removeListener: () => {},
          addEventListener: () => {},
          removeEventListener: () => {},
          dispatchEvent: () => false
        }) as MediaQueryList
    )
    api.scrollToLine(2)
    expect(scrollToSpy).toHaveBeenLastCalledWith({ top: 20, behavior: 'auto' })
  })

  it('卸载移除 scroll 监听、disconnect ResizeObserver 并取消挂起 rAF', () => {
    const onScroll = vi.fn()
    const { wrapper, containerEl, getApi } = mountHook({
      items: makeItems(50),
      itemHeight: 20,
      onScroll
    })
    const removeSpy = vi.spyOn(containerEl, 'removeEventListener')
    const disconnectSpy = vi.spyOn(ResizeObserver.prototype, 'disconnect')

    containerEl.scrollTop = 120
    containerEl.dispatchEvent(new Event('scroll'))
    wrapper.unmount()

    expect(removeSpy.mock.calls.some(([type]) => type === 'scroll')).toBe(true)
    expect(disconnectSpy).toHaveBeenCalled()

    vi.runOnlyPendingTimers()
    expect(onScroll).not.toHaveBeenCalled()
    expect(getApi().scrollTop.value).toBe(0)
  })
})
