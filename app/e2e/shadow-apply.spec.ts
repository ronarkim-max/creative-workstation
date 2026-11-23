/**
 * PD-12 CW-402·GAP-008: 검토한 변경을 작품 박자의 다음 마디에 적용(Shadow 준비→arm→commit). 등급: e2e(진짜 브라우저 · 실제 결과 시계).
 */
import { expect } from '@playwright/test'
import { test } from './fixtures.ts'
import { recordedAtLeast } from './wait.ts'

test('PD-12 박자에 맞춰 적용: 모의 제안 → 박자 켜기(실행 취소 한 칸) → 다음 마디에 예약 → 목표 시각에 적용 · 실행 취소로 되돌림', async ({ page }) => {
  await page.goto('/?start=work1')
  await recordedAtLeast(page, 0.5)
  await page.getByRole('button', { name: '나란히', exact: true }).click()
  await page.getByRole('switch', { name: 'AI 요청' }).or(page.getByRole('button', { name: 'AI 요청', exact: true })).first().click()
  const ai = page.getByRole('region', { name: 'AI 요청' })
  await ai.locator('summary', { hasText: '모의 제안 시험' }).click()
  await ai.getByRole('button', { name: '선택 대상에 제안 만들기' }).click()
  await page.getByRole('switch', { name: '변경 검토' }).or(page.getByRole('button', { name: '변경 검토', exact: true })).first().click()
  const sched = page.getByRole('group', { name: '박자에 맞춰 적용' })
  await expect(sched).toBeVisible()
  await sched.getByRole('button', { name: /박자 켜기/ }).click()
  await expect(page.getByRole('button', { name: '실행 취소' })).toHaveAttribute('title', /박자: 120 BPM/)
  await sched.getByLabel('적용 시점').selectOption('bar')
  // FLAKY-CAUSES-01(2026-11-11, 재서 확인): 예약 글("다음 마디(…초)에 적용 예약")은 적용되는 순간 "적용했어요"로 바뀐다. 마디(2초) 경계 약 0.1초 전에 누르면
  // 예약 글이 약 0.1초만 보여 시험이 읽기 전에 사라졌다(경계 120ms 전에 맞춰 누른 2번 모두 실패 · 그때도 예약 글은 화면에 그려졌음). "결과 계산이 느려요" 알림은 통과한 실행에도 떠 있었다(원인 아님).
  // 예약 글이 화면에 그려졌는지를 페이지 안에서 기록해(잠깐이어도 놓치지 않음) 적용 뒤에 확인한다 — 확인하는 내용은 같다.
  await page.evaluate(() => {
    type G = { document: { body: { textContent: string | null } }; MutationObserver: new (f: () => void) => { observe(node: unknown, o: Record<string, boolean>): void }; cwSawScheduled?: boolean }
    const g = globalThis as unknown as G; g.cwSawScheduled = false
    new g.MutationObserver(() => { if (g.document.body.textContent?.includes('다음 마디(')) g.cwSawScheduled = true }).observe(g.document.body, { childList: true, characterData: true, subtree: true })
  })
  await expect(page.locator('body')).not.toContainText('다음 마디(') // 누르기 전에는 없다
  await sched.getByRole('button', { name: '박자에 맞춰 적용' }).click()
  await expect(page.locator('body')).toContainText('적용했어요 — 목표', { timeout: 6000 })
  expect(await page.evaluate(() => (globalThis as unknown as { cwSawScheduled?: boolean }).cwSawScheduled), '적용 전에 "다음 마디(…초)에 적용 예약" 글이 화면에 그려졌어야 함').toBe(true)
  await expect(page.getByRole('button', { name: '실행 취소' })).toHaveAttribute('title', /모의 제안/)
  await page.getByRole('button', { name: '실행 취소' }).click()
  await expect(page.getByRole('button', { name: '실행 취소' })).toHaveAttribute('title', /박자: 120 BPM/)
})
