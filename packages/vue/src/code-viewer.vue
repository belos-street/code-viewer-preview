<template>
  <div class="code-viewer" :style="{ fontSize: `${lineFontSize}px` }" :data-theme="theme">
    <div ref="codeViewerContentRef" class="code-viewer-content">
      <div class="view-scroll-placeholder" :style="{ height: `${totalHeight}px` }" />
      <div class="view-lines" @click="handleContentClick">
        <div
          v-for="line in visibleLines"
          :key="line.id"
          :data-line-id="line.id"
          class="view-line"
          :style="getLineStyle(line, line.index - 1)"
        >
          <component :is="getRenderedLine(line)" />
          <div v-if="line.meta?.boxContent" class="line-box" :style="getBoxStyle(line)">
            <component :is="asRenderable(line.meta.boxContent)" />
          </div>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import type {
  CodeClickPayload,
  CodeItemSize,
  CodeLine,
  CodeViewerThemeValue,
  LanguageProps,
  LineViewModel,
  Plugin,
  RawCodeLine
} from '@belos-street/code-viewer-core'
import {
  CodeViewerTheme,
  EventName,
  createBaseLineViewModel,
  createCodeViewerEngine
} from '@belos-street/code-viewer-core'
import type { LineMetaUpdate, SearchOptions, SearchResult } from '@belos-street/code-viewer-core'
import { onBeforeUnmount, onMounted, ref, shallowRef, watch } from 'vue'
import { useItemSize, useVirtualScroll } from './hooks'
import { renderLine } from './render-line'

const props = withDefaults(
  defineProps<{
    code: RawCodeLine[]
    plugins?: Plugin[]
    size?: CodeItemSize
    language?: LanguageProps
    theme?: CodeViewerThemeValue
  }>(),
  {
    code: () => [],
    plugins: () => [],
    size: 'medium',
    theme: CodeViewerTheme.VSCode
  }
)

const engine = createCodeViewerEngine({
  code: props.code,
  language: props.language,
  theme: props.theme,
  size: props.size
})

const engineVersion = shallowRef(engine.getVersion())
const unsubscribeEngine = engine.subscribe(() => {
  engineVersion.value = engine.getVersion()
})

const { lineHeight, lineFontSize } = useItemSize(() => props.size)
const codeViewerContentRef = ref<HTMLElement | null>(null)

const {
  visibleLines,
  totalHeight,
  scrollToLine,
  getLineStyle,
  getBoxStyle
} = useVirtualScroll<CodeLine>({
  containerRef: codeViewerContentRef,
  itemHeight: lineHeight,
  items: () => {
    void engineVersion.value
    return engine.getCodeLines()
  },
  onScroll: (scrollTop, lines) => {
    engine.eventBus.emit(EventName.SCROLL, { scrollTop, visibleLines: lines })
  }
})

let initialPluginsReady = false

watch(visibleLines, (lines) => {
  if (!initialPluginsReady) return
  void engine.processVisibleLines(lines)
})

// 监听标量字段与引用快照（数组按元素浅比较），既支持就地编辑又避免深遍历 boxContent VNode
const getCodeSnapshot = () => {
  const snapshot: unknown[] = []
  for (const line of props.code) {
    snapshot.push(
      line.id,
      line.content,
      line.meta?.boxHeight,
      line.meta?.boxHeightMultiplier,
      line.meta?.bgColor,
      line.meta?.boxContent,
      line.meta?.columnHighlights,
      Boolean(line.meta?.hideLineNumber),
      Boolean(line.meta?.disableSyntaxHighlight)
    )
  }
  return snapshot
}

watch(getCodeSnapshot, () => {
  void engine.setCode(props.code)
})

watch(
  () => props.language,
  (language) => {
    void engine.setLanguage(language)
  }
)

watch(
  () => props.theme,
  (theme) => {
    engine.setTheme(theme)
  }
)

watch(
  () => props.size,
  (size) => {
    engine.setSize(size)
  }
)

watch(
  () => props.plugins,
  (plugins) => {
    void engine.setPlugins(plugins)
  },
  { deep: true }
)

onMounted(async () => {
  await engine.setPlugins(props.plugins)
  initialPluginsReady = true
  await engine.processVisibleLines(visibleLines.value)
})

onBeforeUnmount(() => {
  initialPluginsReady = false
  unsubscribeEngine()
  void engine.destroy()
})

const getRenderedLine = (line: CodeLine) => {
  void engineVersion.value
  const viewModel: LineViewModel = engine.getLineViewModel(line.id) ?? createBaseLineViewModel(line)
  return renderLine(viewModel)
}

const emit = defineEmits<{
  'code-click': [payload: CodeClickPayload]
}>()

const getClickColumn = (lineContentEl: HTMLElement, lineText: string, clientX: number, clientY: number): number => {
  const doc = document as Document & {
    caretRangeFromPoint?: (x: number, y: number) => Range | null
    caretPositionFromPoint?: (x: number, y: number) => { offsetNode: Node; offset: number } | null
  }

  let container: Node | null = null
  let offset = 0

  const rangeFromPoint = doc.caretRangeFromPoint?.(clientX, clientY)
  if (rangeFromPoint) {
    container = rangeFromPoint.startContainer
    offset = rangeFromPoint.startOffset
  } else {
    const position = doc.caretPositionFromPoint?.(clientX, clientY)
    if (position) {
      container = position.offsetNode
      offset = position.offset
    }
  }

  if (!container || (container !== lineContentEl && !lineContentEl.contains(container))) {
    return lineText.length
  }

  try {
    const range = document.createRange()
    range.selectNodeContents(lineContentEl)
    range.setEnd(container, offset)
    const length = range.toString().length
    return Math.max(0, Math.min(length, lineText.length))
  } catch {
    return lineText.length
  }
}

const handleContentClick = (event: MouseEvent) => {
  const target = event.target as HTMLElement | null
  if (!target) return
  const lineContentEl = target.closest('.line-content') as HTMLElement | null
  const lineEl = target.closest('.view-line') as HTMLElement | null
  if (!lineContentEl || !lineEl) return

  const lineId = lineEl.getAttribute('data-line-id')
  if (!lineId) return
  const line = engine.getCodeLines().find((item) => item.id === lineId)
  if (!line) return

  const column = getClickColumn(lineContentEl, line.content, event.clientX, event.clientY)
  const viewModel = engine.getLineViewModel(line.id)
  const highlights = viewModel?.columnHighlights ?? line.meta?.columnHighlights
  const matched = highlights?.find((item) => column >= item.startColumn && column < item.endColumn)

  const payload: CodeClickPayload = {
    lineId: line.id,
    lineNumber: line.index,
    column,
    content: line.content,
    position: { x: event.clientX, y: event.clientY }
  }
  if (matched) {
    payload.matchedRange = { startColumn: matched.startColumn, endColumn: matched.endColumn }
  }
  if (line.meta) {
    payload.meta = line.meta
  }
  emit('code-click', payload)
}

const asRenderable = (content: unknown) => content as object

const search = (options: SearchOptions): SearchResult[] => engine.search(options)
const updateLinesMeta = (lineMetas: readonly LineMetaUpdate[]) => engine.updateLinesMeta(lineMetas)
const refresh = () => engine.refresh()

defineExpose({
  pluginManager: engine.pluginManager,
  scrollToLine,
  search,
  updateLinesMeta,
  refresh
})
</script>
