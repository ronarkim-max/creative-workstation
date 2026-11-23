/**
 * PK-12 2단계 — 진짜 브라우저에서 AI 고치기 반복의 구조화된 실패·제한된 재시도. 등급: e2e-fake(실제 앱·실제 결과 바퀴·실제 돌려 보기, **모델 답은 가짜** — real-ai 아님).
 * 증거 묶음이 앱 안에서 실리는 것(소리 엔진·고른 그림 알림)은 붙이는 자리 요청 뒤(requests/PK-12-ai-evidence.md의 e2e) — 여기서는 붙이기 없이 되는 경로만.
 */
import { expect } from '@playwright/test'
import { test } from './fixtures.ts'
import { recordedAtLeast } from './wait.ts'

test('PK-12 지어낸 포트 → 고칠 힌트(실제 입력 포트)가 다음 요청에 실리고, 결과에 안 닿는 법칙 → 이을 곳 힌트, 고친 답만 검토로(가짜 모델)', async ({ page }) => {
  await page.addInitScript(() => {
    const w = globalThis as unknown as { __asks: unknown[]; creativeConnections: unknown }
    w.__asks = []
    const no = () => Promise.reject(new Error('not in this test'))
    const answers = [
      { summary: '포트 지어냄', steps: [{ add: 'expr', as: 'law', code: 'x * 1.4' }, { connect: { from: 'node-particles-sim.coherence', to: '$law.in' } }, { connect: { from: '$law.out', to: 'node-audio-fm.sidebands' } }] },
      { summary: '안 이음', steps: [{ add: 'expr', as: 'law', code: 'x * 1.4' }, { connect: { from: 'node-particles-sim.coherence', to: '$law.in' } }] },
      { summary: '고침', steps: [{ add: 'expr', as: 'law', label: 'PK-12 법칙', code: 'x * 1.4' }, { connect: { from: 'node-particles-sim.coherence', to: '$law.in' } }, { connect: { from: '$law.out', to: 'node-audio-fm.mod', replace: true } }] },
    ]
    w.creativeConnections = Object.freeze({ askLocalAI: no, sendOsc: no, blenderRequest: no,
      askLocalAIPlan: (x: unknown) => { w.__asks.push(x); return Promise.resolve({ model: 'fake-test-model', content: JSON.stringify(answers[Math.min(w.__asks.length - 1, 2)]) }) } })
  })
  await page.goto('/?start=work1')
  await recordedAtLeast(page, 0.5)
  await page.getByRole('button', { name: '구조', exact: true }).click()
  await page.getByRole('button', { name: 'AI 요청', exact: true }).click()
  await page.getByLabel('AI에게 요청할 변경').fill('무리의 정렬로 소리 변조를 더 세게')
  await page.getByRole('button', { name: '로컬 AI에게 구조 제안 받기' }).click()
  await page.getByRole('button', { name: '변경 검토', exact: true }).click()
  const review = page.locator('.proposal-review').first()
  await expect(review).toContainText('고쳐서 3번째에 됨', { timeout: 60000 })
  const asks = await page.evaluate(() => (globalThis as unknown as { __asks: { feedback: string | null; graph: { extraSteps?: unknown } }[] }).__asks)
  expect(asks.length).toBe(3)
  expect(asks[0]!.graph.extraSteps).toBeTruthy() // capability·unable 단계 설명이 AI에게 감
  expect(asks[1]!.feedback).toMatch(/\[hallucinated-port\].*힌트: 입력 포트\(도메인\): .*mod\(control\)/)
  expect(asks[2]!.feedback).toMatch(/\[disconnected-output\].*결과\(소리·그림\)에 닿지 않아요.*힌트: .*→ .*node-audio-fm\.mod/)
  for (const a of asks) if (a.feedback) expect(a.feedback.length).toBeLessThanOrEqual(3800)
  // 작품은 검토 전까지 그대로
  await expect(page.locator('.react-flow__node', { hasText: 'PK-12 법칙' })).toHaveCount(0)
  await review.getByRole('button', { name: '적용', exact: true }).click()
  await expect(page.locator('.react-flow__node', { hasText: 'PK-12 법칙' })).toHaveCount(1)
  await page.keyboard.press('Control+z')
  await expect(page.locator('.react-flow__node', { hasText: 'PK-12 법칙' })).toHaveCount(0)
})

test('PK-12 AI가 꺼져 있으면 한 번만 부르고 멈춘 이유를 구조로 보임(자동 재시도 없음) · AI가 "못 함"으로 답하면 다시 묻지 않고 이유·능력 제안을 보임(가짜 모델)', async ({ page }) => {
  await page.addInitScript(() => {
    const w = globalThis as unknown as { __asks: number; __mode: string; creativeConnections: unknown }
    w.__asks = 0; w.__mode = 'off'
    const no = () => Promise.reject(new Error('not in this test'))
    w.creativeConnections = Object.freeze({ askLocalAI: no, sendOsc: no, blenderRequest: no,
      askLocalAIPlan: () => { w.__asks++; return w.__mode === 'off' ? Promise.reject(new Error("Error invoking remote method 'cw:ai-plan': Error: Local AI unavailable: connect ECONNREFUSED 127.0.0.1:11434"))
        : Promise.resolve({ model: 'fake-test-model', content: JSON.stringify({ summary: '못 함', steps: [{ unable: '고른 소리 구간이 무음이라 바꿀 소리가 없어요' }, { capability: { need: '무음 구간을 채우는 생성기', why: '증거: 무음' } }] }) }) } })
  })
  await page.goto('/?start=work1')
  await recordedAtLeast(page, 0.5)
  await page.getByRole('button', { name: '구조', exact: true }).click()
  await page.getByRole('button', { name: 'AI 요청', exact: true }).click()
  await page.getByLabel('AI에게 요청할 변경').fill('이 소리를 더 크게')
  await page.getByRole('button', { name: '로컬 AI에게 구조 제안 받기' }).click()
  await page.getByRole('button', { name: '변경 검토', exact: true }).click()
  const review = page.locator('.proposal-review').first()
  await expect(review).toContainText('AI를 부를 수 없음(꺼짐·설치 안 됨) — 다시 시도하지 않음', { timeout: 30000 })
  expect(await page.evaluate(() => (globalThis as unknown as { __asks: number }).__asks)).toBe(1)
  await page.evaluate(() => { (globalThis as unknown as { __mode: string }).__mode = 'unable' })
  await page.getByRole('button', { name: 'AI 요청', exact: true }).click()
  await page.getByRole('button', { name: '로컬 AI에게 구조 제안 받기' }).click()
  await page.getByRole('button', { name: '변경 검토', exact: true }).click()
  await expect(review).toContainText('AI가 이대로는 못 한다고 답함(작품 그대로)', { timeout: 30000 })
  await expect(review).toContainText('AI가 못 한다고 한 이유: 고른 소리 구간이 무음이라 바꿀 소리가 없어요')
  await expect(review).toContainText('AI가 제안한 도구 능력(실행 안 함): 무음 구간을 채우는 생성기')
  expect(await page.evaluate(() => (globalThis as unknown as { __asks: number }).__asks)).toBe(2)
})
