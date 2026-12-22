<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import {
  CodeViewer,
  CodeViewerTheme,
  searchCodeLines,
  type CodeLine,
  type LanguageProps,
  type RawCodeLine,
  type SearchOptions,
  type SearchResult
} from '@belos-street/code-viewer'
import { LineNumberPlugin, SyntaxHighlightPlugin } from '@belos-street/code-viewer/plugin'
import ScenarioCard from '../components/ScenarioCard.vue'
import SearchBar from '../components/SearchBar.vue'
import DefectUsageGuide from '../components/DefectUsageGuide.vue'
import {
  LANGUAGES,
  THEMES,
  getPresetById,
  mapThemeForDarkMode,
  presets,
  scenarioTags,
  scenarios
} from '../scenarios/registry'
import { buildDefectCode, defectsScenario } from '../scenarios/items/defects'
import { applySearchHighlights, searchScenario, splitMatchSegments } from '../scenarios/items/search'
import { basicsScenario } from '../scenarios/items/basics'
import { largeFileScenario, withLargeCodeBoxes } from '../scenarios/items/large-file'
import { TODO_PLUGIN_NAME, customPluginScenario, customPluginSourceSnippet, todoMarkerPlugin } from '../scenarios/items/custom-plugin'
import { generateLargeCode } from '../fixtures/large-code'
import type { DefectSeverity } from '../scenarios/types'
import { useSiteI18n } from '../i18n'

const props = defineProps<{
  siteDark: boolean
}>()

const { t } = useSiteI18n()

type CardInstance = InstanceType<typeof ScenarioCard>
type ViewerInstance = InstanceType<typeof CodeViewer>

const cardRefs = new Map<string, CardInstance>()

const setCardRef = (id: string, el: unknown) => {
  if (el) cardRefs.set(id, el as CardInstance)
  else cardRefs.delete(id)
}

const cardViewer = (id: string): ViewerInstance | null => cardRefs.get(id)?.viewerRef ?? null

const activeTag = ref('')
const filteredScenarios = computed(() =>
  activeTag.value ? scenarios.filter((item) => item.tags.includes(activeTag.value)) : scenarios
)

const toRawLines = (source: string): CodeLine[] =>
  source.split('\n').map((content, index) => ({ id: `l${index + 1}`, index: index + 1, content }))

// ---------- 场景 1：基础与主题 ----------
const basicsPresetId = ref(basicsScenario.presetId ?? 'js-queue')
const basicsTheme = ref<CodeViewerTheme>(basicsScenario.theme ?? CodeViewerTheme.VSCode)
const basicsLineNumber = ref(true)
const basicsHighlight = ref(true)
const basicsPreset = computed(() => getPresetById(basicsPresetId.value) ?? presetsFallback('js-queue'))
const basicsCode = computed(() => toRawLines(basicsPreset.value.source))
const basicsPlugins = computed(() => [
  ...(basicsLineNumber.value ? [LineNumberPlugin] : []),
  ...(basicsHighlight.value ? [SyntaxHighlightPlugin] : [])
])

const presetsFallback = (id: string) => getPresetById(id) ?? { id, source: '', language: 'javascript' as LanguageProps }

const onBasicsThemeChange = (event: Event) => {
  basicsTheme.value = (event.target as HTMLSelectElement).value as CodeViewerTheme
}

// ---------- 场景 2：搜索 ----------
const searchPreset = computed(() => getPresetById(searchScenario.presetId ?? 'js-queue') ?? presetsFallback('js-queue'))
const searchTheme = ref<CodeViewerTheme>(searchScenario.theme ?? CodeViewerTheme.Github)
const searchBaseLines = computed(() => toRawLines(searchPreset.value.source))
const searchKeyword = ref('priority')
const searchUseRegex = ref(false)
const searchCaseSensitive = ref(false)
const searchWholeWord = ref(false)
const searchMaxResults = ref<number | undefined>(undefined)
const searchApplied = ref<SearchOptions>({ keyword: 'priority' })
const searchActiveIndex = ref(0)

const searchResults = computed<SearchResult[]>(() => searchCodeLines(searchBaseLines.value, searchApplied.value))

watch(searchResults, (items) => {
  if (items.length === 0) searchActiveIndex.value = -1
  else if (searchActiveIndex.value < 0 || searchActiveIndex.value >= items.length) searchActiveIndex.value = 0
})

const searchCode = computed(() => applySearchHighlights(searchBaseLines.value, searchResults.value, searchActiveIndex.value))
const searchPlugins = computed(() => searchScenario.plugins)

const applySearchCard = () => {
  searchApplied.value = {
    keyword: searchKeyword.value,
    useRegex: searchUseRegex.value,
    caseSensitive: searchCaseSensitive.value,
    wholeWord: searchWholeWord.value,
    ...(searchMaxResults.value !== undefined ? { maxResults: searchMaxResults.value } : {})
  }
}

const clearSearchCard = () => {
  searchApplied.value = { keyword: '' }
  searchActiveIndex.value = -1
}

const jumpToSearchResult = (index: number) => {
  if (searchResults.value.length === 0) return
  const nextIndex = (index + searchResults.value.length) % searchResults.value.length
  searchActiveIndex.value = nextIndex
  const target = searchResults.value[nextIndex]
  if (target) cardViewer('search')?.scrollToLine(target.line.index)
}

// ---------- 场景 3：缺陷标注 ----------
const baseDefectSource = getPresetById(defectsScenario.presetId ?? 'js-buggy-auth')?.source ?? ''
const defectSource = ref(baseDefectSource)
const defectTheme = ref<CodeViewerTheme>(defectsScenario.theme ?? CodeViewerTheme.VSCodeDark)
const allSeverities: DefectSeverity[] = ['error', 'warning', 'info', 'quality']
const activeSeverities = ref<DefectSeverity[]>([...allSeverities])
const defectShowBoxes = ref(true)
const defectShowHighlights = ref(true)
const defectShowLineBg = ref(true)
const defectHideLineNumbers = ref(false)
let insertCounter = 0

const defectBundle = computed(() =>
  buildDefectCode(defectSource.value, {
    enabledSeverities: activeSeverities.value,
    showBoxes: defectShowBoxes.value,
    showHighlights: defectShowHighlights.value,
    showLineBg: defectShowLineBg.value,
    hideLineNumbers: defectHideLineNumbers.value
  })
)
const defectCode = computed(() => defectBundle.value.rawLines)

const toggleSeverity = (severity: DefectSeverity) => {
  const exists = activeSeverities.value.includes(severity)
  activeSeverities.value = exists
    ? activeSeverities.value.filter((item) => item !== severity)
    : allSeverities.filter((item) => item === severity || activeSeverities.value.includes(item))
}

const insertCommentAtTop = () => {
  insertCounter += 1
  defectSource.value = `// 手动插入的注释行 #${insertCounter}（观察缺陷标注跟随下移）\n${defectSource.value}`
}

const breakTokenTarget = () => {
  defectSource.value = defectSource.value.replace("'admin123'", "'removed-token'")
}

const resetDefectSource = () => {
  defectSource.value = baseDefectSource
  activeSeverities.value = [...allSeverities]
  defectShowBoxes.value = true
  defectShowHighlights.value = true
  defectShowLineBg.value = true
  defectHideLineNumbers.value = false
}

const markThirdLineViaExpose = () => {
  cardViewer('defects')?.updateLinesMeta([{ id: 'l3', meta: { bgColor: 'rgba(37, 99, 235, 0.24)' } }])
}

// ---------- 场景 4：大文件 ----------
const largeTheme = ref<CodeViewerTheme>(largeFileScenario.theme ?? CodeViewerTheme.VSCodeDark)
const largeTier = ref(1000)
const largeCount = ref(1000)
const largeGenMs = ref('0.0')
const largeRenderMs = ref('0.0')
const largeDomCount = ref(0)
const largeLines = ref<RawCodeLine[]>([])

const buildLargeTier = async (count: number) => {
  const start = performance.now()
  const generated = generateLargeCode({ count, seed: 42, boxEvery: 25 })
  largeLines.value = withLargeCodeBoxes(generated.rawLines)
  largeGenMs.value = (performance.now() - start).toFixed(1)
  largeTier.value = count
  largeCount.value = count
  await nextTick()
  await new Promise((resolve) => setTimeout(resolve, 0))
  largeRenderMs.value = (performance.now() - start).toFixed(1)
  refreshLargeDomCount()
}

const refreshLargeDomCount = () => {
  largeDomCount.value = cardRefs.get('large-file')?.countRenderedLines() ?? 0
}

const jumpLargeTo = (line: number) => {
  cardViewer('large-file')?.scrollToLine(line)
  setTimeout(refreshLargeDomCount, 120)
}

let largeMetricInterval: ReturnType<typeof setInterval> | null = null

// ---------- 场景 5：自定义插件 ----------
const customTheme = ref<CodeViewerTheme>(customPluginScenario.theme ?? CodeViewerTheme.GithubDark)
const customPreset = computed(
  () => getPresetById(customPluginScenario.presetId ?? 'ts-queue') ?? presetsFallback('ts-queue')
)
const customCode = computed(() => toRawLines(customPreset.value.source))
const todoRegistered = ref(false)
const refreshLabel = ref('-')
const pluginSnippetLines = customPluginSourceSnippet.split('\n').map((content, index) => ({ id: `p${index + 1}`, content }))
const snippetPlugins = [LineNumberPlugin, SyntaxHighlightPlugin]

const toggleTodoPlugin = async () => {
  const viewer = cardViewer('custom-plugin')
  if (!viewer) return
  const pm = viewer.pluginManager
  if (pm.plugins.has(TODO_PLUGIN_NAME)) {
    await pm.uninstallPlugin(TODO_PLUGIN_NAME)
  } else {
    await pm.registerPlugin(todoMarkerPlugin)
  }
  await nextTick()
  todoRegistered.value = pm.plugins.has(TODO_PLUGIN_NAME)
}

const forceRefreshCustom = async () => {
  await cardViewer('custom-plugin')?.refresh()
  refreshLabel.value = new Date().toLocaleTimeString()
}

watch(
  () => props.siteDark,
  (isDark) => {
    basicsTheme.value = mapThemeForDarkMode(basicsTheme.value, isDark)
    searchTheme.value = mapThemeForDarkMode(searchTheme.value, isDark)
    defectTheme.value = mapThemeForDarkMode(defectTheme.value, isDark)
    largeTheme.value = mapThemeForDarkMode(largeTheme.value, isDark)
    customTheme.value = mapThemeForDarkMode(customTheme.value, isDark)
  }
)

onMounted(() => {
  void buildLargeTier(1000)
  largeMetricInterval = setInterval(refreshLargeDomCount, 600)
})

onBeforeUnmount(() => {
  if (largeMetricInterval !== null) clearInterval(largeMetricInterval)
})
</script>

<template>
  <div class="examples-view">
    <div class="examples-toolbar cv-card">
      <h1 class="examples-title">主题场景</h1>
      <div class="tag-filters" role="group" aria-label="按标签筛选场景">
        <button
          type="button"
          class="cv-btn"
          :class="{ 'cv-btn-active': activeTag === '' }"
          :aria-pressed="activeTag === ''"
          @click="activeTag = ''"
        >
          {{ t('tagFilterAll') }}
        </button>
        <button
          v-for="tag in scenarioTags"
          :key="tag"
          type="button"
          class="cv-btn"
          :class="{ 'cv-btn-active': activeTag === tag }"
          :aria-pressed="activeTag === tag"
          @click="activeTag = tag"
        >
          {{ tag }}
        </button>
      </div>
    </div>

    <ScenarioCard
      v-for="scenario in filteredScenarios"
      :key="scenario.id"
      :ref="(el) => setCardRef(scenario.id, el)"
      :scenario="scenario"
      :code="
        scenario.id === 'basics'
          ? basicsCode
          : scenario.id === 'search'
            ? searchCode
            : scenario.id === 'defects'
              ? defectCode
              : scenario.id === 'large-file'
                ? largeLines
                : customCode
      "
      :language="
        scenario.id === 'basics' ? basicsPreset.language : scenario.language
      "
      :theme="
        scenario.id === 'basics'
          ? basicsTheme
          : scenario.id === 'search'
            ? searchTheme
            : scenario.id === 'defects'
              ? defectTheme
              : scenario.id === 'large-file'
                ? largeTheme
                : customTheme
      "
      :plugins="scenario.id === 'basics' ? basicsPlugins : scenario.id === 'search' ? searchPlugins : scenario.plugins"
      :height="scenario.id === 'defects' ? 520 : scenario.id === 'large-file' ? 460 : 420"
      :show-usage="scenario.id !== 'defects'"
    >
      <template #controls>
        <!-- 基础与主题控制 -->
        <div v-if="scenario.id === 'basics'" class="card-controls">
          <div class="lang-pills" role="group" aria-label="快速切换语言预设">
            <button
              v-for="lang in LANGUAGES"
              :key="lang"
              type="button"
              class="cv-btn lang-pill"
              :class="{ 'cv-btn-active': basicsPreset.language === lang }"
              @click="basicsPresetId = presets.find((p) => p.language === lang && p.id !== 'js-buggy-auth')?.id ?? basicsPresetId"
            >
              {{ lang }}
            </button>
          </div>
          <label class="inline-field">
            <span>主题</span>
            <select class="cv-select" :value="basicsTheme" aria-label="基础场景主题" @change="onBasicsThemeChange">
              <option v-for="item in THEMES" :key="item.value" :value="item.value">{{ item.label }}</option>
            </select>
          </label>
          <label class="inline-check">
            <input v-model="basicsLineNumber" type="checkbox" /> 行号
          </label>
          <label class="inline-check">
            <input v-model="basicsHighlight" type="checkbox" /> 语法高亮
          </label>
        </div>

        <!-- 搜索控制 -->
        <div v-else-if="scenario.id === 'search'" class="card-controls card-controls-col">
          <SearchBar
            v-model:keyword="searchKeyword"
            v-model:use-regex="searchUseRegex"
            v-model:case-sensitive="searchCaseSensitive"
            v-model:whole-word="searchWholeWord"
            v-model:max-results="searchMaxResults"
            :result-count="searchResults.length"
            :active-index="searchActiveIndex"
            @search="applySearchCard"
            @prev="jumpToSearchResult(searchActiveIndex - 1)"
            @next="jumpToSearchResult(searchActiveIndex + 1)"
            @clear="clearSearchCard"
          />
        </div>

        <!-- 缺陷控制 -->
        <div v-else-if="scenario.id === 'defects'" class="card-controls card-controls-col">
          <div class="card-controls">
            <button type="button" class="cv-btn" data-defect-action="insert-top" @click="insertCommentAtTop">顶部插入注释行</button>
            <button type="button" class="cv-btn" data-defect-action="break-target" @click="breakTokenTarget">改掉硬编码令牌文本</button>
            <button type="button" class="cv-btn" @click="resetDefectSource">恢复示例代码</button>
            <button type="button" class="cv-btn" @click="markThirdLineViaExpose">updateLinesMeta 标记第 3 行</button>
          </div>
          <div class="card-controls">
            <label v-for="sev in allSeverities" :key="sev" class="inline-check">
              <input
                type="checkbox"
                :checked="activeSeverities.includes(sev)"
                @change="toggleSeverity(sev)"
              />
              <span class="severity-text" :class="`text-${sev}`">{{ sev }}</span>
            </label>
            <span class="ctrl-divider" aria-hidden="true">|</span>
            <label class="inline-check"><input v-model="defectShowBoxes" type="checkbox" /> 详情盒子</label>
            <label class="inline-check"><input v-model="defectShowHighlights" type="checkbox" /> 列高亮</label>
            <label class="inline-check"><input v-model="defectShowLineBg" type="checkbox" /> 行背景色</label>
            <label class="inline-check"><input v-model="defectHideLineNumbers" type="checkbox" /> 隐藏行号</label>
          </div>
        </div>

        <!-- 大文件控制 -->
        <div v-else-if="scenario.id === 'large-file'" class="card-controls">
          <div class="card-controls" role="group" aria-label="大文件行数档位">
            <button
              v-for="tier in [1000, 10000, 50000]"
              :key="tier"
              type="button"
              class="cv-btn"
              :data-tier="tier"
              :class="{ 'cv-btn-active': largeTier === tier }"
              @click="buildLargeTier(tier)"
            >
              {{ tier / 1000 }}k 行
            </button>
          </div>
          <span class="ctrl-divider" aria-hidden="true">|</span>
          <button type="button" class="cv-btn" @click="jumpLargeTo(1)">跳到第 1 行</button>
          <button type="button" class="cv-btn" @click="jumpLargeTo(Math.ceil(largeCount / 2))">跳到中部</button>
          <button type="button" class="cv-btn" @click="jumpLargeTo(largeCount)">跳到最后一行</button>
        </div>

        <!-- 自定义插件控制 -->
        <div v-else-if="scenario.id === 'custom-plugin'" class="card-controls">
          <button type="button" class="cv-btn cv-btn-primary" data-testid="toggle-todo-plugin" @click="toggleTodoPlugin">
            {{ todoRegistered ? '卸载 TODO 插件（pluginManager）' : '通过 pluginManager 注册 TODO 插件' }}
          </button>
          <button type="button" class="cv-btn" @click="forceRefreshCustom">调用 refresh() 重算可见行</button>
          <span class="status-pill" :class="{ on: todoRegistered }" data-testid="todo-status">
            状态：{{ todoRegistered ? '已注册' : '未注册' }}
          </span>
        </div>
      </template>

      <template #below>
        <!-- 搜索结果列表 -->
        <div v-if="scenario.id === 'search'" class="search-results-panel">
          <div class="results-header">命中 {{ searchResults.length }} 行 · 点击任意结果定位代码（无 v-html 分段高亮）</div>
          <ul v-if="searchResults.length > 0" class="results-list">
            <li v-for="(result, index) in searchResults" :key="result.line.id">
              <button
                type="button"
                class="result-row"
                :class="{ active: index === searchActiveIndex }"
                @click="jumpToSearchResult(index)"
              >
                <span class="result-ln">L{{ result.line.index }}</span>
                <code class="result-text"><span
                  v-for="(seg, segIndex) in splitMatchSegments(result.line.content, result.matches)"
                  :key="segIndex"
                  :class="{ 'result-hit': seg.highlight }"
                >{{ seg.text }}</span></code>
              </button>
            </li>
          </ul>
          <p v-else class="results-empty">无匹配结果，换个关键字试试（例如 TaskQueue 或 queue）。</p>
        </div>

        <!-- 缺陷未命中计数与命中说明 + 数据结构与接入示例 -->
        <div v-else-if="scenario.id === 'defects'" class="defect-status-panel">
          <p
            v-if="defectBundle.unresolved.length > 0"
            class="unresolved-alert"
            role="status"
            data-testid="defect-unresolved"
          >
            当前代码中有 {{ defectBundle.unresolved.length }} 条标注未命中目标文本：{{
              defectBundle.unresolved.map((item) => item.title).join('、')
            }}
          </p>
          <p v-else class="resolved-info" data-testid="defect-resolved">
            已命中 {{ defectBundle.resolved.length }} 条缺陷标注，列区间按当前文本实时计算
            <template v-if="defectBundle.resolved[0]">
              （首条 L{{ defectBundle.resolved[0].lineNumber }} 列区间 [{{ defectBundle.resolved[0].startColumn }},
              {{ defectBundle.resolved[0].endColumn }})）
            </template>
          </p>
          <DefectUsageGuide />
        </div>

        <!-- 大文件性能指标 -->
        <div v-else-if="scenario.id === 'large-file'" class="large-metrics" data-testid="large-metrics">
          <span>总行数 <strong>{{ largeCount.toLocaleString() }}</strong></span>
          <span>生成耗时 <strong>{{ largeGenMs }}</strong> ms</span>
          <span>载入+首屏 <strong>{{ largeRenderMs }}</strong> ms</span>
          <span>当前 DOM <code>.view-line</code> 数量：<strong data-testid="large-dom-count">{{ largeDomCount }}</strong></span>
        </div>

        <!-- 自定义插件源码 -->
        <div v-else-if="scenario.id === 'custom-plugin'" class="custom-plugin-panel">
          <div class="custom-meta">最近一次 refresh 时间：{{ refreshLabel }}</div>
          <details class="plugin-source-details">
            <summary>查看该插件的完整实现源码（纯 TS，无 Vue 依赖）</summary>
            <div class="cv-code-frame plugin-source-frame">
              <CodeViewer
                :code="pluginSnippetLines"
                language="typescript"
                :theme="CodeViewerTheme.VSCodeDark"
                :plugins="snippetPlugins"
              />
            </div>
          </details>
        </div>
      </template>
    </ScenarioCard>
  </div>
</template>

<style scoped>
.examples-view {
  display: flex;
  flex-direction: column;
  gap: 20px;
  min-width: 0;
}

.examples-toolbar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 14px 18px;
}

.examples-title {
  font-size: 18px;
  font-weight: 700;
}

.tag-filters {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}

.card-controls {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px 12px;
  min-width: 0;
}

.card-controls-col {
  flex-direction: column;
  align-items: stretch;
}

.lang-pills {
  display: flex;
  flex-wrap: wrap;
  gap: 4px;
}

.lang-pill {
  padding: 3px 8px;
  font-size: 12px;
}

.inline-field,
.inline-check {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  font-size: 12px;
  color: var(--cv-text-secondary);
  cursor: pointer;
}

.inline-field select {
  min-height: 30px;
}

.inline-check input {
  accent-color: var(--cv-brand);
  margin: 0;
}

.ctrl-divider {
  color: var(--cv-border-strong);
}

.text-error {
  color: var(--cv-error);
}
.text-warning {
  color: var(--cv-warning);
}
.text-info {
  color: var(--cv-info);
}
.text-quality {
  color: var(--cv-quality);
}
.severity-text {
  font-weight: 600;
}

.results-header {
  font-size: 12px;
  color: var(--cv-text-secondary);
  margin-bottom: 6px;
}

.results-list {
  list-style: none;
  margin: 0;
  padding: 0;
  max-height: 180px;
  overflow: auto;
  border: 1px solid var(--cv-border);
  border-radius: var(--cv-radius-sm);
}

.result-row {
  display: flex;
  align-items: center;
  gap: 10px;
  width: 100%;
  padding: 5px 10px;
  border: 0;
  border-bottom: 1px solid var(--cv-border);
  background: var(--cv-surface);
  text-align: left;
  cursor: pointer;
}

.result-row:last-child {
  border-bottom: 0;
}

.result-row:hover {
  background: var(--cv-surface-muted);
}

.result-row.active {
  background: var(--cv-brand-soft);
}

.result-ln {
  font-family: var(--cv-font-mono);
  font-size: 12px;
  color: var(--cv-brand);
  flex-shrink: 0;
  min-width: 38px;
}

.result-text {
  font-family: var(--cv-font-mono);
  font-size: 12px;
  white-space: pre;
  overflow: hidden;
  text-overflow: ellipsis;
}

.result-hit {
  background: rgba(250, 204, 21, 0.35);
  border-radius: 2px;
  font-weight: 600;
}

.results-empty {
  font-size: 12px;
  color: var(--cv-text-secondary);
}

.unresolved-alert {
  padding: 8px 12px;
  border-radius: var(--cv-radius-sm);
  border: 1px solid var(--cv-warning);
  background: var(--cv-warning-soft);
  color: var(--cv-warning);
  font-size: 12px;
  font-weight: 500;
}

.defect-status-panel {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.resolved-info {
  font-size: 12px;
  color: var(--cv-success);
}

.large-metrics {
  display: flex;
  flex-wrap: wrap;
  gap: 8px 22px;
  font-size: 12px;
  color: var(--cv-text-secondary);
  padding: 8px 12px;
  border-radius: var(--cv-radius-sm);
  background: var(--cv-surface-muted);
}

.large-metrics strong {
  font-family: var(--cv-font-mono);
  color: var(--cv-text);
}

.custom-plugin-panel {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.custom-meta {
  font-size: 12px;
  color: var(--cv-text-secondary);
}

.status-pill {
  font-size: 12px;
  padding: 3px 10px;
  border-radius: 999px;
  background: var(--cv-surface-muted);
  color: var(--cv-text-secondary);
}

.status-pill.on {
  background: rgba(34, 197, 94, 0.14);
  color: var(--cv-success);
}

.plugin-source-details summary {
  cursor: pointer;
  font-size: 12px;
  color: var(--cv-brand);
  font-weight: 600;
}

.plugin-source-frame {
  height: 340px;
  margin-top: 8px;
}
</style>
