/**
 * TIDE-ANIM-01(사용자 PC P33 2026-11-22: 조수정이 결과 화면에 뜨지만 "움직이질 않아. 멈춰 있는 장면만 보여 계속. 렌더링이 안 된 거 같은데" · ART-TIME-01) **진짜 종단**.
 * 묶인 앱(Electron · preload · file:// · 배포 CSP) + 진짜 Blender(bpy 5.3 사이드카) + 작품 파일 tidewell.cw.json.
 *  A) 측정: 작품을 열면 재생이 되나 · 타임라인 재생 중 결과 화면의 그림이 무엇이고 얼마나 자주 바뀌나(평가 세대 · 장면 프레임 · 그림 종류)
 *  B) 애니메이션 렌더: 머리글 '애니메이션 렌더'(시험은 아주 작은 크기·짧은 구간·Cycles 2샘플 — __cwAnimSettings) → 끝까지 → 타임라인을 옮기면
 *     보이는 그림 = 그 프레임의 렌더 파일(바이트 같음) · 프레임마다 그림이 다름 · 같은 프레임을 따로 bpy로 그린 그림과 화소가 같음(진짜 그 프레임의 렌더)
 *     · 재생 중 그림이 타임라인을 따라 바뀜 · 편집하면 캐시가 무효(그림이 내려감) · 실행 취소로 같은 열쇠 = 다시 보임.
 * 숫자 → app/.check/tide-anim.json · 그림 → 시험 출력 폴더(직접 봄).
 * 등급: e2e-real-electron + real-blender(bpy, Linux · CPU Cycles). Windows GPU EEVEE·속도는 PC 몫.
 */
import { test, expect, _electron, type ElectronApplication, type Page } from '@playwright/test'
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { cpSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

type Any = any // eslint-disable-line @typescript-eslint/no-explicit-any
const here = (p: string) => fileURLToPath(new URL(p, import.meta.url))
const REPO = here('../../'), ELECTRON_DIR = process.env.CW_ELECTRON_LINUX_DIR, BPY = process.env.CW_BLENDER_SIDECAR
const ART = join(REPO, 'integrations', 'artworks', 'tidewell')
const WORK = join(ART, 'project', 'tidewell.cw.json'), BLEND = join(ART, 'blender', 'tidewell.blend')
const sha = (b: Buffer | string) => createHash('sha256').update(b).digest('hex')
const N: Record<string, Any> = {}
const dump = () => { mkdirSync(here('../.check'), { recursive: true }); writeFileSync(here('../.check/tide-anim.json'), JSON.stringify(N, null, 1)) }

let root = '', appDir = '', home = ''
test.beforeAll(() => {
  test.skip(!ELECTRON_DIR || !BPY, 'CW_ELECTRON_LINUX_DIR(Electron)과 CW_BLENDER_SIDECAR(bpy가 깔린 Python)이 있어야 돎')
  test.setTimeout(300_000)
  root = mkdtempSync(join(tmpdir(), 'cw-tide-anim-'))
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
const tl = (page: Page) => page.getByRole('region', { name: '월드 타임라인' })
const world = (page: Page) => page.evaluate(() => { const w = (globalThis as Any).__cwWorld; const c = w.clock.get(); return { playing: c.playing as boolean, beat: c.positionBeats as number, sec: c.positionSeconds as number, blender: w.run.getView().blender as { state: string; why: string; sent: number } } })
async function seekBeat(page: Page, beat: number) {
  const r = tl(page).getByRole('slider', { name: '타임라인 자리(박)' })
  await r.focus(); await page.keyboard.press('Home')
  for (let i = 0; i < Math.floor(beat / 4); i++) await page.keyboard.press('Shift+ArrowRight')
  for (let i = 0; i < beat % 4; i++) await page.keyboard.press('ArrowRight')
  await expect.poll(async () => (await world(page)).beat).toBeCloseTo(beat, 3)
}
/** 결과 화면에 지금 보이는 것 */
const shown = (page: Page) => page.evaluate(() => {
  const d = (globalThis as Any).document, st = d.querySelector('section.blend-stage'), anim = d.querySelector('[data-testid="blend-anim-frame"]'), btn = d.querySelector('[data-testid="blend-anim"]')
  return { picture: st?.dataset.blendPicture ?? '', eval: Number(st?.dataset.blendEval ?? 0), hash: st?.dataset.blendMeshHash ?? '', kind: d.querySelector('[data-testid="blend-picture-kind"]')?.innerText ?? '',
    animFrame: anim ? Number(anim.dataset.frame) : null, animWant: anim ? Number(d.querySelector('[data-testid="blend-anim-want"]')?.dataset.want) : null, animName: anim?.dataset.name ?? null, animState: btn?.dataset.animState ?? '', animDone: Number(btn?.dataset.animDone ?? 0), animTotal: Number(btn?.dataset.animTotal ?? 0) }
})
const animSrc = (page: Page) => page.evaluate(() => ((globalThis as Any).document.querySelector('[data-testid="blend-anim-frame"]')?.getAttribute('src') ?? '') as string)
const snap = async (page: Page, path: string) => { try { await page.screenshot({ path, timeout: 60_000 }) } catch (e) { (N.shotFail ??= []).push(String(e).slice(0, 120)) } }
/** 그림 화소 비교(진짜 bpy가 읽음): 평균 |차| (0..1) */
function pixelDiff(pairs: [string, string][]): number[] {
  const py = `import bpy, sys, json\nout=[]\nfor a,b in json.loads(sys.argv[-1]):\n    A=list(bpy.data.images.load(a).pixels); B=list(bpy.data.images.load(b).pixels)\n    out.append(sum(abs(x-y) for x,y in zip(A,B))/max(1,len(A)))\nprint('DIFF'+json.dumps(out))`
  const o = execFileSync(BPY!, ['-c', py, JSON.stringify(pairs)], { encoding: 'utf8', maxBuffer: 1 << 26 })
  return JSON.parse(/DIFF(.*)/.exec(o)![1]!) as number[]
}

async function launch(): Promise<{ app: ElectronApplication; page: Page }> {
  const app = await _electron.launch({ executablePath: join(ELECTRON_DIR!, 'electron'),
    args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required', appDir],
    env: { ...process.env, HOME: home, XDG_CONFIG_HOME: join(home, '.config'), NODE_OPTIONS: '', CW_BLENDER_SIDECAR: BPY! } as Record<string, string> })
  const page = await app.firstWindow()
  await app.evaluate(({ BrowserWindow }) => { BrowserWindow.getAllWindows()[0]?.setContentSize(1280, 800) })
  return { app, page }
}

test('TIDE-ANIM-01 진짜 종단: 재생 중 결과 화면 측정 · 애니메이션 렌더(진짜 프레임 렌더 캐시)가 타임라인을 따라 바뀜 · 편집하면 무효', async () => {
  test.setTimeout(1_200_000)
  const { app, page } = await launch()
  const errors: string[] = []; page.on('pageerror', (e) => errors.push(e.message))
  try {
    // ── 사람이 tidewell.blend를 가져옴(사본) → 작품 파일 열기(artwork-tidewell-real과 같은 길)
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
    await page.getByRole('button', { name: '결과', exact: true }).click()
    await expect(stage(page)).toContainText('tidewell.blend', { timeout: 60_000 })
    await expect(stage(page)).toHaveAttribute('data-blend-state', 'ready', { timeout: 120_000 })
    await page.waitForTimeout(4000)
    const out = test.info().outputPath('shots'); mkdirSync(out, { recursive: true })
    await snap(page, join(out, 'a0-opened.png'))

    // ── A) 측정: 열었을 때 재생 중인가 · 재생 중 그림이 무엇이고 얼마나 바뀌나
    const opened = { world: await world(page), shown: await shown(page) }
    await page.getByRole('button', { name: '타임라인', exact: true }).click()
    await expect(tl(page)).toBeVisible()
    await seekBeat(page, 60)
    await page.waitForTimeout(3000)
    await tl(page).getByRole('button', { name: '타임라인 재생' }).first().click()
    await expect.poll(async () => (await world(page)).playing, { timeout: 30_000 }).toBe(true)
    const samples: Any[] = []
    const t0 = Date.now()
    while (Date.now() - t0 < 15_000) { samples.push({ t: Date.now() - t0, ...(await world(page)), ...(await shown(page)) }); await page.waitForTimeout(250) }
    await snap(page, join(out, 'a1-playing.png'))
    N.glPlaying = await page.evaluate(() => { const g = (globalThis as Any).__cwGl; return g ? { draws: g.draws, uploads: g.uploads, worker: { ...g.worker } } : null })
    await tl(page).getByRole('button', { name: /타임라인 (멈추기|정지)/ }).first().click().catch(() => undefined)
    await page.waitForTimeout(6000)
    const meshBtn = stage(page).getByRole('button', { name: '메시 보기' })
    if (await meshBtn.isVisible().catch(() => false)) await meshBtn.click()
    await page.waitForTimeout(3000)
    await snap(page, join(out, 'a2-stopped-mesh.png'))
    N.glView = await page.evaluate(() => { const c = (globalThis as Any).document.querySelector('[data-testid="blend-viewport"]'); return c ? { gl: c.dataset.blendGl, thread: c.dataset.blendGlThread, orbit: c.dataset.blendOrbit, w: c.width, h: c.height } : null })
    await stage(page).getByRole('listbox', { name: '뷰포트 시점' }).selectOption('Cam')
    await page.waitForTimeout(3000)
    await snap(page, join(out, 'a3-stopped-mesh-cam.png'))
    await stage(page).getByRole('listbox', { name: '뷰포트 시점' }).selectOption('')
    N.glStopped = await page.evaluate(() => { const g = (globalThis as Any).__cwGl; return g ? { draws: g.draws, uploads: g.uploads, worker: { ...g.worker } } : null })
    if (await stage(page).getByRole('button', { name: '그림 보기' }).isVisible().catch(() => false)) await stage(page).getByRole('button', { name: '그림 보기' }).click()
    const uniq = (k: string) => new Set(samples.map((s) => s[k])).size
    N.A = { opened, playSamples: samples.length, distinctEval: uniq('eval'), distinctHash: uniq('hash'), pictures: [...new Set(samples.map((s) => s.picture))], kinds: [...new Set(samples.map((s) => s.kind))],
      blenderSent: [samples[0]?.blender.sent, samples.at(-1)?.blender.sent], beat: [samples[0]?.beat, samples.at(-1)?.beat], blenderWhy: samples.at(-1)?.blender.why, animFrames: [...new Set(samples.map((s) => s.animFrame))] }
    dump()

    // ── B) 애니메이션 렌더: 장 I~III에 걸친 짧은 구간(프레임 481·1121·1761·2401·3041 — 박 24·56·88·120·152) · 아주 작게 · Cycles 2샘플
    const FR = [481, 1121, 1761, 2401, 3041], beatOf = (f: number) => (f - 1) / 20 // 24 fps · 72 BPM → 프레임 20장 = 1박
    await seekBeat(page, 0)
    await page.evaluate(() => { (globalThis as Any).__cwAnimSettings = { engine: 'CYCLES', samples: 2, width: 64, height: 36, start: 481, end: 3041, step: 640 } })
    const btn = stage(page).getByTestId('blend-anim')
    await expect(btn).toHaveText('애니메이션 렌더')
    const tR = Date.now()
    await btn.click()
    await expect(btn).toHaveAttribute('data-anim-state', 'done', { timeout: 600_000 })
    N.B = { renderMs: Date.now() - tR, total: Number(await btn.getAttribute('data-anim-total')) }
    expect(N.B.total).toBe(5)
    await expect(btn).toHaveText('렌더 프레임'); await expect(btn).toHaveAttribute('aria-pressed', 'true')
    const managed = join(await app.evaluate(({ app: a }) => a.getPath('userData')), 'blend-scenes', 'anim')
    const files = readdirSync(managed).sort(); N.B.files = files
    expect(files.length).toBe(5)
    const byFrame: Record<number, { name: string; srcSha: string; fileSha: string }> = {}
    for (const f of FR) {
      await seekBeat(page, beatOf(f))
      await expect.poll(async () => (await shown(page)).animFrame, { timeout: 30_000 }).toBe(f)
      const sh = await shown(page)
      expect(sh.picture).toBe('anim'); expect(sh.animWant).toBe(f)
      const src = await animSrc(page), file = join(managed, sh.animName!)
      const srcBytes = Buffer.from(src.replace(/^data:image\/png;base64,/, ''), 'base64')
      byFrame[f] = { name: sh.animName!, srcSha: sha(srcBytes), fileSha: sha(readFileSync(file)) }
      expect(byFrame[f]!.srcSha, `프레임 ${f}: 보이는 그림 = 관리 폴더의 그 프레임 렌더 파일(바이트)`).toBe(byFrame[f]!.fileSha)
      expect(sh.animName).toMatch(new RegExp(`-f${f}\\.png$`))
      await expect(stage(page).getByTestId('blend-anim-label')).toContainText(`렌더 프레임 ${f}`)
      await snap(page, join(out, `b-frame-${f}.png`))
    }
    N.B.byFrame = byFrame
    expect(new Set(Object.values(byFrame).map((x) => x.fileSha)).size, '프레임마다 그림이 다름').toBe(5)
    // 사이 자리: 박 70 = 프레임 1401 → 가장 가까운 아래 렌더 1121 · 글에 지금 프레임도
    await seekBeat(page, 70)
    await expect.poll(async () => (await shown(page)).animFrame, { timeout: 30_000 }).toBe(1121)
    await expect(stage(page).getByTestId('blend-anim-label')).toContainText('지금 1401')
    // 진짜 그 프레임의 렌더인가: 같은 작품 사본을 따로 bpy로 열어 같은 설정으로 프레임 481·3041을 그린 그림과 화소 비교
    const refDir = join(root, 'ref'); mkdirSync(refDir, { recursive: true })
    const copy = join(await app.evaluate(({ app: a }) => a.getPath('userData')), 'blend-scenes', readdirSync(join(await app.evaluate(({ app: a }) => a.getPath('userData')), 'blend-scenes')).find((x) => x.endsWith('.blend'))!)
    const refPy = `import bpy, sys\nbpy.ops.wm.open_mainfile(filepath=sys.argv[-3])\ns=bpy.context.scene; r=s.render\nr.resolution_x,r.resolution_y,r.resolution_percentage=64,36,100; r.engine='CYCLES'; s.cycles.device='CPU'; s.cycles.samples=2; s.cycles.use_denoising=True\ntry:\n    s.cycles.denoiser='OPENIMAGEDENOISE'\nexcept Exception: pass\nr.image_settings.file_format='PNG'\nfor f in sys.argv[-2].split(','):\n    s.frame_set(int(f)); r.filepath=sys.argv[-1]+'/ref-'+f+'.png'; bpy.ops.render.render(write_still=True)`
    execFileSync(BPY!, ['-c', refPy, copy, '481,3041', refDir], { stdio: 'pipe', timeout: 300_000 })
    const [same481, same3041, cross] = pixelDiff([[join(refDir, 'ref-481.png'), join(managed, byFrame[481]!.name)], [join(refDir, 'ref-3041.png'), join(managed, byFrame[3041]!.name)], [join(refDir, 'ref-481.png'), join(managed, byFrame[3041]!.name)]])
    N.B.pixel = { same481, same3041, cross }
    expect(same481!, '프레임 481: 따로 그린 기준과 같은 그림').toBeLessThan(0.01)
    expect(same3041!, '프레임 3041: 따로 그린 기준과 같은 그림').toBeLessThan(0.01)
    expect(cross!, '다른 프레임끼리는 다름').toBeGreaterThan(Math.max(same481!, same3041!) * 4 + 0.005)
    dump()

    // 재생: 박 48(프레임 961 → 렌더 481)에서 재생 → 박 56(프레임 1121)을 넘으면 보이는 그림이 1121로 — 타임라인을 따라감
    await seekBeat(page, 48)
    await expect.poll(async () => (await shown(page)).animFrame, { timeout: 30_000 }).toBe(481)
    await tl(page).getByRole('button', { name: '타임라인 재생' }).first().click()
    await expect.poll(async () => (await world(page)).playing, { timeout: 30_000 }).toBe(true)
    // PLAY-START-01: 재생은 옮긴 자리(48)에서 시작 — 예전에 부하 때 한 번 박 285(지난 재생의 구간이 실린 늦은 보고)에서 시작했음 → 고침(music-transport-run.test.ts). 다시 맞추지 않음
    N.B.playStartBeat = (await world(page)).beat
    expect(N.B.playStartBeat, '재생 시작 자리 = 옮긴 박 48').toBeGreaterThanOrEqual(47.99); expect(N.B.playStartBeat).toBeLessThan(56)
    const play: { beat: number; frame: number | null; want: number | null }[] = []
    const t1 = Date.now()
    while (Date.now() - t1 < 14_000) { const w = await world(page), sh = await shown(page); play.push({ beat: w.beat, frame: sh.animFrame, want: sh.animWant }); if (w.beat > 60) break; await page.waitForTimeout(200) }
    await snap(page, join(out, 'b-playing.png'))
    await tl(page).getByRole('button', { name: /타임라인 (멈추기|정지)/ }).first().click().catch(() => undefined)
    N.B.play = { n: play.length, frames: [...new Set(play.map((x) => x.frame))], beats: [play[0]?.beat, play.at(-1)?.beat] }
    expect(N.B.play.frames).toContain(481); expect(N.B.play.frames).toContain(1121)
    for (const x of play) if (x.frame !== null && x.want !== null) expect(x.frame).toBe(x.want >= 1121 ? 1121 : 481) // 늘 가장 가까운 아래 렌더(지어낸 사이 그림 없음)
    dump()

    // 편집하면 캐시 무효(열쇠가 바뀜 → 렌더 프레임이 내려가고 단추가 새로 그리기) · 실행 취소로 같은 열쇠 → 다시 보임
    await seekBeat(page, 88)
    await expect.poll(async () => (await shown(page)).animFrame, { timeout: 30_000 }).toBe(1761)
    await page.getByRole('button', { name: '구조', exact: true }).click()
    await page.getByRole('navigation', { name: '구조 고르기' }).getByRole('button', { name: '내장 Blender · Geometry Nodes' }).click()
    const gn = page.getByRole('region', { name: '내장 Blender Geometry Nodes 편집' })
    await expect(gn).toHaveAttribute('data-blend-group', 'TW_Crystal', { timeout: 60_000 })
    const count = gn.locator('[data-gn-node="TW_PrimaryCount"]').getByRole('spinbutton', { name: 'TW_PrimaryCount Count', exact: true })
    await count.scrollIntoViewIfNeeded().catch(() => undefined)
    await expect(count).toBeEnabled({ timeout: 60_000 }) // 장면을 계산하는 동안(busy) 칸이 잠김 — 사람도 풀린 뒤에 씀(PC P59: 탭을 연 뒤 약 2 s)
    await count.fill('24', { force: true, timeout: 60_000 }); await count.press('Enter', { timeout: 60_000 }) // RT-GEO-SPIN-01: 화면이 멈추면 20분 시험 한도까지 조용히 기다리지 않고 여기서 실패
    await page.getByRole('button', { name: '결과', exact: true }).click()
    await expect.poll(async () => (await shown(page)).animFrame, { timeout: 30_000 }).toBeNull()
    await expect(btn).toHaveText('애니메이션 렌더')
    expect((await shown(page)).picture).not.toBe('anim')
    await snap(page, join(out, 'b-edited.png'))
    const undo = page.getByRole('button', { name: /^실행 취소/ }).first()
    if (!(await undo.isVisible().catch(() => false))) await page.getByRole('button', { name: '구조', exact: true }).click()
    await expect(undo).toBeEnabled({ timeout: 60_000 }); await undo.click()
    await page.getByRole('button', { name: '결과', exact: true }).click()
    await expect.poll(async () => (await shown(page)).animFrame, { timeout: 60_000 }).toBe(1761)
    await expect(btn).toHaveText('렌더 프레임')
    // 실시간 ↔ 렌더 프레임
    await btn.click(); await expect.poll(async () => (await shown(page)).animFrame).toBeNull(); await expect(btn).toHaveAttribute('aria-pressed', 'false')
    await btn.click(); await expect.poll(async () => (await shown(page)).animFrame).toBe(1761)
    N.B.invalidate = 'ok'
    dump()
  } finally {
    dump()
    N.errors = errors
    await app.close().catch(() => undefined)
  }
  expect(errors).toEqual([])
})

