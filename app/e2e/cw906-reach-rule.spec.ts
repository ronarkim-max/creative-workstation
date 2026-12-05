/**
 * CW-906 · PK-19 화면 접근 검사의 맹점 둘(R4_TALLY 7절 "놓칠 수 있는 실제 결함 둘", R4_REMAINING 8번) — 일부러 깨진 화면으로 검사 자체를 시험한다.
 *  ① 굽은 선: 옛 규칙은 선 위 9점 중 **한 점만** 누를 수 있어도 통과 → 대부분 덮인 선(누를 자리가 몇 화소)이 통과했다.
 *  ② 단추·입력: 옛 규칙은 사각형 **가운데 한 점**만 봄 → 가운데만 비고 나머지가 덮인 조작은 통과, 가운데만 덮인 조작은 가려짐으로 잡혔다.
 * REACH-RATIO-01(2026-11-22): 선은 길이의 5%~95% 19점, 사각형은 3×3 격자(1/6·1/2·5/6) — 그 조작에 닿는 점이 **절반 이상**이어야 통과.
 * 화면 밖·칸 밖 점은 닿지 않는 점으로 센다(전보다 엄격 — 느슨하게 하지 않음).
 * 앱 없이 page.setContent로 만든 작은 화면 — 같은 검사(e2e/reach.ts = src/app/win-probe.ts reachProblems, 글이 같음을 win-probe.test.ts가 지킴).
 */
import { test, expect } from './fixtures.ts'
import { reachProblems } from './reach.ts'

declare const document: any // eslint-disable-line @typescript-eslint/no-explicit-any -- page.evaluate 안(브라우저 DOM) · e2e 형식 묶음에는 DOM 형식이 없음

const FRAME = (body: string) => `<!doctype html><html><body style="margin:0"><div class="workstation" style="position:relative;width:800px;height:600px">${body}</div></body></html>`
/** 덮개: 누르기를 받는 보통 div(pointer-events 기본) */
const cover = (l: number, t: number, w: number, h: number) => `<div class="cover" style="position:absolute;left:${l}px;top:${t}px;width:${w}px;height:${h}px;background:#0003"></div>`
const BTN = '<button style="position:absolute;left:100px;top:100px;width:200px;height:60px;padding:0;border:0">고르기</button>'
const CURVE = '<svg style="position:absolute;left:0;top:300px" width="800" height="200"><g class="edge" tabindex="0"><path d="M 20 180 C 250 -60, 550 260, 780 20" stroke="black" stroke-width="4" fill="none"/></g></svg>'

test.describe('CW-906 화면 접근 검사 맹점', () => {
  test('맹점 ② 단추: 가운데만 비고 나머지가 덮이면 가려짐으로 잡음', async ({ page }) => {
    // 가운데에 20×10 구멍만 남기고 단추(100..300 × 100..160)를 덮음
    await page.setContent(FRAME(BTN + cover(90, 90, 220, 35) + cover(90, 135, 220, 35) + cover(90, 125, 100, 10) + cover(210, 125, 100, 10)))
    expect(await page.evaluate(() => (document.elementFromPoint(200, 130)).tagName)).toBe('BUTTON') // 가운데는 정말 비어 있음
    const r = await reachProblems(page)
    expect(r).toHaveLength(1)
    expect(r[0]).toMatch(/^가려짐: button "고르기" ← div\.cover/)
  })
  test('맹점 ② 단추(반대쪽): 가운데에 작은 표시가 얹혀도 나머지를 누를 수 있으면 통과', async ({ page }) => {
    await page.setContent(FRAME(BTN + cover(190, 125, 20, 10)))
    expect(await page.evaluate(() => (document.elementFromPoint(200, 130)).className)).toBe('cover')
    expect(await reachProblems(page)).toEqual([])
  })
  test('맹점 ① 굽은 선: 가운데 좁은 틈 몇 화소만 누를 수 있고 대부분 덮이면 가려짐으로 잡음', async ({ page }) => {
    // 선은 가운데(길이 50% = 점대칭 곡선의 t=0.5 = 화면 (400,400))를 지나는 16px 폭 세로 틈에서만 보이고 나머지는 덮임 — 옛 규칙의 9점 중 한 점(50%)만 틈에 걸림
    await page.setContent(FRAME(CURVE + cover(0, 280, 392, 240) + cover(408, 280, 392, 240)))
    expect(await page.evaluate(() => document.elementFromPoint(400, 400).tagName.toLowerCase())).toBe('path') // 틈에서는 정말 선이 눌림
    const r = await reachProblems(page)
    expect(r).toHaveLength(1)
    expect(r[0]).toMatch(/^가려짐: g "" ← div\.cover/)
  })
  test('굽은 선: 작은 노드 하나가 선을 가로질러도 대부분 누를 수 있으면 통과 · 아무것도 없으면 통과', async ({ page }) => {
    await page.setContent(FRAME(CURVE + BTN))
    expect(await reachProblems(page)).toEqual([])
    await page.setContent(FRAME(CURVE + cover(380, 380, 40, 40)))
    expect(await reachProblems(page)).toEqual([])
  })
})
