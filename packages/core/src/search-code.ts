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
  /** 是否包含行号信息（保留字段，暂未实现，仅作类型兼容） */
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
export function searchCodeLines(codeLines: readonly CodeLine[], options: SearchOptions): SearchResult[] {
  const { keyword, useRegex = false, caseSensitive = false, wholeWord = false, maxResults } = options

  if (!keyword.trim()) {
    return []
  }
  if (maxResults !== undefined && maxResults <= 0) {
    return []
  }

  const results: SearchResult[] = []

  let searchRegex: RegExp
  try {
    const flags = caseSensitive ? 'g' : 'gi'
    if (useRegex) {
      searchRegex = new RegExp(keyword, flags)
    } else {
      let pattern = keyword.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
      if (wholeWord) {
        pattern = `\\b${pattern}\\b`
      }
      searchRegex = new RegExp(pattern, flags)
    }
  } catch (error) {
    console.error('Invalid search pattern:', error)
    return []
  }

  for (const line of codeLines) {
    const content = line.content
    const matches: [number, number][] = []
    searchRegex.lastIndex = 0

    let match: RegExpExecArray | null
    while ((match = searchRegex.exec(content)) !== null) {
      // 零宽匹配（如 ^、a*）不会推进 lastIndex，需手动后移一位并跳过空结果以防死循环
      if (match[0].length === 0) {
        searchRegex.lastIndex = match.index + 1
        continue
      }
      matches.push([match.index, match.index + match[0].length])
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
