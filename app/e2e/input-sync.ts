/**
 * FX-15(W1, 11-26) 시험용 입력 동기화 — 판정은 바꾸지 않고 "앱이 그 입력을 받고, **마지막 입력이 든 상태**를 그렸다"까지만 기다린다.
 * 배경: Chromium은 마우스 이동을 화면 프레임에 맞춰 묶어 보내고(rAF-aligned input), 글쇠는 바로 보낸다. 또 React는 마우스 이동(연속 이벤트)으로 생긴
 * 상태 갱신을 나중 일감으로 그린다. 그래서 VM이 바쁘면 `mouse.move` 직후 누른 글쇠가 그 이동보다 먼저 앱에 닿거나, 앱이 아직 그리기 전의 상태로 처리한다
 * (SURVEY_D_H H-D4: blend-view3d R Z 회전이 1.00 대신 0.19로 확정 — 첫 걸음 자리에서 Enter).
 * 2차: pointermove마다 세대 번호 · 부를 때마다 기록 지움.
 * 3차(Codex 2차 FAIL — '마지막 이동의 세대 뒤에 속성이 바뀜'은 그 변화가 마지막 이동의 상태라는 증거가 아님: 앞 이동의 늦은 상태가 그 뒤에 그려질 수 있음):
 *  **마지막 자리에 대응하는 값**을 먼저 따로 잰다(`valueAt`: 같은 시작점에서 조작을 열고 그 자리로 **이동 하나만** 보냄 → 바뀐 값은 그 이동 하나의 값 → Esc로 취소).
 *  그다음 진짜 조작에서 `moveAndDrawn`은 속성이 **그 값과 같아질 때까지** 기다린다 — 앞 이동의 상태로는 같아지지 않는다(값이 자리의 함수인 한).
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
 * 조작을 연 상태에서 (x, y)에 대응하는 속성 값을 잰다: 시작점(start)으로 옮김 → begin(조작 열기 — 글쇠 등) → 그 자리로 **이동 하나만** → 속성이 열 때 값에서 바뀔 때까지
 * → 그 값 → cancel(취소 — 아무것도 보내지 않는 길). 값이 '조작을 연 자리 + 지금 자리'의 함수인 화면에서만 쓴다(3D 화면 G·R·S: blend-orbit transformAbout).
 */
export async function valueAt(page: Page, loc: Locator, name: string, start: { x: number; y: number }, begin: () => Promise<void>, x: number, y: number, cancel: () => Promise<void>): Promise<string> {
  await moveAndSeen(page, start.x + 1, start.y) // 이미 그 자리에 있으면 pointermove가 안 생김 — 한 칸 비켰다가
  await moveAndSeen(page, start.x, start.y)
  await begin()
  const v0 = (await loc.getAttribute(name)) ?? ''
  await moveAndSeen(page, x, y) // 걸음 하나 = pointermove 하나
  let v = v0
  await expect.poll(async () => (v = (await loc.getAttribute(name)) ?? ''), { message: `${name}이(가) (${x}, ${y}) 이동 하나로 바뀜(그 자리의 값)`, intervals: [20, 50, 100] }).not.toBe(v0)
  await cancel()
  return v
}

/**
 * 마우스를 옮긴 뒤, 속성 name이 **그 자리에 대응하는 값**(want — valueAt으로 잰 것)과 같아질 때까지 기다린다. 돌려줌 = 그 값.
 */
export async function moveAndDrawn(page: Page, loc: Locator, name: string, x: number, y: number, want: string, opts: { steps?: number } = {}): Promise<string> {
  await moveAndSeen(page, x, y, { ...(opts.steps ? { steps: opts.steps } : {}) })
  await expect.poll(async () => (await loc.getAttribute(name)) ?? '', { message: `${name}이(가) 마지막 자리 (${x}, ${y})의 값으로 그려짐`, intervals: [20, 50, 100] }).toBe(want)
  return want
}
