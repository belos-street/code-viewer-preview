import type { TokenizerInterface, TokenizerFactory } from './types'
import { CTokenizer } from './c'

const CPP_EXTRA_KEYWORDS = [
  'class',
  'namespace',
  'template',
  'typename',
  'public',
  'private',
  'protected',
  'virtual',
  'new',
  'delete',
  'using',
  'constexpr',
  'nullptr',
  'bool',
  'friend',
  'operator',
  'this',
  'try',
  'catch',
  'throw'
]

export class CppTokenizer extends CTokenizer implements TokenizerInterface {
  constructor() {
    super(CPP_EXTRA_KEYWORDS)
  }
}

export class CppTokenizerFactory implements TokenizerFactory {
  create(): TokenizerInterface {
    return new CppTokenizer()
  }
}
