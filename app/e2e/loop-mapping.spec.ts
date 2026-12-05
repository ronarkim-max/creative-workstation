import { test, expect } from './fixtures.ts'
test.use({ outsideBlender: true }) // BLEND-ALL-01: 이 파일은 따로 설치한 Blender 다리 길을 본다(기본 꺼짐 — 사람이 켠 것과 같게)

// Mapping 펼치기·묶기·결합 보기·똑같이↔새롭게(MAP-01/02) — 예전 loop.spec.ts(2776줄)를 주제별로 나눈 것 중 하나(시험 내용·이름 그대로, STRUCT-WIRING-01)

test('MAP-01/02 Mapping 펼치기: 곡선 모양·점 끌기·키보드·관찰한 범위로 맞추기·부드럽게가 작품에 기록되고 보내는 값에 바로 반영되며 실행 취소된다', async ({ page }) => {
  await page.addInitScript(() => {
    const w = globalThis as unknown as { __s?: (s: unknown) => void; __bs?: (s: unknown) => void; __v?: (v: unknown) => void; __sets: { value: number }[]; creativeConnections: unknown }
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
      blenderSet: (x: { value: number }) => { w.__sets.push(x); return Promise.resolve({ status: 'sent' }) },
    })
  })
  await page.goto('/?start=example')
  await page.getByRole('button', { name: '구조', exact: true }).click()
  await page.evaluate(() => {
    const w = globalThis as unknown as { __s: (s: unknown) => void; __bs: (s: unknown) => void }
    w.__s({ v: 1, root: '/p/out', ops: [{ path: '/p/out', name: 'out', type: 'nullTOP', family: 'TOP', x: 200, y: 0, inputs: [], refs: ['/p/level'], pars: [] }, { path: '/p/level', name: 'level', type: 'analyzeCHOP', family: 'CHOP', x: 0, y: 0, inputs: [], refs: [], pars: [], chans: ['chan1'] }] })
    w.__bs({ v: 1, root: '/Scene', ops: [{ path: '/Cube/Wave', name: 'Wave', type: 'WAVE', family: 'MOD', x: 0, y: 0, inputs: [], refs: [], pars: [{ name: 'height', label: 'Height', value: 0.5, mode: 'constant' }] }, { path: '/Scene', name: 'Scene', type: 'SCENE', family: 'COMP', x: 0, y: 0, inputs: ['/Cube/Wave'], refs: [], pars: [] }] })
  })
  await page.getByRole('navigation', { name: '구조 고르기' }).getByRole('button', { name: 'TouchDesigner 실제 구조' }).click()
  await page.getByTestId('td-structure-canvas').locator('.react-flow__node', { hasText: 'level' }).click()
  const panel = page.getByLabel('level 매개변수')
  await panel.getByLabel('Blender 범위 시작').fill('0'); await panel.getByLabel('Blender 범위 끝').fill('2')
  await panel.getByRole('button', { name: '잇기', exact: true }).click()
  const send = (v: number) => page.evaluate((v) => (globalThis as unknown as { __v: (v: unknown) => void }).__v([v]), v)
  const last = () => page.evaluate(() => (globalThis as unknown as { __sets: { value: number }[] }).__sets.at(-1)?.value)
  await send(0.2); await send(0.8); await expect.poll(last).toBeCloseTo(1.6)
  await panel.getByRole('button', { name: '펼치기' }).click()
  const ed = panel.getByRole('group', { name: 'Mapping Wave · Height' })
  await expect(ed.getByRole('slider', { name: /점/ })).toHaveCount(2) // 기본 직선
  // 빠른 모양: 천천히 시작 → 0.5에서 0.15 * 2 = 0.3
  await ed.getByRole('button', { name: '천천히 시작' }).click()
  await send(0.5); await expect.poll(last).toBeCloseTo(0.3)
  await expect(ed.getByRole('slider', { name: /점/ })).toHaveCount(4)
  // 관찰한 범위(0.2~0.8)로 맞추기 → 0.5는 가운데(t=0.5) → 0.3 그대로, 0.8은 끝 → 2
  await ed.getByRole('button', { name: /관찰한 범위로 맞추기 \(0\.200~0\.800\)/ }).click()
  await expect(ed.getByLabel('Mapping Wave · Height inMin')).toHaveValue('0.2')
  // CW-903(11-22): 범위 칸도 공통 숫자 칸과 같은 뜻 — 숫자 아님 = 반영 안 하고 이유 · Esc = 취소 · 화살표 = 0.1씩(반영)
  const inMin = ed.getByRole('spinbutton', { name: 'Mapping Wave · Height inMin' })
  await inMin.click(); await page.keyboard.press('Control+a'); await page.keyboard.type('abc'); await page.keyboard.press('Enter')
  await expect(inMin).toHaveValue('0.2'); await expect(ed.getByTestId('number-field-why')).toContainText('숫자가 아니에요')
  await page.keyboard.press('Control+a'); await page.keyboard.type('0.5'); await page.keyboard.press('Escape'); await expect(inMin).toHaveValue('0.2')
  await page.keyboard.press('ArrowUp'); await expect(inMin).toHaveValue('0.3'); await page.keyboard.press('ArrowDown'); await expect(inMin).toHaveValue('0.2')
  await send(0.8); await expect.poll(last).toBeCloseTo(2)
  // 키보드로 두 번째 점을 Shift+↑(+0.1) → 0.5(t) 위치 출력이 올라감
  await ed.getByRole('slider', { name: 'Mapping Wave · Height 점 2' }).focus(); await page.keyboard.press('Shift+ArrowUp')
  await expect(ed.getByRole('slider', { name: 'Mapping Wave · Height 점 2' })).toHaveAttribute('aria-valuenow', '0.25')
  // 마우스로 세 번째 점을 위로 끌기(놓을 때 한 번 기록)
  const p3 = ed.getByRole('slider', { name: 'Mapping Wave · Height 점 3' })
  const b = (await p3.boundingBox())!
  await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2); await page.mouse.down()
  await page.mouse.move(b.x + b.width / 2, b.y - 20, { steps: 4 }); await page.mouse.up()
  const v3 = Number(await p3.getAttribute('aria-valuenow'))
  expect(v3).toBeGreaterThan(0.6)
  await page.screenshot({ path: 'test-results/mapping-editor.png' })
  // 실행 취소: 끌기 1번 → 원래 0.5로
  const undoBtn = page.getByRole('button', { name: '실행 취소' })
  await expect(undoBtn).toHaveAttribute('title', '곡선 고치기: Wave · Height')
  await undoBtn.click()
  await expect(ed.getByRole('slider', { name: 'Mapping Wave · Height 점 3' })).toHaveAttribute('aria-valuenow', '0.5')
  // 부드럽게 1초: 같은 목표로 가도 한 번에 가지 않고 다가감
  await ed.getByLabel('Mapping Wave · Height 부드럽게').fill('1')
  await expect(ed).toContainText('1.00초')
  await send(0.2); await page.waitForTimeout(50); await send(0.2)
  const sm = await last()
  expect(sm!).toBeGreaterThan(0.05); expect(sm!).toBeLessThan(2) // 0.2(관찰 최소, 출력 0)로 바로 떨어지지 않음
})

test('MAP 묶기: 한 TD 채널로 여러 Blender 값을 묶어 잇고(값마다 받는 범위), 곡선·켜고 끄기는 묶음 전체에 실행 취소 1번', async ({ page }) => {
  await page.addInitScript(() => {
    const w = globalThis as unknown as { __s?: (s: unknown) => void; __bs?: (s: unknown) => void; __v?: (v: unknown) => void; __sets: { par: string; value: number }[]; __watch: { channels: unknown[] }[]; creativeConnections: unknown }
    w.__sets = []; w.__watch = []
    const no = () => Promise.reject(new Error('not in this test'))
    w.creativeConnections = Object.freeze({
      askLocalAI: no, sendOsc: no, blenderRequest: no,
      startTdPicture: () => Promise.resolve({ status: 'listening', port: 7421 }), stopTdPicture: () => Promise.resolve({ status: 'stopped' }),
      onTdFrame: () => () => undefined, onTdThumb: () => () => undefined,
      onTdStructure: (cb: (s: unknown) => void) => { w.__s = cb; return () => undefined },
      startBlenderPicture: () => Promise.resolve({ status: 'listening', port: 7422 }), stopBlenderPicture: () => Promise.resolve({ status: 'stopped' }),
      onBlenderFrame: () => () => undefined,
      onBlenderStructure: (cb: (s: unknown) => void) => { w.__bs = cb; return () => undefined },
      tdWatch: (x: { channels: unknown[] }) => { w.__watch.push(x); return Promise.resolve({ status: 'sent', count: 0 }) },
      onTdValues: (cb: (v: unknown) => void) => { w.__v = cb; return () => undefined },
      blenderSet: (x: { par: string; value: number }) => { w.__sets.push(x); return Promise.resolve({ status: 'sent' }) },
    })
  })
  await page.goto('/?start=example')
  await page.getByRole('button', { name: '구조', exact: true }).click()
  await page.evaluate(() => {
    const w = globalThis as unknown as { __s: (s: unknown) => void; __bs: (s: unknown) => void }
    w.__s({ v: 1, root: '/p/out', ops: [{ path: '/p/out', name: 'out', type: 'nullTOP', family: 'TOP', x: 200, y: 0, inputs: [], refs: ['/p/level'], pars: [] }, { path: '/p/level', name: 'level', type: 'analyzeCHOP', family: 'CHOP', x: 0, y: 0, inputs: [], refs: [], pars: [], chans: ['chan1'] }] })
    w.__bs({ v: 1, root: '/Scene', ops: [
      { path: '/Cube/Wave', name: 'Wave', type: 'WAVE', family: 'MOD', x: 0, y: 0, inputs: [], refs: [], pars: [{ name: 'height', label: 'Height', value: 0.5, mode: 'constant' }, { name: 'speed', label: 'Speed', value: 0.25, mode: 'constant' }] },
      { path: '/Cube/Sub', name: 'Sub', type: 'SUBSURF', family: 'MOD', x: 220, y: 0, inputs: ['/Cube/Wave'], refs: [], pars: [{ name: 'levels', label: 'Levels', value: 2, mode: 'constant' }] },
      { path: '/Scene', name: 'Scene', type: 'SCENE', family: 'COMP', x: 0, y: 0, inputs: ['/Cube/Sub'], refs: [], pars: [] }] })
  })
  await page.getByRole('navigation', { name: '구조 고르기' }).getByRole('button', { name: 'TouchDesigner 실제 구조' }).click()
  await page.getByTestId('td-structure-canvas').locator('.react-flow__node', { hasText: 'level' }).click()
  const panel = page.getByLabel('level 매개변수')
  await panel.getByLabel(/여러 개 묶기/).check()
  const pick = panel.getByRole('group', { name: '묶을 Blender 값' })
  for (const n of ['Wave · Height', 'Wave · Speed', 'Sub · Levels']) await pick.getByLabel(n, { exact: false }).first().check()
  await pick.getByLabel('Wave · Height 범위 시작').fill('0'); await pick.getByLabel('Wave · Height 범위 끝').fill('2')
  await pick.getByLabel('Wave · Speed 범위 시작').fill('1'); await pick.getByLabel('Wave · Speed 범위 끝').fill('0') // 거꾸로도 됨
  await pick.getByLabel('Sub · Levels 범위 시작').fill('1'); await pick.getByLabel('Sub · Levels 범위 끝').fill('5')
  await panel.getByRole('button', { name: '묶어서 잇기 (3개)' }).click()
  await expect.poll(() => page.evaluate(() => (globalThis as unknown as { __watch: { channels: unknown[] }[] }).__watch.at(-1))).toEqual({ channels: [{ path: '/p/level', chan: 'chan1' }] }) // 같은 채널은 한 번만 지켜봄
  const sets = () => page.evaluate(() => (globalThis as unknown as { __sets: { par: string; value: number }[] }).__sets)
  const send = (v: number) => page.evaluate((v) => (globalThis as unknown as { __v: (v: unknown) => void }).__v([v]), v)
  await send(0.5)
  await expect.poll(sets).toEqual(expect.arrayContaining([{ path: '/Cube/Wave', par: 'height', value: 1 }, { path: '/Cube/Wave', par: 'speed', value: 0.5 }, { path: '/Cube/Sub', par: 'levels', value: 3 }]))
  const group = panel.getByRole('listitem', { name: 'level.chan1 묶음' })
  await expect(group).toContainText('0~1 → 3개 값')
  // 묶음 곡선: 천천히 시작 → 0.5 지점 0.15 → 높이 0.3, 속도 1-0.15=0.85, 단계 1+0.6=1.6→2
  await group.getByRole('button', { name: '펼치기' }).click()
  await group.getByRole('button', { name: '천천히 시작' }).click()
  await send(0.5)
  await expect.poll(async () => (await sets()).slice(-3)).toEqual(expect.arrayContaining([{ path: '/Cube/Wave', par: 'height', value: expect.closeTo(0.3, 5) as unknown as number }, { path: '/Cube/Wave', par: 'speed', value: expect.closeTo(0.85, 5) as unknown as number }, { path: '/Cube/Sub', par: 'levels', value: 2 }]))
  await expect(group.getByRole('list', { name: '묶음 값마다 받는 범위' }).getByRole('listitem')).toHaveCount(3)
  await page.screenshot({ path: 'test-results/mapping-group.png' })
  // 실행 취소 1번 = 묶음 전체 곡선이 직선으로
  const undoBtn = page.getByRole('button', { name: '실행 취소' })
  await expect(undoBtn).toHaveAttribute('title', '곡선 천천히 시작: 묶음 3개')
  await undoBtn.click()
  await expect(group.getByRole('slider', { name: /점/ })).toHaveCount(2)
  // 묶음 끄기 1번 → 지켜보기 빈 목록, 실행 취소 1번 → 다시
  await group.getByRole('button', { name: '끄기' }).click()
  await expect(group.getByRole('button', { name: '켜기' })).toBeVisible() // 패널이 열려 있어 채널은 관찰용으로 계속 지켜봄(MAP-02)
  await undoBtn.click()
  await expect.poll(() => page.evaluate(() => (globalThis as unknown as { __watch: { channels: unknown[] }[] }).__watch.at(-1))).toEqual({ channels: [{ path: '/p/level', chan: 'chan1' }] })
})

test('MAP 결합 보기: TD와 Blender 구조를 한 화면에, 잇기는 두 프로그램 사이 선과 곡선 그림으로, Blender 화면 → TD는 점선으로 보이고, 곡선 그림을 누르면 Mapping이 펼쳐진다', async ({ page }) => {
  await page.addInitScript(() => {
    const w = globalThis as unknown as { __s?: (s: unknown) => void; __bs?: (s: unknown) => void; __v?: (v: unknown) => void; __sets: { value: number }[]; creativeConnections: unknown }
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
      blenderSet: (x: { value: number }) => { w.__sets.push(x); return Promise.resolve({ status: 'sent' }) },
      blenderToTd: (x: { on: boolean }) => Promise.resolve({ on: x.on, sent: 0, dropped: 0 }),
    })
  })
  await page.goto('/?start=example')
  await page.getByRole('button', { name: '구조', exact: true }).click()
  await page.evaluate(() => {
    const w = globalThis as unknown as { __s: (s: unknown) => void; __bs: (s: unknown) => void }
    w.__s({ v: 1, root: '/p/out', ops: [
      { path: '/p/level', name: 'level', type: 'analyzeCHOP', family: 'CHOP', x: 0, y: 200, inputs: [], refs: [], pars: [], chans: ['chan1'] },
      { path: '/p/look', name: 'look', type: 'noiseTOP', family: 'TOP', x: 0, y: 0, inputs: [], refs: ['/p/level'], pars: [] },
      { path: '/p/cw/from_blender', name: 'from_blender', type: 'scriptTOP', family: 'TOP', x: 0, y: -200, inputs: [], refs: [], pars: [] },
      { path: '/p/cw/combine', name: 'combine', type: 'compositeTOP', family: 'TOP', x: 220, y: 0, inputs: ['/p/look', '/p/cw/from_blender'], refs: [], pars: [] },
      { path: '/p/out', name: 'out', type: 'nullTOP', family: 'TOP', x: 440, y: 0, inputs: ['/p/cw/combine'], refs: [], pars: [] }] })
    w.__bs({ v: 1, root: '/Scene', ops: [{ path: '/Cube/Wave', name: 'Wave', type: 'WAVE', family: 'MOD', x: 0, y: 0, inputs: [], refs: [], pars: [{ name: 'height', label: 'Height', value: 0.5, mode: 'constant' }] }, { path: '/Scene', name: 'Scene', type: 'SCENE', family: 'COMP', x: 220, y: 0, inputs: ['/Cube/Wave'], refs: [], pars: [] }] })
  })
  const tabs = page.getByRole('navigation', { name: '구조 고르기' })
  // 잇기 하나 만들기(TD 구조 탭의 CHOP에서)
  await tabs.getByRole('button', { name: 'TouchDesigner 실제 구조' }).click()
  await page.getByTestId('td-structure-canvas').locator('.react-flow__node', { hasText: 'level' }).click()
  const panel = page.getByLabel('level 매개변수')
  await panel.getByLabel('Blender 범위 시작').fill('0'); await panel.getByLabel('Blender 범위 끝').fill('2')
  await panel.getByRole('button', { name: '잇기', exact: true }).click()
  // 결합 탭: 두 구조가 한 화면에, 잇기 선 1개 + Blender → TD 점선 1개
  await tabs.getByRole('button', { name: '결합 · TD ⇄ Blender' }).click()
  const canvas = page.getByTestId('combined-structure-canvas')
  await expect(canvas.locator('.react-flow__node')).toHaveCount(7)
  await expect(canvas).toHaveAttribute('data-route-edges', '1')
  await expect(canvas).toHaveAttribute('data-back-edge', '1')
  await expect(canvas.locator('.react-flow__edge.combined-back-edge')).toHaveCount(1)
  // 곡선 그림 누르기 → 옆에 Mapping, 모양 바꾸면 보내는 값에 반영, 실행 취소 1번
  const label = canvas.getByRole('button', { name: /잇기 Mapping 펼치기: chan1 → Wave/ })
  await label.click()
  const side = page.getByLabel('잇기 Mapping')
  await side.getByRole('button', { name: '천천히 시작' }).click()
  await page.evaluate(() => (globalThis as unknown as { __v: (v: unknown) => void }).__v([0.5]))
  await expect.poll(() => page.evaluate(() => (globalThis as unknown as { __sets: { value: number }[] }).__sets.at(-1)?.value)).toBeCloseTo(0.3, 5)
  await page.screenshot({ path: 'test-results/combined-view.png' })
  await expect(page.getByRole('button', { name: '실행 취소' })).toHaveAttribute('title', /곡선 천천히 시작/)
  await page.getByRole('button', { name: '실행 취소' }).click()
  await expect(side.getByRole('slider', { name: /점/ })).toHaveCount(2)
})

test('똑같이 ↔ 새롭게: 0이면 TD 값 그대로, 올리면 이 잇기가 최근 낸 값들을 새 순서로 다시 엮어 보내고(범위 안), 작품에 기록되며 실행 취소된다', async ({ page }) => {
  await page.addInitScript(() => {
    const w = globalThis as unknown as { __s?: (s: unknown) => void; __bs?: (s: unknown) => void; __v?: (v: unknown) => void; __sets: { value: number }[]; creativeConnections: unknown }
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
      blenderSet: (x: { value: number }) => { w.__sets.push(x); return Promise.resolve({ status: 'sent' }) },
    })
  })
  await page.goto('/?start=example')
  await page.getByRole('button', { name: '구조', exact: true }).click()
  await page.evaluate(() => {
    const w = globalThis as unknown as { __s: (s: unknown) => void; __bs: (s: unknown) => void }
    w.__s({ v: 1, root: '/p/out', ops: [{ path: '/p/out', name: 'out', type: 'nullTOP', family: 'TOP', x: 200, y: 0, inputs: [], refs: ['/p/level'], pars: [] }, { path: '/p/level', name: 'level', type: 'analyzeCHOP', family: 'CHOP', x: 0, y: 0, inputs: [], refs: [], pars: [], chans: ['chan1'] }] })
    w.__bs({ v: 1, root: '/Scene', ops: [{ path: '/Cube/Wave', name: 'Wave', type: 'WAVE', family: 'MOD', x: 0, y: 0, inputs: [], refs: [], pars: [{ name: 'height', label: 'Height', value: 0.5, mode: 'constant' }] }, { path: '/Scene', name: 'Scene', type: 'SCENE', family: 'COMP', x: 0, y: 0, inputs: ['/Cube/Wave'], refs: [], pars: [] }] })
  })
  await page.getByRole('navigation', { name: '구조 고르기' }).getByRole('button', { name: 'TouchDesigner 실제 구조' }).click()
  await page.getByTestId('td-structure-canvas').locator('.react-flow__node', { hasText: 'level' }).click()
  const panel = page.getByLabel('level 매개변수')
  await panel.getByLabel('Blender 범위 시작').fill('0'); await panel.getByLabel('Blender 범위 끝').fill('2')
  await panel.getByRole('button', { name: '잇기', exact: true }).click()
  await panel.getByRole('button', { name: '펼치기' }).click()
  // TD 값이 1.5초 동안 0 → 1로 오르내림(이 잇기가 낸 값 0~2를 기억)
  await page.evaluate(async () => {
    const w = globalThis as unknown as { __v: (v: unknown) => void }
    for (let i = 0; i < 90; i++) { w.__v([Math.abs(Math.sin(i / 9))]); await new Promise((r) => setTimeout(r, 16)) }
  })
  const sets = () => page.evaluate(() => (globalThis as unknown as { __sets: { value: number }[] }).__sets.map((x) => x.value))
  // 0(똑같이): 0.5 → 정확히 1
  await page.evaluate(() => (globalThis as unknown as { __v: (v: unknown) => void }).__v([0.5]))
  await expect.poll(async () => (await sets()).at(-1)).toBe(1)
  const knob = panel.getByLabel('Mapping Wave · Height 똑같이 ↔ 새롭게')
  await knob.fill('1')
  await expect(panel.getByText('100%')).toBeVisible()
  // 새롭게 100%: TD가 계속 0.5(→1)를 보내도 Blender로는 기억의 새 배열이 감 — 범위 0~2 안, 1이 아닌 값이 나옴
  const before = (await sets()).length
  await page.evaluate(async () => {
    const w = globalThis as unknown as { __v: (v: unknown) => void }
    for (let i = 0; i < 70; i++) { w.__v([0.5 + (i % 2) * 1e-9]); await new Promise((r) => setTimeout(r, 16)) }
  })
  const after = (await sets()).slice(before)
  expect(after.length).toBeGreaterThan(5)
  for (const v of after) { expect(v).toBeGreaterThanOrEqual(0); expect(v).toBeLessThanOrEqual(2) }
  expect(after.some((v) => Math.abs(v - 1) > 0.2)).toBe(true)
  const undoBtn = page.getByRole('button', { name: '실행 취소' })
  await expect(undoBtn).toHaveAttribute('title', '똑같이 ↔ 새롭게: Wave · Height')
  await undoBtn.click()
  await expect(knob).toHaveValue('0')
})
