/**
 * ART-TIDEWELL-01 「조수정 — Tidewell」 통합 **진짜 종단**: 묶인 앱(Electron · preload · file:// · 배포 CSP) + 진짜 Blender(bpy 5.3 사이드카) + 진짜 음악 엔진(libpd 포함).
 * 작품 파일(integrations/artworks/tidewell/project/tidewell.cw.json — build_project.ts가 앱 명령만으로 지음)을 연다.
 *  ① 사람이 tidewell.blend를 가져옴(앱 관리 사본 — 같은 sha256 = 작품 파일이 가리키는 사본 이름) → 작품 파일 열기 → 장면 ready · 원본 지문 같음 · 잇기 3줄
 *  ② E3 고리 5(멈춤): 월드 자리 장 I(박 24) → 장 III(박 152 = Dissolve 꼭대기) — Blender 프레임·평가 면적·메시가 바뀜 · Pd 성장 레인 값이 바뀜
 *  ③ E3 고리 1·2(재생 — 장 II): 물방울 박 → Growth(실시간 값) → 진짜 평가 면적 → Pd [r cw_area] 값 · 심부 드론 FM 지수(엔진이 쓰는 값) — 모두 여러 값으로 움직임 · 오디오 놓침 0
 *  ④ E5: 결과에서 GN 노드 값 · 재질 노드 값 · 시퀀서 클립 · Pd 패치 · 레인 점을 고침 → 결과가 바뀜 → 실행 취소 5번 → 처음 메시 해시·재질 지문 · 저장한 작품 = 처음 작품 파일(바이트)
 *  ⑤ E7: 저장 → 앱 종료 → 다시 켜 열기 → 같은 메시 해시·편곡·잇기·레인
 *  ⑥ E7: 실시간 재생 몇 초 — 놓침 0 · 화면 오류 0 · 메모리(화면 JS 힙 · 앱 프로세스 · 사이드카 RSS) 앞뒤
 * 숫자 → app/.check/artwork-tidewell.json · 장 그림 → CW_TIDEWELL_SHOTS(없으면 시험 출력 폴더).
 * 등급: e2e-real-electron + real-blender(bpy, Linux) + real-audio-engine(가짜 출력 장치 · 귀로 듣지 않음). Windows 배포본·진짜 TD·Max는 아님(PC 몫).
 */
import { test, expect, _electron, type ElectronApplication, type Page } from '@playwright/test'
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { chmodSync, cpSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

const here = (p: string) => fileURLToPath(new URL(p, import.meta.url))
const REPO = here('../../'), ELECTRON_DIR = process.env.CW_ELECTRON_LINUX_DIR, BPY = process.env.CW_BLENDER_SIDECAR
const ART = join(REPO, 'integrations', 'artworks', 'tidewell')
const WORK = join(ART, 'project', 'tidewell.cw.json'), BLEND = join(ART, 'blender', 'tidewell.blend')
const sha = (b: Buffer | string) => createHash('sha256').update(b).digest('hex')
const N: Record<string, any> = {} // eslint-disable-line @typescript-eslint/no-explicit-any
/** 숫자를 단계마다 남김(중간에 실패해도 거기까지의 숫자가 남음) */
const dump = () => { mkdirSync(here('../.check'), { recursive: true }); writeFileSync(here('../.check/artwork-tidewell.json'), JSON.stringify(N, null, 1)) }

let root = '', appDir = '', home = '', delayFile = ''
test.beforeAll(() => {
  test.skip(!ELECTRON_DIR || !BPY, 'CW_ELECTRON_LINUX_DIR(Electron)과 CW_BLENDER_SIDECAR(bpy가 깔린 Python)이 있어야 돎')
  test.setTimeout(300_000)
  root = mkdtempSync(join(tmpdir(), 'cw-tidewell-real-'))
  appDir = join(root, 'resources', 'app'); home = join(root, 'home'); delayFile = join(root, 'delay-ms.txt')
  mkdirSync(appDir, { recursive: true }); mkdirSync(home)
  for (const f of readdirSync(join(REPO, 'desktop'))) if ((f.endsWith('.cjs') && !f.includes('.test.')) || f === 'package.json') cpSync(join(REPO, 'desktop', f), join(appDir, f))
  cpSync(join(REPO, 'integrations'), join(root, 'integrations'), { recursive: true, filter: (s) => !s.includes('__pycache__') && !s.endsWith('/tests') && !s.includes('/artworks/') })
  execFileSync('npx', ['vite', 'build', '--base', './', '--outDir', join(appDir, 'ui'), '--emptyOutDir', ...(process.env.CW_PERF_PROFILE === 'names' ? ['--minify', 'false'] : [])], { cwd: here('../'), stdio: 'pipe' })
  const csp = /^csp = "(.+)"$/m.exec(readFileSync(join(REPO, 'tools', 'package-windows.sh'), 'utf8'))?.[1]
  if (!csp) throw new Error('배포 CSP를 못 읽음')
  const index = join(appDir, 'ui', 'index.html')
  writeFileSync(index, readFileSync(index, 'utf8').replace('<head>', `<head><meta http-equiv="Content-Security-Policy" content="${csp}">`))
  writeFileSync(delayFile, '0')
  const wrapper = join(root, 'bpy-python.sh')
  writeFileSync(wrapper, `#!/bin/bash\nexec "${BPY}" -s "${here('./assets/blend/slow_sidecar.py')}" "$2" "${delayFile}"\n`); chmodSync(wrapper, 0o755)
  N.wrapper = wrapper
})
test.afterAll(() => { if (root) rmSync(root, { recursive: true, force: true }) })

async function launch(): Promise<{ app: ElectronApplication; page: Page }> {
  const app = await _electron.launch({ executablePath: join(ELECTRON_DIR!, 'electron'),
    args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required', '--enable-precise-memory-info', appDir],
    env: { ...process.env, HOME: home, XDG_CONFIG_HOME: join(home, '.config'), NODE_OPTIONS: '', CW_BLENDER_SIDECAR: N.wrapper as string } as Record<string, string> })
  const page = await app.firstWindow()
  await app.evaluate(({ BrowserWindow }) => { BrowserWindow.getAllWindows()[0]?.setContentSize(1440, 900) })
  // 저장 창(운영체제)은 시험이 못 누름 — 사람이 고를 자리만 정함(앱의 내려받기 처리는 그대로)
  await app.evaluate(({ session, dialog }) => { const at = () => (globalThis as unknown as { __twSave: string }).__twSave; session.defaultSession.on('will-download', (_e: unknown, item: { setSavePath(p: string): void }) => { item.setSavePath(at()) }); dialog.showSaveDialog = (async () => ({ canceled: false, filePath: at() })) as unknown as typeof dialog.showSaveDialog }) // SAVE-WIN-01
  return { app, page }
}
const stage = (page: Page) => page.locator('section.blend-stage')
const hash = async (page: Page) => (await stage(page).getAttribute('data-blend-mesh-hash'))!
async function settle(page: Page) { await expect(stage(page)).toHaveAttribute('data-blend-state', 'ready', { timeout: 120_000 }) }
async function evalAfter(page: Page, seq: string) {
  await expect(stage(page)).not.toHaveAttribute('data-blend-eval', seq, { timeout: 120_000 })
  await settle(page)
  return (await stage(page).getAttribute('data-blend-eval'))!
}
type Any = any // eslint-disable-line @typescript-eslint/no-explicit-any
/** 음악 엔진·잇기·월드 시계의 지금 값 */
const probe = (page: Page) => page.evaluate(() => {
  const g = globalThis as Any, t = g.__cwMusic.transport, v = g.__cwBlendLink.now(), w = g.__cwWorld
  const fm = (m: Any) => m?.tracks.flatMap((x: Any) => x.chain).find((x: Any) => x.type === 'fm')?.params.index as number | undefined
  return { state: t.state as string, applied: t.applied.length as number, missed: t.missed.length as number, reportMissed: (t.report?.missed ?? -1) as number, pdWasm: !!t.report?.pdWasm, load: t.health?.().load ?? null,
    fm: fm(t.current), running: v.running as boolean, inputs: v.inputs as Record<string, number>, outputs: v.outputs as Record<string, { measured: number; value: number }>, stats: v.stats,
    beat: w.clock.get().positionBeats as number, blender: w.run.getView().blender as { state: string; why: string; sent: number }, pdLanes: (t.current?.pdLanes?.length ?? 0) as number,
    heap: (performance as Any).memory?.usedJSHeapSize ?? null, now: performance.now() }
})
const tl = (page: Page) => page.getByRole('region', { name: '월드 타임라인' })
/** 월드 자리 옮기기: 타임라인 눈금자에서 Home → Shift+→(한 마디씩) · 남은 박은 →(한 박씩) — 사람이 키보드로 하는 길 */
async function seekBeat(page: Page, beat: number) {
  const r = tl(page).getByRole('slider', { name: '타임라인 자리(박)' })
  await r.focus(); await page.keyboard.press('Home')
  for (let i = 0; i < Math.floor(beat / 4); i++) await page.keyboard.press('Shift+ArrowRight')
  for (let i = 0; i < beat % 4; i++) await page.keyboard.press('ArrowRight')
  await expect.poll(async () => (await probe(page)).beat).toBeCloseTo(beat, 3)
}
async function save(app: ElectronApplication, page: Page, to: string) {
  await app.evaluate((_e, p) => { (globalThis as unknown as { __twSave: string }).__twSave = p }, to)
  if (existsSync(to)) rmSync(to)
  // 저장 단추는 구조 보기의 도구 줄에 있음(결과 보기에는 없음 · 저장 글쇠 없음 — 관찰)
  if (!(await page.locator('button.save-button').isVisible())) await page.getByRole('button', { name: '구조', exact: true }).click()
  const btn = page.locator('button.save-button')
  if (await btn.isVisible({ timeout: 3000 }).catch(() => false)) await btn.click()
  else { // 관찰 기록: 저장 단추가 보이지 않는 때(보기·도구 상태를 남김) — 같은 단추의 같은 처리(onClick)를 DOM으로 누름
    const why = await page.evaluate(() => { const g = globalThis as Any, m = g.document.querySelector('main.workstation'), b = g.document.querySelector('button.save-button'); const r = b?.getBoundingClientRect(); return { view: m?.dataset.view, chrome: m?.dataset.chrome, rect: r ? [r.x, r.y, r.width, r.height] : null, vis: b ? g.getComputedStyle(b).visibility : null, disp: b ? g.getComputedStyle(b.parentElement).display : null } })
    ;(N.saveHidden ??= []).push(why)
    await btn.evaluate((b) => (b as unknown as { click(): void }).click())
  }
  await expect.poll(() => existsSync(to) && readFileSync(to).length > 1000, { timeout: 30_000 }).toBe(true)
  await page.waitForTimeout(300)
  return readFileSync(to)
}
async function openWork(page: Page, file: string) {
  await page.getByLabel('작품 파일 열기').first().setInputFiles(file)
  const dlg = page.getByRole('alertdialog', { name: '저장하지 않은 변경' }); if (await dlg.isVisible({ timeout: 3000 }).catch(() => false)) await dlg.getByRole('button', { name: '저장하지 않고 계속' }).click()
}
const shotDir = () => { const d = process.env.CW_TIDEWELL_SHOTS || test.info().outputPath('shots'); mkdirSync(d, { recursive: true }); return d }
/** PERF-LINK-01: 화면 스레드 긴 일(long task ≥ 50 ms) — 시각·길이를 모아 둠(창마다 잘라 봄) */
const watchLong = (page: Page) => page.evaluate(() => {
  const g = globalThis as Any; if (g.__twLT) return
  g.__twLT = [] as { s: number; d: number }[]
  new PerformanceObserver((l) => { for (const e of l.getEntries()) g.__twLT.push({ s: e.startTime, d: e.duration }) }).observe({ type: 'longtask' as Any, buffered: true })
})
const longIn = async (page: Page, from: number, to: number) => {
  const xs = (await page.evaluate(() => (globalThis as Any).__twLT as { s: number; d: number }[])).filter((e) => e.s >= from && e.s < to).map((e) => e.d)
  return { count: xs.length, maxMs: Math.round(Math.max(0, ...xs)), sumMs: Math.round(xs.reduce((a, b) => a + b, 0)), over200: xs.filter((d) => d > 200).length, windowMs: Math.round(to - from) }
}
/** PERF-LINK-01: 사이드카 답의 종류별 수·바이트(시험 감싸개 slow_sidecar.py가 씀) */
type Wire = Record<string, { n: number; bytes: number; ms: number; maxBytes: number }>
const wire = (): Wire => { try { return JSON.parse(readFileSync(delayFile + '.wire.json', 'utf8')) as Wire } catch { return {} } }
const wireDelta = (a: Wire, b: Wire) => Object.fromEntries(Object.keys(b).map((k) => [k, { n: b[k]!.n - (a[k]?.n ?? 0), bytes: b[k]!.bytes - (a[k]?.bytes ?? 0), ms: Math.round(b[k]!.ms - (a[k]?.ms ?? 0)) }]).filter(([, v]) => (v as { n: number }).n > 0))
function sidecarRss(): number | null { try { const o = execFileSync('ps', ['-eo', 'rss,args'], { encoding: 'utf8' }); const rows = o.split('\n').filter((l) => l.includes('blender_sidecar.py') && !l.includes('bash')); return rows.reduce((s, l) => s + Number(l.trim().split(/\s+/)[0]), 0) * 1024 } catch { return null } }
const appMem = (app: ElectronApplication) => app.evaluate(({ app: a }) => a.getAppMetrics().reduce((s: number, m: { memory: { workingSetSize: number } }) => s + m.memory.workingSetSize, 0) * 1024)

test('ART-TIDEWELL-01 진짜 종단: 작품 파일 열기 → 고리 5(장 I→III) · 고리 1·2(박 → Growth → 면적 → Pd·FM) · E5 고치기·실행 취소 · E7 저장·종료·다시 열기 · 재생 안정', async () => {
  test.setTimeout(1_500_000)
  const blendSha = sha(readFileSync(BLEND)), workBytes = readFileSync(WORK)
  N.blendSha = blendSha; N.workSha = sha(workBytes)
  let { app, page } = await launch()
  const errors: string[] = []; page.on('pageerror', (e) => errors.push(e.message))

  // ── ① 사람이 tidewell.blend를 가져옴(사본) → 작품 파일 열기
  await app.evaluate(({ dialog }, p) => { (dialog as unknown as { showOpenDialog: unknown }).showOpenDialog = async () => ({ canceled: false, filePaths: [p] }) }, BLEND)
  await page.getByRole('button', { name: '구조부터 랜덤 생성' }).click(); await page.getByRole('button', { name: '이걸로 시작' }).click()
  const row = page.getByRole('button', { name: 'Blender 장면 가져오기(.blend)' })
  await page.getByRole('button', { name: '구조', exact: true }).click()
  if (!(await row.isVisible().catch(() => false))) {
    const sum = page.getByText('외부 프로그램 연결 · Max / TouchDesigner / Blender')
    if (!(await sum.isVisible().catch(() => false))) { await page.getByRole('button', { name: '나란히', exact: true }).click(); await page.getByRole('navigation', { name: '편집 도구 선택' }).getByRole('button', { name: '외부 연결' }).click() }
    if (!(await row.isVisible().catch(() => false))) await sum.click()
  }
  const tImport = Date.now()
  await row.click()
  await expect(page.getByText(/가져왔어요/).first()).toBeVisible({ timeout: 180_000 })
  N.importMs = Date.now() - tImport
  const managed = join(await app.evaluate(({ app: a }) => a.getPath('userData')), 'blend-scenes')
  expect(readdirSync(managed).filter((f) => f.endsWith('.blend'))).toEqual([`${blendSha}.blend`])
  const tOpen = Date.now()
  await openWork(page, WORK)
  await page.getByRole('button', { name: '결과', exact: true }).click()
  await expect(stage(page)).toContainText('tidewell.blend', { timeout: 60_000 })
  await settle(page)
  N.openToReadyMs = Date.now() - tOpen
  // TIDE-RENDER-01: 전체 맞춤 시점은 동굴(안쪽을 보는 벽) 바깥 → 처음 자유 시점은 장면 카메라 자리(그 시점의 Cycles 그림 휘도는 tools/artwork-tidewell-render.test.ts)
  await expect(stage(page)).toHaveAttribute('data-blend-start', 'camera', { timeout: 30_000 })
  await expect(stage(page)).toHaveAttribute('data-blend-view', 'free')
  await page.screenshot({ path: join(shotDir(), 'tidewell-start-view.png') })
  let seq = (await stage(page).getAttribute('data-blend-eval'))!
  // 구조 보기: 원본 지문 · 잇기 3줄(박 → Growth · 면적 → Pd · 면적 → FM)
  await stage(page).getByRole('group', { name: '물체 고르기(키보드)' }).getByRole('button', { name: 'Crystal', exact: true }).click()
  await stage(page).getByRole('button', { name: '세부 수정' }).click()
  const gn = page.getByRole('region', { name: '내장 Blender Geometry Nodes 편집' })
  await expect(gn).toHaveAttribute('data-blend-group', 'TW_Crystal', { timeout: 60_000 })
  await expect(gn).toContainText('원본 지문 같음')
  N.gnNodes = await gn.locator('[data-gn-node]').count()
  expect(N.gnNodes as number).toBeGreaterThan(150) // 진짜 그룹(노드 211 — art-blend 기록)
  const linksPanel = page.getByRole('region', { name: '내장 Blender 장면과 음악 잇기' })
  await expect(linksPanel.locator('[data-blend-link]')).toHaveCount(3)
  await page.getByRole('button', { name: '결과', exact: true }).click()

  // ── ② 고리 5(멈춤): 장 I(박 24 · 프레임 481) → 장 III(박 152 · 프레임 3041, Dissolve 0.72 꼭대기)
  await page.getByRole('button', { name: '타임라인', exact: true }).click()
  await expect(tl(page)).toBeVisible()
  const lane = tl(page).locator('.wt-lane').first()
  await expect(lane).toContainText('[r cw_growth]') // 이 작업에서 고친 레인 → Pd 받는 이름
  await stage(page).getByRole('listbox', { name: '뷰포트 시점' }).selectOption('Cam') // 장면 카메라(장마다 키)
  await watchLong(page)
  const seekMs: number[] = []
  const at = async (beat: number, name: string) => {
    await seekBeat(page, beat)
    const frame = Math.round(1 + (beat * 60 / 72) * 24), tSeek = Date.now()
    await expect.poll(async () => (await probe(page)).blender.why, { timeout: 120_000 }).toContain(`장면 프레임 ${frame}`)
    // PERF-LINK-01: 자리를 옮긴 뒤 그 프레임의 평가가 화면에 들어오기까지(프레임 답 → 다시 평가 → ready — 프레임 답과 같은 차례에 busy가 됨)
    await settle(page)
    seekMs.push(Date.now() - tSeek)
    await page.waitForTimeout(2500); await settle(page)
    await page.screenshot({ path: join(shotDir(), `tidewell-${name}.png`) })
    // 면적: 구조 보기 GN 편집 칸의 '3D에서 실제로 계산한 값'(고른 물체 Crystal — 사이드카 평가 그대로)
    await page.getByRole('button', { name: '구조', exact: true }).click()
    await page.getByRole('navigation', { name: '구조 고르기' }).getByRole('button', { name: '내장 Blender · Geometry Nodes' }).click()
    const st = page.getByRole('status', { name: '3D에서 실제로 계산한 값' })
    await expect(st).toContainText('면적', { timeout: 60_000 })
    const s = { beat, frame, hash: await hash(page), laneNow: Number(await lane.getAttribute('data-now')), area: Number(/면적 ([\d.]+)/.exec(await st.innerText())![1]) }
    await page.getByRole('button', { name: '결과', exact: true }).click()
    return s
  }
  const ch1 = await at(24, 'ch1-beat24'), ch3 = await at(152, 'ch3-beat152')
  const ch2 = await at(72, 'ch2-beat72'), ch4 = await at(220, 'ch4-beat220')
  N.loop5 = { ch1, ch2, ch3, ch4, seekToEvalMs: seekMs }; dump()
  // PERF-LINK-01: 멈춘 채 자리를 옮긴 뒤 그 프레임 평가가 화면에 들어오기까지 — 숫자로 남김(고치기 전 이 VM 가운데 값 4.2~4.3 s · 고친 뒤 2.2~3.8 s:
  // 멈춘 자리에서는 키프레임 값이 바뀌므로 장면 읽기를 하고, 부하에 따라 크게 흔들려 단언으로 가르지 않음 — 넉넉한 상한만)
  expect([...seekMs].sort((a, b) => a - b)[seekMs.length >> 1]!, '자리 옮김 → 그 프레임 평가(가운데 값)').toBeLessThan(10_000)
  expect(ch3.hash).not.toBe(ch1.hash)
  expect(ch3.laneNow).not.toBeCloseTo(ch1.laneNow, 2) // Pd 성장 레인 값이 장마다 다름
  expect(ch3.area, '장 III Dissolve 꼭대기에서 면적이 크게 줄어듦(같은 Growth)').toBeLessThan(ch1.area * 0.5)

  // ── ③ 고리 1·2: 장 II(박 60)에서 재생 — 박 → Growth → 진짜 평가 면적 → Pd [r cw_area] · FM 지수
  await seekBeat(page, 60)
  const mem0 = { heap: (await probe(page)).heap, app: await appMem(app), sidecar: sidecarRss() }
  await tl(page).getByRole('button', { name: '타임라인 재생' }).first().click()
  await expect.poll(async () => (await probe(page)).state, { timeout: 30_000 }).toBe('playing')
  await expect.poll(async () => (await probe(page)).stats?.musicSent ?? 0, { timeout: 120_000 }).toBeGreaterThan(2)
  const probeAt: number[] = [], rtts = new Set<number>()
  const w0 = wire(), lt0 = (await probe(page)).now, gl0 = await page.evaluate(() => { const g = (globalThis as Any).__cwGl; g.setMaxMs = 0; g.drawMaxMs = 0; return { ...g } })
  // PERF-LINK-01(CW_PERF_PROFILE=1일 때만): 재생 창 동안 화면 스레드 CPU 표본 — 함수별 자기 시간 위 25개를 숫자로(어디서 멈추는지 재려고)
  const cdp = process.env.CW_PERF_PROFILE ? await page.context().newCDPSession(page) : null
  if (cdp) { await cdp.send('Profiler.enable'); await cdp.send('Profiler.setSamplingInterval', { interval: 1000 }); await cdp.send('Profiler.start') }
  const seen: { growth: number; measured: number; pd: number; fmOut: number; fm: number; beat: number }[] = []
  const t0 = Date.now()
  while (Date.now() - t0 < 25_000) {
    const p = await probe(page)
    const pd = p.outputs['tw-area-pd'], fo = p.outputs['tw-area-fm']
    if (pd && fo && p.fm !== undefined) seen.push({ growth: p.inputs['tw-drip-growth'] ?? NaN, measured: pd.measured, pd: pd.value, fmOut: fo.value, fm: p.fm, beat: p.beat })
    probeAt.push(Date.now()); if (p.stats?.lastRttMs) rtts.add(Math.round(p.stats.lastRttMs))
    await page.waitForTimeout(150)
  }
  const s1 = await probe(page)
  if (cdp) {
    const { profile } = await cdp.send('Profiler.stop') as { profile: { nodes: { id: number; callFrame: { functionName: string; url: string; lineNumber: number }; children?: number[] }[]; samples: number[]; timeDeltas: number[] } }
    const self = new Map<number, number>(); profile.samples.forEach((id, i) => self.set(id, (self.get(id) ?? 0) + (profile.timeDeltas[i] ?? 0)))
    const by = new Map<string, number>(); for (const n of profile.nodes) { const k = `${n.callFrame.functionName || '(anon)'} ${n.callFrame.url.split('/').pop()}:${n.callFrame.lineNumber}`; by.set(k, (by.get(k) ?? 0) + (self.get(n.id) ?? 0) / 1000) }
    N.profile = [...by].sort((a, b) => b[1] - a[1]).slice(0, 25).map(([k, ms]) => [k, Math.round(ms)])
  }
  // PERF-LINK-01: 재생 창 동안 사이드카가 보낸 답(종류별 수·바이트) · 잇기 한 바퀴(평가 하나) 바이트 · 왕복 · 화면 긴 일
  const wd = wireDelta(w0, wire()), rounds = Math.max(1, (wd as Any).evaluate?.n ?? 0)
  const totalBytes = Object.values(wd).reduce((a: number, v) => a + (v as { bytes: number }).bytes, 0), rttList = [...rtts].sort((a, b) => a - b)
  N.perf = { wire: wd, rounds, bytesPerRound: Math.round(totalBytes / rounds), rttMs: { n: rttList.length, median: rttList[rttList.length >> 1] ?? null, max: rttList.at(-1) ?? null }, longTasks: await longIn(page, lt0, s1.now),
    gl: await page.evaluate((a) => { const b = (globalThis as Any).__cwGl; return { draws: b.draws - a.draws, uploads: b.uploads - a.uploads, uploadBytes: b.uploadBytes - a.uploadBytes, setMs: Math.round(b.setMs - a.setMs), setMaxMs: Math.round(b.setMaxMs), drawMs: Math.round(b.drawMs - a.drawMs), drawMaxMs: Math.round(b.drawMaxMs), worker: b.worker ? { ...b.worker } : null } }, gl0),
    glThread: await page.locator('[data-blend-gl-thread]').first().getAttribute('data-blend-gl-thread') }
  dump()
  // PERF-LINK-01 회귀 단언 — 이 VM(2코어 · 소프트웨어 GL · 다른 작업과 함께 부하 4~6)에서 넉넉히 잡은 값. 고치기 전 같은 시험(두 번):
  //   25초에 3~4바퀴 · 한 바퀴 10.4~11.0 MB · 장면 읽기 4번 · 왕복 가운데 7.2~14.0 s · 화면 긴 일 최대 4.4~8.2 s · 월드 프레임 0~2번.
  //   고친 뒤(그리기 일꾼 · 프레임 2.5 s마다): 29바퀴 · 2.1 MB · 읽기 0 · 0.70 s · 1.09 s · 프레임 9번(메시 올리기의 기다림 최대 4.6 s는 일꾼 스레드 쪽)
  const P = N.perf as { wire: Record<string, { n: number }>; rounds: number; bytesPerRound: number; rttMs: { median: number }; longTasks: { maxMs: number }; gl: { uploads: number } }
  expect(P.wire.read?.n ?? 0, '잇기가 모는 동안 장면 읽기(390 KB)는 미룸').toBe(0)
  expect(P.rounds, '25초 동안 잇기 바퀴(평가) 수').toBeGreaterThanOrEqual(8)
  expect(P.bytesPerRound, '한 바퀴 답 바이트(장면 전체 메시 = 9.9 MB · 바뀐 물체만)').toBeLessThan(6_500_000)
  expect(P.rttMs.median, '잇기 왕복(가운데 값)').toBeLessThan(4000)
  expect(P.longTasks.maxMs, '화면 스레드 긴 일 최대').toBeLessThan(4000)
  expect(P.gl.uploads, 'GPU에 다시 올린 물체 수 ≤ 바퀴마다 바뀐 물체(결정 · 키프레임 수면)').toBeLessThanOrEqual(P.rounds * 2 + 2)
  expect(P.wire.frame?.n ?? 0, '재생 중 월드 프레임이 장면에 들어감(잇기가 바퀴를 쉬지 않아도 — 바퀴 첫머리에)').toBeGreaterThanOrEqual(4)
  const mem1 = { heap: s1.heap, app: await appMem(app), sidecar: sidecarRss() }
  expect(s1.state).toBe('playing'); expect(s1.pdWasm).toBe(true); expect(s1.pdLanes).toBe(1) // 레인 → Pd가 재생기에 실림
  expect(s1.missed).toBe(0); expect(s1.reportMissed).toBe(0)
  const uniq = (xs: number[]) => new Set(xs.map((x) => x.toFixed(4))).size
  const growths = seen.map((s) => s.growth).filter(Number.isFinite), areas = seen.map((s) => s.measured)
  N.loop12 = { samples: seen.length, growthDistinct: uniq(growths), growthRange: [Math.min(...growths), Math.max(...growths)], areaDistinct: uniq(areas), areaRange: [Math.min(...areas), Math.max(...areas)],
    pdDistinct: uniq(seen.map((s) => s.pd)), fmDistinct: uniq(seen.map((s) => s.fm)), fmRange: [Math.min(...seen.map((s) => s.fm)), Math.max(...seen.map((s) => s.fm))], stats: s1.stats, applied: s1.applied, load: s1.load, beatSpan: [seen[0]?.beat, seen.at(-1)?.beat],
    maxProbeGapMs: Math.max(...probeAt.slice(1).map((t, i) => t - probeAt[i]!)) }
  expect(uniq(growths), '박이 Growth를 여러 값으로 움직임').toBeGreaterThanOrEqual(3)
  expect(uniq(areas), '진짜 평가 면적이 여러 값').toBeGreaterThanOrEqual(3)
  const map = (m: number, lo: number, hi: number) => lo + (hi - lo) * Math.pow(Math.min(1, Math.max(0, (m - 0.3) / (55 - 0.3))), 0.5)
  for (const s of seen) { expect(s.pd).toBeCloseTo(map(s.measured, 0, 1), 6); expect(s.fmOut).toBeCloseTo(map(s.measured, 0.8, 4.2), 6) }
  expect(uniq(seen.map((s) => s.fm)), 'FM 지수(엔진이 쓰는 값)가 면적을 따라 움직임').toBeGreaterThanOrEqual(3)
  expect(s1.stats.errors).toBe(0)
  N.memory = { before: mem0, after: mem1, seconds: 25 }
  // 재생 중 화면 찍기: 화면 스레드가 그림 한 장을 내기까지(이 VM — swiftshader · 무거운 메시) — 실패로 치지 않고 걸린 시간을 숫자로
  const tShot = Date.now(); N.playingScreenshot = await page.screenshot({ path: join(shotDir(), 'tidewell-playing-ch2.png'), timeout: 90_000 }).then(() => ({ ok: true, ms: Date.now() - tShot }), (e: unknown) => ({ ok: false, ms: Date.now() - tShot, why: String(e).slice(0, 120) }))
  dump()
  await tl(page).getByRole('button', { name: '타임라인 멈추기' }).first().click()
  await expect.poll(async () => (await probe(page)).state, { timeout: 30_000 }).not.toBe('playing')
  await expect.poll(async () => (await probe(page)).running).toBe(false)
  await settle(page)

  // ── ④ E5: 다섯 가지를 고치고 결과가 바뀜 → 실행 취소 5번 → 처음
  await seekBeat(page, 72)
  // 멈추면 실시간 값(Growth)을 떼어 작품 값으로 — 같은 박의 장면은 재생 전(②의 장 II)과 같은 메시여야 함(연주 값이 작품에 남지 않음)
  await expect.poll(async () => { await settle(page); return hash(page) }, { timeout: 180_000 }).toBe(ch2.hash)
  const h0 = await hash(page), k0 = (await stage(page).getAttribute('data-blend-material-key'))!
  seq = (await stage(page).getAttribute('data-blend-eval'))!
  const saved0 = sha(await save(app, page, join(root, 'w0.json'))) // 열고 아무것도 안 고친 작품(월드 자리는 작품이 아님)
  N.savedUntouchedEqualsFile = saved0 === N.workSha
  // (1) GN 노드 값: TW_PrimaryCount Count 72 → 24
  await page.getByRole('button', { name: '구조', exact: true }).click()
  await page.getByRole('navigation', { name: '구조 고르기' }).getByRole('button', { name: '내장 Blender · Geometry Nodes' }).click()
  await expect(gn).toHaveAttribute('data-blend-group', 'TW_Crystal')
  const count = gn.locator('[data-gn-node="TW_PrimaryCount"]').getByRole('spinbutton', { name: 'TW_PrimaryCount Count', exact: true })
  await count.scrollIntoViewIfNeeded().catch(() => undefined)
  await expect(count).toBeEnabled({ timeout: 60_000 }) // 장면을 계산하는 동안(busy) 칸이 잠김 — 사람도 풀린 뒤에 씀(PC P59: 탭을 연 뒤 약 2 s)
  await count.fill('24', { force: true, timeout: 60_000 }); await count.press('Enter', { timeout: 60_000 }) // RT-GEO-SPIN-01: 화면이 멈추면 20분 시험 한도까지 조용히 기다리지 않고 여기서 실패
  seq = await evalAfter(page, seq)
  const h1 = await hash(page); expect(h1).not.toBe(h0)
  // (2) 재질 노드 값: TW_CrystalMat · Crystal BSDF IOR 1.544 → 1.33
  const kinds = page.getByRole('tablist', { name: '내장 Blender 노드 그래프 종류' })
  await kinds.getByRole('tab', { name: /^재질 노드/ }).click()
  const me = page.getByRole('region', { name: '내장 Blender 재질 노드 편집' })
  await me.getByRole('group', { name: '재질', exact: true }).getByRole('button', { name: 'TW_CrystalMat' }).click()
  const ior = me.getByTestId('mat-graph').getByRole('spinbutton', { name: 'Crystal BSDF IOR', exact: true })
  await ior.fill('1.33', { force: true }); await ior.press('Enter')
  seq = await evalAfter(page, seq)
  await expect.poll(async () => stage(page).getAttribute('data-blend-material-key'), { timeout: 60_000 }).not.toBe(k0)
  await kinds.getByRole('tab', { name: 'Geometry Nodes' }).click()
  // (3) 시퀀서 클립: 물방울 틱의 II 클립을 한 마디 뒤로(키보드 →)
  await page.getByRole('button', { name: '음악', exact: true }).click()
  const music = page.getByRole('region', { name: '음악 편집' }); await expect(music).toBeVisible()
  const dripArr = async () => (await page.evaluate(() => (globalThis as Any).__cwMusic.transport.current?.tracks.find((t: Any) => t.name === '물방울 틱')?.arr?.map((c: Any) => c.start) as number[] | undefined))
  await expect.poll(dripArr).toBeTruthy()
  const arr0 = (await dripArr())!
  const clipId = await page.evaluate(() => (globalThis as Any).__cwMusic.transport.current.tracks.find((t: Any) => t.name === '물방울 틱').arr[1].id as string)
  await page.locator(`[data-arr-clip="${clipId}"]`).focus(); await page.keyboard.press('ArrowRight')
  await expect.poll(dripArr).not.toEqual(arr0)
  const arr1 = (await dripArr())!
  // (4) Pd 패치: 공명 뱅크 출력 앞 이득 하나를 바꿈(글 칸 = 사람이 직접 고치는 길) — 상자 수는 그대로, 글이 바뀜
  await page.getByRole('button', { name: 'Pd 결정 공명 뮤트' }).focus()
  const pdPanel = page.getByRole('region', { name: 'Pd 결정 공명 Pd 구조' }); await expect(pdPanel).toBeVisible({ timeout: 30_000 })
  await expect(pdPanel).toContainText(/상자 \d+개/, { timeout: 60_000 })
  const boxes0 = /상자 (\d+)개/.exec(await pdPanel.innerText())![1]
  const text = pdPanel.getByLabel('Pd 결정 공명 Pd 패치 글'), patch0 = await text.inputValue()
  const patch1 = patch0 + '\ntext 10 4000 tidewell_e5_edit;'
  await text.scrollIntoViewIfNeeded().catch(() => undefined)
  await page.screenshot({ path: join(shotDir(), 'tidewell-e5-pd-panel.png') })
  // 글 칸 끝에 한 줄 더 씀(사람이 끝으로 가서 치는 길 — 58,867자 전체를 다시 채우는 fill은 이 VM에서 30초를 넘김: 관찰)
  const tFill = Date.now()
  await text.focus(); await page.keyboard.press('Control+End'); await page.keyboard.insertText('\ntext 10 4000 tidewell_e5_edit;')
  await expect.poll(() => text.inputValue(), { timeout: 120_000 }).toBe(patch1)
  N.pdTypeMs = Date.now() - tFill
  await pdPanel.getByRole('button', { name: '패치 고치기(실행 취소 한 칸)' }).click()
  await expect(pdPanel).toContainText(`상자 ${Number(boxes0) + 1}개`, { timeout: 60_000 })
  await music.getByRole('button', { name: '음악 편집 닫기' }).click().catch(() => undefined)
  // (5) 레인 점: 박 88의 점을 키보드 ↑ 네 번
  const pt = lane.locator('.wt-point[data-beat="88"]')
  const v0 = Number(await pt.getAttribute('data-value'))
  await pt.scrollIntoViewIfNeeded().catch(() => undefined)
  for (let i = 0; i < 4; i++) { await lane.locator('.wt-point[data-beat="88"]').focus(); await page.keyboard.press('ArrowUp') }
  await expect.poll(async () => Number(await lane.locator('.wt-point[data-beat="88"]').getAttribute('data-value'))).toBeGreaterThan(v0)
  const v1 = Number(await lane.locator('.wt-point[data-beat="88"]').getAttribute('data-value'))
  const saved1 = sha(await save(app, page, join(root, 'w1.json')))
  expect(saved1).not.toBe(saved0)
  dump()
  N.e5 = { meshHash: [h0, h1], materialKeyChanged: true, dripClipStarts: [arr0, arr1], pdBoxes: [Number(boxes0), Number(boxes0) + 1], lanePoint88: [v0, v1], savedSha: [saved0, saved1] }
  // 실행 취소: 레인 4번 + Pd 1 + 클립 1 + 재질 1 + GN 1 = 8칸 → 처음
  const undo = page.getByRole('button', { name: /^실행 취소/ }).first()
  for (let i = 0; i < 8; i++) { await expect(undo).toBeEnabled({ timeout: 60_000 }); await undo.click(); await page.waitForTimeout(400) }
  await page.getByRole('button', { name: '결과', exact: true }).click()
  await expect.poll(() => hash(page), { timeout: 180_000 }).toBe(h0)
  await expect.poll(async () => stage(page).getAttribute('data-blend-material-key'), { timeout: 120_000 }).toBe(k0)
  await settle(page)
  const saved2 = await save(app, page, join(root, 'w2.json'))
  N.e5.undoSavedSha = sha(saved2)
  expect(sha(saved2), '실행 취소 8칸 뒤 저장 = 고치기 전 저장(바이트)').toBe(saved0)

  // ── ⑤ E7: 고친 작품(w1)을 다시 열 때를 위해 w1 기준으로 — 저장 → 앱 종료 → 다시 켜 열기 → 같은 상태
  await openWork(page, join(root, 'w1.json')); await settle(page)
  await expect.poll(() => hash(page), { timeout: 180_000 }).toBe(h1)
  await seekBeat(page, 72); await page.waitForTimeout(2500); await settle(page)
  const hBefore = await hash(page), kBefore = await stage(page).getAttribute('data-blend-material-key')
  const w3 = await save(app, page, join(root, 'w3.json'))
  expect(sha(w3)).toBe(saved1)
  await app.close()
  ;({ app, page } = await launch())
  page.on('pageerror', (e) => errors.push(e.message))
  const tRe = Date.now()
  await openWork(page, join(root, 'w3.json'))
  await page.getByRole('button', { name: '결과', exact: true }).click().catch(() => undefined)
  await settle(page)
  await page.getByRole('button', { name: '타임라인', exact: true }).click()
  await seekBeat(page, 72)
  await expect.poll(() => hash(page), { timeout: 180_000 }).toBe(hBefore)
  await expect.poll(async () => stage(page).getAttribute('data-blend-material-key'), { timeout: 120_000 }).toBe(kBefore)
  N.reopenMs = Date.now() - tRe
  await page.getByRole('button', { name: '구조', exact: true }).click()
  await page.getByRole('navigation', { name: '구조 고르기' }).getByRole('button', { name: '내장 Blender · Geometry Nodes' }).click()
  await expect(page.getByRole('region', { name: '내장 Blender 장면과 음악 잇기' }).locator('[data-blend-link]')).toHaveCount(3)
  await expect(tl(page).locator('.wt-lane').first().locator('.wt-point[data-beat="88"]')).toHaveAttribute('data-value', String(v1))
  const w4 = await save(app, page, join(root, 'w4.json'))
  expect(sha(w4), '다시 켜 연 작품을 그대로 저장 = 앱을 끄기 전 저장(바이트 — 편곡·잇기·레인·편집 기록 모두)').toBe(saved1)
  N.e7 = { hashBefore: hBefore, hashAfter: await hash(page), savedBefore: saved1, savedAfter: sha(w4) }; dump()

  // ── ⑥ 다시 켠 앱에서 실시간 재생 10초(장 III 시작) — 놓침 0
  await page.getByRole('button', { name: '결과', exact: true }).click()
  await seekBeat(page, 128)
  await tl(page).getByRole('button', { name: '타임라인 재생' }).first().click()
  await expect.poll(async () => (await probe(page)).state, { timeout: 30_000 }).toBe('playing')
  const r0 = await probe(page); await page.waitForTimeout(10_000); const r1 = await probe(page)
  expect(r1.missed).toBe(0); expect(r1.reportMissed).toBe(0); expect(r1.applied - r0.applied).toBeGreaterThan(10)
  N.replay = { appliedIn10s: r1.applied - r0.applied, missed: r1.missed, load: r1.load, stats: r1.stats }
  await tl(page).getByRole('button', { name: '타임라인 멈추기' }).first().click()
  N.errors = errors
  dump()
  console.log('TIDEWELL-REAL', JSON.stringify(N))
  expect(errors).toEqual([])
  await app.close()
})
