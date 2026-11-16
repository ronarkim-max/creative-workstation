/**
 * AI-COLLAB-01(사용자 11-16 "곳곳에 ai 활용 … ai와 완벽한 협업") — 진짜 Chromium · 가짜 로컬 AI 다리(LLM은 부르지 않음).
 * 같은 "AI와 함께" 창을 음악 스텝·구조 노드에서 부름 → 항목별 검토 → 일부만/사람이 고쳐 채택 → 재생·값에 반영 → 실행 취소 한 칸 · 활동 기록에 사람·AI 둘 다.
 */
import type { Page } from '@playwright/test'
import { expect, test } from './fixtures.ts'

/** 가짜 다리: 받은 대상 목록에서 정해 둔 것만 바꾸는 답(대상 이름으로 고름 — AI가 지어낸 대상은 앱이 거절하므로 받은 것만) */
async function fakeAI(page: Page) {
  await page.addInitScript(() => {
    const w = globalThis as unknown as { __asked: { instruction: string; ids: string[] }[]; creativeConnections: unknown }
    w.__asked = []
    const no = () => Promise.reject(new Error('not in this test'))
    w.creativeConnections = Object.freeze({
      sendOsc: no, blenderRequest: no,
      askLocalAI: async (q: { instruction: string; parameters: { nodeId: string; paramId: string; label: string; min: number; max: number }[] }) => {
        w.__asked.push({ instruction: q.instruction, ids: q.parameters.map((p) => `${p.nodeId}/${p.paramId}`) })
        const changes: { nodeId: string; paramId: string; value: number }[] = []
        for (const p of q.parameters) {
          if (p.paramId === 'step1.vel') changes.push({ nodeId: p.nodeId, paramId: p.paramId, value: 30 })
          if (p.paramId === 'step2.on') changes.push({ nodeId: p.nodeId, paramId: p.paramId, value: 1 })
          if (p.label.endsWith('/ Amount')) changes.push({ nodeId: p.nodeId, paramId: p.paramId, value: p.max })
        }
        return { model: 'fake-test-model', summary: '가짜 답(시험)', changes }
      },
    })
  })
}
type Probe = { transport: { applied: { note: string }[]; current: { tracks: { name: string; steps: { id: string; state: string }[] }[] } | null } }
const probe = (page: Page) => page.evaluate(() => { const t = (globalThis as unknown as { __cwMusic: Probe }).__cwMusic.transport; return { applied: t.applied.map((a) => a.note), current: t.current } })
const cell = (page: Page, track: string, i: number) => page.getByRole('button', { name: new RegExp(`^${track} ${i}번 스텝:`) })

test('AI와 함께 · 음악 스텝: 두 칸 고름 → AI 제안 2개 → 하나만 채택 → 재생에 들림 → 실행 취소 한 칸', async ({ page }) => {
  await fakeAI(page)
  await page.goto('/?start=example')
  await page.getByRole('button', { name: '음악', exact: true }).click()
  await page.getByLabel('새 트랙 종류').selectOption({ label: '킥(원샷)' })
  await page.getByRole('button', { name: '트랙 추가' }).click()
  for (const i of [1, 5, 9, 13]) await cell(page, '킥', i).click()
  await cell(page, '킥', 1).click(); await cell(page, '킥', 1).click() // 끔 → 켬, 이 칸만 선택
  await cell(page, '킥', 2).click({ modifiers: ['Shift'] }) // 1~2 선택(Shift는 켜고 끄지 않음)
  await expect(cell(page, '킥', 2)).toHaveAccessibleName(/끔.*선택됨|선택됨.*끔/)

  await page.getByRole('button', { name: /^음악 킥 스텝 2칸 AI에게$/ }).click()
  const dlg = page.getByRole('dialog', { name: 'AI와 함께' })
  await expect(dlg).toContainText('킥 · 스텝 2칸')
  await dlg.getByLabel('AI와 함께 요청').fill('둘째 칸도 치고 첫 칸은 약하게')
  await dlg.getByRole('button', { name: /에게 제안 받기$/ }).click()
  await expect(dlg.getByTestId('ai-collab-route')).toContainText('규칙 라우터 · Laya 아님')
  const asked = await page.evaluate(() => (globalThis as unknown as { __asked: { instruction: string; ids: string[] }[] }).__asked)
  expect(asked[0]!.ids.every((k) => /\/step[12]\.(on|vel|prob|gate)$/.test(k))).toBe(true) // AI가 본 대상 = 고른 두 칸만
  expect(asked[0]!.instruction).toMatch(/스텝 1,2/)
  const table = dlg.getByRole('table', { name: 'AI 제안 항목' })
  await expect(table.getByRole('row')).toHaveCount(3) // 머리 + 제안 2개
  await dlg.getByRole('checkbox', { name: /스텝 1 세기 쓰기/ }).uncheck() // 첫 칸 세기는 안 씀(부분 채택)
  await dlg.getByRole('button', { name: '고른 것 적용' }).click()
  await expect(dlg).toContainText('적용했어요')
  await expect(cell(page, '킥', 2)).toHaveAccessibleName(/^킥 2번 스텝: 켬/)
  await expect(dlg.getByRole('log', { name: 'AI·사람 활동 기록' })).toContainText('적용 1/2개')

  // 재생: 엔진이 받은 음악의 둘째 칸이 켜져 있고, 실제로 그 칸 음이 적용됨
  await page.getByRole('button', { name: '재생' }).click()
  await expect.poll(async () => { const p = await probe(page); const s2 = p.current?.tracks[0]?.steps[1]; return !!s2 && s2.state === 'on' && p.applied.some((n) => n.includes(`/${s2.id}/`)) }, { timeout: 15_000 }).toBe(true)
  await page.getByRole('button', { name: '정지' }).click()

  // 실행 취소 한 칸 = AI 적용 통째로(사람 스텝은 그대로)
  const undo = page.getByRole('button', { name: '음악 실행 취소' })
  await expect(undo).toHaveAttribute('title', /와 함께 · 킥 · 스텝 2칸/) // 한 칸 = AI 적용 통째로
  await undo.click()
  await expect(cell(page, '킥', 2)).toHaveAccessibleName(/^킥 2번 스텝: 끔/)
  await expect(cell(page, '킥', 1)).toHaveAccessibleName(/^킥 1번 스텝: 켬/)
})

test('AI와 함께 · 구조 노드: 제안을 받은 뒤 사람이 같은 값을 고치면 충돌 표시 → 사람이 채택 값을 고쳐 적용 → 활동 기록에 사람·AI 둘 다 → 실행 취소', async ({ page }) => {
  await fakeAI(page)
  await page.goto('/?start=example')
  await page.getByRole('button', { name: '구조', exact: true }).click()
  await page.getByRole('button', { name: 'Mapper', exact: true }).click()
  const amount = page.getByRole('spinbutton', { name: 'Amount 값' })
  const before = await amount.inputValue()
  await page.keyboard.press('Control+i') // 단축키 = 지금 고른 것(Mapper)
  const dlg = page.getByRole('dialog', { name: 'AI와 함께' })
  await expect(dlg).toContainText('Mapper')
  await dlg.getByLabel('AI와 함께 요청').fill('더 세게')
  await dlg.getByRole('button', { name: /에게 제안 받기$/ }).click()
  const row = dlg.getByRole('row').filter({ hasText: 'Amount' })
  await expect(row).toBeVisible()
  // 그 사이 사람이 같은 값을 직접 고침 → 그 항목에 충돌 표시(창은 모달이 아님)
  await amount.fill('0.2'); await amount.press('Enter')
  await expect(dlg.getByTestId('ai-collab-conflict')).toContainText('사람이 0.200로 바꿈')
  await dlg.getByRole('button', { name: '고른 것 적용' }).click()
  await expect(dlg).toContainText('그 사이 사람이 바꿨어요') // 묻지 않고 덮어쓰지 않음
  // 사람이 채택할 값을 고친 뒤 "그래도 적용"
  const v = dlg.getByRole('spinbutton', { name: /Amount 채택할 값/ })
  await v.fill('0.55'); await v.blur()
  await dlg.getByRole('checkbox', { name: /그래도 적용/ }).check()
  await dlg.getByRole('button', { name: '고른 것 적용' }).click()
  await expect(dlg).toContainText('적용했어요')
  await expect(amount).toHaveValue('0.55')
  const log = dlg.getByRole('log', { name: 'AI·사람 활동 기록' })
  await expect(log.locator('li[data-who="human"]').filter({ hasText: '고쳐서 채택' })).toHaveCount(1)
  await expect(log.locator('li[data-who="ai"]').filter({ hasText: '적용 1/1개(사람이 고친 1개 포함)' })).toHaveCount(1)
  await expect(log.locator('li[data-who="human"]').filter({ hasText: 'AI에게 부탁: 더 세게' })).toHaveCount(1)
  await page.getByRole('button', { name: '실행 취소', exact: true }).click()
  await expect(amount).toHaveValue('0.2') // AI 적용만 되돌림 — 사람이 그 사이 고친 0.2는 남음
  expect(before).not.toBe('0.2')
})
