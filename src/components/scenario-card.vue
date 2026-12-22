<script setup lang="ts">
import { computed, ref } from 'vue'
import {
  CodeViewer,
  CodeViewerTheme,
  type CodeItemSize,
  type LanguageProps,
  type Plugin,
  type RawCodeLine
} from '@belos-street/code-viewer'
import { LineNumberPlugin, SyntaxHighlightPlugin } from '@belos-street/code-viewer/plugin'
import type { CodeViewerScenario } from '../scenarios/types'
import { estimateCodeFrameHeight, toSnippetLines } from '../utils/code-lines'
import { copyTextToClipboard } from '../utils/clipboard'
import { useSiteI18n } from '../i18n'

const props = withDefaults(
  defineProps<{
    scenario: CodeViewerScenario
    code: RawCodeLine[]
    language?: LanguageProps
    theme?: CodeViewerTheme
    size?: CodeItemSize
    plugins?: Plugin[]
    height?: number
    showUsage?: boolean
  }>(),
  {
    height: 420,
    showUsage: true
  }
)

const { t } = useSiteI18n()
const viewerRef = ref<InstanceType<typeof CodeViewer> | null>(null)
const usageOpen = ref(false)
const usageCopied = ref(false)
const usageHighlightPlugins = [LineNumberPlugin, SyntaxHighlightPlugin]

const effectivePlugins = computed(() => props.plugins ?? props.scenario.plugins)
const usageHeight = computed(() => estimateCodeFrameHeight(props.scenario.usageSnippet, 440))
const usageCodeLines = computed<RawCodeLine[]>(() => toSnippetLines(props.scenario.usageSnippet, 'u'))

const countRenderedLines = (): number => {
  const root = viewerRef.value?.$el as HTMLElement | undefined
  return root ? root.querySelectorAll('.view-line').length : 0
}

const copyUsage = async () => {
  usageCopied.value = await copyTextToClipboard(props.scenario.usageSnippet)
  if (usageCopied.value) {
    setTimeout(() => {
      usageCopied.value = false
    }, 1600)
  }
}

defineExpose({
  viewerRef,
  countRenderedLines
})
</script>

<template>
  <section class="scenario-card cv-card">
    <div class="scenario-header">
      <div class="scenario-title-row">
        <h2 class="scenario-title">{{ scenario.title }}</h2>
        <div class="scenario-tags">
          <span v-for="tag in scenario.tags" :key="tag" class="site-badge">{{ tag }}</span>
        </div>
      </div>
      <p class="scenario-summary">{{ scenario.summary }}</p>
      <p class="scenario-desc">{{ scenario.description }}</p>
    </div>

    <div v-if="$slots.controls" class="scenario-controls">
      <slot name="controls" />
    </div>

    <div class="scenario-preview cv-code-frame" :style="{ height: `${height}px` }">
      <CodeViewer
        ref="viewerRef"
        :code="code"
        :language="language ?? scenario.language"
        :theme="theme ?? scenario.theme"
        :size="size ?? scenario.size"
        :plugins="effectivePlugins"
      >
        <template v-if="$slots['line-box']" #line-box="slotProps">
          <slot name="line-box" v-bind="slotProps" />
        </template>
      </CodeViewer>
    </div>

    <div v-if="$slots.below" class="scenario-below">
      <slot name="below" />
    </div>

    <div v-if="showUsage" class="usage-section">
      <button type="button" class="usage-toggle" :aria-expanded="usageOpen" @click="usageOpen = !usageOpen">
        <span class="usage-arrow" :class="{ open: usageOpen }" aria-hidden="true">›</span>
        {{ usageOpen ? t('hideUsage') : t('viewUsage') }}
      </button>
      <div v-if="usageOpen" class="usage-panel">
        <div class="usage-toolbar">
          <span class="usage-hint">@belos-street/code-viewer</span>
          <button type="button" class="cv-btn" @click="copyUsage">
            {{ usageCopied ? t('copied') : t('copyCode') }}
          </button>
        </div>
        <div class="cv-code-frame usage-frame" :style="{ height: usageHeight }">
          <CodeViewer
            :code="usageCodeLines"
            language="typescript"
            :theme="CodeViewerTheme.VSCodeDark"
            :plugins="usageHighlightPlugins"
          />
        </div>
      </div>
    </div>
  </section>
</template>

<style scoped>
.scenario-card {
  display: flex;
  flex-direction: column;
  padding: 20px;
  gap: 14px;
  min-width: 0;
}

.scenario-header {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.scenario-title-row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 10px;
  justify-content: space-between;
}

.scenario-title {
  font-size: 18px;
  font-weight: 700;
  color: var(--cv-text);
}

.scenario-tags {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}

.scenario-summary {
  font-size: 14px;
  font-weight: 500;
  color: var(--cv-text);
}

.scenario-desc {
  font-size: 13px;
  color: var(--cv-text-secondary);
}

.scenario-preview {
  flex-shrink: 0;
}

.usage-section {
  border-top: 1px solid var(--cv-border);
  padding-top: 10px;
}

.usage-toggle {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 4px 0;
  border: 0;
  background: transparent;
  color: var(--cv-brand);
  font-size: 13px;
  font-weight: 600;
  cursor: pointer;
}

.usage-arrow {
  display: inline-block;
  transition: transform 0.15s ease;
  font-size: 18px;
  line-height: 1;
}

.usage-arrow.open {
  transform: rotate(90deg);
}

.usage-panel {
  margin-top: 10px;
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.usage-toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.usage-hint {
  font-family: var(--cv-font-mono);
  font-size: 12px;
  color: var(--cv-text-secondary);
}

.usage-frame {
  height: auto;
}
</style>
