import { CodeViewerTheme, type LanguageProps, type Plugin } from '@belos-street/code-viewer-core'
import {
  ColumnHighlightPlugin,
  LineBgColorPlugin,
  LineNumberPlugin,
  SyntaxHighlightPlugin
} from '@belos-street/code-viewer/plugin'
import { getPresetById } from './presets'
import { basicsScenario } from './items/basics'
import { searchScenario } from './items/search'
import { defectsScenario } from './items/defects'
import { largeFileScenario } from './items/large-file'
import { customPluginScenario } from './items/custom-plugin'
import type { BuiltInPluginName, CodeViewerScenario, HighlightEngine, SiteUrlState, SiteView } from './types'

export { presets, getPresetById, getPresetByLanguage } from './presets'
export { basicsScenario, searchScenario, defectsScenario, largeFileScenario, customPluginScenario }

export const scenarios: CodeViewerScenario[] = [
  basicsScenario,
  searchScenario,
  defectsScenario,
  largeFileScenario,
  customPluginScenario
]

export const scenarioTags: string[] = Array.from(new Set(scenarios.flatMap((item) => item.tags)))

export function getScenarioById(id: string | undefined): CodeViewerScenario | undefined {
  return scenarios.find((item) => item.id === id)
}

export const LOCAL_LANGUAGES: LanguageProps[] = ['javascript', 'typescript', 'python', 'java', 'go', 'c', 'cpp']

export const WASM_ONLY_LANGUAGES: LanguageProps[] = [
  'bash',
  'csharp',
  'css',
  'html',
  'json',
  'markdown',
  'php',
  'rust',
  'sql',
  'yaml'
]

export const LANGUAGES: LanguageProps[] = [...LOCAL_LANGUAGES, ...WASM_ONLY_LANGUAGES]

export const THEMES: Array<{ value: CodeViewerTheme; label: string; dark: boolean }> = [
  { value: CodeViewerTheme.VSCode, label: 'VS Code', dark: false },
  { value: CodeViewerTheme.Dracula, label: 'Dracula', dark: false },
  { value: CodeViewerTheme.Eva, label: 'Eva', dark: false },
  { value: CodeViewerTheme.Github, label: 'GitHub', dark: false },
  { value: CodeViewerTheme.VSCodeDark, label: 'VS Code Dark', dark: true },
  { value: CodeViewerTheme.DraculaDark, label: 'Dracula Dark', dark: true },
  { value: CodeViewerTheme.EvaDark, label: 'Eva Dark', dark: true },
  { value: CodeViewerTheme.GithubDark, label: 'GitHub Dark', dark: true }
]

export const BUILT_IN_PLUGIN_OPTIONS: Array<{ name: BuiltInPluginName; label: string }> = [
  { name: 'line-number', label: '行号' },
  { name: 'syntax-highlight', label: '语法高亮' },
  { name: 'column-highlight', label: '列高亮' },
  { name: 'line-bg-color', label: '行背景色' }
]

const BUILT_IN_PLUGIN_MAP: Record<BuiltInPluginName, Plugin> = {
  'line-number': LineNumberPlugin,
  'syntax-highlight': SyntaxHighlightPlugin,
  'column-highlight': ColumnHighlightPlugin,
  'line-bg-color': LineBgColorPlugin
}

export function resolveBuiltInPlugins(
  names: readonly BuiltInPluginName[],
  syntaxHighlightPlugin: Plugin = SyntaxHighlightPlugin
): Plugin[] {
  const uniqueNames = Array.from(new Set(names))
  return uniqueNames
    .filter((name) => Object.prototype.hasOwnProperty.call(BUILT_IN_PLUGIN_MAP, name))
    .map((name) => (name === 'syntax-highlight' ? syntaxHighlightPlugin : BUILT_IN_PLUGIN_MAP[name]))
}

export const SITE_VIEWS: SiteView[] = ['playground', 'examples', 'docs', 'api']

export const DEFAULT_SITE_URL_STATE: SiteUrlState = {
  view: 'playground',
  preset: 'js-buggy-auth',
  lang: 'javascript',
  theme: CodeViewerTheme.VSCode,
  size: 'medium',
  plugins: ['line-number', 'syntax-highlight', 'column-highlight', 'line-bg-color'],
  engine: 'wasm'
}

const THEME_DARK_COUNTERPART: Record<CodeViewerTheme, CodeViewerTheme> = {
  [CodeViewerTheme.VSCode]: CodeViewerTheme.VSCodeDark,
  [CodeViewerTheme.Dracula]: CodeViewerTheme.DraculaDark,
  [CodeViewerTheme.Eva]: CodeViewerTheme.EvaDark,
  [CodeViewerTheme.Github]: CodeViewerTheme.GithubDark,
  [CodeViewerTheme.VSCodeDark]: CodeViewerTheme.VSCodeDark,
  [CodeViewerTheme.DraculaDark]: CodeViewerTheme.DraculaDark,
  [CodeViewerTheme.EvaDark]: CodeViewerTheme.EvaDark,
  [CodeViewerTheme.GithubDark]: CodeViewerTheme.GithubDark
}

const THEME_LIGHT_COUNTERPART: Record<CodeViewerTheme, CodeViewerTheme> = {
  [CodeViewerTheme.VSCode]: CodeViewerTheme.VSCode,
  [CodeViewerTheme.Dracula]: CodeViewerTheme.Dracula,
  [CodeViewerTheme.Eva]: CodeViewerTheme.Eva,
  [CodeViewerTheme.Github]: CodeViewerTheme.Github,
  [CodeViewerTheme.VSCodeDark]: CodeViewerTheme.VSCode,
  [CodeViewerTheme.DraculaDark]: CodeViewerTheme.Dracula,
  [CodeViewerTheme.EvaDark]: CodeViewerTheme.Eva,
  [CodeViewerTheme.GithubDark]: CodeViewerTheme.Github
}

export function mapThemeForDarkMode(theme: CodeViewerTheme, dark: boolean): CodeViewerTheme {
  return dark ? THEME_DARK_COUNTERPART[theme] : THEME_LIGHT_COUNTERPART[theme]
}

export function parseSiteQuery(search: string): SiteUrlState {
  const params = new URLSearchParams(search.startsWith('?') ? search.slice(1) : search)

  const rawView = params.get('view') as SiteView | null
  const view: SiteView = rawView && SITE_VIEWS.includes(rawView) ? rawView : DEFAULT_SITE_URL_STATE.view

  const rawPreset = params.get('preset')
  const presetObj = rawPreset ? getPresetById(rawPreset) : undefined
  const preset = presetObj ? presetObj.id : DEFAULT_SITE_URL_STATE.preset

  const rawLang = params.get('lang') as LanguageProps | null
  const lang: LanguageProps =
    rawLang && LANGUAGES.includes(rawLang)
      ? rawLang
      : presetObj && !rawLang
        ? presetObj.language
        : DEFAULT_SITE_URL_STATE.lang

  const themeValues = Object.values(CodeViewerTheme)
  const rawTheme = params.get('theme') as CodeViewerTheme | null
  const theme = rawTheme && themeValues.includes(rawTheme) ? rawTheme : DEFAULT_SITE_URL_STATE.theme

  const rawSize = params.get('size')
  const size = rawSize === 'small' || rawSize === 'medium' || rawSize === 'large' ? rawSize : DEFAULT_SITE_URL_STATE.size

  const rawEngine = params.get('engine')
  const engine: HighlightEngine =
    rawEngine === 'local' || rawEngine === 'wasm' ? rawEngine : DEFAULT_SITE_URL_STATE.engine

  const validPluginNames = BUILT_IN_PLUGIN_OPTIONS.map((item) => item.name)
  let plugins: BuiltInPluginName[] = [...DEFAULT_SITE_URL_STATE.plugins]
  if (params.has('plugins')) {
    const tokens = (params.get('plugins') ?? '').split(',').filter(Boolean) as BuiltInPluginName[]
    plugins = Array.from(new Set(tokens.filter((name) => validPluginNames.includes(name))))
  }

  return { view, preset, lang, theme, size, plugins, engine }
}

export function serializeSiteQuery(state: SiteUrlState): string {
  const params = new URLSearchParams()
  params.set('view', state.view)
  params.set('preset', state.preset)
  params.set('lang', state.lang)
  params.set('theme', state.theme)
  params.set('size', state.size)
  params.set('plugins', state.plugins.join(','))
  params.set('engine', state.engine)
  return `?${params.toString()}`
}
