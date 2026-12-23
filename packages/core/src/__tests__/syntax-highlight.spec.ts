import { describe, expect, it, vi } from 'vitest'
import { createSyntaxHighlightPlugin, SyntaxHighlightPlugin } from '../plugins/syntax-highlight'
import { createEventBus } from '../event-bus'
import { CodeViewerTheme, type CodeLine, type Token } from '../types'

const makeContext = (lines: CodeLine[]) => ({
  codeLines: lines,
  visibleLines: lines,
  language: 'javascript' as const,
  theme: CodeViewerTheme.VSCode,
  size: 'medium' as const,
  eventBus: createEventBus()
})

describe('createSyntaxHighlightPlugin 高亮引擎注入', () => {
  const line1: CodeLine = { id: 'l1', index: 1, content: 'const a = 1' }

  it('默认插件与 SyntaxHighlightPlugin 一致返回 Token[]，并尊重 disableSyntaxHighlight', async () => {
    expect(SyntaxHighlightPlugin.name).toBe('syntax-highlight')
    const freshDefault = createSyntaxHighlightPlugin()
    expect(freshDefault.name).toBe('syntax-highlight')

    const lines: CodeLine[] = [line1, { id: 'l2', index: 2, content: 'plain', meta: { disableSyntaxHighlight: true } }]
    const result = await freshDefault.processedLines(makeContext(lines))
    expect(Array.isArray(result['l1'][0].content)).toBe(true)
    expect(result['l2']).toBeUndefined()
    expect(result['l1'][0].pluginName).toBe('syntax-highlight')
  })

  it('注入同步 tokenize 后走插件级缓存，不同实例缓存隔离，uninstall 清空缓存', async () => {
    const tokenize = vi.fn((content: string): Token[] => [{ text: content, className: 'token custom-wasm' }])
    const p1 = createSyntaxHighlightPlugin({ tokenize })
    const p2 = createSyntaxHighlightPlugin({ tokenize })

    const r1 = await p1.processedLines!(makeContext([line1]))
    const r2 = await p1.processedLines!(makeContext([line1]))
    expect(r1['l1'][0].content).toBe(r2['l1'][0].content)
    expect(tokenize).toHaveBeenCalledTimes(1)

    await p2.processedLines!(makeContext([line1]))
    expect(tokenize).toHaveBeenCalledTimes(2)

    await p1.uninstall(makeContext([line1]))
    await p1.processedLines!(makeContext([line1]))
    expect(tokenize).toHaveBeenCalledTimes(3)
  })

  it('注入异步 tokenize（模拟 WASM 异步分词）正常 await 并保留 token 的 style 与 data 字段', async () => {
    const tokenize = vi.fn(async (content: string): Promise<Token[]> => [
      { text: content, className: 'token function', style: { color: '#ff00aa' }, data: { kind: 'func' } }
    ])
    const plugin = createSyntaxHighlightPlugin({ tokenize })
    const result = await plugin.processedLines!(makeContext([line1]))
    const tokens = result['l1'][0].content as Token[]
    expect(tokens[0]).toEqual({
      text: 'const a = 1',
      className: 'token function',
      style: { color: '#ff00aa' },
      data: { kind: 'func' }
    })
  })

  it('自定义 cacheKey 支持文档版本号参与缓存键，版本变化后重新分词', async () => {
    let docVersion = 1
    const tokenize = vi.fn((content: string): Token[] => [{ text: `${content}@v${docVersion}` }])
    const plugin = createSyntaxHighlightPlugin({
      tokenize,
      cacheKey: (content, language) => `${language ?? 'generic'}:${docVersion}:${content}`
    })

    const first = await plugin.processedLines!(makeContext([line1]))
    expect((first['l1'][0].content as Token[])[0].text).toContain('@v1')
    await plugin.processedLines!(makeContext([line1]))
    expect(tokenize).toHaveBeenCalledTimes(1)

    docVersion = 2
    const second = await plugin.processedLines!(makeContext([line1]))
    expect((second['l1'][0].content as Token[])[0].text).toContain('@v2')
    expect(tokenize).toHaveBeenCalledTimes(2)
  })

  it('注入自定义 tokenize 时同样尊重 meta.disableSyntaxHighlight', async () => {
    const tokenize = vi.fn((content: string): Token[] => [{ text: content }])
    const plugin = createSyntaxHighlightPlugin({ tokenize })
    const result = await plugin.processedLines!(makeContext([{ ...line1, meta: { disableSyntaxHighlight: true } }]))
    expect(result).toEqual({})
    expect(tokenize).not.toHaveBeenCalled()
  })

  it('自定义缓存 maxCacheSize 小数向下取整并最小钳制为 1，超出容量按 FIFO 淘汰', async () => {
    const tokenize = vi.fn((content: string): Token[] => [{ text: content }])
    const plugin = createSyntaxHighlightPlugin({ tokenize, maxCacheSize: 0.4 })
    const l2: CodeLine = { id: 'l2', index: 2, content: 'second' }

    await plugin.processedLines!(makeContext([line1]))
    await plugin.processedLines!(makeContext([line1, l2]))
    expect(tokenize).toHaveBeenCalledTimes(2)

    // 容量为 1 时加入 l2 已淘汰 line1，再次处理 line1 需要重新分词
    await plugin.processedLines!(makeContext([line1]))
    expect(tokenize).toHaveBeenCalledTimes(3)
  })

  it('自定义缓存 maxCacheSize 为非有限数时回退默认容量且不提前淘汰', async () => {
    const tokenize = vi.fn((content: string): Token[] => [{ text: content }])
    const plugin = createSyntaxHighlightPlugin({ tokenize, maxCacheSize: Number.NaN })
    const l2: CodeLine = { id: 'l2', index: 2, content: 'second' }

    await plugin.processedLines!(makeContext([line1]))
    await plugin.processedLines!(makeContext([l2]))
    await plugin.processedLines!(makeContext([line1, l2]))
    expect(tokenize).toHaveBeenCalledTimes(2)
  })

  it('自定义分词未传 language 时默认缓存键归入 generic', async () => {
    const tokenize = vi.fn((content: string): Token[] => [{ text: content }])
    const plugin = createSyntaxHighlightPlugin({ tokenize })
    const context = { ...makeContext([line1, { id: 'l2', index: 2, content: line1.content }]), language: undefined }

    const result = await plugin.processedLines!(context)
    expect(result['l1'][0].content).toBe(result['l2'][0].content)
    expect(tokenize).toHaveBeenCalledTimes(1)
  })
})
