/**
 * FX-02(FINAL-COMPLETION · SURVEY_A_F D-2 · F-10): 버전(실험 갈래) 자동 저장 — CRASH-REC-01·AUTOSAVE-DISK-01이 일반 자동 저장에 한 것과 같게.
 *  1) 버전 안에서 값이 계속 바뀌어도(0.8초보다 짧은 간격) 2초 안에 한 번은 쓴다 — 전에는 바뀔 때마다 기다림을 새로 시작해 바뀜이 멈출 때까지 안 썼음.
 *  2) 데스크톱이면 앱 데이터 폴더 파일(칸 'versions')에도 쓴다 → 이 컴퓨터 저장소 기록이 없어져도(용량 한도 등) "이어서 하기"로 버전이 되살아남.
 * 등급: e2e(진짜 화면 · 진짜 저장소) · 2)는 가짜 데스크톱 다리(autosaveDisk를 메모리로 — 진짜 파일 쓰기는 desktop/autosave-disk.test.cjs).
 */
import { expect, type Page } from '@playwright/test'
import { test } from './fixtures.ts'

const VKEY = 'cw.autosave.versions.v1'

async function intoVersion(page: Page) {
  page.on('dialog', (d) => { void d.accept() })
  await page.goto('/?start=example'); await page.getByRole('button', { name: '구조', exact: true }).click(); await page.getByRole('button', { name: 'Mapper', exact: true }).click()
  const amount = page.getByRole('spinbutton', { name: 'Amount 값' })
  await amount.fill('0.15'); await amount.press('Enter')
  await page.getByRole('button', { name: '원본 보호 실험 만들기' }).click()
  return amount
}

test('FX-02 버전 안에서 값이 계속 바뀌어도 2초 안에 자동 저장한다(바뀜이 멈출 때까지 기다리지 않음)', async ({ page }) => {
  await intoVersion(page)
  /** 버전 기록 안 Mapper Amount 값(없으면 null) */
  const savedAmount = () => page.evaluate((k) => {
    const r = JSON.parse(localStorage.getItem(k) ?? 'null') as { versions?: { current: string }[] } | null
    const cur = r?.versions?.[0]?.current; if (!cur) return null
    const m = /"id": ?"amount",[\s\S]*?"base": ?([0-9.]+)/.exec(cur); return m ? Number(m[1]) : null
  }, VKEY)
  const slider = page.getByRole('slider', { name: 'Amount 슬라이더', exact: true })
  await slider.focus()
  const start = Date.now()
  let seenWhileChanging = false
  // 화살표 한 번 = 작품 값 한 번 바뀜. 0.1초마다 계속 바꿈(자동 저장 기다림 0.8초보다 짧게) — 잇기·AI 짓기처럼
  while (Date.now() - start < 4500) {
    await page.keyboard.press('ArrowUp')
    await page.waitForTimeout(100)
    const v = await savedAmount()
    if (Date.now() - start > 2500 && v !== null && v > 0.15 + 1e-9) { seenWhileChanging = true; break }
  }
  expect(seenWhileChanging, '계속 바뀌는 동안에도 버전 기록의 Amount가 바뀐 값으로 들어감').toBe(true)
})

test('FX-02 데스크톱: 버전도 앱 데이터 폴더 파일에 쓰고, 이 컴퓨터 저장소 기록이 없어져도 "이어서 하기"로 되살아남', async ({ page }) => {
  await page.addInitScript(() => {
    const files = JSON.parse(sessionStorage.getItem('disk') ?? '{}') as Record<string, { at: number; text: string }>
    const no = () => Promise.reject(new Error('not in this test'))
    ;(globalThis as unknown as { creativeConnections: unknown }).creativeConnections = Object.freeze({
      askLocalAI: no, sendOsc: no, blenderRequest: no,
      autosaveDisk: (a: { action: string; slot: string; at?: number; text?: string }) => {
        if (a.action === 'write') { files[a.slot] = { at: a.at!, text: a.text! }; sessionStorage.setItem('disk', JSON.stringify(files)); return Promise.resolve({ status: 'written', file: `${a.slot}.json` }) }
        const f = files[a.slot]; return Promise.resolve(f ? { status: 'ok', text: f.text, file: `${a.slot}.json`, broken: 0 } : { status: 'none', broken: 0 })
      },
    })
  })
  const amount = await intoVersion(page)
  await amount.fill('0.9'); await amount.press('Enter') // 버전 안
  const disk = () => page.evaluate(() => JSON.parse(sessionStorage.getItem('disk') ?? '{}') as Record<string, { text: string }>)
  await expect.poll(async () => /base\\?": ?0\.9[,}\\n]/.test((await disk()).versions?.text ?? ''), { timeout: 5000, message: '버전이 디스크 칸 versions에' }).toBe(true)
  // 이 컴퓨터 저장소의 버전 기록이 사라진 것처럼(용량 한도로 못 쓴 경우와 같음)
  await page.evaluate((k) => localStorage.removeItem(k), VKEY)
  await page.reload()
  await page.getByRole('alertdialog', { name: '저장하지 않은 작업 복구' }).getByRole('button', { name: '이어서 하기' }).click()
  await expect(page.getByRole('status').filter({ hasText: '버전 1개도 되살렸어요' })).toBeVisible()
  await page.getByRole('button', { name: '구조', exact: true }).click()
  await page.getByRole('button', { name: 'B 실험', exact: true }).click()
  await page.getByRole('button', { name: 'Mapper', exact: true }).click()
  await expect(amount).toHaveValue('0.9')
})
