import { test, expect } from './fixtures.ts'
test.use({ outsideBlender: true }) // BLEND-ALL-01: 이 파일은 따로 설치한 Blender 다리 길을 본다(기본 꺼짐 — 사람이 켠 것과 같게)

// 움직임·빛 조각 꽂기(TEAR-SEPARATE-01) — loop-external-fragments.spec.ts가 파일 크기 상한을 넘지 않게 따로 둠(시험 내용 그대로)

test('TEAR-SEPARATE-01 움직임 따로·빛 따로: 움직임만·빛만 담긴 Blender 조각을 고른 물체에 꽂고(무엇을 다시 만드는지 말함) 실행 취소로 뺀다', async ({ page }) => {
  const keys = [[1, 0], [13, 2], [25, 4]]
  const ext = (id: string, name: string, op: Record<string, unknown>) => ({ id, kind: 'external', source: 'blender', name, nameEdited: false, folder: '', tags: ['Blender'], createdAt: 1, rootPath: op.path, ops: [{ x: 0, y: 0, inputs: [], refs: [], ...op }], sockets: [] })
  const motion = ext('ext-mo', 'Cube motion (ACTION)', { path: '/Cube/cw_motion', name: 'Cube motion', type: 'ACTION', family: 'ANIM', pars: [{ name: 'fps', label: 'fps', value: 24, mode: 'constant' }, { name: 'location_z', label: 'location[2]', value: 0, mode: 'constant', keys }] })
  const lamp = ext('ext-li', 'Lamp light (POINT)', { path: '/Lamp/cw_light', name: 'Lamp light', type: 'POINT', family: 'LIGHT', pars: [{ name: 'energy', label: 'Power', value: 1000, mode: 'constant' }] })
  await page.addInitScript(([lib]) => {
    const w = globalThis as unknown as { __bs?: (s: unknown) => void; __calls: unknown[]; creativeConnections: unknown; localStorage: Storage }
    w.__calls = []
    if (!w.localStorage.getItem('cw.library.v1')) w.localStorage.setItem('cw.library.v1', lib)
    const no = () => Promise.reject(new Error('not in this test'))
    w.creativeConnections = Object.freeze({
      askLocalAI: no, sendOsc: no, blenderRequest: no,
      startBlenderPicture: () => Promise.resolve({ status: 'listening', port: 7422 }), stopBlenderPicture: () => Promise.resolve({ status: 'stopped' }),
      onBlenderFrame: () => () => undefined,
      onBlenderStructure: (cb: (s: unknown) => void) => { w.__bs = cb; return () => undefined },
      blenderPlug: (x: unknown) => { w.__calls.push(['plug', x]); return Promise.resolve({ status: 'applied' }) },
      blenderUnplug: (x: unknown) => { w.__calls.push(['unplug', x]); return Promise.resolve({ status: 'applied' }) },
    })
  }, [JSON.stringify({ version: 1, items: [], externals: [motion, lamp] })])
  await page.goto('/?start=example')
  await page.getByRole('button', { name: '라이브러리', exact: true }).click()
  const drawer = page.getByRole('complementary', { name: '라이브러리' })
  const o = (path: string, name: string) => ({ path, name, type: 'MESH', family: 'OBJ', x: 0, y: 0, inputs: [], refs: [], pars: [] })
  await page.evaluate((s) => (globalThis as unknown as { __bs: (s: unknown) => void }).__bs(s), { v: 1, root: '/Scene', ops: [o('/Cube.001', 'Cube.001'), o('/Sphere', 'Sphere'), { path: '/Scene', name: 'Scene', type: 'SCENE', family: 'COMP', x: 0, y: 0, inputs: [], refs: [], pars: [] }] })
  await expect(drawer.getByTestId('library-ext-motion')).toHaveText('움직임만 · 물체는 함께 오지 않음 — 꽂을 물체를 골라요')
  await expect(drawer.getByTestId('library-ext-light')).toHaveText('빛만 · 자리는 함께 오지 않음 — 놓을 자리의 물체를 골라요')
  await expect(drawer.getByTestId('library-ext-noplug')).toHaveCount(0)
  const calls = () => page.evaluate(() => (globalThis as unknown as { __calls: [string, { id: string; target?: string; ops?: { pars: { keys?: number[][] }[] }[] }][] }).__calls)
  await drawer.getByRole('button', { name: 'Cube motion (ACTION) Blender에 꽂기' }).click()
  const pick = drawer.getByRole('group', { name: 'Cube motion (ACTION) 꽂을 물체' })
  await expect(pick).toContainText('이 물체 모양의 새 물체에 움직임을 키로 넣어요')
  await pick.getByLabel('꽂을 물체').selectOption('Sphere')
  await pick.getByRole('button', { name: '이 물체에 꽂기' }).click()
  await expect(page.getByRole('status').filter({ hasText: '위치·회전·크기 곡선만' })).toBeVisible()
  await expect.poll(calls).toHaveLength(1)
  const sent = (await calls())[0]![1]
  expect(sent.target).toBe('Sphere'); expect(sent.ops![0]!.pars[1]!.keys).toEqual(keys) // 표본 곡선이 그대로 간다
  await drawer.getByRole('button', { name: 'Lamp light (POINT) Blender에 꽂기' }).click()
  const place = drawer.getByRole('group', { name: 'Lamp light (POINT) 꽂을 물체' })
  await expect(place).toContainText('이 물체가 선 자리에 새 빛을 만들어요')
  await place.getByRole('button', { name: '이 물체에 꽂기' }).click()
  await expect(page.getByRole('status').filter({ hasText: 'Cube.001의 자리에 새 빛으로 꽂았어요' })).toBeVisible()
  await expect.poll(calls).toHaveLength(2)
  await drawer.getByRole('button', { name: '라이브러리 닫기' }).click()
  await page.getByRole('button', { name: '구조', exact: true }).click()
  const undoBtn = page.getByRole('button', { name: '실행 취소' })
  await undoBtn.click()
  await expect.poll(calls).toContainEqual(['unplug', { id: (await calls())[1]![1].id }])
  await undoBtn.click()
  await expect.poll(calls).toContainEqual(['unplug', { id: sent.id }])
})
