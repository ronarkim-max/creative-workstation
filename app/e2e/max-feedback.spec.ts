/**
 * MAX-FEEDBACK-01 — 화면 길: 구조 화면 "Max 파일" → 되먹임 고리가 든 패치 읽기(읽기만) → "되먹임 고리 옮기기"에서 읽은 점화식·잃는 것 →
 * 그림 구조로 작품에 넣기(입력 식 → 되먹임 식 → 식 그림, 명령 한 묶음) → 구조 보기에 보통 식 노드 셋 → 실행 취소 한 번이면 빠짐. 받는 꼴이 아닌 고리는 이유와 함께 거절.
 * 등급: e2e(진짜 Chromium · 진짜 앱 · 진짜 분석기) + **새로 만든 패치 글**(src/loop/max-feedback.fixture.ts — 실제 Max가 저장한 파일·실제 Max 값 아님).
 * 수열이 기준과 같은지는 단위(src/loop/max-feedback.test.ts — 실제 결과 바퀴)와 측정(tools/maxfb-measure.ts — 진짜 Blender)이 잰다.
 */
import { expect } from '@playwright/test'
import { test } from './fixtures.ts'
import { feedbackCases } from '../src/loop/max-feedback.fixture.ts'

const file = (name: string) => ({ name: `${name}.maxpat`, mimeType: 'application/json', buffer: Buffer.from(feedbackCases().find((c) => c.name === name)!.text) })

test('MAX-FEEDBACK-01: Max 되먹임 고리 → 점화식·잃는 것 표시 → 그림 구조로 작품에 넣기 → 실행 취소 · 못 옮기는 고리는 이유', async ({ page }) => {
  test.setTimeout(120_000)
  const errors: string[] = []; page.on('pageerror', (e) => errors.push(e.message))
  await page.goto('/?start=example')
  await page.getByRole('button', { name: '명령 검색' }).click()
  await page.getByRole('combobox', { name: '명령 검색' }).fill('Max 파일에서 원리 읽기')
  await page.keyboard.press('Enter')
  const box = page.getByTestId('maxpat-file-taker')
  await box.getByLabel('Max 파일 읽기').setInputFiles([file('comb-100ms-0.9')])
  const moves = box.locator('details[data-max-feedback]')
  await expect(moves).toHaveAttribute('data-max-feedback', '1')
  await moves.locator('summary').click()
  const li = moves.locator('li[data-feedback="read"]')
  await expect(li).toContainText('y[n] = x[n] + 0.9·y[n−D]'); await expect(li).toContainText('D = 100 ms')
  await expect(li).toContainText('3걸음 지연'); await expect(li).toContainText('100 ms(소리 샘플 단위) → 3프레임')
  await expect(li.locator('code').filter({ hasText: 'delay(y, 2 * dt)' })).toBeVisible()
  await li.getByRole('button', { name: /그림 구조로 작품에 넣기/ }).click()
  await expect(li.getByRole('status')).toContainText('작품에 넣었어요')
  const nav = page.getByRole('navigation', { name: '구조 고르기' }), nodes = page.getByTestId('structure-canvas').locator('.react-flow__node')
  await nav.getByRole('button', { name: '우리 구조' }).click()
  await expect(nodes.filter({ hasText: 'Max 되먹임' })).toHaveCount(1); await expect(nodes.filter({ hasText: '되먹임 입력(2초마다 두드림)' })).toHaveCount(1); await expect(nodes.filter({ hasText: '되먹임이 움직이는 식 그림' })).toHaveCount(1)
  await page.getByRole('button', { name: '실행 취소', exact: true }).click()
  await expect(nodes.filter({ hasText: /되먹임/ })).toHaveCount(0)
  await page.getByRole('button', { name: '다시 실행', exact: true }).click()
  await expect(nodes.filter({ hasText: /되먹임/ })).toHaveCount(3)
  // 받는 꼴이 아닌 고리: 옮기지 않고 이유(단추 없음)
  await nav.getByRole('button', { name: 'Max 파일', exact: true }).click()
  await box.getByLabel(/Max 파일.*읽기/).setInputFiles([file('unknown-box-in-loop')])
  const no = box.locator('details[data-max-feedback] li[data-feedback="refused"]')
  await box.locator('details[data-max-feedback] summary').click()
  await expect(no).toContainText('onepole~ 800 — 고리 안의 이 상자는 옮기지 않아요')
  await expect(box.locator('details[data-max-feedback]').getByRole('button')).toHaveCount(0)
  expect(errors).toEqual([])
})
