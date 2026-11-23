/**
 * 11-19 PC 실측: 오른쪽 '무엇으로 시작할까요?' 시작 칸과 '저장하지 않은 작업 복구' 알림이 겹치는지(겹치면 단추가 가려짐).
 * 등급: e2e(진짜 화면 · 자동 저장 기록만 미리 넣음). 넓은 창과 좁은 창 둘 다.
 */
import { expect } from '@playwright/test'
import { test } from './fixtures.ts'

const GOOD = { summary: '숨', steps: [
  { add: 'expr-picture', as: 'pic', label: 'e2e 숨 그림', code: 'sin(u * 10 + t * 2) * v' }, { connect: { from: '$pic.out', to: 'node-result.image', replace: true } }],
  intent: [{ part: '숨', by: ['$pic'], behaves: 'changes' }] }

for (const size of [{ width: 1440, height: 900 }, { width: 1024, height: 700 }]) {
  test(`시작 칸과 복구 알림이 겹치지 않음 ${size.width}×${size.height}`, async ({ page }) => {
    await page.setViewportSize(size)
    await page.addInitScript((answer) => {
      const no = () => Promise.reject(new Error('not in this test'))
      const boundary = { route: 'subscription-cli', paidApi: 'blocked', network: 'cli-own-service', tools: 'mcp', writes: 'own-only' }
      ;(globalThis as unknown as Record<string, unknown>).creativeConnections = Object.freeze({ askLocalAI: no, sendOsc: no, blenderRequest: no,
        aiModels: () => Promise.resolve({ status: 'ok', at: 0, models: [], ollama: { status: 'off', note: '' }, laya: { status: 'off', note: '' }, roles: { plan: { pick: 'auto', model: 'cli:claude', by: 'auto', why: '시험' } } }),
        cancelLocalAI: () => Promise.resolve({ status: 'off', stopped: false }),
        askLocalAIPlan: () => Promise.resolve({ model: 'cli:claude', boundary, content: JSON.stringify(answer) }) })
    }, GOOD)
    await page.goto('/')
    // 지난 작업이 남은 것처럼: 가짜 AI 첫 짓기로 작품을 바꾸고 카드를 닫아 자동 저장('저장 안 함')이 남게 한 뒤 다시 켬
    await page.getByLabel('AI에게 만들게 할 작품').fill('겹침 시험')
    await page.getByRole('button', { name: '만들게 하기' }).click()
    const card = page.getByRole('region', { name: 'AI 짓기' })
    await expect(card).toContainText('화면에 띄웠어요')
    await card.getByRole('button', { name: '닫기' }).click()
    await expect.poll(() => page.evaluate(() => (JSON.parse(localStorage.getItem('cw.autosave.v1') ?? 'null') as { dirty: boolean } | null)?.dirty), { timeout: 8000 }).toBe(true)
    await page.reload()
    const dlg = page.getByRole('alertdialog', { name: '저장하지 않은 작업 복구' }), start = page.getByRole('region', { name: '시작' })
    await expect(dlg).toBeVisible(); await expect(start).toBeVisible()
    const a = (await dlg.boundingBox())!, b = (await start.boundingBox())!
    const overlap = a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height
    await page.screenshot({ path: `test-results/start-recovery-${size.width}.png` })
    expect(overlap, `복구 ${JSON.stringify(a)} · 시작 ${JSON.stringify(b)}`).toBe(false)
  })
}
