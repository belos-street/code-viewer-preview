<template>
  <div class="code-viewer" :style="{ fontSize: `${lineFontSize}px` }" :data-theme="theme">
    <div class="code-viewer-content" ref="codeViewerContentRef">
      <div class="view-scroll-placeholder" :style="{ height: `${totalHeight}px` }" />
      <div class="view-lines">
        <div
          v-for="line in visibleLines"
          :key="line.id"
          :data-line-id="line.id"
          class="view-line"
          :style="getLineStyle(line, line.index - 1)"
        >
          <component :is="getLineVNode(line)" />
          <div v-if="line.meta?.boxContent" class="line-box" :style="getBoxStyle(line)">
            <component :is="asRenderable(line.meta.boxContent)" />
          </div>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import type { CodeLine, LanguageProps, Plugin, RawCodeLine } from '@belos-street/code-viewer-core'
import { CodeViewerTheme, PluginManager, createEventBus, searchCodeLines, type SearchOptions, type SearchResult } from '@belos-street/code-viewer-core'
import { onBeforeUnmount, onMounted, ref } from 'vue'
import { useItemSize, useVirtualScroll, type CodeItemSize } from './hooks'
import { createLineProcessor } from './line-processor'

const props = withDefaults(
  defineProps<{
    code: RawCodeLine[]
    plugins?: Plugin[]
    size?: CodeItemSize
    language?: LanguageProps
    theme?: CodeViewerTheme
  }>(),
  {
    code: () => [],
    plugins: () => [],
    size: 'medium',
    theme: CodeViewerTheme.VSCode
  }
)

const codeLines = ref<CodeLine[]>(
  props.code.map((line, index) => ({
    ...line,
    index: index + 1
  }))
)

const { lineHeight, lineFontSize } = useItemSize(props.size)

const getCodeLineHeight = (line: CodeLine, defaultHeight: number) => {
  const multiplier = line.meta?.boxHeightMultiplier ?? 0
  return defaultHeight * (1 + multiplier)
}

const codeViewerContentRef = ref<HTMLElement | null>(null)
const { visibleLines, totalHeight, scrollToLine, getLineStyle, getBoxStyle } = useVirtualScroll<CodeLine>({
  containerRef: codeViewerContentRef,
  itemHeight: lineHeight.value,
  items: codeLines.value,
  onScroll: () => {
    void updateProcessedLines()
  },
  getItemHeight: getCodeLineHeight
})

const eventBus = createEventBus()
const pluginManager = new PluginManager({
  codeLines: () => codeLines.value,
  visibleLines: () => visibleLines.value,
  language: () => props.language,
  theme: () => props.theme,
  size: () => props.size,
  eventBus
})

const { getLineVNode, updateProcessedLines, updateLinesMeta, destroyProcessedLines } = createLineProcessor({
  codeLines,
  visibleLines,
  pluginManager
})

const asRenderable = (content: unknown) => content as object

onMounted(async () => {
  for (const plugin of props.plugins) {
    await pluginManager.registerPlugin(plugin)
  }
  await updateProcessedLines()
})

onBeforeUnmount(async () => {
  destroyProcessedLines()
  await pluginManager.destroy()
})

const search = (options: SearchOptions): SearchResult[] => searchCodeLines(codeLines.value, options)

defineExpose({
  scrollToLine,
  search,
  updateLinesMeta
})
</script>
