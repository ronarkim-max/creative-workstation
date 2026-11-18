/**
 * RACK-SEE-01(사용자 11-18 23:06 "다 잘려 있고 … 글씨가 뒤집혀 있는 거라던가 잘려가지고 일단 볼 수가 없는 게 제일 크거든"):
 * PC(배율 200%·창 안쪽 약 1429×894)에서 킥 트랙 '랙 만들기' 직후 본 결함 — 좁은 모듈에서 단추·숫자 칸 잘림, 값이 작은 스크롤 칸에 갇힘,
 * 줄 이름 세로·뒤집힘, 케이블이 단자 이름을 덮음, 단자 이름 겹침. 여러 창 크기에서 잘림 0 · 회전 0 · 케이블 끝 = 단자 중심(±2px).
 * 등급: 화면(진짜 Chromium). 실제 Windows 재실측은 아님.
 */
import { expect, test } from './fixtures.ts'
import type { Page } from '@playwright/test'

// e2e 형식 묶음(tsconfig.node)에는 DOM 형식이 없다(pk19-access와 같은 방식) — page.evaluate 안 함수는 브라우저에서 진짜 DOM으로 돈다.
type Dom = any // eslint-disable-line @typescript-eslint/no-explicit-any
declare const document: Dom, getComputedStyle: Dom, DOMMatrix: Dom, DOMPoint: Dom, CSS: Dom

async function openRack(page: Page, preset: string) {
  await page.goto('/?start=example')
  await page.getByRole('button', { name: '음악', exact: true }).click()
  await expect(page.getByRole('region', { name: '음악 편집' })).toBeVisible()
  await page.getByLabel('새 트랙 종류').selectOption({ label: preset })
  await page.getByRole('button', { name: '트랙 추가' }).click()
  const name = await page.evaluate(() => { const t = (globalThis as unknown as { __cwMusic: { transport: { current: { tracks: { name: string }[] } | null } } }).__cwMusic.transport.current!.tracks; return t[t.length - 1]!.name })
  await page.getByRole('button', { name: `${name} 랙 만들기` }).click()
  await expect(page.getByRole('region', { name: `${name} 랙` })).toBeVisible()
  // 단자 둘을 이어 케이블이 생기게(케이블 끝 검사용) — 첫 모듈의 첫 출력 → 마지막 모듈의 첫 입력
  return name
}

/** 모듈마다: 안쪽 요소가 모듈 상자를 넘거나 스스로 잘리는지(가로) · 회전된 글씨 · 단자 이름 겹침 */
const problems = (page: Page) => page.evaluate(() => {
  const out: string[] = []
  const panels = [...document.querySelectorAll('.rack-panel')]
  for (const p of panels) {
    const name = p.getAttribute('aria-label') ?? '?', box = p.getBoundingClientRect()
    if (p.scrollWidth > p.clientWidth + 1) out.push(`${name}: 가로로 넘침 ${p.scrollWidth}>${p.clientWidth}`)
    for (const el of p.querySelectorAll('button, input, select, label, strong, small, .rack-jack-label')) {
      if (el.closest('[hidden]') || el.offsetParent === null) continue
      const r = el.getBoundingClientRect()
      if (r.width === 0) continue
      if (r.left < box.left - 1 || r.right > box.right + 1) out.push(`${name}: ${el.tagName.toLowerCase()} "${(el.getAttribute('aria-label') ?? el.textContent ?? '').slice(0, 24)}" 상자 밖`)
      if (el.scrollWidth > el.clientWidth + 1 && !el.classList.contains('rack-jack-label') && el.tagName !== 'SELECT' && el.tagName !== 'INPUT') out.push(`${name}: "${(el.textContent ?? '').slice(0, 24)}" 잘림`)
    }
    // 값 칸이 작은 스크롤 칸에 갇혔는가
    const params = p.querySelector('.rack-params')
    if (params && params.scrollHeight > params.clientHeight + 1) out.push(`${name}: 값 칸이 스크롤 안에 갇힘 ${params.scrollHeight}>${params.clientHeight}`)
    // 단자 이름 겹침
    const labels = [...p.querySelectorAll('.rack-jack-label')].map((l) => l.getBoundingClientRect())
    for (let i = 0; i < labels.length; i++) for (let j = i + 1; j < labels.length; j++) {
      const a = labels[i]!, b = labels[j]!
      if (a.left < b.right - 0.5 && b.left < a.right - 0.5 && a.top < b.bottom - 0.5 && b.top < a.bottom - 0.5) { out.push(`${name}: 단자 이름 ${i}·${j} 겹침`); break }
    }
  }
  // 글씨 회전·세로 쓰기
  for (const el of document.querySelectorAll('.rack-shell, .rack-shell *')) {
    for (const pseudo of [null, '::before'] as const) {
      const cs = getComputedStyle(el, pseudo)
      if (pseudo && (cs.content === 'none' || cs.content === 'normal')) continue
      if (cs.writingMode !== 'horizontal-tb') out.push(`세로 글씨: ${el.className}${pseudo ?? ''}`)
      if (cs.transform !== 'none' && !el.classList.contains('rack-inner')) { const m = new DOMMatrix(cs.transform); if (Math.abs(m.b) > 1e-6 || Math.abs(m.c) > 1e-6) out.push(`돌아간 글씨: ${el.className}${pseudo ?? ''}`) }
    }
  }
  return { out, panels: panels.length }
})

/** 케이블 시작·끝 = 단자 중심(화면 좌표, ±2px) */
const cableEnds = (page: Page) => page.evaluate(() => {
  const bad: string[] = []; let n = 0
  const svg = document.querySelector('.rack-cables')
  if (!svg) return { n, bad: ['케이블 그림 없음'] }
  const rack = (globalThis as unknown as { __cwMusic: { transport: { current: { tracks: { rack?: { cables: { id: string; from: { m: string; p: string }; to: { m: string; p: string } }[] } }[] } } } }).__cwMusic.transport.current.tracks.flatMap((t) => t.rack?.cables ?? [])
  for (const c of rack) {
    const g = svg.querySelector(`[data-cable="${c.id}"]`); if (!g) continue
    const path = g.querySelector('path:last-child')!, len = path.getTotalLength(), m = path.getScreenCTM()!
    const at = (t: number) => { const q = path.getPointAtLength(t); return new DOMPoint(q.x, q.y).matrixTransform(m) }
    const center = (k: string) => { const r = document.querySelector(`[data-jack="${CSS.escape(k)}"]`)!.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 } }
    for (const [pt, k] of [[at(0), `${c.from.m}|out|${c.from.p}`], [at(len), `${c.to.m}|in|${c.to.p}`]] as const) {
      const j = center(k); n++
      if (Math.hypot(pt.x - j.x, pt.y - j.y) > 2) bad.push(`${c.id} ${k}: ${Math.hypot(pt.x - j.x, pt.y - j.y).toFixed(1)}px`)
    }
  }
  return { n, bad }
})

for (const [w, h, scale] of [[1429, 894, 2], [1920, 1080, 1], [947, 640, 1]] as const) {
  test.describe(`RACK-SEE-01 ${w}×${h} @${scale}`, () => {
    test.use({ deviceScaleFactor: scale, viewport: { width: w, height: h } })
    for (const preset of ['킥(원샷)', 'FM 베이스'] as const) {
      test(`${preset} 랙: 잘림·회전·겹침 0 · 케이블 끝 = 단자 중심`, async ({ page }) => {
        await openRack(page, preset)
        await page.waitForTimeout(300)
        const p = await problems(page)
        expect(p.panels).toBeGreaterThan(0)
        expect(p.out).toEqual([])
        const c = await cableEnds(page)
        expect(c.bad).toEqual([])
        await page.screenshot({ path: `test-results/rack-see-${preset === 'FM 베이스' ? 'fm' : 'kick'}-${w}x${h}@${scale}.png` })
      })
    }
  })
}
