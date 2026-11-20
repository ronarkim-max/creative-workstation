/**
 * MUSIC-V1 3단계 — 카탈로그 v1A·v1B 모듈을 **화면에서** 트랙 체인에 넣고(넣을 모듈 → 모듈 넣기), 같은 엔진으로 그린 소리(또는 음표 목록)가
 * 바이패스 전후로 달라지는지 확인(카탈로그 5절 1: UI에서 넣은 인스턴스 = 실제 체인). 리턴 센드 · 예시 네 조합 · 저장·다시 열기 뒤에도 작동.
 * 정밀 음색·청취 비교는 후속(#103 11-15).
 */
import { expect, test } from './fixtures.ts'
import { savedProjectBytes } from './save.ts'
import type { Page } from '@playwright/test'
import { openMore } from './ui-helpers.ts'

/** 지금 작품 음악을 앱 안 같은 엔진으로 1마디 그린 요약(소리 지문 · 음표 수) */
const sig = (page: Page) => page.evaluate(() => {
  const w = globalThis as unknown as { __cwMusic: { transport: { current: unknown }; render: (m: unknown, o: unknown) => { L: Float32Array; R: Float32Array; plan: { kind: string; pitch?: number; tick: number }[]; rms: number; stats: { missed: number } } } }
  const r = w.__cwMusic.render(w.__cwMusic.transport.current, { tail: 0.5 })
  let h = 0; for (let i = 0; i < r.L.length; i += 7) h = (h * 31 + Math.round((r.L[i]! + r.R[i]!) * 1e5)) | 0
  return { rms: r.rms, hash: h, notes: r.plan.filter((e) => e.kind === 'on').map((e) => `${e.tick}:${e.pitch}`).join(','), missed: r.stats.missed }
})
async function start(page: Page) { await page.goto('/?start=example'); await page.getByRole('button', { name: '음악', exact: true }).click() }
async function addTrack(page: Page, preset: string) { await page.getByLabel('새 트랙 종류').selectOption({ label: preset }); await page.getByRole('button', { name: '트랙 추가' }).click() }
const cell = (page: Page, track: string, i: number) => page.getByRole('button', { name: new RegExp(`^${track} ${i}번 스텝:`) })
async function insert(page: Page, label: string) { await page.getByLabel('넣을 모듈').selectOption({ label }); await page.getByRole('button', { name: '모듈 넣기' }).click() }
async function setParam(page: Page, aria: string, v: string) { const f = page.getByLabel(aria, { exact: true }); await f.fill(v); await f.press('Enter') }

interface Case { label: string; tier: string; on: 'bass' | 'empty'; setup?: (page: Page) => Promise<void>; compare: 'sound' | 'notes' }
const T = 'FM 베이스'
const CASES: Case[] = [
  { label: 'FM 음원(2-오퍼레이터)', tier: 'v1A', on: 'empty', compare: 'sound' },
  { label: '샘플러(원샷·슬라이스)', tier: 'v1A', on: 'empty', compare: 'sound' },
  { label: '기본 신스', tier: 'v1A', on: 'empty', compare: 'sound' },
  { label: 'FM 퍼커션', tier: 'v1B', on: 'empty', compare: 'sound' },
  { label: '디튠드 소우', tier: 'v1B', on: 'empty', compare: 'sound' },
  { label: '노트 전조', tier: 'v1A', on: 'bass', compare: 'notes', setup: (p) => setParam(p, `${T} 노트 전조 반음`, '5') },
  { label: '노트 길이', tier: 'v1A', on: 'bass', compare: 'sound', setup: (p) => setParam(p, `${T} 노트 길이 길이`, '1') },
  { label: '노트 필터', tier: 'v1A', on: 'bass', compare: 'notes', setup: (p) => setParam(p, `${T} 노트 필터 음정 아래`, '40') },
  { label: '노트 반복', tier: 'v1B', on: 'bass', compare: 'notes' },
  { label: '아르페지에이터', tier: 'v1B', on: 'bass', compare: 'sound' }, // 한 음: 셀(게이트) 안에서 1/32 · 게이트 60% — 음 길이가 달라짐(화음 순서는 단위 시험)
  { label: '코드 배치', tier: 'v1B', on: 'bass', compare: 'notes' },
  { label: '스케일 맞춤', tier: 'v1B', on: 'bass', compare: 'notes', setup: async (p) => { await p.getByLabel(`${T} 스케일 맞춤 으뜸음`, { exact: true }).selectOption({ label: 'D' }) } }, // C(36)는 D 장조 밖 → 옮겨짐
  { label: '클록 나누기·곱하기', tier: 'v1B', on: 'bass', compare: 'notes', setup: (p) => setParam(p, `${T} 클록 나누기·곱하기 나누기`, '8') }, // 0·4·8·12 중 0·8만
  { label: 'LFO', tier: 'v1A', on: 'bass', compare: 'sound', setup: async (p) => { await p.getByLabel('LFO 보낼 값').selectOption({ label: 'FM 음원(2-오퍼레이터) · 변조 지수' }); await p.getByRole('button', { name: '잇기(양 0.5)' }).click() } },
  { label: 'AD / ADSR', tier: 'v1A', on: 'bass', compare: 'sound', setup: async (p) => { await p.getByLabel('AD / ADSR 보낼 값').selectOption({ label: 'FM 음원(2-오퍼레이터) · 변조 지수' }); await p.getByRole('button', { name: '잇기(양 0.5)' }).click() } },
  { label: '샘플 앤 홀드·랜덤', tier: 'v1B', on: 'bass', compare: 'sound', setup: async (p) => { await p.getByLabel('샘플 앤 홀드·랜덤 보낼 값').selectOption({ label: 'FM 음원(2-오퍼레이터) · 변조 비' }); await p.getByRole('button', { name: '잇기(양 0.5)' }).click() } },
  { label: '필터', tier: 'v1A', on: 'bass', compare: 'sound' },
  { label: 'VCA·레벨', tier: 'v1B', on: 'bass', compare: 'sound', setup: (p) => setParam(p, `${T} VCA·레벨 레벨`, '0.4') },
  { label: '드라이브·클리퍼', tier: 'v1B', on: 'bass', compare: 'sound' },
  { label: '딜레이', tier: 'v1B', on: 'bass', compare: 'sound' },
  { label: '리버브', tier: 'v1B', on: 'bass', compare: 'sound' },
  { label: '엔벨로프 팔로워', tier: 'v1B', on: 'bass', compare: 'sound', setup: async (p) => {
    await insert(p, 'VCA·레벨 (v1B)')
    await p.getByLabel('엔벨로프 팔로워 원본 트랙').selectOption({ label: '킥' })
    await p.getByLabel('엔벨로프 팔로워 보낼 값').selectOption({ label: 'VCA·레벨 · 레벨' }); await p.getByRole('button', { name: '잇기(양 0.5)' }).click()
    await setParam(p, '보낼 양 레벨', '-0.5')
  } },
]

test('v1A·v1B 모듈 전부: 화면에서 넣고 → 소리/음표가 바이패스 전후로 달라짐(같은 엔진)', async ({ page }) => {
  test.setTimeout(240_000)
  await start(page)
  await addTrack(page, '킥(원샷)'); for (const i of [1, 9]) await cell(page, '킥', i).click()
  await addTrack(page, 'FM 베이스'); for (const i of [1, 5, 9, 13]) await cell(page, T, i).click()
  await addTrack(page, '빈 트랙'); for (const i of [1, 5, 9, 13]) await cell(page, '트랙', i).click()
  const seen = new Set<string>()
  for (const c of CASES) {
    const owner = c.on === 'bass' ? T : '트랙'
    await page.getByRole('textbox', { name: c.on === 'bass' ? '트랙 2 이름' : '트랙 3 이름' }).focus()
    await expect(page.getByRole('heading', { name: `${owner} · 체인` })).toBeVisible()
    const before = await sig(page)
    await insert(page, `${c.label} (${c.tier})`)
    const group = page.getByRole('group', { name: `${owner} 모듈 ${c.label}` })
    await expect(group).toBeVisible()
    if (c.setup) await c.setup(page)
    const on = await sig(page)
    await page.getByLabel(`${c.label} 바이패스`).check()
    const off = await sig(page)
    expect(on.missed, c.label).toBe(0)
    if (c.compare === 'notes') expect(on.notes, c.label).not.toBe(off.notes)
    else expect(on.hash, c.label).not.toBe(off.hash)
    if (c.on === 'empty') { expect(on.rms, c.label).toBeGreaterThan(before.rms); expect(off.hash, `${c.label} 바이패스 = 음원 없음`).toBe(before.hash) }
    // 다음 시험을 위해 이 모듈 빼기(빈 트랙의 음원은 다음 음원이 바꿈)
    await page.getByRole('button', { name: `${c.label} 빼기` }).click()
    if (c.label === '엔벨로프 팔로워') await page.getByRole('button', { name: 'VCA·레벨 빼기' }).click()
    seen.add(c.label)
  }
  const catalog = (await page.getByLabel('넣을 모듈').locator('option').allTextContents()).map((t) => t.replace(/ \(v1[AB]\)$/, ''))
  expect([...seen].sort()).toEqual([...catalog].sort()) // 목록의 모든 모듈을 시험함
})

test('센드·리턴(화면): 리턴에 딜레이 → 트랙 센드를 올리면 소리가 달라짐 · 저장·다시 열기 뒤에도 같은 소리', async ({ page }) => {
  await start(page)
  await addTrack(page, '햇(원샷)'); await cell(page, '햇', 1).click()
  const dry = await sig(page)
  await page.getByLabel('리턴에 넣을 효과').selectOption({ label: '딜레이' })
  await page.getByRole('button', { name: '리턴에 넣기', exact: true }).click() // UI-REDESIGN-01: 보이는 글 '리턴에 넣기(섞기 100%)' → '리턴에 넣기'(뜻은 툴팁)
  await expect(page.getByRole('group', { name: '리턴 모듈 딜레이' })).toBeVisible()
  expect((await sig(page)).hash).toBe(dry.hash) // 센드 0: 리턴 몫 없음
  await page.getByLabel('햇 센드').fill('0.8')
  const wet = await sig(page)
  expect(wet.hash).not.toBe(dry.hash)
  await page.getByRole('button', { name: '음악 편집 닫기' }).click()
  await page.getByRole('button', { name: '구조', exact: true }).click()
  const bytes = await savedProjectBytes(page)
  await page.goto('/?start=example')
  await page.getByLabel('작품 파일 열기').setInputFiles({ name: 'm.v3.json', mimeType: 'application/json', buffer: bytes })
  const dlg = page.getByRole('alertdialog', { name: '저장하지 않은 변경' }); if (await dlg.isVisible().catch(() => false)) await dlg.getByRole('button', { name: '저장하지 않고 계속' }).click()
  await page.getByRole('button', { name: '음악', exact: true }).click()
  await expect(page.getByRole('group', { name: '리턴 모듈 딜레이' })).toBeVisible()
  expect((await sig(page)).hash).toBe(wet.hash)
})

test('예시 네 조합을 화면에서 넣고 재생할 수 있음(소리 남 · 놓침 0) · 실행 취소로 원래대로', async ({ page }) => {
  await start(page)
  for (const label of ['원샷 드럼 + FM 베이스', '폴리 화음 + 필터/LFO', '슬라이스 + 스텝 락', 'FM 퍼커션 + 딜레이/리버브 센드']) {
    await openMore(page)
    await page.getByLabel('예시', { exact: true }).selectOption({ label })
    await page.getByRole('button', { name: /^예시(로 바꾸기| 넣기)$/ }).click()
    const s = await sig(page)
    expect(s.rms, label).toBeGreaterThan(0.01); expect(s.missed, label).toBe(0)
  }
  for (let i = 0; i < 4; i++) await page.getByRole('button', { name: '음악 실행 취소' }).click()
  await expect(page.getByText('빈 음악이에요')).toBeVisible()
})
