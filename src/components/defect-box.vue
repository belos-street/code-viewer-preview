<script setup lang="ts">
import { computed } from 'vue'
import { DEFAULT_DEFECT_ITEM_HEIGHT } from '../fixtures/annotations'
import type { DefectSeverity, ResolvedDefect } from '../scenarios/types'

const props = defineProps<{
  defects: ResolvedDefect[]
  severityFilter?: DefectSeverity[]
}>()

const visibleDefects = computed(() => {
  const filter = props.severityFilter
  return filter ? props.defects.filter((item) => filter.includes(item.severity)) : props.defects
})

const severityLabels: Record<DefectSeverity, string> = {
  error: '错误',
  warning: '警告',
  info: '提示',
  quality: '质量'
}

const itemHeightStyle = (item: ResolvedDefect) => ({
  minHeight: `${item.boxHeight ?? DEFAULT_DEFECT_ITEM_HEIGHT}px`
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

<style>
/* 配色跟随 CodeViewer 自身 data-theme（--code-viewer-* 变量），与网站外壳明暗解耦 */
.defect-box {
  --defect-surface: color-mix(in srgb, var(--code-viewer-bg-color, #ffffff) 88%, #ffffff);
  --defect-text: var(--code-viewer-text-color, #1f2937);
  --defect-muted: color-mix(in srgb, var(--code-viewer-text-color, #1f2937) 68%, var(--code-viewer-bg-color, #ffffff));
  --defect-border: color-mix(in srgb, var(--code-viewer-text-color, #1f2937) 16%, transparent);
  --defect-error: #dc2626;
  --defect-warning: #b45309;
  --defect-info: #2563eb;
  --defect-quality: #475569;
  --defect-error-bg: rgba(220, 38, 38, 0.13);
  --defect-warning-bg: rgba(217, 119, 6, 0.14);
  --defect-info-bg: rgba(37, 99, 235, 0.12);
  --defect-quality-bg: rgba(100, 116, 139, 0.14);

  width: 100%;
  height: auto;
  box-sizing: border-box;
  padding: 4px 8px;
  display: flex;
  flex-direction: column;
  gap: 5px;
  overflow: hidden;
  font-family: var(--cv-font-sans, -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif);
  font-size: 12px;
  line-height: 1.3;
}

.code-viewer:is(
    [data-theme$='-dark'],
    [data-theme='cm-dark-plus'],
    [data-theme='cm-dracula'],
    [data-theme='cm-one-dark-pro'],
    [data-theme='cm-nord'],
    [data-theme='cm-monokai'],
    [data-theme='cm-material-ocean'],
    [data-theme='cm-tokyo-night'],
    [data-theme='cm-solarized-dark']
  )
  .defect-box {
  --defect-surface: color-mix(in srgb, var(--code-viewer-bg-color, #1e1e1e), #ffffff 9%);
  --defect-muted: color-mix(in srgb, var(--code-viewer-text-color, #d4d4d4) 74%, transparent);
  --defect-border: color-mix(in srgb, var(--code-viewer-text-color, #d4d4d4) 20%, transparent);
  --defect-error: #f87171;
  --defect-warning: #fbbf24;
  --defect-info: #60a5fa;
  --defect-quality: #cbd5e1;
  --defect-error-bg: rgba(248, 113, 113, 0.18);
  --defect-warning-bg: rgba(251, 191, 36, 0.16);
  --defect-info-bg: rgba(96, 165, 250, 0.18);
  --defect-quality-bg: rgba(203, 213, 225, 0.14);
}

.defect-box .defect-box-item {
  box-sizing: border-box;
  flex-shrink: 0;
  display: flex;
  flex-direction: column;
  justify-content: flex-start;
  gap: 2px;
  padding: 6px 8px;
  border-radius: 5px;
  border: 1px solid var(--defect-border);
  border-left-width: 3px;
  background: var(--defect-surface);
  color: var(--defect-text);
  overflow: hidden;
}

.defect-box .severity-error {
  border-left-color: var(--defect-error);
}
.defect-box .severity-warning {
  border-left-color: var(--defect-warning);
}
.defect-box .severity-info {
  border-left-color: var(--defect-info);
}
.defect-box .severity-quality {
  border-left-color: var(--defect-quality);
}

.defect-box .defect-box-head {
  display: flex;
  align-items: center;
  gap: 6px;
  min-width: 0;
  height: 16px;
}

.defect-box .defect-badge {
  flex-shrink: 0;
  padding: 0 5px;
  border-radius: 3px;
  font-size: 10px;
  font-weight: 600;
  line-height: 14px;
}

.defect-box .badge-error {
  color: var(--defect-error);
  background: var(--defect-error-bg);
}
.defect-box .badge-warning {
  color: var(--defect-warning);
  background: var(--defect-warning-bg);
}
.defect-box .badge-info {
  color: var(--defect-info);
  background: var(--defect-info-bg);
}
.defect-box .badge-quality {
  color: var(--defect-quality);
  background: var(--defect-quality-bg);
}

.defect-box .defect-title {
  font-weight: 600;
  font-size: 12px;
  line-height: 16px;
  color: var(--defect-text);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.defect-box .defect-line-ref {
  margin-left: auto;
  flex-shrink: 0;
  font-family: var(--cv-font-mono, monospace);
  font-size: 10px;
  color: var(--defect-muted);
}

.defect-box .defect-desc,
.defect-box .defect-suggestion {
  margin: 0;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.defect-box .defect-desc {
  font-size: 12px;
  line-height: 15px;
  color: var(--defect-text);
}

.defect-box .defect-suggestion {
  font-size: 11px;
  line-height: 14px;
  color: var(--defect-muted);
}

.defect-box .defect-suggestion span {
  margin-right: 5px;
  font-weight: 600;
  color: var(--defect-info);
}
</style>
