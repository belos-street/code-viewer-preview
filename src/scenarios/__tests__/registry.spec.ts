import { describe, expect, it } from 'vitest'
import {
  DEFAULT_SITE_URL_STATE,
  getPresetById,
  getPresetByLanguage,
  getScenarioById,
  mapThemeForDarkMode,
  parseSiteQuery,
  presets,
  resolveBuiltInPlugins,
  scenarios,
  serializeSiteQuery,
  THEMES
} from '../registry'
import { LANGUAGES } from '../registry'
import { buildDefectCode, defectSpecs, getLineBoxDefects } from '../items/defects'
import { resolveAnnotations } from '../../fixtures/annotations'
import { splitMatchSegments } from '../items/search'
import { CodeViewerTheme } from '@belos-street/code-viewer-core'
import type { LanguageProps } from '../types'

const EXPECTED_EXT: Record<LanguageProps, string> = {
  javascript: '.js',
  typescript: '.ts',
  python: '.py',
  java: '.java',
  go: '.go',
  c: '.c',
  cpp: '.cpp',
  bash: '.sh',
  csharp: '.cs',
  css: '.css',
  html: '.html',
  json: '.json',
  markdown: '.md',
  php: '.php',
  rust: '.rs',
  sql: '.sql',
  yaml: '.yaml'
}

describe('场景注册表与 presets / URL query', () => {
  it('17 种语言的 queue / 主题预设齐全、语言与扩展名正确、source 非空且无占位注释、行数 25～45', () => {
    expect(LANGUAGES).toHaveLength(17)
    for (const language of LANGUAGES) {
      const preset = presets.find((item) => item.language === language && item.fileName !== 'buggy-auth.js')
      expect(preset, `missing preset for ${language}`).toBeTruthy()
      expect(preset!.fileName.endsWith(EXPECTED_EXT[language as keyof typeof EXPECTED_EXT])).toBe(true)
      expect(preset!.source.length).toBeGreaterThan(100)
      expect(preset!.source).not.toContain('更多行')
      expect(preset!.source.endsWith('\n')).toBe(false)
      const lineCount = preset!.source.split('\n').length
      const inRange = lineCount >= 25 && lineCount <= 45
      expect(inRange, `${language} line count ${lineCount}`).toBe(true)
    }
  })

  it('buggy-auth.js 预设存在且为 40～60 行，预置 defectSpecs 全部命中目标列区间', () => {
    const buggy = presets.find((item) => item.fileName === 'buggy-auth.js')
    expect(buggy).toBeTruthy()
    expect(buggy!.language).toBe('javascript')
    const lineCount = buggy!.source.split('\n').length
    expect(lineCount).toBeGreaterThanOrEqual(40)
    expect(lineCount).toBeLessThanOrEqual(60)

    // 直接调用纯定位函数校验所有预置 spec 在当前素材全部命中
    const result = resolveAnnotations(buggy!.source, defectSpecs)
    expect(result.unresolved).toEqual([])
    expect(result.resolved).toHaveLength(defectSpecs.length)
  })

  it('buildDefectCode 默认只产出声明式纯数据 boxData 与 auto 高度（无 boxContent 节点）', () => {
    const source = "const TOKEN = 'admin123'\nconsole.log(TOKEN)"
    const bundle = buildDefectCode(source, {
      specs: [{
        id: 'token-1',
        severity: 'error',
        lineMatch: 'TOKEN =',
        target: "'admin123'",
        title: '硬编码管理员令牌',
        description: '密钥写死',
        suggestion: '改环境变量'
      }]
    })
    const l1 = bundle.rawLines[0]
    expect(l1.meta?.boxContent).toBeUndefined()
    expect(l1.meta?.boxHeight).toBe('auto')
    expect(Array.isArray(l1.meta?.boxData)).toBe(true)
    expect(getLineBoxDefects(l1.meta)).toHaveLength(1)
    expect(getLineBoxDefects(l1.meta)[0].title).toBe('硬编码管理员令牌')
    expect(getLineBoxDefects(bundle.rawLines[1].meta)).toEqual([])
    expect(bundle.rawLines[1].meta?.boxData).toBeUndefined()
  })

  it('scenarios 包含 5 个主题场景，getScenarioById / getPresetById 命中与未命中行为明确', () => {
    expect(scenarios.map((item) => item.id)).toEqual(['basics', 'search', 'defects', 'large-file', 'custom-plugin'])
    expect(getScenarioById('defects')?.title).toBeTruthy()
    expect(getScenarioById('not-exist')).toBeUndefined()
    expect(getScenarioById(undefined)).toBeUndefined()
    expect(getPresetById('js-queue')?.language).toBe('javascript')
    expect(getPresetById('missing')).toBeUndefined()
    expect(getPresetByLanguage('javascript')?.id).toBe('js-queue')
    expect(getPresetByLanguage('rust')?.fileName).toBe('queue.rs')
    expect(getPresetByLanguage('unknown')).toBeUndefined()
  })

  it('URL query 解析对合法参数正确恢复，往返序列化保持一致', () => {
    const state = {
      view: 'examples' as const,
      preset: 'py-queue',
      lang: 'python' as const,
      theme: CodeViewerTheme.DraculaDark,
      size: 'large' as const,
      plugins: ['line-number', 'column-highlight'] as Array<'line-number' | 'column-highlight'>,
      engine: 'local' as const
    }
    const parsed = parseSiteQuery(serializeSiteQuery(state))
    expect(parsed).toEqual(state)

    const emptyPlugins = parseSiteQuery('?plugins=&view=playground')
    expect(emptyPlugins.plugins).toEqual([])
    expect(emptyPlugins.engine).toBe('wasm')
    expect(parseSiteQuery('?engine=local').engine).toBe('local')
    expect(parseSiteQuery('?engine=wasm').engine).toBe('wasm')
    expect(parseSiteQuery('?lang=rust&engine=local').lang).toBe('rust')
  })

  it('未知语言 / 主题 / 尺寸 / 视图 / 插件 / 预设 / 引擎参数安全回退或过滤', () => {
    const parsed = parseSiteQuery(
      '?view=hacked&preset=missing-preset&lang=klingon&theme=neon&size=huge&plugins=line-number,evil-plugin,unknown&engine=bogus'
    )
    expect(parsed).toEqual({
      ...DEFAULT_SITE_URL_STATE,
      plugins: ['line-number']
    })
    expect(parseSiteQuery('')).toEqual(DEFAULT_SITE_URL_STATE)
  })

  it('主题注册表包含 8 套通用主题与 10 套 coder-mate 配套主题，暗色切换映射与 URL 解析正确', () => {
    expect(THEMES).toHaveLength(18)
    expect(THEMES.filter((item) => item.group === 'coder-mate')).toHaveLength(10)
    expect(THEMES.some((item) => item.value === CodeViewerTheme.CoderMateMonokai)).toBe(true)
    expect(mapThemeForDarkMode(CodeViewerTheme.CoderMateGithubLight, true)).toBe(CodeViewerTheme.CoderMateDarkPlus)
    expect(mapThemeForDarkMode(CodeViewerTheme.CoderMateSolarizedDark, false)).toBe(CodeViewerTheme.CoderMateSolarizedLight)
    expect(mapThemeForDarkMode(CodeViewerTheme.CoderMateMonokai, false)).toBe(CodeViewerTheme.CoderMateMonokai)
    expect(parseSiteQuery('?theme=cm-monokai').theme).toBe(CodeViewerTheme.CoderMateMonokai)
    expect(parseSiteQuery('?theme=cm-solarized-light').theme).toBe(CodeViewerTheme.CoderMateSolarizedLight)
  })

  it('resolveBuiltInPlugins 支持替换语法高亮插件实例（WASM 引擎），默认返回内置插件', () => {
    const customSyntaxPlugin = {
      name: 'syntax-highlight',
      install() {},
      uninstall() {},
      processedLines: () => ({})
    }
    const resolved = resolveBuiltInPlugins(['syntax-highlight', 'line-number'], customSyntaxPlugin)
    expect(resolved.map((plugin) => plugin.name)).toEqual(['syntax-highlight', 'line-number'])
    expect(resolved[0]).toBe(customSyntaxPlugin)
  })

  it('splitMatchSegments 输出纯数据分段且不丢字符（替代 v-html）', () => {
    const text = 'foo bar foo'
    const segments = splitMatchSegments(text, [
      [0, 3],
      [8, 11]
    ])
    expect(segments).toEqual([
      { text: 'foo', highlight: true },
      { text: ' bar ', highlight: false },
      { text: 'foo', highlight: true }
    ])
    expect(segments.map((s) => s.text).join('')).toBe(text)
  })
})
