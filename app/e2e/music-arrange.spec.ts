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

// ARRANGE-2(사용자 2026-11-21 19:09 "아직 안된것 일단 구현하고"): 앞 자르기 · 트랙 사이 끌기 · 여러 클립 · 편곡 길이 오토메이션 — 진짜 앱 화면에서 끌기·글쇠로.
test('ARRANGE-2 왼쪽 끝 끌기 = 앞 자르기(끝은 그대로 · from이 따라감) · 다른 트랙 줄로 끌기 = 트랙 사이 옮기기 · Ctrl+누르기로 여러 개 골라 같이 옮기고 지움 · 실행 취소', async ({ page }, info) => {
  await start(page)
  await addTrack(page, '킥(원샷)'); await addTrack(page, '햇(원샷)')
  await cell(page, '킥', 1).click()
  await page.getByTestId('arr-forever').first().dblclick() // 킥: 0에 4마디 연결 클립
  await expect(clips(page)).toHaveCount(1)
  // 앞 자르기: 왼쪽 끝을 한 마디 오른쪽으로
  const b0 = (await clips(page).first().boundingBox())!, px = Number(await page.locator('.arr').getAttribute('data-bar-px'))
  await page.mouse.move(b0.x + 2, b0.y + b0.height / 2); await page.mouse.down(); await page.mouse.move(b0.x + 2 + px, b0.y + b0.height / 2, { steps: 5 }); await page.mouse.up()
  await expect.poll(async () => { const c = (await arr(page))![0]!; return [c.start / BAR, c.length / BAR, (c.from ?? 0) / BAR] }).toEqual([1, 3, 1])
  // Alt+← = 글쇠로 다시 앞으로(원래대로 — from 칸이 사라짐)
  await clips(page).first().focus(); await page.keyboard.press('Alt+ArrowLeft')
  await expect.poll(async () => { const c = (await arr(page))![0]!; return [c.start / BAR, c.length / BAR, c.from ?? null] }).toEqual([0, 4, null])
  // 새 클립 둘(6·8번째 마디) — 그중 하나를 햇 줄로 끌어 옮김(햇은 편곡 전 → 편곡이 시작되고 그 되풀이는 연결 클립으로 남음)
  const p6 = await barX(page, '킥', 5); await page.mouse.dblclick(p6.x, p6.y)
  const p8 = await barX(page, '킥', 7); await page.mouse.dblclick(p8.x, p8.y)
  await expect(clips(page)).toHaveCount(3)
  const hat = await barX(page, '햇', 7)
  await page.mouse.move(p8.x, p8.y); await page.mouse.down(); await page.mouse.move(p8.x, (p8.y + hat.y) / 2, { steps: 3 }); await page.mouse.move(hat.x + px, hat.y, { steps: 4 })
  await expect(page.getByTestId('arr-drop')).toBeVisible() // 놓일 자리 미리 보기
  await page.screenshot({ path: info.outputPath('arrange2-drag.png') })
  await page.mouse.up()
  await expect.poll(async () => (await arr(page, 0))!.map((c) => c.start / BAR)).toEqual([0, 5])
  expect((await arr(page, 1))!.map((c) => [c.start / BAR, c.length / BAR, !!c.steps])).toEqual([[0, 8, false], [8, 1, true]])
  // Alt+↑ = 글쇠로 다시 킥 줄로
  await page.keyboard.press('Alt+ArrowUp')
  await expect.poll(async () => (await arr(page, 0))!.map((c) => c.start / BAR)).toEqual([0, 5, 8])
  // 여러 클립: 6번째 마디 클립을 누르고 Ctrl+누르기로 9번째 마디 클립을 더함 → → 한 번에 같이 옮김 → Delete로 같이 지움
  await clips(page).nth(1).click(); await clips(page).nth(2).click({ modifiers: ['Control'] })
  await expect(page.locator('[data-arr-clip][aria-pressed=true]')).toHaveCount(2)
  await page.keyboard.press('ArrowRight')
  await expect.poll(async () => (await arr(page, 0))!.map((c) => c.start / BAR)).toEqual([0, 6, 9])
  await page.screenshot({ path: info.outputPath('arrange2-multi.png') })
  await page.keyboard.press('Delete')
  await expect.poll(async () => (await arr(page, 0))!.map((c) => c.start / BAR)).toEqual([0])
  await page.keyboard.press('Control+z')
  await expect.poll(async () => (await arr(page, 0))!.map((c) => c.start / BAR)).toEqual([0, 6, 9])
  // 편곡 길이 오토메이션: CV 레인을 '편곡 길이'로 → 편곡 끝(10마디)까지 한 번에 놓임(되풀이 없음) · 끄면 되풀이로
  await page.getByRole('button', { name: '킥 CV 레인 추가' }).click()
  const lanes = async () => (await probe(page)).music!.tracks[0] as unknown as { lanes: { length: number; span?: string }[] }
  expect((await lanes()).lanes[0]!.span).toBeUndefined()
  await page.getByLabel('CV 1 편곡 길이').check()
  await expect(page.locator('[data-lane]').first()).toHaveAttribute('data-span', 'arr')
  expect((await lanes()).lanes.map((l) => [l.span, l.length / BAR])).toEqual([['arr', 10]])
  await page.getByLabel('CV 1 레인 마디').fill('200') // 64마디 한계를 넘어도 됨
  await expect.poll(async () => (await lanes()).lanes[0]!.length / BAR).toBe(200)
  await page.getByLabel('CV 1 편곡 길이').uncheck()
  await expect.poll(async () => { const l = (await lanes()).lanes[0]!; return [l.span ?? null, l.length / BAR] }).toEqual([null, 64])
})

// ARRANGE-3(사용자 2026-11-21 15:27 "진짜 에이블톤 같은 시퀀서" · 19:09 "아직 안된것 일단 구현하고"): 여러 클립을 다른 트랙으로 같이 · 여러 클립 복제 · 이름 · 편곡 길이 레인 확대.
test('ARRANGE-3 여러 클립을 묶음째 다른 트랙으로(Alt+↓ · 끌기 — 트랙 간격 그대로) · 여러 개 Ctrl+D = 전부 복제 · F2/두 번 누르기 = 이름 · 편곡 길이 레인이 편곡 확대·스크롤을 같이 · 실행 취소 한 칸씩', async ({ page }, info) => {
  await start(page)
  await addTrack(page, '킥(원샷)'); await addTrack(page, '햇(원샷)'); await addTrack(page, 'FM 베이스')
  await cell(page, '킥', 1).click()
  await page.getByTestId('arr-forever').first().dblclick(); await page.getByTestId('arr-forever').first().dblclick() // 킥·햇 편곡 시작(0에 4마디)
  await expect(clips(page)).toHaveCount(2)
  const ids = async () => (await probe(page)).music!.tracks.map((t) => (t.arr ?? null) && t.arr!.map((c) => c.id))
  const [[k0], [h0]] = (await ids()) as [string[], string[]]
  // 둘을 골라 Alt+↓ → 묶음째 한 줄 아래(킥 클립 → 햇 · 햇 클립 → 베이스 — 베이스는 편곡이 시작됨)
  await clips(page).nth(0).click(); await clips(page).nth(1).click({ modifiers: ['Control'] })
  await expect(page.locator('[data-arr-clip][aria-pressed=true]')).toHaveCount(2)
  await page.keyboard.press('Alt+ArrowDown')
  await expect.poll(ids).toEqual([[], [k0], [h0]])
  await expect(page.locator('[data-arr-clip][aria-pressed=true]')).toHaveCount(2) // 고른 것이 따라감
  await page.keyboard.press('Control+z')
  await expect.poll(ids).toEqual([[k0], [h0], null])
  // 끌기: 고른 둘 중 킥 클립을 햇 줄로 → 놓일 자리 미리 보기 두 개 → 놓으면 묶음째 + 한 마디 오른쪽
  await clips(page).nth(0).click(); await clips(page).nth(1).click({ modifiers: ['Control'] })
  const a = await barX(page, '킥', 1), h = await barX(page, '햇', 2)
  await page.mouse.move(a.x, a.y); await page.mouse.down(); await page.mouse.move(a.x + 10, (a.y + h.y) / 2, { steps: 3 }); await page.mouse.move(h.x, h.y, { steps: 4 })
  await expect(page.getByTestId('arr-drop')).toHaveCount(2)
  await page.screenshot({ path: info.outputPath('arrange3-group-drag.png') })
  await page.mouse.up()
  await expect.poll(async () => (await probe(page)).music!.tracks.map((t) => (t.arr ?? []).map((c) => [c.id === k0 ? 'k' : c.id === h0 ? 'h' : '·', c.start / BAR]))).toEqual([[], [['k', 1]], [['·', 0], ['h', 1]]]) // 베이스: 편곡 시작 — 그 되풀이는 앞 1마디 연결 클립으로 남음
  // 여러 개 Ctrl+D = 전부 묶음 뒤에 복제(한 칸)
  await page.keyboard.press('Control+d')
  await expect.poll(async () => (await probe(page)).music!.tracks.map((t) => (t.arr ?? []).filter((c) => c.steps).map((c) => c.start / BAR))).toEqual([[], [1, 5], [1, 5]])
  await expect(page.locator('[data-arr-clip][aria-pressed=true]')).toHaveCount(2) // 새 복제가 골라짐
  await page.keyboard.press('Control+z')
  await expect.poll(async () => (await probe(page)).music!.tracks[1]!.arr!.length).toBe(1)
  // 이름: F2 → 기존 이름 칸 모양 → Enter 저장 · 두 번 누르기 → Esc 취소 · 실행 취소
  const kc = page.locator(`[data-arr-clip="${k0}"]`)
  await kc.click(); await page.keyboard.press('F2')
  const box = page.getByLabel('햇 클립 이름'); await expect(box).toBeFocused(); await expect(box).toHaveClass(/music-name/)
  await box.fill('인트로'); await page.screenshot({ path: info.outputPath('arrange3-rename.png') }); await box.press('Enter')
  await expect.poll(async () => (await probe(page)).music!.tracks[1]!.arr![0] as unknown as { name?: string }).toMatchObject({ name: '인트로' })
  await expect(kc).toContainText('인트로'); await expect(kc).toBeFocused()
  await kc.dblclick(); await page.getByLabel('햇 클립 이름').fill('버림'); await page.keyboard.press('Escape')
  await expect(page.getByLabel('햇 클립 이름')).toHaveCount(0); await expect(kc).toContainText('인트로')
  await page.keyboard.press('Control+z')
  await expect.poll(async () => ((await probe(page)).music!.tracks[1]!.arr![0] as unknown as { name?: string }).name ?? null).toBeNull()
  // 편곡 길이 CV 레인: 폭 = 틱 × 편곡 확대 · + 누르면 편곡 보기와 같이 넓어짐 · 스크롤을 같이
  await kc.click()
  await page.getByRole('button', { name: /CV 레인 추가$/ }).first().click()
  await page.getByLabel('CV 1 편곡 길이').check(); await page.getByLabel('CV 1 레인 마디').fill('200')
  const laneW = () => page.getByLabel('CV 1 곡선').evaluate((e) => e.getBoundingClientRect().width)
  const barPx = async () => Number(await page.locator('.arr').getAttribute('data-bar-px'))
  await expect.poll(laneW).toBeCloseTo(200 * (await barPx()), 0)
  await page.getByRole('button', { name: '편곡 확대' }).click()
  await expect.poll(laneW).toBeCloseTo(200 * (await barPx()), 0)
  await page.getByRole('button', { name: 'CV 1 레인 확대' }).click()
  await expect.poll(async () => (await laneW()) / (await barPx())).toBeCloseTo(200, 0)
  await page.locator('.arr-scroll').evaluate((e) => { e.scrollLeft = 300 })
  await expect.poll(() => page.locator('.lane-scroll[data-arr-zoom]').evaluate((e) => e.scrollLeft)).toBe(300)
  await page.waitForTimeout(100) // 따라 움직인 스크롤 알림이 끝난 뒤
  await page.locator('.lane-scroll[data-arr-zoom]').evaluate((e) => { e.scrollLeft = 120 })
  await expect.poll(() => page.locator('.arr-scroll').evaluate((e) => e.scrollLeft)).toBe(120)
  // 넓게 그린 레인에 점: 누른 자리의 틱(편곡 박과 같은 자리)
  const lb = (await page.getByLabel('CV 1 곡선').boundingBox())!, px = await barPx()
  await page.mouse.click(lb.x + 3 * px + 1, lb.y + lb.height / 2)
  await expect.poll(async () => ((await probe(page)).music!.tracks.flatMap((t) => (t as unknown as { lanes?: { points: { tick: number }[] }[] }).lanes ?? [])[0]?.points ?? []).map((p) => p.tick)).toContain(3 * BAR)
  await page.screenshot({ path: info.outputPath('arrange3-lane-zoom.png') })
})
