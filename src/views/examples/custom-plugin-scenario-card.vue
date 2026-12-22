<script setup lang="ts">
import { computed, nextTick, ref, watch } from 'vue'
import { CodeViewer, CodeViewerTheme } from '@belos-street/code-viewer'
import { LineNumberPlugin, SyntaxHighlightPlugin } from '@belos-street/code-viewer/plugin'
import ScenarioCard from '../../components/scenario-card.vue'
import { getPresetById, mapThemeForDarkMode } from '../../scenarios/registry'
import {
  TODO_PLUGIN_NAME,
  customPluginScenario,
  customPluginSourceSnippet,
  todoMarkerPlugin
} from '../../scenarios/items/custom-plugin'
import type { CodePreset } from '../../scenarios/types'
import { splitSourceToCodeLines, toSnippetLines } from '../../utils/code-lines'

const props = defineProps<{
  siteDark: boolean
}>()

type CardInstance = InstanceType<typeof ScenarioCard>
type ViewerInstance = InstanceType<typeof CodeViewer>

const cardRef = ref<CardInstance | null>(null)
const cardViewer = (): ViewerInstance | null => cardRef.value?.viewerRef ?? null

const theme = ref<CodeViewerTheme>(customPluginScenario.theme ?? CodeViewerTheme.GithubDark)
const preset = computed<CodePreset | undefined>(() => getPresetById(customPluginScenario.presetId ?? 'ts-queue'))
const code = computed(() => splitSourceToCodeLines(preset.value?.source ?? ''))
const todoRegistered = ref(false)
const refreshLabel = ref('-')
const snippetLines = toSnippetLines(customPluginSourceSnippet, 'p')
const snippetPlugins = [LineNumberPlugin, SyntaxHighlightPlugin]

const toggleTodoPlugin = async () => {
  const viewer = cardViewer()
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

const forceRefresh = async () => {
  await cardViewer()?.refresh()
  refreshLabel.value = new Date().toLocaleTimeString()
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
    :scenario="customPluginScenario"
    :code="code"
    :theme="theme"
    :plugins="customPluginScenario.plugins"
  >
    <template #controls>
      <div class="card-controls">
        <button type="button" class="cv-btn cv-btn-primary" data-testid="toggle-todo-plugin" @click="toggleTodoPlugin">
          {{ todoRegistered ? '卸载 TODO 插件（pluginManager）' : '通过 pluginManager 注册 TODO 插件' }}
        </button>
        <button type="button" class="cv-btn" @click="forceRefresh">调用 refresh() 重算可见行</button>
        <span class="status-pill" :class="{ on: todoRegistered }" data-testid="todo-status">
          状态：{{ todoRegistered ? '已注册' : '未注册' }}
        </span>
      </div>
    </template>

    <template #below>
      <div class="custom-plugin-panel">
        <div class="custom-meta">最近一次 refresh 时间：{{ refreshLabel }}</div>
        <details class="plugin-source-details">
          <summary>查看该插件的完整实现源码（纯 TS，无 Vue 依赖）</summary>
          <div class="cv-code-frame plugin-source-frame">
            <CodeViewer
              :code="snippetLines"
              language="typescript"
              :theme="CodeViewerTheme.VSCodeDark"
              :plugins="snippetPlugins"
            />
          </div>
        </details>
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
