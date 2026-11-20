/**
 * PK-19 UI/DX — 위험 없는 부분만(2026-11-09): 화면 크기·키보드만·고대비(forced-colors)·왕복 클릭 수 기준선.
 * 시각 디자인(색·모양·배치 새 안)은 바꾸지 않는다 — 결함(겹침·잘림·닿을 수 없음·초점 잃음·갇힘·대비 테마에서 사라지는 표시)만 고치고 여기서 지킨다.
 * 스펙 PK-19 "시험: 1100×700, 1440×900, 1920×1080 … keyboard-only/accessibility, high-contrast". 듀얼 모니터·DPI 150%·2시간은 실기기(UNVERIFIED).
 */
import { mkdirSync, writeFileSync } from 'node:fs'
import type { Page } from '@playwright/test'
import { test, expect } from './fixtures.ts'
import { recordedAtLeast } from './wait.ts'

// e2e 형식 묶음(tsconfig.node)에는 DOM 형식이 없다(node 도구와 같은 묶음 — 넣으면 tools에서 document 오용이 안 잡힘).
// page.evaluate 안 함수는 브라우저에서 진짜 DOM으로 돈다 → 이 파일 안에서만(모듈 범위) 이름을 둔다. 다른 파일에는 새지 않음.
type Dom = any // eslint-disable-line @typescript-eslint/no-explicit-any
type Element = Dom
declare const document: Dom, getComputedStyle: Dom, matchMedia: Dom, innerWidth: number, innerHeight: number, HTMLInputElement: Dom, SVGGeometryElement: Dom, SVGElement: Dom

const SIZES = [[1100, 700], [1440, 900], [1920, 1080]] as const
const VIEWS = ['결과', '구조', '나란히'] as const

/** 지금 초점의 짧은 설명(시험 실패 때 읽기 쉽게) */
const focused = (page: Page) => page.evaluate(() => {
  const a = document.activeElement
  if (!a || a === document.body) return 'BODY'
  return `${a.tagName.toLowerCase()} ${(a.getAttribute('aria-label') ?? a.textContent ?? '').trim().replace(/\s+/g, ' ').slice(0, 50)}`
})
/** 키보드 Tab(또는 Shift+Tab)만 눌러 이름이 맞는 곳에 닿을 때까지 — 몇 번 눌렀는지 돌려줌(못 닿으면 지나온 곳과 함께 실패) */
async function tabTo(page: Page, want: RegExp, max = 60, back = false): Promise<number> {
  const seen: string[] = []
  for (let i = 1; i <= max; i++) {
    await page.keyboard.press(back ? 'Shift+Tab' : 'Tab')
    const d = await focused(page); seen.push(d)
    if (want.test(d)) return i
  }
  throw Error(`Tab ${max}번 안에 ${want} 에 못 닿음 — 지나온 곳:\n${seen.join('\n')}`)
}

/**
 * 보이는 조작(단추·입력·고르기 칸·펼침)마다: 화면 안에 있고 다른 것에 가려지지 않는가. 칸 안에서 스크롤로 밀려 있으면
 * 그 칸을 스크롤해 꺼낸 뒤 다시 본다(키보드 초점이 하는 일과 같음). 스크롤은 원래대로 돌려 놓는다.
 */
async function reachProblems(page: Page): Promise<string[]> {
  return page.evaluate(() => {
    const out: string[] = []
    const shown = (el: Element) => { const r = el.getBoundingClientRect(), s = getComputedStyle(el); return r.width > 0 && r.height > 0 && s.visibility !== 'hidden' && !el.closest('[hidden]') && !(el.closest('details:not([open])') && !el.matches('summary')) }
    const name = (el: Element) => `${el.tagName.toLowerCase()} "${(el.getAttribute('aria-label') ?? el.textContent ?? '').trim().replace(/\s+/g, ' ').slice(0, 40)}"`
    // 누를 자리 — src/app/win-probe.ts reachProblems와 같은 규칙(REACH-LINE-01): 보통 조작은 사각형 가운데, 선(SVG 도형)은 선 위의 점 9개
    const spots = (el: Element): [number, number][] => {
      const geo = el instanceof SVGGeometryElement ? [el] : el instanceof SVGElement ? [...el.querySelectorAll('path, line, polyline')] : []
      const out: [number, number][] = []
      for (const g of geo) {
        const len = g.getTotalLength(), m = g.getScreenCTM(); if (!m || !(len > 0)) continue
        for (let k = 1; k <= 9; k++) { const q = g.getPointAtLength(len * k / 10).matrixTransform(m); out.push([q.x, q.y]) }
      }
      if (out.length) return out
      const r = el.getBoundingClientRect(); return [[r.left + r.width / 2, r.top + r.height / 2]]
    }
    const outside = (el: Element, [cx, cy]: [number, number]) => {
      if (cx < 0 || cy < 0 || cx > innerWidth || cy > innerHeight) return true
      for (let p = el.parentElement; p; p = p.parentElement) {
        const s = getComputedStyle(p); if (s.overflowX === 'visible' && s.overflowY === 'visible') continue
        const q = p.getBoundingClientRect(); if (cx < q.left || cx > q.right || cy < q.top || cy > q.bottom) return true
      }
      return false
    }
    const clipped = (el: Element) => spots(el).every((s) => outside(el, s))
    const hit = (el: Element) => {
      let cover: Element | null = null
      for (const s of spots(el)) {
        if (outside(el, s)) continue
        const at = document.elementFromPoint(s[0], s[1])
        if (!at) continue
        if (at === el || el.contains(at)) return null
        if (el instanceof HTMLInputElement && el.type === 'file' && el.closest('label')?.contains(at)) return null // 파일 칸은 이름표가 대신 받음
        cover ??= at
      }
      return cover ? `${cover.tagName.toLowerCase()}.${(cover.getAttribute('class') ?? '').slice(0, 30)}` : '누를 수 있는 점 없음'
    }
    const els = [...document.querySelectorAll('.workstation :is(button, input, select, textarea, summary, [role=button], [role=slider], [tabindex="0"])')].filter(shown)
    const saved = new Map<Element, [number, number]>()
    for (const el of els) {
      if (clipped(el)) {
        for (let p = el.parentElement; p; p = p.parentElement) if (!saved.has(p)) saved.set(p, [p.scrollTop, p.scrollLeft])
        el.scrollIntoView({ block: 'nearest', inline: 'nearest' })
        if (clipped(el)) { out.push(`닿을 수 없음: ${name(el)}`); continue }
      }
      let by = hit(el)
      // 가운데만 보이고 반쯤 잘린 조작(칸 아래 경계의 크기 조절 띠 밑 — 실측 2026-11-17 "법칙이 다른 후보 만들기")도 스크롤로 밀려 있는 것: 꺼내 본 뒤에도 가려져 있어야 '가려짐'
      if (by) { for (let p = el.parentElement; p; p = p.parentElement) if (!saved.has(p)) saved.set(p, [p.scrollTop, p.scrollLeft]); el.scrollIntoView({ block: 'nearest', inline: 'nearest' }); by = hit(el) }
      if (by) out.push(`가려짐: ${name(el)} ← ${by}`)
    }
    for (const [p, [t, l]] of saved) { p.scrollTop = t; p.scrollLeft = l }
    return out
  })
}
const pageOverflow = (page: Page) => page.evaluate(() => ({ x: document.documentElement.scrollWidth - innerWidth, y: document.documentElement.scrollHeight - innerHeight, ws: (() => { const w = document.querySelector('.workstation')!; return [w.scrollWidth - w.clientWidth, w.scrollHeight - w.clientHeight] })() }))

test.describe('PK-19 화면 크기', () => {
  for (const [w, h] of SIZES) {
    test(`PK-19 ${w}×${h}: 결과·구조·나란히에서 쪽 넘침·가로 스크롤 없음, 조작이 가려지거나 못 닿는 것 없음, 핵심 조작에 닿음`, async ({ page }) => {
      await page.setViewportSize({ width: w, height: h })
      await page.goto('/?start=example')
      await expect(page.getByRole('region', { name: '결과 전용 화면' })).toBeVisible()
      for (const v of VIEWS) {
        await page.getByRole('button', { name: v, exact: true }).click()
        await expect(page.getByRole('button', { name: v, exact: true })).toHaveAttribute('aria-pressed', 'true')
        expect(await pageOverflow(page), `${w}×${h} ${v}: 쪽 넘침`).toEqual({ x: 0, y: 0, ws: [0, 0] })
        expect(await reachProblems(page), `${w}×${h} ${v}`).toEqual([])
        // 핵심 조작: 보기 바꾸기·명령 검색은 어디서나, 결과 쪽은 고르기·라이브러리, 구조 쪽은 노드 추가·작품 목록
        const core = [page.getByRole('button', { name: '명령 검색' }), ...VIEWS.map((x) => page.getByRole('button', { name: x, exact: true }))]
        if (v !== '구조') core.push(page.getByRole('textbox', { name: '말로 고르기' }), page.getByRole('button', { name: '라이브러리', exact: true }))
        if (v !== '결과') core.push(page.getByRole('button', { name: '노드 추가', exact: true }), page.getByRole('region', { name: '작품 보기 영역' }))
        if (v === '구조') core.push(page.getByLabel('작품 구성', { exact: true }).getByRole('button', { name: 'Mapper', exact: true }), page.getByRole('button', { name: '실행 취소', exact: true }))
        for (const c of core) { await expect(c).toBeInViewport(); if (await c.isEnabled()) await c.click({ trial: true }) } // trial = 실제로 누를 자리가 그 조작인지(가림 검사)
        await page.screenshot({ path: `test-results/pk19-${w}x${h}-${v}.png` })
      }
      // 진실 표시(실제 화면/앱 그림·연결)는 좁아도 글 가운데가 잘리지 않고 …로 줄며 전체 글은 올려 보기(title) — MOCK-REMOVE-01: MOCK 글자 없음
      const badge = page.locator('.workspace-toolbar .mock-badge')
      await expect(badge).toContainText('앱 그림')
      expect(await badge.getAttribute('title')).toContain('앱 그림(궤도 입자 · 연결대로)')
      expect(await badge.locator('.mock-badge-text').evaluate((el) => getComputedStyle(el).textOverflow)).toBe('ellipsis')

      // 고른 물체 패널·라이브러리·조각 작업대를 연 상태에서도(가장 많이 덮이는 때)
      await page.getByRole('button', { name: '결과', exact: true }).click()
      await recordedAtLeast(page, 1.5)
      const speak = page.getByRole('textbox', { name: '말로 고르기' }); await speak.fill('느린 입자'); await speak.press('Enter')
      const panel = page.getByRole('complementary', { name: '고른 물체' }); await expect(panel).toBeVisible()
      expect(await reachProblems(page), `${w}×${h} 고른 물체 패널`).toEqual([])
      await panel.getByRole('button', { name: /^뜯기/ }).click({ trial: true })
      await panel.getByRole('button', { name: /^뜯기/ }).click()
      await page.getByRole('button', { name: '라이브러리', exact: true }).click()
      const lib = page.getByRole('complementary', { name: '라이브러리' })
      await lib.locator('.library-item').first().click({ button: 'right' })
      await page.getByRole('menuitem', { name: /조각 펼쳐서 고치기/ }).click()
      await expect(page.getByTestId('fragment-bench')).toBeVisible()
      expect(await reachProblems(page), `${w}×${h} 라이브러리 + 조각 작업대`).toEqual([])
      await page.getByRole('button', { name: '이렇게 붙이고 잇기' }).scrollIntoViewIfNeeded()
      await expect(page.getByRole('button', { name: '이렇게 붙이고 잇기' })).toBeInViewport()
      await page.screenshot({ path: `test-results/pk19-${w}x${h}-bench.png` })
    })
  }
})

// REACH-LINE-01(2026-11-18, 사용자 "코드로 해결"): PC 실측(11-17, 랜덤 구조 seed 796775 · 배율 2)에서 구조 보기의 굽은 연결선이 "가려짐"으로 잡힘.
// 재현: 옛 규칙(사각형 가운데를 눌러 봄)은 굽은 선의 사각형 가운데에 놓인 다른 선·노드를 가린 것으로 셈 → 선 위의 실제 점으로 봄(규칙 고침).
// 같은 구조·같은 창 크기(1920×984 · 947×939 = PC에서 잰 크기)·배율 2에서 세 보기 모두 0이어야 한다. 940×640 = 창 최소 크기(WIN-MIN-01 960×700)의 안쪽보다 작은 크기.
/** 아래 칸(.workspace-bottom)의 각 패널 안쪽이 그 안 펼침 줄(summary)의 두 줄 높이 + 크기 조절 띠(6px)보다 낮으면 문제로 적음 */
const bottomFits = (page: Page) => page.evaluate(() => {
  const out: string[] = []
  for (const c of Array.from(document.querySelectorAll('.workspace-bottom .free-panel-content')) as Element[]) {
    if (!c.getClientRects().length) continue
    const line = parseFloat(getComputedStyle(c).lineHeight) || 17
    const need = Math.max(2 * line + 8, ...(Array.from(c.querySelectorAll('summary')) as Element[]).filter((s) => s.getClientRects().length).map((s) => s.getBoundingClientRect().height)) + 6
    if (c.clientHeight < need) out.push(`${c.closest('[aria-label]')?.getAttribute('aria-label') ?? c.className}: 안쪽 ${c.clientHeight}px < ${Math.ceil(need)}px`)
  }
  return out
})
// WIN-MIN-01(요청표 59, 사용자 11-18 "코드로"): Windows 창 최소 960×700의 안쪽 = 947×640(11-18 4차 실측) — 배율 1·2 모두, 같은 기준.
for (const scale of [2, 1] as const) test.describe(`PK-19 랜덤 구조(실측과 같은 구조) · 배율 ${scale}`, () => {
  test.use({ deviceScaleFactor: scale })
  for (const [w, h] of (scale === 2 ? [[1920, 984], [947, 939], [960, 700], [947, 640], [940, 640]] : [[960, 700], [947, 640]]) as [number, number][]) {
    test(`PK-19 ${w}×${h} @${scale} 랜덤 구조: 결과·구조·나란히에서 조작(연결선 포함)이 가려지거나 못 닿는 것 없음`, async ({ page }) => {
      await page.setViewportSize({ width: w, height: h })
      await page.goto('/?seed=796775')
      const card = page.getByRole('region', { name: '시작' })
      await card.getByRole('button', { name: '구조부터 랜덤 생성' }).click()
      await card.getByRole('button', { name: '이걸로 시작' }).click()
      for (const v of ['구조', '나란히', '결과'] as const) {
        await page.getByRole('button', { name: v, exact: true }).click()
        await expect(page.getByRole('button', { name: v, exact: true })).toHaveAttribute('aria-pressed', 'true')
        if (v !== '결과') await expect(page.locator('.react-flow__edge').first()).toBeVisible()
        expect(await reachProblems(page), `${w}×${h} @${scale} ${v}`).toEqual([])
        // 떠 있던 "음악" 단추: 칸을 덮지 않는 자리 — UX-R5-01부터 위 막대의 보기 전환 옆(MUSIC-OPEN-INBAR의 뜻 그대로)
        if (v !== '결과') await expect(page.locator('.workspace-viewbar .music-open')).toBeVisible()
        // WIN-MIN-01: 아래 칸마다 펼침 줄 하나가 통째로(아래 크기 조절 띠 위로) 들어갈 높이 — Windows 글꼴에선 줄이 더 접혀 점 판정만으로는 놓침(11-18 4차 실측)
        expect(await bottomFits(page), `${w}×${h} @${scale} ${v} 아래 칸 높이`).toEqual([])
      }
      // 외부 연결 칸을 펼친 채로도(실측 때 열려 있던 칸 — 오른쪽 아래)
      await page.getByRole('button', { name: '구조', exact: true }).click()
      await page.getByText('외부 프로그램 연결 · Max / TouchDesigner / Blender').click()
      expect(await reachProblems(page), `${w}×${h} @${scale} 구조 + 외부 연결 펼침`).toEqual([])
    })
  }
})

test('PK-19 키보드만: 결과에서 고르기 → 원인(만드는 규칙) 보기 → 뜯기 → 라이브러리 → 작업대에서 다시 잇기 — 초점을 잃거나 갇히지 않음', async ({ page }, info) => {
  await page.goto('/?start=example')
  await recordedAtLeast(page, 1.5)
  const counts: Record<string, number> = {}
  // 맨 위에서 Tab으로 결과 영역 → 그다음 Tab은 전환이 아니라 안쪽 도구로(Tab으로 들어왔으니)
  counts['맨 위 → 결과 영역'] = await tabTo(page, /결과 전용 화면/)
  counts['결과 영역 → 말로 고르기'] = await tabTo(page, /말로 고르기/, 10)
  await expect(page.locator('.workstation')).toHaveAttribute('data-view', 'result')
  // 고르기(키보드 = 말로 고르기, 규칙 기반)
  await page.keyboard.type('느린 입자'); await page.keyboard.press('Enter')
  const panel = page.getByRole('complementary', { name: '고른 물체' })
  await expect(panel).toContainText('입자 40개')
  // 원인: 고른 물체 패널은 결과 영역 안에서 고르기 칸 앞이라 Shift+Tab으로 되짚어 감
  counts['말로 고르기 → 원인 Mapper(Shift+Tab)'] = await tabTo(page, /^button Mapper$/, 20, true)
  await page.keyboard.press('Enter')
  await expect(page.locator('.workstation')).toHaveAttribute('data-view', 'split')
  await expect(page.locator('.react-flow__node.selected')).toContainText('Mapper')
  expect(await focused(page), '원인 보기 뒤 초점이 살아 있음').not.toBe('BODY')
  // 결과로 돌아오기(Alt+1) — 고른 것은 그대로
  await page.keyboard.press('Alt+1')
  await expect(page.locator('.workstation')).toHaveAttribute('data-view', 'result')
  await expect(panel).toContainText('입자 40개')
  counts['원인 → 뜯기'] = await tabTo(page, /^button 뜯기/, 20)
  await page.keyboard.press('Enter')
  await expect(page.getByRole('status').filter({ hasText: '뜯었어요' })).toBeVisible()
  // L로 라이브러리 — 패널이 가려져도 초점이 body로 떨어지지 않음(라이브러리 첫 칸으로)
  await page.keyboard.press('l')
  const lib = page.getByRole('complementary', { name: '라이브러리' })
  await expect(lib).toBeVisible()
  await expect.poll(() => focused(page)).not.toBe('BODY')
  const item = lib.locator('.library-item').first()
  await item.focus() // (첫 칸이 항목이 아닐 수 있어 항목에 둠 — 위에서 초점이 살아 있는 것은 이미 봄)
  // role=button 항목은 Enter·Space로도 눌림(고르기) — 마우스와 같은 뜻: 그냥 누르기 = 이것만 고름, Ctrl+누르기 = 더하기/빼기
  await page.keyboard.press('Enter'); await expect(item).toHaveAttribute('aria-pressed', 'true')
  await page.keyboard.press(' '); await expect(item).toHaveAttribute('aria-pressed', 'true')
  await page.keyboard.press('Control+Space'); await expect(item).toHaveAttribute('aria-pressed', 'false')
  await page.keyboard.press(' '); await expect(item).toHaveAttribute('aria-pressed', 'true')
  // 메뉴(Shift+F10) → Esc 하면 연 곳으로 초점이 돌아옴
  await page.keyboard.press('Shift+F10'); await expect(page.getByRole('menu')).toBeVisible()
  await page.keyboard.press('Escape'); await expect(page.getByRole('menu')).toHaveCount(0)
  await expect(item).toBeFocused()
  // 메뉴 → 조각 펼쳐서 고치기(화살표·Enter)
  await page.keyboard.press('Shift+F10')
  let menuSteps = 0
  while (!/조각 펼쳐서/.test(await focused(page)) && menuSteps < 12) { await page.keyboard.press('ArrowDown'); menuSteps++ }
  counts['메뉴 화살표 → 조각 펼쳐서 고치기'] = menuSteps
  await page.keyboard.press('Enter')
  const bench = page.getByTestId('fragment-bench'); await expect(bench).toBeVisible()
  // 잇기: 보낼 곳 고르기(닫힌 고르기 칸에서 ↓) → "이렇게 붙이고 잇기"
  counts['작업대 → 첫 이을 곳'] = await tabTo(page, /select .*(받을 곳|보낼 곳)/, 40)
  await page.keyboard.press('ArrowDown')
  await expect(bench.getByRole('button', { name: '이렇게 붙이고 잇기' })).toBeEnabled()
  counts['이을 곳 → 이렇게 붙이고 잇기'] = await tabTo(page, /이렇게 붙이고 잇기/, 30)
  await page.keyboard.press('Enter')
  await expect(page.getByRole('status').filter({ hasText: '조각을 붙이고 이었어요' })).toBeVisible()

  // 알림이 떠 있어도 Tab이 마지막 칸 ↔ 알림 사이에 갇히지 않음(전에는 sonner가 초점을 되돌려 끝없이 돌았다)
  const trail: string[] = []
  for (let i = 0; i < 40; i++) { await page.keyboard.press('Tab'); trail.push(await focused(page)) }
  expect(new Set(trail.slice(-20)).size, `Tab 40번의 마지막 20곳이 몇 군데뿐 — 갇힘?\n${trail.join('\n')}`).toBeGreaterThan(6)

  mkdirSync('test-results', { recursive: true })
  writeFileSync('test-results/pk19-keyboard-counts.json', JSON.stringify(counts, null, 1))
  await info.attach('pk19-keyboard-counts', { body: JSON.stringify(counts, null, 1), contentType: 'application/json' })
})

test('PK-19 키보드: 보기 영역의 Tab 전환(Ableton식)은 그대로 — 영역을 누른 뒤 Tab이면 결과↔구조 왕복하고 초점이 따라가며 body로 떨어지지 않음', async ({ page }) => {
  await page.goto('/?start=example')
  const stage = page.getByRole('region', { name: '결과 전용 화면' }), canvas = page.getByRole('region', { name: '작품 보기 영역' })
  await page.getByRole('button', { name: '결과', exact: true }).click() // 포인터로 마지막 조작
  await stage.focus()
  await page.keyboard.press('Tab')
  await expect(page.locator('.workstation')).toHaveAttribute('data-view', 'structure')
  await expect(canvas).toBeFocused() // 전에는 숨은 결과 영역에 남아 body로 떨어짐
  await page.keyboard.press('Tab')
  await expect(page.locator('.workstation')).toHaveAttribute('data-view', 'result')
  await expect(stage).toBeFocused()
  // Alt+2로 바꿔도 초점이 숨은 곳에 남지 않음
  // 화면 읽기 프로그램용 키 설명(결과 영역이 보일 때 — 숨으면 역할로 못 찾음)
  expect(await stage.getAttribute('aria-description')).toContain('Alt+1/2/3')
  await page.keyboard.press('Alt+Digit2')
  await expect(page.locator('.workstation')).toHaveAttribute('data-view', 'structure')
  await expect(canvas).toBeFocused()
  expect(await canvas.getAttribute('aria-description')).toContain('Alt+1/2/3')
  // 실행 취소 대상이 생기지 않음(보기 바꾸기는 작품 변경이 아님)
  await expect(page.getByRole('button', { name: '실행 취소', exact: true })).toBeDisabled()
})

test('PK-19 고대비(forced-colors): 지금 보기·눌린 단추·고른 노드·패널 경계·초점이 사라지지 않음 — 평소 화면은 그대로', async ({ page }) => {
  await page.goto('/?start=example')
  // 평소: 대비 테마용 규칙이 새지 않음(패널 테두리 outline 없음)
  expect(await page.locator('.free-panel').first().evaluate((el) => getComputedStyle(el).outlineStyle)).toBe('none')
  await page.emulateMedia({ forcedColors: 'active' })
  expect(await page.evaluate(() => matchMedia('(forced-colors: active)').matches)).toBe(true)
  await page.getByRole('button', { name: '나란히', exact: true }).click()
  await page.locator('.editor-tool-tabs').getByRole('button', { name: '작품 목록', exact: true }).click() // 나란히의 아래 칸 도구를 작품 목록으로
  await page.getByLabel('작품 구성', { exact: true }).getByRole('button', { name: 'Mapper', exact: true }).click()
  const look = (sel: string) => page.locator(sel).first().evaluate((el) => { const s = getComputedStyle(el); return { bg: s.backgroundColor, fg: s.color, outline: `${s.outlineStyle} ${s.outlineWidth}` } })
  const on = await look('nav[aria-label="보기 방식"] button[aria-pressed="true"]'), off = await look('nav[aria-label="보기 방식"] button[aria-pressed="false"]')
  expect(on.bg, '지금 보기 단추가 다른 단추와 구별됨').not.toBe(off.bg)
  expect(on.fg).not.toBe(off.fg)
  const tabOn = await look('.editor-tool-tabs button[aria-pressed="true"]'), tabOff = await look('.editor-tool-tabs button[aria-pressed="false"]')
  expect(tabOn.bg).not.toBe(tabOff.bg)
  const listOn = await look('.node-outline button[aria-pressed="true"]'), listOff = await look('.node-outline button[aria-pressed="false"]')
  expect(listOn.bg, '고른 목록 줄').not.toBe(listOff.bg)
  const nodeOn = await look('.module-node.selected'), nodeOff = await look('.module-node:not(.selected):not([data-coverage="none"])')
  expect(nodeOn.outline).toMatch(/^solid [3-9]px$/)
  expect(nodeOff.outline).toMatch(/^solid 1px$/)
  expect((await look('.free-panel')).outline, '패널 경계').toBe('solid 1px')
  expect((await look('nav[aria-label="보기 방식"] button[aria-pressed="false"]')).outline, '단추 경계').toBe('solid 1px')
  // 키보드 초점 표시: 2px 시스템 강조
  await page.getByRole('button', { name: '명령 검색' }).focus(); await page.keyboard.press('Shift+Tab'); await page.keyboard.press('Tab')
  const ring = await page.evaluate(() => { const s = getComputedStyle(document.activeElement!); return `${s.outlineStyle} ${s.outlineWidth}` })
  expect(ring).toBe('solid 2px')
  await page.screenshot({ path: 'test-results/pk19-forced-colors-split.png' })
  await page.emulateMedia({ forcedColors: 'active', colorScheme: 'dark' })
  await page.screenshot({ path: 'test-results/pk19-forced-colors-dark-split.png' })
})

/**
 * 기준선(PK-19 "핵심 행동에 필요한 클릭·분리된 화면의 왕복 비용"): 지금 상태 그대로 잰다. 줄이는 설계는 제안만(보고서) — 여기서는 늘지 않게만 지킨다.
 * 마우스 조작 수(끌기·누르기 1번 = 1). 숫자가 줄면 이 기준을 낮춘다(늘면 실패 = 왕복 비용 회귀).
 */
test('PK-19 기준선: 결과에서 고른 것 → 국소 구조(만드는 규칙) → 전체 그래프(그 노드 고름) → 값 고치기 → 결과 왕복 조작 수', async ({ page }, info) => {
  await page.goto('/?start=example')
  await recordedAtLeast(page, 1.5)
  const log: { step: string; actions: number; note?: string }[] = []
  // 1) 고르기: 끌기 1번
  const box = (await page.getByTestId('clean-result-canvas').boundingBox())!
  await page.mouse.move(box.x + 40, box.y + 40); await page.mouse.down(); await page.mouse.move(box.x + 150, box.y + 130, { steps: 4 }); await page.mouse.move(box.x + 260, box.y + 220, { steps: 4 }); await page.mouse.up()
  const panel = page.getByRole('complementary', { name: '고른 물체' }); await expect(panel).toBeVisible()
  log.push({ step: '결과에서 고르기', actions: 1 })
  // 2) 국소 구조: 고르면 바로 보임(만드는 규칙 · 같이 움직이는 것 · 누가 만들었나) — 0번
  await expect(panel.getByRole('button', { name: 'Mapper', exact: true })).toBeVisible()
  log.push({ step: '국소 구조(만드는 규칙) 보기', actions: 0, note: '고른 물체 패널에 바로' })
  // 3) 전체 그래프에서 그 원인 노드: 규칙 이름 1번 → 나란히 + 그 노드 고름
  await panel.getByRole('button', { name: 'Mapper', exact: true }).click()
  await expect(page.locator('.workstation')).toHaveAttribute('data-view', 'split')
  await expect(page.locator('.react-flow__node.selected')).toContainText('Mapper')
  log.push({ step: '전체 그래프에서 그 원인 노드', actions: 1, note: '나란히 보기로 바뀌고 노드가 골라짐' })
  // 4) 그 노드 값 고치기: 나란히의 아래 칸이 다른 도구(기본 AI 요청)면 "속성" 1번 더
  const amount = page.getByRole('spinbutton', { name: 'Amount 값' })
  let toInspector = 0
  if (!(await amount.isVisible())) { await page.locator('.editor-tool-tabs').getByRole('button', { name: '속성', exact: true }).click(); toInspector = 1 }
  await expect(amount).toBeVisible()
  log.push({ step: '그 노드의 값(Inspector)까지', actions: toInspector, note: toInspector ? '아래 칸 도구가 AI 요청이라 속성으로 바꿈' : '바로 보임' })
  // 5) 결과로 돌아오기: 1번, 고른 것은 그대로
  await page.getByRole('button', { name: '결과', exact: true }).click()
  await expect(panel).toBeVisible()
  log.push({ step: '결과로 돌아오기(고른 것 유지)', actions: 1 })
  // 6) 거꾸로: 전체 그래프에서 노드를 고르면 결과에서 그 노드가 만든 부분이 보이나 — 지금은 길이 없음(기록만)
  await page.getByRole('button', { name: '나란히', exact: true }).click()
  await page.locator('.editor-tool-tabs').getByRole('button', { name: '작품 목록', exact: true }).click()
  await page.getByLabel('작품 구성', { exact: true }).getByRole('button', { name: 'Sensor/Noise', exact: true }).click()
  const canvasSel = await page.getByTestId('clean-result-canvas').getAttribute('data-selected')
  log.push({ step: '거꾸로: 노드 → 결과의 그 부분 강조', actions: -1, note: `길이 없음(노드를 골라도 결과 강조 안 바뀜, data-selected=${canvasSel}) — 제안만` })
  const total = log.filter((x) => x.actions > 0).reduce((s, x) => s + x.actions, 0)
  mkdirSync('test-results', { recursive: true })
  writeFileSync('test-results/pk19-roundtrip.json', JSON.stringify({ total, log }, null, 1))
  await info.attach('pk19-roundtrip', { body: JSON.stringify({ total, log }, null, 1), contentType: 'application/json' })
  // 기준선 2026-11-09(9ed0340 위): 고르기 1 + 원인 노드 1 + 속성 1 + 결과 1 = 4. 늘면 회귀.
  expect(total).toBeLessThanOrEqual(4)
})
