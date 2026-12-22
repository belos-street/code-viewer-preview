import type { CodeLine } from '@belos-street/code-viewer-core'

export type GenerateLargeCodeOptions = {
  count: number
  seed?: number
  boxEvery?: number
}

export type LargeCodeResult = {
  source: string
  rawLines: CodeLine[]
}

const mulberry32 = (seed: number): (() => number) => {
  let state = seed >>> 0
  return () => {
    state = (state + 0x6d2b79f5) >>> 0
    let t = state
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

const MODULES = ['cache', 'scheduler', 'auth', 'storage', 'metrics', 'queue', 'billing', 'search']
const HANDLERS = ['flushBatch', 'syncShard', 'verifyToken', 'compactIndex', 'recordSpan', 'drainQueue']

const buildLine = (lineNumber: number, rand: () => number): string => {
  const mod = MODULES[Math.floor(rand() * MODULES.length)]
  const handler = HANDLERS[Math.floor(rand() * HANDLERS.length)]
  const bucket = Math.floor(rand() * 32)
  const kind = lineNumber % 8

  switch (kind) {
    case 0:
      return `import { ${handler} } from './modules/${mod}-${bucket}'`
    case 1:
      return `export function ${handler}${lineNumber}(input: string) {`
    case 2:
      return `  const token${lineNumber} = computeDigest('${mod}-shard-${bucket}', ${lineNumber})`
    case 3:
      return `  if (token${lineNumber}.length > ${8 + bucket}) {`
    case 4:
      return `    return runStage('${handler}', ${lineNumber}, ${bucket})`
    case 5:
      return `  }`
    case 6:
      return `  console.info('trace ${mod}', { line: ${lineNumber}, bucket: ${bucket}, ready: true })`
    default:
      return `} // end ${handler} line ${lineNumber} namespace=${mod}-${bucket}`
  }
}

const BOX_HEIGHT_CHOICES = [64, 88, 112]

/**
 * 固定 seed 确定性大文件生成器（纯函数，不依赖 Vue）。
 * 每 boxEvery 行注入一条带像素 boxHeight 的诊断盒子 meta，其余行不带 boxHeight。
 */
export function generateLargeCode(options: GenerateLargeCodeOptions): LargeCodeResult {
  const count = Number.isFinite(options.count) ? Math.max(0, Math.floor(options.count)) : 0
  const seed = options.seed ?? 42
  const boxEvery = options.boxEvery ?? 25
  const safeBoxEvery = Number.isFinite(boxEvery) ? Math.floor(boxEvery) : 25

  const rand = mulberry32(seed)
  const rawLines: CodeLine[] = Array.from({ length: count }, (_, i) => {
    const index = i + 1
    const line: CodeLine = {
      id: `line-${index}`,
      index,
      content: buildLine(index, rand)
    }
    if (safeBoxEvery > 0 && index % safeBoxEvery === 0) {
      const boxHeight = BOX_HEIGHT_CHOICES[Math.floor(rand() * BOX_HEIGHT_CHOICES.length)]
      line.meta = {
        boxHeight,
        boxLabel: `调用栈诊断 #${index} · trace ${modTrace(index)} · 耗时 ${12 + (index % 37)}ms`
      }
    }
    return line
  })

  return {
    source: rawLines.map((line) => line.content).join('\n'),
    rawLines
  }
}

const modTrace = (index: number): string => `${(index * 2654435761) >>> 0}`.slice(0, 8)
