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
