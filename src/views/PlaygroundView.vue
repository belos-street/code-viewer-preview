<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, reactive, ref, watch } from 'vue'
import {
  CodeViewer,
  searchCodeLines,
  type CodeClickPayload,
  type CodeItemSize,
  type CodeLine,
  type CodeViewerTheme,
  type LanguageProps,
  type Plugin,
  type SearchResult
} from '@belos-street/code-viewer'
import { ColumnHighlightPlugin, LineBgColorPlugin } from '@belos-street/code-viewer/plugin'
import CodeEditorPane from '../components/CodeEditorPane.vue'
import ControlBar from '../components/ControlBar.vue'
import SearchBar from '../components/SearchBar.vue'
import DefectUsageGuide from '../components/DefectUsageGuide.vue'
import { generateLargeCode } from '../fixtures/large-code'
import { EventName } from '@belos-street/code-viewer-core'
import {
  getPresetById,
  mapThemeForDarkMode,
  presets,
  resolveBuiltInPlugins,
  scenarios
} from '../scenarios/registry'
import { buildDefectCode } from '../scenarios/items/defects'
import { applySearchHighlights } from '../scenarios/items/search'
import { withLargeCodeBoxes } from '../scenarios/items/large-file'
import type { BuiltInPluginName, SiteUrlState } from '../scenarios/types'
import { useSiteI18n } from '../i18n'

const props = defineProps<{
  initialState: SiteUrlState
  siteDark: boolean
  shareCopied?: boolean
}>()

const emit = defineEmits<{
  syncQuery: [patch: Partial<SiteUrlState>]
  copyShare: []
}>()

const { t } = useSiteI18n()

const findInitialPreset = () =>
  getPresetById(props.initialState.preset) ?? presets[0] ?? { id: 'custom', label: '自定义', fileName: 'snippet.js', source: '', language: 'javascript' as LanguageProps }

const initialPreset = findInitialPreset()
const currentPresetId = ref(initialPreset.id)
const language = ref<LanguageProps>(props.initialState.lang)
const theme = ref<CodeViewerTheme>(props.initialState.theme)
const size = ref<CodeItemSize>(props.initialState.size)
const enabledPlugins = ref<BuiltInPluginName[]>([...props.initialState.plugins])
const defectsEnabled = ref(initialPreset.id === 'js-buggy-auth')
const fileName = ref(initialPreset.fileName)
const source = ref(initialPreset.source)

const stressLines = ref<CodeLine[] | null>(null)
const stressCount = computed(() => stressLines.value?.length ?? 0)
const loadTimeMs = ref('0.0')
const domLineCount = ref(0)
const viewerWrapRef = ref<HTMLElement | null>(null)
const viewerRef = ref<InstanceType<typeof CodeViewer> | null>(null)

const templateOptions = scenarios.filter((item) => item.showInPlayground)
const selectedTemplateId = ref<string>(props.initialState.preset === 'js-buggy-auth' ? 'defects' : '')

const installCopied = ref(false)

const copyInstallCommand = async () => {
  try {
    await navigator.clipboard.writeText('pnpm add @belos-street/code-viewer')
    installCopied.value = true
    setTimeout(() => {
      installCopied.value = false
    }, 1600)
  } catch {
    installCopied.value = false
  }
}

const defectResult = computed(() => (defectsEnabled.value ? buildDefectCode(source.value) : null))

const plainLines = computed<CodeLine[]>(() =>
  source.value.split('\n').map((content, index) => ({
    id: `l${index + 1}`,
    index: index + 1,
    content
  }))
)

const editorDisplayValue = computed(() => {
  if (!stressLines.value) return source.value
  const preview = stressLines.value
    .slice(0, 30)
    .map((line) => line.content)
    .join('\n')
  return `${preview}\n\n// ... 压测模式：右侧预览完整 ${stressCount.value.toLocaleString()} 行（此处仅前 30 行只读预览）`
})

const viewerBaseLines = computed<CodeLine[]>(() => stressLines.value ?? defectResult.value?.rawLines ?? plainLines.value)

const keyword = ref('')
const useRegex = ref(false)
const caseSensitive = ref(false)
const wholeWord = ref(false)
const maxResults = ref<number | undefined>(undefined)
const searchResults = ref<SearchResult[]>([])
const activeResultIndex = ref(-1)

const viewerPlugins = computed<Plugin[]>(() => {
  const base = resolveBuiltInPlugins(enabledPlugins.value)
  const names = new Set(base.map((plugin) => plugin.name))
  if (defectsEnabled.value) {
    if (!names.has('column-highlight')) base.push(ColumnHighlightPlugin)
    if (!names.has('line-bg-color')) base.push(LineBgColorPlugin)
  }
  return base
})

const viewerCode = computed<CodeLine[]>(() =>
  applySearchHighlights(viewerBaseLines.value, searchResults.value, activeResultIndex.value)
)

const lineCount = computed(() => (stressLines.value ? stressLines.value.length : source.value ? source.value.split('\n').length : 0))

const runSearch = () => {
  if (!keyword.value.trim()) {
    searchResults.value = []
    activeResultIndex.value = -1
    return
  }
  const options = {
    keyword: keyword.value,
    useRegex: useRegex.value,
    caseSensitive: caseSensitive.value,
    wholeWord: wholeWord.value,
    ...(maxResults.value !== undefined ? { maxResults: maxResults.value } : {})
  }
  searchResults.value = viewerRef.value?.search(options) ?? searchCodeLines(viewerBaseLines.value, options)
  activeResultIndex.value = searchResults.value.length > 0 ? 0 : -1

  const nextPlugins = [...enabledPlugins.value]
  if (!nextPlugins.includes('column-highlight')) nextPlugins.push('column-highlight')
  if (!nextPlugins.includes('line-bg-color')) nextPlugins.push('line-bg-color')
  if (nextPlugins.length !== enabledPlugins.value.length) {
    enabledPlugins.value = nextPlugins
    emit('syncQuery', { plugins: nextPlugins })
  }
}

const scrollToResult = (index: number) => {
  if (searchResults.value.length === 0) return
  const normalized = (index + searchResults.value.length) % searchResults.value.length
  activeResultIndex.value = normalized
  const target = searchResults.value[normalized]
  if (target) {
    viewerRef.value?.scrollToLine(target.line.index)
  }
}

const codeClickEnabled = ref(true)
const codeClickPopup = reactive({
  visible: false,
  x: 0,
  y: 0,
  lineNumber: 0,
  column: 0,
  word: '',
  rangeText: '',
  content: '',
  copied: false
})

const closeCodePopup = () => {
  codeClickPopup.visible = false
}

const extractWordAt = (text: string, col: number): string => {
  const isWordChar = (ch: string) => /[\w$-]/.test(ch)
  let anchor = Math.min(Math.max(0, col), Math.max(0, text.length - 1))
  if (!isWordChar(text[anchor] ?? '')) {
    if (isWordChar(text[col - 1] ?? '')) anchor = col - 1
    else return ''
  }
  let start = anchor
  let end = anchor + 1
  while (start > 0 && isWordChar(text[start - 1])) start--
  while (end < text.length && isWordChar(text[end])) end++
  return text.slice(start, end)
}

const handleCodeClick = (payload: CodeClickPayload) => {
  if (!codeClickEnabled.value) return
  codeClickPopup.word = extractWordAt(payload.content, payload.column)
  codeClickPopup.rangeText = payload.matchedRange
    ? `命中列高亮区间 [${payload.matchedRange.startColumn}, ${payload.matchedRange.endColumn})`
    : `点击偏移 column=${payload.column}（未命中高亮区间）`
  codeClickPopup.x = Math.min(Math.max(8, payload.position.x + 12), Math.max(8, window.innerWidth - 320))
  codeClickPopup.y = Math.min(Math.max(8, payload.position.y + 14), Math.max(8, window.innerHeight - 170))
  codeClickPopup.lineNumber = payload.lineNumber
  codeClickPopup.column = payload.column
  codeClickPopup.content = payload.content
  codeClickPopup.copied = false
  codeClickPopup.visible = true
}

const copyPopupLine = async () => {
  try {
    await navigator.clipboard.writeText(codeClickPopup.content)
    codeClickPopup.copied = true
  } catch {
    codeClickPopup.copied = false
  }
}

const handlePopupKeydown = (event: KeyboardEvent) => {
  if (event.key === 'Escape') closeCodePopup()
}

const handleOutsidePointerDown = (event: Event) => {
  const target = event.target as HTMLElement | null
  if (!target) return
  if (target.closest('.code-click-popup')) return
  if (target.closest('.workbench-preview .line-content') && codeClickEnabled.value) return
  closeCodePopup()
}

const clearSearchState = () => {
  keyword.value = ''
  searchResults.value = []
  activeResultIndex.value = -1
  closeCodePopup()
}

const applyPreset = (presetId: string) => {
  const preset = getPresetById(presetId)
  if (!preset) return
  currentPresetId.value = preset.id
  fileName.value = preset.fileName
  source.value = preset.source
  language.value = preset.language
  defectsEnabled.value = preset.id === 'js-buggy-auth'
  stressLines.value = null
  clearSearchState()

  const matchedScenario = templateOptions.find((item) => item.presetId === preset.id)
  if (matchedScenario) selectedTemplateId.value = matchedScenario.id

  emit('syncQuery', { preset: preset.id, lang: preset.language })
}

const applyTemplate = (templateId: string) => {
  const scenario = getTemplateById(templateId)
  if (!scenario) return
  selectedTemplateId.value = scenario.id
  currentPresetId.value = scenario.presetId ?? currentPresetId.value
  const preset = getPresetById(currentPresetId.value)
  if (preset) {
    source.value = preset.source
    fileName.value = preset.fileName
  }
  if (scenario.language) language.value = scenario.language
  if (scenario.theme) theme.value = scenario.theme
  if (scenario.size) size.value = scenario.size
  const pluginNames = scenario.plugins
    .map((plugin) => plugin.name)
    .filter((name): name is BuiltInPluginName => BUILT_IN_PLUGIN_NAMES_SET.has(name))
  enabledPlugins.value = pluginNames
  defectsEnabled.value = scenario.id === 'defects'
  stressLines.value = null
  clearSearchState()

  emit('syncQuery', {
    preset: currentPresetId.value,
    lang: language.value,
    theme: theme.value,
    size: size.value,
    plugins: [...pluginNames]
  })
}

const getTemplateById = (id: string) => templateOptions.find((item) => item.id === id)
const BUILT_IN_PLUGIN_NAMES_SET = new Set<string>(['line-number', 'syntax-highlight', 'column-highlight', 'line-bg-color'])

const onPresetChange = (event: Event) => {
  applyPreset((event.target as HTMLSelectElement).value)
}

const onTemplateChange = (event: Event) => {
  applyTemplate((event.target as HTMLSelectElement).value)
}

const onLanguageUpdate = (nextLang: LanguageProps) => {
  language.value = nextLang
  emit('syncQuery', { lang: nextLang })
}

const onThemeUpdate = (nextTheme: CodeViewerTheme) => {
  theme.value = nextTheme
  emit('syncQuery', { theme: nextTheme })
}

const onSizeUpdate = (nextSize: CodeItemSize) => {
  size.value = nextSize
  emit('syncQuery', { size: nextSize })
}

const onPluginsUpdate = (nextPlugins: BuiltInPluginName[]) => {
  enabledPlugins.value = nextPlugins
  emit('syncQuery', { plugins: nextPlugins })
}

const onDefectsToggle = (enabled: boolean) => {
  defectsEnabled.value = enabled
  if (enabled) clearSearchState()
}

const onSourceInput = (nextSource: string) => {
  source.value = nextSource
  if (keyword.value.trim()) runSearch()
}

const onFileLoaded = (payload: { content: string; language?: LanguageProps; name: string }) => {
  source.value = payload.content.trimEnd()
  fileName.value = payload.name
  currentPresetId.value = ''
  stressLines.value = null
  defectsEnabled.value = false
  if (payload.language) {
    language.value = payload.language
    emit('syncQuery', { lang: payload.language })
  }
  clearSearchState()
}

const loadStress = async (count: 1000 | 10000 | 50000) => {
  const start = performance.now()
  const generated = generateLargeCode({ count, seed: 42, boxEvery: 25 })
  stressLines.value = withLargeCodeBoxes(generated.rawLines)
  defectsEnabled.value = false
  currentPresetId.value = ''
  selectedTemplateId.value = ''
  fileName.value = `stress-${count}-lines.ts`
  language.value = 'typescript'
  clearSearchState()
  await nextTick()
  await new Promise<void>((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve())))
  loadTimeMs.value = (performance.now() - start).toFixed(1)
  refreshDomCount()
}

const exitStressMode = () => {
  applyPreset(props.initialState.preset)
}

const resetWorkbench = () => {
  const preset = getPresetById(currentPresetId.value) ?? getPresetById(props.initialState.preset) ?? initialPreset
  applyPreset(preset.id)
  theme.value = props.initialState.theme
  size.value = 'medium'
  enabledPlugins.value = ['line-number', 'syntax-highlight']
  emit('syncQuery', {
    preset: preset.id,
    lang: preset.language,
    theme: theme.value,
    size: size.value,
    plugins: [...enabledPlugins.value]
  })
}

const refreshDomCount = () => {
  const root = viewerWrapRef.value
  domLineCount.value = root ? root.querySelectorAll('.view-line').length : 0
}

let metricsTimer: ReturnType<typeof setTimeout> | null = null
const scheduleMetricsUpdate = () => {
  if (metricsTimer !== null) clearTimeout(metricsTimer)
  metricsTimer = setTimeout(() => {
    metricsTimer = null
    refreshDomCount()
  }, 60)
}

watch([viewerCode, size, enabledPlugins], scheduleMetricsUpdate)

watch(
  () => props.siteDark,
  (isDark) => {
    theme.value = mapThemeForDarkMode(theme.value, isDark)
    emit('syncQuery', { theme: theme.value })
  }
)

let eventBusCleanup: (() => void) | null = null

onMounted(() => {
  refreshDomCount()
  scheduleMetricsUpdate()
  const bus = viewerRef.value?.pluginManager.options.eventBus
  if (bus) {
    bus.on(EventName.SCROLL, scheduleMetricsUpdate)
    bus.on(EventName.SCROLL, closeCodePopup)
    eventBusCleanup = () => {
      bus.off(EventName.SCROLL, scheduleMetricsUpdate)
      bus.off(EventName.SCROLL, closeCodePopup)
    }
  }
  window.addEventListener('keydown', handlePopupKeydown)
  window.addEventListener('pointerdown', handleOutsidePointerDown)
})

onBeforeUnmount(() => {
  if (metricsTimer !== null) clearTimeout(metricsTimer)
  eventBusCleanup?.()
  window.removeEventListener('keydown', handlePopupKeydown)
  window.removeEventListener('pointerdown', handleOutsidePointerDown)
})
</script>

<template>
  <div class="playground-view">
    <section class="hero-strip cv-card">
      <div class="hero-copy">
        <span class="hero-badge">{{ t('heroBadge') }}</span>
        <h1 class="hero-title">{{ t('heroTitle') }}</h1>
        <p class="hero-subtitle">{{ t('heroSubtitle') }}</p>
      </div>
      <div class="hero-actions">
        <div class="install-pill">
          <code>pnpm add @belos-street/code-viewer</code>
          <button type="button" class="cv-btn" @click="copyInstallCommand">
            {{ installCopied ? t('copied') : t('copy') }}
          </button>
        </div>
        <button type="button" class="cv-btn cv-btn-primary" data-testid="share-url-btn" @click="emit('copyShare')">
          {{ shareCopied ? t('shareCopied') : t('share') }}
        </button>
      </div>
    </section>

    <div class="preset-row">
      <label class="preset-field">
        <span>{{ t('templateLabel') }}</span>
        <select class="cv-select" :value="selectedTemplateId" aria-label="选择场景模板" @change="onTemplateChange">
          <option value="" disabled>选择场景模板…</option>
          <option v-for="scenario in templateOptions" :key="scenario.id" :value="scenario.id">{{ scenario.title }}</option>
        </select>
      </label>
      <label class="preset-field">
        <span>{{ t('presetLabel') }}</span>
        <select class="cv-select" :value="currentPresetId" aria-label="选择代码预设" @change="onPresetChange">
          <option value="" disabled>自定义 / 大文件</option>
          <option v-for="preset in presets" :key="preset.id" :value="preset.id">{{ preset.label }}</option>
        </select>
      </label>
      <div class="stress-group" role="group" aria-label="大文件压测快捷档位">
        <span class="preset-label-text">{{ t('stressLabel') }}</span>
        <button type="button" class="cv-btn" data-stress="1000" @click="loadStress(1000)">1k</button>
        <button type="button" class="cv-btn" data-stress="10000" @click="loadStress(10000)">10k</button>
        <button type="button" class="cv-btn" data-stress="50000" @click="loadStress(50000)">50k</button>
      </div>
      <button type="button" class="cv-btn reset-btn" @click="resetWorkbench">{{ t('reset') }}</button>
    </div>

    <ControlBar
      :language="language"
      :theme="theme"
      :size="size"
      :enabled-plugins="enabledPlugins"
      :defects-enabled="defectsEnabled"
      @update:language="onLanguageUpdate"
      @update:theme="onThemeUpdate"
      @update:size="onSizeUpdate"
      @update:enabled-plugins="onPluginsUpdate"
      @update:defects-enabled="onDefectsToggle"
    />

    <SearchBar
      v-model:keyword="keyword"
      v-model:use-regex="useRegex"
      v-model:case-sensitive="caseSensitive"
      v-model:whole-word="wholeWord"
      v-model:max-results="maxResults"
      :result-count="searchResults.length"
      :active-index="activeResultIndex"
      @search="runSearch"
      @prev="scrollToResult(activeResultIndex - 1)"
      @next="scrollToResult(activeResultIndex + 1)"
      @clear="clearSearchState"
    />

    <div v-if="defectsEnabled && defectResult && defectResult.unresolved.length > 0" class="playground-unresolved" role="status">
      当前代码中有 {{ defectResult.unresolved.length }} 条标注未命中目标文本（已自动隐藏，不画错位高亮）
    </div>

    <div v-if="stressLines" class="stress-banner" role="status" data-testid="stress-banner">
      <span>压测模式：右侧渲染完整 {{ stressCount.toLocaleString() }} 行（每 25 行含像素高诊断盒子），左侧仅展示前 30 行预览。</span>
      <button type="button" class="cv-btn" @click="exitStressMode">退出压测</button>
    </div>

    <div class="workbench-grid">
      <div class="workbench-pane workbench-editor">
        <div class="pane-caption">
          {{ stressLines ? '压测预览（前 30 行只读）' : `${t('editorLabel')} · Tab 缩进 · 可直接编辑` }}
        </div>
        <div class="pane-body">
          <CodeEditorPane
            :model-value="editorDisplayValue"
            :readonly="Boolean(stressLines)"
            :language="language"
            :file-name="fileName"
            @update:model-value="onSourceInput"
            @file-loaded="onFileLoaded"
          />
        </div>
      </div>

      <div class="workbench-pane workbench-preview">
        <div class="pane-caption">
          <span>{{ t('previewLabel') }}</span>
          <div class="preview-tools">
            <label class="inline-popup-toggle">
              <input v-model="codeClickEnabled" type="checkbox" />
              <span>点击浮窗</span>
            </label>
            <button type="button" class="cv-btn mini-btn" @click="viewerRef?.scrollToLine(1)">顶部</button>
            <button type="button" class="cv-btn mini-btn" @click="viewerRef?.scrollToLine(Math.ceil(lineCount / 2))">中部</button>
            <button type="button" class="cv-btn mini-btn" @click="viewerRef?.scrollToLine(lineCount)">底部</button>
          </div>
        </div>
        <div ref="viewerWrapRef" class="pane-body cv-code-frame preview-frame">
          <CodeViewer
            ref="viewerRef"
            :code="viewerCode"
            :plugins="viewerPlugins"
            :language="language"
            :theme="theme"
            :size="size"
            @code-click="handleCodeClick"
          />
        </div>
      </div>
    </div>

    <div class="metrics-bar" aria-live="off">
      <span>{{ t('lineCountLabel') }}：<strong data-metric="total-lines">{{ lineCount.toLocaleString() }}</strong></span>
      <span>{{ t('domLinesLabel') }}：<strong data-metric="dom-lines">{{ domLineCount }}</strong></span>
      <span>{{ t('loadTimeLabel') }}：<strong data-metric="load-ms">{{ loadTimeMs }}</strong> ms</span>
      <span v-if="keyword" class="metric-search-hint">搜索命中 {{ searchResults.length }} 行（点结果跳转）</span>
    </div>

    <DefectUsageGuide v-if="defectsEnabled && !stressLines" />

    <div v-if="searchResults.length > 0" class="playground-results cv-card">
      <div class="pg-results-title">搜索结果（点击跳转，当前第 {{ activeResultIndex + 1 }} 条）</div>
      <div class="pg-results-list">
        <button
          v-for="(result, index) in searchResults.slice(0, 50)"
          :key="result.line.id"
          type="button"
          class="pg-result-item"
          :class="{ active: index === activeResultIndex }"
          @click="scrollToResult(index)"
        >
          <span class="pg-result-ln">L{{ result.line.index }}</span>
          <span class="pg-result-text">{{ result.line.content.trim() }}</span>
        </button>
      </div>
    </div>
    <Teleport to="body">
      <div
        v-if="codeClickPopup.visible"
        class="code-click-popup"
        :style="{ left: `${codeClickPopup.x}px`, top: `${codeClickPopup.y}px` }"
        data-testid="code-click-popup"
        @click.stop
      >
        <div class="ccp-head">
          <strong>L{{ codeClickPopup.lineNumber }} : {{ codeClickPopup.column + 1 }}</strong>
          <button type="button" class="ccp-close" aria-label="关闭浮窗" @click="closeCodePopup">×</button>
        </div>
        <div class="ccp-row">词：<code data-testid="ccp-word">{{ codeClickPopup.word || '(空白/标点)' }}</code></div>
        <div class="ccp-range">{{ codeClickPopup.rangeText }}</div>
        <div class="ccp-actions">
          <button type="button" class="cv-btn ccp-btn" @click="copyPopupLine">
            {{ codeClickPopup.copied ? '已复制该行' : '复制该行' }}
          </button>
        </div>
      </div>
    </Teleport>
  </div>
</template>

<style scoped>
.playground-view {
  display: flex;
  flex-direction: column;
  gap: 12px;
  min-width: 0;
}

.hero-strip {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 14px;
  padding: 16px 20px;
}

.hero-copy {
  display: flex;
  flex-direction: column;
  gap: 4px;
  min-width: 0;
}

.hero-badge {
  align-self: flex-start;
  font-size: 11px;
  font-weight: 600;
  color: var(--cv-brand);
  background: var(--cv-brand-soft);
  border-radius: 999px;
  padding: 2px 8px;
}

.hero-title {
  font-size: 20px;
  font-weight: 700;
  line-height: 1.3;
}

.hero-subtitle {
  font-size: 13px;
  color: var(--cv-text-secondary);
}

.hero-actions {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
}

.install-pill {
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 3px 4px 3px 10px;
  border: 1px solid var(--cv-border);
  border-radius: var(--cv-radius-sm);
  background: var(--cv-surface-muted);
}

.install-pill code {
  font-family: var(--cv-font-mono);
  font-size: 12px;
  color: var(--cv-text);
  white-space: nowrap;
}

.preset-row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px 14px;
}

.preset-field,
.stress-group {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  font-size: 12px;
  color: var(--cv-text-secondary);
}

.preset-field select {
  max-width: 220px;
}

.preset-label-text {
  white-space: nowrap;
}

.reset-btn {
  margin-left: auto;
}

.stress-banner {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 8px 12px;
  border-radius: var(--cv-radius-sm);
  border: 1px solid var(--cv-brand);
  background: var(--cv-brand-soft);
  color: var(--cv-text);
  font-size: 12px;
}

.playground-unresolved {
  padding: 8px 12px;
  border-radius: var(--cv-radius-sm);
  border: 1px solid var(--cv-warning);
  background: var(--cv-warning-soft);
  color: var(--cv-warning);
  font-size: 12px;
}

.workbench-grid {
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
  gap: 14px;
}

.workbench-pane {
  display: flex;
  flex-direction: column;
  gap: 6px;
  min-width: 0;
}

.pane-caption {
  display: flex;
  align-items: center;
  justify-content: space-between;
  font-size: 12px;
  color: var(--cv-text-secondary);
  padding: 0 2px;
}

.pane-body {
  height: 440px;
  min-width: 0;
}

.preview-tools {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 4px;
}

.inline-popup-toggle {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  font-size: 12px;
  color: var(--cv-text);
  cursor: pointer;
  margin-right: 4px;
  user-select: none;
}

.code-click-popup {
  position: fixed;
  z-index: 9999;
  width: 290px;
  padding: 10px 12px;
  border: 1px solid var(--cv-border-strong);
  border-radius: var(--cv-radius);
  background: var(--cv-surface);
  color: var(--cv-text);
  box-shadow: 0 8px 28px rgba(15, 23, 42, 0.18);
  font-size: 12px;
}

.ccp-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 6px;
}

.ccp-head strong {
  font-family: var(--cv-font-mono);
  color: var(--cv-brand);
}

.ccp-close {
  border: 0;
  background: transparent;
  color: var(--cv-text-secondary);
  font-size: 18px;
  line-height: 1;
  cursor: pointer;
  padding: 0 4px;
}

.ccp-row code {
  font-family: var(--cv-font-mono);
  background: var(--cv-surface-muted);
  padding: 1px 6px;
  border-radius: 4px;
  font-weight: 600;
}

.ccp-range {
  margin-top: 4px;
  color: var(--cv-text-secondary);
  font-size: 11px;
}

.ccp-actions {
  margin-top: 8px;
  display: flex;
  justify-content: flex-end;
}

.ccp-btn {
  min-height: 26px;
  font-size: 12px;
  padding: 2px 8px;
}

.mini-btn {
  min-height: 26px;
  padding: 2px 8px;
  font-size: 12px;
}

.metrics-bar {
  display: flex;
  flex-wrap: wrap;
  gap: 8px 20px;
  padding: 8px 14px;
  border: 1px solid var(--cv-border);
  border-radius: var(--cv-radius-sm);
  background: var(--cv-surface-muted);
  font-size: 12px;
  color: var(--cv-text-secondary);
}

.metrics-bar strong {
  font-family: var(--cv-font-mono);
  color: var(--cv-text);
}

.metric-search-hint {
  margin-left: auto;
  color: var(--cv-brand);
}

.playground-results {
  padding: 12px 14px;
}

.pg-results-title {
  font-size: 12px;
  font-weight: 600;
  margin-bottom: 8px;
  color: var(--cv-text-secondary);
}

.pg-results-list {
  display: flex;
  flex-direction: column;
  gap: 4px;
  max-height: 200px;
  overflow: auto;
}

.pg-result-item {
  display: flex;
  align-items: center;
  gap: 10px;
  text-align: left;
  padding: 4px 8px;
  border: 1px solid transparent;
  border-radius: var(--cv-radius-sm);
  background: transparent;
  cursor: pointer;
  min-width: 0;
}

.pg-result-item:hover {
  background: var(--cv-surface-muted);
}

.pg-result-item.active {
  background: var(--cv-brand-soft);
  border-color: var(--cv-brand);
}

.pg-result-ln {
  font-family: var(--cv-font-mono);
  font-size: 12px;
  color: var(--cv-brand);
  flex-shrink: 0;
}

.pg-result-text {
  font-family: var(--cv-font-mono);
  font-size: 12px;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

@media (max-width: 1023px) {
  .workbench-grid {
    grid-template-columns: minmax(0, 1fr);
  }
  .pane-body {
    height: 360px;
  }
  .reset-btn {
    margin-left: 0;
  }
  .hero-title {
    font-size: 17px;
  }
}
</style>
