<template>
  <div class="code-viewer" :style="{ fontSize: `${lineFontSize}px` }" :data-theme="theme">
    <div ref="codeViewerContentRef" class="code-viewer-content">
      <div class="view-scroll-placeholder" :style="{ height: `${totalHeight}px` }" />
      <div class="view-lines">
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
import type { CodeLine, CodeItemSize, LanguageProps, LineViewModel, Plugin, RawCodeLine } from '@belos-street/code-viewer-core'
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
    theme?: CodeViewerTheme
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

watch(
  () => props.code,
  (code) => {
    void engine.setCode(code)
  },
  { deep: true }
)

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
