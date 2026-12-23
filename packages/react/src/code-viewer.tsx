import {
  forwardRef,
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
  useSyncExternalStore,
  type CSSProperties,
  type MouseEvent as ReactMouseEvent,
  type ReactNode
} from 'react'
import {
  CodeViewerTheme,
  EventName,
  createBaseLineViewModel,
  createCodeViewerEngine,
  getLineHeight,
  isAutoBoxHeight,
  shouldRenderLineBox,
  type CodeClickPayload,
  type CodeItemSize,
  type CodeLine,
  type CodeViewerThemeValue,
  type LanguageProps,
  type LineBoxRenderProps,
  type LineMetaUpdate,
  type LineViewModel,
  type Plugin,
  type PluginManager,
  type RawCodeLine,
  type SearchOptions,
  type SearchResult
} from '@belos-street/code-viewer-core'
import { useItemSize, useLineBoxMeasure, useVirtualScroll } from './hooks'
import { renderLine } from './render-line'
import { createCodeClickPayload } from './click-payload'

const EMPTY_CODE: RawCodeLine[] = []
const EMPTY_PLUGINS: Plugin[] = []

export type CodeViewerHandle = {
  pluginManager: PluginManager
  scrollToLine: (lineNumber: number) => void
  search: (options: SearchOptions) => SearchResult[]
  updateLinesMeta: (lineMetas: readonly LineMetaUpdate[]) => Promise<void>
  refresh: () => Promise<void>
}

export type CodeViewerProps = {
  code?: RawCodeLine[]
  plugins?: Plugin[]
  size?: CodeItemSize
  language?: LanguageProps
  theme?: CodeViewerThemeValue
  onCodeClick?: (payload: CodeClickPayload) => void
  renderBox?: (props: LineBoxRenderProps) => ReactNode
}

/** 与 Vue watch(getCodeSnapshot) 对齐的标量与引用浅快照（不深遍历 VNode / ReactNode） */
const getCodeSnapshot = (code: readonly RawCodeLine[]): unknown[] => {
  const snapshot: unknown[] = []
  for (const line of code) {
    snapshot.push(
      line.id,
      line.content,
      line.meta?.boxHeight,
      line.meta?.boxEstimatedHeight,
      line.meta?.boxData,
      line.meta?.boxHeightMultiplier,
      line.meta?.bgColor,
      line.meta?.boxContent,
      line.meta?.columnHighlights,
      Boolean(line.meta?.hideLineNumber),
      Boolean(line.meta?.disableSyntaxHighlight)
    )
  }
  return snapshot
}

const shallowEqualArray = (a: readonly unknown[], b: readonly unknown[]): boolean => {
  if (a.length !== b.length) return false
  for (let i = 0; i < a.length; i++) {
    if (!Object.is(a[i], b[i])) return false
  }
  return true
}

const CodeViewerInner = (props: CodeViewerProps, ref: React.Ref<CodeViewerHandle>) => {
  const {
    code = EMPTY_CODE,
    plugins = EMPTY_PLUGINS,
    size = 'medium',
    language,
    theme = CodeViewerTheme.VSCode,
    onCodeClick,
    renderBox
  } = props

  const [engine] = useState(() => createCodeViewerEngine({ code, language, theme, size }))
  const version = useSyncExternalStore(engine.subscribe, engine.getVersion)

  const { lineHeight, lineFontSize } = useItemSize(size)
  const containerRef = useRef<HTMLDivElement | null>(null)

  const lineBoxMeasure = useLineBoxMeasure((lineId, height) => {
    engine.setMeasuredBoxHeight(lineId, height)
  })

  const codeLines = engine.getCodeLines()
  const {
    visibleLines,
    totalHeight,
    scrollToLine,
    getLineStyle,
    getBoxStyle
  } = useVirtualScroll<CodeLine>({
    containerRef,
    itemHeight: lineHeight,
    items: codeLines,
    version,
    getItemHeight: (line, defaultHeight) =>
      getLineHeight(line, defaultHeight, engine.getMeasuredBoxHeight(line.id)),
    onScroll: (scrollTop, lines) => {
      engine.eventBus.emit(EventName.SCROLL, { scrollTop, visibleLines: lines })
    }
  })

  const latestVisibleLinesRef = useRef(visibleLines)
  latestVisibleLinesRef.current = visibleLines
  const pluginsRef = useRef(plugins)
  pluginsRef.current = plugins
  const initialReadyRef = useRef(false)
  const mountCountRef = useRef(0)

  // 挂载生命周期 + 初始插件安装：延迟到微任务销毁以兼容 React StrictMode 模拟卸载重挂载
  useEffect(() => {
    mountCountRef.current += 1
    let cancelled = false
    void engine.setPlugins(pluginsRef.current).then(() => {
      if (cancelled || mountCountRef.current <= 0) return
      initialReadyRef.current = true
      void engine.processVisibleLines(latestVisibleLinesRef.current)
    })
    return () => {
      cancelled = true
      initialReadyRef.current = false
      mountCountRef.current -= 1
      queueMicrotask(() => {
        if (mountCountRef.current <= 0) void engine.destroy()
      })
    }
  }, [engine])

  // processVisibleLines 非幂等，只在可见行集合变化且初始插件就绪后触发
  const visibleIdsKey = visibleLines.map((line) => line.id).join('\n')
  useEffect(() => {
    if (!initialReadyRef.current) return
    void engine.processVisibleLines(latestVisibleLinesRef.current)
  }, [engine, visibleIdsKey])

  // 浅快照与引用比较驱动 props 同步（plugins 元素引用相等即不重复 setPlugins）
  const prevPropsRef = useRef({
    codeSnapshot: getCodeSnapshot(code),
    language,
    theme,
    size,
    plugins
  })

  useEffect(() => {
    const prev = prevPropsRef.current
    const nextCodeSnapshot = getCodeSnapshot(code)
    if (!shallowEqualArray(prev.codeSnapshot, nextCodeSnapshot)) {
      prev.codeSnapshot = nextCodeSnapshot
      void engine.setCode(code)
    }
    if (prev.language !== language) {
      prev.language = language
      void engine.setLanguage(language)
    }
    if (prev.theme !== theme) {
      prev.theme = theme
      engine.setTheme(theme)
    }
    if (prev.size !== size) {
      prev.size = size
      engine.setSize(size)
    }
    if (!shallowEqualArray(prev.plugins, plugins)) {
      prev.plugins = plugins
      void engine.setPlugins(plugins)
    }
  })

  useImperativeHandle(
    ref,
    () => ({
      pluginManager: engine.pluginManager,
      scrollToLine,
      search: (options: SearchOptions) => engine.search(options),
      updateLinesMeta: (lineMetas: readonly LineMetaUpdate[]) => engine.updateLinesMeta(lineMetas),
      refresh: () => engine.refresh()
    })
  )

  const getLineViewModel = (line: CodeLine): LineViewModel => {
    return engine.getLineViewModel(line.id) ?? createBaseLineViewModel(line)
  }

  const getLineBoxStyle = (line: CodeLine): CSSProperties => {
    if (isAutoBoxHeight(line.meta)) return { height: 'auto' }
    return getBoxStyle(line)
  }

  const getLineBoxRef = (line: CodeLine) => {
    if (!isAutoBoxHeight(line.meta)) return undefined
    return lineBoxMeasure.getBoxRef(line.id)
  }

  const handleContentClick = (event: ReactMouseEvent<HTMLDivElement>) => {
    if (!onCodeClick) return
    const target = event.target as HTMLElement | null
    if (!target) return
    const lineContentEl = target.closest('.line-content') as HTMLElement | null
    const lineEl = target.closest('.view-line') as HTMLElement | null
    if (!lineContentEl || !lineEl) return

    const lineId = lineEl.getAttribute('data-line-id')
    if (!lineId) return
    const line = engine.getCodeLines().find((item) => item.id === lineId)
    if (!line) return

    onCodeClick(createCodeClickPayload(line, engine.getLineViewModel(line.id), lineContentEl, {
      clientX: event.clientX,
      clientY: event.clientY
    }))
  }

  const renderRowContent = (line: CodeLine) => {
    const viewModel = getLineViewModel(line)
    if (isAutoBoxHeight(line.meta)) {
      return renderLine(viewModel, { height: `${lineHeight}px`, flexShrink: 0 })
    }
    return renderLine(viewModel)
  }

  return (
    <div
      className="code-viewer"
      style={{ fontSize: `${lineFontSize}px` }}
      data-theme={theme}
    >
      <div ref={containerRef} className="code-viewer-content">
        <div className="view-scroll-placeholder" style={{ height: `${totalHeight}px` }} />
        <div className="view-lines" onClick={handleContentClick}>
          {visibleLines.map((line) => (
            <div
              key={line.id}
              data-line-id={line.id}
              className="view-line"
              style={getLineStyle(line, line.index - 1)}
            >
              {renderRowContent(line)}
              {shouldRenderLineBox(line, Boolean(renderBox)) ? (
                <div className="line-box" style={getLineBoxStyle(line)} ref={getLineBoxRef(line)}>
                  {line.meta?.boxContent
                    ? (line.meta.boxContent as ReactNode)
                    : renderBox?.({ line, meta: line.meta ?? {}, viewModel: getLineViewModel(line) })}
                </div>
              ) : null}
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}

export const CodeViewer = forwardRef<CodeViewerHandle, CodeViewerProps>(CodeViewerInner)
CodeViewer.displayName = 'CodeViewer'
