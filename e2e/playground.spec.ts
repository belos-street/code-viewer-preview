import { expect, test, type Page } from '@playwright/test'
import { generateLargeCode } from '../src/fixtures/large-code'

const PLAYGROUND_LOCAL =
  '?view=playground&preset=js-buggy-auth&lang=javascript&theme=vscode-dark&size=medium&plugins=line-number%2Csyntax-highlight%2Ccolumn-highlight%2Cline-bg-color&engine=local'
const PLAYGROUND_WASM =
  '?view=playground&preset=js-buggy-auth&lang=javascript&theme=vscode-dark&size=medium&plugins=line-number%2Csyntax-highlight%2Ccolumn-highlight%2Cline-bg-color&engine=wasm'

const collectPageErrors = (page: Page, options: { allowResource404?: boolean } = {}): string[] => {
  const errors: string[] = []
  page.on('pageerror', (error) => errors.push(error.message))
  page.on('console', (message) => {
    const text = message.text()
    if (options.allowResource404 && text.includes('Failed to load resource') && text.includes('404')) return
    if (message.type() === 'error' || text.includes('ResizeObserver loop')) {
      errors.push(text)
    }
  })
  return errors
}

const assertVisibleLinesDoNotOverlap = async (page: Page): Promise<number> => {
  const rects = await page
    .locator('.workbench-preview .code-viewer .view-line')
    .evaluateAll((elements) =>
      elements
        .map((element) => {
          const rect = element.getBoundingClientRect()
          return { id: element.getAttribute('data-line-id'), top: rect.top, bottom: rect.bottom }
        })
        .sort((a, b) => a.top - b.top)
    )
  expect(rects.length).toBeGreaterThan(0)
  for (let index = 1; index < rects.length; index += 1) {
    expect(
      rects[index].top,
      `line ${rects[index].id} overlaps previous line ${rects[index - 1].id}`
    ).toBeGreaterThanOrEqual(rects[index - 1].bottom - 0.5)
  }
  return rects.length
}

test.beforeEach(async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.setViewportSize({ width: 1280, height: 900 })
})

test('50k 行大文件滚到底：DOM 行数有界、末行内容正确且无 console error', async ({ page }) => {
  const errors = collectPageErrors(page)
  await page.goto(PLAYGROUND_LOCAL)
  await page.locator('[data-stress="50000"]').click()
  await expect(page.locator('[data-testid="stress-banner"]')).toBeVisible({ timeout: 15000 })
  await expect(page.locator('.workbench-preview .code-viewer .view-line').first()).toBeVisible()

  const initialDomCount = await page.locator('.workbench-preview .code-viewer .view-line').count()
  expect(initialDomCount).toBeGreaterThan(0)
  expect(initialDomCount).toBeLessThanOrEqual(120)

  await page.getByRole('button', { name: '底部', exact: true }).click()
  const lastLine = page.locator('.workbench-preview .code-viewer .view-line[data-line-id="line-50000"]')
  await expect(lastLine).toBeVisible({ timeout: 5000 })
  const expectedLastLine = generateLargeCode({ count: 50000, seed: 42, boxEvery: 25 }).rawLines[49999].content
  await expect(lastLine.locator('.line-content')).toHaveText(expectedLastLine)
  expect(await page.locator('.workbench-preview .code-viewer .view-line').count()).toBeLessThanOrEqual(120)
  expect(errors).toEqual([])
})

test('自动测高盒子在滚动与视口 resize 后相邻行不重叠且无 ResizeObserver 报错', async ({ page }) => {
  const errors = collectPageErrors(page)
  await page.goto(PLAYGROUND_LOCAL)
  await expect(page.locator('.workbench-preview .view-line[data-line-id="l3"] .line-box')).toBeVisible()
  expect(await page.locator('.workbench-preview .line-box[style*="height: auto"]').count()).toBeGreaterThan(0)
  expect(await assertVisibleLinesDoNotOverlap(page)).toBeGreaterThan(0)

  const scroller = page.locator('.workbench-preview .code-viewer-content').first()
  await scroller.evaluate((element) => {
    element.scrollTop = 420
    element.dispatchEvent(new Event('scroll', { bubbles: true }))
  })
  await page.waitForTimeout(200)
  expect(await assertVisibleLinesDoNotOverlap(page)).toBeGreaterThan(0)

  await page.setViewportSize({ width: 1024, height: 700 })
  await page.waitForTimeout(300)
  expect(await assertVisibleLinesDoNotOverlap(page)).toBeGreaterThan(0)
  expect(errors).toEqual([])
})

test('中文 / Tab / emoji 行中列高亮与文本 Range 对齐（<1px）', async ({ page }) => {
  await page.goto(PLAYGROUND_LOCAL)
  const source = ['const a = 1', '// 中文注释：const b = 2', '// tab\t🙂 const c = 3'].join('\n')
  await page.getByRole('textbox', { name: '代码编辑器' }).fill(source)
  await expect(page.locator('.workbench-preview .view-line[data-line-id="l3"] .line-content')).toContainText('🙂')

  const searchInput = page.getByRole('searchbox', { name: '搜索关键字' })
  await searchInput.fill('const')
  await searchInput.press('Enter')
  await expect(page.locator('.pg-results-list')).toBeVisible()
  await expect(page.locator('.workbench-preview .view-line[data-line-id="l3"] .column-highlight')).toHaveText('const')

  const measurements = await page.evaluate(() => {
    const lines = Array.from(document.querySelectorAll('.workbench-preview .code-viewer .view-line'))
    const measureLine = (lineElement: Element) => {
      const contentElement = lineElement.querySelector('.line-content')
      const highlightElement = contentElement?.querySelector('.column-highlight')
      if (!contentElement || !highlightElement) return null
      const lineText = contentElement.textContent ?? ''
      const start = lineText.indexOf('const')
      if (start < 0) return null
      const end = start + 'const'.length

      const textNodes: Text[] = []
      const walker = document.createTreeWalker(contentElement, NodeFilter.SHOW_TEXT)
      let current = walker.nextNode()
      while (current) {
        textNodes.push(current as Text)
        current = walker.nextNode()
      }
      const locate = (offset: number): [Text, number] | null => {
        let remaining = offset
        for (const node of textNodes) {
          const length = node.data.length
          if (remaining <= length) return [node, remaining]
          remaining -= length
        }
        return null
      }
      const startPoint = locate(start)
      const endPoint = locate(end)
      if (!startPoint || !endPoint) return null
      const range = document.createRange()
      range.setStart(startPoint[0], startPoint[1])
      range.setEnd(endPoint[0], endPoint[1])
      const expected = range.getBoundingClientRect()
      const actual = highlightElement.getBoundingClientRect()
      return {
        lineId: lineElement.getAttribute('data-line-id'),
        highlightText: highlightElement.textContent,
        leftDiff: Math.abs(actual.left - expected.left),
        rightDiff: Math.abs(actual.right - expected.right),
        topDiff: Math.abs(actual.top - expected.top),
        width: actual.width
      }
    }
    return lines.map(measureLine).filter((item): item is NonNullable<typeof item> => item !== null)
  })

  expect(measurements).toHaveLength(3)
  for (const measurement of measurements) {
    expect(measurement.highlightText).toBe('const')
    expect(measurement.width).toBeGreaterThan(0)
    expect(measurement.leftDiff, `line ${measurement.lineId} left diff`).toBeLessThan(1)
    expect(measurement.rightDiff, `line ${measurement.lineId} right diff`).toBeLessThan(1)
    expect(measurement.topDiff, `line ${measurement.lineId} top diff`).toBeLessThan(1)
  }
})

test('真实点击高亮词触发 code-click 浮窗，命中区间与行列正确', async ({ page }) => {
  const errors = collectPageErrors(page)
  await page.goto(PLAYGROUND_LOCAL)
  const highlight = page.locator('.workbench-preview .view-line[data-line-id="l3"] .column-highlight')
  await expect(highlight).toHaveText("'admin123'")
  const box = await highlight.boundingBox()
  expect(box).not.toBeNull()
  if (!box) return

  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2)
  const popup = page.locator('[data-testid="code-click-popup"]')
  await expect(popup).toBeVisible()
  await expect(popup.locator('[data-testid="ccp-word"]')).toHaveText('admin123')
  const headerText = await popup.locator('.ccp-head strong').textContent()
  const headerMatch = headerText?.match(/^L3\s*:\s*(\d+)$/)
  expect(headerMatch).not.toBeNull()
  const columnOneBased = Number(headerMatch?.[1])
  expect(columnOneBased).toBeGreaterThanOrEqual(22)
  expect(columnOneBased).toBeLessThanOrEqual(29)
  await expect(popup).toContainText('命中列高亮区间 [20, 30)')
  expect(errors).toEqual([])
})

test('文档页性能实测表在 375px 视口无页面横向溢出', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 })
  await page.goto('?view=docs')
  const performanceSection = page.locator('#performance')
  await performanceSection.scrollIntoViewIfNeeded()
  await expect(performanceSection).toBeVisible()
  await expect(performanceSection.locator('table')).toBeVisible()
  const hasHorizontalOverflow = await page.evaluate(
    () => document.documentElement.scrollWidth > window.innerWidth
  )
  expect(hasHorizontalOverflow).toBe(false)
})

test('wasm_exec 可用但 .wasm 返回 404 时降级本地 JS 并展示原因，代码照常渲染', async ({ page }) => {
  const errors = collectPageErrors(page, { allowResource404: true })
  await page.route('**/wasm/wasm_exec.js', (route) =>
    route.fulfill({
      contentType: 'text/javascript',
      body: 'globalThis.Go = class { constructor() { this.importObject = {} } run() { return new Promise(() => {}) } }'
    })
  )
  await page.route('**/wasm/coder-mate.wasm', (route) =>
    route.fulfill({ status: 404, contentType: 'text/plain', body: 'missing wasm' })
  )

  await page.goto(PLAYGROUND_WASM)
  const badge = page.locator('.engine-badge')
  await expect(badge).toHaveAttribute('data-engine-phase', 'local-js', { timeout: 15000 })
  await expect(page.locator('[data-testid="engine-status"]')).toContainText('已降级本地 JS')
  await expect(page.locator('[data-testid="engine-status"]')).toContainText('HTTP 404')
  await expect(page.locator('.workbench-preview .view-line[data-line-id="l1"] .line-content')).toContainText(
    'Legacy session auth service'
  )
  await expect(page.locator('.workbench-preview .view-line[data-line-id="l3"] .token.keyword').first()).toHaveText('const')
  expect(errors).toEqual([])
})
