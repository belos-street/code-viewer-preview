<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { CodeViewer, CodeViewerTheme, type RawCodeLine } from '@belos-street/code-viewer'
import ScenarioCard from '../../components/scenario-card.vue'
import { mapThemeForDarkMode } from '../../scenarios/registry'
import { largeFileScenario, withLargeCodeBoxes } from '../../scenarios/items/large-file'
import { generateLargeCode } from '../../fixtures/large-code'

const props = defineProps<{
  siteDark: boolean
}>()

type CardInstance = InstanceType<typeof ScenarioCard>
type ViewerInstance = InstanceType<typeof CodeViewer>

const cardRef = ref<CardInstance | null>(null)
const cardViewer = (): ViewerInstance | null => cardRef.value?.viewerRef ?? null

const theme = ref<CodeViewerTheme>(largeFileScenario.theme ?? CodeViewerTheme.VSCodeDark)
const tier = ref(1000)
const count = ref(1000)
const genMs = ref('0.0')
const renderMs = ref('0.0')
const domCount = ref(0)
const lines = ref<RawCodeLine[]>([])

const refreshDomCount = () => {
  domCount.value = cardRef.value?.countRenderedLines() ?? 0
}

const buildTier = async (nextCount: number) => {
  const start = performance.now()
  const generated = generateLargeCode({ count: nextCount, seed: 42, boxEvery: 25 })
  lines.value = withLargeCodeBoxes(generated.rawLines)
  genMs.value = (performance.now() - start).toFixed(1)
  tier.value = nextCount
  count.value = nextCount
  await nextTick()
  await new Promise((resolve) => setTimeout(resolve, 0))
  renderMs.value = (performance.now() - start).toFixed(1)
  refreshDomCount()
}

const jumpTo = (line: number) => {
  cardViewer()?.scrollToLine(line)
  setTimeout(refreshDomCount, 120)
}

const tiers = [1000, 10000, 50000]
const middleLine = computed(() => Math.ceil(count.value / 2))
let metricInterval: ReturnType<typeof setInterval> | null = null

watch(
  () => props.siteDark,
  (isDark) => {
    theme.value = mapThemeForDarkMode(theme.value, isDark)
  }
)

onMounted(() => {
  void buildTier(1000)
  metricInterval = setInterval(refreshDomCount, 600)
})

onBeforeUnmount(() => {
  if (metricInterval !== null) clearInterval(metricInterval)
})
</script>

<template>
  <ScenarioCard
    ref="cardRef"
    :scenario="largeFileScenario"
    :code="lines"
    :theme="theme"
    :plugins="largeFileScenario.plugins"
    :height="460"
  >
    <template #controls>
      <div class="card-controls">
        <div class="card-controls" role="group" aria-label="大文件行数档位">
          <button
            v-for="item in tiers"
            :key="item"
            type="button"
            class="cv-btn"
            :data-tier="item"
            :class="{ 'cv-btn-active': tier === item }"
            @click="buildTier(item)"
          >
            {{ item / 1000 }}k 行
          </button>
        </div>
        <span class="ctrl-divider" aria-hidden="true">|</span>
        <button type="button" class="cv-btn" @click="jumpTo(1)">跳到第 1 行</button>
        <button type="button" class="cv-btn" @click="jumpTo(middleLine)">跳到中部</button>
        <button type="button" class="cv-btn" @click="jumpTo(count)">跳到最后一行</button>
      </div>
    </template>

    <template #below>
      <div class="large-metrics" data-testid="large-metrics">
        <span>总行数 <strong>{{ count.toLocaleString() }}</strong></span>
        <span>生成耗时 <strong>{{ genMs }}</strong> ms</span>
        <span>载入+首屏 <strong>{{ renderMs }}</strong> ms</span>
        <span>当前 DOM <code>.view-line</code> 数量：<strong data-testid="large-dom-count">{{ domCount }}</strong></span>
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

.ctrl-divider {
  color: var(--cv-border-strong);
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
</style>
