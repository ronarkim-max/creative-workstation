/**
 * FX-10(D-C6 · C-05): 월드 박자 3/4 작품에서 음악 편집의 마디 번호(편곡 재생 위치·눈금자 맞춤·스텝 그리드 마디 눈금)와 WAV 내보내기 마디 수가 작품 박자를 따른다.
 * 진짜 Chromium · 앱 화면 · 같은 엔진(renderMusic). 엔진 틱(1박 = 3840)은 그대로 — 마디만 3박.
 */
import { expect, test } from './fixtures.ts'
import { savedProjectBytes } from './save.ts'

test('FX-10 3/4 작품: 편곡 마디.박 · 눈금자 한 칸 = 3박 · 스텝 그리드 마디 눈금 · WAV 마디 수', async ({ page }) => {
  await page.goto('/?start=example')
  await page.getByRole('button', { name: '구조', exact: true }).click()
  const p = JSON.parse((await savedProjectBytes(page)).toString('utf8'))
  p.timeline = { tempo: [{ atBeat: 0, bpm: 120 }], beatsPerBar: 3, loop: null, leader: 'app-result', tempoOwner: 'app' }
  await page.getByLabel('작품 파일 열기').setInputFiles({ name: 'waltz.v3.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(p)) })
  const dlg = page.getByRole('alertdialog', { name: '저장하지 않은 변경' }); if (await dlg.isVisible().catch(() => false)) await dlg.getByRole('button', { name: '저장하지 않고 계속' }).click()
  await page.getByRole('button', { name: '음악', exact: true }).click()
  await page.getByLabel('새 트랙 종류').selectOption({ label: '킥(원샷)' }); await page.getByRole('button', { name: '트랙 추가' }).click()
  await page.getByRole('button', { name: /^킥 1번 스텝:/ }).click()
  // 스텝 그리드: 1/16 칸 12개 = 3박 = 한 마디 → 13번째 칸에 마디 눈금 '2'
  const cells = page.locator('.music-steps .music-cell')
  await expect(cells.nth(12)).toHaveAttribute('data-bar', 'true'); await expect(cells.nth(12).locator('.seq-ruler')).toHaveText('2')
  await expect(cells.nth(4)).not.toHaveAttribute('data-bar', 'true') // 4/4라면 여기가 마디였음
  // 편곡 눈금자: 마디 맞춤 한 칸 = 3박
  const ruler = page.getByRole('slider', { name: '시간 눈금자' })
  await ruler.focus(); await page.keyboard.press('Home'); await page.keyboard.press('ArrowRight'); await page.keyboard.press('ArrowRight')
  await expect(page.getByLabel('재생 위치', { exact: true })).toHaveText('3.1')
  await expect(ruler).toHaveAttribute('aria-valuenow', '6') // 6박 = 월드 3.1
  await ruler.focus(); await page.keyboard.press('Home')
  // WAV: Bars 2 = 2마디 × 3박 = 3초(120 BPM)
  await page.getByRole('button', { name: '음악 더 보기' }).click()
  await page.getByLabel('마디 수').fill('2')
  await page.getByRole('button', { name: 'WAV 내보내기' }).click()
  await expect(page.locator('.music-note')).toContainText(/1마디부터 2마디\(3박 마디\) 3\.00초/)
})

// 검토 2차(11-26): 되풀이 구간·편곡 없는 옛 3/4 · Bars 4 작품을 실제 앱 길로 — 새 MIDI 클립 = 12박, 실시간 재생이 12박에서 되풀이(예전 16박), WAV = 12박 6초
test('@realtime FX-10 3/4 · Bars 4 · 되풀이 구간 없음: 새 MIDI 클립이 12박마다 되풀이 = WAV 12박', async ({ page }) => {
  test.setTimeout(120_000)
  await page.goto('/?start=example')
  await page.getByRole('button', { name: '구조', exact: true }).click()
  const p = JSON.parse((await savedProjectBytes(page)).toString('utf8'))
  p.timeline = { tempo: [{ atBeat: 0, bpm: 120 }], beatsPerBar: 3, loop: null, leader: 'app-result', tempoOwner: 'app' }
  await page.getByLabel('작품 파일 열기').setInputFiles({ name: 'waltz-old.v3.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(p)) })
  const dlg = page.getByRole('alertdialog', { name: '저장하지 않은 변경' }); if (await dlg.isVisible().catch(() => false)) await dlg.getByRole('button', { name: '저장하지 않고 계속' }).click()
  await page.getByRole('button', { name: '음악', exact: true }).click()
  await page.getByLabel('새 트랙 종류').selectOption({ label: 'FM 베이스' }); await page.getByRole('button', { name: '트랙 추가' }).click()
  await page.getByRole('button', { name: '음악 더 보기' }).click(); await page.getByLabel('마디 수').fill('4'); await page.getByLabel('마디 수').press('Tab')
  await page.getByLabel('FM 베이스 Seq').selectOption('clip')
  await page.getByRole('group', { name: 'FM 베이스 피아노롤' }).focus(); await page.keyboard.press('n') // 0박에 음 하나(되풀이마다 한 번)
  const cur = () => page.evaluate(() => (globalThis as unknown as { __cwMusic: { transport: { current: { loop?: unknown; tracks: { name: string; clip?: { length: number; notes: { tick: number }[] }; arr?: unknown }[] } | null } } }).__cwMusic.transport.current)
  await page.getByRole('button', { name: '재생' }).click()
  const t = (await cur())!.tracks.find((x) => x.name === 'FM 베이스')!
  expect(t.clip!.length).toBe(12 * 3840); expect(t.clip!.notes.map((n) => n.tick)).toEqual([0]); expect((await cur())!.loop ?? null).toBeNull()
  // 들리는 쪽(처리기 재생기가 보낸 계획): 그 음의 켬이 0 · 12박 · 24박 틱에 — 16박(61440)에는 없음
  // 검토 3차: 그 트랙의 켬만 · 같은 사건의 중복 보고는 하나로 · 0~24박 구간에서 정확히 세 개
  const ons = (track: string) => page.evaluate((track) => (globalThis as unknown as { __cwMusic: { transport: { sent: { kind: string; tick: number; track: string }[] } } }).__cwMusic.transport.sent.filter((e) => e.kind === 'on' && e.track === track).map((e) => e.tick), track)
  const tid = (await page.evaluate(() => (globalThis as unknown as { __cwMusic: { transport: { current: { tracks: { id: string; name: string }[] } } } }).__cwMusic.transport.current.tracks.find((x) => x.name === 'FM 베이스')!.id))
  await expect.poll(async () => (await ons(tid)).some((x) => x >= 2 * 46080), { timeout: 40_000 }).toBe(true)
  const got = [...new Set(await ons(tid))].filter((x) => x <= 2 * 46080).sort((a, b) => a - b)
  expect(got).toEqual([0, 46080, 92160]) // 옛 코드: [0, 61440]
  await page.getByRole('button', { name: '정지' }).click()
  if (!(await page.getByRole('button', { name: 'WAV 내보내기' }).isVisible())) await page.getByRole('button', { name: '음악 더 보기' }).click()
  await page.getByRole('button', { name: 'WAV 내보내기' }).click()
  await expect(page.locator('.music-note')).toContainText(/1마디부터 4마디\(3박 마디\) 6\.00초 · 음 1개/, { timeout: 30_000 })
})
