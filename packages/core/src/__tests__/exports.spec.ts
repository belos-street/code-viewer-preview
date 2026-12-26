import { describe, expect, it } from 'vitest'
import * as core from '../index'
import * as plugins from '../plugin'
import * as builtInPluginsEntry from '../plugins-entry'
import * as tokenizerEntry from '../tokenizer-entry'
import { LineNumberPlugin } from '../plugins/line-number'
import { SyntaxHighlightPlugin } from '../plugins/syntax-highlight'
import type { CodeLine } from '../types'

describe('core package entries', () => {
  it('exports core runtime APIs and keeps built-in plugins out of the root entry', () => {
    expect(core.CodeViewerTheme.VSCodeDark).toBe('vscode-dark')
    expect(core.CODE_SIZE_MAP.medium).toEqual({ height: 21, fontSize: 14 })
    expect(core.PluginManager).toBeTypeOf('function')
    expect(core.searchCodeLines).toBeTypeOf('function')
    expect(core.getCodeLinesSnapshot).toBeTypeOf('function')
    expect(core.shallowEqualArray).toBeTypeOf('function')
    expect(core.splitLineContent).toBeTypeOf('function')
    expect(core.createEventBus).toBeTypeOf('function')
    expect('CodeViewer' in core).toBe(false)
    expect('SyntaxHighlightPlugin' in core).toBe(false)
  })

  it('exposes dedicated /plugins and /tokenizer subpath modules with expected APIs', () => {
    expect(builtInPluginsEntry.SyntaxHighlightPlugin.name).toBe('syntax-highlight')
    expect(builtInPluginsEntry.createSyntaxHighlightPlugin).toBeTypeOf('function')
    expect(builtInPluginsEntry.createWasmSyntaxHighlightPlugin).toBeTypeOf('function')
    expect(builtInPluginsEntry.loadCoderMateWasm).toBeTypeOf('function')
    expect(builtInPluginsEntry.mapCoderMateScopeToClassName).toBeTypeOf('function')
    expect(builtInPluginsEntry.mapCoderMateTokensToLineTokens).toBeTypeOf('function')
    expect(builtInPluginsEntry.LineNumberPlugin.name).toBe('line-number')
    expect(tokenizerEntry.tokenizeLine).toBeTypeOf('function')
    expect(tokenizerEntry.registerTokenizer).toBeTypeOf('function')
  })

  it('exports four built-in plugins that return framework-free data', async () => {
    const pluginList = [plugins.SyntaxHighlightPlugin, plugins.LineNumberPlugin, plugins.ColumnHighlightPlugin, plugins.LineBgColorPlugin]
    expect(pluginList.map((plugin) => plugin.name)).toEqual([
      'syntax-highlight',
      'line-number',
      'column-highlight',
      'line-bg-color'
    ])

    const line: CodeLine = {
      id: 'line-1',
      index: 1,
      content: 'const total = 42',
      meta: { bgColor: '#fee' }
    }
    const context = {
      codeLines: [line],
      visibleLines: [line],
      language: 'javascript' as const,
      eventBus: core.createEventBus(),
      theme: core.CodeViewerTheme.VSCode,
      size: 'medium' as const
    }

    const highlightResult = await SyntaxHighlightPlugin.processedLines(context)
    const highlightContent = highlightResult['line-1'][0].content
    expect(Array.isArray(highlightContent)).toBe(true)
    for (const token of highlightContent as Array<{ text: string; className?: string }>) {
      expect(token.text).toBeTypeOf('string')
      expect('type' in token).toBe(false)
    }

    const numberResult = await LineNumberPlugin.processedLines(context)
    expect(numberResult['line-1'][0].content).toBe('1')
  })
})
