<script setup lang="ts">
import { computed, nextTick, ref } from 'vue'
import type { LanguageProps } from '@belos-street/code-viewer-core'
import { inferLanguageFromFileName } from '../scenarios/presets'
import { useSiteI18n } from '../i18n'

const props = withDefaults(
  defineProps<{
    modelValue: string
    language?: LanguageProps
    fileName?: string
    readonly?: boolean
  }>(),
  {
    readonly: false
  }
)

const emit = defineEmits<{
  'update:modelValue': [value: string]
  fileLoaded: [payload: { content: string; language?: LanguageProps; name: string }]
}>()

const { t } = useSiteI18n()
const textareaRef = ref<HTMLTextAreaElement | null>(null)
const fileInputRef = ref<HTMLInputElement | null>(null)

const lineCount = computed(() => (props.modelValue ? props.modelValue.split('\n').length : 0))

const handleInput = (event: Event) => {
  const target = event.target as HTMLTextAreaElement
  emit('update:modelValue', target.value)
}

const handleKeydown = (event: KeyboardEvent) => {
  if (event.key !== 'Tab') return
  event.preventDefault()
  const el = textareaRef.value
  if (!el) return

  const start = el.selectionStart
  const end = el.selectionEnd
  const indent = '  '
  const nextValue = el.value.slice(0, start) + indent + el.value.slice(end)
  emit('update:modelValue', nextValue)
  void nextTick(() => {
    el.selectionStart = start + indent.length
    el.selectionEnd = start + indent.length
  })
}

const openFileDialog = () => {
  fileInputRef.value?.click()
}

const handleFileChange = async (event: Event) => {
  const input = event.target as HTMLInputElement
  const file = input.files?.[0]
  if (!file) return
  const content = await file.text()
  emit('fileLoaded', {
    content,
    language: inferLanguageFromFileName(file.name),
    name: file.name
  })
  input.value = ''
}
</script>

<template>
  <div class="editor-pane">
    <div class="editor-toolbar">
      <div class="editor-file-info">
        <span class="editor-dot" aria-hidden="true" />
        <strong class="editor-file-name">{{ fileName || `${language || 'code'}` }}</strong>
        <span class="editor-lang-tag" data-testid="editor-language">{{ language || 'generic' }}</span>
        <span class="editor-line-count">{{ lineCount }} L</span>
      </div>
      <div class="editor-actions">
        <button type="button" class="cv-btn editor-upload-btn" @click="openFileDialog">{{ t('uploadLabel') }}</button>
        <input
          ref="fileInputRef"
          type="file"
          class="editor-file-input"
          accept=".js,.jsx,.mjs,.ts,.tsx,.py,.java,.go,.c,.h,.cpp,.cc,.txt"
          aria-label="选择本地代码文件"
          @change="handleFileChange"
        />
      </div>
    </div>
    <textarea
      ref="textareaRef"
      class="editor-textarea"
      :value="modelValue"
      :readonly="readonly"
      :aria-label="t('editorLabel')"
      spellcheck="false"
      autocapitalize="off"
      autocomplete="off"
      autocorrect="off"
      wrap="off"
      @input="handleInput"
      @keydown="handleKeydown"
    />
  </div>
</template>

<style scoped>
.editor-pane {
  display: flex;
  flex-direction: column;
  height: 100%;
  min-width: 0;
  border: 1px solid var(--cv-border);
  border-radius: var(--cv-radius);
  background: var(--cv-surface);
  overflow: hidden;
}

.editor-toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 8px 12px;
  border-bottom: 1px solid var(--cv-border);
  background: var(--cv-surface-muted);
  flex-shrink: 0;
}

.editor-file-info {
  display: flex;
  align-items: center;
  gap: 8px;
  min-width: 0;
  font-size: 12px;
}

.editor-dot {
  width: 8px;
  height: 8px;
  border-radius: 50%;
  background: var(--cv-brand);
  flex-shrink: 0;
}

.editor-file-name {
  font-family: var(--cv-font-mono);
  font-weight: 600;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.editor-lang-tag {
  padding: 1px 6px;
  border-radius: 999px;
  border: 1px solid var(--cv-border);
  background: var(--cv-surface);
  color: var(--cv-text-secondary);
  font-family: var(--cv-font-mono);
  font-size: 11px;
  line-height: 1.5;
  flex-shrink: 0;
}

.editor-line-count {
  color: var(--cv-text-secondary);
  flex-shrink: 0;
}

.editor-file-input {
  display: none;
}

.editor-textarea {
  flex: 1;
  width: 100%;
  min-height: 0;
  padding: 12px 14px;
  border: 0;
  outline: none;
  resize: none;
  background: var(--cv-surface);
  color: var(--cv-text);
  font-family: var(--cv-font-mono);
  font-size: 13px;
  line-height: 21px;
  tab-size: 2;
  white-space: pre;
  overflow: auto;
}

.editor-textarea:focus-visible {
  box-shadow: inset 0 0 0 2px var(--cv-brand);
}
</style>
