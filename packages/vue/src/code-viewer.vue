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
          <div
            v-if="shouldRenderLineBoxArea(line)"
            class="line-box"
            :style="getLineBoxStyle(line)"
            :ref="getLineBoxRef(line)"
          >
            <component v-if="line.meta?.boxContent" :is="asRenderable(line.meta.boxContent)" />
            <slot
              v-else
              name="line-box"
              :line="line"
              :meta="line.meta ?? {}"
              :view-model="getLineViewModel(line)"
            />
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
  LineBoxRenderProps,
  LineViewModel,
  Plugin,
  RawCodeLine
} from '@belos-street/code-viewer-core'
import {
  CodeViewerTheme,
  EventName,
  createBaseLineViewModel,
  createCodeViewerEngine,
  getCodeLinesSnapshot,
  getLineHeight,
  isAutoBoxHeight,
  shallowEqualArray,
  shouldRenderLineBox
} from '@belos-street/code-viewer-core'
import type { LineMetaUpdate, SearchOptions, SearchResult } from '@belos-street/code-viewer-core'
import { cloneVNode, onBeforeUnmount, onMounted, ref, shallowRef, watch } from 'vue'
import { useItemSize, useLineBoxMeasure, useVirtualScroll } from './hooks'
import { renderLine } from './render-line'
import { createCodeClickPayload } from './click-payload'

const props = withDefaults(
  defineProps<{
    code: RawCodeLine[]
    plugins?: Plugin[]
    size?: CodeItemSize
    language?: LanguageProps
    theme?: CodeViewerThemeValue
    maxCacheSize?: number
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
  size: props.size,
  ...(props.maxCacheSize !== undefined ? { maxCacheSize: props.maxCacheSize } : {})
})

const engineVersion = shallowRef(engine.getVersion())
const unsubscribeEngine = engine.subscribe(() => {
  engineVersion.value = engine.getVersion()
})

const { lineHeight, lineFontSize } = useItemSize(() => props.size)
const codeViewerContentRef = ref<HTMLElement | null>(null)

const slots = defineSlots<{
  'line-box'?: (props: LineBoxRenderProps) => unknown
}>()

const lineBoxMeasure = useLineBoxMeasure((lineId, height) => {
  engine.setMeasuredBoxHeight(lineId, height)
})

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
  getItemHeight: (line, defaultHeight) => {
    void engineVersion.value
    return getLineHeight(line, defaultHeight, engine.getMeasuredBoxHeight(line.id))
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
watch(
  () => getCodeLinesSnapshot(props.code),
  (snapshot, previousSnapshot) => {
    if (previousSnapshot && shallowEqualArray(previousSnapshot, snapshot)) return
    void engine.setCode(props.code)
  }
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

// 与 React 对齐：只按数组元素引用浅比较，避免 deep 遍历插件对象属性
watch(
  () => props.plugins.slice(),
  (plugins, previousPlugins) => {
    if (previousPlugins && shallowEqualArray(previousPlugins, plugins)) return
    void engine.setPlugins(props.plugins)
  }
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

const getLineViewModel = (line: CodeLine): LineViewModel => {
  return engine.getLineViewModel(line.id) ?? createBaseLineViewModel(line)
}

const getRenderedLine = (line: CodeLine) => {
  void engineVersion.value
  const vnode = renderLine(getLineViewModel(line))
  if (isAutoBoxHeight(line.meta)) {
    // 自动高度行把代码行区域固定为默认行高且不被 flex 压缩，防止首帧估算高度时挤压代码行
    return cloneVNode(vnode, { style: { height: `${lineHeight.value}px`, flexShrink: 0 } })
  }
  return vnode
}

const shouldRenderLineBoxArea = (line: CodeLine): boolean => {
  void engineVersion.value
  return shouldRenderLineBox(line, Boolean(slots['line-box']))
}

const getLineBoxStyle = (line: CodeLine) => {
  if (isAutoBoxHeight(line.meta)) return { height: 'auto' }
  return getBoxStyle(line)
}

const getLineBoxRef = (line: CodeLine) => {
  if (!isAutoBoxHeight(line.meta)) return undefined
  return lineBoxMeasure.getBoxRef(line.id)
}

const emit = defineEmits<{
  'code-click': [payload: CodeClickPayload]
}>()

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

  const viewModel = engine.getLineViewModel(line.id)
  emit('code-click', createCodeClickPayload(line, viewModel, lineContentEl, event))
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
