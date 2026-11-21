/**
 * ARRANGE-01(사용자 2026-11-21 15:27 "진짜 에이블톤 같은 시퀀서로 무한히 길게") — 편곡 보기를 진짜 앱 화면에서. 진짜 Chromium · 진짜 Web Audio(가짜 출력) · 앱 처리기.
 * 판정은 작품 데이터(track.arr)와 처리기가 보고한 실제 적용 — 귀가 아님(청취는 사용자 요청 표).
 */
import { expect, test } from './fixtures.ts'
import type { Page } from '@playwright/test'

const BAR = 15360
interface Clip { id: string; start: number; length: number; loop: boolean; from?: number; steps?: { steps: { state: string }[] }; midi?: unknown }
interface Music { loop?: { from: number; to: number }; tracks: { id: string; name: string; steps: { state: string }[]; arr?: Clip[] }[] }
interface Sent { tick: number; kind: string; track: string; clip?: string }
const probe = (page: Page) => page.evaluate(() => {
  const t = (globalThis as unknown as { __cwMusic: { transport: { applied: { target: number }[]; missed: unknown[]; sent: Sent[]; state: string; current: Music | null; heardTick(): number } } }).__cwMusic.transport
  return { applied: t.applied.length, missed: t.missed.length, sent: t.sent.slice(), state: t.state, music: t.current, heard: t.state === 'playing' ? t.heardTick() : -1 }
})
const arr = async (page: Page, i = 0) => (await probe(page)).music!.tracks[i]!.arr
async function start(page: Page) { await page.goto('/?start=example'); await page.getByRole('button', { name: '음악', exact: true }).click(); await expect(page.getByRole('region', { name: '음악 편집' })).toBeVisible() }
async function addTrack(page: Page, preset: string) { await page.getByLabel('새 트랙 종류').selectOption({ label: preset }); await page.getByRole('button', { name: '트랙 추가' }).click() }
const cell = (page: Page, track: string, i: number) => page.getByRole('button', { name: new RegExp(`^${track} ${i}번 스텝:`) })
const clips = (page: Page) => page.locator('[data-arr-clip]')
const lane = (page: Page, name: string) => page.getByLabel(`${name} 클립 줄`)
/** 줄의 n번째 마디(0부터) 한가운데 x */
async function barX(page: Page, name: string, bar: number) { const b = (await lane(page, name).boundingBox())!; const px = Number(await page.locator('.arr').getAttribute('data-bar-px')); return { x: b.x + (bar + 0.5) * px, y: b.y + b.height / 2, px } }

test('ARRANGE-01 편곡 보기: 옛 방식 줄 → 편곡 시작 · 새 클립 · 옮기기 · 복제(Ctrl+D) · 길이 · 지우기 · 실행 취소 — 클립 내용은 아래 스텝 그리드에서(다른 클립은 그대로)', async ({ page }, info) => {
  await start(page)
  await addTrack(page, '킥(원샷)')
  await cell(page, '킥', 1).click()
  // 편곡 전: 끝없이 되풀이 한 줄(옛 방식 그대로 — 작품에 arr 없음)
  await expect(page.getByTestId('arr-forever')).toBeVisible()
  expect(await arr(page)).toBeUndefined()
  await page.getByTestId('arr-forever').dblclick()
  await expect(clips(page)).toHaveCount(1)
  expect((await arr(page))!.map((c) => [c.start / BAR, c.length / BAR, !!c.steps])).toEqual([[0, 4, false]]) // 0에 연결 클립 하나(기본 패턴을 같이 씀)
  // 빈 곳(6번째 마디) 두 번 누르기 = 새 클립(자기 내용 · 꺼진 스텝)
  const p6 = await barX(page, '킥', 5)
  await page.mouse.dblclick(p6.x, p6.y)
  await expect(clips(page)).toHaveCount(2)
  let a = (await arr(page))!
  expect([a[1]!.start / BAR, a[1]!.length / BAR, a[1]!.steps!.steps.every((s) => s.state === 'off')]).toEqual([5, 1, true])
  // 새 클립이 골라져 있고 아래 줄은 그 클립의 내용 — 3번 스텝을 켜면 클립에만 들어감(기본 패턴·다른 클립은 그대로)
  await expect(page.getByTestId('arr-detail')).toContainText('킥')
  await expect(cell(page, '킥', 1)).toHaveAttribute('aria-pressed', 'false')
  await cell(page, '킥', 3).click()
  const m1 = (await probe(page)).music!
  expect(m1.tracks[0]!.arr![1]!.steps!.steps.map((s) => s.state).slice(0, 4)).toEqual(['off', 'off', 'on', 'off'])
  expect(m1.tracks[0]!.steps.map((s) => s.state).slice(0, 4)).toEqual(['on', 'off', 'off', 'off'])
  // 끌어서 옮기기: 6번째 → 9번째 마디(맞춤 = 마디)
  await page.mouse.move(p6.x, p6.y); await page.mouse.down(); await page.mouse.move(p6.x + 3 * p6.px, p6.y, { steps: 6 }); await page.mouse.up()
  await expect.poll(async () => (await arr(page))![1]!.start / BAR).toBe(8)
  // Ctrl+D = 바로 뒤에 복제(내용 사본 — 새 ID)
  await clips(page).nth(1).focus(); await page.keyboard.press('Control+d')
  await expect(clips(page)).toHaveCount(3)
  a = (await arr(page))!
  expect(a.map((c) => c.start / BAR)).toEqual([0, 8, 9]); expect(a[2]!.steps!.steps[2]!.state).toBe('on'); expect(a[2]!.id).not.toBe(a[1]!.id)
  // Shift+→ = 길이 한 칸(마디) 늘리기 · 길이 제한 없음: 40번째 마디로 옮겨도 됨(눈금이 따라 늘어남)
  await page.keyboard.press('Shift+ArrowRight')
  await expect.poll(async () => (await arr(page))![2]!.length / BAR).toBe(2)
  for (let i = 0; i < 30; i++) await page.keyboard.press('ArrowRight')
  await expect.poll(async () => (await arr(page))![2]!.start / BAR).toBe(39)
  await expect(page.locator('.arr')).toHaveAttribute('data-end-tick', String(41 * BAR))
  expect(Number(await page.locator('.arr').getAttribute('data-bars'))).toBeGreaterThanOrEqual(49)
  await page.screenshot({ path: info.outputPath('arrange.png') })
  // 지우기 · 실행 취소 한 칸씩
  await page.keyboard.press('Delete')
  await expect(clips(page)).toHaveCount(2)
  await page.keyboard.press('Control+z')
  await expect(clips(page)).toHaveCount(3)
  expect((await arr(page))![2]!.start / BAR).toBe(39)
  // 키보드 길: '+ 클립' 단추 = 재생 위치(1.1)에 새 클립 — 그 자리의 클립은 비켜남(나중에 놓는 것이 이김)
  await page.getByRole('button', { name: '새 클립' }).click()
  await expect(clips(page)).toHaveCount(4)
  expect((await arr(page))!.map((c) => [c.start / BAR, c.length / BAR, !!c.steps])).toEqual([[0, 1, true], [1, 3, false], [8, 1, true], [39, 2, true]])
})

test('@realtime ARRANGE-01 재생: 눈금자로 39번째 마디로 가서 재생 → 40번째 마디의 클립이 실제로 울림(16마디를 넘어서) · 클립 밖은 조용 · 재생 위치에서 자르기 · 되풀이 구간', async ({ page }) => {
  await start(page)
  await addTrack(page, '킥(원샷)')
  await cell(page, '킥', 1).click(); await cell(page, '킥', 9).click()
  await page.getByTestId('arr-forever').dblclick()
  await clips(page).first().focus()
  for (let i = 0; i < 39; i++) await page.keyboard.press('ArrowRight') // 0–4마디 클립을 39마디 뒤로
  await expect.poll(async () => (await arr(page))![0]!.start / BAR).toBe(39)
  // 눈금자: Home → 왼·오른 화살표로 재생 위치(맞춤 = 마디)
  const ruler = page.getByRole('slider', { name: '시간 눈금자' })
  await ruler.focus(); await page.keyboard.press('Home')
  for (let i = 0; i < 38; i++) await page.keyboard.press('ArrowRight')
  await expect(page.getByLabel('재생 위치', { exact: true })).toHaveText('39.1')
  await page.getByLabel('BPM', { exact: true }).fill('240')
  await page.getByRole('button', { name: '재생' }).click()
  // 39번째 마디(클립 밖)는 조용 · 40번째 마디부터 킥이 실제로 울림
  await expect.poll(async () => { const q = await probe(page); return q.applied >= 2 && q.heard > 40.5 * BAR }, { timeout: 20000 }).toBe(true)
  const q = await probe(page)
  const ons = q.sent.filter((e) => e.kind === 'on')
  expect(q.missed).toBe(0)
  expect(ons.length).toBeGreaterThanOrEqual(2)
  expect(Math.min(...ons.map((e) => e.tick))).toBe(39 * BAR) // 그 앞(38·39마디째 = 클립 밖)에는 음이 없음
  expect(ons.every((e) => e.tick >= 39 * BAR && e.tick < 43 * BAR && (e.tick - 39 * BAR) % (BAR / 2) === 0)).toBe(true)
  // 재생 위치 선이 따라감
  expect(Number(await page.getByTestId('arr-playhead').getAttribute('data-tick'))).toBeGreaterThan(39 * BAR)
  await page.getByRole('button', { name: '정지' }).click()
  // 자르기: 재생 위치를 41번째 마디로 → Ctrl+E
  await ruler.focus(); await page.keyboard.press('ArrowRight'); await page.keyboard.press('ArrowRight')
  await expect(page.getByLabel('재생 위치', { exact: true })).toHaveText('41.1')
  await clips(page).first().focus(); await page.keyboard.press('Control+e')
  await expect(clips(page)).toHaveCount(2)
  expect((await arr(page))!.map((c) => [c.start / BAR, c.length / BAR, (c.from ?? 0) / BAR])).toEqual([[39, 1, 0], [40, 3, 1]])
  // 되풀이 구간: 고른 클립(뒤 조각 40–43) → 구간 단추 · 재생하면 구간 끝에서 처음으로 돌아옴
  await clips(page).nth(1).click()
  await page.getByRole('button', { name: '되풀이 구간' }).click()
  await expect(page.getByTestId('arr-loop')).toBeVisible()
  expect((await probe(page)).music!.loop).toEqual({ from: 40 * BAR, to: 43 * BAR })
  await page.keyboard.press('Control+z')
  expect((await probe(page)).music!.loop).toBeUndefined()
})
