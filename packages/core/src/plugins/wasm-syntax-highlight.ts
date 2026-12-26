import type { Plugin, PluginContext, ProcessedResult, Token } from '../types'
import { tokenizeLine } from '../tokenizer'
import type { SyntaxHighlightTokenizeFn } from './syntax-highlight'
import { mapCoderMateTokensToLineTokens, type CoderMateWasmToken } from './coder-mate-scope'

export type CoderMateWasmTokenRow = readonly CoderMateWasmToken[]

export interface CoderMateWasmTokenizeResult {
  tokens?: CoderMateWasmTokenRow[]
  error?: string
}

export interface CoderMateWasmLanguageInfo {
  id: string
  aliases?: string[]
}

/** coder-mate WASM 全局对象 coderMate 的最小调用契约 */
export interface CoderMateWasmEngine {
  codeToTokens(code: string, lang: string): CoderMateWasmTokenizeResult
  getLanguages?: () => CoderMateWasmLanguageInfo[]
}

export type CoderMateWasmLoader = () => Promise<CoderMateWasmEngine>

export interface CoderMateWasmLoadOptions {
  /** coder-mate.wasm 地址，默认 'coder-mate.wasm' */
  wasmUrl?: string
  /** 与编译 .wasm 匹配的 wasm_exec.js 地址，默认 'wasm_exec.js' */
  wasmExecUrl?: string
  /** 自定义 wasm_exec.js 加载（默认 fetch + new Function 执行 wasmExecUrl），测试或 CSP 受限环境可注入 */
  loadWasmExec?: () => Promise<void>
  /** 自定义 fetch（默认 globalThis.fetch） */
  fetchImpl?: typeof fetch
  /** 加载超时毫秒，默认 15000 */
  timeoutMs?: number
}

export type WasmHighlightPhase = 'idle' | 'loading' | 'wasm' | 'local-js'

export interface WasmHighlightStatus {
  phase: WasmHighlightPhase
  /** 降级原因（phase === 'local-js' 且 WASM 不可用时提供） */
  reason?: string
  /** 最近一次 WASM 初始化耗时（毫秒） */
  initDurationMs?: number
  /** 最近一次 WASM 整文档分词耗时（毫秒） */
  tokenizeDurationMs?: number
}

export interface CreateWasmSyntaxHighlightPluginOptions {
  /** coder-mate.wasm 地址（默认 'coder-mate.wasm'，相对当前页面） */
  wasmUrl?: string
  /** 与编译 .wasm 匹配的 wasm_exec.js 地址（默认 'wasm_exec.js'） */
  wasmExecUrl?: string
  /** 自定义 wasm_exec.js 加载（默认 fetch + new Function 执行 wasmExecUrl，避免 Vite 拦截 public 资源为模块） */
  loadWasmExec?: () => Promise<void>
  /** 自定义 fetch（默认 globalThis.fetch） */
  fetchImpl?: typeof fetch
  /** 加载超时毫秒，默认 15000 */
  timeoutMs?: number
  /** 自定义 WASM 加载器（返回 codeToTokens 实现）；传入后忽略 wasmUrl / wasmExecUrl */
  loader?: CoderMateWasmLoader
  /** 降级时使用的本地分词函数，默认内置 tokenizeLine */
  fallbackTokenize?: SyntaxHighlightTokenizeFn
  /** 文档级 LRU 缓存上限（按「语言 + 全文 hash」缓存整文档分词结果），默认 8 */
  maxCacheSize?: number
  /** 文档总字符数超过该值时跳过 WASM 整文档分词并降级本地 JS；默认不限制 */
  maxDocumentLength?: number
  /** 引擎状态变化回调（加载中 / WASM 生效 / 降级本地 JS 与耗时） */
  onStatusChange?: (status: WasmHighlightStatus) => void
}

const DEFAULT_WASM_URL = 'coder-mate.wasm'
const DEFAULT_WASM_EXEC_URL = 'wasm_exec.js'
const DEFAULT_LOAD_TIMEOUT_MS = 15000
const DEFAULT_MAX_CACHE_SIZE = 8

interface GoRuntime {
  importObject: WebAssembly.Imports
  run(instance: WebAssembly.Instance): Promise<void>
}

interface GoRuntimeConstructor {
  new (): GoRuntime
}

type CoderMateWasmHost = typeof globalThis & {
  Go?: unknown
  coderMate?: unknown
}

const getHost = (): CoderMateWasmHost => globalThis as CoderMateWasmHost
const now = (): number => performance.now()

const normalizeTimeoutMs = (value: number | undefined): number => {
  if (value === undefined) return DEFAULT_LOAD_TIMEOUT_MS
  if (!Number.isFinite(value) || value <= 0) return DEFAULT_LOAD_TIMEOUT_MS
  return value
}

const normalizeMaxDocumentLength = (value: number | undefined): number | undefined => {
  if (value === undefined || !Number.isFinite(value) || value <= 0) return undefined
  return Math.floor(value)
}

const withTimeout = <T>(promise: Promise<T>, timeoutMs: number, label: string): Promise<T> =>
  new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => {
      reject(new Error(`${label}超时（${timeoutMs} ms）`))
    }, timeoutMs)
    promise.then(
      (value) => {
        clearTimeout(timer)
        resolve(value)
      },
      (error: unknown) => {
        clearTimeout(timer)
        reject(error)
      }
    )
  })

const describeError = (error: unknown): string => {
  if (error instanceof Error) return error.message
  return String(error)
}

const readGoConstructor = (): GoRuntimeConstructor | undefined => {
  const ctor = getHost().Go
  if (typeof ctor !== 'function') return undefined
  return ctor as GoRuntimeConstructor
}

const readCoderMateApi = (): CoderMateWasmEngine | undefined => {
  const api = getHost().coderMate
  if (!api || typeof api !== 'object') return undefined
  const candidate = api as Partial<CoderMateWasmEngine>
  if (typeof candidate.codeToTokens !== 'function') return undefined
  return candidate as CoderMateWasmEngine
}

// go.run 同步执行 Go main()（Go 1.26）；若未来改为微任务后置，等待一个微任务后再检查
const waitForCoderMateApi = async (): Promise<CoderMateWasmEngine> => {
  const immediate = readCoderMateApi()
  if (immediate) return immediate
  await Promise.resolve()
  const deferred = readCoderMateApi()
  if (deferred) return deferred
  throw new Error('coder-mate WASM 未导出 coderMate.codeToTokens（请确认 wasm_exec.js 与 .wasm 版本匹配）')
}

const instantiateWasm = async (response: Response, importObject: WebAssembly.Imports): Promise<WebAssembly.Instance> => {
  const contentType = response.headers.get('content-type') ?? ''
  if (typeof WebAssembly.instantiateStreaming === 'function' && contentType.includes('application/wasm')) {
    try {
      const result = await WebAssembly.instantiateStreaming(response, importObject)
      return result.instance
    } catch {
      // 流式实例化失败（如代理改写了响应体）时回退 arrayBuffer 再试一次
    }
  }
  const buffer = await response.arrayBuffer()
  const result = await WebAssembly.instantiate(buffer, importObject)
  return result.instance
}

interface NormalizedLoadOptions extends CoderMateWasmLoadOptions {
  wasmUrl: string
  wasmExecUrl: string
}

// wasm_exec.js 会把 Go 构造函数挂到 globalThis.Go；用 fetch + new Function 在全局作用域执行，
// 避免 Vite 将 public 下资源按模块导入拦截（也保持 Core 不触碰 DOM）。
const loadWasmExecScript = async (url: string, fetchImpl?: typeof fetch): Promise<void> => {
  const fetcher = fetchImpl ?? globalThis.fetch
  if (typeof fetcher !== 'function') {
    throw new Error('当前环境缺少 fetch，无法加载 wasm_exec.js')
  }
  const response = await fetcher(url)
  if (!response.ok) {
    throw new Error(`加载 ${url} 失败：HTTP ${response.status}`)
  }
  const source = await response.text()
  const runScript = new Function(source)
  runScript()
}

const instantiateCoderMateWasm = async (options: NormalizedLoadOptions): Promise<CoderMateWasmEngine> => {
  if (!readGoConstructor()) {
    if (options.loadWasmExec) {
      await options.loadWasmExec()
    } else {
      await loadWasmExecScript(options.wasmExecUrl, options.fetchImpl)
    }
  }
  const GoCtor = readGoConstructor()
  if (!GoCtor) {
    throw new Error('wasm_exec.js 未注册全局 Go 构造函数（请确认 wasmExecUrl 与 .wasm 工具链版本匹配）')
  }
  const fetchImpl = options.fetchImpl ?? globalThis.fetch
  if (typeof fetchImpl !== 'function') {
    throw new Error('当前环境缺少 fetch，无法加载 coder-mate.wasm')
  }
  const go = new GoCtor()
  const response = await fetchImpl(options.wasmUrl)
  if (!response.ok) {
    throw new Error(`加载 ${options.wasmUrl} 失败：HTTP ${response.status}`)
  }
  const instance = await instantiateWasm(response, go.importObject)
  // go.run 在 Go 程序退出前不会 resolve，不能 await 阻塞初始化
  void Promise.resolve(go.run(instance)).catch(() => undefined)
  return waitForCoderMateApi()
}

const engineCache = new Map<string, Promise<CoderMateWasmEngine>>()

/**
 * 加载 coder-mate WASM 并返回全局 coderMate 对象：模块级单例 Promise 缓存（按 URL 组合去重），
 * 失败后移除缓存以便下次调用重试；wasm_exec.js 与 .wasm 必须来自同一 Go 工具链版本。
 */
export function loadCoderMateWasm(options: CoderMateWasmLoadOptions = {}): Promise<CoderMateWasmEngine> {
  const wasmUrl = options.wasmUrl ?? DEFAULT_WASM_URL
  const wasmExecUrl = options.wasmExecUrl ?? DEFAULT_WASM_EXEC_URL
  const timeoutMs = normalizeTimeoutMs(options.timeoutMs)
  const cacheKey = `${wasmExecUrl}\0${wasmUrl}`
  const cached = engineCache.get(cacheKey)
  if (cached) return cached

  const loading = withTimeout(
    instantiateCoderMateWasm({ ...options, wasmUrl, wasmExecUrl }),
    timeoutMs,
    'coder-mate WASM 加载'
  )
  engineCache.set(cacheKey, loading)
  loading.catch(() => {
    if (engineCache.get(cacheKey) === loading) engineCache.delete(cacheKey)
  })
  return loading
}

const hashCode = (input: string): string => {
  let hash = 0x811c9dc5
  for (let index = 0; index < input.length; index += 1) {
    hash ^= input.charCodeAt(index)
    hash = Math.imul(hash, 0x01000193)
  }
  return (hash >>> 0).toString(16)
}

const createDocCacheKey = (languageId: string, code: string): string => `${languageId}\0${code.length}:${hashCode(code)}`

const statusSignature = (status: WasmHighlightStatus): string =>
  `${status.phase}|${status.reason ?? ''}|${status.initDurationMs ?? ''}|${status.tokenizeDurationMs ?? ''}`

/**
 * 创建 coder-mate WASM 语法高亮插件（name 恒为 'syntax-highlight'，替换而非并存于 :plugins 数组）。
 *
 * 与逐行 tokenize 的工厂不同：WASM 引擎带跨行 FSM 状态（多行注释 / 跨行字符串），
 * 因此按 context.codeLines 整文档拼接一次分词，再按 line.index 切片映射到可见行；
 * 整文档结果按「语言 + 全文 hash」做有上限的 LRU 缓存，切换 theme 不重新分词。
 * 加载失败、超时、返回 { error } 或异常时自动降级到本地 JS 分词（默认 tokenizeLine），
 * 并通过 onStatusChange 可观测地上报当前引擎与耗时。
 */
export function createWasmSyntaxHighlightPlugin(options: CreateWasmSyntaxHighlightPluginOptions = {}): Plugin {
  const rawMaxSize = options.maxCacheSize ?? DEFAULT_MAX_CACHE_SIZE
  const maxCacheSize = Number.isFinite(rawMaxSize) ? Math.max(1, Math.floor(rawMaxSize)) : DEFAULT_MAX_CACHE_SIZE
  const timeoutMs = normalizeTimeoutMs(options.timeoutMs)
  const maxDocumentLength = normalizeMaxDocumentLength(options.maxDocumentLength)
  const fallbackTokenize: SyntaxHighlightTokenizeFn = options.fallbackTokenize ?? tokenizeLine

  const docCache = new Map<string, CoderMateWasmTokenRow[]>()
  // 已从 WASM 收到 { error } 的语言：记住原因，避免同一语言反复调用 WASM 报错
  const failedLanguages = new Map<string, string>()
  let generation = 0
  let loadedEngine: CoderMateWasmEngine | null = null
  let loadingPromise: Promise<{ ok: true; engine: CoderMateWasmEngine } | { ok: false; error: string }> | null = null
  let loadFailure: string | null = null
  let initDurationMs: number | undefined
  let tokenizeDurationMs: number | undefined
  let lastEmittedSignature: string | null = null
  let status: WasmHighlightStatus = { phase: 'idle' }
  // engine 只在 setCode 时替换 codeLines 数组引用，语言或数组引用不变时复用全文与 docKey
  let cachedDocSource: {
    codeLines: PluginContext['codeLines']
    languageId: string
    fullCode: string
    docKey: string
  } | null = null

  const setStatus = (next: WasmHighlightStatus): void => {
    status = next
    const signature = statusSignature(next)
    if (signature === lastEmittedSignature) return
    lastEmittedSignature = signature
    options.onStatusChange?.(status)
  }

  const resetState = (): void => {
    generation += 1
    docCache.clear()
    failedLanguages.clear()
    loadedEngine = null
    loadingPromise = null
    loadFailure = null
    initDurationMs = undefined
    tokenizeDurationMs = undefined
    cachedDocSource = null
  }

  const resolveLoader = (): CoderMateWasmLoader => {
    if (options.loader) return options.loader
    const loadOptions: CoderMateWasmLoadOptions = {
      wasmUrl: options.wasmUrl ?? DEFAULT_WASM_URL,
      wasmExecUrl: options.wasmExecUrl ?? DEFAULT_WASM_EXEC_URL,
      timeoutMs,
      ...(options.loadWasmExec ? { loadWasmExec: options.loadWasmExec } : {}),
      ...(options.fetchImpl ? { fetchImpl: options.fetchImpl } : {})
    }
    return () => loadCoderMateWasm(loadOptions)
  }

  const ensureLoaded = (): Promise<{ ok: true; engine: CoderMateWasmEngine } | { ok: false; error: string }> => {
    if (loadedEngine) return Promise.resolve({ ok: true, engine: loadedEngine })
    if (loadFailure) return Promise.resolve({ ok: false, error: loadFailure })
    if (loadingPromise) return loadingPromise

    const gen = generation
    const loadStart = now()
    setStatus({ phase: 'loading' })
    const loader = resolveLoader()
    loadingPromise = withTimeout(Promise.resolve().then(() => loader()), timeoutMs, 'coder-mate WASM 加载')
      .then<{ ok: true; engine: CoderMateWasmEngine } | { ok: false; error: string }>((engine) => {
        if (gen !== generation) return { ok: false, error: '插件已卸载' }
        initDurationMs = now() - loadStart
        loadedEngine = engine
        setStatus({ phase: 'wasm', initDurationMs, tokenizeDurationMs })
        return { ok: true, engine }
      })
      .catch((error: unknown) => {
        const message = `coder-mate WASM 加载失败：${describeError(error)}`
        if (gen === generation) {
          initDurationMs = now() - loadStart
          loadFailure = message
          setStatus({ phase: 'local-js', reason: message, initDurationMs })
        }
        return { ok: false, error: message }
      })
    return loadingPromise
  }

  const readDocCache = (key: string): CoderMateWasmTokenRow[] | undefined => {
    const cached = docCache.get(key)
    if (!cached) return undefined
    docCache.delete(key)
    docCache.set(key, cached)
    return cached
  }

  const writeDocCache = (key: string, rows: CoderMateWasmTokenRow[]): void => {
    docCache.delete(key)
    while (docCache.size >= maxCacheSize) {
      const oldestKey = docCache.keys().next().value
      if (oldestKey === undefined) break
      docCache.delete(oldestKey)
    }
    docCache.set(key, rows)
  }

  const runFallback = async (
    context: PluginContext,
    startGeneration: number,
    reason?: string
  ): Promise<ProcessedResult> => {
    if (startGeneration !== generation) return {}
    if (reason !== undefined) {
      setStatus({ phase: 'local-js', reason, initDurationMs })
    }
    const result: ProcessedResult = {}
    for (const line of context.visibleLines) {
      if (line.meta?.disableSyntaxHighlight) continue
      const tokens: Token[] = await fallbackTokenize(line.content, context.language)
      result[line.id] = [{ container: 'line-content', content: tokens, pluginName: 'syntax-highlight' }]
    }
    return result
  }

  const processedLines = async (context: PluginContext): Promise<ProcessedResult> => {
    const startGeneration = generation
    const languageId = context.language?.toLowerCase() ?? ''

    if (!languageId) {
      return runFallback(context, startGeneration, '未指定语言，无法使用 coder-mate WASM')
    }

    if (
      !cachedDocSource ||
      cachedDocSource.codeLines !== context.codeLines ||
      cachedDocSource.languageId !== languageId
    ) {
      const fullCode = context.codeLines.map((line) => line.content).join('\n')
      cachedDocSource = {
        codeLines: context.codeLines,
        languageId,
        fullCode,
        docKey: createDocCacheKey(languageId, fullCode)
      }
    }
    const { fullCode, docKey } = cachedDocSource
    if (maxDocumentLength !== undefined && fullCode.length > maxDocumentLength) {
      return runFallback(
        context,
        startGeneration,
        `文档字符数 ${fullCode.length} 超过 maxDocumentLength=${maxDocumentLength}，已降级本地 JS`
      )
    }

    const loadedOutcome = loadedEngine
      ? { ok: true as const, engine: loadedEngine }
      : await ensureLoaded()
    if (startGeneration !== generation) return {}
    if (!loadedOutcome.ok) {
      return runFallback(context, startGeneration, loadedOutcome.error)
    }
    const engine = loadedOutcome.engine

    const cachedLanguageError = failedLanguages.get(languageId)
    if (cachedLanguageError !== undefined) {
      return runFallback(context, startGeneration, cachedLanguageError)
    }

    let rows = readDocCache(docKey)

    if (!rows) {
      const tokenizeStart = now()
      let tokenizeError: string | undefined
      try {
        const response = engine.codeToTokens(fullCode, languageId)
        if (response.error) {
          tokenizeError = `coder-mate WASM 分词失败：${response.error}`
          failedLanguages.set(languageId, tokenizeError)
        } else if (!Array.isArray(response.tokens)) {
          tokenizeError = 'coder-mate WASM 未返回 tokens'
        } else {
          tokenizeDurationMs = now() - tokenizeStart
          rows = response.tokens
          writeDocCache(docKey, rows)
        }
      } catch (error) {
        tokenizeError = `coder-mate WASM 分词异常：${describeError(error)}`
      }

      if (!rows) {
        return runFallback(context, startGeneration, tokenizeError ?? 'coder-mate WASM 分词失败')
      }
    }

    setStatus({ phase: 'wasm', initDurationMs, tokenizeDurationMs })

    const result: ProcessedResult = {}
    for (const line of context.visibleLines) {
      if (line.meta?.disableSyntaxHighlight) continue
      const row = rows[line.index - 1]
      result[line.id] = [
        {
          container: 'line-content',
          content: mapCoderMateTokensToLineTokens(row, line.content),
          pluginName: 'syntax-highlight'
        }
      ]
    }
    return result
  }

  return {
    name: 'syntax-highlight',
    install() {
      resetState()
      void ensureLoaded()
    },
    uninstall() {
      resetState()
      setStatus({ phase: 'idle' })
    },
    processedLines
  }
}
