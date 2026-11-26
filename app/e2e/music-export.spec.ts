/**
 * FX-06(D-C2 · C-22·C-23): WAV 내보내기가 화면 줄을 멈추지 않는다(일꾼 스레드 · 진행 표시 · 취소) · 결과는 화면 줄 renderMusic과 비트 같음 · 스템(트랙마다 WAV를 ZIP 하나로).
 * 진짜 Chromium · 앱 화면 · 진짜 Worker. 판정: 내보내는 동안 화면 타이머의 가장 긴 틈(멈춤) · 내려받은 파일 수 · 같은 엔진 결과 비교.
 */
import { expect, test } from './fixtures.ts'
import type { Page } from '@playwright/test'
import { execFileSync } from 'node:child_process'

async function longSong(page: Page, bars: number) {
  await page.goto('/?start=example')
  await page.getByRole('button', { name: '음악', exact: true }).click()
  await page.getByRole('button', { name: '음악 더 보기' }).click()
  await page.getByRole('button', { name: /예시 (넣기|로 바꾸기)/ }).click()
  await page.getByLabel('마디 수').fill(String(bars)); await page.getByLabel('마디 수').press('Tab')
}
/** 앱이 내려받기에 붙인 이름(<a download>) — 헤드리스 Chrome은 영문 밖 글자가 든 이름을 'download'로 바꿔 알려서 그 값을 직접 봄 */
const namesHook = (page: Page) => page.evaluate(() => { const g = globalThis as unknown as { __names: string[] }; g.__names = []; const P = (globalThis as unknown as { HTMLAnchorElement: { prototype: { click(this: { download: string }): void } } }).HTMLAnchorElement.prototype, c = P.click; P.click = function (this: { download: string }) { if (this.download) g.__names.push(this.download); return c.call(this) } })
const names = (page: Page) => page.evaluate(() => (globalThis as unknown as { __names: string[] }).__names.slice())
const gapStart = (page: Page) => page.evaluate(() => { const g = globalThis as unknown as { __gap: { max: number; last: number; t: ReturnType<typeof setInterval> } }; g.__gap = { max: 0, last: performance.now(), t: setInterval(() => { const now = performance.now(); g.__gap.max = Math.max(g.__gap.max, now - g.__gap.last); g.__gap.last = now }, 20) } })
const gapMax = (page: Page) => page.evaluate(() => { const g = (globalThis as unknown as { __gap: { max: number; t: ReturnType<typeof setInterval> } }).__gap; clearInterval(g.t); return g.max })

test('FX-06 긴 곡 WAV: 내보내는 동안 화면이 안 멈춤 · 진행 % · 끝나면 WAV + 이벤트 로그', async ({ page }) => {
  test.setTimeout(240_000)
  await longSong(page, 64)
  await gapStart(page); await namesHook(page)
  const downloads: string[] = []; page.on('download', (d) => downloads.push(d.suggestedFilename()))
  await page.getByRole('button', { name: 'WAV 내보내기' }).click()
  await expect(page.getByRole('status', { name: '내보내기 진행' })).toBeVisible({ timeout: 10_000 })
  await expect(page.getByRole('status', { name: '내보내기 진행' })).toContainText(/WAV 내보내는 중 [1-9]\d?%/, { timeout: 60_000 })
  // 내보내는 중에도 화면 조작이 바로 됨(⋯ 칸 닫고 열기)
  const t0 = Date.now(); await page.getByRole('button', { name: '음악 더 보기' }).click(); expect(Date.now() - t0).toBeLessThan(3000)
  await expect(page.locator('.music-note')).toContainText('WAV 내보냄', { timeout: 200_000 })
  expect(await gapMax(page)).toBeLessThan(1500) // 예전(화면 줄에서 동기): 이 곡에서 수십 초 멈춤
  await expect.poll(() => downloads.length).toBe(2)
  expect((await names(page)).sort()).toEqual([expect.stringMatching(/^Seed_ .+\.events\.json$/), expect.stringMatching(/^Seed_ .+\.wav$/)]) // 작품 이름의 ':'는 '_'로(Windows·Chrome이 못 쓰는 글자)
})

test('FX-06 취소: 내보내는 중 취소 → 파일 없음 · 정직한 알림 · 다시 내보낼 수 있음', async ({ page }) => {
  test.setTimeout(120_000)
  await longSong(page, 64)
  const downloads: string[] = []; page.on('download', (d) => downloads.push(d.suggestedFilename()))
  await page.getByRole('button', { name: 'WAV 내보내기' }).click()
  await page.getByRole('button', { name: '내보내기 취소' }).click()
  await expect(page.locator('.music-note')).toContainText('내보내기를 취소했어요')
  await expect(page.getByRole('status', { name: '내보내기 진행' })).toHaveCount(0)
  await page.waitForTimeout(500); expect(downloads).toEqual([])
  if (!(await page.getByRole('button', { name: 'WAV 내보내기' }).isVisible())) await page.getByRole('button', { name: '음악 더 보기' }).click()
  await expect(page.getByRole('button', { name: 'WAV 내보내기' })).toBeEnabled()
})

test('FX-06 일꾼 스레드 결과 = 화면 줄 renderMusic(비트 같음) · 스템은 들리는 트랙마다 WAV', async ({ page }) => {
  test.setTimeout(120_000)
  await longSong(page, 2)
  const eq = await page.evaluate(async () => {
    const w = globalThis as unknown as { __cwMusic: { transport: { current: unknown }; render: (m: unknown, o: unknown) => { L: Float32Array; R: Float32Array }; exportMusic: (m: unknown, o: unknown, x: unknown) => { where: string; promise: Promise<{ renders: { L: Float32Array; R: Float32Array }[] }> } } }
    const m = (w.__cwMusic as unknown as { transport: { current: unknown } }).transport.current ?? null
    if (!m) return 'no music'
    const run = w.__cwMusic.exportMusic(m, { sampleRate: 48000 }, { mix: true }), [a] = (await run.promise).renders, b = w.__cwMusic.render(m, { sampleRate: 48000 })
    const same = (x: Float32Array, y: Float32Array) => x.length === y.length && x.every((v, i) => Object.is(v, y[i]))
    return `${run.where}:${same(a!.L, b.L) && same(a!.R, b.R)}:${a!.L.length}`
  })
  expect(eq).toMatch(/^worker:true:\d+$/)
  const tracks = await page.evaluate(() => ((globalThis as unknown as { __cwMusic: { transport: { current: { tracks: { mute?: boolean }[] } | null } } }).__cwMusic.transport.current?.tracks ?? []).filter((t) => !t.mute).length)
  const got: { name: string; path: string }[] = []; page.on('download', async (d) => got.push({ name: d.suggestedFilename(), path: (await d.path()) ?? '' }))
  await namesHook(page)
  await page.getByRole('button', { name: '스템 내보내기' }).click()
  await expect(page.locator('.music-note')).toContainText(/스템 \d+개 내보냄\(ZIP 하나\)/, { timeout: 60_000 })
  const n = Number(/스템 (\d+)개/.exec(await page.locator('.music-note').innerText())![1])
  expect(n).toBe(tracks); expect(n).toBeGreaterThan(1)
  await expect.poll(() => got.filter((g) => g.path).length).toBe(1)
  expect(await names(page)).toEqual([expect.stringMatching(/ - stems\.zip$/)])
  const list = execFileSync('python3', ['-I', '-c', 'import sys,zipfile;z=zipfile.ZipFile(sys.argv[1]);assert z.testzip() is None;print("\\n".join(i.filename for i in z.infolist()))', got[0]!.path], { encoding: 'utf8' }).trim().split('\n')
  expect(list).toHaveLength(n); expect(list.every((x) => / - .+\.wav$/.test(x))).toBe(true)
})

// 검토 2차(11-26): 가져온 샘플이 든 작품도 일꾼 스레드 결과 = 화면 줄 renderMusic(모든 표본 비트 같음 — 샘플 PCM이 스레드로 건너가는 길 포함)
test('FX-06 샘플이 든 작품: 일꾼 스레드 PCM = 동기 renderMusic PCM(비트 같음)', async ({ page }) => {
  test.setTimeout(120_000)
  await longSong(page, 2)
  const r = await page.evaluate(async () => {
    const w = globalThis as unknown as { __cwMusic: { transport: { current: { assets: unknown[]; tracks: { chain: { type: string; sample?: string }[] }[] } | null }; sessionSamples: Map<string, unknown>; render: (m: unknown, o: unknown) => { L: Float32Array; R: Float32Array; missingSamples: string[] }; exportMusic: (m: unknown, o: unknown, x: unknown) => { where: string; promise: Promise<{ renders: { L: Float32Array; R: Float32Array; missingSamples: string[] }[] }> } } }
    const cur = w.__cwMusic.transport.current; if (!cur) return 'no music'
    const sha = 'c'.repeat(64), N = 12000
    const pcm = { rate: 44100, ch: [Float32Array.from({ length: N }, (_, i) => Math.sin(i / 7) * 0.4 * (1 - i / N)), Float32Array.from({ length: N }, (_, i) => Math.cos(i / 11) * 0.3)] }
    w.__cwMusic.sessionSamples.set(sha, pcm)
    const m = structuredClone(cur), asset = { id: 'a_e2e', name: 's.wav', kind: 'file', file: { name: 's.wav', bytes: 1, sha256: sha } }
    m.assets = [...m.assets, asset]
    let n = 0; for (const t of m.tracks) for (const c of t.chain) if (c.type === 'sampler') { c.sample = 'a_e2e'; n++ }
    if (!n) return 'no sampler'
    const run = w.__cwMusic.exportMusic(m, { sampleRate: 48000 }, { mix: true }), [a] = (await run.promise).renders, b = w.__cwMusic.render(m, { sampleRate: 48000, files: (h: string) => (h === sha ? pcm : null) })
    const same = (x: Float32Array, y: Float32Array) => x.length === y.length && x.every((v, i) => Object.is(v, y[i]))
    let diffNonZero = 0; const c = w.__cwMusic.render(cur, { sampleRate: 48000 }); for (let i = 0; i < Math.min(c.L.length, a!.L.length); i++) if (c.L[i] !== a!.L[i]) diffNonZero++
    return `${run.where}:${same(a!.L, b.L) && same(a!.R, b.R)}:${a!.missingSamples.length}:${diffNonZero > 0}`
  })
  expect(r).toBe('worker:true:0:true') // 스레드 · 비트 같음 · 빠진 샘플 0 · 샘플이 실제로 소리를 바꿈(샘플 없는 판과 다름)
})
