<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { CodeViewer, CodeViewerTheme, searchCodeLines, type SearchOptions, type SearchResult } from '@belos-street/code-viewer'
import ScenarioCard from '../../components/scenario-card.vue'
import SearchBar from '../../components/search-bar.vue'
import { getPresetById, mapThemeForDarkMode } from '../../scenarios/registry'
import { applySearchHighlights, searchScenario, splitMatchSegments } from '../../scenarios/items/search'
import type { CodePreset } from '../../scenarios/types'
import { splitSourceToCodeLines } from '../../utils/code-lines'

const props = defineProps<{
  siteDark: boolean
}>()

type CardInstance = InstanceType<typeof ScenarioCard>
type ViewerInstance = InstanceType<typeof CodeViewer>

const cardRef = ref<CardInstance | null>(null)
const cardViewer = (): ViewerInstance | null => cardRef.value?.viewerRef ?? null

const preset = computed<CodePreset | undefined>(() => getPresetById(searchScenario.presetId ?? 'js-queue'))
const theme = ref<CodeViewerTheme>(searchScenario.theme ?? CodeViewerTheme.Github)
const baseLines = computed(() => splitSourceToCodeLines(preset.value?.source ?? ''))
const keyword = ref('priority')
const useRegex = ref(false)
const caseSensitive = ref(false)
const wholeWord = ref(false)
const maxResults = ref<number | undefined>(undefined)
const applied = ref<SearchOptions>({ keyword: 'priority' })
const activeIndex = ref(0)

const results = computed<SearchResult[]>(() => searchCodeLines(baseLines.value, applied.value))

watch(results, (items) => {
  if (items.length === 0) activeIndex.value = -1
  else if (activeIndex.value < 0 || activeIndex.value >= items.length) activeIndex.value = 0
})

const code = computed(() => applySearchHighlights(baseLines.value, results.value, activeIndex.value))

const applySearch = () => {
  applied.value = {
    keyword: keyword.value,
    useRegex: useRegex.value,
    caseSensitive: caseSensitive.value,
    wholeWord: wholeWord.value,
    ...(maxResults.value !== undefined ? { maxResults: maxResults.value } : {})
  }
}

const clearSearch = () => {
  applied.value = { keyword: '' }
  activeIndex.value = -1
}

const jumpToResult = (index: number) => {
  if (results.value.length === 0) return
  const nextIndex = (index + results.value.length) % results.value.length
  activeIndex.value = nextIndex
  const target = results.value[nextIndex]
  if (target) cardViewer()?.scrollToLine(target.line.index)
}

watch(
  () => props.siteDark,
  (isDark) => {
    theme.value = mapThemeForDarkMode(theme.value, isDark)
  }
)
</script>

<template>
  <ScenarioCard
    ref="cardRef"
    :scenario="searchScenario"
    :code="code"
    :theme="theme"
    :plugins="searchScenario.plugins"
  >
    <template #controls>
      <div class="card-controls card-controls-col">
        <SearchBar
          v-model:keyword="keyword"
          v-model:use-regex="useRegex"
          v-model:case-sensitive="caseSensitive"
          v-model:whole-word="wholeWord"
          v-model:max-results="maxResults"
          :result-count="results.length"
          :active-index="activeIndex"
          @search="applySearch"
          @prev="jumpToResult(activeIndex - 1)"
          @next="jumpToResult(activeIndex + 1)"
          @clear="clearSearch"
        />
      </div>
    </template>

    <template #below>
      <div class="search-results-panel">
        <div class="results-header">命中 {{ results.length }} 行 · 点击任意结果定位代码（无 v-html 分段高亮）</div>
        <ul v-if="results.length > 0" class="results-list">
          <li v-for="(result, index) in results" :key="result.line.id">
            <button
              type="button"
              class="result-row"
              :class="{ active: index === activeIndex }"
              @click="jumpToResult(index)"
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
    </template>
  </ScenarioCard>
</template>

<style scoped>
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
</style>
