/**
 * AI-MCP-01(사용자 2026-11-18 23:06 "항상 MCP를 사용하게 해"): AI 짓기 카드에 이번 부름이 MCP로 한 일이 보이고(쓴 프로그램·못 쓴 이유·지은 것),
 * 카드의 '실행 취소'는 작품과 함께 바깥에 지은 것도 되돌린다(데스크톱 aiMcpUndo). 등급: e2e-fake(MCP 기록·되돌리기는 가짜 다리 — 진짜 MCP는 desktop/ai-mcp.test.cjs·PC).
 */
import { expect } from '@playwright/test'
import { test } from './fixtures.ts'

const GOOD = { summary: 'MCP 숨', steps: [
  { add: 'expr-voice', as: 'hum', label: 'e2e 낮은 숨', code: '0.2 * sin(2 * pi * 90 * t)' }, { connect: { from: '$hum.out', to: 'node-result.audio' } },
  { add: 'expr-picture', as: 'pic', label: 'e2e 숨 그림', code: 'sin(u * 10 + t * 2) * v' }, { connect: { from: '$pic.out', to: 'node-result.image', replace: true } }] }

test('AI-MCP-01 카드: MCP 줄(앱 안 Blender 설치한 MCP · TD 안 됨 이유 · 지은 것) → 실행 취소가 바깥도 되돌림', async ({ page }) => {
  await page.addInitScript((answer) => {
    const w = globalThis as unknown as Record<string, unknown> & { __undo: number }
    w.__undo = 0
    let report: Record<string, unknown> = { status: 'used', used: true, servers: { blender: { ok: true, why: '', route: 'installed-mcp' }, td: { ok: false, why: 'TouchDesigner가 앱에 이어져 있지 않아요', route: '' }, max: { ok: true, why: '', route: 'installed-mcp' } }, calls: 4, writes: { blender: 1, max: 2, td: 0 }, undone: false }
    const no = () => Promise.reject(new Error('not in this test'))
    const boundary = { route: 'subscription-cli', paidApi: 'blocked', network: 'cli-own-service', tools: 'mcp', writes: 'own-only' }
    w.creativeConnections = Object.freeze({ askLocalAI: no, sendOsc: no, blenderRequest: no,
      aiModels: () => Promise.resolve({ status: 'ok', at: 0, models: [], ollama: { status: 'off', note: '' }, laya: { status: 'off', note: '' }, roles: { plan: { pick: 'auto', model: 'cli:claude', by: 'auto', why: '시험' } } }),
      cancelLocalAI: () => Promise.resolve({ status: 'off', stopped: false }),
      aiMcpLast: () => Promise.resolve(report),
      aiMcpUndo: () => { w.__undo++; report = { ...report, undone: true }; return Promise.resolve({ status: 'applied', ok: true, detail: 'Max: removed 2 of 2 objects · Blender: 실행 전 장면으로' }) },
      askLocalAIPlan: () => Promise.resolve({ model: 'cli:claude', boundary, content: JSON.stringify(answer) }) })
  }, GOOD)
  await page.goto('/')
  await page.getByLabel('AI에게 만들게 할 작품').fill('숨 쉬는 소리')
  await page.getByRole('button', { name: '만들게 하기' }).click()
  const card = page.getByRole('region', { name: 'AI 짓기' })
  await expect(card).toContainText('화면에 띄웠어요')
  const line = card.getByTestId('ai-mcp-line')
  await expect(line).toContainText('앱 안 Blender ✓')
  await expect(line).toContainText('TouchDesigner ✗ TouchDesigner가 앱에 이어져 있지 않아요')
  await expect(line).toContainText('Blender 1번 고침 · Max 2개 더함')
  await card.getByRole('button', { name: '실행 취소(빈 작품으로)' }).click()
  await expect.poll(() => page.evaluate(() => (globalThis as unknown as { __undo: number }).__undo)).toBe(1)
})

test('11-19 PC Max: 다리 안 붙은 이유(다리 패치 경로)가 칩에 보이고 \'Max 다리 열기\' 한 번 → 앱 실행 관리자에 max', async ({ page }) => {
  await page.addInitScript((answer) => {
    const w = globalThis as unknown as Record<string, unknown> & { __run: string[] }
    w.__run = []
    const why = "Max 다리 안 붙음 — 'Max 켜기' 또는 Max에서 C:\\cw\\integrations\\live-max\\creative_workstation_bridge.maxpat 열기"
    const report = { status: 'used', used: true, servers: { blender: { ok: true, why: '', route: 'installed-mcp' }, max: { ok: false, why, route: '' } }, calls: 2, writes: { blender: 1, max: 0, td: 0 }, undone: false }
    const no = () => Promise.reject(new Error('not in this test'))
    const boundary = { route: 'subscription-cli', paidApi: 'blocked', network: 'cli-own-service', tools: 'mcp', writes: 'own-only' }
    w.creativeConnections = Object.freeze({ askLocalAI: no, sendOsc: no, blenderRequest: no,
      aiModels: () => Promise.resolve({ status: 'ok', at: 0, models: [], ollama: { status: 'off', note: '' }, laya: { status: 'off', note: '' }, roles: { plan: { pick: 'auto', model: 'cli:claude', by: 'auto', why: '시험' } } }),
      cancelLocalAI: () => Promise.resolve({ status: 'off', stopped: false }),
      aiMcpLast: () => Promise.resolve(report), aiMcpUndo: no,
      appRunStart: (i: { app: string }) => { w.__run.push(i.app); return Promise.resolve({ status: 'launching', state: { apps: {} } }) },
      askLocalAIPlan: () => Promise.resolve({ model: 'cli:claude', boundary, content: JSON.stringify(answer) }) })
  }, GOOD)
  await page.goto('/')
  await page.getByLabel('AI에게 만들게 할 작품').fill('숨 쉬는 소리')
  await page.getByRole('button', { name: '만들게 하기' }).click()
  const line = page.getByRole('region', { name: 'AI 짓기' }).getByTestId('ai-mcp-line')
  await expect(line).toContainText('Max ✗ Max 다리 안 붙음')
  await expect(line).toContainText('creative_workstation_bridge.maxpat 열기')
  await line.getByRole('button', { name: 'Max 다리 열기' }).click()
  await expect(line).toContainText('Max: 다리 패치 여는 중')
  expect(await page.evaluate(() => (globalThis as unknown as { __run: string[] }).__run)).toEqual(['max'])
})
