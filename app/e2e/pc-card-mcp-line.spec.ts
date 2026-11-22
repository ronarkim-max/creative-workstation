/**
 * PC-CARD-01(PC 실측 11-22 09:55 · 설치본 P30): 쓸 프로그램 넷(Blender·TD·Pd·Max)을 고르고 짓기 → Max만 안 붙어 '빼고 계속' →
 * 끝난 카드의 MCP 줄이 "앱 안 Blender ✗ 이번에는 사람이 빼기로 골랐어요 · pd ✓ · app ✗ 이 부름은 한 프로그램만 · TouchDesigner ✗ … · Max ✗ …"
 * 였는데 같은 카드의 '앱마다 지은 것'은 Blender·TD·Pd 모두 지었음. 원인: 데스크톱 MCP 기록 칸이 하나라 동시에 돈 프로그램별 부름 중
 * 가장 늦게 끝난 Pd 부름(apps:[pd] · 앱 안 노드 없음)의 기록이 덮었고, 기록에서 off(뺀 것) 표시가 빠졌음.
 * 등급: e2e-fake + 진짜 데스크톱 기록 모듈(desktop/ai-mcp.cjs의 createAiMcp를 이 시험 프로세스에서 돌려 화면에 그대로 이음 — 진짜 TCP 다리 ·
 * 가짜 MCP 허브·사이드카·Pd · 모델 답은 가짜). 진짜 Claude·진짜 앱 넷은 PC 몫.
 */
import { expect } from '@playwright/test'
import { createRequire } from 'node:module'
import { test } from './fixtures.ts'
import { installFakeBlend } from '../src/test/fake-blend-sidecar.ts'

const require = createRequire(import.meta.url)
const { createAiMcp } = require('../../desktop/ai-mcp.cjs') as { createAiMcp: (o: Record<string, unknown>) => { prepare: (o: { apps?: string[]; withApp?: boolean }) => Promise<{ finish: () => Promise<unknown> }>; last: () => unknown } }

const GOOD = { summary: '숨 쉬는 빛', steps: [
  { add: 'expr-picture', as: 'pic', label: 'e2e 숨 그림', code: 'sin(u * 10 + t * 2) * v' }, { connect: { from: '$pic.out', to: 'node-result.image', replace: true } },
  { add: 'expr-voice', as: 'hum', label: 'e2e 낮은 숨', code: '0.2 * (0.6 + 0.4 * sin(t * 1.5)) * sin(2 * pi * 90 * t)' }, { connect: { from: '$hum.out', to: 'node-result.audio' } }],
  intent: [{ part: '숨 쉬는 빛', by: ['$pic'], behaves: 'changes' }, { part: '낮은 소리', by: ['$hum'], behaves: 'periodic' }] }
const BUILT: Record<string, string> = { blender: 'CW_Crystal 7개', td: '/cw_ai 번쩍임', pd: '[r cw_area] → [osc~] → [dac~]' }
const DELAY: Record<string, number> = { blender: 50, td: 120, pd: 400 } // PC 그대로 Pd가 가장 늦게 끝남

function desktop() {
  const hub = async (b: { list?: boolean; server?: string }) => (b.list ? { ok: true, tools: b.server === 'pd' ? ['pd_init', 'pd_create_object'] : ['get_scene_info', 'execute_blender_code', 'list_nodes', 'execute_code'], schemas: {} } : { ok: true, text: '{}', isError: false })
  const car = { status: () => ({ kind: 'embedded', state: 'ready', opened: 'scene.blend' }), internal: async (r: { action: string }) => (r.action === 'log' ? { ok: true, entries: [] } : { ok: true, listening: true }) }
  const pd = { ask: async () => ({ ok: true, track: 't', objects: 0, mark: 'm' }), bridge: { open: async () => ({ ok: true }), close: async () => undefined } }
  const work = { ask: async () => ({ ok: true, text: '첫 짓기 중' }) }
  return createAiMcp({ hub, ensure: async () => ({ ok: true }), car, pd, work, node: () => ({ command: process.execPath }) })
}

test('PC-CARD-01 넷을 골랐고 Max만 빼고 계속 → 카드 MCP 줄: 지은 Blender·TD·Pd는 ✓ · 사람이 뺀 것은 Max뿐(줄에 안 씀) · 앱 안 노드는 본래 부름 것', async ({ page }) => {
  const m = desktop()
  await page.exposeFunction('__cwPlan', async (apps: string[] | undefined) => { const p = await m.prepare(apps ? { apps } : {}); await p.finish(); return JSON.stringify(GOOD) })
  await page.exposeFunction('__cwPart', async (app: string) => {
    const p = await m.prepare({ apps: [app], withApp: false })
    await new Promise((r) => setTimeout(r, DELAY[app] ?? 10)); await p.finish()
    return { status: 'done', app, content: JSON.stringify({ needed: true, summary: '지음', built: [BUILT[app]] }), writes: {} }
  })
  await page.exposeFunction('__cwLast', async () => ({ status: 'used', ...(m.last() as object) }))
  await page.addInitScript(installFakeBlend, {})
  await page.addInitScript(() => {
    const w = globalThis as unknown as { creativeConnections: Record<string, unknown>; __cwPlan: (a?: string[]) => Promise<string>; __cwPart: (a: string) => Promise<unknown>; __cwLast: () => Promise<unknown> }
    const boundary = { route: 'subscription-cli', paidApi: 'blocked', network: 'cli-own-service', tools: 'mcp', writes: 'own-only' }
    Object.assign(w.creativeConnections, {
      askLocalAI: () => Promise.reject(new Error('not in this test')),
      cancelLocalAI: () => Promise.resolve({ stopped: false }),
      aiModels: () => Promise.resolve({ status: 'ok', at: 0, models: [], ollama: { status: 'off', note: '' }, laya: { status: 'off', note: '' }, roles: { plan: { pick: 'auto', model: 'cli:claude', by: 'auto', why: '시험' } } }),
      aiAppsCheck: (apps: string[]) => Promise.resolve({ status: 'checked', apps: Object.fromEntries(apps.map((k) => [k, k === 'max' ? { ok: false, why: 'Max가 45초 안에 붙지 않았어요' } : { ok: true, why: '' }])) }),
      askLocalAIPlan: (x: { apps?: string[] }) => w.__cwPlan(x.apps).then((content) => ({ model: 'cli:claude', boundary, content })),
      askLocalAIPart: (q: { app: string }) => w.__cwPart(q.app),
      aiMcpLast: () => w.__cwLast(),
      aiMcpUndo: () => Promise.resolve({ status: 'rejected', ok: false, detail: '시험' }),
    })
  })
  await page.goto('/')
  const pick = page.getByRole('group', { name: '쓸 프로그램' })
  await pick.getByRole('checkbox', { name: 'Claude가 알아서' }).uncheck() // 넷 모두 고름
  await page.getByLabel('AI에게 만들게 할 작품').fill('동굴 바닥의 수정이 2초마다 번쩍이고 소리가 함께 울리게')
  await page.getByRole('button', { name: '만들게 하기' }).click()
  const card = page.getByRole('region', { name: 'AI 짓기' })
  await card.getByTestId('ai-apps-ask').getByRole('button', { name: '빼고 계속' }).click()
  await expect(card).toContainText('Claude가 지은 작품을 화면에 띄웠어요')
  const apps = card.getByRole('list', { name: '앱마다 지은 것' })
  for (const n of ['Blender', 'TouchDesigner', 'Pure Data']) await expect(apps.locator('li[data-status="built"]', { hasText: n })).toHaveCount(1)
  const line = card.getByTestId('ai-mcp-line')
  await expect(line).toContainText('앱 안 Blender ✓')
  await expect(line).toContainText('TouchDesigner ✓')
  await expect(line).toContainText('앱 안 Pd ✓')
  await expect(line).toContainText('앱 안 노드 ✓')
  await expect(line).not.toContainText('빼기로') // 사람이 뺀 Max는 줄에 안 씀 · 다른 앱을 '뺌'으로 적지 않음
  await expect(line).not.toContainText('한 프로그램만')
  await expect(line).not.toContainText('Max')
  await card.screenshot({ path: 'test-results/pc-card-mcp-line.png' })
})
