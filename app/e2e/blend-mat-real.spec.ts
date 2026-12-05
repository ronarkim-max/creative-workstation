/**
 * MAT-NODES-01(사용자 2026-11-21 19:09 "아직 안된것 일단 구현하고" — GN-NODES-01에서 '하지 않은 것'이던 재질 노드 그래프) — **진짜 종단**:
 * 묶인 앱(Electron · preload 다리 · file:// · 배포본 CSP) + 진짜 Blender(bpy가 깔린 Python을 사이드카로). 차리는 법은 blend-all-real.spec.ts와 같음.
 * 장면은 이 시험이 진짜 Blender로 직접 만든다(e2e/assets/blend/make_mat_scene.py — 다른 .blend에 기대지 않음).
 * 확인: 재질의 실제 셰이더 노드가 상자·소켓·선으로 · 색 값 고침 → Blender에서 다시 읽은 값 + 3D 화면 재질 + **Blender가 그린 그림의 색**이 바뀜 ·
 *      끌어 잇기 · 출력에 든 값 · × 끊기 · 노드 더하기/빼기 · 설정 · 실행 취소로 처음 · Geometry Nodes ↔ 재질 전환.
 * 등급: e2e-real-electron + real-blender(bpy 모듈, Linux). Windows 배포본에서는 사용자 PC 실기기 몫.
 * FX-14(11-26 · 시험을 지금 계약에 맞춤 — 확인하는 뜻은 그대로): 이 장면은 해(Sun)가 있어 결과 화면이 장면 빛 실시간(RT)이고, RT 장면은 멈춰도 저절로 그림이
 *   결과 화면을 덮지 않는다(RT-NO-AUTO-STILL) → 11-22 판은 덮인 그림을 기다리다 영영 실패. 지금 계약(FX-13): **TD로 보내는 연결이 있으면** 멈출 때 내장 Blender가
 *   진짜 그림 한 장을 그림(이 기계 = Solid — 예전 저절로 그림과 같은 엔진). 그래서 가짜 TD(7421 TCP 손님)를 붙이고, 그 그림(결과 칸의 숨은 img = TD가 받은 그 그림)의
 *   색을 잰다 — '재질 편집 → 진짜 Blender 그림 색'은 그대로 확인. 7421을 쓰므로 다른 작업자와 겹치면 `unshare -n`(blend-to-td-real과 같음).
 */
import { test, expect, _electron, type ElectronApplication, type Page } from '@playwright/test'
import { execFileSync } from 'node:child_process'
import { chmodSync, cpSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { connect, type Socket } from 'node:net'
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
  execFileSync('npx', ['vite', 'build', '--base', './', '--outDir', join(appDir, 'ui'), '--emptyOutDir', ...(process.env.CW_PROFILE_DIR ? ['--minify', 'false'] : [])], { cwd: here('../'), stdio: 'pipe' }) // 프로파일 때는 줄 단위로 읽게 안 줄임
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

/** 가짜 TD: 진짜 TD 스크립트처럼 비밀 값 인사(CWH1) 후 앱이 보내는 CWB1(Blender 그림 → from_blender) 장을 모두 모음(크기·RGBA·sha256) */
type TdFrame = { width: number; height: number; rgba: Buffer; sha: string }
function fakeTd(token: string): Promise<{ sock: Socket; frames: TdFrame[] }> {
  return new Promise((ok, fail) => {
    const frames: TdFrame[] = []; let buf = Buffer.alloc(0)
    const sock = connect(7421, '127.0.0.1', () => {
      const body = Buffer.from(JSON.stringify({ v: 1, token })), head = Buffer.alloc(8); Buffer.from('CWH1').copy(head); head.writeUInt32BE(body.length, 4)
      sock.write(Buffer.concat([head, body])); ok({ sock, frames })
    })
    sock.on('error', fail)
    sock.on('data', (d) => { buf = Buffer.concat([buf, d]); while (buf.length >= 8) { const size = buf.readUInt32BE(4); if (buf.length < 8 + size) break
      const body = buf.subarray(8, 8 + size)
      if (buf.toString('ascii', 0, 4) === 'CWB1') { const rgba = Buffer.from(body.subarray(4)); frames.push({ width: body.readUInt16BE(0), height: body.readUInt16BE(2), rgba, sha: createHash('sha256').update(rgba).digest('base64') }) }
      buf = buf.subarray(8 + size) } })
  })
}
/** TD 장(아래 줄부터 RGBA) 가운데 6% 칸의 평균 색 */
function frameCentre(f: TdFrame): [number, number, number] {
  const w = Math.max(2, Math.floor(f.width * 0.06)), x0 = Math.floor(f.width / 2 - w / 2), y0 = Math.floor(f.height / 2 - w / 2), s = [0, 0, 0]
  for (let y = y0; y < y0 + w; y++) for (let x = x0; x < x0 + w; x++) { const i = (y * f.width + x) * 4; s[0]! += f.rgba[i]!; s[1]! += f.rgba[i + 1]!; s[2]! += f.rgba[i + 2]! }
  return s.map((v) => v / (w * w)) as [number, number, number]
}

async function launch(): Promise<{ app: ElectronApplication; page: Page }> {
  const app = await _electron.launch({ executablePath: join(ELECTRON_DIR!, 'electron'),
    args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required', appDir],
    env: { ...process.env, HOME: home, XDG_CONFIG_HOME: join(home, '.config'), NODE_OPTIONS: '', CW_BLENDER_SIDECAR: out.wrapper as string } as Record<string, string> })
  const page = await app.firstWindow()
  await app.evaluate(({ BrowserWindow }) => { BrowserWindow.getAllWindows()[0]?.setContentSize(1440, 900) })
  return { app, page }
}
const stage = (page: Page) => page.locator('section.blend-stage')
/**
 * 보기 전환 누름(결과·구조). CW_PROFILE_DIR이 있으면 시험 내내 화면 스레드 CPU 프로파일(CDP Profiler, 1 ms)을 켜 두고 끝날 때(실패해도) 남김 —
 * 보기 전환 멈춤 원인 찾기(사용자 11-26 14:4x "코드로"). 멈춘 화면 스레드는 Profiler.start에도 답하지 못하므로 누를 때가 아니라 처음부터 켬.
 * 파일 = <실행 표시>.cpuprofile + <실행 표시>.switches.json(누름마다 시작·걸린 ms · 프로파일 시작 기준). 없으면 예전과 같은 그냥 누름.
 */
const PROFILE = process.env.CW_PROFILE_DIR, RUN = `${process.env.CW_PROFILE_TAG ?? 'run'}-${Date.now().toString(36)}`
const switches: { view: string; at: number; ms: number; ok: boolean }[] = []
let prof: { cdp: Awaited<ReturnType<ReturnType<Page['context']>['newCDPSession']>>; t0: number } | null = null
async function startProfile(page: Page) {
  if (!PROFILE) return
  const cdp = await page.context().newCDPSession(page)
  await cdp.send('Profiler.enable'); await cdp.send('Profiler.setSamplingInterval', { interval: 1000 }); await cdp.send('Profiler.start')
  prof = { cdp, t0: Date.now() }
}
async function stopProfile() {
  if (!prof || !PROFILE) return
  const p = prof; prof = null
  mkdirSync(PROFILE, { recursive: true })
  writeFileSync(join(PROFILE, `${RUN}.switches.json`), JSON.stringify(switches, null, 1))
  try { const { profile } = await p.cdp.send('Profiler.stop') as { profile: unknown }; writeFileSync(join(PROFILE, `${RUN}.cpuprofile`), JSON.stringify(profile)) } catch (e) { writeFileSync(join(PROFILE, `${RUN}.error.txt`), String(e)) }
}
test.afterEach(stopProfile) // 실패해도 남김
async function view(page: Page, name: '결과' | '구조') {
  const t = Date.now(); let ok = false
  try { await page.getByRole('button', { name, exact: true }).click(); ok = true } finally { switches.push({ view: name, at: prof ? t - prof.t0 : t, ms: Date.now() - t, ok }) }
}
async function evalAfter(page: Page, seq: string) {
  await expect(stage(page)).not.toHaveAttribute('data-blend-eval', seq, { timeout: 60_000 })
  await expect(stage(page)).toHaveAttribute('data-blend-state', 'ready', { timeout: 60_000 })
  return (await stage(page).getAttribute('data-blend-eval'))!
}
const center = async (page: Page, sel: string) => { const b = (await page.locator(sel).boundingBox())!; return { x: b.x + b.width / 2, y: b.y + b.height / 2 } }
/**
 * Blender가 그린 그림의 가운데 색 — FX-14(Codex 검토 E): 이 단계에서 **새로 받은 TD 장**을 기다려 그 장의 색을 잼.
 * RT 장면이라 그림은 결과 칸의 숨은 img(화면은 RT) → 그 img를 TD와 같은 방법(긴 변 ≤ 1280 · 아래 줄부터)으로 푼 바이트 = 앞 단계 뒤에 온 TD 장(sha 같음)을 찾음.
 */
async function renderColour(page: Page, notKey: string | null, td: { frames: TdFrame[] }, after: number /* 이번 편집 직전까지 받은 장의 끝 번호 */): Promise<{ key: string; engine: string; rgb: [number, number, number]; frame: number }> {
  await view(page, '결과')
  const img = stage(page).locator('img.blend-stage-render')
  await expect(async () => {
    await expect(img).toHaveCount(1)
    expect(await stage(page).getAttribute('data-blend-material-key')).not.toBe(notKey)
    expect(await page.getByTestId('blend-td-note').getAttribute('data-status'), '지금 장면의 진짜 그림이 지금 TD 연결로 감').toBe('sent')
  }).toPass({ timeout: 180_000 })
  expect(await stage(page).getAttribute('data-blend-picture'), 'RT 화면 그대로').toBe('mesh')
  const key = (await stage(page).getAttribute('data-blend-material-key'))!
  const engine = (await stage(page).getAttribute('data-blend-shot-engine'))!
  // 화면 안에서 도는 글(이 시험 묶음의 형식 검사에는 DOM이 없어 글로 넘김) — blend-to-td-real과 같은 풀기
  const want = await page.evaluate(`(async () => {
    const img = document.querySelector('section.blend-stage img.blend-stage-render')
    const im = new Image(); im.src = img.src; await im.decode()
    const s = Math.min(1, 1280 / Math.max(im.naturalWidth, im.naturalHeight)), w = Math.round(im.naturalWidth * s), h = Math.round(im.naturalHeight * s)
    const c = document.createElement('canvas'); c.width = w; c.height = h
    const ctx = c.getContext('2d', { willReadFrequently: true }); ctx.setTransform(1, 0, 0, -1, 0, h); ctx.drawImage(im, 0, 0, w, h)
    const d = ctx.getImageData(0, 0, w, h).data
    return btoa(String.fromCharCode(...new Uint8Array(await crypto.subtle.digest('SHA-256', d))))
  })()`) as string
  await expect.poll(() => td.frames.findIndex((f, i) => i > after && f.sha === want), { timeout: 30_000, message: '이 단계의 그림이 새 TD 장으로 옴' }).toBeGreaterThan(after)
  const frame = td.frames.findIndex((f, i) => i > after && f.sha === want)
  return { key, engine, rgb: frameCentre(td.frames[frame]!), frame }
}

test('MAT-NODES-01 진짜 종단: 재질의 실제 셰이더 노드 그래프 — 색 값 → Blender가 그린 그림의 색이 바뀜 · 잇기·끊기·출력 값·노드 더하기/빼기·설정 → 실행 취소로 처음', async () => {
  const numbers: Record<string, unknown> = {}
  const { app, page } = await launch()
  await startProfile(page)
  const errors: string[] = []; page.on('pageerror', (e) => errors.push(e.message))
  // FX-14: TD 그림 연결(가짜 TD) — RT 장면에서 진짜 그림이 그려지는 조건
  expect((await page.evaluate(() => (globalThis as unknown as { creativeConnections: { startTdPicture(): Promise<{ port: number }> } }).creativeConnections.startTdPicture())).port).toBe(7421)
  const td = await fakeTd(readFileSync(join(home, 'Documents', 'Creative-Workstation', 'link-token'), 'ascii').trim())
  const file = join(root, 'mat-scene.blend')
  execFileSync(BPY!, [here('./assets/blend/make_mat_scene.py'), '--', file], { stdio: 'pipe' })
  await app.evaluate(({ dialog }, p) => { (dialog as unknown as { showOpenDialog: unknown }).showOpenDialog = async () => ({ canceled: false, filePaths: [p] }) }, file)
  // 시작 화면 → 작품 하나로 시작(무엇이든 — 여기에 사람 파일을 가져옴)
  await page.getByRole('button', { name: '구조부터 랜덤 생성' }).click(); await page.getByRole('button', { name: '이걸로 시작' }).click()
  const row = page.getByRole('button', { name: 'Blender 장면 가져오기(.blend)' })
  await view(page, '구조')
  if (!(await row.isVisible().catch(() => false))) { // 좁은 화면이면 외부 연결 칸은 '나란히' 보기의 편집 도구 탭에 있음
    const sum = page.getByText('외부 프로그램 연결 · Max / TouchDesigner / Blender')
    if (!(await sum.isVisible().catch(() => false))) { await page.getByRole('button', { name: '나란히', exact: true }).click(); await page.getByRole('navigation', { name: '편집 도구 선택' }).getByRole('button', { name: '외부 연결' }).click() }
    if (!(await row.isVisible().catch(() => false))) await sum.click()
  }
  await row.click()
  await expect(page.getByText(/가져왔어요/).first()).toBeVisible({ timeout: 90_000 })
  await view(page, '결과')
  await expect(stage(page)).toHaveAttribute('data-blend-state', 'ready', { timeout: 90_000 })

  // 0) 처음 그림: Blender가 그린 정육면체는 파랑(Base Color 0.1, 0.2, 0.8)
  const p0 = await renderColour(page, null, td, -1); numbers.before = p0
  expect(p0.rgb[2], '처음 그림은 파랑이 가장 셈').toBeGreaterThan(p0.rgb[1] + 15)
  await page.screenshot({ path: test.info().outputPath('mat-0-result-blue.png') })

  // 1) 구조 → 내장 Blender 탭 → 재질 노드: 읽은 노드 5개가 상자 · 연결 1개가 선 · 쓰는 재질만(CW_Unused 없음)
  await view(page, '구조')
  await page.getByRole('navigation', { name: '구조 고르기' }).getByRole('button', { name: '내장 Blender · Geometry Nodes' }).click()
  const kinds = page.getByRole('tablist', { name: '내장 Blender 노드 그래프 종류' })
  await kinds.getByRole('tab', { name: '재질 노드 (1)' }).click()
  const me = page.getByRole('region', { name: '내장 Blender 재질 노드 편집' }), graph = me.getByTestId('mat-graph')
  await expect(graph).toHaveAttribute('data-gn-nodes', '5'); await expect(graph).toHaveAttribute('data-gn-wires', '1')
  await expect(graph.locator('.react-flow__node [data-gn-node]')).toHaveCount(5)
  await expect(graph.locator('.react-flow__edge path.react-flow__edge-path')).toHaveCount(1)
  await expect(me.getByRole('group', { name: '재질', exact: true }).getByRole('button')).toHaveText(['CW_Mat'])
  const base = graph.locator('[data-gn-node="BSDF"] .gn-row', { hasText: 'Base Color' }).locator('[data-gn-color]')
  await expect(base).toHaveAttribute('data-gn-color', '0.1,0.2,0.8,1')
  await expect(graph.locator('[data-gn-node="Tint"] [data-gn-color]')).toHaveAttribute('data-gn-color', '0.9,0.1,0.1,1')
  // Mix(색) 노드: Blender가 안 보이는 숫자·벡터 소켓은 줄이 없음(A·B는 색 하나씩만)
  numbers.blendRows = await graph.locator('[data-gn-node="Blend"] .gn-row.gn-in').count()
  expect(numbers.blendRows as number).toBeLessThanOrEqual(4)
  await expect(graph.locator('[data-gn-node="Ramp"]').getByRole('button', { name: '노드 빼기 Ramp' })).toBeDisabled() // 색 램프는 값만으로 못 되살림
  let seq = (await stage(page).getAttribute('data-blend-eval'))!
  await graph.scrollIntoViewIfNeeded(); await page.screenshot({ path: test.info().outputPath('mat-1-graph.png') })

  // 2) 노드 안에서 색 값(숫자 칸) 고치기: 초록으로 → Blender에서 다시 읽은 값 · Blender가 그린 그림이 초록
  const setNum = async (name: string, v: string) => { const f = graph.getByRole('spinbutton', { name, exact: true }); await f.fill(v); await f.press('Enter'); seq = await evalAfter(page, seq) }
  const b1 = td.frames.length - 1 // FX-14(Codex 2차): 이번 편집 직전까지 받은 장의 끝 — 그 뒤에 온 장만 '이번 편집 뒤 그림'
  await setNum('BSDF Base Color G', '0.9'); await setNum('BSDF Base Color B', '0.05')
  await expect(base).toHaveAttribute('data-gn-color', '0.1,0.9,0.05,1')
  await expect(me.getByRole('status', { name: '재질 고치기 결과' })).toContainText('실행 취소 한 번')
  const p1 = await renderColour(page, p0.key, td, b1); numbers.afterGreen = p1
  expect(p1.rgb[1], '고친 뒤 그림은 초록이 가장 셈').toBeGreaterThan(p1.rgb[2] + 15); expect(p1.rgb[1]).toBeGreaterThan(p1.rgb[0] + 15)
  await page.screenshot({ path: test.info().outputPath('mat-2-result-green.png') })
  await view(page, '구조')
  await expect(graph).toBeVisible() // 재질 쪽이 그대로 열려 있음

  // 3) 출력 소켓 → 입력 소켓 끌어 잇기(Tint → Base Color) → 선 2개 · 그 입력은 '이어짐' → 그림은 Tint의 빨강
  await graph.scrollIntoViewIfNeeded()
  const b2 = td.frames.length - 1 // 잇기 직전 받은 장의 끝
  const a = await center(page, '[data-testid="mat-graph"] [data-gn-socket="Tint:out:0"]'), b = await center(page, '[data-testid="mat-graph"] [data-gn-socket="BSDF:in:0"]')
  await page.mouse.move(a.x, a.y); await page.mouse.down(); await page.mouse.move((a.x + b.x) / 2, (a.y + b.y) / 2, { steps: 5 }); await page.mouse.move(b.x, b.y, { steps: 5 }); await page.mouse.up()
  seq = await evalAfter(page, seq)
  await expect(graph).toHaveAttribute('data-gn-wires', '2')
  await expect(graph.locator('[data-gn-node="BSDF"] .gn-row', { hasText: 'Base Color' })).toContainText('이어짐')
  // 4) RGB 노드의 값(출력에 든 색)을 노드 안에서 고침
  await setNum('Tint Color 값 R', '0.95'); await setNum('Tint Color 값 G', '0.02'); await setNum('Tint Color 값 B', '0.02')
  await expect(graph.locator('[data-gn-node="Tint"] [data-gn-color]')).toHaveAttribute('data-gn-color', '0.95,0.02,0.02,1')
  const p2 = await renderColour(page, p1.key, td, b2); numbers.afterLinkRed = p2
  // 이어진 색: EEVEE·Cycles 그림이면 빨강이어야 함. Solid(GPU 없는 기계의 자동 그림)는 Blender의 Solid 보기처럼 재질의 기본 색만 보임 → 그 경우 그림 색은 단언하지 않고 적어 둠
  //   (이어진 색이 진짜 Blender 그림에 닿는지는 integrations/tests/test_blender_mat_nodes.py test_linked_colour_reaches_blenders_own_render가 EEVEE로 확인)
  numbers.linkedPictureChecked = !p2.engine.includes('WORKBENCH')
  if (!p2.engine.includes('WORKBENCH')) { expect(p2.rgb[0], '이은 뒤 그림은 빨강이 가장 셈').toBeGreaterThan(p2.rgb[1] + 15); expect(p2.rgb[0]).toBeGreaterThan(p2.rgb[2] + 15) }
  await page.screenshot({ path: test.info().outputPath('mat-3-result-red.png') })
  await view(page, '구조')
  await graph.scrollIntoViewIfNeeded(); await page.screenshot({ path: test.info().outputPath('mat-3-graph-linked.png') })

  // 5) × 끊기 → 선 1개
  await graph.getByRole('button', { name: '끊기 Tint · Color → BSDF · Base Color' }).click()
  seq = await evalAfter(page, seq)
  await expect(graph).toHaveAttribute('data-gn-wires', '1')
  // 6) 노드 더하기 → 6개 · 빼기 → 5개
  await me.getByRole('combobox', { name: '더할 재질 노드' }).selectOption('ShaderNodeInvert')
  await me.getByRole('button', { name: '재질 노드 더하기' }).click()
  seq = await evalAfter(page, seq)
  await expect(graph).toHaveAttribute('data-gn-nodes', '6'); await expect(graph.locator('[data-gn-node="뒤집기"]')).toHaveAttribute('data-gn-type', 'ShaderNodeInvert')
  await graph.locator('[data-gn-node="뒤집기"]').getByRole('button', { name: '노드 빼기 뒤집기' }).click()
  seq = await evalAfter(page, seq)
  await expect(graph).toHaveAttribute('data-gn-nodes', '5')
  // 7) 설정(Mix의 섞는 방식) · 끄기
  await graph.locator('[data-gn-node="Blend"]').getByRole('combobox', { name: 'Blend blend_type' }).selectOption('MULTIPLY')
  seq = await evalAfter(page, seq)
  await expect(graph.locator('[data-gn-node="Blend"]').getByRole('combobox', { name: 'Blend blend_type' })).toHaveValue('MULTIPLY')

  // 8) Geometry Nodes ↔ 재질 전환 · 장면 그래프의 재질 칸 '노드' 단추로 다시 재질로
  await kinds.getByRole('tab', { name: 'Geometry Nodes' }).click()
  await expect(me).toHaveCount(0); await expect(page.getByRole('region', { name: '내장 Blender Geometry Nodes 편집' })).toBeVisible()
  const sg = page.getByTestId('blend-scene-graph'); await sg.scrollIntoViewIfNeeded()
  await sg.getByRole('button', { name: 'Cube', exact: true }).click()
  await sg.getByRole('button', { name: '재질 노드 열기 CW_Mat' }).click()
  await expect(graph).toBeVisible(); await expect(me.getByRole('navigation', { name: /지금 보는 곳/ })).toContainText('Cube')

  // 9) 실행 취소 ×10(색 G·B · 잇기 · Tint R·G·B · 끊기 · 더하기 · 빼기 · 설정) → 처음 그래프·처음 값 → 그림도 다시 파랑
  const b3 = td.frames.length - 1 // 실행 취소 직전 받은 장의 끝(같은 파랑으로 돌아와도 옛 장과 구별)
  for (let i = 0; i < 10; i++) { await page.getByRole('button', { name: /^실행 취소/ }).first().click(); seq = await evalAfter(page, seq) }
  await expect(graph).toHaveAttribute('data-gn-nodes', '5'); await expect(graph).toHaveAttribute('data-gn-wires', '1')
  await expect(base).toHaveAttribute('data-gn-color', '0.1,0.2,0.8,1')
  await expect(graph.locator('[data-gn-node="Tint"] [data-gn-color]')).toHaveAttribute('data-gn-color', '0.9,0.1,0.1,1')
  await expect(graph.locator('[data-gn-node="Blend"]').getByRole('combobox', { name: 'Blend blend_type' })).toHaveValue('MIX')
  const p3 = await renderColour(page, p2.key, td, b3); numbers.afterUndo = p3
  expect(p3.key, '재질 지문이 처음과 같음').toBe(p0.key)
  expect(p3.rgb[2]).toBeGreaterThan(p3.rgb[1] + 15)
  for (let k = 0; k < 3; k++) expect(Math.abs(p3.rgb[k]! - p0.rgb[k]!)).toBeLessThan(6)
  numbers.tdFrames = td.frames.length; numbers.stepFrames = [p0.frame, p1.frame, p2.frame, p3.frame]; numbers.editBoundaries = [b1, b2, b3]; numbers.viewSwitches = switches // 단계마다 새 장(앞 단계 뒤에 온 장 · 색은 그 장에서)
  td.sock.destroy()
  expect(errors).toEqual([])
  mkdirSync(here('../.check'), { recursive: true }); writeFileSync(here('../.check/blend-mat-real-numbers.json'), JSON.stringify(numbers, null, 1))
  await stopProfile()
  await app.close()
})
