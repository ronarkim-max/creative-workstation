/**
 * MAXPAT-FILE-ENTRY-01 (PK-15 요청 4절 화면 입구 · 사용자 2026-11-14 "외부 프로젝트에서 원리를 꺼내 다른 작품에 적용하는 흐름").
 * 등급: e2e(진짜 Chromium · 진짜 앱 화면) + **fixture 패치**(이 저장소에서 쓴 A-irregular.maxpat — 실제 Max가 저장한 파일·실제 Max 값 아님).
 * 길: 구조 화면 "Max 파일" → 파일 읽기(읽기만) → 원리 후보(사슬 · 100개 견줌 · 변형 · gen~) → 작품에 넣기(실행 취소 한 칸) → 도구로 저장·등록 →
 *     **다른 작품**에서 도구 쓰기 → 그 원리 노드를 소리의 변조 입력에 이으면 실제 소리의 변조 지수가 **그 식의 값**이 된다.
 * 실행본 길(원본 옆 사본)은 가짜 데스크톱 다리로(e2e-fake) — 실제 복사·지문은 desktop/source-intake.test.cjs.
 */
import { readFileSync } from 'node:fs'
import { expect, type Page } from '@playwright/test'
import { test } from './fixtures.ts'
import { recordedAtLeast } from './wait.ts'

const FIX = new URL('../src/loop/fixtures/maxpat/', import.meta.url)
const file = (name: string) => ({ name, mimeType: 'application/json', buffer: readFileSync(new URL(name, FIX)) })

/** 입구 1: 명령 검색 "Max 파일에서 원리 읽기"(구조 화면으로 옮기고 탭을 엶). 외부 구조가 없을 때는 그 전까지 탭 줄이 없다(기존 배치 그대로). */
async function openMaxFileTab(page: Page) {
  await page.getByRole('button', { name: '구조', exact: true }).click()
  await expect(page.getByRole('navigation', { name: '구조 고르기' })).toHaveCount(0)
  await page.getByRole('button', { name: '결과', exact: true }).click()
  await page.getByRole('button', { name: '명령 검색' }).click()
  await page.getByRole('combobox', { name: '명령 검색' }).fill('Max 파일에서 원리 읽기')
  await page.keyboard.press('Enter')
  await expect(page.getByRole('navigation', { name: '구조 고르기' }).getByRole('button', { name: 'Max 파일', exact: true })).toHaveAttribute('aria-pressed', 'true')
  return page.getByTestId('maxpat-file-taker')
}
async function otherWork(page: Page) {
  await page.getByRole('button', { name: '명령 검색' }).click()
  await page.getByRole('combobox', { name: '명령 검색' }).fill('입자 → 소리 예제로 시작')
  await page.keyboard.press('Enter')
  const dlg = page.getByRole('alertdialog', { name: '저장하지 않은 변경' })
  if (await dlg.isVisible().catch(() => false)) await dlg.getByRole('button', { name: '저장하지 않고 계속' }).click()
}

test('MAXPAT-FILE-ENTRY-01: Max 파일 읽기 → 원리 후보(100개 견줌·변형·못 옮긴 이유) → 작품에 넣기·실행 취소 → 도구로 저장 → 다른 작품에 쓰기 → 소리 변조가 그 식의 값', async ({ page }) => {
  test.setTimeout(120_000)
  const errors: string[] = []; page.on('pageerror', (e) => errors.push(e.message))
  await page.goto('/?start=example')
  const box = await openMaxFileTab(page)
  await box.getByLabel('Max 파일 읽기').setInputFiles([file('A-irregular.maxpat')])
  // 읽은 곳·한계가 보인다: 디스크 지문 없음(읽은 글의 지문) · 같이 받지 않은 파일(poly~ 목소리 등)
  await expect(box.getByTestId('maxpat-where')).toContainText('A-irregular.maxpat'); await expect(box.getByTestId('maxpat-where')).toContainText('읽은 글의 지문')
  await expect(box.getByTestId('maxpat-missing')).toContainText('voice.maxpat')
  // 후보: 값 사슬 3 + gen~ 1 — 가장 긴 소리 높이 사슬은 Max 뜻 모형과 100개 모두 같음
  const cands = box.getByTestId('maxpat-candidates').locator('> li')
  await expect(cands).toHaveCount(4)
  const pitch = cands.filter({ hasText: 'scale 0 127 0. 1. → * 0.5 → expr $f1 * 24 + 48 → mtof → ftom' })
  await expect(pitch).toHaveAttribute('data-same', '100'); await expect(pitch).toContainText('100개 중 100개 같음'); await expect(pitch).toContainText('실제 Max 값과의 비교는 아직')
  // 정수 계산 사슬: 실수 변형은 같지 않다고 숫자와 예로 말함(고를 수는 있음)
  const half = box.locator('li[data-target="/obj-18"]')
  await expect(half).toContainText(/실수로 계산하는 변형으로 넣기\(\d+\/100 같음 · 예: 입력/)
  // 못 옮긴 곳은 이유와 함께(상태 있는 counter · 오른쪽 입구)
  await box.getByTestId('maxpat-refused').locator('summary').click()
  await expect(box.getByTestId('maxpat-refused')).toContainText('counter 0 15: 시간에 따라 상태를 쌓는 물체'); await expect(box.getByTestId('maxpat-refused')).toContainText('2번째 입구로 값이 들어와')
  await box.getByTestId('maxpat-facts').locator('summary').click(); await expect(box.getByTestId('maxpat-facts')).toContainText('파일에 적힘')
  // 작품에 넣기(정수 / 2 사슬 — 값으로 확인하기 쉬움) → 실행 취소 한 번이면 빠짐 → 다시 넣기
  await half.getByRole('button', { name: /작품에 넣기/ }).click()
  await expect(box.getByTestId('maxpat-note')).toContainText('작품에 넣었어요'); await expect(box.getByTestId('maxpat-note')).toContainText('원본 파일은 그대로')
  const nav = page.getByRole('navigation', { name: '구조 고르기' }), nodes = page.getByTestId('structure-canvas').locator('.react-flow__node')
  await nav.getByRole('button', { name: '우리 구조' }).click()
  await expect(nodes.filter({ hasText: 'Max 원리' })).toHaveCount(1)
  await page.getByRole('button', { name: '실행 취소', exact: true }).click()
  await expect(nodes.filter({ hasText: 'Max 원리' })).toHaveCount(0)
  await page.getByRole('button', { name: '다시 실행', exact: true }).click()
  await expect(nodes.filter({ hasText: 'Max 원리' })).toHaveCount(1)
  // 도구로 저장 → 등록
  await page.getByRole('button', { name: '도구로 저장' }).click()
  await expect(page.getByRole('status').filter({ hasText: '도구로 저장했어요' })).toBeVisible()
  const pick = page.getByLabel('도구 고르기')
  await pick.selectOption({ index: 1 }); await page.getByRole('button', { name: '등록', exact: true }).click(); await expect(pick).toContainText('등록됨')
  // 다른 작품(입자 → 소리)에서 그 도구 쓰기
  await otherWork(page)
  await page.getByRole('button', { name: '구조', exact: true }).click()
  await expect(nodes.first()).toBeVisible(); const n0 = await nodes.count()
  await page.getByLabel('도구 고르기').selectOption({ index: 1 })
  await page.getByRole('button', { name: '미리 보기', exact: true }).click(); await expect(page.getByTestId('skill-preview')).toHaveAttribute('data-ok', 'true')
  await page.getByRole('button', { name: '이 작품에 쓰기' }).click()
  await expect(page.getByRole('status').filter({ hasText: '도구를 썼어요' })).toBeVisible()
  await expect(nodes).toHaveCount(n0 + 1); await expect(nodes.filter({ hasText: 'Max 원리' })).toHaveCount(1)
  // 다른 매체로: 원리 노드의 입력에 Mapper의 값을 주고 출력을 소리의 변조 입력에 — 실제 edge.connect
  const id = await nodes.filter({ hasText: 'Max 원리' }).getAttribute('data-id')
  const editor = page.locator('details.connection-editor'); await editor.locator('summary').click()
  await editor.getByLabel('출력 포트').selectOption(`${id}/out`); await editor.getByLabel('입력 포트').selectOption('node-audio-fm/mod')
  await editor.getByRole('checkbox', { name: '기존 연결 교체' }).check(); await editor.getByRole('button', { name: '연결', exact: true }).click()
  await expect(page.locator('.edge-list')).toContainText(/Max 원리.*→ Audio FM/)
  // 그 식의 입력은 비어 있다(x = 0) → Max 정수 계산 0 / 2 = 0 → 소리 변조 지수의 조절값이 0. 식을 사람이 고치면(직접 편집) 그 값이 바뀐다 = 실제로 그 노드가 소리를 정함
  await page.getByRole('button', { name: '결과', exact: true }).click(); await recordedAtLeast(page, 1)
  await page.getByRole('region', { name: '결과 전용 화면' }).hover(); await page.getByRole('button', { name: '소리 켜기' }).click()
  const meter = page.getByTestId('audio-plug-meter')
  await expect(meter).toHaveAttribute('data-audio-state', 'sounding')
  const index = async () => Number(await meter.getAttribute('data-audio-index'))
  await recordedAtLeast(page, 3)
  const base = await index()
  await page.getByRole('button', { name: '소리 끄기' }).click()
  await page.getByRole('button', { name: '구조', exact: true }).click()
  await nodes.filter({ hasText: 'Max 원리' }).click()
  const law = page.getByLabel('Inspector').getByRole('textbox', { name: '식' })
  await expect(law).toHaveValue(/m1 = \(x < 0 \? ceil\(x\) : floor\(x\)\); m2 = m1 \/ 2/) // 옮긴 식 그대로(사람이 고칠 수 있는 글)
  await law.fill('m1 = (x < 0 ? ceil(x) : floor(x)); m2 = (m1 + 9) / 2; (m2 < 0 ? ceil(m2) : floor(m2))') // 직접 고침: (0 + 9) / 2 → 정수 4
  await page.getByLabel('Inspector').getByRole('button', { name: '식 적용' }).click()
  await page.getByRole('button', { name: '결과', exact: true }).click()
  await page.getByRole('region', { name: '결과 전용 화면' }).hover(); await page.getByRole('button', { name: '소리 켜기' }).click()
  await expect(meter).toHaveAttribute('data-audio-state', 'sounding')
  await expect.poll(index, { timeout: 20_000 }).not.toBe(base)
  test.info().annotations.push({ type: 'audio-index', description: `변조 지수: 옮긴 식(0) ${base} → 고친 식(4) ${await index()}` })
  await page.getByRole('button', { name: '소리 끄기' }).click()
  expect(errors).toEqual([])
})

test('MAXPAT-FILE-ENTRY-01: gen~ 목소리를 식 소리로 넣으면 결과 소리에 이어진다 · 깨진 파일은 읽지 않고 이유를 말한다', async ({ page }) => {
  await page.goto('/?start=example')
  // 입구 2: 외부 연결 패널의 단추
  await page.getByRole('button', { name: '구조', exact: true }).click()
  const ext = page.getByRole('region', { name: '외부 연결' })
  if (!await ext.getByRole('button', { name: 'Max 파일에서 원리 읽기' }).isVisible().catch(() => false)) await ext.locator('summary').first().click()
  await ext.getByRole('button', { name: 'Max 파일에서 원리 읽기' }).click()
  const box = page.getByTestId('maxpat-file-taker')
  await box.getByLabel('Max 파일 읽기').setInputFiles([file('broken.maxpat')])
  await expect(box.getByTestId('maxpat-note')).toContainText('못 읽었어요'); await expect(box.getByTestId('maxpat-candidates')).toHaveCount(0)
  // 이웃 파일을 함께 고르면 같이 읽는다(poly~ 목소리)
  await box.getByLabel('Max 파일 읽기').setInputFiles([file('A-irregular.maxpat'), file('voice.maxpat')])
  await expect(box.getByTestId('maxpat-where')).toContainText('같이 읽은 이웃 파일 voice.maxpat')
  const gen = box.locator('li[data-kind="gen"]')
  await expect(gen).toContainText('샘플마다 도는 목소리'); await expect(gen).toContainText('실제 Max 소리와의 비교는 아직')
  await gen.getByRole('button', { name: /식 소리로 작품에 넣기/ }).click()
  await expect(box.getByTestId('maxpat-note')).toContainText('결과 소리에 이어졌어요')
  await page.getByRole('navigation', { name: '구조 고르기' }).getByRole('button', { name: '우리 구조' }).click()
  await expect(page.getByTestId('structure-canvas').locator('.react-flow__node').filter({ hasText: 'gen~에서' })).toHaveCount(1)
  await expect(page.locator('.edge-list')).toContainText(/gen~에서.*→ Result/)
  await page.getByRole('button', { name: '실행 취소', exact: true }).click()
  await expect(page.getByTestId('structure-canvas').locator('.react-flow__node').filter({ hasText: 'gen~에서' })).toHaveCount(0)
})

test('MAXPAT-FILE-ENTRY-01(가짜 데스크톱): 원본 고르기 → 원본 옆 사본을 읽음 · 없다는 이웃 파일을 이름으로 한 번 더 · 디스크 지문을 출처로 · 취소는 그대로', async ({ page }) => {
  const A = readFileSync(new URL('A-irregular.maxpat', FIX), 'utf8'), voice = readFileSync(new URL('voice.maxpat', FIX), 'utf8')
  await page.addInitScript(([A, voice]) => {
    const w = globalThis as unknown as { creativeConnections: unknown; __reads: unknown[]; __cancel: boolean }
    w.__reads = []; w.__cancel = false
    const no = () => Promise.reject(new Error('not in this test'))
    const record = { id: 'in-1', app: 'max', originalPath: 'C:/work/A-irregular.maxpat', copyPath: 'C:/work/A-irregular.cw-analysis-20261114-101010.maxpat', originalSha256: 'ab'.repeat(32), copySha256: 'ab'.repeat(32), copiedAt: 1, originalUnchanged: true }
    w.creativeConnections = Object.freeze({
      askLocalAI: no, sendOsc: no, blenderRequest: no,
      sourceIntakePick: (x: unknown) => Promise.resolve(w.__cancel ? { status: 'cancelled' } : JSON.stringify(x) === '{"app":"max"}' ? { status: 'ok', record } : { status: 'rejected' }),
      sourceIntakeList: () => Promise.resolve({ status: 'ok', intakes: [record] }),
      sourceIntakeReadMaxpat: (x: { id: string; want?: string[] }) => { w.__reads.push(x); return Promise.resolve(x.id !== 'in-1' ? { status: 'unknown-id' } : { status: 'read', name: 'A-irregular.maxpat', text: A, sha256Bytes: 'ab'.repeat(32), record, bundle: (x.want ?? []).includes('voice.maxpat') ? { 'voice.maxpat': voice } : {} }) },
    })
  }, [A, voice] as const)
  await page.goto('/?start=example')
  const box = await openMaxFileTab(page)
  await expect(box.getByLabel('Max 파일 읽기')).toHaveCount(0) // 실행본에서는 이 창의 파일 고르기가 아니라 사본 길 하나
  await box.getByRole('button', { name: /Max 파일 고르기 → 옆에 분석 사본 만들고 읽기/ }).click()
  await expect(box.getByTestId('maxpat-where')).toContainText('사본 C:/work/A-irregular.cw-analysis-20261114-101010.maxpat'); await expect(box.getByTestId('maxpat-where')).toContainText('원본 C:/work/A-irregular.maxpat 그대로')
  await expect(box.getByTestId('maxpat-where')).toContainText('원본 지문 abababababab…(디스크)'); await expect(box.getByTestId('maxpat-where')).toContainText('같이 읽은 이웃 파일 voice.maxpat')
  const reads = await page.evaluate(() => (globalThis as unknown as { __reads: { id: string; want?: string[] }[] }).__reads)
  expect(reads).toHaveLength(2); expect(reads[0]).toEqual({ id: 'in-1' }); expect(reads[1]!.want).toContain('voice.maxpat') // 이름만 보냄(경로 아님)
  expect(reads[1]!.want!.every((n) => !/[\\/]/.test(n))).toBe(true)
  await box.locator('li[data-target="/obj-18"]').getByRole('button', { name: /작품에 넣기/ }).click()
  await expect(box.getByTestId('maxpat-note')).toContainText('출처 지문 abababababab…'); await expect(box.getByTestId('maxpat-note')).not.toContainText('읽은 글의 지문')
  // 취소하면 읽은 것은 그대로 두고 그렇다고만 말함
  await page.evaluate(() => { (globalThis as unknown as { __cancel: boolean }).__cancel = true })
  await box.getByRole('button', { name: '다른 Max 파일 읽기' }).click()
  await expect(box.getByTestId('maxpat-note')).toContainText('고르기를 취소했어요'); await expect(box.getByTestId('maxpat-candidates').locator('> li')).toHaveCount(4)
})
