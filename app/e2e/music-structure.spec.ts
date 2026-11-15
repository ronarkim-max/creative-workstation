/**
 * MUSIC-STRUCT-01(사용자 결정 11-16 07:41 · 요청 표 36 길 ①): 시퀀서에서 스텝 고름 → 작품 구조 보기에 그 트랙의 모듈·연결(읽기 전용 파생 보기) →
 * 구조에서 모듈 누름 → 음악 편집의 그 모듈 값 칸에 초점 → 값 고침 → 재생 중 처리기가 새 값을 받음(문서·편집 기록·같은 엔진 소리 지문) → 실행 취소.
 * 진짜 Chromium · 진짜 Web Audio(가짜 출력 장치) · 앱이 실제로 쓰는 처리기 묶음.
 */
import { expect, test } from './fixtures.ts'
import type { Page } from '@playwright/test'

type W = { __cwMusic: { transport: { current: { tracks: { name: string; chain: { type: string; params: Record<string, number> }[] }[] } | null; edits: unknown[]; applied: { target: number; actual: number }[]; missed: unknown[]; state: string }; render: (m: unknown, o: unknown) => { L: Float32Array } } }
const cutoffNow = (page: Page) => page.evaluate(() => (globalThis as unknown as W).__cwMusic.transport.current?.tracks.find((t) => t.name === '패드')?.chain.find((m) => m.type === 'filter')?.params.cutoff ?? null)
const soundSig = (page: Page) => page.evaluate(() => { const w = (globalThis as unknown as W).__cwMusic; const r = w.render(w.transport.current, { tail: 0 }); let h = 0; for (let i = 0; i < r.L.length; i += 5) h = (h * 31 + Math.round(r.L[i]! * 1e5)) | 0; return h })

test('@realtime MUSIC-STRUCT-01 스텝 고름 → 구조 보기(읽기 전용) → 모듈로 이동 → 값 고침 → 재생에 들림 → 실행 취소', async ({ page }) => {
  await page.goto('/?start=example')
  await page.getByRole('button', { name: '구조', exact: true }).click()
  const graphNodes = await page.getByTestId('structure-canvas').locator('.react-flow__node').count()
  await page.getByRole('button', { name: '음악', exact: true }).click()
  const editor = page.getByRole('region', { name: '음악 편집' })
  await page.getByLabel('예시').selectOption({ label: '폴리 화음 + 필터/LFO' })
  await page.getByRole('button', { name: '예시 넣기' }).click()

  // 1) 시퀀서에서 스텝 고름
  await page.getByRole('button', { name: /^패드 1번 스텝:/ }).click()
  await page.getByRole('button', { name: /^패드 1번 스텝:/ }).click() // 칠하기(켬/끔)를 되돌려 소리는 그대로 — 고름만 남김
  await page.getByRole('button', { name: '구조 보기에서 보기' }).click()
  await expect(editor).toBeHidden()

  // 2) 작품 구조 보기에 그 트랙의 모듈·연결(읽기 전용)
  const panel = page.getByRole('region', { name: '음악 구조(파생 보기)' })
  await expect(panel).toBeVisible()
  await expect(panel.getByText('파생 보기 · 읽기 전용')).toBeVisible()
  await expect(panel.getByText('음악 구조 · 패드')).toBeVisible()
  for (const name of ['필터', 'LFO', '패드 믹서']) await expect(panel.getByRole('button', { name: `${name} — 음악 편집에서 고치기` })).toBeVisible()
  const links = panel.getByRole('list', { name: '음악 구조 연결' })
  await expect(links.getByText(/^소리 .* → 필터/)).toBeVisible()
  await expect(links.getByText(/^조절 LFO → 필터 · 주파수 \+0\.35/)).toBeVisible()
  await expect(links.getByText(/^소리 필터 → 패드 믹서/)).toBeVisible()
  // 작품 그래프는 그대로(파생 보기는 노드를 더하지 않음)
  await expect(page.getByTestId('structure-canvas').locator('.react-flow__node')).toHaveCount(graphNodes)

  // 3) 모듈을 누르면 음악 편집의 그 모듈 값 칸으로
  await panel.getByRole('button', { name: '필터 — 음악 편집에서 고치기' }).click()
  await expect(editor).toBeVisible()
  const filterCard = editor.getByRole('group', { name: '패드 모듈 필터' })
  await expect(filterCard).toHaveAttribute('data-jump', '1')
  const field = page.getByLabel('패드 필터 주파수', { exact: true })
  await expect(field).toBeFocused()

  // 4) 재생 중 값 고침 → 처리기가 새 값을 받음
  await page.getByRole('button', { name: '재생' }).click()
  await expect.poll(async () => page.evaluate(() => (globalThis as unknown as W).__cwMusic.transport.applied.length), { timeout: 15_000 }).toBeGreaterThan(2)
  const before = await cutoffNow(page), sigBefore = await soundSig(page)
  const editsBefore = await page.evaluate(() => (globalThis as unknown as W).__cwMusic.transport.edits.length)
  expect(before).not.toBe(400)
  await field.fill('400'); await field.press('Enter')
  await expect.poll(() => cutoffNow(page)).toBe(400) // 처리기에 보낸 문서(transport.current) = 고친 값
  await expect.poll(async () => page.evaluate(() => (globalThis as unknown as W).__cwMusic.transport.edits.length)).toBeGreaterThan(editsBefore) // 처리기가 경계 뒤 다시 계획함
  expect(await soundSig(page)).not.toBe(sigBefore) // 같은 엔진으로 그린 소리가 달라짐
  const p = await page.evaluate(() => { const t = (globalThis as unknown as W).__cwMusic.transport; return { missed: t.missed.length, off: t.applied.filter((a) => a.actual !== a.target).length } })
  expect(p).toEqual({ missed: 0, off: 0 })

  // 5) 실행 취소 → 처리기에도 예전 값
  await page.getByRole('button', { name: '음악 실행 취소' }).click()
  await expect.poll(() => cutoffNow(page)).toBe(before)
  expect(await soundSig(page)).toBe(sigBefore)
  await page.getByRole('button', { name: '정지' }).click()

  // 6) 구조 보기는 실행 취소된 값을 그대로 읽음(파생 — 따로 저장한 것 없음)
  await page.getByRole('button', { name: '구조 보기에서 보기' }).click()
  await expect(panel.getByRole('button', { name: '필터 — 음악 편집에서 고치기' })).toContainText(`주파수 ${before}`)
})

test('MUSIC-STRUCT-01 랙 트랙: 구조에 랙 모듈·케이블 → 랙 모듈 누르면 랙 보기의 그 모듈', async ({ page }) => {
  await page.goto('/?start=example')
  await page.getByRole('button', { name: '음악', exact: true }).click()
  await page.getByLabel('새 트랙 종류').selectOption({ label: '킥(원샷)' })
  await page.getByRole('button', { name: '트랙 추가' }).click()
  await page.getByRole('button', { name: '킥 랙 만들기' }).click()
  await page.getByRole('button', { name: '스텝으로' }).click()
  await expect(page.getByRole('button', { name: /^킥 1번 스텝:/ })).toBeVisible()
  await page.getByRole('button', { name: /^킥 3번 스텝:/ }).click()
  await page.getByRole('button', { name: '구조 보기에서 보기' }).click()
  const panel = page.getByRole('region', { name: '음악 구조(파생 보기)' })
  await expect(panel.getByText('랙 패치(소리는 랙이 냄)', { exact: false })).toBeVisible()
  const links = panel.getByRole('list', { name: '음악 구조 연결' })
  await expect(links.getByText(/^케이블 /)).toHaveCount(6) // 기본 소리 패치 케이블 6개
  await expect(links.getByText(/^음표 스텝 3 → 스텝 입력/)).toBeVisible()
  await panel.getByRole('button', { name: '네 파형 — 음악 편집에서 고치기' }).click()
  const card = page.getByRole('group', { name: '랙 모듈 네 파형' })
  await expect(card).toHaveAttribute('data-jump', '1')
  await expect(page.locator(':focus')).toHaveCount(1)
  expect(await page.evaluate(() => !!(globalThis as unknown as { document: { activeElement: { closest: (q: string) => unknown } | null } }).document.activeElement?.closest('.rack-panel[data-jump="1"]'))).toBe(true)
})
