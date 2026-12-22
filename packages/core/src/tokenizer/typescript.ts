import type { TokenizerInterface, TokenizerFactory } from './types'
import { JavaScriptTokenizer } from './javascript'

const TYPESCRIPT_EXTRA_KEYWORDS = [
  'type',
  'interface',
  'enum',
  'implements',
  'namespace',
  'abstract',
  'declare',
  'public',
  'private',
  'protected',
  'readonly',
  'keyof',
  'infer',
  'override',
  'satisfies'
]

export class TypeScriptTokenizer extends JavaScriptTokenizer implements TokenizerInterface {
  constructor() {
    super(TYPESCRIPT_EXTRA_KEYWORDS)
  }
}

export class TypeScriptTokenizerFactory implements TokenizerFactory {
  create(): TokenizerInterface {
    return new TypeScriptTokenizer()
  }
}
