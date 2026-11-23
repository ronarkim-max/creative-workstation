/**
 * BLEND-ALL-01(사용자 2026-11-18 22:07 "그럼 앞으로는 기본적으로 블렌더를 실행하지 않고 우리 앱 안에 있는 블렌더로 전부 다 하는 걸로 하자") — **진짜 종단**:
 * 묶인 앱(Electron · preload 다리 · file:// · 배포본 CSP) + 진짜 Blender(bpy가 깔린 Python을 사이드카로). 차리는 법은 blend-embed-real.spec.ts와 같음(그 파일 머리말).
 * 등급: e2e-real-electron + real-blender(bpy 모듈, Linux). Windows 배포본의 resources/blender로 도는 것은 사용자 PC 실기기 몫.
 * 쓰기: playwright.blend-real.config.ts 머리말.
 */
import { test, expect, _electron, type ElectronApplication, type Page } from '@playwright/test'
import { execFileSync } from 'node:child_process'
import { chmodSync, cpSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { connect } from 'node:net'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

const here = (p: string) => fileURLToPath(new URL(p, import.meta.url))
const REPO = here('../../'), ELECTRON_DIR = process.env.CW_ELECTRON_LINUX_DIR, BPY = process.env.CW_BLENDER_SIDECAR
const out: Record<string, unknown> = {}

let root = '', appDir = '', home = '', delayFile = ''
test.beforeAll(() => {
  test.skip(!ELECTRON_DIR || !BPY, 'CW_ELECTRON_LINUX_DIR(Electron)과 CW_BLENDER_SIDECAR(bpy가 깔린 Python)이 있어야 돎')
  test.setTimeout(300_000)
  root = mkdtempSync(join(tmpdir(), 'cw-blend-real-'))
  appDir = join(root, 'resources', 'app'); home = join(root, 'home'); delayFile = join(root, 'delay-ms.txt')
  mkdirSync(appDir, { recursive: true }); mkdirSync(home)
  for (const f of readdirSync(join(REPO, 'desktop'))) if ((f.endsWith('.cjs') && !f.includes('.test.')) || f === 'package.json') cpSync(join(REPO, 'desktop', f), join(appDir, f))
  cpSync(join(REPO, 'integrations'), join(root, 'integrations'), { recursive: true, filter: (s) => !s.includes('__pycache__') && !s.endsWith('/tests') })
  // UI: 지금 코드로 빌드(상대 경로) + 배포 스크립트와 같은 CSP(tools/package-windows.sh에서 그대로 읽음)
  execFileSync('npx', ['vite', 'build', '--base', './', '--outDir', join(appDir, 'ui'), '--emptyOutDir'], { cwd: here('../'), stdio: 'pipe' })
  const csp = /^csp = "(.+)"$/m.exec(readFileSync(join(REPO, 'tools', 'package-windows.sh'), 'utf8'))?.[1]
  if (!csp) throw new Error('배포 CSP를 못 읽음')
  const index = join(appDir, 'ui', 'index.html')
  writeFileSync(index, readFileSync(index, 'utf8').replace('<head>', `<head><meta http-equiv="Content-Security-Policy" content="${csp}">`))
  // 사이드카 = 진짜 bpy Python. 관리자는 `<명령> -s <스크립트> --stdio`로 켠다 → 명령 자리에 늦추는 껍데기(진짜 스크립트를 그대로 불러 돌림)
  writeFileSync(delayFile, '0')
  const wrapper = join(root, 'bpy-python.sh')
  writeFileSync(wrapper, `#!/bin/bash\nexec "${BPY}" -s "${here('./assets/blend/slow_sidecar.py')}" "$2" "${delayFile}"\n`); chmodSync(wrapper, 0o755)
  out.wrapper = wrapper
})

async function launch(): Promise<{ app: ElectronApplication; page: Page }> {
  const app = await _electron.launch({ executablePath: join(ELECTRON_DIR!, 'electron'),
    args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required', appDir],
    env: { ...process.env, HOME: home, XDG_CONFIG_HOME: join(home, '.config'), NODE_OPTIONS: '', CW_BLENDER_SIDECAR: out.wrapper as string, CW_TEST_BLEND: here('./assets/blend/test-gn-scene.blend') } as Record<string, string> })
  // 시험 장면 입구(사용자 목록에 없음 — test-scenes.ts 열쇠)를 켬: 첫 창이 뜨기 전에
  await app.context().addInitScript(() => { try { localStorage.setItem('cw.testScenes.v1', '1') } catch { /* 저장소 없음 */ } })
  const page = await app.firstWindow()
  if (await page.evaluate(() => localStorage.getItem('cw.testScenes.v1')) !== '1') { await page.evaluate(() => localStorage.setItem('cw.testScenes.v1', '1')); await page.reload() } // 첫 창이 초기 스크립트보다 먼저 떴을 때
  await app.evaluate(({ BrowserWindow }) => { BrowserWindow.getAllWindows()[0]?.setContentSize(1440, 900) })
  return { app, page }
}
const stage = (page: Page) => page.locator('section.blend-stage')
const hash = async (page: Page) => (await stage(page).getAttribute('data-blend-mesh-hash'))!
async function evalAfter(page: Page, seq: string) {
  await expect(stage(page)).not.toHaveAttribute('data-blend-eval', seq, { timeout: 30_000 })
  await expect(stage(page)).toHaveAttribute('data-blend-state', 'ready', { timeout: 30_000 })
  return (await stage(page).getAttribute('data-blend-eval'))!
}
const area = async (page: Page) => Number(/면적 ([\d.]+)/.exec(await page.getByRole('status', { name: '3D에서 실제로 계산한 값' }).innerText())![1])
test('BLEND-ALL-01 진짜 종단: 따로 설치한 Blender 다리는 안 열림 · 내장 Blender 구조 고치기(노드 끄기·수정자 더하기·물체 더하기) → 진짜 평가가 바뀜 → Undo×3 → 처음 메시', async () => {
  const numbers: Record<string, unknown> = {}
  const { app, page } = await launch()
  const errors: string[] = []; page.on('pageerror', (e) => errors.push(e.message))
  // 따로 설치한 Blender 그림 다리(7422)를 듣지 않음 — 데스크톱의 그림 서버 상태로 확인(값만, 사이드카와 무관)
  numbers.outsidePicture = await page.evaluate(() => (globalThis as unknown as { creativeConnections: { blenderPictureStatus?: () => Promise<unknown> } }).creativeConnections.blenderPictureStatus?.() ?? null)
  await page.waitForTimeout(1500) // 화면이 켜지며 그림 다리를 열 기회를 준 뒤
  numbers.port7422 = await new Promise<string>((done) => { const c = connect(7422, '127.0.0.1'); c.once('connect', () => { c.destroy(); done('listening') }); c.once('error', (e: NodeJS.ErrnoException) => done(e.code ?? 'error')) })
  expect(numbers.port7422, '따로 설치한 Blender 그림 다리(7422)를 듣지 않음').toBe('ECONNREFUSED')
  await page.getByRole('button', { name: '내장 Blender 시험 장면' }).click()
  await expect(stage(page)).toHaveAttribute('data-blend-state', 'ready', { timeout: 90_000 })
  let seq = (await stage(page).getAttribute('data-blend-eval'))!
  const h0 = await hash(page)
  await stage(page).getByRole('group', { name: '물체 고르기(키보드)' }).getByRole('button', { name: 'Branches' }).click()
  await stage(page).getByRole('button', { name: '세부 수정' }).click()
  const gn = page.getByRole('region', { name: '내장 Blender Geometry Nodes 편집' })
  const st = page.getByRole('region', { name: '내장 Blender 구조 고치기' })
  await expect(st).toBeVisible({ timeout: 30_000 })
  const a0 = await area(page)
  await gn.getByRole('checkbox', { name: '노드 끄기 Lift' }).click() // 체크는 장면 상태를 따라감(되돌리기를 묻고 맞춘 뒤 켜짐)
  await expect(gn.getByRole('checkbox', { name: '노드 끄기 Lift' })).toBeChecked({ timeout: 30_000 })
  seq = await evalAfter(page, seq)
  const h1 = await hash(page); expect(h1).not.toBe(h0)
  await st.getByRole('combobox', { name: '더할 수정자' }).selectOption('SUBSURF')
  await st.getByRole('button', { name: '수정자 더하기' }).click()
  seq = await evalAfter(page, seq)
  const a2 = await area(page); expect(await hash(page)).not.toBe(h1)
  await st.getByRole('button', { name: '물체 더하기' }).click()
  seq = await evalAfter(page, seq)
  await expect(st.getByRole('button', { name: 'CW_cube', exact: true })).toBeVisible()
  await expect(gn).toContainText('편집 기록 3')
  numbers.areas = { before: a0, afterSubsurf: a2 }
  await st.screenshot({ path: test.info().outputPath('blend-all-real.png') })
  for (let i = 0; i < 3; i++) { await page.getByRole('button', { name: /^실행 취소/ }).first().click(); seq = await evalAfter(page, seq) }
  expect(await hash(page)).toBe(h0); await expect(gn).toContainText('편집 기록 0')
  await expect(st.getByRole('button', { name: 'CW_cube', exact: true })).toHaveCount(0)
  expect(await area(page)).toBeCloseTo(a0, 6)
  expect(errors).toEqual([])
  mkdirSync(here('../.check'), { recursive: true }); writeFileSync(here('../.check/blend-all-real-numbers.json'), JSON.stringify(numbers, null, 1))
  await app.close()
})
