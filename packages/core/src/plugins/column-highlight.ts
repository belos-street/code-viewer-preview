import type { Plugin, PluginContext, ProcessedItem, ProcessedResult } from '../types'

export const ColumnHighlightPlugin: Plugin = {
  name: 'column-highlight',
  install() {},
  processedLines(context: PluginContext) {
    const { visibleLines } = context
    const processedResult: ProcessedResult = {}

    for (const line of visibleLines) {
      const columnHighlights = line.meta?.columnHighlights
      if (!columnHighlights || !Array.isArray(columnHighlights) || columnHighlights.length === 0) continue

      const processedItem: ProcessedItem = {
        container: 'line-content',
        pluginName: ColumnHighlightPlugin.name,
        columnHighlights: columnHighlights.map((highlight) => ({
          startColumn: highlight.startColumn,
          endColumn: highlight.endColumn,
          style: { ...highlight.style }
        }))
      }

      processedResult[line.id] = [processedItem]
    }

    return processedResult
  },
  uninstall() {}
}

export function createColumnHighlightPlugin(): Plugin {
  return ColumnHighlightPlugin
}
