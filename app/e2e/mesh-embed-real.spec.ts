/**
 * MESH-EMBED-01 진짜 종단(사용자 PC 실측 11-25 · BLEND-ALL-01): 묶인 앱(Electron · preload · file:// · 배포본 CSP) + **진짜 Blender**(bpy 사이드카 — 앱에 든 Blender) + **가짜 Max**
 * (TCP 손님 — 인사 CWH1 role max · 구조 CWS1(rule_in → scale → mtof → freq · sink) · 값 CWV1 · 받은 CWC1 set을 모음). 따로 설치한 Blender 다리는 **꺼진 채**.
 * 길: 시작 카드 '네 프로그램 그물 · 서로 움직임' → Max freq(받기) → 법칙 → 앱 안 Blender 장면 노출 입력 Spread(그물이 실시간 값으로 몲) → 사이드카 평가 면적(잰 값)
 *     → (사람이 구조 탭 "하나로"에서 이음) → Max sink(보내기).
 * 확인: Blender 몫이 빠지지 않음('옮기지 못했어요' 없음) · Max 값을 바꾸면 Spread가 법칙대로 · sink로 간 면적 = **그 Spread로 bpy가 따로 평가한 면적**(같은 장면 · 따로 잼) ·
 *       다단 사건 한 개(Max 받기 → 앱 안 Blender → Max)가 같은 사건 id · Blender 단계는 다음 입력(잰 면적)에서 관찰 · 실행 취소 한 번이면 그물·장면 입력 잇기가 빠지고 sink로 더 안 감.
 * 등급: e2e-real-electron + real-blender(bpy) + fake-max(TCP). 진짜 Max·TD를 거친 고리는 PC 몫.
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
  const root = mkdtempSync(join(tmpdir(), 'cw-mesh-embed-'))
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
const box = (path: string, name: string, inputs: string[] = [], value?: number) => ({ path, name, type: name.includes(' ') ? 'newobj' : name, family: 'BOX', x: 0, y: 0, inputs, refs: [], pars: value === undefined ? [] : [{ name: 'value', label: 'value', value, mode: 'constant' }] })
/** 가짜 Max: 규칙 자리(rule_in → scale → mtof → freq)와 sink · freq는 시험이 바꿈(사람이 Max에서 바꾼 것처럼) · CWV1 = [소리 세기, rule_in, freq, sink] */
function fakeMax(token: string): Promise<{ sets: { path: string; par: string; value: number }[]; setFreq: (f: number) => void; stop: () => void }> {
  return new Promise((ok, fail) => {
    const sets: { path: string; par: string; value: number }[] = [], v = { rule: 0, freq: 220, sink: 0 }
    let buf = Buffer.alloc(0), tick: ReturnType<typeof setInterval> | null = null
    const sock: Socket = connect(7424, '127.0.0.1', () => {
      sock.write(frame('CWH1', { v: 1, token, role: 'max' }))
      sock.write(frame('CWS1', { v: 1, root: '/max', ops: [box('/max/rule_in', 'flonum', [], 0), box('/max/o16', 'scale 0. 1. 48. 84.', ['/max/rule_in']), box('/max/o17', 'mtof', ['/max/o16']), box('/max/freq', 'flonum', ['/max/o17'], 220), box('/max/sink', 'flonum', [], 0)] }))
      tick = setInterval(() => sock.write(frame('CWV1', { v: 1, values: [0, v.rule, v.freq, v.sink] })), 100)
      ok({ sets, setFreq: (f) => { v.freq = f }, stop: () => { if (tick) clearInterval(tick); sock.destroy() } })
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
        if (c.set.path === '/max/sink') v.sink = c.set.value
        if (c.set.path === '/max/rule_in') v.rule = c.set.value
      }
    })
  })
}
/** 같은 장면을 bpy로 따로 열어 Spread를 그 값으로 두고 Branches 평가 메시 면적(세계 좌표 · 삼각형 합)을 잼 — 앱·사이드카를 거치지 않음(값 넣기는 Blender 5 모디파이어 입력 길) */
function bpyArea(spread: number): number {
  const py = `import bpy, bmesh
bpy.ops.wm.open_mainfile(filepath=${JSON.stringify(SCENE)})
o = bpy.data.objects['Branches']; m = o.modifiers['GeometryNodes']
it = next(i for i in m.node_group.interface.items_tree if getattr(i, 'in_out', '') == 'INPUT' and i.name == 'Spread')
ins = getattr(getattr(m, 'properties', None), 'inputs', None)
if ins is not None and hasattr(ins, it.identifier): getattr(ins, it.identifier).value = ${spread}
else: m[it.identifier] = ${spread}
o.update_tag(); dg = bpy.context.evaluated_depsgraph_get(); dg.update()
e = o.evaluated_get(dg); me = e.to_mesh(); bm = bmesh.new(); bm.from_mesh(me); bm.transform(e.matrix_world); bmesh.ops.triangulate(bm, faces=bm.faces[:])
print('AREA=%.6f' % sum(f.calc_area() for f in bm.faces))`
  const out = execFileSync(BPY!, ['-c', py], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] })
  return Number(/AREA=([\d.]+)/.exec(out)![1])
}

test('MESH-EMBED-01 진짜 종단: 그물의 Blender 몫 = 앱 안 Blender — Max 값 → Spread(실시간) → bpy 평가 면적 → Max · 같은 사건 · 실행 취소 한 번', async () => {
  const app = await _electron.launch({ executablePath: join(ELECTRON_DIR!, 'electron'),
    args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required', appDir],
    env: { ...process.env, HOME: home, XDG_CONFIG_HOME: join(home, '.config'), NODE_OPTIONS: '', CW_BLENDER_SIDECAR: BPY!, CW_TEST_BLEND: SCENE } as Record<string, string> })
  let max: Awaited<ReturnType<typeof fakeMax>> | null = null
  try {
    await app.context().addInitScript(() => { try { localStorage.setItem('cw.testScenes.v1', '1') } catch { /* 저장소 없음 */ } })
    const page = await app.firstWindow()
    if (await page.evaluate(() => localStorage.getItem('cw.testScenes.v1')) !== '1') { await page.evaluate(() => localStorage.setItem('cw.testScenes.v1', '1')); await page.reload() }
    expect(await page.evaluate(() => localStorage.getItem('cw.externalBlender.v1'))).toBeNull() // 따로 설치한 Blender는 꺼진 채(사용자 결정 11-18)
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
    await expect(page.locator('[data-one-port="max:/max/sink/in/par:value"]')).toBeAttached({ timeout: 30_000 }) // Max 구조가 앱에 옴
    await page.getByRole('button', { name: '결과', exact: true }).click()

    // 시작 카드 → 네 프로그램 그물(장면이 있는 작품에서 — 장면이 같은 거래로 새 작품에 옮겨 감)
    await page.getByRole('button', { name: '명령 검색' }).click()
    await page.getByRole('combobox', { name: '명령 검색' }).fill('시작 카드 열기'); await page.keyboard.press('Enter')
    const card = page.getByRole('button', { name: '네 프로그램 그물 · 서로 움직임' })
    await expect(card).toBeEnabled({ timeout: 20_000 })
    await card.click()
    const dlg = page.getByRole('alertdialog', { name: '저장하지 않은 변경' })
    if (await dlg.isVisible({ timeout: 3000 }).catch(() => false)) await dlg.getByRole('button', { name: '저장하지 않고 계속' }).click()
    await expect(page.getByText(/네 프로그램 그물을 지었어요 — 잇기 \d+개/)).toBeVisible({ timeout: 20_000 })
    const panel = page.getByRole('complementary', { name: '네 프로그램 그물' })
    await expect(panel.getByTestId('mesh-blend-drive-row')).toHaveCount(1)
    await expect(panel).not.toContainText('옮기지 못했어요')
    console.log('[MESH-EMBED-01] 판: ' + (await panel.innerText()).replace(/\s+/g, ' '))
    await expect(panel.getByRole('list', { name: '빠진 프로그램' }).locator('[data-program="blender"]')).toHaveCount(0) // Blender는 '안 씀'이 아님
    await expect(stage).toHaveAttribute('data-blend-node', scene) // 같은 장면 노드(같은 사본)

    // 사람이 하나로 보기에서: 장면 평가 면적 → Max sink
    await page.getByRole('button', { name: '구조', exact: true }).click()
    await page.getByTestId('structure-tab-one').click()
    await expect(page.locator('[data-one-port="max:/max/sink/in/par:value"]')).toBeAttached({ timeout: 20_000 })
    const port = page.locator(`[data-one-port="app:${scene}/out/m:Branches:area"]`)
    await expect(port).toBeAttached({ timeout: 20_000 })
    await port.click(); await expect(page.getByTestId('one-msg')).toContainText('집음')
    await page.locator('[data-one-port="max:/max/sink/in/par:value"]').click()
    await expect(page.locator('[data-one-edge-item^="bind:"]').filter({ hasText: /\/max\/sink/ })).toHaveCount(1)
    await page.getByRole('button', { name: '결과', exact: true }).click().catch(() => undefined)
    await page.waitForTimeout(2500)

    // 사람이 Max에서 freq를 바꿈 → 법칙 → Spread(실시간 값) → 사이드카 평가 → 면적 → sink
    max.setFreq(700)
    type St = { program: string; write: string; state: string; seenBy?: { read: string; evidence: string }; value: number }
    const chain = () => page.evaluate(() => (globalThis as Any).__cwChain.chain.events().filter((e: Any) => e.steps.length).map((e: Any) => ({ id: e.id, origin: e.origin.kind, steps: e.steps.map((s: Any) => ({ program: s.program, write: s.write, state: s.state, seenBy: s.seenBy, value: s.value })) })) as Promise<{ id: string; origin: string; steps: St[] }[]>)
    const good = (e: { steps: St[] }) => e.steps.length >= 2 && e.steps[0]!.program === 'blender' && e.steps[0]!.state === 'seen' && e.steps[1]!.program === 'max'
    await expect.poll(async () => (await chain()).some(good), { timeout: 60_000 }).toBe(true).catch(async (err) => { console.log(JSON.stringify(await chain())); throw err })
    const ev = (await chain()).find(good)!
    console.log(`[MESH-EMBED-01] 사건 ${ev.id}(${ev.origin}): ${ev.steps.map((s) => `${s.program}:${s.state}:${s.value.toFixed(4)}${s.seenBy ? `<-${s.seenBy.evidence}` : ''}`).join(' → ')}`)
    expect(ev.origin).toBe('read')
    expect(ev.steps[0]!.write).toBe(`blend:${scene}#gn:Branches:Spread`)
    expect(ev.steps[0]!.seenBy?.read).toBe(`${scene}:m:Branches:area`)
    // Spread = 0 + 1 × (700 − 130.81) / (1046.5 − 130.81) — 법칙 그대로(시험 장면 Spread 범위 0..1)
    expect(ev.steps[0]!.value).toBeCloseTo((700 - 130.81) / (1046.5 - 130.81), 4)
    // 그 사건이 Max로 보낸 면적 = 그 Spread로 bpy가 따로 평가한 면적
    const want = bpyArea(ev.steps[0]!.value)
    console.log(`[MESH-EMBED-01] Spread ${ev.steps[0]!.value.toFixed(6)} → 앱이 보낸 면적 ${ev.steps[1]!.value} · bpy가 따로 잰 면적 ${want}`)
    expect(want).toBeGreaterThan(0)
    expect(Math.abs(ev.steps[1]!.value - want) / want, '앱이 보낸 값 = 진짜 평가 면적').toBeLessThan(1e-3)
    await page.screenshot({ path: 'test-results/mesh-embed-real.png' })

    // 실행 취소 두 번(하나로 잇기 → 그물) → sink로 더 안 감
    await page.evaluate(() => { const d = (globalThis as unknown as { document: { activeElement: { blur?: () => void } | null } }).document; d.activeElement?.blur?.() })
    await page.keyboard.press('Control+z'); await page.keyboard.press('Control+z')
    await page.waitForTimeout(800)
    const n = max.sets.filter((s) => s.path === '/max/sink').length
    max.setFreq(300)
    await page.waitForTimeout(3000)
    expect(max.sets.filter((s) => s.path === '/max/sink').length).toBe(n)
    expect(errors).toEqual([])
  } finally { max?.stop(); await app.close() }
})
