import type { Token } from '../types'
import type { TokenizerInterface, TokenizerFactory } from './types'

export class JavaTokenizer implements TokenizerInterface {
  private keywords = [
    'abstract', 'assert', 'boolean', 'break', 'byte', 'case', 'catch', 'char', 'class', 'const',
    'continue', 'default', 'do', 'double', 'else', 'enum', 'extends', 'final', 'finally', 'float',
    'for', 'if', 'implements', 'import', 'instanceof', 'int', 'interface', 'long', 'native', 'new',
    'package', 'private', 'protected', 'public', 'return', 'short', 'static', 'strictfp', 'super', 'switch',
    'synchronized', 'this', 'throw', 'throws', 'transient', 'try', 'void', 'volatile', 'while', 'true', 'false', 'null'
  ]

  tokenize(content: string): Token[] {
    const tokens: Token[] = []
    const regex =
      /(\@[\w\.]+|\/\/.*|\/\*[\s\S]*?\*\/|"(?:\\.|[^"])*"|'(?:\\.|[^'])*'|[\w\.]+|[\(\)\[\]\{\}\;\:\,\.\+\-\*\/\%\!\=\<\>\&\|\^\~\?]|\s+|.)/g
    let match

    while ((match = regex.exec(content)) !== null) {
      const text = match[0]

      if (/^\s+$/.test(text)) {
        tokens.push({ text })
      } else if (/^\@([\w\.]+)$/.test(text)) {
        tokens.push({ text, className: 'token annotation' })
      } else if (/^\/\/.*$/.test(text) || /^\/\*[\s\S]*?\*\/$/.test(text)) {
        tokens.push({ text, className: 'token comment' })
      } else if (/^"(?:\\.|[^"])*"$/.test(text) || /^'(?:\\.|[^'])*'$/.test(text)) {
        tokens.push({ text, className: 'token string' })
      } else if (/^\d+(?:\.\d+)?$/.test(text)) {
        tokens.push({ text, className: 'token number' })
      } else if (this.keywords.includes(text)) {
        tokens.push({ text, className: 'token keyword' })
      } else if (/^[A-Z][\w$]*$/.test(text)) {
        tokens.push({ text, className: 'token class-name' })
      } else if (/^[a-z][\w$]*(?=\s*\()/.test(text)) {
        tokens.push({ text, className: 'token function' })
      } else if (/^[\w\.]+$/.test(text)) {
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

export class JavaTokenizerFactory implements TokenizerFactory {
  create(): TokenizerInterface {
    return new JavaTokenizer()
  }
}
