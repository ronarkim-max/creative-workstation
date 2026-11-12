/**
 * R0-NOTICE-SWALLOW-01 — 앞 알림이 닫히는 순간 근처에 온 새 알림이 삼켜지지 않는다(진짜 Chromium · 진짜 앱 알림 길: 'cw-app-notice' → App → NoticeHost → sonner).
 * 고치기 전: 앞 알림의 닫힘 시계(2.6초)가 울린 뒤 0~240ms 안에 보낸 새 알림은 0~0.2초만 보이거나 아예 안 보였다(같은 sonner 칸을 지워지는 중에 다시 씀).
 * R0-STATE-FEEDBACK-01의 "실패 알림이 가끔 안 보임"이 이 창에 걸린 것이었다(그 시험의 알림은 붙이기 알림 뒤 약 2.4~2.5초에 옴).
 * 시각은 페이지 안에서 잰다(프레임마다) — 시험 쪽 대기 시간에 기대지 않음.
 */
import { expect, test } from './fixtures.ts'

const measure = (d: number, tag: string) => ({ d, tag })
test('앞 알림이 닫히는 바로 그 무렵(-20 ~ +260ms)에 온 새 알림도 제 시간(약 2.6초) 동안 보인다', { tag: '@realtime' }, async ({ page }) => {
  test.setTimeout(120_000)
  await page.goto('/?start=example')
  await expect(page.getByRole('button', { name: '명령 검색' })).toBeVisible()
  for (const { d, tag } of [-20, 0, 20, 60, 100, 140, 180, 220, 260].map((d) => measure(d, `t${d}`))) {
    const res = await page.evaluate(({ d, tag }) => new Promise<{ cSent: number; cFirst: number | null; cLast: number | null; both: number }>((resolve) => {
      type El = { textContent: string | null; getClientRects(): { length: number } }
      const g = globalThis as unknown as { document: { querySelectorAll(q: string): Iterable<El> }; dispatchEvent(e: unknown): void; CustomEvent: new (n: string, o: { detail: string }) => unknown; requestAnimationFrame(f: () => void): void }
      const A = `앞 알림 ${tag}`, C = `새 알림 ${tag}`
      const seen = { cSent: -1, cFirst: null as number | null, cLast: null as number | null, both: 0 }
      const t0 = performance.now()
      const has = (t: string) => [...g.document.querySelectorAll('[role=status]')].some((e) => (e.textContent ?? '').includes(t) && e.getClientRects().length > 0)
      const tick = () => {
        const now = performance.now() - t0, c = has(C)
        if (c) { if (seen.cFirst === null) seen.cFirst = now; seen.cLast = now; if (has(A)) seen.both++ }
        if (seen.cSent >= 0 && now > seen.cSent + 3400) { resolve(seen); return }
        g.requestAnimationFrame(tick)
      }
      g.dispatchEvent(new g.CustomEvent('cw-app-notice', { detail: A }))
      g.requestAnimationFrame(tick)
      setTimeout(() => { seen.cSent = performance.now() - t0; g.dispatchEvent(new g.CustomEvent('cw-app-notice', { detail: C })) }, 2600 + d)
    }), { d, tag })
    const shownMs = res.cFirst === null || res.cLast === null ? 0 : res.cLast - res.cFirst
    test.info().annotations.push({ type: `새 알림 +${d}ms`, description: `보인 시간 ${Math.round(shownMs)}ms · 보내고 ${res.cFirst === null ? '—' : Math.round(res.cFirst - res.cSent)}ms 뒤 나타남` })
    expect(res.cFirst, `+${d}ms에 보낸 새 알림이 한 번도 안 보임`).not.toBeNull()
    expect(res.cFirst! - res.cSent, `+${d}ms: 보낸 뒤 나타나기까지`).toBeLessThan(400)
    expect(shownMs, `+${d}ms에 보낸 새 알림이 보인 시간(정상 약 2600ms)`).toBeGreaterThan(2200)
    expect(shownMs, `+${d}ms: 닫힘 시계가 제때 닫음`).toBeLessThan(3300)
  }
})

// NOTICE-ONE-STATUS(2026-11-11): 앞 알림이 아직 떠 있을 때 새 알림이 오면(예: 연달아 두 번 뜯기) role=status는 늘 하나 —
// 고치기 전(a1707d1): 앞 알림의 칸이 사라지는 움직임 약 0.2초 동안 status가 둘이었고, "알림 하나"를 찾는 시험·화면 읽기가 둘에 걸렸다.
test('앞 알림이 떠 있는 동안 온 새 알림: 지금 알림(role=status)은 늘 하나이고, 새 알림은 제 시간 동안 보인다', { tag: '@realtime' }, async ({ page }) => {
  await page.goto('/?start=example')
  await expect(page.getByRole('button', { name: '명령 검색' })).toBeVisible()
  const res = await page.evaluate(`new Promise((resolve) => {
    const seen = { max: 0, a: 0, aFirst: null, aLast: null, c: 0, cFirst: null, cLast: null }
    const t0 = performance.now()
    const tick = () => {
      const now = performance.now() - t0
      const els = [...document.querySelectorAll('[role=status]')].filter((e) => /앞 알림 하나|새 알림 하나/.test(e.textContent || '') && e.getClientRects().length > 0)
      seen.max = Math.max(seen.max, els.length)
      if (els.some((e) => e.textContent.includes('앞 알림 하나'))) { seen.a++; if (seen.aFirst === null) seen.aFirst = now; seen.aLast = now }
      if (els.some((e) => e.textContent.includes('새 알림 하나'))) { seen.c++; if (seen.cFirst === null) seen.cFirst = now; seen.cLast = now }
      if (now > 600 + 3400) { resolve(seen); return }
      requestAnimationFrame(tick)
    }
    dispatchEvent(new CustomEvent('cw-app-notice', { detail: '앞 알림 하나' }))
    requestAnimationFrame(tick)
    setTimeout(() => dispatchEvent(new CustomEvent('cw-app-notice', { detail: '새 알림 하나' })), 600)
  })`) as { max: number; a: number; aFirst: number | null; aLast: number | null; c: number; cFirst: number | null; cLast: number | null }
  // NOTICE-FRAMES(2026-11-13): 예전 기준 "앞 알림이 5장 넘게 보임"은 장 수라서 그림이 느린 곳(묶인 앱의 소프트웨어 렌더링 — 600ms에 3~6장)에서 6번에 2번 실패했다(알림은 제대로 보임).
  // 같은 뜻을 장 수가 아니라 **보인 시간**으로: 앞 알림이 두 장 넘게, 150ms 넘게 이어 보였다(60장/초에서 예전 기준 6장 ≈ 83ms보다 엄함)
  expect(res.a, '앞 알림이 보였다').toBeGreaterThanOrEqual(2)
  expect(res.aLast! - res.aFirst!, '앞 알림이 보인 시간(정상 약 600ms)').toBeGreaterThan(150)
  expect(res.c, '새 알림이 보였다').toBeGreaterThan(5)
  expect(res.max, '같은 순간 status 알림 수').toBe(1)
  expect(res.cLast! - res.cFirst!, '새 알림이 보인 시간(정상 약 2600ms)').toBeGreaterThan(2200)
})
