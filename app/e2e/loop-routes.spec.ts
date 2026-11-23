import { test, expect } from './fixtures.ts'
test.use({ outsideBlender: true }) // BLEND-ALL-01: 이 파일은 따로 설치한 Blender 다리 길을 본다(기본 꺼짐 — 사람이 켠 것과 같게)

// 프로그램 사이 잇기(COMBINE-01·ROUTE) · AI 잇기 제안 — 예전 loop.spec.ts(2776줄)를 주제별로 나눈 것 중 하나(시험 내용·이름 그대로, STRUCT-WIRING-01)

test('COMBINE-01: "Blender 화면을 TD 안으로 보내기"는 작품 안 설정(기본 켜짐)으로 데스크톱에 알리고, 끄면 끄고, 실행 취소로 되돌리며, 보낸 장 수를 보여 준다', async ({ page }) => {
  await page.addInitScript(() => {
    const w = globalThis as unknown as { __b: boolean[]; creativeConnections: unknown }
    w.__b = []
    const no = () => Promise.reject(new Error('not in this test'))
    w.creativeConnections = Object.freeze({ askLocalAI: no, sendOsc: no, blenderRequest: no,
      blenderToTd: (x: { on: boolean }) => { w.__b.push(x.on); return Promise.resolve({ on: x.on, sent: 42, dropped: 3 }) } })
  })
  const calls = () => page.evaluate(() => (globalThis as unknown as { __b: boolean[] }).__b)
  await page.goto('/?start=example')
  await expect.poll(calls).toContainEqual(true) // 켤 때 기억한 값(기본 켜짐)을 알림
  await page.getByRole('button', { name: '구조', exact: true }).click()
  await page.getByText('외부 프로그램 연결 · Max / TouchDesigner / Blender').click()
  const box = page.getByRole('checkbox', { name: /Blender 화면을 TD 안으로 보내기/ })
  await expect(box).toBeChecked()
  await expect(page.getByText('TD로 보낸 장 42 · 밀려서 버린 장 3')).toBeVisible()
  await box.uncheck()
  await expect.poll(async () => (await calls()).at(-1)).toBe(false)
  await expect(box).not.toBeChecked()
  // 작품 안 설정: 실행 취소 대상(저장·열기로 함께 옮겨짐은 모델 시험)
  const undoBtn = page.getByRole('button', { name: '실행 취소' })
  await expect(undoBtn).toHaveAttribute('title', 'Blender 화면을 TD로 보내기 끔')
  await undoBtn.click()
  await expect(box).toBeChecked()
  await expect.poll(async () => (await calls()).at(-1)).toBe(true)
})

test('ROUTE-SEEN(real-app 2026-11-07): TD 값이 멈춰 있어도(상수) Blender 구조에 안 보이면 TD 값 없이 다시 보내고, 보이면 멈춘다', async ({ page }) => {
  await page.addInitScript(() => {
    const w = globalThis as unknown as { __s?: (s: unknown) => void; __bs?: (s: unknown) => void; __v?: (v: unknown) => void; __sets: unknown[]; creativeConnections: unknown }
    w.__sets = []
    const no = () => Promise.reject(new Error('not in this test'))
    w.creativeConnections = Object.freeze({
      askLocalAI: no, sendOsc: no, blenderRequest: no,
      startTdPicture: () => Promise.resolve({ status: 'listening', port: 7421 }), stopTdPicture: () => Promise.resolve({ status: 'stopped' }),
      onTdFrame: () => () => undefined, onTdThumb: () => () => undefined,
      onTdStructure: (cb: (s: unknown) => void) => { w.__s = cb; return () => undefined },
      startBlenderPicture: () => Promise.resolve({ status: 'listening', port: 7422 }), stopBlenderPicture: () => Promise.resolve({ status: 'stopped' }),
      onBlenderFrame: () => () => undefined,
      onBlenderStructure: (cb: (s: unknown) => void) => { w.__bs = cb; return () => undefined },
      tdWatch: () => Promise.resolve({ status: 'sent', count: 0 }),
      onTdValues: (cb: (v: unknown) => void) => { w.__v = cb; return () => undefined },
      blenderSet: (x: unknown) => { w.__sets.push(x); return Promise.resolve({ status: 'sent' }) },
    })
  })
  await page.goto('/?start=example')
  await page.getByRole('button', { name: '구조', exact: true }).click()
  const blender = (levels: number) => page.evaluate((levels) => (globalThis as unknown as { __bs: (s: unknown) => void }).__bs({ v: 1, root: '/Scene', ops: [
    { path: '/Cube', name: 'Cube', type: 'MESH', family: 'OBJ', x: 0, y: 0, inputs: [], refs: [], pars: [] },
    { path: '/Cube/Sub', name: 'Sub', type: 'SUBSURF', family: 'MOD', x: 220, y: 0, inputs: ['/Cube'], refs: [], pars: [{ name: 'levels', label: 'Levels', value: levels, mode: 'constant' }] },
    { path: '/Scene', name: 'Scene', type: 'SCENE', family: 'COMP', x: 440, y: 0, inputs: ['/Cube/Sub'], refs: [], pars: [] }] }), levels)
  await page.evaluate(() => (globalThis as unknown as { __s: (s: unknown) => void }).__s({ v: 1, root: '/p/out', ops: [
    { path: '/p/out', name: 'out', type: 'nullTOP', family: 'TOP', x: 200, y: 0, inputs: [], refs: ['/p/motion'], pars: [] },
    { path: '/p/motion', name: 'motion', type: 'constantCHOP', family: 'CHOP', x: 0, y: 0, inputs: [], refs: [], pars: [], chans: ['motion'] },
  ] }))
  await blender(0)
  await page.getByRole('navigation', { name: '구조 고르기' }).getByRole('button', { name: 'TouchDesigner 실제 구조' }).click()
  await page.getByTestId('td-structure-canvas').locator('.react-flow__node', { hasText: 'motion' }).click()
  const panel = page.getByLabel('motion 매개변수')
  await panel.getByLabel('Blender 범위 시작').fill('0'); await panel.getByLabel('Blender 범위 끝').fill('1')
  await panel.getByRole('button', { name: '잇기', exact: true }).click()
  const sets = () => page.evaluate(() => (globalThis as unknown as { __sets: unknown[] }).__sets.length)
  await page.evaluate(() => (globalThis as unknown as { __v: (v: unknown) => void }).__v([1])) // TD는 바뀔 때만 보냄: 이 한 번뿐
  await expect.poll(sets).toBe(1)
  await expect.poll(sets, { timeout: 6000 }).toBeGreaterThanOrEqual(2) // TD 값 없이도 다시 보냄(첫 값이 못 닿았을 때)
  await blender(1)
  const list = panel.getByRole('list', { name: 'motion에서 나가는 잇기' })
  await expect(list).toContainText('Blender 구조에 보임')
  const after = await sets()
  await page.waitForTimeout(3000)
  expect(await sets()).toBe(after) // 보이면 더 안 보냄
  // ROUTE-TARGET-MISSING(real-app 2.6): 받는 값이 장면에서 없어지면 "보내는 중"이라 하지 않고 그렇다고 말한다(잇기는 남음)
  await page.evaluate(() => (globalThis as unknown as { __bs: (s: unknown) => void }).__bs({ v: 1, root: '/Scene', ops: [
    { path: '/Cube', name: 'Cube', type: 'MESH', family: 'OBJ', x: 0, y: 0, inputs: [], refs: [], pars: [] },
    { path: '/Scene', name: 'Scene', type: 'SCENE', family: 'COMP', x: 220, y: 0, inputs: ['/Cube'], refs: [], pars: [] }] }))
  await expect(list).toContainText('Blender 장면에 이 값이 없어요')
  await expect(list.getByRole('button', { name: '끄기' })).toBeVisible()
})

test('COMBINE-01 ② TD 값 → Blender: CHOP 채널을 Blender 값에 이으면 범위를 바꿔 실시간으로 보내고(같은 값은 다시 안 보냄), 끄면 멈추며, 잇기는 작품 안이라 실행 취소된다', async ({ page }) => {
  await page.addInitScript(() => {
    const w = globalThis as unknown as { __s?: (s: unknown) => void; __bs?: (s: unknown) => void; __v?: (v: unknown) => void; __watch: unknown[]; __sets: unknown[]; creativeConnections: unknown }
    w.__watch = []; w.__sets = []
    const no = () => Promise.reject(new Error('not in this test'))
    w.creativeConnections = Object.freeze({
      askLocalAI: no, sendOsc: no, blenderRequest: no,
      startTdPicture: () => Promise.resolve({ status: 'listening', port: 7421 }), stopTdPicture: () => Promise.resolve({ status: 'stopped' }),
      onTdFrame: () => () => undefined, onTdThumb: () => () => undefined,
      onTdStructure: (cb: (s: unknown) => void) => { w.__s = cb; return () => undefined },
      startBlenderPicture: () => Promise.resolve({ status: 'listening', port: 7422 }), stopBlenderPicture: () => Promise.resolve({ status: 'stopped' }),
      onBlenderFrame: () => () => undefined,
      onBlenderStructure: (cb: (s: unknown) => void) => { w.__bs = cb; return () => undefined },
      tdWatch: (x: unknown) => { w.__watch.push(x); return Promise.resolve({ status: 'sent', count: 0 }) },
      onTdValues: (cb: (v: unknown) => void) => { w.__v = cb; return () => undefined },
      blenderSet: (x: unknown) => { w.__sets.push(x); return Promise.resolve({ status: 'sent' }) },
      onBlenderPictureState: (cb: (s: string) => void) => { (w as unknown as { __bstate: (s: string) => void }).__bstate = cb; return () => undefined },
    })
  })
  await page.goto('/?start=example')
  await page.getByRole('button', { name: '구조', exact: true }).click()
  const g = () => page.evaluate(() => { const w = globalThis as unknown as { __watch: { channels: unknown[] }[]; __sets: unknown[] }; return { __watch: w.__watch, __sets: w.__sets } })
  await page.evaluate(() => {
    const w = globalThis as unknown as { __s: (s: unknown) => void; __bs: (s: unknown) => void }
    w.__s({ v: 1, root: '/p/out', ops: [
      { path: '/p/out', name: 'out', type: 'nullTOP', family: 'TOP', x: 200, y: 0, inputs: [], refs: ['/p/level'], pars: [] },
      { path: '/p/level', name: 'level', type: 'analyzeCHOP', family: 'CHOP', x: 0, y: 0, inputs: [], refs: [], pars: [], chans: ['chan1', 'peak'] },
    ] })
    w.__bs({ v: 1, root: '/Scene', ops: [
      { path: '/Cube', name: 'Cube', type: 'MESH', family: 'OBJ', x: 0, y: 0, inputs: [], refs: [], pars: [{ name: 'location', label: 'Location', value: '0, 0, 0', mode: 'constant' }] },
      { path: '/Cube/Wave', name: 'Wave', type: 'WAVE', family: 'MOD', x: 220, y: 0, inputs: ['/Cube'], refs: [], pars: [{ name: 'height', label: 'Height', value: 0.5, mode: 'constant' }, { name: 'speed', label: 'Speed', value: 0.25, mode: 'expression', expr: 'var' }] },
      { path: '/Cube/Sub', name: 'Sub', type: 'SUBSURF', family: 'MOD', x: 440, y: 0, inputs: ['/Cube/Wave'], refs: [], pars: [{ name: 'levels', label: 'Levels', value: 2, mode: 'constant', range: [0, 6] }] },
      { path: '/Scene', name: 'Scene', type: 'SCENE', family: 'COMP', x: 660, y: 0, inputs: ['/Cube/Sub'], refs: [], pars: [] },
    ] })
  })
  await page.getByRole('navigation', { name: '구조 고르기' }).getByRole('button', { name: 'TouchDesigner 실제 구조' }).click()
  await page.getByTestId('td-structure-canvas').locator('.react-flow__node', { hasText: 'level' }).click()
  const panel = page.getByLabel('level 매개변수')
  const target = panel.getByLabel('Blender 값')
  await expect(target.locator('option')).toHaveText(['Wave · Height (0.500)', 'Sub · Levels (2.000)']) // 드라이버 값·벡터는 고를 수 없음
  // MAP-02 기본(사용자 2026-11-08 "관찰한 범위에서 대상 범위로"): 패널을 열면 그 채널을 지켜봄 → 관찰한 범위 → 대상이 선언한 범위
  await expect.poll(async () => (await g()).__watch.at(-1)).toEqual({ channels: [{ path: '/p/level', chan: 'chan1' }] })
  await expect(panel.getByLabel('TD 범위 시작')).toHaveValue('0'); await expect(panel.getByLabel('TD 범위 끝')).toHaveValue('1') // 아직 못 봄
  await expect(panel).toContainText('값을 아직 못 봐서 0~1')
  await page.evaluate(() => { const w = globalThis as unknown as { __v: (v: unknown) => void }; w.__v([0.2]); w.__v([0.7]); w.__v([0.45]) })
  await expect(panel.getByLabel('TD 범위 시작')).toHaveValue('0.2'); await expect(panel.getByLabel('TD 범위 끝')).toHaveValue('0.7')
  await expect(panel.getByLabel('Blender 범위 시작')).toHaveValue('0.5'); await expect(panel.getByLabel('Blender 범위 끝')).toHaveValue('1') // Height는 선언 범위가 없음 → 지금 값부터
  await expect(panel).toContainText('정해진 범위가 없어 지금 값부터')
  await target.selectOption({ label: 'Sub · Levels (2.000)' })
  await expect(panel.getByLabel('Blender 범위 시작')).toHaveValue('0'); await expect(panel.getByLabel('Blender 범위 끝')).toHaveValue('6') // 선언 범위
  await target.selectOption({ label: 'Wave · Height (0.500)' })
  await panel.getByLabel('TD 범위 시작').fill('0'); await panel.getByLabel('TD 범위 끝').fill('1') // 아래 확인은 0~1 기준
  await panel.getByLabel('Blender 범위 시작').fill('0'); await panel.getByLabel('Blender 범위 끝').fill('2')
  await panel.getByRole('button', { name: '잇기', exact: true }).click()
  await expect.poll(async () => (await g()).__watch.at(-1)).toEqual({ channels: [{ path: '/p/level', chan: 'chan1' }] })
  const send = (v: (number | null)[]) => page.evaluate((v) => (globalThis as unknown as { __v: (v: unknown) => void }).__v(v), v)
  await send([0.25]); await send([0.25]); await send([0.75])
  await expect.poll(async () => (await g()).__sets).toEqual([{ path: '/Cube/Wave', par: 'height', value: 0.5 }, { path: '/Cube/Wave', par: 'height', value: 1.5 }])
  const list = panel.getByRole('list', { name: 'level에서 나가는 잇기' })
  await expect(list).toContainText('level.chan1 0.750 → Wave · Height 1.500')
  // Q-22: 보낸 것 ≠ 적용된 것 — Blender 실제 구조에 그 값이 보여야 "보임"
  await expect(list).toContainText('보내는 중(적용 확인 전)')
  const blenderAt = (h: number) => page.evaluate((h) => (globalThis as unknown as { __bs: (s: unknown) => void }).__bs({ v: 1, root: '/Scene', ops: [
    { path: '/Cube', name: 'Cube', type: 'MESH', family: 'OBJ', x: 0, y: 0, inputs: [], refs: [], pars: [] },
    { path: '/Cube/Wave', name: 'Wave', type: 'WAVE', family: 'MOD', x: 220, y: 0, inputs: ['/Cube'], refs: [], pars: [{ name: 'height', label: 'Height', value: h, mode: 'constant' }, { name: 'speed', label: 'Speed', value: 0.25, mode: 'expression', expr: 'var' }] },
    { path: '/Cube/Sub', name: 'Sub', type: 'SUBSURF', family: 'MOD', x: 440, y: 0, inputs: ['/Cube/Wave'], refs: [], pars: [{ name: 'levels', label: 'Levels', value: 2, mode: 'constant' }] },
    { path: '/Scene', name: 'Scene', type: 'SCENE', family: 'COMP', x: 660, y: 0, inputs: ['/Cube/Sub'], refs: [], pars: [] }] }), h)
  await blenderAt(1.2); await expect(list).toContainText('보내는 중(적용 확인 전)') // 다른 값이면 "보임" 아님
  await blenderAt(1.5); await expect(list).toContainText('Blender 구조에 보임')
  // Q-22: Blender가 다시 이어지면 같은 값도 다시 보냄(새 Blender가 값을 놓치지 않게)
  await page.evaluate(() => (globalThis as unknown as { __bstate: (s: string) => void }).__bstate('connected'))
  await send([0.75])
  await expect.poll(async () => (await g()).__sets).toHaveLength(3)
  await page.screenshot({ path: 'test-results/combine-route.png' })
  // 정수 값(단계 수)은 반올림
  await target.selectOption({ label: 'Sub · Levels (2.000)' })
  await panel.getByLabel('Blender 범위 시작').fill('1'); await panel.getByLabel('Blender 범위 끝').fill('4')
  await panel.getByRole('button', { name: '잇기', exact: true }).click()
  await send([0.5])
  await expect.poll(async () => (await g()).__sets).toContainEqual({ path: '/Cube/Sub', par: 'levels', value: 3 })
  // 끄면 지켜보기에서 빠지고 보내지 않는다
  await list.getByRole('button', { name: '끄기' }).first().click()
  await expect.poll(async () => (await g()).__watch.at(-1)).toEqual({ channels: [{ path: '/p/level', chan: 'chan1' }] }) // 두 번째 잇기가 같은 채널을 아직 씀
  await list.getByRole('button', { name: '끄기' }).click()
  // MAP-02(2026-11-08): 잇기 패널이 열려 있는 동안은 새 잇기의 기본 입력 범위(관찰 범위)를 모으려고 그 채널을 계속 지켜본다 — 보내기는 멈춤
  const setsAtOff = (await g()).__sets.length
  await send([0.9])
  await page.waitForTimeout(300) // 보내지 않음을 보려면 잠깐 기다릴 수밖에 없음(보낸 것이 없다는 사실)
  expect((await g()).__sets.length).toBe(setsAtOff)
  // 작품 안 잇기: 실행 취소로 마지막 끄기가 되돌아가 다시 지켜본다
  const undoBtn = page.getByRole('button', { name: '실행 취소' })
  await expect(undoBtn).toHaveAttribute('title', '잇기 끄기: Sub · Levels')
  await undoBtn.click()
  await expect.poll(async () => (await g()).__watch.at(-1)).toEqual({ channels: [{ path: '/p/level', chan: 'chan1' }] })
  await expect(list.getByRole('button', { name: '끄기' })).toHaveCount(1)
})

test('COMBINE-01 AI 잇기 제안: 실제 TD 채널·Blender 값 목록으로 로컬 AI가 제안하고, 검토 후 적용하면 잇기가 생기며 실행 취소된다', async ({ page }) => {
  await page.addInitScript(() => {
    const w = globalThis as unknown as { __s?: (s: unknown) => void; __bs?: (s: unknown) => void; __asked: unknown[]; __watch: unknown[]; creativeConnections: unknown }
    w.__asked = []; w.__watch = []
    const no = () => Promise.reject(new Error('not in this test'))
    w.creativeConnections = Object.freeze({
      askLocalAI: no, sendOsc: no, blenderRequest: no,
      startTdPicture: () => Promise.resolve({ status: 'listening', port: 7421 }), stopTdPicture: () => Promise.resolve({ status: 'stopped' }),
      onTdFrame: () => () => undefined, onTdThumb: () => () => undefined,
      onTdStructure: (cb: (s: unknown) => void) => { w.__s = cb; return () => undefined },
      startBlenderPicture: () => Promise.resolve({ status: 'listening', port: 7422 }), stopBlenderPicture: () => Promise.resolve({ status: 'stopped' }),
      onBlenderFrame: () => () => undefined,
      onBlenderStructure: (cb: (s: unknown) => void) => { w.__bs = cb; return () => undefined },
      tdWatch: (x: unknown) => { w.__watch.push(x); return Promise.resolve({ status: 'sent', count: 0 }) },
      onTdValues: () => () => undefined,
      blenderSet: () => Promise.resolve({ status: 'sent' }),
      askLocalAIRoutes: (x: { channels: { path: string; chan: string; label: string }[]; targets: { path: string; par: string; label: string; value: number }[] }) => {
        w.__asked.push(x)
        return Promise.resolve({ model: 'test', summary: '소리가 클수록 물결이 높아져요', routes: [{ from: x.channels[0], to: x.targets[0], inMin: 0, inMax: 1, outMin: 0.2, outMax: 3 }] })
      },
    })
  })
  await page.goto('/?start=example')
  await page.getByRole('button', { name: '구조', exact: true }).click()
  await expect(page.getByRole('button', { name: /로컬 AI에게 잇기 제안 받기/ })).toHaveCount(0) // 구조를 받기 전엔 없음
  await page.evaluate(() => {
    const w = globalThis as unknown as { __s: (s: unknown) => void; __bs: (s: unknown) => void }
    w.__s({ v: 1, root: '/p/out', ops: [{ path: '/p/out', name: 'out', type: 'nullTOP', family: 'TOP', x: 0, y: 0, inputs: [], refs: ['/p/level'], pars: [] }, { path: '/p/level', name: 'level', type: 'analyzeCHOP', family: 'CHOP', x: 0, y: 0, inputs: [], refs: [], pars: [], chans: ['chan1'] }] })
    w.__bs({ v: 1, root: '/Scene', ops: [{ path: '/Cube/Wave', name: 'Wave', type: 'WAVE', family: 'MOD', x: 0, y: 0, inputs: [], refs: [], pars: [{ name: 'height', label: 'Height', value: 0.5, mode: 'constant' }] }, { path: '/Scene', name: 'Scene', type: 'SCENE', family: 'COMP', x: 0, y: 0, inputs: ['/Cube/Wave'], refs: [], pars: [] }] })
  })
  await page.getByLabel('AI에게 요청할 변경').fill('소리가 클수록 물결이 높아지게')
  await page.getByRole('button', { name: /로컬 AI에게 잇기 제안 받기/ }).click()
  const asked = await page.evaluate(() => (globalThis as unknown as { __asked: unknown[] }).__asked)
  expect(asked).toEqual([{ instruction: '소리가 클수록 물결이 높아지게', channels: [{ path: '/p/level', chan: 'chan1', label: 'level' }], targets: [{ path: '/Cube/Wave', par: 'height', label: 'Wave · Height', value: 0.5 }] }])
  await expect(page.getByText('TD level.chan1 0~1 → Blender Wave · Height 0.2~3')).toBeVisible()
  const watch = () => page.evaluate(() => (globalThis as unknown as { __watch: { channels: unknown[] }[] }).__watch.at(-1))
  await expect.poll(watch).toEqual({ channels: [] }) // 아직 적용 전: 작품은 그대로
  await page.getByRole('button', { name: '적용', exact: true }).click()
  await expect.poll(watch).toEqual({ channels: [{ path: '/p/level', chan: 'chan1' }] })
  const undoBtn = page.getByRole('button', { name: '실행 취소' })
  await expect(undoBtn).toHaveAttribute('title', '로컬 AI 잇기 제안')
  await undoBtn.click()
  await expect.poll(watch).toEqual({ channels: [] })
})
