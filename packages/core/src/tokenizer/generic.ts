import type { Token } from '../types'
import type { TokenizerInterface, TokenizerFactory } from './types'

export class GenericTokenizer implements TokenizerInterface {
  tokenize(content: string): Token[] {
    const tokens: Token[] = []
    const regex = /([\\w$]+|[\(\)\[\]\{\}\;\:\,\.]|\s+|.)/g
    let match

    while ((match = regex.exec(content)) !== null) {
      const text = match[0]

      if (/^\s+$/.test(text)) {
        tokens.push({ text })
      } else if (/^[\(\)\[\]\{\}\;\:\,\.]$/.test(text)) {
        tokens.push({ text, className: 'token punctuation' })
      } else {
        tokens.push({ text })
      }
    }

    return tokens
  }
}

export class GenericTokenizerFactory implements TokenizerFactory {
  create(): TokenizerInterface {
    return new GenericTokenizer()
  }
}
