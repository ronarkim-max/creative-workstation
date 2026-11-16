/**
 * IMAGE-LAYERS-01(사용자 결정 2026-11-16 14:5x "레이어처럼 여러 개 겹치기"). 등급: e2e(진짜 Chromium · 이 기계의 소프트웨어 GL — 사용자 PC GPU 아님).
 * 길: 식 그림 둘(줄무늬·동그라미) → 결과 그림 입력에 하나는 교체로, 하나는 그냥 꽂음(= 레이어로 더함) → 구조 선에 "레이어 2 · 더하기" →
 * 결과 캔버스의 실제 픽셀 = 두 식을 더한 색 → 결과 노드 속성에서 방식을 곱하기로 → 픽셀이 곱한 색으로 바뀜 → 실행 취소 한 번이면 더한 색으로.
 */
import { expect, type Page } from '@playwright/test'
import { test } from './fixtures.ts'
import { recordedAtLeast } from './wait.ts'
import { pictureColor } from '../src/loop/expr-picture.ts'
import { pictureParsed, runPixel } from '../src/model/expr.ts'
import { blendChannel } from '../src/model/image-layers.ts'
import type { BlendMode } from '../src/model/types.ts'

const STRIPES = '0.5 + 0.5 * sin(30 * u)'
const CIRCLE = 'max(0, 1 - 3 * sqrt((u - 0.5) * (u - 0.5) + (v - 0.5) * (v - 0.5)))'
const PTS: [number, number][] = [[0.5, 0.5], [0.45, 0.52], [0.3, 0.3], [0.62, 0.4], [0.1, 0.9]]

async function sample(page: Page, points: readonly [number, number][]) {
  const script = `(c) => { const ctx = c.getContext('2d'), pts = ${JSON.stringify(points)}; return { w: c.width, h: c.height, colors: pts.map(([fx, fy]) => Array.from(ctx.getImageData(Math.min(c.width - 1, Math.floor(fx * c.width)), Math.min(c.height - 1, Math.floor(fy * c.height)), 1, 1).data).slice(0, 3)) } }`
  return page.evaluate(`(${script})(document.querySelector('[data-testid=clean-result-canvas]'))`) as Promise<{ w: number; h: number; colors: number[][] }>
}
/** 두 레이어를 model/image-layers.ts 식대로 합친 기대 색 */
function expected(mode: BlendMode, w: number, h: number) {
  const a = pictureParsed(STRIPES), b = pictureParsed(CIRCLE); if (!a.ok || !b.ok) throw new Error('식')
  return PTS.map(([fx, fy]) => {
    const i = Math.min(w - 1, Math.floor(fx * w)), j = Math.min(h - 1, Math.floor(fy * h)), u = (i + 0.5) / w, v = (j + 0.5) / h
    const ca = pictureColor(runPixel(a, 0, 0, 0, u, v)), cb = pictureColor(runPixel(b, 0, 0, 0, u, v))
    return [0, 1, 2].map((ch) => Math.round(blendChannel(ca[ch]! / 255, cb[ch]! / 255, mode, 1) * 255))
  })
}
const near = (a: number[][], b: number[][], tol: number) => a.every((c, k) => c.every((v, ch) => Math.abs(v - b[k]![ch]!) <= tol))
const differ = (a: number[][], b: number[][], tol: number) => a.some((c, k) => c.some((v, ch) => Math.abs(v - b[k]![ch]!) > tol))

async function addPicture(page: Page, name: string, law: string) {
  await page.getByLabel('추가할 노드 종류').selectOption('expr-picture')
  await page.getByRole('button', { name: '노드 추가', exact: true }).click()
  await page.getByRole('complementary', { name: '작품 구성' }).getByRole('button', { name: '식 그림(픽셀마다 계산)', exact: true }).click()
  const nameBox = page.getByLabel('Inspector').getByLabel('노드 이름')
  await nameBox.fill(name); await nameBox.press('Tab')
  await expect(page.getByRole('complementary', { name: '작품 구성' }).getByRole('button', { name, exact: true })).toBeVisible()
  await page.getByLabel('Inspector').getByRole('textbox', { name: '식' }).fill(law)
  const apply = page.getByLabel('Inspector').getByRole('button', { name: '식 적용' }); if (await apply.isEnabled()) await apply.click()
}
async function connectToResult(page: Page, name: string, replace: boolean) {
  await page.getByLabel('출력 포트').selectOption({ label: `${name} · Image` })
  await page.getByLabel('입력 포트').selectOption({ label: 'Result · Image' })
  const box = page.getByLabel('기존 연결 교체'); if (replace) await box.check(); else await box.uncheck()
  await page.getByRole('button', { name: '연결', exact: true }).click()
}
async function showResult(page: Page) { await page.getByRole('button', { name: '결과', exact: true }).click(); await recordedAtLeast(page, 0.5) }

test('IMAGE-LAYERS-01: 줄무늬 + 동그라미 두 식 그림 → 결과에 레이어로 둘 다(더하기) → 방식 곱하기로 바꾸면 픽셀이 바뀜 → 실행 취소 @core', async ({ page }) => {
  test.setTimeout(150_000)
  const errors: string[] = []; page.on('pageerror', (e) => errors.push(e.message))
  await page.goto('/?start=example')
  await page.getByRole('button', { name: '구조', exact: true }).click()
  await addPicture(page, '줄무늬', STRIPES)
  await page.getByText('연결 편집 · 키보드 대안').click()
  await connectToResult(page, '줄무늬', true) // 입자 연결을 바꿔 끼움(기존 규칙)
  // 식 그림만 보려는 작품: MOCK 입자 노드를 지움(점이 샘플을 덮지 않게)
  await page.getByRole('complementary', { name: '작품 구성' }).getByRole('button', { name: 'Particle Motion (Mock)', exact: true }).click()
  await page.getByRole('button', { name: '선택 노드 삭제', exact: true }).click()
  await addPicture(page, '동그라미', CIRCLE)
  await connectToResult(page, '동그라미', false) // 교체 끔 → 레이어로 더함
  await expect(page.locator('.react-flow__edge-text', { hasText: '레이어 2 · 더하기 100%' })).toBeAttached()
  await expect(page.locator('.react-flow__edge-text', { hasText: '레이어 1 · 바탕' })).toBeAttached()

  await showResult(page)
  const canvas = page.getByTestId('clean-result-canvas')
  await expect(canvas).toHaveAttribute('data-picture', /^[^,]+:(gpu|cpu):[^,]+,[^,]+:(gpu|cpu):[-\d.]+:add:1$/, { timeout: 15_000 }) // 두 레이어 · 위는 더하기
  await expect(page.getByText(/식 그림 2장/)).toBeAttached()
  const added = await sample(page, PTS)
  expect(near(added.colors, expected('add', added.w, added.h), 4), `더한 색: ${JSON.stringify(added.colors)} 기대 ${JSON.stringify(expected('add', added.w, added.h))}`).toBe(true)

  // 결과 노드 속성: 레이어 목록 → 동그라미를 곱하기로
  await page.getByRole('button', { name: '구조', exact: true }).click()
  await page.getByRole('complementary', { name: '작품 구성' }).getByRole('button', { name: 'Result', exact: true }).click()
  const layers = page.getByLabel('Inspector').getByRole('region', { name: '그림 레이어' })
  await expect(layers).toContainText('그림 레이어 2장')
  await layers.getByLabel('동그라미 합치는 방식').selectOption('multiply')
  await expect(page.locator('.react-flow__edge-text', { hasText: '레이어 2 · 곱하기 100%' })).toBeAttached()
  await showResult(page)
  await expect(canvas).toHaveAttribute('data-picture', /:multiply:1$/, { timeout: 15_000 })
  const mult = await sample(page, PTS)
  expect(near(mult.colors, expected('multiply', mult.w, mult.h), 4), `곱한 색: ${JSON.stringify(mult.colors)}`).toBe(true)
  expect(differ(mult.colors, added.colors, 10), '방식을 바꾸면 픽셀이 바뀌어야 해요').toBe(true)

  // 실행 취소 한 번 → 더하기로
  await page.getByRole('button', { name: '구조', exact: true }).click()
  await page.getByRole('button', { name: '실행 취소', exact: true }).click()
  await expect(page.locator('.react-flow__edge-text', { hasText: '레이어 2 · 더하기 100%' })).toBeAttached()
  await showResult(page)
  await expect(canvas).toHaveAttribute('data-picture', /:add:1$/, { timeout: 15_000 })
  const back = await sample(page, PTS)
  expect(near(back.colors, added.colors, 2), '실행 취소하면 더한 색으로').toBe(true)
  expect(errors).toEqual([])
})
