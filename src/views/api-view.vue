<script setup lang="ts">
import { computed, ref } from 'vue'

type TableSection = {
  id: string
  title: string
  hint?: string
  headers: string[]
  rows: string[][]
}

const framework = ref<'vue' | 'react'>('vue')

const sections = computed<TableSection[]>(() => {
  const exposeHint =
    framework.value === 'react'
      ? 'React 包已实现（1.1.0 发布到 npm）：通过 forwardRef + useImperativeHandle 暴露同名 5 项（React 中 useRef.current 访问）'
      : 'Vue 3 通过模板 ref 访问：const viewerRef = ref<InstanceType<typeof CodeViewer> | null>(null)'

  return [
    {
      id: 'props',
      title: 'Props（组件入参）',
      headers: ['名称', '类型', '默认值', '说明'],
      rows: [
        ['code', 'RawCodeLine[]', '[]', '受控代码行数组 { id, content, meta? }，内部 index 按 1-based 重建'],
        ['plugins', 'Plugin[]', '[]', '启用的插件列表，动态增删即时生效，卸载无残留'],
        ['language', 'LanguageProps（本地内置 7 种 | string）', 'undefined（generic）', '当前语言标识；本地 7 种有类型补全，coder-mate WASM 另支持 bash / csharp / css / html / json / markdown / php / rust / sql / yaml，Playground 下拉与预设已列出全部 17 种'],
        ['theme', 'CodeViewerThemeValue（枚举 | string）', 'CodeViewerTheme.VSCode', '写入根元素 data-theme；支持自定义字符串主题；切换不重新分词'],
        ['size', "'small' | 'medium' | 'large'", "'medium'", '字号与默认行高：small 12/18、medium 14/21、large 16/24']
      ]
    },
    {
      id: 'line-box-render',
      title: '行盒子渲染：#line-box 插槽（Vue）/ renderBox prop（React）',
      hint:
        framework.value === 'react'
          ? 'React 包已实现（1.1.0）：<CodeViewer renderBox={(ctx) => <YourCard data={ctx.meta.boxData} />} />（入参同为 LineBoxRenderProps）'
          : 'Vue 声明式模板：<CodeViewer><template #line-box="{ line, meta, viewModel }">…</template></CodeViewer>（无需 h()）',
      headers: ['接口 / 字段', '类型', '说明'],
      rows: [
        ['#line-box 插槽（Vue）', '(props: LineBoxRenderProps) => VNode', '行需要盒子且未提供 meta.boxContent 时渲染，直接写声明式模板'],
        ['renderBox prop（React）', '(props: LineBoxRenderProps) => ReactNode', 'React 声明式 JSX 回调，与 Vue 插槽共享同一入参类型与 Core 测高契约'],
        ['LineBoxRenderProps', '{ line: CodeLine; meta: Partial<PluginMeta>; viewModel?: LineViewModel }', '纯数据入参，不含 DOM / MouseEvent'],
        ['shouldRenderLineBox', '(line, hasBoxRenderer?) => boolean', 'Core 纯函数：判定该行是否渲染 .line-box（Vue / React 共用同一判断规则）'],
        ['isAutoBoxHeight', '(meta?) => boolean', 'Core 纯函数：判定是否自动测量盒子高度'],
        ['engine.setMeasuredBoxHeight', '(lineId: string, height: number) => void', '适配层内部调用：写入实测高度并去重通知，自动更新前缀和与后续行 top']
      ]
    },
    {
      id: 'expose',
      title: 'Expose（实例方法 / 属性）',
      hint: exposeHint,
      headers: ['名称', '签名 / 类型', '说明'],
      rows: [
        ['pluginManager', 'PluginManager', '外部调用 registerPlugin / uninstallPlugin 后视图自动刷新'],
        ['scrollToLine', '(lineNumber: number) => void', '滚动到 1-based 行号，支持可变盒子高度与底部钳制；prefers-reduced-motion 下无平滑滚动'],
        ['search', '(options: SearchOptions) => SearchResult[]', '同步搜索；零宽正则安全退出，maxResults <= 0 返回空数组'],
        ['updateLinesMeta', '(list: Array<{ id, meta }>) => Promise<void>', '按 id 动态定位、meta 浅合并、仅重算目标行'],
        ['refresh', '() => Promise<void>', '强制清全部行缓存并重算当前可见行']
      ]
    },
    {
      id: 'click-event',
      title: '代码点击事件：code-click（Vue）/ onCodeClick（React）',
      hint:
        framework.value === 'react'
          ? 'React 预览 prop：onCodeClick?: (payload: CodeClickPayload) => void'
          : 'Vue 监听：@code-click="onCodeClick"（点击 .line-content 触发；点行号或下方盒子不触发）',
      headers: ['字段（CodeClickPayload）', '类型', '说明'],
      rows: [
        ['lineId', 'string', '行 id'],
        ['lineNumber', 'number', '1-based 行号'],
        ['column', 'number', '0-based 点击位置行内字符列偏移'],
        ['content', 'string', '该行原始文本'],
        ['matchedRange', '{ startColumn, endColumn }?（可选）', '命中当前列高亮区间（含插件合并结果）时返回该区间'],
        ['position', '{ x: number; y: number }', '视口 clientX / clientY，可直接用于 fixed 浮窗定位'],
        ['meta', 'Partial<PluginMeta>?（可选）', '行 meta 原样透传，可携带 findingId 等业务数据']
      ]
    },
    {
      id: 'bus-events',
      title: '事件总线（Core eventBus，插件内 context.eventBus）',
      hint: 'mitt 强类型 Emitter，仅接受以下 5 个 EventName 键；自定义业务通信用插件工厂闭包回调',
      headers: ['EventName', '事件名值', '负载类型', '触发时机'],
      rows: [
        ['SCROLL', "'scroll'", '{ scrollTop, visibleLines }', '预览区滚动（rAF 合并）'],
        ['THEME_CHANGED', "'theme-changed'", 'CodeViewerThemeValue', 'engine.setTheme'],
        ['LANGUAGE_CHANGED', "'language-changed'", 'LanguageProps | undefined', 'engine.setLanguage'],
        ['PLUGIN_INSTALLED', "'plugin-installed'", 'Plugin', '插件 install 成功'],
        ['PLUGIN_UNINSTALLED', "'plugin-uninstalled'", 'Plugin', '插件 uninstall 成功']
      ]
    },
    {
      id: 'plugin-types',
      title: 'Plugin / PluginContext / ProcessedItem / Token（Core 通用）',
      headers: ['类型 / 字段', '类型定义或取值', '说明'],
      rows: [
        ['Plugin', '{ name, install, uninstall, processedLines }', 'processedLines 支持返回 ProcessedResult 或 Promise<ProcessedResult>'],
        ['PluginContext.visibleLines', 'readonly CodeLine[]（纯数组）', '本次未命中行缓存的可见行；全量行为 codeLines'],
        ["container: 'view-line-content'", 'style?: CSSProperties', '浅合并行外层样式（如 backgroundColor）'],
        ["container: 'line-number'", 'content?: string | Token[]', 'content !== undefined 时更新行号文本'],
        ["container: 'line-content'", 'content? / columnHighlights?', 'content !== undefined 才覆盖行内容；只传 columnHighlights 保留语法高亮'],
        ['Token', '{ text, className?, style?, data? }', 'style 透传 span 内联样式；data 映射为 data-<key> DOM 属性（驼峰转 kebab-case）']
      ]
    },
    {
      id: 'highlight-api',
      title: '高亮引擎注入与自定义分词 API',
      headers: ['API / 子路径', '签名 / 导出', '说明'],
      rows: [
        ['createSyntaxHighlightPlugin', '(options?: { tokenize?, cacheKey?, maxCacheSize? }) => Plugin', '注入同步/异步分词函数（接 WASM）；不传则用内置 tokenizeLine；name 为 syntax-highlight'],
        ['createWasmSyntaxHighlightPlugin', '(options?: { wasmUrl?, wasmExecUrl?, loadWasmExec?, fetchImpl?, loader?, fallbackTokenize?, maxCacheSize?, maxChunkCacheSize?, chunkSize?, timeoutMs?, onStatusChange? }) => Plugin', 'coder-mate WASM 专用工厂（Playground 默认引擎）：优先 codeToTokensChunk 分块按需分词（跨块 FSM 状态、块级 LRU 与状态链、远距离跳转乐观渲染后自动校正），旧版引擎退回整文档分词 + 按行切片；失败自动降级本地 JS；name 同为 syntax-highlight'],
        ['loadCoderMateWasm', '(options?: CoderMateWasmLoadOptions) => Promise<CoderMateWasmEngine>', '加载匹配 Go 工具链的 wasm_exec.js 与 .wasm（模块级单例 Promise 缓存），返回 coderMate.codeToTokens / codeToTokensChunk 调用对象'],
        ['mapCoderMateScopeToClassName', '(scope?: string) => string | undefined', '把 coder-mate scope 映射为内置 .token.* 类名（主题 CSS 变量换色，切主题不重新分词）'],
        ['mapCoderMateTokensToLineTokens', '(tokens?, content: string) => Token[]', '剔除行尾换行 token、校验拼接文本与行原文一致后映射纯数据 Token[]，不一致时回退整行纯文本'],
        ['registerTokenizer', '(language: string, factory: TokenizerFactory) => void', '注册/替换语言分词工厂到 tokenizeLine 缓存体系'],
        ['tokenizeLine', '(content: string, language?: LanguageProps) => Token[]', '同步分词（实例复用 + 2000 FIFO 行缓存）'],
        ['@belos-street/code-viewer/plugins', '内置 4 插件 + 高亮工厂', 'Core 对应 /plugins；原 /plugin 子路径保持兼容']
      ]
    },
    {
      id: 'meta',
      title: 'PluginMeta（行 meta 元数据）',
      headers: ['字段', '类型', '说明'],
      rows: [
        ['boxData', 'unknown', '声明式行盒子纯数据载荷（如缺陷数组），存在时默认开启盒子并透传给插槽 / renderBox'],
        ['boxHeight', 'number | \'auto\'', '固定像素高度优先；传 \'auto\' 或有 boxData 未写数字时由框架自动测量真实高度'],
        ['boxEstimatedHeight', 'number', '自动高度首帧估算像素值（默认 defaultHeight × 3），实测后自动替换'],
        ['boxHeightMultiplier', 'number', '额外高度 = 默认行高 × 倍数（向后兼容）'],
        ['boxContent', 'unknown', '直接给行盒子渲染节点（Vue VNode / React ReactNode），存在时优先于插槽 / renderBox'],
        ['columnHighlights', 'ColumnHighlight[]', '{ startColumn, endColumn, style } 列区间'],
        ['bgColor', 'string', '行背景色（需 LineBgColorPlugin）'],
        ['disableSyntaxHighlight', 'boolean', '跳过该行语法高亮'],
        ['hideLineNumber', 'boolean', '隐藏该行行号']
      ]
    },
    {
      id: 'search-options',
      title: 'SearchOptions / SearchResult',
      headers: ['字段', '类型', '默认值', '说明'],
      rows: [
        ['keyword', 'string', '必填', '空白关键字直接返回 []'],
        ['useRegex', 'boolean', 'false', '非法正则不抛异常返回 []'],
        ['caseSensitive', 'boolean', 'false', '是否区分大小写'],
        ['wholeWord', 'boolean', 'false', '非正则模式全词匹配'],
        ['maxResults', 'number', '不限', '<= 0 返回 []'],
        ['SearchResult', '{ line: CodeLine; matches: [number, number][] }', '—', 'matches 为所有非空匹配的 [start, end) 区间']
      ]
    }
  ]
})

const themes = [
  ['CodeViewerTheme.VSCode', "'vscode'"],
  ['CodeViewerTheme.Dracula', "'dracula'"],
  ['CodeViewerTheme.Eva', "'eva'"],
  ['CodeViewerTheme.Github', "'github'"],
  ['CodeViewerTheme.VSCodeDark', "'vscode-dark'"],
  ['CodeViewerTheme.DraculaDark', "'dracula-dark'"],
  ['CodeViewerTheme.EvaDark', "'eva-dark'"],
  ['CodeViewerTheme.GithubDark', "'github-dark'"],
  ['CodeViewerTheme.CoderMateDarkPlus', "'cm-dark-plus'"],
  ['CodeViewerTheme.CoderMateGithubLight', "'cm-github-light'"],
  ['CodeViewerTheme.CoderMateDracula', "'cm-dracula'"],
  ['CodeViewerTheme.CoderMateOneDarkPro', "'cm-one-dark-pro'"],
  ['CodeViewerTheme.CoderMateNord', "'cm-nord'"],
  ['CodeViewerTheme.CoderMateMonokai', "'cm-monokai'"],
  ['CodeViewerTheme.CoderMateMaterialOcean', "'cm-material-ocean'"],
  ['CodeViewerTheme.CoderMateTokyoNight', "'cm-tokyo-night'"],
  ['CodeViewerTheme.CoderMateSolarizedDark', "'cm-solarized-dark'"],
  ['CodeViewerTheme.CoderMateSolarizedLight', "'cm-solarized-light'"]
]
</script>

<template>
  <div class="api-view">
    <section class="api-header cv-card">
      <div>
        <h1 class="api-title">API 参考</h1>
        <p class="api-subtitle">Props、实例方法、点击与总线事件、插件数据契约、分词注入与主题常量。Core 契约在 Vue / React 间共用。</p>
      </div>
      <div class="framework-switch" role="group" aria-label="选择 API 目标框架">
        <button
          type="button"
          class="cv-btn"
          :class="{ 'cv-btn-active': framework === 'vue' }"
          :aria-pressed="framework === 'vue'"
          data-api-framework="vue"
          @click="framework = 'vue'"
        >
          Vue 3
        </button>
        <button
          type="button"
          class="cv-btn"
          :class="{ 'cv-btn-active': framework === 'react' }"
          :aria-pressed="framework === 'react'"
          data-api-framework="react"
          @click="framework = 'react'"
        >
          React（v1.1 本地包）
        </button>
      </div>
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
      <h2 class="api-heading">CodeViewerTheme 枚举（18 套主题：8 套通用 + 10 套 coder-mate 配套主题）</h2>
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

.api-header {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}

.framework-switch {
  display: inline-flex;
  flex-wrap: wrap;
  gap: 6px;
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
}
</style>
