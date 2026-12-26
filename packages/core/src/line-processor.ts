import type { CodeLine, LineViewModel, Plugin, ProcessedItem, Token } from './types'
import type { PluginManager } from './plugin-manager'

export type LineMetaUpdate = {
  id: CodeLine['id']
  meta: NonNullable<CodeLine['meta']>
}

export type LineProcessorOptions = {
  pluginManager: PluginManager
  getCodeLines: () => readonly CodeLine[]
  getPlugins?: () => readonly Plugin[]
  /** 行视图模型 LRU 缓存上限，默认 4096 行，防止大文件从头滚到尾常驻全部 Token[] */
  maxCacheSize?: number
}

const DEFAULT_MAX_CACHE_SIZE = 4096

const normalizeMaxCacheSize = (value: number | undefined): number => {
  if (value === undefined || !Number.isFinite(value)) return DEFAULT_MAX_CACHE_SIZE
  return Math.max(1, Math.floor(value))
}

export const createBaseLineViewModel = (line: CodeLine): LineViewModel => ({
  id: line.id,
  index: line.index,
  content: line.content
})

const toPlainText = (content: string | Token[]): string => {
  return typeof content === 'string' ? content : content.map((token) => token.text).join('')
}

/**
 * 纯数据行处理器：缓存各插件合并后的 LineViewModel，不依赖任何框架渲染节点。
 */
export class LineProcessor {
  private pluginManager: PluginManager
  private getCodeLines: () => readonly CodeLine[]
  private getPlugins?: () => readonly Plugin[]
  private viewModels = new Map<string, LineViewModel>()
  private maxCacheSize: number
  private processVersion = 0
  private destroyed = false

  constructor(options: LineProcessorOptions) {
    this.pluginManager = options.pluginManager
    this.getCodeLines = options.getCodeLines
    this.getPlugins = options.getPlugins
    this.maxCacheSize = normalizeMaxCacheSize(options.maxCacheSize)
  }

  getViewModel(id: string): LineViewModel | undefined {
    const viewModel = this.viewModels.get(id)
    if (!viewModel) return undefined
    // 命中时移到 Map 尾部，使按插入序淘汰等价于 LRU
    this.viewModels.delete(id)
    this.viewModels.set(id, viewModel)
    return viewModel
  }

  getViewModels(): ReadonlyMap<string, LineViewModel> {
    return this.viewModels
  }

  invalidateAll(): void {
    this.viewModels.clear()
    this.processVersion += 1
  }

  updateLinesMeta(lineMetas: readonly LineMetaUpdate[]): void {
    if (this.destroyed) return

    const positionById = new Map<string, number>()
    const codeLines = this.getCodeLines()
    codeLines.forEach((line, index) => positionById.set(line.id, index))

    for (const item of lineMetas) {
      const position = positionById.get(item.id)
      if (position === undefined) continue
      const codeLine = codeLines[position]
      codeLine.meta = { ...codeLine.meta, ...item.meta }
      this.viewModels.delete(codeLine.id)
    }
    // 递增代次使进行中的旧批次结果失效，但仅清除目标行的缓存
    this.processVersion += 1
  }

  async process(visibleLines: readonly CodeLine[]): Promise<boolean> {
    if (this.destroyed) return false

    const pending: CodeLine[] = []
    const seenIds = new Set<string>()
    const protectedIds = new Set<string>()
    for (const line of visibleLines) {
      protectedIds.add(line.id)
      if (this.viewModels.has(line.id) || seenIds.has(line.id)) continue
      seenIds.add(line.id)
      pending.push(line)
    }
    if (pending.length === 0) {
      this.trimCache(protectedIds)
      return false
    }

    const version = this.processVersion
    const plugins = this.getPlugins ? [...this.getPlugins()] : this.pluginManager.getPlugins()
    const mergedItems = new Map<string, ProcessedItem[]>()

    if (plugins.length > 0) {
      const context = this.pluginManager.getContext({ visibleLines: [...pending] })
      const rawResults = await Promise.all(plugins.map((plugin) => plugin.processedLines(context)))

      if (this.destroyed || version !== this.processVersion) return false

      plugins.forEach((plugin, pluginIndex) => {
        const pluginResult = rawResults[pluginIndex] || {}
        for (const lineId of Object.keys(pluginResult)) {
          const items = pluginResult[lineId] || []
          const target = mergedItems.get(lineId) || []
          for (const item of items) {
            target.push({ ...item, pluginName: item.pluginName ?? plugin.name })
          }
          mergedItems.set(lineId, target)
        }
      })
    }

    if (this.destroyed || version !== this.processVersion) return false

    for (const line of pending) {
      const viewModel = createBaseLineViewModel(line)
      const items = mergedItems.get(line.id)
      if (items) {
        for (const item of items) {
          if (item.container === 'view-line-content' && item.style) {
            viewModel.style = { ...viewModel.style, ...item.style }
          } else if (item.container === 'line-number' && item.content !== undefined) {
            viewModel.lineNumber = toPlainText(item.content)
          } else if (item.container === 'line-content') {
            if (item.content !== undefined) {
              viewModel.content = item.content
            }
            if (item.columnHighlights && item.columnHighlights.length > 0) {
              viewModel.columnHighlights = item.columnHighlights
            }
          }
        }
      }
      this.setViewModel(line.id, viewModel)
    }
    this.trimCache(protectedIds)

    return true
  }

  private setViewModel(id: string, viewModel: LineViewModel): void {
    this.viewModels.delete(id)
    this.viewModels.set(id, viewModel)
  }

  /**
   * 超出容量时按最久未使用顺序淘汰非可见行；当前可见行始终保留，
   * 即使单批可见行数超过 maxCacheSize 也不会被同批淘汰。
   */
  private trimCache(protectedIds: ReadonlySet<string>): void {
    if (this.viewModels.size <= this.maxCacheSize) return
    for (const id of Array.from(this.viewModels.keys())) {
      if (this.viewModels.size <= this.maxCacheSize) break
      if (protectedIds.has(id)) continue
      this.viewModels.delete(id)
    }
  }

  destroy(): void {
    this.destroyed = true
    this.processVersion += 1
    this.viewModels.clear()
  }
}

export const createLineProcessor = (options: LineProcessorOptions): LineProcessor => new LineProcessor(options)
