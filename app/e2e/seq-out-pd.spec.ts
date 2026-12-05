/**
 * FX-11(D-C7 · C-41): 시퀀서 출력 '앱 = Pd'가 앱 안 Pd 트랙의 [r cw_seq_<이름>]에 실제로 닿는다(예전: 'Pd: 결합 대기' · 보낸 수 0 — 데스크톱 'no-adapter').
 * 등급 e2e: 진짜 Chromium · 진짜 Web Audio(가짜 출력) · 앱 처리기 + **진짜 Pd wasm**. 판정 = Pd 패치가 받은 값을 [s cw_out_…]로 되돌려 처리기 보고(trackOut)에 옴.
 * note 출력은 세기([r cw_seq_<이름>_vel])를 먼저, 음([r cw_seq_<이름>])을 나중에.
 */
import { expect, test } from './fixtures.ts'
import type { Page } from '@playwright/test'

type T = { transport: { report: { trackOut?: Record<string, Record<string, number>> } | null } }
const outs = (page: Page) => page.evaluate(() => (globalThis as unknown as { __cwMusic: T }).__cwMusic.transport.report?.trackOut ?? null)
// [r cw_seq_g1] → [s cw_out_g1] · [r cw_seq_n1] → [s cw_out_n1] · [r cw_seq_n1_vel] → [s cw_out_nv]
const PATCH = 'obj 10 10 r cw_seq_g1;\nobj 10 40 s cw_out_g1;\nobj 120 10 r cw_seq_n1;\nobj 120 40 s cw_out_n1;\nobj 240 10 r cw_seq_n1_vel;\nobj 240 40 s cw_out_nv;\nobj 400 10 osc~ 220;\nobj 400 40 dac~;\nconnect 0 0 1 0;\nconnect 2 0 3 0;\nconnect 4 0 5 0;\nconnect 6 0 7 0;\n'

test('@realtime FX-11 시퀀서 출력 → 앱 안 Pd [r cw_seq_…] (Gate · Note) — 보낸 수가 오르고 Pd가 받은 값이 돌아옴', async ({ page }) => {
  test.setTimeout(90_000) // 단계가 많아 부하 걸린 기계에서 30초를 넘김(판정 기준은 그대로)
  await page.goto('/?start=example')
  await page.getByRole('button', { name: '음악', exact: true }).click()
  // 박을 낼 킥 트랙(1·5·9·13) + Pd 트랙
  await page.getByLabel('새 트랙 종류').selectOption({ label: '킥(원샷)' }); await page.getByRole('button', { name: '트랙 추가' }).click()
  for (const i of [1, 5, 9, 13]) await page.getByRole('button', { name: new RegExp(`^킥 ${i}번 스텝:`) }).click()
  await page.getByLabel('새 트랙 종류').selectOption({ label: 'FM 베이스' }); await page.getByRole('button', { name: '트랙 추가' }).click()
  await page.getByRole('button', { name: 'FM 베이스 Pure Data' }).click()
  const panel = page.getByRole('region', { name: 'FM 베이스 Pd 구조' })
  await panel.getByLabel('FM 베이스 Pd 패치 글').fill(PATCH)
  await panel.getByRole('button', { name: '패치 고치기(실행 취소 한 칸)' }).click()
  await expect(panel).toContainText('상자 8개')
  const add = async (what: string, name: string) => {
    await page.getByLabel('출력 트랙').selectOption({ label: '킥' })
    await page.getByLabel('출력 종류').selectOption({ label: what })
    await page.getByLabel('출력 앱').selectOption({ label: 'Pd' })
    await page.getByLabel('출력 이름').fill(name)
    await page.getByRole('button', { name: '출력 추가하기' }).click()
  }
  await add('Gate', 'g1'); await add('Note', 'n1')
  await expect(page.locator('[data-out]').filter({ hasText: 'Pd' })).toHaveCount(2)
  await expect(page.locator('[data-out]').first()).toContainText('앱 안 Pd [r cw_seq_g1]')
  await page.getByRole('button', { name: '재생' }).click()
  const seen = { g: new Set<number>(), n: new Set<number>(), v: new Set<number>() }
  await expect.poll(async () => {
    const o = await outs(page); const x = o ? Object.values(o).find((r) => 'cw_out_g1' in r || 'cw_out_n1' in r) : undefined
    if (x?.cw_out_g1 !== undefined) seen.g.add(x.cw_out_g1); if (x?.cw_out_n1 !== undefined) seen.n.add(x.cw_out_n1); if (x?.cw_out_nv !== undefined) seen.v.add(x.cw_out_nv)
    return seen.g.has(1) && seen.g.has(0) && seen.n.size > 0 && seen.v.size > 0
  }, { timeout: 20_000 }).toBe(true)
  await expect(page.getByRole('status').filter({ hasText: /Pd [1-9]\d*/ })).toBeVisible()
  await page.getByRole('button', { name: '정지' }).click()
  expect([...seen.n].every((p) => p >= 0 && p <= 127)).toBe(true)
  expect([...seen.v].some((v) => v > 0)).toBe(true) // 켬의 세기(0..127)가 음보다 먼저 들어와 있음
})
