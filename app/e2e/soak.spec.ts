/**
 * SOAK-01 장시간 구동 시험 — 짧은 판(VM · 진짜 Chromium · 진짜 Web Audio · 앱 안 Pd wasm · 배포 빌드).
 * 소리 시험 작품(integrations/artworks/sound-test — 열기만, 고치지 않음)을 열고 결과 화면에서 월드 타임라인 4마디 되풀이 + 음악 재생을 N분 돌리며
 * app/src/app/soak-run.ts(__cwSoak)가 일정 간격으로 JS 힙(GC 뒤)·DOM 노드·긴 일·프레임 시간·오디오 놓침·오디오 시계 비율·되풀이 수를 잼 → loop/soak-analyze.ts 판정.
 * 길이: CW_SOAK_MIN(분, 기본 0.75 — 평소 검사에서는 틀이 돌아가는지만 · 기울기는 '모름') · 간격 CW_SOAK_INTERVAL_S(기본 5).
 *   측정 판: CW_SOAK_MIN=3 CW_REAL_TIME=1 npx playwright test e2e/soak.spec.ts   → 결과 JSON = CW_SOAK_OUT(없으면 시험 출력 폴더 soak-result.json)
 * 프레임 기준만 100 ms로 넓힘: 이 VM의 headless Chromium은 GPU 없이 rAF가 약 30번/초(p95 33~50 ms)라 PC 기준 50 ms는 뜻이 없음(ASSUMPTION SOAK-VM-FRAME).
 * PC 설치본 긴 판은 같은 기록기를 환경 변수 CW_SOAK로 켬(desktop/soak-log.cjs).
 */
import { readFileSync, writeFileSync } from 'node:fs'
import { expect, test } from './fixtures.ts'

const WORK = new URL('../../integrations/artworks/sound-test/project/sound-test.cw.json', import.meta.url)
const MIN = Number(process.env.CW_SOAK_MIN) || 0.75, INTERVAL = Number(process.env.CW_SOAK_INTERVAL_S) || 5
type Any = any // eslint-disable-line @typescript-eslint/no-explicit-any

test.use({ launchOptions: { args: ['--js-flags=--expose-gc', '--enable-precise-memory-info', '--autoplay-policy=no-user-gesture-required'], ...(process.env.CW_PW_CHROMIUM ? { executablePath: process.env.CW_PW_CHROMIUM } : {}) } })

test('@realtime SOAK-01 장시간 구동(짧은 판): 소리 시험 작품 · 결과 화면 · 월드 타임라인 되풀이 + 음악 재생 — 힙(GC 뒤)·DOM·긴 일·프레임·오디오 놓침 기록과 판정', async ({ page }, info) => {
  test.setTimeout(Math.round(MIN * 60_000) + 120_000)
  const errors: string[] = []; page.on('pageerror', (e) => errors.push(e.message))
  await page.goto('/?start=example')
  const before = readFileSync(WORK)
  await page.getByLabel('작품 파일 열기').first().setInputFiles({ name: 'sound-test.cw.json', mimeType: 'application/json', buffer: before })
  const dlg = page.getByRole('alertdialog', { name: '저장하지 않은 변경' }); if (await dlg.isVisible({ timeout: 3000 }).catch(() => false)) await dlg.getByRole('button', { name: '저장하지 않고 계속' }).click()
  await expect.poll(() => page.evaluate(() => (globalThis as Any).__cwWorld.clock.get().loop?.lengthBeats ?? null), { timeout: 15_000 }).toBe(16)
  await page.getByRole('button', { name: '결과', exact: true }).click()
  await page.waitForTimeout(1500)
  const gc = await page.evaluate(() => typeof (globalThis as Any).gc === 'function')
  expect(gc, '시험 브라우저에 --expose-gc').toBe(true)

  await page.evaluate(([minutes, intervalS]) => (globalThis as Any).__cwSoak.start({ minutes, intervalS, play: true, label: 'vm-sound-test', limits: { frameP95Ms: 100 } }), [MIN, INTERVAL])
  await expect.poll(() => page.evaluate(() => (globalThis as Any).__cwMusic.transport.state), { timeout: 20_000 }).toBe('playing')
  const r = await page.evaluate(() => (globalThis as Any).__cwSoak.done(), undefined, { timeout: 0 } as never) as Any
  const out = process.env.CW_SOAK_OUT || info.outputPath('soak-result.json')
  // 원인 찾기용: 자라는 줄 수가 정해진 버퍼(상한 있음)의 지금 크기 — 힙이 오르면 이것이 차는 중인지 본다
  const holders = await page.evaluate(() => { const t = (globalThis as Any).__cwMusic.transport; return { sent: t.sent.length, applied: t.applied.length, missed: t.missed.length, edits: t.edits.length, noteText: t.noteText?.size ?? null } })
  writeFileSync(out, JSON.stringify({ ...r, holders, samplesRaw: await page.evaluate(() => (globalThis as Any).__cwSoak.samples) }, null, 1))
  console.log(JSON.stringify(holders))
  console.log(r.table)

  // 틀이 실제로 쟀는가(짧은 판에도 늘 확인)
  expect(r.samples).toBeGreaterThanOrEqual(Math.floor(MIN * 60 / INTERVAL))
  expect(r.heap.gc).toBe(true)
  expect(r.heap.startMb).toBeGreaterThan(1)
  expect(r.world.playingShare).toBeGreaterThan(0.8)
  const loopS = await page.evaluate(() => { const w = (globalThis as Any).__cwWorld.clock.get(); return w.loop.lengthBeats * 60 / w.bpm }) // 16박 @ 100 BPM = 9.6 s
  expect(r.world.wraps, '4마디 되풀이가 돎').toBeGreaterThanOrEqual(Math.floor(MIN * 60 / loopS) - 1)
  expect(r.audio.rateMin, '오디오 처리기 시계가 나아감').not.toBeNull()
  // 판정: 넘음이 하나도 없어야 함(짧은 판에서는 기울기 '모름'이 남을 수 있음 — 통과라 하지 않음)
  expect(r.checks.filter((c: Any) => c.verdict === 'over'), r.table).toEqual([])
  if (MIN >= 2) expect(r.pass, r.table).toBe(true)
  expect(errors).toEqual([])
  // 작품 파일은 열기만(바이트 그대로)
  expect(readFileSync(WORK).equals(before)).toBe(true)
})
