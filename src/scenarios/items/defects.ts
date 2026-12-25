import { CodeViewerTheme, type CodeLine, type PluginMeta } from '@belos-street/code-viewer-core'
import { ColumnHighlightPlugin, LineBgColorPlugin, LineNumberPlugin, SyntaxHighlightPlugin } from '@belos-street/code-viewer/plugin'
import { computeDefectGroupBoxHeight, resolveAnnotations, type LineMetaEntry } from '../../fixtures/annotations'
import type { CodeViewerScenario, DefectSeverity, DefectSpec, ResolvedDefect } from '../types'

export const defectSpecs: DefectSpec[] = [
  {
    id: 'hardcoded-token',
    severity: 'error',
    lineMatch: 'ADMIN_TOKEN =',
    target: "'admin123'",
    title: '硬编码管理员令牌',
    description: '管理员令牌直接写死在源码字符串中（含两侧引号完整标出），提交到仓库后任何人均可获取。',
    suggestion: '从环境变量或密钥管理服务读取令牌，并立即轮换已泄露凭证。'
  },
  {
    id: 'sql-injection',
    severity: 'error',
    lineMatch: 'SELECT * FROM users',
    target: 'username',
    occurrence: 1,
    title: 'SQL 字符串拼接注入',
    description: '外部传入的 username 与 password 直接拼进 SQL 字符串，攻击者可用引号闭合篡改查询条件。',
    suggestion: '改用参数化查询 / 预编译语句绑定参数，不要手工拼接 SQL。'
  },
  {
    id: 'password-plaintext',
    severity: 'warning',
    lineMatch: 'passwordHash',
    target: 'password',
    occurrence: 2,
    title: '口令未哈希（第 2 次出现定位）',
    description: 'passwordHash 只是把 password 原样赋值；这里通过 occurrence: 2 跳过变量名前缀精确标出右侧参数。',
    suggestion: '使用 bcrypt / argon2 等加盐慢哈希算法计算口令摘要。'
  },
  {
    id: 'null-deref',
    severity: 'error',
    lineMatch: 'user.profile.name',
    target: /user\.profile/,
    title: '未判空的链式属性访问',
    description: '下方 runQuery 模拟返回 { profile: null }，访问 user.profile.name 会抛出 TypeError（正则定位列区间）。',
    suggestion: '校验返回结构或使用 user?.profile?.name 可选链并提供兜底展示。'
  },
  {
    id: 'unused-salt',
    severity: 'quality',
    lineMatch: 'unusedSalt',
    target: 'unusedSalt',
    title: '未使用的固定盐变量',
    description: 'unusedSalt 声明后从未使用，且固定盐值本身不具备防彩虹表能力。',
    suggestion: '删除死变量；如需口令盐值请使用加密安全的随机数生成。'
  },
  {
    id: 'session-fixation',
    severity: 'warning',
    lineMatch: 'sessions[username] =',
    target: 'ADMIN_TOKEN',
    title: '会话令牌固定复用',
    description: '所有用户登录都写入同一个固定 ADMIN_TOKEN，既无法区分会话也容易预测伪造。',
    suggestion: '每次登录签发高熵随机 token，并为会话设置过期时间。'
  },
  {
    id: 'empty-catch',
    severity: 'warning',
    lineMatch: 'catch (err)',
    target: /catch\s*\(err\)/,
    title: '空 catch 静默吞掉异常',
    description: '审计日志写入失败时被空 catch 块吞掉，安全审计链路出现盲区且无任何告警。',
    suggestion: '记录错误上下文并触发监控告警，必要时让登录流程失败关闭。'
  },
  {
    id: 'session-lookup',
    severity: 'info',
    lineMatch: 'sessions[username].token',
    target: 'sessions[username]',
    title: '会话读取缺少存在性检查',
    description: '未登录或会话过期时 sessions[username] 为 undefined，直接读取 .token 会抛异常。',
    suggestion: '先读取会话对象并校验存在性与有效期，不存在时返回明确的未认证结果。'
  },
  {
    id: 'eval-rce',
    severity: 'error',
    lineMatch: 'eval(',
    target: /eval\(payload\)/,
    title: '动态 eval 执行外部输入',
    description: 'auditPayload 直接 eval(payload)，传入任意脚本即可在当前进程上下文执行代码。',
    suggestion: '使用 JSON.parse 解析数据，或使用白名单动作映射替代动态代码执行。'
  }
]

export type BuildDefectCodeOptions = {
  specs?: readonly DefectSpec[]
  enabledSeverities?: readonly DefectSeverity[]
  showBoxes?: boolean
  showHighlights?: boolean
  showLineBg?: boolean
  hideLineNumbers?: boolean
  extraLineMeta?: ReadonlyMap<number, Partial<PluginMeta>>
}

export type BuildDefectCodeResult = {
  rawLines: CodeLine[]
  lineMetas: LineMetaEntry[]
  resolved: ResolvedDefect[]
  unresolved: DefectSpec[]
}

export const buildDefectCode = (source: string, options: BuildDefectCodeOptions = {}): BuildDefectCodeResult => {
  const specs = (options.specs ?? defectSpecs).filter(
    (spec) => !options.enabledSeverities || options.enabledSeverities.includes(spec.severity)
  )
  const showBoxes = options.showBoxes ?? true
  const showHighlights = options.showHighlights ?? true
  const showLineBg = options.showLineBg ?? true

  const { lineMetas, resolved, unresolved } = resolveAnnotations(source, specs)
  const metaByLine = new Map<number, LineMetaEntry>()
  for (const entry of lineMetas) metaByLine.set(entry.lineNumber, entry)

  const resolvedByLine = new Map<number, ResolvedDefect[]>()
  for (const item of resolved) {
    const group = resolvedByLine.get(item.lineNumber) || []
    group.push(item)
    resolvedByLine.set(item.lineNumber, group)
  }

  const rawLines: CodeLine[] = source.split(/\r?\n/).map((content, index) => {
    const lineNumber = index + 1
    const meta: Partial<PluginMeta> = {}
    const entry = metaByLine.get(lineNumber)

    if (entry) {
      if (showLineBg) meta.bgColor = entry.meta.bgColor
      if (showHighlights) meta.columnHighlights = entry.meta.columnHighlights
      if (showBoxes) {
        const lineDefects = resolvedByLine.get(lineNumber) || []
        // 声明式纯数据契约：只给 boxData 与 boxHeight: 'auto'，由框架适配层渲染并实测高度，不调用 h()
        meta.boxData = lineDefects
        meta.boxHeight = 'auto'
        meta.boxEstimatedHeight = computeDefectGroupBoxHeight(lineDefects)
      }
    }

    if (options.hideLineNumbers) meta.hideLineNumber = true
    const extra = options.extraLineMeta?.get(lineNumber)
    if (extra) Object.assign(meta, extra)

    return {
      id: `l${lineNumber}`,
      index: lineNumber,
      content,
      ...(Object.keys(meta).length > 0 ? { meta } : {})
    }
  })

  return { rawLines, lineMetas, resolved, unresolved }
}

export const getLineBoxDefects = (meta?: Partial<PluginMeta>): ResolvedDefect[] => {
  if (!meta || !Array.isArray(meta.boxData)) return []
  return meta.boxData.filter(
    (item): item is ResolvedDefect =>
      typeof item === 'object' && item !== null && 'id' in item && 'startColumn' in item && 'endColumn' in item
  )
}

export const defectTypeDefinitionsSnippet = `// 1. 缺陷规则（业务纯数据，无需写死列号）
interface DefectSpec {
  id: string                              // 稳定 id，用于筛选与去重
  severity: 'error' | 'warning' | 'info' | 'quality'
  lineMatch?: string | RegExp             // 按行内容匹配定位（优先，代码移动后自动跟随）
  lineNumber?: number                     // 兜底 1-based 行号
  target: string | RegExp                 // 在行文本中定位列区间的目标文本 / 正则
  occurrence?: number                     // target 第几次出现（默认 1）
  title: string
  description: string
  suggestion: string
}

// 2. 定位器输出（纯数据，可直接作为 meta.boxData 的元素）
interface ResolvedDefect extends DefectSpec {
  lineNumber: number                      // 实际命中的行号（1-based）
  startColumn: number                     // 0-based 起始列
  endColumn: number                       // 开区间结束列 = start + 匹配长度
  matchedText: string
}

// 3. CodeViewer 行 meta 中声明式盒子相关字段（Partial<PluginMeta>）
interface DeclarativeLineMeta {
  bgColor?: string                        // 整行背景色（配合 LineBgColorPlugin）
  columnHighlights?: Array<{              // 列高亮（配合 ColumnHighlightPlugin）
    startColumn: number
    endColumn: number
    style: Record<string, string | number | undefined>
  }>
  boxData?: unknown                       // 声明式盒子纯数据（如 ResolvedDefect[]），透传给插槽 / renderBox
  boxHeight?: number | 'auto'              // 'auto' 自动测量真实高度；有 boxData 未写数字时默认自动
  boxEstimatedHeight?: number             // auto 首帧估算高度（默认 defaultHeight × 3，可用估算公式给初值）
  boxContent?: unknown                    // 兼容旧用法：直接传渲染节点（Vue VNode / React ReactNode），优先级更高
}

// 4. 声明式渲染上下文（Vue #line-box 插槽 props 与 React renderBox 入参同构）
interface LineBoxRenderProps {
  line: { id: string; index: number; content: string }
  meta: DeclarativeLineMeta
}`

export const defectUsageSnippet = `<script setup lang="ts">
import { computed } from 'vue'
import { CodeViewer, type RawCodeLine } from '@belos-street/code-viewer'
import {
  LineNumberPlugin, SyntaxHighlightPlugin,
  ColumnHighlightPlugin, LineBgColorPlugin
} from '@belos-street/code-viewer/plugin'
import '@belos-street/code-viewer/style.css'
import '@belos-street/code-viewer/plugin/style.css'

interface DefectItem {
  id: string
  title: string
  description: string
  lineNumber: number
  startColumn: number
  endColumn: number
}

const source = "const TOKEN = 'admin123'\\nconsole.log(TOKEN)"
const plugins = [
  LineNumberPlugin, SyntaxHighlightPlugin, ColumnHighlightPlugin, LineBgColorPlugin
]

// 1. 纯数据生成行 meta：只放 boxData 纯数据与 boxHeight: 'auto'，完全不写 h()、不算像素高度
const code = computed<RawCodeLine[]>(() => {
  const lines = source.split('\\n')
  const target = "'admin123'"
  const startColumn = lines[0].indexOf(target)
  const endColumn = startColumn + target.length
  const boxData: DefectItem[] = [{
    id: 'token', title: '硬编码令牌', description: '改为从环境变量读取密钥',
    lineNumber: 1, startColumn, endColumn
  }]
  return [
    {
      id: 'l1',
      content: lines[0],
      meta: {
        boxData,
        boxHeight: 'auto',
        bgColor: 'rgba(220, 38, 38, 0.10)',
        columnHighlights: [{ startColumn, endColumn, style: { backgroundColor: 'rgba(239,68,68,0.3)' } }]
      }
    },
    { id: 'l2', content: lines[1] }
  ]
})

// 2. 边界类型守卫：用纯函数收窄 unknown 的 boxData（无需 as 断言）
const isDefectList = (value: unknown): value is DefectItem[] =>
  Array.isArray(value) && value.every((item) => typeof item === 'object' && item !== null && 'title' in item)
<\/script>

<template>
  <div style="height: 320px">
    <CodeViewer :code="code" :plugins="plugins" language="javascript" theme="vscode-dark">
      <!-- 3. 声明式插槽：像写普通 Vue 模板一样写盒子卡片，框架自动测量真实高度 -->
      <template #line-box="{ meta }">
        <div v-if="isDefectList(meta.boxData)" style="display: flex; flex-direction: column; gap: 6px; padding: 6px 8px;">
          <div
            v-for="item in meta.boxData"
            :key="item.id"
            style="padding: 6px 8px; border-left: 3px solid #dc2626; background: rgba(220,38,38,0.12); border-radius: 4px;"
          >
            <strong>{{ item.title }}</strong>
            <span style="margin-left: 8px;">L{{ item.lineNumber }}:{{ item.startColumn + 1 }} · {{ item.description }}</span>
          </div>
        </div>
      </template>
    </CodeViewer>
  </div>
</template>`

export const reactDefectUsageSnippet = `// React 包已实现该契约（已随 1.1.0 发布到 npm）：与 Vue 共享同一 Core boxData / auto 高度与 LineBoxRenderProps
import { useMemo } from 'react'
import { CodeViewer, type LineBoxRenderProps, type RawCodeLine } from '@belos-street/code-viewer-react'
import {
  LineNumberPlugin, SyntaxHighlightPlugin,
  ColumnHighlightPlugin, LineBgColorPlugin
} from '@belos-street/code-viewer-react/plugin'
import '@belos-street/code-viewer-react/style.css'
import '@belos-street/code-viewer-react/plugin/style.css'

interface DefectItem {
  id: string
  title: string
  description: string
  lineNumber: number
  startColumn: number
  endColumn: number
}

// 数组与 plugins 引用保持稳定（放组件外常量），避免每次渲染触发 setCode / setPlugins
const plugins = [
  LineNumberPlugin, SyntaxHighlightPlugin, ColumnHighlightPlugin, LineBgColorPlugin
]
const lines = ["const TOKEN = 'admin123'", 'console.log(TOKEN)']

const isDefectList = (value: unknown): value is DefectItem[] =>
  Array.isArray(value) && value.every((item) => typeof item === 'object' && item !== null && 'title' in item)

export function DefectViewerDemo() {
  const code = useMemo<RawCodeLine[]>(() => {
    const target = "'admin123'"
    const startColumn = lines[0].indexOf(target)
    const endColumn = startColumn + target.length
    const boxData: DefectItem[] = [{
      id: 'token', title: '硬编码令牌', description: '改为从环境变量读取密钥',
      lineNumber: 1, startColumn, endColumn
    }]
    return [
      {
        id: 'l1',
        content: lines[0],
        meta: {
          boxData,
          boxHeight: 'auto',
          columnHighlights: [{ startColumn, endColumn, style: { backgroundColor: 'rgba(239,68,68,0.3)' } }]
        }
      },
      { id: 'l2', content: lines[1] }
    ]
  }, [])

  // 声明式 renderBox：直接写 JSX 元素，不写 React.createElement，也不用算像素高度
  const renderBox = ({ meta }: LineBoxRenderProps) => {
    if (!isDefectList(meta.boxData)) return null
    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: 6, padding: '6px 8px' }}>
        {meta.boxData.map((item) => (
          <div key={item.id} style={{ padding: '6px 8px', borderLeft: '3px solid #dc2626', background: 'rgba(220,38,38,0.12)', borderRadius: 4 }}>
            <strong>{item.title}</strong>
            <span style={{ marginLeft: 8 }}>{'L' + item.lineNumber + ':' + (item.startColumn + 1) + ' · ' + item.description}</span>
          </div>
        ))}
      </div>
    )
  }

  return (
    <div style={{ height: 320 }}>
      <CodeViewer
        code={code}
        plugins={plugins}
        language="javascript"
        theme="vscode-dark"
        renderBox={renderBox}
      />
    </div>
  )
}`

export const defectsScenario: CodeViewerScenario = {
  id: 'defects',
  title: '缺陷标注与自定义盒子',
  summary: '目标文本动态定位列区间，声明式插槽渲染详情卡片，高度自动测量不写像素。',
  description:
    '这里加载的是故意带缺陷的认证代码。试试「顶部插入注释行」「改掉硬编码令牌文本」或切换严重程度筛选：行数据只携带纯数据 meta.boxData，卡片用声明式插槽渲染，框架自动测量盒子高度并更新后续行位置，不写 h()、不算像素高度。本场景还演示 code-click 点击浮窗：点击代码词查看词、命中列区间并复制该行。',
  tags: ['缺陷标注', '可变行高', 'meta'],
  presetId: 'js-buggy-auth',
  language: 'javascript',
  theme: CodeViewerTheme.VSCodeDark,
  size: 'medium',
  plugins: [LineNumberPlugin, SyntaxHighlightPlugin, ColumnHighlightPlugin, LineBgColorPlugin],
  showInPlayground: true,
  usageSnippet: defectUsageSnippet
}
