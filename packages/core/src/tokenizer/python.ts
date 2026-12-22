import type { Token } from '../types'
import type { TokenizerInterface, TokenizerFactory } from './types'

export class PythonTokenizer implements TokenizerInterface {
  private keywords = [
    'and', 'as', 'assert', 'async', 'await', 'break', 'class', 'continue', 'def', 'del',
    'elif', 'else', 'except', 'False', 'finally', 'for', 'from', 'global', 'if', 'import',
    'in', 'is', 'lambda', 'None', 'nonlocal', 'not', 'or', 'pass', 'raise', 'return', 'True',
    'try', 'while', 'with', 'yield'
  ]

  private builtins = [
    'abs', 'all', 'any', 'bin', 'bool', 'bytearray', 'bytes', 'chr', 'classmethod', 'compile',
    'complex', 'dict', 'dir', 'divmod', 'enumerate', 'eval', 'exec', 'filter', 'float', 'format',
    'frozenset', 'getattr', 'globals', 'hasattr', 'hash', 'help', 'hex', 'id', 'input', 'int',
    'isinstance', 'issubclass', 'iter', 'len', 'list', 'locals', 'map', 'max', 'memoryview', 'min',
    'next', 'object', 'oct', 'open', 'ord', 'pow', 'print', 'property', 'range', 'repr', 'reversed',
    'round', 'set', 'setattr', 'slice', 'sorted', 'staticmethod', 'str', 'sum', 'super', 'tuple',
    'type', 'vars', 'zip'
  ]

  tokenize(content: string): Token[] {
    const tokens: Token[] = []
    const regex =
      /(#.*|"""[\s\S]*?"""|'''[\s\S]*?'''|"(?:\\.|[^"])*"|'(?:\\.|[^'])*'|[\w\.]+|[\(\)\[\]\{\}\;\:\,\.\+\-\*\/\%\!\=\<\>\&\|\^\~\?]|\s+|.)/g
    let match

    while ((match = regex.exec(content)) !== null) {
      const text = match[0]

      if (/^\s+$/.test(text)) {
        tokens.push({ text })
      } else if (/^#.*$/.test(text) || /^"""[\s\S]*?"""$/.test(text) || /^'''[\s\S]*?'''$/.test(text)) {
        tokens.push({ text, className: 'token comment' })
      } else if (/^"(?:\\.|[^"])*"$/.test(text) || /^'(?:\\.|[^'])*'$/.test(text)) {
        tokens.push({ text, className: 'token string' })
      } else if (/^\d+(?:\.\d+)?$/.test(text)) {
        tokens.push({ text, className: 'token number' })
      } else if (this.keywords.includes(text)) {
        tokens.push({ text, className: 'token keyword' })
      } else if (this.builtins.includes(text)) {
        tokens.push({ text, className: 'token builtin' })
      } else if (/^def\s+([\w_]+)/.test(text)) {
        tokens.push({ text, className: 'token function' })
      } else if (/^class\s+([\w_]+)/.test(text)) {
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

export class PythonTokenizerFactory implements TokenizerFactory {
  create(): TokenizerInterface {
    return new PythonTokenizer()
  }
}
