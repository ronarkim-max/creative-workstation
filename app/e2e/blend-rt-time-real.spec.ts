/**
 * RT-VIEW-01 · RT3 **진짜 종단**(사용자 11-22 22:53 "렌더가 된 상태로 왔다 갔다 하면서 구경도 하고 보면서 수정하고"):
 * 묶인 앱(Electron · preload · file:// · 배포 CSP) + 진짜 Blender(bpy 사이드카 — tracks · evaluate{frame}) + 작품 tidewell.cw.json.
 * 장(I~III)을 건너 타임라인을 옮길 때마다: 트랙 표본(행렬·빛 등)이 그 프레임으로 바뀌는 데 걸린 시간 · 지오메트리 프레임이 도착하는 데 걸린 시간 ·
 * 보이는 그림이 프레임마다 다름 · 되돌아가면(받아 둔 프레임) 다시 안 물음. 재생 중 미리 받기 · 재생 중 지오메트리 프레임이 계속 옴(RT-PLAYGEO-01 — 8 s 동안 센 수).
 * 숫자 → app/.check/rt-time.json · 그림 → 시험 출력 폴더(직접 봄).
 * 등급: e2e-real-electron + real-blender(bpy, Linux · 소프트웨어 GL — 그리기 속도는 PC 몫).
 */
import { test, expect, _electron, type ElectronApplication, type Page } from '@playwright/test'
import { execFileSync } from 'node:child_process'
import { cpSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

type Any = any // eslint-disable-line @typescript-eslint/no-explicit-any
const here = (p: string) => fileURLToPath(new URL(p, import.meta.url))
const REPO = here('../../'), ELECTRON_DIR = process.env.CW_ELECTRON_LINUX_DIR, BPY = process.env.CW_BLENDER_SIDECAR
const ART = join(REPO, 'integrations', 'artworks', 'tidewell')
const WORK = join(ART, 'project', 'tidewell.cw.json'), BLEND = join(ART, 'blender', 'tidewell.blend')
const N: Record<string, Any> = {}
const dump = () => { mkdirSync(here('../.check'), { recursive: true }); writeFileSync(here('../.check/rt-time.json'), JSON.stringify(N, null, 1)) }

let root = '', appDir = '', home = ''
test.beforeAll(() => {
  test.skip(!ELECTRON_DIR || !BPY, 'CW_ELECTRON_LINUX_DIR(Electron)과 CW_BLENDER_SIDECAR(bpy가 깔린 Python)이 있어야 돎')
  test.setTimeout(300_000)
  root = mkdtempSync(join(tmpdir(), 'cw-rt-time-'))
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

const stage = (page: Page) => page.locator('section.blend-stage')
const what = (page: Page) => page.getByTestId('blend-picture-kind')
const rtOf = (page: Page) => page.evaluate(() => {
  const d = (globalThis as Any).document, el = d.querySelector('[data-testid="blend-picture-kind"]'), st = d.querySelector('section.blend-stage')
  const id = st?.dataset.blendNode, rt = (globalThis as Any).__cwRt
  return { sampled: el?.dataset.rtSampled === '1', frame: Number(el?.dataset.rtFrame || NaN), geo: Number(el?.dataset.rtGeoFrame || NaN), tracks: el?.dataset.rtTracks ?? '', text: el?.innerText ?? '', stats: id ? rt.stats(id) : null, x: id ? rt.shownX(id) : {} }
})
/** 프레임 f로: 박 = (f − 시작) / fps × bpm / 60(템포 하나 — 조수정 72 BPM) */
const seekFrame = (page: Page, f: number, fps: number, start: number) => page.evaluate(([f, fps, start]) => { const c = (globalThis as Any).__cwWorld.clock; c.seek((f - start) / fps * c.get().bpm / 60) }, [f, fps, start])
const snap = async (page: Page, path: string) => { try { await page.screenshot({ path, timeout: 60_000 }) } catch (e) { (N.shotFail ??= []).push(String(e).slice(0, 120)) } }

async function launch(): Promise<{ app: ElectronApplication; page: Page }> {
  const app = await _electron.launch({ executablePath: join(ELECTRON_DIR!, 'electron'),
    args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required', appDir],
    env: { ...process.env, HOME: home, XDG_CONFIG_HOME: join(home, '.config'), NODE_OPTIONS: '', CW_BLENDER_SIDECAR: BPY! } as Record<string, string> })
  const page = await app.firstWindow()
  await app.evaluate(({ BrowserWindow }) => { BrowserWindow.getAllWindows()[0]?.setContentSize(1280, 800) })
  return { app, page }
}

test('RT-VIEW-01 RT3 진짜 종단: 조수정 장을 건너 끌기 → 트랙 표본은 바로 · 지오메트리 프레임은 정해진 시간 안 · 되돌아가면 다시 안 물음 · 재생 중 미리 받기', async () => {
  test.setTimeout(1_200_000)
  const { app, page } = await launch()
  const errors: string[] = []; page.on('pageerror', (e) => errors.push(e.message))
  try {
    await app.evaluate(({ dialog }, p) => { (dialog as unknown as { showOpenDialog: unknown }).showOpenDialog = async () => ({ canceled: false, filePaths: [p] }) }, BLEND)
    await page.getByRole('button', { name: '구조부터 랜덤 생성' }).click(); await page.getByRole('button', { name: '이걸로 시작' }).click()
    const row = page.getByRole('button', { name: 'Blender 장면 가져오기(.blend)' })
    await page.getByRole('button', { name: '구조', exact: true }).click()
    if (!(await row.isVisible().catch(() => false))) {
      const sum = page.getByText('외부 프로그램 연결 · Max / TouchDesigner / Blender')
      if (!(await sum.isVisible().catch(() => false))) { await page.getByRole('button', { name: '나란히', exact: true }).click(); await page.getByRole('navigation', { name: '편집 도구 선택' }).getByRole('button', { name: '외부 연결' }).click() }
      if (!(await row.isVisible().catch(() => false))) await sum.click()
    }
    await row.click()
    await expect(page.getByText(/가져왔어요/).first()).toBeVisible({ timeout: 180_000 })
    await page.getByLabel('작품 파일 열기').first().setInputFiles(WORK)
    const dlg = page.getByRole('alertdialog', { name: '저장하지 않은 변경' }); if (await dlg.isVisible({ timeout: 3000 }).catch(() => false)) await dlg.getByRole('button', { name: '저장하지 않고 계속' }).click()
    await page.getByRole('button', { name: '결과', exact: true }).click({ timeout: 180_000 }) // 작품을 여는 동안 화면 스레드가 오래 막힐 수 있음(VM)
    await expect(stage(page)).toHaveAttribute('data-blend-state', 'ready', { timeout: 180_000 })
    const out = test.info().outputPath('shots'); mkdirSync(out, { recursive: true })
    // 트랙(지금 자리 조각)이 옴
    const tT = Date.now()
    await expect(what(page)).toHaveAttribute('data-rt-tracks', 'ready', { timeout: 300_000 })
    N.tracksFirstMs = Date.now() - tT
    N.afterOpen = await rtOf(page)
    const range = await page.evaluate(() => { const st = (globalThis as Any).document.querySelector('section.blend-stage'); return (globalThis as Any).__cwRt.range(st.dataset.blendNode) ?? null })
    const fps = range?.fps ?? 24, start = range?.start ?? 1
    N.range = range
    expect(N.afterOpen.stats.geometry.length).toBeGreaterThan(0) // 조수정: 시간에 따라 모양이 바뀌는 물체(수면 등)가 있음
    await snap(page, join(out, 'r0-opened.png'))
    // 연 직후 화면 스레드가 첫 장면(메시 수 MB)을 받는 동안 오래 막힘(4판: 첫 옮기기 24 s — VM 소프트웨어 GL) — 가라앉은 뒤부터 잼
    await expect.poll(async () => (await rtOf(page)).geo, { timeout: 120_000, intervals: [200] }).toBe(1)
    await page.waitForTimeout(5000)

    // ── 장 I~III을 건너 끌기
    const FR = [481, 1121, 1761, 2401, 3041]
    N.scrub = []
    for (const f of FR) {
      const n0 = (await rtOf(page)).stats.evaluated
      const t0 = Date.now()
      await seekFrame(page, f, fps, start)
      await expect.poll(async () => (await rtOf(page)).frame, { timeout: 30_000, intervals: [50] }).toBe(f)
      const tFrame = Date.now() - t0
      await expect.poll(async () => { const r = await rtOf(page); return r.frame === f && r.sampled }, { timeout: 60_000, intervals: [50] }).toBe(true)
      const tSample = Date.now() - t0
      await expect.poll(async () => (await rtOf(page)).geo, { timeout: 120_000, intervals: [100] }).toBe(f)
      const tGeo = Date.now() - t0
      const s = await rtOf(page)
      N.scrub.push({ f, tFrameMs: tFrame, tSampleMs: tSample, tGeoMs: tGeo, evaluated: s.stats.evaluated - n0, text: s.text, x: s.x }); dump()
      await page.waitForTimeout(1500) // 그림이 일꾼에서 그려질 시간(소프트웨어 GL)
      await snap(page, join(out, `r1-frame-${f}.png`))
    }
    // 받아 둔 조각 안에서 옮기기(3041 → 3060 · 같은 조각): 트랙 표본이 바로
    await page.waitForTimeout(6000) // 이웃 조각을 쉴 때 받을 시간
    { const t0 = Date.now(); await seekFrame(page, 3060, fps, start)
      await expect.poll(async () => { const r = await rtOf(page); return r.frame === 3060 && r.sampled }, { timeout: 30_000, intervals: [50] }).toBe(true)
      N.nearSampleMs = Date.now() - t0 }
    // 되돌아가기: 받아 둔 프레임은 다시 안 물음(같은 열쇠)
    await expect.poll(async () => (await rtOf(page)).geo, { timeout: 120_000, intervals: [100] }).toBe(3060) // 3060 평가가 끝난 뒤에 셈
    const before = (await rtOf(page)).stats, nBack = before.evaluated
    await seekFrame(page, 1121, fps, start)
    await expect.poll(async () => (await rtOf(page)).geo, { timeout: 10_000 }).toBe(1121)
    await page.waitForTimeout(800)
    const after = (await rtOf(page)).stats
    N.back = { evaluatedAgain: after.evaluated - nBack, sameKey: after.key === before.key }
    expect(N.back.sameKey).toBe(true)
    expect(N.back.evaluatedAgain).toBe(0)
    // ── 재생 중 미리 받기(장 II 안에서 8초)
    await page.evaluate(() => (globalThis as Any).__cwWorld.clock.play())
    await expect.poll(() => page.evaluate(() => (globalThis as Any).__cwWorld.clock.get().playing), { timeout: 30_000 }).toBe(true)
    const p0 = (await rtOf(page)).stats
    const samples: Any[] = []
    const t1 = Date.now()
    const fieldsOf = () => page.evaluate(() => { const st = (globalThis as Any).document.querySelector('section.blend-stage'); return (globalThis as Any).__cwRt.shownFields(st.dataset.blendNode).Crystal ?? null })
    const crystalStill = await fieldsOf() // RT-Q4: 재생 직전(멈춰서 옮겨 받은 프레임 1121)의 결정 칸
    const crystalPlay: Any[] = []
    while (Date.now() - t1 < 8000) { const s = await rtOf(page); samples.push({ t: Date.now() - t1, frame: s.frame, geo: s.geo, key: s.stats.key, text: s.text }); if (Number.isFinite(s.geo)) crystalPlay.push({ geo: s.geo, ...(await fieldsOf()) }); await page.waitForTimeout(400) }
    await snap(page, join(out, 'r2-playing.png'))
    const p1 = (await rtOf(page)).stats
    await page.evaluate(() => (globalThis as Any).__cwWorld.clock.stop())
    // RT-PLAYGEO-01(PC P37: 재생 중 25 s 넘게 "지오메트리 계산 중…"): 재생 중 들어온 지오메트리 프레임 수 · 보인 지오메트리가 지금보다 몇 프레임 뒤였나 · 실시간 값(열쇠 뒤 몫)이 몇 번 바뀌었나
    const arrived = p1.arrived.slice(p0.arrived.length >= 256 ? 0 : p0.arrived.length), lags = samples.filter((x) => Number.isFinite(x.geo)).map((x) => x.frame - x.geo).sort((a, b) => a - b)
    N.play = { samples, prefetched: p1.prefetched - p0.prefetched, evaluated: p1.evaluated - p0.evaluated, skipped: p1.skipped - p0.skipped, dropped: p1.dropped - p0.dropped, avgMs: p1.avgMs,
      arrived: arrived.length, arrivedFrames: arrived, lagMedian: lags[Math.floor(lags.length / 2)] ?? null, lagMax: lags[lags.length - 1] ?? null, keys: new Set(samples.map((x) => x.key)).size,
      geoDistinct: new Set(samples.map((x) => x.geo).filter(Number.isFinite)).size }
    N.crystalFields = { still: crystalStill, playing: crystalPlay }
    dump()
    // RT-Q4(PC P38 재생 중 결정이 평평한 판): 재생 중 도착한 지오메트리 프레임의 결정 메시에도 그리기 칸이 다 있음 — 법선·재질 칸(결정·균열·금 바늘)·삼각형마다 칸·점마다 방출(점 수 × 3)
    expect(crystalStill?.vertexEmission).toBe(crystalStill.nv * 3)
    expect(crystalPlay.length).toBeGreaterThan(0)
    for (const c of crystalPlay) { expect(c.normals).toBe(c.nv * 3); expect(c.materials).toBe(crystalStill.materials); expect(c.faceMaterial).toBe(c.tris); expect(c.vertexEmission).toBe(c.nv * 3) }
    // 단언(이 VM 2코어 · 소프트웨어 GL — 느슨한 상한 · 2판에서 화면 스레드가 5.4 s 막힌 적 있음): 화면 프레임 6 s 안 · 지오메트리 프레임은 60 s 안 · 프레임마다 보이는 것이 다름
    for (const r of N.scrub) { expect(r.tFrameMs).toBeLessThan(6000); expect(r.tSampleMs).toBeLessThan(30_000); expect(r.tGeoMs).toBeLessThan(60_000) }
    expect(N.nearSampleMs).toBeLessThan(2500)
    expect(N.play.evaluated).toBeGreaterThan(0)
    expect(N.play.prefetched).toBeGreaterThan(0)
    // 재생 중 지오메트리가 계속 옴(이 VM: 화면 스레드 · 소프트웨어 GL이 함께 느림 — PC 목표 0.5 s마다 · 여기는 8 s에 6장 이상 · 보인 프레임이 셋 이상 다름 · 가운데 뒤짐 2 s(48프레임) 안)
    expect(N.play.arrived).toBeGreaterThanOrEqual(6)
    expect(N.play.geoDistinct).toBeGreaterThanOrEqual(3)
    expect(N.play.lagMedian).not.toBeNull(); expect(N.play.lagMedian).toBeLessThanOrEqual(48)
    expect(errors).toEqual([])
  } finally { dump(); await app.close().catch(() => undefined) }
})
