import type { Emitter } from 'mitt'
import { CodeViewerTheme, type CodeItemSize, type CodeLine, type CodeViewerThemeValue, type LanguageProps, type LineViewModel, type Plugin, type RawCodeLine } from './types'
import { createEventBus, EventName, type EventPayloads } from './event-bus'
import { PluginManager } from './plugin-manager'
import { LineProcessor, type LineMetaUpdate } from './line-processor'
import { searchCodeLines, type SearchOptions, type SearchResult } from './search-code'

export type CodeViewerEngineOptions = {
  code?: readonly RawCodeLine[]
  language?: LanguageProps
  theme?: CodeViewerThemeValue
  size?: CodeItemSize
  eventBus?: Emitter<EventPayloads>
  /** 行视图模型 LRU 缓存上限，默认 4096 行 */
  maxCacheSize?: number
}

const buildCodeLines = (rawLines: readonly RawCodeLine[]): CodeLine[] => {
  const seenIds = new Set<string>()
  const duplicateIds = new Set<string>()
  let missingIdCount = 0

  const lines = rawLines.map((line, index) => {
    const id = line.id || `line-${index + 1}`
    if (!line.id) missingIdCount += 1
    if (seenIds.has(id)) duplicateIds.add(id)
    seenIds.add(id)
    return { ...line, id, index: index + 1 }
  })

  if (missingIdCount > 0) {
    console.warn(
      `CodeViewer: ${missingIdCount} line(s) have no id; fallback ids "line-<index>" were generated.`
    )
  }
  if (duplicateIds.size > 0) {
    const preview = Array.from(duplicateIds).slice(0, 5).join(', ')
    const more = duplicateIds.size > 5 ? ` (+${duplicateIds.size - 5} more)` : ''
    console.warn(
      `CodeViewer: duplicate line id(s) detected: ${preview}${more}. Line ids must be unique; duplicate lines share cache keys and may overwrite each other.`
    )
  }
  return lines
}

/**
 * 框架无关的 Headless 引擎：统一管理代码行、插件、行视图模型缓存与版本号订阅。
 */
export class CodeViewerEngine {
  public readonly eventBus: Emitter<EventPayloads>
  public readonly pluginManager: PluginManager
  public readonly lineProcessor: LineProcessor

  private codeLines: CodeLine[]
  private language?: LanguageProps
  private theme: CodeViewerThemeValue
  private size: CodeItemSize
  private lastVisibleLines: readonly CodeLine[] = []
  private activePlugins: Plugin[] = []
  private measuredBoxHeights = new Map<string, number>()

  private version = 0
  private listeners = new Set<() => void>()
  private destroyed = false
  private batchUpdatingPlugins = false

  constructor(options: CodeViewerEngineOptions = {}) {
    this.eventBus = options.eventBus ?? createEventBus()
    this.codeLines = buildCodeLines(options.code ?? [])
    this.language = options.language
    this.theme = options.theme ?? CodeViewerTheme.VSCode
    this.size = options.size ?? 'medium'

    this.pluginManager = new PluginManager({
      codeLines: () => this.codeLines,
      visibleLines: () => this.lastVisibleLines,
      language: () => this.language,
      theme: () => this.theme,
      size: () => this.size,
      eventBus: this.eventBus
    })

    this.lineProcessor = new LineProcessor({
      pluginManager: this.pluginManager,
      getCodeLines: () => this.codeLines,
      getPlugins: () => this.activePlugins,
      ...(options.maxCacheSize !== undefined ? { maxCacheSize: options.maxCacheSize } : {})
    })

    this.eventBus.on(EventName.PLUGIN_INSTALLED, this.handleExternalPluginChange)
    this.eventBus.on(EventName.PLUGIN_UNINSTALLED, this.handleExternalPluginChange)
  }

  subscribe = (listener: () => void): (() => void) => {
    if (this.destroyed) return () => {}
    this.listeners.add(listener)
    return () => {
      this.listeners.delete(listener)
    }
  }

  getVersion = (): number => {
    return this.version
  }

  getCodeLines = (): readonly CodeLine[] => {
    return this.codeLines
  }

  getLanguage = (): LanguageProps | undefined => {
    return this.language
  }

  getTheme = (): CodeViewerThemeValue => {
    return this.theme
  }

  getSize = (): CodeItemSize => {
    return this.size
  }

  getLineViewModel(id: string): LineViewModel | undefined {
    return this.lineProcessor.getViewModel(id)
  }

  getMeasuredBoxHeight = (lineId: string): number | undefined => {
    return this.measuredBoxHeights.get(lineId)
  }

  /**
   * 记录适配层测得的行盒子像素高度（Vue / React 适配层共用同一入口）。
   * 忽略负数与非有限数；对 0.5px 以内抖动做死区去重，仅在数值变化时递增版本并通知订阅者。
   */
  setMeasuredBoxHeight = (lineId: string, height: number): void => {
    if (this.destroyed || !Number.isFinite(height) || height < 0) return
    const rounded = Math.round(height * 10) / 10
    const previous = this.measuredBoxHeights.get(lineId)
    if (previous !== undefined && Math.abs(previous - rounded) < 0.5) return
    this.measuredBoxHeights.set(lineId, rounded)
    this.notify()
  }

  processVisibleLines(visibleLines: readonly CodeLine[]): Promise<void> {
    this.lastVisibleLines = [...visibleLines]
    return this.runProcess()
  }

  async setCode(rawLines: readonly RawCodeLine[]): Promise<void> {
    if (this.destroyed) return
    this.codeLines = buildCodeLines(rawLines)

    // 将记录的可见行映射到新行对象，保证基于新内容立即重算
    const lineById = new Map<string, CodeLine>()
    for (const line of this.codeLines) lineById.set(line.id, line)
    const remappedVisible: CodeLine[] = []
    for (const line of this.lastVisibleLines) {
      const nextLine = lineById.get(line.id)
      if (nextLine) remappedVisible.push(nextLine)
    }
    this.lastVisibleLines = remappedVisible

    for (const lineId of Array.from(this.measuredBoxHeights.keys())) {
      if (!lineById.has(lineId)) this.measuredBoxHeights.delete(lineId)
    }

    this.lineProcessor.invalidateAll()
    this.notify()
    await this.runProcess()
  }

  async setLanguage(language: LanguageProps | undefined): Promise<void> {
    if (this.destroyed || this.language === language) return
    this.language = language
    this.lineProcessor.invalidateAll()
    this.eventBus.emit(EventName.LANGUAGE_CHANGED, language)
    this.notify()
    await this.runProcess()
  }

  setTheme(theme: CodeViewerThemeValue): void {
    if (this.destroyed || this.theme === theme) return
    this.theme = theme
    this.eventBus.emit(EventName.THEME_CHANGED, theme)
    this.notify()
  }

  setSize(size: CodeItemSize): void {
    if (this.destroyed || this.size === size) return
    this.size = size
    this.notify()
  }

  async setPlugins(plugins: readonly Plugin[]): Promise<void> {
    if (this.destroyed) return

    const nextPluginMap = new Map<string, Plugin>()
    for (const plugin of plugins) nextPluginMap.set(plugin.name, plugin)

    let changed = false
    const previousActive = this.activePlugins
    this.batchUpdatingPlugins = true
    try {
      for (const currentName of Array.from(this.pluginManager.plugins.keys())) {
        if (!nextPluginMap.has(currentName)) {
          await this.pluginManager.uninstallPlugin(currentName)
          changed = true
        }
      }
      for (const nextPlugin of nextPluginMap.values()) {
        const currentPlugin = this.pluginManager.plugins.get(nextPlugin.name)
        if (currentPlugin === nextPlugin) continue
        if (currentPlugin) {
          await this.pluginManager.uninstallPlugin(currentPlugin.name)
        }
        await this.pluginManager.registerPlugin(nextPlugin)
        changed = true
      }
    } finally {
      this.batchUpdatingPlugins = false
      this.activePlugins = []
      for (const name of nextPluginMap.keys()) {
        const installed = this.pluginManager.plugins.get(name)
        if (installed) this.activePlugins.push(installed)
      }
    }

    const orderChanged =
      previousActive.length !== this.activePlugins.length ||
      previousActive.some((plugin, index) => plugin !== this.activePlugins[index])
    if (!changed && !orderChanged) return

    this.lineProcessor.invalidateAll()
    this.notify()
    await this.runProcess()
  }

  updateLinesMeta(lineMetas: readonly LineMetaUpdate[]): Promise<void> {
    if (this.destroyed) return Promise.resolve()
    this.lineProcessor.updateLinesMeta(lineMetas)
    this.notify()
    return this.runProcess()
  }

  async refresh(): Promise<void> {
    if (this.destroyed) return
    this.lineProcessor.invalidateAll()
    this.notify()
    await this.runProcess()
  }

  search(options: SearchOptions): SearchResult[] {
    return searchCodeLines(this.codeLines, options)
  }

  async destroy(): Promise<void> {
    if (this.destroyed) return
    this.destroyed = true
    this.measuredBoxHeights.clear()
    this.listeners.clear()
    this.eventBus.off(EventName.PLUGIN_INSTALLED, this.handleExternalPluginChange)
    this.eventBus.off(EventName.PLUGIN_UNINSTALLED, this.handleExternalPluginChange)
    this.lineProcessor.destroy()
    await this.pluginManager.destroy()
  }

  private handleExternalPluginChange = (): void => {
    if (this.destroyed || this.batchUpdatingPlugins) return
    this.activePlugins = this.pluginManager.getPlugins()
    this.lineProcessor.invalidateAll()
    this.notify()
    void this.runProcess()
  }

  private async runProcess(): Promise<void> {
    if (this.destroyed) return
    try {
      const changed = await this.lineProcessor.process(this.lastVisibleLines)
      if (changed && !this.destroyed) {
        this.notify()
      }
    } catch (error) {
      console.error('Error processing lines:', error)
    }
  }

  private notify(): void {
    if (this.destroyed) return
    this.version += 1
    for (const listener of Array.from(this.listeners)) {
      listener()
    }
  }
}

export const createCodeViewerEngine = (options: CodeViewerEngineOptions = {}): CodeViewerEngine => {
  return new CodeViewerEngine(options)
}
