/**
 * AI-BUILD-SHOW-01(사용자 2026-11-18 21:58): 시작 화면 '만들게 하기' — 보는 화면(결과 보기) 한가운데에 진행(어떤 AI · 몇 번째 · 무엇)이 보이고,
 * 검사를 통과한 답은 검토 칸을 찾아가지 않아도 바로 화면에 뜨며(소리·그림), 실행 취소 한 번이면 빈 작품. 멈추기 · 검사 실패는 넣지 않음.
 * 등급: e2e-fake(실제 앱·실제 검사·실제 결과 화면, **모델 답은 가짜 다리** — real-ai 아님).
 */
import { expect, type Page } from '@playwright/test'
import { test } from './fixtures.ts'

const GOOD = { summary: '숨 쉬는 빛', steps: [
  { add: 'expr-picture', as: 'pic', label: 'e2e 숨 그림', code: 'sin(u * 10 + t * 2) * v' }, { connect: { from: '$pic.out', to: 'node-result.image', replace: true } },
  { add: 'expr-voice', as: 'hum', label: 'e2e 낮은 숨', code: '0.2 * (0.6 + 0.4 * sin(t * 1.5)) * sin(2 * pi * 90 * t)' }, { connect: { from: '$hum.out', to: 'node-result.audio' } }],
  // AI-INTENT-01: 첫 짓기 답은 요청 부분 → 노드 대응표를 함께(앱이 돌려 보고 확인)
  intent: [{ part: '숨 쉬는 빛', by: ['$pic'], behaves: 'changes' }, { part: '낮은 소리', by: ['$hum'], behaves: 'periodic' }] }
const BAD = { summary: '지어낸 포트', steps: [{ add: 'expr-voice', as: 'hum', label: 'e2e 잘못', code: '0.2' }, { connect: { from: '$hum.nope', to: 'node-result.audio' } }] }

/** 가짜 다리: 답은 시험이 풀어 줄 때까지 붙잡아 둠(진행 화면을 보려고) · 멈추기는 붙잡은 부름을 끊음 */
async function fakeBridge(page: Page, answers: unknown[]) {
  await page.addInitScript((answers) => {
    const w = globalThis as unknown as Record<string, unknown> & { __asks: unknown[]; __release: () => void; __cancels: number }
    w.__asks = []; w.__cancels = 0
    let held: { ok: (v: unknown) => void; no: (e: Error) => void } | null = null
    w.__release = () => { const h = held; held = null; h?.ok(null) }
    const no = () => Promise.reject(new Error('not in this test'))
    const boundary = { route: 'subscription-cli', paidApi: 'blocked', network: 'cli-own-service', tools: 'plan-mode-no-tools', writes: 'none-until-human-applies' }
    w.creativeConnections = Object.freeze({ askLocalAI: no, sendOsc: no, blenderRequest: no,
      aiModels: () => Promise.resolve({ status: 'ok', at: 0, models: [], ollama: { status: 'off', note: '' }, laya: { status: 'off', note: '' }, roles: { plan: { pick: 'auto', model: 'cli:claude', by: 'auto', why: '시험' } } }),
      cancelLocalAI: () => { w.__cancels++; const h = held; held = null; h?.no(new Error('AI 부르기를 사람이 멈췄어요')); return Promise.resolve({ stopped: !!h }) },
      askLocalAIPlan: (x: unknown) => { w.__asks.push(x); const n = w.__asks.length - 1
        return new Promise((ok, no) => { held = { ok: () => ok({ model: 'cli:claude', boundary, content: JSON.stringify(answers[Math.min(n, answers.length - 1)]) }), no } }) } })
  }, answers)
}
const release = (page: Page) => page.evaluate(() => (globalThis as unknown as { __release: () => void }).__release())
const asks = (page: Page) => page.evaluate(() => (globalThis as unknown as { __asks: unknown[] }).__asks.length)

async function ask(page: Page, text: string) {
  await page.goto('/')
  await page.getByLabel('AI에게 만들게 할 작품').fill(text)
  await page.getByRole('button', { name: '만들게 하기' }).click()
}

test('AI-BUILD-SHOW-01 만들게 하기: 결과 보기 한가운데 진행 → 검사 통과한 답이 바로 화면에(소리·그림) → 실행 취소 한 번 = 빈 작품', async ({ page }) => {
  await fakeBridge(page, [GOOD])
  await ask(page, '숨 쉬는 빛과 낮은 소리')
  const card = page.getByRole('region', { name: 'AI 짓기' })
  await expect(card).toContainText('Claude가 작품을 짓고 있어요')
  await expect(card.getByTestId('ai-build-step')).toContainText('1번째 시도 · AI에게 묻는 중')
  await expect(card).toContainText('숨 쉬는 빛과 낮은 소리')
  await expect(page.getByRole('button', { name: '결과', exact: true })).toHaveAttribute('aria-pressed', 'true') // 다른 보기로 보내지 않음
  await page.screenshot({ path: 'test-results/ai-first-build-running.png' })
  await release(page)
  await expect(card).toContainText('Claude가 지은 작품을 화면에 띄웠어요')
  await expect(card).toContainText('노드 2개 더함')
  const note = page.locator('.stage-picture small').first() // 결과 화면이 지금 그리는 것(식 그림 장 수 · 소리)
  await expect(note).toContainText('식 그림 1장')
  await page.screenshot({ path: 'test-results/ai-first-build-applied.png' })
  expect(await asks(page)).toBe(1)
  // 바로 고치기: 실행 취소 한 번 → 빈 작품
  await card.getByRole('button', { name: '실행 취소(빈 작품으로)' }).click()
  await expect(card).toHaveCount(0)
  await expect(note).not.toContainText('식 그림') // 빈 작품(Result 노드만)
})

test('AI-BUILD-SHOW-01 구조에서 고치기: 띄운 뒤 바로 구조 보기로 — AI가 지은 노드를 사람이 고칠 수 있음', async ({ page }) => {
  await fakeBridge(page, [GOOD])
  await ask(page, '숨')
  await release(page)
  const card = page.getByRole('region', { name: 'AI 짓기' })
  await card.getByRole('button', { name: '구조에서 고치기' }).click()
  await expect(page.getByRole('button', { name: '구조', exact: true })).toHaveAttribute('aria-pressed', 'true')
  await expect(page.locator('.react-flow__node', { hasText: 'e2e 낮은 숨' })).toHaveCount(1)
  await expect(page.locator('.react-flow__node', { hasText: 'e2e 숨 그림' })).toHaveCount(1)
})

test('AI-BUILD-SHOW-01 멈추기: 첫 답을 기다리는 중에 멈춤 → 부름을 끊고, 띄울 답이 없으니 빈 작품 그대로', async ({ page }) => {
  await fakeBridge(page, [GOOD])
  await ask(page, '멈출 작품')
  const card = page.getByRole('region', { name: 'AI 짓기' })
  await card.getByRole('button', { name: '멈추기' }).click()
  await expect(card).toContainText('멈췄어요 — 띄울 답이 없어요')
  expect(await page.evaluate(() => (globalThis as unknown as { __cancels: number }).__cancels)).toBe(1)
  await expect(page.locator('.stage-picture small').first()).not.toContainText('식 그림') // 빈 작품 그대로
})

test('AI-BUILD-SHOW-01 검사 실패: 지어낸 포트만 오면 고쳐 묻고(진행에 보임), 끝까지 틀리면 넣지 않고 이유를 보임', async ({ page }) => {
  await fakeBridge(page, [BAD])
  await ask(page, '틀릴 작품')
  const card = page.getByRole('region', { name: 'AI 짓기' })
  await release(page)
  await expect(card.getByTestId('ai-build-step')).toContainText('2번째 시도 · 문제를 알려 주고 다시 묻는 중')
  await release(page)
  await expect(card).toContainText('답을 띄우지 못했어요')
  await expect(card.getByRole('alert')).not.toBeEmpty()
  await expect(page.locator('.stage-picture small').first()).not.toContainText('식 그림') // 빈 작품 그대로
})

test('AI-BUILD-SHOW-01 멈추기(검사 통과한 답이 있음): 한 색 그림이라 고쳐 묻는 중에 멈춤 → 그때까지 검사를 통과한 첫 답을 띄움 · 실행 취소 가능', async ({ page }) => {
  const FLAT = { summary: '한 색', steps: [{ add: 'expr-picture', as: 'pic', label: 'e2e 한 색 그림', code: '0.5' }, { connect: { from: '$pic.out', to: 'node-result.image', replace: true } },
    { add: 'expr-voice', as: 'hum', label: 'e2e 낮은 숨', code: '0.2 * sin(2 * pi * 90 * t)' }, { connect: { from: '$hum.out', to: 'node-result.audio' } }],
    intent: [{ part: '한 색', by: ['$pic'], behaves: 'changes' }] }
  await fakeBridge(page, [FLAT, GOOD])
  await ask(page, '한 색일 작품')
  const card = page.getByRole('region', { name: 'AI 짓기' })
  await release(page)
  await expect(card.getByTestId('ai-build-step')).toContainText('2번째 시도 · 문제를 알려 주고 다시 묻는 중')
  await card.getByRole('button', { name: '멈추기' }).click()
  await expect(card).toContainText('지은 작품을 화면에 띄웠어요 (멈춘 때까지의 답)')
  await card.getByRole('button', { name: '구조에서 고치기' }).click()
  await expect(page.locator('.react-flow__node', { hasText: 'e2e 한 색 그림' })).toHaveCount(1)
  await page.keyboard.press('Control+z')
  await expect(page.locator('.react-flow__node', { hasText: 'e2e 한 색 그림' })).toHaveCount(0)
})

test('AI-INTENT-01 시연용(MOCK) 노드로 답하면 넣지 않고 고쳐 묻고, 고친 답은 요청 대응표(확인됨)와 함께 띄움 · AI 목록에 시연용 종류가 없음', async ({ page }) => {
  const MOCKY = { summary: 'mock', steps: [{ add: 'source', as: 'noise' }, { add: 'expr-picture', as: 'pic', label: 'e2e mock 그림', code: 'x * v' }, { connect: { from: '$noise.out', to: '$pic.in' } }, { connect: { from: '$pic.out', to: 'node-result.image', replace: true } }],
    intent: [{ part: '숨 쉬는 빛', by: ['$pic'], behaves: 'changes' }] }
  await fakeBridge(page, [MOCKY, GOOD])
  await ask(page, '숨 쉬는 빛과 낮은 소리')
  const card = page.getByRole('region', { name: 'AI 짓기' })
  const sent = await page.evaluate(() => (globalThis as unknown as { __asks: { instruction: string; graph: { kinds: { kind: string }[] } }[] }).__asks[0]!)
  expect(sent.graph.kinds.map((k) => k.kind)).not.toEqual(expect.arrayContaining(['source']))
  expect(sent.instruction).toMatch(/"intent"/)
  await release(page)
  await expect(card.getByTestId('ai-build-step')).toContainText('2번째 시도 · 문제를 알려 주고 다시 묻는 중')
  const second = await page.evaluate(() => (globalThis as unknown as { __asks: { feedback: string | null }[] }).__asks[1]!.feedback)
  expect(second).toMatch(/mock-node/)
  await release(page)
  await expect(card).toContainText('Claude가 지은 작품을 화면에 띄웠어요')
  const table = card.getByTestId('ai-build-intent')
  await expect(table).toContainText('숨 쉬는 빛'); await expect(table).toContainText('낮은 소리')
  await expect(table.locator('tr[data-ok="false"]')).toHaveCount(0)
  await expect(page.locator('.react-flow__node', { hasText: 'e2e mock 그림' })).toHaveCount(0)
  await page.screenshot({ path: 'test-results/ai-intent-table.png' })
})
