<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { CodeViewer, CodeViewerTheme } from '@belos-street/code-viewer'
import ScenarioCard from '../../components/scenario-card.vue'
import DefectUsageGuide from '../../components/defect-usage-guide.vue'
import DefectBox from '../../components/defect-box.vue'
import { getPresetById, mapThemeForDarkMode } from '../../scenarios/registry'
import { buildDefectCode, defectsScenario, getLineBoxDefects } from '../../scenarios/items/defects'
import type { DefectSeverity } from '../../scenarios/types'

const props = defineProps<{
  siteDark: boolean
}>()

type CardInstance = InstanceType<typeof ScenarioCard>
type ViewerInstance = InstanceType<typeof CodeViewer>

const cardRef = ref<CardInstance | null>(null)
const cardViewer = (): ViewerInstance | null => cardRef.value?.viewerRef ?? null

const baseSource = getPresetById(defectsScenario.presetId ?? 'js-buggy-auth')?.source ?? ''
const source = ref(baseSource)
const theme = ref<CodeViewerTheme>(defectsScenario.theme ?? CodeViewerTheme.VSCodeDark)
const allSeverities: DefectSeverity[] = ['error', 'warning', 'info', 'quality']
const activeSeverities = ref<DefectSeverity[]>([...allSeverities])
const showBoxes = ref(true)
const showHighlights = ref(true)
const showLineBg = ref(true)
const hideLineNumbers = ref(false)
let insertCounter = 0

const bundle = computed(() =>
  buildDefectCode(source.value, {
    enabledSeverities: activeSeverities.value,
    showBoxes: showBoxes.value,
    showHighlights: showHighlights.value,
    showLineBg: showLineBg.value,
    hideLineNumbers: hideLineNumbers.value
  })
)
const code = computed(() => bundle.value.rawLines)

const toggleSeverity = (severity: DefectSeverity) => {
  const exists = activeSeverities.value.includes(severity)
  activeSeverities.value = exists
    ? activeSeverities.value.filter((item) => item !== severity)
    : allSeverities.filter((item) => item === severity || activeSeverities.value.includes(item))
}

const insertCommentAtTop = () => {
  insertCounter += 1
  source.value = `// 手动插入的注释行 #${insertCounter}（观察缺陷标注跟随下移）\n${source.value}`
}

const breakTokenTarget = () => {
  source.value = source.value.replace("'admin123'", "'removed-token'")
}

const resetSource = () => {
  source.value = baseSource
  activeSeverities.value = [...allSeverities]
  showBoxes.value = true
  showHighlights.value = true
  showLineBg.value = true
  hideLineNumbers.value = false
}

const markThirdLineViaExpose = () => {
  cardViewer()?.updateLinesMeta([{ id: 'l3', meta: { bgColor: 'rgba(37, 99, 235, 0.24)' } }])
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
    :scenario="defectsScenario"
    :code="code"
    :theme="theme"
    :plugins="defectsScenario.plugins"
    :height="520"
    :show-usage="false"
  >
    <template #controls>
      <div class="card-controls card-controls-col">
        <div class="card-controls">
          <button type="button" class="cv-btn" data-defect-action="insert-top" @click="insertCommentAtTop">顶部插入注释行</button>
          <button type="button" class="cv-btn" data-defect-action="break-target" @click="breakTokenTarget">改掉硬编码令牌文本</button>
          <button type="button" class="cv-btn" @click="resetSource">恢复示例代码</button>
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
          <label class="inline-check"><input v-model="showBoxes" type="checkbox" /> 详情盒子</label>
          <label class="inline-check"><input v-model="showHighlights" type="checkbox" /> 列高亮</label>
          <label class="inline-check"><input v-model="showLineBg" type="checkbox" /> 行背景色</label>
          <label class="inline-check"><input v-model="hideLineNumbers" type="checkbox" /> 隐藏行号</label>
        </div>
      </div>
    </template>

    <template #line-box="{ meta }">
      <DefectBox :defects="getLineBoxDefects(meta)" />
    </template>

    <template #below>
      <div class="defect-status-panel">
        <p
          v-if="bundle.unresolved.length > 0"
          class="unresolved-alert"
          role="status"
          data-testid="defect-unresolved"
        >
          当前代码中有 {{ bundle.unresolved.length }} 条标注未命中目标文本：{{
            bundle.unresolved.map((item) => item.title).join('、')
          }}
        </p>
        <p v-else class="resolved-info" data-testid="defect-resolved">
          已命中 {{ bundle.resolved.length }} 条缺陷标注，列区间按当前文本实时计算
          <template v-if="bundle.resolved[0]">
            （首条 L{{ bundle.resolved[0].lineNumber }} 列区间 [{{ bundle.resolved[0].startColumn }},
            {{ bundle.resolved[0].endColumn }})）
          </template>
        </p>
        <DefectUsageGuide />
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

.inline-check {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  font-size: 12px;
  color: var(--cv-text-secondary);
  cursor: pointer;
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
</style>
