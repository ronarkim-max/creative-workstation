import type { Page } from '@playwright/test'
/** UX-R5-02: 자주 안 쓰는 조작은 ⋯ 칸 안 — 사람처럼 ⋯을 눌러 연다(이미 열려 있으면 그대로) */
export async function openMore(page: Page, label = '음악 더 보기') {
  const b = page.getByRole('button', { name: label, exact: true })
  if ((await b.getAttribute('aria-expanded')) !== 'true') await b.click()
}
