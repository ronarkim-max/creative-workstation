import { test, expect } from './fixtures.ts'
import { recordedAtLeast } from './wait.ts'
import { tearSomething } from './loop-helpers.ts'

// 품질 감사·real-app에서 나온 것(느림·오류·고리·Inspector·칸 맞춤·안내 글) — 예전 loop.spec.ts(2776줄)를 주제별로 나눈 것 중 하나(시험 내용·이름 그대로, STRUCT-WIRING-01)

test('Q-23 결과 계산이 느리면 보인다: 평소엔 숨김, 바퀴마다 70ms씩 막히면 "결과 계산이 느려요"', { tag: '@realtime' }, async ({ page }) => {
  await page.goto('/?start=example')
  const note = page.getByTestId('stage-perf'), canvas = page.getByTestId('clean-result-canvas')
  await expect(canvas).toHaveAttribute('data-frame-p95', /\d/, { timeout: 5000 })
  await expect(note).toBeHidden()
  await page.evaluate(() => { const raf = (globalThis as unknown as { requestAnimationFrame: (f: () => void) => number }).requestAnimationFrame; const spin = () => { const t = performance.now(); while (performance.now() - t < 70) { /* 일부러 막음 */ } raf(spin) }; raf(spin) })
  await expect(note).toBeVisible({ timeout: 20000 })
  await expect(note).toContainText('결과 계산이 느려요')
  await expect(note).toHaveAttribute('title', /p95 \d+ms/) // 숫자는 title에만(화면 읽기 프로그램이 1초마다 읽지 않게)
  await expect(page.getByTestId('audio-plug-meter')).toHaveAttribute('aria-live', 'off')
  expect(Number(await canvas.getAttribute('data-frame-p95'))).toBeGreaterThan(50)
})

test('Q-20 Inspector: 고른 노드를 실제로 누가 읽고 결과까지 어떤 길로 가는지, 연결을 끊으면 바로 바뀐다', async ({ page }) => {
  await page.goto('/?start=example')
  await page.getByRole('button', { name: '구조', exact: true }).click()
  await page.getByRole('button', { name: 'Mapper', exact: true }).click()
  const reach = page.getByRole('complementary', { name: 'Inspector' }).locator('.inspector-reach')
  await expect(reach).toContainText('실제 소리(Web Audio)')
  await expect(reach).toContainText('MOCK 그림')
  await expect(reach).toContainText('Mapper → Audio FM (Mock) → Result')
  await page.screenshot({ path: 'test-results/inspector-reach.png' })
  await page.getByText('연결 편집 · 키보드 대안').click()
  await page.getByRole('button', { name: 'edge-mapper-audio 연결 해제' }).click()
  await page.getByRole('button', { name: 'Mapper', exact: true }).click()
  await expect(reach).toContainText('Mapper → Particle Motion (Mock) → Result')
  await expect(reach).not.toContainText('실제 소리(Web Audio)')
})

test('결과 계산 중 오류가 나도 멈추지 않는다: 한 바퀴를 건너뛰고 이유를 보이며 그림·바람은 계속', async ({ page }) => {
  await page.addInitScript(() => {
    const w = globalThis as unknown as { creativeConnections: unknown }
    const no = () => Promise.reject(new Error('not in this test'))
    w.creativeConnections = Object.freeze({ askLocalAI: no, sendOsc: no, blenderRequest: no,
      streamMotion: () => Promise.resolve({ status: 'streamed-unconfirmed' }),
      streamSignals: () => { throw new Error('일부러 낸 오류') } }) // 보내는 쪽이 바로 예외
  })
  await page.goto('/?start=example')
  const stage = page.getByRole('region', { name: '결과 전용 화면' }), canvas = page.getByTestId('clean-result-canvas')
  await recordedAtLeast(page, 1.5)
  await tearSomething(page)
  await page.keyboard.press('Escape')
  await stage.focus(); await page.keyboard.press('l')
  await page.getByRole('complementary', { name: '라이브러리' }).locator('.library-item').first().dragTo(stage, { targetPosition: { x: 300, y: 300 } })
  const plugs = page.getByRole('complementary', { name: '꽂힌 것' })
  await plugs.getByRole('group', { name: 'TouchDesigner로 보낼 것' }).getByRole('checkbox', { name: /바람/ }).check()
  await plugs.getByRole('button', { name: 'TouchDesigner로 계속 보내기' }).click()
  await expect(page.getByTestId('stage-error')).toContainText('결과 계산 중 오류가 나서 이 바퀴는 건너뛰었어요: 일부러 낸 오류')
  const w1 = await canvas.getAttribute('data-wind')
  await expect.poll(() => canvas.getAttribute('data-wind'), { timeout: 5000, message: '오류 뒤에도 결과 고리가 계속 돌아 바람 값이 바뀜' }).not.toBe(w1) // 고리는 계속 돈다
})

test('Q-12 Delay 없는 고리: 지우지 않고 막힌 이유를 사람 말로 보이고, "Delay 넣어 풀기" 한 번 → 실행 가능, 실행 취소로 돌아감', async ({ page }) => {
  await page.goto('/?start=example')
  await page.getByRole('button', { name: '구조', exact: true }).click()
  await page.getByText('연결 편집 · 키보드 대안').click()
  await page.getByLabel('출력 포트').selectOption({ label: 'Mapper · Control' })
  await page.getByLabel('입력 포트').selectOption({ label: 'Mapper · Signal' })
  await page.getByLabel('기존 연결 교체').check() // single 입력이라 명시 교체(바람 대신 자기 출력)
  await page.getByRole('button', { name: '연결', exact: true }).click()
  const report = page.getByTestId('structure-report')
  await expect(report).toContainText('실행 차단 있음')
  const item = report.getByRole('list', { name: '막힌 연결' }).getByRole('listitem')
  await expect(item).toHaveCount(1)
  await expect(item).toContainText('Mapper → Mapper: Delay 없이 자기에게 돌아오는 고리')
  await page.screenshot({ path: 'test-results/zero-delay-loop.png' })
  await item.getByRole('button', { name: 'Delay 넣어 풀기' }).click()
  await expect(report).toContainText('실행 가능한 구조')
  await expect(page.locator('.react-flow__node', { hasText: 'Delay (고리 풀기)' })).toHaveCount(1)
  await page.screenshot({ path: 'test-results/zero-delay-loop-fixed.png' })
  await page.keyboard.press('Control+z')
  await expect(report).toContainText('실행 차단 있음')
  await expect(page.locator('.react-flow__node', { hasText: 'Delay (고리 풀기)' })).toHaveCount(0)
})

test('RANDOM-BROKEN-Q 랜덤이 남긴 Delay 없는 고리: 시작 설명·작품 이름·구조 화면에 숨기지 않고, 풀기 한 번이면 실행 가능', async ({ page }) => {
  await page.goto('/?seed=291') // seed 291 = 자라난 그물 + 남긴 고리(start.test.ts가 고리 있는 seed를 확인)
  await page.getByRole('button', { name: '구조부터 랜덤 생성' }).first().click()
  await expect(page.getByText(/Delay 없는 고리도 지우지 않고 그대로 두었어요/)).toBeVisible()
  await page.getByRole('button', { name: '구조', exact: true }).click()
  const report = page.getByTestId('structure-report')
  await expect(report).toContainText('실행 차단 있음')
  const items = report.getByRole('list', { name: '막힌 연결' }).getByRole('listitem')
  await expect(items.first()).toContainText('Delay 없이 자기에게 돌아오는 고리')
  await page.screenshot({ path: 'test-results/random-kept-loop.png' })
  // 남긴 고리 연결(…-g-loop)을 풀면 전부 풀림 — 어느 줄인지는 이름으로 찾지 않고, 버튼을 차례로 눌러 실행 가능해질 때까지(최대 줄 수)
  const n = await items.count()
  for (let i = 0; i < n && !(await report.textContent())!.includes('실행 가능한 구조'); i++) await items.first().getByRole('button', { name: 'Delay 넣어 풀기' }).click()
  await expect(report).toContainText('실행 가능한 구조')
})

test('Q-20 하나씩 꺼 보기: Inspector가 "빼면 소리가 얼마나 바뀌나"를 계산으로 보이고, 잠깐 꺼 보면 실제 소리 변조가 0 — 작품은 안 바뀌고 결과 화면에 숨기지 않음', { tag: '@realtime' }, async ({ page }) => {
  await page.goto('/?start=example')
  const stage = page.getByRole('region', { name: '결과 전용 화면' }), meter = page.getByTestId('audio-plug-meter')
  await stage.hover(); await page.getByRole('button', { name: '소리 켜기' }).click()
  await expect(meter).toHaveAttribute('data-audio-state', 'sounding')
  await expect.poll(async () => Number(await meter.getAttribute('data-audio-index')), { timeout: 5000 }).toBeGreaterThan(0.01)
  await page.getByRole('button', { name: '구조', exact: true }).click()
  await page.getByRole('button', { name: 'Mapper', exact: true }).click()
  const cause = page.getByTestId('inspector-cause')
  await expect(cause).toContainText('빼면 소리가 조절이 0이 됨')
  await expect(cause).toHaveAttribute('data-change', '1.0000')
  await page.screenshot({ path: 'test-results/cause-probe-inspector.png' })
  await cause.getByRole('button', { name: '잠깐 꺼 보기' }).click()
  await expect(page.getByRole('button', { name: '실행 취소' })).toBeDisabled() // 작품 기록에 안 남음
  await page.getByRole('button', { name: '결과', exact: true }).click()
  await expect(meter).toHaveAttribute('data-probe-off', 'node-mapper')
  await expect(meter).toContainText('잠깐 꺼 본 것 1개(Mapper) — 작품은 그대로')
  await expect.poll(async () => Number(await meter.getAttribute('data-audio-index')), { timeout: 5000 }).toBe(0) // 실제 소리 변조가 사라짐
  await page.screenshot({ path: 'test-results/cause-probe-result.png' })
  await page.getByRole('button', { name: '구조', exact: true }).click()
  await cause.getByRole('button', { name: '다시 켜기' }).click()
  await page.getByRole('button', { name: '결과', exact: true }).click()
  await expect(meter).toHaveAttribute('data-probe-off', '')
  await expect.poll(async () => Number(await meter.getAttribute('data-audio-index')), { timeout: 5000 }).toBeGreaterThan(0.01)
})

test('AI-ERR-TEXT(real-app): 로컬 AI가 꺼져 있으면 할 일을 말하고, AI 패널을 최대화해도 오류 띠가 가려지지 않는다', async ({ page }) => {
  await page.addInitScript(() => {
    const w = globalThis as unknown as { creativeConnections: unknown }
    const no = () => Promise.reject(new Error('not in this test'))
    w.creativeConnections = Object.freeze({ sendOsc: no, blenderRequest: no,
      askLocalAI: () => Promise.reject(new Error("Error invoking remote method 'cw:local-ai': Error: Local AI unavailable: connect ECONNREFUSED 127.0.0.1:11434")) })
  })
  await page.goto('/?start=example'); await page.getByRole('button', { name: '구조', exact: true }).click()
  const panel = page.getByRole('region', { name: 'AI 요청' })
  await panel.getByRole('button', { name: 'AI 요청 최대화' }).click()
  await panel.getByRole('button', { name: '로컬 AI에게 제안 받기' }).click()
  const alert = page.getByRole('alert').filter({ hasText: 'Ollama' })
  await expect(alert).toContainText('로컬 AI(Ollama)가 켜져 있지 않아')
  await expect(alert).not.toContainText('Error invoking remote method')
  const onTop = await alert.evaluate((el) => { const r = el.getBoundingClientRect(); const d = (globalThis as unknown as { document: { elementFromPoint(x: number, y: number): unknown } }).document; const hit = d.elementFromPoint(r.left + 20, r.top + r.height / 2) as { closest?: (s: string) => unknown } | null; return !!hit?.closest?.('[role=alert]') })
  expect(onTop).toBe(true)
})

test('TD-REFIT(real-app): 단계가 늘거나 줄면(꽂기·빼기) 직접 옮기지 않았을 때 구조를 다시 화면에 맞춘다', async ({ page }) => {
  await page.addInitScript(() => {
    const w = globalThis as unknown as { __s?: (s: unknown) => void; creativeConnections: unknown }
    const no = () => Promise.reject(new Error('not in this test'))
    w.creativeConnections = Object.freeze({ askLocalAI: no, sendOsc: no, blenderRequest: no,
      startTdPicture: () => Promise.resolve({ status: 'listening', port: 7421 }), stopTdPicture: () => Promise.resolve({ status: 'stopped' }),
      onTdFrame: () => () => undefined, onTdThumb: () => () => undefined,
      onTdStructure: (cb: (s: unknown) => void) => { w.__s = cb; return () => undefined } })
  })
  await page.goto('/?start=example'); await page.getByRole('button', { name: '구조', exact: true }).click()
  const op = (name: string, x: number, inputs: string[] = []) => ({ path: `/cw_probe/${name}`, name, type: 'nullTOP', family: 'TOP', x, y: 0, inputs: inputs.map((n) => `/cw_probe/${n}`), refs: [], pars: [] })
  const send = (ops: unknown[]) => page.evaluate((s) => (globalThis as unknown as { __s: (s: unknown) => void }).__s(s), { v: 1, root: '/cw_probe/out', ops })
  await send([op('out', 200, ['a']), op('a', 0)])
  await page.getByRole('navigation', { name: '구조 고르기' }).getByRole('button', { name: /TouchDesigner 실제 구조/ }).click()
  const canvas = page.getByTestId('td-structure-canvas')
  await expect(canvas.locator('.react-flow__node')).toHaveCount(2)
  await send([op('out', 200, ['a']), op('a', 0, ['far']), op('far', -2500)])
  const far = canvas.locator('.react-flow__node[data-id="/cw_probe/far"]')
  await expect(far).toHaveCount(1)
  await expect.poll(async () => { const c = (await canvas.boundingBox())!, b = (await far.boundingBox())!; return b.x >= c.x - 1 && b.x + b.width <= c.x + c.width + 1 }).toBe(true)
})

test('PANE-REFIT(real-app): 구조 ↔ 나란히로 칸 크기가 바뀌면 직접 옮기지 않았을 때 구조를 새 칸에 다시 맞춘다', async ({ page }) => {
  await page.addInitScript(() => {
    const w = globalThis as unknown as { __s?: (s: unknown) => void; creativeConnections: unknown }
    const no = () => Promise.reject(new Error('not in this test'))
    w.creativeConnections = Object.freeze({ askLocalAI: no, sendOsc: no, blenderRequest: no,
      startTdPicture: () => Promise.resolve({ status: 'listening', port: 7421 }), stopTdPicture: () => Promise.resolve({ status: 'stopped' }),
      onTdFrame: () => () => undefined, onTdThumb: () => () => undefined,
      onTdStructure: (cb: (s: unknown) => void) => { w.__s = cb; return () => undefined } })
  })
  await page.setViewportSize({ width: 1600, height: 900 })
  await page.goto('/?start=example'); await page.getByRole('button', { name: '구조', exact: true }).click()
  const op = (name: string, x: number, y: number, inputs: string[] = []) => ({ path: `/cw_probe/${name}`, name, type: 'nullTOP', family: 'TOP', x, y, inputs: inputs.map((n) => `/cw_probe/${n}`), refs: [], pars: [] })
  await page.evaluate((s) => (globalThis as unknown as { __s: (s: unknown) => void }).__s(s), { v: 1, root: '/cw_probe/out', ops: [
    op('out', 600, 0, ['a', 'b', 'c']), op('a', 0, 300), op('b', 0, 0), op('c', 0, -300)] })
  await page.getByRole('navigation', { name: '구조 고르기' }).getByRole('button', { name: /TouchDesigner 실제 구조/ }).click()
  const canvas = page.getByTestId('td-structure-canvas')
  await expect(canvas.locator('.react-flow__node')).toHaveCount(4)
  const inside = async () => { const c = (await canvas.boundingBox())!; for (const n of await canvas.locator('.react-flow__node').all()) { const b = (await n.boundingBox())!; if (b.x < c.x - 1 || b.y < c.y - 1 || b.x + b.width > c.x + c.width + 1 || b.y + b.height > c.y + c.height + 1) return false } return true }
  await expect.poll(inside).toBe(true)
  await page.getByRole('button', { name: '나란히', exact: true }).click()
  await expect(canvas.locator('.react-flow__node')).toHaveCount(4)
  await expect.poll(inside, { timeout: 3000 }).toBe(true)
  await page.getByRole('button', { name: '구조', exact: true }).click()
  await expect.poll(inside, { timeout: 3000 }).toBe(true)
})

test('PANE-REFIT(real-app): 우리 구조도 구조 → 나란히로 칸이 좁아지면 모든 노드가 새 칸 안에 보인다', async ({ page }) => {
  await page.setViewportSize({ width: 1600, height: 900 })
  await page.goto('/?start=example'); await page.getByRole('button', { name: '구조', exact: true }).click()
  const pane = page.locator('.react-flow').first()
  await expect(pane.locator('.react-flow__node').first()).toBeVisible()
  const inside = async () => { const c = (await pane.boundingBox())!; for (const n of await pane.locator('.react-flow__node').all()) { const b = (await n.boundingBox())!; if (b.x < c.x - 1 || b.y < c.y - 1 || b.x + b.width > c.x + c.width + 1 || b.y + b.height > c.y + c.height + 1) return false } return true }
  await expect.poll(inside).toBe(true)
  await page.getByRole('button', { name: '나란히', exact: true }).click()
  await expect.poll(inside, { timeout: 3000 }).toBe(true)
})

test('HINT-ON-PICTURE(real-app): 결과 그림 위 안내 글은 밝은 그림 위에서도 읽히도록 어두운 받침 위에 있다', async ({ page }) => {
  await page.goto('/?start=example')
  const hint = page.locator('.pick-hint').first()
  await expect(hint).toBeVisible()
  const bg = await hint.evaluate((el) => el.ownerDocument.defaultView!.getComputedStyle(el).backgroundColor)
  const m = bg.match(/rgba?\(([\d.]+), ([\d.]+), ([\d.]+)(?:, ([\d.]+))?\)/)!
  expect(Number(m[4] ?? 1)).toBeGreaterThan(0.6)
  expect(Math.max(Number(m[1]), Number(m[2]), Number(m[3]))).toBeLessThan(40)
})
