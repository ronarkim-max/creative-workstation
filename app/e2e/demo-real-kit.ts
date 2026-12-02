/**
 * DEMO-01~05(사용자 12-02 09:40 데모 5종) 진짜 종단 공용: 묶인 앱(Electron · preload · file:// · 배포 CSP) + 진짜 내장 Blender(bpy 사이드카) + 진짜 음악 엔진(Pd wasm).
 * artwork-interplay-real.spec.ts와 같은 차림(그 파일의 도우미를 옮겨 모음 — 새 길 없음). 그림 → CW_DEMO_SHOTS(없으면 시험 출력 폴더).
 */
import { test, expect, _electron, type ElectronApplication, type Page } from '@playwright/test'
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { chmodSync, cpSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

export const here = (p: string) => fileURLToPath(new URL(p, import.meta.url))
export const REPO = here('../../'), ELECTRON_DIR = process.env.CW_ELECTRON_LINUX_DIR, BPY = process.env.CW_BLENDER_SIDECAR
export const ART = (demo: string, ...p: string[]) => join(REPO, 'integrations', 'artworks', demo, ...p)
export const sha = (b: Buffer | string) => createHash('sha256').update(b).digest('hex')
export type Any = any // eslint-disable-line @typescript-eslint/no-explicit-any

export const kit = { root: '', appDir: '', home: '', wrapper: '' }
/** 한 파일에 한 번: UI 빌드 + 배포 CSP + 사이드카 껍데기 */
export function setupDemoApp() {
  test.skip(!ELECTRON_DIR || !BPY, 'CW_ELECTRON_LINUX_DIR(Electron)과 CW_BLENDER_SIDECAR(bpy가 깔린 Python)이 있어야 돎')
  kit.root = mkdtempSync(join(tmpdir(), 'cw-demo-real-'))
  kit.appDir = join(kit.root, 'resources', 'app')
  mkdirSync(kit.appDir, { recursive: true })
  for (const f of readdirSync(join(REPO, 'desktop'))) if ((f.endsWith('.cjs') && !f.includes('.test.')) || f === 'package.json') cpSync(join(REPO, 'desktop', f), join(kit.appDir, f))
  cpSync(join(REPO, 'integrations'), join(kit.root, 'integrations'), { recursive: true, filter: (s) => !s.includes('__pycache__') && !s.endsWith('/tests') && !s.includes('/artworks/') })
  execFileSync('npx', ['vite', 'build', '--base', './', '--outDir', join(kit.appDir, 'ui'), '--emptyOutDir'], { cwd: here('../'), stdio: 'pipe' })
  const csp = /^csp = "(.+)"$/m.exec(readFileSync(join(REPO, 'tools', 'package-windows.sh'), 'utf8'))?.[1]
  if (!csp) throw new Error('배포 CSP를 못 읽음')
  const index = join(kit.appDir, 'ui', 'index.html')
  writeFileSync(index, readFileSync(index, 'utf8').replace('<head>', `<head><meta http-equiv="Content-Security-Policy" content="${csp}">`))
  const delay = join(kit.root, 'delay-ms.txt'); writeFileSync(delay, '0')
  kit.wrapper = join(kit.root, 'bpy-python.sh')
  writeFileSync(kit.wrapper, `#!/bin/bash\nexec "${BPY}" -s "${here('./assets/blend/slow_sidecar.py')}" "$2" "${delay}"\n`); chmodSync(kit.wrapper, 0o755)
}
export const teardownDemoApp = () => { if (kit.root) rmSync(kit.root, { recursive: true, force: true }) }
/** 시험마다 새 사용자 폴더(PROFILE-FRESH-01) */
export const freshHome = () => { kit.home = mkdtempSync(join(kit.root, 'home-')) }

export async function launch(env: Record<string, string> = {}): Promise<{ app: ElectronApplication; page: Page; errors: string[] }> {
  const app = await _electron.launch({ executablePath: join(ELECTRON_DIR!, 'electron'),
    args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required', kit.appDir],
    env: { ...process.env, HOME: kit.home, XDG_CONFIG_HOME: join(kit.home, '.config'), NODE_OPTIONS: '', CW_BLENDER_SIDECAR: kit.wrapper, CW_CLI_CODEX: join(kit.root, 'no-codex'), ...env } as Record<string, string> })
  const page = await app.firstWindow(), errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  await app.evaluate(({ BrowserWindow }) => { BrowserWindow.getAllWindows()[0]?.setContentSize(1440, 900) })
  await app.evaluate(({ session, dialog }) => { const at = () => (globalThis as unknown as { __demoSave: string }).__demoSave; session.defaultSession.on('will-download', (_e: unknown, item: { setSavePath(p: string): void }) => { item.setSavePath(at()) }); dialog.showSaveDialog = (async () => ({ canceled: false, filePath: at() })) as unknown as typeof dialog.showSaveDialog }) // SAVE-WIN-01
  return { app, page, errors }
}
export const stage = (page: Page) => page.locator('section.blend-stage')
export async function settle(page: Page) { await expect(stage(page)).toHaveAttribute('data-blend-state', 'ready', { timeout: 120_000 }) }
export const tl = (page: Page) => page.getByRole('region', { name: '월드 타임라인' })
export const view = (page: Page, name: '결과' | '구조' | '음악' | '타임라인') => page.getByRole('button', { name, exact: true }).click()

/** 결과 화면 도구를 늘 보임(사람처럼 마우스를 먼저 움직이지 않는 시험 — music-sample-real과 같은 열쇠) */
export async function keepTools(page: Page) { await page.evaluate(() => localStorage.setItem('cw.keepTools.v1', '1')); await page.reload() }
/** 시작 화면 넘기기(빈 작품으로) */
export async function startBlank(page: Page) {
  await page.getByRole('button', { name: '구조부터 랜덤 생성' }).click(); await page.getByRole('button', { name: '이걸로 시작' }).click()
}
/** 사람이 고른 .blend 가져오기(운영체제 열기 창 — 시험은 그 창의 답만 정함) → 앱 관리 사본 */
export async function importBlend(app: ElectronApplication, page: Page, blend: string) {
  await app.evaluate(({ dialog }, p) => { (dialog as unknown as { showOpenDialog: unknown }).showOpenDialog = async () => ({ canceled: false, filePaths: [p] }) }, blend)
  const row = page.getByRole('button', { name: 'Blender 장면 가져오기(.blend)' })
  await view(page, '구조')
  if (!(await row.isVisible().catch(() => false))) {
    const sum = page.getByText('외부 프로그램 연결 · Max / TouchDesigner / Blender')
    if (!(await sum.isVisible().catch(() => false))) { await page.getByRole('button', { name: '나란히', exact: true }).click(); await page.getByRole('navigation', { name: '편집 도구 선택' }).getByRole('button', { name: '외부 연결' }).click() }
    if (!(await row.isVisible().catch(() => false))) await sum.click()
  }
  await row.click()
  await expect(page.getByText(/가져왔어요/).first()).toBeVisible({ timeout: 180_000 })
}
export async function openWork(page: Page, file: string) {
  await page.getByLabel('작품 파일 열기').first().setInputFiles(file)
  const dlg = page.getByRole('alertdialog', { name: '저장하지 않은 변경' }); if (await dlg.isVisible({ timeout: 3000 }).catch(() => false)) await dlg.getByRole('button', { name: '저장하지 않고 계속' }).click()
}
export async function save(app: ElectronApplication, page: Page, to: string) {
  await app.evaluate((_e, p) => { (globalThis as unknown as { __demoSave: string }).__demoSave = p }, to)
  if (existsSync(to)) rmSync(to)
  if (!(await page.locator('button.save-button').isVisible())) await view(page, '구조')
  const btn = page.locator('button.save-button')
  if (await btn.isVisible({ timeout: 3000 }).catch(() => false)) await btn.click()
  else await btn.evaluate((b) => (b as unknown as { click(): void }).click())
  await expect.poll(() => existsSync(to) && readFileSync(to).length > 500, { timeout: 30_000 }).toBe(true)
  await page.waitForTimeout(300)
  return readFileSync(to)
}
export const shotDir = () => { const d = process.env.CW_DEMO_SHOTS || test.info().outputPath('shots'); mkdirSync(d, { recursive: true }); return d }
export const shot = (page: Page, name: string) => page.screenshot({ path: join(shotDir(), name), timeout: 90_000 }).catch(() => undefined)
/** 숫자 기록 → app/.check/demo-0N.json */
export const dump = (name: string, n: unknown) => { mkdirSync(here('../.check'), { recursive: true }); writeFileSync(here(`../.check/${name}.json`), JSON.stringify(n, null, 1)) }
/** OSC float 한 개(TD 글·폰 컨트롤러와 같은 모양) */
export function oscFloat(address: string, v: number): Buffer {
  const pad = (s: string) => { const b = Buffer.from(s + '\0', 'ascii'); return Buffer.concat([b, Buffer.alloc((4 - (b.length % 4)) % 4)]) }
  const f = Buffer.alloc(4); f.writeFloatBE(v)
  return Buffer.concat([pad(address), pad(',f'), f])
}
export const areaText = async (page: Page) => Number(/면적 ([\d.]+)/.exec(await page.getByRole('status', { name: '3D에서 실제로 계산한 값' }).innerText())![1])
