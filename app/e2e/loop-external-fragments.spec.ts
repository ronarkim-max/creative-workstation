import { test, expect } from './fixtures.ts'
test.use({ outsideBlender: true }) // BLEND-ALL-01: 이 파일은 따로 설치한 Blender 다리 길을 본다(기본 꺼짐 — 사람이 켠 것과 같게)

// 외부 구조에서 뜯기·값 바꾸기·꽂기·여기서부터 다시(A2~A5) · 거절·실행 취소 — 예전 loop.spec.ts(2776줄)를 주제별로 나눈 것 중 하나(시험 내용·이름 그대로, STRUCT-WIRING-01)

test('A2 뜯기: TD 구조에서 단계를 골라 위쪽 단계를 함께 넣어 라이브러리 "외부 조각"으로, 그림·바깥 연결을 기억하고 다시 켜도 남는다', async ({ page }) => {
  await page.addInitScript(() => {
    const w = globalThis as unknown as { __s?: (s: unknown) => void; __t?: (t: unknown) => void; creativeConnections: unknown }
    const no = () => Promise.reject(new Error('not in this test'))
    w.creativeConnections = Object.freeze({
      askLocalAI: no, sendOsc: no, blenderRequest: no,
      startTdPicture: () => Promise.resolve({ status: 'listening', port: 7421 }), stopTdPicture: () => Promise.resolve({ status: 'stopped' }),
      onTdFrame: () => () => undefined,
      onTdStructure: (cb: (s: unknown) => void) => { w.__s = cb; return () => undefined },
      onTdThumb: (cb: (t: unknown) => void) => { w.__t = cb; return () => undefined },
    })
  })
  await page.goto('/?start=example')
  await page.getByRole('button', { name: '구조', exact: true }).click()
  const P = (n: string) => `/cw_probe/${n}`
  const op = (name: string, type: string, family: string, x: number, inputs: string[], refs: string[]) => ({ path: P(name), name, type, family, x, y: 0, inputs: inputs.map(P), refs: refs.map(P), pars: [{ name: 'k', label: 'K', value: 1, mode: 'constant' }] })
  await page.evaluate(async (s) => {
    const w = globalThis as unknown as { __s: (s: unknown) => void; __t: (t: unknown) => void; document: { createElement(t: 'canvas'): { width: number; height: number; getContext(k: '2d'): { fillStyle: string; fillRect(a: number, b: number, c: number, d: number): void }; toBlob(cb: (b: Blob | null) => void, t: string, q: number): void } } }
    w.__s(s)
    const c = w.document.createElement('canvas'); c.width = 160; c.height = 90; const g = c.getContext('2d'); g.fillStyle = '#ffaa00'; g.fillRect(0, 0, 160, 90)
    const jpeg = new Uint8Array(await (await new Promise<Blob>((ok) => c.toBlob((b) => ok(b!), 'image/jpeg', 0.8))).arrayBuffer())
    w.__t({ path: '/cw_probe/turn', jpeg })
  }, { v: 1, root: P('out'), ops: [op('out', 'nullTOP', 'TOP', 440, ['turn'], []), op('turn', 'transformTOP', 'TOP', 220, ['look'], ['spin']), op('look', 'noiseTOP', 'TOP', 0, [], []), op('spin', 'speedCHOP', 'CHOP', 0, [], [])] })
  await page.getByRole('navigation', { name: '구조 고르기' }).getByRole('button', { name: /TouchDesigner 실제 구조/ }).click()
  await page.getByTestId('td-structure-canvas').locator('.react-flow__node', { hasText: 'turn' }).click()
  const params = page.getByLabel('turn 매개변수')
  await params.getByRole('checkbox', { name: /look/ }).check()
  await params.getByRole('button', { name: '라이브러리로 뜯기' }).click()
  await expect(params).toContainText('뜯었어요 · turn (transformTOP) · 단계 2개 · 바깥 연결 1곳') // spin 참조만 바깥
  // 라이브러리에 외부 조각으로
  await page.getByRole('button', { name: '결과', exact: true }).click()
  await page.getByRole('button', { name: '라이브러리', exact: true }).click()
  const drawer = page.getByRole('complementary', { name: '라이브러리' })
  const ext = drawer.getByRole('region', { name: '외부 조각' }).getByRole('button', { name: /turn \(transformTOP\) · TouchDesigner 조각 · 단계 2개/ })
  await expect(ext).toBeVisible()
  await expect(ext.locator('img.library-ext-thumb')).toHaveAttribute('src', /^data:image\/jpeg;base64,/)
  // Q-10: 담긴 것·안 담긴 것(평소 접힘)
  const fid = drawer.getByRole('region', { name: '외부 조각' }).locator('details.library-fidelity')
  await expect(fid).not.toHaveAttribute('open', '')
  await fid.locator('summary').click()
  await expect(fid).toContainText('단계 2개')
  await expect(fid).toContainText('실행 중 상태(피드백·누적·시뮬레이션의 지금 값) — 꽂으면 처음부터 다시 계산')
  await expect(fid).toContainText('식이 가리키던 밖의 단계 1곳 — 원래 자리를 그대로 가리킴')
  // Q-10 · CUT-01: Closure — 요구 → 지금 채우는 것, 원본 계보, 편집/실행/재현(재현은 측정 전엔 "확인 안 됨")
  await expect(fid.getByTestId('closure-validity')).toContainText('편집 가능 · 꽂기(실행) 지금 구조에 꽂을 수 있음 · 재현 확인 안 됨')
  await expect(fid.getByRole('list', { name: '이 조각이 바깥에 요구하는 것' })).toContainText('식이 /cw_probe/spin을(를) 읽음 → 원래 자리 /cw_probe/spin(지금 있음)')
  await expect(fid).toContainText('원본 그대로')
  await page.screenshot({ path: 'test-results/a2-library.png' })
  // 다시 켜도 남는다
  await page.reload()
  await page.getByRole('button', { name: '라이브러리', exact: true }).click()
  await expect(drawer.getByRole('button', { name: /turn \(transformTOP\) · TouchDesigner 조각/ })).toBeVisible()
  // 지우기 → 되돌리기
  await drawer.getByRole('button', { name: /turn \(transformTOP\)/ }).focus(); await page.keyboard.press('Delete')
  await expect(drawer.getByRole('region', { name: '외부 조각' })).toHaveCount(0)
  await page.getByRole('button', { name: '되돌리기' }).click()
  await expect(drawer.getByRole('button', { name: /turn \(transformTOP\)/ })).toBeVisible()
})

test('A3 TD 값 바꾸기: 고정 값만 바꿀 수 있고(식은 잠김), 바꾸기 전 값이 기록돼 앱 실행 취소·다시 실행으로 TD에 되돌려 보낸다', async ({ page }) => {
  await page.addInitScript(() => {
    const w = globalThis as unknown as { __s?: (s: unknown) => void; __sets: unknown[]; creativeConnections: unknown }
    w.__sets = []
    const no = () => Promise.reject(new Error('not in this test'))
    w.creativeConnections = Object.freeze({
      askLocalAI: no, sendOsc: no, blenderRequest: no,
      startTdPicture: () => Promise.resolve({ status: 'listening', port: 7421 }), stopTdPicture: () => Promise.resolve({ status: 'stopped' }),
      onTdFrame: () => () => undefined,
      onTdStructure: (cb: (s: unknown) => void) => { w.__s = cb; return () => undefined },
      onTdThumb: () => () => undefined,
      tdView: () => Promise.resolve({ status: 'sent' }),
      tdSet: (x: { confirm?: true; expect?: unknown }) => { const { confirm, expect, ...y } = x; void expect; w.__sets.push(y); return Promise.resolve({ status: confirm ? 'applied' : 'sent' }) }, // EXT-ACK-01: 한 번 바꾸기는 TD/Blender가 적용했다고 답함
    })
  })
  await page.goto('/?start=example')
  await page.getByRole('button', { name: '구조', exact: true }).click()
  const P = (n: string) => `/cw_probe/${n}`
  const snap = (value0: number, on: boolean) => ({ v: 1, root: P('look'), ops: [
    { path: P('look'), name: 'look', type: 'noiseTOP', family: 'TOP', x: 0, y: 0, inputs: [], refs: [P('amount')], pars: [{ name: 'period', label: 'Period', value: 2.04, mode: 'expression', expr: "0.6 + 2.4 * op('amount')[0]" }, { name: 'mono', label: 'Monochrome', value: on, mode: 'constant' }] },
    { path: P('amount'), name: 'amount', type: 'constantCHOP', family: 'CHOP', x: 0, y: 200, inputs: [], refs: [], pars: [{ name: 'value0', label: 'Value 0', value: value0, mode: 'constant' }, { name: 'name0', label: 'Name 0', value: 'chan1', mode: 'constant' }] },
  ] })
  const send = (s: unknown) => page.evaluate((x) => (globalThis as unknown as { __s: (s: unknown) => void }).__s(x), s)
  await send(snap(0.6, false))
  await page.getByRole('navigation', { name: '구조 고르기' }).getByRole('button', { name: /TouchDesigner 실제 구조/ }).click()
  const canvas = page.getByTestId('td-structure-canvas')
  const sets = () => page.evaluate(() => (globalThis as unknown as { __sets: unknown[] }).__sets)
  // 식은 잠겨 있고 입력칸이 없다
  await canvas.locator('.react-flow__node', { hasText: 'look' }).click()
  const look = page.getByLabel('look 매개변수')
  await expect(look.getByLabel('Period 값')).toHaveCount(0)
  await expect(look).toContainText('🔒')
  // 켜고 끄는 값
  await look.getByLabel('Monochrome 값').click() // 체크 표시는 TD가 실제로 바꿔 돌려줄 때 바뀐다(진짜 값만 보여 줌)
  await expect.poll(sets).toEqual([{ path: P('look'), par: 'mono', value: true }])
  // 숫자 값 + 글자 값은 읽기 전용
  await canvas.locator('.react-flow__node', { hasText: 'amount' }).click()
  const amount = page.getByLabel('amount 매개변수')
  await expect(amount.getByLabel('Name 0 값')).toHaveCount(0)
  await amount.getByLabel('Value 0 값').fill('0.25')
  await amount.getByLabel('Value 0 값').press('Enter')
  await expect.poll(sets).toHaveLength(2)
  expect((await sets())[1]).toEqual({ path: P('amount'), par: 'value0', value: 0.25 })
  await send(snap(0.25, true)) // TD가 바꾼 뒤 새 구조
  await expect(amount.getByLabel('Value 0 값')).toHaveValue('0.25')
  // 앱 실행 취소: 나중 것(Value 0)부터 바꾸기 전 값으로
  const undoBtn = page.getByRole('button', { name: '실행 취소' })
  await expect(undoBtn).toHaveAttribute('title', 'TouchDesigner Value 0')
  await undoBtn.click()
  await expect.poll(sets).toHaveLength(3)
  expect((await sets())[2]).toEqual({ path: P('amount'), par: 'value0', value: 0.6 })
  await undoBtn.click()
  await expect.poll(sets).toHaveLength(4)
  expect((await sets())[3]).toEqual({ path: P('look'), par: 'mono', value: false })
  // 다시 실행: 가장 최근에 되돌린 것부터
  await page.getByRole('button', { name: '다시 실행' }).click()
  await expect.poll(sets).toHaveLength(5)
  expect((await sets())[4]).toEqual({ path: P('look'), par: 'mono', value: true })
})

test('A4 꽂기: 라이브러리의 TD 조각을 꽂으면 그 실제 구조를 TD로 보내고, 앱 실행 취소로 빼고 다시 실행으로 다시 꽂는다', async ({ page }) => {
  const P = (n: string) => `/cw_probe/${n}`
  const ops = [
    { path: P('turn'), name: 'turn', type: 'transformTOP', family: 'TOP', x: 220, y: 0, inputs: [P('look')], refs: [P('spin')], pars: [{ name: 'rotate', label: 'Rotate', value: 12, mode: 'expression', expr: "op('spin')[0] * 36" }] },
    { path: P('look'), name: 'look', type: 'noiseTOP', family: 'TOP', x: 0, y: 0, inputs: [], refs: [], pars: [{ name: 'mono', label: 'Monochrome', value: true, mode: 'constant' }] },
  ]
  const item = { id: 'ext-test-1', kind: 'external', source: 'td', name: 'turn (transformTOP)', nameEdited: false, folder: '', tags: ['TouchDesigner'], createdAt: 1, rootPath: P('turn'), ops, sockets: [{ kind: 'ref', from: P('spin'), to: P('turn') }] }
  const chop = { ...item, id: 'ext-test-2', name: 'amount (constantCHOP)', rootPath: P('amount'), ops: [{ path: P('amount'), name: 'amount', type: 'constantCHOP', family: 'CHOP', x: 0, y: 0, inputs: [], refs: [], pars: [] }], sockets: [] }
  await page.addInitScript(([lib]) => {
    const w = globalThis as unknown as { __calls: unknown[]; creativeConnections: unknown; localStorage: Storage }
    w.__calls = []
    if (!w.localStorage.getItem('cw.library.v1')) w.localStorage.setItem('cw.library.v1', lib)
    const no = () => Promise.reject(new Error('not in this test'))
    w.creativeConnections = Object.freeze({
      askLocalAI: no, sendOsc: no, blenderRequest: no,
      startTdPicture: () => Promise.resolve({ status: 'listening', port: 7421 }), stopTdPicture: () => Promise.resolve({ status: 'stopped' }),
      onTdFrame: () => () => undefined, onTdStructure: () => () => undefined, onTdThumb: () => () => undefined,
      tdPlug: (x: unknown) => { w.__calls.push(['plug', x]); return Promise.resolve({ status: 'applied' }) },
      tdUnplug: (x: unknown) => { w.__calls.push(['unplug', x]); return Promise.resolve({ status: 'applied' }) },
    })
  }, [JSON.stringify({ version: 1, items: [], externals: [item, chop] })])
  await page.goto('/?start=example')
  await page.getByRole('button', { name: '라이브러리', exact: true }).click()
  const drawer = page.getByRole('complementary', { name: '라이브러리' })
  const calls = () => page.evaluate(() => (globalThis as unknown as { __calls: [string, { id: string; root?: string; ops?: unknown[] }][] }).__calls)
  // CHOP으로 끝나는 조각은 결과 화면에 끼울 수 없다고 정직하게
  await drawer.getByRole('button', { name: 'amount (constantCHOP) TouchDesigner에 꽂기' }).click()
  await expect(page.getByRole('status').filter({ hasText: '그림(TOP)으로 끝나는 조각만' })).toBeVisible()
  expect(await calls()).toEqual([])
  // 그림 조각 꽂기: 실제 구조(식 포함)를 그대로 보낸다 — Q-18: 식이 있으면 TD에서 실행될 식을 먼저 보여 주고 확인
  await drawer.getByRole('button', { name: 'turn (transformTOP) TouchDesigner에 꽂기' }).click()
  const ask = page.getByRole('alertdialog', { name: 'TD에서 실행될 식 확인' })
  await expect(ask).toContainText("turn.rotate = op('spin')[0] * 36")
  await ask.getByRole('button', { name: '꽂지 않기' }).click()
  expect(await calls()).toEqual([]) // 확인 전에는 보내지 않음
  await drawer.getByRole('button', { name: 'turn (transformTOP) TouchDesigner에 꽂기' }).click()
  await ask.getByRole('button', { name: '확인했어요 · 꽂기' }).click()
  await expect(page.getByRole('status').filter({ hasText: '끼웠어요' })).toBeVisible()
  await expect.poll(calls).toHaveLength(1)
  const [kind, sent] = (await calls())[0]
  expect(kind).toBe('plug')
  expect(sent.root).toBe(P('turn'))
  expect(sent.ops).toEqual(ops)
  expect(sent.id).toMatch(/^ext-test-1-[\w]+$/)
  // 앱 실행 취소 = 빼기, 다시 실행 = 같은 것 다시 꽂기 (결과 화면엔 도구가 숨어 있으니 구조 화면에서)
  await page.screenshot({ path: 'test-results/a4-plug.png' })
  await drawer.getByRole('button', { name: '라이브러리 닫기' }).click()
  await page.getByRole('button', { name: '구조', exact: true }).click()
  const undoBtn = page.getByRole('button', { name: '실행 취소' })
  await expect(undoBtn).toHaveAttribute('title', 'TouchDesigner turn (transformTOP) 꽂기')
  await undoBtn.click()
  await expect.poll(calls).toHaveLength(2)
  expect((await calls())[1]).toEqual(['unplug', { id: sent.id }])
  await page.getByRole('button', { name: '다시 실행' }).click()
  await expect.poll(calls).toHaveLength(3)
  expect((await calls())[2]).toEqual(['plug', sent])
})

test('BIND-EDIT-01 채우기 고르기: TD 조각의 바깥 입력을 무엇으로 채울지 라이브러리에서 고르면 그대로 TD로 보내고, 되돌리기·다시 실행도 같은 채우기', async ({ page }) => {
  const P = (n: string) => `/cw_probe/${n}`
  const op = (name: string, type: string, inputs: string[] = []) => ({ path: P(name), name, type, family: 'TOP', x: 0, y: 0, inputs, refs: [], pars: [] as unknown[] })
  const item = { id: 'ext-bind-1', kind: 'external', source: 'td', name: 'turn (transformTOP)', nameEdited: false, folder: '', tags: ['TouchDesigner'], createdAt: 1, rootPath: P('turn'),
    ops: [op('turn', 'transformTOP', [P('look')])], sockets: [{ kind: 'input', from: P('look'), to: P('turn') }] }
  const live = { v: 1, root: P('out_picture'), ops: [op('out_picture', 'nullTOP', [P('turn')]), op('turn', 'transformTOP', [P('look')]), op('look', 'noiseTOP'), op('grain', 'noiseTOP'), op('plug_p_x', 'selectTOP')] }
  await page.addInitScript(([lib]) => {
    const w = globalThis as unknown as { __s?: (s: unknown) => void; __calls: unknown[]; creativeConnections: unknown; localStorage: Storage }
    w.__calls = []
    if (!w.localStorage.getItem('cw.library.v1')) w.localStorage.setItem('cw.library.v1', lib)
    const no = () => Promise.reject(new Error('not in this test'))
    w.creativeConnections = Object.freeze({
      askLocalAI: no, sendOsc: no, blenderRequest: no,
      startTdPicture: () => Promise.resolve({ status: 'listening', port: 7421 }), stopTdPicture: () => Promise.resolve({ status: 'stopped' }),
      onTdFrame: () => () => undefined, onTdThumb: () => () => undefined,
      onTdStructure: (cb: (s: unknown) => void) => { w.__s = cb; return () => undefined },
      tdPlug: (x: unknown) => { w.__calls.push(['plug', x]); return Promise.resolve({ status: 'applied' }) },
      tdUnplug: (x: unknown) => { w.__calls.push(['unplug', x]); return Promise.resolve({ status: 'applied' }) },
    })
  }, [JSON.stringify({ version: 1, items: [], externals: [item] })])
  await page.goto('/?start=example')
  await expect.poll(() => page.evaluate(() => typeof (globalThis as unknown as { __s?: unknown }).__s)).toBe('function')
  await page.evaluate((s) => (globalThis as unknown as { __s: (s: unknown) => void }).__s(s), live)
  await page.getByRole('button', { name: '라이브러리', exact: true }).click()
  const drawer = page.getByRole('complementary', { name: '라이브러리' })
  const fid = drawer.getByRole('region', { name: '외부 조각' }).locator('details.library-fidelity')
  await fid.locator('summary').click()
  const needs = fid.getByRole('list', { name: '이 조각이 바깥에 요구하는 것' })
  await expect(needs).toContainText('turn의 입력 ← /cw_probe/look → 지금 결과(우리 out_picture 앞)') // 처음 정한 대로
  const pick = fid.getByRole('combobox', { name: 'turn의 입력 ← /cw_probe/look 채우기' })
  // 고를 수 있는 것: 처음 정한 대로·지금 결과·원래 자리·비워 두기·지금 구조의 다른 그림 단계 — 우리 출력 줄(out_picture·plug_)은 없음
  await expect(pick.locator('option')).toHaveText(['처음 정한 대로', '지금 결과', '원래 자리 /cw_probe/look', '비워 두기', 'grain (/cw_probe/grain)'])
  await pick.selectOption(P('grain'))
  await expect(needs).toContainText('→ /cw_probe/grain(사람이 고름, 지금 있음)')
  await page.screenshot({ path: 'test-results/bind-edit.png' })
  const calls = () => page.evaluate(() => (globalThis as unknown as { __calls: [string, Record<string, unknown>][] }).__calls)
  await drawer.getByRole('button', { name: 'turn (transformTOP) TouchDesigner에 꽂기' }).click()
  await expect.poll(calls).toHaveLength(1)
  const [, sent] = (await calls())[0]!
  expect(sent.bind).toEqual({ [`${P('turn')}|0`]: P('grain') })
  await drawer.getByRole('button', { name: '라이브러리 닫기' }).click()
  await page.getByRole('button', { name: '구조', exact: true }).click()
  await page.getByRole('button', { name: '실행 취소' }).click()
  await expect.poll(calls).toHaveLength(2)
  await page.getByRole('button', { name: '다시 실행' }).click()
  await expect.poll(calls).toHaveLength(3)
  expect((await calls())[2]).toEqual(['plug', sent]) // 같은 채우기로 다시
})

test('A5 여기서부터 다시: TD 구조의 시간 기록에서 지난 순간을 골라 그 값으로 복사본을 만들고, 결과 화면에서 번갈아 보며, 실행 취소로 지운다', async ({ page }) => {
  await page.addInitScript(() => {
    const w = globalThis as unknown as { __s?: (s: unknown) => void; __calls: unknown[]; creativeConnections: unknown }
    w.__calls = []
    const no = () => Promise.reject(new Error('not in this test'))
    w.creativeConnections = Object.freeze({
      askLocalAI: no, sendOsc: no, blenderRequest: no,
      startTdPicture: () => Promise.resolve({ status: 'listening', port: 7421 }), stopTdPicture: () => Promise.resolve({ status: 'stopped' }),
      onTdFrame: () => () => undefined, onTdThumb: () => () => undefined,
      onTdStructure: (cb: (s: unknown) => void) => { w.__s = cb; return () => undefined },
      tdView: (x: unknown) => { w.__calls.push(['view', x]); return Promise.resolve({ status: 'sent' }) },
      tdBranch: (x: unknown) => { w.__calls.push(['branch', x]); return Promise.resolve({ status: 'applied' }) },
      tdUnbranch: (x: unknown) => { w.__calls.push(['unbranch', x]); return Promise.resolve({ status: 'applied' }) },
    })
  })
  await page.goto('/?start=example')
  await page.getByRole('button', { name: '구조', exact: true }).click()
  const P = (n: string) => `/cw_probe/${n}`
  const snap = (rotate: number) => ({ v: 1, root: P('out_picture'), ops: [
    { path: P('out_picture'), name: 'out_picture', type: 'nullTOP', family: 'TOP', x: 200, y: 0, inputs: [P('turn')], refs: [], pars: [] },
    { path: P('turn'), name: 'turn', type: 'transformTOP', family: 'TOP', x: 0, y: 0, inputs: [], refs: [], pars: [{ name: 'rotate', label: 'Rotate', value: rotate, mode: 'constant' }] },
  ] })
  const send = (s: unknown) => page.evaluate((x) => (globalThis as unknown as { __s: (s: unknown) => void }).__s(x), s)
  await send(snap(3)); await send(snap(7)); await send(snap(10))
  await page.getByRole('navigation', { name: '구조 고르기' }).getByRole('button', { name: /TouchDesigner 실제 구조/ }).click()
  const bar = page.getByLabel('TouchDesigner 시간 기록')
  await expect(bar).toContainText('지금 · 기록 3개')
  const calls = () => page.evaluate(() => (globalThis as unknown as { __calls: [string, { id?: string; ops?: { pars: { value: unknown }[] }[]; path?: string | null }][] }).__calls.filter((c) => c[0] !== 'view' || c[1].path !== null))
  // 가장 처음 순간(rotate 3)을 골라 복사본
  await bar.getByRole('slider', { name: '기록된 순간' }).focus(); await page.keyboard.press('Home')
  await expect(bar).toContainText('초 전 · 기록 3개')
  await bar.getByRole('button', { name: '이 순간부터 다시 · 복사본으로' }).click()
  await expect(bar).toContainText('복사본을 만들었어요')
  await expect.poll(calls).toHaveLength(1)
  const [kind, sent] = (await calls())[0]
  expect(kind).toBe('branch')
  expect(sent.ops![1]!.pars[0]!.value).toBe(3) // 그 순간의 값
  // 결과 화면에서 복사본 ↔ 원래 번갈아 보기
  await bar.getByRole('button', { name: '결과 화면에서 이 복사본 보기' }).click()
  const root = `/cw_versions/v_${sent.id}/out_picture`
  await expect.poll(calls).toContainEqual(['view', { path: root }])
  await send(snap(11)) // 새 구조가 와도 복사본 보기는 유지
  await expect(bar.getByRole('button', { name: '원래 결과 보기' })).toBeVisible()
  await page.screenshot({ path: 'test-results/a5-branch.png' })
  // 실행 취소 = 복사본 지우기(보던 중이면 원래 결과로)
  const undoBtn = page.getByRole('button', { name: '실행 취소' })
  await expect(undoBtn).toHaveAttribute('title', /부터 다시$/)
  await undoBtn.click()
  await expect.poll(calls).toContainEqual(['unbranch', { id: sent.id }])
  await expect(bar.getByRole('list', { name: 'TD 복사본' })).toHaveCount(0)
  const all = await page.evaluate(() => (globalThis as unknown as { __calls: [string, { path?: string | null }][] }).__calls)
  expect(all.slice(-2)).toEqual([['unbranch', { id: sent.id }], ['view', { path: null }]])
})

test('A4 Blender 꽂기: 모디파이어 조각을 장면의 다른 물체에 새 물체로 꽂고(원래 물체 그대로), 실행 취소로 뺀다', async ({ page }) => {
  const mod = (path: string, name: string, type: string, x: number, inputs: string[], pars: unknown[] = []) => ({ path, name, type, family: 'MOD', x, y: 0, inputs, refs: [], pars })
  const ops = [mod('/Cube.001/Wave_1', 'Wave 1', 'WAVE', 440, ['/Cube.001/Subdivision'], [{ name: 'height', label: 'Height', value: 0.8, mode: 'constant' }]), mod('/Cube.001/Subdivision', 'Subdivision', 'SUBSURF', 220, ['/Cube.001'], [{ name: 'levels', label: 'Levels', value: 3, mode: 'constant' }])]
  const item = { id: 'ext-bl-1', kind: 'external', source: 'blender', name: 'Wave 1 (WAVE)', nameEdited: false, folder: '', tags: ['Blender'], createdAt: 1, rootPath: '/Cube.001/Wave_1', ops, sockets: [{ kind: 'input', from: '/Cube.001', to: '/Cube.001/Subdivision' }] }
  // PLUG-HONEST: 물체만 뜯은 조각(결과에서 물체 줄을 뜯은 것 — 실기기 11-12)은 꽂을 모디파이어가 없다
  const bare = { id: 'ext-bl-2', kind: 'external', source: 'blender', name: 'Cube (MESH)', nameEdited: false, folder: '', tags: ['Blender'], createdAt: 2, rootPath: '/Cube', ops: [{ path: '/Cube', name: 'Cube', type: 'MESH', family: 'OBJ', x: 0, y: 0, inputs: [], refs: [], pars: [] }], sockets: [] }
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
  }, [JSON.stringify({ version: 1, items: [], externals: [item, bare] })])
  await page.goto('/?start=example')
  await page.getByRole('button', { name: '라이브러리', exact: true }).click()
  const drawer = page.getByRole('complementary', { name: '라이브러리' })
  // 장면을 받기 전에는 꽂을 물체를 고를 수 없으니 단추가 없다
  await expect(drawer.getByRole('button', { name: 'Wave 1 (WAVE) Blender에 꽂기' })).toHaveCount(0)
  const o = (path: string, name: string) => ({ path, name, type: 'MESH', family: 'OBJ', x: 0, y: 0, inputs: [], refs: [], pars: [] })
  await page.evaluate((s) => (globalThis as unknown as { __bs: (s: unknown) => void }).__bs(s), { v: 1, root: '/Scene', ops: [o('/Cube.001', 'Cube.001'), o('/Sphere', 'Sphere'), { path: '/Scene', name: 'Scene', type: 'SCENE', family: 'COMP', x: 0, y: 0, inputs: [], refs: [], pars: [] }] })
  await expect(drawer.getByRole('button', { name: 'Cube (MESH) Blender에 꽂기' })).toHaveCount(0) // 고른 뒤에 거절하지 않고 처음부터 이유
  await expect(drawer.getByTestId('library-ext-noplug')).toHaveText('물체만 · 꽂을 모디파이어 없음')
  await drawer.getByRole('button', { name: 'Wave 1 (WAVE) Blender에 꽂기' }).click()
  const pick = drawer.getByRole('group', { name: 'Wave 1 (WAVE) 꽂을 물체' })
  await expect(pick.getByLabel('꽂을 물체')).toHaveValue('Cube.001') // 기본 = 원래 붙어 있던 물체
  await pick.getByLabel('꽂을 물체').selectOption('Sphere')
  await page.screenshot({ path: 'test-results/a4-blender-plug.png' })
  await pick.getByRole('button', { name: '이 물체에 꽂기' }).click()
  await expect(page.getByRole('status').filter({ hasText: 'Sphere의 모양에 새 물체로 꽂았어요' })).toBeVisible()
  const calls = () => page.evaluate(() => (globalThis as unknown as { __calls: [string, { id: string; target?: string; ops?: unknown[] }][] }).__calls)
  await expect.poll(calls).toHaveLength(1)
  const [kind, sent] = (await calls())[0]!
  expect(kind).toBe('plug'); expect(sent.target).toBe('Sphere'); expect(sent.ops).toEqual(ops)
  await drawer.getByRole('button', { name: '라이브러리 닫기' }).click()
  await page.getByRole('button', { name: '구조', exact: true }).click()
  const undoBtn = page.getByRole('button', { name: '실행 취소' })
  await expect(undoBtn).toHaveAttribute('title', 'Blender Wave 1 (WAVE) → Sphere 꽂기')
  await undoBtn.click()
  await expect.poll(calls).toContainEqual(['unplug', { id: sent.id }])
})

test('A5 Blender 여기서부터 다시: 지난 순간의 값으로 물체 복사본을 원래 옆에 만들고, 실행 취소로 지운다', async ({ page }) => {
  await page.addInitScript(() => {
    const w = globalThis as unknown as { __bs?: (s: unknown) => void; __calls: unknown[]; creativeConnections: unknown }
    w.__calls = []
    const no = () => Promise.reject(new Error('not in this test'))
    w.creativeConnections = Object.freeze({
      askLocalAI: no, sendOsc: no, blenderRequest: no,
      startBlenderPicture: () => Promise.resolve({ status: 'listening', port: 7422 }), stopBlenderPicture: () => Promise.resolve({ status: 'stopped' }),
      onBlenderFrame: () => () => undefined,
      onBlenderStructure: (cb: (s: unknown) => void) => { w.__bs = cb; return () => undefined },
      blenderBranch: (x: unknown) => { w.__calls.push(['branch', x]); return Promise.resolve({ status: 'applied' }) },
      blenderUnbranch: (x: unknown) => { w.__calls.push(['unbranch', x]); return Promise.resolve({ status: 'applied' }) },
    })
  })
  await page.goto('/?start=example')
  await page.getByRole('button', { name: '구조', exact: true }).click()
  const scene = (loc: string) => ({ v: 1, root: '/Scene', ops: [
    { path: '/Cube', name: 'Cube', type: 'MESH', family: 'OBJ', x: 0, y: 0, inputs: [], refs: [], pars: [{ name: 'location', label: 'Location', value: loc, mode: 'constant' }] },
    { path: '/Scene', name: 'Scene', type: 'SCENE', family: 'COMP', x: 220, y: 0, inputs: ['/Cube'], refs: [], pars: [] },
  ] })
  const send = (s: unknown) => page.evaluate((x) => (globalThis as unknown as { __bs: (s: unknown) => void }).__bs(x), s)
  await send(scene('1, 2, 3')); await send(scene('9, 9, 9'))
  await page.getByRole('navigation', { name: '구조 고르기' }).getByRole('button', { name: 'Blender 실제 구조' }).click()
  const bar = page.getByLabel('Blender 시간 기록')
  await bar.getByRole('slider', { name: '기록된 순간' }).focus(); await page.keyboard.press('Home')
  await bar.getByRole('button', { name: '이 순간부터 다시 · 복사본으로' }).click()
  await expect(bar).toContainText('물체 복사본을 원래 옆에 만들었어요')
  const calls = () => page.evaluate(() => (globalThis as unknown as { __calls: [string, { id: string; ops?: { pars: { value: unknown }[] }[] }][] }).__calls)
  await expect.poll(calls).toHaveLength(1)
  const [kind, sent] = (await calls())[0]!
  expect(kind).toBe('branch'); expect(sent.ops![0]!.pars[0]!.value).toBe('1, 2, 3')
  await expect(bar.getByRole('list', { name: 'Blender 복사본' })).toContainText('원래 오른쪽에 나란히')
  await expect(bar.getByRole('button', { name: /결과 화면에서/ })).toHaveCount(0) // Blender는 한 화면에 나란히라 전환 없음
  await page.getByRole('button', { name: '실행 취소' }).click()
  await expect.poll(calls).toContainEqual(['unbranch', { id: sent.id }])
  await expect(bar.getByRole('list', { name: 'Blender 복사본' })).toHaveCount(0)
})

test('EXT-ACK-01/UNDO-01: TD가 거절하면 기록하지 않고 이유를 보이며, 답이 없으면 "확인 안 됨"으로 남겼다가 새 구조에서 값이 보이면 확인되고, 되돌리기가 거절되면 기록은 그대로', async ({ page }) => {
  await page.addInitScript(() => {
    const w = globalThis as unknown as { __s?: (s: unknown) => void; __answer: string; __sets: unknown[]; creativeConnections: unknown }
    w.__answer = 'rejected'; w.__sets = []
    const no = () => Promise.reject(new Error('not in this test'))
    w.creativeConnections = Object.freeze({
      askLocalAI: no, sendOsc: no, blenderRequest: no,
      startTdPicture: () => Promise.resolve({ status: 'listening', port: 7421 }), stopTdPicture: () => Promise.resolve({ status: 'stopped' }),
      onTdFrame: () => () => undefined, onTdThumb: () => () => undefined,
      onTdStructure: (cb: (s: unknown) => void) => { w.__s = cb; return () => undefined },
      tdView: () => Promise.resolve({ status: 'sent' }),
      tdSet: (x: unknown) => { w.__sets.push(x); return Promise.resolve(w.__answer === 'rejected' ? { status: 'rejected', detail: 'TouchDesigner kept a different value (1.0), e.g. the parameter clamps its range' } : { status: w.__answer, detail: w.__answer === 'unknown' ? 'TouchDesigner가 3초 안에 답하지 않았어요' : '' }) },
    })
  })
  await page.goto('/?start=example')
  await page.getByRole('button', { name: '구조', exact: true }).click()
  const snap = (value0: number) => ({ v: 1, root: '/cw_probe/amount', ops: [{ path: '/cw_probe/amount', name: 'amount', type: 'constantCHOP', family: 'CHOP', x: 0, y: 0, inputs: [], refs: [], pars: [{ name: 'value0', label: 'Value 0', value: value0, mode: 'constant' }] }] })
  const send = (s: unknown) => page.evaluate((x) => (globalThis as unknown as { __s: (s: unknown) => void }).__s(x), s)
  const answer = (a: string) => page.evaluate((a) => { (globalThis as unknown as { __answer: string }).__answer = a }, a)
  await send(snap(0.6))
  await page.getByRole('navigation', { name: '구조 고르기' }).getByRole('button', { name: /TouchDesigner 실제 구조/ }).click()
  await page.getByTestId('td-structure-canvas').locator('.react-flow__node', { hasText: 'amount' }).click()
  const panel = page.getByLabel('amount 매개변수'), field = panel.getByLabel('Value 0 값')
  const undoBtn = page.getByRole('button', { name: '실행 취소' })
  await expect(undoBtn).toBeDisabled()
  // 1) 거절 → 기록 없음 + 이유
  await field.fill('5'); await field.press('Enter')
  await expect(panel).toContainText('TouchDesigner가 거절했어요: TouchDesigner kept a different value')
  await expect(undoBtn).toBeDisabled()
  // 2) 답 없음 → "확인 안 됨"으로 남김(성공이라 말하지 않음)
  await answer('unknown')
  await field.fill('0.25'); await field.press('Enter')
  await expect(panel).toContainText('결과 불명: TouchDesigner가 3초 안에 답하지 않았어요')
  await expect(undoBtn).toHaveAttribute('title', 'TouchDesigner Value 0 (적용 확인 안 됨)')
  // 새 구조에서 바꾼 값이 보이면 확인됨으로 정리
  await send(snap(0.25))
  await expect(undoBtn).toHaveAttribute('title', 'TouchDesigner Value 0')
  // 3) 되돌리기를 TD가 거절 → 기록은 그대로(되돌렸다고 하지 않음)
  await answer('rejected')
  await undoBtn.click()
  await expect(page.getByRole('alert')).toContainText('실행 취소: Value 0 못 했어요')
  await expect(undoBtn).toHaveAttribute('title', 'TouchDesigner Value 0')
  // 4) 되돌리기 적용됨 → 기록이 다시 실행 쪽으로
  await answer('applied')
  await undoBtn.click()
  // Q-01 전제 조건: 되돌리기는 "우리가 넣은 값(0.25)이 지금 그대로일 때만" 바꾸기 전 값(0.6)으로
  await expect.poll(() => page.evaluate(() => (globalThis as unknown as { __sets: unknown[] }).__sets.at(-1))).toEqual({ path: '/cw_probe/amount', par: 'value0', value: 0.6, confirm: true, expect: 0.25 })
  await expect(undoBtn).toBeDisabled()
  await expect(page.getByRole('button', { name: '다시 실행' })).toBeEnabled()
})
