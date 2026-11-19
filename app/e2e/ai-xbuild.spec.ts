/**
 * AI-XBUILD-01(사용자 2026-11-18 22:57 · 23:02): 시작 화면 '만들게 하기' 한 번 → 앱 안 노드 + 앱 안 Blender + TouchDesigner + Max가 **서로 이어진** 작품.
 * TD·Max는 MCP 허브로(선언형 목록 — AI 코드 아님) · 앱 신호를 TD·Max로 계속 보냄 · 카드에 앱마다 지은 것과 MCP 상태 · 카드의 실행 취소 = 작품 한 칸 + 바깥 앱에 지은 것 지우기.
 * 등급: e2e-fake(진짜 앱 화면·검사·명령·Undo · **가짜 데스크톱**: 모델 답·MCP 허브·TD/Max 다리·사이드카 모두 가짜 — 실제 TD·Max·Blender 아님).
 */
import { expect, type Page } from '@playwright/test'
import { test } from './fixtures.ts'
import { installFakeBlend } from '../src/test/fake-blend-sidecar.ts'

const ANSWER = { summary: '숨 쉬는 표면 — 세 프로그램', steps: [
  { add: 'audio', as: 'hum', label: 'e2e 낮은 숨' }, { connect: { from: '$hum.out', to: 'node-result.audio' } }, { add: 'expr', as: 'lfo', label: 'e2e 숨 흔들림', code: '0.5 + 0.5 * sin(t * 1.2)' }, { connect: { from: '$lfo.out', to: '$hum.mod' } }, // FM 소리 → 'sound' 신호(변조 지수)
  { blender: { edits: [{ op: 'mod-add', object: 'Tree', type: 'SUBSURF', name: 'Smooth' }], beat: { track: 'kick', min: 0.1, max: 0.9 }, toSound: { param: 'index', min: 1, max: 10 } } },
  { td: { ops: [{ name: 'n1', type: 'noiseTOP', pars: [{ name: 'amp', expr: "op('/cw_probe/sound')['sound'] / 10" }] }, { name: 'lv', type: 'levelTOP', inputs: ['n1'] }], root: 'lv', listen: ['sound'] } },
  { max: { name: '숨 소리', listen: 'sound', input: 'sc', objects: [{ name: 'sc', type: 'scale', args: [0, 20, 110, 440] }, { name: 'osc', type: 'cycle~' }, { name: 'out', type: 'dac~' }], links: [{ from: 'sc', to: 'osc' }, { from: 'osc', to: 'out' }] } },
], intent: [{ part: '낮은 숨', by: ['$hum'], behaves: 'changes' }, { part: 'Max 소리도 같이 변함', by: ['$lfo'], behaves: 'periodic' }] } // AI-INTENT-01: 첫 짓기는 요청 대응표도 받음

async function fake(page: Page, opts: { tdMcp: 'ok' | 'fail' } = { tdMcp: 'ok' }) {
  await page.addInitScript(([answer, tdMcp]) => {
    const w = globalThis as unknown as Record<string, unknown> & { __cb: Record<string, (x: unknown) => void>; __calls: [string, unknown][] }
    w.__cb = {}; w.__calls = []
    const no = () => Promise.reject(new Error('not in this test'))
    const on = (k: string) => (cb: (x: unknown) => void) => { w.__cb[k] = cb; return () => undefined }
    const rec = (k: string, reply: unknown) => (x: unknown) => { w.__calls.push([k, x]); return Promise.resolve(reply) }
    const boundary = { route: 'subscription-cli', paidApi: 'blocked', network: 'cli-own-service', tools: 'plan-mode-no-tools', writes: 'none-until-human-applies' }
    w.creativeConnections = {
      askLocalAI: no, sendOsc: no,
      aiModels: () => Promise.resolve({ status: 'ok', at: 0, models: [], ollama: { status: 'off', note: '' }, laya: { status: 'off', note: '' }, roles: { plan: { pick: 'auto', model: 'cli:claude', by: 'auto', why: '시험' } } }),
      cancelLocalAI: () => Promise.resolve({ stopped: false }),
      askLocalAIPlan: (x: unknown) => { w.__calls.push(['ask', x]); return Promise.resolve({ model: 'cli:claude', boundary, content: JSON.stringify(answer) }) },
      startMax: () => Promise.resolve({ status: 'listening', port: 7424 }), stopMax: () => Promise.resolve({ status: 'stopped' }), onMaxStructure: on('ms'), onMaxValues: on('mv'), onMaxState: on('mst'),
      startTdPicture: () => Promise.resolve({ status: 'listening' }), stopTdPicture: () => Promise.resolve({}), onTdFrame: on('tf'), onTdStructure: on('ts'),
      streamMotion: rec('motion', { status: 'streamed-unconfirmed' }), streamSignals: rec('signals', { status: 'streamed-unconfirmed', target: 'x', count: 1 }),
      tdPlug: rec('tdPlug', { status: 'applied', detail: '' }), tdUnplug: rec('tdUnplug', { status: 'applied', detail: '' }),
      mcpBuildAI: (x: { target: string; tag: string }) => { w.__calls.push(['mcpBuildAI', x]); if (x.target === 'td' && tdMcp === 'fail') return Promise.resolve({ status: 'rejected', detail: 'TD MCP 동의 창을 아직 안 누름' }); return Promise.resolve(x.target === 'max' ? { status: 'applied', detail: 'ok', varnames: [`ai_${x.tag}_rx`, `ai_${x.tag}_route`, `ai_${x.tag}_sc`] } : { status: 'applied', detail: 'ok' }) },
      mcpUndoAI: rec('mcpUndoAI', { status: 'applied', detail: '지웠어요' }),
      mcpReady: () => Promise.resolve({ hub: { running: true, ready: true, lastError: '', notice: '' }, uv: true, integrations: true, servers: { blender: true, max: true, td: 'TD 안' }, apps: { td: true, max: true } }),
    }
  }, [ANSWER, opts.tdMcp] as const)
  await page.addInitScript(installFakeBlend, {})
}
const send = (page: Page, k: string, x: unknown) => page.evaluate(([k, x]) => (globalThis as unknown as { __cb: Record<string, (x: unknown) => void> }).__cb[k as string]!(x), [k, x] as const)
const calls = (page: Page) => page.evaluate(() => (globalThis as unknown as { __calls: [string, Record<string, unknown>][] }).__calls)
const op = (path: string, name: string, family: string) => ({ path, name, type: 'x', family, x: 0, y: 0, inputs: [], refs: [], pars: [{ name: 'value', label: 'value', value: 0, mode: 'constant' }] })

async function connectApps(page: Page) {
  await page.goto('/')
  await expect.poll(() => page.evaluate(() => typeof (globalThis as unknown as { __cb: Record<string, unknown> }).__cb.ts)).toBe('function')
  await send(page, 'ts', { v: 1, root: '/cw_probe/out_picture', ops: [op('/cw_probe/out_picture', 'out_picture', 'TOP')] })
  await send(page, 'mst', 'connected')
  await send(page, 'ms', { v: 1, root: '/max', ops: [op('/max/level', 'flonum', 'BOX')] })
}

test('AI-XBUILD-01 만들게 하기 한 번 → 앱 안 Blender·TD(MCP)·Max(MCP)가 이어진 작품 · 신호 TD·Max로 · 카드 실행 취소 = 작품 + 바깥 앱 지우기', async ({ page }) => {
  await fake(page); await connectApps(page)
  await page.getByLabel('AI에게 만들게 할 작품').fill('숨 쉬는 표면이 부풀면 TD 그림과 Max 소리도 같이 변하는 작품')
  await page.getByRole('button', { name: '만들게 하기' }).click()
  const card = page.getByRole('region', { name: 'AI 짓기' })
  await expect(card).toContainText('Claude가 지은 작품을 화면에 띄웠어요')
  const appsList = card.getByRole('list', { name: '앱마다 지은 것' })
  await expect(appsList).toContainText('Blender(앱 안) 지었음')
  await expect(appsList).toContainText('TouchDesigner 지었음 — MCP(TDMCP)')
  await expect(appsList).toContainText('Max 지었음 — MCP(maxmsp-mcp)')
  await expect(appsList).toContainText('신호 지었음 — 앱 → sound 신호를 계속 보내요(TD·Max)')
  // 11-19 PC 대응표 정직성: Max를 부른 부분은 Max가 지어졌을 때만 확인됨
  await expect(card.getByTestId('ai-build-intent').locator('tr', { hasText: 'Max 소리도 같이 변함' })).toContainText('확인됨')
  await expect(card.getByTestId('ai-build-intent')).not.toContainText('Max 없음')
  await expect(card).toContainText('MCP: 허브 켜짐 · uv 있음')
  await expect(card).toContainText("바깥 Blender MCP는 '따로 설치한 Blender도 쓰기'를 켰을 때만")
  await page.screenshot({ path: 'test-results/ai-xbuild-applied.png' })
  // AI에게 짓기 문법과 이어진 앱을 실제 능력대로 줌
  const ask = (await calls(page)).find(([k]) => k === 'ask')![1] as { graph: { build: { apps: { app: string; ready: boolean }[] } } }
  expect(ask.graph.build.apps.map((a) => [a.app, a.ready])).toEqual([['blender', true], ['td', true], ['max', true], ['pd', true]])
  // TD·Max: 선언형 목록만(코드 없음) · 같은 표시(tag)
  const builds = (await calls(page)).filter(([k]) => k === 'mcpBuildAI').map(([, x]) => x as { target: string; tag: string; spec: Record<string, unknown> })
  expect(builds.map((b) => b.target)).toEqual(['td', 'max'])
  expect(JSON.stringify(builds)).not.toMatch(/import|exec|code/)
  expect((builds[0]!.spec.ops as unknown[]).length).toBe(2)
  // 앱 안 Blender: 장면 노드 + 구조 편집이 작품에(사이드카에 편집이 감)
  await expect.poll(async () => page.evaluate(() => JSON.stringify((globalThis as unknown as { __fakeBlend: { log: unknown[] } }).__fakeBlend.log))).toContain('SUBSURF')
  // 신호: 결과 화면이 sound를 TD와 Max로 보냄
  await expect.poll(async () => (await calls(page)).some(([k, x]) => k === 'signals' && x.target === 'max')).toBe(true)
  await expect.poll(async () => (await calls(page)).some(([k, x]) => k === 'signals' && x.target === 'touchdesigner')).toBe(true)
  // 카드의 실행 취소: 작품 한 칸 + TD·Max에 지은 것 지우기(Max는 받은 이름만)
  await card.getByRole('button', { name: /실행 취소\(빈 작품 · 바깥 앱에 지은 것도 지움\)/ }).click()
  await expect.poll(async () => (await calls(page)).filter(([k]) => k === 'mcpUndoAI').map(([, x]) => (x as { target: string }).target).sort()).toEqual(['max', 'td'])
  const maxUndo = (await calls(page)).find(([k, x]) => k === 'mcpUndoAI' && (x as { target: string }).target === 'max')![1] as { varnames: string[]; tag: string }
  expect(maxUndo.varnames.every((v) => v.startsWith(`ai_${maxUndo.tag}_`))).toBe(true)
  await expect(page.getByText('e2e 낮은 숨')).toHaveCount(0)
})

test('AI-XBUILD-01 TD MCP가 안 되면 기존 TD 다리 꽂기로 · 다리가 없는 앱은 짓지 않고 이유(나머지는 지음)', async ({ page }) => {
  await fake(page, { tdMcp: 'fail' })
  await page.goto('/')
  await expect.poll(() => page.evaluate(() => typeof (globalThis as unknown as { __cb: Record<string, unknown> }).__cb.ts)).toBe('function')
  await send(page, 'ts', { v: 1, root: '/cw_probe/out_picture', ops: [op('/cw_probe/out_picture', 'out_picture', 'TOP')] }) // Max는 이어지지 않음
  await page.getByLabel('AI에게 만들게 할 작품').fill('세 프로그램 작품')
  await page.getByRole('button', { name: '만들게 하기' }).click()
  const card = page.getByRole('region', { name: 'AI 짓기' })
  await expect(card).toContainText('Claude가 지은 작품을 화면에 띄웠어요')
  const appsList = card.getByRole('list', { name: '앱마다 지은 것' })
  await expect(appsList).toContainText('Max 못 지음 — Max가 이어지지 않아 이 부분은 짓지 못해요')
  await expect(appsList).toContainText('TouchDesigner 지었음 — MCP는 안 됨(TD MCP 동의 창을 아직 안 누름) → TD 다리로 /cw_plugged')
  await expect(appsList).toContainText('Blender(앱 안) 지었음')
  // 11-19 PC 대응표 정직성: Max 짓기를 못 했으면 Max를 부른 부분은 '확인됨'이 아니라 'Max 없음' — 앱 안 FM 소리가 대신한 것은 따로
  const maxRow = card.getByTestId('ai-build-intent').locator('tr', { hasText: 'Max 소리도 같이 변함' })
  await expect(maxRow).toHaveAttribute('data-ok', 'false')
  await expect(maxRow).toContainText('안 됨 — Max 없음 · 앱 안 소리로 대신 — 확인됨')
  const plug = (await calls(page)).find(([k]) => k === 'tdPlug')![1] as { root: string }
  expect(plug.root).toBe('/cw_ai/lv')
})
