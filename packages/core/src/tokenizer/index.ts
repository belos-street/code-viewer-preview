import type { LanguageProps, Token } from '../types'
import type { TokenizerFactory, TokenizerInterface, TokenizerMap, TokenizeFunction } from './types'

import { GenericTokenizerFactory } from './generic'
import { JavaScriptTokenizerFactory } from './javascript'
import { TypeScriptTokenizerFactory } from './typescript'
import { PythonTokenizerFactory } from './python'
import { JavaTokenizerFactory } from './java'
import { GoTokenizerFactory } from './go'
import { CTokenizerFactory } from './c'
import { CppTokenizerFactory } from './cpp'

const tokenizerMap: TokenizerMap = {
  generic: new GenericTokenizerFactory(),
  javascript: new JavaScriptTokenizerFactory(),
  typescript: new TypeScriptTokenizerFactory(),
  python: new PythonTokenizerFactory(),
  java: new JavaTokenizerFactory(),
  go: new GoTokenizerFactory(),
  c: new CTokenizerFactory(),
  cpp: new CppTokenizerFactory()
}

const MAX_TOKEN_CACHE_SIZE = 2000

// 分词器实例按语言复用（分词器内部无跨行可变状态）
const tokenizerInstances = new Map<string, TokenizerInterface>()
// 行级 Token[] 缓存，key 为 `${lang}\0${content}`，超出上限按插入顺序 FIFO 淘汰
const lineTokenCache = new Map<string, Token[]>()

const getTokenizerInstance = (lang: string): TokenizerInterface => {
  const cached = tokenizerInstances.get(lang)
  if (cached) return cached

  const factory = tokenizerMap[lang] || tokenizerMap.generic
  const instance = factory.create()
  tokenizerInstances.set(lang, instance)
  return instance
}

/**
 * 清空分词器实例缓存与行级 Token[] 缓存（仅内部与测试隔离使用，不挂到包根入口）。
 */
/**
 * 注册或替换指定语言的分词器工厂（供自定义语言或外部引擎接入 tokenizeLine 缓存体系）。
 * 注册后清理实例缓存与行缓存避免旧引擎结果残留；clearTokenizeCache 只清缓存不重置已注册映射。
 */
export const registerTokenizer = (language: string, factory: TokenizerFactory): void => {
  const lang = language.toLowerCase() || 'generic'
  tokenizerMap[lang] = factory
  tokenizerInstances.delete(lang)
  lineTokenCache.clear()
}

export const clearTokenizeCache = (): void => {
  tokenizerInstances.clear()
  lineTokenCache.clear()
}

export const tokenizeLine: TokenizeFunction = (content: string, language?: LanguageProps): Token[] => {
  const requestedLang = language?.toLowerCase() || 'generic'
  const lang = tokenizerMap[requestedLang] ? requestedLang : 'generic'
  const cacheKey = `${lang}\0${content}`

  const cached = lineTokenCache.get(cacheKey)
  if (cached) return cached

  const tokens = getTokenizerInstance(lang).tokenize(content)

  if (lineTokenCache.size >= MAX_TOKEN_CACHE_SIZE) {
    const oldestKey = lineTokenCache.keys().next().value
    if (oldestKey !== undefined) {
      lineTokenCache.delete(oldestKey)
    }
  }
  lineTokenCache.set(cacheKey, tokens)
  return tokens
}

export { GenericTokenizerFactory } from './generic'
export { JavaScriptTokenizerFactory } from './javascript'
export { TypeScriptTokenizerFactory } from './typescript'
export { PythonTokenizerFactory } from './python'
export { JavaTokenizerFactory } from './java'
export { GoTokenizerFactory } from './go'
export { CTokenizerFactory } from './c'
export { CppTokenizerFactory } from './cpp'

export * from './types'
