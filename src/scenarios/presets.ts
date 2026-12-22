import type { LanguageProps } from '@belos-street/code-viewer-core'
import type { CodePreset } from './types'

const rawModules = import.meta.glob('../samples/**/*.{js,ts,py,java,go,c,cpp}', {
  query: '?raw',
  import: 'default',
  eager: true
}) as Record<string, string>

type PresetMeta = Omit<CodePreset, 'source'> & { path: string }

const PRESET_METAS: PresetMeta[] = [
  { path: 'javascript/queue.js', id: 'js-queue', label: 'JavaScript · 任务队列', language: 'javascript', fileName: 'queue.js' },
  { path: 'typescript/queue.ts', id: 'ts-queue', label: 'TypeScript · 任务队列', language: 'typescript', fileName: 'queue.ts' },
  { path: 'python/queue.py', id: 'py-queue', label: 'Python · 任务队列', language: 'python', fileName: 'queue.py' },
  { path: 'java/JobQueue.java', id: 'java-queue', label: 'Java · 任务队列', language: 'java', fileName: 'JobQueue.java' },
  { path: 'go/queue.go', id: 'go-queue', label: 'Go · 任务队列', language: 'go', fileName: 'queue.go' },
  { path: 'c/queue.c', id: 'c-queue', label: 'C · 任务队列', language: 'c', fileName: 'queue.c' },
  { path: 'cpp/queue.cpp', id: 'cpp-queue', label: 'C++ · 任务队列', language: 'cpp', fileName: 'queue.cpp' },
  { path: 'javascript/buggy-auth.js', id: 'js-buggy-auth', label: 'JavaScript · 缺陷认证代码', language: 'javascript', fileName: 'buggy-auth.js' }
]

export const presets: CodePreset[] = PRESET_METAS.map((meta) => {
  const key = `../samples/${meta.path}`
  const raw = rawModules[key]
  return {
    id: meta.id,
    label: meta.label,
    language: meta.language,
    fileName: meta.fileName,
    source: (typeof raw === 'string' ? raw : '').trimEnd()
  }
}).filter((preset) => preset.source.length > 0)

export function getPresetById(id: string | undefined): CodePreset | undefined {
  return presets.find((preset) => preset.id === id)
}

const EXTENSION_LANGUAGE_MAP: Array<{ extensions: string[]; language: LanguageProps }> = [
  { extensions: ['ts', 'tsx', 'mts', 'cts'], language: 'typescript' },
  { extensions: ['js', 'jsx', 'mjs', 'cjs'], language: 'javascript' },
  { extensions: ['py'], language: 'python' },
  { extensions: ['java'], language: 'java' },
  { extensions: ['go'], language: 'go' },
  { extensions: ['c', 'h'], language: 'c' },
  { extensions: ['cpp', 'cc', 'cxx', 'hpp', 'hh'], language: 'cpp' }
]

export function inferLanguageFromFileName(fileName: string): LanguageProps | undefined {
  const ext = fileName.split('.').pop()?.toLowerCase() ?? ''
  for (const entry of EXTENSION_LANGUAGE_MAP) {
    if (entry.extensions.includes(ext)) return entry.language
  }
  return undefined
}
