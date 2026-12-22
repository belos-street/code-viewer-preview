<script setup lang="ts">
import { computed, ref } from 'vue'
import { CodeViewer, CodeViewerTheme } from '@belos-street/code-viewer'
import { LineNumberPlugin, SyntaxHighlightPlugin } from '@belos-street/code-viewer/plugin'
import {
  defectTypeDefinitionsSnippet,
  defectUsageSnippet,
  reactDefectUsageSnippet
} from '../scenarios/items/defects'
import { estimateCodeFrameHeight, toSnippetLines } from '../utils/code-lines'
import { copyTextToClipboard } from '../utils/clipboard'

type GuideTab = 'demo' | 'react' | 'types'

const activeTab = ref<GuideTab>('demo')
const copied = ref(false)
const snippetPlugins = [LineNumberPlugin, SyntaxHighlightPlugin]

const snippetsByTab: Record<GuideTab, string> = {
  demo: defectUsageSnippet,
  react: reactDefectUsageSnippet,
  types: defectTypeDefinitionsSnippet
}

const activeSnippet = computed(() => snippetsByTab[activeTab.value])
const snippetCodeLines = computed(() => toSnippetLines(activeSnippet.value, 'g'))
const frameHeight = computed(() => estimateCodeFrameHeight(activeSnippet.value, 560))

const copyActive = async () => {
  copied.value = await copyTextToClipboard(activeSnippet.value)
  if (copied.value) {
    setTimeout(() => {
      copied.value = false
    }, 1600)
  }
}
</script>

<template>
  <section class="defect-guide cv-card" aria-label="缺陷标注数据结构与声明式接入示例">
    <div class="guide-head">
      <div class="guide-title-group">
        <strong class="guide-title">缺陷标注：声明式数据结构与调用示例</strong>
        <span class="guide-subtitle">纯数据 meta.boxData + Vue 插槽 / React renderBox + 自动测高，不写 h()、不算像素高度</span>
      </div>
      <div class="guide-actions">
        <div class="guide-tabs" role="tablist" aria-label="切换 Vue 声明式、React 声明式与数据结构">
          <button
            type="button"
            role="tab"
            class="cv-btn guide-tab"
            :class="{ 'cv-btn-active': activeTab === 'demo' }"
            :aria-selected="activeTab === 'demo'"
            data-guide-tab="demo"
            @click="activeTab = 'demo'"
          >
            Vue 声明式（SFC）
          </button>
          <button
            type="button"
            role="tab"
            class="cv-btn guide-tab"
            :class="{ 'cv-btn-active': activeTab === 'react' }"
            :aria-selected="activeTab === 'react'"
            data-guide-tab="react"
            @click="activeTab = 'react'"
          >
            React 声明式（JSX）
          </button>
          <button
            type="button"
            role="tab"
            class="cv-btn guide-tab"
            :class="{ 'cv-btn-active': activeTab === 'types' }"
            :aria-selected="activeTab === 'types'"
            data-guide-tab="types"
            @click="activeTab = 'types'"
          >
            数据结构定义（TS 类型）
          </button>
        </div>
        <button type="button" class="cv-btn" @click="copyActive">{{ copied ? '已复制' : '复制代码' }}</button>
      </div>
    </div>

    <div class="cv-code-frame guide-code-frame" :style="{ height: frameHeight }">
      <CodeViewer
        :code="snippetCodeLines"
        language="typescript"
        :theme="CodeViewerTheme.VSCodeDark"
        :plugins="snippetPlugins"
      />
    </div>
  </section>
</template>

<style scoped>
.defect-guide {
  display: flex;
  flex-direction: column;
  gap: 12px;
  padding: 14px 16px;
  min-width: 0;
}

.guide-head {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
}

.guide-title-group {
  display: flex;
  flex-direction: column;
  gap: 2px;
  min-width: 0;
}

.guide-title {
  font-size: 14px;
  font-weight: 700;
  color: var(--cv-text);
}

.guide-subtitle {
  font-size: 12px;
  color: var(--cv-text-secondary);
}

.guide-actions {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
  min-width: 0;
  max-width: 100%;
}

.guide-tabs {
  display: flex;
  flex-wrap: wrap;
  gap: 4px;
  min-width: 0;
}

.guide-tab {
  font-size: 12px;
}

.guide-code-frame {
  max-width: 100%;
}
</style>
