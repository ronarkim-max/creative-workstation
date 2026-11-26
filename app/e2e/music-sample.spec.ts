/**
 * MUSIC-V1 SEQ-06 샘플 자산: 사람이 가져온 WAV → 샘플러 · 저장(작품에는 이름·크기·지문만 — 소리 자체는 없음).
 * FX-05(사용자 11-26 "앱 관리 사본"): 다시 열면 앱 관리 사본(브라우저 = 이 브라우저 저장소 · 데스크톱 = userData/samples — e2e/music-sample-real.spec.ts)에서 **저절로** 다시 연결.
 * 사본도 없으면 "파일 없음"(그 트랙만 소리 없음, 작품·다른 트랙은 그대로) → 다시 연결 → 소리.
 * 그리고 재생 중 예정 보기가 "실제로 적용(목표 프레임 그대로)"을 보임.
 */
import { expect, test } from './fixtures.ts'
import { savedProjectBytes } from './save.ts'
import type { Page } from '@playwright/test'

function wav(seconds = 0.2, sr = 44100): Buffer {
  const n = Math.round(seconds * sr), b = Buffer.alloc(44 + n * 2)
  b.write('RIFF', 0); b.writeUInt32LE(36 + n * 2, 4); b.write('WAVE', 8); b.write('fmt ', 12); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22)
  b.writeUInt32LE(sr, 24); b.writeUInt32LE(sr * 2, 28); b.writeUInt16LE(2, 32); b.writeUInt16LE(16, 34); b.write('data', 36); b.writeUInt32LE(n * 2, 40)
  for (let i = 0; i < n; i++) b.writeInt16LE(Math.round(Math.sin((2 * Math.PI * 330 * i) / sr) * 12000 * (1 - i / n)), 44 + i * 2)
  return b
}
const rmsNow = (page: Page) => page.evaluate(() => { const w = globalThis as unknown as { __cwMusic: { transport: { current: unknown }; sessionSamples: Map<string, unknown>; render: (m: unknown, o: unknown) => { rms: number; missingSamples: string[] } } }; const r = w.__cwMusic.render(w.__cwMusic.transport.current, { files: (h: string) => w.__cwMusic.sessionSamples.get(h) ?? null }); return { rms: r.rms, missing: r.missingSamples.length } })

const dropBrowserCopies = (page: Page) => page.evaluate(() => new Promise<void>((resolve, reject) => { const r = (globalThis as unknown as { indexedDB: { deleteDatabase: (n: string) => { onsuccess: () => void; onerror: () => void; onblocked: () => void; error: unknown } } }).indexedDB.deleteDatabase('cw-samples'); r.onsuccess = () => resolve(); r.onerror = () => reject(r.error); r.onblocked = () => resolve() }))

test('가져온 WAV: 샘플러에 넣고 · 저장 · 사본이 없으면 없음 표시 · 다시 연결하면 소리', async ({ page }) => {
  await page.goto('/?start=example')
  await page.getByRole('button', { name: '음악', exact: true }).click()
  await page.getByLabel('새 트랙 종류').selectOption({ label: '킥(원샷)' }); await page.getByRole('button', { name: '트랙 추가' }).click()
  await page.getByRole('button', { name: /^킥 1번 스텝:/ }).click()
  await page.getByLabel('샘플러(원샷·슬라이스) WAV 가져오기').setInputFiles({ name: 'my-tone.wav', mimeType: 'audio/wav', buffer: wav() })
  await expect(page.getByLabel('샘플러(원샷·슬라이스) 샘플')).toHaveValue(/^a:/)
  const a = await rmsNow(page)
  expect(a.missing).toBe(0); expect(a.rms).toBeGreaterThan(0.005)
  await page.getByRole('button', { name: '음악 편집 닫기' }).click()
  await page.getByRole('button', { name: '구조', exact: true }).click()
  const bytes = await savedProjectBytes(page)
  const saved = JSON.parse(bytes.toString('utf8'))
  const asset = saved.music.assets.find((x: { kind: string }) => x.kind === 'file')
  expect(asset.file.name).toBe('my-tone.wav'); expect(asset.file.sha256).toMatch(/^[0-9a-f]{64}$/); expect(JSON.stringify(saved.music)).not.toContain('data:') // 소리 자체는 작품에 없음
  await page.goto('/?start=example')
  await dropBrowserCopies(page) // 다른 브라우저(앱 관리 사본 없음)에서 연 것과 같게
  await page.getByLabel('작품 파일 열기').setInputFiles({ name: 'm.v3.json', mimeType: 'application/json', buffer: bytes })
  const dlg = page.getByRole('alertdialog', { name: '저장하지 않은 변경' }); if (await dlg.isVisible().catch(() => false)) await dlg.getByRole('button', { name: '저장하지 않고 계속' }).click()
  await page.getByRole('button', { name: '음악', exact: true }).click()
  await expect(page.getByRole('note').filter({ hasText: '샘플 파일 없음: my-tone.wav' })).toBeVisible()
  expect((await rmsNow(page)).missing).toBe(1)
  await page.getByLabel('my-tone.wav 다시 연결').setInputFiles({ name: 'my-tone.wav', mimeType: 'audio/wav', buffer: wav() })
  await expect(page.getByRole('note').filter({ hasText: '샘플 파일 없음' })).toHaveCount(0)
  const b = await rmsNow(page)
  expect(b.missing).toBe(0); expect(b.rms).toBeCloseTo(a.rms, 6)
})

test('FX-05 가져온 WAV: 저장 → 다시 열면 앱 관리 사본에서 저절로 다시 연결(다시 연결 안 눌러도 같은 소리)', async ({ page }) => {
  await page.goto('/?start=example')
  await page.getByRole('button', { name: '음악', exact: true }).click()
  await page.getByLabel('새 트랙 종류').selectOption({ label: '킥(원샷)' }); await page.getByRole('button', { name: '트랙 추가' }).click()
  await page.getByRole('button', { name: /^킥 1번 스텝:/ }).click()
  await page.getByLabel('샘플러(원샷·슬라이스) WAV 가져오기').setInputFiles({ name: 'kept-tone.wav', mimeType: 'audio/wav', buffer: wav(0.3) })
  await expect(page.getByLabel('샘플러(원샷·슬라이스) 샘플')).toHaveValue(/^a:/)
  const a = await rmsNow(page)
  expect(a.missing).toBe(0)
  await page.getByRole('button', { name: '음악 편집 닫기' }).click()
  await page.getByRole('button', { name: '구조', exact: true }).click()
  const bytes = await savedProjectBytes(page)
  const asset = JSON.parse(bytes.toString('utf8')).music.assets.find((x: { kind: string }) => x.kind === 'file')
  expect(asset.file.seconds).toBeCloseTo(0.3, 2); expect(JSON.stringify(asset)).not.toContain('data:')
  await page.goto('/?start=example') // 새로 연 화면 — 세션 보관함은 비어 있음
  await page.getByLabel('작품 파일 열기').setInputFiles({ name: 'm.v3.json', mimeType: 'application/json', buffer: bytes })
  const dlg = page.getByRole('alertdialog', { name: '저장하지 않은 변경' }); if (await dlg.isVisible().catch(() => false)) await dlg.getByRole('button', { name: '저장하지 않고 계속' }).click()
  await page.getByRole('button', { name: '음악', exact: true }).click()
  await expect(page.getByLabel('샘플러(원샷·슬라이스) 샘플')).toHaveValue(/^a:/)
  await expect.poll(async () => (await rmsNow(page)).missing).toBe(0)
  await expect(page.getByRole('note').filter({ hasText: '샘플 파일 없음' })).toHaveCount(0)
  await expect(page.getByRole('note').filter({ hasText: '이 세션에 없어요' })).toHaveCount(0)
  expect((await rmsNow(page)).rms).toBeCloseTo(a.rms, 6)
})

test('@realtime 재생 중 예정 보기: 이 셀의 켜기가 "실제로 적용(목표 프레임 그대로)"', async ({ page }) => {
  await page.goto('/?start=example')
  await page.getByRole('button', { name: '음악', exact: true }).click()
  await page.getByLabel('새 트랙 종류').selectOption({ label: 'FM 베이스' }); await page.getByRole('button', { name: '트랙 추가' }).click()
  await page.getByRole('button', { name: /^FM 베이스 1번 스텝:/ }).click()
  await page.getByLabel('BPM', { exact: true }).fill('240')
  await page.getByRole('button', { name: '재생' }).click()
  await expect(page.getByLabel('예정 이벤트')).toContainText('실제로 적용(목표 프레임 그대로)', { timeout: 10_000 })
  await page.getByRole('button', { name: '정지' }).click()
})
