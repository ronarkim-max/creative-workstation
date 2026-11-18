/**
 * MESH-01(사용자 2026-11-08 16:36 "앱 입자라는 걸 없애고 … 서로서로 상호작용"): 가짜 데스크톱이 네 프로그램 구조와 값을 보내면
 * 시작 카드 "네 프로그램 그물"이 받기 → 법칙 → 보내기 잇기를 짓고(앱 그림·소리 노드 없음), 중계기가 받은 값을 법칙대로 다른 프로그램에 보낸다.
 * TD가 보낸 값이 Max로, Max가 보낸 값이 Blender로, Blender 값이 Live와 TD로 — 고리가 판에 보임. 실행 취소 한 번이면 빈 작품.
 * 등급: e2e-fake(진짜 프로그램 아님 — 진짜는 CURRENT_STATE MESH-01 실제 PC 확인).
 */
import { expect, test } from './fixtures.ts'
test.use({ outsideBlender: true }) // BLEND-ALL-01: 이 파일은 따로 설치한 Blender 다리 길을 본다(기본 꺼짐 — 사람이 켠 것과 같게)

test('네 프로그램 그물: 서로 움직이는 잇기 · 받은 값이 법칙대로 다른 프로그램으로 · 고리 표시 · 실행 취소 한 번', async ({ page }) => {
  await page.addInitScript(() => {
    const w = globalThis as unknown as { __cb: Record<string, (x: unknown) => void>; __calls: unknown[]; creativeConnections: unknown }
    w.__cb = {}; w.__calls = []
    const no = () => Promise.reject(new Error('not in this test'))
    const on = (k: string) => (cb: (x: unknown) => void) => { w.__cb[k] = cb; return () => undefined }
    const rec = (k: string) => (x: unknown) => { w.__calls.push([k, x]); return Promise.resolve({ status: 'sent' }) }
    w.creativeConnections = Object.freeze({
      askLocalAI: no, sendOsc: no, blenderRequest: no,
      startAbleton: () => Promise.resolve({ status: 'listening', port: 7423 }), stopAbleton: () => Promise.resolve({ status: 'stopped' }),
      onAbletonStructure: on('as'), onAbletonValues: on('av'), onAbletonState: on('ast'), onAbletonWatch: on('aw'),
      abletonWatch: (x: unknown) => { w.__calls.push(['watch', x]); return Promise.resolve({ status: 'applied', ranges: [{ lo: 0, hi: 1 }] }) },
      abletonSet: rec('live'),
      startMax: () => Promise.resolve({ status: 'listening', port: 7424 }), stopMax: () => Promise.resolve({ status: 'stopped' }),
      onMaxStructure: on('ms'), onMaxValues: on('mv'), onMaxState: on('mst'), maxSet: rec('max'),
      tdWatch: (x: unknown) => { w.__calls.push(['tdwatch', x]); return Promise.resolve({ status: 'sent', count: 1 }) }, onTdValues: on('tv'), tdSet: rec('td'),
      blenderSet: rec('blender'),
      startTdPicture: () => Promise.resolve({ status: 'listening' }), stopTdPicture: () => Promise.resolve({}), onTdFrame: on('tf'), onTdStructure: on('ts'),
      startBlenderPicture: () => Promise.resolve({ status: 'listening' }), stopBlenderPicture: () => Promise.resolve({}), onBlenderFrame: on('bf'), onBlenderStructure: on('bs'),
    })
  })
  await page.goto('/')
  const send = (k: string, x: unknown) => page.evaluate(([k, x]) => (globalThis as unknown as { __cb: Record<string, (x: unknown) => void> }).__cb[k as string]!(x), [k, x] as const)
  const par = (name: string, label: string, value: number) => ({ name, label, value, mode: 'constant' })
  const op = (path: string, name: string, family: string, extra: Record<string, unknown> = {}) => ({ path, name, type: 'x', family, x: 0, y: 0, inputs: [], refs: [], pars: [], ...extra })
  await send('ast', 'connected')
  await send('as', { v: 1, root: '/live', ops: [op('/live/r0/d0', 'Reverb', 'DEVICE', { pars: [par('p0', 'Device On', 1), par('p1', 'Predelay', 0.3), par('p2', 'Decay Time', 0.5)] })] })
  await send('mst', 'connected')
  await send('ms', { v: 1, root: '/max', ops: [
    op('/max/rule_in', 'flonum', 'BOX', { pars: [par('value', '값', 0)] }),
    op('/max/o16', 'scale 0. 1. 48. 84.', 'BOX', { inputs: ['/max/rule_in'] }), op('/max/o17', 'mtof', 'BOX', { inputs: ['/max/o16'] }),
    op('/max/freq', 'flonum', 'BOX', { inputs: ['/max/o17'], pars: [par('value', '값', 220)] }),
  ] })
  await send('ts', { v: 1, root: '/cw_probe/out_picture', ops: [op('/cw_probe/motion', 'motion', 'CHOP', { chans: ['motion'], pars: [par('const0value', 'Value', 1)] }), op('/cw_probe/spin', 'spin', 'CHOP', { chans: ['motion'], inputs: ['/cw_probe/motion'] })] })
  await send('bs', { v: 1, root: '/CW_Probe', ops: [op('/CW_Probe', 'CW_Probe', 'OBJ', { pars: [par('rotation_euler_z', 'Rotation (rad) Z', 0.5)] })] })
  await page.getByRole('button', { name: '네 프로그램 그물 · 서로 움직임' }).click()
  const panel = page.getByRole('complementary', { name: '네 프로그램 그물' })
  for (const l of ['live>td', 'td>max', 'max>blender', 'blender>td']) await expect(panel.locator(`[data-link="${l}"]`)).toBeVisible()
  await expect(panel.getByTestId('mesh-loops')).toContainText(/(TouchDesigner → Max → Blender|Max → Blender → TouchDesigner|Blender → TouchDesigner → Max)/)
  const calls = () => page.evaluate(() => (globalThis as unknown as { __calls: [string, Record<string, unknown>][] }).__calls)
  await expect.poll(async () => JSON.stringify((await calls()).filter(([k]) => k === 'tdwatch').at(-1)?.[1])).toContain('/cw_probe/spin')
  // TD가 쌓인 돌기 2.25를 보내면 → 법칙(x % 1) → Max rule_in 0.25
  await send('tv', [2.25])
  await expect.poll(async () => (await calls()).some(([k, x]) => k === 'max' && x.path === '/max/rule_in' && x.value === 0.25)).toBe(true)
  // Max 값(구조의 freq 220)과 Blender 값(0.5)은 이미 있음 → Blender·Live·TD로도 보냄(서로)
  await expect.poll(async () => new Set((await calls()).map(([k]) => k)).has('blender'), { timeout: 10_000 }).toBe(true)
  const kinds = new Set((await calls()).map(([k]) => k))
  for (const k of ['max', 'blender']) expect(kinds.has(k)).toBe(true)
  expect(kinds.has('live')).toBe(false) // LIVE-HANG: Live로는 보내지 않음(받기만)
  // 지어내지 않음: TD 돌기 빠르기는 Live 값과 Blender 값을 함께 받아야 하는데 Live 값이 아직 안 왔으니 TD로는 보내지 않음
  expect(kinds.has('td')).toBe(false)
  await page.screenshot({ path: 'test-results/four-program-mesh.png' })
  await page.getByRole('button', { name: '구조', exact: true }).click()
  const outline = page.getByRole('complementary', { name: '작품 구성' })
  await expect(outline).toContainText('Max에서 받기')
  await expect(outline).not.toContainText('입자')
  await page.getByRole('button', { name: '실행 취소' }).click()
  await expect(outline).not.toContainText('Max에서 받기')
})
