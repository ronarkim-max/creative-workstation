/**
 * WORLD-TIME-4(사용자 2026-11-21 19:09 "아직 안된것 일단 구현하고" — WORLD-TIME-01의 남은 것).
 * ⑤ 타임라인이 움직이는 노드에 표시: 구조의 노드 카드 ⏱ · 속성의 노브/숫자가 '지금 자리의 타임라인 값' · 눌러서 그 레인으로 ·
 *    손으로 고치면 재생 막대 자리에 점(값 + 점 = 실행 취소 한 칸) · 레인을 쉬게 하면 손 값 그대로(점 안 생김).
 * ⑥ 레인 편집: 여러 점 고르기(Ctrl+A · 상자) · 같이 옮기기 · 고른 점의 곡선(계단) · 복사/붙이기 · 눈금 맞춤.
 * ⑦ 진짜 Pd가 월드 값을 받음: 앱 안 libpd wasm의 [r cw_beat] [r cw_time] [r cw_bpm] [r cw_play] 넷이 모두 와야 소리가 나는 패치 — 이름이 틀리면 조용함.
 * 등급: e2e(진짜 Chromium · 진짜 앱 화면·명령·Undo · 진짜 음악 재생기 · ⑦은 진짜 libpd wasm + 진짜 Web Audio(가짜 출력 장치)).
 * 확인 못 함: 진짜 TouchDesigner·Max가 받는 것(UDP 꾸러미까지는 integrations/tests/test_world_udp.py) · Windows 실기기 · 귀로 듣기.
 */
import { expect, type Page } from '@playwright/test'
import { test } from './fixtures.ts'

const tl = (page: Page) => page.getByRole('region', { name: '월드 타임라인' })
const beat = async (page: Page) => Number(await tl(page).getAttribute('data-beat'))
const ruler = (page: Page) => tl(page).getByRole('slider', { name: '타임라인 자리(박)' })
const seekBars = async (page: Page, bars: number) => { await ruler(page).focus(); await page.keyboard.press('Home'); for (let i = 0; i < bars; i++) await page.keyboard.press('Shift+ArrowRight') }
/** 재생 막대 자리에 점 하나(키보드 N) */
const pointHere = async (page: Page) => { await tl(page).locator('.wt-lane').getByRole('group').focus(); await page.keyboard.press('n') }

test('WORLD-TIME-4 ⑤ 타임라인이 잡은 값: 노드 카드 ⏱ · 노브가 타임라인 값 · 그 레인으로 가기 · 손으로 고치면 그 자리에 점(한 칸) · 쉬는 레인은 손 값 그대로', async ({ page }) => {
  const errors: string[] = []; page.on('pageerror', (e) => errors.push(e.message))
  await page.goto('/?start=example&timeline=1')
  await tl(page).getByRole('button', { name: '레인 더하기' }).click()
  const lane = tl(page).locator('.wt-lane')
  await expect(lane).toHaveAttribute('data-points', '1')
  const nodeId = (await lane.getAttribute('data-node'))!
  const v0 = Number(await lane.getAttribute('data-now'))
  // 둘째 마디 첫 박(4박)에 다른 값의 점
  await seekBars(page, 1); await pointHere(page)
  const up = Number(await lane.locator('.wt-point[data-beat="4"]').getAttribute('data-value')) < 0.5 ? 'ArrowUp' : 'ArrowDown'
  for (let i = 0; i < 6; i++) { await lane.locator('.wt-point[data-beat="4"]').focus(); await page.keyboard.press(up) }
  const v4 = Number(await lane.getAttribute('data-now'))
  expect(Math.abs(v4 - v0)).toBeGreaterThan(0)
  // 구조: 그 노드 카드에 ⏱(타임라인이 값 1개를 움직임)
  await page.getByRole('button', { name: '구조', exact: true }).click()
  const card = page.locator(`.react-flow__node[data-id="${nodeId}"]`)
  const mark = card.getByTestId('lane-mark')
  await expect(mark).toBeVisible()
  await expect(page.getByTestId('lane-mark')).toHaveCount(1) // 다른 노드에는 없음
  // 그 노드를 고르면 속성의 노브·숫자가 지금 자리(4박)의 타임라인 값
  await card.click({ position: { x: 20, y: 10 } })
  const badge = page.getByTestId('lane-badge').first()
  await expect(badge).toContainText('타임라인 값')
  const number = page.locator(`[id^="number-${nodeId}-"]`).first()
  await expect.poll(async () => Number(await number.inputValue())).toBeCloseTo(v4, 3)
  // 자리를 옮기면 노브 값도 따라감(2박 = 가운데 · 0박 = 처음 값) — 작품 값(base)이 아니라 타임라인 값
  await ruler(page).focus(); await page.keyboard.press('ArrowLeft'); await page.keyboard.press('ArrowLeft'); expect(await beat(page)).toBe(2)
  await expect.poll(async () => Number(await number.inputValue())).toBeCloseTo((v0 + v4) / 2, 2)
  await page.screenshot({ path: 'test-results/world-timeline4-node-mark.png' })
  // 손으로 고침(2박 자리): 그 자리에 점이 하나 생기고 값이 그 값
  const hand = Math.round(((v0 + v4) / 2 + (v4 - v0) * 0.3) * 1000) / 1000
  await number.fill(String(hand)); await number.press('Enter')
  await expect(lane).toHaveAttribute('data-points', '3')
  await expect(lane.locator('.wt-point[data-beat="2"]')).toHaveCount(1)
  expect(Number(await lane.getAttribute('data-now'))).toBeCloseTo(hand, 2)
  // 실행 취소 한 번 = 값 고침 + 점이 같이 되돌아감
  await page.getByRole('region', { name: '월드 타임라인' }).locator('.wt-bar strong').click()
  await page.keyboard.press('Control+z')
  await expect(lane).toHaveAttribute('data-points', '2')
  expect(Number(await lane.getAttribute('data-now'))).toBeCloseTo((v0 + v4) / 2, 2)
  // 타임라인을 닫고 표시를 누르면 → 칸이 열리고 그 레인이 보임(노드 카드의 ⏱도 같은 길)
  await tl(page).getByRole('button', { name: '타임라인 닫기' }).click(); await expect(tl(page)).toHaveCount(0)
  await badge.click()
  await expect(tl(page)).toBeVisible(); await expect(lane).toHaveAttribute('data-focus', 'true')
  await tl(page).getByRole('button', { name: '타임라인 닫기' }).click()
  await mark.click(); await expect(tl(page)).toBeVisible(); await expect(lane).toHaveAttribute('data-focus', 'true')
  // 쉬기: 점은 남고(2개) 노브는 손 값 — 고쳐도 점이 안 생김 · 노드 카드 표시는 사라짐
  await lane.getByRole('button', { name: /레인 쉬기$/ }).click()
  await expect(lane).toHaveAttribute('data-off', 'true'); await expect(lane.getByTestId('lane-now')).toContainText('쉬는 중')
  await expect(badge).toContainText('쉬는 레인'); await expect(page.getByTestId('lane-mark')).toHaveCount(0)
  await number.fill(String(hand)); await number.press('Enter')
  await expect(lane).toHaveAttribute('data-points', '2')
  await expect(number).toHaveValue(String(hand))
  // 다시 켜면 타임라인 값으로
  await lane.getByRole('button', { name: /레인 쉬기$/ }).click()
  await expect(badge).toContainText('타임라인 값')
  await expect.poll(async () => Number(await number.inputValue())).toBeCloseTo((v0 + v4) / 2, 2)
  expect(errors).toEqual([])
})

test('WORLD-TIME-4 ⑥ 레인 편집: 전부 고르기 · 같이 옮기기(한 칸) · 고른 점의 곡선 · 복사/붙이기 · 눈금 맞춤 · 상자로 고르기', async ({ page }) => {
  const errors: string[] = []; page.on('pageerror', (e) => errors.push(e.message))
  await page.goto('/?start=example&timeline=1')
  await tl(page).getByRole('button', { name: '레인 더하기' }).click()
  const lane = tl(page).locator('.wt-lane'), group = lane.getByRole('group')
  const beats = () => lane.locator('.wt-point').evaluateAll((els) => els.map((e) => Number(e.getAttribute('data-beat'))))
  await seekBars(page, 1); await pointHere(page)
  for (let i = 0; i < 4; i++) { await lane.locator('.wt-point[data-beat="4"]').focus(); await page.keyboard.press('ArrowUp') }
  await seekBars(page, 2); await pointHere(page)
  expect(await beats()).toEqual([0, 4, 8])
  // 전부 고르기 → 고른 점에서 → : 셋이 같이 1/4박(눈금) 옮겨짐 · 초점은 옮긴 점에 남아 이어서 누를 수 있음
  await group.focus(); await page.keyboard.press('Control+a')
  await expect(lane).toHaveAttribute('data-selected', '3'); await expect(tl(page).getByTestId('lane-selected')).toContainText('3개')
  await lane.locator('.wt-point[data-beat="4"]').focus()
  await page.keyboard.press('ArrowRight'); await page.keyboard.press('ArrowRight')
  expect(await beats()).toEqual([0.5, 4.5, 8.5])
  await expect(lane).toHaveAttribute('data-selected', '3')
  // 눈금 = 박: 한 번에 한 박
  await tl(page).getByLabel('눈금 맞춤').selectOption({ label: '박' })
  await lane.locator('.wt-point[data-beat="4.5"]').focus(); await page.keyboard.press('ArrowRight')
  expect(await beats()).toEqual([1.5, 5.5, 9.5])
  // 실행 취소: 옮기기 한 번 = 한 칸(셋이 같이 되돌아감)
  await tl(page).locator('.wt-bar strong').click(); await page.keyboard.press('Control+z')
  expect(await beats()).toEqual([0.5, 4.5, 8.5])
  await page.keyboard.press('Control+z'); await page.keyboard.press('Control+z')
  expect(await beats()).toEqual([0, 4, 8])
  // 고른 점의 곡선: 계단 → 4박과 8박 사이 값이 4박 값 그대로(직선이면 가운데)
  await group.focus(); await page.keyboard.press('Control+a')
  await tl(page).getByLabel('새 점의 곡선').selectOption({ label: '계단' })
  await expect(lane.locator('.wt-point[data-curve="hold"]')).toHaveCount(3)
  await seekBars(page, 1); const at4 = Number(await lane.getAttribute('data-now'))
  await ruler(page).focus(); await page.keyboard.press('ArrowRight'); await page.keyboard.press('ArrowRight'); expect(await beat(page)).toBe(6)
  expect(Number(await lane.getAttribute('data-now'))).toBeCloseTo(at4, 4)
  // 복사 → 넷째 마디(12박)에 붙이기: 간격 그대로 12·16·20
  await group.focus(); await page.keyboard.press('Control+a'); await page.keyboard.press('Control+c')
  await seekBars(page, 3); await group.focus(); await page.keyboard.press('Control+v')
  expect(await beats()).toEqual([0, 4, 8, 12, 16, 20])
  await expect(lane).toHaveAttribute('data-selected', '3') // 붙인 점이 골라짐
  await page.screenshot({ path: 'test-results/world-timeline4-multi.png' })
  // 상자로 고르기(Shift+끌기): 0박~9박을 감싸면 3개
  await page.keyboard.press('Escape'); await expect(lane).toHaveAttribute('data-selected', '0')
  const box = (await group.boundingBox())!, ppb = 24
  await page.keyboard.down('Shift')
  await page.mouse.move(box.x + 1, box.y + 1); await page.mouse.down(); await page.mouse.move(box.x + 9 * ppb, box.y + box.height - 1, { steps: 4 }); await page.mouse.up()
  await page.keyboard.up('Shift')
  await expect(lane).toHaveAttribute('data-selected', '3')
  // Delete: 고른 셋을 한 번에 뺌(한 칸)
  await group.focus(); await page.keyboard.press('Delete')
  expect(await beats()).toEqual([12, 16, 20])
  await tl(page).locator('.wt-bar strong').click(); await page.keyboard.press('Control+z')
  expect(await beats()).toEqual([0, 4, 8, 12, 16, 20])
  expect(errors).toEqual([])
})

type T = { transport: { report: { meters: [string, number][]; pdWasm?: boolean } | null; current: { tracks: { id: string; name: string }[] } | null } }
const meter = (page: Page, name: string) => page.evaluate((n) => { const t = (globalThis as unknown as { __cwMusic: T }).__cwMusic.transport; const id = t.current?.tracks.find((x) => x.name === n)?.id; return t.report?.meters.find(([k]) => k === id)?.[1] ?? 0 }, name)
/** 네 값이 모두 와야 소리가 나는 패치: osc~ → *~(beat>0.5) → *~(time>0.2) → *~(bpm>100) → *~(play) → *~ 0.2 → dac~ */
const gated = (names: [string, string, string, string]) => [
  'obj 10 10 osc~ 220;', 'obj 10 40 *~ 0;', 'obj 10 70 *~ 0;', 'obj 10 100 *~ 0;', 'obj 10 130 *~ 0;', 'obj 10 160 *~ 0.2;', 'obj 10 190 dac~;',
  `obj 150 10 r ${names[0]};`, 'obj 150 40 > 0.5;', `obj 250 10 r ${names[1]};`, 'obj 250 40 > 0.2;', `obj 350 10 r ${names[2]};`, 'obj 350 40 > 100;', `obj 450 10 r ${names[3]};`,
  'connect 0 0 1 0;', 'connect 1 0 2 0;', 'connect 2 0 3 0;', 'connect 3 0 4 0;', 'connect 4 0 5 0;', 'connect 5 0 6 0;', 'connect 5 0 6 1;',
  'connect 7 0 8 0;', 'connect 8 0 1 1;', 'connect 9 0 10 0;', 'connect 10 0 2 1;', 'connect 11 0 12 0;', 'connect 12 0 3 1;', 'connect 13 0 4 1;',
].join('\n') + '\n'

test('@realtime WORLD-TIME-4 ⑦ 진짜 Pd(libpd wasm)가 월드 값을 받음: [r cw_beat] [r cw_time] [r cw_bpm] [r cw_play] 넷이 다 와야 나는 소리가 남 · 이름이 틀린 패치는 조용함', async ({ page }) => {
  test.setTimeout(120_000)
  const errors: string[] = []; page.on('pageerror', (e) => errors.push(e.message))
  await page.goto('/?start=example&timeline=1')
  await page.getByRole('button', { name: '음악', exact: true }).click()
  await expect(page.getByRole('region', { name: '음악 편집' })).toBeVisible()
  await page.getByLabel('새 트랙 종류').selectOption({ label: 'FM 베이스' }); await page.getByRole('button', { name: '트랙 추가' }).click()
  await page.getByRole('button', { name: 'FM 베이스 Pure Data' }).click()
  const panel = page.getByRole('region', { name: 'FM 베이스 Pd 구조' })
  const setPatch = async (text: string) => { await panel.getByLabel('FM 베이스 Pd 패치 글').fill(text); await panel.getByRole('button', { name: '패치 고치기(실행 취소 한 칸)' }).click() }
  const play = async () => { await tl(page).getByRole('button', { name: '타임라인 재생' }).click(); await expect(tl(page)).toHaveAttribute('data-playing', 'true') }
  const stop = async () => { await tl(page).getByRole('button', { name: '타임라인 멈추기' }).click(); await expect(tl(page)).toHaveAttribute('data-playing', 'false') }
  // 대조: 받는 이름이 틀리면(아무도 안 보냄) 문이 닫힌 채 — 2박 넘게 가도 조용함
  await play()
  await expect.poll(() => page.evaluate(() => !!(globalThis as unknown as { __cwMusic: T }).__cwMusic.transport.report?.pdWasm), { timeout: 20_000 }).toBe(true)
  await stop()
  await setPatch(gated(['cw_beat_x', 'cw_time_x', 'cw_bpm_x', 'cw_play_x']))
  await expect(panel).toContainText('상자 14개')
  await ruler(page).focus(); await page.keyboard.press('Home')
  await play()
  await expect.poll(() => beat(page), { timeout: 20_000 }).toBeGreaterThan(3)
  expect(await meter(page, 'FM 베이스')).toBeLessThan(0.001)
  await stop()
  // 하나만 틀려도(cw_bpm) 조용함 — 넷이 각각 필요함
  await setPatch(gated(['cw_beat', 'cw_time', 'cw_bpm_x', 'cw_play']))
  await ruler(page).focus(); await page.keyboard.press('Home')
  await play()
  await expect.poll(() => beat(page), { timeout: 20_000 }).toBeGreaterThan(3)
  expect(await meter(page, 'FM 베이스')).toBeLessThan(0.001)
  await stop()
  // 진짜 이름: 월드 시계가 보낸 박·초·템포·재생 중을 Pd가 받아 문이 열림 → 소리
  await setPatch(gated(['cw_beat', 'cw_time', 'cw_bpm', 'cw_play']))
  await ruler(page).focus(); await page.keyboard.press('Home')
  await play()
  await expect.poll(() => meter(page, 'FM 베이스'), { timeout: 20_000 }).toBeGreaterThan(0.01)
  await expect(tl(page).locator('[data-follow="pd"]')).toHaveAttribute('data-state', 'following')
  await expect(tl(page).locator('[data-follow="pd"]')).toContainText('블록마다 보내요') // ART-TIDEWELL-01: Pd 시계는 소리 엔진이 블록마다 보냄(상태 글이 '보냄' → '블록마다 보내요'로 바뀜 — 7f24571 이후 이 시험만 옛 글을 기다렸음)
  await stop()
  expect(errors).toEqual([])
})
