import { CodeViewerTheme, type ColumnHighlight, type Plugin, type ProcessedResult } from '@belos-street/code-viewer-core'
import { LineNumberPlugin, SyntaxHighlightPlugin } from '@belos-street/code-viewer/plugin'
import type { CodeViewerScenario } from '../types'

export const TODO_PLUGIN_NAME = 'todo-marker'

/**
 * 自定义插件示例：标亮包含 TODO / FIXME 的行（只输出列高亮与背景色，不覆盖语法高亮 Token[]）。
 */
export function createTodoMarkerPlugin(): Plugin {
  return {
    name: TODO_PLUGIN_NAME,
    install() {},
    uninstall() {},
    processedLines(context): ProcessedResult {
      const result: ProcessedResult = {}
      // context.visibleLines 是纯数组，不是 Vue Ref
      for (const line of context.visibleLines) {
        const highlights: ColumnHighlight[] = []
        const regex = /\b(TODO|FIXME)\b/g
        let match: RegExpExecArray | null
        while ((match = regex.exec(line.content)) !== null) {
          highlights.push({
            startColumn: match.index,
            endColumn: match.index + match[0].length,
            style: { backgroundColor: 'rgba(245, 158, 11, 0.38)', borderRadius: '3px' }
          })
        }
        if (highlights.length === 0) continue
        result[line.id] = [
          { container: 'view-line-content', style: { backgroundColor: 'rgba(245, 158, 11, 0.10)' }, pluginName: TODO_PLUGIN_NAME },
          { container: 'line-content', columnHighlights: highlights, pluginName: TODO_PLUGIN_NAME }
        ]
      }
      return result
    }
  }
}

export const todoMarkerPlugin = createTodoMarkerPlugin()

export const customPluginSourceSnippet = `import type { Plugin, ProcessedResult } from '@belos-street/code-viewer'

export const TodoMarkerPlugin: Plugin = {
  name: 'todo-marker',
  install() {},
  uninstall() {},
  processedLines(context): ProcessedResult {
    const result: ProcessedResult = {}
    // context.visibleLines 是纯数组快照（本次未命中缓存的可见行）
    for (const line of context.visibleLines) {
      const col = line.content.search(/\\b(TODO|FIXME)\\b/)
      if (col === -1) continue
      result[line.id] = [
        {
          container: 'view-line-content',
          style: { backgroundColor: 'rgba(245, 158, 11, 0.10)' },
          pluginName: 'todo-marker'
        },
        {
          container: 'line-content',
          columnHighlights: [{ startColumn: col, endColumn: col + 4, style: { backgroundColor: 'rgba(245, 158, 11, 0.38)' } }],
          pluginName: 'todo-marker'
        }
      ]
    }
    return result
  }
}`

export const customPluginScenario: CodeViewerScenario = {
  id: 'custom-plugin',
  title: '自定义插件开发',
  summary: '实现 install / uninstall / processedLines 三件套即可扩展行样式与 Token 高亮。',
  description:
    '本卡片默认只挂载行号与语法高亮。点击「通过 pluginManager 注册 TODO 插件」可体验代码中预留的 TODO / FIXME 标记如何被动态标亮；再点击卸载观察行背景即时消失且无残留。',
  tags: ['插件开发', '扩展'],
  presetId: 'ts-queue',
  language: 'typescript',
  theme: CodeViewerTheme.GithubDark,
  size: 'medium',
  plugins: [LineNumberPlugin, SyntaxHighlightPlugin],
  showInPlayground: true,
  usageSnippet: `import { ref, onMounted } from 'vue'
import { CodeViewer } from '@belos-street/code-viewer'
import { LineNumberPlugin } from '@belos-street/code-viewer/plugin'
import { todoMarkerPlugin } from './scenarios/items/custom-plugin'

const viewerRef = ref<InstanceType<typeof CodeViewer> | null>(null)

onMounted(async () => {
  // 直接通过组件暴露的 pluginManager 动态装卸，视图会自动重算
  await viewerRef.value?.pluginManager.registerPlugin(todoMarkerPlugin)
  // await viewerRef.value?.pluginManager.uninstallPlugin('todo-marker')
})`
}
