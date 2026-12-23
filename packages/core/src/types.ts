import type { Emitter } from 'mitt'
import type { EventPayloads } from './event-bus'

export type BuiltInLanguage = 'javascript' | 'typescript' | 'python' | 'java' | 'go' | 'c' | 'cpp'

/**
 * 语言标识：内置 7 种语言提供自动补全，同时允许自定义注册语言或 WASM 语言 ID
 */
export type LanguageProps = BuiltInLanguage | (string & {})

/**
 * 主题标识：内置 18 套枚举（8 套通用 + 10 套 coder-mate 配套主题），同时允许自定义字符串 data-theme
 */
export type CodeViewerThemeValue = CodeViewerTheme | (string & {})

/**
 * 代码查看器主题枚举
 */
export enum CodeViewerTheme {
  VSCode = 'vscode',
  Dracula = 'dracula',
  Eva = 'eva',
  Github = 'github',
  VSCodeDark = 'vscode-dark',
  DraculaDark = 'dracula-dark',
  EvaDark = 'eva-dark',
  GithubDark = 'github-dark',
  /** 以下 10 套与 coder-mate-core 主题调色板对齐（data-theme 以 cm- 前缀避免与通用主题冲突） */
  CoderMateDarkPlus = 'cm-dark-plus',
  CoderMateGithubLight = 'cm-github-light',
  CoderMateDracula = 'cm-dracula',
  CoderMateOneDarkPro = 'cm-one-dark-pro',
  CoderMateNord = 'cm-nord',
  CoderMateMonokai = 'cm-monokai',
  CoderMateMaterialOcean = 'cm-material-ocean',
  CoderMateTokyoNight = 'cm-tokyo-night',
  CoderMateSolarizedDark = 'cm-solarized-dark',
  CoderMateSolarizedLight = 'cm-solarized-light'
}

export type CodeItemSize = 'small' | 'medium' | 'large'

export const CODE_SIZE_MAP: Record<CodeItemSize, { height: number; fontSize: number }> = {
  small: { height: 18, fontSize: 12 },
  medium: { height: 21, fontSize: 14 },
  large: { height: 24, fontSize: 16 }
}

/**
 * 语法分词 token（框架无关纯数据）
 */
export type Token = {
  text: string
  className?: string
  /** 可选内联样式，由框架适配层透传到 span 的 style */
  style?: CSSProperties
  /** 可选业务数据属性，由框架适配层映射为 data-<key> DOM 属性 */
  data?: Record<string, string>
}

export type CSSProperties = Record<string, string | number | undefined>

/**
 * 插件元数据接口
 */
export interface PluginMeta {
  columnHighlights?: ColumnHighlight[]
  bgColor?: string
  debugColumnHighlight?: boolean
  /** 行盒子内容节点（Vue 传 VNode、React 传 ReactNode），存在时优先于插槽 / renderBox 渲染 */
  boxContent?: unknown
  /** 声明式行盒子纯数据载荷（透传给 Vue #line-box 插槽或 React renderBox，无需用 h() 构造节点） */
  boxData?: unknown
  /** 盒子自身像素高度（有限非负数优先）；传 'auto' 或存在 boxData 而未指定数字时由适配层自动测量 */
  boxHeight?: number | 'auto'
  /** 自动高度模式下尚未实测时的估算盒子像素高度，默认 defaultHeight × 3 */
  boxEstimatedHeight?: number
  boxHeightMultiplier?: number
  disableSyntaxHighlight?: boolean
  hideLineNumber?: boolean
  [key: string]: any
}

/**
 * 用户传参的代码行数据结构
 */
export type RawCodeLine = {
  id: string
  content: string
  meta?: Partial<PluginMeta>
}

/**
 * 单行代码数据结构（不含框架渲染节点）
 */
export type CodeLine = RawCodeLine & {
  index: number
}

/**
 * 单行合并后的纯数据视图模型，由各框架适配层渲染成 VNode / JSX
 */
export type LineViewModel = {
  id: string
  index: number
  content: string | Token[]
  lineNumber?: string
  style?: CSSProperties
  columnHighlights?: ColumnHighlight[]
}

/** 声明式行盒子渲染上下文：Vue #line-box 插槽 props 与 React renderBox 入参同构 */
export type LineBoxRenderProps = {
  line: CodeLine
  meta: Partial<PluginMeta>
  viewModel?: LineViewModel
}

export type PluginContext = {
  codeLines: readonly CodeLine[]
  visibleLines: readonly CodeLine[]
  language?: LanguageProps
  theme: CodeViewerThemeValue
  size: CodeItemSize
  eventBus: Emitter<EventPayloads>
} & Record<string, any>

export type MaybeGetter<T> = T | (() => T)

export type PluginManagerOptions = {
  codeLines: MaybeGetter<readonly CodeLine[]>
  visibleLines?: MaybeGetter<readonly CodeLine[]>
  language?: MaybeGetter<LanguageProps | undefined>
  theme?: MaybeGetter<CodeViewerThemeValue>
  size?: MaybeGetter<CodeItemSize>
  eventBus: Emitter<EventPayloads>
}

/**
 * 点击代码文本区域时触发的事件负载（框架无关纯数据）
 */
export interface CodeClickPayload {
  lineId: string
  lineNumber: number
  column: number
  content: string
  matchedRange?: {
    startColumn: number
    endColumn: number
  }
  position: {
    x: number
    y: number
  }
  meta?: Partial<PluginMeta>
}

export type ColumnHighlight = {
  startColumn: number
  endColumn: number
  style: CSSProperties
}

export type ProcessedItem = {
  container: 'view-line-content' | 'line-number' | 'line-content'
  style?: CSSProperties
  content?: string | Token[]
  columnHighlights?: ColumnHighlight[]
  pluginName: Plugin['name']
}

export type ProcessedResult = Record<RawCodeLine['id'], ProcessedItem[]>

export type Plugin = {
  name: string
  install: (context: PluginContext) => Promise<void> | void
  uninstall: (context: PluginContext) => Promise<void> | void
  processedLines: (context: PluginContext) => Promise<ProcessedResult> | ProcessedResult
} & Record<string, any>
