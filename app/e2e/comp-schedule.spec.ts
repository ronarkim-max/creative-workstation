// CW-302 S1 — 공통 시간표 상태가 외부 연결 칸에 정직하게 보임(진짜 브라우저 · 데스크톱 다리 없음).
// 결과 화면이 돌면 작품 시간이 가고, 다리가 없는 TD는 "기다리는 중"(가짜 값 없음). TD leader의 끊김 멈춤·재맞춤은 단위 시험(comp-schedule.test.ts — 연결 알림이 필요).
import { expect, test } from '@playwright/test'

test('CW-302 S1: 공통 시간표 — 네 영역 실행기 상태 · TD 기다림(가짜 값 없음) · 결과 화면이 작품 시간을 냄 · leader 바꾸면 세대 +1', async ({ page }) => {
  await page.goto('/?start=example')
  await page.getByRole('button', { name: '구조', exact: true }).click()
  await page.getByText('외부 프로그램 연결 · Max / TouchDesigner / Blender').click()
  const panel = page.getByRole('region', { name: '공통 시간표' })
  await expect(panel).toBeVisible()
  const execs = panel.getByRole('list', { name: '실행기 상태' }).getByRole('listitem')
  await expect(execs).toHaveCount(4)
  await expect(execs.filter({ hasText: '센서·외부 앱 · td' })).toContainText('기다리는 중')
  await expect(panel.getByRole('list', { name: '공통 시간표 알림' })).toContainText('가짜 값으로 채우지 않아요')
  const t = async () => Number(/작품 시간 ([\d.]+)초/.exec((await panel.textContent()) ?? '')?.[1] ?? NaN)
  await page.getByRole('button', { name: '결과', exact: true }).click()
  await page.waitForTimeout(1500)
  await page.getByRole('button', { name: '구조', exact: true }).click()
  const a = await t()
  expect(a).toBeGreaterThan(0) // 결과 바퀴가 작품 시간을 냄(기본 leader)
  await expect(panel.getByLabel('박자를 이끄는 쪽')).toHaveValue('app-result')
  await panel.getByLabel('박자를 이끄는 쪽').selectOption('td')
  await expect(panel).toContainText('세대 1') // leader 바꿈 = 세대 +1(끊김을 넘어 바꿔 계산하지 않음)
})
