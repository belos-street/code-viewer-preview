<script setup lang="ts">
import { computed, ref } from 'vue'
import { CodeViewer, CodeViewerTheme, type RawCodeLine } from '@belos-street/code-viewer'
import { LineNumberPlugin, SyntaxHighlightPlugin } from '@belos-street/code-viewer/plugin'
import { estimateCodeFrameHeight, toSnippetLines } from '../utils/code-lines'

const docPlugins = [LineNumberPlugin, SyntaxHighlightPlugin]
const framework = ref<'vue' | 'react'>('vue')

const installRaw = `pnpm add @belos-street/code-viewer

# 代码中或入口文件引入两份 CSS：
# import '@belos-street/code-viewer/style.css'
# import '@belos-street/code-viewer/plugin/style.css'`
const installCode = toSnippetLines(installRaw)
const reactInstallCode = toSnippetLines(`# React 本地包已在 packages/react 实现；npm 尚未发布，发布后用下方命令安装\npnpm add @belos-street/code-viewer-react react\n\nimport '@belos-street/code-viewer-react/style.css'\nimport '@belos-street/code-viewer-react/plugin/style.css'`)

const vueQuickStart = `<script setup lang="ts">
import { ref } from 'vue'
import { CodeViewer, CodeViewerTheme } from '@belos-street/code-viewer'
import { LineNumberPlugin, SyntaxHighlightPlugin } from '@belos-street/code-viewer/plugin'

const code = ref([
  { id: 'l1', content: 'const greeting = "Hello, code-viewer"' },
  { id: 'l2', content: 'console.log(greeting)' }
])
const plugins = [LineNumberPlugin, SyntaxHighlightPlugin]
<\/script>

<template>
  <div style="height: 320px">
    <CodeViewer :code="code" :plugins="plugins" language="javascript" :theme="CodeViewerTheme.VSCodeDark" />
  </div>
</template>`

const reactQuickStart = `// React 包已发布（1.1.0），与 Vue 共享同一 Core 与插件
import { useRef } from 'react'
import { CodeViewer, CodeViewerTheme, type CodeViewerHandle } from '@belos-street/code-viewer-react'
import { LineNumberPlugin, SyntaxHighlightPlugin } from '@belos-street/code-viewer-react/plugin'

const code = [
  { id: 'l1', content: 'const greeting = "Hello, code-viewer"' },
  { id: 'l2', content: 'console.log(greeting)' }
]
const plugins = [LineNumberPlugin, SyntaxHighlightPlugin]

export function Demo() {
  const viewerRef = useRef<CodeViewerHandle>(null)
  return (
    <div style={{ height: 320 }}>
      <CodeViewer
        ref={viewerRef}
        code={code}
        plugins={plugins}
        language="javascript"
        theme={CodeViewerTheme.VSCodeDark}
      />
    </div>
  )
}`

const pluginGuideSnippet = `import type { Plugin, ProcessedResult } from '@belos-street/code-viewer'

export function createTodoHighlightPlugin(): Plugin {
  return {
    name: 'todo-highlight',
    install() {},                       // 支持 async install，适合预热资源
    uninstall() {},                     // 清理插件自己的缓存 / 定时器
    processedLines(context): ProcessedResult {
      const result: ProcessedResult = {}
      // context.visibleLines 是未命中行缓存的纯数组，直接遍历（不写 .value）
      for (const line of context.visibleLines) {
        const idx = line.content.indexOf('TODO')
        if (idx === -1) continue
        result[line.id] = [
          {
            container: 'view-line-content',
            style: { backgroundColor: 'rgba(245,158,11,0.10)' },
            pluginName: 'todo-highlight'
          },
          {
            container: 'line-content',
            // 不传 content，只传 columnHighlights：保留语法高亮并叠加列高亮
            columnHighlights: [{ startColumn: idx, endColumn: idx + 4, style: { backgroundColor: 'rgba(245,158,11,0.38)' } }],
            pluginName: 'todo-highlight'
          }
        ]
      }
      return result
    }
  }
}`

const dynamicPluginSnippet = `// 声明式：<CodeViewer :plugins="[myPlugin]" /> 数组变化自动装卸并刷新
// 命令式：直接通过暴露的 pluginManager 装卸，视图同样自动重算（Vue / React 通用）
const pm = viewerRef.value?.pluginManager // React 中为 viewerRef.current.pluginManager
await pm?.registerPlugin(createTodoHighlightPlugin())
await pm?.uninstallPlugin('todo-highlight')

// 插件间自定义通信推荐用工厂闭包回调，类型安全且不污染事件总线：
const plugin = createMyPlugin({
  onApplyFix: (findingId: string) => console.log('apply fix for', findingId)
})
// context.eventBus 是强类型 mitt 实例，只接受 EventName 中的 5 个内置事件键`

const customThemeSnippet = `/* 方式 A：覆盖内置主题 CSS 变量（外层 class 隔离，不影响其他查看器） */
.my-skin .code-viewer[data-theme='vscode-dark'] {
  --code-viewer-bg-color: #1a1b26;        /* 外壳背景变量 */
  --code-viewer-border-color: #2f354d;    /* 边框变量 */
  --code-viewer-text-color: #c0caf5;      /* 文字变量 */
}
.my-skin .code-viewer[data-theme='vscode-dark'] .token {
  --keyword-color: #bb9af7;               /* token 变量 */
  --string-color: #9ece6a;
  --comment-color: #565f89;
  --function-color: #7aa2f7;
}

/* 方式 B：自定义字符串 data-theme（theme 类型已支持任意字符串） */
/* <CodeViewer theme="my-solarized" ... /> */
[data-theme='my-solarized'] {
  --code-viewer-bg-color: #fdf6e3;
  --code-viewer-text-color: #657b83;
}
[data-theme='my-solarized'] .token {
  --keyword-color: #859900;
  --string-color: #2aa198;
}`

const clickFloatSnippet = `<script setup lang="ts">
import { reactive } from 'vue'
import { CodeViewer, type CodeClickPayload } from '@belos-street/code-viewer'

const pop = reactive({ visible: false, x: 0, y: 0, label: '' })

const onCodeClick = (payload: CodeClickPayload) => {
  pop.label = payload.matchedRange
    ? payload.content.slice(payload.matchedRange.startColumn, payload.matchedRange.endColumn)
    : 'L' + payload.lineNumber + ':' + (payload.column + 1)
  pop.x = payload.position.x + 12
  pop.y = payload.position.y + 12
  pop.visible = true
}
<\/script>

<template>
  <div style="height: 320px">
    <CodeViewer :code="code" :plugins="plugins" @code-click="onCodeClick" />
  </div>
  <Teleport to="body">
    <div v-if="pop.visible" :style="{ position: 'fixed', left: pop.x + 'px', top: pop.y + 'px', zIndex: 9999 }">
      {{ pop.label }}
      <button type="button" @click="pop.visible = false">关闭</button>
    </div>
  </Teleport>
</template>`

const reactClickSnippet = `// React 中对应同一个 CodeClickPayload，通过 onCodeClick prop 接收
function FindingDemo() {
  const [pop, setPop] = useState<{ x: number; y: number; label: string } | null>(null)
  return (
    <>
      <div style={{ height: 320 }}>
        <CodeViewer
          code={code}
          plugins={plugins}
          onCodeClick={(p: CodeClickPayload) => setPop({ x: p.position.x + 12, y: p.position.y + 12, label: p.content })}
        />
      </div>
      {pop && createPortal(<div style={{ position: 'fixed', left: pop.x, top: pop.y }}>{pop.label}</div>, document.body)}
    </>
  )
}`

const wasmSnippet = `import { registerTokenizer as registerSyncTokenizer } from '@belos-street/code-viewer/tokenizer'
import { createWasmSyntaxHighlightPlugin } from '@belos-street/code-viewer/plugins'
import { LineNumberPlugin } from '@belos-street/code-viewer/plugin'

// A. 同步自定义语言：注册进 tokenizer 缓存体系后直接用内置高亮插件 + language="mylang"
registerSyncTokenizer('mylang', { create: () => ({ tokenize: (text) => [{ text, className: 'token keyword' }] }) })

// B. 接入 coder-mate-core WASM（Playground 默认引擎）：先执行 pnpm sync:wasm 把 .wasm 与匹配的 wasm_exec.js 生成到 public/wasm/（不入库）
//    工厂返回的插件 name 恒为 'syntax-highlight'：替换 :plugins 中的内置 SyntaxHighlightPlugin（同名互斥）；加载失败自动降级本地 JS
export const WasmHighlightPlugin = createWasmSyntaxHighlightPlugin({
  wasmUrl: '/code-viewer-preview/wasm/coder-mate.wasm',
  wasmExecUrl: '/code-viewer-preview/wasm/wasm_exec.js',
  onStatusChange(status) {
    // phase: 'loading' | 'wasm' | 'local-js'；降级时 reason 给出原因，另有 initDurationMs / tokenizeDurationMs 实测耗时
    console.log(status.phase, status.initDurationMs, status.tokenizeDurationMs, status.reason)
  }
})

export const plugins = [LineNumberPlugin, WasmHighlightPlugin]
// 优先用 codeToTokensChunk 按可见分块懒加载（默认每块 100 行），块间传递 FSM 状态保留跨行注释 / 字符串；
// 远距离跳转先乐观渲染，前驱状态确认后自动校正；加载失败、超时或返回 { error } 自动降级内置 tokenizeLine，
// token 只映射 .token.* 类名并附带 data-scope，切换主题不重新分词`

const declarativeBoxVueSnippet = `<script setup lang="ts">
import { computed, ref } from 'vue'
import { CodeViewer, type RawCodeLine } from '@belos-street/code-viewer'
import { ColumnHighlightPlugin, LineBgColorPlugin, LineNumberPlugin, SyntaxHighlightPlugin } from '@belos-street/code-viewer/plugin'

interface Finding {
  id: string
  title: string
  suggestion: string
}

const source = ref("const TOKEN = 'admin123'\\nconsole.log(TOKEN)")
const plugins = [LineNumberPlugin, SyntaxHighlightPlugin, ColumnHighlightPlugin, LineBgColorPlugin]

// 纯数据构建：把缺陷数组放进 meta.boxData，列高亮 / 背景色也是纯数据（零 h()）
const code = computed<RawCodeLine[]>(() =>
  source.value.split('\\n').map((content, index) => {
    const target = 'TOKEN'
    const start = content.indexOf(target)
    if (start === -1) return { id: 'l' + (index + 1), content }
    const end = start + target.length
    const boxData: Finding[] = [{ id: 'f1', title: '硬编码标识符 ' + target, suggestion: '改为配置项注入' }]
    return {
      id: 'l' + (index + 1),
      content,
      meta: {
        boxData,
        boxHeight: 'auto',
        columnHighlights: [{ startColumn: start, endColumn: end, style: { backgroundColor: 'rgba(239,68,68,0.3)' } }]
      }
    }
  })
)

const isFindingList = (v: unknown): v is Finding[] =>
  Array.isArray(v) && v.every((x) => typeof x === 'object' && x !== null && 'suggestion' in x)
<\/script>

<template>
  <div style="height: 360px">
    <CodeViewer :code="code" :plugins="plugins" language="javascript" theme="vscode-dark">
      <template #line-box="{ meta }">
        <div v-if="isFindingList(meta.boxData)" class="finding-box">
          <div v-for="item in meta.boxData" :key="item.id" class="finding-item">
            <strong>{{ item.title }}</strong>
            <span>修复建议：{{ item.suggestion }}</span>
          </div>
        </div>
      </template>
    </CodeViewer>
  </div>
</template>`

const declarativeBoxReactSnippet = `// React 包已实现该契约（已随 1.1.0 发布到 npm）：renderBox 与 Vue #line-box 入参同为 LineBoxRenderProps
import { useMemo } from 'react'
import { CodeViewer, type LineBoxRenderProps, type RawCodeLine } from '@belos-street/code-viewer-react'
import { ColumnHighlightPlugin, LineBgColorPlugin, LineNumberPlugin, SyntaxHighlightPlugin } from '@belos-street/code-viewer-react/plugin'

interface Finding {
  id: string
  title: string
  suggestion: string
}

const plugins = [LineNumberPlugin, SyntaxHighlightPlugin, ColumnHighlightPlugin, LineBgColorPlugin]

const isFindingList = (v: unknown): v is Finding[] =>
  Array.isArray(v) && v.every((x) => typeof x === 'object' && x !== null && 'suggestion' in x)

export function FindingViewer() {
  const code = useMemo<RawCodeLine[]>(() => {
    const line = "const TOKEN = 'admin123'"
    const start = line.indexOf('TOKEN')
    return [
      {
        id: 'l1',
        content: line,
        meta: {
          boxData: [{ id: 'f1', title: '硬编码标识符 TOKEN', suggestion: '改为配置项注入' }],
          boxHeight: 'auto',
          columnHighlights: [{ startColumn: start, endColumn: start + 5, style: { backgroundColor: 'rgba(239,68,68,0.3)' } }]
        }
      }
    ]
  }, [])

  // 直接返回 JSX 节点（声明式），盒子高度由框架自动测量
  const renderBox = ({ meta }: LineBoxRenderProps) => {
    if (!isFindingList(meta.boxData)) return null
    return (
      <div style={{ display: 'grid', gap: 6, padding: 8 }}>
        {meta.boxData.map((item) => (
          <div key={item.id} style={{ padding: 8, borderLeft: '3px solid #dc2626' }}>
            <strong>{item.title}</strong>
            <div>{item.suggestion}</div>
          </div>
        ))}
      </div>
    )
  }

  return (
    <div style={{ height: 360 }}>
      <CodeViewer code={code} plugins={plugins} language="javascript" theme="vscode-dark" renderBox={renderBox} />
    </div>
  )
}`

const themes = [
  { value: 'vscode', label: 'VS Code', mode: '浅色' },
  { value: 'dracula', label: 'Dracula', mode: '浅色' },
  { value: 'eva', label: 'Eva', mode: '浅色' },
  { value: 'github', label: 'GitHub', mode: '浅色' },
  { value: 'vscode-dark', label: 'VS Code Dark', mode: '暗色' },
  { value: 'dracula-dark', label: 'Dracula Dark', mode: '暗色' },
  { value: 'eva-dark', label: 'Eva Dark', mode: '暗色' },
  { value: 'github-dark', label: 'GitHub Dark', mode: '暗色' },
  { value: 'cm-dark-plus', label: 'Dark+ (coder-mate)', mode: '暗色' },
  { value: 'cm-github-light', label: 'GitHub Light (coder-mate)', mode: '浅色' },
  { value: 'cm-dracula', label: 'Dracula (coder-mate)', mode: '暗色' },
  { value: 'cm-one-dark-pro', label: 'One Dark Pro (coder-mate)', mode: '暗色' },
  { value: 'cm-nord', label: 'Nord (coder-mate)', mode: '暗色' },
  { value: 'cm-monokai', label: 'Monokai (coder-mate)', mode: '暗色' },
  { value: 'cm-material-ocean', label: 'Material Ocean (coder-mate)', mode: '暗色' },
  { value: 'cm-tokyo-night', label: 'Tokyo Night (coder-mate)', mode: '暗色' },
  { value: 'cm-solarized-dark', label: 'Solarized Dark (coder-mate)', mode: '暗色' },
  { value: 'cm-solarized-light', label: 'Solarized Light (coder-mate)', mode: '浅色' }
]

const migrationPoints = [
  '导入路径：统一使用 @belos-street/code-viewer（或 Core 包 @belos-street/code-viewer-core）及其子路径，不再使用仓库内部目录别名。',
  '样式引入：显式 import style.css 与 plugin/style.css 两份 CSS。',
  '插件上下文：行数组改为只读纯数组快照（去掉 Ref 包装与 .value 访问）。',
  '插件返回：ProcessedItem.content 为 string | Token[] 纯数据；行下方盒子推荐纯数据 meta.boxData 搭配声明式插槽（Vue）/ renderBox（React）与自动测高，也兼容 meta.boxContent + 固定像素 boxHeight。',
  '行缓存与重算：Engine / LineProcessor 管理缓存失效与异步代次；切换 theme 靠 CSS 变量换色不重新分词。',
  '组件事件与暴露：新增原生 code-click 事件；实例暴露 pluginManager、scrollToLine、search、updateLinesMeta、refresh 五项。'
]

type DocBlock = {
  id: string
  title: string
  paragraphs: string[]
  bullets?: string[]
  code?: RawCodeLine[]
  reactCode?: RawCodeLine[]
  height: string
  reactHeight?: string
  coreShared?: boolean
}

const blocks: DocBlock[] = [
  {
    id: 'install',
    title: '1. 安装与样式引入',
    paragraphs: [
      'Vue 3 使用 @belos-street/code-viewer（自动带入 Core 依赖），并显式引入 style.css（外壳与 18 套主题变量、虚拟滚动样式）和 plugin/style.css（token 配色、行号、列高亮）。',
      '子路径：/plugins 导出 4 个内置插件与 createSyntaxHighlightPlugin；/tokenizer 导出 tokenizeLine 与 registerTokenizer；/plugin 保留兼容同时导出两者。'
    ],
    code: installCode,
    reactCode: reactInstallCode,
    height: estimateCodeFrameHeight(installRaw)
  },
  {
    id: 'quickstart',
    title: '2. 30 秒上手',
    paragraphs: [
      'CodeViewer 是受控组件：传 code 数组（{ id, content, meta? }）与 plugins，外层容器给定明确高度（组件自身 height: 100%）。'
    ],
    code: toSnippetLines(vueQuickStart),
    reactCode: toSnippetLines(reactQuickStart),
    height: estimateCodeFrameHeight(vueQuickStart, 620),
    reactHeight: estimateCodeFrameHeight(reactQuickStart, 620)
  },
  {
    id: 'plugin-dev',
    title: '3. 自定义插件：纯数据契约与合并规则（Core 通用）',
    paragraphs: [
      '插件实现 name / install / uninstall / processedLines；processedLines 支持同步或 Promise 异步返回。context.visibleLines 只包含本次未命中缓存的可见行（纯数组，不要写 .value）。'
    ],
    bullets: [
      "container: 'view-line-content' → style 浅合并到行外层样式（适合行背景色）。",
      "container: 'line-number' → content !== undefined 时更新行号文本。",
      "container: 'line-content' → 仅当 content !== undefined 时覆盖行内容（会覆盖语法高亮 Token！）；只传 columnHighlights 不传 content 即可在语法高亮上叠加列高亮。",
      '合并按 plugins 数组顺序执行；卸载插件后该行自动重建基础视图模型，不会残留旧行号或背景。'
    ],
    code: toSnippetLines(pluginGuideSnippet),
    height: estimateCodeFrameHeight(pluginGuideSnippet),
    coreShared: true
  },
  {
    id: 'plugin-dynamic',
    title: '4. 动态挂载插件与插件间通信（Core 通用）',
    paragraphs: [
      '直接通过 pluginManager.registerPlugin / uninstallPlugin 装卸插件时，Core Engine 会自动失效缓存并刷新当前视图。context.eventBus 只支持 5 个内置 EventName 事件键，自定义业务回调请用插件工厂参数闭包传入。'
    ],
    code: toSnippetLines(dynamicPluginSnippet),
    height: estimateCodeFrameHeight(dynamicPluginSnippet),
    coreShared: true
  },
  {
    id: 'declarative-box',
    title: '5. 声明式行盒子与缺陷标注（免 h()、自动测高）',
    paragraphs: [
      '推荐声明式做法：业务层只把纯数据（如缺陷数组）放进行 meta.boxData，列高亮与行背景仍走 columnHighlights / bgColor，完全不需要 import h()。',
      '渲染侧 Vue 用 #line-box 插槽、React 用 renderBox prop，两者入参同为 Core 类型 LineBoxRenderProps（{ line, meta, viewModel? }），直接写普通模板或 JSX。',
      '自动高度：boxHeight 设为 \'auto\'（有 boxData 而未给数字高度时默认自动）时，适配层用 ResizeObserver 测量 .line-box 真实高度并写入 engine.setMeasuredBoxHeight，Core 前缀和自动更新后续行 top 与总高，内容变多、容器变窄换行都不会重叠。首帧未测前用 boxEstimatedHeight（默认 defaultHeight × 3）占位。',
      '优先级与兼容：显式 meta.boxContent（VNode / ReactNode）优先于插槽 / renderBox；显式数字 boxHeight 保持固定像素高度不做测量。'
    ],
    bullets: [
      'Core 共享纯函数：shouldRenderLineBox(line, hasRenderer) 判断该行是否启用盒子区域，isAutoBoxHeight(meta) 判断是否走自动测量，getLineHeight(line, defaultHeight, measuredBoxHeight?) 计算行总高。',
      'Vue 适配层通过函数 ref（按 lineId 稳定复用）+ ResizeObserver 自动测量并在卸载时 disconnect；无 ResizeObserver 环境回退 updated 同步测量。',
      'React 适配契约（本地包已在 packages/react 实现，目标 v1.1）：renderBox?: (props: LineBoxRenderProps) => ReactNode，用 useLayoutEffect + ResizeObserver 调同一个 engine.setMeasuredBoxHeight，DOM class 与 Vue 完全一致，复用同一套样式。',
      '插槽里的业务样式写在当前 SFC 内（作用域插槽内容受当前组件 scoped CSS 约束），或显式 import 自己的卡片组件在模板里引用。'
    ],
    code: toSnippetLines(declarativeBoxVueSnippet),
    reactCode: toSnippetLines(declarativeBoxReactSnippet),
    height: estimateCodeFrameHeight(declarativeBoxVueSnippet, 620),
    reactHeight: estimateCodeFrameHeight(declarativeBoxReactSnippet, 620),
    coreShared: true
  },
  {
    id: 'custom-theme',
    title: '6. 自定义主题（Core CSS 变量通用）',
    paragraphs: [
      '内置主题切换只改根元素 data-theme 并换 CSS 变量，不重新分词。两种方式：覆盖内置主题变量（零类型断言），或直接传自定义字符串 theme（theme 类型已支持 CodeViewerTheme | string）。',
      'token 变量清单：--keyword-color / --string-color / --comment-color / --number-color / --class-name-color / --function-color / --identifier-color / --punctuation-color / --operator-color / --regex-color / --boolean-color / --variable-color / --property-color / --tag-color / --attr-name-color / --attr-value-color / --namespace-color。'
    ],
    code: toSnippetLines(customThemeSnippet),
    height: estimateCodeFrameHeight(customThemeSnippet),
    coreShared: true
  },
  {
    id: 'code-click',
    title: '7. 点击代码列词：code-click 与自定义浮窗',
    paragraphs: [
      '点击代码文本（.line-content）触发 code-click，payload 为 CodeClickPayload：{ lineId, lineNumber, column, content, matchedRange?, position: { x, y }, meta? }。',
      'position 为视口坐标可直接做 fixed 定位；meta 原样透传行 meta（可把 findingId 等业务数据放在 meta 里随点击带回）；命中列高亮区间时 matchedRange 给出精确区间。点击行号不触发。'
    ],
    code: toSnippetLines(clickFloatSnippet),
    reactCode: toSnippetLines(reactClickSnippet),
    height: estimateCodeFrameHeight(clickFloatSnippet),
    reactHeight: estimateCodeFrameHeight(reactClickSnippet)
  },
  {
    id: 'wasm-engine',
    title: '8. 自定义分词与接入 WASM 高亮引擎（Core 通用）',
    paragraphs: [
      '同步自定义语言用 registerTokenizer 注册进分词缓存体系；接入 coder-mate-core WASM 用 createWasmSyntaxHighlightPlugin（也可用 createSyntaxHighlightPlugin 注入任意异步 tokenize），替换掉 :plugins 中的内置 SyntaxHighlightPlugin（同名互斥）。',
      'WASM 入口支持 wasmUrl / wasmExecUrl / loader 注入：优先调用 codeToTokensChunk 按可见行所在分块懒加载（chunkSize 默认 100 行），块间传递 FSM 结束状态保留跨行注释 / 跨行字符串，分块行数据做 LRU 缓存（maxChunkCacheSize 默认 16）并独立保留状态链；远距离跳转到未分词分块时先按初始状态乐观渲染，待前驱分块状态确认后自动升级或失效重算。仅提供 codeToTokens 的旧版/自定义引擎退回整文档分词 + 按行切片 + 文档级 LRU（maxCacheSize 默认 8 个文档）。加载失败、超时、返回 { error } 或异常时自动降级内置 tokenizeLine，并通过 onStatusChange 暴露引擎状态与耗时。coder-mate 支持 17 种语言（7 种本地 JS 内置 + bash / csharp / css / html / json / markdown / php / rust / sql / yaml 10 种扩展），Playground 语言下拉与预设已列出全部 17 种；本地 JS 选中扩展语种时会提示已回退 generic。Playground 在未修改的预设示例上切换语言下拉会自动加载对应语言预设并同步编辑器文件名与语言标签，编辑/上传自定义代码后仅切换高亮语言并保留内容。Playground 默认使用 coder-mate WASM，可切换本地 JS 对比耗时；WASM 缺失或加载失败自动降级本地 JS。'
    ],
    code: toSnippetLines(wasmSnippet),
    height: estimateCodeFrameHeight(wasmSnippet),
    coreShared: true
  }
]

const activeBlocks = computed(() =>
  blocks.map((block) => ({
    ...block,
    activeCode: framework.value === 'react' && block.reactCode ? block.reactCode : block.code ?? [],
    activeHeight: framework.value === 'react' && block.reactHeight ? block.reactHeight : block.height
  }))
)

const scrollToDoc = (id: string) => {
  const el = document.getElementById(id)
  el?.scrollIntoView({ behavior: 'smooth', block: 'start' })
}

const tocItems = [
  ...blocks.map((item) => ({ id: item.id, title: item.title })),
  { id: 'themes', title: '9. 内置主题（18 套）' },
  { id: 'migration', title: '10. v0.1 → v1.0 迁移说明' },
  { id: 'performance', title: '11. 性能实测（大文件虚拟滚动）' }
]
</script>

<template>
  <div class="docs-page">
    <div class="docs-topbar cv-card">
      <div>
        <h1 class="docs-page-title">使用与扩展文档</h1>
        <p class="docs-topbar-sub">标记「Core 通用」的章节（插件、主题、WASM 引擎）在 Vue 与 React 中完全通用；框架代码片段随右侧切换。</p>
      </div>
      <div class="framework-switch" role="group" aria-label="选择文档目标框架">
        <button
          type="button"
          class="cv-btn"
          :class="{ 'cv-btn-active': framework === 'vue' }"
          :aria-pressed="framework === 'vue'"
          data-doc-framework="vue"
          @click="framework = 'vue'"
        >
          Vue 3（当前）
        </button>
        <button
          type="button"
          class="cv-btn"
          :class="{ 'cv-btn-active': framework === 'react' }"
          :aria-pressed="framework === 'react'"
          data-doc-framework="react"
          @click="framework = 'react'"
        >
          React（v1.1 本地包）
        </button>
      </div>
    </div>

    <div v-if="framework === 'react'" class="react-preview-banner" role="note">
      React 薄适配包已在 packages/react 实现并通过测试与 tgz 安装冒烟（npm 尚未发布）：Props / 暴露方法 / 事件 payload 与下方示例一致，Core 插件与主题 CSS 完全共享。
    </div>

    <div class="docs-layout">
      <aside class="docs-toc cv-card" aria-label="文档目录">
        <strong class="toc-heading">目录</strong>
        <a v-for="item in tocItems" :key="item.id" :href="`#${item.id}`" class="toc-link" @click.prevent="scrollToDoc(item.id)">
          {{ item.title }}
        </a>
      </aside>

      <div class="docs-content">
        <section v-for="section in activeBlocks" :id="section.id" :key="section.id" class="doc-section cv-card">
          <div class="doc-heading-row">
            <h2 class="doc-heading">{{ section.title }}</h2>
            <span v-if="section.coreShared" class="core-tag">Core 通用</span>
          </div>
          <p v-for="(paragraph, index) in section.paragraphs" :key="index" class="doc-p">{{ paragraph }}</p>
          <ul v-if="section.bullets" class="doc-bullets">
            <li v-for="bullet in section.bullets" :key="bullet">{{ bullet }}</li>
          </ul>
          <div class="cv-code-frame doc-code-frame" :style="{ height: section.activeHeight }">
            <CodeViewer
              :code="section.activeCode"
              language="typescript"
              :theme="CodeViewerTheme.VSCodeDark"
              :plugins="docPlugins"
            />
          </div>
        </section>

        <section id="themes" class="doc-section cv-card">
          <h2 class="doc-heading">9. 内置主题（18 套：8 套通用 + 10 套 coder-mate 配套主题）</h2>
          <p class="doc-p">
            通过 theme 传入 CodeViewerTheme 枚举或字符串值。外壳变量已收口到 Core style.css，即使不安装 SyntaxHighlightPlugin，切换 18 套主题外壳背景、边框与文字色仍然正确。其中 10 套 coder-mate 配套主题（data-theme 以 cm- 前缀，与 coder-mate-core 调色板对齐）在 WASM 与本地 JS 引擎下均生效。
          </p>
          <div class="theme-grid">
            <div v-for="item in themes" :key="item.value" class="theme-chip">
              <code>{{ item.value }}</code>
              <span>{{ item.label }} · {{ item.mode }}</span>
            </div>
          </div>
        </section>

        <section id="migration" class="doc-section cv-card">
          <h2 class="doc-heading">10. v0.1 → v1.0 迁移说明</h2>
          <ul class="migration-list">
            <li v-for="point in migrationPoints" :key="point">{{ point }}</li>
          </ul>
        </section>

        <section id="performance" class="doc-section cv-card">
          <h2 class="doc-heading">11. 性能实测（大文件虚拟滚动）</h2>
          <p class="doc-p">
            使用 Playwright 驱动生产构建的 Playground 大文件压测场景，视口 1280×900，固定步长滚动 180 帧，通过 rAF 时间戳与 PerformanceObserver longtask 采样；仅记录数据，不设 CI 通过阈值。
          </p>
          <p class="doc-p">
            本机实测（2026-12-26 · Apple M1 Max · darwin-arm64 · Chromium 161.0.8219.4 · Node v24.20.0）：
          </p>
          <div class="perf-table-wrap">
            <table class="perf-table">
              <thead>
                <tr>
                  <th>行数</th>
                  <th>滚动总耗时</th>
                  <th>rAF P50</th>
                  <th>rAF P95</th>
                  <th>longtask</th>
                  <th>DOM 行数峰值</th>
                  <th>总滚动高度</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td>1,000</td>
                  <td>3000 ms</td>
                  <td>16.7 ms</td>
                  <td>16.8 ms</td>
                  <td>0 次 / 0 ms</td>
                  <td>41</td>
                  <td>24,328 px</td>
                </tr>
                <tr>
                  <td>10,000</td>
                  <td>3000 ms</td>
                  <td>16.7 ms</td>
                  <td>16.7 ms</td>
                  <td>0 次 / 0 ms</td>
                  <td>41</td>
                  <td>245,152 px</td>
                </tr>
                <tr>
                  <td>50,000</td>
                  <td>3000 ms</td>
                  <td>16.7 ms</td>
                  <td>16.7 ms</td>
                  <td>0 次 / 0 ms</td>
                  <td>41</td>
                  <td>1,225,736 px</td>
                </tr>
              </tbody>
            </table>
          </div>
          <p class="doc-p">
            上表为本地 JS 引擎（仅对可见行逐行分词，不保留跨行状态）的滚动基准。同一 50k 压测文档在真实 coder-mate WASM 分块按需分词（chunkSize=100）下：首屏渲染 332ms（其中 WASM 分词 16.5ms）、点击底部跳转 54ms（分词 16.3ms），180 帧从顶滚到底 5.24s、rAF P50 33.3ms / P95 50ms、无超过 50ms 的 longtask，全过程保持 data-engine-phase=wasm。
          </p>
          <p class="doc-p">
            完整 JSON 与 Markdown 结果由 CI 基准任务（push main / 手动触发）保存为 artifact 并写入 job summary；本地可执行 pnpm build 后运行 pnpm bench:browser 复现。
          </p>
        </section>
      </div>
    </div>
  </div>
</template>

<style scoped>
.docs-page {
  display: flex;
  flex-direction: column;
  gap: 16px;
  min-width: 0;
}

.docs-topbar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 16px 18px;
}

.docs-page-title {
  font-size: 19px;
  font-weight: 700;
}

.docs-topbar-sub {
  font-size: 12px;
  color: var(--cv-text-secondary);
  margin-top: 4px;
}

.framework-switch {
  display: inline-flex;
  gap: 6px;
  flex-wrap: wrap;
}

.react-preview-banner {
  padding: 10px 14px;
  border-radius: var(--cv-radius-sm);
  border: 1px solid var(--cv-brand);
  background: var(--cv-brand-soft);
  color: var(--cv-text);
  font-size: 12px;
}

.docs-layout {
  display: grid;
  grid-template-columns: 240px minmax(0, 1fr);
  gap: 20px;
  align-items: start;
}

.docs-toc {
  position: sticky;
  top: 76px;
  display: flex;
  flex-direction: column;
  gap: 4px;
  padding: 14px;
}

.toc-heading {
  font-size: 13px;
  margin-bottom: 6px;
}

.toc-link {
  font-size: 12px;
  padding: 5px 8px;
  border-radius: var(--cv-radius-sm);
  color: var(--cv-text-secondary);
}

.toc-link:hover {
  background: var(--cv-surface-muted);
  color: var(--cv-brand);
  text-decoration: none;
}

.docs-content {
  display: flex;
  flex-direction: column;
  gap: 18px;
  min-width: 0;
}

.doc-section {
  padding: 20px;
  scroll-margin-top: 76px;
  min-width: 0;
}

.doc-heading-row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 10px;
  margin-bottom: 10px;
}

.doc-heading {
  font-size: 17px;
  font-weight: 700;
}

.core-tag {
  font-size: 11px;
  font-weight: 600;
  padding: 2px 8px;
  border-radius: 999px;
  color: var(--cv-brand);
  background: var(--cv-brand-soft);
}

.doc-p {
  font-size: 13px;
  color: var(--cv-text-secondary);
  margin-bottom: 8px;
}

.doc-bullets,
.migration-list {
  margin: 0 0 8px;
  padding-left: 20px;
  display: flex;
  flex-direction: column;
  gap: 5px;
  font-size: 12px;
  color: var(--cv-text-secondary);
}

.doc-code-frame {
  margin-top: 10px;
}

.perf-table-wrap {
  overflow-x: auto;
  margin-top: 10px;
}

.perf-table {
  width: 100%;
  min-width: 640px;
  border-collapse: collapse;
  font-size: 12px;
  color: var(--cv-text-secondary);
}

.perf-table th,
.perf-table td {
  padding: 7px 10px;
  border: 1px solid var(--cv-border);
  text-align: left;
  white-space: nowrap;
}

.perf-table th {
  color: var(--cv-text);
  background: var(--cv-surface-muted);
  font-weight: 600;
}

.theme-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(200px, 1fr));
  gap: 10px;
  margin-top: 12px;
}

.theme-chip {
  display: flex;
  flex-direction: column;
  gap: 4px;
  padding: 10px 12px;
  border: 1px solid var(--cv-border);
  border-radius: var(--cv-radius-sm);
  background: var(--cv-surface-muted);
}

.theme-chip code {
  font-family: var(--cv-font-mono);
  font-weight: 600;
  font-size: 12px;
  color: var(--cv-brand);
}

.theme-chip span {
  font-size: 12px;
  color: var(--cv-text-secondary);
}

@media (max-width: 900px) {
  .docs-layout {
    grid-template-columns: minmax(0, 1fr);
  }
  .docs-toc {
    position: static;
    flex-direction: row;
    flex-wrap: wrap;
    align-items: center;
  }
  .toc-heading {
    margin-bottom: 0;
    margin-right: 4px;
  }
}
</style>
