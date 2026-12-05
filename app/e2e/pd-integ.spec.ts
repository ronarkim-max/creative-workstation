/**
 * PD-INTEG(PD-MCP-PORT-01 가이드 8절) 화면(등급: e2e — 진짜 Chromium · 앱 안 Pd wasm · **진짜 데스크톱 거래 코드**(desktop/pd-app-tx.cjs)를
 * 시험 쪽 Node에서 돌림 + 진짜 Pd(pd-serve, 있으면) + 진짜 소리 검사(dsptest, 따로 프로세스)). 데스크톱 IPC만 가짜(page.evaluate로 화면에 묻기).
 * AI의 가짜 답(정해 둔 연산 목록)이 Pd 거래 하나로 적용 → 구조 칸에 보임 → 상자를 고르면 패치 글의 그 문장이 골라지고 글에 커서를 두면 구조가 고름
 * → 실행 취소 한 번에 거래 전체가 돌아감. 확인 못 함: 진짜 Electron IPC·진짜 AI(구독 CLI)·Windows.
 */
import { createRequire } from 'node:module'
import { expect, test } from './fixtures.ts'
import type { Page } from '@playwright/test'

const require = createRequire(import.meta.url)
// oxlint-disable-next-line no-explicit-any
const { appPdTx, serveEngine } = require('../../desktop/pd-app-tx.cjs') as { appPdTx: (o: any) => Promise<any>; serveEngine: () => any }

type W = { creativeConnections?: Record<string, unknown>; __pd: { fudi?: (b: unknown) => void; ask?: (q: unknown) => void; answers: { id: number }[] } }
let seq = 100
/** 데스크톱 pd-main.cjs의 ask 자리: 화면에 묻고 답을 기다림 */
const askVia = (page: Page) => async (q: Record<string, unknown>) => {
  const id = ++seq
  await page.evaluate(({ id, q }) => (globalThis as unknown as W).__pd.ask!({ id, ...q }), { id, q })
  await expect.poll(() => page.evaluate((id) => (globalThis as unknown as W).__pd.answers.some((a) => a.id === id), id)).toBe(true)
  return page.evaluate((id) => (globalThis as unknown as W).__pd.answers.find((a) => a.id === id), id)
}

test('PD-INTEG: AI 가짜 답 → Pd 거래 하나(진짜 거래 코드·진짜 Pd) → 구조 칸 · 선택 맞춤 · 실행 취소 한 번', async ({ page }) => {
  await page.addInitScript(() => {
    const w = globalThis as unknown as W
    w.__pd = { answers: [] }
    w.creativeConnections = {
      onPdFudi: (cb: (b: unknown) => void) => { w.__pd.fudi = cb; return () => {} },
      onPdAsk: (cb: (q: unknown) => void) => { w.__pd.ask = cb; return () => {} },
      pdAnswer: async (a: { id: number }) => { w.__pd.answers.push(a); return { status: 'ok' } },
    }
  })
  await page.goto('/?start=example')
  await page.getByRole('button', { name: '음악', exact: true }).click()
  await page.getByLabel('새 트랙 종류').selectOption({ label: 'FM 베이스' }); await page.getByRole('button', { name: '트랙 추가' }).click()
  await page.getByRole('button', { name: 'FM 베이스 Pure Data' }).click()
  const panel = page.getByRole('region', { name: 'FM 베이스 Pd 구조' })
  await expect(panel).toContainText('상자 91개 · 선 121개')

  // AI의 답(가짜 — 정해 둔 연산): 보이스 1 끝단 [*~](10) → dac~(2) 사이에 [lop~ 1200] 끼우기 + 상자 옮기기 + 없는 상자는 없음(W1 검토 ⑨: 기본 패치 = 보이스 여덟)
  const ops = [{ op: 'create', id: 'lp', text: 'lop~ 1200', x: 120, y: 180 }, { op: 'disconnect', from: 10, to: 2 }, { op: 'disconnect', from: 10, to: 2, inlet: 1 },
    { op: 'connect', from: 10, to: 'lp' }, { op: 'connect', from: 'lp', to: 2 }, { op: 'connect', from: 'lp', to: 2, inlet: 1 }, { op: 'move', ref: 2, x: 20, y: 440 }]
  const ask = askVia(page)
  // 먼저 잘못된 답(신호 → 제어 입구, 없는 상자): 작품에 아무것도 안 들어감
  const bad = await appPdTx({ ask, ops: [{ op: 'create', text: 'nosuch~' }, { op: 'connect', from: 2, to: 1 }], verify: null })
  expect(bad.ok).toBe(false); expect(bad.phase).toBe('check')
  const r = await appPdTx({ ask, ops, engine: serveEngine(), spec: { seconds: 1, before: '__send cw_note 1 45 1;', checks: [{ kind: 'healthy' }] } })
  expect(r.ok, JSON.stringify(r.errors)).toBe(true); expect(r.committed).toBe(true)
  expect(r.diff).toEqual({ added: 1, removed: 0, moved: 1, edited: 0, connAdded: 3, connRemoved: 2 })
  if (!r.verify.skipped) expect(r.verify.pass, JSON.stringify(r.verify)).toBe(true) // 진짜 소리: NaN·클리핑·DC·무음 없음(가짜 음 하나 뒤)
  await expect(panel).toContainText('상자 92개 · 선 122개')

  // 선택 맞춤: 구조에서 상자 91([lop~ 1200]) → 글에서 그 문장
  await panel.getByRole('button', { name: 'Pd 상자 91 고르기' }).click()
  await expect(panel.getByRole('status', { name: 'Pd 고른 것' })).toHaveText('고른 상자 91')
  const text = panel.getByLabel('FM 베이스 Pd 패치 글')
  expect(await text.evaluate((el: { value: string; selectionStart: number; selectionEnd: number; focus(): void; setSelectionRange(a: number, b: number): void }) => el.value.slice(el.selectionStart, el.selectionEnd))).toMatch(/^obj 120 180 lop~ 1200;$/)
  // 선 → connect 문장
  await panel.getByRole('button', { name: 'Pd 선 91 0 2 1 고르기' }).click()
  expect(await text.evaluate((el: { value: string; selectionStart: number; selectionEnd: number; focus(): void; setSelectionRange(a: number, b: number): void }) => el.value.slice(el.selectionStart, el.selectionEnd))).toBe('connect 91 0 2 1;')
  // 글 → 구조: 첫 문장(r cw_note)에 커서
  await text.evaluate((el: { value: string; selectionStart: number; selectionEnd: number; focus(): void; setSelectionRange(a: number, b: number): void }) => { el.focus(); el.setSelectionRange(3, 3) }); await page.keyboard.press('ArrowRight') // 사람이 글에서 커서를 옮김
  await expect(panel.getByRole('button', { name: 'Pd 상자 0 고르기' })).toHaveAttribute('aria-pressed', 'true')
  await page.screenshot({ path: test.info().outputPath('pd-integ.png') })

  // 실행 취소 한 번 = 거래 전체(글 칸 밖에서)
  await panel.getByRole('heading').click()
  await page.keyboard.press('Control+z')
  await expect(panel).toContainText('상자 91개 · 선 121개')
})
