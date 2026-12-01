/** FX-15 7차: e2e/actionable.ts — 페이지 안 클릭 전 조작 가능 확인이 숨김·꺼짐·가려짐을 거르는지(앱 없이 작은 쪽). */
import { expect, test } from '@playwright/test'
import { installClickable } from './actionable.ts'

test('페이지 안 클릭 전 확인: 보임·켜짐·가려지지 않음 — element.click()은 셋 다 그냥 누름(재현)', async ({ page }) => {
  await page.setContent(`<button id="ok">ok</button><button id="off" disabled>off</button><button id="hid" style="display:none">hid</button>
    <button id="under" style="position:absolute;left:200px;top:200px">under</button><div style="position:absolute;left:190px;top:190px;width:200px;height:80px;background:#000"></div>
    <button id="aria" aria-disabled="true">aria</button><script>window.hits=[];document.querySelectorAll('button').forEach(b=>b.addEventListener('click',()=>hits.push(b.id)))</script>`)
  await installClickable(page)
  const r = await page.evaluate(() => {
    const g = globalThis as unknown as { __cwClickable(el: unknown): string | null; document: { getElementById(id: string): { click(): void } }; hits: string[] }
    const out: Record<string, string | null> = {}
    for (const id of ['ok', 'off', 'hid', 'under', 'aria']) out[id] = g.__cwClickable(g.document.getElementById(id))
    for (const id of ['hid', 'under', 'aria']) g.document.getElementById(id).click() // 확인 없이 element.click()이면 눌림
    return { out, hits: g.hits }
  })
  expect(r.out).toEqual({ ok: null, off: '꺼짐(disabled)', hid: '안 보임(크기 없음)', under: '가려짐(가운데 점의 맨 위가 다른 요소: DIV)', aria: '꺼짐(disabled)' })
  expect(r.hits).toEqual(['hid', 'under', 'aria']) // 재현: 확인 없는 element.click()은 숨김·가려짐·aria 꺼짐 단추도 누름
})
