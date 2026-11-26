/**
 * FX-12(D-C8 · C-24) 들은 것 = 남긴 것: 실시간 연결 값(여기서는 TD → Pd [r cw_td_x]를 흉내 — 같은 pdSend 길)이 바꾼 소리를
 * '● 녹음'(처리기 마스터 출력)은 그대로 남기고, 오프라인 'WAV'는 그 값이 없는 소리이며 그렇다고 정직하게 알린다.
 * 진짜 Chromium · 진짜 Web Audio(가짜 출력) · 앱 처리기 + 진짜 Pd wasm. 판정 = 남긴 WAV(32비트 실수)의 소리 크기.
 */
import { expect, test } from './fixtures.ts'
import type { Page } from '@playwright/test'

// [osc~ 440] × [r cw_td_x → sig~] → dac~ : 연결 값이 0이면 조용, 0.8이면 소리
const PATCH = 'obj 10 10 osc~ 440;\nobj 120 10 r cw_td_x;\nobj 120 40 sig~;\nobj 10 70 *~;\nobj 10 100 dac~;\nconnect 1 0 2 0;\nconnect 0 0 3 0;\nconnect 2 0 3 1;\nconnect 3 0 4 0;\nconnect 3 0 4 1;\n'
const hook = (page: Page) => page.evaluate(`(() => { globalThis.__cwBlobs = []; const make = URL.createObjectURL.bind(URL); URL.createObjectURL = (b) => { globalThis.__cwBlobs.push(b); return make(b) }
  const click = HTMLAnchorElement.prototype.click; HTMLAnchorElement.prototype.click = function () { if (this.download) return; return click.call(this) } })()`)
/** 받은 내려받기 중 i번째 WAV(32비트 실수)의 뒤쪽 절반 RMS */
const rmsOf = async (page: Page, i: number) => {
  const bytes = Buffer.from(await page.evaluate(`(async () => Array.from(new Uint8Array(await globalThis.__cwBlobs[${i}].arrayBuffer())))()`) as number[])
  expect(bytes.toString('ascii', 0, 4)).toBe('RIFF'); expect(bytes.readUInt16LE(34)).toBe(32)
  const n = bytes.readUInt32LE(40) / 8; let s = 0, c = 0
  for (let k = Math.floor(n / 2); k < n; k++) { const v = bytes.readFloatLE(44 + k * 8); s += v * v; c++ }
  return { rms: Math.sqrt(s / Math.max(1, c)), seconds: n / bytes.readUInt32LE(24) }
}
const open = async (page: Page) => { if (!(await page.getByRole('button', { name: 'WAV 내보내기' }).isVisible())) await page.getByRole('button', { name: '음악 더 보기' }).click() }

test('@realtime FX-12 녹음(들은 그대로)은 실시간 연결 값이 바꾼 소리를 담고 · 오프라인 WAV는 빠졌다고 알림', async ({ page }) => {
  test.setTimeout(120_000)
  await page.goto('/?start=example')
  await page.getByRole('button', { name: '음악', exact: true }).click()
  await page.getByLabel('새 트랙 종류').selectOption({ label: 'FM 베이스' }); await page.getByRole('button', { name: '트랙 추가' }).click()
  await page.getByRole('button', { name: 'FM 베이스 Pure Data' }).click()
  const panel = page.getByRole('region', { name: 'FM 베이스 Pd 구조' })
  await panel.getByLabel('FM 베이스 Pd 패치 글').fill(PATCH)
  await panel.getByRole('button', { name: '패치 고치기(실행 취소 한 칸)' }).click()
  await expect(panel).toContainText('상자 5개')
  await open(page); await page.getByLabel('WAV 형식').selectOption('32f')
  await hook(page)
  // 재생 전에는 녹음 안 됨(정직하게)
  await page.getByRole('button', { name: '들은 그대로 녹음' }).click()
  await expect(page.locator('.music-note')).toContainText('재생 중에 녹음해요')
  await page.getByRole('button', { name: '재생' }).click()
  await expect.poll(() => page.evaluate(() => !!(globalThis as unknown as { __cwMusic: { transport: { report: { pdWasm?: boolean } | null } } }).__cwMusic.transport.report?.pdWasm), { timeout: 20_000 }).toBe(true)
  const id = await page.evaluate(() => (globalThis as unknown as { __cwMusic: { transport: { current: { tracks: { id: string; pd?: unknown }[] } } } }).__cwMusic.transport.current.tracks.find((t) => t.pd)!.id)
  await page.evaluate((id) => (globalThis as unknown as { __cwMusic: { transport: { pdSend: (t: string, n: string, v: number) => void } } }).__cwMusic.transport.pdSend(id, 'cw_td_x', 0.8), id) // TD 되돌림 값과 같은 길
  await open(page); await page.getByRole('button', { name: '들은 그대로 녹음' }).click()
  await expect(page.getByRole('status', { name: '녹음 중' })).toContainText(/녹음 [1-9]/, { timeout: 15_000 })
  await page.waitForTimeout(1500)
  await page.getByRole('status', { name: '녹음 중' }).click() // 멈추고 저장
  await expect(page.locator('.music-note')).toContainText('녹음 WAV 내보냄(들은 그대로', { timeout: 30_000 })
  const live = await rmsOf(page, 0)
  expect(live.seconds).toBeGreaterThan(1.5); expect(live.rms).toBeGreaterThan(0.05)
  await page.getByRole('button', { name: '정지' }).click()
  // 오프라인 WAV(같은 작품을 다시 계산) — 연결 값이 없어 조용 · 알림이 그렇다고 말함
  await open(page); await page.getByRole('button', { name: 'WAV 내보내기' }).click()
  await expect(page.locator('.music-note')).toContainText('⚠ 실시간 연결 값(TD → Pd)은 빠진 소리예요 — 들은 그대로는 ● 녹음', { timeout: 60_000 })
  const offline = await rmsOf(page, 1)
  expect(offline.rms).toBeLessThan(live.rms / 20)
})
