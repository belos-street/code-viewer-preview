import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { PluginManager } from '../plugin-manager'
import { EventName, createEventBus } from '../event-bus'
import { CodeViewerTheme, type CodeLine, type Plugin } from '../types'

const makeLines = (): CodeLine[] => [
  { id: 'l1', content: 'line 1', index: 1 },
  { id: 'l2', content: 'line 2', index: 2 }
]

const createTestPlugin = (name: string, overrides: Partial<Plugin> = {}): Plugin => ({
  name,
  install: vi.fn(),
  uninstall: vi.fn(),
  processedLines: vi.fn(() => ({})),
  ...overrides
})

describe('PluginManager', () => {
  beforeEach(() => {
    vi.spyOn(console, 'log')
    vi.spyOn(console, 'warn').mockImplementation(() => {})
    vi.spyOn(console, 'error').mockImplementation(() => {})
  })

  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('注册调用 install、emit PLUGIN_INSTALLED，且使用 getContext 解析响应式选项', async () => {
    const lines = makeLines()
    const eventBus = createEventBus()
    const installedSpy = vi.fn()
    eventBus.on(EventName.PLUGIN_INSTALLED, installedSpy)
    const manager = new PluginManager({
      codeLines: () => lines,
      visibleLines: () => [lines[1]],
      language: () => 'typescript',
      eventBus
    })
    const plugin = createTestPlugin('alpha')

    await manager.registerPlugin(plugin)

    expect(manager.plugins.get('alpha')).toBe(plugin)
    expect(manager.getPlugins()).toEqual([plugin])
    expect(plugin.install).toHaveBeenCalledTimes(1)
    expect(installedSpy).toHaveBeenCalledTimes(1)
    expect(installedSpy).toHaveBeenCalledWith(plugin)
    expect(console.log).not.toHaveBeenCalled()

    const contextArg = (plugin.install as unknown as ReturnType<typeof vi.fn>).mock.calls[0][0]
    expect(contextArg.codeLines).toEqual(lines)
    expect(contextArg.visibleLines).toEqual([lines[1]])
    expect(contextArg.language).toBe('typescript')
    expect(contextArg.theme).toBe(CodeViewerTheme.VSCode)
    expect(contextArg.size).toBe('medium')

    const overrideLine = lines[0]
    const overridden = manager.getContext({ visibleLines: [overrideLine] })
    expect(overridden.visibleLines).toEqual([overrideLine])
    expect(overridden.codeLines).toEqual(lines)
  })

  it('重复注册同名插件只警告并跳过，不重复 install', async () => {
    const eventBus = createEventBus()
    const installedSpy = vi.fn()
    eventBus.on(EventName.PLUGIN_INSTALLED, installedSpy)
    const manager = new PluginManager({ codeLines: [], eventBus })
    const first = createTestPlugin('dup')
    const second = createTestPlugin('dup')

    await manager.registerPlugin(first)
    await manager.registerPlugin(second)

    expect(first.install).toHaveBeenCalledTimes(1)
    expect(second.install).not.toHaveBeenCalled()
    expect(manager.plugins.get('dup')).toBe(first)
    expect(installedSpy).toHaveBeenCalledTimes(1)
    expect(console.warn).toHaveBeenCalledTimes(1)
    expect(console.log).not.toHaveBeenCalled()
  })

  it('install 抛错时回滚注册并向上抛出异常，且不 emit 已安装事件', async () => {
    const eventBus = createEventBus()
    const installedSpy = vi.fn()
    eventBus.on(EventName.PLUGIN_INSTALLED, installedSpy)
    const manager = new PluginManager({ codeLines: [], eventBus })
    const plugin = createTestPlugin('broken', {
      install: vi.fn(() => {
        throw new Error('install failed')
      })
    })

    await expect(manager.registerPlugin(plugin)).rejects.toThrow('install failed')
    expect(manager.plugins.has('broken')).toBe(false)
    expect(manager.getPlugins()).toHaveLength(0)
    expect(installedSpy).not.toHaveBeenCalled()
  })

  it('卸载调用 uninstall、移除插件并 emit PLUGIN_UNINSTALLED', async () => {
    const eventBus = createEventBus()
    const uninstalledSpy = vi.fn()
    eventBus.on(EventName.PLUGIN_UNINSTALLED, uninstalledSpy)
    const manager = new PluginManager({ codeLines: [], eventBus })
    const plugin = createTestPlugin('removable')
    await manager.registerPlugin(plugin)

    await manager.uninstallPlugin('removable')

    expect(plugin.uninstall).toHaveBeenCalledTimes(1)
    expect(manager.plugins.has('removable')).toBe(false)
    expect(uninstalledSpy).toHaveBeenCalledTimes(1)
    expect(uninstalledSpy).toHaveBeenCalledWith(plugin)
    expect(console.log).not.toHaveBeenCalled()
  })

  it('卸载不存在的插件仅警告不抛错', async () => {
    const manager = new PluginManager({ codeLines: [], eventBus: createEventBus() })
    await expect(manager.uninstallPlugin('missing')).resolves.toBeUndefined()
    expect(console.warn).toHaveBeenCalledTimes(1)
  })

  it('uninstall 抛错时向上抛出异常且不 emit 卸载事件', async () => {
    const eventBus = createEventBus()
    const uninstalledSpy = vi.fn()
    eventBus.on(EventName.PLUGIN_UNINSTALLED, uninstalledSpy)
    const manager = new PluginManager({ codeLines: [], eventBus })
    const plugin = createTestPlugin('stubborn', {
      uninstall: vi.fn(() => {
        throw new Error('uninstall failed')
      })
    })
    await manager.registerPlugin(plugin)

    await expect(manager.uninstallPlugin('stubborn')).rejects.toThrow('uninstall failed')
    expect(manager.plugins.has('stubborn')).toBe(true)
    expect(uninstalledSpy).not.toHaveBeenCalled()
  })

  it('destroy 卸载全部已安装插件', async () => {
    const manager = new PluginManager({ codeLines: [], eventBus: createEventBus() })
    const a = createTestPlugin('a')
    const b = createTestPlugin('b')
    await manager.registerPlugin(a)
    await manager.registerPlugin(b)

    await manager.destroy()

    expect(a.uninstall).toHaveBeenCalledTimes(1)
    expect(b.uninstall).toHaveBeenCalledTimes(1)
    expect(manager.getPlugins()).toHaveLength(0)
  })
})
