import { computed, onMounted, onUnmounted, shallowRef, toValue, type MaybeRefOrGetter, type Ref } from 'vue'
import {
  computeOffsets,
  getLineHeight,
  getLineOffset,
  getScrollTopForLine,
  getTotalHeight,
  getVisibleRange,
  type PluginMeta
} from '@belos-street/code-viewer-core'

export type UseVirtualScrollOptions<T> = {
  containerRef: Ref<HTMLElement | null>
  itemHeight: MaybeRefOrGetter<number>
  items: MaybeRefOrGetter<readonly T[]>
  buffer?: number
  onScroll?: (scrollTop: number, visibleLines: T[]) => void
  getItemHeight?: (item: T, defaultHeight: number) => number
}

/**
 * 虚拟滚动薄 hook：前缀和与区间计算复用 Core 纯函数，这里只管理 DOM 状态与事件副作用。
 */
export function useVirtualScroll<T>(options: UseVirtualScrollOptions<T>) {
  const { containerRef, itemHeight, items, buffer = 10, onScroll, getItemHeight } = options

  const scrollTop = shallowRef(0)
  const containerHeight = shallowRef(0)

  const offsets = computed(() => computeOffsets(toValue(items), toValue(itemHeight), getItemHeight))
  const totalHeight = computed(() => getTotalHeight(offsets.value))

  const resolveItemHeight = (item: T): number => {
    const defaultHeight = toValue(itemHeight)
    if (getItemHeight) return getItemHeight(item, defaultHeight)
    return getLineHeight(item as { meta?: Partial<PluginMeta> }, defaultHeight)
  }

  const getLinePosition = (index: number) => getLineOffset(offsets.value, index)

  const getLineStyle = (item: T, index: number) => {
    const defaultHeight = toValue(itemHeight)
    return {
      top: `${getLinePosition(index)}px`,
      height: `${resolveItemHeight(item)}px`,
      lineHeight: `${defaultHeight}px`
    }
  }

  const getBoxStyle = (item: T) => {
    const defaultHeight = toValue(itemHeight)
    return {
      height: `${resolveItemHeight(item) - defaultHeight}px`
    }
  }

  const visibleLines = computed(() => {
    const currentItems = toValue(items)
    const [start, end] = getVisibleRange(offsets.value, scrollTop.value, containerHeight.value, buffer)
    return currentItems.slice(start, end) as T[]
  })

  let containerEl: HTMLElement | null = null
  let scrollAnimationFrameId: number | null = null
  let resizeObserver: ResizeObserver | null = null

  const handleResize = () => {
    if (!containerEl) return
    containerHeight.value = containerEl.clientHeight
  }

  const handleScroll = () => {
    if (!containerEl || scrollAnimationFrameId !== null) return
    scrollAnimationFrameId = requestAnimationFrame(() => {
      scrollAnimationFrameId = null
      if (!containerEl) return
      scrollTop.value = containerEl.scrollTop
      onScroll?.(scrollTop.value, visibleLines.value)
    })
  }

  onMounted(() => {
    const el = containerRef.value
    if (!el) return
    containerEl = el
    handleResize()
    el.addEventListener('scroll', handleScroll, { passive: true })

    if (typeof ResizeObserver !== 'undefined') {
      resizeObserver = new ResizeObserver(handleResize)
      resizeObserver.observe(el)
    } else if (typeof window !== 'undefined') {
      window.addEventListener('resize', handleResize)
    }
  })

  onUnmounted(() => {
    if (containerEl) {
      containerEl.removeEventListener('scroll', handleScroll)
    }
    if (typeof window !== 'undefined') {
      window.removeEventListener('resize', handleResize)
    }
    if (resizeObserver) {
      resizeObserver.disconnect()
      resizeObserver = null
    }
    if (scrollAnimationFrameId !== null) {
      cancelAnimationFrame(scrollAnimationFrameId)
      scrollAnimationFrameId = null
    }
    containerEl = null
  })

  const scrollToLine = (lineNumber: number) => {
    const el = containerEl ?? containerRef.value
    if (!el) return

    const targetScrollTop = getScrollTopForLine(offsets.value, lineNumber, el.clientHeight)
    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches

    el.scrollTo({
      top: targetScrollTop,
      behavior: prefersReducedMotion ? 'auto' : 'smooth'
    })
    scrollTop.value = targetScrollTop
  }

  return {
    visibleLines,
    totalHeight,
    scrollTop,
    scrollToLine,
    getLinePosition,
    getLineStyle,
    getBoxStyle
  }
}
