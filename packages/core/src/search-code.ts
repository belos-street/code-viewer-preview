import type { CodeLine } from './types'

/**
 * 搜索选项接口
 */
export interface SearchOptions {
  /** 搜索关键字 */
  keyword: string
  /** 是否使用正则表达式，默认为false */
  useRegex?: boolean
  /** 是否区分大小写，默认为false */
  caseSensitive?: boolean
  /** 是否全字匹配，默认为false */
  wholeWord?: boolean
  /** 是否包含行号信息，默认为true */
  includeLineNumber?: boolean
  /** 最大结果数量，默认不限制 */
  maxResults?: number
}

/**
 * 搜索结果接口
 */
export interface SearchResult {
  /** 匹配的代码行 */
  line: CodeLine
  /** 匹配的位置数组，每个元素是一个[开始位置, 结束位置]的数组 */
  matches: [number, number][]
}

/**
 * 搜索代码行
 */
export function searchCodeLines(codeLines: CodeLine[], options: SearchOptions): SearchResult[] {
  const { keyword, useRegex = false, caseSensitive = false, wholeWord = false, maxResults } = options

  if (!keyword.trim()) {
    return []
  }

  const results: SearchResult[] = []

  let searchRegex: RegExp
  try {
    if (useRegex) {
      const flags = caseSensitive ? 'g' : 'gi'
      searchRegex = new RegExp(keyword, flags)
    } else {
      let pattern = keyword.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
      if (wholeWord) {
        pattern = `\\b${pattern}\\b`
      }
      const flags = caseSensitive ? 'g' : 'gi'
      searchRegex = new RegExp(pattern, flags)
    }
  } catch (error) {
    console.error('Invalid search pattern:', error)
    return []
  }

  for (const line of codeLines) {
    const content = line.content
    const matches: [number, number][] = []

    let match: RegExpExecArray | null
    while ((match = searchRegex.exec(content)) !== null) {
      matches.push([match.index, match.index + match[0].length])

      if (!searchRegex.global) {
        searchRegex.lastIndex = match.index + match[0].length
      }
    }

    if (matches.length > 0) {
      results.push({
        line,
        matches
      })

      if (maxResults !== undefined && results.length >= maxResults) {
        break
      }
    }
  }

  return results
}
