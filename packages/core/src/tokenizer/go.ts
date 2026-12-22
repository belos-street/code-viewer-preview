import type { Token } from '../types'
import type { TokenizerInterface, TokenizerFactory } from './types'

export class GoTokenizer implements TokenizerInterface {
  private keywords = [
    'break', 'default', 'func', 'interface', 'select', 'case', 'defer', 'go', 'map', 'struct',
    'chan', 'else', 'goto', 'package', 'switch', 'const', 'fallthrough', 'if', 'range', 'type',
    'continue', 'for', 'import', 'return', 'var', 'nil', 'true', 'false'
  ]

  private builtinTypes = [
    'bool', 'byte', 'complex64', 'complex128', 'error', 'float32', 'float64', 'int', 'int8', 'int16',
    'int32', 'int64', 'rune', 'string', 'uint', 'uint8', 'uint16', 'uint32', 'uint64', 'uintptr'
  ]

  private builtinFuncs = [
    'append', 'cap', 'close', 'complex', 'copy', 'delete', 'imag', 'len', 'make', 'new',
    'panic', 'print', 'println', 'real', 'recover'
  ]

  tokenize(content: string): Token[] {
    const tokens: Token[] = []
    const regex =
      /(\/\/.*|\/\*[\s\S]*?\*\/|"(?:\\.|[^"])*"|'(?:\\.|[^'])*'|`(?:\\.|[^`])*`|[\w\.]+|[\(\)\[\]\{\}\;\:\,\.\+\-\*\/\%\!\=\<\>\&\|\^\~\?]|\s+|.)/g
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
      } else if (this.keywords.includes(text)) {
        tokens.push({ text, className: 'token keyword' })
      } else if (this.builtinTypes.includes(text)) {
        tokens.push({ text, className: 'token builtin-type' })
      } else if (this.builtinFuncs.includes(text)) {
        tokens.push({ text, className: 'token builtin' })
      } else if (/^func\s+([\w$]+)/.test(text)) {
        tokens.push({ text, className: 'token function' })
      } else if (/^type\s+([\w$]+)/.test(text)) {
        tokens.push({ text, className: 'token class-name' })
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

export class GoTokenizerFactory implements TokenizerFactory {
  create(): TokenizerInterface {
    return new GoTokenizer()
  }
}
