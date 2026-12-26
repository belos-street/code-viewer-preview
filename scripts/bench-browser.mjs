#!/usr/bin/env node
import { spawn } from 'node:child_process'
import { existsSync, mkdirSync, writeFileSync } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { chromium } from '@playwright/test'

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const PORT = Number(process.env.BENCH_PORT || 4174)
const BASE_URL = `http://127.0.0.1:${PORT}/code-viewer-preview/`
const OUTPUT_DIR = path.join(repoRoot, 'benchmark-results')
const TIERS = [1000, 10000, 50000]
const FRAMES = 180

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

const waitForServer = async (url, timeoutMs = 30000) => {
  const startedAt = Date.now()
  while (Date.now() - startedAt < timeoutMs) {
    try {
      const response = await fetch(url)
      if (response.ok) return
    } catch {
      // 服务尚未就绪，继续轮询
    }
    await wait(200)
  }
  throw new Error(`preview 服务启动超时：${url}`)
}

const percentile = (values, ratio) => {
  if (values.length === 0) return 0
  const sorted = [...values].sort((a, b) => a - b)
  const index = Math.min(sorted.length - 1, Math.ceil(ratio * sorted.length) - 1)
  return sorted[index]
}

const round = (value, digits = 2) => {
  const factor = 10 ** digits
  return Math.round(value * factor) / factor
}

const runTier = async (page, count) => {
  await page.goto(
    `${BASE_URL}?view=playground&preset=ts-queue&lang=typescript&theme=vscode-dark&size=medium&plugins=line-number%2Csyntax-highlight&engine=local`
  )
  await page.locator(`[data-stress="${count}"]`).click()
  await page.waitForSelector('[data-testid="stress-banner"]', { timeout: 30000 })
  await page.waitForFunction(
    () => document.querySelectorAll('.workbench-preview .code-viewer .view-line').length > 0,
    undefined,
    { timeout: 30000 }
  )

  const raw = await page.evaluate(async (frames) => {
    const scroller = document.querySelector('.workbench-preview .code-viewer-content')
    if (!(scroller instanceof HTMLElement)) {
      throw new Error('未找到预览滚动容器')
    }
    scroller.style.scrollBehavior = 'auto'
    scroller.scrollTop = 0
    await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve())))

    const maxScroll = Math.max(0, scroller.scrollHeight - scroller.clientHeight)
    const step = frames > 0 ? maxScroll / frames : 0
    const rafDeltas = []
    const longTasks = []
    let maxDomLines = 0

    const observer = new PerformanceObserver((list) => {
      for (const entry of list.getEntries()) longTasks.push(entry.duration)
    })
    try {
      observer.observe({ entryTypes: ['longtask'] })
    } catch {
      // 不支持 longtask 的浏览器忽略该项
    }

    const startedAt = performance.now()
    let lastFrameAt = startedAt
    await new Promise((resolve) => {
      let frame = 0
      const tick = (now) => {
        if (frame > 0) rafDeltas.push(now - lastFrameAt)
        lastFrameAt = now
        maxDomLines = Math.max(
          maxDomLines,
          document.querySelectorAll('.workbench-preview .code-viewer .view-line').length
        )
        frame += 1
        scroller.scrollTop = Math.min(scroller.scrollHeight, scroller.scrollTop + step)
        if (frame >= frames) resolve()
        else requestAnimationFrame(tick)
      }
      requestAnimationFrame(tick)
    })
    const wallTimeMs = performance.now() - startedAt
    observer.disconnect()

    return {
      wallTimeMs,
      rafDeltas,
      longTasks,
      maxDomLines,
      scrollHeight: scroller.scrollHeight,
      clientHeight: scroller.clientHeight,
      finalScrollTop: scroller.scrollTop
    }
  }, FRAMES)

  return {
    lines: count,
    wallTimeMs: round(raw.wallTimeMs),
    rafP50Ms: round(percentile(raw.rafDeltas, 0.5)),
    rafP95Ms: round(percentile(raw.rafDeltas, 0.95)),
    longTaskCount: raw.longTasks.length,
    longTaskTotalMs: round(raw.longTasks.reduce((sum, value) => sum + value, 0)),
    domPeak: raw.maxDomLines,
    scrollHeightPx: Math.round(raw.scrollHeight),
    reachedBottom: raw.finalScrollTop + raw.clientHeight + 1 >= raw.scrollHeight
  }
}

const buildMarkdown = (report) => {
  const rows = report.results
    .map(
      (item) =>
        `| ${item.lines.toLocaleString()} | ${item.wallTimeMs} | ${item.rafP50Ms} | ${item.rafP95Ms} | ${item.longTaskCount} / ${item.longTaskTotalMs} ms | ${item.domPeak} | ${item.scrollHeightPx} |`
    )
    .join('\n')
  return `# 浏览器滚动性能基准

- 生成时间：${report.generatedAt}
- 环境：${report.environment.cpu} · ${report.environment.platform} · Chromium ${report.environment.chromium} · Node ${report.environment.node}
- 视口：${report.environment.viewport}，固定步长滚动 ${report.environment.frames} 帧，不设通过阈值

| 行数 | 滚动总耗时 (ms) | rAF P50 (ms) | rAF P95 (ms) | longtask 次数 / 总时长 | DOM 行数峰值 | 总滚动高度 (px) |
|---|---:|---:|---:|---:|---:|---:|
${rows}
`
}

const main = async () => {
  if (!existsSync(path.join(repoRoot, 'dist/index.html'))) {
    throw new Error('未找到 dist/index.html，请先执行 pnpm build')
  }

  const viteBin = path.join(repoRoot, 'node_modules/vite/bin/vite.js')
  const server = spawn(
    process.execPath,
    [viteBin, 'preview', '--host', '127.0.0.1', '--port', String(PORT), '--strictPort'],
    { cwd: repoRoot, stdio: ['ignore', 'pipe', 'pipe'] }
  )

  let browser
  try {
    await waitForServer(BASE_URL)
    browser = await chromium.launch()
    const page = await browser.newPage({ viewport: { width: 1280, height: 900 } })
    await page.emulateMedia({ reducedMotion: 'reduce' })

    const errors = []
    page.on('pageerror', (error) => errors.push(error.message))
    page.on('console', (message) => {
      if (message.type() === 'error') errors.push(message.text())
    })

    const results = []
    for (const count of TIERS) {
      results.push(await runTier(page, count))
    }
    if (errors.length > 0) {
      throw new Error(`基准运行期间出现 console error：\n${errors.join('\n')}`)
    }

    const report = {
      generatedAt: new Date().toISOString(),
      environment: {
        platform: `${process.platform}-${process.arch}`,
        cpu: os.cpus()[0]?.model ?? 'unknown',
        node: process.version,
        chromium: browser.version(),
        viewport: '1280x900',
        frames: FRAMES
      },
      results
    }

    mkdirSync(OUTPUT_DIR, { recursive: true })
    writeFileSync(path.join(OUTPUT_DIR, 'bench-browser.json'), `${JSON.stringify(report, null, 2)}\n`)
    const markdown = buildMarkdown(report)
    writeFileSync(path.join(OUTPUT_DIR, 'bench-browser.md'), markdown)
    process.stdout.write(`${markdown}\n`)
  } finally {
    await browser?.close()
    server.kill('SIGTERM')
    server.stdout.destroy()
    server.stderr.destroy()
  }
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error)
  process.exitCode = 1
})
