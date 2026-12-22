<script setup lang="ts">
import { computed } from 'vue'
import { DEFAULT_DEFECT_ITEM_HEIGHT } from '../fixtures/annotations'
import type { DefectSeverity, ResolvedDefect } from '../scenarios/types'

const props = defineProps<{
  defects: ResolvedDefect[]
  severityFilter?: DefectSeverity[]
}>()

const visibleDefects = computed(() =>
  props.severityFilter ? props.defects.filter((item) => props.severityFilter!.includes(item.severity)) : props.defects
)

const severityLabels: Record<DefectSeverity, string> = {
  error: '错误',
  warning: '警告',
  info: '提示',
  quality: '质量'
}

const itemHeightStyle = (item: ResolvedDefect) => ({
  height: `${item.boxHeight ?? DEFAULT_DEFECT_ITEM_HEIGHT}px`
})
</script>

<template>
  <div class="defect-box" data-testid="defect-box">
    <div
      v-for="item in visibleDefects"
      :key="item.id"
      class="defect-box-item"
      :class="`severity-${item.severity}`"
      :style="itemHeightStyle(item)"
      :data-defect-id="item.id"
      :data-line-number="item.lineNumber"
    >
      <div class="defect-box-head">
        <span class="defect-badge" :class="`badge-${item.severity}`">{{ severityLabels[item.severity] }}</span>
        <strong class="defect-title" :title="item.title">{{ item.title }}</strong>
        <span class="defect-line-ref">L{{ item.lineNumber }}:{{ item.startColumn + 1 }}</span>
      </div>
      <p class="defect-desc" :title="item.description">{{ item.description }}</p>
      <p class="defect-suggestion" :title="item.suggestion"><span>建议</span>{{ item.suggestion }}</p>
    </div>
  </div>
</template>

<style scoped>
.defect-box {
  width: 100%;
  height: 100%;
  box-sizing: border-box;
  padding: 8px 12px;
  display: flex;
  flex-direction: column;
  gap: 8px;
  overflow: hidden;
  font-family: var(--cv-font-sans);
  font-size: 12px;
  line-height: 1.35;
}

.defect-box-item {
  box-sizing: border-box;
  flex-shrink: 0;
  display: flex;
  flex-direction: column;
  justify-content: space-between;
  padding: 7px 10px;
  border-radius: 6px;
  border: 1px solid var(--cv-border);
  border-left-width: 3px;
  background: var(--cv-surface);
  color: var(--cv-text);
  overflow: hidden;
}

.severity-error {
  border-left-color: var(--cv-error);
}
.severity-warning {
  border-left-color: var(--cv-warning);
}
.severity-info {
  border-left-color: var(--cv-info);
}
.severity-quality {
  border-left-color: var(--cv-quality);
}

.defect-box-head {
  display: flex;
  align-items: center;
  gap: 8px;
  min-width: 0;
}

.defect-badge {
  flex-shrink: 0;
  padding: 1px 6px;
  border-radius: 4px;
  font-size: 11px;
  font-weight: 600;
}

.badge-error {
  color: var(--cv-error);
  background: var(--cv-error-soft);
}
.badge-warning {
  color: var(--cv-warning);
  background: var(--cv-warning-soft);
}
.badge-info {
  color: var(--cv-info);
  background: var(--cv-info-soft);
}
.badge-quality {
  color: var(--cv-quality);
  background: var(--cv-quality-soft);
}

.defect-title {
  font-weight: 600;
  font-size: 12px;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.defect-line-ref {
  margin-left: auto;
  flex-shrink: 0;
  font-family: var(--cv-font-mono);
  font-size: 11px;
  color: var(--cv-text-secondary);
}

.defect-desc,
.defect-suggestion {
  margin: 0;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.defect-desc {
  color: var(--cv-text);
}

.defect-suggestion {
  color: var(--cv-text-secondary);
}

.defect-suggestion span {
  margin-right: 6px;
  color: var(--cv-brand);
  font-weight: 600;
}
</style>
