/**
 * SEMPORT-05(AI-EXT-01 묶음 5 · 지시 4절 "다른 매체와 연결 → 사람이 직접 고친다") 진짜 종단: 묶인 앱(Electron · preload · file:// · 배포본 CSP) + **진짜 Blender**(bpy 5.3 사이드카 — 앱에 든 Blender)
 * + **진짜 Pd**(앱 처리기의 pd-lite.wasm). 따로 설치한 Blender 다리는 **꺼진 채**(BLEND-ALL-01).
 * 길: Max 패치 fixtures/world-lfo.maxpat → maxpat2pd(SEMPORT 규칙) → 앱 Pd 트랙 패치(사람이 붙여 넣는 Pd 칸 그대로) → 재생(월드 시계 [r cw_play]) → Pd [send cw_out_spread]
 *     → 구조 '하나로'에서 사람이 이음 → 그물(MESH-EMBED-01) → 앱 안 Blender 장면 노출 GN 입력 Spread(사이드카가 실제로 적용·평가) → 잰 면적 → 사람이 Pd 칸에 [r cw_area]→[s cw_out_area]를
 *     더하고 하나로에서 면적 → [r cw_area] 이음(BLEND-OUT) → 면적이 Pd로 되돌아옴.
 * 확인: Spread = Pd가 낸 값(같은 수) · 0.5±0.4 범위 · 면적이 Pd에 되돌아온 값 = **그 Spread들 가운데 하나로 bpy가 따로 평가한 면적**(같은 장면 · 따로 잼) ·
 *       사람이 Pd 글의 [*~ 0.4]를 [*~ 0.05]로 고치면 Blender로 가는 Spread 범위가 0.45..0.55로 좁아짐 · 실행 취소로 잇기가 빠지면 더 안 감.
 * 등급: e2e-real-electron + real-blender(bpy) + real-pd(wasm). Max 원본 실행 대조는 PC 몫(요청표 AIX-2). 쓰기: playwright.blend-real.config.ts 머리말.
 */
import { test, expect, _electron } from '@playwright/test'
import { execFileSync } from 'node:child_process'
import { cpSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'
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
  const root = mkdtempSync(join(tmpdir(), 'cw-semport-blend-'))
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



const conv = () => execFileSync('python3', ['-I', join(REPO, 'integrations/pd-port/maxpat2pd.py'), join(REPO, 'integrations/pd-port/fixtures/world-lfo.maxpat'), '--fudi'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] })
/** 같은 장면을 bpy로 따로 열어 Spread 값마다 Branches 평가 메시 면적(세계 좌표·삼각형 합) — 앱·사이드카를 거치지 않음(mesh-embed-real과 같은 잼) */
function bpyAreas(spreads: (number | null)[]): number[] { // null = 파일에 저장된 Spread 그대로(작품 값)
  const py = `import bpy, bmesh
bpy.ops.wm.open_mainfile(filepath=${JSON.stringify(SCENE)})
o = bpy.data.objects['Branches']; m = o.modifiers['GeometryNodes']
it = next(i for i in m.node_group.interface.items_tree if getattr(i, 'in_out', '') == 'INPUT' and i.name == 'Spread')
ins = getattr(getattr(m, 'properties', None), 'inputs', None)
for v in ${JSON.stringify(spreads).replace(/null/g, 'None')}:
    if v is None: pass
    elif ins is not None and hasattr(ins, it.identifier): getattr(ins, it.identifier).value = v
    else: m[it.identifier] = v
    o.update_tag(); dg = bpy.context.evaluated_depsgraph_get(); dg.update()
    e = o.evaluated_get(dg); me = e.to_mesh(); bm = bmesh.new(); bm.from_mesh(me); bm.transform(e.matrix_world); bmesh.ops.triangulate(bm, faces=bm.faces[:])
    print('AREA=%.6f' % sum(f.calc_area() for f in bm.faces)); bm.free(); e.to_mesh_clear()`
  const out = execFileSync(BPY!, ['-c', py], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] })
  return [...out.matchAll(/AREA=([\d.]+)/g)].map((m) => Number(m[1]))
}

test('SEMPORT-05 진짜 종단: Max에서 옮긴 Pd 원리 → 앱 안 Blender(bpy) GN 입력 → 잰 면적이 Pd로 되돌아옴 · 사람이 Pd 글을 고치면 3D 입력이 바뀜 · 실행 취소', async () => {
  const app = await _electron.launch({ executablePath: join(ELECTRON_DIR!, 'electron'),
    args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required', appDir],
    env: { ...process.env, HOME: home, XDG_CONFIG_HOME: join(home, '.config'), NODE_OPTIONS: '', CW_BLENDER_SIDECAR: BPY!, CW_TEST_BLEND: SCENE } as Record<string, string> })
  try {
    await app.context().addInitScript(() => { try { localStorage.setItem('cw.testScenes.v1', '1') } catch { /* 저장소 없음 */ } })
    const page = await app.firstWindow()
    if (await page.evaluate(() => localStorage.getItem('cw.testScenes.v1')) !== '1') { await page.evaluate(() => localStorage.setItem('cw.testScenes.v1', '1')); await page.reload() }
    expect(await page.evaluate(() => localStorage.getItem('cw.externalBlender.v1'))).toBeNull() // 따로 설치한 Blender는 꺼진 채
    await app.evaluate(({ BrowserWindow }) => { BrowserWindow.getAllWindows()[0]?.setContentSize(1440, 900) })
    const errors: string[] = []; page.on('pageerror', (e) => errors.push(e.message))
    const exampleBtn = page.getByRole('button', { name: '내장 Blender 시험 장면' })
    await expect(exampleBtn).toBeEnabled({ timeout: 30_000 }); await exampleBtn.click()
    const stage = page.locator('section.blend-stage')
    await expect(stage).toHaveAttribute('data-blend-state', 'ready', { timeout: 120_000 })
    const scene = (await stage.getAttribute('data-blend-node'))!

    // 사람이 Max에서 옮긴 패치를 Pd 칸에 붙여 넣음(변환기 글 그대로)
    const openMusic = async () => { if (!(await page.getByRole('region', { name: '음악 편집' }).isVisible().catch(() => false))) await page.keyboard.press('Alt+4'); await expect(page.getByRole('region', { name: '음악 편집' })).toBeVisible() }
    await openMusic()
    await page.getByLabel('새 트랙 종류').selectOption({ label: 'FM 베이스' }); await page.getByRole('button', { name: '트랙 추가' }).click()
    const pdBtn = page.getByRole('button', { name: 'FM 베이스 Pure Data' }).last() // 방금 더한 트랙(시험 장면 작품에도 FM 베이스가 하나 있음)
    await expect(pdBtn).toHaveAttribute('aria-pressed', 'false'); await pdBtn.click(); await expect(pdBtn).toHaveAttribute('aria-pressed', 'true')
    const panel = page.getByRole('region', { name: 'FM 베이스 Pd 구조' }), text = panel.getByLabel('FM 베이스 Pd 패치 글')
    const openPd = async () => { await openMusic(); if (!(await panel.isVisible().catch(() => false))) await pdBtn.focus(); await expect(panel).toBeVisible() } // 트랙 머리에 초점 = 그 트랙의 칸(누르면 Pd가 꺼지므로 누르지 않음)
    const PATCH = conv()
    expect(PATCH).toMatch(/send cw_out_spread;/)
    await text.fill(PATCH); await panel.getByRole('button', { name: '패치 고치기(실행 취소 한 칸)' }).click()
    await expect(panel).toContainText('상자 9개')

    // 시험 장면 작품에는 킥 박 → 같은 Spread 잇기(음악 잇기)가 이미 있음 — 두 갈래가 한 입력을 몰면 나중 값이 이김(MESH-EMBED 기록).
    // 사람이 그 잇기를 지움(구조 › 내장 Blender › 잇기 판) — 이 시험이 보려는 Pd 원리만 Spread를 몰게
    const one = async () => { await page.getByRole('button', { name: '구조', exact: true }).click(); await page.getByTestId('structure-tab-one').click() }
    await one()
    await page.locator('[data-one-port$=":7/out/@send"]').click()
    await page.locator(`[data-one-port="app:${scene}/in/gn:Branches:Spread"]`).click()
    await expect(page.getByTestId('one-msg')).toContainText('내장 Blender 장면')
    // AIX-3: 잇기 판의 킥 → Spread 줄이 "그래프 선도 이 입력을 몰아요"를 알림 → 사람이 그 잇기를 지움(알림도 사라짐)
    await page.getByRole('button', { name: '구조', exact: true }).click(); await page.getByRole('button', { name: '내장 Blender · Geometry Nodes' }).click()
    await expect(page.locator('[data-blend-twice]')).toHaveCount(1)
    await expect(page.locator('[data-blend-twice]')).toContainText('나중 값이 이김')
    await page.getByRole('button', { name: '잇기 지우기: Spread' }).click()
    await expect(page.getByRole('button', { name: '잇기 지우기: Spread' })).toHaveCount(0)
    await expect(page.locator('[data-blend-twice]')).toHaveCount(0)

    type Ev = { steps: { program: string; write: string; state: string; value: number; sentAt: number }[] }
    // 적용 확인(applied) · 그 뒤 다음 단계가 본 것(seen)
    const spreads = async () => (await page.evaluate(() => (globalThis as Any).__cwChain.chain.events() as Ev[])).flatMap((e) => e.steps).filter((s) => s.program === 'blender' && s.write === `blend:${scene}#gn:Branches:Spread` && (s.state === 'applied' || s.state === 'seen')).map((s) => s.value)
    /** 이 시각(앱 단조 시계) 뒤에 그물이 Spread로 보낸 값 — 적용 확인·본 것·더 새 값에 덮인 것 모두(보낸 수 그대로) + 적용 확인 수 */
    const after = async (t: number) => { const st = (await page.evaluate(() => (globalThis as Any).__cwChain.chain.events() as Ev[])).flatMap((e) => e.steps).filter((x) => x.program === 'blender' && x.write === `blend:${scene}#gn:Branches:Spread` && x.sentAt > t); return { values: st.map((x) => x.value), confirmed: st.filter((x) => x.state === 'applied' || x.state === 'seen').length } }
    const outs = () => page.evaluate(() => ((globalThis as Any).__cwMusic.transport.report?.trackOut ?? null) as Record<string, Record<string, number>> | null)
    await openMusic()
    // Pd가 처리기 보고로 낸 값을 모두 모음(보고가 올 때마다 — 그물은 그중 그 바퀴의 값을 보냄)
    await page.evaluate(() => { const g = globalThis as Any; g.__pdSeen = []; const t = g.__cwMusic.transport; t.subscribe(() => { const o = t.report?.trackOut; const v = o && (Object.values(o)[0] as Any)?.cw_out_spread; if (typeof v === 'number' && g.__pdSeen.at(-1) !== v) g.__pdSeen.push(v) }) }) // 처리기 보고마다(창이 가려져도 — 타이머는 느려질 수 있음)
    await page.getByRole('button', { name: '재생' }).first().click()
    await expect.poll(async () => new Set(await spreads()).size, { timeout: 60_000 }).toBeGreaterThanOrEqual(20)
    const s1 = await spreads(), seen = await page.evaluate(() => (globalThis as Any).__pdSeen as number[])
    const fromPd = s1.filter((v) => seen.some((x) => Math.abs(x - v) <= 1.5e-6)) // 사건 장부는 값을 1e-6 자리로 적음
    console.log('[SEMPORT-05] 안 맞은 값', JSON.stringify(s1.filter((v) => !fromPd.includes(v))), JSON.stringify(seen.slice(0, 3)))
    console.log(`[SEMPORT-05] Spread(applied) ${s1.length}개 범위 ${Math.min(...s1).toFixed(3)}..${Math.max(...s1).toFixed(3)} · Pd가 낸 값 ${seen.length}개 · Spread 중 Pd 값과 같은 수 ${fromPd.length}/${s1.length}`)
    // [snapshot~]는 첫 DSP 블록 전 bang에 0(처음 상태)을 냄 — Pd가 실제로 낸 수라 그대로 Blender로 감(지어낸 값 아님). 범위는 그 뒤 값으로
    for (const v of s1.filter((x, i) => !(x === 0 && i < 2))) { expect(v).toBeGreaterThanOrEqual(0.1 - 1e-3); expect(v).toBeLessThanOrEqual(0.9 + 1e-3) }
    expect(fromPd.length).toBe(s1.length) // 그물이 보낸 Spread는 모두 Pd가 낸 수 그대로(범위 0..1 → 0..1 · 지어낸 값 없음)

    // 사람이 Pd 칸에서 고침: 3D 잰 면적을 Pd로 되받는 상자 둘 더함
    await openPd()
    await text.fill(PATCH.trimEnd() + '\nobj 340 20 r cw_area;\nobj 340 60 s cw_out_area;\nconnect 9 0 10 0;\n')
    await panel.getByRole('button', { name: '패치 고치기(실행 취소 한 칸)' }).click()
    await expect(panel).toContainText('상자 11개')
    await one()
    await page.locator(`[data-one-port="app:${scene}/out/m:Branches:area"]`).click()
    await page.locator('[data-one-port$=":9/in/@name"]').click()
    await expect(page.getByTestId('one-msg')).toContainText('cw_area')
    await openMusic()
    // 3D 잰 면적(사이드카가 실제로 평가한 값) → 잇기 범위 0..1(잇기 판 기본 — 넘으면 1) → Pd [r cw_area] → [s cw_out_area]
    const areas: number[] = [], pairs: { measured: number; value: number }[] = []
    const ours = async () => (await page.evaluate(() => Object.entries(((globalThis as Any).__cwBlendLink.view?.outputs ?? {}) as Record<string, { measured: number; value: number }>))).filter(([id]) => id.startsWith('blink-og-')).map(([, v]) => v)
    await expect.poll(async () => {
      const o = await outs(); const v = o && Object.values(o)[0]!.cw_out_area; if (typeof v === 'number' && !areas.includes(v)) areas.push(v)
      for (const x of await ours()) if (!pairs.some((q) => q.measured === x.measured)) pairs.push(x)
      return Math.min(areas.length, pairs.length) }, { timeout: 60_000 }).toBeGreaterThanOrEqual(5)
    // 그물이 보낸 Spread(사건 장부)는 바퀴마다 한 번만 적힘 — 사이드카가 평가한 값은 Pd가 낸 값 가운데 하나이므로 Pd가 낸 값 전부로 bpy 표를 만듦
    const s2 = [...new Set(await page.evaluate(() => (globalThis as Any).__pdSeen as number[]))]
    const table = bpyAreas([null, ...s2]) // 첫 칸 = 작품 값(그물이 몰기 전·사이 평가)
    const matched = pairs.filter((q) => table.some((b) => Math.abs(q.measured - b) / b < 1e-5))
    console.log(`[SEMPORT-05] 3D 잰 면적(앱이 받은 값) ${pairs.slice(0, 8).map((q) => q.measured.toFixed(4)).join(' ')} · bpy가 같은 Spread들로 따로 잰 면적 ${Math.min(...table).toFixed(4)}..${Math.max(...table).toFixed(4)} · 일치 ${matched.length}/${pairs.length}`)
    expect(matched.length).toBeGreaterThanOrEqual(Math.ceil(pairs.length * 0.8)) // (표 = 같은 장면·같은 Spread를 bpy가 따로 잰 값)
    for (const q of pairs) expect(q.value).toBeCloseTo(Math.min(1, q.measured), 9) // 잇기 범위 맵(0..1에서 잘림)
    // Pd가 되돌려 낸 값(32비트) = bpy 면적 곡선(0..1로 자름) 위의 값. 보고 구독은 모든 Pd 값을 잡지 못해(보고마다 알리지 않음) 위 표 대신
    // Spread 0.1..0.9를 1e-4 격자로 bpy가 따로 잰 곡선에서 찾음 — 오차 = 이웃 격자 두 칸 사이(곡선 위에 있는가)
    const grid = Array.from({ length: 8001 }, (_, i) => 0.1 + i * 1e-4), curve = bpyAreas(grid).map((b) => Math.min(1, b))
    const onCurve = (a: number) => curve.some((v, i) => i > 0 && Math.min(v, curve[i - 1]!) - 1e-6 <= a && a <= Math.max(v, curve[i - 1]!) + 1e-6)
    const pdMatched = areas.filter((a) => a === 1 ? curve.includes(1) : onCurve(a))
    console.log(`[SEMPORT-05] Pd가 되돌려 낸 값 ${areas.map((a) => a.toFixed(4)).join(' ')} · bpy 면적 곡선(0..1로 자름) 위 ${pdMatched.length}/${areas.length}`)
    expect(pdMatched.length).toBe(areas.length)

    // 사람이 옮긴 원리의 깊이를 고침: [*~ 0.4] → [*~ 0.05] → Blender Spread가 0.45..0.55로
    await openPd()
    const cur = (await text.inputValue())
    await text.fill(cur.replace('*~ 0.4;', '*~ 0.05;')); await panel.getByRole('button', { name: '패치 고치기(실행 취소 한 칸)' }).click()
    const t0 = await page.evaluate(() => performance.now())
    await expect.poll(async () => { const a = await after(t0 + 1500); return Math.min(a.values.length, a.confirmed * 3) }, { timeout: 60_000 }).toBeGreaterThanOrEqual(30) // 고친 패치가 다시 지어지는 틈(1.5초)은 뺌
    const s3 = (await after(t0 + 1500)).values
    console.log(`[SEMPORT-05] 고친 뒤 Spread ${s3.length}개 범위 ${Math.min(...s3).toFixed(3)}..${Math.max(...s3).toFixed(3)}`)
    for (const v of s3) { expect(v).toBeGreaterThanOrEqual(0.45 - 2e-3); expect(v).toBeLessThanOrEqual(0.55 + 2e-3) }
    await page.screenshot({ path: 'test-results/semport-blend-real.png' })

    // 실행 취소: 깊이 고침 → 면적 잇기 → 되받기 상자 → 킥 잇기 지우기 → Spread 잇기(5칸) — 그 뒤 Pd 원리가 Blender로 더 안 감
    await page.getByRole('button', { name: '정지' }).first().click().catch(() => undefined)
    await page.evaluate(() => { const d = (globalThis as unknown as { document: { activeElement: { blur?: () => void } | null } }).document; d.activeElement?.blur?.() })
    for (let i = 0; i < 5; i++) { await page.keyboard.press('Control+z'); await page.waitForTimeout(200) }
    await page.getByRole('button', { name: '재생' }).first().click()
    await page.waitForTimeout(1500)
    const t1 = await page.evaluate(() => performance.now())
    await page.waitForTimeout(3000)
    expect((await after(t1)).values).toEqual([]) // 잇기가 빠져 Pd 원리가 Blender로 더 안 감
    expect(errors).toEqual([])
  } finally { await app.close() }
})
