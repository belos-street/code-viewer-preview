#!/usr/bin/env node
// 从本地 coder-mate-core 仓库编译 coder-mate.wasm 并复制匹配 Go 工具链版本的 wasm_exec.js 到 public/wasm/。
// 生成物不入库（.gitignore 已忽略 public/wasm/*.wasm 与 public/wasm/wasm_exec.js）；缺失时 Playground 自动降级本地 JS。
// 用法：pnpm sync:wasm [--core /path/to/coder-mate-core]（也可用环境变量 CODER_MATE_CORE_DIR 指定）

import { spawnSync } from 'node:child_process'
import { copyFileSync, existsSync, mkdirSync, readFileSync, statSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { gzipSync } from 'node:zlib'

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const args = process.argv.slice(2)
const coreFlagIndex = args.indexOf('--core')
const coreDirArg = coreFlagIndex >= 0 ? args[coreFlagIndex + 1] : undefined

const fail = (message) => {
  console.error(`[sync:wasm] ${message}`)
  process.exit(1)
}

if (coreFlagIndex >= 0 && !coreDirArg) {
  fail('--core 需要指定 coder-mate-core 仓库路径')
}

const coreDir = path.resolve(coreDirArg ?? process.env.CODER_MATE_CORE_DIR ?? path.join(repoRoot, '..', 'coder-mate-core'))
if (!existsSync(path.join(coreDir, 'cmd', 'wasm', 'main.go'))) {
  fail(`未找到 coder-mate-core 仓库：${coreDir}（可通过 --core 或 CODER_MATE_CORE_DIR 指定路径）`)
}

const goEnv = spawnSync('go', ['env', 'GOROOT'], { encoding: 'utf8' })
if (goEnv.error || goEnv.status !== 0) {
  fail(`无法执行 go env GOROOT：${goEnv.error?.message ?? (goEnv.stderr || '').trim()}`)
}
const goRoot = goEnv.stdout.trim()

const execCandidates = [
  path.join(goRoot, 'lib', 'wasm', 'wasm_exec.js'),
  path.join(goRoot, 'misc', 'wasm', 'wasm_exec.js')
]
const execSource = execCandidates.find((candidate) => existsSync(candidate))
if (!execSource) {
  fail(`在 GOROOT=${goRoot} 下未找到 wasm_exec.js（已检查 lib/wasm 与 misc/wasm）`)
}

const outDir = path.join(repoRoot, 'public', 'wasm')
const wasmOut = path.join(outDir, 'coder-mate.wasm')
const execOut = path.join(outDir, 'wasm_exec.js')
mkdirSync(outDir, { recursive: true })

const build = spawnSync('go', ['build', '-ldflags=-s -w', '-o', wasmOut, './cmd/wasm/'], {
  cwd: coreDir,
  stdio: 'inherit',
  env: { ...process.env, GOOS: 'js', GOARCH: 'wasm' }
})
if (build.error) {
  fail(`执行 go build 失败：${build.error.message}`)
}
if (build.status !== 0) {
  fail(`go build 退出码非 0（${build.status}）`)
}

copyFileSync(execSource, execOut)

const wasmBytes = readFileSync(wasmOut)
const gzipBytes = gzipSync(wasmBytes).length
console.log(`[sync:wasm] 源码仓库：${coreDir}`)
console.log(
  `[sync:wasm] 已生成 public/wasm/coder-mate.wasm（raw ${statSync(wasmOut).size.toLocaleString()} B / gzip ${gzipBytes.toLocaleString()} B）`
)
console.log(`[sync:wasm] 已复制匹配 Go 工具链的 wasm_exec.js（GOROOT=${goRoot}）`)
