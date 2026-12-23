import { useEffect, useMemo, useRef, useState, type CSSProperties, type RefObject } from 'react'
import {
  computeOffsets,
  getLineOffset,
  getScrollTopForLine,
  getTotalHeight,
  getVisibleRange
} from '@belos-street/code-viewer-core'

export type UseVirtualScrollOptions<T> = {
  containerRef: RefObject<HTMLElement | null>
  itemHeight: number
  items: readonly T[]
  buffer?: number
  onScroll?: (scrollTop: number, visibleLines: T[]) => void
  getItemHeight?: (item: T, defaultHeight: number) => number
  version?: number
}

/**
 * React 虚拟滚动薄 hook：前缀和、二分与区间计算全部复用 Core 纯函数，
 * hook 只负责 DOM scroll（rAF 合并）、ResizeObserver / window resize、rAF 取消与 reduced-motion 滚动。
 */
export function useVirtualScroll<T>(options: UseVirtualScrollOptions<T>) {
  const { containerRef, itemHeight, items, buffer = 10, onScroll, getItemHeight, version = 0 } = options
  const [scrollState, setScrollState] = useState({ scrollTop: 0, containerHeight: 0 })

  const getItemHeightRef = useRef(getItemHeight)
  getItemHeightRef.current = getItemHeight
  const onScrollRef = useRef(onScroll)
  onScrollRef.current = onScroll

  const offsets = useMemo(() => {
    void version
    const heightGetter = getItemHeightRef.current
    return computeOffsets(items, itemHeight, heightGetter ? (item, dh) => heightGetter(item, dh) : undefined)
  }, [items, itemHeight, version])

  const totalHeight = getTotalHeight(offsets)
  const [start, end] = getVisibleRange(offsets, scrollState.scrollTop, scrollState.containerHeight, buffer)
  const visibleLines = useMemo(() => items.slice(start, end), [items, start, end])

  const visibleLinesRef = useRef(visibleLines)
  visibleLinesRef.current = visibleLines
  const offsetsRef = useRef(offsets)
  offsetsRef.current = offsets

  useEffect(() => {
    const el = containerRef.current
    if (!el) return

    let rafId: number | null = null
    let resizeObserver: ResizeObserver | null = null

    const handleResize = () => {
      const nextHeight = el.clientHeight
      setScrollState((prev) =>
        prev.containerHeight === nextHeight ? prev : { ...prev, containerHeight: nextHeight }
      )
    }

    const handleScroll = () => {
      if (rafId !== null) return
      rafId = requestAnimationFrame(() => {
        rafId = null
        const nextTop = el.scrollTop
        setScrollState((prev) =>
          prev.scrollTop === nextTop ? prev : { ...prev, scrollTop: nextTop }
        )
        onScrollRef.current?.(nextTop, visibleLinesRef.current)
      })
    }

    handleResize()
    el.addEventListener('scroll', handleScroll, { passive: true })

    if (typeof ResizeObserver !== 'undefined') {
      resizeObserver = new ResizeObserver(handleResize)
      resizeObserver.observe(el)
    } else if (typeof window !== 'undefined') {
      window.addEventListener('resize', handleResize)
    }

    return () => {
      el.removeEventListener('scroll', handleScroll)
      if (typeof window !== 'undefined') {
        window.removeEventListener('resize', handleResize)
      }
      resizeObserver?.disconnect()
      if (rafId !== null) cancelAnimationFrame(rafId)
    }
  }, [containerRef])

  const resolveRowHeight = (item: T): number => {
    const heightGetter = getItemHeightRef.current
    return heightGetter ? heightGetter(item, itemHeight) : itemHeight
  }

  const getLinePosition = (index: number) => getLineOffset(offsets, index)

  const getLineStyle = (item: T, index: number): CSSProperties => ({
    top: `${getLinePosition(index)}px`,
    height: `${resolveRowHeight(item)}px`,
    lineHeight: `${itemHeight}px`
  })

  const getBoxStyle = (item: T): CSSProperties => ({
    height: `${resolveRowHeight(item) - itemHeight}px`
  })

  const scrollToLine = (lineNumber: number) => {
    const el = containerRef.current
    if (!el) return

    const targetScrollTop = getScrollTopForLine(offsetsRef.current, lineNumber, el.clientHeight)
    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches

    el.scrollTo({
      top: targetScrollTop,
      behavior: prefersReducedMotion ? 'auto' : 'smooth'
    })
    setScrollState((prev) =>
      prev.scrollTop === targetScrollTop ? prev : { ...prev, scrollTop: targetScrollTop }
    )
  }

  return {
    visibleLines,
    totalHeight,
    scrollTop: scrollState.scrollTop,
    scrollToLine,
    getLinePosition,
    getLineStyle,
    getBoxStyle
  }
}
