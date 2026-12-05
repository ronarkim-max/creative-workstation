/**
 * SPEED-PAR-01(사용자 2026-11-21 14:50 "작품 만드는 시간이 너무 느리니까 … 병렬 에이전트 적극적으로"): 첫 짓기는 앱 안 노드 부름 하나 +
 * 프로그램마다 Claude 부름 하나씩이 **동시에** — 카드에 프로그램마다 한 줄, 끝나면 '앱마다 지은 것'에 프로그램마다 결과.
 * 등급: e2e-fake(실제 앱·실제 검사·결과 화면, 모델 답은 가짜 다리).
 */
import { expect } from '@playwright/test'
import { test } from './fixtures.ts'

const GOOD = { summary: '숨 쉬는 빛', steps: [
  { add: 'expr-picture', as: 'pic', label: 'e2e 숨 그림', code: 'sin(u * 10 + t * 2) * v' }, { connect: { from: '$pic.out', to: 'node-result.image', replace: true } },
  { add: 'expr-voice', as: 'hum', label: 'e2e 낮은 숨', code: '0.2 * (0.6 + 0.4 * sin(t * 1.5)) * sin(2 * pi * 90 * t)' }, { connect: { from: '$hum.out', to: 'node-result.audio' } }],
  intent: [{ part: '숨 쉬는 빛', by: ['$pic'], behaves: 'changes' }, { part: '낮은 소리', by: ['$hum'], behaves: 'periodic' }] }

test('SPEED-PAR-01 만들게 하기: 앱 안 부름(parallel · 바깥 앱 없음)과 프로그램별 부름 넷이 동시에 → 카드에 프로그램마다 줄 → 결과에 프로그램마다 지은 것', async ({ page }) => {
  await page.addInitScript((good) => {
    const w = globalThis as unknown as Record<string, unknown> & { __plans: unknown[]; __parts: { app: string; at: number }[]; __release: () => void }
    w.__plans = []; w.__parts = []
    const held: (() => void)[] = []
    w.__release = () => { held.splice(0).forEach((f) => f()) }
    const no = () => Promise.reject(new Error('not in this test'))
    const boundary = { route: 'subscription-cli', paidApi: 'blocked', network: 'cli-own-service', tools: 'plan-mode-no-tools', writes: 'none-until-human-applies' }
    const answer: Record<string, unknown> = {
      blender: { status: 'done', app: 'blender', content: JSON.stringify({ needed: true, summary: '파란 유리 공', built: ['CW_Glass 공 3개', '유리 재질'] }), writes: { blender: 2 } },
      pd: { status: 'done', app: 'pd', content: JSON.stringify({ needed: true, summary: '높이 따라 소리', built: ['[r cw_area] → [osc~] → [dac~]'] }), writes: { pd: 4 } },
      td: { status: 'off', app: 'td', why: 'TouchDesigner 다리 안 붙음' },
      max: { status: 'done', app: 'max', content: JSON.stringify({ needed: false, summary: '', built: [] }), writes: {} },
    }
    w.creativeConnections = Object.freeze({ askLocalAI: no, sendOsc: no, blenderRequest: no,
      aiModels: () => Promise.resolve({ status: 'ok', at: 0, models: [], ollama: { status: 'off', note: '' }, laya: { status: 'off', note: '' }, roles: { plan: { pick: 'auto', model: 'cli:claude', by: 'auto', why: '시험' } } }),
      cancelLocalAI: () => Promise.resolve({ stopped: false }),
      askLocalAIPlan: (x: unknown) => { w.__plans.push(x); return Promise.resolve({ model: 'cli:claude', boundary, content: JSON.stringify(good) }) },
      askLocalAIPart: (q: { app: string }) => { w.__parts.push({ app: q.app, at: Date.now() }); return new Promise((ok) => held.push(() => ok(answer[q.app]))) } })
  }, GOOD)
  await page.goto('/')
  await page.getByLabel('AI에게 만들게 할 작품').fill('파란 유리 공 세 개가 떠다니고 올라갈수록 소리가 높아지게')
  await page.getByRole('button', { name: '만들게 하기' }).click()
  const card = page.getByRole('region', { name: 'AI 짓기' })
  const live = card.getByTestId('ai-build-live')
  await expect(live).toContainText('Blender: 짓는 중(동시에)')
  for (const n of ['TouchDesigner', 'Pure Data', 'Max']) await expect(live).toContainText(`${n}: 짓는 중(동시에)`)
  const parts = await page.evaluate(() => (globalThis as unknown as { __parts: { app: string; at: number }[] }).__parts)
  expect(parts.map((p) => p.app)).toEqual(['blender', 'td', 'pd', 'max'])
  expect(Math.max(...parts.map((p) => p.at)) - Math.min(...parts.map((p) => p.at))).toBeLessThan(500) // 하나 끝나길 기다리지 않고 함께 띄움
  // 앱 안 부름은 이미 답했지만(앱 노드는 그 부름 몫) 프로그램별 부름이 끝날 때까지 카드는 짓는 중
  await expect.poll(() => page.evaluate(() => (globalThis as unknown as { __plans: unknown[] }).__plans.length)).toBe(1)
  expect(await page.evaluate(() => (globalThis as unknown as { __plans: { parallel?: boolean; apps?: unknown[]; deep?: boolean }[] }).__plans[0])).toMatchObject({ parallel: true, apps: ['music'], deep: true }) // SEQ-LINK-01: 앱 안 시퀀서는 본래 부름 몫
  await expect(card).toContainText('Claude가 작품을 짓고 있어요')
  await page.evaluate(() => (globalThis as unknown as { __release: () => void }).__release())
  await expect(card).toContainText('Claude가 지은 작품을 화면에 띄웠어요')
  const apps = card.getByRole('list', { name: '앱마다 지은 것' })
  await expect(apps.locator('li[data-status="built"]', { hasText: 'Blender' })).toContainText('CW_Glass 공 3개')
  await expect(apps.locator('li[data-status="built"]', { hasText: 'Pure Data' })).toContainText('[r cw_area]')
  await expect(apps.locator('li[data-status="failed"]', { hasText: 'TouchDesigner' })).toContainText('다리 안 붙음')
  await expect(apps.locator('li', { hasText: 'Max' })).toHaveCount(0) // 요청에 필요 없다고 한 Max는 카드에 안 나옴
  await page.screenshot({ path: 'test-results/ai-parallel-build.png' })
})

test('PC-PART-01 앱별 부름이 시간 안에 끝 답을 못 줘도 MCP로 고친 것이 있으면 "일부 지음 · 시간 다 됨 — MCP로 N번 고침" · 고친 것이 없으면 그대로 "실패 — 못 지음"', async ({ page }) => {
  await page.addInitScript((good) => {
    const w = globalThis as unknown as Record<string, unknown>
    const no = () => Promise.reject(new Error('not in this test'))
    const boundary = { route: 'subscription-cli', paidApi: 'blocked', network: 'cli-own-service', tools: 'plan-mode-no-tools', writes: 'none-until-human-applies' }
    const T = 'Claude (구독 · Claude Code CLI)가 137.548초 안에 답하지 않았어요'
    const answer: Record<string, unknown> = {
      blender: { status: 'error', app: 'blender', why: T, writes: { blender: 2 } },
      td: { status: 'error', app: 'td', why: T, writes: { td: 2 } },
      pd: { status: 'error', app: 'pd', why: T, writes: { pd: 0 } },
      max: { status: 'done', app: 'max', content: JSON.stringify({ needed: false, summary: '', built: [] }), writes: {} },
    }
    w.creativeConnections = Object.freeze({ askLocalAI: no, sendOsc: no, blenderRequest: no,
      aiModels: () => Promise.resolve({ status: 'ok', at: 0, models: [], ollama: { status: 'off', note: '' }, laya: { status: 'off', note: '' }, roles: { plan: { pick: 'auto', model: 'cli:claude', by: 'auto', why: '시험' } } }),
      cancelLocalAI: () => Promise.resolve({ stopped: false }),
      askLocalAIPlan: () => Promise.resolve({ model: 'cli:claude', boundary, content: JSON.stringify(good) }),
      askLocalAIPart: (q: { app: string }) => Promise.resolve(answer[q.app]) })
  }, GOOD)
  await page.goto('/')
  await page.getByLabel('AI에게 만들게 할 작품').fill('유리 숲이 숨 쉬고 그 숨으로 소리가 흔들리게')
  await page.getByRole('button', { name: '만들게 하기' }).click()
  const card = page.getByRole('region', { name: 'AI 짓기' })
  await expect(card).toContainText('Claude가 지은 작품을 화면에 띄웠어요')
  const apps = card.getByRole('list', { name: '앱마다 지은 것' })
  for (const n of ['Blender', 'TouchDesigner']) {
    const li = apps.locator('li[data-status="partial"]', { hasText: n })
    await expect(li).toHaveText(`${n} 일부 지음 — 시간 다 됨 · MCP로 2번 고침(남김 · 실행 취소로 되돌림)`)
  }
  await expect(apps.locator('li', { hasText: /Blender|TouchDesigner/ }).filter({ hasText: '못 지음' })).toHaveCount(0)
  await expect(apps.locator('li[data-status="failed"]', { hasText: 'Pure Data' })).toContainText('실패 — 못 지음 — Claude (구독 · Claude Code CLI)가 137.548초 안에 답하지 않았어요')
  await page.screenshot({ path: 'test-results/ai-parallel-partial.png' })
})
