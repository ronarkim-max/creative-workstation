/**
 * PD-12 GAP-023 장면 전환(SCENE-01 "기존 버전을 장면으로"). 등급: e2e(진짜 브라우저 · 실제 결과 바퀴).
 * 인터뷰 17라운드: "장면 전환: 즉시, 서서히, 박자·마디에 맞춰, 노브로 섞기." · "박자·템포: 작품마다 켜고 끔".
 */
import { expect } from '@playwright/test'
import { test } from './fixtures.ts'
import { recordedAtLeast } from './wait.ts'

test('PD-12 장면: 후보 버전 → 장면 → 서서히 넘어가기(%가 오르고 도착) · 실행 취소에 안 쌓임 → 값 남기기 = 실행 취소 한 칸 · 박자 켜면 다음 마디 기다림', async ({ page }) => {
  test.setTimeout(90000)
  await page.goto('/?start=work1')
  await recordedAtLeast(page, 0.5)
  await page.getByRole('button', { name: '구조', exact: true }).click()
  await page.getByRole('button', { name: '법칙이 다른 후보 만들기' }).click()
  await expect(page.locator('.loop-toast')).toContainText('를 버전으로 만들었어요(원래 작품 그대로)')
  const undo = page.getByRole('button', { name: '실행 취소' })
  const undoBefore = await undo.getAttribute('title')
  /** 결과 보기에서는 위쪽 도구가 숨어 있음 → 구조 보기에서 실행 취소 기록을 읽고 돌아옴 */
  const undoTitle = async () => { await page.getByRole('button', { name: '구조', exact: true }).click(); const t = await undo.getAttribute('title'); await page.getByRole('button', { name: '결과', exact: true }).click(); return t }
  await page.getByRole('button', { name: '결과', exact: true }).click()
  await page.getByRole('navigation', { name: '버전 비교' }).getByRole('button', { name: '장면' }).click()
  const bar = page.getByRole('region', { name: '장면' })
  await expect(bar).toBeVisible()
  const status = bar.getByRole('status')
  await expect(status).toContainText('원래 작품')
  // 값이 다른 후보(3D 문턱)를 고름
  const target = bar.getByLabel('넘어갈 장면')
  const names = await target.locator('option').allTextContents()
  const pick = names.find((n) => /^값/.test(n)) ?? names[1]! // 숫자 값이 다른 후보(법칙 후보는 구조가 달라 남길 값이 없음)
  await target.selectOption({ label: pick })
  await bar.getByRole('group', { name: '전환' }).getByRole('button', { name: '서서히' }).click()
  await bar.getByLabel('서서히 걸리는 초').fill('2')
  await bar.getByRole('button', { name: '넘어가기' }).click()
  await expect(status).toContainText('%', { timeout: 3000 })
  await expect(status).toContainText(`지금 장면: ${pick}`, { timeout: 8000 })
  // 연주 값이라 작품 기록(실행 취소)은 그대로
  expect(await undoTitle()).toBe(undoBefore)
  // 노브로 섞기
  await bar.getByLabel('장면 섞기').fill('0.4')
  await expect(status).toContainText('40%')
  // 값 남기기 = 원래 작품에 한 칸
  await bar.getByRole('button', { name: '이 값을 작품에 남기기' }).click()
  expect(await undoTitle()).toMatch(/장면 값 남기기/)
  await expect(status).toContainText('원래 작품')
  // 박자: 켜면(작품 기록 한 칸) 다음 마디를 고를 수 있고, 넘기면 기다림이 보임
  await bar.getByLabel('박자 켜기').check()
  expect(await undoTitle()).toMatch(/박자: 120 BPM/)
  await bar.getByLabel('템포(BPM)').fill('30') // 마디 = 8초 → 기다림이 보일 만큼 김
  await bar.getByRole('group', { name: '언제' }).getByRole('button', { name: '다음 마디' }).click()
  await bar.getByRole('group', { name: '전환' }).getByRole('button', { name: '즉시' }).click()
  // FLAKY-CAUSES-01(2026-11-11, 재서 확인): 기다림 글은 누른 자리가 마디 경계에서 얼마나 먼가에 달려 있다 — 경계 약 0.25초 안쪽에서 누르면(8초 마디의 약 3%)
  // 상태 글이 0.1초마다 다시 그려지는 사이에 기다림이 끝나 곧바로 "지금 장면"이 된다(경계 30~250ms 전에 맞춰 누른 7번 중 6번 이 줄에서 실패, 0.37초 이상 전은 6번 모두 통과).
  // 그래서 먼저 마디 경계에 맞춘다: 한 번 넘겨 도착(= 경계, 마디 8초 + 여유)을 본 뒤 원래로 돌리고, 경계 직후(남은 기다림 5초 이상)에 다시 넘긴다.
  await bar.getByRole('button', { name: '넘어가기' }).click()
  await expect(status).toContainText(`지금 장면: ${pick}`, { timeout: 12_000 })
  await bar.getByRole('button', { name: '원래 값으로' }).click()
  await expect(status).toContainText('원래 작품')
  await bar.getByRole('button', { name: '넘어가기' }).click()
  await expect(status).toContainText('다음 마디 기다리는 중')
  await bar.getByRole('button', { name: '원래 값으로' }).click()
  await expect(status).toContainText('원래 작품')
})
