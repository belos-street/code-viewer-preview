import { describe, expect, it } from 'vitest'
import * as reactEntry from '../index'
import * as pluginEntry from '../plugin'
import * as pluginsEntry from '../plugins'
import * as tokenizerEntry from '../tokenizer'

describe('React adapter exports', () => {
  it('根入口导出 CodeViewer 组件并转发 Core 公共 API，但不直接导出内置插件', () => {
    expect(reactEntry.CodeViewer).toBeTruthy()
    expect(typeof reactEntry.CodeViewer).toBe('object')
    expect(reactEntry.CodeViewerTheme.VSCode).toBe('vscode')
    expect(typeof reactEntry.createCodeViewerEngine).toBe('function')
    expect(typeof reactEntry.shouldRenderLineBox).toBe('function')
    expect(typeof reactEntry.getLineHeight).toBe('function')
    expect('LineNumberPlugin' in reactEntry).toBe(false)
    expect('SyntaxHighlightPlugin' in reactEntry).toBe(false)
  })

  it('plugin / plugins / tokenizer 子路径转发 Core 对应子路径导出', () => {
    expect(pluginEntry.LineNumberPlugin.name).toBeTruthy()
    expect(pluginEntry.SyntaxHighlightPlugin.name).toBeTruthy()
    expect(pluginEntry.ColumnHighlightPlugin.name).toBeTruthy()
    expect(pluginEntry.LineBgColorPlugin.name).toBeTruthy()
    expect(pluginsEntry.LineNumberPlugin).toBe(pluginEntry.LineNumberPlugin)
    expect(typeof pluginsEntry.createWasmSyntaxHighlightPlugin).toBe('function')
    expect(typeof tokenizerEntry.tokenizeLine).toBe('function')
  })
})
