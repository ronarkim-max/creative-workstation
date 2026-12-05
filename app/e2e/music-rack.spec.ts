/**
 * MUSIC-RACK 화면(INT-01 첫 경로 · GRID-01 일부): 진짜 Chromium · 진짜 Web Audio(가짜 출력 장치) · 앱이 쓰는 처리기 파일.
 * 스텝 → 랙 만들기 → 재생(실제 적용 프레임 = 목표) → 케이블 끝을 끌어 옮김 → 작품의 케이블·같은 엔진 PCM이 바뀜 → 실행 취소/다시 →
 * 저장·다시 열기 → 랙 그대로 → WAV. 키보드 q 검색 잇기 · 케이블 조작 메뉴(감쇠) · 두 케이블 한 입력 합산.
 * 확인 못 함: 실제 Windows 장치·청취(요청 표).
 */
import { expect, test } from './fixtures.ts'
import { savedProjectBytes } from './save.ts'
import type { Page } from '@playwright/test'
import { openMore } from './ui-helpers.ts'

type Cable = { id: string; from: { m: string; p: string }; to: { m: string; p: string }; atten?: number }
type Rack = { modules: { id: string; type: string }[]; cables: Cable[] }
type Music = { tracks: { name: string; rack?: Rack }[] }
const probe = (page: Page) => page.evaluate(() => { const t = (globalThis as unknown as { __cwMusic: { transport: { applied: { target: number; actual: number }[]; current: Music | null } } }).__cwMusic.transport; return { applied: t.applied.slice(), music: t.current } })
const rackOf = async (page: Page) => (await probe(page)).music!.tracks.find((t) => t.name === 'FM 베이스')!.rack!
/** 같은 엔진으로 그린 PCM의 RMS(작품 그대로) */
const pcmRms = (page: Page) => page.evaluate(() => { const g = globalThis as unknown as { __cwMusic: { render: (m: unknown, o: unknown) => { L: Float32Array }; transport: { current: unknown } } }; const r = g.__cwMusic.render(g.__cwMusic.transport.current, { sampleRate: 24000 }); let s = 0; for (let i = 0; i < r.L.length; i++) s += r.L[i]! * r.L[i]!; return { rms: Math.sqrt(s / r.L.length), head: Array.from(r.L.slice(0, 4000)) } })
async function openMusic(page: Page) { await page.getByRole('button', { name: '음악', exact: true }).click(); await expect(page.getByRole('region', { name: '음악 편집' })).toBeVisible() }
async function addTrack(page: Page, preset: string) { await page.getByLabel('새 트랙 종류').selectOption({ label: preset }); await page.getByRole('button', { name: '트랙 추가' }).click() }
const jack = (page: Page, name: string) => page.getByRole('button', { name: new RegExp(`^${name}( ·|$)`) })
async function drag(page: Page, from: string, to: string) {
  await jack(page, from).scrollIntoViewIfNeeded()
  const a = (await jack(page, from).boundingBox())!
  await page.mouse.move(a.x + a.width / 2, a.y + a.height / 2); await page.mouse.down()
  await page.mouse.move(a.x + a.width / 2 + 20, a.y + 30, { steps: 3 })
  await jack(page, to).evaluate((el) => el.scrollIntoView({ block: 'center', inline: 'center' })) // 끌기 중 스크롤(케이블 끝 위치는 다시 계산)
  const b = (await jack(page, to).boundingBox())!
  await page.mouse.move(b.x + b.width / 2 + 3, b.y + b.height / 2 + 2, { steps: 6 })
  await page.mouse.up()
}
async function makeRack(page: Page) {
  await page.goto('/?start=example')
  await openMusic(page)
  await addTrack(page, 'FM 베이스')
  for (const i of [1, 9]) await page.getByRole('button', { name: `FM 베이스 ${i}번 스텝: 끔` }).click()
  await page.getByRole('button', { name: 'FM 베이스 랙 만들기' }).click()
  await expect(page.getByRole('region', { name: 'FM 베이스 랙' })).toBeVisible()
}

test('@realtime 랙 첫 경로: 스텝 → 랙 → 재생 → 케이블 옮기기(소리 바뀜) → 실행 취소 → 저장·다시 열기 → WAV', async ({ page }) => {
  await makeRack(page)
  for (const row of ['위 줄 · 효과·믹스·출력', '가운데 줄 · 음원·변조', '아래 줄 · 연주·클록']) await expect(page.getByRole('group', { name: row })).toBeVisible()
  await expect(page.getByRole('group', { name: '랙 모듈 네 파형' })).toBeVisible()
  await page.screenshot({ path: '/home/claude/rack-shot.png' })
  await page.getByRole('button', { name: '재생' }).click()
  await expect.poll(async () => (await probe(page)).applied.length, { timeout: 15_000 }).toBeGreaterThanOrEqual(2)
  for (const a of (await probe(page)).applied) expect(a.actual).toBe(a.target)
  await page.getByRole('button', { name: '정지' }).click()

  const before = await pcmRms(page)
  expect(before.rms).toBeGreaterThan(0.005)
  const r0 = await rackOf(page)
  expect(r0.cables.some((c) => c.from.p === 'saw')).toBe(true)
  // 톱니 출력에 꽂힌 케이블 끝을 떼어 사인 출력으로
  await drag(page, '네 파형 saw 출력', '네 파형 sine 출력')
  await expect.poll(async () => (await rackOf(page)).cables.some((c) => c.from.p === 'sine')).toBe(true)
  const r1 = await rackOf(page)
  expect(r1.cables.some((c) => c.from.p === 'saw')).toBe(false)
  expect(r1.cables).toHaveLength(r0.cables.length)
  const after = await pcmRms(page)
  let d = 0; for (let i = 0; i < before.head.length; i++) d += Math.abs(before.head[i]! - after.head[i]!)
  expect(d / before.head.length).toBeGreaterThan(1e-4) // 같은 엔진 PCM이 바뀜
  await page.getByRole('button', { name: '음악 실행 취소' }).click()
  await expect.poll(async () => (await rackOf(page)).cables.some((c) => c.from.p === 'saw')).toBe(true)
  await page.getByRole('button', { name: '음악 다시 실행' }).click()
  await expect.poll(async () => (await rackOf(page)).cables.some((c) => c.from.p === 'sine')).toBe(true)

  // 저장 → 다시 열기 → 랙·케이블 그대로
  await page.getByRole('button', { name: '스텝으로' }).click()
  await page.getByRole('button', { name: '음악 편집 닫기' }).click()
  await page.getByRole('button', { name: '구조', exact: true }).click()
  const bytes = await savedProjectBytes(page)
  const saved = JSON.parse(bytes.toString('utf8')) as { music: Music }
  const sr = saved.music.tracks[0]!.rack!
  expect(sr.cables.some((c) => c.from.p === 'sine')).toBe(true)
  await page.goto('/?start=example')
  await page.getByLabel('작품 파일 열기').setInputFiles({ name: 'rack.v3.json', mimeType: 'application/json', buffer: bytes })
  const dlg = page.getByRole('alertdialog', { name: '저장하지 않은 변경' }); if (await dlg.isVisible().catch(() => false)) await dlg.getByRole('button', { name: '저장하지 않고 계속' }).click()
  await openMusic(page)
  await page.getByRole('button', { name: 'FM 베이스 랙', exact: true }).click()
  await expect(page.getByRole('button', { name: /^네 파형 sine 출력 · 케이블 1/ })).toBeVisible()
  // WAV
  await page.evaluate(`(() => { globalThis.__cwBlobs = []; const make = URL.createObjectURL.bind(URL); URL.createObjectURL = (b) => { globalThis.__cwBlobs.push(b); return make(b) }
    const click = HTMLAnchorElement.prototype.click; HTMLAnchorElement.prototype.click = function () { if (this.download) return; return click.call(this) } })()`)
  await openMore(page)
  await page.getByRole('button', { name: 'WAV 내보내기' }).click()
  await expect.poll(() => page.evaluate('globalThis.__cwBlobs.length'), { timeout: 30_000 }).toBeGreaterThanOrEqual(2) // FX-06: 내보내기가 일꾼 스레드라 바로 안 옴 — 배포본 CSP(unsafe-eval 없음)에서 문자열 waitForFunction 대신
  const wav = Buffer.from(await page.evaluate(`(async () => Array.from(new Uint8Array(await globalThis.__cwBlobs[0].arrayBuffer())))()`) as number[])
  expect(wav.readUInt32LE(40) / 4).toBe(96000) // 120BPM 1마디 2초
  let peak = 0; for (let i = 44; i < wav.length; i += 2) peak = Math.max(peak, Math.abs(wav.readInt16LE(i)))
  expect(peak).toBeGreaterThan(300)
})

test('키보드: 단자에서 q → 검색해 Enter로 잇기 · m → 케이블 감쇠 · 두 케이블 한 입력 합산 · Esc로 스텝 화면', async ({ page }) => {
  await makeRack(page)
  const r0 = await rackOf(page)
  // q 검색: 네 파형 pulse 출력 → 필터 in(이미 톱니가 꽂힘 → Chassis식이면 합산)
  await jack(page, '네 파형 pulse 출력').focus()
  await page.keyboard.press('q')
  const box = page.getByRole('textbox', { name: '이을 단자 찾기' })
  await expect(box).toBeFocused()
  await box.fill('필터 in 입력')
  await page.keyboard.press('Control+Enter')
  await expect(box).toHaveCount(0)
  await expect.poll(async () => (await rackOf(page)).cables.length).toBe(r0.cables.length + 1)
  const r1 = await rackOf(page)
  const svf = r1.modules.find((m) => m.type === 'svf')!
  expect(r1.cables.filter((c) => c.to.m === svf.id && c.to.p === 'in').map((c) => c.from.p).sort()).toEqual(['pulse', 'saw'])
  const two = await pcmRms(page)
  // m 메뉴: pulse 케이블 감쇠 0 → 톱니만 남은 소리와 같음(케이블마다 따로)
  await jack(page, '네 파형 pulse 출력').focus()
  await page.keyboard.press('m')
  const menu = page.getByRole('dialog', { name: /케이블 조작/ })
  const att = menu.getByRole('spinbutton', { name: /감쇠$/ })
  await att.fill('0'); await att.press('Enter')
  await expect.poll(async () => (await rackOf(page)).cables.find((c) => c.from.p === 'pulse')?.atten).toBe(0)
  const zero = await pcmRms(page)
  await menu.getByRole('button', { name: '닫기' }).click()
  await page.getByRole('button', { name: '음악 실행 취소' }).click() // 감쇠 되돌림
  await page.getByRole('button', { name: '음악 실행 취소' }).click() // pulse 케이블 되돌림
  await expect.poll(async () => (await rackOf(page)).cables.length).toBe(r0.cables.length)
  const one = await pcmRms(page)
  let dz = 0, d2 = 0; for (let i = 0; i < one.head.length; i++) { dz += Math.abs(zero.head[i]! - one.head[i]!); d2 += Math.abs(two.head[i]! - one.head[i]!) }
  expect(dz / one.head.length).toBeLessThan(1e-6) // 감쇠 0 = 그 케이블만 빠짐
  expect(d2 / one.head.length).toBeGreaterThan(1e-4) // 두 케이블 = 합산(소리 다름)
  await page.getByRole('region', { name: 'FM 베이스 랙' }).getByRole('button', { name: '스텝으로' }).focus()
  await page.keyboard.press('Escape')
  await expect(page.getByRole('region', { name: 'FM 베이스 랙' })).toHaveCount(0)
  await expect(page.getByRole('region', { name: '음악 편집' })).toBeVisible()
})
