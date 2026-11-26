/**
 * MUSIC-V1 첫 경로(기본 명세 5절 1 · SEQ-01·06): 진짜 Chromium · 진짜 Web Audio(가짜 출력 장치) · 앱이 실제로 쓰는 처리기 파일(assets/cw-music-worklet.js).
 * 빈 작품 → 음악 열기 → 트랙 추가(킥 원샷) → 스텝 클릭 → FM 베이스 트랙 추가 → 재생 → 처리기가 "실제 적용 프레임 = 목표 프레임"으로 답함 · 미터에 소리 →
 * 정지(보이스 0) → 저장(내려받은 파일에 음악 칸) → 다시 열기 → 트랙·스텝·체인 그대로 → 다시 재생.
 * 확인 못 함: 실제 Windows 장치 출력·청취 — 요청 표.
 */
import { expect, test } from './fixtures.ts'
import { savedProjectBytes } from './save.ts'
import type { Page } from '@playwright/test'
import { openMore } from './ui-helpers.ts'

type Probe = { transport: { applied: { note: string; target: number; actual: number }[]; missed: unknown[]; report: { voices: number; missed: number; meters: [string, number][] } | null; state: string; epoch: number } }
const probe = (page: Page) => page.evaluate(() => { const t = (globalThis as unknown as { __cwMusic: Probe }).__cwMusic.transport; return { applied: t.applied.slice(), missed: t.missed.length, report: t.report, state: t.state, epoch: t.epoch } })

async function openMusic(page: Page) {
  await page.getByRole('button', { name: '음악', exact: true }).click()
  await expect(page.getByRole('region', { name: '음악 편집' })).toBeVisible()
}
async function addTrack(page: Page, preset: string) {
  await page.getByLabel('새 트랙 종류').selectOption({ label: preset })
  await page.getByRole('button', { name: '트랙 추가' }).click()
}

test('@realtime 빈 작품 → 트랙 추가 → 스텝 → FM·원샷 실제 재생 → 저장·다시 열기', async ({ page }) => {
  await page.goto('/?start=example') // 작품 시작(저장 단추가 보이게) — 음악 칸은 비어 있음
  await openMusic(page)
  await expect(page.getByText('빈 음악이에요')).toBeVisible()
  await addTrack(page, '킥(원샷)')
  for (const i of [1, 5, 9, 13]) await page.getByRole('button', { name: `킥 ${i}번 스텝: 끔` }).click()
  await expect(page.getByRole('button', { name: /^킥 \d+번 스텝: 켬/ })).toHaveCount(4)
  await addTrack(page, 'FM 베이스')
  for (const i of [3, 7, 11]) await page.getByRole('button', { name: `FM 베이스 ${i}번 스텝: 끔` }).click()
  // 강세(Alt+클릭)
  await page.getByRole('button', { name: 'FM 베이스 15번 스텝: 끔' }).click({ modifiers: ['Alt'] })
  await expect(page.getByRole('button', { name: 'FM 베이스 15번 스텝: 강세' })).toBeVisible()

  await page.getByRole('button', { name: '재생' }).click()
  await expect(page.getByRole('button', { name: '정지' })).toBeVisible()
  await expect.poll(async () => (await probe(page)).applied.length, { timeout: 15_000 }).toBeGreaterThanOrEqual(10)
  const p = await probe(page)
  expect(p.missed).toBe(0)
  for (const a of p.applied) expect(a.actual).toBe(a.target)
  // 두 트랙 모두 실제로 소리를 냄(엔진 미터 — 섞기 전 트랙 피크)
  // 보고마다 미터는 그 구간(약 85ms)의 피크 — 두 트랙이 같은 구간에 울리지 않을 수 있어(첫 전체 검사에서 한 번 흔들림), 보고를 모아 트랙마다 한 번이라도 소리가 났는지
  const sounded = new Set<string>()
  await expect.poll(async () => { const r = (await probe(page)).report; for (const [id, v] of r?.meters ?? []) if (v > 0.01) sounded.add(id); return sounded.size }, { timeout: 5000, intervals: [50] }).toBe(2)
  await page.getByRole('button', { name: '정지' }).click()
  await expect.poll(async () => (await probe(page)).report?.voices ?? -1, { timeout: 5000 }).toBe(0)

  // 저장 → 파일에 음악 칸
  await page.getByRole('button', { name: '음악 편집 닫기' }).click()
  await page.getByRole('button', { name: '구조', exact: true }).click() // 저장 단추는 편집 보기의 도구 막대에
  const bytes = await savedProjectBytes(page)
  const saved = JSON.parse(bytes.toString('utf8'))
  expect(saved.music.tracks.map((t: { name: string }) => t.name)).toEqual(['킥', 'FM 베이스'])
  expect(saved.music.tracks[1].steps[14].state).toBe('accent')

  // 새로 열기(빈 작품) → 파일 열기 → 그대로 · 다시 재생
  await page.goto('/?start=example')
  await page.getByLabel('작품 파일 열기').setInputFiles({ name: 'music.v3.json', mimeType: 'application/json', buffer: bytes })
  const dlg = page.getByRole('alertdialog', { name: '저장하지 않은 변경' }); if (await dlg.isVisible().catch(() => false)) await dlg.getByRole('button', { name: '저장하지 않고 계속' }).click()
  await openMusic(page)
  await expect(page.getByRole('button', { name: /^킥 \d+번 스텝: 켬/ })).toHaveCount(4)
  await expect(page.getByRole('button', { name: 'FM 베이스 15번 스텝: 강세' })).toBeVisible()
  await expect(page.getByRole('group', { name: 'FM 베이스 모듈 FM 음원(2-오퍼레이터)' })).toHaveCount(0) // 체인은 고른 트랙만 — 킥이 먼저
  await page.getByRole('textbox', { name: '트랙 2 이름' }).click()
  await expect(page.getByRole('group', { name: 'FM 베이스 모듈 FM 음원(2-오퍼레이터)' })).toBeVisible()
  await page.getByRole('button', { name: '재생' }).click()
  await expect.poll(async () => (await probe(page)).applied.length, { timeout: 15_000 }).toBeGreaterThanOrEqual(4)
  for (const a of (await probe(page)).applied) expect(a.actual).toBe(a.target)
  await page.getByRole('button', { name: '정지' }).click()
})

test('드래그 칠하기는 실행 취소 한 칸 · 트랙 복제·순서·삭제 · 실행 취소로 복원', async ({ page }) => {
  await page.goto('/')
  await openMusic(page)
  await addTrack(page, '햇(원샷)')
  const c = (i: number) => page.locator('[data-track] [data-step="' + i + '"]').first()
  const a = await c(0).boundingBox(), b = await c(5).boundingBox()
  await page.mouse.move(a!.x + a!.width / 2, a!.y + a!.height / 2); await page.mouse.down()
  for (let i = 1; i <= 5; i++) { const bb = await c(i).boundingBox(); await page.mouse.move(bb!.x + bb!.width / 2, bb!.y + bb!.height / 2, { steps: 2 }) }
  await page.mouse.move(b!.x + b!.width / 2, b!.y + b!.height / 2); await page.mouse.up()
  await expect(page.getByRole('button', { name: /^햇 \d+번 스텝: 켬/ })).toHaveCount(6)
  await page.getByRole('button', { name: '음악 실행 취소' }).click()
  await expect(page.getByRole('button', { name: /^햇 \d+번 스텝: 켬/ })).toHaveCount(0)
  await page.getByRole('button', { name: '음악 다시 실행' }).click()
  await expect(page.getByRole('button', { name: /^햇 \d+번 스텝: 켬/ })).toHaveCount(6)
  await page.getByRole('button', { name: '햇 복제' }).click()
  await expect(page.getByRole('button', { name: /^햇 복제 \d+번 스텝: 켬/ })).toHaveCount(6)
  await page.getByRole('button', { name: '햇 복제 위로' }).click()
  await expect(page.getByRole('textbox', { name: '트랙 1 이름' })).toHaveValue('햇 복제')
  await page.getByRole('button', { name: '햇 트랙 삭제' }).click()
  await expect(page.getByRole('textbox', { name: '트랙 2 이름' })).toHaveCount(0)
  await page.getByRole('button', { name: '음악 실행 취소' }).click()
  await expect(page.getByRole('textbox', { name: '트랙 2 이름' })).toHaveValue('햇')
})

test('키보드: 방향키 이동 · Space 켜기 · A 강세 · Shift 범위 · Delete 지우기(앱 단축키 C·L이 끼어들지 않음)', async ({ page }) => {
  await page.goto('/')
  await openMusic(page)
  await addTrack(page, '스네어(원샷)')
  await page.getByRole('button', { name: '스네어 1번 스텝: 끔' }).focus()
  await page.keyboard.press('Space')
  await page.keyboard.press('ArrowRight'); await page.keyboard.press('ArrowRight'); await page.keyboard.press('a')
  await expect(page.getByRole('button', { name: '스네어 1번 스텝: 켬' })).toBeVisible()
  await expect(page.getByRole('button', { name: '스네어 3번 스텝: 강세' })).toBeVisible()
  await page.keyboard.press('c'); await page.keyboard.press('l')
  await expect(page.getByRole('region', { name: '음악 편집' })).toBeVisible()
  await page.keyboard.press('Shift+ArrowLeft'); await page.keyboard.press('Shift+ArrowLeft')
  await expect(page.getByRole('heading', { name: '스네어 1~3번 (3칸)' })).toBeVisible()
  await page.keyboard.press('Delete')
  await expect(page.getByRole('button', { name: /^스네어 \d+번 스텝: (켬|강세)/ })).toHaveCount(0)
  // 입력 칸에서는 전역 단축키가 가로채지 않음
  await page.getByRole('textbox', { name: '트랙 1 이름' }).fill('스네어a')
  await expect(page.getByRole('textbox', { name: '트랙 1 이름' })).toHaveValue('스네어a')
})

test('WAV 내보내기: 루프 길이 그대로의 스테레오 WAV + 이벤트 로그(계획 = 실제 적용 프레임) · 배포본에서도', async ({ page }) => {
  await page.goto('/?start=example')
  await openMusic(page)
  await openMore(page)
  await page.getByLabel('예시', { exact: true }).selectOption({ label: '원샷 드럼 + FM 베이스' })
  await page.getByRole('button', { name: '예시 넣기' }).click()
  await page.getByLabel('마디 수').fill('2')
  // 내려받기를 가로채 그 내용(Blob)을 읽음 — 브라우저·묶인 앱 같은 방식(저장 창은 건너뜀)
  await page.evaluate(`(() => { globalThis.__cwBlobs = []; const make = URL.createObjectURL.bind(URL); URL.createObjectURL = (b) => { globalThis.__cwBlobs.push(b); return make(b) }
    const click = HTMLAnchorElement.prototype.click; HTMLAnchorElement.prototype.click = function () { if (this.download) return; return click.call(this) } })()`)
  await openMore(page)
  await page.getByRole('button', { name: 'WAV 내보내기' }).click()
  await expect.poll(() => page.evaluate('globalThis.__cwBlobs.length'), { timeout: 30_000 }).toBeGreaterThanOrEqual(2) // FX-06: 내보내기가 일꾼 스레드라 바로 안 옴 — 배포본 CSP(unsafe-eval 없음)에서 문자열 waitForFunction 대신
  const out = await page.evaluate(`(async () => { const [w, j] = globalThis.__cwBlobs; return { wav: Array.from(new Uint8Array(await w.arrayBuffer())), json: await j.text(), type: w.type } })()`) as { wav: number[]; json: string; type: string }
  const b = Buffer.from(out.wav)
  expect(out.type).toBe('audio/wav')
  expect(b.toString('ascii', 0, 4)).toBe('RIFF'); expect(b.readUInt16LE(22)).toBe(2); expect(b.readUInt32LE(24)).toBe(48000)
  const frames = b.readUInt32LE(40) / 4
  expect(frames).toBe(48000 * 4) // 120 BPM 2마디 = 4초
  const ev = JSON.parse(out.json) as { applied: { target: number; actual: number }[]; stats: { missed: number }; plan: unknown[] }
  expect(ev.stats.missed).toBe(0); expect(ev.applied.length).toBeGreaterThan(20)
  for (const a of ev.applied) expect(a.actual).toBe(a.target)
  let peak = 0; for (let i = 44; i < b.length; i += 2) peak = Math.max(peak, Math.abs(b.readInt16LE(i)))
  expect(peak).toBeGreaterThan(1000)
  await expect(page.getByRole('status').filter({ hasText: 'WAV 내보냄' })).toContainText('2마디 4.00초')
})

test('OPEN-ERROR-KO-01·BANNER-OVER-MUSIC·DIALOG-OVER-MUSIC(실제 Windows에서 찾음): 음악 편집을 연 채 깨진 파일을 열면 — 확인 창을 누를 수 있음 · 쉬운 말 안내 · 오류 띠는 비치지 않음(음악 줄이 글 위에 안 보임) · 지금 작품(음악)은 그대로', async ({ page }) => {
  await page.goto('/?start=example')
  await openMusic(page)
  await addTrack(page, '킥(원샷)')
  await page.getByRole('button', { name: /^킥 1번 스텝:/ }).click()
  await page.getByLabel('작품 파일 열기').setInputFiles({ name: 'broken.json', mimeType: 'application/json', buffer: Buffer.from('{"format":"creative-workstation","version":3,"document":{"name":"x","nodes":[{"id":"a"') })
  // 확인 창은 음악 편집 위에 떠서 실제로 누를 수 있어야 함(예전엔 덮개 아래 깔림 — DIALOG-OVER-MUSIC)
  const dlg = page.getByRole('alertdialog', { name: '저장하지 않은 변경' })
  await expect(dlg).toBeVisible()
  await dlg.getByRole('button', { name: '저장하지 않고 계속' }).click()
  const banner = page.getByRole('alert').filter({ hasText: '파일을 열지 못했어요' })
  await expect(banner).toBeVisible()
  await expect(banner).toContainText('지금 작품은 그대로예요')
  await expect(banner).toContainText('(원문: Not valid JSON')
  const bg = await banner.evaluate((el) => el.ownerDocument.defaultView!.getComputedStyle(el).backgroundColor)
  expect(bg).toMatch(/^rgb\(/) // rgba(...)면 뒤의 음악 편집 줄이 비쳐 글과 섞인다
  // 띠가 음악 편집보다 위에 그려짐: 띠 가운데 점에서 맨 위 요소가 띠 안쪽
  const top = await banner.evaluate((el) => { const r = el.getBoundingClientRect(); const hit = el.ownerDocument.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return !!hit && el.contains(hit) ? true : (hit ? `${hit.tagName}.${hit.className}` : 'none') }) // 다르면 맨 위 요소 이름
  expect(top).toBe(true)
  await expect(page.getByRole('button', { name: /^킥 1번 스텝: 켬/ })).toBeVisible() // 열기 실패가 지금 음악을 지우지 않음
})
