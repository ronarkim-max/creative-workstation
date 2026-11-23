/**
 * AI-XBUILD-MUST-01(11-20 00:25 PC 9판: Max 패치·MCP가 이어졌는데 "도구 0번 · 보내기 제안 1개(실행 안 함) · Max 없음"):
 * 요청이 Max를 부르고 Max가 이어지면 — 요청 글에 Max 단계가 '꼭' · 첫 답에 없으면 app-step-missing:max로 고쳐 묻고 · 둘째 답의 Max 단계를 MCP로 짓고 ·
 * Max로 보내기는 승인 대기 없이 작품 한 칸에 · 카드 'Max ✓' · 카드 실행 취소 = 작품 한 칸(보내기 노드 포함) + Max에 지은 것 지우기.
 * 등급: e2e-fake(진짜 앱 화면·검사·고치기 반복·명령·Undo · 가짜 데스크톱: 모델 답·MCP 허브·Max 다리 — 실제 Max 아님).
 */
import { expect, type Page } from '@playwright/test'
import { test } from './fixtures.ts'
import { installFakeBlend } from '../src/test/fake-blend-sidecar.ts'

const REQUEST = '숨 쉬는 3D 표면의 면적이 Max의 낮은 사인파 소리 높이를 움직이는 작품'
const inApp = [
  { add: 'audio', as: 'hum', label: 'e2e 낮은 숨' }, { connect: { from: '$hum.out', to: 'node-result.audio' } },
  { add: 'expr', as: 'lfo', label: 'e2e 숨 흔들림', code: '0.5 + 0.5 * sin(t * 1.2)' }, { connect: { from: '$lfo.out', to: '$hum.mod' } },
  { send: { from: '$lfo.out', app: 'max', path: '/max/level', par: 'value', why: 'e2e 숨 → Max 높이' } },
]
const intent = [{ part: '숨 쉬는 3D 표면', by: ['$lfo'], behaves: 'periodic' }, { part: 'Max의 낮은 사인파 소리 높이', by: ['$hum'], behaves: 'changes' }]
const maxStep = { max: { name: '낮은 사인파', listen: 'sound', input: 'sc', objects: [{ name: 'sc', type: 'scale', args: [0, 20, 55, 110] }, { name: 'osc', type: 'cycle~' }, { name: 'amp', type: '*~', args: [0.1] }, { name: 'out', type: 'dac~' }], links: [{ from: 'sc', to: 'osc' }, { from: 'osc', to: 'amp' }, { from: 'amp', to: 'out' }] } }
const ANSWERS = [{ summary: '보내기만', steps: inApp, intent }, { summary: 'Max에 사인파', steps: [...inApp, maxStep], intent }]

async function fake(page: Page) {
  await page.addInitScript((answers) => {
    const w = globalThis as unknown as Record<string, unknown> & { __cb: Record<string, (x: unknown) => void>; __calls: [string, unknown][] }
    w.__cb = {}; w.__calls = []
    let n = 0
    const no = () => Promise.reject(new Error('not in this test'))
    const on = (k: string) => (cb: (x: unknown) => void) => { w.__cb[k] = cb; return () => undefined }
    const rec = (k: string, reply: unknown) => (x: unknown) => { w.__calls.push([k, x]); return Promise.resolve(reply) }
    const boundary = { route: 'subscription-cli', paidApi: 'blocked', network: 'cli-own-service', tools: 'plan-mode-no-tools', writes: 'none-until-human-applies' }
    w.creativeConnections = {
      askLocalAI: no, sendOsc: no,
      aiModels: () => Promise.resolve({ status: 'ok', at: 0, models: [], ollama: { status: 'off', note: '' }, laya: { status: 'off', note: '' }, roles: { plan: { pick: 'auto', model: 'cli:claude', by: 'auto', why: '시험' } } }),
      cancelLocalAI: () => Promise.resolve({ stopped: false }),
      askLocalAIPlan: (x: unknown) => { w.__calls.push(['ask', x]); const a = answers[Math.min(n++, answers.length - 1)]; return Promise.resolve({ model: 'cli:claude', boundary, content: JSON.stringify(a) }) },
      aiMcpLast: () => Promise.resolve({ status: 'used', used: true, servers: { max: { ok: true, why: '', route: 'installed-mcp' } }, calls: 0, tools: [], writes: { blender: 0, max: 0, td: 0 }, undone: false }),
      startMax: () => Promise.resolve({ status: 'listening', port: 7424 }), stopMax: () => Promise.resolve({ status: 'stopped' }), onMaxStructure: on('ms'), onMaxValues: on('mv'), onMaxState: on('mst'),
      maxSet: rec('maxSet', { status: 'sent' }),
      streamMotion: rec('motion', { status: 'streamed-unconfirmed' }), streamSignals: rec('signals', { status: 'streamed-unconfirmed', target: 'x', count: 1 }),
      mcpBuildAI: (x: { target: string; tag: string }) => { w.__calls.push(['mcpBuildAI', x]); return Promise.resolve({ status: 'applied', detail: 'ok', varnames: [`ai_${x.tag}_rx`, `ai_${x.tag}_route`, `ai_${x.tag}_sc`, `ai_${x.tag}_osc`] }) },
      mcpUndoAI: rec('mcpUndoAI', { status: 'applied', detail: '지웠어요' }),
      mcpReady: () => Promise.resolve({ hub: { running: true, ready: true, lastError: '', notice: '' }, uv: true, integrations: true, servers: { blender: true, max: true, td: 'TD 안' }, apps: { td: false, max: true } }),
    }
  }, ANSWERS)
  await page.addInitScript(installFakeBlend, {})
}
const send = (page: Page, k: string, x: unknown) => page.evaluate(([k, x]) => (globalThis as unknown as { __cb: Record<string, (x: unknown) => void> }).__cb[k as string]!(x), [k, x] as const)
const calls = (page: Page) => page.evaluate(() => (globalThis as unknown as { __calls: [string, Record<string, unknown>][] }).__calls)

test('AI-XBUILD-MUST-01 Max를 부른 요청 · Max 이어짐 → 빠진 Max 단계는 고쳐 묻고 MCP로 지음 · 보내기는 바로 · 카드 Max ✓ · 실행 취소로 함께 빠짐', async ({ page }) => {
  await fake(page)
  await page.goto('/')
  await expect.poll(() => page.evaluate(() => typeof (globalThis as unknown as { __cb: Record<string, unknown> }).__cb.ms)).toBe('function')
  await send(page, 'mst', 'connected')
  await send(page, 'ms', { v: 1, root: '/max', ops: [{ path: '/max/level', name: 'flonum', type: 'flonum', family: 'BOX', x: 0, y: 0, inputs: [], refs: [], pars: [{ name: 'value', label: 'value', value: 0, mode: 'constant', range: [0, 1] }] }] })
  await page.getByLabel('AI에게 만들게 할 작품').fill(REQUEST)
  await page.getByRole('button', { name: '만들게 하기' }).click()
  const card = page.getByRole('region', { name: 'AI 짓기' })
  await expect(card).toContainText('Claude가 지은 작품을 화면에 띄웠어요')
  // 요청 글·graph.build: Max 단계를 꼭 · 첫 답에 없어서 같은 반복이 사유와 함께 다시 물음
  const asks = (await calls(page)).filter(([k]) => k === 'ask').map(([, x]) => x as { instruction: string; feedback: string | null; graph: { build: { required: string[] } } })
  expect(asks).toHaveLength(2)
  expect(asks[0]!.instruction).toContain('{"max": …}'); expect(asks[0]!.graph.build.required).toEqual(['max'])
  expect(asks[1]!.feedback).toContain('app-step-missing:max')
  // Max: MCP로 지음(선언형 목록) · Max로 보내기는 승인 대기 없이 작품에
  const builds = (await calls(page)).filter(([k]) => k === 'mcpBuildAI').map(([, x]) => x as { target: string })
  expect(builds.map((b) => b.target)).toEqual(['max'])
  const appsList = card.getByRole('list', { name: '앱마다 지은 것' })
  await expect(appsList).toContainText('Max 지었음 — MCP(maxmsp-mcp)')
  await expect(appsList).toContainText('Max 보내기 지었음 — $lfo.out → /max/level')
  await expect(card).toContainText('Max로 보내기 1개 실행')
  await expect(card).not.toContainText('실행 안 함 — 사람이 승인')
  await expect(card).toContainText('Max ✓')
  await expect(card.getByTestId('ai-build-intent').locator('tr', { hasText: 'Max의 낮은 사인파' })).not.toContainText('Max 없음')
  // 그물이 앱 식의 값을 Max 다리 UI 상자로 보냄(10번/초 · 같은 값은 1초마다)
  await expect.poll(async () => (await calls(page)).some(([k, x]) => k === 'maxSet' && x.path === '/max/level'), { timeout: 10000 }).toBe(true)
  await page.screenshot({ path: 'test-results/ai-xbuild-must.png' })
  await expect(page.getByRole('button', { name: 'TouchDesigner로 보내기 멈추기' })).toBeVisible()
  // 카드의 실행 취소: 작품 한 칸(보내기 노드 포함) + Max에 지은 것 지우기
  await card.getByRole('button', { name: /실행 취소\(빈 작품 · 바깥 앱에 지은 것도 지움\)/ }).click()
  await expect.poll(async () => (await calls(page)).filter(([k]) => k === 'mcpUndoAI').map(([, x]) => (x as { target: string }).target)).toEqual(['max'])
  await expect(page.getByText('e2e 낮은 숨')).toHaveCount(0)
  await expect(page.getByText('Max로 보내기: e2e 숨 → Max 높이')).toHaveCount(0)
  // 짓기가 켠 신호(앱 → TD·Max)도 실행 취소로 멈춤(PC 11판: 빈 작품인데 계속 보냈음)
  await expect(page.getByRole('button', { name: 'TouchDesigner로 계속 보내기' })).toBeVisible()
  await expect(page.getByRole('status', { name: '내보내기 상태' })).not.toContainText('보내는 중')
})
