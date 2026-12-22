import type { Token } from '../types'
import type { TokenizerInterface, TokenizerFactory } from './types'

export class JavaScriptTokenizer implements TokenizerInterface {
  private keywords = [
    'var',
    'let',
    'const',
    'function',
    'class',
    'extends',
    'return',
    'if',
    'else',
    'for',
    'while',
    'do',
    'switch',
    'case',
    'default',
    'break',
    'continue',
    'new',
    'try',
    'catch',
    'finally',
    'throw',
    'typeof',
    'instanceof',
    'in',
    'of',
    'delete',
    'void',
    'async',
    'await',
    'yield',
    'import',
    'export',
    'from',
    'as',
    'get',
    'set',
    'static',
    'super',
    'this',
    'null',
    'undefined',
    'true',
    'false'
  ]

  constructor(private readonly extraKeywords: string[] = []) {}

  tokenize(content: string): Token[] {
    const tokens: Token[] = []
    const regex =
      /(\/\/.*|\/\*[\s\S]*?\*\/|"(?:\\.|[^"])*"|'(?:\\.|[^'])*'|`(?:\\.|[^`])*`|[\w$]+|[\(\)\[\]\{\}\;\:\,\.\+\-\*\/\%\!\=\<\>\&\|\^\~\?]|\s+|.)/g
    let match

    while ((match = regex.exec(content)) !== null) {
      const text = match[0]

      if (/^\s+$/.test(text)) {
        tokens.push({ text })
      } else if (/^\/\/.*$/.test(text) || /^\/\*[\s\S]*?\*\/$/.test(text)) {
        tokens.push({ text, className: 'token comment' })
      } else if (/^"(?:\\.|[^"])*"$/.test(text) || /^'(?:\\.|[^'])*'$/.test(text) || /^`(?:\\.|[^`])*`$/.test(text)) {
        tokens.push({ text, className: 'token string' })
      } else if (/^\d+(?:\.\d+)?$/.test(text)) {
        tokens.push({ text, className: 'token number' })
      } else if (this.keywords.includes(text) || this.extraKeywords.includes(text)) {
        tokens.push({ text, className: 'token keyword' })
      } else if (/^[\w$]+$/.test(text) && /^[A-Z]/.test(text)) {
        tokens.push({ text, className: 'token class-name' })
      } else if (/^[\w$]+$/.test(text)) {
        tokens.push({ text, className: 'token identifier' })
      } else if (/^[\(\)\[\]\{\}\;\:\,\.]$/.test(text)) {
        tokens.push({ text, className: 'token punctuation' })
      } else if (/^[\+\-\*\/\%\!\=\<\>\&\|\^\~\?]$/.test(text)) {
        tokens.push({ text, className: 'token operator' })
      } else {
        tokens.push({ text })
      }
    }

    return tokens
  }
}

export class JavaScriptTokenizerFactory implements TokenizerFactory {
  create(): TokenizerInterface {
    return new JavaScriptTokenizer()
  }
}
