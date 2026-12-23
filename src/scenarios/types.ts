import type {
  CodeItemSize,
  CodeViewerTheme,
  LanguageProps,
  Plugin
} from '@belos-street/code-viewer-core'

export type { CodeItemSize, CodeViewerTheme, LanguageProps }

export interface CodePreset {
  id: string
  label: string
  language: LanguageProps
  fileName: string
  source: string
}

export type DefectSeverity = 'error' | 'warning' | 'info' | 'quality'

export interface DefectSpec {
  id: string
  severity: DefectSeverity
  lineMatch?: string | RegExp
  lineNumber?: number
  target: string | RegExp
  occurrence?: number
  title: string
  description: string
  suggestion: string
  boxHeight?: number
}

export interface ResolvedDefect extends DefectSpec {
  lineNumber: number
  startColumn: number
  endColumn: number
  matchedText: string
}

export interface CodeViewerScenario {
  id: string
  title: string
  summary: string
  description: string
  tags: string[]
  presetId?: string
  language?: LanguageProps
  theme?: CodeViewerTheme
  size?: CodeItemSize
  plugins: Plugin[]
  showInPlayground: boolean
  usageSnippet: string
}

export type SiteView = 'playground' | 'examples' | 'docs' | 'api'

export type BuiltInPluginName = 'line-number' | 'syntax-highlight' | 'column-highlight' | 'line-bg-color'

export type HighlightEngine = 'local' | 'wasm'

export interface SiteUrlState {
  view: SiteView
  preset: string
  lang: LanguageProps
  theme: CodeViewerTheme
  size: CodeItemSize
  plugins: BuiltInPluginName[]
  engine: HighlightEngine
}
