/**
 * FX-15(W1, 11-26) 시험용 입력 동기화 — 판정은 바꾸지 않고 "앱이 그 입력을 받고, 그 입력이 든 상태를 그렸다"까지만 기다린다.
 * 배경: Chromium은 마우스 이동을 화면 프레임에 맞춰 묶어 보내고(rAF-aligned input), 글쇠는 바로 보낸다. 또 React는 마우스 이동(연속 이벤트)으로 생긴
 * 상태 갱신을 나중 일감으로 그린다. 그래서 VM이 바쁘면 `mouse.move` 직후 누른 글쇠가 그 이동보다 먼저 앱에 닿거나, 앱이 아직 그리기 전의 상태로 처리한다
 * (SURVEY_D_H H-D4: blend-view3d R Z 회전이 1.00 대신 0.19로 확정 — 첫 걸음 자리에서 Enter).
 * 2차(Codex FAIL — '값이 두 번 같음'은 마지막 입력을 그렸다는 증거가 아니고, 옛 좌표 기록으로 통과할 수 있음):
 *  - pointermove마다 세대 번호(gen)를 올리고, 부를 때마다 기록을 지운다(같은 자리로 다시 옮겨도 옛 기록으로 통과하지 않음).
 *  - 속성이 바뀐 때(MutationObserver)의 세대를 적어, **마지막 이동의 세대 뒤에 바뀐 그림**이 있을 때만 '그렸다'고 본다.
 *    React는 그리기 전에 쌓인 갱신을 모두 처리하므로, 마지막 이동 처리기 뒤의 커밋에는 그 이동의 상태가 들어 있다.
 */
import { expect, type Locator, type Page } from '@playwright/test'

type G = { __cwPtr?: { gen: number; x: number; y: number }; addEventListener(t: string, f: (e: { clientX: number; clientY: number }) => void, o: { capture: boolean }): void }

/** 마우스를 (x, y)로 옮기고, 그 자리의 pointermove가 문서에 실제로 닿을 때까지 기다린다(창 캡처 듣개 — 앱 처리기보다 먼저 같은 사건을 봄). 돌려줌 = 그 이동의 세대. */
export async function moveAndSeen(page: Page, x: number, y: number, opts: { steps?: number } = {}): Promise<number> {
  await page.evaluate(() => {
    const g = globalThis as unknown as G
    if (!g.__cwPtr) { g.__cwPtr = { gen: 0, x: NaN, y: NaN }; g.addEventListener('pointermove', (e) => { const p = g.__cwPtr!; p.gen++; p.x = e.clientX; p.y = e.clientY }, { capture: true }) }
    else { g.__cwPtr.x = NaN; g.__cwPtr.y = NaN } // 이번 부름의 이동만 보게
  })
  await page.mouse.move(x, y, opts)
  let gen = 0
  await expect.poll(async () => {
    const p = await page.evaluate(() => (globalThis as unknown as G).__cwPtr!)
    gen = p.gen
    return Math.abs(p.x - x) <= 1 && Math.abs(p.y - y) <= 1 // 좌표는 소수로 들어가 정수로 나올 수 있음
  }, { message: `pointermove (${x}, ${y})가 앱에 닿음`, intervals: [20, 50, 100] }).toBe(true)
  return gen
}

/**
 * 마우스를 옮긴 뒤, 그 마지막 이동이 든 상태를 앱이 그렸을 때까지(loc의 속성 name이 마지막 이동의 세대 뒤에 바뀜) 기다린다. 돌려줌 = 그 값.
 * 속성 듣개는 옮기기 **전에** 단다(이동 중의 변화를 놓치지 않게).
 */
export async function moveAndDrawn(page: Page, loc: Locator, name: string, x: number, y: number, opts: { steps?: number; pattern?: RegExp } = {}): Promise<string> {
  await loc.evaluate((el, name) => {
    const e = el as unknown as { __cwAttr?: { gen: number; name: string }; getAttribute(n: string): string | null }
    const g = globalThis as unknown as G & { MutationObserver: new (f: () => void) => { observe(n: unknown, o: { attributes: boolean; attributeFilter: string[] }): void } }
    if (e.__cwAttr?.name === name) return
    e.__cwAttr = { gen: -1, name }
    new g.MutationObserver(() => { e.__cwAttr!.gen = g.__cwPtr?.gen ?? 0 }).observe(el, { attributes: true, attributeFilter: [name] })
  }, name)
  const gen = await moveAndSeen(page, x, y, { ...(opts.steps ? { steps: opts.steps } : {}) })
  await expect.poll(() => loc.evaluate((el) => (el as unknown as { __cwAttr: { gen: number } }).__cwAttr.gen), { message: `${name}이(가) 마지막 이동(세대 ${gen}) 뒤에 다시 그려짐`, intervals: [20, 50, 100] }).toBeGreaterThanOrEqual(gen)
  const v = (await loc.getAttribute(name)) ?? ''
  if (opts.pattern) expect(v).toMatch(opts.pattern)
  return v
}
