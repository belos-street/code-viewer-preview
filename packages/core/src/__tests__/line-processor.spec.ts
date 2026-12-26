import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { LineProcessor, createLineProcessor } from '../line-processor'
import { PluginManager } from '../plugin-manager'
import { createEventBus } from '../event-bus'
import { ColumnHighlightPlugin, LineNumberPlugin, SyntaxHighlightPlugin, createColumnHighlightPlugin } from '../plugins'
import type { CodeLine, Plugin, ProcessedResult } from '../types'

const makeLines = (): CodeLine[] => [
  { id: 'a', content: 'line-a', index: 1 },
  { id: 'b', content: 'line-b', index: 2 },
  { id: 'c', content: 'line-c', index: 3 }
]

const createTestPlugin = (name: string, processedLines: Plugin['processedLines']): Plugin => ({
  name,
  install: () => {},
  uninstall: () => {},
  processedLines
})

const createHarness = (initialLines: CodeLine[] = makeLines()) => {
  let currentLines = initialLines
  const eventBus = createEventBus()
  const pluginManager = new PluginManager({
    codeLines: () => currentLines,
    eventBus
  })
  const processor = new LineProcessor({
    pluginManager,
    getCodeLines: () => currentLines
  })
  return {
    eventBus,
    pluginManager,
    processor,
    getLines: () => currentLines,
    setLines: (next: CodeLine[]) => {
      currentLines = next
    }
  }
}

describe('LineProcessor', () => {
  beforeEach(() => {
    vi.spyOn(console, 'warn').mockImplementation(() => {})
  })

  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('缓存命中时插件只处理一次，且只把未缓存行传给 context.visibleLines', async () => {
    const spy = vi.fn((context: { visibleLines: readonly CodeLine[] }): ProcessedResult => {
      const result: ProcessedResult = {}
      for (const line of context.visibleLines) {
        result[line.id] = [{ container: 'line-number', content: String(line.index), pluginName: 'numbers' }]
      }
      return result
    })
    const { pluginManager, processor } = createHarness()
    const plugin = createTestPlugin('numbers', spy)
    await pluginManager.registerPlugin(plugin)

    const lines = makeLines()
    expect(await processor.process(lines)).toBe(true)
    expect(await processor.process(lines)).toBe(false)
    expect(await processor.process([lines[2]])).toBe(false)

    expect(spy).toHaveBeenCalledTimes(1)
    const firstContext = spy.mock.calls[0][0]
    expect(Array.isArray(firstContext.visibleLines)).toBe(true)
    expect(firstContext.visibleLines.map((line) => line.id)).toEqual(['a', 'b', 'c'])
    expect(processor.getViewModel('b')?.lineNumber).toBe('2')
  })

  it('viewModels 按 maxCacheSize 限制容量并按 LRU 淘汰，回滚后重新处理且内容正确', async () => {
    const lines: CodeLine[] = Array.from({ length: 4 }, (_, index) => ({
      id: `l${index + 1}`,
      content: `line-${index + 1}`,
      index: index + 1
    }))
    const eventBus = createEventBus()
    const pluginManager = new PluginManager({ codeLines: () => lines, eventBus })
    const processedIds: string[] = []
    const plugin = createTestPlugin('counter', (context) => {
      const result: ProcessedResult = {}
      for (const line of context.visibleLines) {
        processedIds.push(line.id)
        result[line.id] = [{ container: 'line-number', content: String(line.index), pluginName: 'counter' }]
      }
      return result
    })
    await pluginManager.registerPlugin(plugin)
    const processor = new LineProcessor({ pluginManager, getCodeLines: () => lines, maxCacheSize: 3 })

    await processor.process(lines.slice(0, 3))
    expect(processor.getViewModels().size).toBe(3)

    // 命中 l1 使其成为最近使用，随后淘汰最久未用的 l2
    expect(processor.getViewModel('l1')?.lineNumber).toBe('1')
    await processor.process([lines[3]])
    expect(processor.getViewModels().size).toBe(3)
    expect(processor.getViewModel('l2')).toBeUndefined()
    expect(processor.getViewModel('l1')?.lineNumber).toBe('1')
    expect(processor.getViewModel('l3')?.lineNumber).toBe('3')
    expect(processor.getViewModel('l4')?.lineNumber).toBe('4')

    await processor.process(lines.slice(0, 4))
    expect(processedIds.filter((id) => id === 'l2')).toHaveLength(2)
    expect(processor.getViewModel('l2')?.lineNumber).toBe('2')
    // 4 条可见行全部受保护，允许临时超过容量，避免同批淘汰可见行
    expect(processor.getViewModels().size).toBe(4)
    expect(['l1', 'l2', 'l3', 'l4'].map((id) => processor.getViewModel(id)?.lineNumber)).toEqual([
      '1',
      '2',
      '3',
      '4'
    ])

    // 可见集合缩回 1 条后，再按容量淘汰非可见行
    await processor.process([lines[0]])
    expect(processor.getViewModels().size).toBeLessThanOrEqual(3)
    expect(processor.getViewModel('l1')?.lineNumber).toBe('1')
  })

  it('单批可见行数超过 maxCacheSize 时保留全部可见行，缩回小批次后再淘汰非可见行', async () => {
    const lines: CodeLine[] = Array.from({ length: 4 }, (_, index) => ({
      id: `l${index + 1}`,
      content: `line-${index + 1}`,
      index: index + 1
    }))
    const eventBus = createEventBus()
    const pluginManager = new PluginManager({ codeLines: () => lines, eventBus })
    await pluginManager.registerPlugin(
      createTestPlugin('counter', (context) => {
        const result: ProcessedResult = {}
        for (const line of context.visibleLines) {
          result[line.id] = [{ container: 'line-number', content: String(line.index), pluginName: 'counter' }]
        }
        return result
      })
    )
    const processor = new LineProcessor({ pluginManager, getCodeLines: () => lines, maxCacheSize: 2 })

    await processor.process(lines.slice(0, 3))
    expect(processor.getViewModels().size).toBe(3)
    expect(['l1', 'l2', 'l3'].map((id) => processor.getViewModel(id)?.lineNumber)).toEqual(['1', '2', '3'])

    await processor.process([lines[3]])
    expect(processor.getViewModels().size).toBe(2)
    expect(processor.getViewModel('l1')).toBeUndefined()
    expect(processor.getViewModel('l2')).toBeUndefined()
    expect(processor.getViewModel('l3')?.lineNumber).toBe('3')
    expect(processor.getViewModel('l4')?.lineNumber).toBe('4')
  })

  it('无处理结果的行也生成基础 LineViewModel', async () => {
    const { pluginManager, processor } = createHarness()
    await pluginManager.registerPlugin(createTestPlugin('empty', () => ({})))

    await processor.process(makeLines())

    expect(processor.getViewModels().size).toBe(3)
    expect(processor.getViewModel('a')).toEqual({ id: 'a', index: 1, content: 'line-a' })
  })

  it('按插件顺序合并 style / lineNumber / Token[] content / columnHighlights', async () => {
    const tokens = [{ text: 'line-a', className: 'token identifier' }]
    const highlights = [{ startColumn: 0, endColumn: 4, style: { backgroundColor: '#ff0' } }]
    const { pluginManager, processor } = createHarness()

    const stylePlugin = createTestPlugin('style', (ctx) => ({
      [ctx.visibleLines[0].id]: [
        { container: 'view-line-content', style: { backgroundColor: 'red' }, pluginName: 'style' },
        { container: 'view-line-content', style: { fontWeight: 600 }, pluginName: 'style' },
        { container: 'line-number', content: [{ text: '1' }], pluginName: 'style' }
      ]
    }))
    const contentPlugin = createTestPlugin('content', (ctx) => ({
      [ctx.visibleLines[0].id]: [
        { container: 'line-number', content: '01', pluginName: 'content' },
        { container: 'line-content', content: tokens, pluginName: 'content' },
        { container: 'line-content', columnHighlights: highlights, pluginName: 'content' }
      ]
    }))
    await pluginManager.registerPlugin(stylePlugin)
    await pluginManager.registerPlugin(contentPlugin)

    await processor.process([makeLines()[0]])

    const vm = processor.getViewModel('a')
    expect(vm?.style).toEqual({ backgroundColor: 'red', fontWeight: 600 })
    expect(vm?.lineNumber).toBe('01')
    expect(vm?.content).toBe(tokens)
    expect(vm?.columnHighlights).toEqual(highlights)
  })

  it('插件卸载并 invalidateAll 后旧 lineNumber / style / content 被重置为基础模型', async () => {
    const { pluginManager, processor } = createHarness()
    await pluginManager.registerPlugin(LineNumberPlugin)
    await pluginManager.registerPlugin(SyntaxHighlightPlugin)
    const line: CodeLine = { id: 'x', content: 'const x = 1', index: 1, meta: { bgColor: '#fee' } }

    const bgPlugin = createTestPlugin('bg', () => ({
      x: [{ container: 'view-line-content', style: { backgroundColor: '#fee' }, pluginName: 'bg' }]
    }))
    await pluginManager.registerPlugin(bgPlugin)

    await processor.process([line])
    const before = processor.getViewModel('x')!
    expect(before.lineNumber).toBe('1')
    expect(before.style).toEqual({ backgroundColor: '#fee' })
    expect(Array.isArray(before.content)).toBe(true)

    for (const plugin of pluginManager.getPlugins()) {
      await pluginManager.uninstallPlugin(plugin.name)
    }
    processor.invalidateAll()
    expect(processor.getViewModels().size).toBe(0)
    await processor.process([line])

    expect(processor.getViewModel('x')).toEqual({ id: 'x', index: 1, content: 'const x = 1' })
  })

  it('updateLinesMeta 仅失效目标行并浅合并 meta，其他行视图模型引用不变', async () => {
    const spy = vi.fn((context: { visibleLines: readonly CodeLine[] }): ProcessedResult => {
      const result: ProcessedResult = {}
      for (const line of context.visibleLines) {
        if (line.meta?.bgColor) {
          result[line.id] = [{ container: 'view-line-content', style: { backgroundColor: line.meta.bgColor }, pluginName: 'bg' }]
        }
      }
      return result
    })
    const lines: CodeLine[] = makeLines().map((line) => ({ ...line, meta: { bgColor: 'yellow' } }))
    const { pluginManager, processor } = createHarness(lines)
    await pluginManager.registerPlugin(createTestPlugin('bg', spy))

    await processor.process(lines)
    const aBefore = processor.getViewModel('a')
    const cBefore = processor.getViewModel('c')
    spy.mockClear()

    processor.updateLinesMeta([{ id: 'b', meta: { columnHighlights: [] } }])
    expect(lines[1].meta?.bgColor).toBe('yellow')
    expect(lines[1].meta?.columnHighlights).toEqual([])
    expect(lines[0].meta?.bgColor).toBe('yellow')

    processor.updateLinesMeta([{ id: 'b', meta: { bgColor: 'blue' } }])
    expect(lines[1].meta?.bgColor).toBe('blue')

    await processor.process(lines)
    expect(spy).toHaveBeenCalledTimes(1)
    expect(spy.mock.calls[0][0].visibleLines.map((line) => line.id)).toEqual(['b'])
    expect(processor.getViewModel('a')).toBe(aBefore)
    expect(processor.getViewModel('c')).toBe(cBefore)
    expect(processor.getViewModel('b')?.style).toEqual({ backgroundColor: 'blue' })
  })

  it('codeLines 替换 / 重排后 updateLinesMeta 按 id 命中新位置，未知 id 安全跳过', () => {
    const initial = makeLines()
    const { processor, setLines } = createHarness(initial)

    const reordered: CodeLine[] = [
      { id: 'c', content: 'new-c', index: 1 },
      { id: 'a', content: 'new-a', index: 2 }
    ]
    setLines(reordered)

    expect(() => {
      processor.updateLinesMeta([
        { id: 'a', meta: { bgColor: 'green' } },
        { id: 'b', meta: { bgColor: 'red' } },
        { id: 'missing', meta: { bgColor: 'pink' } }
      ])
    }).not.toThrow()

    expect(reordered[1].meta).toEqual({ bgColor: 'green' })
    expect(reordered[0].meta).toBeUndefined()
    expect(initial[0].meta).toBeUndefined()
  })

  it('每次处理实时读取 getPlugins，动态注册插件后可进入处理', async () => {
    const { pluginManager, processor } = createHarness()
    const lines = makeLines()

    await processor.process(lines)
    expect(processor.getViewModel('a')?.lineNumber).toBeUndefined()

    await pluginManager.registerPlugin(LineNumberPlugin)
    processor.invalidateAll()
    await processor.process(lines)
    expect(processor.getViewModel('a')?.lineNumber).toBe('1')
  })

  it('异步插件慢响应不会覆盖更新的代次', async () => {
    const deferreds: Array<(result: ProcessedResult) => void> = []
    const slowPlugin = createTestPlugin(
      'slow',
      () =>
        new Promise<ProcessedResult>((resolve) => {
          deferreds.push(resolve)
        })
    )
    const { pluginManager, processor } = createHarness()
    await pluginManager.registerPlugin(slowPlugin)
    const lines = [makeLines()[0]]

    const firstRun = processor.process(lines)
    expect(deferreds).toHaveLength(1)

    processor.invalidateAll()
    const secondRun = processor.process(lines)
    expect(deferreds).toHaveLength(2)

    deferreds[1]({ a: [{ container: 'line-content', content: 'new-result', pluginName: 'slow' }] })
    expect(await secondRun).toBe(true)
    expect(processor.getViewModel('a')?.content).toBe('new-result')

    deferreds[0]({ a: [{ container: 'line-content', content: 'stale-result', pluginName: 'slow' }] })
    expect(await firstRun).toBe(false)
    expect(processor.getViewModel('a')?.content).toBe('new-result')
  })

  it('destroy 后不再处理，进行中的异步结果也不会写入缓存', async () => {
    const deferreds: Array<(result: ProcessedResult) => void> = []
    const spy = vi.fn(
      () =>
        new Promise<ProcessedResult>((resolve) => {
          deferreds.push(resolve)
        })
    )
    const { pluginManager, processor } = createHarness()
    await pluginManager.registerPlugin(createTestPlugin('pending', spy))
    const lines = makeLines()

    const inflight = processor.process(lines)
    expect(spy).toHaveBeenCalledTimes(1)
    processor.destroy()

    deferreds[0]({ a: [{ container: 'line-content', content: 'ignored', pluginName: 'pending' }] })
    expect(await inflight).toBe(false)
    expect(await processor.process(lines)).toBe(false)
    expect(spy).toHaveBeenCalledTimes(1)
    expect(processor.getViewModels().size).toBe(0)
  })

  it('同一批次重复 id 只处理一次，缺省 pluginName 由 Core 补齐，空列高亮不写入模型', async () => {
    const { pluginManager, setLines } = createHarness()
    const processor = createLineProcessor({ pluginManager, getCodeLines: () => makeLines() })
    const spy = vi.fn((context: { visibleLines: readonly CodeLine[] }): ProcessedResult => {
      const result: ProcessedResult = {}
      for (const line of context.visibleLines) {
        // 省略 pluginName 模拟纯 JS 插件，验证 Core 运行时 ?? 兜底分支
        result[line.id] = [
          { container: 'view-line-content', pluginName: undefined as never },
          { container: 'line-content', columnHighlights: [], pluginName: undefined as never },
          { container: 'line-content', pluginName: undefined as never }
        ]
      }
      return result
    })
    await pluginManager.registerPlugin(createTestPlugin('bare', spy))
    setLines(makeLines())

    const line = makeLines()[0]
    expect(await processor.process([line, line])).toBe(true)
    expect(spy).toHaveBeenCalledTimes(1)
    expect(spy.mock.calls[0][0].visibleLines).toHaveLength(1)
    expect(processor.getViewModel('a')).toEqual({ id: 'a', index: 1, content: 'line-a' })
  })

  it('LineNumberPlugin 尊重 hideLineNumber，ColumnHighlightPlugin 过滤非法输入并复制样式', async () => {
    const lines: CodeLine[] = [
      { id: 'a', content: 'aaa', index: 1, meta: { hideLineNumber: true, columnHighlights: 'bad' as never } },
      { id: 'b', content: 'bbb', index: 2, meta: { columnHighlights: [] } },
      {
        id: 'c',
        content: 'ccc',
        index: 3,
        meta: { columnHighlights: [{ startColumn: 1, endColumn: 3, style: { backgroundColor: 'red' } }] }
      }
    ]
    const { pluginManager, processor } = createHarness(lines)
    const factoryPlugin = createColumnHighlightPlugin()
    expect(factoryPlugin).toBe(ColumnHighlightPlugin)

    await pluginManager.registerPlugin(LineNumberPlugin)
    await pluginManager.registerPlugin(ColumnHighlightPlugin)
    await processor.process(lines)

    expect(processor.getViewModel('a')?.lineNumber).toBeUndefined()
    expect(processor.getViewModel('b')?.columnHighlights).toBeUndefined()
    expect(processor.getViewModel('c')?.columnHighlights).toEqual(lines[2].meta?.columnHighlights)

    const modelHighlights = processor.getViewModel('c')?.columnHighlights
    modelHighlights![0].style!.backgroundColor = 'blue'
    expect(lines[2].meta?.columnHighlights?.[0].style?.backgroundColor).toBe('red')
  })

  it('destroy 后 updateLinesMeta 直接忽略不修改原行 meta', () => {
    const lines = makeLines()
    const { processor } = createHarness(lines)
    processor.destroy()
    processor.updateLinesMeta([{ id: 'a', meta: { bgColor: 'red' } }])
    expect(lines[0].meta).toBeUndefined()
  })
})
