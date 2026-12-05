/**
 * CARDINAL-WASM-01 화면(등급: e2e — 진짜 Chromium · 진짜 Web Audio(가짜 출력 장치) · 앱이 쓰는 처리기 파일 · 카디널 wasm은 앱 묶음 안 글에서 컴파일).
 * 트랙 → "카디널" → 재생: 처리기가 wasm 모듈을 받고(cardinalWasm) 그 트랙 계량이 0보다 큼(원래 체인은 안 씀 — wasm이 없으면 조용함) ·
 * 실제 적용 프레임 = 목표 · 놓침 0 → 같은 엔진으로 그린 PCM(WAV 길)이 소리를 내고 카디널을 끄면 다른 소리 → 실행 취소/다시 → WAV 내보내기 파일.
 * 확인 못 함: 실제 Windows 장치·청취(요청 표) · 실시간 출력과 WAV의 샘플 단위 대조(처리기 출력 탭 없음 — 같은 함수·같은 wasm이라는 구조 + 단위 시험 tools/cardinal-engine.test.ts).
 */
import { expect, test } from './fixtures.ts'
import type { Page } from '@playwright/test'
import { openMore } from './ui-helpers.ts'

type T = { transport: { applied: { target: number; actual: number }[]; missed: unknown[]; report: { meters: [string, number][]; cardinalWasm?: boolean } | null; current: { tracks: { id: string; name: string; cardinal?: { patch: string } }[] } | null }; render: (m: unknown, o: unknown) => { L: Float32Array; peak: number } }
const probe = (page: Page) => page.evaluate(() => { const g = (globalThis as unknown as { __cwMusic: T }).__cwMusic, t = g.transport; return { applied: t.applied.slice(), missed: t.missed.length, wasm: !!t.report?.cardinalWasm, meters: t.report?.meters ?? [], tracks: t.current?.tracks.map((x) => ({ id: x.id, name: x.name, cardinal: !!x.cardinal })) ?? [] } })
const renderPeak = (page: Page) => page.evaluate(() => { const g = (globalThis as unknown as { __cwMusic: T }).__cwMusic; const r = g.render(g.transport.current, { sampleRate: 48000 }); let h = 0; for (let i = 0; i < r.L.length; i += 97) h = (h * 31 + Math.round(r.L[i]! * 1e6)) | 0; return { peak: r.peak, h } })

test('@realtime 카디널 엔진 트랙: 켜기 → 재생(wasm 소리 · 적용 = 목표 · 놓침 0) → WAV 길 같은 엔진 → 끄면 다른 소리 → 실행 취소 → WAV 파일', async ({ page }) => {
  await page.goto('/?start=example')
  await page.getByRole('button', { name: '음악', exact: true }).click()
  await expect(page.getByRole('region', { name: '음악 편집' })).toBeVisible()
  await page.getByLabel('새 트랙 종류').selectOption({ label: 'FM 베이스' }); await page.getByRole('button', { name: '트랙 추가' }).click()
  for (const i of [1, 5, 9, 13]) await page.getByRole('button', { name: `FM 베이스 ${i}번 스텝: 끔` }).click()
  const toggle = page.getByRole('button', { name: 'FM 베이스 카디널 엔진' })
  await expect(toggle).toHaveAttribute('aria-pressed', 'false')
  await toggle.click()
  await expect(toggle).toHaveAttribute('aria-pressed', 'true')
  await page.getByRole('button', { name: '재생' }).click()
  await expect.poll(async () => (await probe(page)).wasm, { timeout: 15_000 }).toBe(true)
  const id = (await probe(page)).tracks.find((t) => t.name === 'FM 베이스')!.id
  // 처리기가 그 트랙에서 실제로 소리를 냄(체인 대신 wasm — wasm이 없으면 이 트랙은 조용함)
  await expect.poll(async () => { const m = (await probe(page)).meters.find(([t]) => t === id); return m ? m[1] : 0 }, { timeout: 15_000 }).toBeGreaterThan(0.01)
  await expect.poll(async () => (await probe(page)).applied.length, { timeout: 15_000 }).toBeGreaterThanOrEqual(4)
  const p = await probe(page)
  for (const a of p.applied) expect(a.actual).toBe(a.target)
  expect(p.missed).toBe(0)
  await page.getByRole('button', { name: '정지' }).click()

  const on = await renderPeak(page)
  expect(on.peak).toBeGreaterThan(0.01)
  await toggle.click() // 끄기 → 원래 FM 체인
  await expect(toggle).toHaveAttribute('aria-pressed', 'false')
  const off = await renderPeak(page)
  expect(off.h).not.toBe(on.h)
  await page.keyboard.press('Control+z')
  await expect(toggle).toHaveAttribute('aria-pressed', 'true')
  expect((await renderPeak(page)).h).toBe(on.h)

  // 내려받기를 가로채 그 내용(Blob)을 읽음(music.spec과 같은 방식) — 내보낸 WAV의 표본 = 같은 엔진으로 그린 PCM(16비트 디더 없이 같은지는 형식에 따라 다름 → 소리 있음·길이만)
  await page.evaluate(`(() => { globalThis.__cwBlobs = []; const make = URL.createObjectURL.bind(URL); URL.createObjectURL = (b) => { globalThis.__cwBlobs.push(b); return make(b) }
    const click = HTMLAnchorElement.prototype.click; HTMLAnchorElement.prototype.click = function () { if (this.download) return; return click.call(this) } })()`)
  await openMore(page)
  await page.getByRole('button', { name: 'WAV 내보내기' }).click()
  await expect.poll(() => page.evaluate('globalThis.__cwBlobs.length'), { timeout: 30_000 }).toBeGreaterThanOrEqual(2) // FX-06: 내보내기가 일꾼 스레드라 바로 안 옴 — 배포본 CSP(unsafe-eval 없음)에서 문자열 waitForFunction 대신
  const out = await page.evaluate(`(async () => { const [w, j] = globalThis.__cwBlobs; return { wav: Array.from(new Uint8Array(await w.arrayBuffer())), json: await j.text() } })()`) as { wav: number[]; json: string }
  const b = Buffer.from(out.wav)
  expect(b.toString('ascii', 0, 4)).toBe('RIFF')
  const ev = JSON.parse(out.json) as { applied: { target: number; actual: number }[]; stats: { missed: number } }
  expect(ev.stats.missed).toBe(0); expect(ev.applied.length).toBeGreaterThanOrEqual(4)
  for (const a of ev.applied) expect(a.actual).toBe(a.target)
  let peak = 0; const bits = b.readUInt16LE(34), data = b.indexOf('data') + 8
  if (bits === 16) for (let i = data; i + 1 < b.length; i += 2) peak = Math.max(peak, Math.abs(b.readInt16LE(i)) / 32768)
  else for (let i = data; i + 3 < b.length; i += 4) peak = Math.max(peak, Math.abs(b.readFloatLE(i)))
  expect(peak).toBeGreaterThan(0.005)
})
