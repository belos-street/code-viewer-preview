import { CODE_SIZE_MAP, type CodeItemSize } from '@belos-street/code-viewer-core'

export function useItemSize(size: CodeItemSize): { lineHeight: number; lineFontSize: number } {
  const entry = CODE_SIZE_MAP[size] ?? CODE_SIZE_MAP.medium
  return { lineHeight: entry.height, lineFontSize: entry.fontSize }
}
