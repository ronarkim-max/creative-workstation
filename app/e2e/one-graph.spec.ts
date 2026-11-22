/**
 * ONE-GRAPH-UI(사용자 2026-11-22 19:46 "구조 … 하나로 합칠 수 없나? … 노드끼리 연결을 바꾸면서"): 구조 탭 "하나로".
 * 가짜 데스크톱이 TD·Max·Blender·Live 구조를 보내고 "네 프로그램 그물"을 지은 뒤 하나로 보기에서:
 * 프로그램 틀 넷 이상 · 프로그램 사이 선 · 끌어 잇기(종류가 다르면 이유) · 선 끝 옮기기 · 키보드로 잇기 · 고르고 Delete 끊기 · 실행 취소로 처음 그대로.
 * 등급: e2e-fake(진짜 프로그램 아님). 연결 확인은 작품 문서에서 만든 선 목록(data-one-edge-item = 작품 연결 id).
 */
import { expect, test, type Page } from './fixtures.ts'
test.use({ outsideBlender: true })

async function setup(page: Page) {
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
  await page.getByRole('button', { name: '구조', exact: true }).click()
  await page.getByTestId('structure-tab-one').click()
}

const items = (page: Page) => page.locator('[data-one-edge-item]').evaluateAll((els) => els.map((e) => e.querySelector('button')?.textContent ?? '').sort())
async function drag(page: Page, from: ReturnType<Page['locator']>, to: ReturnType<Page['locator']>) {
  const a = (await from.boundingBox())!, b = (await to.boundingBox())!
  await page.mouse.move(a.x + a.width / 2, a.y + a.height / 2); await page.mouse.down()
  await page.mouse.move((a.x + b.x) / 2, (a.y + b.y) / 2, { steps: 6 })
  await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2, { steps: 6 })
}

test('하나로: 모든 프로그램 한 캔버스 · 프로그램 사이 선 · 끌어 잇기·옮기기 · 키보드 잇기 · Delete 끊기 · 실행 취소로 처음 그대로', async ({ page }) => {
  await setup(page)
  const view = page.getByRole('region', { name: '하나로 · 모든 프로그램 구조' })
  await expect(view).toBeVisible()
  // 프로그램 틀: 우리 앱 · TD · Max · Blender · Live(+ Pd는 연결 안 됨)
  for (const p of ['app', 'td', 'max', 'blender', 'live']) await expect(view.locator(`[data-one-frame="${p}"]`)).toBeVisible()
  await expect(view.locator('[data-one-frame="pd"]')).toContainText('연결 안 됨')
  for (const p of ['app', 'td', 'max', 'blender']) expect(await view.locator(`.one-node[data-program="${p}"]`).count()).toBeGreaterThan(0)
  // 프로그램 사이 선이 그려짐(강조) + 프로그램 안 선(읽기만, 이유)
  expect(await view.locator('g[data-one-edge][data-cross="true"]').count()).toBeGreaterThan(3)
  await expect(view.locator('g[data-one-edge^="max:w:"] title').first()).toContainText('못 바꿈')
  const before = await items(page)
  await page.screenshot({ path: 'test-results/one-graph-view.png' })

  // 1) 끌어 잇기: 종류가 다른 입력(결과 · 소리)에 놓으면 이유만 · 안 이어짐
  const tdIn = view.locator('.one-node[data-one-node^="node-mesh-td-in-"] .one-out .react-flow__handle').first()
  await drag(page, tdIn, view.locator('.one-node[data-one-node="node-result"] .one-in .react-flow__handle').first())
  await expect(view.locator('.one-status')).toContainText('못 이어요')
  await page.mouse.up()
  await expect(page.getByTestId('one-msg')).toContainText('종류가 달라요')
  expect(await items(page)).toEqual(before)
  // 맞는 입력(Max로 보내기)에 놓으면 이어짐 — 작품 연결이 생김(한 입력이라 옛 선은 바꿔 끼움)
  await drag(page, tdIn, view.locator('.one-node[data-one-node^="node-mesh-max-out-"] .one-in .react-flow__handle').first())
  await expect(view.locator('.one-status')).toContainText('놓으면 이어져요')
  await page.mouse.up()
  const link = view.locator('[data-one-edge-item^="edge-one-"]')
  await expect(link).toHaveCount(1)
  await expect(link).toContainText(/TouchDesigner에서 받기.*→.*Max로 보내기/)
  const linkId = (await link.getAttribute('data-one-edge-item'))!

  // 2) 선 끝 옮기기: 그 선의 입력 끝을 Blender로 보내기로
  const updater = view.locator(`.react-flow__edge[data-id="${linkId}"] .react-flow__edgeupdater-target`)
  await drag(page, updater, view.locator('.one-node[data-one-node^="node-mesh-blender-out-"] .one-in .react-flow__handle').first())
  await page.mouse.up()
  await expect(link).toHaveCount(1)
  await expect(link).toContainText(/TouchDesigner에서 받기.*→.*Blender로 보내기/)
  await expect(page.locator(`[data-one-edge-item="${linkId}"]`)).toHaveCount(0) // 옮긴 선은 새 연결(옛 것은 끊김) — 한 거래

  // 3) 키보드로 잇기(CW-906): 단자 단추 Enter → 다른 단자 Enter
  const maxInId = (await view.locator('.one-node[data-one-node^="node-mesh-max-in-"]').getAttribute('data-one-node'))!
  const lawId = (await view.locator('.one-node[data-one-node^="node-mesh-law-live-td-"]').getAttribute('data-one-node'))!
  await view.locator(`[data-one-port="${maxInId}/out/value"]`).focus(); await page.keyboard.press('Enter')
  await expect(page.getByTestId('one-msg')).toContainText('집음')
  await view.locator(`[data-one-port="${lawId}/in/in"]`).focus(); await page.keyboard.press('Enter')
  await expect(view.locator('[data-one-edge-item^="edge-one-"]')).toHaveCount(2)
  await expect(page.locator('[data-one-edge-item^="edge-one-"]').filter({ hasText: /Max에서 받기.*→.*Ableton Live → TouchDesigner 법칙/ })).toHaveCount(1)
  await page.screenshot({ path: 'test-results/one-graph-edited.png' })
  for (let i = 0; i < 4; i++) await view.getByRole('button', { name: 'Zoom In' }).click()
  await page.screenshot({ path: 'test-results/one-graph-zoom.png' })

  // 4) 선 목록에서 고르고 Delete = 끊기
  await view.locator('.one-edges summary').click()
  const kb = view.locator('[data-one-edge-item^="edge-one-"]').filter({ hasText: /Max에서 받기/ })
  await kb.locator('button').first().click()
  await page.keyboard.press('Delete')
  await expect(view.locator('[data-one-edge-item^="edge-one-"]')).toHaveCount(1)
  // 못 바꾸는 선은 이유를 보여 주고 끊기 단추가 없음
  await expect(view.locator('[data-one-edge-item^="max:w:"]').first()).toContainText('읽기만')
  await expect(view.locator('[data-one-edge-item^="max:w:"]').first().getByRole('button', { name: /^끊기/ })).toHaveCount(0)

  // 5) 실행 취소 네 번(끊기 · 키보드 잇기 · 옮기기 · 잇기) = 처음 그대로
  for (let i = 0; i < 4; i++) await page.getByRole('button', { name: '실행 취소' }).click()
  await expect.poll(() => items(page)).toEqual(before)
  // 따로 보기 탭도 그대로 남아 있음
  await page.getByRole('button', { name: '우리 구조' }).click()
  await expect(page.getByTestId('structure-canvas')).toBeVisible()
  await page.screenshot({ path: 'test-results/one-graph-ours.png' })
})
