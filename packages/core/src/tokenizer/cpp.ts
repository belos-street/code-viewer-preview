import type { Token } from '../types'
import type { TokenizerInterface, TokenizerFactory } from './types'
import { CTokenizer } from './c'

export class CppTokenizer extends CTokenizer implements TokenizerInterface {
  tokenize(content: string): Token[] {
    return super.tokenize(content)
  }
}

export class CppTokenizerFactory implements TokenizerFactory {
  create(): TokenizerInterface {
    return new CppTokenizer()
  }
}
