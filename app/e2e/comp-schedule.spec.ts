// CW-302 S1 — 공통 시간표 상태가 외부 연결 칸에 정직하게 보임(진짜 브라우저 · 데스크톱 다리 없음).
// 결과 화면이 돌면 작품 시간이 가고, 다리가 없는 TD는 "기다리는 중"(가짜 값 없음). TD leader의 끊김 멈춤·재맞춤은 단위 시험(comp-schedule.test.ts — 연결 알림이 필요).
import { expect } from '@playwright/test'
import { test } from './fixtures.ts'
import { recordedAtLeast } from './wait.ts'
import { savedProjectBytes } from './save.ts'

test('CW-302 S1·S3: 공통 시간표 — 네 영역·외부 앱 넷 실행기 상태 · TD 기다림(가짜 값 없음) · 결과 화면이 작품 시간을 냄 · leader 바꾸면 세대 +1', async ({ page }) => {
  await page.goto('/?start=example')
  await page.getByRole('button', { name: '구조', exact: true }).click()
  await page.getByText('외부 프로그램 연결 · Max / TouchDesigner / Blender').click()
  const panel = page.getByRole('region', { name: '공통 시간표' })
  await expect(panel).toBeVisible()
  const execs = panel.getByRole('list', { name: '실행기 상태' }).getByRole('listitem')
  await expect(execs).toHaveCount(7) // S3: 외부 앱 넷(td·blender·live·max)이 같은 계약
  for (const id of ['td', 'blender', 'live', 'max']) await expect(execs.filter({ hasText: `센서·외부 앱 · ${id} ·` })).toContainText('기다리는 중')
  await expect(panel.getByRole('list', { name: '공통 시간표 알림' })).toContainText('가짜 값으로 채우지 않아요')
  const t = async () => Number(/작품 시간 ([\d.]+)초/.exec((await panel.textContent()) ?? '')?.[1] ?? NaN)
  await page.getByRole('button', { name: '결과', exact: true }).click()
  await page.waitForTimeout(1500)
  await page.getByRole('button', { name: '구조', exact: true }).click()
  const a = await t()
  expect(a).toBeGreaterThan(0) // 결과 바퀴가 작품 시간을 냄(기본 leader)
  await expect(panel.getByLabel('박자를 이끄는 쪽')).toHaveValue('app-result')
  await panel.getByLabel('박자를 이끄는 쪽').selectOption('td')
  await expect(panel).toContainText('세대 1') // leader 바꿈 = 세대 +1(끊김을 넘어 바꿔 계산하지 않음)
})

// S2(11-16 21:59 승인): 작품 시간축 — 템포 하나(장면 박자·음악 BPM이 작품 템포를 따라감) · Undo 한 칸 · 저장 왕복
test('CW-302 S2: 작품 시간축 저장 → 작품 템포를 바꾸면 장면 박자·음악 BPM이 같은 템포 · 장면에서 바꿔도 시간축이 따라감 · Undo로 함께 되돌림 · 저장 파일에 timeline', async ({ page }) => {
  test.setTimeout(90_000)
  await page.goto('/?start=work1'); await recordedAtLeast(page, 0.5)
  await page.getByRole('button', { name: '구조', exact: true }).click()
  const panel = page.getByRole('region', { name: '공통 시간표' })
  /** 구조 보기로 가서 외부 연결 칸을 펼침(보기를 바꾸면 다시 접힘) */
  const structure = async () => { await page.getByRole('button', { name: '구조', exact: true }).click(); if (!(await panel.isVisible())) await page.getByText('외부 프로그램 연결 · Max / TouchDesigner / Blender').click(); await expect(panel).toBeVisible() }
  await structure()
  await expect(panel).toContainText('작품 시간축 없음')
  await panel.getByRole('button', { name: '작품에 시간축 저장(템포 하나로)' }).click()
  const bpm1 = panel.getByRole('spinbutton', { name: '템포 점 1 BPM' })
  await expect(bpm1).toHaveValue('120')
  await bpm1.fill('96'); await bpm1.press('Enter')
  await expect(panel).toContainText('0박~ 96 BPM')
  // 음악 편집기 BPM = 작품 템포
  await page.getByRole('button', { name: '음악', exact: true }).click()
  await expect(page.getByRole('region', { name: '음악 편집' }).getByLabel('BPM')).toHaveValue('96')
  await page.getByRole('button', { name: '음악 편집 닫기' }).click()
  // 장면 막대(그림 쪽 박자) = 작품 템포 → 장면에서 바꾸면 시간축·음악도(장면 막대는 버전이 있어야 — 원래 작품의 시간축을 그대로 지닌 후보)
  await page.getByRole('button', { name: '구조', exact: true }).click()
  await page.getByRole('button', { name: '법칙이 다른 후보 만들기' }).click()
  await page.getByRole('button', { name: '결과', exact: true }).click()
  await page.getByRole('navigation', { name: '버전 비교' }).getByRole('button', { name: '장면' }).click()
  const bar = page.getByRole('region', { name: '장면' })
  await bar.getByLabel('박자 켜기').check()
  const sb = bar.getByRole('spinbutton', { name: '템포(BPM)' })
  await expect(sb).toHaveValue('96')
  await sb.click(); await page.keyboard.press('Control+a'); await page.keyboard.type('132'); await page.keyboard.press('Enter')
  await expect(sb).toHaveValue('132')
  await structure()
  await expect(panel.getByRole('spinbutton', { name: '템포 점 1 BPM' })).toHaveValue('132')
  await page.getByRole('button', { name: '음악', exact: true }).click()
  await expect(page.getByRole('region', { name: '음악 편집' }).getByLabel('BPM')).toHaveValue('132')
  await page.getByRole('button', { name: '음악 편집 닫기' }).click()
  // Undo 한 칸 = 세 곳 함께 96으로
  await page.getByRole('button', { name: '구조', exact: true }).click()
  await page.getByRole('button', { name: '실행 취소' }).click()
  await structure()
  await expect(panel.getByRole('spinbutton', { name: '템포 점 1 BPM' })).toHaveValue('96')
  await page.getByRole('button', { name: '음악', exact: true }).click()
  await expect(page.getByRole('region', { name: '음악 편집' }).getByLabel('BPM')).toHaveValue('96')
  await page.getByRole('button', { name: '음악 편집 닫기' }).click()
  // 반복·leader도 작품에 → 저장 파일
  await structure()
  await panel.getByLabel('반복').check()
  await panel.getByLabel('박자를 이끄는 쪽').selectOption('blender')
  await expect(panel).toContainText('Blender') // leader = Blender(끊김 = 멈춤 규칙 — 다리가 없으니 기다림)
  const saved = JSON.parse((await savedProjectBytes(page)).toString('utf8'))
  expect(saved.timeline).toEqual({ tempo: [{ atBeat: 0, bpm: 96 }], beatsPerBar: 4, loop: { startBeat: 0, lengthBeats: 16 }, leader: 'blender', tempoOwner: 'app' })
  expect(saved.timing.bpm).toBe(96)
})

test('@realtime CW-302 S2: 템포 지도(0박 90 → 4박 150) — 음악 처리기가 4박에서 템포를 바꿔 계획(보고 BPM 90 → 150)', async ({ page }) => {
  test.setTimeout(90_000)
  await page.goto('/?start=example')
  await page.getByRole('button', { name: '구조', exact: true }).click()
  await page.getByText('외부 프로그램 연결 · Max / TouchDesigner / Blender').click()
  const panel = page.getByRole('region', { name: '공통 시간표' })
  await panel.getByRole('button', { name: '작품에 시간축 저장(템포 하나로)' }).click()
  const b1 = panel.getByRole('spinbutton', { name: '템포 점 1 BPM' }); await b1.fill('90'); await b1.press('Enter')
  await panel.getByRole('button', { name: '템포 바뀌는 점 더하기' }).click()
  const at2 = panel.getByRole('spinbutton', { name: '템포 점 2 박' }); await at2.fill('4'); await at2.press('Enter')
  const b2 = panel.getByRole('spinbutton', { name: '템포 점 2 BPM' }); await b2.fill('150'); await b2.press('Enter')
  await expect(panel).toContainText('0박~ 90 · 4박~ 150 BPM')
  await page.getByRole('button', { name: '음악', exact: true }).click()
  await expect(page.getByRole('region', { name: '음악 편집' }).getByLabel('BPM')).toHaveValue('90')
  await page.getByLabel('새 트랙 종류').selectOption({ label: '킥(원샷)' })
  await page.getByRole('button', { name: '트랙 추가' }).click()
  for (const i of [1, 5, 9, 13]) await page.getByRole('button', { name: `킥 ${i}번 스텝: 끔` }).click()
  await page.getByRole('button', { name: '재생' }).click()
  const bpm = () => page.evaluate(() => (globalThis as unknown as { __cwMusic: { transport: { report: { bpm?: number } | null } } }).__cwMusic.transport.report?.bpm ?? null)
  await expect.poll(bpm, { timeout: 15_000 }).toBe(150) // 4박(90 BPM에서 2.67초) 뒤 처리기가 새 구간
  // 처리기가 계획한 켜기의 프레임 간격: 4박 전은 90 BPM, 뒤는 150 BPM(같은 처리기·한 재생 안)
  type S = { tick: number; frame: number; kind: string }
  const read = () => page.evaluate(() => (globalThis as unknown as { __cwMusic: { transport: { sent: S[] } } }).__cwMusic.transport.sent.map((e) => ({ tick: e.tick, frame: e.frame, kind: e.kind })))
  const onsOf = (sent: S[]) => [...new Map(sent.filter((e) => e.kind === 'on').map((e) => [e.tick, e])).values()].sort((x, y) => x.tick - y.tick)
  await expect.poll(async () => onsOf(await read()).filter((e) => e.tick >= 4 * 3840).length, { timeout: 10_000 }).toBeGreaterThanOrEqual(3) // 경계 뒤 켜기가 몇 개 계획될 때까지
  const ons = onsOf(await read())
  const perBeat = (a: S, b: S) => ((b.frame - a.frame) / (b.tick - a.tick)) * 3840
  const before = ons.filter((e) => e.tick < 4 * 3840), after = ons.filter((e) => e.tick >= 4 * 3840)
  expect(before.length).toBeGreaterThanOrEqual(2); expect(after.length).toBeGreaterThanOrEqual(2)
  const fb = perBeat(before[0]!, before[before.length - 1]!), fa = perBeat(after[0]!, after[after.length - 1]!)
  expect(fb / fa).toBeCloseTo(150 / 90, 2) // 박 길이 비 = 템포 비
  await page.getByRole('button', { name: '정지' }).click()
})

// LAT-COMP-01: 공통 시간표 칸 안의 지연 보정 — 기본 끔·못 재면 정확도 모름 · 사람이 앱마다 ms를 직접 정함(이 컴퓨터에 저장 — 다시 열어도 그대로) · 다리 없으면 못 잰다고
test('LAT-COMP-01: 지연 보정 — 기본 끔 · 잰 값 없으면 정확도 모름 · Max 직접 40 ms(다시 열어도 그대로) · 다리 없는 TD 재기는 데스크톱에서만', async ({ page }) => {
  await page.goto('/?start=example')
  await page.getByRole('button', { name: '구조', exact: true }).click()
  await page.getByText('외부 프로그램 연결 · Max / TouchDesigner / Blender').click()
  const panel = page.getByRole('region', { name: '공통 시간표' })
  await panel.getByText('지연 보정(앱마다 미리 보내기)').click()
  await expect(panel.getByText('지연 보정(앱마다 미리 보내기)')).toContainText('TouchDesigner 끔 · Max 끔 · 앱 안 Blender 끔 · Pure Data(밖) 끔')
  await expect(panel.getByLabel('Max 잰 값')).toHaveText('잰 값 없음(정확도 모름)')
  await panel.getByLabel('Max 보정 방식').selectOption('measured')
  await expect(panel.getByLabel('Max 지금 보정')).toContainText('정확도 모름')
  await panel.getByLabel('Max 보정 방식').selectOption('manual')
  const ms = panel.getByRole('spinbutton', { name: 'Max 직접 ms' })
  await ms.fill('40'); await ms.press('Enter')
  await expect(panel.getByLabel('Max 지금 보정')).toContainText('직접 40 ms 앞당김')
  await expect(panel.getByLabel('Pure Data(밖) 보정 방식').locator('option')).toHaveText(['끔(제때 보냄)', '직접 ms']) // Pd는 잴 길이 없어 '잰 값' 없음
  await panel.locator('li[data-app="touchdesigner"]').getByRole('button', { name: '확인 왕복으로 재기' }).click()
  await expect(panel.getByLabel('TouchDesigner 지금 보정')).toContainText('데스크톱 앱에서만')
  await panel.screenshot({ path: test.info().outputPath('lat-comp.png') })
  await page.reload()
  await page.getByRole('button', { name: '구조', exact: true }).click()
  await page.getByText('외부 프로그램 연결 · Max / TouchDesigner / Blender').click()
  await expect(page.getByRole('region', { name: '공통 시간표' }).getByText('지연 보정(앱마다 미리 보내기)')).toContainText('Max 40 ms')
})
