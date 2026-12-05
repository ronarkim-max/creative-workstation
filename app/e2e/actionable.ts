/**
 * FX-15 7차(Codex 2차 남은 것): 페이지 안 element.click()은 Playwright Locator.click()의 조작 가능 확인(보임·켜짐·가려지지 않음)을 건너뜀.
 * 예약 알림 순간에 페이지 안에서 바로 눌러야 하는 시험(sched-worklet)이 쓰는 같은 확인을 페이지에 심는다: `__cwClickable(el)` = null(눌러도 됨) 또는 까닭.
 *  보임(크기 있음 · display/visibility) · 켜짐(disabled·aria-disabled 아님) · 가려지지 않음(가운데 점의 맨 위 요소가 그 단추이거나 그 안).
 */
import type { Page } from '@playwright/test'

export async function installClickable(page: Page) {
  const f = () => {
    type El = { getClientRects(): ArrayLike<unknown>; getBoundingClientRect(): { left: number; top: number; width: number; height: number }; contains(n: unknown): boolean; disabled?: boolean; getAttribute(n: string): string | null }
    const g = globalThis as unknown as { __cwClickable?: (el: El) => string | null; getComputedStyle(e: El): { visibility: string; display: string }; document: { elementFromPoint(x: number, y: number): unknown } }
    g.__cwClickable = (el) => {
      if (!el.getClientRects().length) return '안 보임(크기 없음)'
      const st = g.getComputedStyle(el); if (st.visibility !== 'visible' || st.display === 'none') return '안 보임(숨김)'
      if (el.disabled || el.getAttribute('aria-disabled') === 'true') return '꺼짐(disabled)'
      const r = el.getBoundingClientRect(), top = g.document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2)
      if (!top) return '화면 밖(가운데 점이 창 밖 — 먼저 화면 안으로)'
      if (!(top === el || el.contains(top))) { const t = top as { tagName?: string; className?: unknown }; return `가려짐(가운데 점의 맨 위가 다른 요소: ${t.tagName ?? '?'}${typeof t.className === 'string' && t.className ? '.' + t.className.split(' ')[0] : ''})` }
      return null
    }
  }
  await page.addInitScript(f)
  await page.evaluate(f)
}
