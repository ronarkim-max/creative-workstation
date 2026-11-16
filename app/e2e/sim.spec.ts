// CW-305/306 화면 시험: 시험 A 예제(바람 → 실제 입자 시뮬레이션 → 소리)가 실제 결과 화면·실제 Web Audio에서 그래프대로 움직인다.
import { test, expect } from './fixtures.ts'
import { appRuns, recordedAtLeast } from './wait.ts'

const simValue = async (page: import('@playwright/test').Page) => {
  const v = await page.getByTestId('clean-result-canvas').getAttribute('data-sim')
  return v ? Number(v.split(':')[1]) : null
}

test('CW-306 바람 → 실제 입자 → 소리: 정렬도가 실제로 변하고, 소리 변조 지수가 그것을 따르며, 입자 → 소리 연결을 끊으면 지수 0', { tag: '@realtime' }, async ({ page }) => {
  await page.goto('/?start=sim')
  await recordedAtLeast(page, 1)
  const stage = page.getByRole('region', { name: '결과 전용 화면' })
  await expect(stage.getByText('실제 입자 시뮬레이션(CPU)')).toHaveCount(1) // 몰입 모드에서는 숨어 있을 수 있음 — 글이 있는지만
  const seen = new Set<string>()
  await expect.poll(async () => { const v = await simValue(page); if (v !== null) seen.add(v.toFixed(2)); return seen.size }, { timeout: 8000 }).toBeGreaterThan(3)
  await stage.hover(); await page.getByRole('button', { name: '소리 켜기' }).click()
  const meter = page.getByTestId('audio-plug-meter')
  await expect(meter).toHaveAttribute('data-audio-state', 'sounding')
  // CW-400: 소리 장치 시계와 앱 시계를 짝으로 재서 속도 차이(ppm)를 낸다 — 숫자가 나오기만 확인(장치 없는 headless라 값 자체는 의미 없음)
  await expect.poll(async () => page.getByTestId('clean-result-canvas').getAttribute('data-audio-skew-ppm'), { timeout: 8000 }).toMatch(/^-?\d+$/)
  // 변조 지수 = FM 기본 지수 × 정렬도(같은 바퀴의 값) — 둘 다 화면이 같은 바퀴(result-stage tick)에서 낸 값.
  // CW306-FIX(11-16, 사용자 "코드로 해결"): 예전엔 두 값을 getAttribute 두 번(브라우저 왕복 두 번)으로 읽어 그 사이에 바퀴가 넘어갈 수 있었음.
  // 실측: 바퀴 하나에 2.5·정렬도가 중앙값 0.033·최대 0.19 움직임(허용 0.02보다 큼) · 같은 바퀴 짝은 300바퀴 중 어긋남 0 →
  // 부하가 큰 전체 실행에서 왕복이 길어지면 짝이 늘 다른 바퀴라 5초 내내 실패. 이제 한 번의 페이지 안 계산에서 두 값을 같이 읽음(그 사이 바퀴 없음).
  // (같은 방식: artwork.spec의 soundGap — 이미 한 번에 읽음)
  const pair = () => page.evaluate(() => {
    const d = (globalThis as unknown as { document: { querySelector(q: string): { dataset: Record<string, string | undefined> } | null } }).document
    const sim = d.querySelector('[data-testid=clean-result-canvas]')?.dataset.sim, idx = d.querySelector('[data-testid=audio-plug-meter]')?.dataset.audioIndex
    return { c: sim ? Number(sim.split(':')[1]) : null, idx: Number(idx) }
  })
  await expect.poll(async () => { const { c, idx } = await pair(); return c !== null && Math.abs(idx - 2.5 * c) < 0.02 }, { timeout: 5000 }).toBe(true)
  // 더 엄격하게: 이어진 30바퀴마다 같은 바퀴의 짝이 모두 맞고, 그동안 정렬도가 실제로 움직임(멈춘 값끼리 맞는 것이 아님)
  const run = await page.evaluate(async () => {
    type El = { dataset: Record<string, string | undefined> }
    const g = globalThis as unknown as { document: { querySelector(q: string): El }, requestAnimationFrame(f: () => void): number }
    const el = g.document.querySelector('[data-testid=clean-result-canvas]'), m = g.document.querySelector('[data-testid=audio-plug-meter]')
    const out: { c: number, idx: number }[] = []
    for (let i = 0; i < 30; i++) { await new Promise<void>((r) => g.requestAnimationFrame(() => r())); out.push({ c: Number(el.dataset.sim!.split(':')[1]), idx: Number(m.dataset.audioIndex) }) }
    return out
  })
  expect(run.filter((x) => Math.abs(x.idx - 2.5 * x.c) >= 0.02), '같은 바퀴에서 지수 ≠ 2.5 × 정렬도').toEqual([])
  expect(new Set(run.map((x) => x.c.toFixed(3))).size, '30바퀴 동안 정렬도가 움직임').toBeGreaterThan(3)
  // 구조: 입자 → 소리 연결 끊기 → 지수 0(입자 말고는 소리를 조절하는 것이 없음)
  await page.getByRole('button', { name: '구조', exact: true }).click()
  await expect(page.locator('.react-flow__node', { hasText: 'Particles (실제 시뮬레이션)' }).first()).toContainText('실제 입자 시뮬레이션')
  await page.getByText('연결 편집 · 키보드 대안').click()
  await page.getByRole('button', { name: 'edge-sim-fm 연결 해제' }).click()
  await page.getByRole('button', { name: '결과', exact: true }).click()
  await appRuns(page, 0.5)
  await expect.poll(async () => meter.getAttribute('data-audio-index'), { timeout: 5000 }).toBe('0.000')
  await page.keyboard.press('Control+z')
  await expect.poll(async () => Number(await meter.getAttribute('data-audio-index')), { timeout: 5000 }).toBeGreaterThan(0)
})

test('CW-305 입자 시뮬레이션을 결과에서 빼면 실제 입자 그림이 사라지고(MOCK로 바꿔 그리지 않음), 실행 취소로 돌아온다', async ({ page }) => {
  await page.goto('/?start=sim')
  await recordedAtLeast(page, 0.5)
  await expect.poll(() => page.getByTestId('clean-result-canvas').getAttribute('data-sim')).toMatch(/^node-particles-sim:/)
  await page.getByRole('button', { name: '구조', exact: true }).click()
  await page.getByText('연결 편집 · 키보드 대안').click()
  await page.getByRole('button', { name: 'edge-sim-result 연결 해제' }).click()
  await page.getByRole('button', { name: '결과', exact: true }).click()
  await expect.poll(() => page.getByTestId('clean-result-canvas').getAttribute('data-sim')).toBe('')
  await page.keyboard.press('Control+z')
  await expect.poll(() => page.getByTestId('clean-result-canvas').getAttribute('data-sim')).toMatch(/^node-particles-sim:/)
})

test('CW-500/501/505 실제 입자 끌어 고르기 → 만든 노드·잘린 입력 한 줄 → "지금 한 번만"은 작품을 안 바꾸고, 규칙은 구조에서', async ({ page }) => {
  await page.goto('/?start=sim')
  await recordedAtLeast(page, 1)
  const canvas = page.getByTestId('clean-result-canvas'), box = (await canvas.boundingBox())!
  await page.mouse.move(box.x + box.width * 0.1, box.y + box.height * 0.1)
  await page.mouse.down()
  await page.mouse.move(box.x + box.width * 0.5, box.y + box.height * 0.6, { steps: 5 })
  await page.mouse.up()
  const panel = page.getByRole('complementary', { name: '고른 물체' })
  await expect(panel).toContainText(/실제 입자 \d+개/)
  await expect(panel).toContainText('Particles (실제 시뮬레이션)') // 만드는 규칙 = 실제 그래프 위쪽
  // 뜯는 규칙 = 입자 + 위쪽(Mapper·바람) 전부 → 잘린 입력 없음, 다만 입자 상태는 담지 않음(같은 모습이라고 하지 않음)
  await expect(page.getByTestId('object-closure')).toHaveAttribute('data-runnable', 'runnable')
  await expect(page.getByTestId('object-closure')).toContainText('상태(입자 위치·방향)는 담지 않음')
  await expect(page.getByTestId('object-closure')).toHaveAttribute('data-replay', 'needs-state')
  await panel.getByRole('button', { name: '지금 한 번만 · 방향 뒤집기' }).click()
  await expect(panel.getByRole('status')).toContainText(/입자 \d+개의 지금 방향을 뒤집었어요 · 상태 기록 1번째\(작품은 그대로\)/)
  await panel.getByRole('button', { name: /앞으로의 규칙 · Particles/ }).click()
  await expect(page.locator('.react-flow__node.selected', { hasText: 'Particles (실제 시뮬레이션)' })).toHaveCount(1) // 규칙은 구조에서 그 노드를 골라 고침
})

test('CW-802 법칙이 다른 후보: 값만 1 + 법칙 3이 버전으로 생기고 원래 작품은 그대로', async ({ page }) => {
  await page.goto('/?start=sim')
  await recordedAtLeast(page, 0.5)
  await page.getByRole('button', { name: '구조', exact: true }).click()
  await page.getByRole('button', { name: '법칙이 다른 후보 만들기' }).click()
  await expect(page.locator('.loop-toast')).toContainText('후보 4개를 버전으로 만들었어요(원래 작품 그대로)')
  await expect(page.getByRole('button', { name: 'B 실험' })).toBeEnabled()
})

test('CW-805 끌기 조작기: 실제 입자 고름 → "끌어서 조절하기 만들기" → 결과를 끌면 Coupling·Noise가 바뀜 → 실행 취소 한 칸 → 끄면 다시 고르기', async ({ page }) => {
  await page.goto('/?start=sim')
  await recordedAtLeast(page, 1)
  const canvas = page.getByTestId('clean-result-canvas'), box = (await canvas.boundingBox())!
  await page.mouse.move(box.x + box.width * 0.1, box.y + box.height * 0.1); await page.mouse.down(); await page.mouse.move(box.x + box.width * 0.5, box.y + box.height * 0.6, { steps: 5 }); await page.mouse.up()
  await page.getByRole('button', { name: '끌어서 조절하기 만들기' }).first().click()
  const bar = page.getByRole('complementary', { name: '끌기 조작기' })
  await expect(bar).toContainText('Particles (실제 시뮬레이션)')
  await expect(canvas).toHaveAttribute('data-control-drag', 'on')
  // 오른쪽으로 화면의 30%, 위로 20% 끌기 → Coupling 0.1 + 0.3 = 0.4, Noise 0.5 + 0.2 = 0.7
  await page.mouse.move(box.x + box.width * 0.3, box.y + box.height * 0.6); await page.mouse.down()
  await page.mouse.move(box.x + box.width * 0.6, box.y + box.height * 0.4, { steps: 6 }); await page.mouse.up()
  await page.getByRole('button', { name: '구조', exact: true }).click()
  await page.getByRole('button', { name: 'Particles (실제 시뮬레이션)', exact: true }).first().click()
  await page.getByLabel('Inspector').getByText('상세 매개변수', { exact: true }).click()
  await expect(page.getByRole('spinbutton', { name: 'Coupling 값' })).toHaveValue('0.4')
  await expect(page.getByRole('spinbutton', { name: 'Noise 값' })).toHaveValue('0.7')
  await page.getByRole('button', { name: '실행 취소', exact: true }).click()
  await expect(page.getByRole('spinbutton', { name: 'Coupling 값' })).toHaveValue('0.1')
  await page.getByRole('button', { name: '결과', exact: true }).click()
  await bar.getByRole('button', { name: '끄기(고르기로)' }).click()
  await expect(canvas).not.toHaveAttribute('data-control-drag', 'on')
})

// R0-SIMREACH-01: 그림 연결만 끊고 정렬도 → 소리는 남기면 입자는 계속 돈다 — 구조·Inspector가 그것을 그대로 말한다("결과에 아직 반영 안 됨" 아님).
// 소리 증거는 브라우저 Web Audio가 낸 값(변조 지수)이고, 스피커에서 실제로 들린다는 증거가 아니다.
test('R0-SIMREACH-01 입자 그림 연결만 끊으면 입자·Mapper·Sensor/Noise는 여전히 실제 계산(그림에는 안 그림) → 소리 연결도 끊으면 반영 안 됨 → 실행 취소로 돌아옴', { tag: '@realtime' }, async ({ page }) => {
  await page.goto('/?start=sim')
  await recordedAtLeast(page, 0.5)
  await page.getByRole('region', { name: '결과 전용 화면' }).hover(); await page.getByRole('button', { name: '소리 켜기' }).click()
  const meter = page.getByTestId('audio-plug-meter'), canvas = page.getByTestId('clean-result-canvas')
  await expect(meter).toHaveAttribute('data-audio-state', 'sounding')
  const card = (id: string) => page.locator(`.react-flow__node[data-id="${id}"]`)
  const chain = ['node-particles-sim', 'node-mapper', 'node-sensor-noise']
  const support = { 'node-mapper': 'mapper · 실제 입자 시뮬레이션 조절에 쓰임', 'node-sensor-noise': 'source · Mock 신호 → 실제 입자 시뮬레이션' }
  const computed = async (particle: string) => {
    for (const id of chain) {
      await expect(card(id).locator('.coverage-badge')).toHaveCount(0)
      await expect(card(id).locator('.module-node')).not.toHaveAttribute('data-coverage', 'none')
    }
    await expect(card('node-particles-sim').locator('.module-support')).toHaveText(particle)
    for (const [id, text] of Object.entries(support)) await expect(card(id).locator('.module-support')).toHaveText(text)
  }
  const reach = page.getByLabel('Inspector').locator('.inspector-reach')
  await page.getByRole('button', { name: '구조', exact: true }).click()
  await page.getByText('연결 편집 · 키보드 대안').click()
  await computed('visual · 실제 입자 시뮬레이션 · 정렬도가 실제 소리 조절')

  // 1) 그림 연결만 끊음 — 소리 연결은 그대로
  await page.getByRole('button', { name: 'edge-sim-result 연결 해제' }).click()
  await computed('visual · 실제 입자 시뮬레이션 · 정렬도가 실제 소리 조절')
  await page.getByRole('button', { name: 'Particles (실제 시뮬레이션)', exact: true }).first().click()
  await expect(reach).toHaveAttribute('data-reach', 'web-audio sim')
  await expect(reach).toContainText('실제 입자 시뮬레이션 — 결과에 (소리 등으로) 닿음 → 실제 입자 시뮬레이션이 상태를 계산(그림에는 안 그림)')
  await expect(reach).not.toContainText('아직 반영 안 됨')
  await page.screenshot({ path: 'test-results/r0-simreach-1-picture-cut-1440x900.png' })
  await page.setViewportSize({ width: 900, height: 700 })
  await computed('visual · 실제 입자 시뮬레이션 · 정렬도가 실제 소리 조절')
  await expect(reach).toContainText('그림에는 안 그림')
  await page.screenshot({ path: 'test-results/r0-simreach-1-picture-cut-900x700.png' })
  await page.setViewportSize({ width: 1440, height: 900 })
  // 표시가 사실과 같은지: 그림에는 입자가 없고(안 그림), 정렬도는 여전히 소리 변조 지수를 움직인다(계산함)
  await page.getByRole('button', { name: '결과', exact: true }).click()
  await appRuns(page, 0.5)
  await expect.poll(() => canvas.getAttribute('data-sim')).toBe('')
  await expect.poll(async () => Number(await meter.getAttribute('data-audio-index')), { timeout: 5000 }).toBeGreaterThan(0)

  // 2) 남은 소리 연결도 끊음 — 이제 입자와 그 입력 위쪽은 결과에 닿지 않는다
  await page.getByRole('button', { name: '구조', exact: true }).click()
  await page.getByRole('button', { name: 'edge-sim-fm 연결 해제' }).click()
  for (const id of chain) {
    await expect(card(id).locator('.coverage-badge')).toHaveText('결과에 아직 반영 안 됨')
    await expect(card(id).locator('.module-node')).toHaveAttribute('data-coverage', 'none')
  }
  await expect(reach).toHaveAttribute('data-reach', 'none')
  await expect(reach).toContainText('없음 — 결과가 이 노드를 읽지 않음(결과에 아직 반영 안 됨)')
  await page.screenshot({ path: 'test-results/r0-simreach-2-sound-cut-1440x900.png' })
  await page.setViewportSize({ width: 900, height: 700 })
  for (const id of chain) await expect(card(id).locator('.coverage-badge')).toHaveCount(1)
  await page.screenshot({ path: 'test-results/r0-simreach-2-sound-cut-900x700.png' })
  await page.setViewportSize({ width: 1440, height: 900 })

  // 3) 실행 취소 한 칸 → 소리 연결이 돌아오고 표시도 1)로 · 한 칸 더 → 처음(그림에 이어짐)
  await page.getByRole('button', { name: '실행 취소', exact: true }).click()
  await computed('visual · 실제 입자 시뮬레이션 · 정렬도가 실제 소리 조절')
  await expect(reach).toContainText('그림에는 안 그림')
  await page.screenshot({ path: 'test-results/r0-simreach-3-undo-1440x900.png' })
  await page.getByRole('button', { name: '실행 취소', exact: true }).click()
  await computed('visual · 실제 입자 시뮬레이션 · 정렬도가 실제 소리 조절')
  await expect(reach).toContainText('실제 입자 시뮬레이션 — 결과의 그림 입력에 이어짐 → 실제 입자 시뮬레이션(CPU, 상태 있음)')
})
