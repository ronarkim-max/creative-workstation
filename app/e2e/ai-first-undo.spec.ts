/**
 * 11-19 PC 실측(8판): 첫 짓기(앱 안 Pd MCP가 짓는 동안 'Pd · AI' 트랙에 문장을 넣음) → 카드 '실행 취소(빈 작품으로)' → 다른 요청으로 다시 첫 짓기(Pd 없음)
 * 에서 'Pd · AI' 트랙이 남고(상자 0개), 다시 '만들게 하기'를 누르면 빈 작품인데도 '저장하지 않은 변경'을 물었다.
 * 원인: Pd MCP의 부름 표시(mark)가 빈 트랙을 따로 한 칸으로 만들었고, 카드의 실행 취소는 짓기 한 칸만 되돌렸음.
 * 등급: e2e-fake(진짜 앱 화면·작품 명령·실행 취소 · 가짜 데스크톱: 모델 답·Pd MCP 다리 — 진짜 Pd MCP·Claude 아님).
 */
import { expect, type Page } from '@playwright/test'
import { test } from './fixtures.ts'

const GOOD = { summary: '숨', steps: [
  { add: 'expr-voice', as: 'hum', label: 'e2e 낮은 숨', code: '0.2 * sin(2 * pi * 90 * t)' }, { connect: { from: '$hum.out', to: 'node-result.audio' } },
  { add: 'expr-picture', as: 'pic', label: 'e2e 숨 그림', code: 'sin(u * 10 + t * 2) * v' }, { connect: { from: '$pic.out', to: 'node-result.image', replace: true } }],
  intent: [{ part: '숨 쉬는 그림', by: ['$pic'], behaves: 'changes' }] }

async function fake(page: Page) {
  await page.addInitScript((answer) => {
    const w = globalThis as unknown as Record<string, unknown> & { __asks: number; __fudi?: (b: unknown) => void; __ask?: (q: unknown) => void; __answers: unknown[] }
    w.__asks = 0; w.__answers = []
    const no = () => Promise.reject(new Error('not in this test'))
    const boundary = { route: 'subscription-cli', paidApi: 'blocked', network: 'cli-own-service', tools: 'mcp', writes: 'own-only' }
    const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))
    w.creativeConnections = Object.freeze({ askLocalAI: no, sendOsc: no, blenderRequest: no,
      aiModels: () => Promise.resolve({ status: 'ok', at: 0, models: [], ollama: { status: 'off', note: '' }, laya: { status: 'off', note: '' }, roles: { plan: { pick: 'auto', model: 'cli:claude', by: 'auto', why: '시험' } } }),
      cancelLocalAI: () => Promise.resolve({ status: 'off', stopped: false }),
      onPdFudi: (cb: (b: unknown) => void) => { w.__fudi = cb; return () => undefined },
      onPdAsk: (cb: (q: unknown) => void) => { w.__ask = cb; return () => undefined },
      pdAnswer: (a: unknown) => { w.__answers.push(a); return Promise.resolve({ status: 'ok' }) },
      // 진짜 데스크톱처럼: 그 부름의 MCP 기록 — 첫 부름은 Pd MCP가 상자를 지었음(AI-XBUILD-MUST-01: 요청이 부른 Pd를 MCP로 지었으니 Pd 짓기 단계가 없어도 됨)
      aiMcpLast: () => Promise.resolve({ status: 'used', used: true, servers: { pd: { ok: true, why: '', route: 'installed-mcp' } }, calls: w.__asks === 1 ? 3 : 0, tools: [], writes: { blender: 0, max: 0, td: 0, pd: w.__asks === 1 ? 2 : 0 } }),
      // 진짜 데스크톱처럼: 부를 때마다 Pd MCP가 표시(mark)를 묻고, 첫 부름에서만 문장을 넣는다
      askLocalAIPlan: async () => {
        const n = ++w.__asks
        w.__ask?.({ id: n * 10, op: 'mark' })
        if (n === 1) w.__fudi?.({ statements: ['obj 10 10 osc~ 220', 'obj 10 40 dac~', 'connect 0 0 1 0'], source: 'pd-mcp' })
        await sleep(300)
        return { model: 'cli:claude', boundary, content: JSON.stringify(answer) }
      } })
  }, GOOD)
}
const pdTracks = (page: Page) => page.evaluate(() => {
  const r = JSON.parse(localStorage.getItem('cw.autosave.v1') ?? 'null') as { project: string } | null
  if (!r) return null
  const p = JSON.parse(r.project) as { music?: { tracks: { name: string; pd?: { patch: string } }[] } }
  return (p.music?.tracks ?? []).filter((t) => t.pd).map((t) => `${t.name}:${t.pd!.patch.length}`)
})

test('11-19 PC: 카드 실행 취소 = 정말 빈 작품(Pd MCP가 넣은 트랙까지) · 다시 만들게 하기에 저장 물음 없음 · 두 번째 짓기에 빈 Pd 트랙 안 생김', async ({ page }) => {
  await fake(page)
  await page.goto('/')
  await page.getByLabel('AI에게 만들게 할 작품').fill('숨 쉬는 그림과 Pd 소리')
  await page.getByRole('button', { name: '만들게 하기' }).click()
  const card = page.getByRole('region', { name: 'AI 짓기' })
  await expect(card).toContainText('Claude가 지은 작품을 화면에 띄웠어요')
  await expect.poll(() => pdTracks(page), { timeout: 8000 }).toEqual([expect.stringMatching(/^Pd · AI:\d+$/)]) // 짓는 동안 Pd MCP가 트랙을 만들었음
  await card.getByRole('button', { name: /^실행 취소/ }).click()
  // 빈 작품으로: 다시 만들게 하기를 눌러도 '저장하지 않은 변경'을 묻지 않음
  await page.getByLabel('AI에게 만들게 할 작품').fill('숨 쉬는 그림만')
  await page.getByRole('button', { name: '만들게 하기' }).click()
  await expect(page.getByRole('alertdialog', { name: '저장하지 않은 변경' })).toHaveCount(0)
  await expect(card).toContainText('Claude가 지은 작품을 화면에 띄웠어요')
  await expect.poll(() => page.evaluate(() => (globalThis as unknown as { __asks: number }).__asks)).toBe(2)
  // 두 번째 짓기: Pd 문장이 없었으니 Pd 트랙도 없음(예전엔 mark가 빈 'Pd · AI' 트랙을 만들어 상자 0개로 남았음)
  await expect.poll(() => pdTracks(page), { timeout: 8000 }).toEqual([])
  const marks = await page.evaluate(() => (globalThis as unknown as { __answers: { id: number; ok: boolean; track?: string | null }[] }).__answers.filter((a) => a.id === 20))
  expect(marks).toEqual([expect.objectContaining({ ok: true, track: null })])
})
