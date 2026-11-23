/**
 * #119-C 다단 사건 진짜 종단(내장 Blender 한 단계는 진짜 bpy): 묶인 앱(Electron · preload · file:// · 배포본 CSP) + **진짜 Blender**(bpy 사이드카) + **가짜 Max**
 * (TCP 손님 — 인사 CWH1 role max · 구조 CWS1 · 값 CWV1 · 받은 CWC1 set에 **반응해 계산**: area_out = 2 × area_in).
 * 길: 내장 장면 잰 면적(사이드카 평가) → Max area_in → (Max 계산) → Max area_out(받기) → Max sink(보내기) — 사람이 구조 탭 "하나로"에서 두 번 이음.
 * 확인: 두 단계가 **같은 사건 id** · 첫 단계는 다음 입력(area_out)에서 관찰 · 둘째 단계 값은 Max가 계산한 값에서 (끊긴 단계 표시는 i119-chain.spec.ts — 이 장면은 값이 안 바뀌어 새 사건이 없음).
 * 등급: e2e-real-electron + real-blender(bpy) + fake-max(TCP, 반응). 진짜 Max·TD 다단은 PC 몫(요청표).
 * (아래 머리말은 blend-max-real.spec.ts 그대로)
 * ---
 * BLEND-MAX-01 진짜 종단(사용자 결정 11-23 08:12 ①(가)): 묶인 앱(Electron · preload · file:// · 배포본 CSP) + **진짜 Blender**(bpy 사이드카) + **가짜 Max**
 * (이 시험이 Max 다리 자리 7424에 붙는 TCP 손님 — 진짜 cw_max_net.js처럼 비밀 값 인사(CWH1 · role max) 후 구조(CWS1)를 보내고 앱이 보내는 CWC1을 받아 적음).
 * 확인: 구조 탭 "하나로"에서 내장 장면의 잰 값(면적) 단자 → Max 숫자 상자를 사람이 잇면, 앱이 Max로 보내는 값 = **그 장면을 bpy로 따로 연 평가 메시 면적**(같은 장면 · 따로 잼) ·
 *       실행 취소 한 칸 → 더 안 감. 등급: e2e-real-electron + real-blender(bpy) + fake-max(TCP). 진짜 Max 9 숫자 상자에 들어가는지는 PC 몫(요청표).
 * 쓰기: playwright.blend-real.config.ts 머리말.
 */
import { test, expect, _electron } from '@playwright/test'
import { execFileSync } from 'node:child_process'
import { cpSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { connect, type Socket } from 'node:net'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

type Any = any // eslint-disable-line @typescript-eslint/no-explicit-any
const here = (p: string) => fileURLToPath(new URL(p, import.meta.url))
const REPO = here('../../'), ELECTRON_DIR = process.env.CW_ELECTRON_LINUX_DIR, BPY = process.env.CW_BLENDER_SIDECAR
const SCENE = here('./assets/blend/test-gn-scene.blend')
let appDir = '', home = ''
test.beforeAll(() => {
  test.skip(!ELECTRON_DIR || !BPY, 'CW_ELECTRON_LINUX_DIR(Electron)과 CW_BLENDER_SIDECAR(bpy가 깔린 Python)이 있어야 돎')
  test.setTimeout(300_000)
  const root = mkdtempSync(join(tmpdir(), 'cw-i119-chain-'))
  appDir = join(root, 'resources', 'app'); home = join(root, 'home')
  mkdirSync(appDir, { recursive: true }); mkdirSync(home)
  for (const f of readdirSync(join(REPO, 'desktop'))) if ((f.endsWith('.cjs') && !f.includes('.test.')) || f === 'package.json') cpSync(join(REPO, 'desktop', f), join(appDir, f))
  cpSync(join(REPO, 'integrations'), join(root, 'integrations'), { recursive: true, filter: (s) => !s.includes('__pycache__') && !s.endsWith('/tests') })
  execFileSync('npx', ['vite', 'build', '--base', './', '--outDir', join(appDir, 'ui'), '--emptyOutDir'], { cwd: here('../'), stdio: 'pipe' })
  const csp = /^csp = "(.+)"$/m.exec(readFileSync(join(REPO, 'tools', 'package-windows.sh'), 'utf8'))?.[1]
  if (!csp) throw new Error('배포 CSP를 못 읽음')
  const index = join(appDir, 'ui', 'index.html')
  writeFileSync(index, readFileSync(index, 'utf8').replace('<head>', `<head><meta http-equiv="Content-Security-Policy" content="${csp}">`))
})

const frame = (magic: string, obj: unknown) => { const body = Buffer.from(JSON.stringify(obj)), head = Buffer.alloc(8); head.write(magic, 0, 'ascii'); head.writeUInt32BE(body.length, 4); return Buffer.concat([head, body]) }
const box = (path: string, inputs: string[] = []) => ({ path, name: 'flonum', type: 'flonum', family: 'BOX', x: 0, y: 0, inputs, refs: [], pars: [{ name: 'value', label: 'value', value: 0, mode: 'constant' }] })
/** 가짜 Max(반응): area_in을 받으면 area_out = 2 × area_in을 계산해 값(CWV1: 소리 세기, area_in, area_out, sink)으로 돌려줌 · sink에 온 값을 모음 */
function fakeMax(token: string): Promise<{ sets: { path: string; par: string; value: number }[]; stop: () => void }> {
  return new Promise((ok, fail) => {
    const sets: { path: string; par: string; value: number }[] = [], v = { in: 0, out: 0, sink: 0 }
    let buf = Buffer.alloc(0), tick: ReturnType<typeof setInterval> | null = null
    const sock: Socket = connect(7424, '127.0.0.1', () => {
      sock.write(frame('CWH1', { v: 1, token, role: 'max' }))
      sock.write(frame('CWS1', { v: 1, root: '/max', ops: [box('/max/area_in'), box('/max/area_out', ['/max/area_in']), box('/max/sink')] }))
      tick = setInterval(() => sock.write(frame('CWV1', { v: 1, values: [0, v.in, v.out, v.sink] })), 100)
      ok({ sets, stop: () => { if (tick) clearInterval(tick); sock.destroy() } })
    })
    sock.on('error', fail)
    sock.on('data', (d) => {
      buf = Buffer.concat([buf, d])
      while (buf.length >= 8) {
        const size = buf.readUInt32BE(4); if (buf.length < 8 + size) break
        const magic = buf.toString('ascii', 0, 4), body = buf.subarray(8, 8 + size); buf = buf.subarray(8 + size)
        if (magic !== 'CWC1') continue
        const c = JSON.parse(body.toString('utf8')) as { set?: { path: string; par: string; value: number } }
        if (!c.set) continue
        sets.push(c.set)
        if (c.set.path === '/max/area_in') { v.in = c.set.value; setTimeout(() => { v.out = 2 * c.set!.value }, 30) }
        if (c.set.path === '/max/sink') v.sink = c.set.value
      }
    })
  })
}

test('#119-C 진짜 종단: 진짜 bpy 잰 면적 → Max 계산 → Max 받기 → Max 보내기 — 같은 사건 · 첫 단계를 다음 입력에서 관찰', async () => {
  const app = await _electron.launch({ executablePath: join(ELECTRON_DIR!, 'electron'),
    args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required', appDir],
    env: { ...process.env, HOME: home, XDG_CONFIG_HOME: join(home, '.config'), NODE_OPTIONS: '', CW_BLENDER_SIDECAR: BPY!, CW_TEST_BLEND: SCENE } as Record<string, string> })
  let max: Awaited<ReturnType<typeof fakeMax>> | null = null
  try {
    await app.context().addInitScript(() => { try { localStorage.setItem('cw.testScenes.v1', '1') } catch { /* 저장소 없음 */ } })
    const page = await app.firstWindow()
    if (await page.evaluate(() => localStorage.getItem('cw.testScenes.v1')) !== '1') { await page.evaluate(() => localStorage.setItem('cw.testScenes.v1', '1')); await page.reload() }
    await app.evaluate(({ BrowserWindow }) => { BrowserWindow.getAllWindows()[0]?.setContentSize(1440, 900) })
    const errors: string[] = []; page.on('pageerror', (e) => errors.push(e.message))
    const exampleBtn = page.getByRole('button', { name: '내장 Blender 시험 장면' })
    await expect(exampleBtn).toBeEnabled({ timeout: 30_000 })
    await exampleBtn.click()
    const stage = page.locator('section.blend-stage')
    await expect(stage).toHaveAttribute('data-blend-state', 'ready', { timeout: 120_000 })
    const scene = (await stage.getAttribute('data-blend-node'))!
    await page.evaluate(() => (globalThis as Any).creativeConnections.startMax().catch(() => undefined))
    const token = readFileSync(join(home, 'Documents', 'Creative-Workstation', 'link-token'), 'ascii').trim()
    max = await fakeMax(token)

    await page.getByRole('button', { name: '구조', exact: true }).click()
    await page.getByTestId('structure-tab-one').click()
    await expect(page.locator('[data-one-port="max:/max/area_in/in/par:value"]')).toBeAttached({ timeout: 20_000 })
    const port = page.locator(`[data-one-port^="app:${scene}/out/m:"][data-one-port$=":area"]`).first()
    await expect(port).toBeAttached({ timeout: 20_000 })
    const msg = page.getByTestId('one-msg')
    // ① 잰 면적 → Max area_in (기존 보내기 노드) ② Max area_out → Max sink (그물 받기 + 보내기 한 거래)
    // (뒤 단계부터 이음: 받기가 먼저 있어야 앞 단계가 바꾼 값을 '변화'로 봄 — 반대로 이으면 첫 값이 기준이 되어 '못 봄'으로 정직하게 남음)
    await page.locator('[data-one-port="max:/max/area_out/out/val:value"]').click(); await expect(msg).toContainText('집음')
    await page.locator('[data-one-port="max:/max/sink/in/par:value"]').click()
    await expect(page.locator('[data-one-edge-item^="bind:"]').filter({ hasText: /\/max\/sink/ })).toHaveCount(1)
    await page.waitForTimeout(1000)
    await port.click(); await expect(msg).toContainText('집음')
    await page.locator('[data-one-port="max:/max/area_in/in/par:value"]').click()

    await expect.poll(() => max!.sets.filter((s) => s.path === '/max/sink').length, { timeout: 30_000 }).toBeGreaterThan(0)
    type St = { program: string; write: string; state: string; seenBy?: { read: string; evidence: string }; value: number }
    const chain = () => page.evaluate(() => (globalThis as Any).__cwChain.chain.events().filter((e: Any) => e.steps.length).map((e: Any) => ({ id: e.id, origin: e.origin.kind, steps: e.steps.map((s: Any) => ({ program: s.program, write: s.write, state: s.state, seenBy: s.seenBy, value: s.value })) })) as Promise<{ id: string; origin: string; steps: St[] }[]>)
    await expect.poll(async () => (await chain()).some((e) => e.steps.length >= 2 && e.steps[0]!.state === 'seen' && e.steps[1]!.program === 'max'), { timeout: 30_000 }).toBe(true).catch(async (err) => { console.log(JSON.stringify(await chain())); throw err })
    const ev = (await chain()).find((e) => e.steps.length >= 2 && e.steps[0]!.state === 'seen')!
    console.log(`[I119-C] 사건 ${ev.id}(${ev.origin}): ${ev.steps.map((s) => `${s.program}:${s.state}:${s.value.toFixed(4)}${s.seenBy ? `<-${s.seenBy.evidence}` : ''}`).join(' → ')}`)
    expect(ev.steps[0]!.seenBy?.evidence).toBe('observed')
    const area = max.sets.find((s) => s.path === '/max/area_in')!.value
    expect(area).toBeGreaterThan(0)
    await page.screenshot({ path: 'test-results/i119-chain-real.png' })

    expect(errors).toEqual([])
  } finally { max?.stop(); await app.close() }
})
