/**
 * D7 AI 카드 선택적 되돌리기(등급: e2e-fake — 진짜 앱 화면·작품 기록·명령 · 가짜 데스크톱 모델 답(진짜 Claude 아님)).
 * 첫 짓기(AI) → 카드가 열린 채 사람이 음악 트랙을 더함(사람 편집 한 칸) → 카드의 'AI가 지은 것만 되돌리기(뒤 편집 유지)' →
 * AI 노드는 없어지고 사람이 더한 트랙은 남음 → Ctrl+Z 한 번이면 되돌림 칸이 취소돼 AI 노드가 돌아옴.
 */
import { expect, type Page } from '@playwright/test'
import { test } from './fixtures.ts'

const GOOD = { summary: '숨', steps: [
  { add: 'expr-voice', as: 'hum', label: 'e2e 낮은 숨', code: '0.2 * sin(2 * pi * 90 * t)' }, { connect: { from: '$hum.out', to: 'node-result.audio' } },
  { add: 'expr-picture', as: 'pic', label: 'e2e 숨 그림', code: 'sin(u * 10 + t * 2) * v' }, { connect: { from: '$pic.out', to: 'node-result.image', replace: true } }],
  intent: [{ part: '숨 쉬는 그림', by: ['$pic'], behaves: 'changes' }] }

async function fake(page: Page) {
  await page.addInitScript((answer) => {
    const no = () => Promise.reject(new Error('not in this test'))
    const boundary = { route: 'subscription-cli', paidApi: 'blocked', network: 'cli-own-service', tools: 'mcp', writes: 'own-only' }
    ;(globalThis as unknown as Record<string, unknown>).creativeConnections = Object.freeze({ askLocalAI: no, sendOsc: no, blenderRequest: no,
      aiModels: () => Promise.resolve({ status: 'ok', at: 0, models: [], ollama: { status: 'off', note: '' }, laya: { status: 'off', note: '' }, roles: { plan: { pick: 'auto', model: 'cli:claude', by: 'auto', why: '시험' } } }),
      cancelLocalAI: () => Promise.resolve({ status: 'off', stopped: false }),
      askLocalAIPlan: async () => ({ model: 'cli:claude', boundary, content: JSON.stringify(answer) }) })
  }, GOOD)
}
const saved = (page: Page) => page.evaluate(() => {
  const r = JSON.parse(localStorage.getItem('cw.autosave.v1') ?? 'null') as { project: string } | null
  if (!r) return null
  const p = JSON.parse(r.project) as { composition: { nodes: Record<string, { label: string }> }; music?: { tracks: { name: string }[] } }
  return { labels: Object.values(p.composition.nodes).map((n) => n.label).sort(), tracks: (p.music?.tracks ?? []).map((t) => t.name) }
})

test('D7 AI 카드: 사람 편집 뒤에도 AI가 지은 것만 되돌림 · 사람 트랙 남음 · Ctrl+Z로 되돌림 칸 취소', async ({ page }) => {
  await fake(page)
  await page.goto('/')
  await page.getByLabel('AI에게 만들게 할 작품').fill('숨 쉬는 그림')
  await page.getByRole('button', { name: '만들게 하기' }).click()
  const card = page.getByRole('region', { name: 'AI 짓기' })
  await expect(card).toContainText('Claude가 지은 작품을 화면에 띄웠어요')
  await expect.poll(async () => (await saved(page))?.labels ?? []).toEqual(expect.arrayContaining(['e2e 낮은 숨', 'e2e 숨 그림']))
  // 사람 편집(카드 열린 채): 음악 트랙 하나 더함
  await page.getByRole('button', { name: '음악', exact: true }).click()
  await page.getByLabel('새 트랙 종류').selectOption({ label: 'FM 베이스' }); await page.getByRole('button', { name: '트랙 추가' }).click()
  await expect.poll(async () => (await saved(page))?.tracks ?? []).toContain('FM 베이스')
  await expect(card.getByRole('button', { name: /^실행 취소/ })).toHaveCount(0) // 뒤 편집이 있으면 '빈 작품으로'는 안 보임(예전 그대로)
  const revert = card.getByRole('button', { name: 'AI가 지은 것만 되돌리기(뒤 편집 유지)' })
  await expect(revert).toBeVisible()
  await card.screenshot({ path: 'test-results/ai-build-revert-card.png' })
  await revert.click()
  await expect.poll(async () => (await saved(page))?.labels ?? []).not.toContain('e2e 숨 그림')
  const after = (await saved(page))!
  expect(after.labels).not.toContain('e2e 낮은 숨')
  expect(after.tracks).toContain('FM 베이스') // 사람 편집 유지
  await page.locator('body').click({ position: { x: 2, y: 2 } })
  await page.keyboard.press('Control+z') // 되돌림 칸 자체도 한 칸
  await expect.poll(async () => (await saved(page))?.labels ?? []).toEqual(expect.arrayContaining(['e2e 낮은 숨', 'e2e 숨 그림']))
  expect((await saved(page))!.tracks).toContain('FM 베이스')
})
