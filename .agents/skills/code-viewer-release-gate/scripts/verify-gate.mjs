#!/usr/bin/env node
// code-viewer 项目出口门禁脚本（零第三方依赖，Node 22+ 直接运行）。
// 用法：
//   node verify-gate.mjs                # 跑命令门禁（含 Core 覆盖率阈值） + 静态门禁
//   node verify-gate.mjs --site         # 额外执行 pnpm build（站点构建）
//   node verify-gate.mjs --static-only  # 只跑静态检查（Core 纯净、exports 文件存在、中英文 README 与旧构建脚本残留）

import { spawnSync } from 'node:child_process'
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const scriptDir = path.dirname(fileURLToPath(import.meta.url))
const repoRoot = path.resolve(scriptDir, '../../../..')
const args = process.argv.slice(2)
const staticOnly = args.includes('--static-only')
const withSite = args.includes('--site')

const failures = []

function pass(message) {
  console.log(`[PASS] ${message}`)
}

function fail(message) {
  failures.push(message)
  console.error(`[FAIL] ${message}`)
}

function runCommand(label, command, commandArgs) {
  console.log(`\n>>> ${label}: ${command} ${commandArgs.join(' ')}`)
  const result = spawnSync(command, commandArgs, {
    cwd: repoRoot,
    stdio: 'inherit',
    env: process.env
  })
  if (result.error) {
    fail(`${label} 执行异常：${result.error.message}`)
    process.exit(1)
  }
  if (result.status !== 0) {
    fail(`${label} 退出码非 0（exit=${result.status}）`)
    process.exit(1)
  }
  pass(`${label} 退出码 0`)
}

function walkFiles(dir) {
  if (!existsSync(dir)) return []
  const files = []
  for (const entry of readdirSync(dir)) {
    const fullPath = path.join(dir, entry)
    if (statSync(fullPath).isDirectory()) files.push(...walkFiles(fullPath))
    else files.push(fullPath)
  }
  return files
}

function collectExportPaths(value, list) {
  if (typeof value === 'string') {
    list.push(value)
  } else if (value && typeof value === 'object') {
    for (const nested of Object.values(value)) collectExportPaths(nested, list)
  }
}

function runStaticChecks() {
  console.log('\n--- 静态门禁检查 ---')

  const corePkg = JSON.parse(readFileSync(path.join(repoRoot, 'packages/core/package.json'), 'utf8'))
  const vuePkg = JSON.parse(readFileSync(path.join(repoRoot, 'packages/vue/package.json'), 'utf8'))
  const reactPkg = JSON.parse(readFileSync(path.join(repoRoot, 'packages/react/package.json'), 'utf8'))
  const forbiddenCoreDeps = ['vue', 'react', 'pinia']
  const leakedDeps = []

  for (const field of ['dependencies', 'devDependencies', 'peerDependencies']) {
    const deps = corePkg[field] || {}
    for (const name of forbiddenCoreDeps) {
      if (name in deps) leakedDeps.push(`${field}.${name}`)
    }
  }
  if (leakedDeps.length > 0) {
    fail(`Core package.json 包含框架依赖：${leakedDeps.join(', ')}`)
  } else {
    pass('Core package.json 不含 vue / react / pinia 依赖声明')
  }

  const coreSrcArtifacts = walkFiles(path.join(repoRoot, 'packages/core/src')).filter((file) =>
    file.endsWith('.d.ts')
  )
  if (coreSrcArtifacts.length > 0) {
    fail(`Core src 目录混入 .d.ts 产物文件：${coreSrcArtifacts.map((f) => path.relative(repoRoot, f)).join(', ')}`)
  } else {
    pass('Core src 目录无 .d.ts 编译残留（不污染类型解析）')
  }

  const coreDist = path.join(repoRoot, 'packages/core/dist')
  const coreArtifacts = walkFiles(coreDist).filter((file) => file.endsWith('.js') || file.endsWith('.d.ts'))
  const importPattern = /\b(?:from|import)\s*\(?\s*['"](?:vue|react|pinia)['"]/
  const contaminated = coreArtifacts.filter((file) => importPattern.test(readFileSync(file, 'utf8')))
  if (coreArtifacts.length === 0) {
    fail('Core dist 为空，请先执行 pnpm build:lib')
  } else if (contaminated.length > 0) {
    fail(`Core 产物出现框架 import：${contaminated.map((f) => path.relative(repoRoot, f)).join(', ')}`)
  } else {
    pass(`Core dist 共 ${coreArtifacts.length} 个 JS/d.ts 文件无 vue/react/pinia 导入`)
  }

  for (const [dirName, pkg] of [
    ['core', corePkg],
    ['vue', vuePkg],
    ['react', reactPkg]
  ]) {
    const pkgDir = path.join(repoRoot, 'packages', dirName)
    const relTargets = []
    collectExportPaths(pkg.exports, relTargets)
    const missing = relTargets.filter((rel) => !existsSync(path.join(pkgDir, rel)))
    if (missing.length > 0) {
      fail(`${pkg.name} exports 目标文件缺失：${missing.join(', ')}`)
    } else {
      pass(`${pkg.name} 全部 ${relTargets.length} 个 exports 目标文件存在`)
    }
  }

  const forbiddenReactPeer = ['pinia', 'vue']
  const reactDepsText = JSON.stringify({
    dependencies: reactPkg.dependencies || {},
    peerDependencies: reactPkg.peerDependencies || {}
  })
  if (forbiddenReactPeer.some((name) => reactDepsText.includes(`"${name}"`))) {
    fail('React 包 dependencies / peerDependencies 含 pinia 或 vue')
  } else {
    pass('React 包 dependencies 与 peerDependencies 不含 pinia / vue')
  }

  const forbiddenVuePeer = ['pinia', 'react']
  const vueDepsText = JSON.stringify({
    dependencies: vuePkg.dependencies || {},
    peerDependencies: vuePkg.peerDependencies || {}
  })
  if (forbiddenVuePeer.some((name) => vueDepsText.includes(`"${name}"`))) {
    fail('Vue 包 dependencies / peerDependencies 含 pinia 或 react')
  } else {
    pass('Vue 包 dependencies 与 peerDependencies 不含 pinia / react')
  }

  const staleTokens = ['visibleLines.value', 'ComputedRef', "from 'code-viewer'", 'from "code-viewer"', 'lib/core', 'src/example']
  for (const docName of ['README.md', 'README.en.md']) {
    const docPath = path.join(repoRoot, docName)
    if (!existsSync(docPath)) {
      fail(`${docName} 不存在`)
      continue
    }
    const content = readFileSync(docPath, 'utf8')
    const staleHits = staleTokens.filter((token) => content.includes(token))
    if (staleHits.length > 0) {
      fail(`${docName} 含过时契约字样：${staleHits.join(', ')}`)
    } else {
      pass(`${docName} 存在且无过时契约残留`)
    }
  }

  const rootScripts = JSON.parse(readFileSync(path.join(repoRoot, 'package.json'), 'utf8')).scripts || {}
  if (
    existsSync(path.join(repoRoot, 'scripts/build-docs.mjs')) ||
    'build:docs' in rootScripts ||
    'preview:docs' in rootScripts
  ) {
    fail('旧的 build-docs.mjs / build:docs / preview:docs 仍然存在（Pages 应直接用 pnpm build 产出的 dist/）')
  } else {
    pass('无旧 build-docs.mjs / build:docs 残留（Pages 统一走 vite build 的 dist/）')
  }
}

runStaticChecks()

if (staticOnly) {
  if (failures.length > 0) process.exit(1)
  console.log('\n[PASS] 静态门禁全部通过（--static-only）')
  process.exit(0)
}

runCommand('类型检查', 'pnpm', ['type-check'])
runCommand('ESLint 非写入检查', 'pnpm', ['exec', 'eslint', '.'])
runCommand('单元测试与 Core 覆盖率门禁', 'pnpm', ['test:coverage'])
runCommand('库产物构建', 'pnpm', ['build:lib'])

// build:lib 会重建 dist，再复跑一次纯静态检查确保产物最新状态干净
runStaticChecks()

if (withSite) {
  runCommand('站点构建', 'pnpm', ['build'])
}

if (failures.length > 0) {
  console.error(`\n[FAIL] 门禁未通过（${failures.length} 项失败）`)
  process.exit(1)
}

console.log('\n[PASS] 全部出口门禁通过')
