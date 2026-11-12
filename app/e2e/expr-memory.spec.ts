/**
 * EXPR-MEMORY-01 (ADR-02 ②의 첫 조각). 등급: e2e(진짜 Chromium의 실제 소리 스레드 · 장치 없음 · 사용자 PC 아님).
 * 사람이 Inspector에 **튕기는 현**(delay 두 자리의 되먹임 — 전에는 식으로 쓸 수 없던 알고리즘)을 써 넣으면 실제 소리 스레드가 그 높이(약 110Hz)로 울리고,
 * 지연 길이를 반으로 줄이면 실제로 나가는 소리가 한 옥타브쯤 올라가며, 실행 취소로 돌아온다. 값이 메인 쪽 계산과 같은지는 unit(expr-voice.test)이 샘플마다 본다.
 */
import { readFileSync } from 'node:fs'
import { expect } from '@playwright/test'
import { test } from './fixtures.ts'
import { recordedAtLeast } from './wait.ts'

// 식이 들어온 순간 한 번 튕김(k = 이 식이 돈 시간, 4ms짜리 사인 한 주기 — 평균 0) 뒤 지연 고리가 스스로 울림. 고리 세기 0.9999/주기 → 30초 뒤에도 남음.
// 미리 계산(renderExprVoice, 44.1k·48k): 지연 1/110초 → 0 지나기 109.4~109.7Hz · 1/220초 → 218.3~218.6Hz(되먹임 한 칸 + 평균 반 칸만큼 낮음)
const STRING = (hz: number) => `k = k + dt; s = (k < 0.004 ? 0.5 * sin(k * 1571) : 0) + 0.49995 * (delay(s, 1 / ${hz}) + delay(s, 1 / ${hz} + dt)); s`

test('EXPR-MEMORY-01: 식에 쓴 튕기는 현(delay 되먹임)이 실제 소리 스레드에서 그 높이로 울리고, 지연을 반으로 줄이면 높이가 오르고, 실행 취소로 돌아온다 @realtime', async ({ page }) => {
  test.setTimeout(120_000)
  await page.goto('/?start=work1')
  await recordedAtLeast(page, 0.5)
  await page.getByLabel('작품 파일 열기').setInputFiles({ name: 'W3-ai-chaos-voice.v3.json', mimeType: 'application/json', buffer: readFileSync(new URL('../fixtures/benchmarks/W3-ai-chaos-voice.v3.json', import.meta.url)) })
  const dlg = page.getByRole('alertdialog', { name: '저장하지 않은 변경' }); if (await dlg.isVisible().catch(() => false)) await dlg.getByRole('button', { name: '저장하지 않고 계속' }).click()
  const write = async (src: string) => {
    await page.getByRole('button', { name: '구조', exact: true }).click()
    await page.getByRole('complementary', { name: '작품 구성' }).getByRole('button', { name: '주기 배가 혼돈 소리(AI)', exact: true }).click()
    await page.getByLabel('Inspector').getByLabel('식', { exact: true }).fill(src)
    await page.getByLabel('Inspector').getByRole('button', { name: '식 적용' }).click()
    await page.getByRole('button', { name: '결과', exact: true }).click()
  }
  await write(STRING(110))
  await page.getByRole('region', { name: '결과 전용 화면' }).hover(); await page.getByRole('button', { name: '소리 켜기' }).click()
  const canvas = page.getByTestId('clean-result-canvas'), meter = page.getByTestId('audio-plug-meter')
  await expect(canvas).toHaveAttribute('data-expr-engine', 'ready')
  await page.getByRole('group', { name: '지금 나는 소리' }).locator('span', { hasText: '주기 배가 혼돈 소리(AI)' }).getByRole('button', { name: '이것만' }).click()
  await expect(canvas).toHaveAttribute('data-expr-load', /:wasm:/, { timeout: 15_000 }) // delay 되먹임도 WebAssembly 길로(지연 한 걸음은 처리기의 같은 함수를 부름)
  await expect.poll(async () => Number(await meter.getAttribute('data-audio-level')), { timeout: 15_000 }).toBeGreaterThan(0.003)
  // 높이 한 번 재기 = 0 지나기 빈도 15표본의 중앙값(PD-07과 같은 방식 · 끝까지 잰 횟수로 기다림)
  const pitch = async () => { const xs: number[] = []; for (let i = 0; i < 15; i++) { await page.waitForTimeout(80); xs.push(Number(await meter.getAttribute('data-audio-zc'))) } xs.sort((a, b) => a - b); return xs[7]! }
  const pitchUntil = async (ok: (hz: number) => boolean) => { let hz = Number.NaN; for (let k = 0; k < 4; k++) { hz = await pitch(); if (ok(hz)) break } return hz }
  const low = await pitchUntil((hz) => hz > 100 && hz < 120)
  expect(low).toBeGreaterThan(100); expect(low).toBeLessThan(120) // 지연 1/110초 → 약 109.5Hz
  await expect(canvas).toHaveAttribute('data-expr-voices', /:0\/\d+\/\d+/) // 깨진 샘플 0
  await write(STRING(220))
  const high = await pitchUntil((hz) => hz > low * 1.6)
  expect(high).toBeGreaterThan(200); expect(high).toBeLessThan(240) // 지연 1/220초 → 약 218.5Hz
  test.info().annotations.push({ type: 'zero-cross-Hz', description: `지연 1/110초 ${low} → 1/220초 ${high}` })
  console.log(`[expr-memory] 실제 소리 0 지나기: 지연 1/110초 ${low}Hz → 1/220초 ${high}Hz`)
  await page.keyboard.press('Control+z')
  expect(await pitchUntil((hz) => hz < high * 0.7)).toBeLessThan(high * 0.7)
})
