/**
 * CW-701·704·706 — 진짜 브라우저에서: 요청 → 틀린 답(지어낸 포트) → 앱이 문제 목록을 다시 줌 → 고친 답 → 복사본에서 돌려 본 결과(근사) →
 * "변경 전 계획" 카드(그래프 변화·쓰는 곳·기준 수정·비용/권한 경계·시도 기록) → 적용 → 실행 기록에 남음 → 실행 취소.
 * 등급: e2e-fake(실제 앱·실제 결과 바퀴·실제 돌려 보기, **모델 답과 경계는 가짜 다리** — real-ai 아님).
 */
import { expect } from '@playwright/test'
import { test } from './fixtures.ts'
import { recordedAtLeast } from './wait.ts'

test('CW-701 AI 구조 제안: 틀린 답 → 자동 수리 → 돌려 본 결과 → 변경 전 계획(경계·시도) → 적용 → 실행 기록 → 실행 취소(가짜 모델)', async ({ page }) => {
  await page.addInitScript(() => {
    const w = globalThis as unknown as { __asks: unknown[]; creativeConnections: unknown }
    w.__asks = []
    const no = () => Promise.reject(new Error('not in this test'))
    const answers = [
      { summary: '포트 지어냄', steps: [{ add: 'expr', as: 'law', code: 'x * 1.4' }, { connect: { from: 'node-particles-sim.nope', to: '$law.in' } }, { connect: { from: '$law.out', to: 'node-audio-fm.mod', replace: true } }] },
      { summary: '고침', steps: [{ add: 'expr', as: 'law', label: '계획 카드 법칙', code: 'x * 1.4' }, { connect: { from: 'node-particles-sim.coherence', to: '$law.in' } }, { connect: { from: '$law.out', to: 'node-audio-fm.mod', replace: true } }] },
    ]
    const boundary = { route: 'local-ollama', paidApi: 'blocked', network: 'localhost-only', tools: 'none', writes: 'none-until-human-applies' }
    w.creativeConnections = Object.freeze({ askLocalAI: no, sendOsc: no, blenderRequest: no,
      askLocalAIPlan: (x: unknown) => { w.__asks.push(x); return Promise.resolve({ model: 'fake-test-model', boundary, content: JSON.stringify(answers[Math.min(w.__asks.length - 1, 1)]) }) } })
  })
  await page.goto('/?start=work1')
  await recordedAtLeast(page, 0.5)
  await page.getByRole('button', { name: '구조', exact: true }).click()
  await page.getByRole('button', { name: 'AI 요청', exact: true }).click()
  await page.getByLabel('AI에게 요청할 변경').fill('무리의 정렬로 소리 변조를 더 세게')
  await page.getByRole('button', { name: '로컬 AI에게 구조 제안 받기' }).click()
  await page.getByRole('button', { name: '변경 검토', exact: true }).click()
  const review = page.locator('.proposal-review').first()
  await expect(review).toContainText('고쳐서 2번째에 됨', { timeout: 60000 })
  await expect(review).toContainText('돌려 본 결과(근사)') // 복사본에서 먼저 돌려 본 결과 — 작품은 아직 그대로
  const asks = await page.evaluate(() => (globalThis as unknown as { __asks: { feedback: string | null }[] }).__asks)
  expect(asks.length).toBe(2)
  expect(asks[1]!.feedback).toMatch(/\[hallucinated-port\]/)
  const card = review.getByRole('region', { name: 'AI 변경 전 계획' })
  await expect(card).toContainText('노드 더하기: 계획 카드 법칙')
  await expect(card).toContainText(/잇기: .*계획 카드 법칙\.out → .*mod \(원래 연결 바꿈\)/)
  await expect(card).toContainText('그 뒤 바뀐 것 없음')
  await expect(card.getByRole('list', { name: '비용·권한 경계' })).toContainText('종량제 API: 막힘')
  await expect(card.getByRole('list', { name: '비용·권한 경계' })).toContainText('AI 부름 2번')
  await expect(card.getByRole('list', { name: '시도 기록' })).toContainText('1번째: hallucinated-port')
  await expect(page.locator('.react-flow__node', { hasText: '계획 카드 법칙' })).toHaveCount(0) // 검토 전엔 작품 그대로
  await review.getByRole('button', { name: '적용', exact: true }).click()
  await expect(page.locator('.react-flow__node', { hasText: '계획 카드 법칙' })).toHaveCount(1)
  await page.getByRole('button', { name: '변경 검토', exact: true }).click()
  const log = review.locator('details.ai-run-log')
  await log.locator('summary').click()
  await expect(log.getByRole('table', { name: 'AI 실행 기록' })).toContainText(/무리의 정렬로.*fake-test-model · 로컬.*2.*accepted.*적용/)
  await page.keyboard.press('Control+z')
  await expect(page.locator('.react-flow__node', { hasText: '계획 카드 법칙' })).toHaveCount(0)
})
