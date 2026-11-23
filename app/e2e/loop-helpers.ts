import type { Page } from '@playwright/test'
import { expect } from './fixtures.ts'

/** loop-*.spec.ts가 같이 쓰는 도우미(예전 loop.spec.ts 맨 위에 있던 것 그대로 — STRUCT-WIRING-01). */

/** LIB-STORE-Q: 라이브러리는 이제 브라우저에선 IndexedDB(데스크톱은 파일)에 있다 — 시험이 저장된 것을 읽는 곳 */
export const storedLibrary = (page: Page) => page.evaluate(`new Promise((resolve) => {
  const r = indexedDB.open('cw-library', 1)
  r.onupgradeneeded = () => { r.result.createObjectStore('kv') }
  r.onsuccess = () => { const q = r.result.transaction('kv').objectStore('kv').get('library.v1'); q.onsuccess = () => resolve(typeof q.result === 'string' ? q.result : null); q.onerror = () => resolve(null) }
  r.onerror = () => resolve(null)
})`) as Promise<string | null>

/** 결과 화면에서 넓게 끌어 입자 여러 개를 고른다(시간이 흘러도 영역 안에는 늘 입자가 있다). */
export async function dragPick(page: Page, shift = false, from = [40, 40], to = [260, 220]) {
  const box = (await page.getByTestId('clean-result-canvas').boundingBox())!
  if (shift) await page.keyboard.down('Shift')
  await page.mouse.move(box.x + from[0]!, box.y + from[1]!); await page.mouse.down()
  await page.mouse.move(box.x + (from[0]! + to[0]!) / 2, box.y + (from[1]! + to[1]!) / 2, { steps: 4 })
  await page.mouse.move(box.x + to[0]!, box.y + to[1]!, { steps: 4 }); await page.mouse.up()
  if (shift) await page.keyboard.up('Shift')
}
/** 물체를 골라 뜯는다(라이브러리에 하나 생긴다). */
export async function tearSomething(page: Page) {
  await dragPick(page)
  await expect(page.getByRole('complementary', { name: '고른 물체' })).toBeVisible()
  await page.getByRole('complementary', { name: '고른 물체' }).getByRole('button', { name: /^뜯기/ }).click()
  await expect(page.getByRole('status').filter({ hasText: '뜯었어요' })).toBeVisible()
}
