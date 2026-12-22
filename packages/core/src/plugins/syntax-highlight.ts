import type { Plugin, PluginContext, ProcessedResult } from '../types'
import { tokenizeLine } from '../tokenizer'

export const SyntaxHighlightPlugin: Plugin = {
  name: 'syntax-highlight',
  install() {},
  processedLines(context: PluginContext) {
    const { visibleLines, language } = context
    const processedResult: ProcessedResult = {}

    for (const line of visibleLines) {
      if (line.meta?.disableSyntaxHighlight) continue

      processedResult[line.id] = [
        {
          container: 'line-content',
          content: tokenizeLine(line.content, language),
          pluginName: SyntaxHighlightPlugin.name
        }
      ]
    }

    return processedResult
  },
  uninstall() {}
}
