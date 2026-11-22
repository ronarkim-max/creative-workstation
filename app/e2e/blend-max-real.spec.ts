/**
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
  const root = mkdtempSync(join(tmpdir(), 'cw-blend-max-'))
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
/** 가짜 Max: 인사 → 구조 → 값(살아 있음) · 받은 CWC1 set을 모음 */
function fakeMax(token: string): Promise<{ sock: Socket; sets: { path: string; par: string; value: number }[]; stop: () => void }> {
  return new Promise((ok, fail) => {
    const sets: { path: string; par: string; value: number }[] = []
    let buf = Buffer.alloc(0), tick: ReturnType<typeof setInterval> | null = null
    const sock = connect(7424, '127.0.0.1', () => {
      sock.write(frame('CWH1', { v: 1, token, role: 'max' }))
      sock.write(frame('CWS1', { v: 1, root: '/max', ops: [{ path: '/max/area_in', name: 'flonum', type: 'flonum', family: 'BOX', x: 0, y: 0, inputs: [], refs: [], pars: [{ name: 'value', label: 'value', value: 0, mode: 'constant' }] }] }))
      tick = setInterval(() => sock.write(frame('CWV1', { v: 1, values: [0, 0] })), 200)
      ok({ sock, sets, stop: () => { if (tick) clearInterval(tick); sock.destroy() } })
    })
    sock.on('error', fail)
    sock.on('data', (d) => {
      buf = Buffer.concat([buf, d])
      while (buf.length >= 8) {
        const size = buf.readUInt32BE(4); if (buf.length < 8 + size) break
        const magic = buf.toString('ascii', 0, 4), body = buf.subarray(8, 8 + size); buf = buf.subarray(8 + size)
        if (magic === 'CWC1') { const c = JSON.parse(body.toString('utf8')) as { set?: { path: string; par: string; value: number } }; if (c.set) sets.push(c.set) }
      }
    })
  })
}
/** 같은 장면을 bpy로 따로 열어 그 물체의 평가 메시 면적(세계 좌표 · 삼각형 합)을 잼 — 앱·사이드카를 거치지 않음 */
function bpyArea(object: string): number {
  const py = `import bpy, bmesh, sys
bpy.ops.wm.open_mainfile(filepath=${JSON.stringify(SCENE)})
dg = bpy.context.evaluated_depsgraph_get()
o = bpy.data.objects[${JSON.stringify(object)}].evaluated_get(dg)
me = o.to_mesh(); bm = bmesh.new(); bm.from_mesh(me); bm.transform(o.matrix_world); bmesh.ops.triangulate(bm, faces=bm.faces[:])
print('AREA=%.6f' % sum(f.calc_area() for f in bm.faces))`
  const out = execFileSync(BPY!, ['-c', py], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] })
  return Number(/AREA=([\d.]+)/.exec(out)![1])
}

test('BLEND-MAX-01 진짜 종단: 하나로 보기에서 잰 면적 → Max 상자 · 보낸 값 = bpy가 따로 잰 평가 면적 · 실행 취소로 멈춤', async () => {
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

    // Max 다리 자리(앱이 이미 열었으면 그대로) → 가짜 Max가 인사·구조
    await page.evaluate(() => (globalThis as Any).creativeConnections.startMax().catch(() => undefined))
    const token = readFileSync(join(home, 'Documents', 'Creative-Workstation', 'link-token'), 'ascii').trim()
    max = await fakeMax(token)

    // 사람이 하나로 보기에서 잇기(단자 누르기): 잰 면적 단자 → Max 상자 단자
    await page.getByRole('button', { name: '구조', exact: true }).click()
    await page.getByTestId('structure-tab-one').click()
    await expect(page.locator('[data-one-port="max:/max/area_in/in/par:value"]')).toBeAttached({ timeout: 20_000 }) // 가짜 Max가 보낸 구조가 옴
    const port = page.locator(`[data-one-port^="app:${scene}/out/m:"][data-one-port$=":area"]`).first()
    await expect(port).toBeAttached({ timeout: 20_000 })
    const portId = (await port.getAttribute('data-one-port'))!, object = portId.slice(`app:${scene}/out/m:`.length, -':area'.length)
    await port.click() // 단자 누르기 = 집기(키보드 Enter와 같은 길)
    await expect(page.getByTestId('one-msg')).toContainText('집음')
    await page.locator('[data-one-port="max:/max/area_in/in/par:value"]').click()
    await expect(page.locator('[data-one-edge-item^="bind:"]').filter({ hasText: /\/max\/area_in/ })).toHaveCount(1)

    await expect.poll(() => max!.sets.filter((s) => s.path === '/max/area_in').length, { timeout: 20_000 }).toBeGreaterThan(0)
    const got = max.sets.filter((s) => s.path === '/max/area_in').at(-1)!
    const want = bpyArea(object)
    console.log(`[BLEND-MAX-01] ${object} 면적: Max로 간 값 ${got.value} · bpy가 따로 잰 값 ${want}`)
    expect(got.par).toBe('value')
    expect(want).toBeGreaterThan(0)
    expect(Math.abs(got.value - want) / want, '앱이 보낸 값 = 진짜 평가 면적').toBeLessThan(1e-3)

    // 실행 취소 한 칸 → 보내기 노드가 빠지고 더 안 감
    await page.evaluate(() => { const d = (globalThis as unknown as { document: { activeElement: { blur?: () => void } | null } }).document; d.activeElement?.blur?.() })
    await page.keyboard.press('Control+z')
    await expect(page.locator('[data-one-edge-item^="bind:"]').filter({ hasText: /\/max\/area_in/ })).toHaveCount(0)
    await page.waitForTimeout(500)
    const n = max.sets.length
    await page.waitForTimeout(2500)
    expect(max.sets.length).toBe(n)
    expect(errors).toEqual([])
  } finally { max?.stop(); await app.close() }
})
