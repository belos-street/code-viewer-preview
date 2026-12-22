import type { Token } from '../types'
import type { TokenizerInterface, TokenizerFactory } from './types'
import { JavaScriptTokenizer } from './javascript'

export class TypeScriptTokenizer extends JavaScriptTokenizer implements TokenizerInterface {
  tokenize(content: string): Token[] {
    return super.tokenize(content)
  }
}

export class TypeScriptTokenizerFactory implements TokenizerFactory {
  create(): TokenizerInterface {
    return new TypeScriptTokenizer()
  }
}
