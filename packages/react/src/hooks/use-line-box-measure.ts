import { useLayoutEffect, useRef, type RefCallback } from 'react'

/**
 * React 行盒子自动高度测量 hook（DOM 测量仅在适配层）：
 * - 按 lineId 缓存稳定 ref 回调，避免每次渲染重挂载时反复解绑/重绑观察；
 * - ResizeObserver 覆盖内容增减与容器宽度变化；mount / StrictMode 重挂载在 useLayoutEffect 里重新观察并首帧测量；
 * - 只上报 > 0 高度（跳过 jsdom 默认 0 与 display:none 状态），engine.setMeasuredBoxHeight 内部有死区去重。
 */
export function useLineBoxMeasure(onMeasure: (lineId: string, height: number) => void) {
  const onMeasureRef = useRef(onMeasure)
  onMeasureRef.current = onMeasure

  const elementsRef = useRef(new Map<string, HTMLElement>())
  const lineIdsByElementRef = useRef(new Map<Element, string>())
  const refCallbacksRef = useRef(new Map<string, RefCallback<HTMLElement>>())
  const observerRef = useRef<ResizeObserver | null>(null)

  const reportHeight = (lineId: string, el: HTMLElement) => {
    const height = el.getBoundingClientRect().height
    if (height > 0) onMeasureRef.current(lineId, height)
  }

  const ensureObserver = (): ResizeObserver | null => {
    if (observerRef.current) return observerRef.current
    if (typeof ResizeObserver === 'undefined') return null
    const next = new ResizeObserver((entries) => {
      for (const entry of entries) {
        const lineId = lineIdsByElementRef.current.get(entry.target)
        if (!lineId) continue
        reportHeight(lineId, entry.target as HTMLElement)
      }
    })
    observerRef.current = next
    return next
  }

  useLayoutEffect(() => {
    const observer = ensureObserver()
    for (const [lineId, el] of elementsRef.current) {
      observer?.observe(el)
      reportHeight(lineId, el)
    }
    return () => {
      observerRef.current?.disconnect()
      observerRef.current = null
    }
  }, [])

  const getBoxRef = (lineId: string): RefCallback<HTMLElement> => {
    const cached = refCallbacksRef.current.get(lineId)
    if (cached) return cached

    const ref: RefCallback<HTMLElement> = (el) => {
      const elements = elementsRef.current
      const previous = elements.get(lineId)
      if (previous === el) {
        if (el) reportHeight(lineId, el)
        return
      }

      if (previous) {
        observerRef.current?.unobserve(previous)
        lineIdsByElementRef.current.delete(previous)
        elements.delete(lineId)
      }

      if (el) {
        const observer = ensureObserver()
        elements.set(lineId, el)
        lineIdsByElementRef.current.set(el, lineId)
        observer?.observe(el)
        reportHeight(lineId, el)
      } else {
        refCallbacksRef.current.delete(lineId)
      }
    }

    refCallbacksRef.current.set(lineId, ref)
    return ref
  }

  return { getBoxRef }
}
