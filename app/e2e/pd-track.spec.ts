/**
 * PD-LITE-01 화면(등급: e2e — 진짜 Chromium · 진짜 Web Audio(가짜 출력 장치) · 앱이 쓰는 처리기 · Pd는 앱 묶음 안 libpd wasm · 데스크톱은 가짜).
 * 트랙 → "Pd" → 재생: 처리기가 Pd wasm을 받고(pdWasm) 그 트랙 계량 > 0 · 적용 = 목표 · 놓침 0 →
 * Pd 구조 칸이 앱 안 Pd가 실제로 지은 상자 수를 보임 → 사람이 패치 글을 고침(한 칸) → 가짜 데스크톱 FUDI 다리(설치한 Pd MCP 자리)가 문장을 보내면
 * 같은 트랙 패치에 이어짐 → mark/graph/revert 묻기에 답함 → 실행 취소로 고치기 전으로.
 * 확인 못 함: 진짜 데스크톱 FUDI 소켓·진짜 pd-mcp-server(데스크톱 단위 시험 desktop/pd-bridge.test.cjs·ai-mcp.test.cjs) · 실제 Windows 청취.
 */
import { expect, test } from './fixtures.ts'
import type { Page } from '@playwright/test'

type T = { transport: { applied: { target: number; actual: number }[]; missed: unknown[]; report: { meters: [string, number][]; pdWasm?: boolean } | null; current: { tracks: { id: string; name: string; pd?: { patch: string } }[] } | null } }
const probe = (page: Page) => page.evaluate(() => { const t = (globalThis as unknown as { __cwMusic: T }).__cwMusic.transport; return { applied: t.applied.slice(), missed: t.missed.length, wasm: !!t.report?.pdWasm, meters: t.report?.meters ?? [], tracks: t.current?.tracks.map((x) => ({ id: x.id, name: x.name, patch: x.pd?.patch ?? null })) ?? [] } })

test('@realtime Pd 트랙: 켜기 → 재생(Pd wasm 소리 · 적용 = 목표) → 구조 칸 · 직접 고치기 → 가짜 Pd MCP 다리 문장 · 묻기 답 → 실행 취소', async ({ page }) => {
  await page.addInitScript(() => {
    const w = globalThis as unknown as { creativeConnections?: Record<string, unknown>; __pd: { fudi?: (b: unknown) => void; ask?: (q: unknown) => void; answers: unknown[] } }
    w.__pd = { answers: [] }
    w.creativeConnections = {
      onPdFudi: (cb: (b: unknown) => void) => { w.__pd.fudi = cb; return () => {} },
      onPdAsk: (cb: (q: unknown) => void) => { w.__pd.ask = cb; return () => {} },
      pdAnswer: async (a: unknown) => { w.__pd.answers.push(a); return { status: 'ok' } },
    }
  })
  await page.goto('/?start=example')
  await page.getByRole('button', { name: '음악', exact: true }).click()
  await expect(page.getByRole('region', { name: '음악 편집' })).toBeVisible()
  await page.getByLabel('새 트랙 종류').selectOption({ label: 'FM 베이스' }); await page.getByRole('button', { name: '트랙 추가' }).click()
  for (const i of [1, 5, 9, 13]) await page.getByRole('button', { name: `FM 베이스 ${i}번 스텝: 끔` }).click()
  const toggle = page.getByRole('button', { name: 'FM 베이스 Pure Data' })
  await toggle.click()
  await expect(toggle).toHaveAttribute('aria-pressed', 'true')
  await page.getByRole('button', { name: '재생' }).click()
  await expect.poll(async () => (await probe(page)).wasm, { timeout: 15_000 }).toBe(true)
  const id = (await probe(page)).tracks.find((t) => t.name === 'FM 베이스')!.id
  await expect.poll(async () => { const m = (await probe(page)).meters.find(([t]) => t === id); return m ? m[1] : 0 }, { timeout: 15_000 }).toBeGreaterThan(0.01)
  await expect.poll(async () => (await probe(page)).applied.length, { timeout: 15_000 }).toBeGreaterThanOrEqual(4)
  const p = await probe(page)
  for (const a of p.applied) expect(a.actual).toBe(a.target)
  expect(p.missed).toBe(0)
  await page.getByRole('button', { name: '정지' }).click()

  // 구조 칸: 앱 안 Pd가 실제로 지은 기본 패치(상자 91개 — 보이스 여덟, W1 검토 ⑨)
  const panel = page.getByRole('region', { name: 'FM 베이스 Pd 구조' })
  await expect(panel).toContainText('상자 91개')
  // 사람이 패치 글을 직접 고침 → 한 칸
  const text = panel.getByLabel('FM 베이스 Pd 패치 글')
  await text.fill('obj 10 10 osc~ 220;\nobj 10 40 *~ 0.2;\nobj 10 70 dac~;\nconnect 0 0 1 0;\nconnect 1 0 2 0;\nconnect 1 0 2 1;\n')
  await panel.getByRole('button', { name: '패치 고치기(실행 취소 한 칸)' }).click()
  await expect(panel).toContainText('상자 3개 · 선 3개')
  await expect(panel.getByRole('status', { name: 'Pd 처리기 상태' })).toContainText(/DSP 다시 짜기 (측정 안 됨|측정값 0 — 시계 정밀도로 구분 안 됨|[\d.e-]+ ms) · 바꿔 끼울 때/) // 2차 검토: 다시 지은 뒤 DSP 다시 짜기 시간을 화면에
  await panel.screenshot({ path: 'test-results/pd-health.png' })
  // 나쁜 글은 넣지 않음(작품 검사)
  await text.fill('obj 10 10 osc~;\nrm -rf;\n')
  await panel.getByRole('button', { name: '패치 고치기(실행 취소 한 칸)' }).click()
  await expect(panel.getByRole('note')).toBeVisible()
  expect((await probe(page)).tracks.find((t) => t.id === id)!.patch).toMatch(/^obj 10 10 osc~ 220;/)

  // 가짜 데스크톱 다리 = 설치한 Pd MCP가 보낸 FUDI 자리: mark → 문장 → graph → revert
  await page.evaluate(() => (globalThis as unknown as { __pd: { ask: (q: unknown) => void } }).__pd.ask({ id: 1, op: 'mark' }))
  await expect.poll(() => page.evaluate(() => (globalThis as unknown as { __pd: { answers: { id: number; objects?: number; mark?: number }[] } }).__pd.answers.find((a) => a.id === 1)?.objects)).toBe(3)
  await page.evaluate(() => (globalThis as unknown as { __pd: { fudi: (b: unknown) => void } }).__pd.fudi({ statements: ['obj 120 10 phasor~ 3', 'connect 3 0 1 1'], source: 'pd-mcp' }))
  await expect(panel).toContainText('상자 4개 · 선 4개')
  await page.evaluate(() => (globalThis as unknown as { __pd: { ask: (q: unknown) => void } }).__pd.ask({ id: 2, op: 'graph' }))
  await expect.poll(() => page.evaluate(() => { const a = (globalThis as unknown as { __pd: { answers: { id: number; graph?: string }[] } }).__pd.answers.find((x) => x.id === 2); return a?.graph ? (JSON.parse(a.graph) as { objects: unknown[] }).objects.length : 0 })).toBe(4)
  const mark = await page.evaluate(() => (globalThis as unknown as { __pd: { answers: { id: number; mark?: number }[] } }).__pd.answers.find((a) => a.id === 1)!.mark)
  await page.evaluate((m) => (globalThis as unknown as { __pd: { ask: (q: unknown) => void } }).__pd.ask({ id: 3, op: 'revert', mark: m }), mark)
  await expect(panel).toContainText('상자 3개 · 선 3개')
  // 실행 취소: 되돌림 → 문장 → 사람 고침 차례로 → 기본 패치
  for (let i = 0; i < 3; i++) await page.keyboard.press('Control+z')
  await expect(panel).toContainText('상자 91개')
})

test('PD-NOINST-01: 음원 없는 빈 트랙은 "소리가 나지 않아요" · Pure Data를 켜면 그 경고가 사라짐(Pd가 소리를 냄)', async ({ page }) => {
  await page.goto('/?start=example')
  await page.getByRole('button', { name: '음악', exact: true }).click()
  await page.getByLabel('새 트랙 종류').selectOption({ label: '빈 트랙' }); await page.getByRole('button', { name: '트랙 추가' }).click()
  const warn = page.getByText('음원이 없어 소리가 나지 않아요')
  await expect(warn).toBeVisible()
  await page.getByRole('button', { name: '트랙 Pure Data' }).last().click()
  await expect(warn).toHaveCount(0)
})
