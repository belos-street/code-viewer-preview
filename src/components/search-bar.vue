<script setup lang="ts">
import { onBeforeUnmount } from 'vue'
import { useSiteI18n } from '../i18n'

withDefaults(
  defineProps<{
    keyword: string
    useRegex?: boolean
    caseSensitive?: boolean
    wholeWord?: boolean
    maxResults?: number
    resultCount: number
    activeIndex: number
  }>(),
  {
    useRegex: false,
    caseSensitive: false,
    wholeWord: false,
    maxResults: undefined
  }
)

const emit = defineEmits<{
  'update:keyword': [value: string]
  'update:useRegex': [value: boolean]
  'update:caseSensitive': [value: boolean]
  'update:wholeWord': [value: boolean]
  'update:maxResults': [value: number | undefined]
  search: []
  prev: []
  next: []
  clear: []
}>()

const { t } = useSiteI18n()
let debounceTimer: ReturnType<typeof setTimeout> | null = null

const cancelDebounce = () => {
  if (debounceTimer !== null) {
    clearTimeout(debounceTimer)
    debounceTimer = null
  }
}

const scheduleSearch = () => {
  cancelDebounce()
  debounceTimer = setTimeout(() => {
    debounceTimer = null
    emit('search')
  }, 160)
}

const runImmediateSearch = () => {
  cancelDebounce()
  emit('search')
}

const onKeywordInput = (event: Event) => {
  emit('update:keyword', (event.target as HTMLInputElement).value)
  scheduleSearch()
}

const onMaxResultsInput = (event: Event) => {
  const raw = (event.target as HTMLInputElement).value
  if (raw.trim() === '') {
    emit('update:maxResults', undefined)
  } else {
    const num = Number(raw)
    if (Number.isFinite(num)) emit('update:maxResults', Math.max(0, Math.floor(num)))
  }
  scheduleSearch()
}

const onCheckboxChange = (key: 'useRegex' | 'caseSensitive' | 'wholeWord', event: Event) => {
  const checked = (event.target as HTMLInputElement).checked
  if (key === 'useRegex') emit('update:useRegex', checked)
  if (key === 'caseSensitive') emit('update:caseSensitive', checked)
  if (key === 'wholeWord') emit('update:wholeWord', checked)
  runImmediateSearch()
}

const handleClear = () => {
  cancelDebounce()
  emit('update:keyword', '')
  emit('clear')
}

onBeforeUnmount(cancelDebounce)
</script>

<template>
  <div class="search-bar" role="search" :aria-label="t('searchAriaLabel')">
    <div class="search-main">
      <input
        class="cv-input search-input"
        type="search"
        :value="keyword"
        :placeholder="t('searchPlaceholder')"
        :aria-label="t('searchKeywordAria')"
        @input="onKeywordInput"
        @keyup.enter="runImmediateSearch"
      />
      <button type="button" class="cv-btn" :title="t('searchSubmitTitle')" @click="runImmediateSearch">
        {{ t('searchSubmit') }}
      </button>
    </div>

    <div class="search-options">
      <label class="search-check">
        <input type="checkbox" :checked="useRegex" @change="onCheckboxChange('useRegex', $event)" />
        <span>{{ t('searchRegexLabel') }}</span>
      </label>
      <label class="search-check">
        <input type="checkbox" :checked="caseSensitive" @change="onCheckboxChange('caseSensitive', $event)" />
        <span>{{ t('searchCaseSensitiveLabel') }}</span>
      </label>
      <label class="search-check">
        <input type="checkbox" :checked="wholeWord" @change="onCheckboxChange('wholeWord', $event)" />
        <span>{{ t('searchWholeWordLabel') }}</span>
      </label>
      <label class="max-results-field">
        <span>{{ t('searchMaxLabel') }}</span>
        <input
          class="cv-input max-results-input"
          type="number"
          min="0"
          step="1"
          :value="maxResults ?? ''"
          placeholder="∞"
          :aria-label="t('searchMaxAriaLabel')"
          @input="onMaxResultsInput"
        />
      </label>
    </div>

    <div class="search-nav">
      <span class="search-count" role="status" aria-live="polite">
        {{ resultCount > 0 && activeIndex >= 0 ? activeIndex + 1 : 0 }} / {{ resultCount }}
      </span>
      <button
        type="button"
        class="cv-btn"
        :disabled="resultCount === 0"
        :aria-label="t('searchPrevAria')"
        @click="emit('prev')"
      >
        {{ t('prev') }}
      </button>
      <button
        type="button"
        class="cv-btn"
        :disabled="resultCount === 0"
        :aria-label="t('searchNextAria')"
        @click="emit('next')"
      >
        {{ t('next') }}
      </button>
      <button type="button" class="cv-btn" :disabled="!keyword && resultCount === 0" @click="handleClear">
        {{ t('clear') }}
      </button>
    </div>
  </div>
</template>

<style scoped>
.search-bar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px 14px;
  padding: 8px 12px;
  border: 1px solid var(--cv-border);
  border-radius: var(--cv-radius);
  background: var(--cv-surface);
}

.search-main {
  display: flex;
  flex: 1 1 220px;
  min-width: 0;
  gap: 6px;
}

.search-input {
  flex: 1;
  min-width: 0;
}

.search-options {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px 10px;
  font-size: 12px;
  color: var(--cv-text-secondary);
}

.search-check {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  cursor: pointer;
  white-space: nowrap;
}

.search-check input {
  accent-color: var(--cv-brand);
  margin: 0;
}

.max-results-field {
  display: inline-flex;
  align-items: center;
  gap: 4px;
}

.max-results-input {
  width: 64px;
}

.search-nav {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px;
}

.search-count {
  min-width: 58px;
  text-align: center;
  font-family: var(--cv-font-mono);
  font-size: 12px;
  color: var(--cv-text-secondary);
}
</style>
