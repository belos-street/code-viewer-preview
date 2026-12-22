import { describe, expect, it } from 'vitest'
import * as vuePackage from '../index'
import * as vuePlugins from '../plugin'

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
})
