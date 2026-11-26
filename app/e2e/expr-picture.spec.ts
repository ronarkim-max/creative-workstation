/**
 * EXPR-PICTURE-01 (사용자 21번 (가) 확정 2026-11-13 20:13). 등급: e2e(진짜 Chromium · 이 기계의 소프트웨어 GL(SwiftShader) · 사용자 PC GPU 아님).
 * 길: 노드 추가 → 결과의 그림 입력에 (교체) 연결 → u·v를 쓰는 식 입력 → 결과 캔버스의 **실제 픽셀 색**이 식대로 → 저장 후 다시 열어도 같은 픽셀 →
 * prev 같은 못 그리는 식은 Inspector와 결과 화면에 이유 → WebGL2가 없으면 CPU로 같은 색(그렇다고 표시).
 * 작은 사례만 본다(수십 점). 큰 비교는 tools/expr-glsl-gpu-check.ts가 따로.
 */
import { expect, type Page } from '@playwright/test'
import { test } from './fixtures.ts'
import { recordedAtLeast } from './wait.ts'
import { savedProjectBytes } from './save.ts'
import { pictureColor } from '../src/loop/expr-picture.ts'
import { pictureParsed, runPixel } from '../src/model/expr.ts'

const LAW = '0.5 + 0.5 * sin(6 * u) * cos(4 * v)'
const GRID: [number, number][] = []
for (let j = 0; j < 5; j++) for (let i = 0; i < 7; i++) GRID.push([(i + 0.5) / 7, (j + 0.5) / 5])

/** 캔버스 안의 점들(0~1 비율)의 실제 색 + 캔버스 픽셀 크기 */
async function sample(page: Page, points: readonly [number, number][]): Promise<{ w: number; h: number; colors: number[][] }> {
  // (이 폴더의 시험은 DOM 형식 없이 문자열로 쪽 안에서 실행한다)
  const script = `(c) => { const ctx = c.getContext('2d'), pts = ${JSON.stringify(points)}; return { w: c.width, h: c.height, colors: pts.map(([fx, fy]) => Array.from(ctx.getImageData(Math.min(c.width - 1, Math.floor(fx * c.width)), Math.min(c.height - 1, Math.floor(fy * c.height)), 1, 1).data.slice(0, 3))) } }`
  return page.evaluate(`(${script})(document.querySelector('[data-testid=clean-result-canvas]'))`) as Promise<{ w: number; h: number; colors: number[][] }>
}
/** 식대로 기대하는 색(해석기 기준) — 표본 점은 캔버스 픽셀 가운데의 (u, v) */
function expected(law: string, w: number, h: number, points: readonly [number, number][]) {
  const p = pictureParsed(law); if (!p.ok) throw new Error(p.error)
  return points.map(([fx, fy]) => { const i = Math.min(w - 1, Math.floor(fx * w)), j = Math.min(h - 1, Math.floor(fy * h)); return Array.from(new Uint8ClampedArray(pictureColor(runPixel(p, 0, 0, 0, (i + 0.5) / w, (j + 0.5) / h)))) })
}
const near = (a: number[][], b: number[][], tol: number) => a.every((c, k) => c.every((v, ch) => Math.abs(v - b[k]![ch]!) <= tol))

async function buildPicture(page: Page) {
  await page.goto('/?start=example')
  await page.getByRole('button', { name: '구조', exact: true }).click()
  await page.getByLabel('추가할 노드 종류').selectOption('expr-picture')
  await page.getByRole('button', { name: '노드 추가', exact: true }).click()
  // 결과의 그림 입력에 연결(그림 입력은 하나만 받아 입자 연결이 교체됨 — 기존 규칙)
  await page.getByText('연결 편집 · 키보드 대안').click()
  await page.getByLabel('출력 포트').selectOption({ label: '식 그림(픽셀마다 계산) · Image' })
  await page.getByLabel('입력 포트').selectOption({ label: 'Result · Image' })
  await page.getByLabel('기존 연결 교체').check() // 그림 입력은 하나만 받는다 — 입자 연결을 교체(기존 규칙)
  await page.getByRole('button', { name: '연결', exact: true }).click()
  // 실제 입자 점이 샘플을 덮지 않게 MOCK 입자 노드를 지운다(작품에서 지우는 것 — 시험 속임 아님: 식 그림만 보려는 작품)
  await page.getByRole('complementary', { name: '작품 구성' }).getByRole('button', { name: 'Particle Motion', exact: true }).click()
  await page.getByRole('button', { name: '선택 노드 삭제', exact: true }).click()
  await page.getByRole('complementary', { name: '작품 구성' }).getByRole('button', { name: '식 그림(픽셀마다 계산)', exact: true }).click()
}
async function setLaw(page: Page, law: string) {
  const box = page.getByLabel('Inspector').getByRole('textbox', { name: '식' })
  await box.fill(law)
  const apply = page.getByLabel('Inspector').getByRole('button', { name: '식 적용' })
  if (await apply.isEnabled()) await apply.click()
}
async function showResult(page: Page) {
  await page.getByRole('button', { name: '결과', exact: true }).click()
  await recordedAtLeast(page, 0.5)
}

test('EXPR-PICTURE-01: 노드 추가 → 결과에 연결 → u·v 식이 실제 픽셀 색으로 → 방향(왼쪽 위 원점) → 저장·다시 열기 같은 픽셀 @core', async ({ page }) => {
  test.setTimeout(120_000)
  const errors: string[] = []; page.on('pageerror', (e) => errors.push(e.message))
  await buildPicture(page)
  await setLaw(page, LAW)
  await showResult(page)
  const canvas = page.getByTestId('clean-result-canvas')
  await expect(canvas).toHaveAttribute('data-picture', /:(gpu|cpu):/, { timeout: 15_000 })
  const backend = (await canvas.getAttribute('data-picture'))!.match(/:(gpu|cpu):/)![1]
  test.info().annotations.push({ type: 'backend', description: `식 그림 그린 길: ${backend}` })
  await expect(page.getByText(/식 그림 1장\(픽셀마다 계산 · (GPU WebGL2|CPU 낮은 해상도)\)/)).toBeAttached() // 설명 줄(결과 화면 크기에 따라 접힘)
  // 1) 식대로의 실제 색(u·v 둘 다 쓰는 식 · 5×7 점)
  const a = await sample(page, GRID)
  expect(near(a.colors, expected(LAW, a.w, a.h, GRID), 3), `GPU/CPU 색이 식과 달라요(${backend})`).toBe(true)
  // 2) 방향: u - v → 오른쪽 위는 파랑(+1), 왼쪽 아래는 주황(−1), 왼쪽 위(0,0)는 바탕 — 원점은 왼쪽 위, v는 아래로
  await page.getByRole('button', { name: '구조', exact: true }).click(); await setLaw(page, 'u - v'); await showResult(page)
  const corners: [number, number][] = [[0.02, 0.02], [0.98, 0.02], [0.02, 0.98], [0.98, 0.98]]
  const c = await sample(page, corners)
  const [tl, tr, bl, br] = c.colors as [number[], number[], number[], number[]]
  expect(tr[2]! > tr[0]! + 60, `오른쪽 위는 파랑 쪽이어야 해요: ${tr}`).toBe(true)
  expect(bl[0]! > bl[2]! + 60, `왼쪽 아래는 주황 쪽이어야 해요: ${bl}`).toBe(true)
  expect(Math.abs(tl[0]! - 8) < 40 && Math.abs(br[0]! - 8) < 40, `왼쪽 위·오른쪽 아래(u−v≈0)는 바탕 가까이: ${tl} ${br}`).toBe(true)
  // 3) 저장 → 다시 열기 → 같은 픽셀
  await page.getByRole('button', { name: '구조', exact: true }).click(); await setLaw(page, LAW); await showResult(page)
  const before = await sample(page, GRID)
  await page.getByRole('button', { name: '구조', exact: true }).click()
  const bytes = await savedProjectBytes(page)
  expect(bytes.toString('utf8')).toContain(LAW) // 파일에는 식 글만(셰이더 글·결과 픽셀 없음)
  expect(bytes.toString('utf8')).not.toMatch(/#version|gl_FragCoord/)
  await page.getByLabel('작품 파일 열기').setInputFiles({ name: 'picture.json', mimeType: 'application/json', buffer: bytes })
  const dlg = page.getByRole('alertdialog', { name: '저장하지 않은 변경' }); if (await dlg.isVisible().catch(() => false)) await dlg.getByRole('button', { name: '저장하지 않고 계속' }).click()
  await showResult(page)
  await expect(canvas).toHaveAttribute('data-picture', /:(gpu|cpu):/, { timeout: 15_000 })
  const after = await sample(page, GRID)
  expect(after.w).toBe(before.w); expect(near(after.colors, before.colors, 1), '다시 열어도 같은 픽셀이어야 해요').toBe(true)
  expect(near(after.colors, expected(LAW, after.w, after.h, GRID), 3)).toBe(true)
  expect(errors).toEqual([])
})

test('EXPR-PICTURE-01: prev·delay·이름 줄처럼 그릴 수 없는 식은 Inspector와 결과 화면에 이유가 보이고 그림은 비어 있다 · 읽을 수 없는 식은 적용되지 않는다', async ({ page }) => {
  test.setTimeout(120_000)
  await buildPicture(page)
  await setLaw(page, LAW)
  // 읽을 수 없는 식: 적용 불가 + 이유
  await page.getByLabel('Inspector').getByRole('textbox', { name: '식' }).fill('sin(u +')
  await expect(page.getByTestId('code-problem')).toContainText('읽을 수 없어요')
  await expect(page.getByLabel('Inspector').getByRole('button', { name: '식 적용' })).toBeDisabled()
  // 그릴 수 없는 식: 읽기는 되지만 Inspector가 이유를 말한다
  for (const [law, why] of [['prev * 0.9 + u', /prev/], ['k = k + dt; sin(k + u)', /이름 붙인 상태/], ['delay(u, 0.1)', /delay/]] as const) {
    await page.getByLabel('Inspector').getByRole('textbox', { name: '식' }).fill(law)
    await expect(page.getByTestId('picture-problem')).toContainText(why)
    await expect(page.getByTestId('picture-problem')).toContainText('그림으로 그릴 수 없어요')
  }
  await setLaw(page, 'prev * 0.9 + u')
  await showResult(page)
  const note = page.getByTestId('stage-picture-note')
  await expect(note).toBeVisible(); await expect(note).toContainText('그릴 수 없어요'); await expect(note).toContainText('prev')
  await expect(page.getByTestId('clean-result-canvas')).toHaveAttribute('data-picture', /:x:/)
  // 그림은 조용히 지어내지 않는다: 가운데는 바탕색 그대로
  const mid = await sample(page, [[0.5, 0.5], [0.9, 0.1]])
  expect(mid.colors.every((col) => Math.abs(col[0]! - 8) < 6 && Math.abs(col[2]! - 12) < 6), `못 그리는 식인데 그림이 있어요: ${JSON.stringify(mid.colors)}`).toBe(true)
  // 고치면 곧 그려진다(실행 취소로도 됨)
  await page.getByRole('button', { name: '구조', exact: true }).click(); await setLaw(page, 'u'); await showResult(page)
  await expect(note).toBeHidden()
  await expect(page.getByTestId('clean-result-canvas')).toHaveAttribute('data-picture', /:(gpu|cpu):/)
})

test('EXPR-PICTURE-01: WebGL2를 쓸 수 없으면 CPU(낮은 해상도)로 같은 식을 그리고 그렇다고 알린다', async ({ page }) => {
  test.setTimeout(120_000)
  await page.addInitScript(`(() => { const orig = HTMLCanvasElement.prototype.getContext; HTMLCanvasElement.prototype.getContext = function (id, o) { return id === 'webgl2' || id === 'webgl' ? null : orig.call(this, id, o) } })()`) // WebGL을 못 쓰는 기계처럼
  await buildPicture(page)
  await setLaw(page, LAW)
  await showResult(page)
  const canvas = page.getByTestId('clean-result-canvas')
  await expect(canvas).toHaveAttribute('data-picture', /:cpu:/, { timeout: 15_000 })
  await expect(page.getByText(/CPU 낮은 해상도/)).toBeAttached()
  await expect(page.getByTestId('stage-picture-note')).toContainText('WebGL2를 쓸 수 없어 CPU로 그렸어요')
  const a = await sample(page, GRID)
  expect(near(a.colors, expected(LAW, a.w, a.h, GRID), 3), 'CPU 길의 색이 식과 달라요').toBe(true)
})

test('보기 전환 멈춤(사용자 11-26 14:4x "코드로"): 결과↔구조를 20번 바꿔도 식 그림의 WebGL 문맥·셰이더를 새로 만들지 않고(loseContext 0) · 그림은 그대로 식대로', async ({ page }) => {
  test.setTimeout(180_000)
  // 이 쪽에서 만든 webgl2 문맥·셰이더 컴파일·loseContext 횟수를 셈(쪽 안 원래 함수를 감쌈 — 동작은 그대로)
  await page.addInitScript(() => {
    const g = globalThis as unknown as { __gl: { ctx: number; compile: number; lose: number } }; g.__gl = { ctx: 0, compile: 0, lose: 0 }
    const C = (globalThis as unknown as { HTMLCanvasElement: { prototype: { getContext(this: unknown, id: string, o?: unknown): unknown } } }).HTMLCanvasElement.prototype, orig = C.getContext
    C.getContext = function (this: unknown, id: string, o?: unknown) {
      const fresh = !(this as { __had?: boolean }).__had, ctx = orig.call(this, id, o) as Record<string, unknown> | null
      if (id === 'webgl2' && ctx && fresh) { (this as { __had?: boolean }).__had = true; g.__gl.ctx++
        const cs = ctx.compileShader as (s: unknown) => void; ctx.compileShader = (s: unknown) => { g.__gl.compile++; cs.call(ctx, s) }
        const ge = ctx.getExtension as (n: string) => unknown
        ctx.getExtension = (n: string) => { const e = ge.call(ctx, n) as { loseContext?: () => void } | null; if (n === 'WEBGL_lose_context' && e) { const l = e.loseContext!.bind(e); return { ...e, loseContext: () => { g.__gl.lose++; l() } } } return e } }
      return ctx
    }
  })
  await buildPicture(page)
  await setLaw(page, LAW)
  await showResult(page)
  const canvas = page.getByTestId('clean-result-canvas')
  await expect(canvas).toHaveAttribute('data-picture', /:(gpu|cpu):/, { timeout: 15_000 })
  test.skip(!(await canvas.getAttribute('data-picture'))!.includes(':gpu:'), '이 기계는 식 그림을 CPU로 그림(WebGL2 없음)')
  const gl0 = await page.evaluate(() => (globalThis as unknown as { __gl: Record<string, number> }).__gl)
  for (let i = 0; i < 20; i++) {
    await page.getByRole('button', { name: '구조', exact: true }).click()
    await page.getByRole('button', { name: '결과', exact: true }).click()
    await expect(canvas).toHaveAttribute('data-picture', /:gpu:/, { timeout: 15_000 })
  }
  const gl1 = await page.evaluate(() => (globalThis as unknown as { __gl: Record<string, number> }).__gl)
  console.log(`[VIEW-SWITCH] 20번 전환: webgl2 문맥 +${gl1.ctx! - gl0.ctx!} · 셰이더 컴파일 +${gl1.compile! - gl0.compile!} · loseContext +${gl1.lose! - gl0.lose!}`)
  expect(gl1.lose! - gl0.lose!, '보기를 바꿀 때 문맥을 버리지 않음(이 호출이 화면을 막았음)').toBe(0)
  expect(gl1.ctx! - gl0.ctx!, '식 그림 문맥이 전환마다 늘지 않음(새는 것 없음)').toBeLessThanOrEqual(1)
  // 묶음에 문맥이 둘일 때 앞 식(시험 앞부분)을 쓴 문맥을 받으면 지금 식을 한 번(셰이더 2개) 만들 수 있음 — 전환마다 늘지 않음이 뜻(예전 코드: 20번에 +80)
  expect(gl1.compile! - gl0.compile!, '같은 식 셰이더를 전환마다 다시 컴파일하지 않음').toBeLessThanOrEqual(2)
  const a = await sample(page, GRID)
  expect(near(a.colors, expected(LAW, a.w, a.h, GRID), 3), '전환 뒤에도 식대로의 색').toBe(true)
})
