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
  // 변조 지수 = FM 기본 지수 × 정렬도(같은 바퀴의 값) — 둘 다 화면이 낸 값
  await expect.poll(async () => {
    const c = await simValue(page), idx = Number(await meter.getAttribute('data-audio-index'))
    return c !== null && Math.abs(idx - 2.5 * c) < 0.02
  }, { timeout: 5000 }).toBe(true)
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
