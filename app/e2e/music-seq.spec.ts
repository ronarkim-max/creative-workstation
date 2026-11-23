/**
 * MUSIC-V1 2단계 — 시퀀서 완성도를 진짜 앱 화면에서(SEQ-02·03·05·08, CMP-02~05 기능 재현). 진짜 Chromium · 진짜 Web Audio(가짜 출력) · 앱 처리기 파일.
 * 판정은 처리기가 보고한 "실제 적용(목표·실제 프레임)"과 앱이 보낸 계획(틱·프레임) — 귀가 아니라 이벤트 로그. 실제 Windows 장치·청취는 요청 표.
 * CMP는 제품 간 비교가 아니라 같은 과제가 우리 앱 한 화면에서 되는지(기능 재현) — 다른 제품과의 시간·조작 수 비교는 후속(#103 11-15).
 */
import { expect, test } from './fixtures.ts'
import type { Page } from '@playwright/test'
import { openMore } from './ui-helpers.ts'

interface Sent { n: number; tick: number; kind: string; track: string; note?: string; step: string; cycle: number; hit: number; pitch?: number; frame: number; epoch: number; value?: number; param?: string }
interface Applied { note: string; target: number; actual: number; epoch: number }
interface Music { bpm: number; tracks: { id: string; name: string; length: number; div: string; steps: { id: string; state: string; offset?: number; velocity?: number; pitches?: number[] }[]; chain: { id: string; type: string; params: Record<string, number> }[] }[] }
const probe = (page: Page) => page.evaluate(() => {
  const t = (globalThis as unknown as { __cwMusic: { transport: { applied: Applied[]; missed: unknown[]; sent: Sent[]; edits: { cutTick: number; sentFrom: number }[]; report: { voices: number; missed: number } | null; epoch: number; state: string; current: Music | null } } }).__cwMusic.transport
  return { applied: t.applied.slice(), missed: t.missed.length, sent: t.sent.slice(), edits: t.edits.slice(), report: t.report, epoch: t.epoch, state: t.state, music: t.current }
})
const doc = (page: Page) => probe(page).then((p) => p.music!)
async function start(page: Page) { await page.goto('/?start=example'); await page.getByRole('button', { name: '음악', exact: true }).click(); await expect(page.getByRole('region', { name: '음악 편집' })).toBeVisible() }
async function addTrack(page: Page, preset: string) { await page.getByLabel('새 트랙 종류').selectOption({ label: preset }); await page.getByRole('button', { name: '트랙 추가' }).click() }
const cell = (page: Page, track: string, i: number) => page.getByRole('button', { name: new RegExp(`^${track} ${i}번 스텝:`) })
async function fill(page: Page, label: string, value: string) { const f = page.getByLabel(label, { exact: true }); await f.fill(value); await f.press('Enter') }
async function bpm(page: Page, v: number) { await page.getByLabel('BPM', { exact: true }).fill(String(v)) }
const stall = (page: Page, ms: number, every: number, total: number) => page.evaluate(({ ms, every, total }) => new Promise<void>((done) => {
  const until = performance.now() + total
  const id = setInterval(() => { const t = performance.now(); while (performance.now() - t < ms) { /* 메인 스레드를 막음 */ } if (performance.now() > until) { clearInterval(id); done() } }, every)
}), { ms, every, total })

test('@realtime SEQ-02·CMP-02 폴리미터: 16스텝 킥 · 7스텝 햇 · 5스텝 베이스 — 각자 순환 · 화면이 70ms씩 막혀도 목표 프레임 그대로 · 햇만 16분 셋잇단 후 그 변경만 실행 취소', async ({ page }) => {
  await start(page)
  await addTrack(page, '킥(원샷)'); await addTrack(page, '햇(원샷)'); await addTrack(page, 'FM 베이스')
  await cell(page, '킥', 1).click()
  await fill(page, '햇 길이', '7'); await cell(page, '햇', 1).click()
  await fill(page, 'FM 베이스 길이', '5'); await cell(page, 'FM 베이스', 1).click()
  await bpm(page, 240)
  await page.getByRole('button', { name: '재생' }).click()
  await stall(page, 70, 100, 3000) // 화면 버벅임(메인 스레드 70ms 막힘 / 100ms) — 예약 여유 200ms 안
  // 112스텝(7마디 · 240 BPM에서 7초)까지 실제로 울 때까지
  await expect.poll(async () => { const q = await probe(page); return q.applied.length && q.sent.some((e) => e.kind === 'on' && e.tick === 112 * 960) && q.applied.at(-1)!.target > q.sent.find((e) => e.tick === 112 * 960)!.frame }, { timeout: 20_000 }).toBe(true)
  const p = await probe(page), m = p.music!
  expect(p.missed).toBe(0)
  for (const a of p.applied) expect(a.actual).toBe(a.target)
  const id = (n: string) => m.tracks.find((t) => t.name === n)!.id
  const steps = (n: string) => p.sent.filter((e) => e.kind === 'on' && e.track === id(n)).map((e) => e.tick / 960)
  const k = steps('킥'), h = steps('햇'), b = steps('FM 베이스')
  expect(k.slice(0, 3)).toEqual([0, 16, 32]); expect(h.slice(0, 5)).toEqual([0, 7, 14, 21, 28]); expect(b.slice(0, 7)).toEqual([0, 5, 10, 15, 20, 25, 30])
  expect(h.filter((x) => k.includes(x) && x > 0)[0]).toBe(112) // 다시 맞는 첫 곳 = 112스텝(7마디)
  // 처리기 프레임 간격 = 절대식(240 BPM 16분 = 3000프레임 @48k — 장치 rate로)
  const sr = await page.evaluate(() => (globalThis as unknown as { __cwMusic: { transport: { sampleRate: number } } }).__cwMusic.transport.sampleRate)
  const hatFrames = p.applied.filter((a) => a.note.startsWith(id('햇'))).map((a) => a.actual)
  expect(hatFrames[1]! - hatFrames[0]!).toBe(Math.round((7 * 960 * sr * 60) / (3840 * 240)))
  await page.getByRole('button', { name: '정지' }).click()
  await page.getByLabel('햇 분할').selectOption('1/16t')
  expect((await doc(page)).tracks.find((t) => t.name === '햇')!.div).toBe('1/16t')
  await page.getByRole('button', { name: '음악 실행 취소' }).click()
  const after = await doc(page)
  expect(after.tracks.map((t) => [t.name, t.length, t.div])).toEqual([['킥', 16, '1/16'], ['햇', 7, '1/16'], ['FM 베이스', 5, '1/16']])
})

// MUSIC-PRO 3(2026-11-15): 시퀀서 시계가 소리 스레드 안으로 옮겨 감 → 화면(메인 스레드)이 600ms 멈춰도 계획은 처리기가 하므로 놓침이 생기지 않아야 한다(예전 판정 "놓침 > 0"은
// 메인이 200ms 앞까지만 계획하던 구조의 성질이었고, 이제는 틀린 기대). "소리 스레드가 늦으면 놓침으로 세고 몰아 치지 않음"은 소리 스레드 쪽에서만 생기므로
// 단위 시험(src/loop/music-player.test.ts '소리 스레드가 늦으면…' · music-modules.test.ts '늦게 온 음 켜기는 놓침…')이 지킨다 — 약화가 아니라 옮김.
test('@realtime SEQ-05 연주 중: 화면이 600ms 멈춰도 놓침 0 · 모든 적용 = 목표 프레임(시계는 소리 스레드) · 편집은 경계 뒤 반영 · 뮤트 · 장치 재시작은 새 세대 · 정지하면 보이스 0', async ({ page }) => {
  await start(page)
  await addTrack(page, '햇(원샷)')
  for (let i = 1; i <= 16; i++) await cell(page, '햇', i).click()
  await bpm(page, 240)
  await page.getByRole('button', { name: '재생' }).click()
  await expect.poll(async () => (await probe(page)).applied.length, { timeout: 10_000 }).toBeGreaterThan(8)
  const n0Stall = (await probe(page)).applied.length
  await page.evaluate(() => { const t = performance.now(); while (performance.now() - t < 600) { /* 예전 예약 여유(200ms)를 넘는 메인 스레드 정지 */ } })
  // 멈춘 600ms 동안(240 BPM 16분 = 62.5ms 간격 → 약 9음)도 소리 스레드가 계획·적용했고 놓친 것이 없음
  await expect.poll(async () => (await probe(page)).applied.length - n0Stall, { timeout: 10_000 }).toBeGreaterThan(9)
  const p1 = await probe(page)
  expect(p1.missed).toBe(0)
  expect(p1.report?.missed ?? 0).toBe(0)
  for (const a of p1.applied) expect(a.actual).toBe(a.target)
  // 적용된 음 사이 간격이 일정(멈춤 구간에 빈 곳·몰아 치기 없음): 장치 rate로 16분 = sr·60/(240·4) — 44.1k에서는 2756.25라 반올림한 절대 프레임 사이가 2756·2757
  const sr = await page.evaluate(() => (globalThis as unknown as { __cwMusic: { transport: { sampleRate: number } } }).__cwMusic.transport.sampleRate)
  const fr = p1.applied.map((a) => a.actual), gap = (960 * sr * 60) / (3840 * 240)
  for (let i = 1; i < fr.length; i++) expect(Math.abs(fr[i]! - fr[i - 1]! - gap)).toBeLessThan(1)
  // 연주 중 편집: 2번 스텝을 끄면 그 뒤 계획에 그 셀이 없음
  // 판정 기준(2026-11-15 고침): 편집이 소리 스레드 쪽에 닿은 순간(편집 기록의 sentFrom) 뒤에 보낸 것만 "바꾼 뒤 계획"이다.
  // 예전에는 클릭 전에 잰 최대 tick을 기준으로 했는데, 부하가 크면 클릭이 닿기 전에도 계획이 더 나가 편집 전에 보낸 2번 스텝이 섞였다(제품 결함 아님 — 편집 전 계획).
  const editsBefore = (await probe(page)).edits.length
  await cell(page, '햇', 2).click()
  await page.waitForTimeout(800)
  const p2 = await probe(page), m = p2.music!, s2 = m.tracks[0]!.steps[1]!.id
  expect(p2.edits.length).toBeGreaterThan(editsBefore)
  const edit = p2.edits[p2.edits.length - 1]!
  const later = p2.sent.filter((e) => e.kind === 'on' && e.n >= edit.sentFrom) // 바꾼 뒤 새로 계획한 것
  expect(later.length).toBeGreaterThan(3); expect(later.some((e) => e.step === s2)).toBe(false)
  // 뮤트: 그 뒤 음 없음
  await page.getByRole('button', { name: '햇 뮤트' }).click()
  await page.waitForTimeout(300)
  const n0 = (await probe(page)).applied.length
  await page.waitForTimeout(600)
  expect((await probe(page)).applied.length - n0).toBeLessThanOrEqual(1)
  await page.getByRole('button', { name: '햇 뮤트' }).click()
  // 장치 재시작: 세대 +1, 새 세대 음만 이어서
  const e0 = (await probe(page)).epoch
  await page.evaluate(() => (globalThis as unknown as { __cwMusic: { transport: { restartDevice(): Promise<void> } } }).__cwMusic.transport.restartDevice())
  await expect.poll(async () => (await probe(page)).applied.filter((a) => a.epoch === e0 + 1).length, { timeout: 10_000 }).toBeGreaterThan(3)
  for (const a of (await probe(page)).applied.filter((x) => x.epoch === e0 + 1)) expect(a.actual).toBe(a.target)
  await page.getByRole('button', { name: '정지' }).click()
  await expect.poll(async () => (await probe(page)).report?.voices ?? -1, { timeout: 5000 }).toBe(0)
})

test('SEQ-03·CMP-03 한 셀에서: 화음 · 4연타(가속) · 미세 타이밍 · 확률 · 8회차 중 8번째만 · 필터 락 — 예정 보기와 계획 이벤트가 일치', async ({ page }) => {
  await start(page)
  await addTrack(page, '화음(신스+필터)')
  await cell(page, '화음', 5).click()
  await fill(page, '음정(쉼표로 화음)', '60,64,67')
  await page.getByLabel('연타 곡선').selectOption('accel')
  await page.getByLabel('연타 개수').selectOption('4')
  await fill(page, '미세 타이밍', '-10')
  await page.getByLabel('조건', { exact: true }).selectOption('nth:8:8')
  await page.getByLabel('락 걸 값').selectOption({ label: '필터 · 주파수' })
  await page.getByRole('button', { name: '락 더하기(지금 값)' }).click()
  await fill(page, '락 값 주파수', '400')
  const m = await doc(page), s = m.tracks[0]!.steps[4]! as unknown as { pitches: number[]; ratchet: { n: number; at: number[] }; offset: number; cond: { kind: string; at: number; of: number }; locks: { value: number }[] }
  expect(s.pitches).toEqual([60, 64, 67]); expect(s.ratchet.n).toBe(4); expect(s.offset).toBeCloseTo(-0.1); expect(s.cond).toEqual({ kind: 'nth', at: 8, of: 8 }); expect(s.locks[0]!.value).toBe(400)
  const at = s.ratchet.at
  expect(at[1]! < 0.25).toBe(true) // 가속: 처음 간격이 균등보다 좁음
  await expect(page.getByLabel('예정 이벤트')).toContainText('조건이 이 회차가 아님')
  await fill(page, '미리 볼 회차', '7')
  const list = page.getByLabel('예정 이벤트').getByRole('listitem')
  await expect(list.filter({ hasText: /^켜기/ })).toHaveCount(12) // 3음 × 4타
  const base = 7 * 16 * 960 + 4 * 960 - 96
  await expect(list.filter({ hasText: `켜기 · 틱 ${base} ` })).toHaveCount(3)
  await expect(list.filter({ hasText: /^락 ·/ })).toContainText('cutoff=400')
  // MUSIC-SEQ-DESIGN: 셀 이름이 조건 종류까지 말함(셀 오른쪽 위 글자와 같은 '8:8') — 예전 '조건'보다 더 구체적
  await expect(cell(page, '화음', 5)).toHaveAccessibleName(/화음 3 · 연타 4 · 시점 -10% · 조건 8:8 · 락 1/)
  await expect(cell(page, '화음', 5).locator('.seq-cond')).toHaveText('8:8')
  await expect(cell(page, '화음', 5).locator('.seq-lock')).toHaveText('◆')
  await expect(cell(page, '화음', 5).locator('.seq-rat i')).toHaveCount(4)
})

test('CMP-04 어긋난 그루브 옮기기: 햇 8셀의 미세 타이밍·세기만 스네어로 — 스네어의 켬/끔·음정은 그대로 · 실행 취소 한 번에 되돌림', async ({ page }) => {
  await start(page)
  await addTrack(page, '햇(원샷)'); await addTrack(page, '스네어(원샷)')
  // 햇 1~8: 오프셋·세기 서로 다르게
  for (let i = 1; i <= 8; i++) { await cell(page, '햇', i).click(); if (i % 2 === 0) { await fill(page, '미세 타이밍', String(i * 3)); await fill(page, '세기', String(60 + i * 5)) } }
  await cell(page, '스네어', 3).click(); await cell(page, '스네어', 7).click()
  await fill(page, '음정(쉼표로 화음)', '50')
  // 햇 1~8 범위 선택 → 미세 타이밍·세기만 복사
  await cell(page, '햇', 8).focus(); await page.keyboard.press('ArrowLeft'); await page.keyboard.press('ArrowRight') // 키보드로 고르기(켜고 끄지 않음)
  await cell(page, '햇', 1).click({ modifiers: ['Shift'] }) // 범위
  await expect(page.getByRole('heading', { name: '햇 1~8번 (8칸)' })).toBeVisible()
  for (const a of ['켬/강세', '음정', '게이트', '이음', '확률', '연타', '조건', '락', '락만']) await page.getByLabel(`복사 속성 ${a}`, { exact: true }).uncheck()
  await page.getByLabel('복사 속성 미세 타이밍').check(); await page.getByLabel('복사 속성 세기').check()
  await page.getByRole('button', { name: '복사(Ctrl+C)' }).click()
  const before = await doc(page)
  await cell(page, '햇', 1).focus(); await page.keyboard.press('ArrowDown') // 스네어 1번 고르기(켜고 끄지 않음)
  await expect(page.getByRole('heading', { name: '스네어 1번 스텝' })).toBeVisible()
  await page.getByRole('button', { name: '여기에 붙여넣기(Ctrl+V)' }).click()
  const after = await doc(page)
  const hat = after.tracks[0]!.steps.slice(0, 8), sn = after.tracks[1]!.steps.slice(0, 8), snB = before.tracks[1]!.steps.slice(0, 8)
  expect(sn.map((s) => s.offset)).toEqual(hat.map((s) => s.offset)); expect(sn.map((s) => s.velocity)).toEqual(hat.map((s) => s.velocity))
  expect(sn.map((s) => s.state)).toEqual(snB.map((s) => s.state)); expect(sn.map((s) => s.pitches)).toEqual(snB.map((s) => s.pitches)); expect(sn.map((s) => s.id)).toEqual(snB.map((s) => s.id))
  await page.getByRole('button', { name: '음악 실행 취소' }).click()
  expect((await doc(page)).tracks[1]!.steps.slice(0, 8)).toEqual(snB)
})

test('범위 편집: 여러 셀이면 "여러 값" · + 더하기는 각 셀의 차이를 지키고 범위 끝에서만 자름', async ({ page }) => {
  await start(page)
  await addTrack(page, '햇(원샷)')
  await cell(page, '햇', 1).click(); await fill(page, '세기', '100')
  await cell(page, '햇', 2).click(); await fill(page, '세기', '120')
  await cell(page, '햇', 1).click({ modifiers: ['Shift'] })
  await expect(page.getByLabel('세기', { exact: true })).toHaveAttribute('placeholder', '여러 값')
  await page.getByText('+ 더하기').click()
  await fill(page, '세기', '10')
  expect((await doc(page)).tracks[0]!.steps.slice(0, 2).map((s) => s.velocity)).toEqual([110, 127])
})

test('SEQ-08·CMP-05 화음 이음: 4음 → 다음 셀 공통 2음은 다시 치지 않음 · FM 지수 락 · 키보드로 셀 상세', async ({ page }) => {
  await start(page)
  await addTrack(page, 'FM 베이스')
  await cell(page, 'FM 베이스', 1).click(); await fill(page, '음정(쉼표로 화음)', '48,55,60,64'); await page.getByLabel('이음', { exact: true }).check()
  await cell(page, 'FM 베이스', 2).click(); await fill(page, '음정(쉼표로 화음)', '55,60,67')
  await page.getByLabel('락 걸 값').selectOption({ label: 'FM 음원(2-오퍼레이터) · 변조 지수' })
  await page.getByRole('button', { name: '락 더하기(지금 값)' }).click()
  await fill(page, '락 값 변조 지수', '9')
  await fill(page, '미리 볼 회차', '0')
  const list = page.getByLabel('예정 이벤트').getByRole('listitem')
  await expect(list.filter({ hasText: /^켜기/ })).toHaveCount(1) // 67만 새로
  await expect(list.filter({ hasText: /^켜기/ })).toContainText('음 67')
  await expect(list.filter({ hasText: /^락 ·/ })).toContainText('index=9')
  // 키보드: 셀 → 오른쪽 → Space(끔) → 왼쪽 → 상세 제목
  await cell(page, 'FM 베이스', 2).focus(); await page.keyboard.press('ArrowRight'); await page.keyboard.press('Space')
  await expect(cell(page, 'FM 베이스', 3)).toHaveAccessibleName(/켬/)
  await page.keyboard.press('ArrowLeft')
  await expect(page.getByRole('heading', { name: 'FM 베이스 2번 스텝' })).toBeVisible()
})

test('@realtime 시작 마디: 2마디부터 재생 — 계획은 그 마디부터, 앞 마디에서 이어지는 Gate 음은 시작점에서 다시', async ({ page }) => {
  await start(page)
  await addTrack(page, 'FM 베이스')
  await page.getByLabel('FM 베이스 발음 방식').selectOption('gate')
  await page.getByLabel('FM 베이스 길이').fill('32') // 2마디 길이 트랙: 모두 켠 Gate = 0틱부터 2마디 내내 한 음
  for (let i = 1; i <= 32; i++) await cell(page, 'FM 베이스', i).click()
  await openMore(page)
  await page.getByLabel('시작 마디').fill('2')
  await page.getByRole('button', { name: '재생' }).click()
  await expect.poll(async () => (await probe(page)).applied.length, { timeout: 10_000 }).toBeGreaterThan(2)
  const p = await probe(page)
  const ons = p.sent.filter((e) => e.kind === 'on')
  expect(ons[0]!.tick).toBe(15360) // 2마디 시작(4/4 · 3840 PPQ)
  expect((ons[0] as unknown as { restored?: boolean }).restored).toBe(true) // 0틱에서 시작한 음을 시작점에서 다시
  for (const a of p.applied) expect(a.actual).toBe(a.target)
  await page.getByRole('button', { name: '정지' }).click()
})
