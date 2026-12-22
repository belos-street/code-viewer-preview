import { afterEach, describe, expect, it, vi } from 'vitest'
import { copyTextToClipboard } from '../clipboard'

describe('copyTextToClipboard', () => {
  afterEach(() => {
    vi.restoreAllMocks()
    Reflect.deleteProperty(navigator, 'clipboard')
  })

  it('剪贴板可用时写入文本并返回 true', async () => {
    const writeText = vi.fn(() => Promise.resolve())
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: { writeText }
    })

    const ok = await copyTextToClipboard('hello clipboard')
    expect(ok).toBe(true)
    expect(writeText).toHaveBeenCalledWith('hello clipboard')
  })

  it('writeText reject 或 clipboard 不存在时返回 false', async () => {
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: { writeText: vi.fn(() => Promise.reject(new Error('denied'))) }
    })
    expect(await copyTextToClipboard('fail')).toBe(false)

    Reflect.deleteProperty(navigator, 'clipboard')
    expect(await copyTextToClipboard('no api')).toBe(false)
  })
})
