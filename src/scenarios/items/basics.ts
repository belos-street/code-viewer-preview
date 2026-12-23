import { CodeViewerTheme } from '@belos-street/code-viewer-core'
import { LineNumberPlugin, SyntaxHighlightPlugin } from '@belos-street/code-viewer/plugin'
import type { CodeViewerScenario } from '../types'

export const basicUsageCodeSnippet = `<script setup lang="ts">
import { ref } from 'vue'
import { CodeViewer, CodeViewerTheme } from '@belos-street/code-viewer'
import { LineNumberPlugin, SyntaxHighlightPlugin } from '@belos-street/code-viewer/plugin'
import '@belos-street/code-viewer/style.css'
import '@belos-street/code-viewer/plugin/style.css'

const code = ref([
  { id: 'l1', content: 'const greeting = "Hello, code-viewer"' },
  { id: 'l2', content: 'console.log(greeting)' }
])
const theme = ref(CodeViewerTheme.VSCodeDark)
const plugins = [LineNumberPlugin, SyntaxHighlightPlugin]

// 推荐：接入 coder-mate WASM 引擎（Playground 默认，先用 pnpm sync:wasm 生成 public/wasm/ 产物）
// import { createWasmSyntaxHighlightPlugin } from '@belos-street/code-viewer/plugins'
// const plugins = [LineNumberPlugin, createWasmSyntaxHighlightPlugin({
//   wasmUrl: '/code-viewer-preview/wasm/coder-mate.wasm',
//   wasmExecUrl: '/code-viewer-preview/wasm/wasm_exec.js'
// })] // 与内置 SyntaxHighlightPlugin 同名互斥，二选一；加载失败自动降级本地 JS
</script>

<template>
  <div style="height: 320px">
    <CodeViewer :code="code" :plugins="plugins" :theme="theme" language="javascript" />
  </div>
</template>`

export const basicsScenario: CodeViewerScenario = {
  id: 'basics',
  title: '多语言与主题定制',
  summary: '17 种语言预设（7 种本地 JS + 10 种 coder-mate WASM 扩展）、18 套主题（8 套通用 + 10 套 coder-mate 配套主题）、行号与高亮开关，一个组件全部覆盖。',
  description:
    '在下方切换语言预设、主题与行号 / 高亮开关，代码内容与行高即时响应。Playground 默认使用 coder-mate WASM 高亮全部 17 种语言；切换到本地 JS 时，非内置语种会提示并回退 generic。未安装高亮插件时，18 套主题的外壳背景、边框和文字色仍然正确生效。',
  tags: ['入门', '多语言', '主题'],
  presetId: 'js-queue',
  language: 'javascript',
  theme: CodeViewerTheme.VSCode,
  size: 'medium',
  plugins: [LineNumberPlugin, SyntaxHighlightPlugin],
  showInPlayground: true,
  usageSnippet: basicUsageCodeSnippet
}
