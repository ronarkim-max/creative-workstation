/**
 * ① AI가 작품을 짓기(사용자 2026-11-16 21:59) — 진짜 브라우저: 한 문장 → 그림이 한 색으로 멈춘 답 → 앱이 돌려 보고 picture-flat 문제를 돌려줌 →
 * 고친 답 → 검토에서 묶음별 표시(발명·관찰 뒤 고침) → 소리 묶음만 남겨 적용 → 실행 취소.
 * 등급: e2e-fake(실제 앱·실제 관찰, **모델 답은 가짜 다리** — real-ai 아님).
 */
import { expect } from '@playwright/test'
import { test } from './fixtures.ts'
import { recordedAtLeast } from './wait.ts'

test('AI 짓기: 한 색 그림 → 자동 고침 → 묶음(발명·교정) → 일부만 채택 → 실행 취소(가짜 모델)', async ({ page }) => {
  await page.addInitScript(() => {
    const w = globalThis as unknown as { __asks: unknown[]; creativeConnections: unknown }
    w.__asks = []
    const no = () => Promise.reject(new Error('not in this test'))
    const voice = [{ add: 'expr-voice', as: 'hum', label: 'e2e 낮은 숨', code: '0.2 * sin(2 * pi * 90 * t)' }, { connect: { from: '$hum.out', to: 'node-result.audio' } }]
    const answers = [
      { summary: '빛과 숨', steps: [{ add: 'expr-picture', as: 'pic', label: 'e2e 물결 그림', code: '0.5' }, { connect: { from: '$pic.out', to: 'node-result.image', replace: true } }, ...voice] },
      { summary: '빛과 숨', steps: [{ add: 'expr-picture', as: 'pic', label: 'e2e 물결 그림', code: 'sin(u * 10 + t * 2) * v' }, { connect: { from: '$pic.out', to: 'node-result.image', replace: true } }, ...voice] },
    ]
    const boundary = { route: 'local-ollama', paidApi: 'blocked', network: 'localhost-only', tools: 'none', writes: 'none-until-human-applies' }
    w.creativeConnections = Object.freeze({ askLocalAI: no, sendOsc: no, blenderRequest: no,
      askLocalAIPlan: (x: unknown) => { w.__asks.push(x); return Promise.resolve({ model: 'fake-test-model', boundary, content: JSON.stringify(answers[Math.min(w.__asks.length - 1, 1)]) }) } })
  })
  await page.goto('/?start=work1')
  await recordedAtLeast(page, 0.5)
  await page.getByRole('button', { name: '구조', exact: true }).click()
  await page.getByRole('button', { name: 'AI 요청', exact: true }).click()
  await page.getByLabel('AI에게 요청할 변경').fill('숨 쉬는 소리와 번지는 빛')
  await page.getByRole('button', { name: '로컬 AI에게 구조 제안 받기' }).click()
  await page.getByRole('button', { name: '변경 검토', exact: true }).click()
  const review = page.locator('.proposal-review').first()
  await expect(review).toContainText('고쳐서 2번째에 됨', { timeout: 60000 })
  const asks = await page.evaluate(() => (globalThis as unknown as { __asks: { feedback: string | null; graph: { world?: { apps: { app: string; connected: boolean }[] } } }[] }).__asks)
  expect(asks[1]!.feedback).toMatch(/\[picture-flat\]/)
  expect(asks[0]!.graph.world?.apps.map((a) => a.app)).toEqual(['td', 'blender', 'max', 'live']) // 바깥 세계도 AI에게(여기선 받은 구조 없음 → 연결 안 됨)
  const groups = review.getByTestId('ai-plan-groups')
  // 묶음 고르기 칸은 정확히 둘(3718464에서 생긴 '개별 구조 변경 고르기' 스위치는 묶음이 아니라 따로 셈)
  await expect(groups.locator('[data-testid^="ai-group-"]')).toHaveCount(2)
  await expect(groups.locator('label', { hasText: '개별 구조 변경 고르기' })).toHaveCount(1)
  const pic = groups.locator('label', { hasText: 'e2e 물결 그림' }), hum = groups.locator('label', { hasText: 'e2e 낮은 숨' })
  await expect(pic).toContainText('발명'); await expect(pic).toContainText('관찰 뒤 고침')
  await expect(hum).toContainText('발명'); await expect(hum).not.toContainText('관찰 뒤 고침') // 소리는 처음 답과 같음
  await groups.scrollIntoViewIfNeeded(); await groups.screenshot({ path: 'test-results/ai-build-groups.png' })
  await pic.locator('input[type=checkbox]').uncheck()
  await groups.getByRole('button', { name: '고른 묶음만 남기기' }).click()
  await expect(review).toContainText('고른 묶음 1/2개만 남김')
  await review.getByRole('button', { name: '적용', exact: true }).click()
  await expect(page.locator('.react-flow__node', { hasText: 'e2e 낮은 숨' })).toHaveCount(1)
  await expect(page.locator('.react-flow__node', { hasText: 'e2e 물결 그림' })).toHaveCount(0)
  await page.screenshot({ path: 'test-results/ai-build-after-partial.png' })
  await page.keyboard.press('Control+z')
  await expect(page.locator('.react-flow__node', { hasText: 'e2e 낮은 숨' })).toHaveCount(0)
})
