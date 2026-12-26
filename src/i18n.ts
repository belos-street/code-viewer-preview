import { inject, provide, ref, type InjectionKey, type Ref } from 'vue'

export type SiteLocale = 'zh' | 'en'

const zhMessages = {
  navPlayground: 'Playground',
  navExamples: '示例',
  navDocs: '文档',
  navApi: 'API',
  brandTagline: '框架无关 Core · Vue 3 组件',
  heroBadge: '纯数据引擎 + 薄适配层',
  heroTitle: '可实时编辑、跨框架复用的代码查看器',
  heroSubtitle: '虚拟滚动、插件系统、语法高亮、列高亮与可变像素高盒子。左边改代码，右边立即看效果。',
  installLabel: '安装',
  copy: '复制',
  copied: '已复制',
  reset: '重置',
  share: '分享链接',
  shareCopied: '链接已复制',
  templateLabel: '场景模板',
  presetLabel: '代码预设',
  langLabel: '语言',
  themeLabel: '主题',
  sizeLabel: '尺寸',
  pluginsLabel: '插件',
  defectsLabel: '缺陷标注',
  searchPlaceholder: '搜索代码关键字…',
  searchAriaLabel: '代码搜索',
  searchKeywordAria: '搜索关键字',
  searchSubmit: '搜索',
  searchSubmitTitle: '立即搜索 (Enter)',
  searchRegexLabel: '正则',
  searchCaseSensitiveLabel: '大小写',
  searchWholeWordLabel: '全词',
  searchMaxLabel: '上限',
  searchMaxAriaLabel: '最大结果数量',
  searchPrevAria: '上一个匹配',
  searchNextAria: '下一个匹配',
  lineCountLabel: '代码行数',
  domLinesLabel: 'DOM 渲染行',
  loadTimeLabel: '生成/载入耗时',
  stressLabel: '快速压测',
  editorLabel: '代码编辑器',
  uploadLabel: '上传文件',
  previewLabel: '实时预览',
  stressModeTip: '压测模式已载入大文件到编辑器与预览区，可继续编辑或点击重置恢复预设',
  siteDark: '深色',
  siteLight: '浅色',
  prev: '上一个',
  next: '下一个',
  clear: '清除',
  viewUsage: '查看接入代码',
  hideUsage: '收起接入代码',
  copyCode: '复制代码',
  footerText: 'Core 零框架依赖 · Vue 3 / React 适配层共享同一引擎',
  tagFilterAll: '全部',
  engineLabel: '高亮引擎',
  engineLocal: '本地 JS',
  engineWasm: 'coder-mate WASM',
  engineLocalActive: '本地 JS 生效',
  engineLoading: 'coder-mate WASM 初始化中…',
  engineActive: 'coder-mate WASM 生效',
  engineFallback: '已降级本地 JS',
  engineInitLabel: 'WASM 初始化',
  engineWasmTimeLabel: 'WASM 分词',
  engineJsTimeLabel: '本地 JS 分词',
  engineLangHint:
    'Playground 默认使用 coder-mate WASM，语言下拉与预设已列出全部 17 种语言（7 种本地 JS 内置 + 10 种 WASM 扩展）；本地 JS 仅内置 javascript / typescript / python / java / go / c / cpp，选其他语言时会提示并回退 generic。WASM 缺失或加载失败时自动降级本地 JS。',
  engineLocalUnsupported:
    '当前语言 {lang} 不在本地 JS 内置分词器中（已回退 generic）；切换到 coder-mate WASM 可使用完整高亮。'
}

export type I18nKey = keyof typeof zhMessages

const enMessages: Record<I18nKey, string> = {
  navPlayground: 'Playground',
  navExamples: 'Examples',
  navDocs: 'Docs',
  navApi: 'API',
  brandTagline: 'Framework-agnostic core · Vue 3 adapter',
  heroBadge: 'Pure-data engine + thin adapter',
  heroTitle: 'Live-editable, cross-framework code viewer',
  heroSubtitle: 'Virtual scrolling, plugin system, syntax highlighting, column highlights and pixel-height boxes. Edit on the left, inspect on the right.',
  installLabel: 'Install',
  copy: 'Copy',
  copied: 'Copied',
  reset: 'Reset',
  share: 'Share URL',
  shareCopied: 'Link copied',
  templateLabel: 'Scenario template',
  presetLabel: 'Preset',
  langLabel: 'Language',
  themeLabel: 'Theme',
  sizeLabel: 'Size',
  pluginsLabel: 'Plugins',
  defectsLabel: 'Defects',
  searchPlaceholder: 'Search code keyword…',
  searchAriaLabel: 'Code search',
  searchKeywordAria: 'Search keyword',
  searchSubmit: 'Search',
  searchSubmitTitle: 'Search now (Enter)',
  searchRegexLabel: 'Regex',
  searchCaseSensitiveLabel: 'Case',
  searchWholeWordLabel: 'Whole word',
  searchMaxLabel: 'Limit',
  searchMaxAriaLabel: 'Maximum result count',
  searchPrevAria: 'Previous match',
  searchNextAria: 'Next match',
  lineCountLabel: 'Lines',
  domLinesLabel: 'DOM rows',
  loadTimeLabel: 'Load time',
  stressLabel: 'Stress test',
  editorLabel: 'Code editor',
  uploadLabel: 'Upload file',
  previewLabel: 'Live preview',
  stressModeTip: 'Large file loaded into editor and preview. You can still edit or click Reset to restore the preset.',
  siteDark: 'Dark',
  siteLight: 'Light',
  prev: 'Prev',
  next: 'Next',
  clear: 'Clear',
  viewUsage: 'Show usage snippet',
  hideUsage: 'Hide usage snippet',
  copyCode: 'Copy code',
  footerText: 'Zero-dependency Core · Vue 3 & React share one engine',
  tagFilterAll: 'All',
  engineLabel: 'Highlight engine',
  engineLocal: 'Local JS',
  engineWasm: 'coder-mate WASM',
  engineLocalActive: 'Local JS active',
  engineLoading: 'Initializing coder-mate WASM…',
  engineActive: 'coder-mate WASM active',
  engineFallback: 'Fallback to local JS',
  engineInitLabel: 'WASM init',
  engineWasmTimeLabel: 'WASM tokenize',
  engineJsTimeLabel: 'Local JS tokenize',
  engineLangHint:
    'The Playground uses coder-mate WASM by default and lists all 17 languages in its language select and presets (7 built into local JS + 10 WASM-only extensions). Local JS only ships javascript / typescript / python / java / go / c / cpp; other languages show a hint and fall back to generic. It falls back to local JS when WASM is missing or fails to load.',
  engineLocalUnsupported:
    'Language {lang} is not built into local JS (falls back to generic); switch to coder-mate WASM for full highlighting.'
}

export interface SiteI18n {
  locale: Ref<SiteLocale>
  t: (key: I18nKey) => string
}

const I18N_KEY: InjectionKey<SiteI18n> = Symbol('site-i18n')

export function createSiteI18n(initialLocale: SiteLocale = 'zh'): SiteI18n {
  const locale = ref<SiteLocale>(initialLocale)
  return {
    locale,
    t: (key) => (locale.value === 'en' ? enMessages[key] : zhMessages[key])
  }
}

export function provideSiteI18n(i18n: SiteI18n): void {
  provide(I18N_KEY, i18n)
}

export function useSiteI18n(): SiteI18n {
  return inject(I18N_KEY, createSiteI18n('zh'))
}
