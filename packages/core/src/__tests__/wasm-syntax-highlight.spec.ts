import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  createWasmSyntaxHighlightPlugin,
  loadCoderMateWasm,
  mapCoderMateScopeToClassName,
  mapCoderMateTokensToLineTokens,
  type CoderMateWasmEngine,
  type CoderMateWasmToken,
  type CoderMateWasmTokenRow,
  type WasmHighlightStatus
} from '../plugins'
import { createEventBus } from '../event-bus'
import { createCodeViewerEngine } from '../engine'
import { CodeViewerTheme, type CodeLine, type PluginContext, type Token } from '../types'

const makeContext = (lines: CodeLine[], language: PluginContext['language'] = 'javascript'): PluginContext => ({
  codeLines: lines,
  visibleLines: lines,
  language,
  theme: CodeViewerTheme.VSCode,
  size: 'medium',
  eventBus: createEventBus()
})

const linesFrom = (source: string): CodeLine[] =>
  source.split('\n').map((content, index) => ({ id: `l${index + 1}`, index: index + 1, content }))

const EMPTY_WASM = new Uint8Array([0x00, 0x61, 0x73, 0x6d, 0x01, 0x00, 0x00, 0x00])

const createFakeEngine = () => {
  const calls: Array<{ code: string; lang: string }> = []
  const engine: CoderMateWasmEngine = {
    codeToTokens(code, lang) {
      calls.push({ code, lang })
      const lines = code.split('\n')
      let inComment = false
      const rows: CoderMateWasmTokenRow[] = lines.map((line, rowIndex) => {
        const tokens: CoderMateWasmToken[] = []
        const opens = line.includes('/*')
        const closes = line.includes('*/')
        const isComment = inComment || opens
        if (opens) inComment = true
        if (closes) inComment = false
        if (isComment) {
          tokens.push({ text: line, scope: 'comment.block.js', line: rowIndex + 1 })
        } else if (line.startsWith('const ')) {
          tokens.push({ text: 'const', scope: 'keyword.declaration.js', line: rowIndex + 1 })
          tokens.push({ text: line.slice(5), scope: 'variable.identifier.js', line: rowIndex + 1 })
        } else if (line.length > 0) {
          tokens.push({ text: line, scope: 'variable.identifier.js', line: rowIndex + 1 })
        }
        if (rowIndex < lines.length - 1) {
          tokens.push({ text: '\n', scope: 'default', line: rowIndex + 1 })
        }
        return tokens
      })
      return { tokens: rows }
    }
  }
  return { engine, calls }
}

const createFakeChunkEngine = () => {
  const chunkCalls: Array<{ code: string; lang: string; state: string; startLine: number }> = []
  const fullCalls: Array<{ code: string; lang: string }> = []
  const engine: CoderMateWasmEngine = {
    codeToTokens(code, lang) {
      fullCalls.push({ code, lang })
      return { tokens: [] }
    },
    codeToTokensChunk(code, lang, options) {
      const state = options?.state ?? ''
      const startLine = options?.startLine ?? 1
      chunkCalls.push({ code, lang, state, startLine })
      let inComment = state === 'in-comment'
      const lines = code.split('\n')
      const rows: CoderMateWasmTokenRow[] = lines.map((line, rowIndex) => {
        const tokens: CoderMateWasmToken[] = []
        const opens = line.includes('/*')
        const closes = line.includes('*/')
        const isComment = inComment || opens
        if (opens) inComment = true
        if (closes) inComment = false
        if (line.length > 0) {
          tokens.push({
            text: line,
            scope: isComment ? 'comment.block.js' : 'variable.identifier.js',
            line: startLine + rowIndex
          })
        }
        if (rowIndex < lines.length - 1) {
          tokens.push({ text: '\n', scope: 'default', line: startLine + rowIndex })
        }
        return tokens
      })
      return { tokens: rows, state: inComment ? 'in-comment' : '' }
    }
  }
  return { engine, chunkCalls, fullCalls }
}

const createFakeGo = (
  api: unknown,
  options: { delayMicrotask?: boolean; setApi?: boolean } = {}
) => {
  const { delayMicrotask = false, setApi = true } = options
  return class FakeGo {
    importObject = {}
    run() {
      if (api && setApi) {
        if (delayMicrotask) {
          void Promise.resolve().then(() => {
            vi.stubGlobal('coderMate', api)
          })
        } else {
          vi.stubGlobal('coderMate', api)
        }
      }
      return new Promise<void>(() => {})
    }
  }
}

afterEach(() => {
  vi.unstubAllGlobals()
  Reflect.deleteProperty(globalThis, 'Go')
  Reflect.deleteProperty(globalThis, 'coderMate')
})

describe('coder-mate scope 与行 token 映射', () => {
  it('Scope 前缀映射覆盖所有规则到内置 .token 类名', () => {
    const cases: Array<[string, string]> = [
      ['comment.line.double-slash.js', 'token comment'],
      ['keyword.control.js', 'token keyword'],
      ['string.quoted.single.js', 'token string'],
      ['constant.numeric.js', 'token number'],
      ['constant.language.boolean.js', 'token boolean'],
      ['constant.language.null.js', 'token keyword'],
      ['constant.other.color.hex.css', 'token number'],
      ['variable.identifier.js', 'token identifier'],
      ['variable.parameter.python', 'token variable'],
      ['entity.name.function.python', 'token function'],
      ['entity.name.tag.html', 'token tag'],
      ['entity.name.macro.c', 'token function'],
      ['entity.name.type.go', 'token class-name'],
      ['entity.other.attribute-name.html', 'token attr-name'],
      ['entity.other.modifier.css', 'token property'],
      ['support.function.promise.js', 'token function'],
      ['support.type.builtin.typescript', 'token class-name'],
      ['operator.js', 'token operator'],
      ['punctuation.definition.template-expression.js', 'token punctuation'],
      ['meta.decorator.python', 'token function'],
      ['meta.annotation.java', 'token function'],
      ['meta.preprocessor.c', 'token keyword'],
      ['meta.attribute.csharp', 'token attr-name'],
      ['meta.tag.php', 'token tag'],
      ['meta.structure.array.json', 'token punctuation'],
      ['markup.heading.markdown', 'token keyword'],
      ['markup.quote.markdown', 'token comment'],
      ['markup.strikethrough.markdown', 'token comment'],
      ['markup.link.url.markdown', 'token string'],
      ['markup.reference.link.url.markdown', 'token string'],
      ['markup.image.label.markdown', 'token string'],
      ['markup.link.label.markdown', 'token identifier'],
      ['markup.reference.link.label.markdown', 'token identifier'],
      ['markup.link.punctuation.markdown', 'token punctuation'],
      ['markup.hr.markdown', 'token punctuation'],
      ['markup.list.markdown', 'token punctuation'],
      ['markup.table.separator.markdown', 'token punctuation'],
      ['markup.task.markdown', 'token keyword'],
      ['markup.code.indented.markdown', 'token string'],
      ['markup.fenced-code.block.begin.markdown', 'token string'],
      ['markup.inline.raw.markdown', 'token string'],
      ['markup.bold.markdown', 'token identifier']
    ]
    for (const [scope, expected] of cases) {
      expect(mapCoderMateScopeToClassName(scope)).toBe(expected)
    }
  })

  it('default / text.plain / 空值 / 未知 scope 无类名', () => {
    const scopes = [undefined, '', 'default', 'text.plain', 'unknown.scope']
    for (const scope of scopes) {
      expect(mapCoderMateScopeToClassName(scope)).toBeUndefined()
    }
  })

  it('行 token 映射剔除末尾换行 token 并还原原文、附带 scope 数据属性', () => {
    const raw: CoderMateWasmToken[] = [
      { text: 'const', scope: 'keyword.declaration.js' },
      { text: ' a', scope: 'default' },
      { text: '\n', scope: 'default' }
    ]
    const mapped = mapCoderMateTokensToLineTokens(raw, 'const a')
    expect(mapped).toEqual([
      { text: 'const', className: 'token keyword', data: { scope: 'keyword.declaration.js' } },
      { text: ' a', data: { scope: 'default' } }
    ])
    expect(mapped.map((token) => token.text).join('')).toBe('const a')

    const crlf = mapCoderMateTokensToLineTokens(
      [
        { text: 'let', scope: 'keyword.declaration.js' },
        { text: '\r\n', scope: 'default' }
      ],
      'let'
    )
    expect(crlf.map((token) => token.text).join('')).toBe('let')

    const emptyLine = mapCoderMateTokensToLineTokens([{ text: '\n', scope: 'default' }], '')
    expect(emptyLine).toEqual([])
  })

  it('缺失 token 或拼接文本不一致时安全回退整行纯文本 token', () => {
    expect(mapCoderMateTokensToLineTokens(undefined, 'plain')).toEqual([{ text: 'plain' }])
    expect(mapCoderMateTokensToLineTokens(undefined, '')).toEqual([])
    expect(mapCoderMateTokensToLineTokens([], 'plain')).toEqual([{ text: 'plain' }])
    expect(mapCoderMateTokensToLineTokens([{ text: 'mismatch', scope: 'default' }], 'expected')).toEqual([
      { text: 'expected' }
    ])
    expect(mapCoderMateTokensToLineTokens([{ text: 'x', scope: 'default' }], '')).toEqual([])
  })
})

describe('createWasmSyntaxHighlightPlugin', () => {
  it('install 后整文档只分词一次，非连续 visibleLines 按 line.index 切片且跨行注释状态保持', async () => {
    const { engine, calls } = createFakeEngine()
    const loader = vi.fn(async () => engine)
    const statuses: WasmHighlightStatus[] = []
    const plugin = createWasmSyntaxHighlightPlugin({
      loader,
      onStatusChange: (status) => statuses.push(status)
    })
    const code = 'const a = 1;\n/* note\nmiddle\n*/ const b = 2;\nplain'
    const lines = linesFrom(code)
    const baseContext = makeContext(lines)

    plugin.install(baseContext)
    expect(statuses[0].phase).toBe('loading')

    const result = await plugin.processedLines({
      ...baseContext,
      visibleLines: [lines[1], lines[2], lines[4]]
    })

    expect(loader).toHaveBeenCalledTimes(1)
    expect(calls).toHaveLength(1)
    expect(calls[0]).toEqual({ code, lang: 'javascript' })
    expect(Object.keys(result).sort()).toEqual(['l2', 'l3', 'l5'])

    const line2Tokens = result.l2[0].content as Token[]
    const line3Tokens = result.l3[0].content as Token[]
    const line5Tokens = result.l5[0].content as Token[]
    expect(line2Tokens[0]).toEqual({
      text: '/* note',
      className: 'token comment',
      data: { scope: 'comment.block.js' }
    })
    expect(line3Tokens[0]).toEqual({
      text: 'middle',
      className: 'token comment',
      data: { scope: 'comment.block.js' }
    })
    expect(line5Tokens[0]).toEqual({
      text: 'plain',
      className: 'token identifier',
      data: { scope: 'variable.identifier.js' }
    })
    expect(line2Tokens.map((token) => token.text).join('')).toBe(lines[1].content)
    expect(line3Tokens.map((token) => token.text).join('')).toBe(lines[2].content)
    expect(result.l3[0].pluginName).toBe('syntax-highlight')
    expect(result.l3[0].container).toBe('line-content')

    const lastStatus = statuses[statuses.length - 1]
    expect(lastStatus.phase).toBe('wasm')
    expect(lastStatus.initDurationMs).toBeGreaterThanOrEqual(0)
    expect(lastStatus.tokenizeDurationMs).toBeGreaterThanOrEqual(0)

    const statusCountAfterFirst = statuses.length
    const second = await plugin.processedLines({
      ...baseContext,
      visibleLines: [lines[0], lines[3]]
    })
    expect(calls).toHaveLength(1)
    expect(statuses.length).toBe(statusCountAfterFirst)
    const line1Tokens = second.l1[0].content as Token[]
    expect(line1Tokens[0]).toEqual({
      text: 'const',
      className: 'token keyword',
      data: { scope: 'keyword.declaration.js' }
    })
    expect((second.l4[0].content as Token[])[0].className).toBe('token comment')
  })

  it('分块按需分词：仅加载可见分块、跨块传递 FSM 状态且优先于整文档 codeToTokens', async () => {
    const { engine, chunkCalls, fullCalls } = createFakeChunkEngine()
    const statuses: WasmHighlightStatus[] = []
    const plugin = createWasmSyntaxHighlightPlugin({
      loader: async () => engine,
      chunkSize: 100,
      onStatusChange: (status) => statuses.push(status)
    })
    const lines: CodeLine[] = Array.from({ length: 250 }, (_, i) => {
      const index = i + 1
      let content = `const v${index} = ${index}`
      if (index === 50) content = '/* open comment'
      if (index === 120) content = 'still in comment'
      if (index === 121) content = '*/ close comment'
      return { id: `l${index}`, index, content }
    })
    const context = makeContext(lines)
    plugin.install(context)

    const first = await plugin.processedLines({ ...context, visibleLines: [lines[4]] })
    expect(fullCalls).toHaveLength(0)
    expect(chunkCalls).toHaveLength(1)
    expect(chunkCalls[0].startLine).toBe(1)
    expect(chunkCalls[0].state).toBe('')
    expect(chunkCalls[0].code.split('\n')).toHaveLength(100)
    expect((first.l5[0].content as Token[])[0].className).toBe('token identifier')

    // 跳到第二块（第 120 行，位于多行注释内部）：从前一块结束状态继续
    const second = await plugin.processedLines({ ...context, visibleLines: [lines[119]] })
    expect(chunkCalls).toHaveLength(2)
    expect(chunkCalls[1].startLine).toBe(101)
    expect(chunkCalls[1].state).toBe('in-comment')
    expect((second.l120[0].content as Token[])[0].className).toBe('token comment')

    // 第三块：第二块结尾已闭合注释，状态回到初始
    const third = await plugin.processedLines({ ...context, visibleLines: [lines[219]] })
    expect(chunkCalls).toHaveLength(3)
    expect(chunkCalls[2].startLine).toBe(201)
    expect(chunkCalls[2].state).toBe('')
    expect((third.l220[0].content as Token[])[0].className).toBe('token identifier')

    // 已缓存分块不重复调用 WASM
    await plugin.processedLines({ ...context, visibleLines: [lines[4], lines[119], lines[219]] })
    expect(chunkCalls).toHaveLength(3)
    expect(fullCalls).toHaveLength(0)
    expect(statuses[statuses.length - 1].phase).toBe('wasm')
    expect(statuses[statuses.length - 1].tokenizeDurationMs).toBeGreaterThanOrEqual(0)
  })

  it('远距离跳转先乐观渲染分块，前驱状态确认后自动失效重算', async () => {
    const { engine, chunkCalls } = createFakeChunkEngine()
    const plugin = createWasmSyntaxHighlightPlugin({ loader: async () => engine, chunkSize: 100 })
    const lines: CodeLine[] = Array.from({ length: 300 }, (_, i) => {
      const index = i + 1
      let content = `const v${index} = ${index}`
      if (index === 50) content = '/* open comment'
      if (index === 240) content = 'inside comment in chunk 2'
      if (index === 250) content = '*/ close comment'
      return { id: `l${index}`, index, content }
    })
    const context = makeContext(lines)
    plugin.install(context)

    // 先跳到第三块（第 240 行）：前驱缺失，按初始状态乐观分词
    const jump = await plugin.processedLines({ ...context, visibleLines: [lines[239]] })
    expect(chunkCalls).toHaveLength(1)
    expect(chunkCalls[0].state).toBe('')
    expect(chunkCalls[0].startLine).toBe(201)
    expect((jump.l240[0].content as Token[])[0].className).toBe('token identifier')

    // 回到第一、二块确认注释状态：第三块的乐观起始状态失配，被失效
    await plugin.processedLines({ ...context, visibleLines: [lines[4]] })
    expect(chunkCalls[1].state).toBe('')
    await plugin.processedLines({ ...context, visibleLines: [lines[119]] })
    expect(chunkCalls[2].state).toBe('in-comment')

    // 再次访问第三块：携带正确状态重算，行内注释高亮恢复
    const corrected = await plugin.processedLines({ ...context, visibleLines: [lines[239]] })
    expect(chunkCalls).toHaveLength(4)
    expect(chunkCalls[3].startLine).toBe(201)
    expect(chunkCalls[3].state).toBe('in-comment')
    expect((corrected.l240[0].content as Token[])[0].className).toBe('token comment')
  })

  it('分块行数据 LRU 淘汰后保留状态链，后续分块仍沿用已确认状态', async () => {
    const { engine, chunkCalls } = createFakeChunkEngine()
    const plugin = createWasmSyntaxHighlightPlugin({
      loader: async () => engine,
      chunkSize: 100,
      maxChunkCacheSize: 1
    })
    const lines: CodeLine[] = Array.from({ length: 300 }, (_, i) => {
      const index = i + 1
      let content = `const v${index} = ${index}`
      if (index === 50) content = '/* open comment'
      if (index === 120) content = 'inside comment in chunk 1'
      if (index === 220) content = 'inside comment in chunk 2'
      if (index === 250) content = '*/ close comment'
      return { id: `l${index}`, index, content }
    })
    const context = makeContext(lines)
    plugin.install(context)

    await plugin.processedLines({ ...context, visibleLines: [lines[4]] })
    const second = await plugin.processedLines({ ...context, visibleLines: [lines[119]] })
    expect(chunkCalls[1].state).toBe('in-comment')
    expect((second.l120[0].content as Token[])[0].className).toBe('token comment')

    const third = await plugin.processedLines({ ...context, visibleLines: [lines[219]] })
    expect(chunkCalls).toHaveLength(3)
    expect(chunkCalls[2].startLine).toBe(201)
    expect(chunkCalls[2].state).toBe('in-comment')
    expect((third.l220[0].content as Token[])[0].className).toBe('token comment')
  })

  it('分块返回错误 / 缺失 state / 异常时降级本地 JS，块 0 语言错误被缓存', async () => {
    const statuses: WasmHighlightStatus[] = []
    const chunkCalls: string[] = []
    const fallbackTokenize = vi.fn((content: string): Token[] => [
      { text: content, className: 'token local' }
    ])
    const plugin = createWasmSyntaxHighlightPlugin({
      loader: async () => ({
        codeToTokens: () => ({ tokens: [] }),
        codeToTokensChunk: (code, lang) => {
          chunkCalls.push(lang)
          if (lang === 'rust') return { error: 'language "rust" is not registered' }
          return { tokens: [] }
        }
      }),
      fallbackTokenize,
      onStatusChange: (status) => statuses.push(status)
    })
    const lines = linesFrom('alpha')
    plugin.install(makeContext(lines, 'rust'))

    const errorResult = await plugin.processedLines(makeContext(lines, 'rust'))
    expect((errorResult.l1[0].content as Token[])[0].className).toBe('token local')
    expect(statuses[statuses.length - 1].reason).toContain('language "rust" is not registered')
    await plugin.processedLines(makeContext(lines, 'rust'))
    expect(chunkCalls).toHaveLength(1)

    const missingState = await plugin.processedLines(makeContext(lines, 'javascript'))
    expect((missingState.l1[0].content as Token[])[0].className).toBe('token local')
    expect(statuses[statuses.length - 1].reason).toContain('未返回 state')

    const throwingPlugin = createWasmSyntaxHighlightPlugin({
      loader: async () => ({
        codeToTokens: () => ({ tokens: [] }),
        codeToTokensChunk: () => {
          throw new Error('chunk crashed')
        }
      }),
      fallbackTokenize
    })
    throwingPlugin.install(makeContext(lines))
    const thrown = await throwingPlugin.processedLines(makeContext(lines))
    expect((thrown.l1[0].content as Token[])[0].className).toBe('token local')
  })

  it('尊重 disableSyntaxHighlight 行跳过且不破坏其他行高亮', async () => {
    const { engine } = createFakeEngine()
    const plugin = createWasmSyntaxHighlightPlugin({ loader: async () => engine })
    const lines: CodeLine[] = [
      { id: 'l1', index: 1, content: 'const a = 1' },
      { id: 'l2', index: 2, content: 'const b = 2', meta: { disableSyntaxHighlight: true } }
    ]
    plugin.install(makeContext(lines))
    const result = await plugin.processedLines({
      ...makeContext(lines),
      visibleLines: lines
    })
    expect(result.l1).toBeDefined()
    expect(result.l2).toBeUndefined()
  })

  it('相同 codeLines 引用与语言复用全文拼接与 docKey，切换语言或数组引用才重算', async () => {
    const { engine, calls } = createFakeEngine()
    const plugin = createWasmSyntaxHighlightPlugin({ loader: async () => engine })
    const lines = linesFrom('const a = 1\nconst b = 2')
    const mapSpy = vi.spyOn(lines, 'map')
    plugin.install(makeContext(lines))

    await plugin.processedLines({ ...makeContext(lines), visibleLines: [lines[0]] })
    expect(mapSpy).toHaveBeenCalledTimes(1)
    expect(calls).toHaveLength(1)

    await plugin.processedLines({ ...makeContext(lines), visibleLines: [lines[1]] })
    expect(mapSpy).toHaveBeenCalledTimes(1)
    expect(calls).toHaveLength(1)

    await plugin.processedLines({ ...makeContext(lines, 'python'), visibleLines: [lines[0]] })
    expect(mapSpy).toHaveBeenCalledTimes(2)
    expect(calls).toHaveLength(2)
    expect(calls[1]).toEqual({ code: 'const a = 1\nconst b = 2', lang: 'python' })

    const nextLines = linesFrom('const a = 1\nconst b = 2')
    await plugin.processedLines({ ...makeContext(nextLines), visibleLines: [nextLines[0]] })
    expect(calls).toHaveLength(2)
  })

  it('文档内容变化或语言切换触发重新分词，language 大小写归一命中同一文档缓存', async () => {
    const { engine, calls } = createFakeEngine()
    const plugin = createWasmSyntaxHighlightPlugin({ loader: async () => engine })
    const docA = linesFrom('const a = 1')
    const docB = linesFrom('const b = 2')

    plugin.install(makeContext(docA))
    await plugin.processedLines(makeContext(docA))
    await plugin.processedLines(makeContext(docA))
    expect(calls).toHaveLength(1)

    await plugin.processedLines(makeContext(docB))
    expect(calls).toHaveLength(2)
    expect(calls[1].code).toBe('const b = 2')

    await plugin.processedLines(makeContext(docA, 'JavaScript'))
    expect(calls).toHaveLength(2)

    await plugin.processedLines(makeContext(docB, 'python'))
    expect(calls).toHaveLength(3)
    expect(calls[2]).toEqual({ code: 'const b = 2', lang: 'python' })
  })

  it('文档级 LRU 缓存按最近使用淘汰，容量非法时钳制或回退默认值', async () => {
    const { engine, calls } = createFakeEngine()
    const plugin = createWasmSyntaxHighlightPlugin({ loader: async () => engine, maxCacheSize: 2 })
    const docA = linesFrom('const a = 1')
    const docB = linesFrom('const b = 2')
    const docC = linesFrom('const c = 3')
    plugin.install(makeContext(docA))

    await plugin.processedLines(makeContext(docA))
    await plugin.processedLines(makeContext(docB))
    await plugin.processedLines(makeContext(docA))
    expect(calls).toHaveLength(2)
    await plugin.processedLines(makeContext(docC))
    expect(calls).toHaveLength(3)
    await plugin.processedLines(makeContext(docA))
    expect(calls).toHaveLength(3)
    await plugin.processedLines(makeContext(docB))
    expect(calls).toHaveLength(4)

    const tinyCalls: string[] = []
    const tinyPlugin = createWasmSyntaxHighlightPlugin({
      loader: async () => ({
        codeToTokens(code) {
          tinyCalls.push(code)
          return { tokens: code.split('\n').map((content) => [{ text: content, scope: 'default' }]) }
        }
      }),
      maxCacheSize: 0.4
    })
    tinyPlugin.install(makeContext(docA))
    await tinyPlugin.processedLines(makeContext(docA))
    await tinyPlugin.processedLines(makeContext(docB))
    await tinyPlugin.processedLines(makeContext(docA))
    expect(tinyCalls).toHaveLength(3)

    const nanCalls: string[] = []
    const nanPlugin = createWasmSyntaxHighlightPlugin({
      loader: async () => ({
        codeToTokens(code) {
          nanCalls.push(code)
          return { tokens: code.split('\n').map((content) => [{ text: content, scope: 'default' }]) }
        }
      }),
      maxCacheSize: Number.NaN
    })
    nanPlugin.install(makeContext(docA))
    await nanPlugin.processedLines(makeContext(docA))
    await nanPlugin.processedLines(makeContext(docB))
    await nanPlugin.processedLines(makeContext(docA))
    expect(nanCalls).toHaveLength(2)
  })

  it('配合 engine.setTheme 切换主题不重新分词，切换 language 重新分词', async () => {
    const { engine: fakeEngine, calls } = createFakeEngine()
    const plugin = createWasmSyntaxHighlightPlugin({ loader: async () => fakeEngine })
    const viewerEngine = createCodeViewerEngine({
      code: linesFrom('const a = 1\n/* note\nmiddle\n*/ const b = 2'),
      language: 'javascript',
      theme: CodeViewerTheme.VSCode
    })
    await viewerEngine.setPlugins([plugin])
    await viewerEngine.processVisibleLines(viewerEngine.getCodeLines())
    expect(calls).toHaveLength(1)

    const beforeViewModel = viewerEngine.getLineViewModel('l2')
    expect((beforeViewModel?.content as Token[])[0].className).toBe('token comment')
    const versionBefore = viewerEngine.getVersion()

    viewerEngine.setTheme(CodeViewerTheme.DraculaDark)
    await Promise.resolve()
    expect(viewerEngine.getVersion()).toBeGreaterThan(versionBefore)
    expect(viewerEngine.getTheme()).toBe(CodeViewerTheme.DraculaDark)
    expect(calls).toHaveLength(1)
    expect(viewerEngine.getLineViewModel('l2')).toBe(beforeViewModel)

    await viewerEngine.setLanguage('python')
    expect(calls).toHaveLength(2)
    expect(calls[1].lang).toBe('python')
    await viewerEngine.destroy()
  })

  it('WASM 加载失败时降级本地 JS 分词并缓存失败状态，状态回调可观测', async () => {
    const statuses: WasmHighlightStatus[] = []
    const loader = vi.fn(async (): Promise<CoderMateWasmEngine> => {
      throw new Error('fetch failed')
    })
    const fallbackTokenize = vi.fn((content: string): Token[] => [{ text: content, className: 'token fallback' }])
    const plugin = createWasmSyntaxHighlightPlugin({
      loader,
      fallbackTokenize,
      onStatusChange: (status) => statuses.push(status)
    })
    const lines: CodeLine[] = [
      { id: 'l1', index: 1, content: 'alpha' },
      { id: 'l2', index: 2, content: 'beta', meta: { disableSyntaxHighlight: true } }
    ]
    plugin.install(makeContext(lines))
    const result = await plugin.processedLines(makeContext(lines))
    expect(loader).toHaveBeenCalledTimes(1)
    expect(fallbackTokenize).toHaveBeenCalledTimes(1)
    expect((result.l1[0].content as Token[])[0]).toEqual({ text: 'alpha', className: 'token fallback' })
    expect(result.l2).toBeUndefined()
    const fallbackStatus = statuses[statuses.length - 1]
    expect(fallbackStatus.phase).toBe('local-js')
    expect(fallbackStatus.reason).toContain('fetch failed')
    expect(fallbackStatus.reason).toContain('coder-mate WASM 加载失败')
    expect(fallbackStatus.initDurationMs).toBeGreaterThanOrEqual(0)

    const statusCount = statuses.length
    await plugin.processedLines(makeContext(lines))
    expect(loader).toHaveBeenCalledTimes(1)
    expect(statuses.length).toBe(statusCount)
  })

  it('WASM 加载超时时降级本地 JS', async () => {
    const statuses: WasmHighlightStatus[] = []
    const loader = vi.fn(() => new Promise<CoderMateWasmEngine>(() => {}))
    const plugin = createWasmSyntaxHighlightPlugin({
      loader,
      timeoutMs: 15,
      fallbackTokenize: (content) => [{ text: content }],
      onStatusChange: (status) => statuses.push(status)
    })
    const lines = linesFrom('alpha')
    plugin.install(makeContext(lines))
    const result = await plugin.processedLines(makeContext(lines))
    expect((result.l1[0].content as Token[])[0]).toEqual({ text: 'alpha' })
    expect(statuses[statuses.length - 1].phase).toBe('local-js')
    expect(statuses[statuses.length - 1].reason).toContain('超时')
  })

  it('加载失败原因为非 Error 值时转为字符串，自定义异步 fallbackTokenize 正常 await', async () => {
    const statuses: WasmHighlightStatus[] = []
    const plugin = createWasmSyntaxHighlightPlugin({
      loader: () => Promise.reject('raw-failure'),
      fallbackTokenize: async (content) => [{ text: content, className: 'token async-fallback' }],
      onStatusChange: (status) => statuses.push(status)
    })
    const lines = linesFrom('alpha')
    plugin.install(makeContext(lines))
    const result = await plugin.processedLines(makeContext(lines))
    expect((result.l1[0].content as Token[])[0]).toEqual({ text: 'alpha', className: 'token async-fallback' })
    expect(statuses[statuses.length - 1].reason).toContain('raw-failure')
  })

  it('WASM 返回 { error } 时按语言降级，切到支持语言恢复 WASM', async () => {
    const statuses: WasmHighlightStatus[] = []
    const codeToTokens = vi.fn((content: string, lang: string) => {
      if (lang === 'rust') {
        return { error: 'language "rust" is not registered' }
      }
      return { tokens: [[{ text: content, scope: 'keyword.control.js' }]] }
    })
    const fallbackTokenize = vi.fn((content: string): Token[] => [{ text: content, className: 'token local' }])
    const plugin = createWasmSyntaxHighlightPlugin({
      loader: async () => ({ codeToTokens }),
      fallbackTokenize,
      onStatusChange: (status) => statuses.push(status)
    })
    const lines = linesFrom('alpha')
    plugin.install(makeContext(lines, 'rust'))

    const rustResult = await plugin.processedLines(makeContext(lines, 'rust'))
    expect((rustResult.l1[0].content as Token[])[0].className).toBe('token local')
    expect(codeToTokens).toHaveBeenCalledTimes(1)
    expect(fallbackTokenize).toHaveBeenCalledTimes(1)
    const errorStatus = statuses[statuses.length - 1]
    expect(errorStatus.phase).toBe('local-js')
    expect(errorStatus.reason).toContain('language "rust" is not registered')

    await plugin.processedLines(makeContext(lines, 'rust'))
    expect(codeToTokens).toHaveBeenCalledTimes(1)
    expect(fallbackTokenize).toHaveBeenCalledTimes(2)

    const jsResult = await plugin.processedLines(makeContext(lines, 'javascript'))
    expect(codeToTokens).toHaveBeenCalledTimes(2)
    expect((jsResult.l1[0].content as Token[])[0]).toEqual({
      text: 'alpha',
      className: 'token keyword',
      data: { scope: 'keyword.control.js' }
    })
    expect(statuses[statuses.length - 1].phase).toBe('wasm')
  })

  it('WASM 未返回 tokens 或抛出异常时降级本地 JS', async () => {
    const statuses: WasmHighlightStatus[] = []
    const codeToTokens = vi
      .fn<CoderMateWasmEngine['codeToTokens']>()
      .mockReturnValueOnce({})
      .mockImplementationOnce(() => {
        throw new Error('parser crashed')
      })
      .mockImplementationOnce(() => {
        throw 'raw parser crash'
      })
    const plugin = createWasmSyntaxHighlightPlugin({
      loader: async () => ({ codeToTokens }),
      fallbackTokenize: (content) => [{ text: content, className: 'token local' }],
      onStatusChange: (status) => statuses.push(status)
    })
    const lines = linesFrom('alpha')
    plugin.install(makeContext(lines))

    const first = await plugin.processedLines(makeContext(lines))
    expect((first.l1[0].content as Token[])[0].className).toBe('token local')
    expect(statuses[statuses.length - 1].reason).toContain('未返回 tokens')

    const second = await plugin.processedLines(makeContext(lines))
    expect((second.l1[0].content as Token[])[0].className).toBe('token local')
    expect(statuses[statuses.length - 1].reason).toContain('parser crashed')

    const third = await plugin.processedLines(makeContext(lines))
    expect((third.l1[0].content as Token[])[0].className).toBe('token local')
    expect(statuses[statuses.length - 1].reason).toContain('raw parser crash')
    expect(codeToTokens).toHaveBeenCalledTimes(3)
  })

  it('未指定语言时直接降级本地 JS 并标记原因', async () => {
    const statuses: WasmHighlightStatus[] = []
    const codeToTokens = vi.fn(() => ({ tokens: [] }))
    const plugin = createWasmSyntaxHighlightPlugin({
      loader: async () => ({ codeToTokens }),
      onStatusChange: (status) => statuses.push(status)
    })
    const lines = linesFrom('plain text')
    plugin.install(makeContext(lines))
    const result = await plugin.processedLines({ ...makeContext(lines), language: undefined })
    expect(codeToTokens).not.toHaveBeenCalled()
    const tokens = result.l1[0].content as Token[]
    expect(tokens.map((token) => token.text).join('')).toBe('plain text')
    expect(statuses[statuses.length - 1].phase).toBe('local-js')
    expect(statuses[statuses.length - 1].reason).toContain('未指定语言')
  })

  it('uninstall 清理缓存与状态并失效在途异步结果，重新 install 重新加载', async () => {
    const { engine, calls } = createFakeEngine()
    const deferred: { resolve?: (value: CoderMateWasmEngine) => void } = {}
    const statuses: WasmHighlightStatus[] = []
    const loader = vi
      .fn<() => Promise<CoderMateWasmEngine>>(async () => engine)
      .mockImplementationOnce(
        () =>
          new Promise<CoderMateWasmEngine>((resolve) => {
            deferred.resolve = resolve
          })
      )
    const plugin = createWasmSyntaxHighlightPlugin({
      loader,
      onStatusChange: (status) => statuses.push(status)
    })
    const lines = linesFrom('const a = 1')
    const context = makeContext(lines)
    plugin.install(context)
    const pending = plugin.processedLines(context)
    await plugin.uninstall(context)
    expect(statuses[statuses.length - 1].phase).toBe('idle')

    deferred.resolve?.(engine)
    const inFlightResult = await pending
    expect(inFlightResult).toEqual({})
    expect(calls).toHaveLength(0)

    plugin.install(context)
    const result = await plugin.processedLines(context)
    expect(calls).toHaveLength(1)
    expect((result.l1[0].content as Token[])[0].className).toBe('token keyword')
    expect(statuses[statuses.length - 1].phase).toBe('wasm')

    await plugin.uninstall(context)
    plugin.install(context)
    await plugin.processedLines(context)
    expect(calls).toHaveLength(2)
    expect(loader).toHaveBeenCalledTimes(3)
  })
})

describe('loadCoderMateWasm 加载器', () => {
  const fakeApi: CoderMateWasmEngine = {
    codeToTokens(code) {
      return { tokens: [[{ text: code, scope: 'default' }]] }
    }
  }

  it('通过 loadWasmExec 注入并用 streaming 实例化，按 URL 缓存单例 Promise', async () => {
    const loadWasmExec = vi.fn(async () => {
      vi.stubGlobal('Go', createFakeGo(fakeApi))
    })
    const fetchImpl = vi.fn<typeof fetch>(async () => new Response(EMPTY_WASM, { headers: { 'content-type': 'application/wasm' } }))
    const first = await loadCoderMateWasm({
      wasmUrl: '/stage-stream.wasm',
      wasmExecUrl: '/stage-stream-exec.js',
      loadWasmExec,
      fetchImpl
    })
    expect(first.codeToTokens('x', 'javascript').tokens).toHaveLength(1)
    const second = await loadCoderMateWasm({
      wasmUrl: '/stage-stream.wasm',
      wasmExecUrl: '/stage-stream-exec.js',
      loadWasmExec,
      fetchImpl
    })
    expect(second).toBe(first)
    expect(loadWasmExec).toHaveBeenCalledTimes(1)
    expect(fetchImpl).toHaveBeenCalledTimes(1)
  })

  it('非 application/wasm MIME 回退 arrayBuffer、使用全局 fetch 并兼容微任务后置导出', async () => {
    const loadWasmExec = vi.fn(async () => {
      vi.stubGlobal('Go', createFakeGo(fakeApi, { delayMicrotask: true }))
    })
    const globalFetch = vi.fn(async () => new Response(EMPTY_WASM, { headers: { 'content-type': 'text/plain' } }))
    vi.stubGlobal('fetch', globalFetch)
    const api = await loadCoderMateWasm({
      wasmUrl: '/stage-plain.wasm',
      wasmExecUrl: '/stage-plain-exec.js',
      loadWasmExec,
      timeoutMs: Number.NaN
    })
    expect(api).toBe(fakeApi)
    expect(globalFetch).toHaveBeenCalledTimes(1)
  })

  it('全局 Go 已存在时跳过 wasm_exec 加载，streaming 失败回退 arrayBuffer', async () => {
    vi.stubGlobal('Go', createFakeGo(fakeApi))
    const loadWasmExec = vi.fn(async () => {})
    const fakeResponse = {
      ok: true,
      status: 200,
      headers: new Headers({ 'content-type': 'application/wasm' }),
      arrayBuffer: async () => Uint8Array.from(EMPTY_WASM).buffer
    } as Response
    const api = await loadCoderMateWasm({
      wasmUrl: '/stage-fallback-buffer.wasm',
      wasmExecUrl: '/stage-fallback-buffer-exec.js',
      loadWasmExec,
      fetchImpl: async () => fakeResponse,
      timeoutMs: 0
    })
    expect(api).toBe(fakeApi)
    expect(loadWasmExec).not.toHaveBeenCalled()
  })

  it('HTTP 错误与非 Error 失败时拒绝并允许下次重试', async () => {
    vi.stubGlobal('Go', createFakeGo(fakeApi))
    const fetchImpl = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(new Response('nope', { status: 404 }))
      .mockRejectedValueOnce('network down')
    const options = {
      wasmUrl: '/stage-fail.wasm',
      wasmExecUrl: '/stage-fail-exec.js',
      loadWasmExec: async () => {},
      fetchImpl
    }
    await expect(loadCoderMateWasm(options)).rejects.toThrow('HTTP 404')
    await expect(loadCoderMateWasm(options)).rejects.toThrow('network down')
    expect(fetchImpl).toHaveBeenCalledTimes(2)
  })

  it('缺少 Go 构造函数或 fetch 时拒绝', async () => {
    vi.stubGlobal('fetch', undefined)
    await expect(
      loadCoderMateWasm({
        wasmUrl: '/stage-no-exec-fetch.wasm',
        wasmExecUrl: '/stage-no-exec-fetch-exec.js'
      })
    ).rejects.toThrow('无法加载 wasm_exec.js')

    const missingGoOptions = {
      wasmUrl: '/stage-missing-go.wasm',
      wasmExecUrl: '/stage-missing-go-exec.js',
      loadWasmExec: async () => {},
      fetchImpl: vi.fn<typeof fetch>()
    }
    await expect(loadCoderMateWasm(missingGoOptions)).rejects.toThrow('未注册全局 Go 构造函数')

    await expect(
      loadCoderMateWasm({
        ...missingGoOptions,
        wasmUrl: '/stage-nonfunc-go.wasm',
        wasmExecUrl: '/stage-nonfunc-go-exec.js',
        loadWasmExec: async () => {
          vi.stubGlobal('Go', 123)
        }
      })
    ).rejects.toThrow('未注册全局 Go 构造函数')

    vi.stubGlobal('Go', createFakeGo(fakeApi))
    vi.stubGlobal('fetch', undefined)
    await expect(
      loadCoderMateWasm({
        wasmUrl: '/stage-no-fetch.wasm',
        wasmExecUrl: '/stage-no-fetch-exec.js',
        loadWasmExec: async () => {}
      })
    ).rejects.toThrow('缺少 fetch')
  })

  it('wasm 启动后未导出合法 coderMate API 或加载超时时拒绝', async () => {
    const okFetch = async () => new Response(EMPTY_WASM, { headers: { 'content-type': 'text/plain' } })
    vi.stubGlobal('Go', createFakeGo(undefined, { setApi: false }))
    await expect(
      loadCoderMateWasm({
        wasmUrl: '/stage-no-api.wasm',
        wasmExecUrl: '/stage-no-api-exec.js',
        loadWasmExec: async () => {},
        fetchImpl: okFetch
      })
    ).rejects.toThrow('未导出 coderMate.codeToTokens')

    vi.stubGlobal('Go', createFakeGo({ codeToTokens: 'nope' }))
    await expect(
      loadCoderMateWasm({
        wasmUrl: '/stage-bad-api.wasm',
        wasmExecUrl: '/stage-bad-api-exec.js',
        loadWasmExec: async () => {},
        fetchImpl: okFetch
      })
    ).rejects.toThrow('未导出 coderMate.codeToTokens')

    vi.stubGlobal('Go', createFakeGo(fakeApi))
    await expect(
      loadCoderMateWasm({
        wasmUrl: '/stage-timeout.wasm',
        wasmExecUrl: '/stage-timeout-exec.js',
        loadWasmExec: async () => {},
        fetchImpl: () => new Promise<Response>(() => {}),
        timeoutMs: 20
      })
    ).rejects.toThrow('超时')
  })

  it('未注入 loadWasmExec 时按 wasmExecUrl fetch 并执行 wasm_exec.js', async () => {
    const script = `globalThis.Go = class { constructor() { this.importObject = {} } run() { globalThis.coderMate = { codeToTokens(code) { return { tokens: [[{ text: code, scope: 'default' }]] } } }; return new Promise(() => {}) } }`
    const fetchImpl = vi.fn<typeof fetch>(async (input) => {
      const url = String(input)
      if (url === '/stage-script-exec.js') {
        return new Response(script, { headers: { 'content-type': 'text/javascript' } })
      }
      return new Response(EMPTY_WASM, { headers: { 'content-type': 'text/plain' } })
    })
    const api = await loadCoderMateWasm({
      wasmUrl: '/stage-script.wasm',
      wasmExecUrl: '/stage-script-exec.js',
      fetchImpl
    })
    expect(api.codeToTokens('x', 'javascript').tokens).toHaveLength(1)
    expect(fetchImpl).toHaveBeenCalledWith('/stage-script-exec.js')

    await expect(
      loadCoderMateWasm({
        wasmUrl: '/stage-script-404.wasm',
        wasmExecUrl: '/stage-script-404-exec.js',
        fetchImpl: async () => new Response('missing', { status: 404 })
      })
    ).rejects.toThrow('HTTP 404')
  })
})
