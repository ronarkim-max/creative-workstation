/**
 * RUST-ON-01 화면 시험: 명령 검색 '설정'의 Rust 계산 한 줄이 지금 판을 보여 주고(기본 켬 = Rust wasm), 끄면 결과 화면의 입자가 JS 판으로 · 켜면 다시 Rust 판으로
 * 옮겨 가며(같은 시뮬레이션 — 끊기지 않음), 같은 입력이면 두 판의 결과가 비트까지 같다(제품 묶음·배포본 CSP 안의 진짜 wasm으로 — __cwRust.compare).
 * 등급: e2e(진짜 앱 화면 — vite preview가 배포본과 같은 CSP 머리글을 보냄 · 바깥 프로그램 없음). 화면 그림 비교는 시계가 실시간이라 하지 않고 같은 입력의 값 비교로.
 */
import { test, expect } from './fixtures.ts'
import { recordedAtLeast } from './wait.ts'
import type { Page } from '@playwright/test'

const openLine = async (page: Page) => {
  await page.getByRole('button', { name: '명령 검색' }).click()
  await page.getByRole('combobox', { name: '명령 검색' }).fill('Rust 계산')
  return page.getByRole('option', { name: /^Rust 계산 / }).first()
}
const impl = (page: Page) => page.getByTestId('clean-result-canvas').getAttribute('data-sim-impl')
type Cmp = { same: boolean; rs: { impl: string; bigImpl: string; sim: number; push: number }; js: { impl: string; sim: number; push: number }; status: { on: boolean; particles: string; push: string } }
const compare = (page: Page) => page.evaluate(() => (globalThis as unknown as { __cwRust: { compare(n: number): Cmp } }).__cwRust.compare(90))

test('RUST-ON-01 Rust 계산 한 줄: 기본 Rust wasm · 끄면 결과 입자가 JS 판 · 켜면 Rust 판 · 두 판 결과 비트 같음 · 이 컴퓨터에 기억', async ({ page }) => {
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  await page.goto('/?start=sim')
  await recordedAtLeast(page, 1)
  // 기본: 켜짐 — 입자·밀어내기 모두 Rust wasm, 결과 화면의 입자 시뮬레이션이 실제로 rs
  let line = await openLine(page)
  await expect(line).toHaveText(/Rust 계산 켜짐 — 입자: Rust wasm · 밀어내기\(CPU 길\): Rust wasm · 누르면 끄기/)
  if (process.env.CW_SHOT) await page.screenshot({ path: `${process.env.CW_SHOT}/rust-line-on.png` }) // 눈으로 볼 때만(저장소에 넣지 않음)
  await page.keyboard.press('Escape')
  await expect.poll(() => impl(page), { timeout: 8000 }).toMatch(/^[^,]+:rs$/)
  const c1 = await compare(page)
  expect(c1.rs.impl).toBe('rs'); expect(c1.rs.bigImpl).toBe('rs'); expect(c1.js.impl).toBe('js'); expect(c1.same).toBe(true)
  // 끄기 → 줄 글 JS(꺼 둠) · 결과 입자가 다음 바퀴부터 js(같은 시뮬레이션이 옮겨 감 — 정렬도 값은 계속 나옴)
  line = await openLine(page); await line.click()
  line = await openLine(page)
  await expect(line).toHaveText(/Rust 계산 꺼짐 — 입자: JS\(꺼 둠\) · 밀어내기\(CPU 길\): JS\(꺼 둠\) · 누르면 켜기/)
  if (process.env.CW_SHOT) await page.screenshot({ path: `${process.env.CW_SHOT}/rust-line-off.png` })
  await page.keyboard.press('Escape')
  await expect.poll(() => impl(page), { timeout: 8000 }).toMatch(/^[^,]+:js$/)
  const seen = new Set<string>()
  await expect.poll(async () => { const v = await page.getByTestId('clean-result-canvas').getAttribute('data-sim'); if (v) seen.add(v); return seen.size }, { timeout: 8000 }).toBeGreaterThan(2)
  expect(await page.evaluate(() => localStorage.getItem('cw.rustEngine.v1'))).toBe('{"on":false}')
  // 다시 켜기 → rs
  line = await openLine(page); await line.click()
  await expect.poll(() => impl(page), { timeout: 8000 }).toMatch(/^[^,]+:rs$/)
  const c2 = await compare(page)
  expect(c2.same).toBe(true); expect(c2.rs.sim).toBe(c1.rs.sim); expect(c2.js.push).toBe(c1.js.push); expect(c2.status.particles).toBe('Rust wasm')
  // 끈 채로 다시 열면 끔을 기억
  line = await openLine(page); await line.click()
  await page.reload(); await recordedAtLeast(page, 1)
  await expect.poll(() => impl(page), { timeout: 8000 }).toMatch(/^[^,]+:js$/)
  line = await openLine(page)
  await expect(line).toHaveText(/Rust 계산 꺼짐/)
  await page.keyboard.press('Escape')
  await page.evaluate(() => localStorage.removeItem('cw.rustEngine.v1'))
  expect(errors).toEqual([])
})
