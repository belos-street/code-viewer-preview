import { computed, toValue, type MaybeRefOrGetter } from 'vue'
import { CODE_SIZE_MAP, type CodeItemSize } from '@belos-street/code-viewer-core'

export type { CodeItemSize }

export function useItemSize(size: MaybeRefOrGetter<CodeItemSize>) {
  const lineHeight = computed(() => CODE_SIZE_MAP[toValue(size)]?.height ?? CODE_SIZE_MAP.medium.height)
  const lineFontSize = computed(() => CODE_SIZE_MAP[toValue(size)]?.fontSize ?? CODE_SIZE_MAP.medium.fontSize)

  return {
    lineHeight,
    lineFontSize
  }
}
