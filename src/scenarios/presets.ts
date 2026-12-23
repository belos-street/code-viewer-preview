import type { LanguageProps } from '@belos-street/code-viewer-core'
import type { CodePreset } from './types'

const rawModules = import.meta.glob('../samples/**/*.{js,ts,py,java,go,c,cpp,sh,cs,css,html,json,md,php,rs,sql,yaml}', {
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
  { path: 'javascript/buggy-auth.js', id: 'js-buggy-auth', label: 'JavaScript · 缺陷认证代码', language: 'javascript', fileName: 'buggy-auth.js' },
  { path: 'bash/queue.sh', id: 'bash-queue', label: 'Bash · 任务队列', language: 'bash', fileName: 'queue.sh' },
  { path: 'csharp/Queue.cs', id: 'csharp-queue', label: 'C# · 任务队列', language: 'csharp', fileName: 'Queue.cs' },
  { path: 'css/theme.css', id: 'css-theme', label: 'CSS · 主题样式', language: 'css', fileName: 'theme.css' },
  { path: 'html/index.html', id: 'html-page', label: 'HTML · 页面结构', language: 'html', fileName: 'index.html' },
  { path: 'json/queue.json', id: 'json-config', label: 'JSON · 任务配置', language: 'json', fileName: 'queue.json' },
  { path: 'markdown/README.md', id: 'md-docs', label: 'Markdown · 文档', language: 'markdown', fileName: 'README.md' },
  { path: 'php/queue.php', id: 'php-queue', label: 'PHP · 任务队列', language: 'php', fileName: 'queue.php' },
  { path: 'rust/queue.rs', id: 'rust-queue', label: 'Rust · 任务队列', language: 'rust', fileName: 'queue.rs' },
  { path: 'sql/queue.sql', id: 'sql-queue', label: 'SQL · 任务表', language: 'sql', fileName: 'queue.sql' },
  { path: 'yaml/queue.yaml', id: 'yaml-config', label: 'YAML · 任务配置', language: 'yaml', fileName: 'queue.yaml' }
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

/** 按语言找到默认演示预设（跳过缺陷认证样例，语言切换时优先加载 queue/主题样例） */
export function getPresetByLanguage(language: LanguageProps): CodePreset | undefined {
  return presets.find((preset) => preset.language === language && preset.id !== 'js-buggy-auth')
}

const EXTENSION_LANGUAGE_MAP: Array<{ extensions: string[]; language: LanguageProps }> = [
  { extensions: ['ts', 'tsx', 'mts', 'cts'], language: 'typescript' },
  { extensions: ['js', 'jsx', 'mjs', 'cjs'], language: 'javascript' },
  { extensions: ['py'], language: 'python' },
  { extensions: ['java'], language: 'java' },
  { extensions: ['go'], language: 'go' },
  { extensions: ['c', 'h'], language: 'c' },
  { extensions: ['cpp', 'cc', 'cxx', 'hpp', 'hh'], language: 'cpp' },
  { extensions: ['sh', 'bash'], language: 'bash' },
  { extensions: ['cs'], language: 'csharp' },
  { extensions: ['css'], language: 'css' },
  { extensions: ['html', 'htm'], language: 'html' },
  { extensions: ['json'], language: 'json' },
  { extensions: ['md', 'markdown'], language: 'markdown' },
  { extensions: ['php'], language: 'php' },
  { extensions: ['rs'], language: 'rust' },
  { extensions: ['sql'], language: 'sql' },
  { extensions: ['yaml', 'yml'], language: 'yaml' }
]

export function inferLanguageFromFileName(fileName: string): LanguageProps | undefined {
  const ext = fileName.split('.').pop()?.toLowerCase() ?? ''
  for (const entry of EXTENSION_LANGUAGE_MAP) {
    if (entry.extensions.includes(ext)) return entry.language
  }
  return undefined
}
