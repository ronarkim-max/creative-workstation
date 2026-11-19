/**
 * SEQ-TYPES-01 · SEQ-OUT-01 (사용자 11-19 22:16 "미디 시퀀스도 찍을 수 있고 … 블렌더·퓨어 데이터·맥스·터치 디자이너 … 다 연결이 되게"):
 * 진짜 Chromium · 진짜 Web Audio(가짜 출력 장치) · 앱이 실제로 쓰는 처리기.
 * 1) 트랙을 MIDI로 → 피아노롤에 A4 음을 그림 → 재생(적용 = 목표 · 놓침 0) → 같은 엔진으로 그린 WAV에 440Hz 계열 에너지 → 실행 취소로 음이 사라짐.
 * 2) CV 레인 + 출력(Gate → TouchDesigner · 레인 → Max · Velocity → Blender) → 재생 → 가짜 보내기 끝점에 순서대로 · 도착 간격 ≈ 틱 간격.
 *    TD·Max는 브라우저라 데스크톱 다리 대신 시험 끝점(__cwSeqOut.register)으로 받음 — 실제 UDP 도착은 desktop/connections-seq.test.cjs.
 */
import { expect, test } from './fixtures.ts'
import type { Page } from '@playwright/test'

type Probe = { transport: { applied: { target: number; actual: number }[]; missed: unknown[]; state: string; current: unknown } }
const probe = (page: Page) => page.evaluate(() => { const t = (globalThis as unknown as { __cwMusic: Probe }).__cwMusic.transport; return { applied: t.applied.slice(), missed: t.missed.length, state: t.state } })

async function openMusic(page: Page) {
  await page.getByRole('button', { name: '음악', exact: true }).click()
  await expect(page.getByRole('region', { name: '음악 편집' })).toBeVisible()
}
async function addTrack(page: Page, preset: string) {
  await page.getByLabel('새 트랙 종류').selectOption({ label: preset })
  await page.getByRole('button', { name: '트랙 추가' }).click()
}

test('@realtime MIDI 클립: 피아노롤에 음 그리기 → 재생(놓침 0) → WAV에 그 음 높이 → 실행 취소', async ({ page }) => {
  await page.goto('/?start=example')
  await openMusic(page)
  await addTrack(page, 'FM 베이스')
  await page.getByLabel('FM 베이스 Seq').selectOption('clip')
  const grid = page.locator('[data-clip-grid]')
  await expect(grid).toBeVisible()
  const box = (await grid.boundingBox())!
  // 기본 음역 48..71 → A4(69)는 위에서 세 번째 줄(줄 높이 12px). 1/16 격자 · 한 박(34px × 4) 끌기
  const y = box.y + 2 * 12 + 6
  await page.mouse.move(box.x + 3, y); await page.mouse.down()
  await page.mouse.move(box.x + 34 * 4 - 10, y, { steps: 4 }); await page.mouse.up() // 끝은 격자 위로 올림(ceil) → 한 박 = 3840틱
  const note = page.getByRole('button', { name: /^A4 · 1\.1\.1 · 3840 ticks/ })
  await expect(note).toBeVisible()
  await page.getByRole('button', { name: '재생' }).click()
  await expect.poll(async () => (await probe(page)).applied.length, { timeout: 15_000 }).toBeGreaterThanOrEqual(2)
  const p = await probe(page)
  expect(p.missed).toBe(0)
  for (const a of p.applied) expect(a.actual).toBe(a.target)
  await page.getByRole('button', { name: '정지' }).click()
  // 같은 엔진으로 그린 WAV(앱의 render 손잡이 = WAV 내보내기와 같은 함수)
  const e = await page.evaluate(() => {
    const g = globalThis as unknown as { __cwMusic: { transport: { current: unknown }; render: (m: unknown, o: unknown) => { L: Float32Array; plan: { kind: string; pitch?: number }[] } } }
    const r = g.__cwMusic.render(g.__cwMusic.transport.current, { sampleRate: 48000, bars: 1 })
    const gz = (f: number) => { const k = 2 * Math.cos((2 * Math.PI * f) / 48000); let s1 = 0, s2 = 0; for (let i = 2400; i < 40000; i++) { const s0 = r.L[i]! + k * s1 - s2; s2 = s1; s1 = s0 } return s1 * s1 + s2 * s2 - k * s1 * s2 }
    return { ons: r.plan.filter((x) => x.kind === 'on').map((x) => x.pitch), near: Math.max(gz(110), gz(220), gz(440), gz(880)), off: Math.max(gz(311), gz(622)) }
  })
  expect(e.ons).toEqual([69])
  expect(e.near).toBeGreaterThan(5 * e.off)
  await page.getByRole('button', { name: '음악 실행 취소' }).click()
  await expect(note).toHaveCount(0)
})

test('@realtime CV 레인 · 출력: Gate → TD · 레인 → Max · Velocity → Blender — 순서와 도착 간격', async ({ page }) => {
  await page.goto('/?start=example')
  await page.evaluate(() => {
    const g = globalThis as unknown as { __seqGot: { app: string; address: string; args: number[]; tick: number; at: number }[]; __cwSeqOut?: { register: (a: string, f: (m: { address: string; args: number[]; tick: number }[]) => Promise<{ status: string }>) => void } }
    g.__seqGot = []
    const rec = (app: string) => async (msgs: { address: string; args: number[]; tick: number }[]) => { for (const m of msgs) g.__seqGot.push({ app, ...m, at: performance.now() }); return { status: 'ok' } }
    // 모듈이 아직 안 불렸을 수 있어 음악을 연 뒤 다시 붙임(아래)
    ;(g as unknown as { __seqRec: typeof rec }).__seqRec = rec
  })
  await openMusic(page)
  await addTrack(page, 'FM 베이스')
  for (const i of [1, 5, 9, 13]) await page.getByRole('button', { name: `FM 베이스 ${i}번 스텝: 끔` }).click()
  await page.getByRole('button', { name: 'FM 베이스 CV 레인 추가' }).click()
  const lane = page.getByRole('group', { name: 'CV 1 곡선' })
  const lb = (await lane.boundingBox())!
  await page.mouse.click(lb.x + lb.width / 2, lb.y + 2) // 가운데(2박)에 1에 가까운 점
  await expect(page.locator('.lane-point')).toHaveCount(2)
  const add = async (what: string, app: string, name: string, laneName?: string) => {
    await page.getByLabel('출력 종류').selectOption({ label: what })
    if (laneName) await page.getByLabel('출력 레인').selectOption({ label: laneName })
    await page.getByLabel('출력 앱').selectOption({ label: app })
    await page.getByLabel('출력 이름').fill(name)
    await page.getByRole('button', { name: '출력 추가하기' }).click()
    await expect(page.locator(`[data-out]`).filter({ hasText: app })).not.toHaveCount(0)
  }
  await add('Gate', 'TouchDesigner', 'gate')
  await add('CV lane', 'Max', 'cv', 'CV 1')
  await add('Velocity', 'Blender', 'vel')
  await page.evaluate(() => {
    const g = globalThis as unknown as { __seqRec: (a: string) => unknown; __cwSeqOut: { register: (a: string, f: unknown) => void } }
    g.__cwSeqOut.register('touchdesigner', g.__seqRec('touchdesigner')); g.__cwSeqOut.register('max', g.__seqRec('max'))
  })
  await page.getByRole('button', { name: '재생' }).click()
  await expect.poll(() => page.evaluate(() => (globalThis as unknown as { __seqGot: { address: string }[] }).__seqGot.filter((m) => m.address === '/cw/seq/gate').length), { timeout: 15_000 }).toBeGreaterThanOrEqual(8)
  const blender = await page.evaluate(() => [...(globalThis as unknown as { __cwSeqOut: { run: { blenderValues: () => Map<string, number> } } }).__cwSeqOut.run.blenderValues().entries()])
  await page.getByRole('button', { name: '정지' }).click()
  const got = await page.evaluate(() => (globalThis as unknown as { __seqGot: { app: string; address: string; args: number[]; tick: number; at: number }[] }).__seqGot)
  const gate = got.filter((m) => m.address === '/cw/seq/gate')
  // 켬·끔이 번갈아(놓친 사건 없음) · 틱이 커지는 순서
  for (let i = 1; i < gate.length; i++) { expect(gate[i]!.args[0]).not.toBe(gate[i - 1]!.args[0]); expect(gate[i]!.tick).toBeGreaterThan(gate[i - 1]!.tick) }
  // 도착 간격 ≈ 틱 간격(120 BPM: 3840틱 = 0.5초) — 화면 타이머 10ms + 부하, 바깥 앱 목표 33ms와 같은 줄로 ±40ms(첫 둘은 시작 흔들림이라 뺌)
  const ms = (t: number) => (t * 500) / 3840
  const errs = gate.slice(2).map((m, i) => Math.abs((m.at - gate[i + 1]!.at) - (ms(m.tick) - ms(gate[i + 1]!.tick))))
  // 판정: 가운데 값 < 20ms · 90% < 50ms(바깥 앱 목표 33ms 줄 근처). 가장 큰 흔들림은 기계 부하에 따라 수백 ms까지 — 숨기지 않고 화면에 'late ≤…ms'로 보임
  const sorted = [...errs].sort((a, b) => a - b), q = (f: number) => sorted[Math.min(sorted.length - 1, Math.floor(f * sorted.length))]!
  console.log('GATE-ERR-MS', JSON.stringify(errs.map((x) => Math.round(x))), 'median', Math.round(q(0.5)), 'p90', Math.round(q(0.9)))
  expect(q(0.5)).toBeLessThan(20)
  expect(q(0.9)).toBeLessThan(50)
  await expect(page.getByRole('status').filter({ hasText: /late ≤\d+ms/ })).toBeVisible()
  const cv = got.filter((m) => m.address === '/cw/seq/cv')
  expect(cv.length).toBeGreaterThan(4)
  expect(Math.max(...cv.map((m) => m.args[0]!))).toBeGreaterThan(0.8)
  expect(cv.every((m) => m.app === 'max')).toBe(true)
  expect(blender.length).toBe(1)
  expect(blender[0]![0]).toMatch(/^seq:/)
  expect(blender[0]![1]).toBeCloseTo(100 / 127, 2) // FM 베이스 기본 세기
})

test('CW-906 키보드 대안: 피아노롤 Insert/N = 음 더하기 · 레인 ←→ 커서 · Insert = 점 · ↑ = 값 · Delete = 빼기', async ({ page }) => {
  await page.goto('/?start=example')
  await openMusic(page)
  await addTrack(page, 'FM 베이스')
  await page.getByLabel('FM 베이스 Seq').selectOption('clip')
  const roll = page.getByRole('group', { name: 'FM 베이스 피아노롤' })
  await roll.focus(); await page.keyboard.press('n')
  await expect(page.locator('[data-clip-grid] .clip-note:not(.clip-ghost)')).toHaveCount(1)
  await page.keyboard.press('Insert') // 고른 음 바로 뒤에 같은 높이
  await expect(page.locator('[data-clip-grid] .clip-note:not(.clip-ghost)')).toHaveCount(2)
  await page.getByRole('button', { name: 'FM 베이스 CV 레인 추가' }).click()
  const lane = page.getByRole('group', { name: 'CV 1 곡선' })
  const before = await page.locator('.lane-point').count()
  await lane.focus()
  await page.keyboard.press('ArrowRight'); await page.keyboard.press('ArrowRight')
  await page.keyboard.press('Insert')
  await expect(page.locator('.lane-point')).toHaveCount(before + 1)
  const pt = page.locator('.lane-point[data-tick="1920"]')
  await expect(pt).toHaveCount(1)
  const v0 = await pt.getAttribute('aria-label')
  await page.keyboard.press('ArrowUp')
  await expect.poll(() => pt.getAttribute('aria-label')).not.toBe(v0)
  await page.keyboard.press('Delete')
  await expect(page.locator('.lane-point')).toHaveCount(before)
})
