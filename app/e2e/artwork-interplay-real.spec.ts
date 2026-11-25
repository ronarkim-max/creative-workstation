/**
 * INTERPLAY-01 「공명 나선 — Interplay」 **진짜 종단**(VM): 묶인 앱(Electron · 배포 CSP) + 진짜 Blender(bpy 5.3 사이드카) + 진짜 음악 엔진(libpd).
 * 작품 파일 integrations/artworks/interplay/project/interplay.cw.json(build_project.ts — 앱 명령만으로 지음).
 *  ① 사람이 interplay.blend를 가져옴 → 작품 파일 열기 → 장면 ready · 잇기 2줄 · 그물 노드(Pd 소리 크기 받기 · TD 보내기 · TD 밝기 받기)
 *  ③ TD → Blender(멈춤): 이 시험이 TD 대신 진짜 UDP OSC /cw/td/brightness를 앱 7414로 보냄(TD 글과 같은 모양) → 그물 → Helix Twist → 진짜 평가 면적이 바뀜
 *  ①④② 재생 25초: 맥박 박 → Bloom(실시간 값) → 진짜 면적 → Pd [r cw_area] · 시퀀서 출력 /cw/seq/ip_pulse·ip_note가 진짜 UDP 7401(TD 자리)에 옴 ·
 *        Pd [s cw_out_level](소리 크기) → 그물 받기 값이 여러 값 → TD 보내기(이 VM엔 TD 없음 → 상태만 기록)
 *  사람 고치기(재생 중): Bloom 범위 끝 0.95 → 0.2 → Bloom 값이 0.2 아래 · 실행 취소 → 0.95
 *  저장 → 앱 종료 → 다시 켜 열기 → 같은 저장 바이트 · 잇기 2줄
 * 숫자 → app/.check/artwork-interplay.json · 그림 → CW_INTERPLAY_SHOTS(없으면 시험 출력 폴더).
 * 등급: e2e-real-electron + real-blender + real-audio-engine(가짜 출력 장치). 진짜 TD·소리 듣기·Windows 배포본은 PC 몫.
 */
import { test, expect, _electron, type ElectronApplication, type Page } from '@playwright/test'
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { createSocket } from 'node:dgram'
import { chmodSync, cpSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

const here = (p: string) => fileURLToPath(new URL(p, import.meta.url))
const REPO = here('../../'), ELECTRON_DIR = process.env.CW_ELECTRON_LINUX_DIR, BPY = process.env.CW_BLENDER_SIDECAR
const ART = join(REPO, 'integrations', 'artworks', 'interplay')
const WORK = join(ART, 'project', 'interplay.cw.json'), BLEND = join(ART, 'blender', 'interplay.blend')
const sha = (b: Buffer | string) => createHash('sha256').update(b).digest('hex')
type Any = any // eslint-disable-line @typescript-eslint/no-explicit-any
const N: Record<string, Any> = {}
const dump = () => { mkdirSync(here('../.check'), { recursive: true }); writeFileSync(here('../.check/artwork-interplay.json'), JSON.stringify(N, null, 1)) }

let root = '', appDir = '', home = '', delayFile = ''
test.beforeAll(() => {
  test.skip(!ELECTRON_DIR || !BPY, 'CW_ELECTRON_LINUX_DIR(Electron)과 CW_BLENDER_SIDECAR(bpy가 깔린 Python)이 있어야 돎')
  test.setTimeout(300_000)
  root = mkdtempSync(join(tmpdir(), 'cw-interplay-real-'))
  appDir = join(root, 'resources', 'app'); home = join(root, 'home'); delayFile = join(root, 'delay-ms.txt')
  mkdirSync(appDir, { recursive: true }); mkdirSync(home)
  for (const f of readdirSync(join(REPO, 'desktop'))) if ((f.endsWith('.cjs') && !f.includes('.test.')) || f === 'package.json') cpSync(join(REPO, 'desktop', f), join(appDir, f))
  cpSync(join(REPO, 'integrations'), join(root, 'integrations'), { recursive: true, filter: (s) => !s.includes('__pycache__') && !s.endsWith('/tests') && !s.includes('/artworks/') })
  execFileSync('npx', ['vite', 'build', '--base', './', '--outDir', join(appDir, 'ui'), '--emptyOutDir'], { cwd: here('../'), stdio: 'pipe' })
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
    args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required', appDir],
    env: { ...process.env, HOME: home, XDG_CONFIG_HOME: join(home, '.config'), NODE_OPTIONS: '', CW_BLENDER_SIDECAR: N.wrapper as string } as Record<string, string> })
  const page = await app.firstWindow()
  await app.evaluate(({ BrowserWindow }) => { BrowserWindow.getAllWindows()[0]?.setContentSize(1440, 900) })
  await app.evaluate(({ session, dialog }) => { const at = () => (globalThis as unknown as { __ipSave: string }).__ipSave; session.defaultSession.on('will-download', (_e: unknown, item: { setSavePath(p: string): void }) => { item.setSavePath(at()) }); dialog.showSaveDialog = (async () => ({ canceled: false, filePath: at() })) as unknown as typeof dialog.showSaveDialog }) // SAVE-WIN-01: 저장은 메인 저장 창으로
  return { app, page }
}
const stage = (page: Page) => page.locator('section.blend-stage')
async function settle(page: Page) { await expect(stage(page)).toHaveAttribute('data-blend-state', 'ready', { timeout: 120_000 }) }
const probe = (page: Page) => page.evaluate(() => {
  const g = globalThis as Any, t = g.__cwMusic.transport, v = g.__cwBlendLink.now(), w = g.__cwWorld, m = g.__cwMesh
  const mesh = (id: string) => { const x = m?.live.get(id); return x ? { raw: x.raw as number | null, sent: x.sent as number | null, status: x.status as string, why: (x.why ?? '') as string } : null }
  return { state: t.state as string, missed: t.missed.length as number, reportMissed: (t.report?.missed ?? -1) as number, pdWasm: !!t.report?.pdWasm,
    running: v.running as boolean, inputs: v.inputs as Record<string, number>, outputs: v.outputs as Record<string, { measured: number; value: number }>, stats: v.stats,
    beat: w.clock.get().positionBeats as number, seqOut: g.__cwSeqOut?.run?.view ?? null,
    pdLevel: mesh('node-ip-pd-level'), tdLevel: mesh('node-ip-td-level'), tdBright: mesh('node-ip-td-bright'),
    tdWrites: ((m?.trace.list() ?? []) as Any[]).filter((e) => e.nodeId === 'node-ip-td-level').slice(-3).map((e) => ({ value: e.value, status: e.status, program: e.program })) }
})
const tl = (page: Page) => page.getByRole('region', { name: '월드 타임라인' })
async function seekBeat(page: Page, beat: number) {
  const r = tl(page).getByRole('slider', { name: '타임라인 자리(박)' })
  await r.focus(); await page.keyboard.press('Home')
  for (let i = 0; i < Math.floor(beat / 4); i++) await page.keyboard.press('Shift+ArrowRight')
  for (let i = 0; i < beat % 4; i++) await page.keyboard.press('ArrowRight')
  await expect.poll(async () => (await probe(page)).beat).toBeCloseTo(beat, 3)
}
async function save(app: ElectronApplication, page: Page, to: string) {
  await app.evaluate((_e, p) => { (globalThis as unknown as { __ipSave: string }).__ipSave = p }, to)
  if (existsSync(to)) rmSync(to)
  if (!(await page.locator('button.save-button').isVisible())) await page.getByRole('button', { name: '구조', exact: true }).click()
  const btn = page.locator('button.save-button')
  if (await btn.isVisible({ timeout: 3000 }).catch(() => false)) await btn.click()
  else await btn.evaluate((b) => (b as unknown as { click(): void }).click())
  await expect.poll(() => existsSync(to) && readFileSync(to).length > 1000, { timeout: 30_000 }).toBe(true)
  await page.waitForTimeout(300)
  return readFileSync(to)
}
async function openWork(page: Page, file: string) {
  await page.getByLabel('작품 파일 열기').first().setInputFiles(file)
  const dlg = page.getByRole('alertdialog', { name: '저장하지 않은 변경' }); if (await dlg.isVisible({ timeout: 3000 }).catch(() => false)) await dlg.getByRole('button', { name: '저장하지 않고 계속' }).click()
}
const shotDir = () => { const d = process.env.CW_INTERPLAY_SHOTS || test.info().outputPath('shots'); mkdirSync(d, { recursive: true }); return d }
/** TD 글(build_interplay_td.py osc_float)과 같은 OSC float 한 개 */
function oscFloat(address: string, v: number): Buffer {
  const pad = (s: string) => { const b = Buffer.from(s + '\0', 'ascii'); return Buffer.concat([b, Buffer.alloc((4 - (b.length % 4)) % 4)]) }
  const f = Buffer.alloc(4); f.writeFloatBE(v)
  return Buffer.concat([pad(address), pad(',f'), f])
}
/** OSC 한 묶음 풀기(주소 + float/int 인자) — 이 시험이 TD 자리(7401)에서 받는 시퀀서 출력 */
function oscParse(b: Buffer): { address: string; args: number[] } | null {
  const end = b.indexOf(0); if (end <= 0) return null
  const address = b.toString('ascii', 0, end); let i = (end + 4) & ~3
  const tend = b.indexOf(0, i); const tags = b.toString('ascii', i + 1, tend); i = (tend + 4) & ~3
  const args: number[] = []
  for (const t of tags) { if (t === 'f') { args.push(b.readFloatBE(i)); i += 4 } else if (t === 'i') { args.push(b.readInt32BE(i)); i += 4 } }
  return { address, args }
}
/** 구조 보기 GN 칸의 '3D에서 실제로 계산한 값' 면적(사이드카 평가 그대로) */
async function areaNow(page: Page): Promise<number> {
  await page.getByRole('button', { name: '구조', exact: true }).click()
  await page.getByRole('navigation', { name: '구조 고르기' }).getByRole('button', { name: '내장 Blender · Geometry Nodes' }).click()
  const st = page.getByRole('status', { name: '3D에서 실제로 계산한 값' })
  await expect(st).toContainText('면적', { timeout: 60_000 })
  const a = Number(/면적 ([\d.]+)/.exec(await st.innerText())![1])
  await page.getByRole('button', { name: '결과', exact: true }).click()
  return a
}

test('INTERPLAY-01 진짜 종단: 열기 · ③ TD 밝기 → Twist → 면적 · 재생 ①④② · 사람 고치기 · 실행 취소 · 저장 → 다시 열기', async () => {
  test.setTimeout(1_200_000)
  N.blendSha = sha(readFileSync(BLEND)); N.workSha = sha(readFileSync(WORK))
  let { app, page } = await launch()
  const errors: string[] = []; page.on('pageerror', (e) => errors.push(e.message))
  // TD 자리(7401)에서 시퀀서 출력을 받음 · TD 대신 밝기를 7414로 보냄
  const seqRx = createSocket('udp4'), seqGot: { address: string; args: number[]; at: number }[] = []
  seqRx.on('message', (b) => { const m = oscParse(b); if (m && m.address.startsWith('/cw/seq/')) seqGot.push({ ...m, at: Date.now() }) })
  await new Promise<void>((ok, bad) => { seqRx.once('error', bad); seqRx.bind(7401, '127.0.0.1', () => ok()) })
  const tx = createSocket('udp4')
  let bright = 0.5, sending = true
  const sendTimer = setInterval(() => { if (sending) tx.send(oscFloat('/cw/td/brightness', bright), 7414, '127.0.0.1') }, 50)

  try {
    // ── 열기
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
    const managed = join(await app.evaluate(({ app: a }) => a.getPath('userData')), 'blend-scenes')
    expect(readdirSync(managed).filter((f) => f.endsWith('.blend'))).toEqual([`${N.blendSha}.blend`])
    await openWork(page, WORK)
    await page.getByRole('button', { name: '결과', exact: true }).click()
    await expect(stage(page)).toContainText('interplay.blend', { timeout: 60_000 })
    await settle(page)
    const linksPanel = page.getByRole('region', { name: '내장 Blender 장면과 음악 잇기' })
    await page.getByRole('button', { name: '구조', exact: true }).click()
    await page.getByRole('navigation', { name: '구조 고르기' }).getByRole('button', { name: '내장 Blender · Geometry Nodes' }).click()
    await expect(linksPanel.locator('[data-blend-link]')).toHaveCount(2)
    await page.getByRole('button', { name: '결과', exact: true }).click()
    await page.getByRole('button', { name: '타임라인', exact: true }).click()
    await expect(tl(page)).toBeVisible()
    await page.screenshot({ path: join(shotDir(), 'interplay-open.png') })

    // ── ③ TD 밝기 → 그물 → Twist → 진짜 면적(멈춤 · 박 32)
    await seekBeat(page, 32)
    const at = async (b: number) => {
      bright = b
      await expect.poll(async () => (await probe(page)).tdBright?.raw ?? null, { timeout: 30_000 }).toBeCloseTo(b, 4)
      await page.waitForTimeout(3000); await settle(page); await page.waitForTimeout(1500); await settle(page)
      return { bright: b, area: await areaNow(page), mesh: (await probe(page)).tdBright }
    }
    const lo = await at(0.05), hi = await at(0.95), lo2 = await at(0.05)
    N.loop3 = { lo, hi, lo2 }; dump()
    expect(hi.area, 'TD 밝기 0.95(Twist 8.6) 면적 > 0.05(Twist 1.4)').toBeGreaterThan(lo.area * 1.5)
    expect(lo2.area, '다시 0.05 → 처음 면적').toBeCloseTo(lo.area, 1)
    await page.screenshot({ path: join(shotDir(), 'interplay-bright-hi-then-lo.png') })

    // ── 재생 25초(박 0부터): 밝기는 TD처럼 천천히 바뀜
    await seekBeat(page, 0)
    const t0 = Date.now()
    const wobble = setInterval(() => { bright = 0.5 + 0.45 * Math.sin((Date.now() - t0) / 1500) }, 50)
    await tl(page).getByRole('button', { name: '타임라인 재생' }).first().click()
    await expect.poll(async () => (await probe(page)).state, { timeout: 30_000 }).toBe('playing')
    const seen: { bloom: number; measured: number; pd: number; level: number | null; beat: number }[] = []
    const tPlay = Date.now(), seq0 = seqGot.length
    while (Date.now() - tPlay < 25_000) {
      const p = await probe(page)
      const o = p.outputs['ip-area-pd']
      seen.push({ bloom: p.inputs['ip-pulse-bloom'] ?? NaN, measured: o?.measured ?? NaN, pd: o?.value ?? NaN, level: p.pdLevel?.raw ?? null, beat: p.beat })
      await page.waitForTimeout(150)
    }
    const s1 = await probe(page)
    const uniq = (xs: number[]) => new Set(xs.filter(Number.isFinite).map((x) => x.toFixed(4))).size
    const seqWin = seqGot.slice(seq0)
    const pulses = seqWin.filter((m) => m.address === '/cw/seq/ip_pulse'), notes = seqWin.filter((m) => m.address === '/cw/seq/ip_note')
    N.play = { samples: seen.length, bloomDistinct: uniq(seen.map((s) => s.bloom)), areaDistinct: uniq(seen.map((s) => s.measured)), pdDistinct: uniq(seen.map((s) => s.pd)),
      levelDistinct: uniq(seen.map((s) => s.level ?? NaN)), levelRange: [Math.min(...seen.map((s) => s.level ?? 9)), Math.max(...seen.map((s) => s.level ?? -9))],
      areaRange: [Math.min(...seen.map((s) => s.measured).filter(Number.isFinite)), Math.max(...seen.map((s) => s.measured).filter(Number.isFinite))],
      beatSpan: [seen[0]?.beat, seen.at(-1)?.beat], seqUdp: { pulse: pulses.length, note: notes.length, firstPulse: pulses[0], firstNote: notes[0] }, seqOutView: s1.seqOut,
      tdLevelWrite: { mesh: s1.tdLevel, trace: s1.tdWrites }, tdBright: s1.tdBright, missed: s1.missed, reportMissed: s1.reportMissed, pdWasm: s1.pdWasm, stats: s1.stats }
    dump()
    expect(s1.state).toBe('playing'); expect(s1.pdWasm).toBe(true)
    expect(s1.missed).toBe(0)
    expect(N.play.bloomDistinct, '① 맥박 박 → Bloom 여러 값').toBeGreaterThanOrEqual(3)
    expect(N.play.areaDistinct, '진짜 평가 면적 여러 값(Bloom·Twist·Phase)').toBeGreaterThanOrEqual(3)
    expect(N.play.pdDistinct, '면적 → Pd [r cw_area] 여러 값').toBeGreaterThanOrEqual(3)
    expect(N.play.levelDistinct, '② Pd [s cw_out_level] → 그물 받기 여러 값').toBeGreaterThanOrEqual(3)
    expect(pulses.filter((m) => (m.args[1] ?? 0) > 0).length, '④ 시퀀서 맥박 켬이 TD 자리(7401)에 옴').toBeGreaterThanOrEqual(4)
    expect(notes.length, '④ Pd 트랙 음이 TD 자리에 옴').toBeGreaterThanOrEqual(1)
    for (const s of seen.filter((x) => Number.isFinite(x.measured))) expect(s.pd).toBeCloseTo(Math.pow(Math.min(1, Math.max(0, (s.measured - 4) / 26)), 0.5), 5)
    await page.screenshot({ path: join(shotDir(), 'interplay-playing.png'), timeout: 90_000 }).catch(() => undefined)

    // ── 사람 고치기(재생 중): Bloom 범위 끝 0.95 → 0.2
    await page.getByRole('button', { name: '구조', exact: true }).click()
    await page.getByRole('navigation', { name: '구조 고르기' }).getByRole('button', { name: '내장 Blender · Geometry Nodes' }).click()
    const endBox = linksPanel.getByRole('spinbutton', { name: 'Bloom 범위 끝' })
    await endBox.fill('0.2'); await endBox.press('Enter')
    await page.waitForTimeout(1500)
    const after: number[] = []
    const tE = Date.now()
    while (Date.now() - tE < 8000) { const v = (await probe(page)).inputs['ip-pulse-bloom']; if (Number.isFinite(v)) after.push(v!); await page.waitForTimeout(150) }
    N.humanEdit = { bloomMaxBefore: Math.max(...seen.map((s) => s.bloom).filter(Number.isFinite)), bloomMaxAfter: Math.max(...after), n: after.length }
    dump()
    expect(N.humanEdit.bloomMaxAfter).toBeLessThanOrEqual(0.2 + 1e-6)
    expect(N.humanEdit.bloomMaxBefore).toBeGreaterThan(0.3)
    await tl(page).getByRole('button', { name: '타임라인 멈추기' }).first().click()
    await expect.poll(async () => (await probe(page)).state, { timeout: 30_000 }).not.toBe('playing')
    const edited = await save(app, page, join(root, 'w-edited.json'))
    const undo = page.getByRole('button', { name: /^실행 취소/ }).first()
    await expect(undo).toBeEnabled(); await undo.click()
    await expect(linksPanel.getByRole('spinbutton', { name: 'Bloom 범위 끝' })).toHaveValue('0.95')
    const back = await save(app, page, join(root, 'w-undo.json'))
    N.undo = { editedSha: sha(edited), undoSha: sha(back), equalsOriginalFile: sha(back) === N.workSha }
    dump()
    expect(sha(edited)).not.toBe(sha(back))

    // ── 저장 → 앱 종료 → 다시 켜 열기
    sending = false; clearInterval(wobble)
    await app.close()
    ;({ app, page } = await launch())
    page.on('pageerror', (e) => errors.push(e.message))
    await openWork(page, join(root, 'w-edited.json'))
    await page.getByRole('button', { name: '결과', exact: true }).click().catch(() => undefined)
    await settle(page)
    await page.getByRole('button', { name: '구조', exact: true }).click()
    await page.getByRole('navigation', { name: '구조 고르기' }).getByRole('button', { name: '내장 Blender · Geometry Nodes' }).click()
    const lp2 = page.getByRole('region', { name: '내장 Blender 장면과 음악 잇기' })
    await expect(lp2.locator('[data-blend-link]')).toHaveCount(2)
    await expect(lp2.getByRole('spinbutton', { name: 'Bloom 범위 끝' })).toHaveValue('0.2')
    const re = await save(app, page, join(root, 'w-reopen.json'))
    N.reopen = { savedSha: sha(re), sameAsBeforeClose: sha(re) === sha(edited) }
    expect(sha(re), '다시 켜 연 작품을 그대로 저장 = 끄기 전 저장(바이트)').toBe(sha(edited))
    N.errors = errors
    dump()
    expect(errors).toEqual([])
  } finally {
    clearInterval(sendTimer); seqRx.close(); tx.close()
    console.log('INTERPLAY-REAL', JSON.stringify(N))
    await app.close().catch(() => undefined)
  }
})
