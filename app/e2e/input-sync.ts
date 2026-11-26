/**
 * FX-15(W1, 11-26) 시험용 입력 동기화 — 판정은 바꾸지 않고 "앱이 그 입력을 받았다"까지만 기다린다.
 * 배경: Chromium은 마우스 이동을 화면 프레임에 맞춰 묶어 보내고(rAF-aligned input), 글쇠는 바로 보낸다. 또 React는 마우스 이동(연속 이벤트)으로 생긴
 * 상태 갱신을 나중 일감으로 그린다. 그래서 VM이 바쁘면 `mouse.move` 직후 누른 글쇠가 그 이동보다 먼저 앱에 닿거나, 앱이 아직 그리기 전의 상태로 처리한다
 * (SURVEY_D_H H-D4: blend-view3d R Z 회전이 1.00 대신 0.19로 확정 — 첫 걸음 자리에서 Enter).
 */
import { expect, type Locator, type Page } from '@playwright/test'

/** 마우스를 (x, y)로 옮기고, 그 자리의 pointermove가 문서에 실제로 닿을 때까지 기다린다(창 캡처 듣개 — 앱 처리기보다 먼저 같은 사건을 봄). */
export async function moveAndSeen(page: Page, x: number, y: number, opts: { steps?: number } = {}) {
  await page.evaluate(() => {
    const g = globalThis as unknown as { __cwSeenPointer?: { x: number; y: number } }
    if (g.__cwSeenPointer) return
    g.__cwSeenPointer = { x: NaN, y: NaN }
    ;(globalThis as unknown as { addEventListener(t: string, f: (e: { clientX: number; clientY: number }) => void, o: { capture: boolean }): void }).addEventListener('pointermove', (e) => { g.__cwSeenPointer = { x: e.clientX, y: e.clientY } }, { capture: true })
  })
  await page.mouse.move(x, y, opts)
  await expect.poll(() => page.evaluate(([tx, ty]) => {
    const p = (globalThis as unknown as { __cwSeenPointer: { x: number; y: number } }).__cwSeenPointer
    return Math.abs(p.x - tx!) <= 1 && Math.abs(p.y - ty!) <= 1 // 좌표는 소수로 들어가 정수로 나올 수 있음
  }, [x, y]), { message: `pointermove (${x}, ${y})가 앱에 닿음`, intervals: [20, 50, 100] }).toBe(true)
}

/** 앱이 마지막 입력을 다 그렸을 때까지: 속성 값이 두 번 잇달아 같을 때(그리기가 밀려 있으면 값이 아직 바뀌는 중). 그 값을 돌려준다. */
export async function settledAttr(loc: Locator, name: string, pattern?: RegExp): Promise<string> {
  let prev: string | null = null, value = ''
  await expect.poll(async () => {
    const now = (await loc.getAttribute(name)) ?? ''
    const ok = now === prev && (!pattern || pattern.test(now))
    prev = now; value = now
    return ok
  }, { message: `${name} 값이 멈춤${pattern ? ` (${pattern})` : ''}`, intervals: [50, 100, 100, 200] }).toBe(true)
  return value
}

