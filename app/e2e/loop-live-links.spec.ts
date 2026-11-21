import { test, expect } from './fixtures.ts'
import { appRuns, recordedAtLeast } from './wait.ts'
import { tearSomething } from './loop-helpers.ts'
test.use({ outsideBlender: true }) // BLEND-ALL-01: 이 파일은 따로 설치한 Blender 다리 길을 본다(기본 꺼짐 — 사람이 켠 것과 같게)

// TouchDesigner·Blender·Max와 실시간 값 잇기 · TD로 신호 보내기 — 예전 loop.spec.ts(2776줄)를 주제별로 나눈 것 중 하나(시험 내용·이름 그대로, STRUCT-WIRING-01)

test('STREAM-PICKER-REACH(real-app 1.10): 꽂힌 것이 없어도 TD로 보낼 것(바람 등)을 고르고 보낼 수 있다', async ({ page }) => {
  await page.addInitScript(() => {
    const w = globalThis as unknown as { __sig: unknown[]; creativeConnections: unknown }
    w.__sig = []
    const no = () => Promise.reject(new Error('not in this test'))
    w.creativeConnections = Object.freeze({ askLocalAI: no, sendOsc: no, blenderRequest: no,
      streamMotion: () => Promise.resolve({ status: 'streamed-unconfirmed' }),
      streamSignals: (x: { target: string; values: Record<string, number> }) => { if (x.target === 'touchdesigner') w.__sig.push(x.values); return Promise.resolve({ status: 'streamed-unconfirmed', count: 1 }) } })
  })
  await page.goto('/?start=example')
  await expect(page.getByRole('complementary', { name: '꽂힌 것' })).toHaveCount(0)
  const box = page.getByRole('complementary', { name: 'TouchDesigner로 보내기' })
  await box.locator('details.stream-pick').evaluate((d) => { (d as unknown as { open: boolean }).open = true }) // STREAM-FOLD-01: 접힌 고르기 칸을 펼침
  const pick = box.getByRole('group', { name: 'TouchDesigner로 보낼 것' })
  await pick.getByRole('checkbox', { name: /바람/ }).check()
  await pick.getByRole('checkbox', { name: /3D 물체 움직임/ }).uncheck()
  await box.getByRole('button', { name: 'TouchDesigner로 계속 보내기' }).click()
  await expect.poll(() => page.evaluate(() => (globalThis as unknown as { __sig: unknown[] }).__sig.length), { timeout: 5000 }).toBeGreaterThan(5)
  await expect(box.getByRole('button', { name: 'TouchDesigner로 보내기 멈추기' })).toBeVisible() // 꽂힌 것이 없어도 멈추지 않음
  await box.getByRole('button', { name: 'TouchDesigner로 보내기 멈추기' }).click()
})

test('꽂은 움직임을 TouchDesigner로 계속 보내기: 켜면 초당 약 30번 실제 값이 나가고, 끄거나 다 빼면 멈춘다', { tag: '@realtime' }, async ({ page }) => {
  await page.goto('/?start=example')
  const stage = page.getByRole('region', { name: '결과 전용 화면' }), canvas = page.getByTestId('clean-result-canvas')
  await recordedAtLeast(page, 3)
  await tearSomething(page)
  await page.keyboard.press('Escape')
  await stage.focus(); await page.keyboard.press('l')
  const drawer = page.getByRole('complementary', { name: '라이브러리' })
  await drawer.locator('.library-item').first().dragTo(stage, { targetPosition: { x: 300, y: 300 } })
  const plugs = page.getByRole('complementary', { name: '꽂힌 것' })
  // 브라우저(연결 다리 없음)에서는 켤 수 없고 이유를 말한다.
  await expect(plugs.getByRole('button', { name: 'TouchDesigner로 계속 보내기' })).toBeDisabled()
  await expect(plugs.getByRole('status', { name: '내보내기 상태' })).toContainText('독립 실행 프로그램에서만')

  // 독립 실행 프로그램처럼 연결 다리를 흉내 낸다(실제 TouchDesigner는 여기 없다). 라이브러리는 다시 켜도 남는다.
  await page.addInitScript(() => {
    const w = globalThis as unknown as { __motion: { t: number; value: number; target: string }[]; creativeConnections: unknown }
    w.__motion = []
    const no = () => Promise.reject(new Error('not in this test'))
    w.creativeConnections = Object.freeze({ askLocalAI: no, sendOsc: no, blenderRequest: no,
      streamMotion: (x: { target: string; value: number }) => { w.__motion.push({ t: performance.now(), ...x }); return Promise.resolve({ status: 'streamed-unconfirmed', ...x }) } })
  })
  await page.reload(); await recordedAtLeast(page, 1.5)
  await stage.focus(); await page.keyboard.press('l')
  await drawer.locator('.library-item').first().dragTo(stage, { targetPosition: { x: 300, y: 300 } })
  await expect(canvas).toHaveAttribute('data-shape-count', '1')
  const toggle = plugs.getByRole('button', { name: 'TouchDesigner로 계속 보내기' })
  await expect(toggle).toBeEnabled()
  const count = () => page.evaluate(() => (globalThis as unknown as { __motion: unknown[] }).__motion.length)
  await appRuns(page, 0.5)
  expect(await count()).toBe(0) // 켜기 전에는 하나도 안 보낸다

  await toggle.click()
  await expect(plugs.getByRole('button', { name: 'TouchDesigner로 보내기 멈추기' })).toHaveAttribute('aria-pressed', 'true')
  await expect.poll(() => page.evaluate(() => { const m = (globalThis as unknown as { __motion: { t: number }[] }).__motion; return m.length > 1 ? (m[m.length - 1]!.t - m[0]!.t) / 1000 : 0 }), { timeout: 10_000, message: '보낸 값이 2초 분량 쌓이기' }).toBeGreaterThanOrEqual(2)
  const sent = await page.evaluate(() => (globalThis as unknown as { __motion: { t: number; value: number; target: string }[] }).__motion)
  const span = (sent[sent.length - 1]!.t - sent[0]!.t) / 1000, rate = (sent.length - 1) / span
  expect(rate).toBeGreaterThan(15) // 헤드리스 화면 갱신이 느릴 수 있어 아래쪽은 넉넉히
  expect(rate).toBeLessThan(36)
  expect(sent.every((m) => m.target === 'touchdesigner' && Number.isFinite(m.value) && m.value >= 0 && m.value <= 16)).toBe(true)
  expect(new Set(sent.map((m) => m.value)).size).toBeGreaterThan(1) // 잡은 움직임을 따라 값이 변한다
  await expect(plugs.getByRole('status', { name: '내보내기 상태' })).toContainText('받았는지는 확인 못 해요')
  await page.screenshot({ path: 'test-results/loop-stream.png' })

  // 세기 0이면 물체 원래 속도(1)만 나간다 — 화면과 같은 값
  await plugs.getByRole('slider', { name: '세기' }).fill('0')
  await expect.poll(() => page.evaluate(() => (globalThis as unknown as { __motion: { value: number }[] }).__motion.slice(-5).map((m) => m.value)), { timeout: 5000, message: '세기 0 뒤 보낸 마지막 5개' }).toEqual([1, 1, 1, 1, 1])
  const lastValues = await page.evaluate(() => (globalThis as unknown as { __motion: { value: number }[] }).__motion.slice(-5).map((m) => m.value))
  expect(lastValues).toEqual([1, 1, 1, 1, 1])
  await expect(canvas).toHaveAttribute('data-shape-factor', '1.000')

  // 멈추기 → 더 안 나간다
  await plugs.getByRole('button', { name: 'TouchDesigner로 보내기 멈추기' }).click()
  const stopped = await count(); await appRuns(page, 0.6)
  expect(await count()).toBe(stopped)

  // 다시 켠 뒤 꽂은 것을 다 빼면 저절로 멈춘다(보이지 않는 채로 계속 보내지 않음)
  await plugs.getByRole('button', { name: 'TouchDesigner로 계속 보내기' }).click()
  await appRuns(page, 0.3)
  await plugs.getByRole('button', { name: '빼기' }).click()
  await expect(page.getByRole('complementary', { name: '꽂힌 것' })).toHaveCount(0)
  const afterRemove = await count(); await appRuns(page, 0.6)
  expect(await count()).toBe(afterRemove)
})

test('TouchDesigner와 실시간으로 잇기: 우리 쪽 값이 바뀌면 보내고, TD에서 받은 값은 적용만 하며 되돌려 보내지 않는다', { tag: '@core' }, async ({ page }) => {
  await page.goto('/?start=example')
  await page.getByRole('button', { name: '구조', exact: true }).click() // 구조 화면: 외부 연결 패널과 Inspector가 함께 보인다
  await page.getByText('외부 프로그램 연결 · Max / TouchDesigner / Blender').click() // <details> 열기
  const toggle = page.getByRole('button', { name: /^TouchDesigner 잇기 (시작|멈추기)$/ })
  // 브라우저(연결 다리 없음)에서는 켤 수 없다.
  await expect(toggle).toBeDisabled()

  // 독립 실행 프로그램처럼 연결 다리를 흉내 낸다(실제 TouchDesigner는 여기 없다).
  await page.addInitScript(() => {
    const w = globalThis as unknown as { __osc: { target: string; value: number }[]; __tdValue?: (v: number) => void; creativeConnections: unknown }
    w.__osc = []
    const no = () => Promise.reject(new Error('not in this test'))
    w.creativeConnections = Object.freeze({
      askLocalAI: no, blenderRequest: no,
      sendOsc: (x: { target: string; value: number }) => { w.__osc.push(x); return Promise.resolve({ status: 'sent-unconfirmed', ...x }) },
      startTdLink: () => Promise.resolve({ status: 'listening', port: 7411 }),
      stopTdLink: () => Promise.resolve({ status: 'stopped' }),
      onTdValue: (cb: (v: number) => void) => { w.__tdValue = cb; return () => { w.__tdValue = undefined } },
    })
  })
  await page.reload(); await recordedAtLeast(page, 1)
  await page.getByRole('button', { name: '구조', exact: true }).click()
  await page.getByText('외부 프로그램 연결 · Max / TouchDesigner / Blender').click()
  await expect(toggle).toBeEnabled()
  const osc = () => page.evaluate(() => (globalThis as unknown as { __osc: { target: string; value: number }[] }).__osc)

  await toggle.click()
  await expect(page.getByRole('button', { name: 'TouchDesigner 잇기 멈추기' })).toHaveAttribute('aria-pressed', 'true')
  // 켜는 순간 현재 Mapper Amount(0.6)가 바로 한 번 나간다.
  await expect.poll(osc).toContainEqual({ target: 'touchdesigner', value: 0.6 })

  // 우리 쪽 Mapper Amount가 바뀌면 TD로 나간다.
  await page.getByRole('button', { name: 'Mapper', exact: true }).click()
  const amount = page.getByRole('spinbutton', { name: 'Amount 값' })
  await amount.fill('0.8'); await amount.press('Enter')
  await expect.poll(osc).toContainEqual({ target: 'touchdesigner', value: 0.8 })
  await expect(page.getByText(/TouchDesigner로 보냄 · 0\.80/)).toBeVisible()

  // TD에서 값이 오면(여기서는 흉내) Mapper Amount에 적용되고, 그 즉시는 되돌려 보내지 않는다(고리 방지).
  const beforeEcho = (await osc()).length
  await page.evaluate(() => (globalThis as unknown as { __tdValue: (v: number) => void }).__tdValue(0.3))
  await expect(amount).toHaveValue('0.3')
  await expect(page.getByText(/TouchDesigner에서 받음 · 0\.30/)).toBeVisible()
  await appRuns(page, 0.3)
  expect(await osc()).toHaveLength(beforeEcho) // 받은 값 자체를 다시 내보내지 않았다

  // 멈추면 더 보내지도 받지도 않는다.
  await page.getByRole('button', { name: 'TouchDesigner 잇기 멈추기' }).click()
  await expect(page.getByRole('button', { name: 'TouchDesigner 잇기 시작' })).toHaveAttribute('aria-pressed', 'false')
  const afterStop = (await osc()).length
  await amount.fill('0.5'); await amount.press('Enter')
  await appRuns(page, 0.3)
  expect(await osc()).toHaveLength(afterStop)
})

test('Blender와 실시간으로 잇기: 우리 값은 set으로 보내 확인받고, Blender에서 바꾼 값은 적용만 하며 되돌려 보내지 않는다', async ({ page }) => {
  await page.goto('/?start=example')
  await page.getByRole('button', { name: '구조', exact: true }).click()
  await page.getByText('외부 프로그램 연결 · Max / TouchDesigner / Blender').click()
  const toggle = page.getByRole('button', { name: /^Blender 잇기 (시작|멈추기)$/ })
  await expect(toggle).toBeDisabled()

  await page.addInitScript(() => {
    const w = globalThis as unknown as { __set: number[]; __blender?: (v: number) => void; creativeConnections: unknown }
    w.__set = []
    const no = () => Promise.reject(new Error('not in this test'))
    w.creativeConnections = Object.freeze({
      askLocalAI: no, sendOsc: no,
      blenderRequest: (x: { action: string; value: number }) => { w.__set.push(x.value); return Promise.resolve({ status: 'confirmed', object: 'CW_Probe', value: x.value }) },
      startBlenderLink: () => Promise.resolve({ status: 'listening', port: 7412 }),
      stopBlenderLink: () => Promise.resolve({ status: 'stopped' }),
      onBlenderValue: (cb: (v: number) => void) => { w.__blender = cb; return () => { w.__blender = undefined } },
    })
  })
  await page.reload(); await recordedAtLeast(page, 1)
  await page.getByRole('button', { name: '구조', exact: true }).click()
  await page.getByText('외부 프로그램 연결 · Max / TouchDesigner / Blender').click()
  await expect(toggle).toBeEnabled()
  // TD 잇기는 이 실행본(가짜 다리)에 없으니 꺼진 채로 이유를 말한다 — 둘은 서로 독립
  await expect(page.getByRole('button', { name: /^TouchDesigner 잇기/ })).toBeDisabled()
  const sets = () => page.evaluate(() => (globalThis as unknown as { __set: number[] }).__set)

  await toggle.click()
  await expect(page.getByRole('button', { name: 'Blender 잇기 멈추기' })).toHaveAttribute('aria-pressed', 'true')
  await expect.poll(sets).toContain(0.6)
  await page.getByRole('button', { name: 'Mapper', exact: true }).click()
  const amount = page.getByRole('spinbutton', { name: 'Amount 값' })
  await amount.fill('0.8'); await amount.press('Enter')
  await expect.poll(sets).toContain(0.8)
  await expect(page.getByText(/Blender로 보냄 · 0\.80 · 받은 걸 확인했어요/)).toBeVisible()

  const before = (await sets()).length
  await page.evaluate(() => (globalThis as unknown as { __blender: (v: number) => void }).__blender(0.25))
  await expect(amount).toHaveValue('0.25')
  await expect(page.getByText(/Blender에서 받음 · 0\.25/)).toBeVisible()
  await appRuns(page, 0.3)
  expect(await sets()).toHaveLength(before)

  // 받은 변경은 '시스템' 변경으로 Undo 목록에 남고, 되돌리면 이전 값으로 돌아간다
  await page.getByRole('button', { name: '실행 취소', exact: true }).click()
  await expect(amount).toHaveValue('0.8')

  await page.getByRole('button', { name: 'Blender 잇기 멈추기' }).click()
  await expect(page.getByRole('button', { name: 'Blender 잇기 시작' })).toHaveAttribute('aria-pressed', 'false')
  await page.screenshot({ path: 'test-results/blender-link.png' })
})

test('Max와 실시간으로 잇기: TD·Blender와 따로 켜지고, 우리 값은 Max로, Max의 from_max 값은 적용만 한다', async ({ page }) => {
  await page.addInitScript(() => {
    const w = globalThis as unknown as { __osc: { target: string; value: number }[]; __max?: (v: number) => void; creativeConnections: unknown }
    w.__osc = []
    const no = () => Promise.reject(new Error('not in this test'))
    w.creativeConnections = Object.freeze({
      askLocalAI: no, blenderRequest: no,
      sendOsc: (x: { target: string; value: number }) => { w.__osc.push(x); return Promise.resolve({ status: 'sent-unconfirmed', ...x }) },
      startMaxLink: () => Promise.resolve({ status: 'listening', port: 7413 }), stopMaxLink: () => Promise.resolve({ status: 'stopped' }),
      onMaxValue: (cb: (v: number) => void) => { w.__max = cb; return () => { w.__max = undefined } },
    })
  })
  await page.goto('/?start=example')
  await page.getByRole('button', { name: '구조', exact: true }).click()
  await page.getByText('외부 프로그램 연결 · Max / TouchDesigner / Blender').click()
  await expect(page.getByRole('button', { name: /^TouchDesigner 잇기/ })).toBeDisabled()
  await expect(page.getByRole('button', { name: /^Blender 잇기/ })).toBeDisabled()
  await page.getByRole('button', { name: 'Max 잇기 시작' }).click()
  await expect(page.getByRole('button', { name: 'Max 잇기 멈추기' })).toHaveAttribute('aria-pressed', 'true')
  const osc = () => page.evaluate(() => (globalThis as unknown as { __osc: { target: string; value: number }[] }).__osc)
  await expect.poll(osc).toContainEqual({ target: 'max', value: 0.6 })
  const before = (await osc()).length
  await page.evaluate(() => (globalThis as unknown as { __max: (v: number) => void }).__max(0.1))
  await page.getByRole('button', { name: 'Mapper', exact: true }).click()
  await expect(page.getByRole('spinbutton', { name: 'Amount 값' })).toHaveValue('0.1')
  await expect(page.getByText(/Max에서 받음 · 0\.10/)).toBeVisible()
  await appRuns(page, 0.3)
  expect(await osc()).toHaveLength(before)
  expect((await osc()).every((m) => m.target === 'max')).toBe(true) // TD로는 아무것도 안 나감
})

test('3단계 여러 신호 보내기: 보낼 것을 고르면(바람·입자·멈칫 등) 고른 채널만 한 번에 나가고, 값은 화면과 같으며 범위 안이다', async ({ page }) => {
  await page.addInitScript(() => {
    const w = globalThis as unknown as { __sig: Record<string, number>[]; __motion: number[]; creativeConnections: unknown }
    w.__sig = []; w.__motion = []
    const no = () => Promise.reject(new Error('not in this test'))
    w.creativeConnections = Object.freeze({ askLocalAI: no, sendOsc: no, blenderRequest: no,
      streamMotion: (x: { value: number }) => { w.__motion.push(x.value); return Promise.resolve({ status: 'streamed-unconfirmed' }) },
      streamSignals: (x: { target: string; values: Record<string, number> }) => { if (x.target === 'touchdesigner') w.__sig.push(x.values); return Promise.resolve({ status: 'streamed-unconfirmed', count: 1 }) } })
  })
  await page.goto('/?start=example')
  const stage = page.getByRole('region', { name: '결과 전용 화면' }), canvas = page.getByTestId('clean-result-canvas')
  await recordedAtLeast(page, 2.5)
  await tearSomething(page)
  await page.keyboard.press('Escape')
  await stage.focus(); await page.keyboard.press('l')
  const drawer = page.getByRole('complementary', { name: '라이브러리' })
  await drawer.locator('.library-item').first().dragTo(stage, { targetPosition: { x: 300, y: 300 } })
  await expect(canvas).toHaveAttribute('data-shape-count', '1')
  const plugs = page.getByRole('complementary', { name: '꽂힌 것' })
  await plugs.locator('details.stream-pick').evaluate((d) => { (d as unknown as { open: boolean }).open = true }) // STREAM-FOLD-01: 접힌 고르기 칸을 펼침
  const pick = plugs.getByRole('group', { name: 'TouchDesigner로 보낼 것' })
  await expect(pick.getByRole('checkbox', { name: /3D 물체 움직임/ })).toBeChecked()
  await expect(pick.getByRole('checkbox', { name: /3D 물체 움직임/ })).toBeDisabled() // 하나는 남아야 함
  await pick.getByRole('checkbox', { name: /바람/ }).check()
  await pick.getByRole('checkbox', { name: /입자 빠르기/ }).check()
  await pick.getByRole('checkbox', { name: /멈칫/ }).check()
  await pick.getByRole('checkbox', { name: /3D 물체 움직임/ }).uncheck()
  await plugs.getByRole('button', { name: 'TouchDesigner로 계속 보내기' }).click()
  await expect.poll(() => page.evaluate(() => (globalThis as unknown as { __sig: unknown[] }).__sig.length), { timeout: 5000, message: 'TD로 보낸 신호 10개 넘게' }).toBeGreaterThan(10)
  const sig = await page.evaluate(() => (globalThis as unknown as { __sig: Record<string, number>[] }).__sig)
  expect(sig.length).toBeGreaterThan(10)
  for (const v of sig) {
    expect(Object.keys(v).sort()).toEqual(['hesitate', 'particles', 'wind'])
    expect(v.wind).toBeGreaterThanOrEqual(0); expect(v.wind).toBeLessThanOrEqual(2)
    expect([0, 1]).toContain(v.hesitate)
    expect(v.particles).toBe(1) // 입자에는 꽂은 것이 없으니 배율 1
  }
  expect(new Set(sig.map((v) => v.wind)).size).toBeGreaterThan(1) // 바람이 실제로 변함
  expect(await page.evaluate(() => (globalThis as unknown as { __motion: number[] }).__motion.length)).toBe(0) // 움직임 채널은 안 고름
  await page.screenshot({ path: 'test-results/stream-channels.png' })
})

test('UCR-SLICE-01 두 실제 출력이 같은 구조를 따른다: TD로 보내는 "실제 소리 변조 지수"는 소리 엔진과 같은 목소리에서, 구조를 끊거나 Mapper를 바꾸면 소리와 TD 값이 함께 바뀐다', { tag: '@realtime' }, async ({ page }) => {
  await page.addInitScript(() => {
    const w = globalThis as unknown as { __sig: Record<string, number>[]; creativeConnections: unknown }
    w.__sig = []
    const no = () => Promise.reject(new Error('not in this test'))
    w.creativeConnections = Object.freeze({ askLocalAI: no, sendOsc: no, blenderRequest: no,
      streamMotion: () => Promise.resolve({ status: 'streamed-unconfirmed' }),
      streamSignals: (x: { target: string; values: Record<string, number> }) => { if (x.target === 'touchdesigner') w.__sig.push(x.values); return Promise.resolve({ status: 'streamed-unconfirmed', count: 1 }) } })
  })
  await page.goto('/?start=example')
  const stage = page.getByRole('region', { name: '결과 전용 화면' }), meter = page.getByTestId('audio-plug-meter')
  await recordedAtLeast(page, 1.5)
  await tearSomething(page)
  await page.keyboard.press('Escape')
  await stage.focus(); await page.keyboard.press('l')
  const drawer = page.getByRole('complementary', { name: '라이브러리' })
  await drawer.locator('.library-item').first().dragTo(stage, { targetPosition: { x: 300, y: 300 } })
  const plugs = page.getByRole('complementary', { name: '꽂힌 것' })
  await plugs.locator('details.stream-pick').evaluate((d) => { (d as unknown as { open: boolean }).open = true }) // STREAM-FOLD-01: 접힌 고르기 칸을 펼침
  const pick = plugs.getByRole('group', { name: 'TouchDesigner로 보낼 것' })
  await pick.getByRole('checkbox', { name: /바람/ }).check()
  await pick.getByRole('checkbox', { name: /실제 소리 변조 지수/ }).check()
  await pick.getByRole('checkbox', { name: /3D 물체 움직임/ }).uncheck()
  await plugs.getByRole('button', { name: 'TouchDesigner로 계속 보내기' }).click()
  await stage.hover(); await page.getByRole('button', { name: '소리 켜기' }).click()
  const sig = () => page.evaluate(() => (globalThis as unknown as { __sig: Record<string, number>[] }).__sig)
  const clear = () => page.evaluate(() => { (globalThis as unknown as { __sig: unknown[] }).__sig.length = 0 })
  await expect.poll(async () => (await sig()).filter((v) => (v.sound ?? 0) > 0).length, { timeout: 5000 }).toBeGreaterThan(3)
  // 소리 표시의 변조 지수와 TD로 보낸 값이 같은 계산(같은 순간은 아니라 범위만)
  for (const v of await sig()) { expect(v.sound).toBeGreaterThanOrEqual(0); expect(v.sound).toBeLessThanOrEqual(20) }
  await expect(meter).toContainText('변조 지수')

  // 구조: Mapper Amount 0 → 실제 소리 조절 0 → 변조 지수 0, TD에도 0
  await page.getByRole('button', { name: '구조', exact: true }).click()
  await page.getByRole('button', { name: 'Mapper', exact: true }).click()
  const amount = page.getByRole('spinbutton', { name: 'Amount 값' }); await amount.fill('0'); await amount.press('Enter') // 예제의 Offset은 0
  await clear()
  await expect.poll(async () => (await sig()).length, { timeout: 5000 }).toBeGreaterThan(5)
  expect((await sig()).every((v) => v.sound === 0)).toBe(true)
  // 소리 → 결과 연결을 끊으면 소리도 조용, TD로는 소리 채널을 보내지 않음(지어내지 않음)
  await page.getByText('연결 편집 · 키보드 대안').click()
  await page.getByRole('button', { name: 'edge-audio-result 연결 해제' }).click()
  await clear()
  await expect.poll(async () => (await sig()).length, { timeout: 5000 }).toBeGreaterThan(5)
  expect((await sig()).every((v) => !('sound' in v) && 'wind' in v)).toBe(true)
  await page.getByRole('button', { name: '결과', exact: true }).click()
  await expect(meter).toHaveAttribute('data-audio-state', 'silent')
})

test('EXT-LINK-ANY(R3): 외부와 주고받을 값을 Mapper가 아닌 아무 값(FM Index 0~10)으로 — 0..1로 맞춰 보내고, 받은 0..1을 그 범위로 되돌리며, 되돌려 보내지 않는다 · Mapper 없는 작품에서도 고를 값이 있다', async ({ page }) => {
  await page.addInitScript(() => {
    const w = globalThis as unknown as { __osc: { target: string; value: number }[]; __tdValue?: (v: number) => void; creativeConnections: unknown }
    w.__osc = []
    const no = () => Promise.reject(new Error('not in this test'))
    w.creativeConnections = Object.freeze({
      askLocalAI: no, blenderRequest: no,
      sendOsc: (x: { target: string; value: number }) => { w.__osc.push(x); return Promise.resolve({ status: 'sent-unconfirmed', ...x }) },
      startTdLink: () => Promise.resolve({ status: 'listening', port: 7411 }),
      stopTdLink: () => Promise.resolve({ status: 'stopped' }),
      onTdValue: (cb: (v: number) => void) => { w.__tdValue = cb; return () => { w.__tdValue = undefined } },
    })
  })
  await page.goto('/?start=example')
  await page.getByRole('button', { name: '구조', exact: true }).click()
  await page.getByText('외부 프로그램 연결 · Max / TouchDesigner / Blender').click()
  const pick = page.getByLabel('외부 프로그램과 주고받을 값')
  await expect(pick).toHaveValue('node-mapper/amount') // 전부터의 기본은 그대로
  await expect(page.getByTestId('ext-link-scale')).toHaveCount(0) // 0..1 값은 맞출 것이 없음
  await pick.selectOption('node-audio-fm/index')
  await expect(page.getByTestId('ext-link-scale')).toHaveText('범위 0~10을 0..1로 맞춰 보내고, 받은 0..1을 그 범위로 되돌려요')
  const osc = () => page.evaluate(() => (globalThis as unknown as { __osc: { target: string; value: number }[] }).__osc)
  await page.getByRole('button', { name: 'TouchDesigner 잇기 시작' }).click()
  await expect(page.getByRole('button', { name: 'TouchDesigner 잇기 멈추기' })).toHaveAttribute('aria-pressed', 'true')
  await expect.poll(osc).toContainEqual({ target: 'touchdesigner', value: 0.25 }) // FM Index 2.5 → 0.25
  await expect(pick).toBeDisabled() // 잇는 중에는 대상을 못 바꿈
  const sent = (await osc()).length
  await page.evaluate(() => (globalThis as unknown as { __tdValue: (v: number) => void }).__tdValue(0.7))
  await page.getByRole('button', { name: 'Audio FM', exact: true }).click()
  await page.getByText('상세 매개변수').click()
  await expect(page.getByRole('spinbutton', { name: 'FM Index 값' })).toHaveValue('7') // 0.7 → 0~10 범위의 7
  await expect(page.getByText(/TouchDesigner에서 받음 · 0\.70/)).toBeVisible()
  expect(await osc()).toHaveLength(sent) // 받은 값을 되돌려 보내지 않음
  const index = page.getByRole('spinbutton', { name: 'FM Index 값' })
  await index.fill('4'); await index.press('Enter')
  await expect.poll(osc).toContainEqual({ target: 'touchdesigner', value: 0.4 })
  await expect.poll(async () => (await osc()).some((x) => x.value === 0.6 || x.value === 0.8)).toBe(false) // Mapper Amount는 이제 안 나감
  // 독립 검토 #3: 숫자가 아닌 값이 오면 작품에 넣지 않는다
  await page.evaluate(() => (globalThis as unknown as { __tdValue: (v: number) => void }).__tdValue(Number.NaN))
  await expect(page.getByText('TouchDesigner에서 숫자가 아닌 값이 와서 버렸어요')).toBeVisible()
  await expect(index).toHaveValue('4')
  await page.getByRole('button', { name: 'TouchDesigner 잇기 멈추기' }).click()
  await expect(pick).toBeEnabled()
  // Mapper가 없는 작품: 전에는 "Mapper Amount 없음"으로 아무것도 못 보냈다 — 이제 남은 값 가운데 하나가 골라져 있다
  await pick.selectOption('node-mapper/amount')
  // 독립 검토 #3: 잇는 중에 그 값이 없어지면 다른 값으로 말없이 옮겨 잇지 않고 멈춘다
  await page.getByRole('button', { name: 'TouchDesigner 잇기 시작' }).click()
  await expect(page.getByRole('button', { name: 'TouchDesigner 잇기 멈추기' })).toBeVisible()
  await expect.poll(osc).toContainEqual({ target: 'touchdesigner', value: 0.6 })
  const beforeLoss = (await osc()).length
  await page.getByRole('button', { name: 'Mapper', exact: true }).click()
  await page.keyboard.press('Delete')
  await expect(page.getByText(/잇던 값이 작품에서 없어져 잇기를 멈췄어요/)).toBeVisible()
  await expect(page.getByRole('button', { name: 'TouchDesigner 잇기 시작' })).toHaveAttribute('aria-pressed', 'false')
  expect(await osc()).toHaveLength(beforeLoss) // 새로 골라진 다른 값이 TD로 나가지 않았다
  await expect(pick.locator('option[value="node-mapper/amount"]')).toHaveCount(0)
  await expect(pick).not.toHaveValue('')
  await expect(page.getByText(/^전송할 값: [0-9.]+$/)).toBeVisible()
  await expect(page.getByRole('button', { name: 'TouchDesigner로 전송' })).toBeEnabled()
})
