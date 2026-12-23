import type { Token } from '../types'

/** coder-mate WASM 返回的原始 token（不含主题内联样式；col 为 UTF-8 字节偏移） */
export interface CoderMateWasmToken {
  text: string
  scope: string
  line?: number
  col?: readonly [number, number]
}

/** scope 前缀到 code-viewer 内置 .token.* 类名的映射表（按顺序匹配首个前缀） */
const SCOPE_CLASS_RULES: ReadonlyArray<readonly [string, string]> = [
  ['comment.', 'token comment'],
  ['keyword.', 'token keyword'],
  ['string.', 'token string'],
  ['constant.numeric.', 'token number'],
  ['constant.language.boolean.', 'token boolean'],
  ['constant.language.', 'token keyword'],
  ['constant.', 'token number'],
  ['variable.identifier.', 'token identifier'],
  ['variable.', 'token variable'],
  ['entity.name.function.', 'token function'],
  ['entity.name.tag.', 'token tag'],
  ['entity.name.macro.', 'token function'],
  ['entity.name.', 'token class-name'],
  ['entity.other.attribute-name.', 'token attr-name'],
  ['entity.other.', 'token property'],
  ['support.function.', 'token function'],
  ['support.', 'token class-name'],
  ['operator.', 'token operator'],
  ['punctuation.', 'token punctuation'],
  ['meta.decorator.', 'token function'],
  ['meta.annotation.', 'token function'],
  ['meta.preprocessor.', 'token keyword'],
  ['meta.attribute.', 'token attr-name'],
  ['meta.tag.', 'token tag'],
  ['meta.structure.', 'token punctuation'],
  ['markup.heading.', 'token keyword'],
  ['markup.quote.', 'token comment'],
  ['markup.strikethrough.', 'token comment'],
  ['markup.link.url.', 'token string'],
  ['markup.reference.link.url.', 'token string'],
  ['markup.image.', 'token string'],
  ['markup.link.label.', 'token identifier'],
  ['markup.reference.link.label.', 'token identifier'],
  ['markup.link.punctuation.', 'token punctuation'],
  ['markup.hr.', 'token punctuation'],
  ['markup.list.', 'token punctuation'],
  ['markup.table.separator.', 'token punctuation'],
  ['markup.task.', 'token keyword'],
  ['markup.code.', 'token string'],
  ['markup.fenced-code.', 'token string'],
  ['markup.inline.raw.', 'token string'],
  ['markup.', 'token identifier']
]

/**
 * 把 coder-mate 的 scope 映射为 code-viewer 内置 token 类名。
 * 映射到 className 后主题切换只靠 CSS 变量换色，无需重新分词；default / text.plain / 未知 scope 返回 undefined。
 */
export function mapCoderMateScopeToClassName(scope: string | undefined): string | undefined {
  if (!scope || scope === 'default' || scope.startsWith('text.plain')) return undefined
  for (const [prefix, className] of SCOPE_CLASS_RULES) {
    if (scope.startsWith(prefix)) return className
  }
  return undefined
}

/** 末尾独立换行 token（"\\n" 或 "\\r\\n"）剔除后的内容 token 列表 */
const stripTrailingNewlineToken = (tokens: readonly CoderMateWasmToken[]): readonly CoderMateWasmToken[] => {
  if (tokens.length === 0) return tokens
  const lastText = tokens[tokens.length - 1].text
  if (lastText === '\n' || lastText === '\r\n') return tokens.slice(0, -1)
  return tokens
}

/**
 * 把 coder-mate 单行原始 token 映射为 code-viewer Token[]：
 * 先剔除行尾独立换行 token，再校验拼接文本与 line.content 完全一致；
 * 不一致（如空行缺失行数据、 CRLF 边界差异）时安全回退为整行纯文本 token，避免列高亮与点击列错位。
 */
export function mapCoderMateTokensToLineTokens(tokens: readonly CoderMateWasmToken[] | undefined, content: string): Token[] {
  if (!tokens || tokens.length === 0) {
    return content === '' ? [] : [{ text: content }]
  }
  const contentTokens = stripTrailingNewlineToken(tokens)
  const joined = contentTokens.map((token) => token.text).join('')
  if (joined !== content) {
    return content === '' ? [] : [{ text: content }]
  }
  return contentTokens.map((token) => {
    const className = mapCoderMateScopeToClassName(token.scope)
    const mapped: Token = { text: token.text }
    if (className) mapped.className = className
    if (token.scope) mapped.data = { scope: token.scope }
    return mapped
  })
}
