/**
 * EXPR-LOOP-01 (ADR-02 ② "기억과 반복" — 사용자 2026-11-16 "진행"). 등급: e2e(진짜 Chromium · 배포본과 같은 CSP · 이 기계의 소프트웨어 GL — 사용자 PC GPU·소리 장치 아님).
 * 1) 보안: 이 쪽(배포본과 같은 CSP)에서 eval·new Function은 여전히 막히고, WebAssembly는 올라간다('wasm-unsafe-eval' 한 줄의 뜻 그대로).
 * 2) 소리: 반복(sum)으로 쓴 가산 합성 식이 **실제 소리 스레드에서 WebAssembly 길로** 돌고 깨진 샘플 0.
 * 3) 그림: 반복으로 쓴 그림 식이 셰이더(앱이 만든 상수 횟수 for)로 그려지고, 픽셀 색 = 해석기 기준.
 * 값이 비트까지 같은지는 unit(expr-loop.test)이 본다.
 */
import { readFileSync } from 'node:fs'
import { expect, type Page } from '@playwright/test'
import { test } from './fixtures.ts'
import { recordedAtLeast } from './wait.ts'
import { pictureColor } from '../src/loop/expr-picture.ts'
import { pictureParsed, runPixel } from '../src/model/expr.ts'

const VOICE = '주기 배가 혼돈 소리(AI)'
const ADDITIVE = 'sum(k, 24, sin(2 * pi * 110 * (k + 1) * t) / (k + 1)) * 0.3'
const LAW = 'sum(k, 5, sin((k + 1) * 3 * u + k * 2 * v) / (k + 1)) * 0.5'

test('EXPR-LOOP-01 보안: 배포본과 같은 CSP에서 eval·new Function은 막힘 · WebAssembly는 올라감', async ({ page }) => {
  await page.goto('/?start=work1')
  await recordedAtLeast(page, 0.2)
  // CDP가 부른 호출 안에서는 eval 검사가 풀린다 — 화면 자신의 타이머 안에서 잰다(adr02-bench/csp-probe.mjs와 같은 방법)
  const r = await page.evaluate(`new Promise((done) => setTimeout(() => {
    const out = {}
    try { (0, eval)('1 + 1'); out.eval = 'ran' } catch (e) { out.eval = e && e.name }
    try { new Function('return 1')(); out.fn = 'ran' } catch (e) { out.fn = e && e.name }
    try { new WebAssembly.Module(new Uint8Array([0, 0x61, 0x73, 0x6d, 1, 0, 0, 0])); out.wasm = 'ok' } catch (e) { out.wasm = e && e.name }
    done(out)
  }, 0))`) as { eval: string; fn: string; wasm: string }
  expect(r.eval).toBe('EvalError')
  expect(r.fn).toBe('EvalError')
  expect(r.wasm).toBe('ok')
})

test('EXPR-LOOP-01 소리: 반복으로 쓴 가산 합성 식이 실제 소리 스레드에서 WebAssembly 길로 · 깨진 샘플 0 @realtime', async ({ page }) => {
  test.setTimeout(120_000)
  await page.goto('/?start=work1')
  await recordedAtLeast(page, 0.5)
  await page.getByLabel('작품 파일 열기').setInputFiles({ name: 'W3-ai-chaos-voice.v3.json', mimeType: 'application/json', buffer: readFileSync(new URL('../fixtures/benchmarks/W3-ai-chaos-voice.v3.json', import.meta.url)) })
  const dlg = page.getByRole('alertdialog', { name: '저장하지 않은 변경' }); if (await dlg.isVisible().catch(() => false)) await dlg.getByRole('button', { name: '저장하지 않고 계속' }).click()
  await page.getByRole('button', { name: '구조', exact: true }).click()
  await page.getByRole('complementary', { name: '작품 구성' }).getByRole('button', { name: VOICE, exact: true }).click()
  await page.getByLabel('Inspector').getByLabel('식', { exact: true }).fill(ADDITIVE)
  await expect(page.getByLabel('Inspector').getByText(/모르는 이름|정수 숫자|반복이 너무/)).toHaveCount(0) // 식이 받아들여짐
  await page.getByLabel('Inspector').getByRole('button', { name: '식 적용' }).click()
  await page.getByRole('button', { name: '결과', exact: true }).click()
  await page.getByRole('region', { name: '결과 전용 화면' }).hover(); await page.getByRole('button', { name: '소리 켜기' }).click()
  const canvas = page.getByTestId('clean-result-canvas')
  await expect(canvas).toHaveAttribute('data-expr-engine', 'ready')
  await expect(canvas).toHaveAttribute('data-expr-load', /:wasm:[\d.]+/, { timeout: 15_000 }) // 반복이 든 식도 우리가 짠 바이트로 올라감
  await page.waitForTimeout(1200)
  await expect(canvas).toHaveAttribute('data-expr-voices', /:0\/\d+\/\d+/) // 깨진 샘플 0
  const m = /:wasm:([\d.]+)/.exec((await canvas.getAttribute('data-expr-load')) ?? '')
  test.info().annotations.push({ type: 'expr-loop-load-percent', description: `sum 24번 가산 합성 — 소리 스레드 식 계산 ${m?.[1]}%(예산 대비)` })
})

async function sample(page: Page, points: readonly [number, number][]): Promise<{ w: number; h: number; colors: number[][] }> {
  const script = `(c) => { const ctx = c.getContext('2d'), pts = ${JSON.stringify(points)}; return { w: c.width, h: c.height, colors: pts.map(([fx, fy]) => Array.from(ctx.getImageData(Math.min(c.width - 1, Math.floor(fx * c.width)), Math.min(c.height - 1, Math.floor(fy * c.height)), 1, 1).data).slice(0, 3)) } }`
  return page.evaluate(`(${script})(document.querySelector('[data-testid=clean-result-canvas]'))`) as Promise<{ w: number; h: number; colors: number[][] }>
}

test('EXPR-LOOP-01 그림: 반복으로 쓴 그림 식이 앱이 만든 셰이더로 그려지고 픽셀 색 = 해석기 기준', async ({ page }) => {
  test.setTimeout(120_000)
  const errors: string[] = []; page.on('pageerror', (e) => errors.push(e.message))
  await page.goto('/?start=example')
  await page.getByRole('button', { name: '구조', exact: true }).click()
  await page.getByLabel('추가할 노드 종류').selectOption('expr-picture')
  await page.getByRole('button', { name: '노드 추가', exact: true }).click()
  await page.getByText('연결 편집 · 키보드 대안').click()
  await page.getByLabel('출력 포트').selectOption({ label: '식 그림(픽셀마다 계산) · Image' })
  await page.getByLabel('입력 포트').selectOption({ label: 'Result · Image' })
  await page.getByLabel('기존 연결 교체').check()
  await page.getByRole('button', { name: '연결', exact: true }).click()
  await page.getByRole('complementary', { name: '작품 구성' }).getByRole('button', { name: 'Particle Motion (Mock)', exact: true }).click()
  await page.getByRole('button', { name: '선택 노드 삭제', exact: true }).click()
  await page.getByRole('complementary', { name: '작품 구성' }).getByRole('button', { name: '식 그림(픽셀마다 계산)', exact: true }).click()
  await page.getByLabel('Inspector').getByRole('textbox', { name: '식' }).fill(LAW)
  const apply = page.getByLabel('Inspector').getByRole('button', { name: '식 적용' }); if (await apply.isEnabled()) await apply.click()
  await page.getByRole('button', { name: '결과', exact: true }).click()
  await recordedAtLeast(page, 0.5)
  const canvas = page.getByTestId('clean-result-canvas')
  await expect(canvas).toHaveAttribute('data-picture', /:(gpu|cpu):/, { timeout: 15_000 })
  const backend = (await canvas.getAttribute('data-picture'))!.match(/:(gpu|cpu):/)![1]
  test.info().annotations.push({ type: 'backend', description: `반복 그림 식 그린 길: ${backend}` })
  const grid: [number, number][] = []; for (let j = 0; j < 4; j++) for (let i = 0; i < 6; i++) grid.push([(i + 0.5) / 6, (j + 0.5) / 4])
  const a = await sample(page, grid)
  const p = pictureParsed(LAW); if (!p.ok) throw new Error(p.error)
  const want = grid.map(([fx, fy]) => { const i = Math.min(a.w - 1, Math.floor(fx * a.w)), j = Math.min(a.h - 1, Math.floor(fy * a.h)); return Array.from(new Uint8ClampedArray(pictureColor(runPixel(p, 0, 0, 0, (i + 0.5) / a.w, (j + 0.5) / a.h)))) })
  const worst = Math.max(...a.colors.flatMap((c, k) => c.map((v, ch) => Math.abs(v - want[k]![ch]!))))
  expect(worst, `반복 그림 색이 식과 달라요(${backend})`).toBeLessThanOrEqual(3) // GPU 32비트 — expr-picture.spec과 같은 허용
  expect(errors).toEqual([])
})
