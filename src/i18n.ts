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
  tagFilterAll: '全部'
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
  footerText: 'Zero-dependency Core · Vue 3 & future React share one engine',
  tagFilterAll: 'All'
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
