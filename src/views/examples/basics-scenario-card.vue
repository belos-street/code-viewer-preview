<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { CodeViewerTheme, type LanguageProps } from '@belos-street/code-viewer'
import { LineNumberPlugin, SyntaxHighlightPlugin } from '@belos-street/code-viewer/plugin'
import ScenarioCard from '../../components/scenario-card.vue'
import { LANGUAGES, THEMES, getPresetById, mapThemeForDarkMode, presets } from '../../scenarios/registry'
import { basicsScenario } from '../../scenarios/items/basics'
import type { CodePreset } from '../../scenarios/types'
import { splitSourceToCodeLines } from '../../utils/code-lines'

const props = defineProps<{
  siteDark: boolean
}>()

const presetId = ref(basicsScenario.presetId ?? 'js-queue')
const theme = ref<CodeViewerTheme>(basicsScenario.theme ?? CodeViewerTheme.VSCode)
const lineNumber = ref(true)
const highlight = ref(true)

const fallbackPreset = (id: string): CodePreset => ({
  id,
  label: id,
  fileName: 'snippet.js',
  source: '',
  language: 'javascript'
})

const currentPreset = computed(() => getPresetById(presetId.value) ?? fallbackPreset('js-queue'))
const code = computed(() => splitSourceToCodeLines(currentPreset.value.source))
const plugins = computed(() => [
  ...(lineNumber.value ? [LineNumberPlugin] : []),
  ...(highlight.value ? [SyntaxHighlightPlugin] : [])
])

const onThemeChange = (event: Event) => {
  theme.value = (event.target as HTMLSelectElement).value as CodeViewerTheme
}

const selectLanguage = (lang: LanguageProps) => {
  const matched = presets.find((item) => item.language === lang && item.id !== 'js-buggy-auth')
  if (matched) presetId.value = matched.id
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
    :scenario="basicsScenario"
    :code="code"
    :language="currentPreset.language"
    :theme="theme"
    :plugins="plugins"
  >
    <template #controls>
      <div class="card-controls">
        <div class="lang-pills" role="group" aria-label="快速切换语言预设">
          <button
            v-for="lang in LANGUAGES"
            :key="lang"
            type="button"
            class="cv-btn lang-pill"
            :class="{ 'cv-btn-active': currentPreset.language === lang }"
            @click="selectLanguage(lang)"
          >
            {{ lang }}
          </button>
        </div>
        <label class="inline-field">
          <span>主题</span>
          <select class="cv-select" :value="theme" aria-label="基础场景主题" @change="onThemeChange">
            <option v-for="item in THEMES" :key="item.value" :value="item.value">{{ item.label }}</option>
          </select>
        </label>
        <label class="inline-check">
          <input v-model="lineNumber" type="checkbox" /> 行号
        </label>
        <label class="inline-check">
          <input v-model="highlight" type="checkbox" /> 语法高亮
        </label>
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
</style>
