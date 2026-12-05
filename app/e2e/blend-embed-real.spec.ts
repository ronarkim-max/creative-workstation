/**
 * BLEND-EMBED-01(#112) 합침 — **진짜 종단**: 묶인 앱(Electron · preload 다리 · file:// · 배포본 CSP) + 진짜 Blender(bpy가 깔린 Python을 사이드카로) + 진짜 음악 엔진.
 * 사용자 원문(2026-11-17 08:52): "가져오기 → 내부 노드 편집 → 음악과 양방향 연결 → Undo → 저장·재열기 → 최종 렌더까지 검증해줘.
 * 3D 계산이 늦어져도 오디오가 계속 도는지 확인".
 * 등급: e2e-real-electron + real-blender(bpy 모듈, Linux) + real-audio-engine. **Windows 배포본의 resources/blender(blender.exe)로 도는 것은 아님** —
 * 그 확인은 사용자 PC 실기기 몫(같은 사이드카 스크립트·같은 줄 JSON·같은 화면 길).
 * 3D를 일부러 늦추는 것만 시험 전용(e2e/assets/blend/slow_sidecar.py — 진짜 평가 앞에 잠을 넣음). 그 밖은 제품 코드 그대로.
 * 쓰기: playwright.blend-real.config.ts 머리말.
 */
import { test, expect, _electron, type ElectronApplication, type Page } from '@playwright/test'
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { chmodSync, cpSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { rolldown } from 'rolldown'

const here = (p: string) => fileURLToPath(new URL(p, import.meta.url))
const REPO = here('../../'), ELECTRON_DIR = process.env.CW_ELECTRON_LINUX_DIR, BPY = process.env.CW_BLENDER_SIDECAR
const sha = (f: string) => createHash('sha256').update(readFileSync(f)).digest('hex')
const out: Record<string, unknown> = {}

let root = '', appDir = '', home = '', delayFile = ''
test.beforeAll(() => {
  test.skip(!ELECTRON_DIR || !BPY, 'CW_ELECTRON_LINUX_DIR(Electron)과 CW_BLENDER_SIDECAR(bpy가 깔린 Python)이 있어야 돎')
  test.setTimeout(300_000)
  root = mkdtempSync(join(tmpdir(), 'cw-blend-real-'))
  appDir = join(root, 'resources', 'app'); delayFile = join(root, 'delay-ms.txt')
  mkdirSync(appDir, { recursive: true })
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

// PROFILE-FRESH-01(DEV_CHECKS FLAKY-CAUSES-04): 시험마다 새 사용자 폴더 — 앞 시험의 보기 기억·자동 저장이 뒤 시험에 섞이지 않게(한 시험 안 다시 켜기는 같은 폴더)
test.beforeEach(() => { if (root) home = mkdtempSync(join(root, 'home-')) })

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
/** 장면 카메라 틀 · 칸 크기 · 캔버스 자리를 한 번에(TRACE-SIZE-01) */
const place = (page: Page) => page.evaluate(() => {
  type El = { getAttribute(n: string): string | null; getBoundingClientRect(): { x: number; y: number; width: number; height: number } } // e2e 형식엔 DOM이 없음
  const doc = (globalThis as unknown as { document: { querySelector(s: string): El | null } }).document
  const st = doc.querySelector('section.blend-stage'), r = doc.querySelector('[data-testid="blend-viewport"]')?.getBoundingClientRect()
  return { frame: st?.getAttribute('data-blend-frame') ?? '', size: st?.getAttribute('data-blend-size') ?? '', canvas: r ? `${Math.round(r.width)}x${Math.round(r.height)}` : '', box: r ? { x: r.x, y: r.y, width: r.width, height: r.height } : null }
})
const stage = (page: Page) => page.locator('section.blend-stage')
// 평가 시간 글 — 같은 칸에 'TD로:' 상태 글(blend-td-note, FX-13)도 role=status라 글로 고름
const evalStatus = (page: Page) => stage(page).getByRole('status').filter({ hasText: /실제 평가/ })
const hash = async (page: Page) => (await stage(page).getAttribute('data-blend-mesh-hash'))!
async function evalAfter(page: Page, seq: string) {
  await expect(stage(page)).not.toHaveAttribute('data-blend-eval', seq, { timeout: 30_000 })
  await expect(stage(page)).toHaveAttribute('data-blend-state', 'ready', { timeout: 30_000 })
  return (await stage(page).getAttribute('data-blend-eval'))!
}
const area = async (page: Page) => Number(/면적 ([\d.]+)/.exec(await page.getByRole('status', { name: '3D에서 실제로 계산한 값' }).innerText())![1])
/** 음악 엔진·잇기의 지금 값(엔진에 보낸 음악의 FM 변조 지수 = 엔진이 쓰는 값) */
const probe = (page: Page) => page.evaluate(() => {
  type Any = any // eslint-disable-line @typescript-eslint/no-explicit-any
  const g = globalThis as Any, t = g.__cwMusic.transport, v = g.__cwBlendLink.now()
  const fm = (m: Any) => m?.tracks.flatMap((x: Any) => x.chain).find((x: Any) => x.type === 'fm')?.params.index as number | undefined
  return { state: t.state as string, applied: t.applied.length as number, missed: t.missed.length as number, reportMissed: (t.report?.missed ?? -1) as number, load: t.health?.().load ?? null,
    fm: fm(t.current), running: v.running as boolean, inputs: Object.values(v.inputs) as number[], outputs: Object.values(v.outputs) as { measured: number; value: number }[], stats: v.stats, now: performance.now() }
})

test('#112 진짜 종단: 시험 장면(가져오기 길) → 물체 클릭 → GN 값·연결 편집 → Undo/Redo → 박 → Spread → 면적 → FM 지수 → 3D를 늦춰도 오디오 놓침 0 → 저장·앱 다시 켜 열기 → 렌더 → 사람 파일 가져오기 → #111 다른 .blend는 다른 근거', async () => {
  const exampleFile = here('./assets/blend/test-gn-scene.blend'), exampleSha = sha(exampleFile)
  let { app, page } = await launch()
  const errors: string[] = []; page.on('pageerror', (e) => errors.push(e.message))

  // ── 1) 시작 카드의 시험 장면 입구(시험 자산 .blend를 가져오기와 같은 길로: 앱 관리 사본 → 내장 Blender가 읽음)
  const exampleBtn = page.getByRole('button', { name: '내장 Blender 시험 장면' })
  await expect(exampleBtn).toBeEnabled({ timeout: 30_000 })
  const t0 = Date.now()
  await exampleBtn.click()
  await expect(stage(page)).toHaveAttribute('data-blend-state', 'ready', { timeout: 90_000 })
  out.bootToFirstMeshMs = Date.now() - t0
  const managed = join(await app.evaluate(({ app: a }) => a.getPath('userData')), 'blend-scenes')
  expect(readdirSync(managed).filter((f) => f.endsWith('.blend'))).toEqual([`${exampleSha}.blend`])
  expect(sha(join(managed, `${exampleSha}.blend`))).toBe(exampleSha)
  let seq = (await stage(page).getAttribute('data-blend-eval'))!
  const h0 = await hash(page)
  await expect(evalStatus(page)).toContainText(/실제 평가 [\d.]+ms/)

  // ── 2) 결과 화면의 물체 클릭 → 세부 수정 → 실제 GN 그룹
  const vp = page.getByTestId('blend-viewport'), box = (await vp.boundingBox())!
  let picked = false
  for (const [fx, fy] of [[0.5, 0.5], [0.45, 0.55], [0.55, 0.45], [0.4, 0.6], [0.6, 0.4], [0.5, 0.6], [0.5, 0.4]] as const) {
    await page.mouse.click(box.x + box.width * fx, box.y + box.height * fy)
    if (await stage(page).getByText('고른 물체: Branches').isVisible().catch(() => false)) { picked = true; break }
  }
  expect(picked, '뷰포트에서 실제 메시의 면을 눌러 물체를 고름').toBe(true)
  await stage(page).getByRole('button', { name: '세부 수정' }).click()
  let gn = page.getByRole('region', { name: '내장 Blender Geometry Nodes 편집' })
  await expect(gn).toHaveAttribute('data-blend-group', 'CW_Branches')
  await expect(gn).toContainText('원본 지문 같음'); await expect(gn).toContainText('Blender 5.')
  await expect(gn.locator('[data-gn-node]')).toHaveCount(12) // 진짜 파일의 노드 12개(Group Input/Output · Grid · Position · Separate XYZ · SpreadMul · Lift · SetPosition · InstanceOnPoints · Leaf · LeafGrow · Realize)
  const a0 = await area(page); out.area0 = a0

  // ── 3) 노드 값 바꾸기 → 진짜 메시·면적이 달라짐
  const depth = gn.getByRole('spinbutton', { name: 'Leaf Depth' })
  await expect(depth).toHaveValue('2')
  await depth.fill('5'); await depth.press('Enter')
  seq = await evalAfter(page, seq)
  const h1 = await hash(page), a1 = await area(page); out.area1 = a1
  expect(h1).not.toBe(h0); expect(a1).toBeGreaterThan(a0 * 1.3)
  // ── 4) 소켓 연결 끊기 → 또 달라짐(가지가 벌어지지 않음: 높이가 줄어듦)
  await gn.getByRole('button', { name: '끊기 Lift · Vector → SetPosition · Offset' }).click()
  seq = await evalAfter(page, seq)
  const h2 = await hash(page); expect(h2).not.toBe(h1); expect(h2).not.toBe(h0)
  await expect(gn).toContainText('편집 기록 2')
  // ── 5) 실행 취소 ×2 → 처음 메시 · 다시 실행 ×2 → 편집된 메시(진짜 Blender에서 역명령·재적용)
  const undo = page.getByRole('button', { name: /^실행 취소/ }).first(), redo = page.getByRole('button', { name: /^다시 실행/ }).first()
  await undo.click(); seq = await evalAfter(page, seq); expect(await hash(page)).toBe(h1)
  await undo.click(); seq = await evalAfter(page, seq); expect(await hash(page)).toBe(h0); expect(await area(page)).toBeCloseTo(a0, 4)
  await redo.click(); seq = await evalAfter(page, seq); expect(await hash(page)).toBe(h1)
  await redo.click(); seq = await evalAfter(page, seq); expect(await hash(page)).toBe(h2)
  await undo.click(); seq = await evalAfter(page, seq); expect(await hash(page)).toBe(h1) // 이음은 되살려 둠(박 → 벌어짐이 보이게) — 편집 기록 1(Leaf Depth 5)
  await expect(gn).toContainText('편집 기록 1')
  // 구조 보기에 이 장면이 쓰는 입력·출력이 보임
  let linksPanel = page.getByRole('region', { name: '내장 Blender 장면과 음악 잇기' })
  await expect(linksPanel.locator('[data-blend-link]')).toHaveCount(2)
  await expect(linksPanel).toContainText('Branches · Spread'); await expect(linksPanel).toContainText('Branches 면적')

  // ── 6) 시퀀서 재생: 킥 박 → Spread → (진짜 평가) 면적 → 베이스 FM 변조 지수(엔진 값)
  await page.getByRole('button', { name: '음악', exact: true }).click()
  const music = page.getByRole('region', { name: '음악 편집' })
  await music.getByRole('button', { name: '재생' }).click()
  await expect.poll(async () => (await probe(page)).stats?.musicSent ?? 0, { timeout: 30_000 }).toBeGreaterThan(3)
  const seen: { fm: number; spread: number; measured: number; value: number }[] = []
  for (let i = 0; i < 40; i++) { const p = await probe(page); if (p.fm !== undefined && p.outputs[0]) seen.push({ fm: p.fm, spread: p.inputs[0]!, measured: p.outputs[0].measured, value: p.outputs[0].value }); await page.waitForTimeout(100) }
  const fms = [...new Set(seen.map((s) => s.fm.toFixed(3)))], spreads = seen.map((s) => s.spread)
  expect(fms.length, 'FM 지수가 박을 따라 여러 값으로 움직임').toBeGreaterThanOrEqual(4)
  expect(Math.max(...spreads) - Math.min(...spreads)).toBeGreaterThan(0.3)
  for (const s of seen) { expect(s.fm).toBeGreaterThanOrEqual(1); expect(s.fm).toBeLessThanOrEqual(12); expect(s.fm).not.toBe(2.5) }
  // 엔진 값 = 진짜로 평가된 면적을 예제 범위(0.5..3.5 → 1..12)로 옮긴 값. (Leaf Depth 5라 면적이 예제 기본보다 큼 — 범위 끝에 붙을 수 있어 맵으로 계산해 비교)
  const map = (m: number) => 1 + 11 * Math.min(1, Math.max(0, (m - 0.5) / 3))
  for (const s of seen) expect(s.value).toBeCloseTo(map(s.measured), 6)
  out.fmSeen = fms.length; out.areaWhilePlaying = [Math.min(...seen.map((s) => s.measured)), Math.max(...seen.map((s) => s.measured))]
  const before = await probe(page)
  expect(before.missed).toBe(0); expect(before.reportMissed).toBe(0)
  out.rttFastMs = before.stats.lastRttMs

  // ── 7) 3D 평가를 일부러 늦춤(평가마다 +1500ms — 진짜 평가 앞에 잠) → 오디오는 계속 · 놓침 0 · 늦은 답이 최신 값을 덮지 않음
  writeFileSync(delayFile, '1500')
  const s0 = await probe(page), wall0 = Date.now()
  const track: { applied: number; lastSeq: number; replies: number; now: number }[] = []
  while (Date.now() - wall0 < 10_000) { const p = await probe(page); track.push({ applied: p.applied, lastSeq: p.stats.lastAppliedSeq, replies: p.stats.replies, now: p.now }); await page.waitForTimeout(200) }
  const s1 = await probe(page)
  expect(s1.state).toBe('playing')
  expect(s1.missed).toBe(0); expect(s1.reportMissed).toBe(0) // 오디오: 늦게 적용된 음 0
  const appliedRate = (s1.applied - s0.applied) / 10
  expect(s1.applied - s0.applied, '늦추는 10초 동안에도 음이 계속 적용됨').toBeGreaterThan(40)
  const slowReplies = s1.stats.replies - s0.stats.replies
  expect(slowReplies).toBeGreaterThanOrEqual(3); expect(slowReplies).toBeLessThanOrEqual(8) // 1.5초짜리 평가: 한 번에 하나만 — 10초에 6번 남짓
  expect(s1.stats.coalesced - s0.stats.coalesced, '그사이 박 값은 마지막 것만 남김').toBeGreaterThan(100)
  for (let i = 1; i < track.length; i++) expect(track[i]!.lastSeq, '음악에 넣은 3D 값의 출처는 늘 더 새 요청(늦은 답이 덮지 않음)').toBeGreaterThanOrEqual(track[i - 1]!.lastSeq)
  const gaps = track.slice(1).map((t, i) => t.now - track[i]!.now); expect(Math.max(...gaps), '화면 스레드도 3D를 기다리지 않음').toBeLessThan(1500)
  expect(s1.stats.lastRttMs).toBeGreaterThan(1400)
  Object.assign(out, { slowEvalDelayMs: 1500, slowRttMs: s1.stats.lastRttMs, missedDuringDelay: s1.missed, reportMissedDuringDelay: s1.reportMissed, appliedDuringDelay: s1.applied - s0.applied, appliedPerSecDuringDelay: appliedRate, repliesDuringDelay: slowReplies, coalescedDuringDelay: s1.stats.coalesced - s0.stats.coalesced, staleDropped: s1.stats.staleDropped, lateTimedOut: s1.stats.lateTimedOut, errors: s1.stats.errors, load: s1.load })
  expect(s1.stats.errors).toBe(0)
  writeFileSync(delayFile, '0')
  await page.waitForTimeout(2500)
  const s2 = await probe(page)
  expect(s2.fm!).toBeCloseTo(map(s2.outputs[0]!.measured), 6) // 엔진 값 = 가장 새 평가
  await music.getByRole('button', { name: '정지' }).click()
  await expect.poll(async () => (await probe(page)).fm).toBe(2.5) // 멈추면 연주 값을 뗌 — 작품 값 그대로
  await expect.poll(async () => (await probe(page)).running).toBe(false)
  await music.getByRole('button', { name: '음악 편집 닫기' }).click()

  // ── 8) 저장 → 앱을 끄고 다시 켜 열기 → 편집·잇기·결과가 돌아옴 · 원본 지문 같음
  const saved = join(root, 'gn-work.json')
  // 저장 창(운영체제)은 시험이 못 누름 — 사람이 그 창에서 고를 자리만 정해 줌(앱의 내려받기 처리는 그대로 돈 뒤 이 자리로 저장)
  await app.evaluate(({ session, dialog }, p) => { session.defaultSession.on('will-download', (_e: unknown, item: { setSavePath(p: string): void }) => { item.setSavePath(p) }); dialog.showSaveDialog = (async () => ({ canceled: false, filePath: p })) as unknown as typeof dialog.showSaveDialog }, saved) // SAVE-WIN-01
  await expect(gn.locator('header[role="status"]')).toHaveAttribute('data-blend-state', 'ready', { timeout: 30_000 }) // 멈춘 뒤 장면도 작품 값으로 돌아옴
  await expect.poll(() => area(page), { timeout: 30_000 }).toBeCloseTo(a1, 4)
  await page.locator('button.save-button').click() // 구조 보기(도구가 늘 보임)에서 저장
  await expect.poll(() => existsSync(saved), { timeout: 20_000 }).toBe(true)
  const text = readFileSync(saved, 'utf8')
  const flat = JSON.stringify(JSON.parse(text))
  expect(flat).toContain(`"copy":"${exampleSha}.blend"`); expect(text).not.toContain(root) // 앱 관리 사본의 이름만 — 이 컴퓨터의 경로는 저장하지 않음
  expect(flat).toContain('"measure":"area"'); expect(flat).toContain('"input":"Spread"') // 잇기도 작품에
  await app.close()
  ;({ app, page } = await launch())
  page.on('pageerror', (e) => errors.push(e.message))
  gn = page.getByRole('region', { name: '내장 Blender Geometry Nodes 편집' }); linksPanel = page.getByRole('region', { name: '내장 Blender 장면과 음악 잇기' }) // 새 창
  await page.getByLabel('작품 파일 열기').setInputFiles(saved)
  const dlg = page.getByRole('alertdialog', { name: '저장하지 않은 변경' }); if (await dlg.isVisible().catch(() => false)) await dlg.getByRole('button', { name: '저장하지 않고 계속' }).click()
  await expect(stage(page)).toHaveAttribute('data-blend-state', 'ready', { timeout: 90_000 })
  await expect.poll(() => hash(page), { timeout: 30_000 }).toBe(h1) // 새 프로세스의 새 Blender가 사본을 열고 기록을 다시 적용 → 같은 메시
  await page.getByRole('button', { name: '구조', exact: true }).click()
  await page.getByRole('navigation', { name: '구조 고르기' }).getByRole('button', { name: '내장 Blender · Geometry Nodes' }).click()
  await expect(gn).toContainText('원본 지문 같음'); await expect(gn).toContainText('편집 기록 1')
  await expect(gn.getByRole('spinbutton', { name: 'Leaf Depth' })).toHaveValue('5')
  await expect(linksPanel.locator('[data-blend-link]')).toHaveCount(2)
  expect(await area(page)).toBeCloseTo(a1, 4)
  expect(sha(exampleFile)).toBe(exampleSha); expect(sha(join(managed, `${exampleSha}.blend`))).toBe(exampleSha) // 원본도 사본도 그대로(편집은 작품 기록에)

  // ── 9) 최종 렌더 한 장(진짜 Blender 렌더 → 앱 관리 폴더 → 화면)
  await gn.getByRole('button', { name: '최종 렌더' }).click()
  const img = gn.getByTestId('blend-render')
  await expect(img).toBeVisible({ timeout: 240_000 })
  const dims = await img.evaluate(async (el: { decode(): Promise<void>; naturalWidth: number; naturalHeight: number; src: string }) => { await el.decode(); return { w: el.naturalWidth, h: el.naturalHeight, data: el.src.startsWith('data:image/png;base64,'), bytes: el.src.length } })
  expect(dims).toMatchObject({ w: 960, h: 540, data: true }); expect(dims.bytes).toBeGreaterThan(20_000)
  out.renderMs = Number(/렌더 ([\d.]+)ms/.exec(await gn.innerText())![1]); out.renderPngChars = dims.bytes
  const renders = readdirSync(join(managed, 'renders')); expect(renders).toHaveLength(1); expect(renders[0]).toMatch(/^render-.+\.png$/)

  // ── 10) 사람이 고른 .blend 가져오기(운영체제 열기 창 — 시험은 그 창의 답만 정함): 원본은 읽기만 · 사본으로
  const orig = join(root, 'my-files', 'gn-a.blend'); mkdirSync(join(root, 'my-files')); cpSync(here('./assets/blend/gn-a.blend'), orig)
  const origSha = sha(orig), origM = statSync(orig).mtimeMs
  await app.evaluate(({ dialog }, p) => { (dialog as unknown as { showOpenDialog: unknown }).showOpenDialog = async () => ({ canceled: false, filePaths: [p] }) }, orig)
  const row = page.getByRole('button', { name: 'Blender 장면 가져오기(.blend)' })
  if (!(await row.isVisible().catch(() => false))) { await page.getByRole('navigation', { name: '구조 고르기' }).getByRole('button').first().click(); if (!(await row.isVisible().catch(() => false))) await page.getByText('외부 프로그램 연결 · Max / TouchDesigner / Blender').click() }
  await row.click()
  await expect(page.getByText(/가져왔어요/)).toBeVisible({ timeout: 60_000 })
  expect(sha(orig)).toBe(origSha); expect(statSync(orig).mtimeMs).toBe(origM); expect(readdirSync(join(root, 'my-files'))).toEqual(['gn-a.blend'])
  expect(readdirSync(managed).filter((f) => f.endsWith('.blend')).sort()).toEqual([`${exampleSha}.blend`, `${origSha}.blend`].sort())
  await page.getByRole('button', { name: '결과', exact: true }).click()
  await expect(stage(page)).toContainText('gn-a.blend', { timeout: 30_000 })
  await expect(stage(page)).toHaveAttribute('data-blend-state', 'ready', { timeout: 30_000 })
  const hA = await hash(page); expect(hA).not.toBe(h1)
  // 파일 안 Python은 돌지 않음(gn-a에는 자동 실행 글 블록이 있음 — 돌았으면 AUTOEXEC_RAN 물체가 생김)
  await expect(stage(page).getByRole('button', { name: 'AUTOEXEC_RAN' })).toHaveCount(0)

  // ── 11) #111 첨부: 같은 요청(같은 분석 길)에 gn-a와 gn-b → 근거가 다름. 따로 켠 실행기라 편집 중인 장면은 그대로
  const b = await rolldown({ input: here('../src/app/blend-real-test-entry.ts'), platform: 'browser', logLevel: 'warn' })
  const code = ((await b.generate({ format: 'iife' })).output.find((o) => o.type === 'chunk') as { code: string }).code; await b.close()
  const files = { a: [...readFileSync(here('./assets/blend/gn-a.blend'))], b: [...readFileSync(here('./assets/blend/gn-b.blend'))] }
  const ref = await page.evaluate(async ({ code, files }) => {
    type Any = any // eslint-disable-line @typescript-eslint/no-explicit-any
    new Function(code)()
    const api = (globalThis as Any).__blendRef
    const one = async (name: string, bytes: number[]) => {
      const a = { id: `att-${name}`, name, kind: 'project', format: 'blender', size: bytes.length }
      const t = performance.now()
      const r = await api.analyzeRef(new Blob([new Uint8Array(bytes)]), a, new AbortController().signal, { blend: api.blendReadAttachment })
      return { state: r.state, why: r.why ?? null, ms: performance.now() - t, evidence: (r.evidence ?? []).map((e: Any) => ({ feature: e.feature, grade: e.grade, value: { summary: e.summary, data: e.data } })) }
    }
    return { a: await one('gn-a.blend', files.a), b: await one('gn-b.blend', files.b) }
  }, { code, files }).catch((e) => ({ error: String(e) }))
  expect(ref).not.toHaveProperty('error')
  const R = ref as { a: { state: string; ms: number; evidence: { feature: string; grade: string; value: unknown }[] }; b: { state: string; ms: number; evidence: { feature: string; grade: string; value: unknown }[] } }
  expect(R.a.state).toBe('ok'); expect(R.b.state).toBe('ok')
  const graph = (x: typeof R.a) => JSON.stringify(x.evidence.filter((e) => e.feature === 'graph').map((e) => e.value))
  expect(R.a.evidence.some((e) => e.feature === 'graph' && e.grade === 'structure')).toBe(true)
  expect(graph(R.a)).toContain('GeometryNodeMeshCone'); expect(graph(R.b)).toContain('GeometryNodeMeshCylinder')
  expect(graph(R.a)).not.toBe(graph(R.b))
  expect(graph(R.a)).toContain('"Vertices X":4'); expect(graph(R.b)).toContain('"Vertices X":6') // 같은 이름의 그룹이지만 실제 값이 다름
  expect(R.a.evidence.some((e) => e.feature === 'modulation')).toBe(true)
  Object.assign(out, { refAnalyzeMs: [Math.round(R.a.ms), Math.round(R.b.ms)], refEvidenceCounts: [R.a.evidence.length, R.b.evidence.length] })
  await expect(stage(page)).toHaveAttribute('data-blend-state', 'ready'); expect(await hash(page)).toBe(hA) // 분석이 편집 중인 장면을 건드리지 않음
  expect(readdirSync(join(managed, 'analyze'))).toEqual([]) // 분석용 임시 사본은 지움

  Object.assign(out, { exampleSha, userFileSha: origSha, evalMs: Number(/실제 평가 ([\d.]+)ms/.exec(await evalStatus(page).innerText())![1]) })
  writeFileSync(here('../.check/blend-real-numbers.json'), JSON.stringify(out, null, 1))
  console.log('BLEND-REAL', JSON.stringify(out))
  expect(errors).toEqual([])
  await app.close()
})

/**
 * TRACE-01(노션 6절 · R4 PK-06) 진짜 종단: 묶인 앱 + 진짜 Blender(bpy) + 진짜 음악 렌더(같은 엔진).
 * 고른 물체 → 원인 사슬(등급 자동) → 전부 꺼 보며 재기(작품·메시 그대로) → 원인 하나 꺼 보기: 3D·그림·소리 차이 한 번에 → 작품에 남기기·Undo/Redo →
 * 새로 만든 다른 장면(가림 · GN 인스턴스)을 가져와 장면 카메라 시점에서 눌러 정답표대로 고르는지 · 인스턴스 원본(측정)·가리키는 물체(구조)·추정 줄.
 * 등급: e2e-real-electron + real-blender(bpy, Linux) + real-audio-engine(오프라인 렌더). Windows 배포본 blender.exe로 돈 것은 아님.
 */
test('TRACE-01 진짜 종단: 물체 → 원인 사슬·등급 → 꺼 보기(3D·그림·소리 차이, 작품 그대로) → 기록 남기기·Undo → 새 장면들에서 카메라 시점 고르기(가림·인스턴스)', async () => {
  const numbers: Record<string, unknown> = {}
  const { app, page } = await launch()
  const errors: string[] = []; page.on('pageerror', (e) => errors.push(e.message))
  await page.getByRole('button', { name: '내장 Blender 시험 장면' }).click()
  await expect(stage(page)).toHaveAttribute('data-blend-state', 'ready', { timeout: 90_000 })
  const h0 = await hash(page)
  await stage(page).getByRole('group', { name: '물체 고르기(키보드)' }).getByRole('button', { name: 'Branches' }).click()
  await stage(page).getByRole('button', { name: '세부 수정' }).click()
  const gn = page.getByRole('region', { name: '내장 Blender Geometry Nodes 편집' })
  await expect(gn).toHaveAttribute('data-blend-group', 'CW_Branches')
  const tr = page.getByRole('region', { name: '내장 Blender 원인 추적' })
  await expect(tr).toHaveAttribute('data-trace-object', 'Branches')
  // ── 1) 구조만으로 사슬: 모디파이어(사이드카가 읽음) · 입력 Spread · 노드 · 연결 · 음악 잇기 둘 — 측정 0
  await expect(tr.locator('[data-trace-row^="obj:modifier:GeometryNodes"]')).toHaveAttribute('data-grade', 'structure', { timeout: 30_000 })
  await expect(tr.locator('[data-trace-row="input:Spread"]')).toHaveAttribute('data-grade', 'structure')
  await expect(tr.locator('[data-trace-row="node:Grid"]')).toHaveAttribute('data-grade', 'structure')
  await expect(tr.locator('[data-trace-row^="link-in:"]')).toHaveCount(1); await expect(tr.locator('[data-trace-row^="link-out:"]')).toHaveCount(1)
  await expect(tr).toHaveAttribute('data-trace-measured', '0')
  // ── 2) 전부 꺼 보며 재기: 노드마다 실제 메시 변화(측정) · 작품·메시·편집 기록은 그대로
  const t0 = Date.now()
  await tr.getByRole('button', { name: '전부 꺼 보며 재기' }).click()
  await expect(tr.locator('[data-trace-row="node:Grid"]')).toHaveAttribute('data-grade', 'measured', { timeout: 60_000 })
  numbers.ablateAllMs = Date.now() - t0
  await expect(tr.locator('[data-trace-row="node:Grid"]')).toHaveAttribute('data-changed', 'true')
  const measured = Number(await tr.getAttribute('data-trace-measured')); expect(measured).toBeGreaterThanOrEqual(10)
  numbers.rows = { structure: Number(await tr.getAttribute('data-trace-structure')), measured, estimated: Number(await tr.getAttribute('data-trace-estimated')) }
  numbers.changedRows = await tr.locator('tr[data-changed="true"]').count(); numbers.unchangedRows = await tr.locator('tr[data-changed="false"]').count()
  expect(await hash(page)).toBe(h0); await expect(gn).toContainText('편집 기록 0')
  await expect(tr).not.toContainText('처음과 달라요')
  // ── 3) 원인 하나(잎 크기를 키우는 노드)를 잠시 끔 → 3D 면적 · 뷰포트 그림 · FM 지수와 그 소리 차이가 한 번에. 작품은 그대로
  await tr.getByRole('button', { name: '꺼 보기: 노드 LeafGrow' }).click()
  const cross = tr.getByRole('group', { name: '원인 하나를 껐을 때 매체별 차이' })
  await expect(cross).toHaveAttribute('data-cross-cause', 'node:LeafGrow', { timeout: 60_000 })
  await expect(cross).toHaveAttribute('data-cross-mesh', 'true')
  expect(Number(await cross.getAttribute('data-cross-picture'))).toBeGreaterThan(0.005)
  await expect(cross).toHaveAttribute('data-cross-sound', 'true')
  expect(Number(await cross.getAttribute('data-cross-sound-rms'))).toBeGreaterThan(1e-5)
  await expect(cross).toContainText('Branches 면적'); await expect(cross).toContainText('index')
  numbers.cross = { cause: 'node:LeafGrow', picture: Number(await cross.getAttribute('data-cross-picture')), soundRmsDiff: Number(await cross.getAttribute('data-cross-sound-rms')), text: (await cross.innerText()).replace(/\s+/g, ' ').slice(0, 600) }
  expect(await hash(page)).toBe(h0); await expect(gn).toContainText('편집 기록 0')
  // 길이 없는(또는 지금 값에서 영향 없는) 원인은 '변화 없음'으로 측정됨 — 원인이라고 하지 않음
  // ── 4) 작품에 남기기 = 명령 한 번 → 실행 취소·다시 실행
  await tr.getByRole('button', { name: '작품에 남기기' }).click()
  await expect(tr.locator('[data-trace-saved]')).toHaveCount(1)
  await expect(tr.locator('[data-trace-saved]')).toContainText(`측정 ${measured}`)
  const undo = page.getByRole('button', { name: /^실행 취소/ }).first(), redo = page.getByRole('button', { name: /^다시 실행/ }).first()
  await undo.click(); await expect(tr.locator('[data-trace-saved]')).toHaveCount(0)
  await redo.click(); await expect(tr.locator('[data-trace-saved]')).toHaveCount(1)
  expect(await hash(page)).toBe(h0)

  // ── 5) 새로 만든 다른 장면들(정답표 포함)을 사람 파일로 가져와 장면 카메라 시점에서 누름
  const scenes = join(root, 'trace-scenes')
  execFileSync(BPY!, [here('./assets/blend/make_trace_scenes.py'), scenes], { stdio: 'pipe' })
  const truth = JSON.parse(readFileSync(join(scenes, 'truth.json'), 'utf8')) as Record<string, { picks: { camera: string; x: number; y: number; expect: string | null; source?: string; why: string }[] }>
  const picks: { scene: string; camera: string; why: string; expect: string | null; got: string; source: string; ok: boolean }[] = []
  for (const name of ['trace-occlusion', 'trace-gn-instance', 'trace-collection', 'trace-stack', 'trace-nested']) {
    const file = join(scenes, `${name}.blend`), before = sha(file)
    await app.evaluate(({ dialog }, p) => { (dialog as unknown as { showOpenDialog: unknown }).showOpenDialog = async () => ({ canceled: false, filePaths: [p] }) }, file)
    await page.getByRole('button', { name: '구조', exact: true }).click()
    const row = page.getByRole('button', { name: 'Blender 장면 가져오기(.blend)' })
    if (!(await row.isVisible().catch(() => false))) { await page.getByRole('navigation', { name: '구조 고르기' }).getByRole('button').first().click(); if (!(await row.isVisible().catch(() => false))) await page.getByText('외부 프로그램 연결 · Max / TouchDesigner / Blender').click() }
    await row.click()
    await page.getByRole('button', { name: '결과', exact: true }).click()
    await expect(stage(page)).toContainText(`${name}.blend`, { timeout: 60_000 })
    await expect(stage(page)).toHaveAttribute('data-blend-state', 'ready', { timeout: 60_000 })
    for (const p of truth[name]!.picks) {
      await stage(page).getByRole('listbox', { name: '뷰포트 시점' }).selectOption(p.camera)
      await expect(stage(page)).toHaveAttribute('data-blend-view', p.camera)
      // TRACE-SIZE-01(DEV_CHECKS FLAKY-CAUSES-04): 틀·크기·캔버스를 한 번에, 칸 크기가 캔버스에 맞춰진 뒤 읽음(따로 읽으면 부하 때 옛 틀 + 새 크기). 판정 그대로
      await expect.poll(async () => { const q = await place(page); return q.frame !== '' && q.size === q.canvas }, { message: `${name} ${p.camera}: 3D 칸 크기 = 캔버스`, timeout: 10_000 }).toBe(true)
      const q = await place(page), box = q.box!
      const [fx, fy, fw, fh] = q.frame.split(',').map(Number) as [number, number, number, number]
      const [vw, vh] = q.size.split('x').map(Number) as [number, number] // AI-SHOW-BLEND-01: 큰 화면이면 칸 크기가 그림 크기
      await page.mouse.click(box.x + (fx + p.x * fw) / vw * box.width, box.y + (fy + p.y * fh) / vh * box.height)
      // TRACE-RACE-01: 누른 뒤 React가 다음 그리기에서 속성을 바꿈 — 부하 때 바로 읽으면 앞 값(빈 칸)을 읽었음. 정답 값이 될 때까지 기다린 뒤 읽음(판정은 그대로 정확히 같아야 함)
      await expect(stage(page)).toHaveAttribute('data-blend-chosen', p.expect ?? '', { timeout: 5_000 }).catch(() => undefined)
      await expect(stage(page)).toHaveAttribute('data-blend-source', p.source ?? '', { timeout: 2_000 }).catch(() => undefined)
      const got = (await stage(page).getAttribute('data-blend-chosen')) ?? '', source = (await stage(page).getAttribute('data-blend-source')) ?? ''
      picks.push({ scene: name, camera: p.camera, why: p.why, expect: p.expect, got, source, ok: got === (p.expect ?? '') && source === (p.source ?? '') })
    }
    expect(sha(file)).toBe(before) // 원본 그대로
  }
  numbers.picks = { total: picks.length, correct: picks.filter((p) => p.ok).length, wrong: picks.filter((p) => !p.ok) }
  expect(picks.filter((p) => !p.ok), '정답표와 다른 고르기').toEqual([])
  // ── 6) 마지막 장면(두 겹 GN): 구조 탭의 추적 칸에서 물체를 바꿔 가며 — 길 없는 노드는 추정 → 꺼 보면 '변화 없음' 측정, 메시 데이터를 같이 쓰는 물체는 구조 줄
  await stage(page).getByRole('group', { name: '물체 고르기(키보드)' }).getByRole('button', { name: 'Shell', exact: true }).click()
  await stage(page).getByRole('button', { name: '세부 수정' }).click()
  await expect(tr).toHaveAttribute('data-trace-object', 'Shell', { timeout: 30_000 })
  await expect(tr.locator('[data-trace-row="node:Idle"]')).toHaveAttribute('data-grade', 'estimated')
  await expect(tr.locator('[data-trace-row="input:Unused"]')).toHaveAttribute('data-grade', 'estimated')
  await expect(tr.locator('[data-trace-row^="obj:modifier-ref:ShellSkin"]')).toHaveAttribute('data-grade', 'structure', { timeout: 30_000 })
  await tr.getByRole('button', { name: '전부 꺼 보며 재기' }).click()
  await expect(tr.locator('[data-trace-row="node:Idle"]')).toHaveAttribute('data-grade', 'measured', { timeout: 60_000 })
  await expect(tr.locator('[data-trace-row="node:Idle"]')).toHaveAttribute('data-changed', 'false')
  await expect(tr.locator('[data-trace-row="node:InnerRaise"]')).toHaveAttribute('data-changed', 'true')
  await expect(tr.locator('[data-trace-row="node:InnerRaise"]')).toContainText('정점 이동 평균 0.5')
  numbers.nestedRows = { structure: Number(await tr.getAttribute('data-trace-structure')), measured: Number(await tr.getAttribute('data-trace-measured')), estimated: Number(await tr.getAttribute('data-trace-estimated')) }
  mkdirSync(here('../.check'), { recursive: true }); writeFileSync(here('../.check/blend-trace-real-numbers.json'), JSON.stringify(numbers, null, 1))
  console.log('TRACE-REAL', JSON.stringify(numbers))
  expect(errors).toEqual([])
  await app.close()
})

/**
 * CHAIN-01(노션 6절 "프로그램 경계를 넘어 결과 하나의 전체 인과 사슬") 진짜 종단: 묶인 앱 + 진짜 Blender(bpy) + 같은 음악 엔진(한 마디 렌더).
 * 시험 장면에서 소리 값 하나(FM 변조 지수)를 고르면 소리 ← 잇기(Blender→르네트) ← 가지 면적 ← GN ← Spread ← 잇기(르네트→Blender) ← 킥 ← 그 박의 칸.
 * 고리마다 꺼 보며 재기(스텝·트랙·잇기는 음악 사본 · 노드·입력은 사이드카 한 요청) → 측정 · 작품·메시·편집 기록 그대로 → 기록하기 · 실행 취소.
 * 등급: e2e-real-electron + real-blender(bpy, Linux) + real-audio-engine(오프라인 렌더). Windows 배포본 blender.exe로 돈 것은 아님.
 */
test('CHAIN-01 진짜 종단: 소리 값 하나 → 경계를 넘는 원인 사슬 → 고리마다 꺼 보기(작품 그대로) → 기록하기·Undo', async () => {
  const numbers: Record<string, unknown> = {}
  const { app, page } = await launch()
  const errors: string[] = []; page.on('pageerror', (e) => errors.push(e.message))
  await page.getByRole('button', { name: '내장 Blender 시험 장면' }).click()
  await expect(stage(page)).toHaveAttribute('data-blend-state', 'ready', { timeout: 90_000 })
  const h0 = await hash(page)
  await stage(page).getByRole('group', { name: '물체 고르기(키보드)' }).getByRole('button', { name: 'Branches' }).click()
  await stage(page).getByRole('button', { name: '세부 수정' }).click()
  const gn = page.getByRole('region', { name: '내장 Blender Geometry Nodes 편집' })
  const ch = page.getByRole('group', { name: '결과에서 거꾸로 — 경계를 넘는 원인 사슬' })
  await expect(ch).toBeVisible({ timeout: 30_000 })
  await expect(ch.locator('[data-chain-hop]').first()).toHaveAttribute('data-chain-hop', /^sound:.*\.index$/)
  await expect(ch).toHaveAttribute('data-chain-boundaries', '2')
  await expect(ch.locator('[data-chain-hop^="link-out:"]')).toHaveAttribute('data-crosses', 'blender→renat')
  await expect(ch.locator('[data-chain-hop^="link-in:"]')).toHaveAttribute('data-crosses', 'renat→blender')
  await expect(ch.locator('[data-chain-hop="input:Branches.GeometryNodes:Spread"]')).toHaveAttribute('data-grade', 'structure')
  await expect(ch.locator('[data-chain-hop^="step:"]')).toHaveCount(1)
  await expect(ch).toHaveAttribute('data-chain-estimated', '0')
  numbers.hops = await ch.locator('[data-chain-hop]').evaluateAll((els) => els.map((e) => e.getAttribute('data-chain-hop')))
  const t0 = Date.now()
  await ch.getByRole('button', { name: '고리마다 꺼 보며 재기' }).click()
  await expect(ch.locator('[data-chain-hop^="link-in:"]')).toHaveAttribute('data-grade', 'measured', { timeout: 120_000 })
  await expect(ch.getByRole('button', { name: '고리마다 꺼 보며 재기' })).toBeEnabled({ timeout: 120_000 })
  numbers.measureMs = Date.now() - t0
  for (const sel of ['[data-chain-hop^="link-in:"]', '[data-chain-hop^="step:"]', '[data-chain-hop^="track:"]', '[data-chain-hop="input:Branches.GeometryNodes:Spread"]', '[data-chain-hop^="link-out:"]'])
    await expect(ch.locator(sel)).toHaveAttribute('data-changed', 'true')
  numbers.grades = await ch.locator('[data-chain-hop]').evaluateAll((els) => els.map((e) => ({ id: e.getAttribute('data-chain-hop'), grade: e.getAttribute('data-grade'), changed: e.getAttribute('data-changed'), skipped: e.getAttribute('data-skipped'), text: (e.textContent ?? '').replace(/\s+/g, ' ').slice(0, 300) })))
  numbers.counts = { measured: Number(await ch.getAttribute('data-chain-measured')), estimated: Number(await ch.getAttribute('data-chain-estimated')), hops: Number(await ch.getAttribute('data-chain-hops')) }
  expect(Number(await ch.getAttribute('data-chain-measured'))).toBeGreaterThanOrEqual(6)
  // 작품·메시·편집 기록 그대로(잰 뒤 입력을 작품 값으로 돌려놓음)
  await expect(stage(page)).toHaveAttribute('data-blend-mesh-hash', h0, { timeout: 30_000 })
  await expect(gn).toContainText('편집 기록 0')
  await ch.screenshot({ path: test.info().outputPath('chain-real.png') })
  const tr = page.getByRole('region', { name: '내장 Blender 원인 추적' })
  await ch.getByRole('button', { name: '사슬 기록하기' }).click()
  await expect(tr.locator('[data-trace-saved^="chain-"]')).toHaveCount(1)
  await page.getByRole('button', { name: /^실행 취소/ }).first().click()
  await expect(tr.locator('[data-trace-saved^="chain-"]')).toHaveCount(0)
  expect(errors).toEqual([])
  mkdirSync(here('../.check'), { recursive: true }); writeFileSync(here('../.check/chain-real-numbers.json'), JSON.stringify(numbers, null, 1))
  await app.close()
})

