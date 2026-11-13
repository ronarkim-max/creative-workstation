/**
 * R0-NOTICE-SWALLOW-01 — 앞 알림이 닫히는 순간 근처에 온 새 알림이 삼켜지지 않는다(진짜 Chromium · 진짜 앱 알림 길: 'cw-app-notice' → App → NoticeHost → sonner).
 * 고치기 전: 앞 알림의 닫힘 시계(2.6초)가 울린 뒤 0~240ms 안에 보낸 새 알림은 0~0.2초만 보이거나 아예 안 보였다(같은 sonner 칸을 지워지는 중에 다시 씀).
 * R0-STATE-FEEDBACK-01의 "실패 알림이 가끔 안 보임"이 이 창에 걸린 것이었다(그 시험의 알림은 붙이기 알림 뒤 약 2.4~2.5초에 옴).
 * 시각은 페이지 안에서 잰다(프레임마다) — 시험 쪽 대기 시간에 기대지 않음.
 */
import { expect, test } from './fixtures.ts'
import { expectNoNotice } from './wait.ts'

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

// NOTICE-QUEUE-01(사용자 결정 2026-11-11 "기능으로"): 겹쳐 온 서로 다른 알림은 같은 자리에서 차례로 — 하나도 빠지지 않는다.
// texts를 같은 순간에 한꺼번에 보내고, 화면의 "지금 알림"(role=status)을 프레임마다 읽어 [글, 보인 ms]의 차례를 돌려준다.
const sentAtOnce = (page: import('@playwright/test').Page, texts: string[], watchMs: number) => page.evaluate(`new Promise((resolve) => {
  const texts = ${JSON.stringify(texts)}, runs = []
  const t0 = performance.now(); let last = t0, max = 0
  const tick = () => {
    const now = performance.now(), dt = now - last; last = now
    const els = [...document.querySelectorAll('[role=status]')].filter((e) => e.classList.contains('loop-toast') && e.getClientRects().length > 0)
    max = Math.max(max, els.length)
    const text = els[0] ? [...els[0].childNodes].filter((c) => c.nodeType === 3).map((c) => c.textContent).join('') : null
    if (text) { const top = runs[runs.length - 1]; if (top && top[0] === text) top[1] += dt; else runs.push([text, 0]) }
    if (now - t0 > ${watchMs}) { resolve({ max, runs: runs.map(([t, ms]) => [t, Math.round(ms)]) }); return }
    requestAnimationFrame(tick)
  }
  for (const t of texts) dispatchEvent(new CustomEvent('cw-app-notice', { detail: t }))
  requestAnimationFrame(tick)
})`) as Promise<{ max: number; runs: [string, number][] }>

test('같은 순간에 온 서로 다른 알림 셋: 온 순서대로 같은 자리에 하나씩 모두 보인다(전에는 마지막 것만 보였다)', { tag: '@realtime' }, async ({ page }) => {
  await page.goto('/?start=example')
  await expect(page.getByRole('button', { name: '명령 검색' })).toBeVisible()
  const res = await sentAtOnce(page, ['첫째 일이 됐어요', '둘째 일이 됐어요', '셋째 일이 됐어요'], 5600)
  expect(res.runs.map((r) => r[0])).toEqual(['첫째 일이 됐어요', '둘째 일이 됐어요', '셋째 일이 됐어요'])
  expect(res.max, '같은 순간 status 알림 수').toBe(1)
  expect(res.runs[0]![1], '첫째가 보인 시간(약 1000ms — 뜨는 움직임만큼 덜 잡힘)').toBeGreaterThan(650)
  expect(res.runs[1]![1], '둘째가 보인 시간(약 1000ms)').toBeGreaterThan(650)
  expect(res.runs[2]![1], '마지막 알림은 제 시간(약 2600ms)').toBeGreaterThan(2200)
})

test('같은 글·넘침: 같은 글이 연달아 와도 온 만큼 차례로 보이고(서로 다른 일), 줄이 넘치면 가장 오래 기다린 것부터 버리고 최신 것은 남는다', { tag: '@realtime' }, async ({ page }) => {
  test.setTimeout(60_000)
  await page.goto('/?start=example')
  await expect(page.getByRole('button', { name: '명령 검색' })).toBeVisible()
  // 같은 글 셋 = 1초 + 1초 + 제 시간 2.6초(합쳐서 한 번만 보이면 약 2.6초에 끝난다 — NOTICE-QUEUE-02 전의 동작)
  const same = await sentAtOnce(page, ['같은 일이 됐어요', '같은 일이 됐어요', '같은 일이 됐어요'], 5600)
  expect(same.runs.map((r) => r[0])).toEqual(['같은 일이 됐어요'])
  expect(same.runs[0]![1], '세 번이 이어 보인 시간(약 4600ms)').toBeGreaterThan(3900)
  expect(same.max).toBe(1)
  await expect(page.locator('.loop-toast')).toHaveCount(0)
  // 열 개가 한꺼번에: 지금 알림 1 + 기다리는 줄 6 = 일곱 개가 보이고, 가장 오래 기다린 2~4번이 빠진다(1번은 이미 보이는 중)
  const many = await sentAtOnce(page, Array.from({ length: 10 }, (_, i) => `일 ${i + 1}번`), 13_000)
  expect(many.runs.map((r) => r[0])).toEqual(['일 1번', '일 5번', '일 6번', '일 7번', '일 8번', '일 9번', '일 10번'])
  expect(many.max).toBe(1)
})

test('줄에 서 있는 알림도 "없다" 확인에 걸린다: 앞 알림 뒤에서 기다리는 글이 <html data-notice-line>에 보인다', { tag: '@realtime' }, async ({ page }) => {
  await page.goto('/?start=example')
  await expect(page.getByRole('button', { name: '명령 검색' })).toBeVisible()
  await expectNoNotice(page, '나오면 안 되는 글')
  await page.evaluate(`dispatchEvent(new CustomEvent('cw-app-notice', { detail: '앞 알림' })); dispatchEvent(new CustomEvent('cw-app-notice', { detail: '나오면 안 되는 글' }))`)
  // 이 순간 화면에는 '앞 알림'만 보인다 — 보이는 것만 보던 확인은 여기서 "없음"으로 지나쳤다
  await expect.poll(async () => page.locator('html').getAttribute('data-notice-line')).toBe(JSON.stringify(['앞 알림', '나오면 안 되는 글']))
  expect(await page.getByRole('status').filter({ hasText: '나오면 안 되는 글' }).count()).toBe(0)
  await expect(expectNoNotice(page, '나오면 안 되는 글')).rejects.toThrow(/알림 줄/)
  // 다 지나가면 값도 비워진다
  await expect(page.locator('html')).not.toHaveAttribute('data-notice-line', /.+/, { timeout: 8000 })
})


// NOTICE-INLINE(사용자 결정 2026-11-13 "기존 코드 수정으로"): 알림은 아래 설명 줄 안의 자기 자리에 들어가 조작 칸을 덮지 않고, 뜨고 사라질 때 화면 배치를 1px도 밀지 않는다
// (처음 고쳤을 때 줄 높이가 4px 늘어 결과 화면이 줄었고, 끌어서 조절하기의 값이 0.7 → 0.7005로 어긋났다 — sim.spec CW-805가 잡음).
test('NOTICE-INLINE: 알림(짧은 것 · 되돌리기 단추 있는 아주 긴 것)이 떠도 결과 화면·설명 줄 크기가 그대로이고, 알림은 설명 줄 안에 있으며 양옆 단추를 밀어내지 않는다', async ({ page }) => {
  for (const [w, h] of [[1100, 700], [1440, 900]] as const) {
    await page.setViewportSize({ width: w, height: h }); await page.goto('/?start=example')
    await expect(page.getByRole('button', { name: '명령 검색' })).toBeVisible()
    const size = () => page.evaluate(`(() => { const r = (q) => { const b = document.querySelector(q).getBoundingClientRect(); return [b.left, b.top, b.width, b.height].map((v) => Math.round(v * 100) / 100).join(',') }; return [r('[data-testid=clean-result-canvas]'), r('.manual-panel'), r('.manual-heading button:last-child')].join(' | ') })()`) as Promise<string>
    const before = await size()
    for (const text of ['짧은 알림', `undo:${'아주 긴 알림 '.repeat(40)}`]) {
      await page.evaluate(`dispatchEvent(new CustomEvent('cw-app-notice', { detail: ${JSON.stringify(text)} }))`)
      const toast = page.locator('.loop-toast[role=status]', { hasText: text.replace('undo:', '').slice(0, 5) })
      await expect(toast).toBeVisible()
      expect(await size(), `${w}×${h} 알림이 뜬 동안`).toBe(before)
      const inside = await page.evaluate(`(() => { const t = document.querySelector('.loop-toast[role=status]').getBoundingClientRect(), m = document.querySelector('.manual-heading').getBoundingClientRect(), last = document.querySelector('.manual-heading button:last-child').getBoundingClientRect(); return t.top >= m.top - 0.5 && t.bottom <= m.bottom + 0.5 && t.right <= last.left + 0.5 && t.left >= m.left })()`)
      expect(inside, `${w}×${h} 알림이 설명 줄 안`).toBe(true)
    }
  }
})
