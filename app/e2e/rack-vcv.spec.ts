/**
 * CARDINAL-RACK-01 화면: 랙을 VCV Rack·Cardinal 패치 모양(patch.json)으로 내보내고, 고친 파일을 다시 읽으면 랙이 바뀌고(남의 모듈은 빼고 알림),
 * 실행 취소 한 번으로 돌아옴. 진짜 Chromium · 앱 화면 그대로.
 */
import { expect, test } from './fixtures.ts'
import type { Page } from '@playwright/test'
import { openMore } from './ui-helpers.ts'

type Rack = { modules: { id: string; type: string }[]; cables: { id: string }[] }
const rackOf = (page: Page) => page.evaluate(() => { const t = (globalThis as unknown as { __cwMusic: { transport: { current: { tracks: { name: string; rack?: unknown }[] } | null } } }).__cwMusic.transport; return t.current!.tracks.find((x) => x.name === 'FM 베이스')!.rack }) as Promise<Rack>

test('랙 patch.json 내보내기 → 고친 파일 읽기(남의 모듈은 빼고 알림) → 실행 취소', async ({ page }) => {
  await page.goto('/?start=example')
  await page.getByRole('button', { name: '음악', exact: true }).click()
  await page.getByLabel('새 트랙 종류').selectOption({ label: 'FM 베이스' }); await page.getByRole('button', { name: '트랙 추가' }).click()
  await page.getByRole('button', { name: 'FM 베이스 1번 스텝: 끔' }).click()
  await page.getByRole('button', { name: 'FM 베이스 랙 만들기' }).click()
  await expect(page.getByRole('region', { name: 'FM 베이스 랙' })).toBeVisible()
  await page.getByRole('button', { name: '재생' }).click() // 처리기·현재 작품 열기(rackOf가 읽음)
  await expect.poll(async () => (await rackOf(page))?.cables.length ?? 0).toBeGreaterThan(0)
  const before = await rackOf(page)
  // 내려받기 글은 cardinal-track.spec과 같이 createObjectURL로 잡음(헤드리스 셸은 blob 내려받기 이름을 'download'로 줌)
  await page.evaluate(`(() => { globalThis.__cwBlobs = []; const make = URL.createObjectURL.bind(URL); URL.createObjectURL = (b) => { globalThis.__cwBlobs.push(b); return make(b) } })()`)
  await openMore(page, '랙 더 보기')
  await page.getByRole('button', { name: '랙 patch.json 내보내기' }).click()
  await page.waitForFunction('globalThis.__cwBlobs.length >= 1')
  const v = JSON.parse(await page.evaluate(`globalThis.__cwBlobs[0].text()`) as string)
  await expect(page.getByText(/랙을 patch\.json으로 내보냈어요/)).toBeVisible()
  expect(v.modules.length).toBe(before.modules.length); expect(v.cables.length).toBe(before.cables.length)
  expect(v.modules.every((m: { plugin: string }) => m.plugin === 'CreativeWorkstation')).toBe(true)
  // 고침: 케이블 하나 빼고 · 남의 모듈(Fundamental VCO) 하나 더함
  v.cables.pop(); v.modules.push({ id: 999, plugin: 'Fundamental', model: 'VCO', version: '2.0.0', params: [], pos: [0, 0] })
  await page.getByLabel('patch.json 파일').setInputFiles({ name: 'edited.patch.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(v)) })
  await expect(page.getByText(/patch\.json 읽음 — .*우리 것이 아니라 뺌: 모듈 1/)).toBeVisible()
  await expect.poll(async () => (await rackOf(page)).cables.length).toBe(before.cables.length - 1)
  await page.getByRole('button', { name: '음악 실행 취소' }).click()
  await expect.poll(async () => (await rackOf(page)).cables.length).toBe(before.cables.length)
})
