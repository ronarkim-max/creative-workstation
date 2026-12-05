/**
 * AI-MAX-LINK-01(PC 11-22 13:25 'Claude와 대화' → 진짜 Max 잔향: "결정 면적이 Max로 자동으로 들어오지 않음(숫자 상자를 직접)"):
 * Max 다리가 이어진 대화 — 지시문에 Max 값 잇기 줄 · 부를 때 없던 숫자 상자(그 부름 안에 MCP로 지음)로의 send가 그물 보내기 노드로 받아짐 ·
 * 대화 안 '적용' → 앱이 계산한 값이 그 상자 경로(/max/cwai_area)로 실제로 감 · 실행 취소로 보내기 노드도 빠짐.
 * 등급: e2e-fake(진짜 앱 화면·검사·명령·그물·Undo · 가짜 데스크톱: 모델 답·Max 다리 — 실제 Max 아님).
 */
import { expect, type Page } from '@playwright/test'
import { test } from './fixtures.ts'

const box = (path: string) => ({ path, name: 'flonum', type: 'flonum', family: 'BOX', x: 0, y: 0, inputs: [], refs: [], pars: [{ name: 'value', label: 'value', value: 0, mode: 'constant', range: [0, 1000] }] })
const BEFORE = { v: 1, root: '/max', ops: [box('/max/level')] }
const AFTER = { v: 1, root: '/max', ops: [box('/max/level'), box('/max/cwai_area')] }
const ANSWER = { reply: '결정 숨을 Max 숫자 상자 cwai_area로 이었어요.', summary: '결정 숨 → Max', steps: [
  { add: 'expr', as: 'lfo', label: 'e2e 결정 숨', code: '0.5 + 0.5 * sin(t * 1.2)' },
  { send: { from: '$lfo.out', app: 'max', path: '/max/cwai_area', par: 'value', why: 'e2e 면적 → 잔향 길이' } },
] }

async function fake(page: Page) {
  await page.addInitScript(([answer, after]) => {
    const w = globalThis as unknown as Record<string, unknown> & { __cb: Record<string, (x: unknown) => void>; __calls: [string, unknown][] }
    w.__cb = {}; w.__calls = []
    const no = () => Promise.reject(new Error('not in this test'))
    const on = (k: string) => (cb: (x: unknown) => void) => { w.__cb[k] = cb; return () => undefined }
    const rec = (k: string, reply: unknown) => (x: unknown) => { w.__calls.push([k, x]); return Promise.resolve(reply) }
    const boundary = { route: 'subscription-cli', paidApi: 'blocked', network: 'cli', tools: 'mcp', writes: 'none-until-human-applies' }
    w.creativeConnections = {
      askLocalAI: no, sendOsc: no, blenderRequest: no,
      // 진짜 Claude가 부름 안에서 MCP로 숫자 상자를 짓는 것 — 다리가 새 구조를 보내온 뒤 답함
      askLocalAIPlan: (x: unknown) => { w.__calls.push(['ask', x]); w.__cb.ms!(after); return new Promise((r) => setTimeout(() => r({ model: 'cli:claude', boundary, content: JSON.stringify(answer) }), 300)) },
      startMax: () => Promise.resolve({ status: 'listening', port: 7424 }), stopMax: () => Promise.resolve({ status: 'stopped' }), onMaxStructure: on('ms'), onMaxValues: on('mv'), onMaxState: on('mst'),
      maxSet: rec('maxSet', { status: 'sent' }),
    }
  }, [ANSWER, AFTER] as const)
}
const send = (page: Page, k: string, x: unknown) => page.evaluate(([k, x]) => (globalThis as unknown as { __cb: Record<string, (x: unknown) => void> }).__cb[k as string]!(x), [k, x] as const)
const calls = (page: Page) => page.evaluate(() => (globalThis as unknown as { __calls: [string, Record<string, unknown>][] }).__calls)

test('AI-MAX-LINK-01 대화 → Max 숫자 상자로 앱 값 잇기(부름 안에 지은 상자) · 적용하면 그물이 보냄 · 실행 취소로 빠짐', async ({ page }) => {
  await fake(page)
  await page.goto('/?start=example')
  await expect.poll(() => page.evaluate(() => typeof (globalThis as unknown as { __cb: Record<string, unknown> }).__cb.ms)).toBe('function')
  await send(page, 'mst', 'connected')
  await send(page, 'ms', BEFORE)
  await page.getByRole('button', { name: '대화', exact: true }).click()
  const chat = page.getByRole('dialog', { name: /와 대화\(결과 화면\)/ })
  await chat.getByRole('textbox').fill('결정 면적이 클수록 Max 잔향이 길어지게 이어 줘')
  await chat.getByRole('textbox').press('Enter')
  await expect(chat.locator('.ai-chat-msg.ai').last()).toContainText('cwai_area로 이었어요')
  await expect(chat.locator('.ai-chat-msg.note').last()).toContainText('먼저 보여 드려요', { timeout: 20_000 })
  const ask = (await calls(page)).find(([k]) => k === 'ask')![1] as { instruction: string }
  expect(ask.instruction).toContain('"path": "/max/cwai_<name>"')
  expect((await calls(page)).some(([k]) => k === 'maxSet')).toBe(false) // 적용 전에는 보내지 않음
  await chat.getByRole('group', { name: '먼저 보여 드린 변경' }).getByRole('button', { name: '적용' }).click()
  await expect.poll(async () => (await calls(page)).some(([k, x]) => k === 'maxSet' && x.path === '/max/cwai_area' && x.par === 'value' && typeof x.value === 'number'), { timeout: 10_000 }).toBe(true)
  await page.screenshot({ path: 'test-results/ai-chat-max.png' })
  await page.evaluate(() => { const d = (globalThis as unknown as { document: { activeElement: { blur?: () => void } | null } }).document; d.activeElement?.blur?.() })
  await page.keyboard.press('Control+z')
  await expect(page.getByText('Max로 보내기: e2e 면적 → 잔향 길이')).toHaveCount(0)
  const n = (await calls(page)).filter(([k]) => k === 'maxSet').length
  await page.waitForTimeout(1500)
  expect((await calls(page)).filter(([k]) => k === 'maxSet').length).toBe(n) // 노드가 빠지면 보내기도 멈춤
})
