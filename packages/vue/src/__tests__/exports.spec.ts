import { describe, expect, it } from 'vitest'
import * as vuePackage from '../index'
import * as vuePlugins from '../plugin'
import * as vueBuiltInPlugins from '../plugins'
import * as vueTokenizer from '../tokenizer'

describe('vue package entries', () => {
  it('exports CodeViewer and re-exports core APIs', () => {
    expect(vuePackage.CodeViewer).toBeTruthy()
    expect(vuePackage.CodeViewerTheme.GithubDark).toBe('github-dark')
    expect(vuePackage.searchCodeLines).toBeTypeOf('function')
  })

  it('re-exports built-in plugins from the /plugin entry', () => {
    expect(vuePlugins.SyntaxHighlightPlugin.name).toBe('syntax-highlight')
    expect(vuePlugins.LineNumberPlugin.name).toBe('line-number')
    expect(vuePlugins.ColumnHighlightPlugin.name).toBe('column-highlight')
    expect(vuePlugins.LineBgColorPlugin.name).toBe('line-bg-color')
  })

  it('exposes /plugins and /tokenizer subpaths matching plugin authoring and highlighting needs', () => {
    expect(vueBuiltInPlugins.LineNumberPlugin.name).toBe('line-number')
    expect(vueBuiltInPlugins.createSyntaxHighlightPlugin).toBeTypeOf('function')
    expect(vueBuiltInPlugins.createWasmSyntaxHighlightPlugin).toBeTypeOf('function')
    expect(vueBuiltInPlugins.loadCoderMateWasm).toBeTypeOf('function')
    expect(vueTokenizer.tokenizeLine).toBeTypeOf('function')
    expect(vueTokenizer.registerTokenizer).toBeTypeOf('function')
  })
})
