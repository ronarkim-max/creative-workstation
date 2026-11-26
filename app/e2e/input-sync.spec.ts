/**
 * FX-15 3차 — e2e/input-sync.ts가 '마지막 이동이 반영됨'을 증명하는지(Codex 2차 재현 시나리오). 앱 없이 작은 쪽 하나(setContent):
 * 이동마다 그 자리 값을 속성에 그리되, **앞 이동의 값이 마지막 이동 뒤에 늦게** 그려지고 마지막 이동의 값은 더 늦게 그려진다.
 * 2차 도우미(마지막 이동의 세대 뒤 속성 변화)는 앞 이동의 늦은 값으로 끝났다 — 3차(그 자리 값과 같아질 때까지)는 마지막 값을 기다린다.
 */
import { expect, test } from '@playwright/test'
import { moveAndDrawn, valueAt } from './input-sync.ts'

test('input-sync: 앞 이동의 늦은 그림으로 끝내지 않고 마지막 자리의 값까지 기다림', async ({ page }) => {
  await page.setContent(`<div id="v" data-at="" style="position:fixed;inset:0"></div><script>
    const el = document.getElementById('v'); let open = false
    addEventListener('keydown', (e) => { if (e.key === 'g') { open = true; el.dataset.at = 'G 0' } if (e.key === 'Escape') { open = false; el.dataset.at = '' } })
    // 값 = 그 자리(x)의 함수 · 30 ms 뒤 그림
    addEventListener('pointermove', (e) => { if (!open) return; const x = Math.round(e.clientX); setTimeout(() => { el.dataset.at = 'G ' + x}, 30) })
  </script>`)
  const loc = page.locator('#v')
  const begin = async () => { await page.keyboard.press('g'); await expect(loc).toHaveAttribute('data-at', 'G 0') }
  const cancel = async () => { await page.keyboard.press('Escape'); await expect(loc).toHaveAttribute('data-at', '') }
  const want = await valueAt(page, loc, 'data-at', { x: 100, y: 100 }, begin, 300, 100, cancel)
  expect(want).toBe('G 300')
  // 진짜 조작: 늦은 그리기 흉내 — 마지막 이동의 그림만 400 ms 미룸(앞 걸음 그림이 마지막 이동 뒤에 들어옴)
  await page.evaluate(() => {
    type El = { dataset: Record<string, string> }
    const g = globalThis as unknown as { document: { getElementById(id: string): El }; __hold: boolean; MutationObserver: new (f: () => void) => { observe(n: El, o: Record<string, unknown>): void }; setTimeout(f: () => void, ms: number): void }
    const el = g.document.getElementById('v')
    g.__hold = true
    new g.MutationObserver(() => { if (g.__hold && el.dataset.at === 'G 300') { g.__hold = false; el.dataset.at = 'G 225'; g.setTimeout(() => { el.dataset.at = 'G 300' }, 400) } }).observe(el, { attributes: true, attributeFilter: ['data-at'] })
  })
  await page.mouse.move(100, 100); await begin()
  const t = Date.now()
  expect(await moveAndDrawn(page, loc, 'data-at', 300, 100, want, { steps: 4 })).toBe('G 300')
  expect(Date.now() - t).toBeGreaterThan(300) // 앞 걸음 값(G 225)이 마지막 이동 뒤에 그려진 동안은 끝내지 않음
})
