import { h, shallowRef, type ComputedRef, type Ref, type VNode } from 'vue'
import type {
  CodeLine,
  ColumnHighlight,
  PluginManager,
  ProcessedItem,
  ProcessedResult,
  Token
} from '@belos-street/code-viewer-core'

type LineProcessorOptions = {
  codeLines: Ref<CodeLine[]>
  visibleLines: ComputedRef<CodeLine[]>
  pluginManager: PluginManager
}

/**
 * P0 过渡层：在 Vue 侧把 Core 插件产出的纯数据 ProcessedItem（含 Token[]）渲染成 VNode。
 * V1-P1 由 Core LineProcessor（纯数据缓存）+ Vue render-line.ts（纯渲染）取代。
 */
export function createLineProcessor(options: LineProcessorOptions) {
  const { codeLines, visibleLines, pluginManager } = options
  const lineNodes = shallowRef<Map<string, VNode>>(new Map())
  const processedIds = new Set<string>()
  let destroyed = false

  const renderTokens = (tokens: Token[]): VNode[] =>
    tokens.map((token, index) =>
      h('span', token.className ? { key: `token-${index}`, class: token.className } : { key: `token-${index}` }, token.text)
    )

  const renderContent = (content: string | Token[] | undefined, fallback: string): Array<string | VNode> => {
    if (Array.isArray(content)) {
      return renderTokens(content)
    }
    return [content !== undefined ? content : fallback]
  }

  const createColumnHighlights = (columnHighlights: ColumnHighlight[]): VNode[] =>
    columnHighlights.map((highlight, index) => {
      const { startColumn, endColumn, style } = highlight
      return h('span', {
        class: 'column-highlight',
        key: `col-highlight-${index}`,
        style: {
          left: `${startColumn}ch`,
          width: `${endColumn - startColumn}ch`,
          ...style
        }
      })
    })

  const createLineVNode = (codeLine: CodeLine, processors: ProcessedItem[]): VNode => {
    const lineNumberNodes: VNode[] = []
    let viewStyle: ProcessedItem['style']
    let lineContent: string | Token[] | undefined
    let columnHighlights: ColumnHighlight[] = []

    for (const processor of processors) {
      if (processor.container === 'view-line-content' && processor.style) {
        viewStyle = { ...viewStyle, ...processor.style }
      }

      if (processor.container === 'line-number' && processor.content !== undefined) {
        const numberNodes = renderContent(processor.content, '')
        for (const node of numberNodes) {
          lineNumberNodes.push(h('span', { class: 'line-number' }, node))
        }
      }

      if (processor.container === 'line-content') {
        if (processor.content !== undefined) {
          lineContent = processor.content
        }
        if (processor.columnHighlights && processor.columnHighlights.length > 0) {
          columnHighlights = processor.columnHighlights
        }
      }
    }

    const lineContentContainer = h('div', { class: 'line-content' }, [
      ...createColumnHighlights(columnHighlights),
      ...renderContent(lineContent, codeLine.content)
    ])

    return h('div', { style: viewStyle, class: 'view-line-content' }, [...lineNumberNodes, lineContentContainer])
  }

  const mergeProcessedResults = (target: ProcessedResult, source: ProcessedResult): void => {
    for (const lineId in source) {
      const items = source[lineId]
      target[lineId] = target[lineId] ? [...target[lineId], ...items] : [...items]
    }
  }

  const updateProcessedLines = async () => {
    if (destroyed) return

    const pending = visibleLines.value.filter((line) => !processedIds.has(line.id))
    if (pending.length === 0) return

    const plugins = pluginManager.getPlugins()
    const context = pluginManager.getContext({ visibleLines: [...pending] })
    const mergedResults: ProcessedResult = {}

    for (const plugin of plugins) {
      const pluginResult = await plugin.processedLines(context)
      mergeProcessedResults(mergedResults, pluginResult)
    }

    if (destroyed) return

    const next = new Map(lineNodes.value)
    for (const codeLine of pending) {
      const lineProcessors = mergedResults[codeLine.id]
      if (!lineProcessors || lineProcessors.length === 0) continue
      next.set(codeLine.id, createLineVNode(codeLine, lineProcessors))
      processedIds.add(codeLine.id)
    }
    lineNodes.value = next
  }

  const updateLinesMeta = (lineMetas: Array<{ id: CodeLine['id']; meta: NonNullable<CodeLine['meta']> }>) => {
    const positionById = new Map<string, number>()
    codeLines.value.forEach((line, index) => positionById.set(line.id, index))

    const next = new Map(lineNodes.value)
    for (const item of lineMetas) {
      const position = positionById.get(item.id)
      if (position === undefined) continue
      const codeLine = codeLines.value[position]
      codeLine.meta = { ...item.meta }
      processedIds.delete(codeLine.id)
      next.delete(codeLine.id)
    }
    lineNodes.value = next

    void updateProcessedLines()
  }

  const getLineVNode = (line: CodeLine): VNode =>
    lineNodes.value.get(line.id) ?? h('div', { class: 'view-line-content' }, [h('div', { class: 'line-content' }, line.content)])

  const destroyProcessedLines = () => {
    destroyed = true
    processedIds.clear()
    lineNodes.value = new Map()
  }

  return {
    getLineVNode,
    updateProcessedLines,
    updateLinesMeta,
    destroyProcessedLines
  }
}
