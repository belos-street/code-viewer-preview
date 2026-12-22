import type { Plugin, PluginContext, ProcessedResult } from '../types'

export const LineBgColorPlugin: Plugin = {
  name: 'line-bg-color',
  install() {},
  processedLines(context: PluginContext) {
    const { visibleLines } = context
    const processedResult: ProcessedResult = {}

    for (const line of visibleLines) {
      const bgColor = line.meta?.bgColor
      if (!bgColor) continue

      processedResult[line.id] = [
        { container: 'view-line-content', style: { backgroundColor: bgColor }, pluginName: LineBgColorPlugin.name }
      ]
    }

    return processedResult
  },
  uninstall() {}
}
