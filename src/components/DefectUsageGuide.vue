<script setup lang="ts">
import { computed, ref } from 'vue'
import { CodeViewer, CodeViewerTheme } from '@belos-street/code-viewer'
import { LineNumberPlugin, SyntaxHighlightPlugin } from '@belos-street/code-viewer/plugin'
import { defectTypeDefinitionsSnippet, defectUsageSnippet } from '../scenarios/items/defects'

const activeTab = ref<'demo' | 'types'>('demo')
const copied = ref(false)
const snippetPlugins = [LineNumberPlugin, SyntaxHighlightPlugin]

const activeSnippet = computed(() =>
  activeTab.value === 'demo' ? defectUsageSnippet : defectTypeDefinitionsSnippet
)

const snippetCodeLines = computed(() =>
  activeSnippet.value.split('\n').map((content, index) => ({ id: `g${index + 1}`, content }))
)

const frameHeight = computed(() => `${Math.min(activeSnippet.value.split('\n').length * 21 + 28, 460)}px`)

const copyActive = async () => {
  try {
    await navigator.clipboard.writeText(activeSnippet.value)
    copied.value = true
    setTimeout(() => {
      copied.value = false
    }, 1600)
  } catch {
    copied.value = false
  }
}
</script>

<template>
  <section class="defect-guide cv-card" aria-label="缺陷标注数据结构与接入示例">
    <div class="guide-head">
      <div class="guide-title-group">
        <strong class="guide-title">缺陷标注：数据结构与调用示例</strong>
        <span class="guide-subtitle">面向开发者：看懂 DefectSpec 字段，复制 Vue 3 完整 demo 即可接入</span>
      </div>
      <div class="guide-actions">
        <div class="guide-tabs" role="tablist" aria-label="切换数据结构与示例代码">
          <button
            type="button"
            role="tab"
            class="cv-btn guide-tab"
            :class="{ 'cv-btn-active': activeTab === 'demo' }"
            :aria-selected="activeTab === 'demo'"
            data-guide-tab="demo"
            @click="activeTab = 'demo'"
          >
            完整 demo 示例（Vue SFC）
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
}

.guide-tabs {
  display: inline-flex;
  gap: 4px;
}

.guide-tab {
  font-size: 12px;
}

.guide-code-frame {
  max-width: 100%;
}
</style>
