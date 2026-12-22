// Vitest 全局环境补齐：jsdom 下可控的 ResizeObserver、rAF 与 scrollTo 桩。

class MockResizeObserver implements ResizeObserver {
  static instances: MockResizeObserver[] = []

  private callback: ResizeObserverCallback
  private observedTargets: Element[] = []

  constructor(callback: ResizeObserverCallback) {
    this.callback = callback
    MockResizeObserver.instances.push(this)
  }

  observe(target: Element): void {
    if (!this.observedTargets.includes(target)) {
      this.observedTargets.push(target)
    }
  }

  unobserve(target: Element): void {
    this.observedTargets = this.observedTargets.filter((item) => item !== target)
  }

  disconnect(): void {
    this.observedTargets = []
  }

  trigger(target?: Element): void {
    const entryTarget = target ?? this.observedTargets[0]
    if (!entryTarget) return
    this.callback([{ target: entryTarget } as ResizeObserverEntry], this)
  }
}

globalThis.ResizeObserver = MockResizeObserver as unknown as typeof ResizeObserver

// 基于 setTimeout(..., 0) 的 rAF：既避免真实帧等待，又能配合 vi.useFakeTimers() 精确推进与取消
const rafTimers = new Map<number, ReturnType<typeof setTimeout>>()
let nextRafHandle = 1

globalThis.requestAnimationFrame = ((callback: FrameRequestCallback): number => {
  const handle = nextRafHandle++
  const timer = setTimeout(() => {
    rafTimers.delete(handle)
    callback(performance.now())
  }, 0)
  rafTimers.set(handle, timer)
  return handle
}) as typeof requestAnimationFrame

globalThis.cancelAnimationFrame = ((handle: number): void => {
  const timer = rafTimers.get(handle)
  if (timer !== undefined) {
    clearTimeout(timer)
    rafTimers.delete(handle)
  }
}) as typeof cancelAnimationFrame

// jsdom 原生 scrollTo 会输出 Not implemented 报错，这里覆盖为设置滚动坐标的安全桩
HTMLElement.prototype.scrollTo = function scrollTo(
  this: HTMLElement,
  xOrOptions?: number | ScrollToOptions,
  y?: number
): void {
  if (typeof xOrOptions === 'number') {
    this.scrollLeft = xOrOptions
    if (typeof y === 'number') this.scrollTop = y
    return
  }
  if (!xOrOptions) return
  if (typeof xOrOptions.left === 'number') this.scrollLeft = xOrOptions.left
  if (typeof xOrOptions.top === 'number') this.scrollTop = xOrOptions.top
}

if (typeof window !== 'undefined' && !window.matchMedia) {
  window.matchMedia = ((query: string): MediaQueryList => ({
    matches: false,
    media: query,
    onchange: null,
    addListener: () => {},
    removeListener: () => {},
    addEventListener: () => {},
    removeEventListener: () => {},
    dispatchEvent: () => false
  })) as typeof window.matchMedia
}
