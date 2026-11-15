/**
 * MUSIC-SEQ-DESIGN(사용자 11-16 "트랙·스텝·재생 위치·선택 상태가 한눈에 읽히게") — 진짜 앱 화면 · 진짜 Web Audio(가짜 출력).
 * 판정: 재생 위치는 트랙마다 aria-current="step" 하나 · 폴리미터면 트랙마다 다른 칸(같은 순간에 햇 = 킥 mod 7, 베이스 = 킥 mod 5) · 실제로 앞으로 감 ·
 * 선택은 재생 표시와 다른 표시(data-sel + 이름 "선택됨" + 머리 "편집 n칸")이고 체인 패널 트랙("체인")과 따로 보임 · 셀 기호(확률·조건)가 셀 안에 보임.
 * 스크린샷은 저장소 밖(CW_SHOT_DIR, 기본 test-results)에만.
 */
import { expect, test } from './fixtures.ts'
import type { Page } from '@playwright/test'

const SHOT = process.env.CW_SHOT_DIR ?? 'test-results'
async function start(page: Page) { await page.goto('/?start=example'); await page.getByRole('button', { name: '음악', exact: true }).click(); await expect(page.getByRole('region', { name: '음악 편집' })).toBeVisible() }
async function addTrack(page: Page, preset: string) { await page.getByLabel('새 트랙 종류').selectOption({ label: preset }); await page.getByRole('button', { name: '트랙 추가' }).click() }
const cell = (page: Page, track: string, i: number) => page.getByRole('button', { name: new RegExp(`^${track} ${i}번 스텝:`) })
async function fill(page: Page, label: string, value: string) { const f = page.getByLabel(label, { exact: true }); await f.fill(value); await f.press('Enter') }
/** 같은 순간에 트랙마다 재생 중인 칸(0부터, 없으면 -1)과 그 칸 수 */
const nowSteps = (page: Page) => page.locator('.seq-row').evaluateAll((rows) => rows.map((r) => {
  const cur = r.querySelectorAll('[aria-current="step"]')
  return { track: r.querySelector('.music-name')!.getAttribute('value') ?? '', n: cur.length, at: cur.length ? Number(cur[0]!.getAttribute('data-step')) : -1, readout: r.querySelector('[data-now-readout]')!.textContent }
}))

test('@realtime 시퀀서 디자인: 재생 위치가 트랙마다(폴리미터 16·7·5) 따로 움직이고 머리에 "▶ 칸/길이 · 회차" · 멈추면 사라짐', async ({ page }) => {
  await start(page)
  await addTrack(page, '킥(원샷)'); await addTrack(page, '햇(원샷)'); await addTrack(page, 'FM 베이스')
  await cell(page, '킥', 1).click()
  await fill(page, '햇 길이', '7'); await cell(page, '햇', 1).click()
  await fill(page, 'FM 베이스 길이', '5'); await cell(page, 'FM 베이스', 1).click()
  await page.getByLabel('BPM', { exact: true }).fill('180')
  await expect(page.locator('[aria-current="step"]')).toHaveCount(0) // 멈춤: 재생 표시 없음
  await page.getByRole('button', { name: '재생' }).click()
  // 킥이 8칸 넘게 지나 햇·베이스가 이미 한 바퀴 돈 순간을 여러 번 표본
  const seen = new Set<number>()
  let checked = 0
  await expect.poll(async () => {
    const s = await nowSteps(page)
    if (s.length === 3 && s.every((x) => x.n === 1)) {
      const [k, h, b] = s as [typeof s[0], typeof s[0], typeof s[0]]
      seen.add(k.at)
      if (k.at >= 7) { // 셋 다 1/16 · 오프셋 0 → 같은 tick: 햇 = 킥 mod 7, 베이스 = 킥 mod 5(한 프레임 안에서 함께 칠함)
        expect(h.at).toBe(k.at % 7); expect(b.at).toBe(k.at % 5)
        expect(h.at).toBeLessThan(7); expect(b.at).toBeLessThan(5)
        expect(k.readout).toMatch(new RegExp(`^▶ ${k.at + 1}/16 · \\d+회$`)); expect(h.readout).toMatch(new RegExp(`^▶ ${h.at + 1}/7 · \\d+회$`))
        checked++
      }
    }
    return checked >= 3 && seen.size >= 4
  }, { timeout: 20_000, intervals: [60] }).toBe(true)
  await page.screenshot({ path: `${SHOT}/seq-design-playing.png` })
  await page.getByRole('button', { name: '정지' }).click()
  await expect(page.locator('[aria-current="step"]')).toHaveCount(0)
  await expect(page.locator('.seq-row [data-now-readout]').first()).toHaveText('—')
})

test('시퀀서 디자인: 선택(노랑 · "선택됨" · 머리 "편집 n칸")과 체인 트랙("체인")이 따로 보이고, 셀 기호(확률·조건)가 셀 안에 보임', async ({ page }) => {
  await start(page)
  await addTrack(page, '킥(원샷)'); await addTrack(page, '스네어(원샷)')
  await cell(page, '킥', 3).click()
  await cell(page, '킥', 5).click({ modifiers: ['Shift'] })
  for (const i of [3, 4, 5]) { await expect(cell(page, '킥', i)).toHaveAttribute('data-sel', 'true'); await expect(cell(page, '킥', i)).toHaveAccessibleName(/선택됨/) }
  await expect(cell(page, '킥', 6)).not.toHaveAttribute('data-sel', 'true')
  const kickRow = page.locator('.seq-row').filter({ has: page.getByLabel('트랙 1 이름') })
  const snareRow = page.locator('.seq-row').filter({ has: page.getByLabel('트랙 2 이름') })
  await expect(kickRow.getByText('편집 3칸')).toBeVisible()
  await expect(kickRow).toHaveAttribute('data-seltrack', '1')
  await expect(snareRow.getByText(/편집 \d+칸/)).toHaveCount(0)
  // 체인 패널이 보는 트랙을 스네어로(머리에 포커스) — 선택(킥 3칸)은 그대로, "체인"만 옮겨 감
  await page.getByLabel('트랙 2 이름').focus()
  await expect(snareRow.getByText('체인', { exact: true })).toBeVisible()
  await expect(kickRow.getByText('체인', { exact: true })).toHaveCount(0)
  await expect(kickRow.getByText('편집 3칸')).toBeVisible()
  // 셀 기호: 킥 3번에 확률 50% · 조건 Fill
  await cell(page, '킥', 3).click(); await cell(page, '킥', 3).click() // 클릭 = 켬↔끔(첫 클릭이 켰음) → 끔 → 켬, 이 칸 하나만 선택
  const detail = page.getByRole('region', { name: '스텝 상세' })
  const prob = detail.getByLabel('확률', { exact: true }); await prob.fill('50'); await prob.press('Enter')
  await detail.getByLabel('조건', { exact: true }).selectOption('fill')
  const c3 = cell(page, '킥', 3)
  await expect(c3).toHaveAccessibleName(/^킥 3번 스텝: 켬 · 확률 50% · 조건 F/)
  await expect(c3.locator('.seq-cond')).toHaveText('F')
  const w = await c3.locator('.seq-prob').getAttribute('style')
  expect(w).toBe('width: 50%;')
  await expect(c3.locator('.seq-vel')).toHaveCount(1) // 켜진 셀은 세기 막대
  await expect(cell(page, '킥', 4).locator('.seq-vel')).toHaveCount(0) // 꺼진 셀은 없음
  await page.screenshot({ path: `${SHOT}/seq-design-select.png` })
})
