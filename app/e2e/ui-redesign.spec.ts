/**
 * UI-REDESIGN-01(사용자 11-19 22:15 "노브랑 슬라이드들이 일자로 쫙 … 조작하기 어려운 것 같아"): 체인 값은 막대 줄이 아니라 노브 격자 · 정밀 편집은 그대로.
 * 판정: 체인 칸에 가로 막대(input range) 0개 · 노브를 화살표로 돌리면 같은 값 칸이 바뀜(같은 명령 · 실행 취소 한 칸) · 숫자 칸에 직접 쓴 값이 노브에 반영 · 두 번 누르면 기본값.
 */
import { expect, test } from './fixtures.ts'

test('UI-REDESIGN-01: 체인 값 = 노브 격자 · 화살표·직접 입력·두 번 누르기·실행 취소', async ({ page }) => {
  await page.goto('/?start=example')
  await page.getByRole('button', { name: '음악', exact: true }).click()
  await page.getByLabel('새 트랙 종류').selectOption({ label: 'FM 베이스' }); await page.getByRole('button', { name: '트랙 추가' }).click()
  const chain = page.getByRole('region', { name: 'FM 베이스 체인' })
  await expect(chain).toBeVisible()
  await expect(chain.locator('input[type=range]')).toHaveCount(0)
  const knobs = chain.getByRole('slider')
  expect(await knobs.count()).toBeGreaterThan(10)
  const num = chain.getByRole('spinbutton', { name: 'FM 베이스 FM 음원(2-오퍼레이터) 변조 지수', exact: true })
  const before = Number(await num.inputValue())
  const knob = chain.getByRole('slider', { name: 'FM Index 노브' })
  await knob.focus(); await knob.press('PageUp')
  await expect.poll(async () => Number(await num.inputValue())).toBeGreaterThan(before)
  await page.getByRole('button', { name: '음악 실행 취소' }).click()
  await expect.poll(async () => Number(await num.inputValue())).toBe(before)
  await num.fill('7'); await num.press('Enter')
  await expect(knob).toHaveAttribute('aria-valuetext', '7')
  await knob.dblclick() // 기본값 = 모듈 '초기화'가 주는 값과 같아야 함
  await expect.poll(async () => Number(await num.inputValue())).not.toBe(7)
  const viaDbl = Number(await num.inputValue())
  await num.fill('7'); await num.press('Enter')
  await chain.getByRole('button', { name: 'FM 음원(2-오퍼레이터) 초기화' }).click()
  await expect.poll(async () => Number(await num.inputValue())).toBe(viaDbl)
})
