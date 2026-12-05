/**
 * OPEN-BLEND-NEAR-01 진짜 종단: 다른 컴퓨터(= **새 프로필** · 앱 관리 폴더 빈 상태)에서 가져오기 없이 작품 파일만 연다.
 *  ① 작품 파일 옆 tidewell.blend가 **지문이 다른** 판(한 바이트 덧붙임) → 가져오지 않음 · 알림에 "지문이 달라" · 관리 폴더 비어 있음 · 장면 ready 아님
 *  ② 작품 파일 + 그 아래 blender/tidewell.blend(진짜 원본과 같은 지문) → 알림 "작품 파일 옆 blender/tidewell.blend에서 장면을 가져왔어요(지문 같음)" →
 *     관리 사본 <sha256>.blend 하나 · 장면 ready · 원본 바이트 그대로
 * 등급: e2e-real-electron(preload webUtils 경로 · file:// · 배포 CSP) + real-blender(bpy, Linux). Windows 배포본은 아님(PC 몫).
 */
import { test, expect, _electron } from '@playwright/test'
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { cpSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

const here = (p: string) => fileURLToPath(new URL(p, import.meta.url))
const REPO = here('../../'), ELECTRON_DIR = process.env.CW_ELECTRON_LINUX_DIR, BPY = process.env.CW_BLENDER_SIDECAR
const ART = join(REPO, 'integrations', 'artworks', 'tidewell')
const WORK = join(ART, 'project', 'tidewell.cw.json'), BLEND = join(ART, 'blender', 'tidewell.blend')
const sha = (b: Buffer) => createHash('sha256').update(b).digest('hex')

let root = '', appDir = '', home = ''
test.beforeAll(() => {
  test.skip(!ELECTRON_DIR || !BPY, 'CW_ELECTRON_LINUX_DIR(Electron)과 CW_BLENDER_SIDECAR(bpy가 깔린 Python)이 있어야 돎')
  test.setTimeout(300_000)
  root = mkdtempSync(join(tmpdir(), 'cw-blend-near-'))
  appDir = join(root, 'resources', 'app'); home = join(root, 'home')
  mkdirSync(appDir, { recursive: true }); mkdirSync(home)
  for (const f of readdirSync(join(REPO, 'desktop'))) if ((f.endsWith('.cjs') && !f.includes('.test.')) || f === 'package.json') cpSync(join(REPO, 'desktop', f), join(appDir, f))
  cpSync(join(REPO, 'integrations'), join(root, 'integrations'), { recursive: true, filter: (s) => !s.includes('__pycache__') && !s.endsWith('/tests') && !s.includes('/artworks/') })
  execFileSync('npx', ['vite', 'build', '--base', './', '--outDir', join(appDir, 'ui'), '--emptyOutDir'], { cwd: here('../'), stdio: 'pipe' })
  const csp = /^csp = "(.+)"$/m.exec(readFileSync(join(REPO, 'tools', 'package-windows.sh'), 'utf8'))?.[1]
  if (!csp) throw new Error('배포 CSP를 못 읽음')
  const index = join(appDir, 'ui', 'index.html')
  writeFileSync(index, readFileSync(index, 'utf8').replace('<head>', `<head><meta http-equiv="Content-Security-Policy" content="${csp}">`))
})
test.afterAll(() => { if (root) rmSync(root, { recursive: true, force: true }) })

test('OPEN-BLEND-NEAR-01 진짜 종단: 새 프로필에서 작품 파일만 열기 — 지문 다른 옆 .blend는 안 가져옴 · 같은 지문은 가져와 장면 ready', async () => {
  test.setTimeout(600_000)
  const blendBytes = readFileSync(BLEND), blendSha = sha(blendBytes)
  expect(readFileSync(WORK, 'utf8')).toContain(`${blendSha}.blend`) // 작품 파일이 가리키는 사본 = 원본 지문
  // 받은 폴더 둘(다른 컴퓨터에 작품 파일과 .blend를 같이 옮긴 모양)
  const bad = join(root, 'share-bad'), good = join(root, 'share-good')
  mkdirSync(bad); cpSync(WORK, join(bad, 'tidewell.cw.json')); writeFileSync(join(bad, 'tidewell.blend'), Buffer.concat([blendBytes, Buffer.from([0])]))
  mkdirSync(join(good, 'blender'), { recursive: true }); cpSync(WORK, join(good, 'tidewell.cw.json')); cpSync(BLEND, join(good, 'blender', 'tidewell.blend'))

  const app = await _electron.launch({ executablePath: join(ELECTRON_DIR!, 'electron'),
    args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', appDir],
    env: { ...process.env, HOME: home, XDG_CONFIG_HOME: join(home, '.config'), NODE_OPTIONS: '', CW_BLENDER_SIDECAR: BPY! } as Record<string, string> })
  try {
    const page = await app.firstWindow()
    const errors: string[] = []; page.on('pageerror', (e) => errors.push(e.message))
    await app.evaluate(({ BrowserWindow }) => { BrowserWindow.getAllWindows()[0]?.setContentSize(1440, 900) })
    const managed = join(await app.evaluate(({ app: a }) => a.getPath('userData')), 'blend-scenes')
    const copies = () => (existsSync(managed) ? readdirSync(managed).filter((f) => f.endsWith('.blend')) : [])
    expect(copies()).toEqual([]) // 새 프로필 — 가져온 장면 없음
    await page.getByRole('button', { name: '구조부터 랜덤 생성' }).click(); await page.getByRole('button', { name: '이걸로 시작' }).click()
    const open = async (file: string) => {
      await page.getByLabel('작품 파일 열기').first().setInputFiles(file)
      const dlg = page.getByRole('alertdialog', { name: '저장하지 않은 변경' }); if (await dlg.isVisible({ timeout: 3000 }).catch(() => false)) await dlg.getByRole('button', { name: '저장하지 않고 계속' }).click()
    }
    const stage = page.locator('section.blend-stage')

    // ① 지문이 다른 옆 .blend — 이름이 같아도 가져오지 않음
    await open(join(bad, 'tidewell.cw.json'))
    await expect(page.getByText(/지문이 달라 가져오지 않았어요/).first()).toBeVisible({ timeout: 60_000 })
    await expect(page.getByText(/tidewell\.blend\(지문 [0-9a-f]{8}…\)이 이 컴퓨터에 없어요/).first()).toBeVisible()
    expect(copies()).toEqual([])
    await page.getByRole('button', { name: '결과', exact: true }).click()
    await expect(stage).not.toHaveAttribute('data-blend-state', 'ready', { timeout: 5_000 })
    await page.screenshot({ path: test.info().outputPath('near-mismatch.png') })

    // ② 같은 지문(한 단계 아래 blender/) — 가져와 장면 ready
    const t0 = Date.now()
    await open(join(good, 'tidewell.cw.json'))
    await expect(page.getByText('작품 파일 옆 blender/tidewell.blend에서 장면을 가져왔어요(지문 같음)').first()).toBeVisible({ timeout: 60_000 })
    expect(copies()).toEqual([`${blendSha}.blend`])
    expect(sha(readFileSync(join(managed, `${blendSha}.blend`)))).toBe(blendSha)
    await page.getByRole('button', { name: '결과', exact: true }).click().catch(() => {})
    await expect(stage).toContainText('tidewell.blend', { timeout: 60_000 })
    await expect(stage).toHaveAttribute('data-blend-state', 'ready', { timeout: 180_000 })
    test.info().annotations.push({ type: 'open-to-ready-ms', description: String(Date.now() - t0) })
    await page.screenshot({ path: test.info().outputPath('near-ready.png') })
    expect(sha(readFileSync(join(good, 'blender', 'tidewell.blend')))).toBe(blendSha) // 원본은 읽기만
    expect(sha(readFileSync(BLEND))).toBe(blendSha)
    expect(errors).toEqual([])
  } finally { await app.close().catch(() => {}) }
})
