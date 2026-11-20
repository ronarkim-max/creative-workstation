import { test, expect } from './fixtures.ts'
import { recordedAtLeast } from './wait.ts'
test.use({ outsideBlender: true }) // BLEND-ALL-01: 이 파일은 따로 설치한 Blender 다리 길을 본다(기본 꺼짐 — 사람이 켠 것과 같게)

// 외부 프로그램의 실제 화면·실제 구조 보기 — 예전 loop.spec.ts(2776줄)를 주제별로 나눈 것 중 하나(시험 내용·이름 그대로, STRUCT-WIRING-01)

test('TouchDesigner 실제 화면: 프레임이 오는 동안 MOCK을 덮고, MOCK 위 고르기를 막고, 끊기면 다시 기다린다 (VISUAL-01)', { tag: '@realtime' }, async ({ page }) => {
  await page.goto('/?start=example')
  const stage = page.getByRole('region', { name: '결과 전용 화면' })
  const status = stage.getByRole('status', { name: 'TouchDesigner 화면 상태' })
  // 연결 다리가 없는 브라우저: 임시 MOCK이라고 정직하게 말한다
  await expect(status).toHaveAttribute('data-status', 'unavailable')

  await page.addInitScript(() => {
    const w = globalThis as unknown as { __frame?: (b: Uint8Array) => void; __pictureStops: number; creativeConnections: unknown }
    w.__pictureStops = 0
    const no = () => Promise.reject(new Error('not in this test'))
    w.creativeConnections = Object.freeze({
      askLocalAI: no, sendOsc: no, blenderRequest: no,
      startTdPicture: () => Promise.resolve({ status: 'listening', port: 7421 }),
      stopTdPicture: () => { w.__pictureStops++; return Promise.resolve({ status: 'stopped' }) },
      onTdFrame: (cb: (b: Uint8Array) => void) => { w.__frame = cb; return () => { w.__frame = undefined } },
    })
  })
  await page.reload(); await recordedAtLeast(page, 0.8)
  const mock = page.getByTestId('clean-result-canvas'), picture = page.getByTestId('td-picture')
  await expect(status).toHaveAttribute('data-status', 'waiting')
  await expect(status).toContainText('지금 보이는 건 앱 그림(궤도 입자 · 연결대로)')
  // 11-19 PC: 오른쪽 위는 짧은 칩 하나 — 긴 이유는 칩을 눌러야 펼침(글은 남아 있음)
  const chip = status.getByTestId('td-picture-chip')
  await expect(chip).toHaveText('TD … 기다림')
  await expect(status.getByTestId('td-picture-detail')).toBeHidden()
  await chip.click()
  await expect(chip).toHaveAttribute('aria-expanded', 'true')
  await expect(status.getByTestId('td-picture-detail')).toBeVisible()
  await expect(status.getByTestId('td-picture-detail')).toContainText('TouchDesigner 화면 기다리는 중(127.0.0.1:7421)')
  await expect(picture).toBeHidden()

  // TD처럼 빨간 640x360 JPEG를 초당 30장 보낸다 (실제 JPEG 인코딩)
  const pump = (ms: number, broken = false) => page.evaluate(async ({ ms, broken }) => {
    type Canvas = { width: number; height: number; getContext(k: '2d'): { fillStyle: string; fillRect(x: number, y: number, w: number, h: number): void }; toBlob(cb: (b: Blob | null) => void, type: string, q: number): void }
    const c = (globalThis as unknown as { document: { createElement(t: 'canvas'): Canvas } }).document.createElement('canvas'); c.width = 640; c.height = 360
    const g = c.getContext('2d'); g.fillStyle = '#ff0000'; g.fillRect(0, 0, 640, 360)
    const blob = await new Promise<Blob>((ok) => c.toBlob((b: Blob | null) => ok(b!), 'image/jpeg', 0.8))
    const bytes = broken ? new Uint8Array([0xff, 0xd8, 0xff, 1, 2, 3, 0xff, 0xd9]) : new Uint8Array(await blob.arrayBuffer())
    const end = performance.now() + ms
    while (performance.now() < end) { (globalThis as unknown as { __frame?: (b: Uint8Array) => void }).__frame?.(bytes); await new Promise((r) => setTimeout(r, 33)) }
  }, { ms, broken })

  await pump(400, true) // 깨진 그림은 보여 주는 중으로 치지 않는다
  await expect(status).toHaveAttribute('data-status', 'waiting')

  const pumping = pump(2500)
  await expect(status).toHaveAttribute('data-status', 'showing')
  await expect(picture).toBeVisible()
  await expect(picture).toHaveAttribute('data-frame-size', '640x360')
  await expect(mock).toHaveAttribute('data-external', 'true')
  await expect(stage.getByText('앱 그림: 궤도 입자')).toHaveCount(0)
  // PK-07(총괄 통합 2026-11-09): TD 화면 위 누름은 이제 TD에 묻는다(읽기만) — 옛 "고를 수 없어요" 문장은 사실이 아니게 됨
  await expect(page.getByText('TD 화면을 눌러 그 점을 만든 실제 TD 단계 보기(읽기만)', { exact: false })).toBeVisible()
  const red = await picture.evaluate((node) => {
    const el = node as unknown as { width: number; height: number; getContext(k: '2d'): { getImageData(x: number, y: number, w: number, h: number): { data: Uint8ClampedArray } } }
    const d = el.getContext('2d').getImageData(el.width >> 1, el.height >> 1, 1, 1).data; return [d[0]!, d[1]!, d[2]!]
  })
  expect(red[0]).toBeGreaterThan(200); expect(red[1]).toBeLessThan(60); expect(red[2]).toBeLessThan(60)
  await expect.poll(async () => Number(await picture.getAttribute('data-fps')), { timeout: 5000, message: 'TD 그림 초당 장 수' }).toBeGreaterThan(15)
  expect(Number(await picture.getAttribute('data-fps'))).toBeGreaterThan(15)
  await page.screenshot({ path: 'test-results/td-picture.png' })
  // MOCK 위에서 고르기 시도: 아무것도 골라지지 않는다
  const box = (await stage.boundingBox())!
  await page.mouse.move(box.x + 60, box.y + 60); await page.mouse.down(); await page.mouse.move(box.x + 300, box.y + 250, { steps: 5 }); await page.mouse.up()
  await expect(page.getByRole('complementary', { name: '고른 물체' })).toHaveCount(0)
  await pumping

  // 끊기면 1.5초 뒤 다시 기다리는 상태, MOCK이 다시 보인다
  await expect(status).toHaveAttribute('data-status', 'waiting', { timeout: 4000 })
  await expect(picture).toBeHidden()
  await expect(mock).not.toHaveAttribute('data-external', 'true')
})

test('TouchDesigner 실제 구조: 받으면 구조 자리에 "TouchDesigner 구조" 탭이 생기고, OP를 고르면 매개변수·식과 그것을 만드는 구조가 보인다', async ({ page }) => {
  await page.addInitScript(() => {
    const w = globalThis as unknown as { __structure?: (s: unknown) => void; creativeConnections: unknown }
    const no = () => Promise.reject(new Error('not in this test'))
    w.creativeConnections = Object.freeze({
      askLocalAI: no, sendOsc: no, blenderRequest: no,
      startTdPicture: () => Promise.resolve({ status: 'listening', port: 7421 }), stopTdPicture: () => Promise.resolve({ status: 'stopped' }),
      onTdFrame: () => () => undefined,
      onTdStructure: (cb: (s: unknown) => void) => { w.__structure = cb; return () => { w.__structure = undefined } },
      onTdThumb: (cb: (t: unknown) => void) => { (w as unknown as { __thumb: (t: unknown) => void }).__thumb = cb; return () => undefined },
      tdView: (x: { path: string | null }) => { ((w as unknown as { __views: unknown[] }).__views ??= []).push(x.path); return Promise.resolve({ status: 'sent', path: x.path }) },
    })
  })
  await page.goto('/?start=example')
  await page.getByRole('button', { name: '구조', exact: true }).click()
  await expect(page.getByRole('navigation', { name: '구조 고르기' })).toHaveCount(0) // 아직 TD 구조 없음: 탭도 없음
  const P = (n: string) => `/cw_probe/${n}`
  const op = (name: string, type: string, family: string, x: number, y: number, inputs: string[], refs: string[], pars: unknown[]) => ({ path: P(name), name, type, family, x, y, inputs: inputs.map(P), refs: refs.map(P), pars })
  await page.evaluate((s) => (globalThis as unknown as { __structure: (s: unknown) => void }).__structure(s), { v: 1, root: P('out_picture'), ops: [
    op('out_picture', 'nullTOP', 'TOP', 440, -260, ['turn'], [], []),
    op('turn', 'transformTOP', 'TOP', 220, -260, ['look'], ['spin'], [{ name: 'rotate', label: 'Rotate', value: 12.5, mode: 'expression', expr: "op('spin')[0] * 36" }, { name: 'extend', label: 'Extend', value: 'mirror', mode: 'constant' }]),
    op('look', 'noiseTOP', 'TOP', 0, -260, [], ['amount'], [{ name: 'period', label: 'Period', value: 2.04, mode: 'expression', expr: "0.6 + 2.4 * op('amount')[0]" }]),
    op('spin', 'speedCHOP', 'CHOP', 440, 0, ['motion'], [], []),
    op('amount', 'constantCHOP', 'CHOP', 0, 0, [], [], [{ name: 'value0', label: 'Value 0', value: 0.6, mode: 'constant' }]),
    op('motion', 'constantCHOP', 'CHOP', 220, 0, [], [], []),
  ] })
  const tabs = page.getByRole('navigation', { name: '구조 고르기' })
  await expect(tabs).toBeVisible()
  await tabs.getByRole('button', { name: /TouchDesigner 실제 구조/ }).click()
  const canvas = page.getByTestId('td-structure-canvas')
  await expect(canvas).toHaveAttribute('data-op-count', '6')
  await expect(canvas.locator('.react-flow__node')).toHaveCount(6)
  await expect(canvas.locator('.react-flow__edge')).toHaveCount(5) // 연결 3 + 식 참조 2
  // EDGE-HALO(real-app 2026-11-07): 선 모양 규칙이 잡기용 투명 굵은 길(interaction)까지 칠해 식 참조 선이 굵은 띠로 보였다
  expect(await canvas.locator('.td-ref-edge .react-flow__edge-interaction').first().evaluate((el) => (globalThis as unknown as { getComputedStyle(e: unknown): { strokeOpacity: string } }).getComputedStyle(el).strokeOpacity)).toBe('0')
  // 각 TOP이 지금 실제로 그리는 그림(작은 그림)이 OP 카드에 보인다
  await page.evaluate(async () => {
    type Canvas = { width: number; height: number; getContext(k: '2d'): { fillStyle: string; fillRect(x: number, y: number, w: number, h: number): void }; toBlob(cb: (b: Blob | null) => void, type: string, q: number): void }
    const c = (globalThis as unknown as { document: { createElement(t: 'canvas'): Canvas } }).document.createElement('canvas'); c.width = 160; c.height = 90
    const g = c.getContext('2d'); g.fillStyle = '#00ff00'; g.fillRect(0, 0, 160, 90)
    const blob = await new Promise<Blob>((ok) => c.toBlob((b: Blob | null) => ok(b!), 'image/jpeg', 0.8))
    ;(globalThis as unknown as { __thumb: (t: unknown) => void }).__thumb({ path: '/cw_probe/look', jpeg: new Uint8Array(await blob.arrayBuffer()) })
  })
  const thumb = canvas.locator('.react-flow__node', { hasText: 'look' }).getByRole('img', { name: 'look가 지금 그리는 그림' })
  await expect(thumb).toBeVisible()
  await expect.poll(() => thumb.evaluate((el) => (el as unknown as { naturalWidth: number }).naturalWidth)).toBe(160)
  await canvas.locator('.react-flow__node', { hasText: 'turn' }).click()
  const params = page.getByLabel('turn 매개변수')
  await expect(params).toContainText("op('spin')[0] * 36")
  await expect(params).toContainText('mirror')
  await expect(params.getByRole('button', { name: '라이브러리로 뜯기' })).toBeVisible()
  await expect(canvas.locator('.react-flow__node.dependency-node')).toHaveCount(5) // turn을 만드는 것: turn·look·amount·spin·motion (out_picture는 아님)
  await page.screenshot({ path: 'test-results/td-structure.png' })
  // UX-MULTISELECT(TD 구조): Ctrl+클릭 = 위쪽 단계를 함께 뜯을 것에 더하기/빼기, 아래쪽 단계를 누르면 그것이 새 기준
  await canvas.locator('.react-flow__node', { hasText: 'look' }).click({ modifiers: ['Control'] })
  await expect(params.getByRole('checkbox', { name: /look/ })).toBeChecked()
  await expect(canvas.locator('.react-flow__node.selected')).toHaveCount(2)
  await canvas.locator('.react-flow__node', { hasText: 'look' }).click({ modifiers: ['Control'] })
  await expect(params.getByRole('checkbox', { name: /look/ })).not.toBeChecked()
  await canvas.locator('.react-flow__node', { hasText: 'look' }).click({ modifiers: ['Shift'] })
  await canvas.locator('.react-flow__node', { hasText: 'out_picture' }).click({ modifiers: ['Control'] })
  const outParams = page.getByLabel('out_picture 매개변수')
  await expect(outParams.getByRole('checkbox', { name: /turn/ })).toBeChecked()
  await expect(outParams.getByRole('checkbox', { name: /look/ })).toBeChecked()
  await expect(outParams.getByRole('checkbox', { name: /spin/ })).not.toBeChecked()
  await expect(canvas.locator('.react-flow__node.selected')).toHaveCount(3)
  await canvas.locator('.react-flow__node', { hasText: 'turn' }).click() // 그냥 클릭 = 하나만
  await expect(canvas.locator('.react-flow__node.selected')).toHaveCount(1)
  await canvas.locator('.react-flow__node', { hasText: 'amount' }).click()
  await canvas.locator('.react-flow__node', { hasText: 'motion' }).click({ modifiers: ['Control'] }) // amount를 만드는 흐름에 없음
  await expect(page.getByLabel('amount 매개변수')).toContainText('한 조각으로 함께 뜯을 수 없어요')
  await canvas.locator('.react-flow__node', { hasText: 'turn' }).click()
  // 이 단계를 결과 화면에서 보기 → TD에 그 경로만 요청, 카드 표시가 옮겨 감, 원래 결과로 돌아가기
  const views = () => page.evaluate(() => (globalThis as unknown as { __views?: unknown[] }).__views ?? [])
  await params.getByRole('button', { name: '결과 화면에서 이 단계 보기' }).click()
  await expect.poll(views).toEqual(['/cw_probe/turn'])
  await expect(canvas.locator('.react-flow__node', { hasText: 'turn' }).locator('.td-root')).toHaveCount(1)
  await expect(canvas.locator('.react-flow__node', { hasText: 'out_picture' }).locator('.td-root')).toHaveCount(0)
  await expect(params).toContainText('지금 결과 화면에 이 단계가 보여요')
  await canvas.locator('.react-flow__node', { hasText: 'amount' }).click() // CHOP: 화면에 보일 수 없으니 보기 단추 없음
  await expect(page.getByLabel('amount 매개변수').getByRole('button', { name: '결과 화면에서 이 단계 보기' })).toHaveCount(0)
  await page.getByLabel('amount 매개변수').getByRole('button', { name: '원래 결과로 돌아가기' }).click()
  await expect.poll(views).toEqual(['/cw_probe/turn', null])
  // 우리 구조로 돌아가면 우리 그래프가 그대로 있다
  await tabs.getByRole('button', { name: '우리 구조' }).click()
  await expect(page.getByTestId('structure-canvas').locator('.react-flow__node')).toHaveCount(5)
})

test('PICTURE-BADGE-WRONG(real-app): TD 결과 안에 Blender 화면이 합쳐지면 제목 줄이 그렇다고 말한다', async ({ page }) => {
  await page.addInitScript(() => {
    const w = globalThis as unknown as { __td?: (b: Uint8Array) => void; __bl?: (f: unknown) => void; __s?: (s: unknown) => void; creativeConnections: unknown }
    const no = () => Promise.reject(new Error('not in this test'))
    w.creativeConnections = Object.freeze({
      askLocalAI: no, sendOsc: no, blenderRequest: no,
      startTdPicture: () => Promise.resolve({ status: 'listening', port: 7421 }), stopTdPicture: () => Promise.resolve({ status: 'stopped' }),
      onTdFrame: (cb: (b: Uint8Array) => void) => { w.__td = cb; return () => { w.__td = undefined } },
      onTdStructure: (cb: (s: unknown) => void) => { w.__s = cb; return () => undefined },
      startBlenderPicture: () => Promise.resolve({ status: 'listening', port: 7422 }), stopBlenderPicture: () => Promise.resolve({ status: 'stopped' }),
      onBlenderFrame: (cb: (f: unknown) => void) => { w.__bl = cb; return () => { w.__bl = undefined } },
      blenderToTd: (x: { on: boolean }) => Promise.resolve({ on: x.on, sent: 0, dropped: 0 }),
    })
  })
  await page.goto('/?start=example'); await recordedAtLeast(page, 0.5)
  await page.evaluate(() => (globalThis as unknown as { __s: (s: unknown) => void }).__s({ v: 1, root: '/cw_probe/out_picture', ops: [
    { path: '/cw_probe/out_picture', name: 'out_picture', type: 'nullTOP', family: 'TOP', x: 400, y: 0, inputs: ['/cw_probe/combine'], refs: [], pars: [] },
    { path: '/cw_probe/combine', name: 'combine', type: 'compositeTOP', family: 'TOP', x: 200, y: 0, inputs: ['/cw_probe/from_blender'], refs: [], pars: [] },
    { path: '/cw_probe/from_blender', name: 'from_blender', type: 'scriptTOP', family: 'TOP', x: 0, y: 0, inputs: [], refs: [], pars: [] },
  ] }))
  const pump = page.evaluate(async () => {
    type Canvas = { width: number; height: number; getContext(k: '2d'): { fillStyle: string; fillRect(x: number, y: number, w: number, h: number): void }; toBlob(cb: (b: Blob | null) => void, type: string, q: number): void }
    const c = (globalThis as unknown as { document: { createElement(t: 'canvas'): Canvas } }).document.createElement('canvas'); c.width = 64; c.height = 36
    c.getContext('2d').fillStyle = '#00ff00'; c.getContext('2d').fillRect(0, 0, 64, 36)
    const bytes = new Uint8Array(await (await new Promise<Blob>((ok) => c.toBlob((b: Blob | null) => ok(b!), 'image/jpeg', 0.8))).arrayBuffer())
    const rgba = new Uint8Array(64 * 36 * 4).fill(255)
    const end = performance.now() + 4000
    while (performance.now() < end) {
      const g = globalThis as unknown as { __td?: (b: Uint8Array) => void; __bl?: (f: unknown) => void }
      g.__td?.(bytes); g.__bl?.({ width: 64, height: 36, rgba }); await new Promise((r) => setTimeout(r, 40))
    }
  })
  await expect(page.locator('.mock-badge')).toContainText('TouchDesigner 실제 화면(Blender 화면이 TD 안에서 합쳐짐)')
  // BACKGROUND-BUILD-01: 결과 화면은 하나 — 프로그램별로 고르는 단추 없음
  await expect(page.getByRole('navigation', { name: '앞에 보일 외부 화면' })).toHaveCount(0)
  await pump
})

test('Blender 실제 화면: 압축 없는 RGBA를 바로 세워 보여 주고, TD와 둘 다 오면 TD(합친 최종) 하나만 보인다 (VISUAL-01 → BACKGROUND-BUILD-01)', async ({ page }) => {
  await page.addInitScript(() => {
    const w = globalThis as unknown as { __td?: (b: Uint8Array) => void; __bl?: (f: unknown) => void; creativeConnections: unknown }
    const no = () => Promise.reject(new Error('not in this test'))
    w.creativeConnections = Object.freeze({
      askLocalAI: no, sendOsc: no, blenderRequest: no,
      startTdPicture: () => Promise.resolve({ status: 'listening', port: 7421 }), stopTdPicture: () => Promise.resolve({ status: 'stopped' }),
      onTdFrame: (cb: (b: Uint8Array) => void) => { w.__td = cb; return () => { w.__td = undefined } },
      startBlenderPicture: () => Promise.resolve({ status: 'listening', port: 7422 }), stopBlenderPicture: () => Promise.resolve({ status: 'stopped' }),
      onBlenderFrame: (cb: (f: unknown) => void) => { w.__bl = cb; return () => { w.__bl = undefined } },
    })
  })
  await page.goto('/?start=example'); await recordedAtLeast(page, 0.6)
  const stage = page.getByRole('region', { name: '결과 전용 화면' }), blender = page.getByTestId('blender-picture'), td = page.getByTestId('td-picture')
  // Blender: 아래 절반 파랑·위 절반 빨강을 GPU 순서(아래 줄부터)로 보낸다 → 화면에서는 위가 빨강이어야 한다
  const pumpBlender = (ms: number) => page.evaluate(async (ms) => {
    const W = 64, H = 36, rgba = new Uint8Array(W * H * 4)
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const i = (y * W + x) * 4, top = y >= H / 2; rgba[i] = top ? 255 : 0; rgba[i + 2] = top ? 0 : 255; rgba[i + 3] = 255 }
    const end = performance.now() + ms
    while (performance.now() < end) { (globalThis as unknown as { __bl?: (f: unknown) => void }).__bl?.({ width: W, height: H, rgba }); await new Promise((r) => setTimeout(r, 66)) }
  }, ms)
  const p1 = pumpBlender(6000)
  await expect(stage.getByRole('status', { name: 'Blender 화면 상태' })).toHaveAttribute('data-status', 'showing')
  await expect(blender).toBeVisible()
  await expect(blender).toHaveAttribute('data-frame-size', '64x36')
  await expect(page.locator('.mock-badge')).toContainText('Blender 실제 화면')
  const colorAt = (fy: number) => blender.evaluate((node, fy) => {
    const el = node as unknown as { width: number; height: number; getContext(k: '2d'): { getImageData(x: number, y: number, w: number, h: number): { data: Uint8ClampedArray } } }
    const d = el.getContext('2d').getImageData(el.width >> 1, Math.round(el.height * fy), 1, 1).data; return [d[0]!, d[2]!]
  }, fy)
  // 그림이 막 바뀌는 순간을 재면 섞인 값(예: 빨강 71)이 나올 수 있어(전체 검사에서 한 번 봄) 자리 잡을 때까지 다시 잰다
  await expect.poll(async () => { const [r, b] = await colorAt(0.4); return r > 200 && b < 60 }, { timeout: 3000 }).toBe(true)   // 위 = 빨강
  await expect.poll(async () => { const [r, b] = await colorAt(0.6); return r < 60 && b > 200 }, { timeout: 3000 }).toBe(true)   // 아래 = 파랑
  // 크기가 맞지 않는 프레임은 그리지 않는다
  await page.evaluate(() => (globalThis as unknown as { __bl: (f: unknown) => void }).__bl({ width: 64, height: 36, rgba: new Uint8Array(10) }))
  // TD도 오면: 고르는 단추가 생기고 기본은 TD가 앞
  const pumpTd = page.evaluate(async () => {
    type Canvas = { width: number; height: number; getContext(k: '2d'): { fillStyle: string; fillRect(x: number, y: number, w: number, h: number): void }; toBlob(cb: (b: Blob | null) => void, type: string, q: number): void }
    const c = (globalThis as unknown as { document: { createElement(t: 'canvas'): Canvas } }).document.createElement('canvas'); c.width = 64; c.height = 36
    const g = c.getContext('2d'); g.fillStyle = '#00ff00'; g.fillRect(0, 0, 64, 36)
    const bytes = new Uint8Array(await (await new Promise<Blob>((ok) => c.toBlob((b: Blob | null) => ok(b!), 'image/jpeg', 0.8))).arrayBuffer())
    const end = performance.now() + 5000
    while (performance.now() < end) { (globalThis as unknown as { __td?: (b: Uint8Array) => void }).__td?.(bytes); await new Promise((r) => setTimeout(r, 33)) }
  })
  // BACKGROUND-BUILD-01(사용자 2026-11-08 "결과 창에는 하나의 완성된 결과물만"): TD도 오면 TD(합친 최종) 하나만 — 고르기·겹치기 단추 없음
  const sw = page.getByRole('navigation', { name: '앞에 보일 외부 화면' })
  await expect(td).toBeVisible(); await expect(blender).toBeHidden()
  await expect(sw).toHaveCount(0)
  await expect(page.locator('.mock-badge')).toContainText('TouchDesigner 실제 화면')
  await page.screenshot({ path: 'test-results/blender-picture.png' })
  await Promise.all([p1, pumpTd])
  await expect(stage.getByRole('status', { name: 'TouchDesigner 화면 상태' })).toHaveAttribute('data-status', 'waiting', { timeout: 4000 })
  await expect(sw).toHaveCount(0)
})

test('Blender 실제 구조: 물체·부모·모디파이어 순서·드라이버 참조를 TD 구조와 따로 보고, 모디파이어 숫자는 바꾸고 실행 취소한다(벡터는 읽기만)', async ({ page }) => {
  await page.addInitScript(() => {
    const w = globalThis as unknown as { __bs?: (s: unknown) => void; __sets: unknown[]; creativeConnections: unknown }
    w.__sets = []
    const no = () => Promise.reject(new Error('not in this test'))
    w.creativeConnections = Object.freeze({
      askLocalAI: no, sendOsc: no, blenderRequest: no,
      startBlenderPicture: () => Promise.resolve({ status: 'listening', port: 7422 }), stopBlenderPicture: () => Promise.resolve({ status: 'stopped' }),
      onBlenderFrame: () => () => undefined,
      onBlenderStructure: (cb: (s: unknown) => void) => { w.__bs = cb; return () => { w.__bs = undefined } },
      blenderSet: (x: { confirm?: true; expect?: unknown }) => { const { confirm, expect, ...y } = x; void expect; w.__sets.push(y); return Promise.resolve({ status: confirm ? 'applied' : 'sent' }) }, // EXT-ACK-01: 한 번 바꾸기는 TD/Blender가 적용했다고 답함
    })
  })
  await page.goto('/?start=example')
  await page.getByRole('button', { name: '구조', exact: true }).click()
  const o = (path: string, name: string, type: string, family: string, x: number, y: number, inputs: string[], refs: string[], pars: unknown[]) => ({ path, name, type, family, x, y, inputs, refs, pars })
  await page.evaluate((s) => (globalThis as unknown as { __bs: (s: unknown) => void }).__bs(s), { v: 1, root: '/Scene', ops: [
    o('/Control_Empty', 'Control Empty', 'EMPTY', 'OBJ', 0, 0, [], [], []),
    o('/Cube.001', 'Cube.001', 'MESH', 'OBJ', 0, -260, ['/Control_Empty'], ['/Control_Empty'], [{ name: 'location', label: 'Location', value: '1, 2, 3', mode: 'constant' }, { name: 'modifiers__Wave_1___height', label: 'driver modifiers["Wave 1"].height', value: '', mode: 'expression', expr: 'var * 0.5' }]),
    o('/Cube.001/Subdivision', 'Subdivision', 'SUBSURF', 'MOD', 220, -260, ['/Cube.001'], [], [{ name: 'levels', label: 'Levels', value: 2, mode: 'constant' }]),
    o('/Cube.001/Wave_1', 'Wave 1', 'WAVE', 'MOD', 440, -260, ['/Cube.001/Subdivision'], [], []),
    o('/Scene', 'Scene', 'SCENE', 'COMP', 660, -130, ['/Control_Empty', '/Cube.001/Wave_1'], [], []),
  ] })
  const tabs = page.getByRole('navigation', { name: '구조 고르기' })
  await expect(tabs.getByRole('button', { name: /TouchDesigner 실제 구조/ })).toHaveCount(0) // TD 구조는 아직 안 왔다
  await tabs.getByRole('button', { name: 'Blender 실제 구조' }).click()
  const canvas = page.getByTestId('blender-structure-canvas')
  await expect(canvas.locator('.react-flow__node')).toHaveCount(5)
  await expect(canvas.locator('.react-flow__edge')).toHaveCount(6) // 부모 1 + 드라이버 참조 1(같은 쌍이어도 종류가 달라 따로) + 모디파이어 2 + 장면 2
  await canvas.locator('.react-flow__node', { hasText: 'Cube.001' }).first().click()
  const params = page.getByLabel('Cube.001 매개변수')
  await expect(params).toContainText('var * 0.5')
  await expect(params.getByRole('button', { name: '라이브러리로 뜯기' })).toBeVisible()
  await expect(params.getByRole('button', { name: /결과 화면/ })).toHaveCount(0) // 단계 보기는 TD만
  await page.screenshot({ path: 'test-results/blender-structure.png' })
  await expect(params.getByLabel('Location 값')).toHaveCount(0) // 벡터는 읽기만
  await canvas.locator('.react-flow__node', { hasText: 'Subdivision' }).click()
  const sub = page.getByLabel('Subdivision 매개변수')
  await sub.getByLabel('Levels 값').fill('3'); await sub.getByLabel('Levels 값').press('Enter')
  const sets = () => page.evaluate(() => (globalThis as unknown as { __sets: unknown[] }).__sets)
  await expect.poll(sets).toEqual([{ path: '/Cube.001/Subdivision', par: 'levels', value: 3 }])
  await expect(sub).toContainText('Blender가 적용했다고 답했어요')
  const undoBtn = page.getByRole('button', { name: '실행 취소' })
  await expect(undoBtn).toHaveAttribute('title', 'Blender Levels')
  await undoBtn.click()
  await expect.poll(sets).toEqual([{ path: '/Cube.001/Subdivision', par: 'levels', value: 3 }, { path: '/Cube.001/Subdivision', par: 'levels', value: 2 }])
  // real-app 2026-11-07: 되돌린 뒤 안내가 "실행 취소로 되돌리기"라고 나왔다 → 되돌린 뒤에는 다시 실행으로
  await expect(page.getByText('실행 취소: Levels · Blender가 적용했다고 답했어요 · 다시 실행으로 되돌리기')).toBeVisible()
})

test('결과 화면 → 실제 구조: TD 그림이 보일 때 "이 화면을 만드는 실제 구조 보기"로 TD 구조 탭이 바로 열린다', async ({ page }) => {
  await page.addInitScript(() => {
    const w = globalThis as unknown as { __td?: (b: Uint8Array) => void; __s?: (s: unknown) => void; creativeConnections: unknown }
    const no = () => Promise.reject(new Error('not in this test'))
    w.creativeConnections = Object.freeze({
      askLocalAI: no, sendOsc: no, blenderRequest: no,
      startTdPicture: () => Promise.resolve({ status: 'listening', port: 7421 }), stopTdPicture: () => Promise.resolve({ status: 'stopped' }),
      onTdFrame: (cb: (b: Uint8Array) => void) => { w.__td = cb; return () => undefined },
      onTdStructure: (cb: (s: unknown) => void) => { w.__s = cb; return () => undefined },
      tdView: (x: { path: string | null }) => { ((w as unknown as { __views: unknown[] }).__views ??= []).push(x.path); return Promise.resolve({ status: 'sent', path: x.path }) },
    })
  })
  await page.goto('/?start=example'); await recordedAtLeast(page, 0.5)
  await page.evaluate(() => (globalThis as unknown as { __s: (s: unknown) => void }).__s({ v: 1, root: '/cw_probe/out_picture', ops: [
    { path: '/cw_probe/out_picture', name: 'out_picture', type: 'nullTOP', family: 'TOP', x: 220, y: 0, inputs: ['/cw_probe/look'], refs: [], pars: [] },
    { path: '/cw_probe/look', name: 'look', type: 'noiseTOP', family: 'TOP', x: 0, y: 0, inputs: [], refs: [], pars: [] },
  ] }))
  const button = page.getByRole('button', { name: '이 화면 세부 수정' })
  await expect(button).toHaveCount(0) // TD 그림이 아직 안 보임
  const pump = page.evaluate(async () => {
    type Canvas = { width: number; height: number; getContext(k: '2d'): { fillStyle: string; fillRect(x: number, y: number, w: number, h: number): void }; toBlob(cb: (b: Blob | null) => void, type: string, q: number): void }
    const c = (globalThis as unknown as { document: { createElement(t: 'canvas'): Canvas } }).document.createElement('canvas'); c.width = 64; c.height = 36
    c.getContext('2d').fillStyle = '#ff00ff'; c.getContext('2d').fillRect(0, 0, 64, 36)
    const bytes = new Uint8Array(await (await new Promise<Blob>((ok) => c.toBlob((b: Blob | null) => ok(b!), 'image/jpeg', 0.8))).arrayBuffer())
    const end = performance.now() + 2000
    while (performance.now() < end) { (globalThis as unknown as { __td?: (b: Uint8Array) => void }).__td?.(bytes); await new Promise((r) => setTimeout(r, 33)) }
  })
  await expect(button).toBeVisible()
  // 단계 띠: 왼쪽→오른쪽(look → out_picture), 누르면 그 단계를 크게, 원래 결과를 누르면 돌아감
  const strip = page.getByRole('navigation', { name: 'TouchDesigner 단계 띠' })
  await expect(strip.getByRole('button')).toHaveCount(2)
  await expect(strip.getByRole('button').first()).toContainText('look')
  await expect(strip.getByRole('button', { name: /out_picture/ })).toHaveAttribute('aria-pressed', 'true')
  await strip.getByRole('button', { name: /look/ }).click()
  await expect(strip.getByRole('button', { name: /look/ })).toHaveAttribute('aria-pressed', 'true')
  await expect(page.getByRole('status', { name: 'TouchDesigner 화면 상태' })).toContainText('look 단계 보는 중')
  await page.screenshot({ path: 'test-results/td-filmstrip.png' })
  await strip.getByRole('button', { name: /out_picture/ }).click()
  await expect.poll(() => page.evaluate(() => (globalThis as unknown as { __views?: unknown[] }).__views)).toEqual(['/cw_probe/look', null])
  await button.click()
  await expect(page.getByRole('button', { name: '구조', exact: true })).toHaveAttribute('aria-pressed', 'true')
  await expect(page.getByRole('button', { name: 'TouchDesigner 실제 구조' })).toHaveAttribute('aria-pressed', 'true')
  await expect(page.getByTestId('td-structure-canvas').locator('.react-flow__node')).toHaveCount(2)
  await pump
})

test('TD 화면 품질: 외부 연결에서 고르면 TD로 보내고, 다시 켜도 기억한다', async ({ page }) => {
  await page.addInitScript(() => {
    const w = globalThis as unknown as { __q: string[]; creativeConnections: unknown }
    w.__q = []
    const no = () => Promise.reject(new Error('not in this test'))
    w.creativeConnections = Object.freeze({ askLocalAI: no, sendOsc: no, blenderRequest: no,
      startTdPicture: () => Promise.resolve({ status: 'listening', port: 7421 }), stopTdPicture: () => Promise.resolve({ status: 'stopped' }), onTdFrame: () => () => undefined,
      tdQuality: (x: { level: string }) => { w.__q.push(x.level); return Promise.resolve({ status: 'sent', level: x.level }) } })
  })
  await page.goto('/?start=example')
  await page.getByRole('button', { name: '구조', exact: true }).click()
  await page.getByText('외부 프로그램 연결 · Max / TouchDesigner / Blender').click()
  const select = page.getByRole('combobox', { name: 'TouchDesigner 화면 품질' })
  await expect(select).toHaveValue('high') // BACKGROUND-BUILD-01: 기본 high("TD로 보면 화질이 개구려짐")
  await select.selectOption('low')
  await expect.poll(() => page.evaluate(() => (globalThis as unknown as { __q: string[] }).__q)).toEqual(['low'])
  await page.reload()
  await page.getByRole('button', { name: '구조', exact: true }).click()
  await page.getByText('외부 프로그램 연결 · Max / TouchDesigner / Blender').click()
  await expect(page.getByRole('combobox', { name: 'TouchDesigner 화면 품질' })).toHaveValue('low')
})
