import { existsSync } from 'node:fs'
import path from 'node:path'
import { expect, test } from '@playwright/test'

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

test('50k 压测大文档自动降级本地 JS，不触发整文档 WASM 分词阻塞', async ({ page }) => {
  test.skip(!WASM_AVAILABLE, '缺少 public/wasm 产物，跳过真实 WASM 用例（请先执行 pnpm sync:wasm）')
  await page.goto(PLAYGROUND_WASM)
  await expect(page.locator('.engine-badge')).toHaveAttribute('data-engine-phase', 'wasm', { timeout: 15000 })

  await page.locator('[data-stress="50000"]').click()
  await expect(page.locator('[data-testid="stress-banner"]')).toBeVisible({ timeout: 5000 })
  await expect(page.locator('.engine-badge')).toHaveAttribute('data-engine-phase', 'local-js')
  await expect(page.locator('[data-testid="engine-status"]')).toContainText('maxDocumentLength')
  await expect(page.locator('.workbench-preview .code-viewer .view-line').first()).toBeVisible()
  await expect(page.locator('.workbench-preview .view-line[data-line-id="line-1"] .line-content')).toContainText(
    'export function'
  )
})
