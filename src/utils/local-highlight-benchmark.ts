import type { LanguageProps } from '@belos-street/code-viewer-core'
import {
  CTokenizerFactory,
  CppTokenizerFactory,
  GoTokenizerFactory,
  JavaTokenizerFactory,
  JavaScriptTokenizerFactory,
  PythonTokenizerFactory,
  TypeScriptTokenizerFactory,
  type TokenizerFactory
} from '@belos-street/code-viewer/tokenizer'

const LOCAL_TOKENIZER_FACTORIES: Record<string, TokenizerFactory> = {
  javascript: new JavaScriptTokenizerFactory(),
  typescript: new TypeScriptTokenizerFactory(),
  python: new PythonTokenizerFactory(),
  java: new JavaTokenizerFactory(),
  go: new GoTokenizerFactory(),
  c: new CTokenizerFactory(),
  cpp: new CppTokenizerFactory()
}

/**
 * 用全新本地分词器实例逐行分词（绕开 tokenizeLine 行缓存），返回整文档实测耗时毫秒。
 * 未内置的语种返回 null，调用方不展示耗时而不是给出 0 或估算值。
 */
export function measureLocalJsTokenizeMs(
  lineContents: readonly string[],
  language: LanguageProps | undefined
): number | null {
  const factory = language ? LOCAL_TOKENIZER_FACTORIES[language.toLowerCase()] : undefined
  if (!factory) return null
  const tokenizer = factory.create()
  const start = performance.now()
  for (const content of lineContents) {
    tokenizer.tokenize(content)
  }
  return performance.now() - start
}
