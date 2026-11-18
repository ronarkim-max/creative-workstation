/**
 * AUDIO-KIT-01: '오디오 장치 측정'이 실제 Web Audio(이 시험은 Chromium 가짜 출력 장치)에서 단계마다 시험 기록을 남기고, 판정기가 그것을 읽는다.
 * 실기기 숫자는 사용자 PC에서(docs/working/AUDIO_KIT_20261117.md). 시험 기록 다리는 가짜(deviceNote가 page 안 배열에 쌓음). 등급: e2e-fake-bridge.
 */
import { expect, test } from './fixtures.ts'
import { judgeAudio } from '../tools/audio-verdict.ts'
import type { Line } from '../tools/device-verdict.ts'

test('@realtime 오디오 장치 측정: 시험 기록이 켜졌을 때만 보이고 · env·clock·play·stress·flood 기록 · 판정기가 읽음', async ({ page }) => {
  test.setTimeout(180_000)
  await page.addInitScript(() => {
    const w = globalThis as unknown as { __notes: object[]; creativeConnections: unknown }
    w.__notes = []
    w.creativeConnections = Object.freeze({ deviceNote: (x: { ping?: boolean }) => { if (!x.ping) { if (JSON.stringify(x).length > 4000) throw new Error('too big'); w.__notes.push(x) } return Promise.resolve({ logged: true }) } })
  })
  await page.goto('/?start=example')
  await page.getByRole('button', { name: '음악', exact: true }).click()
  await page.getByLabel('새 트랙 종류').selectOption({ label: '킥(원샷)' })
  await page.getByRole('button', { name: '트랙 추가' }).click() // 체인 칸(엔진 상태 줄이 있는 곳)이 보이게
  const box = page.getByRole('group', { name: '오디오 장치 측정' })
  await expect(box).toBeVisible()
  await box.getByLabel('측정 재생 시간(분)').fill('0.1')
  await box.getByRole('button', { name: '오디오 장치 측정' }).click()
  await expect(box.getByRole('status', { name: '오디오 장치 측정 진행' })).toContainText('오디오 장치 측정 끝 · env·clock·play·stress·flood', { timeout: 150_000 })
  const all = await page.evaluate(() => (globalThis as unknown as { __notes: Record<string, unknown>[] }).__notes)
  // 같은 시험 기록에는 켤 때의 복구 물음 기록(WIN-KIT-01 recovery-probe)도 남는다(win-kit과 합친 뒤) — 오디오 기록만 추려 순서를 봄. 그 밖의 다른 기록은 없어야 함
  expect(all.filter((n) => !('audio' in n)).map((n) => n.kind)).toEqual(['recovery-probe'])
  const notes = all.filter((n) => 'audio' in n)
  expect(notes.map((n) => n.audio)).toEqual(['env', 'clock', 'play', 'stress', 'flood'])
  const env = notes[0]!, play = notes[2]!, flood = notes[4]!
  expect(env.sampleRate).toBeGreaterThan(0)
  expect((play.applied as { n: number; maxDiff: number }).n).toBeGreaterThan(3) // 실제 처리기가 적용을 알려 옴
  expect((play.applied as { maxDiff: number }).maxDiff).toBe(0) // 목표 = 실제 샘플
  expect(flood.lastReached).toBe(true)
  expect(JSON.stringify(notes)).not.toMatch(/deviceId|label/) // 장치 이름·ID 없음
  const v = Object.fromEntries(judgeAudio(notes.map((n, i): Line => ({ t: i, kind: 'note', note: n })), {}).map((x) => [x.id, x.grade]))
  expect(v['CW-108']).toBe('NO-DATA') // 6초 재생 — 60초 미만은 판정 안 함(실기기에서 10분)
  expect(v['CW-407']).toBe('NO-DATA')
  expect(v['CW-406']).toBe('NO-DATA') // 뽑기·꽂기 기록 없음
  expect(['PASS', 'FAIL', 'NEEDS-MANUAL']).toContain(v['CW-401'])
  // 소리는 멈춤(사용자 작품을 계속 울리지 않음)
  expect(await page.evaluate(() => (globalThis as unknown as { __cwMusic: { transport: { state: string } } }).__cwMusic.transport.state)).toBe('off')
})

test('시험 기록이 꺼진 보통 실행에서는 측정 단추가 없음', async ({ page }) => {
  await page.goto('/?start=example')
  await page.getByRole('button', { name: '음악', exact: true }).click()
  await page.getByLabel('새 트랙 종류').selectOption({ label: '킥(원샷)' })
  await page.getByRole('button', { name: '트랙 추가' }).click() // 체인 칸(엔진 상태 줄이 있는 곳)이 보이게
  await expect(page.getByRole('status', { name: '음악 엔진 상태' })).toBeVisible()
  await expect(page.getByRole('group', { name: '오디오 장치 측정' })).toHaveCount(0)
})
