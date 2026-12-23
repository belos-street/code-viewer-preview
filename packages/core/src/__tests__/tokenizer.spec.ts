import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  clearTokenizeCache,
  registerTokenizer,
  tokenizeLine,
  GenericTokenizerFactory,
  JavaScriptTokenizerFactory,
  PythonTokenizerFactory
} from '../tokenizer'
import { JavaScriptTokenizer } from '../tokenizer/javascript'
import type { LanguageProps, Token } from '../types'

const cases: Array<{ language: LanguageProps; code: string; keyword: string }> = [
  { language: 'javascript', code: 'const total = 42;', keyword: 'const' },
  { language: 'typescript', code: 'const count: number = 10;', keyword: 'const' },
  { language: 'python', code: 'def hello(): return None', keyword: 'def' },
  { language: 'java', code: 'public class Main {}', keyword: 'class' },
  { language: 'go', code: 'func main() {}', keyword: 'func' },
  { language: 'c', code: 'int main() { return 0; }', keyword: 'int' },
  { language: 'cpp', code: 'int main() { return 0; }', keyword: 'return' }
]

describe('tokenizer Token[] 与缓存', () => {
  beforeEach(() => {
    clearTokenizeCache()
  })

  afterEach(() => {
    vi.restoreAllMocks()
    clearTokenizeCache()
  })

  it('7 种语言分词返回纯数据 Token[]，文本拼接还原原文且命中预期关键字类名', () => {
    for (const item of cases) {
      const tokens = tokenizeLine(item.code, item.language)
      expect(tokens.length).toBeGreaterThan(0)
      expect(tokens.map((token) => token.text).join('')).toBe(item.code)
      for (const token of tokens) {
        expect(token.text).toBeTypeOf('string')
      }
      const keywordToken = tokens.find((token) => token.text === item.keyword)
      expect(keywordToken?.className).toBe('token keyword')
    }

    const jsComment = tokenizeLine('// note\nconst a = "x"', 'javascript')
    expect(jsComment.find((t) => t.text === '// note')?.className).toBe('token comment')
    expect(jsComment.find((t) => t.text === '"x"')?.className).toBe('token string')
  })

  it('未指定语言或未知语言回退 generic，标点 token 带 punctuation 类名', () => {
    const genericTokens = tokenizeLine('foo, bar;')
    expect(genericTokens.map((t) => t.text).join('')).toBe('foo, bar;')
    expect(genericTokens.filter((t) => t.className === 'token punctuation').length).toBeGreaterThanOrEqual(2)

    const unknown = tokenizeLine('foo, bar;', 'unknown' as LanguageProps)
    expect(unknown).toEqual(genericTokens)
  })

  it('同语言多次 tokenizeLine 只创建一次 tokenizer 实例（跨不同内容复用）', () => {
    const jsCreateSpy = vi.spyOn(JavaScriptTokenizerFactory.prototype, 'create')
    const pyCreateSpy = vi.spyOn(PythonTokenizerFactory.prototype, 'create')

    tokenizeLine('const a = 1', 'javascript')
    tokenizeLine('let b = 2', 'javascript')
    tokenizeLine('function c() {}', 'javascript')
    expect(jsCreateSpy).toHaveBeenCalledTimes(1)
    expect(pyCreateSpy).not.toHaveBeenCalled()

    tokenizeLine('const a = 1', 'python')
    tokenizeLine('print(1)', 'python')
    expect(pyCreateSpy).toHaveBeenCalledTimes(1)
    expect(jsCreateSpy).toHaveBeenCalledTimes(1)
  })

  it('相同 language + content 命中行缓存（tokenize 调用次数不增加且复用同一数组引用）', () => {
    const tokenizeSpy = vi.spyOn(JavaScriptTokenizer.prototype, 'tokenize')
    const first = tokenizeLine('const cached = 1', 'javascript')
    const second = tokenizeLine('const cached = 1', 'javascript')
    expect(tokenizeSpy).toHaveBeenCalledTimes(1)
    expect(second).toBe(first)

    tokenizeLine('const different = 2', 'javascript')
    expect(tokenizeSpy).toHaveBeenCalledTimes(2)
  })

  it('不同 language 相同 content 不串缓存', () => {
    const jsTokens: Token[] = tokenizeLine('const x = 1', 'javascript')
    const pyTokens: Token[] = tokenizeLine('const x = 1', 'python')
    expect(jsTokens.find((t) => t.text === 'const')?.className).toBe('token keyword')
    expect(pyTokens.find((t) => t.text === 'const')?.className).toBe('token identifier')
    expect(pyTokens).not.toBe(jsTokens)
  })

  it('clearTokenizeCache 清空实例与行缓存后重新分词', () => {
    const createSpy = vi.spyOn(JavaScriptTokenizerFactory.prototype, 'create')
    tokenizeLine('const a = 1', 'javascript')
    expect(createSpy).toHaveBeenCalledTimes(1)

    clearTokenizeCache()
    tokenizeLine('const a = 1', 'javascript')
    expect(createSpy).toHaveBeenCalledTimes(2)
  })

  it('行缓存容量上限 2000 按 FIFO 淘汰最旧条目', () => {
    for (let i = 0; i < 2000; i++) {
      tokenizeLine(`const line${i} = ${i}`, 'javascript')
    }

    const tokenizeSpy = vi.spyOn(JavaScriptTokenizer.prototype, 'tokenize')
    tokenizeLine('const line0 = 0', 'javascript')
    expect(tokenizeSpy).not.toHaveBeenCalled()

    tokenizeLine('const overflow = 2001', 'javascript')
    expect(tokenizeSpy).toHaveBeenCalledTimes(1)
    tokenizeSpy.mockClear()

    tokenizeLine('const line1 = 1', 'javascript')
    expect(tokenizeSpy).not.toHaveBeenCalled()

    tokenizeLine('const line0 = 0', 'javascript')
    expect(tokenizeSpy).toHaveBeenCalledTimes(1)
  })

  it('registerTokenizer 注册新语言后 tokenizeLine 使用新引擎而非 generic 兜底', () => {
    const rustTokenize = vi.fn((content: string) => [{ text: content, className: 'token custom-rust' }])
    registerTokenizer('rust', {
      create: () => ({ tokenize: rustTokenize })
    })

    const tokens = tokenizeLine('fn main() {}', 'rust')
    expect(tokens).toEqual([{ text: 'fn main() {}', className: 'token custom-rust' }])
    expect(rustTokenize).toHaveBeenCalledTimes(1)
    expect(rustTokenize).toHaveBeenCalledWith('fn main() {}')
  })

  it('重复 registerTokenizer 替换同语言工厂时清空旧行缓存，clearTokenizeCache 保留已注册映射', () => {
    const firstFn = vi.fn((content: string) => [{ text: `v1:${content}` }])
    const secondFn = vi.fn((content: string) => [{ text: `v2:${content}` }])

    registerTokenizer('mylang', { create: () => ({ tokenize: firstFn }) })
    expect(tokenizeLine('abc', 'mylang')[0].text).toBe('v1:abc')

    registerTokenizer('mylang', { create: () => ({ tokenize: secondFn }) })
    expect(tokenizeLine('abc', 'mylang')[0].text).toBe('v2:abc')
    expect(secondFn).toHaveBeenCalledTimes(1)

    clearTokenizeCache()
    tokenizeLine('abc', 'mylang')
    expect(secondFn).toHaveBeenCalledTimes(2)
    expect(firstFn).toHaveBeenCalledTimes(1)
  })

  it('generic 分词把完整英文标识符作为单个 token 而非逐字符碎片', () => {
    const source = 'helloWorld $name = value'
    const tokens = tokenizeLine(source, 'generic')
    expect(tokens.map((t) => t.text).join('')).toBe(source)
    expect(tokens.find((t) => t.text === 'helloWorld')).toBeDefined()
    expect(tokens.find((t) => t.text === '$name')).toBeDefined()
    expect(tokens.find((t) => t.text === 'value')).toBeDefined()
    expect(tokens.filter((t) => t.text === 'h')).toHaveLength(0)
  })

  it('TypeScript 补充关键字高亮且不影响 JavaScript 同名标识符', () => {
    const tsSource = 'export interface User { readonly id: number } type Alias = User'
    const tsTokens = tokenizeLine(tsSource, 'typescript')
    expect(tsTokens.map((t) => t.text).join('')).toBe(tsSource)
    expect(tsTokens.find((t) => t.text === 'interface')?.className).toBe('token keyword')
    expect(tsTokens.find((t) => t.text === 'readonly')?.className).toBe('token keyword')
    expect(tsTokens.find((t) => t.text === 'type')?.className).toBe('token keyword')

    const jsTokens = tokenizeLine('const interfaceName = 1', 'javascript')
    expect(jsTokens.find((t) => t.text === 'const')?.className).toBe('token keyword')
    const jsPlain = tokenizeLine('interface', 'javascript')
    expect(jsPlain.find((t) => t.text === 'interface')?.className).toBe('token identifier')
  })

  it('C++ 补充关键字高亮并区分字符串与函数名', () => {
    const cppSource = 'namespace demo { class Box { public: void run(); }; }'
    const cppTokens = tokenizeLine(cppSource, 'cpp')
    expect(cppTokens.map((t) => t.text).join('')).toBe(cppSource)
    expect(cppTokens.find((t) => t.text === 'namespace')?.className).toBe('token keyword')
    expect(cppTokens.find((t) => t.text === 'class')?.className).toBe('token keyword')
    expect(cppTokens.find((t) => t.text === 'public')?.className).toBe('token keyword')
    expect(cppTokens.find((t) => t.text === 'run')?.className).toBe('token function')

    const cKeywordLeak = tokenizeLine('class', 'c')
    expect(cKeywordLeak.find((t) => t.text === 'class')?.className).toBe('token identifier')
  })

  it('C 字符串作为整体 token string、关键字优先于函数判断、函数名按后随左括号识别', () => {
    const cSource = '#include <stdio.h>\nconst char* label = "checkpoint"; // 注释\nint queue_push(int item) { return sizeof(item); }'
    const tokens = tokenizeLine(cSource, 'c')
    expect(tokens.map((t) => t.text).join('')).toBe(cSource)
    expect(tokens.find((t) => t.text === '#include')?.className).toBe('token preprocessor')
    expect(tokens.find((t) => t.text === '"checkpoint"')?.className).toBe('token string')
    expect(tokens.filter((t) => t.text === 'checkpoint')).toHaveLength(0)
    expect(tokens.find((t) => t.text === 'int')?.className).toBe('token keyword')
    expect(tokens.find((t) => t.text === 'queue_push')?.className).toBe('token function')
    expect(tokens.find((t) => t.text === 'label')?.className).toBe('token identifier')
    expect(tokens.find((t) => t.text === '// 注释')?.className).toBe('token comment')
    expect(tokens.find((t) => t.text === 'sizeof')?.className).toBe('token keyword')
  })

  it('Go 分词区分内置类型、内置函数、原始字符串、字符字面量与运算符/标点/未识别字符', () => {
    const source = 'package main // 注释\nvar s string = `raw` + \'x\'\nitems := make([]int, 0) @'
    const tokens = tokenizeLine(source, 'go')
    expect(tokens.map((t) => t.text).join('')).toBe(source)
    expect(tokens.find((t) => t.text === 'package')?.className).toBe('token keyword')
    expect(tokens.find((t) => t.text === 'string')?.className).toBe('token builtin-type')
    expect(tokens.find((t) => t.text === 'make')?.className).toBe('token builtin')
    expect(tokens.find((t) => t.text === '`raw`')?.className).toBe('token string')
    expect(tokens.find((t) => t.text === "'x'")?.className).toBe('token string')
    expect(tokens.find((t) => t.text === '// 注释')?.className).toBe('token comment')
    expect(tokens.find((t) => t.text === '0')?.className).toBe('token number')
    expect(tokens.find((t) => t.text === '+')?.className).toBe('token operator')
    expect(tokens.find((t) => t.text === ':')?.className).toBe('token punctuation')
    expect(tokens.find((t) => t.text === '@')?.className).toBeUndefined()
  })

  it('Java 分词区分注解、类名、字符与字符串、注释、数字与标点后未识别字符', () => {
    const source = '@Override\npublic class User { char c = \'A\'; /* doc */ double n = 3.14; @ # }'
    const tokens = tokenizeLine(source, 'java')
    expect(tokens.map((t) => t.text).join('')).toBe(source)
    expect(tokens.find((t) => t.text === '@Override')?.className).toBe('token annotation')
    expect(tokens.find((t) => t.text === 'class')?.className).toBe('token keyword')
    expect(tokens.find((t) => t.text === 'User')?.className).toBe('token class-name')
    expect(tokens.find((t) => t.text === "'A'")?.className).toBe('token string')
    expect(tokens.find((t) => t.text === '/* doc */')?.className).toBe('token comment')
    expect(tokens.find((t) => t.text === '3.14')?.className).toBe('token number')
    expect(tokens.find((t) => t.text === '@')?.className).toBeUndefined()
    expect(tokens.find((t) => t.text === '#')?.className).toBeUndefined()
  })

  it('Python 三引号文档字符串按注释着色，内置函数、标点与未识别符号各自归类', () => {
    const source = '"""模块文档""" # 注释\nitems = [1, 2.5] + list(True) $'
    const tokens = tokenizeLine(source, 'python')
    expect(tokens.map((t) => t.text).join('')).toBe(source)
    expect(tokens.find((t) => t.text === '"""模块文档"""')?.className).toBe('token comment')
    expect(tokens.find((t) => t.text === '# 注释')?.className).toBe('token comment')
    expect(tokens.find((t) => t.text === 'list')?.className).toBe('token builtin')
    expect(tokens.find((t) => t.text === 'True')?.className).toBe('token keyword')
    expect(tokens.find((t) => t.text === '[')?.className).toBe('token punctuation')
    expect(tokens.find((t) => t.text === '+')?.className).toBe('token operator')
    expect(tokens.find((t) => t.text === '$')?.className).toBeUndefined()
  })

  it('C 分词对未知预处理指令、单字符与特殊符号做纯文本兜底，语言大小写归一', () => {
    const source = '#pragma once\n#custom \'c\' ~flag'
    const tokens = tokenizeLine(source, 'C')
    expect(tokens.map((t) => t.text).join('')).toBe(source)
    expect(tokens.find((t) => t.text === '#pragma')?.className).toBe('token preprocessor')
    expect(tokens.find((t) => t.text === '#custom')?.className).toBeUndefined()
    expect(tokens.find((t) => t.text === "'c'")?.className).toBe('token string')
    expect(tokens.find((t) => t.text === '~')?.className).toBe('token operator')
  })

  it('registerTokenizer 语言名按小写归一，空字符串注册到 generic 槽位', () => {
    const custom = vi.fn((content: string) => [{ text: content, className: 'token custom' }])
    registerTokenizer('MyLang', { create: () => ({ tokenize: custom }) })
    const upperTokens = tokenizeLine('abc', 'MYLANG')
    expect(upperTokens[0].className).toBe('token custom')
    expect(custom).toHaveBeenCalledTimes(1)

    const genericCustom = vi.fn((content: string) => [{ text: `g:${content}` }])
    registerTokenizer('', { create: () => ({ tokenize: genericCustom }) })
    expect(tokenizeLine('hello', 'generic')[0].text).toBe('g:hello')
    expect(tokenizeLine('hello', undefined)[0].text).toBe('g:hello')
    expect(genericCustom).toHaveBeenCalledTimes(1)

    registerTokenizer('generic', new GenericTokenizerFactory())
    expect(tokenizeLine('hello,', 'generic')).toEqual([
      { text: 'hello' },
      { text: ',', className: 'token punctuation' }
    ])
  })
})
