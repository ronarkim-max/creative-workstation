/**
 * AI-MODELS-02 진짜 Chromium + 가짜 데스크톱 다리: 'AI 모델' 칸이 이 컴퓨터에서 찾은 것(가짜 Ollama 목록·구독 CLI·Laya)을 카드로 보이고,
 * 역할마다 지금 쓰는 모델·누가 골랐는지·왜를 보이며, 사람이 역할 모델을 바꾸면 다리로 보내고 표시가 바뀜. 라우터는 Laya 답 + 규칙 답을 나란히.
 * 실제 모델은 부르지 않음(가짜 다리).
 */
import { expect, test } from './fixtures.ts'

test('가짜 데스크톱 AI 모델: 찾은 모델 카드 · 역할별 자동 · 사람이 고름 · 라우터는 Laya와 규칙 답 나란히', async ({ page }) => {
  await page.addInitScript(() => {
    const g = globalThis as any
    g.__roleSets = []
    const role = (model: string, why: string) => ({ pick: 'auto', model, by: 'auto', why })
    g.creativeConnections = {
      localModels: async () => ({ models: [{ name: 'cli:claude', size: null, family: 'Claude (구독 · Claude Code CLI)' }, { name: 'qwen3:14b', size: 9.3e9, family: '14.8B' }], chosen: 'qwen3:14b' }),
      setLocalModel: async ({ model }: any) => ({ chosen: model }),
      aiModels: async () => ({ status: 'ok', at: 1, models: [{ name: 'cli:claude', size: null, family: 'Claude (구독 · Claude Code CLI)' }, { name: 'qwen3:14b', size: 9.3e9, family: '14.8B' }, { name: 'qwen2.5-coder:7b', size: 4.7e9, family: '7.6B' }],
        ollama: { status: 'ok' }, laya: { status: 'ok', model: 'laya-multilingual' },
        roles: { plan: role('cli:claude', '구조 짓기는 Claude Code(구독 사용량 · 종량제 아님) — 사용자 결정 2026-11-18') /* AI-AUTO-PLAN-CLI: desktop/ai-models.cjs autoPick이 내는 글 그대로 */, code: role('qwen2.5-coder:7b', '이름에 coder가 있는 Ollama 모델'), explain: role('qwen2.5-coder:7b', '가장 작은 것'), route: role('laya', 'Laya(laya-multilingual) 켜짐'), classify: role('laya', 'Laya 켜짐') } }),
      setAiModelRole: async ({ role: r, model }: any) => { g.__roleSets.push([r, model]); return { role: r, pick: model, model, by: 'person', why: '사람이 고름' } },
      layaClassify: async () => ({ status: 'ok', id: 'explore', score: 0.82, model: 'laya-multilingual', scores: { explore: 0.82, tune: 0.1, open: 0.08 } }),
    }
  })
  await page.goto('/?start=example')
  await page.getByRole('button', { name: '구조', exact: true }).click()
  await page.getByRole('button', { name: 'AI 요청', exact: true }).click()
  const panel = page.getByRole('group', { name: 'AI 모델' })
  await panel.locator('summary').first().click()
  await expect(panel).toContainText('Ollama 켜짐')
  await expect(panel).toContainText('Laya 켜짐(laya-multilingual)')
  await panel.getByText(/^모델 카드 \d+개/).click()
  const cards = panel.getByLabel('모델 카드')
  await expect(cards).toContainText('로컬 qwen2.5-coder:7b · 설치됨 · 구조')
  await expect(cards).toContainText('GPT (구독 · Codex CLI) · 설치 전') // 찾지 못한 것은 설치 전
  await expect(cards).toContainText('ACE-Step 1.5 · 설치 전 · 결과만(구조 없음)')
  await expect(cards).toContainText('MAP-Elites(앱 안 탐색) · 앱 안')
  await expect(panel.getByLabel('식·코드 쓰기 지금 쓰는 것')).toContainText('qwen2.5-coder:7b · 자동 — 이름에 coder')
  await expect(panel.getByLabel('작업 유형·도구 고르기 지금 쓰는 것')).toContainText('laya · 자동')
  // 사람이 식·코드 역할을 구독 Claude로
  await panel.getByLabel('식·코드 쓰기 모델').selectOption('cli:claude')
  await expect(panel.getByLabel('식·코드 쓰기 지금 쓰는 것')).toContainText('cli:claude · 사람이 고름')
  expect(await page.evaluate(() => (globalThis as any).__roleSets)).toEqual([['code', 'cli:claude']])
  // AI-AUTO-PLAN-CLI(사용자 결정 2026-11-18): 구조 짓기 자동 기본은 Claude Code — 무엇을·왜(구독 사용량 · 종량제 아님)가 보이고, 사람이 언제든 바꿀 수 있음
  const planNow = panel.getByLabel('구조 계획(노드·연결·값·잇기) 지금 쓰는 것')
  await expect(planNow).toContainText('cli:claude · 자동 — 구조 짓기는 Claude Code(구독 사용량 · 종량제 아님)')
  await panel.getByLabel('구조 계획(노드·연결·값·잇기) 모델').selectOption('qwen3:14b')
  await expect(planNow).toContainText('qwen3:14b · 사람이 고름')
  expect(await page.evaluate(() => (globalThis as any).__roleSets)).toEqual([['code', 'cli:claude'], ['plan', 'qwen3:14b']])
  // 라우팅 역할에는 Laya·규칙만 고를 수 있음
  await expect(panel.getByLabel('작업 유형·도구 고르기 모델').locator('option')).toHaveText(['자동', 'Laya — laya-multilingual', '규칙 라우터(앱 안 · Laya 아님)'])
  // 라우터(LAYA-HYBRID-01 — 11-16 실측으로 정함): 규칙이 확신하는 글은 규칙이 고르고 Laya 답은 나란히
  await page.getByLabel('AI에게 요청할 변경').fill('더 밝게 해줘')
  await page.getByRole('button', { name: '라우터로 도구 고르기' }).click()
  const status = page.getByRole('status').filter({ hasText: '도구:' })
  await expect(status).toContainText('규칙이 확신 — Laya는 다양하게 탐색 0.82')
  await expect(page.getByLabel('Laya 답(나란히)')).toContainText('Laya는 다양하게 탐색 — 다르게 봄')
  // 규칙 단서가 없는 글은 Laya가 고르고 규칙 답이 나란히
  await page.getByLabel('AI에게 요청할 변경').fill('음 그냥 이 느낌으로')
  await page.getByRole('button', { name: '라우터로 도구 고르기' }).click()
  await expect(status).toContainText('MAP-Elites 탐색')
  await expect(status).toContainText('규칙이 애매 → Laya(laya-multilingual) 골랐음 0.82')
  await expect(page.getByLabel('규칙 라우터 답(나란히)')).toContainText('앱 안 규칙 라우터는 열린 창작·코드 작성')
})
