import { existsSync } from 'node:fs'
import path from 'node:path'
import { expect, test } from '@playwright/test'
import { generateLargeCode } from '../src/fixtures/large-code'

const WASM_AVAILABLE =
  existsSync(path.join(process.cwd(), 'public/wasm/coder-mate.wasm')) &&
  existsSync(path.join(process.cwd(), 'public/wasm/wasm_exec.js'))

const PLAYGROUND_WASM =
  '?view=playground&preset=js-buggy-auth&lang=javascript&theme=vscode-dark&size=medium&plugins=line-number%2Csyntax-highlight%2Ccolumn-highlight%2Cline-bg-color&engine=wasm'

test('真实 coder-mate.wasm 生效并输出带 data-scope 的 token', async ({ page }) => {
  test.skip(!WASM_AVAILABLE, '缺少 public/wasm 产物，跳过真实 WASM 用例（请先执行 pnpm sync:wasm）')
  await page.goto(PLAYGROUND_WASM)
  await expect(page.locator('.engine-badge')).toHaveAttribute('data-engine-phase', 'wasm', { timeout: 15000 })
  await expect(page.locator('[data-testid="engine-status"]')).toContainText('coder-mate WASM 生效')
  const scopedToken = page.locator('.workbench-preview .view-line[data-line-id="l3"] .token[data-scope]').first()
  await expect(scopedToken).toBeVisible()
  await expect(scopedToken).toHaveText('const')
  await expect(page.locator('.workbench-preview .view-line[data-line-id="l3"] .line-content')).toContainText(
    'ADMIN_TOKEN'
  )
})

test('50k 压测大文档保持真实 WASM 分块按需分词，跳到底部仍为 WASM 且内容正确', async ({ page }) => {
  test.skip(!WASM_AVAILABLE, '缺少 public/wasm 产物，跳过真实 WASM 用例（请先执行 pnpm sync:wasm）')
  await page.goto(PLAYGROUND_WASM)
  await expect(page.locator('.engine-badge')).toHaveAttribute('data-engine-phase', 'wasm', { timeout: 15000 })

  await page.locator('[data-stress="50000"]').click()
  await expect(page.locator('[data-testid="stress-banner"]')).toBeVisible({ timeout: 5000 })
  await expect(page.locator('.engine-badge')).toHaveAttribute('data-engine-phase', 'wasm')
  await expect(page.locator('[data-testid="engine-status"]')).toContainText('coder-mate WASM 生效')
  await expect(page.locator('.workbench-preview .code-viewer .view-line').first()).toBeVisible()
  await expect(page.locator('.workbench-preview .view-line[data-line-id="line-1"] .line-content')).toContainText(
    'export function'
  )

  await page.getByRole('button', { name: '底部', exact: true }).click()
  const lastLine = page.locator('.workbench-preview .code-viewer .view-line[data-line-id="line-50000"]')
  await expect(lastLine).toBeVisible({ timeout: 5000 })
  const expectedLastLine = generateLargeCode({ count: 50000, seed: 42, boxEvery: 25 }).rawLines[49999].content
  await expect(lastLine.locator('.line-content')).toHaveText(expectedLastLine)
  await expect(lastLine.locator('.token.keyword').first()).toHaveText('import')
  await expect(page.locator('.engine-badge')).toHaveAttribute('data-engine-phase', 'wasm')
})

test('真实 WASM 分块跨行状态：第 1 行开始的块注释在第二分块仍为 comment token', async ({ page }) => {
  test.skip(!WASM_AVAILABLE, '缺少 public/wasm 产物，跳过真实 WASM 用例（请先执行 pnpm sync:wasm）')
  await page.goto(PLAYGROUND_WASM)
  await expect(page.locator('.engine-badge')).toHaveAttribute('data-engine-phase', 'wasm', { timeout: 15000 })

  const lines = ['/* multi-line comment starts here']
  for (let index = 2; index <= 120; index += 1) {
    lines.push(index === 120 ? '*/ const tail = 1' : `inside comment line ${index}`)
  }
  await page.getByRole('textbox', { name: '代码编辑器' }).fill(lines.join('\n'))
  await page.evaluate(() => {
    const scroller = document.querySelector('.workbench-preview .code-viewer-content')
    const line = document.querySelector('.workbench-preview .code-viewer .view-line')
    if (!(scroller instanceof HTMLElement) || !(line instanceof HTMLElement)) return
    const lineHeight = line.getBoundingClientRect().height
    scroller.style.scrollBehavior = 'auto'
    scroller.scrollTop = 109 * lineHeight
    scroller.dispatchEvent(new Event('scroll', { bubbles: true }))
  })
  const line110 = page.locator('.workbench-preview .view-line[data-line-id="l110"]')
  await expect(line110.locator('.line-content')).toHaveText('inside comment line 110')
  await expect(line110.locator('.token.comment')).toHaveText('inside comment line 110')
  await page.evaluate(() => {
    const scroller = document.querySelector('.workbench-preview .code-viewer-content')
    if (!(scroller instanceof HTMLElement)) return
    scroller.scrollTop = scroller.scrollHeight
    scroller.dispatchEvent(new Event('scroll', { bubbles: true }))
  })
  const line120 = page.locator('.workbench-preview .view-line[data-line-id="l120"]')
  await expect(line120.locator('.token.keyword').first()).toHaveText('const')
})
