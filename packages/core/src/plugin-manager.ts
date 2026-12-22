import type { CodeViewerThemeValue, MaybeGetter, Plugin, PluginContext, PluginManagerOptions } from './types'
import { CodeViewerTheme, type CodeItemSize, type LanguageProps } from './types'
import { EventName } from './event-bus'

const resolveOption = <T>(value: MaybeGetter<T> | undefined, fallback: T): T => {
  if (typeof value === 'function') {
    return (value as () => T)()
  }
  return value === undefined ? fallback : value
}

/**
 * 插件管理器：管理插件安装、卸载、销毁与事件通知（框架无关）。
 */
export class PluginManager {
  public plugins: Map<string, Plugin> = new Map()
  public options: PluginManagerOptions

  constructor(options: PluginManagerOptions) {
    this.options = options
  }

  /**
   * 基于当前 options 生成一次纯数据上下文快照，允许调用方覆盖字段（如本次待处理的可见行）。
   */
  getContext(overrides: Partial<PluginContext> = {}): PluginContext {
    const language: LanguageProps | undefined = resolveOption<LanguageProps | undefined>(
      this.options.language,
      undefined
    )
    const context: PluginContext = {
      codeLines: resolveOption(this.options.codeLines, []),
      visibleLines: resolveOption(this.options.visibleLines, []),
      language,
      theme: resolveOption<CodeViewerThemeValue>(this.options.theme, CodeViewerTheme.VSCode),
      size: resolveOption<CodeItemSize>(this.options.size, 'medium'),
      eventBus: this.options.eventBus
    }
    return { ...context, ...overrides }
  }

  async registerPlugin(plugin: Plugin): Promise<void> {
    if (this.plugins.has(plugin.name)) {
      console.warn(`Plugin "${plugin.name}" already exists. Skipping registration.`)
      return
    }
    this.plugins.set(plugin.name, plugin)
    const context = this.getContext()
    try {
      await plugin.install(context)
    } catch (error) {
      this.plugins.delete(plugin.name)
      throw error
    }
    this.options.eventBus.emit(EventName.PLUGIN_INSTALLED, plugin)
  }

  async uninstallPlugin(pluginName: string): Promise<void> {
    const plugin = this.plugins.get(pluginName)
    if (!plugin) {
      console.warn(`Plugin "${pluginName}" does not exist. Skipping uninstallation.`)
      return
    }
    const context = this.getContext()
    try {
      await plugin.uninstall(context)
      this.plugins.delete(pluginName)
    } catch (error) {
      console.error(`Error uninstalling plugin "${pluginName}":`, error)
      throw error
    }
    this.options.eventBus.emit(EventName.PLUGIN_UNINSTALLED, plugin)
  }

  getPlugins(): Plugin[] {
    return Array.from(this.plugins.values())
  }

  async destroy(): Promise<void> {
    for (const plugin of this.getPlugins()) {
      await this.uninstallPlugin(plugin.name)
    }
  }
}
