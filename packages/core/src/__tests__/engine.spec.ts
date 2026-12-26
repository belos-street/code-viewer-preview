import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { CodeViewerEngine, createCodeViewerEngine } from '../engine'
import { EventName } from '../event-bus'
import { CodeViewerTheme, type Plugin, type ProcessedResult, type RawCodeLine } from '../types'
import { LineBgColorPlugin, LineNumberPlugin, SyntaxHighlightPlugin } from '../plugins'

const makeRawLines = (): RawCodeLine[] => [
  { id: 'l1', content: 'const alpha = 1' },
  { id: 'l2', content: 'const beta = 2' },
  { id: 'l3', content: 'const gamma = 3' }
]

const createCounterPlugin = (name: string): Plugin & { install: ReturnType<typeof vi.fn>; uninstall: ReturnType<typeof vi.fn> } => {
  const baseProcessed = (context: { visibleLines: readonly { id: string }[] }): ProcessedResult => {
    const result: ProcessedResult = {}
    for (const line of context.visibleLines) {
      result[line.id] = [{ container: 'line-number', content: name, pluginName: name }]
    }
    return result
  }
  return {
    name,
    install: vi.fn(),
    uninstall: vi.fn(),
    processedLines: vi.fn(baseProcessed)
  } as Plugin & { install: ReturnType<typeof vi.fn>; uninstall: ReturnType<typeof vi.fn> }
}

describe('CodeViewerEngine', () => {
  beforeEach(() => {
    vi.spyOn(console, 'warn').mockImplementation(() => {})
  })

  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('导出 createCodeViewerEngine 工厂并返回 CodeViewerEngine 实例', () => {
    const engine = createCodeViewerEngine({ code: makeRawLines() })
    expect(engine).toBeInstanceOf(CodeViewerEngine)
    expect(engine.getCodeLines()).toHaveLength(3)
    expect(engine.getCodeLines()[1]).toMatchObject({ id: 'l2', index: 2 })
    return engine.destroy()
  })

  it('subscribe / getVersion 在状态变化时递增并通知，退订后不再通知（方法可解绑调用）', async () => {
    const engine = createCodeViewerEngine({ code: makeRawLines(), size: 'medium' })
    const { subscribe, getVersion } = engine
    expect(getVersion()).toBe(0)

    const listener = vi.fn()
    const unsubscribe = subscribe(listener)
    engine.setSize('large')
    expect(getVersion()).toBe(1)
    expect(listener).toHaveBeenCalledTimes(1)

    unsubscribe()
    engine.setSize('small')
    expect(getVersion()).toBe(2)
    expect(listener).toHaveBeenCalledTimes(1)
    await engine.destroy()
  })

  it('setCode 失效缓存并按新数组重建 index 与视图模型，缺 id 时兜底并警告', async () => {
    const engine = createCodeViewerEngine({ code: makeRawLines() })
    await engine.setPlugins([LineNumberPlugin])
    await engine.processVisibleLines(engine.getCodeLines())
    expect(engine.getLineViewModel('l2')?.lineNumber).toBe('2')

    const next: RawCodeLine[] = [
      { id: 'l3', content: 'reordered gamma' },
      { id: 'l1', content: 'updated alpha' },
      { content: 'missing id line' } as RawCodeLine
    ]
    await engine.setCode(next)

    const codeLines = engine.getCodeLines()
    expect(codeLines.map((line) => line.index)).toEqual([1, 2, 3])
    expect(codeLines[2].id).toBe('line-3')
    expect(console.warn).toHaveBeenCalled()

    await engine.processVisibleLines(codeLines)
    expect(engine.getLineViewModel('l3')?.lineNumber).toBe('1')
    expect(engine.getLineViewModel('l3')?.content).toBe('reordered gamma')
    expect(engine.getLineViewModel('l1')?.lineNumber).toBe('2')
    await engine.destroy()
  })

  it('缺 id 与重复 id 各自聚合为单条告警，重复 id 不做自动改名', () => {
    const warnSpy = vi.mocked(console.warn)
    const engine = createCodeViewerEngine({
      code: [
        { id: 'dup', content: 'first' },
        { id: 'dup', content: 'second' },
        { content: 'missing-1' } as RawCodeLine,
        { content: 'missing-2' } as RawCodeLine
      ]
    })
    expect(engine.getCodeLines().map((line) => line.id)).toEqual(['dup', 'dup', 'line-3', 'line-4'])
    expect(warnSpy).toHaveBeenCalledTimes(2)
    expect(warnSpy.mock.calls[0][0]).toContain('2 line(s) have no id')
    expect(warnSpy.mock.calls[1][0]).toContain('duplicate line id(s) detected: dup')
    return engine.destroy()
  })

  it('setCode 替换 codeLines 数组引用，updateLinesMeta 只改 meta 不改 content', async () => {
    const engine = createCodeViewerEngine({ code: makeRawLines() })
    const beforeLines = engine.getCodeLines()
    const beforeLine = beforeLines[0]
    const beforeContent = beforeLine.content

    await engine.updateLinesMeta([{ id: 'l1', meta: { bgColor: '#123456' } }])
    expect(engine.getCodeLines()).toBe(beforeLines)
    expect(beforeLine.content).toBe(beforeContent)
    expect(beforeLine.meta?.bgColor).toBe('#123456')

    await engine.setCode(makeRawLines())
    expect(engine.getCodeLines()).not.toBe(beforeLines)
    await engine.destroy()
  })

  it('maxCacheSize 透传到 LineProcessor，当前可见行始终保留且缩回小批次后限制上限', async () => {
    const engine = createCodeViewerEngine({ code: makeRawLines(), maxCacheSize: 1 })
    await engine.processVisibleLines(engine.getCodeLines())
    expect(engine.lineProcessor.getViewModels().size).toBe(3)
    expect(engine.getLineViewModel('l1')?.content).toBe('const alpha = 1')

    await engine.processVisibleLines([engine.getCodeLines()[2]])
    expect(engine.lineProcessor.getViewModels().size).toBe(1)
    expect(engine.getLineViewModel('l1')).toBeUndefined()
    expect(engine.getLineViewModel('l3')?.content).toBe('const gamma = 3')
    await engine.destroy()
  })

  it('setLanguage 失效行缓存并 emit LANGUAGE_CHANGED，重新调用插件', async () => {
    const languageSpy = vi.fn()
    const engine = createCodeViewerEngine({ code: makeRawLines(), language: 'javascript' })
    engine.eventBus.on(EventName.LANGUAGE_CHANGED, languageSpy)
    await engine.setPlugins([SyntaxHighlightPlugin])
    await engine.processVisibleLines(engine.getCodeLines())

    await engine.setLanguage('python')
    expect(languageSpy).toHaveBeenCalledWith('python')
    expect(engine.getLanguage()).toBe('python')
    const vm = engine.getLineViewModel('l1')
    expect(Array.isArray(vm?.content)).toBe(true)
    await engine.destroy()
  })

  it('setTheme emit THEME_CHANGED 但不失效行缓存、不重新跑插件', async () => {
    const highlightSpy = vi.fn((context: Parameters<NonNullable<Plugin['processedLines']>>[0]) =>
      SyntaxHighlightPlugin.processedLines(context)
    )
    const trackedHighlight: Plugin = { ...SyntaxHighlightPlugin, processedLines: highlightSpy }
    const engine = createCodeViewerEngine({ code: makeRawLines(), language: 'javascript' })
    const themeSpy = vi.fn()
    engine.eventBus.on(EventName.THEME_CHANGED, themeSpy)

    await engine.setPlugins([trackedHighlight])
    await engine.processVisibleLines(engine.getCodeLines())
    const callsBefore = highlightSpy.mock.calls.length
    expect(callsBefore).toBeGreaterThan(0)

    engine.setTheme(CodeViewerTheme.DraculaDark)
    expect(themeSpy).toHaveBeenCalledWith(CodeViewerTheme.DraculaDark)
    expect(engine.getTheme()).toBe(CodeViewerTheme.DraculaDark)
    expect(highlightSpy.mock.calls.length).toBe(callsBefore)

    engine.setTheme('my-custom-skin')
    expect(themeSpy).toHaveBeenLastCalledWith('my-custom-skin')
    expect(engine.getTheme()).toBe('my-custom-skin')
    expect(highlightSpy.mock.calls.length).toBe(callsBefore)
    await engine.destroy()
  })

  it('setSize 更新尺寸但不触发重新分词', async () => {
    const highlightSpy = vi.fn((context: Parameters<NonNullable<Plugin['processedLines']>>[0]) =>
      SyntaxHighlightPlugin.processedLines(context)
    )
    const engine = createCodeViewerEngine({
      code: makeRawLines(),
      language: 'javascript',
      size: 'medium'
    })
    await engine.setPlugins([{ ...SyntaxHighlightPlugin, processedLines: highlightSpy }])
    await engine.processVisibleLines(engine.getCodeLines())
    const callsBefore = highlightSpy.mock.calls.length

    engine.setSize('large')
    expect(engine.getSize()).toBe('large')
    expect(engine.pluginManager.getContext().size).toBe('large')
    expect(highlightSpy.mock.calls.length).toBe(callsBefore)
    await engine.destroy()
  })

  it('setPlugins 按 name / 实例 diff，重复同内容数组不重复装卸也不重算', async () => {
    const pluginA = createCounterPlugin('plugin-a')
    const pluginB = createCounterPlugin('plugin-b')
    const engine = createCodeViewerEngine({ code: makeRawLines() })
    await engine.processVisibleLines(engine.getCodeLines())

    await engine.setPlugins([pluginA])
    expect(pluginA.install).toHaveBeenCalledTimes(1)
    expect(engine.getLineViewModel('l1')?.lineNumber).toBe('plugin-a')

    const processCallsAfterFirst = (pluginA.processedLines as ReturnType<typeof vi.fn>).mock.calls.length
    await engine.setPlugins([pluginA])
    expect(pluginA.install).toHaveBeenCalledTimes(1)
    expect(pluginA.uninstall).not.toHaveBeenCalled()
    expect((pluginA.processedLines as ReturnType<typeof vi.fn>).mock.calls.length).toBe(processCallsAfterFirst)

    await engine.setPlugins([pluginA, pluginB])
    expect(pluginA.install).toHaveBeenCalledTimes(1)
    expect(pluginA.uninstall).not.toHaveBeenCalled()
    expect(pluginB.install).toHaveBeenCalledTimes(1)
    expect(engine.getLineViewModel('l1')?.lineNumber).toBe('plugin-b')

    await engine.setPlugins([pluginB])
    expect(pluginA.uninstall).toHaveBeenCalledTimes(1)
    expect(engine.getLineViewModel('l1')?.lineNumber).toBe('plugin-b')

    const pluginA2 = createCounterPlugin('plugin-a')
    await engine.setPlugins([pluginA2, pluginB])
    expect(pluginA2.install).toHaveBeenCalledTimes(1)
    expect(pluginB.uninstall).not.toHaveBeenCalled()
    expect(pluginB.install).toHaveBeenCalledTimes(1)
    expect(engine.getLineViewModel('l1')?.lineNumber).toBe('plugin-b')

    await engine.setPlugins([pluginB, pluginA2])
    expect(engine.getLineViewModel('l1')?.lineNumber).toBe('plugin-a')
    await engine.destroy()
  })

  it('外部直接调用 pluginManager.registerPlugin / uninstallPlugin 自动失效重算并 bump 版本', async () => {
    const engine = createCodeViewerEngine({ code: makeRawLines() })
    await engine.processVisibleLines(engine.getCodeLines())
    expect(engine.getLineViewModel('l1')?.lineNumber).toBeUndefined()

    const listener = vi.fn()
    engine.subscribe(listener)
    const beforeRegisterVersion = engine.getVersion()

    await engine.pluginManager.registerPlugin(LineNumberPlugin)
    expect(engine.getVersion()).toBeGreaterThan(beforeRegisterVersion)
    await vi.waitFor(() => {
      expect(engine.getLineViewModel('l1')?.lineNumber).toBe('1')
    })

    const beforeUninstallVersion = engine.getVersion()
    await engine.pluginManager.uninstallPlugin('line-number')
    expect(engine.getVersion()).toBeGreaterThan(beforeUninstallVersion)
    await vi.waitFor(() => {
      expect(engine.getLineViewModel('l1')?.lineNumber).toBeUndefined()
      expect(engine.getLineViewModel('l1')?.content).toBe('const alpha = 1')
    })
    expect(listener).toHaveBeenCalled()
    await engine.destroy()
  })

  it('refresh 强制清缓存重算；search 与 updateLinesMeta 代理正确', async () => {
    const numberSpy = vi.fn(LineNumberPlugin.processedLines)
    const engine = createCodeViewerEngine({
      code: makeRawLines().map((line) => ({ ...line, content: line.id === 'l2' ? 'beta hit' : line.content }))
    })
    await engine.setPlugins([{ ...LineNumberPlugin, processedLines: numberSpy }, LineBgColorPlugin])
    await engine.processVisibleLines(engine.getCodeLines())
    const callsBefore = numberSpy.mock.calls.length

    await engine.refresh()
    expect(numberSpy.mock.calls.length).toBeGreaterThan(callsBefore)

    const searchResult = engine.search({ keyword: 'beta' })
    expect(searchResult).toHaveLength(1)
    expect(searchResult[0].line.id).toBe('l2')

    await engine.updateLinesMeta([{ id: 'l2', meta: { bgColor: '#112233' } }])
    expect(engine.getLineViewModel('l2')?.style?.backgroundColor).toBe('#112233')
    expect(engine.getLineViewModel('l1')?.style).toBeUndefined()
    await engine.destroy()
  })

  it('destroy 卸载全部插件并停止后续通知与状态更新', async () => {
    const plugin = createCounterPlugin('destroy-me')
    const engine = createCodeViewerEngine({ code: makeRawLines(), size: 'medium' })
    await engine.setPlugins([plugin])
    const listener = vi.fn()
    engine.subscribe(listener)
    const versionBefore = engine.getVersion()

    await engine.destroy()
    expect(plugin.uninstall).toHaveBeenCalledTimes(1)
    expect(engine.pluginManager.getPlugins()).toHaveLength(0)

    engine.setSize('small')
    await engine.setLanguage('go')
    await engine.processVisibleLines(engine.getCodeLines())
    expect(engine.getSize()).toBe('medium')
    expect(engine.getLanguage()).toBeUndefined()
    expect(engine.getVersion()).toBe(versionBefore)
    expect(listener).not.toHaveBeenCalled()
    await engine.destroy()
  })

  it('声明式行盒子实测高度缓存：去重通知、清理已删除行与 destroy 后拒绝写入', async () => {
    const engine = createCodeViewerEngine({ code: makeRawLines() })
    const listener = vi.fn()
    engine.subscribe(listener)

    expect(engine.getMeasuredBoxHeight('l1')).toBeUndefined()

    engine.setMeasuredBoxHeight('l1', 82.34)
    expect(engine.getMeasuredBoxHeight('l1')).toBe(82.3)
    expect(listener).toHaveBeenCalledTimes(1)

    engine.setMeasuredBoxHeight('l1', 82.1)
    expect(engine.getMeasuredBoxHeight('l1')).toBe(82.3)
    expect(listener).toHaveBeenCalledTimes(1)

    engine.setMeasuredBoxHeight('l2', 120)
    expect(listener).toHaveBeenCalledTimes(2)

    engine.setMeasuredBoxHeight('l2', -5)
    engine.setMeasuredBoxHeight('l2', Number.NaN)
    engine.setMeasuredBoxHeight('l2', Number.POSITIVE_INFINITY)
    expect(engine.getMeasuredBoxHeight('l2')).toBe(120)
    expect(listener).toHaveBeenCalledTimes(2)

    await engine.setCode([
      { id: 'l2', content: 'const beta = 3' },
      { id: 'l3', content: 'const gamma = 4' }
    ])
    expect(engine.getMeasuredBoxHeight('l1')).toBeUndefined()
    expect(engine.getMeasuredBoxHeight('l2')).toBe(120)

    await engine.destroy()
    expect(engine.getMeasuredBoxHeight('l2')).toBeUndefined()
    engine.setMeasuredBoxHeight('l2', 99)
    expect(engine.getMeasuredBoxHeight('l2')).toBeUndefined()
  })

  it('setPlugins 同名但不同实例时卸载旧实例并安装新实例', async () => {
    const first = createCounterPlugin('shared-name')
    const replacement = createCounterPlugin('shared-name')
    replacement.processedLines = vi.fn((context) => {
      const result: ProcessedResult = {}
      for (const line of context.visibleLines) {
        result[line.id] = [{ container: 'line-content', content: 'from-replacement', pluginName: 'shared-name' }]
      }
      return result
    })
    const other = createCounterPlugin('other')
    const engine = createCodeViewerEngine({ code: makeRawLines() })

    await engine.setPlugins([first, other])
    await engine.processVisibleLines(engine.getCodeLines())
    expect(first.install).toHaveBeenCalledTimes(1)

    await engine.setPlugins([replacement, other])
    expect(first.uninstall).toHaveBeenCalledTimes(1)
    expect(replacement.install).toHaveBeenCalledTimes(1)
    expect(other.uninstall).not.toHaveBeenCalled()
    expect(other.install).toHaveBeenCalledTimes(1)

    await engine.processVisibleLines(engine.getCodeLines())
    expect(engine.getLineViewModel('l1')?.content).toBe('from-replacement')
    expect(replacement.processedLines).toHaveBeenCalled()
    await engine.destroy()
  })

  it('destroy 后 subscribe 返回空退订函数且不注册监听', async () => {
    const engine = createCodeViewerEngine({ code: makeRawLines() })
    await engine.destroy()
    const listener = vi.fn()

    const unsubscribe = engine.subscribe(listener)
    engine.setSize('large')
    unsubscribe()

    expect(engine.getSize()).toBe('medium')
    expect(listener).not.toHaveBeenCalled()
  })

  it('插件处理抛错时引擎捕获错误并保留后续刷新能力', async () => {
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {})
    const brokenPlugin: Plugin = {
      name: 'broken',
      install() {},
      uninstall() {},
      processedLines(): ProcessedResult {
        throw new Error('tokenizer boom')
      }
    }
    const engine = createCodeViewerEngine({ code: makeRawLines() })
    await engine.setPlugins([brokenPlugin])
    await engine.processVisibleLines(engine.getCodeLines())
    expect(errorSpy).toHaveBeenCalledWith('Error processing lines:', expect.any(Error))

    errorSpy.mockClear()
    await engine.setPlugins([LineNumberPlugin])
    await engine.processVisibleLines(engine.getCodeLines())
    expect(engine.getLineViewModel('l1')?.lineNumber).toBe('1')
    expect(errorSpy).not.toHaveBeenCalled()
    await engine.destroy()
  })
})
