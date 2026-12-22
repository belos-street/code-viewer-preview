import { onBeforeUnmount, onUpdated, type ComponentPublicInstance } from 'vue'

type BoxRefCallback = (el: Element | ComponentPublicInstance | null) => void

/**
 * 行盒子自动高度测量（DOM 测量仅放在适配层，Core 只接收纯数字）：
 * - 每个 lineId 缓存稳定的函数 ref，避免重渲染时反复 unobserve/observe 造成抖动；
 * - ResizeObserver 覆盖容器变窄换行与盒子内容增减；无 ResizeObserver 环境在 updated 时兜底重测；
 * - 仅上报 > 0 的高度，跳过 jsdom 默认 0 与 display:none（如 v-show 隐藏卡片）状态。
 */
export function useLineBoxMeasure(onMeasure: (lineId: string, height: number) => void) {
  const elementByLineId = new Map<string, HTMLElement>()
  const lineIdByElement = new Map<Element, string>()
  const stableRefMap = new Map<string, BoxRefCallback>()
  let observer: ResizeObserver | null = null

  const reportHeight = (lineId: string, el: HTMLElement) => {
    const height = el.getBoundingClientRect().height
    if (height > 0) onMeasure(lineId, height)
  }

  const ensureObserver = () => {
    if (observer || typeof ResizeObserver === 'undefined') return
    observer = new ResizeObserver((entries) => {
      for (const entry of entries) {
        const lineId = lineIdByElement.get(entry.target)
        if (!lineId) continue
        const height = entry.target.getBoundingClientRect().height
        if (height > 0) onMeasure(lineId, height)
      }
    })
  }

  const bindElement = (lineId: string, el: HTMLElement) => {
    ensureObserver()
    const previous = elementByLineId.get(lineId)
    if (previous === el) {
      reportHeight(lineId, el)
      return
    }
    if (previous) {
      observer?.unobserve(previous)
      lineIdByElement.delete(previous)
    }
    elementByLineId.set(lineId, el)
    lineIdByElement.set(el, lineId)
    observer?.observe(el)
    reportHeight(lineId, el)
  }

  const unbindLine = (lineId: string) => {
    const el = elementByLineId.get(lineId)
    if (el) {
      observer?.unobserve(el)
      lineIdByElement.delete(el)
      elementByLineId.delete(lineId)
    }
    stableRefMap.delete(lineId)
  }

  const getBoxRef = (lineId: string): BoxRefCallback => {
    const cached = stableRefMap.get(lineId)
    if (cached) return cached
    const fn: BoxRefCallback = (el) => {
      if (el instanceof HTMLElement) {
        bindElement(lineId, el)
      } else {
        unbindLine(lineId)
      }
    }
    stableRefMap.set(lineId, fn)
    return fn
  }

  onUpdated(() => {
    if (observer) return
    for (const [lineId, el] of elementByLineId) {
      reportHeight(lineId, el)
    }
  })

  onBeforeUnmount(() => {
    observer?.disconnect()
    observer = null
    elementByLineId.clear()
    lineIdByElement.clear()
    stableRefMap.clear()
  })

  return { getBoxRef }
}
