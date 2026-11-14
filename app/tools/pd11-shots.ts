/**
 * PD-11 전후 화면 찍기(DESIGN_SYSTEM_V2_PD11.md §6 범위 7).
 * 사용: 앱 빌드를 `vite preview --port 4180`으로 띄운 뒤
 *   node tools/pd11-shots.ts <before|after> [포트]
 * 결과: docs/working/evidence/PD-11/<before|after>/<장면>-<가로>x<세로>.png
 * 장면: result · structure · split · inspector · context-menu · command-palette(after에서만 열림)
 */
import { chromium } from '@playwright/test'
import { mkdirSync } from 'node:fs'
import { join } from 'node:path'

const label = process.argv[2] ?? 'after'
const port = process.argv[3] ?? '4180'
const base = `http://localhost:${port}`
const outDir = join(import.meta.dirname, '..', '..', 'docs', 'working', 'evidence', 'PD-11', label)
mkdirSync(outDir, { recursive: true })

const sizes = [
  { w: 1440, h: 900 },
  { w: 1920, h: 1080 },
  { w: 900, h: 700 }, // 좁은 창
]

const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] })
for (const { w, h } of sizes) {
  const context = await browser.newContext({
    viewport: { width: w, height: h },
    storageState: { cookies: [], origins: [{ origin: base, localStorage: [{ name: 'cw.keepTools.v1', value: '1' }] }] },
  })
  const page = await context.newPage()
  const shot = async (name: string) => { await page.waitForTimeout(450); await page.screenshot({ path: join(outDir, `${name}-${w}x${h}.png`) }); console.log('saved', `${name}-${w}x${h}`) }
  await page.goto(`${base}/?start=example&seed=7`)
  await page.waitForTimeout(1800) // 결과 그림이 몇 프레임 돌게
  await shot('result')

  await page.getByRole('button', { name: '구조', exact: true }).click()
  await shot('structure')

  const node = page.locator('.react-flow__node').first()
  if (await node.count()) { await node.click({ position: { x: 20, y: 14 } }).catch(() => undefined) }
  await shot('inspector')

  await page.getByRole('button', { name: '나란히', exact: true }).click()
  await shot('split')

  await page.getByRole('button', { name: '결과', exact: true }).click()
  await page.waitForTimeout(300)
  await page.mouse.click(Math.round(w * 0.5), Math.round(h * 0.5), { button: 'right' })
  await shot('context-menu')
  await page.keyboard.press('Escape')

  await page.keyboard.press('Control+k')
  await page.waitForTimeout(300)
  if (await page.getByRole('dialog').count()) await shot('command-palette')
  else console.log('command palette 없음 —', `${w}x${h}`)
  await context.close()
}
await browser.close()
