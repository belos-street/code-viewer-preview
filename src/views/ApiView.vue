<script setup lang="ts">
type TableSection = {
  id: string
  title: string
  hint?: string
  headers: string[]
  rows: string[][]
}

const sections: TableSection[] = [
  {
    id: 'props',
    title: 'Props（组件入参）',
    headers: ['名称', '类型', '默认值', '说明'],
    rows: [
      ['code', 'RawCodeLine[]', '[]', '受控代码行数组 { id, content, meta? }，支持直接替换或深度修改'],
      ['plugins', 'Plugin[]', '[]', '启用的插件列表，动态增删即时生效，卸载无残留'],
      ['language', "'javascript' | 'typescript' | 'python' | 'java' | 'go' | 'c' | 'cpp'", 'undefined（generic）', '当前高亮语言，切换后自动失效行缓存重算'],
      ['theme', 'CodeViewerTheme', 'CodeViewerTheme.VSCode', '8 套主题之一，映射到根元素 data-theme，切换不重新分词'],
      ['size', "'small' | 'medium' | 'large'", "'medium'", '字号与默认行高（small 12/18、medium 14/21、large 16/24）']
    ]
  },
  {
    id: 'expose',
    title: 'Expose（模板 ref 实例方法 / 属性）',
    hint: '通过 const viewerRef = ref<InstanceType<typeof CodeViewer> | null>(null) 访问',
    headers: ['名称', '签名 / 类型', '说明'],
    rows: [
      ['pluginManager', 'PluginManager', '插件管理器实例；外部调用 registerPlugin / uninstallPlugin 自动刷新视图'],
      ['scrollToLine', '(lineNumber: number) => void', '滚动到指定 1-based 行号，支持可变盒子高度与底部越界钳制，prefers-reduced-motion 下自动改 instant'],
      ['search', '(options: SearchOptions) => SearchResult[]', '同步搜索当前代码行，支持关键字 / 正则 / 大小写 / 全词 / maxResults'],
      ['updateLinesMeta', '(list: { id: string; meta: Partial<PluginMeta> }[]) => Promise<void>', '按 id 定位更新 meta（浅合并），仅失效目标行缓存并立即更新盒子高度'],
      ['refresh', '() => Promise<void>', '强制清空行处理缓存并重新处理当前可见行']
    ]
  },
  {
    id: 'events',
    title: '事件总线（Core eventBus）',
    hint: '事件通过 eventBus 发布订阅（插件内 context.eventBus；外部可从 pluginManager.options.eventBus 订阅）',
    headers: ['EventName', '事件名值', '负载类型', '触发时机'],
    rows: [
      ['SCROLL', "'scroll'", '{ scrollTop: number; visibleLines: readonly CodeLine[] }', '用户滚动预览区（rAF 合并）时由 Vue 适配层发出'],
      ['THEME_CHANGED', "'theme-changed'", 'CodeViewerTheme', 'engine.setTheme 切换主题'],
      ['LANGUAGE_CHANGED', "'language-changed'", 'LanguageProps | undefined', 'engine.setLanguage 切换语言'],
      ['PLUGIN_INSTALLED', "'plugin-installed'", 'Plugin', '插件 install 成功注册后'],
      ['PLUGIN_UNINSTALLED', "'plugin-uninstalled'", 'Plugin', '插件 uninstall 成功卸载后']
    ]
  },
  {
    id: 'meta',
    title: 'PluginMeta（行 meta 元数据）',
    headers: ['字段', '类型', '说明'],
    rows: [
      ['boxHeight', 'number', '盒子区域自身像素高度（有限非负数生效），优先于 boxHeightMultiplier'],
      ['boxHeightMultiplier', 'number', '盒子额外高度为默认行高的倍数（向后兼容）'],
      ['boxContent', 'unknown', '盒子内容，Core 只透传；Vue 适配层渲染 VNode / 组件'],
      ['columnHighlights', 'ColumnHighlight[]', '列高亮区间 { startColumn, endColumn, style }（0-based 字符列）'],
      ['bgColor', 'string', '行背景色（需挂载 LineBgColorPlugin）'],
      ['hideLineNumber', 'boolean', '为 true 时隐藏该行行号（LineNumberPlugin 跳过）'],
      ['disableSyntaxHighlight', 'boolean', '为 true 时跳过该行语法高亮（SyntaxHighlightPlugin 跳过）'],
      ['debugColumnHighlight', 'boolean', '兼容保留字段']
    ]
  },
  {
    id: 'search-options',
    title: 'SearchOptions / SearchResult',
    headers: ['字段', '类型', '默认值', '说明'],
    rows: [
      ['keyword', 'string', '必填', '搜索关键字；空白字符串直接返回 []'],
      ['useRegex', 'boolean', 'false', '是否按正则表达式搜索；非法正则不抛异常返回 []'],
      ['caseSensitive', 'boolean', 'false', '是否区分大小写'],
      ['wholeWord', 'boolean', 'false', '非正则模式下是否全词匹配（\\b 边界）'],
      ['maxResults', 'number', '不限', '最大命中行数；<= 0 直接返回 []'],
      ['includeLineNumber', 'boolean', 'true', '类型兼容保留字段（暂未改变返回结构）'],
      ['SearchResult', '{ line: CodeLine; matches: [number, number][] }', '—', 'matches 为该行所有非空匹配的 [start, end) 偏移区间']
    ]
  },
  {
    id: 'plugins',
    title: '内置插件与包入口',
    headers: ['导出位置', '插件 name', '作用'],
    rows: [
      ["@belos-street/code-viewer/plugin", 'LineNumberPlugin（line-number）', '按 CodeLine.index 输出 1-based 行号'],
      ["@belos-street/code-viewer/plugin", 'SyntaxHighlightPlugin（syntax-highlight）', '按 language 输出 Token[]（内部实例复用 + 2000 行缓存）'],
      ["@belos-street/code-viewer/plugin", 'ColumnHighlightPlugin（column-highlight）', '读取 meta.columnHighlights 输出列高亮区间'],
      ["@belos-street/code-viewer/plugin", 'LineBgColorPlugin（line-bg-color）', '读取 meta.bgColor 合并 view-line-content 背景样式'],
      ["@belos-street/code-viewer", 'CodeViewer / 全部 Core 类型与纯函数', '组件、createCodeViewerEngine、computeOffsets、searchCodeLines 等'],
      ["@belos-street/code-viewer-core", 'Core 独立入口（不含内置插件，零框架依赖）', 'Headless Engine、PluginManager、前缀和纯函数、搜索、事件总线']
    ]
  }
]

const themes = [
  ['CodeViewerTheme.VSCode', "'vscode'"],
  ['CodeViewerTheme.Dracula', "'dracula'"],
  ['CodeViewerTheme.Eva', "'eva'"],
  ['CodeViewerTheme.Github', "'github'"],
  ['CodeViewerTheme.VSCodeDark', "'vscode-dark'"],
  ['CodeViewerTheme.DraculaDark', "'dracula-dark'"],
  ['CodeViewerTheme.EvaDark', "'eva-dark'"],
  ['CodeViewerTheme.GithubDark', "'github-dark'"]
]
</script>

<template>
  <div class="api-view">
    <section class="api-header cv-card">
      <h1 class="api-title">API 参考</h1>
      <p class="api-subtitle">Props、实例暴露方法、事件总线、PluginMeta、搜索参数与主题常量一览（v1.0 契约）。</p>
    </section>

    <section v-for="section in sections" :id="section.id" :key="section.id" class="api-section cv-card">
      <h2 class="api-heading">{{ section.title }}</h2>
      <p v-if="section.hint" class="api-hint">{{ section.hint }}</p>
      <div class="api-table-scroll">
        <table class="api-table">
          <thead>
            <tr>
              <th v-for="header in section.headers" :key="header" scope="col">{{ header }}</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="(row, rowIndex) in section.rows" :key="rowIndex">
              <td v-for="(cell, cellIndex) in row" :key="cellIndex" :class="{ 'cell-code': cellIndex === 0 }">{{ cell }}</td>
            </tr>
          </tbody>
        </table>
      </div>
    </section>

    <section class="api-section cv-card">
      <h2 class="api-heading">CodeViewerTheme 枚举（8 套）</h2>
      <div class="api-table-scroll">
        <table class="api-table">
          <thead>
            <tr><th scope="col">枚举成员</th><th scope="col">字符串值 / data-theme</th></tr>
          </thead>
          <tbody>
            <tr v-for="row in themes" :key="row[0]">
              <td class="cell-code">{{ row[0] }}</td>
              <td class="cell-code">{{ row[1] }}</td>
            </tr>
          </tbody>
        </table>
      </div>
    </section>
  </div>
</template>

<style scoped>
.api-view {
  display: flex;
  flex-direction: column;
  gap: 18px;
  min-width: 0;
}

.api-header,
.api-section {
  padding: 20px;
  min-width: 0;
}

.api-title {
  font-size: 20px;
  font-weight: 700;
}

.api-subtitle {
  font-size: 13px;
  color: var(--cv-text-secondary);
  margin-top: 4px;
}

.api-heading {
  font-size: 16px;
  font-weight: 700;
  margin-bottom: 8px;
}

.api-hint {
  font-size: 12px;
  color: var(--cv-text-secondary);
  margin-bottom: 10px;
}

.api-table-scroll {
  width: 100%;
  overflow-x: auto;
  border: 1px solid var(--cv-border);
  border-radius: var(--cv-radius-sm);
}

.api-table {
  width: 100%;
  min-width: 560px;
  border-collapse: collapse;
  font-size: 12px;
  text-align: left;
}

.api-table th {
  background: var(--cv-surface-muted);
  color: var(--cv-text);
  font-weight: 600;
  padding: 9px 12px;
  border-bottom: 1px solid var(--cv-border);
  white-space: nowrap;
}

.api-table td {
  padding: 9px 12px;
  border-bottom: 1px solid var(--cv-border);
  color: var(--cv-text-secondary);
  vertical-align: top;
}

.api-table tr:last-child td {
  border-bottom: 0;
}

.cell-code {
  font-family: var(--cv-font-mono);
  color: var(--cv-text) !important;
  white-space: nowrap;
}
</style>
