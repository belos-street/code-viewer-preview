import { h } from 'vue'
import { CodeViewerTheme, type CodeLine, type PluginMeta } from '@belos-street/code-viewer-core'
import { ColumnHighlightPlugin, LineBgColorPlugin, LineNumberPlugin, SyntaxHighlightPlugin } from '@belos-street/code-viewer/plugin'
import { computeDefectGroupBoxHeight, resolveAnnotations, type LineMetaEntry } from '../../fixtures/annotations'
import DefectBox from '../../components/DefectBox.vue'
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
        meta.boxHeight = computeDefectGroupBoxHeight(lineDefects)
        meta.boxContent = h(DefectBox, { defects: lineDefects })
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

export const defectUsageSnippet = `import { ref } from 'vue'
import { CodeViewer } from '@belos-street/code-viewer'
import {
  ColumnHighlightPlugin,
  LineBgColorPlugin,
  LineNumberPlugin
} from '@belos-street/code-viewer/plugin'
// resolveAnnotations 纯函数按当前源码计算真实列区间与 lineMatch 所在行
import { resolveAnnotations } from './fixtures/annotations'

// meta.boxHeight 指定盒子像素高度（优先于 boxHeightMultiplier）
// updateLinesMeta([{ id, meta }]) 对 meta 做浅合并并仅重算目标行
const viewerRef = ref<InstanceType<typeof CodeViewer> | null>(null)
const updateBox = (id: string, boxContent: unknown) => {
  viewerRef.value?.updateLinesMeta([{ id, meta: { boxContent, boxHeight: 108 } }])
}`

export const defectsScenario: CodeViewerScenario = {
  id: 'defects',
  title: '缺陷标注与自定义盒子',
  summary: '目标文本动态定位列区间，标注随编辑移动；固定像素高详情卡片不再写死列号。',
  description:
    '这里加载的是故意带缺陷的认证代码。试试「顶部插入注释行」「删除目标代码片段」或切换严重程度筛选：列区间由定位器实时计算，盒子使用 meta.boxHeight 像素高度，行号位数与字号变化都不会错位。',
  tags: ['缺陷标注', '可变行高', 'meta'],
  presetId: 'js-buggy-auth',
  language: 'javascript',
  theme: CodeViewerTheme.VSCodeDark,
  size: 'medium',
  plugins: [LineNumberPlugin, SyntaxHighlightPlugin, ColumnHighlightPlugin, LineBgColorPlugin],
  showInPlayground: true,
  usageSnippet: defectUsageSnippet
}
