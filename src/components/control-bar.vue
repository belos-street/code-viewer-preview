<script setup lang="ts">
import type { CodeItemSize, CodeViewerTheme, LanguageProps } from '@belos-street/code-viewer-core'
import { BUILT_IN_PLUGIN_OPTIONS, LOCAL_LANGUAGES, THEMES, WASM_ONLY_LANGUAGES } from '../scenarios/registry'
import type { BuiltInPluginName, HighlightEngine } from '../scenarios/types'
import { useSiteI18n } from '../i18n'

const props = withDefaults(
  defineProps<{
    language: LanguageProps
    theme: CodeViewerTheme
    size: CodeItemSize
    enabledPlugins: readonly BuiltInPluginName[]
    engine?: HighlightEngine
    defectsEnabled?: boolean
  }>(),
  {
    engine: 'wasm',
    defectsEnabled: undefined
  }
)

const emit = defineEmits<{
  'update:language': [value: LanguageProps]
  'update:theme': [value: CodeViewerTheme]
  'update:size': [value: CodeItemSize]
  'update:enabledPlugins': [value: BuiltInPluginName[]]
  'update:engine': [value: HighlightEngine]
  'update:defectsEnabled': [value: boolean]
}>()

const { t } = useSiteI18n()
const lightThemes = THEMES.filter((item) => item.group === 'builtin' && !item.dark)
const darkThemes = THEMES.filter((item) => item.group === 'builtin' && item.dark)
const coderMateThemes = THEMES.filter((item) => item.group === 'coder-mate')
const sizeOptions: CodeItemSize[] = ['small', 'medium', 'large']

const onLanguageChange = (event: Event) => {
  emit('update:language', (event.target as HTMLSelectElement).value as LanguageProps)
}

const onThemeChange = (event: Event) => {
  emit('update:theme', (event.target as HTMLSelectElement).value as CodeViewerTheme)
}

const onEngineChange = (event: Event) => {
  emit('update:engine', (event.target as HTMLSelectElement).value as HighlightEngine)
}

const togglePlugin = (name: BuiltInPluginName, checked: boolean) => {
  const nextSet = new Set(props.enabledPlugins)
  if (checked) nextSet.add(name)
  else nextSet.delete(name)
  const ordered = BUILT_IN_PLUGIN_OPTIONS.map((item) => item.name).filter((item) => nextSet.has(item))
  emit('update:enabledPlugins', ordered)
}

const onPluginChange = (name: BuiltInPluginName, event: Event) => {
  togglePlugin(name, (event.target as HTMLInputElement).checked)
}
</script>

<template>
  <div class="control-bar" role="region" aria-label="代码查看器控制栏">
    <label class="ctrl-field">
      <span class="ctrl-label">{{ t('langLabel') }}</span>
      <select class="cv-select" :value="language" aria-label="选择代码语言" @change="onLanguageChange">
        <optgroup label="本地 JS + WASM">
          <option v-for="lang in LOCAL_LANGUAGES" :key="lang" :value="lang">{{ lang }}</option>
        </optgroup>
        <optgroup label="coder-mate WASM 扩展">
          <option v-for="lang in WASM_ONLY_LANGUAGES" :key="lang" :value="lang">{{ lang }}</option>
        </optgroup>
      </select>
    </label>

    <label class="ctrl-field">
      <span class="ctrl-label">{{ t('themeLabel') }}</span>
      <select class="cv-select" :value="theme" aria-label="选择主题" @change="onThemeChange">
        <optgroup label="浅色 Light">
          <option v-for="item in lightThemes" :key="item.value" :value="item.value">{{ item.label }}</option>
        </optgroup>
        <optgroup label="暗色 Dark">
          <option v-for="item in darkThemes" :key="item.value" :value="item.value">{{ item.label }}</option>
        </optgroup>
        <optgroup label="coder-mate 主题">
          <option v-for="item in coderMateThemes" :key="item.value" :value="item.value">{{ item.label }}</option>
        </optgroup>
      </select>
    </label>

    <label v-if="enabledPlugins.includes('syntax-highlight')" class="ctrl-field">
      <span class="ctrl-label">{{ t('engineLabel') }}</span>
      <select class="cv-select" :value="engine" aria-label="选择高亮引擎" @change="onEngineChange">
        <option value="local">{{ t('engineLocal') }}</option>
        <option value="wasm">{{ t('engineWasm') }}</option>
      </select>
    </label>

    <div class="ctrl-field">
      <span class="ctrl-label">{{ t('sizeLabel') }}</span>
      <div class="size-group" role="group" aria-label="字号尺寸">
        <button
          v-for="sizeOption in sizeOptions"
          :key="sizeOption"
          type="button"
          class="cv-btn size-btn"
          :class="{ 'cv-btn-active': size === sizeOption }"
          :aria-pressed="size === sizeOption"
          @click="emit('update:size', sizeOption)"
        >
          {{ sizeOption }}
        </button>
      </div>
    </div>

    <fieldset class="plugin-group">
      <legend class="sr-only">{{ t('pluginsLabel') }}</legend>
      <label v-for="plugin in BUILT_IN_PLUGIN_OPTIONS" :key="plugin.name" class="ctrl-check">
        <input
          type="checkbox"
          :checked="enabledPlugins.includes(plugin.name)"
          @change="onPluginChange(plugin.name, $event)"
        />
        <span>{{ plugin.label }}</span>
      </label>
      <label v-if="defectsEnabled !== undefined" class="ctrl-check ctrl-check-defects">
        <input
          type="checkbox"
          :checked="defectsEnabled"
          @change="emit('update:defectsEnabled', ($event.target as HTMLInputElement).checked)"
        />
        <span>{{ t('defectsLabel') }}</span>
      </label>
    </fieldset>
  </div>
</template>

<style scoped>
.control-bar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 10px 16px;
  padding: 10px 12px;
  border: 1px solid var(--cv-border);
  border-radius: var(--cv-radius);
  background: var(--cv-surface-muted);
}

.ctrl-field {
  display: inline-flex;
  align-items: center;
  gap: 6px;
}

.ctrl-label {
  font-size: 12px;
  color: var(--cv-text-secondary);
  white-space: nowrap;
}

.size-group {
  display: inline-flex;
  gap: 4px;
}

.size-btn {
  min-height: 30px;
  padding: 3px 9px;
  font-size: 12px;
}

.plugin-group {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px 12px;
  margin: 0;
  padding: 0;
  border: 0;
  min-width: 0;
}

.ctrl-check {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  font-size: 12px;
  cursor: pointer;
  white-space: nowrap;
  user-select: none;
}

.ctrl-check input {
  accent-color: var(--cv-brand);
  margin: 0;
  width: 14px;
  height: 14px;
}

.ctrl-check-defects {
  color: var(--cv-brand);
  font-weight: 600;
}

.sr-only {
  position: absolute;
  width: 1px;
  height: 1px;
  padding: 0;
  margin: -1px;
  overflow: hidden;
  clip: rect(0, 0, 0, 0);
  white-space: nowrap;
  border: 0;
}
</style>
