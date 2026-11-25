/**
 * CW-906 · PK-19 화면 접근 검사(e2e 쪽) — src/app/win-probe.ts reachProblems와 같은 규칙. pk19-access.spec.ts에서 옮김(2026-11-22, 맹점 시험 cw906-reach-rule.spec.ts도 씀).
 */
import type { Page } from '@playwright/test'

// e2e 형식 묶음(tsconfig.node)에는 DOM 형식이 없다 → page.evaluate 안에서 쓰는 이름만 이 파일 안에 둔다(다른 파일에 새지 않음).
type Dom = any // eslint-disable-line @typescript-eslint/no-explicit-any
type Element = Dom
type SVGGeometryElement = Dom
declare const document: Dom, getComputedStyle: Dom, innerWidth: number, innerHeight: number, HTMLInputElement: Dom, SVGGeometryElement: Dom, SVGElement: Dom

/**
 * 보이는 조작(단추·입력·고르기 칸·펼침)마다: 화면 안에 있고 다른 것에 가려지지 않는가. 칸 안에서 스크롤로 밀려 있으면
 * 그 칸을 스크롤해 꺼낸 뒤 다시 본다(키보드 초점이 하는 일과 같음). 스크롤은 원래대로 돌려 놓는다.
 */
export async function reachProblems(page: Page): Promise<string[]> {
  return page.evaluate(() => {
    const root = document
    // REACH-RULE:BEGIN — 여기부터 REACH-RULE:END까지 글은 src/app/win-probe.ts와 e2e/reach.ts가 똑같아야 한다(win-probe.test.ts가 비교 — 한쪽만 고치면 실패)
    const out: string[] = []
    const shown = (el: Element) => { const r = el.getBoundingClientRect(), s = getComputedStyle(el); return r.width > 0 && r.height > 0 && s.visibility !== 'hidden' && !el.closest('[hidden]') && !(el.matches('summary') ? el.parentElement?.parentElement?.closest('details:not([open])') : el.closest('details:not([open])')) } // 접힌 칸 안의 안쪽 칸 제목(summary)도 숨은 것(자기 칸의 제목만 보임)
    const name = (el: Element) => `${el.tagName.toLowerCase()} "${(el.getAttribute('aria-label') ?? el.textContent ?? '').trim().replace(/\s+/g, ' ').slice(0, 40)}"`
    // 누를 자리: 선(SVG 도형 — 구조 보기의 굽은 연결선)은 선 위의 실제 점(REACH-LINE-01 — 사각형 가운데는 선 위가 아님), 보통 조작은 사각형 안 격자.
    // REACH-RATIO-01(2026-11-22): 옛 규칙의 맹점 둘(R4_TALLY 7절) — ① 선은 9점 중 한 점만 닿아도 통과 ② 사각형은 가운데 한 점만 봄 →
    // 선은 길이 5%~95%의 19점, 사각형은 3×3 격자(1/6·1/2·5/6)로 보고, 그 조작에 닿는 점이 **절반 이상**이어야 통과. 화면·칸 밖 점은 닿지 않는 점으로 셈.
    const MIN_SHARE = 0.5
    const spots = (el: Element): [number, number][] => {
      const geo = (el instanceof SVGGeometryElement ? [el] : el instanceof SVGElement ? [...el.querySelectorAll('path, line, polyline')] : []) as SVGGeometryElement[]
      const pts: [number, number][] = []
      for (const g of geo) {
        const len = g.getTotalLength(), m = g.getScreenCTM(); if (!m || !(len > 0)) continue
        for (let k = 1; k <= 19; k++) { const q = g.getPointAtLength(len * k / 20).matrixTransform(m); pts.push([q.x, q.y]) }
      }
      if (pts.length) return pts
      const r = el.getBoundingClientRect()
      for (const fy of [1 / 6, 1 / 2, 5 / 6]) for (const fx of [1 / 6, 1 / 2, 5 / 6]) pts.push([r.left + r.width * fx, r.top + r.height * fy])
      return pts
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
      const pts = spots(el)
      let ok = 0, cover: Element | null = null
      for (const s of pts) {
        if (outside(el, s)) continue
        const at = document.elementFromPoint(s[0], s[1])
        if (!at) continue
        if (at === el || el.contains(at) || (el instanceof HTMLInputElement && el.type === 'file' && el.closest('label')?.contains(at))) { ok++; continue } // 파일 칸은 이름표가 대신 받음
        cover ??= at
      }
      if (ok >= pts.length * MIN_SHARE) return null
      const share = `${ok}/${pts.length}점`
      return cover ? `${cover.tagName.toLowerCase()}.${(cover.getAttribute('class') ?? '').slice(0, 30)} (${share})` : `누를 수 있는 점 없음 (${share})`
    }
    const els = [...root.querySelectorAll('.workstation :is(button, input, select, textarea, summary, [role=button], [role=slider], [tabindex="0"])')].filter(shown)
    const saved = new Map<Element, [number, number]>()
    for (const el of els) {
      if (clipped(el)) {
        for (let p = el.parentElement; p; p = p.parentElement) if (!saved.has(p)) saved.set(p, [p.scrollTop, p.scrollLeft])
        el.scrollIntoView({ block: 'nearest', inline: 'nearest' })
        if (clipped(el)) { out.push(`닿을 수 없음: ${name(el)}`); continue }
      }
      let by = hit(el)
      // 반쯤 잘린 조작(칸 아래 경계의 크기 조절 띠 밑 — 실측 2026-11-17 "법칙이 다른 후보 만들기")도 스크롤로 밀려 있는 것: 꺼내 본 뒤에도 가려져 있어야 '가려짐'
      if (by) { for (let p = el.parentElement; p; p = p.parentElement) if (!saved.has(p)) saved.set(p, [p.scrollTop, p.scrollLeft]); el.scrollIntoView({ block: 'nearest', inline: 'nearest' }); by = hit(el) }
      if (by) out.push(`가려짐: ${name(el)} ← ${by}`)
    }
    for (const [p, [t, l]] of saved) { p.scrollTop = t; p.scrollLeft = l }
    return out
    // REACH-RULE:END
  })
}
