import type { LanguageProps, Token } from '../types'
import type { TokenizerMap, TokenizeFunction } from './types'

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

export const tokenizeLine: TokenizeFunction = (content: string, language?: LanguageProps): Token[] => {
  const lang = language?.toLowerCase() || 'generic'
  const tokenizerFactory = tokenizerMap[lang] || tokenizerMap.generic
  const tokenizer = tokenizerFactory.create()

  return tokenizer.tokenize(content)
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
