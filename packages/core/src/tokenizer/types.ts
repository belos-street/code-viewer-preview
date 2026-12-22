import type { LanguageProps, Token } from '../types'

export interface TokenizerInterface {
  tokenize(content: string): Token[]
}

export interface TokenizerFactory {
  create(): TokenizerInterface
}

export type TokenizerMap = Record<string, TokenizerFactory>

export type TokenizeFunction = (content: string, language?: LanguageProps) => Token[]
