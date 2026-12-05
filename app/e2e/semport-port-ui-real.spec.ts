/**
 * AIX-1(사용자 일괄 승인 → 권장안 코드로) 진짜 종단: 묶인 앱(Electron · preload · file:// · 배포본 CSP)의 Pd 구조 칸 안 "Max 패치에서 옮기기" — 데스크톱 변환기(진짜 파이썬 프로세스)가
 * 돌려준 의미 계약을 화면에 · 옮긴 글은 글 칸에만(작품 안 바뀜) · 사람이 '패치 고치기' → 앱 안 Pd(진짜 wasm)가 만든 상자 · 실행 취소 한 칸 · 깨진 글은 이유.
 * 등급: e2e-real-electron(+ 진짜 변환기 · 진짜 Pd wasm). Windows에서 내장 Blender Python으로 도는지는 PC 몫.
 */
import { test, expect, _electron } from '@playwright/test'
import { execFileSync } from 'node:child_process'
import { cpSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

const here = (p: string) => fileURLToPath(new URL(p, import.meta.url))
const REPO = here('../../'), ELECTRON_DIR = process.env.CW_ELECTRON_LINUX_DIR
let appDir = '', home = ''
test.beforeAll(() => {
  test.skip(!ELECTRON_DIR, 'CW_ELECTRON_LINUX_DIR(Electron)이 있어야 돎')
  test.setTimeout(300_000)
  const root = mkdtempSync(join(tmpdir(), 'cw-semport-port-'))
  appDir = join(root, 'resources', 'app'); home = join(root, 'home')
  mkdirSync(appDir, { recursive: true }); mkdirSync(home)
  for (const f of readdirSync(join(REPO, 'desktop'))) if ((f.endsWith('.cjs') && !f.includes('.test.')) || f === 'package.json') cpSync(join(REPO, 'desktop', f), join(appDir, f))
  cpSync(join(REPO, 'integrations'), join(root, 'integrations'), { recursive: true, filter: (s) => !s.includes('__pycache__') && !s.endsWith('/tests') })
  execFileSync('npx', ['vite', 'build', '--base', './', '--outDir', join(appDir, 'ui'), '--emptyOutDir'], { cwd: here('../'), stdio: 'pipe' })
  const csp = /^csp = "(.+)"$/m.exec(readFileSync(join(REPO, 'tools', 'package-windows.sh'), 'utf8'))?.[1]
  if (!csp) throw new Error('배포 CSP를 못 읽음')
  const index = join(appDir, 'ui', 'index.html')
  writeFileSync(index, readFileSync(index, 'utf8').replace('<head>', `<head><meta http-equiv="Content-Security-Policy" content="${csp}">`))
})




test('AIX-1 Pd 칸 안에서 Max 패치 옮기기: 의미 계약이 보임 · 글 칸에만 · 사람이 넣으면 실제 상자 · 실행 취소 · 깨진 글은 이유', async () => {
  const app = await _electron.launch({ executablePath: join(ELECTRON_DIR!, 'electron'), args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', appDir],
    env: { ...process.env, HOME: home, XDG_CONFIG_HOME: join(home, '.config'), NODE_OPTIONS: '' } as Record<string, string> })
  try {
    const page = await app.firstWindow()
    await app.evaluate(({ BrowserWindow }) => { BrowserWindow.getAllWindows()[0]?.setContentSize(1440, 900) })
    const errors: string[] = []; page.on('pageerror', (e) => errors.push(e.message))
    await expect(page.getByRole('button', { name: '음악', exact: true })).toBeVisible({ timeout: 60_000 })
    await page.getByRole('button', { name: '음악', exact: true }).click()
    if (!(await page.getByRole('region', { name: '음악 편집' }).isVisible().catch(() => false))) await page.keyboard.press('Alt+4')
    await expect(page.getByRole('region', { name: '음악 편집' })).toBeVisible({ timeout: 30_000 })
    await page.getByLabel('새 트랙 종류').selectOption({ label: '빈 트랙' }); await page.getByRole('button', { name: '트랙 추가' }).click()
    const pdBtn = page.getByRole('button', { name: /Pure Data$/ }).last()
    await pdBtn.click(); await expect(pdBtn).toHaveAttribute('aria-pressed', 'true')
    const panel = page.getByRole('region', { name: /Pd 구조$/ }), text = panel.getByRole('textbox', { name: /Pd 패치 글$/ })
    const before = await text.inputValue()
    const box = panel.getByTestId('pd-port'); await box.locator('summary').click()
    await box.getByLabel('옮길 Max 패치').setInputFiles(join(REPO, 'integrations/pd-port/fixtures/event-order.maxpat'))
    const st = box.locator('[data-pd-port-overall]')
    await expect(st).toHaveAttribute('data-pd-port-overall', 'conditional', { timeout: 30_000 })
    await expect(st).toContainText('조건부 동등')
    await expect(box.getByRole('list', { name: '의미 보존이 아닌 것과 이유' })).toContainText('Max does INTEGER arithmetic') // [+ ] near — 이유가 그대로
    expect(await text.inputValue()).toBe(before) // 아직 작품·글 그대로
    await box.getByRole('button', { name: /옮긴 글을 패치 글 칸에/ }).click()
    await expect(text).toHaveValue(/obj 20 46 t a a a;/)
    await panel.getByRole('button', { name: '패치 고치기(실행 취소 한 칸)' }).click()
    await expect(panel).toContainText('상자 18개 · 선 15개') // Max 상자 14 + 주석 1 + 갈래 trigger 3 — 앱 안 Pd(진짜 wasm)가 실제로 만든 수
    await page.screenshot({ path: 'test-results/aix1-pd-port.png' })
    await page.getByRole('button', { name: '음악 실행 취소' }).click()
    await expect(text).toHaveValue(before)
    // 11-26 독립 검토 항목 1: 하위 패치(p child — 안에 [r test])는 앱 안 Pd 글(FUDI)에서 max/p 자리 상자가 된다 → 화면 분류도 그 글의 것(미지원 + 이유)이어야
    // (전에는 .pd 변환 보고를 붙여 '의미 보존'으로 보였음). 넣을 구조 = 글 칸의 글 · 앱 안 Pd가 실제로 못 만든 상자 = 미지원 목록과 같음.
    const sub = join(home, 'sub.maxpat')
    writeFileSync(sub, JSON.stringify({ patcher: { boxes: [
      { box: { id: 'obj-1', maxclass: 'newobj', text: 'p child', numinlets: 0, numoutlets: 0, patching_rect: [10, 10, 60, 22], patcher: { boxes: [{ box: { id: 'obj-1', maxclass: 'newobj', text: 'r test', numinlets: 0, numoutlets: 1, outlettype: [''], patching_rect: [10, 10, 50, 22] } }], lines: [] } } },
      { box: { id: 'obj-2', maxclass: 'newobj', text: 'print X', numinlets: 1, numoutlets: 0, patching_rect: [10, 60, 50, 22] } }], lines: [] } }))
    await box.getByLabel('옮길 Max 패치').setInputFiles(sub)
    await expect(st).toHaveAttribute('data-pd-port-overall', 'unsupported', { timeout: 30_000 })
    await expect(st).toContainText('미지원 1')
    await expect(st).not.toContainText('전체 의미 보존')
    const why = box.getByRole('list', { name: '의미 보존이 아닌 것과 이유' })
    await expect(why.locator('li[data-level="unsupported"]')).toHaveCount(1)
    await expect(why.locator('li[data-level="unsupported"]')).toContainText(/p child — subpatcher in --fudi mode \(1 boxes inside not converted/)
    await expect(box.getByRole('note').filter({ hasText: '못 옮긴 상자' })).toContainText('p child')
    await expect(box.locator('[data-pd-port-modes]')).toHaveAttribute('data-pd-port-modes', 'unsupported/exact') // 다른 모드(.pd·MCP)는 의미 보존 — 숨기지 않고 따로
    await box.getByRole('button', { name: /옮긴 글을 패치 글 칸에/ }).click()
    await expect(text).toHaveValue(/obj 10 10 max\/p child;/)
    await panel.getByRole('button', { name: '패치 고치기(실행 취소 한 칸)' }).click()
    await expect(panel).toContainText('못 만든 상자 1개') // 앱 안 Pd가 실제로 못 만든 것 = 화면이 미지원이라 한 것(p child)
    await page.screenshot({ path: 'test-results/aix1-pd-port-subpatch.png' })
    await page.getByRole('button', { name: '음악 실행 취소' }).click()
    await expect(text).toHaveValue(before)
    // 깨진 글 → 이유(작품 안 바뀜)
    const bad = join(home, 'broken.maxpat'); writeFileSync(bad, '{"patcher": {')
    await box.getByLabel('옮길 Max 패치').setInputFiles(bad)
    await expect(box.getByRole('alert')).toContainText('broken.maxpat')
    expect(await text.inputValue()).toBe(before)
    expect(errors).toEqual([])
  } finally { await app.close() }
})
