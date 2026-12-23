import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { debounce } from '../utils/debounce'

describe('debounce', () => {
  beforeEach(() => {
    vi.useFakeTimers()
  })

  afterEach(() => {
    vi.useRealTimers()
    vi.restoreAllMocks()
  })

  it('连续触发只执行最后一次调用并透传最新参数', () => {
    const fn = vi.fn()
    const debounced = debounce(fn, 100)

    debounced('first')
    vi.advanceTimersByTime(60)
    debounced('second')
    vi.advanceTimersByTime(60)
    expect(fn).not.toHaveBeenCalled()

    debounced('third')
    vi.advanceTimersByTime(99)
    expect(fn).not.toHaveBeenCalled()

    vi.advanceTimersByTime(1)
    expect(fn).toHaveBeenCalledTimes(1)
    expect(fn).toHaveBeenCalledWith('third')
  })

  it('触发完成后重置计时器状态，下一次调用重新计时', () => {
    const fn = vi.fn()
    const debounced = debounce(fn, 50)

    debounced(1)
    vi.advanceTimersByTime(50)
    expect(fn).toHaveBeenCalledTimes(1)
    expect(fn).toHaveBeenLastCalledWith(1)

    debounced(2)
    vi.advanceTimersByTime(49)
    expect(fn).toHaveBeenCalledTimes(1)
    vi.advanceTimersByTime(1)
    expect(fn).toHaveBeenCalledTimes(2)
    expect(fn).toHaveBeenLastCalledWith(2)
  })

  it('保留调用时的 this 上下文', () => {
    const receiver = { value: 7 }
    const spy = vi.fn(function (this: { value: number }, extra: number) {
      return this.value + extra
    })
    const debounced = debounce(spy, 20)

    debounced.call(receiver, 5)
    vi.advanceTimersByTime(20)

    expect(spy).toHaveBeenCalledTimes(1)
    expect(spy.mock.contexts[0]).toBe(receiver)
  })
})
