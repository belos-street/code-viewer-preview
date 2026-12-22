import type { Token } from '../types'
import type { TokenizerInterface, TokenizerFactory } from './types'

export class CTokenizer implements TokenizerInterface {
  private keywords = [
    'auto', 'break', 'case', 'char', 'const', 'continue', 'default', 'do', 'double', 'else',
    'enum', 'extern', 'float', 'for', 'goto', 'if', 'int', 'long', 'register', 'return',
    'short', 'signed', 'sizeof', 'static', 'struct', 'switch', 'typedef', 'union', 'unsigned', 'void',
    'volatile', 'while', 'NULL', 'true', 'false'
  ]

  private preprocessor = [
    'include', 'define', 'undef', 'if', 'ifdef', 'ifndef', 'else', 'elif', 'endif', 'line', 'error', 'pragma'
  ]

  constructor(private readonly extraKeywords: string[] = []) {}

  tokenize(content: string): Token[] {
    const tokens: Token[] = []
    const regex =
      /(#[\w]+|\/\/.*|\/\*[\s\S]*?\*\/|"(?:\\.|[^"])*"|'(?:\\.|[^'])*'|\d+(?:\.\d+)?|[\w]+|[\(\)\[\]\{\}\;\:\,\.]|[\+\-\*\/\%\!\=\<\>\&\|\^\~\?]|\s+|.)/g
    let match

    while ((match = regex.exec(content)) !== null) {
      const text = match[0]

      if (/^\s+$/.test(text)) {
        tokens.push({ text })
      } else if (/^#[\w]+$/.test(text)) {
        const directive = text.substring(1)
        if (this.preprocessor.includes(directive)) {
          tokens.push({ text, className: 'token preprocessor' })
        } else {
          tokens.push({ text })
        }
      } else if (/^\/\/.*$/.test(text) || /^\/\*[\s\S]*?\*\/$/.test(text)) {
        tokens.push({ text, className: 'token comment' })
      } else if (/^"(?:\\.|[^"])*"$/.test(text) || /^'(?:\\.|[^'])*'$/.test(text)) {
        tokens.push({ text, className: 'token string' })
      } else if (/^\d+(?:\.\d+)?$/.test(text)) {
        tokens.push({ text, className: 'token number' })
      } else if (this.keywords.includes(text) || this.extraKeywords.includes(text)) {
        tokens.push({ text, className: 'token keyword' })
      } else if (/^[\w]+$/.test(text)) {
        const restContent = content.slice(regex.lastIndex)
        if (/^\s*\(/.test(restContent)) {
          tokens.push({ text, className: 'token function' })
        } else {
          tokens.push({ text, className: 'token identifier' })
        }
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

export class CTokenizerFactory implements TokenizerFactory {
  create(): TokenizerInterface {
    return new CTokenizer()
  }
}
