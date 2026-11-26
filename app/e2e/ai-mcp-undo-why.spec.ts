/**
 * UNDO-WHY-01(사용자 11-26 09:2x 1번 "코드로 (권장)": 카드에 거절 이유를 정직하게 보인다 · 강제 되돌리기는 넣지 않음).
 * 직접 MCP AI 부름의 Blender 되돌리기가 거절되면(사람 편집·다른 부름 섞임·실행기 재시작) 카드가 '되돌림'이라 하지 않고 이유를 보인다.
 * 등급: e2e-fake(진짜 Chromium · 진짜 카드·알림 길 / 데스크톱 aiMcpUndo·aiMcpLast는 가짜 다리 — 진짜 거절은 desktop/ai-mcp-btx.test.cjs 진짜 bpy).
 */
import { expect } from '@playwright/test'
import { test } from './fixtures.ts'

const GOOD = { summary: 'MCP 숨', steps: [
  { add: 'expr-voice', as: 'hum', label: 'e2e 낮은 숨', code: '0.2 * sin(2 * pi * 90 * t)' }, { connect: { from: '$hum.out', to: 'node-result.audio' } }] }
const WHY = 'TD: 지움 · Blender: 못 되돌림(부름 뒤 기록 밖 Blender 변경 — 사람·앱의 편집을 덮지 않음)'

async function setup(page: import('@playwright/test').Page) {
  await page.addInitScript(({ answer, why }) => {
    const w = globalThis as unknown as Record<string, unknown> & { __undo: number }
    w.__undo = 0
    let report: Record<string, unknown> = { status: 'used', used: true, servers: { blender: { ok: true, why: '', route: 'direct' }, td: { ok: true, why: '', route: 'installed-mcp' } }, calls: 3, writes: { blender: 2, max: 0, td: 1 }, undone: false }
    const no = () => Promise.reject(new Error('not in this test'))
    const boundary = { route: 'subscription-cli', paidApi: 'blocked', network: 'cli-own-service', tools: 'mcp', writes: 'own-only' }
    w.creativeConnections = Object.freeze({ askLocalAI: no, sendOsc: no, blenderRequest: no,
      aiModels: () => Promise.resolve({ status: 'ok', at: 0, models: [], ollama: { status: 'off', note: '' }, laya: { status: 'off', note: '' }, roles: { plan: { pick: 'auto', model: 'cli:claude', by: 'auto', why: '시험' } } }),
      cancelLocalAI: () => Promise.resolve({ status: 'off', stopped: false }),
      aiMcpLast: () => Promise.resolve(report),
      // 데스크톱 undoLast 꼴 그대로(UNDO-WHY-01): TD는 지웠고 Blender는 사람 편집 때문에 거절
      aiMcpUndo: () => { w.__undo++; report = { ...report, undone: true, undoResult: { ok: false, partial: true, text: why } }; return Promise.resolve({ status: 'partial', ok: false, partial: true, detail: why, parts: [{ app: 'td', ok: true, text: '지움' }, { app: 'blender', ok: false, text: '못 되돌림(…)' }] }) },
      askLocalAIPlan: () => Promise.resolve({ model: 'cli:claude', boundary, content: JSON.stringify(answer) }) })
  }, { answer: GOOD, why: WHY })
  await page.goto('/')
  await page.getByLabel('AI에게 만들게 할 작품').fill('숨 쉬는 소리')
  await page.getByRole('button', { name: '만들게 하기' }).click()
  const card = page.getByRole('region', { name: 'AI 짓기' })
  await expect(card).toContainText('화면에 띄웠어요')
  return card
}

test('UNDO-WHY-01 카드 줄: 바깥 되돌리기가 일부 거절되면 "되돌림"이 아니고 "일부만 되돌림 — 이유"', async ({ page }) => {
  const card = await setup(page)
  const line = card.getByTestId('ai-mcp-line')
  await line.getByRole('button', { name: '바깥에 지은 것 되돌리기' }).click()
  await expect(line).toContainText(`일부만 되돌림 — ${WHY}`)
  await expect(line).not.toHaveText(/ · 되돌림$/)
  await expect(line.getByRole('button', { name: '바깥에 지은 것 되돌리기' })).toHaveCount(0) // 다시 눌러 덮는 길(강제 되돌리기) 없음
  await expect(card).not.toContainText('되돌린 3D 장면을 작품에 남김') // Blender가 거절됐으니 '되돌린 장면'을 작품에 남기지 않음
})

test('UNDO-WHY-01 카드 실행 취소: 앱 작품은 되돌렸고 바깥 앱은 일부만 — 카드가 닫혀도 알림으로 이유', async ({ page }) => {
  const card = await setup(page)
  await card.getByRole('button', { name: '실행 취소(빈 작품으로)' }).click()
  await expect.poll(() => page.evaluate(() => (globalThis as unknown as { __undo: number }).__undo)).toBe(1)
  await expect(page.getByRole('status').filter({ hasText: '앱 작품은 빈 작품으로 되돌렸어요 · 바깥 앱은 일부만 되돌렸어요' })).toContainText(WHY)
})
