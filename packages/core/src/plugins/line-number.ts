import type { Plugin, PluginContext, ProcessedResult } from '../types'

export const LineNumberPlugin: Plugin = {
  name: 'line-number',
  install() {},
  processedLines(context: PluginContext) {
    const { visibleLines } = context
    const processedResult: ProcessedResult = {}

    for (const line of visibleLines) {
      if (line.meta?.hideLineNumber) continue

      processedResult[line.id] = [
        {
          container: 'line-number',
          content: String(line.index),
          pluginName: LineNumberPlugin.name
        }
      ]
    }

    return processedResult
  },
  uninstall() {}
}
