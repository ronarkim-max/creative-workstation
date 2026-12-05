/**
 * PICK-APPS-01(사용자 11-21 12:07 "맨 처음에 시작할 때 블렌더 터디 퓨어데이터 맥스 중에서 뭘 사용할지 체크할 수 있게 하고" ·
 * "45분을 기다려도 결과가 안 나왔어 … 맥스가 연결이 안 됐대"): 시작 카드에서 쓸 프로그램을 고르고 → 첫 짓기는 긴 부름 **전에**
 * 고른 앱이 붙는지 확인 → 안 붙은 Max를 카드에서 이유와 함께 묻고 → '빼고 계속'이면 Max를 뺀 목록으로 부름 · '멈추기'면 부르지 않음.
 * 기본(알아서)은 apps 없이 예전처럼. 등급: e2e-fake(진짜 앱 화면·카드 · 가짜 데스크톱: 확인 답·모델 답·사이드카).
 */
import { expect, type Page } from '@playwright/test'
import { test } from './fixtures.ts'
import { installFakeBlend } from '../src/test/fake-blend-sidecar.ts'

type W = { creativeConnections: Record<string, unknown>; __plans: unknown[]; __checks: unknown[] }

async function fake(page: Page) {
  await page.addInitScript(installFakeBlend, {})
  await page.addInitScript(() => {
    const w = globalThis as unknown as W
    w.__plans = []; w.__checks = []
    Object.assign(w.creativeConnections, {
      askLocalAI: () => Promise.reject(new Error('not in this test')),
      cancelLocalAI: () => Promise.resolve({ stopped: false }),
      aiAppsCheck: (apps: string[]) => { w.__checks.push(apps); return Promise.resolve({ status: 'checked', apps: Object.fromEntries(apps.map((k) => [k, k === 'max' ? { ok: false, why: 'Max가 이어져 있지 않아요(다리 패치가 안 열림)' } : { ok: true, why: '' }])) }) },
      // 부름은 기록만 하고 실패로 돌려줌(이 시험은 무엇을 실어 보냈는지만 봄)
      askLocalAIPlan: (input: unknown) => { w.__plans.push(input); return Promise.reject(new Error('시험: 여기까지')) },
    })
  })
}
const plans = (page: Page) => page.evaluate(() => (globalThis as unknown as W).__plans as { apps?: string[] }[])

test('PICK-APPS-01 고른 Max가 안 붙으면 긴 부름 전에 카드에서 묻고 → 빼고 계속 = Max 뺀 목록으로 부름 · 기본(알아서)은 apps 없이', async ({ page }) => {
  await fake(page)
  await page.goto('/')
  const pick = page.getByRole('group', { name: '쓸 프로그램' })
  await expect(pick.getByRole('checkbox', { name: 'Claude가 알아서' })).toBeChecked()
  await pick.getByRole('checkbox', { name: 'Claude가 알아서' }).uncheck()
  await pick.getByRole('checkbox', { name: 'TouchDesigner' }).uncheck()
  await page.getByLabel('AI에게 만들게 할 작품').fill('낮게 숨 쉬는 소리와 물결')
  await page.getByRole('button', { name: '만들게 하기' }).click()
  const card = page.getByRole('region', { name: 'AI 짓기' })
  const ask = card.getByTestId('ai-apps-ask')
  await expect(ask).toContainText('Max: Max가 이어져 있지 않아요')
  expect(await plans(page)).toHaveLength(0) // 긴 부름은 아직
  expect(await page.evaluate(() => (globalThis as unknown as W).__checks)).toEqual([['blender', 'pd', 'max']])
  await page.screenshot({ path: 'test-results/ai-pick-apps-ask.png' })
  await ask.getByRole('button', { name: '빼고 계속' }).click()
  await expect.poll(async () => (await plans(page)).length).toBeGreaterThan(0)
  expect((await plans(page))[0]!.apps).toEqual(['music', 'blender', 'pd']) // SEQ-LINK-01: 앱 안 시퀀서(기본 켬 · 확인은 안 함)
})

test('PICK-APPS-01 묻는 카드에서 멈추기 → 부르지 않음 · 알아서로 되돌리면 apps 없이 부름(Claude가 고름)', async ({ page }) => {
  await fake(page)
  await page.goto('/')
  const pick = page.getByRole('group', { name: '쓸 프로그램' })
  await pick.getByRole('checkbox', { name: 'Claude가 알아서' }).uncheck()
  await page.getByLabel('AI에게 만들게 할 작품').fill('물결')
  await page.getByRole('button', { name: '만들게 하기' }).click()
  const card = page.getByRole('region', { name: 'AI 짓기' })
  await card.getByTestId('ai-apps-ask').getByRole('button', { name: '멈추기' }).click()
  await expect(card).toContainText(/멈췄|실패|못/)
  expect(await plans(page)).toHaveLength(0)
  // 같은 창에서 다시: 알아서로
  await page.reload()
  await expect(page.getByRole('group', { name: '쓸 프로그램' }).getByRole('checkbox', { name: 'Claude가 알아서' })).not.toBeChecked() // 이 창에 기억
  await page.getByRole('group', { name: '쓸 프로그램' }).getByRole('checkbox', { name: 'Claude가 알아서' }).check()
  await page.getByLabel('AI에게 만들게 할 작품').fill('물결')
  await page.getByRole('button', { name: '만들게 하기' }).click()
  await expect.poll(async () => (await plans(page)).length).toBeGreaterThan(0)
  expect((await plans(page))[0]!.apps).toBeUndefined()
  expect(await page.evaluate(() => (globalThis as unknown as W).__checks)).toEqual([])
})
