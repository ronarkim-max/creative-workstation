/**
 * RUST-ON-01 진짜 Electron(file:// · 배포본 CSP 메타 · preload 다리)에서 저장소의 Rust wasm이 실제로 올라와 결과 화면 입자를 돌리는가.
 * 쓰기: CW_ELECTRON_LINUX_DIR=<Electron 푼 폴더> xvfb-run -a npx playwright test e2e/rust-engine-real.spec.ts
 * 등급: e2e-real-electron(Linux Electron · 소프트웨어 그림). Windows 배포본 화면은 PC 몫(RUST_MIGRATION_EXPERIMENTS 14절 PC 확인 목록).
 */
import { test, expect, _electron, type Page } from '@playwright/test'
import { cpSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

const here = (p: string) => fileURLToPath(new URL(p, import.meta.url))
const REPO = here('../../'), ELECTRON_DIR = process.env.CW_ELECTRON_LINUX_DIR
let appDir = '', home = ''
test.beforeAll(() => {
  test.skip(!ELECTRON_DIR, 'CW_ELECTRON_LINUX_DIR(Electron)이 있어야 돎')
  test.setTimeout(300_000)
  const root = mkdtempSync(join(tmpdir(), 'cw-rust-on-'))
  appDir = join(root, 'resources', 'app'); home = join(root, 'home')
  mkdirSync(appDir, { recursive: true }); mkdirSync(home)
  for (const f of readdirSync(join(REPO, 'desktop'))) if ((f.endsWith('.cjs') && !f.includes('.test.')) || f === 'package.json') cpSync(join(REPO, 'desktop', f), join(appDir, f))
  execFileSync('npx', ['vite', 'build', '--base', './', '--outDir', join(appDir, 'ui'), '--emptyOutDir'], { cwd: here('../'), stdio: 'pipe' })
  const csp = /^csp = "(.+)"$/m.exec(readFileSync(join(REPO, 'tools', 'package-windows.sh'), 'utf8'))?.[1]
  if (!csp) throw new Error('배포 CSP를 못 읽음')
  const index = join(appDir, 'ui', 'index.html')
  writeFileSync(index, readFileSync(index, 'utf8').replace('<head>', `<head><meta http-equiv="Content-Security-Policy" content="${csp}">`))
})

type D = { on: boolean; particles: string; push: string; particlesRs: boolean; pushRs: boolean }
const describeNow = (page: Page) => page.evaluate(() => (globalThis as unknown as { __cwRust: { describe(): D } }).__cwRust.describe())
const palette = async (page: Page, text: string, item: RegExp) => {
  await page.getByRole('button', { name: '명령 검색' }).click()
  await page.getByRole('combobox', { name: '명령 검색' }).fill(text)
  return page.getByRole('option', { name: item }).first()
}

test('RUST-ON-01 진짜 Electron: wasm이 CSP 안에서 올라옴 · 결과 화면 입자가 Rust 판 · 끄면 JS · 켜면 Rust · 두 판 같음', async () => {
  const app = await _electron.launch({ executablePath: join(ELECTRON_DIR!, 'electron'), args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', appDir],
    env: { ...process.env, HOME: home, XDG_CONFIG_HOME: join(home, '.config'), NODE_OPTIONS: '' } as Record<string, string> })
  try {
    const page = await app.firstWindow()
    await app.evaluate(({ BrowserWindow }) => { BrowserWindow.getAllWindows()[0]?.setContentSize(1440, 900) })
    const errors: string[] = []; page.on('pageerror', (e) => errors.push(e.message))
    expect(page.url()).toMatch(/^file:/)
    await expect.poll(() => page.evaluate(() => typeof (globalThis as { __cwRust?: unknown }).__cwRust), { timeout: 30_000 }).toBe('object')
    const d = await describeNow(page)
    expect(d).toMatchObject({ on: true, particles: 'Rust wasm', push: 'Rust wasm', particlesRs: true, pushRs: true })
    const cmp = await page.evaluate(() => (globalThis as unknown as { __cwRust: { compare(n: number): { same: boolean; rs: { impl: string; bigImpl: string }; js: { impl: string } } } }).__cwRust.compare(60))
    expect(cmp.rs.impl).toBe('rs'); expect(cmp.rs.bigImpl).toBe('rs'); expect(cmp.js.impl).toBe('js'); expect(cmp.same).toBe(true)
    // 결과 화면의 실제 입자(시험 장면 열쇠 — 화면 시험 고정틀과 같은 길)
    await page.evaluate(() => localStorage.setItem('cw.testScenes.v1', '1')); await page.reload()
    await (await palette(page, '입자 → 소리', /입자 → 소리 예제로 시작/)).click()
    const canvas = page.getByTestId('clean-result-canvas')
    await expect.poll(() => canvas.getAttribute('data-sim-impl'), { timeout: 20_000 }).toMatch(/^[^,]+:rs$/)
    await (await palette(page, 'Rust 계산', /^Rust 계산 켜짐/)).click()
    await expect.poll(() => canvas.getAttribute('data-sim-impl'), { timeout: 10_000 }).toMatch(/^[^,]+:js$/)
    await expect(await palette(page, 'Rust 계산', /^Rust 계산 /)).toHaveText(/Rust 계산 꺼짐 — 입자: JS\(꺼 둠\)/)
    await page.keyboard.press('Escape')
    await (await palette(page, 'Rust 계산', /^Rust 계산 꺼짐/)).click()
    await expect.poll(() => canvas.getAttribute('data-sim-impl'), { timeout: 10_000 }).toMatch(/^[^,]+:rs$/)
    if (process.env.CW_SHOT) await page.screenshot({ path: `${process.env.CW_SHOT}/rust-electron.png` })
    expect(errors).toEqual([])
  } finally { await app.close() }
})
