/** #118 3단계 e2e 공용(push-field-stage·push-field-stage-gpu): 노드 추가·연결·값 고치기 · 결과 화면 data-push 읽기 */
import { expect, type Page } from '@playwright/test'

export const LABEL = '입자 밀어내기 장(WebGPU)'
export type Push = { id: string; backend: string; drawn: string; value: number; ran: number; gen: number; tick: number }
export const canvas = (page: Page) => page.getByTestId('clean-result-canvas')
export async function pushNow(page: Page): Promise<Push | null> {
  const v = await canvas(page).getAttribute('data-push'); if (!v) return null
  const [id, backend, drawn, value, ran, gen, tick] = v.split(',')[0]!.split(':')
  return { id: id!, backend: backend!, drawn: drawn!, value: Number(value), ran: Number(ran), gen: Number(gen), tick: Number(tick) }
}
/** 결과 그림의 따뜻한 색(입자) 픽셀 수 — 바탕(#08090c)·흰 선은 안 셈 */
export const warmPixels = (page: Page) => page.evaluate(`(() => { const c = document.querySelector('[data-testid=clean-result-canvas]'), d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let n = 0; for (let i = 0; i < d.length; i += 4) if (d[i] > 200 && d[i] - d[i + 2] > 80) n++; return n })()`) as Promise<number>
export const structure = (page: Page) => page.getByRole('button', { name: '구조', exact: true }).click()
export const result = (page: Page) => page.getByRole('button', { name: '결과', exact: true }).click()
export const param = (page: Page, label: string) => page.getByLabel('Inspector').getByLabel(`${label} 값`, { exact: true })
/** 첫 값 말고는 '상세 매개변수'에 접혀 있음(기존 Inspector) — 펼친 뒤 숫자 칸에 */
export async function openDetails(page: Page) { const d = page.getByLabel('Inspector').locator('details').filter({ hasText: '상세 매개변수' }); if (!(await d.getAttribute('open').catch(() => null) !== null)) await d.locator('summary').click() }
export async function setParam(page: Page, label: string, v: number) { if (label !== 'Strength') await openDetails(page); const f = param(page, label); await f.fill(String(v)); await f.press('Enter') }

export async function build(page: Page) {
  await page.goto('/?start=example')
  await structure(page)
  await page.getByLabel('추가할 노드 종류').selectOption('push-field')
  await page.getByRole('button', { name: '노드 추가', exact: true }).click()
  await page.getByText('연결 편집 · 키보드 대안').click()
  await page.getByLabel('출력 포트').selectOption({ label: `${LABEL} · Image` })
  await page.getByLabel('입력 포트').selectOption({ label: 'Result · Image' })
  await page.getByLabel('기존 연결 교체').check() // 그림 입력은 하나 — 예제의 입자 연결을 교체(기존 규칙)
  await page.getByRole('button', { name: '연결', exact: true }).click()
  await page.getByRole('complementary', { name: '작품 구성' }).getByRole('button', { name: LABEL, exact: true }).click()
  await expect(param(page, 'Strength')).toHaveValue('2')
}

export const api = <T,>(page: Page, f: string, ...a: unknown[]) => page.evaluate(([f, a]) => (globalThis as unknown as { __cwPushField: Record<string, (...x: unknown[]) => unknown> }).__cwPushField[f as string]!(...(a as unknown[])), [f, a] as const) as Promise<T>
/** 결과 화면 가장자리(도형·다른 것과 겹치지 않는 곳)에 있는 입자 하나를 눌러 고름 — 고른 것이 패널에 뜰 때까지 몇 개 시도 */
export async function clickEdgeParticle(page: Page, id: string, panel = page.getByRole('complementary', { name: '고른 물체' })) {
  const box = (await canvas(page).boundingBox())!
  for (let i = 0; i < 400; i++) {
    const at = await api<{ x: number; y: number } | null>(page, 'screenOf', id, i)
    if (!at) continue
    const fx = (at.x - box.x) / box.width, fy = (at.y - box.y) / box.height
    if (!(fy > 0.08 && fy < 0.3 && (fx < 0.22 || fx > 0.85))) continue
    await page.mouse.click(at.x, at.y)
    if (await panel.getByTestId('push-pick').isVisible({ timeout: 4000 }).catch(() => false)) return i
  }
  throw new Error('가장자리 입자를 못 고름')
}

