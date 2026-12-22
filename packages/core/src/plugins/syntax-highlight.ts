import type { LanguageProps, Plugin, PluginContext, ProcessedResult, Token } from '../types'
import { tokenizeLine } from '../tokenizer'

export type SyntaxHighlightTokenizeFn = (content: string, language?: LanguageProps) => Token[] | Promise<Token[]>

export interface CreateSyntaxHighlightPluginOptions {
  /** 自定义或异步（如 WASM）分词函数；不传时使用内置 tokenizeLine */
  tokenize?: SyntaxHighlightTokenizeFn
  /** 自定义缓存 key（默认 `${language ?? 'generic'}\0${content}`）；依赖前文状态的分词器可拼入文档版本号 */
  cacheKey?: (content: string, language?: LanguageProps) => string
  /** 注入自定义 tokenize 时插件级 FIFO 缓存上限，默认 2000 */
  maxCacheSize?: number
}

/**
 * 创建语法高亮插件：默认使用内置 tokenizeLine；传入自定义 tokenize 可接入 WASM 等任意分词引擎。
 */
export function createSyntaxHighlightPlugin(options: CreateSyntaxHighlightPluginOptions = {}): Plugin {
  const customTokenize = options.tokenize
  const rawMaxSize = options.maxCacheSize ?? 2000
  const maxCacheSize = Number.isFinite(rawMaxSize) ? Math.max(1, Math.floor(rawMaxSize)) : 2000
  const customCache = new Map<string, Token[]>()

  const getCacheKey = (content: string, language?: LanguageProps): string => {
    if (options.cacheKey) return options.cacheKey(content, language)
    return `${language ?? 'generic'}\0${content}`
  }

  const processWithCustomTokenize = async (context: PluginContext): Promise<ProcessedResult> => {
    const { visibleLines, language } = context
    const processedResult: ProcessedResult = {}
    const customFn = customTokenize as SyntaxHighlightTokenizeFn

    for (const line of visibleLines) {
      if (line.meta?.disableSyntaxHighlight) continue

      const key = getCacheKey(line.content, language)
      let tokens = customCache.get(key)
      if (!tokens) {
        tokens = await customFn(line.content, language)
        if (customCache.size >= maxCacheSize) {
          const oldestKey = customCache.keys().next().value
          if (oldestKey !== undefined) customCache.delete(oldestKey)
        }
        customCache.set(key, tokens)
      }

      processedResult[line.id] = [
        {
          container: 'line-content',
          content: tokens,
          pluginName: 'syntax-highlight'
        }
      ]
    }

    return processedResult
  }

  return {
    name: 'syntax-highlight',
    install() {},
    processedLines(context: PluginContext): ProcessedResult | Promise<ProcessedResult> {
      if (customTokenize) {
        return processWithCustomTokenize(context)
      }

      // 默认内置分词同步快路径，缓存复用 tokenizer 内部实例与行缓存
      const { visibleLines, language } = context
      const processedResult: ProcessedResult = {}
      for (const line of visibleLines) {
        if (line.meta?.disableSyntaxHighlight) continue
        processedResult[line.id] = [
          {
            container: 'line-content',
            content: tokenizeLine(line.content, language),
            pluginName: 'syntax-highlight'
          }
        ]
      }
      return processedResult
    },
    uninstall() {
      customCache.clear()
    }
  }
}

export const SyntaxHighlightPlugin: Plugin = createSyntaxHighlightPlugin()
