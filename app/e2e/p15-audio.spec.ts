/**
 * RUE P1.5(AudioContext 하나로) — 등급 e2e: 진짜 Chromium · 진짜 Web Audio(가짜 출력 장치) · 앱 처리기 + 진짜 Pd wasm.
 * ① 그래프 소리(결과 화면 '소리 켜기' — FmVoice)와 음악(재생 — MusicTransport)이 **같은 AudioContext**(세대 1) · 두 엔진 시계가 같은 시계
 * ② 그래프 소리를 꺼도 재생 중인 음악 장치는 쉬지 않음(전에는 각자 장치 — 공용이 된 뒤 생길 수 있던 회귀를 막음)
 * ③ 앱 그래프 소리 → Pd [adc~](입출력 상자 '앱 그래프 소리 L') → [env~] → [s cw_out_lvl]: 소리를 켜면 값이 오르고 끄면 내려감(P1-io에서 다른 AudioContext라 미룬 길)
 */
import { expect, test } from './fixtures.ts'
import type { Page } from '@playwright/test'

type Ctx = { state: string; currentTime: number }
type W = { __cwMusic: { transport: { ctx: Ctx | null; state: string; report: { frame?: number; trackOut?: Record<string, Record<string, number>> } | null }; audio: { current(): Ctx | null; generation: number } } }
const PATCH = 'obj 10 10 adc~ 1;\nobj 10 40 env~ 1024;\nobj 10 70 s cw_out_lvl;\nconnect 0 0 1 0;\nconnect 1 0 2 0;\n'
const lvl = (page: Page) => page.evaluate(() => { const o = (globalThis as unknown as W).__cwMusic.transport.report?.trackOut ?? {}; for (const t of Object.values(o)) if (typeof t.cw_out_lvl === 'number') return t.cw_out_lvl; return null })
const dev = (page: Page) => page.evaluate(() => { const m = (globalThis as unknown as W).__cwMusic; const c = m.audio.current(); return { same: !!c && m.transport.ctx === c, gen: m.audio.generation, state: c?.state ?? 'none', frame: m.transport.report?.frame ?? -1, t: c?.currentTime ?? -1 } })

test('@realtime RUE P1.5: 그래프 소리와 음악이 AudioContext 하나 · 그래프 소리를 꺼도 음악은 돎 · 앱 그래프 소리 → Pd [adc~]', async ({ page }) => {
  test.setTimeout(120_000)
  await page.goto('/?start=sim')
  await page.getByRole('button', { name: '음악', exact: true }).click()
  await page.getByLabel('새 트랙 종류').selectOption({ label: 'FM 베이스' }); await page.getByRole('button', { name: '트랙 추가' }).click()
  await page.getByRole('button', { name: 'FM 베이스 Pure Data' }).last().click()
  const panel = page.getByRole('region', { name: 'FM 베이스 Pd 구조' })
  await panel.getByLabel('FM 베이스 Pd 패치 글').fill(PATCH)
  await panel.getByRole('button', { name: '패치 고치기(실행 취소 한 칸)' }).click()
  const box = panel.getByRole('group', { name: /Pd 소리 입력·출력/ })
  await box.getByRole('button', { name: '입력 더하기' }).click()
  await box.getByLabel('adc~ 1 원천').selectOption({ label: '앱 그래프 소리 L(실시간만 — WAV는 조용)' })
  await page.getByRole('button', { name: '재생' }).first().click()
  await expect.poll(async () => (await dev(page)).same, { timeout: 15_000 }).toBe(true)
  await expect.poll(() => lvl(page), { timeout: 15_000 }).toBe(0) // 그래프 소리를 켜기 전: 조용(지어내지 않음)

  // 그래프 소리 켜기(결과 화면) — 같은 장치 · 세대 그대로 1
  await page.getByRole('button', { name: '결과', exact: true }).click()
  await page.getByRole('region', { name: '결과 전용 화면' }).hover(); await page.getByRole('button', { name: '소리 켜기' }).click()
  await expect(page.getByTestId('audio-plug-meter')).toHaveAttribute('data-audio-state', 'sounding')
  expect(await dev(page)).toMatchObject({ same: true, gen: 1, state: 'running' })
  await expect.poll(async () => (await lvl(page)) ?? 0, { timeout: 15_000, message: '앱 그래프 소리가 Pd [adc~]에 닿아야 함' }).toBeGreaterThan(40) // env~ dB(조용 = 0)
  await page.screenshot({ path: test.info().outputPath('p15-on.png') })

  // 그래프 소리 끄기 → 음악 장치는 계속 돎(쉬지 않음) · Pd가 받는 앱 소리는 내려감
  await page.getByRole('button', { name: '소리 끄기' }).click()
  await page.waitForTimeout(600) // FmVoice.stop이 150 ms 뒤 쉬게 할지 정함 — 그 뒤를 봄(없음은 조건으로 볼 수 없음)
  const a = await dev(page); await page.waitForTimeout(500); const b = await dev(page)
  expect(a.state).toBe('running'); expect(b.t).toBeGreaterThan(a.t + 0.2) // 장치 시계가 흐름
  await expect.poll(async () => (await dev(page)).frame, { timeout: 10_000 }).toBeGreaterThan(a.frame) // 음악 처리기 보고가 계속 옴
  await expect.poll(async () => (await lvl(page)) ?? 99, { timeout: 15_000 }).toBeLessThan(10)
  expect((await dev(page)).gen).toBe(1)
})

test('@realtime RUE P1.5 검토 N1·N2: 그래프 소리를 끄는 중 장치를 잃어도 처리 안 된 오류 없음 · 음악이 장치를 다시 켜면 음악은 새 장치에서 돌고 그래프 소리는 꺼진 채(다시 켜야 함)', async ({ page }) => {
  test.setTimeout(90_000)
  await page.addInitScript(() => { const w = globalThis as unknown as { __rej: string[]; addEventListener(t: string, f: (e: { reason?: unknown }) => void): void }; w.__rej = []; w.addEventListener('unhandledrejection', (e) => w.__rej.push(String(e.reason))) })
  const errs: string[] = []; page.on('pageerror', (e) => errs.push(e.message))
  await page.goto('/?start=sim')
  await page.getByRole('button', { name: '음악', exact: true }).click()
  await page.getByLabel('새 트랙 종류').selectOption({ label: 'FM 베이스' }); await page.getByRole('button', { name: '트랙 추가' }).click()
  await page.getByRole('button', { name: '재생' }).first().click()
  await expect.poll(async () => (await dev(page)).same, { timeout: 15_000 }).toBe(true)
  await page.getByRole('button', { name: '결과', exact: true }).click()
  await page.getByRole('region', { name: '결과 전용 화면' }).hover(); await page.getByRole('button', { name: '소리 켜기' }).click()
  await expect(page.getByTestId('audio-plug-meter')).toHaveAttribute('data-audio-state', 'sounding')
  // 끄기(FmVoice.stop — 150 ms 뒤 쉬게 할지 봄) 바로 뒤 음악이 장치를 다시 켬(공용 장치 닫기 → lostContext가 ctx를 비움)
  // N1: 끄기 단추와 장치 잃음(공용 장치 닫기 — 아무도 다시 켜지 않음)을 같은 화면 틱에서: stop이 150 ms를 기다리는 동안 'closed'(약 30 ms)가 와 lostContext가 ctx를 비움
  //     (음악 restartDevice는 135 ms 안에 새 장치에서 다시 재생해 hold가 걸려 그 줄에 닿지 않으므로 '잃음'으로 재현)
  await page.evaluate(() => { const g = globalThis as unknown as { __cwMusic: { audio: { close(): Promise<void> } }; document: { querySelectorAll(s: string): ArrayLike<{ textContent: string | null; click(): void }> } }; const b = Array.from(g.document.querySelectorAll('button')).find((x) => x.textContent === '소리 끄기')!; b.click(); setTimeout(() => void g.__cwMusic.audio.close(), 5) })
  await page.waitForTimeout(800) // 150 ms 대기 뒤를 지남(오류가 '없음'은 조건으로 볼 수 없음)
  expect([...errs, ...await page.evaluate(() => (globalThis as unknown as { __rej: string[] }).__rej)]).toEqual([]) // 고치기 전: "Cannot use 'in' operator to search for 'suspend' in null"
  await expect(page.getByRole('button', { name: '소리 켜기' })).toBeVisible()
  // N2: 음악 재생 → 그래프 소리 켬(세대 2) → 음악이 장치를 다시 켬(세대 3) — 음악은 새 장치에서 다시 재생, 그래프 소리는 꺼진 채(다시 켜야 함 — 계획 §13-3 문구)
  await page.getByRole('button', { name: '음악', exact: true }).click(); await page.getByRole('button', { name: '재생' }).first().click()
  await expect.poll(async () => (await dev(page)).same, { timeout: 15_000 }).toBe(true)
  await page.getByRole('button', { name: '결과', exact: true }).click(); await page.getByRole('region', { name: '결과 전용 화면' }).hover(); await page.getByRole('button', { name: '소리 켜기' }).click()
  await expect(page.getByTestId('audio-plug-meter')).toHaveAttribute('data-audio-state', 'sounding')
  expect(await dev(page)).toMatchObject({ same: true, gen: 2 })
  await page.evaluate(() => (globalThis as unknown as { __cwMusic: { transport: { restartDevice(): Promise<void> } } }).__cwMusic.transport.restartDevice())
  await expect.poll(async () => { const d = await dev(page); return d.same && d.gen === 3 }, { timeout: 15_000 }).toBe(true)
  await expect(page.getByRole('button', { name: '소리 켜기' })).toBeVisible()
  await page.getByRole('button', { name: '소리 켜기' }).click()
  await expect(page.getByTestId('audio-plug-meter')).toHaveAttribute('data-audio-state', 'sounding')
  expect(await dev(page)).toMatchObject({ same: true, gen: 3, state: 'running' })
  expect([...errs, ...await page.evaluate(() => (globalThis as unknown as { __rej: string[] }).__rej)]).toEqual([])
})
