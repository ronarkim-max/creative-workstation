/**
 * D5 / FC-10 AI 카드의 길 덩이: 진짜 앱 화면 · AI 짓기 카드에 데스크톱 기록(TaskRoute)의 이유·실제 길·비용·전환/복구 상태가 보이고
 * '다음 부름은 Direct로'가 다음 부름 한 번만 바꾸는 값을 데스크톱에 보냄. 등급: e2e-fake(기록·통로는 가짜 다리 — 실제 라우팅은 desktop/cm-task-route.test.cjs).
 */
import { expect } from '@playwright/test'
import { test } from './fixtures.ts'

const GOOD = { summary: 'D5 숨', steps: [{ add: 'expr-voice', as: 'hum', label: 'e2e 낮은 숨', code: '0.2 * sin(2 * pi * 90 * t)' }, { connect: { from: '$hum.out', to: 'node-result.audio' } }] }

test('D5 카드: Code Mode(Auto) 이유·비용(추정/실측)·후보 · 다음 부름은 Direct로(한 번)', async ({ page }) => {
  await page.addInitScript((answer) => {
    const w = globalThis as unknown as Record<string, unknown> & { __sent: unknown[] }
    w.__sent = []
    const route = {
      requestedMode: 'auto', selectedRoute: 'code-mode', wanted: 'code-mode', class: 'cross-dep', policyVersion: 'd5-route-1', transactionId: 'sess_e2e', status: 'done',
      reasons: ['여러 엔진(app·blender·max) 사이 중간 값 의존: 한 곳에서 읽은 값으로 다른 곳을 지음 → Code Mode(값을 모델이 옮기지 않음)', '재벤치 기준(재벤치 M01 n=3): code-mode ≈20.6 · direct ≈81.2(정규화 — 토큰·왕복·시간)'],
      held: [], pending: [], candidates: ['run_e2e'], estimate: { tokensK: 199.3, turns: 7.7, s: 28.6, from: '재벤치 M01 평균(n=3) — 추정' },
      metrics: { routerMs: 0.9, routerTokens: 0, toolCalls: 3, rejected: 0, unknown: 0, reads: 1, ms: 18400 },
    }
    const report = { status: 'used', used: true, servers: { blender: { ok: true, why: '', route: 'installed-mcp' }, max: { ok: true, why: '', route: 'installed-mcp' } }, calls: 3, writes: { blender: 0, max: 0, td: 0 }, undone: false, route }
    const no = () => Promise.reject(new Error('not in this test'))
    const boundary = { route: 'subscription-cli', paidApi: 'blocked', network: 'cli-own-service', tools: 'mcp', writes: 'own-only' }
    w.creativeConnections = Object.freeze({ askLocalAI: no, sendOsc: no, blenderRequest: no,
      aiModels: () => Promise.resolve({ status: 'ok', at: 0, models: [], ollama: { status: 'off', note: '' }, laya: { status: 'off', note: '' }, roles: { plan: { pick: 'auto', model: 'cli:claude', by: 'auto', why: '시험' } } }),
      cancelLocalAI: () => Promise.resolve({ status: 'off', stopped: false }),
      aiMcpLast: () => Promise.resolve(report), aiMcpUndo: no,
      codeModeSet: (on: boolean, mode?: string, next?: unknown) => { w.__sent.push({ on, mode, next }); return Promise.resolve({ on, mode, next: next ? 'direct' : null, env: 'off', effective: { hybrid: true, write: true } }) },
      askLocalAIPlan: () => Promise.resolve({ model: 'cli:claude', boundary, content: JSON.stringify(answer) }) })
  }, GOOD)
  await page.goto('/')
  await page.getByLabel('AI에게 만들게 할 작품').fill('숨 쉬는 소리')
  await page.getByRole('button', { name: '만들게 하기' }).click()
  const card = page.getByRole('region', { name: 'AI 짓기' })
  const r = card.getByTestId('ai-route-line')
  await expect(r).toContainText('AI 길: Code Mode(Auto) · 미채택 후보 1개(사람 채택 대기)')
  await r.getByRole('button', { name: '길 이유·비용' }).click()
  await expect(card.getByTestId('ai-route-detail')).toContainText('중간 값 의존')
  await expect(card.getByTestId('ai-route-detail')).toContainText('추정 입력 ≈199k 토큰')
  await expect(card.getByTestId('ai-route-detail')).toContainText('이번 실측: 도구 3번·18.4s·토큰 수는 안 옴 · 라우터 0토큰')
  if (process.env.CW_SHOT) await card.screenshot({ path: `${process.env.CW_SHOT}/d5-route-card.png` })
  await r.getByTestId('ai-route-switch').click()
  await expect(r).toContainText('다음 AI 부름 한 번은 Direct')
  const sent = await page.evaluate(() => (globalThis as unknown as { __sent: { mode: string; next?: unknown }[] }).__sent)
  expect(sent.at(-1)!.next).toEqual({ mode: 'direct', from: 'sess_e2e', fromRoute: 'code-mode' })
})
