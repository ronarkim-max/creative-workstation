/**
 * (four-program.spec.ts의 가짜 다리 그대로) MESH-01(사용자 2026-11-08 16:36 "앱 입자라는 걸 없애고 … 서로서로 상호작용"): 가짜 데스크톱이 네 프로그램 구조와 값을 보내면
 * 시작 카드 "네 프로그램 그물"이 받기 → 법칙 → 보내기 잇기를 짓고(앱 그림·소리 노드 없음), 중계기가 받은 값을 법칙대로 다른 프로그램에 보낸다.
 * TD가 보낸 값이 Max로, Max가 보낸 값이 Blender로, Blender 값이 Live와 TD로 — 고리가 판에 보임. 실행 취소 한 번이면 빈 작품.
 * 등급: e2e-fake(진짜 프로그램 아님 — 진짜는 CURRENT_STATE MESH-01 실제 PC 확인).
 */
import { expect, test } from './fixtures.ts'
test.use({ outsideBlender: true }) // BLEND-ALL-01: 이 파일은 따로 설치한 Blender 다리 길을 본다(기본 꺼짐 — 사람이 켠 것과 같게)

test('I119-B 그물 대상이 바뀌면(종류가 다른 같은 이름) 미해결 · 그 대상에 보내지 않음 · 원래 대상이 돌아오면 다시 보냄', async ({ page }) => {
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
  await expect(panel.locator('[data-link="td>max"]')).toBeVisible()
  const calls = () => page.evaluate(() => (globalThis as unknown as { __calls: [string, Record<string, unknown>][] }).__calls)
  const toRule = async () => (await calls()).filter(([k, x]) => k === 'max' && x.path === '/max/rule_in').length
  await send('tv', [2.25])
  await expect.poll(toRule).toBeGreaterThan(0)
  // 같은 경로에 종류가 다른 상자(사람이 지우고 같은 이름으로 다른 것을 만듦 — 작품을 다시 열었을 때와 같은 처지)
  const maxWith = (ruleType: string) => ({ v: 1, root: '/max', ops: [
    op('/max/rule_in', 'flonum', 'BOX', { type: ruleType, pars: [par('value', '값', 0)] }),
    op('/max/o16', 'scale 0. 1. 48. 84.', 'BOX', { inputs: ['/max/rule_in'] }), op('/max/o17', 'mtof', 'BOX', { inputs: ['/max/o16'] }),
    op('/max/freq', 'flonum', 'BOX', { inputs: ['/max/o17'], pars: [par('value', '값', 220)] }),
  ] })
  await send('ms', maxWith('toggle'))
  await expect(panel.getByTestId('mesh-unresolved').first()).toContainText('미해결')
  await expect(panel.locator('[data-link="td>max"]')).toContainText('미해결')
  const before = await toRule()
  for (const v of [3.5, 4.75, 5.1]) { await send('tv', [v]); await page.waitForTimeout(250) }
  expect(await toRule()).toBe(before) // 다른 객체에 조용히 쓰지 않음
  await page.screenshot({ path: 'test-results/i119-mesh-unresolved.png' })
  // 원래 종류가 돌아오면 같은 대상 — 다시 보냄
  await send('ms', maxWith('x'))
  await send('tv', [6.4])
  await expect.poll(async () => (await calls()).some(([k, x]) => k === 'max' && x.path === '/max/rule_in' && Math.abs((x.value as number) - 0.4) < 1e-6)).toBe(true)
  await expect(panel.getByTestId('mesh-unresolved')).toHaveCount(0)
})

test('I119-B 안정 ID: 이름을 바꿔도 같은 상자로 · 모호하면 미해결·안 보냄 → 바로 다시 고르기(실행 취소 됨) · 저장→이름 바꿈→다시 열기→같은 대상', async ({ page }) => {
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
      abletonWatch: () => Promise.resolve({ status: 'applied', ranges: [{ lo: 0, hi: 1 }] }), abletonSet: rec('live'),
      startMax: () => Promise.resolve({ status: 'listening', port: 7424 }), stopMax: () => Promise.resolve({ status: 'stopped' }),
      onMaxStructure: on('ms'), onMaxValues: on('mv'), onMaxState: on('mst'), maxSet: rec('max'),
      tdWatch: () => Promise.resolve({ status: 'sent', count: 1 }), onTdValues: on('tv'), tdSet: rec('td'),
      blenderSet: rec('blender'),
      startTdPicture: () => Promise.resolve({ status: 'listening' }), stopTdPicture: () => Promise.resolve({}), onTdFrame: on('tf'), onTdStructure: on('ts'),
      startBlenderPicture: () => Promise.resolve({ status: 'listening' }), stopBlenderPicture: () => Promise.resolve({}), onBlenderFrame: on('bf'), onBlenderStructure: on('bs'),
    })
  })
  const send = (k: string, x: unknown) => page.evaluate(([k, x]) => (globalThis as unknown as { __cb: Record<string, (x: unknown) => void> }).__cb[k as string]?.(x), [k, x] as const)
  const par = (name: string, label: string, value: number) => ({ name, label, value, mode: 'constant' })
  const op = (path: string, name: string, family: string, extra: Record<string, unknown> = {}) => ({ path, name, type: 'x', family, x: 0, y: 0, inputs: [], refs: [], pars: [], ...extra })
  // 진짜 Max 다리(cw_max_patch.js)처럼: 저장된 패치면 상자마다 파일 id(p:max:<패치>#obj-N) · 저장 안 된 바뀜이면 id 없음
  const maxWith = (rulePath: string, opts: { saved?: boolean; extra?: unknown[] } = {}) => { const id = (n: number) => opts.saved === false ? {} : { uid: `p:max:mesh#obj-${n}` }
    return { v: 1, root: '/max', ops: [
      op(rulePath, 'flonum', 'BOX', { pars: [par('value', '값', 0)], ...id(3) }),
      op('/max/o16', 'scale 0. 1. 48. 84.', 'BOX', { inputs: [rulePath], ...id(4) }), op('/max/o17', 'mtof', 'BOX', { inputs: ['/max/o16'], ...id(5) }),
      op('/max/freq', 'flonum', 'BOX', { inputs: ['/max/o17'], pars: [par('value', '값', 220)], ...id(6) }), ...(opts.extra ?? []),
    ] } }
  const world = async (rulePath: string, opts: Parameters<typeof maxWith>[1] = {}) => {
    await send('ast', 'connected')
    await send('as', { v: 1, root: '/live', ops: [op('/live/r0/d0', 'Reverb', 'DEVICE', { pars: [par('p0', 'Device On', 1), par('p1', 'Predelay', 0.3), par('p2', 'Decay Time', 0.5)] })] })
    await send('mst', 'connected')
    await send('ms', maxWith(rulePath, opts))
    await send('ts', { v: 1, root: '/cw_probe/out_picture', ops: [op('/cw_probe/motion', 'motion', 'CHOP', { chans: ['motion'], pars: [par('const0value', 'Value', 1)], uid: 's:tdA:1' }), op('/cw_probe/spin', 'spin', 'CHOP', { chans: ['motion'], inputs: ['/cw_probe/motion'], uid: 's:tdA:2' })] })
    await send('bs', { v: 1, root: '/CW_Probe', ops: [op('/CW_Probe', 'CW_Probe', 'OBJ', { pars: [par('rotation_euler_z', 'Rotation (rad) Z', 0.5)] })] })
  }
  const calls = () => page.evaluate(() => (globalThis as unknown as { __calls: [string, Record<string, unknown>][] }).__calls)
  const sentTo = async (path: string) => (await calls()).filter(([k, x]) => k === 'max' && x.path === path).length
  const pump = async (from: number) => { for (let i = 0; i < 3; i++) { await send('tv', [from + i * 0.37]); await page.waitForTimeout(200) } }
  await page.goto('/')
  await world('/max/rule_in')
  await page.getByRole('button', { name: '네 프로그램 그물 · 서로 움직임' }).click()
  const panel = page.getByRole('complementary', { name: '네 프로그램 그물' })
  await send('tv', [2.25])
  await expect.poll(() => sentTo('/max/rule_in')).toBeGreaterThan(0)
  // ① Max에서 상자 이름을 rule_x로 바꾸고 저장 → 같은 id(obj-3) → 그 상자로(이름이 같은 다른 상자가 아님)
  await send('ms', maxWith('/max/rule_x', { extra: [op('/max/rule_in', 'flonum', 'BOX', { pars: [par('value', '값', 0)], uid: 'p:max:mesh#obj-12' })] }))
  const before = await sentTo('/max/rule_in')
  await send('tv', [3.1])
  await expect.poll(() => sentTo('/max/rule_x')).toBeGreaterThan(0)
  await expect(panel.getByTestId('mesh-unresolved').first()).toContainText('→ /max/rule_x')
  await pump(3.3)
  expect(await sentTo('/max/rule_in')).toBe(before) // 이름만 같은 새 상자(obj-12)에는 쓰지 않음
  // ② Max에서 그 상자를 지우고 비슷한 상자 둘을 만들어 저장(obj-3이 없음 · 원래 경로도 없음) → 미해결 · 아무 데도 안 보냄 · 후보 단추(같은 종류 상자 셋)
  const flo = (path: string, n: number) => op(path, 'flonum', 'BOX', { pars: [par('value', '값', 0)], uid: `p:max:mesh#obj-${n}` })
  await send('ms', { v: 1, root: '/max', ops: [flo('/max/rule_y', 20), flo('/max/rule_w', 21), op('/max/freq', 'flonum', 'BOX', { pars: [par('value', '값', 220)], uid: 'p:max:mesh#obj-6' })] })
  const note = panel.getByTestId('mesh-unresolved').first()
  await expect(note).toContainText('미해결')
  const n0 = (await calls()).filter(([k]) => k === 'max').length
  await pump(4.1)
  const maxCalls = (await calls()).filter(([k]) => k === 'max').slice(n0)
  expect(maxCalls.filter(([, x]) => x.path !== '/max/freq')).toEqual([]) // 다른 상자에 조용히 쓰지 않음
  const picks = note.getByTestId('mesh-repick')
  await expect(picks).toHaveText(['/max/rule_y(으)로 다시 잇기', '/max/rule_w(으)로 다시 잇기', '/max/freq(으)로 다시 잇기']) // 같은 종류·같은 값을 가진 상자 — 앱은 고르지 않음
  await page.screenshot({ path: 'test-results/i119-repick.png' })
  await note.getByRole('button', { name: '/max/rule_y(으)로 다시 잇기' }).click()
  await expect(panel.getByTestId('mesh-unresolved')).toHaveCount(0)
  await send('tv', [5.2])
  await expect.poll(() => sentTo('/max/rule_y')).toBeGreaterThan(0)
  expect(await sentTo('/max/rule_w')).toBe(0)
  // 실행 취소 한 칸 → 다시 미해결(문서가 원래대로) · 다시 실행
  await page.keyboard.press('Control+z')
  await expect(panel.getByTestId('mesh-unresolved').first()).toContainText('미해결')
  await page.keyboard.press('Control+Shift+z')
  await expect(panel.getByTestId('mesh-unresolved')).toHaveCount(0)
  // ③ 저장(자동 저장 — 다시 고른 상자의 id obj-20이 작품에 적힘) → 앱을 닫은 사이 Max에서 그 상자를 rule_z로 이름 바꾸고 저장,
  //    같은 이름 rule_y의 다른 상자(obj-30)를 새로 만듦 → 앱 다시 열기 → obj-20(rule_z)으로 · rule_y(다른 상자)에는 안 씀
  await expect.poll(() => page.evaluate(() => (localStorage.getItem('cw.autosave.v1') ?? '').includes('p:max:mesh#obj-20')), { timeout: 8000 }).toBe(true)
  await page.reload()
  await page.getByRole('alertdialog', { name: '저장하지 않은 작업 복구' }).getByRole('button', { name: '이어서 하기' }).click()
  await page.waitForTimeout(300)
  expect((await calls()).length).toBe(0) // 새 페이지
  await send('tv', [1.5]); await page.waitForTimeout(300)
  expect((await calls()).filter(([k]) => k === 'max').length).toBe(0) // 구조가 오기 전엔 대조할 수 없어 보내지 않음
  await world('/max/unused', { extra: [] })
  await send('ms', { v: 1, root: '/max', ops: [flo('/max/rule_z', 20), flo('/max/rule_y', 30), op('/max/freq', 'flonum', 'BOX', { pars: [par('value', '값', 220)], uid: 'p:max:mesh#obj-6' })] })
  await send('tv', [1.9])
  await expect.poll(() => sentTo('/max/rule_z')).toBeGreaterThan(0)
  await pump(2.2)
  expect(await sentTo('/max/rule_y')).toBe(0)
})
