/**
 * EXPR-CLOSURE-01 (ADR-02 ①). 등급: e2e(진짜 Chromium의 **실제 소리 스레드** — AudioWorklet이 스스로 잰 계산 시간. 사용자 PC·실제 장치는 아님).
 * 큰 식(사인 30개 합)을 사람이 Inspector에 써 넣고 소리를 켠 뒤, 같은 식을 예전 해석기(?exprInterp=1)와 묶은 길로 각각 돌려 소리 스레드가 보고한 길과 부하를 읽는다.
 * 값이 같은지는 unit(expr-compile.test · expr-voice.test — 샘플마다 비트까지)이 본다. 여기는 "실제 소리 스레드에서 그 길로 돌고, 덜 든다"만.
 */
import { readFileSync } from 'node:fs'
import { expect, type Page } from '@playwright/test'
import { test } from './fixtures.ts'
import { recordedAtLeast } from './wait.ts'

const BIG = Array.from({ length: 30 }, (_, k) => `sin(2 * pi * ${110 + k * 7} * t) / ${k + 1}`).join(' + ')
const VOICE = '주기 배가 혼돈 소리(AI)'

async function loadOf(page: Page, query: string): Promise<{ mode: string; median: number; text: string | null; clock: string; all: number[] }> {
  await page.goto(`/?start=work1${query}`)
  await recordedAtLeast(page, 0.5)
  await page.getByLabel('작품 파일 열기').setInputFiles({ name: 'W3-ai-chaos-voice.v3.json', mimeType: 'application/json', buffer: readFileSync(new URL('../fixtures/benchmarks/W3-ai-chaos-voice.v3.json', import.meta.url)) })
  const dlg = page.getByRole('alertdialog', { name: '저장하지 않은 변경' }); if (await dlg.isVisible().catch(() => false)) await dlg.getByRole('button', { name: '저장하지 않고 계속' }).click()
  await page.getByRole('button', { name: '구조', exact: true }).click()
  await page.getByRole('complementary', { name: '작품 구성' }).getByRole('button', { name: VOICE, exact: true }).click()
  const code = page.getByLabel('Inspector').getByLabel('식', { exact: true })
  await code.fill(BIG)
  await page.getByLabel('Inspector').getByRole('button', { name: '식 적용' }).click()
  await page.getByRole('button', { name: '결과', exact: true }).click()
  await page.getByRole('region', { name: '결과 전용 화면' }).hover(); await page.getByRole('button', { name: '소리 켜기' }).click()
  const canvas = page.getByTestId('clean-result-canvas')
  await expect(canvas).toHaveAttribute('data-expr-engine', 'ready')
  await expect(canvas).toHaveAttribute('data-expr-load', /:(wasm|closure|interp):[\d.]+/, { timeout: 15_000 })
  const xs: number[] = []; let mode = '', clock = ''
  for (let i = 0; i < 16; i++) { // 보고는 0.25초마다 — 16번(약 4초) 읽어 중앙값
    await page.waitForTimeout(260)
    const m = /:(wasm|closure|interp):([\d.]+):(\w+)/.exec((await canvas.getAttribute('data-expr-load')) ?? '')
    if (m) { mode = m[1]!; xs.push(Number(m[2])); clock = m[3]! }
  }
  xs.sort((a, b) => a - b)
  const text = await page.getByTestId('expr-load').first().textContent().catch(() => null)
  await expect(canvas).toHaveAttribute('data-expr-voices', /:0\/\d+\/\d+/) // 깨진 샘플 0(큰 식이 제대로 돎)
  return { mode, median: xs[Math.floor(xs.length / 2)] ?? Number.NaN, text, clock, all: xs }
}

test('EXPR-CLOSURE-01 · EXPR-WASM-01: 큰 식 소리가 실제 소리 스레드에서 WebAssembly 길로 돌고(보고가 그렇게 말함), 끄면 닫힘 함수 길, 더 끄면 해석기 — 두 빠른 길 모두 해석기보다 계산 부하가 낮다 · 화면에 "계산 N%" @realtime', async ({ page }) => {
  test.setTimeout(180_000)
  const interp = await loadOf(page, '&exprInterp=1')
  const closure = await loadOf(page, '&exprWasm=0')
  const wasm = await loadOf(page, '')
  const line = `해석기 중앙 ${interp.median} [${interp.all[0]}~${interp.all.at(-1)}] → 닫힘 함수 ${closure.median} [${closure.all[0]}~${closure.all.at(-1)}] → WebAssembly ${wasm.median} [${wasm.all[0]}~${wasm.all.at(-1)}]`
  test.info().annotations.push({ type: 'expr-load-percent', description: line })
  console.log(`[expr-closure] 소리 스레드 식 계산 고리(예산의 %, 시계 ${wasm.clock}): ${line}`)
  expect(interp.mode).toBe('interp')
  expect(closure.mode).toBe('closure')
  expect(wasm.mode).toBe('wasm') // 배포본과 같은 CSP('wasm-unsafe-eval' 한 줄) 아래서 실제로 올라감 — 못 올리면 closure로 나옴
  expect(wasm.text ?? '').toMatch(/^계산 /)
  // 기계 사정에 덜 흔들리게 "해석기의 3분의 2 아래"만 요구한다(같거나 더 들면 실패). 두 빠른 길 사이의 차이는 적어만 둔다(재는 시계가 1ms 눈금이라 낮은 값은 거칠다)
  expect(interp.median).toBeGreaterThan(0)
  expect(closure.median).toBeLessThan(interp.median * 0.67)
  expect(wasm.median).toBeLessThan(interp.median * 0.67)
})
