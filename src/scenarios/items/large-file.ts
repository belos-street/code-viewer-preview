import { h, type VNode } from 'vue'
import { CodeViewerTheme, type CodeLine } from '@belos-street/code-viewer-core'
import { LineNumberPlugin, SyntaxHighlightPlugin } from '@belos-street/code-viewer/plugin'
import type { CodeViewerScenario } from '../types'

const boxVnodeCache = new WeakMap<CodeLine, VNode>()

/**
 * 为纯 TS 生成的大文件行附加渲染盒子 VNode（仅命中 meta.boxHeight 的行生成 VNode，按行对象缓存引用）。
 */
export function withLargeCodeBoxes(lines: readonly CodeLine[]): CodeLine[] {
  return lines.map((line) => {
    if (!line.meta?.boxHeight) return { ...line }
    let boxVNode = boxVnodeCache.get(line)
    if (!boxVNode) {
      boxVNode = h(
        'div',
        {
          style: {
            height: 'calc(100% - 8px)',
            margin: '4px 12px 4px 3em',
            padding: '0 10px',
            display: 'flex',
            'align-items': 'center',
            'border-radius': '6px',
            'font-size': '12px',
            color: '#38bdf8',
            'background-color': 'rgba(56, 189, 248, 0.10)',
            border: '1px dashed rgba(56, 189, 248, 0.45)'
          }
        },
        String(line.meta.boxLabel ?? `diagnostic #${line.index}`)
      )
      boxVnodeCache.set(line, boxVNode)
    }
    return {
      id: line.id,
      index: line.index,
      content: line.content,
      meta: { ...line.meta, boxContent: boxVNode }
    }
  })
}

export const largeFileUsageSnippet = `import { CodeViewer } from '@belos-street/code-viewer'
import { LineNumberPlugin, SyntaxHighlightPlugin } from '@belos-street/code-viewer/plugin'
import { generateLargeCode } from './fixtures/large-code'

// 固定 seed 确定性生成，50,000 行也只有可视区 + buffer 行进入 DOM
const { rawLines } = generateLargeCode({ count: 50000, seed: 42, boxEvery: 25 })
// 盒子自身高度 meta.boxHeight 为像素值，前缀和虚拟滚动 O(1) 定位、O(log n) 二分查找
`

export const largeFileScenario: CodeViewerScenario = {
  id: 'large-file',
  title: '大文件与可变行高虚拟滚动',
  summary: '1k / 10k / 50k 行确定性生成，混合像素高盒子下仍然 O(1) 定位。',
  description:
    '切换 1k、10k、50k 档位并拖动滚动条或点击「跳到中部 / 底部」，观察 DOM 中 .view-line 数量始终只有几十行，而总高度包含全部行与像素高盒子。',
  tags: ['性能', '虚拟滚动', '大文件'],
  presetId: 'ts-queue',
  language: 'typescript',
  theme: CodeViewerTheme.VSCodeDark,
  size: 'medium',
  plugins: [LineNumberPlugin, SyntaxHighlightPlugin],
  showInPlayground: false,
  usageSnippet: largeFileUsageSnippet
}
