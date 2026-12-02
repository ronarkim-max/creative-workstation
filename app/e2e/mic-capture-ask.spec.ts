/**
 * D3 1차 검토 고침 — 화면 흐름(등급: e2e · 진짜 Chromium · 가짜 장치 · 진짜 처리기·Pd wasm · 브라우저 저장소(IndexedDB) 길).
 *  Q2: Capture 녹음 중 마이크를 끄면 자산을 만들지 않고 묻는다 — 버리기 = 자산·저장소 없음 / 남기기 = 자산.
 *  M3: 녹음 지우기(확인 창) → 작품·브라우저 저장소에서 빠짐 → 실행 취소로 참조가 돌아와도 '지운 녹음'(되살리지 않음).
 *  M2: Live를 연 뒤 실행 취소로 작품 모드가 Feature가 되면 Live 길이 바로 닫힘(배지·상태가 정직).
 */
import { expect, type Page } from '@playwright/test'
import { test } from './fixtures.ts'

test.use({ launchOptions: { ...(process.env.CW_PW_CHROMIUM ? { executablePath: process.env.CW_PW_CHROMIUM } : {}), args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream', '--autoplay-policy=no-user-gesture-required'] } })

type M = { mic?: { mode: string; rec?: { asset: string; frames: number } }; assets: { id: string; name: string; file?: { sha256: string } }[] }
const music = (page: Page) => page.evaluate(() => (globalThis as unknown as { __cwMusic: { transport: { current: M | null } } }).__cwMusic.transport.current)
const caps = async (page: Page) => ((await music(page))?.assets ?? []).filter((a) => a.name.startsWith('마이크 Capture'))
const idbKeys = (page: Page) => page.evaluate(`new Promise((ok) => { const r = indexedDB.open('cw-samples', 1); r.onupgradeneeded = () => r.result.createObjectStore('wav'); r.onsuccess = () => { const q = r.result.transaction('wav', 'readonly').objectStore('wav').getAllKeys(); q.onsuccess = () => { ok(q.result); r.result.close() } } })`) as Promise<string[]>

test('D3 고침: 녹음 중 끄기 = 남기기/버리기 · 녹음 지우기(되살리지 않음) · 실행 취소로 모드가 내려가면 Live 닫힘', async ({ page }) => {
  test.setTimeout(180_000)
  await page.goto('/?start=example')
  await page.getByRole('button', { name: '음악', exact: true }).click()
  await page.getByLabel('새 트랙 종류').selectOption({ label: 'FM 베이스' }); await page.getByRole('button', { name: '트랙 추가' }).click()
  await page.getByRole('button', { name: 'FM 베이스 Pure Data' }).click()
  const panel = page.getByRole('region', { name: 'FM 베이스 Pd 구조' }), box = panel.getByRole('group', { name: '마이크 입력 모드' }), badge = page.getByTestId('mic-badge')
  await box.getByLabel('마이크 모드').selectOption('capture')
  const on = async () => { await box.getByRole('button', { name: '마이크 켜기(권한)' }).click(); await expect(badge).toContainText('마이크 켜짐'); await box.getByRole('button', { name: 'Live 열기(원음 → 앱 Pd)' }).click(); await expect(badge).toContainText('Live') }
  await on()
  await page.getByRole('button', { name: '재생' }).click()
  // 1) 사람이 '녹음 멈추고 남기기' → 자산 하나
  await box.getByRole('button', { name: '● 마이크 녹음(로컬 자산)' }).click(); await page.waitForTimeout(900)
  await box.getByRole('button', { name: /녹음 멈추고 남기기/ }).click()
  await expect.poll(async () => (await caps(page)).length, { timeout: 10_000 }).toBe(1)
  const keys1 = await idbKeys(page)
  // 2) Q2: 녹음 중 배지 '끄기' → 묻기 · 버리기 → 자산·저장소 그대로(새 파일 없음)
  await box.getByRole('button', { name: '● 마이크 녹음(로컬 자산)' }).click(); await page.waitForTimeout(900)
  await badge.getByRole('button', { name: '끄기' }).click()
  const ask = badge.getByRole('group', { name: '멈춘 마이크 녹음' })
  await expect(ask).toBeVisible(); await expect(badge).not.toContainText('마이크 켜짐') // 장치는 이미 놓음 — 묻는 것만 남음
  await badge.screenshot({ path: 'test-results/mic-capture-ask.png' })
  await ask.getByRole('button', { name: '버리기' }).click()
  await expect(badge).toHaveCount(0)
  await page.waitForTimeout(800)
  expect((await caps(page)).length).toBe(1); expect((await idbKeys(page)).sort()).toEqual(keys1.sort())
  // 3) Q2: 다시 켜 녹음 중 끄기 → 남기기 → 자산 둘
  await on()
  await box.getByRole('button', { name: '● 마이크 녹음(로컬 자산)' }).click(); await page.waitForTimeout(900)
  await badge.getByRole('button', { name: '끄기' }).click()
  await badge.getByRole('group', { name: '멈춘 마이크 녹음' }).getByRole('button', { name: '남기기' }).click()
  await expect.poll(async () => (await caps(page)).length, { timeout: 10_000 }).toBe(2)
  await expect.poll(async () => (await idbKeys(page)).length, { timeout: 5_000 }).toBe(keys1.length + 1)
  await page.getByRole('button', { name: '정지' }).click()
  // 4) M3: 녹음 지우기 → 확인 창 → 지우기 → mic.rec·자산·브라우저 저장소에서 빠짐
  const m0 = (await music(page))!, recId = m0.mic!.rec!.asset, sha = m0.assets.find((a) => a.id === recId)!.file!.sha256
  await box.getByRole('button', { name: '녹음 지우기' }).click()
  const confirm = box.getByRole('alertdialog', { name: '마이크 녹음 지우기' })
  await expect(confirm).toContainText('되살아나지 않아요'); await confirm.screenshot({ path: 'test-results/mic-drop-ask.png' })
  await confirm.getByRole('button', { name: '지우기' }).click()
  await expect.poll(async () => (await music(page))?.mic?.rec ?? null, { timeout: 5_000 }).toBeNull()
  expect((await music(page))!.assets.some((a) => a.id === recId)).toBe(false)
  await expect.poll(async () => (await idbKeys(page)).includes(sha), { timeout: 5_000 }).toBe(false)
  // 실행 취소 → 참조는 돌아와도 소리는 없음 · '지운 녹음'
  await page.getByRole('button', { name: '음악 실행 취소' }).click()
  await expect.poll(async () => (await music(page))?.mic?.rec?.asset ?? null).toBe(recId)
  await expect(box.getByRole('status', { name: '마이크 상태' })).toContainText('지운 녹음')
  expect((await idbKeys(page)).includes(sha)).toBe(false)
  // 5) M2: 모드 feature에서 capture로 올려 Live 연 뒤 → 실행 취소(모드가 feature로) → Live 길이 바로 닫힘
  await box.getByLabel('마이크 모드').selectOption('feature')
  await box.getByLabel('마이크 모드').selectOption('capture')
  await on()
  await page.getByRole('button', { name: '음악 실행 취소' }).click()
  await expect.poll(async () => (await music(page))?.mic?.mode).toBe('feature')
  await expect(badge).not.toContainText('Live'); await expect(badge).toContainText('마이크 켜짐') // 장치는 켜진 채 — 정직한 표시
  await expect(box.getByRole('button', { name: /Live 열기|Live 닫기/ })).toHaveCount(0)
  await badge.getByRole('button', { name: '끄기' }).click(); await expect(badge).toHaveCount(0)
  // 6) 새로 고쳐 다시 열어도(자동 저장 → 다시 열기 · 지운 소리를 가리키는 판) 저장소에 되살아나지 않음
  await page.reload(); await page.waitForTimeout(2500)
  expect((await idbKeys(page)).includes(sha)).toBe(false)
  expect(await page.evaluate(`JSON.parse(localStorage.getItem('cw.samples.dropped.v1') || '[]')`)).toContain(sha)
})
