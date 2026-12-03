/**
 * RUE P3 · D2 적용 화면(등급: e2e — 진짜 Chromium · 앱 처리기 · 앱 묶음 안 libpd wasm · 데스크톱 없음 · 실제 Windows·귀 확인 못 함).
 * Pd 구조 칸 '실행 섬 계획': 제안만(작품·실행 그대로 — T05) → 적용(검증 뒤) 한 칸 → 처리기가 섬 둘로 돎 → 편집(같은 명령 안 다시 검증) →
 * 실행 취소 한 칸씩(T06) → 되돌리기 → 나눌 수 있어도 출력이 달라지는 패치([noise~] 둘)는 적용 안 함(T04).
 */
import { expect, test } from './fixtures.ts'
import type { Page } from '@playwright/test'

type Pd = { patch: string; source?: string; plan?: { islands: string[][]; fp?: string; stale?: string } }
type T = { transport: { current: { tracks: { id: string; name: string; pd?: Pd }[] } | null } }
const pd = (page: Page) => page.evaluate(() => (globalThis as unknown as { __cwMusic: T }).__cwMusic.transport.current?.tracks.find((x) => x.name === 'FM 베이스')?.pd ?? null)
const TWO = 'obj 10 10 osc~ 220;\nobj 10 40 *~ 0.2;\nobj 10 70 dac~;\nconnect 0 0 1 0;\nconnect 1 0 2 0;\nconnect 1 0 2 1;\nobj 200 10 phasor~ 3;\nobj 200 40 *~ 0.05;\nobj 200 70 dac~;\nconnect 3 0 4 0;\nconnect 4 0 5 0;\n'
const NOISE = 'obj 10 10 noise~;\nobj 10 40 dac~;\nconnect 0 0 1 0;\nobj 99 10 noise~;\nobj 99 40 dac~;\nconnect 2 0 3 0;\n'

test('@realtime D2 섬 계획: 제안만 → 적용(검증 뒤) 한 칸 → 섬 둘로 돎 → 편집 뒤 다시 검증 → 실행 취소 · 되돌리기 · 나눔 바뀌면 사람이', async ({ page }) => {
  await page.goto('/?start=example')
  await page.getByRole('button', { name: '음악', exact: true }).click()
  await page.getByLabel('새 트랙 종류').selectOption({ label: 'FM 베이스' }); await page.getByRole('button', { name: '트랙 추가' }).click()
  await page.getByRole('button', { name: 'FM 베이스 Pure Data' }).click()
  const panel = page.getByRole('region', { name: 'FM 베이스 Pd 구조' })
  await panel.getByLabel('FM 베이스 Pd 패치 글').fill(TWO)
  await panel.getByRole('button', { name: '패치 고치기(실행 취소 한 칸)' }).click()
  await expect(panel).toContainText('상자 6개')
  const box = panel.getByRole('group', { name: 'FM 베이스 실행 섬 계획' }), state = box.getByRole('status', { name: '섬 계획 상태' })
  await expect(state).toHaveText('섬 나눔 제안 · 섬 2개(적용 안 함)')
  expect((await pd(page))!.plan).toBeUndefined() // T05: 누르기 전에는 작품에 계획 없음
  await page.getByRole('button', { name: '재생' }).click()
  await page.waitForTimeout(500)
  // 적용(검증 뒤) — 한 칸
  await box.getByRole('button', { name: '적용(검증 뒤)' }).click()
  await expect(state).toHaveText('섬 2개로 적용됨(검증한 지문 그대로)', { timeout: 20_000 })
  await expect(box.getByLabel('섬 검증 내용')).toContainText('12288프레임')
  await expect(box.getByLabel('섬 비용')).toContainText('섬별 DSP 정렬')
  const a = (await pd(page))!
  expect(a.plan!.islands).toHaveLength(2); expect(a.patch).toBe(TWO) // 논리 그래프 바이트 그대로
  // 사용자 "정지 중에만": 재생 중에는 새 섬 엔진을 만들지 않고 지금 계획(트랙)으로 — 화면에 '정지하면'
  const hstat = panel.getByRole('status', { name: 'Pd 처리기 상태' })
  await expect(hstat).toContainText('재생 중이라 지금 계획으로 돎', { timeout: 15_000 })
  await expect(box.getByRole('status', { name: '섬 계획 실행' })).toContainText('정지하면 섬 계획으로')
  await page.getByRole('button', { name: '정지' }).click()
  await expect(hstat).toContainText('섬 2개로 도는 중', { timeout: 15_000 })
  // 편집: 한 섬만 바꿈 → 같은 명령 안에서 다시 검증(지문 바뀜 · 계획 유지)
  await panel.getByLabel('FM 베이스 Pd 패치 글').fill(TWO.replace('phasor~ 3', 'phasor~ 5'))
  await panel.getByRole('button', { name: '패치 고치기(실행 취소 한 칸)' }).click()
  await expect.poll(async () => (await pd(page))!.patch).toContain('phasor~ 5')
  const b = (await pd(page))!
  expect(b.plan!.stale).toBeUndefined(); expect(b.plan!.fp).not.toBe(a.plan!.fp)
  await expect(state).toHaveText('섬 2개로 적용됨(검증한 지문 그대로)')
  await page.screenshot({ path: 'test-results/pd-islands.png' })
  // 실행 취소: 편집 → 적용 한 칸씩
  await page.locator('body').click({ position: { x: 2, y: 2 } })
  await page.keyboard.press('Control+z'); await expect.poll(async () => (await pd(page))!.plan?.fp).toBe(a.plan!.fp)
  await page.keyboard.press('Control+z'); await expect.poll(async () => (await pd(page))!.plan).toBeUndefined()
  await expect(state).toHaveText('섬 나눔 제안 · 섬 2개(적용 안 함)')
  // 다시 적용 → 되돌리기 단추 = 원래 track
  await box.getByRole('button', { name: '적용(검증 뒤)' }).click()
  await expect(state).toHaveText(/섬 2개로 적용됨/, { timeout: 20_000 })
  await box.getByRole('button', { name: '되돌리기' }).click()
  await expect.poll(async () => (await pd(page))!.plan).toBeUndefined()
  // 섬 경계 고정(사용자 승인 12-03 21시): 제안된 경계 하나를 '나누지 않음' → 제안이 그 고정을 지킴 · 한 칸
  await box.getByRole('button', { name: '섬 1·2 나누지 않음(고정)' }).click()
  await expect(state).toHaveText('섬 나눔 안 됨 — 나눌 덩어리가 하나뿐')
  await expect(box.getByRole('list', { name: '고정한 섬 경계' })).toContainText('고정 1:')
  expect((await pd(page) as { islandFix?: string[][] })!.islandFix).toHaveLength(1)
  await page.locator('body').click({ position: { x: 2, y: 2 } })
  await page.keyboard.press('Control+z')
  await expect(state).toHaveText('섬 나눔 제안 · 섬 2개(적용 안 함)')
  expect((await pd(page) as { islandFix?: string[][] })!.islandFix).toBeUndefined()
  // T05·T04(독립 검토 1차 4): 적용 뒤 나눔이 바뀌는 편집(섬 2 → 3) — 저절로 채택하지 않고 원래 계획(track)으로 · '다시 검증'은 사람이
  await box.getByRole('button', { name: '적용(검증 뒤)' }).click()
  await expect(state).toHaveText(/섬 2개로 적용됨/, { timeout: 20_000 })
  await panel.getByLabel('FM 베이스 Pd 패치 글').fill(TWO + 'obj 400 10 osc~ 5;\nobj 400 40 *~ 0.01;\nobj 400 70 dac~;\nconnect 6 0 7 0;\nconnect 7 0 8 0;\n')
  await panel.getByRole('button', { name: '패치 고치기(실행 취소 한 칸)' }).click()
  await expect(state).toContainText('원래 계획(track)으로 돎 — 나눔이 바뀜(섬 2개 → 3개')
  expect((await pd(page))!.plan!.stale).toMatch(/다시 적용은 사람이/)
  await box.getByRole('button', { name: '다시 검증' }).click()
  await expect(state).toHaveText('섬 3개로 적용됨(검증한 지문 그대로)', { timeout: 20_000 })
  // T01: 엔진 전역 씨앗([noise~])을 나눠 쓰는 두 덩어리는 제안부터 안 나눔
  await panel.getByLabel('FM 베이스 Pd 패치 글').fill(NOISE)
  await panel.getByRole('button', { name: '패치 고치기(실행 취소 한 칸)' }).click()
  await box.getByRole('button', { name: '되돌리기' }).click()
  await expect(state).toHaveText('섬 나눔 안 됨 — 나눌 덩어리가 하나뿐')
})
