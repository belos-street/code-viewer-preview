<script setup lang="ts">
import { CodeViewer, CodeViewerTheme, type LanguageProps, type RawCodeLine } from '@belos-street/code-viewer'
import { LineNumberPlugin, SyntaxHighlightPlugin } from '@belos-street/code-viewer/plugin'
import { basicUsageCodeSnippet } from '../scenarios/items/basics'
import { customPluginSourceSnippet } from '../scenarios/items/custom-plugin'

const scrollToDoc = (id: string) => {
  const el = document.getElementById(id)
  el?.scrollIntoView({ behavior: 'smooth', block: 'start' })
}

const docPlugins = [LineNumberPlugin, SyntaxHighlightPlugin]

const toLines = (text: string): RawCodeLine[] =>
  text.trim().split('\n').map((content, index) => ({ id: `doc-${index + 1}`, content }))

const codeHeight = (text: string): string => {
  const lineTotal = text.trim().split('\n').length
  return `${Math.min(lineTotal * 21 + 28, 480)}px`
}

type DocSection = {
  id: string
  title: string
  paragraphs: string[]
  bullets?: string[]
  code?: string
  language?: LanguageProps
}

const sections: Array<Omit<DocSection, 'code'> & { codeLines?: RawCodeLine[]; codeRaw?: string; language?: LanguageProps; height?: string }> = [
  {
    id: 'install',
    title: '1. 安装与样式引入',
    paragraphs: [
      '安装 Vue 3 适配包 @belos-street/code-viewer（会自动带上框架无关的 @belos-street/code-viewer-core），并显式引入核心样式与高亮插件样式两份 CSS。',
      '两份 CSS 均在包 exports 中导出：style.css 负责外壳、滚动条与 8 套主题变量，plugin/style.css 负责 token 配色、行号与列高亮样式。'
    ],
    codeRaw: `pnpm add @belos-street/code-viewer`,
    height: '58px'
  },
  {
    id: 'css-import',
    title: '2. 30 秒上手',
    paragraphs: [
      'CodeViewer 是受控组件：通过 :code 传入 { id, content, meta? } 数组，配合 :plugins 启用行号与语法高亮。外层容器需给定明确高度（CodeViewer 自身 height: 100%）。'
    ],
    codeLines: toLines(basicUsageCodeSnippet),
    language: 'typescript',
    height: codeHeight(basicUsageCodeSnippet)
  },
  {
    id: 'css-files',
    title: '3. CSS 引入代码（SFC 或入口文件）',
    paragraphs: ['在 main.ts 或组件 <script setup> 顶部一次性引入即可：'],
    codeLines: toLines(`import { createApp } from 'vue'\nimport App from './App.vue'\nimport '@belos-street/code-viewer/style.css'\nimport '@belos-street/code-viewer/plugin/style.css'\n\ncreateApp(App).mount('#app')`),
    language: 'typescript',
    height: '180px'
  },
  {
    id: 'plugin-dev',
    title: '4. 自定义插件：纯数据契约（v1.0 新契约）',
    paragraphs: [
      '插件只需实现 name、install、uninstall、processedLines 四个成员。context.visibleLines 是本次未命中缓存的可见行纯数组（不要再写 .value），context.codeLines 为全量行只读快照。',
      'processedLines 返回以行 id 为键的 ProcessedItem[]：container 可选 view-line-content（合并行外层 style）、line-number（写行号文本）或 line-content（写 content: string | Token[] 与 columnHighlights）。只给 columnHighlights 时不传 content，就不会覆盖语法高亮 Token。'
    ],
    codeLines: toLines(customPluginSourceSnippet),
    language: 'typescript',
    height: codeHeight(customPluginSourceSnippet)
  },
  {
    id: 'expose',
    title: '5. 实例方法与动态装卸',
    paragraphs: [
      '通过模板 ref 获取组件实例后可调用 scrollToLine、search、updateLinesMeta、refresh，并直接访问 pluginManager 动态注册 / 卸载插件（外部调用也会自动重算视图）。'
    ],
    codeLines: toLines(`const viewerRef = ref<InstanceType<typeof CodeViewer> | null>(null)\n\n// 跳转到第 100 行（含可变盒子高度，越界自动钳制）\nviewerRef.value?.scrollToLine(100)\n\n// 搜索并按 id 更新 meta（浅合并；传空数组清除列高亮）\nconst results = viewerRef.value?.search({ keyword: 'TODO', wholeWord: true }) ?? []\nviewerRef.value?.updateLinesMeta([{ id: 'l1', meta: { columnHighlights: [] } }])\n\n// 强制清缓存重算当前可见行\nawait viewerRef.value?.refresh()`),
    language: 'typescript',
    height: '230px'
  }
]

const themes = [
  { value: 'vscode', label: 'VS Code', mode: '浅色' },
  { value: 'dracula', label: 'Dracula', mode: '浅色' },
  { value: 'eva', label: 'Eva', mode: '浅色' },
  { value: 'github', label: 'GitHub', mode: '浅色' },
  { value: 'vscode-dark', label: 'VS Code Dark', mode: '暗色' },
  { value: 'dracula-dark', label: 'Dracula Dark', mode: '暗色' },
  { value: 'eva-dark', label: 'Eva Dark', mode: '暗色' },
  { value: 'github-dark', label: 'GitHub Dark', mode: '暗色' }
]

const migrationPoints = [
  '导入路径：lib/core、lib/plugin → @belos-street/code-viewer 与 @belos-street/code-viewer/plugin。',
  '样式引入：不再由 JS 自动注入 CSS，需显式 import 两份 CSS（style.css 与 plugin/style.css）。',
  'PluginContext：codeLines / visibleLines 改为纯数组 readonly CodeLine[]（移除 Ref/ComputedRef 与 .value）。',
  '插件返回：ProcessedItem.content 改为 string | Token[]（Token 为 { text, className? }），不再返回 VNode；自定义盒子通过 meta.boxContent 交给框架适配层渲染。',
  '可变行高：新增 meta.boxHeight（盒子像素高度，优先于 boxHeightMultiplier），定位前缀和 O(1) 读取。',
  'CodeLine 移除 vNode 字段；Engine 与 LineProcessor 沉到 Core，Vue 组件只订阅版本号做薄渲染。',
  'EventBus 收敛为 5 个事件：SCROLL、THEME_CHANGED、LANGUAGE_CHANGED、PLUGIN_INSTALLED、PLUGIN_UNINSTALLED（其余未实现枚举已删除）。',
  '定义 exposed 补齐：pluginManager、scrollToLine、search、updateLinesMeta、refresh（可直接访问 pluginManager）。'
]
</script>

<template>
  <div class="docs-layout">
    <aside class="docs-toc cv-card" aria-label="文档目录">
      <strong class="toc-heading">目录</strong>
      <a v-for="item in sections" :key="item.id" :href="`#${item.id}`" class="toc-link" @click.prevent="scrollToDoc(item.id)">
        {{ item.title }}
      </a>
      <a href="#themes" class="toc-link" @click.prevent="scrollToDoc('themes')">6. 内置主题（8 套）</a>
      <a href="#migration" class="toc-link" @click.prevent="scrollToDoc('migration')">7. v0.1 → v1.0 迁移说明</a>
    </aside>

    <div class="docs-content">
      <section v-for="section in sections" :key="section.id" :id="section.id" class="doc-section cv-card">
        <h2 class="doc-heading">{{ section.title }}</h2>
        <p v-for="(paragraph, index) in section.paragraphs" :key="index" class="doc-p">{{ paragraph }}</p>
        <div v-if="section.codeLines || section.codeRaw" class="cv-code-frame doc-code-frame" :style="{ height: section.height }">
          <CodeViewer
            :code="section.codeLines ?? toLines(section.codeRaw ?? '')"
            :language="section.language"
            :theme="CodeViewerTheme.VSCodeDark"
            :plugins="docPlugins"
          />
        </div>
      </section>

      <section id="themes" class="doc-section cv-card">
        <h2 class="doc-heading">6. 内置主题（8 套）</h2>
        <p class="doc-p">
          通过 <code>:theme="CodeViewerTheme.GithubDark"</code> 切换。外壳变量已收口到 Core style.css，即使不安装 SyntaxHighlightPlugin，切换 8 套主题外壳背景、边框与文字色仍然正确。
        </p>
        <div class="theme-grid">
          <div v-for="item in themes" :key="item.value" class="theme-chip" :data-theme-value="item.value">
            <code>{{ item.value }}</code>
            <span>{{ item.label }} · {{ item.mode }}</span>
          </div>
        </div>
      </section>

      <section id="migration" class="doc-section cv-card">
        <h2 class="doc-heading">7. v0.1.0 → v1.0 迁移说明</h2>
        <ul class="migration-list">
          <li v-for="point in migrationPoints" :key="point">{{ point }}</li>
        </ul>
      </section>
    </div>
  </div>
</template>

<style scoped>
.docs-layout {
  display: grid;
  grid-template-columns: 220px minmax(0, 1fr);
  gap: 20px;
  align-items: start;
}

.docs-toc {
  position: sticky;
  top: 76px;
  display: flex;
  flex-direction: column;
  gap: 4px;
  padding: 14px;
}

.toc-heading {
  font-size: 13px;
  margin-bottom: 6px;
}

.toc-link {
  font-size: 12px;
  padding: 5px 8px;
  border-radius: var(--cv-radius-sm);
  color: var(--cv-text-secondary);
}

.toc-link:hover {
  background: var(--cv-surface-muted);
  color: var(--cv-brand);
  text-decoration: none;
}

.docs-content {
  display: flex;
  flex-direction: column;
  gap: 18px;
  min-width: 0;
}

.doc-section {
  padding: 20px;
  scroll-margin-top: 76px;
}

.doc-heading {
  font-size: 17px;
  font-weight: 700;
  margin-bottom: 10px;
}

.doc-p {
  font-size: 13px;
  color: var(--cv-text-secondary);
  margin-bottom: 8px;
}

.doc-p code {
  font-family: var(--cv-font-mono);
  font-size: 12px;
  background: var(--cv-surface-muted);
  padding: 1px 5px;
  border-radius: 4px;
  color: var(--cv-text);
}

.doc-code-frame {
  margin-top: 10px;
}

.theme-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(200px, 1fr));
  gap: 10px;
  margin-top: 12px;
}

.theme-chip {
  display: flex;
  flex-direction: column;
  gap: 4px;
  padding: 10px 12px;
  border: 1px solid var(--cv-border);
  border-radius: var(--cv-radius-sm);
  background: var(--cv-surface-muted);
}

.theme-chip code {
  font-family: var(--cv-font-mono);
  font-weight: 600;
  font-size: 12px;
  color: var(--cv-brand);
}

.theme-chip span {
  font-size: 12px;
  color: var(--cv-text-secondary);
}

.migration-list {
  margin: 0;
  padding-left: 20px;
  display: flex;
  flex-direction: column;
  gap: 8px;
  font-size: 13px;
  color: var(--cv-text-secondary);
}

@media (max-width: 900px) {
  .docs-layout {
    grid-template-columns: minmax(0, 1fr);
  }
  .docs-toc {
    position: static;
    flex-direction: row;
    flex-wrap: wrap;
    align-items: center;
  }
  .toc-heading {
    margin-bottom: 0;
    margin-right: 4px;
  }
}
</style>
