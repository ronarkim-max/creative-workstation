/**
 * #118 남은 일(WebGPU 켠 브라우저 · SwiftShader 소프트웨어 — 실제 GPU 아님):
 *  1) 결과에서 입자 하나 누름 → 그때만 GPU에서 그 조각(id·위치·속도)을 읽음 · 결과 바퀴는 그동안 계속 감 · 패널에 "GPU에서 그 조각만 읽음" · 그리기 강조(읽기 없음).
 *  2) 뜯기 → 돌려 보기: GPU 상태를 'seed + 단계'로 CPU에서 되살리고 전달된 단계의 값을 냄 → 원래와 비교(같은 백엔드 아님이라고 말함).
 *  3) 켜기·끄기(노드 지우기 ↔ 실행 취소) · 작품 바꾸기(파일 열기)를 되풀이 → GPU 객체·잠깐 버퍼가 늘지 않음.
 * 확인 못 함: Windows 실제 GPU(요청표 83).
 */
import { expect } from '@playwright/test'
import { test } from './fixtures.ts'
import { savedProjectBytes } from './save.ts'
import { LABEL, api, build, canvas, clickEdgeParticle, pushNow, result, structure } from './push-stage.ts'

test.use({ launchOptions: { ...(process.env.CW_PW_CHROMIUM ? { executablePath: process.env.CW_PW_CHROMIUM } : {}), args: ['--enable-unsafe-webgpu'] } })
test('#118 남은 일(WebGPU): 고를 때만 그 조각 읽기 · 돌려 보기 비교 · 켜기·끄기·작품 바꾸기 되풀이에 GPU 자원이 안 늘어남 @realtime', async ({ page }) => {
  test.setTimeout(300_000)
  const errors: string[] = []; page.on('pageerror', (e) => errors.push(e.message))
  await page.goto('/')
  const probe = await page.evaluate(() => (globalThis as unknown as { __cwPushField: { probe(): Promise<{ ok: boolean; reason: string }> } }).__cwPushField.probe())
  test.skip(!probe.ok, `WebGPU 못 씀(${probe.reason}) — PC 몫(요청표 83)`)
  await build(page)
  const withPush = await savedProjectBytes(page)
  await result(page)
  await expect.poll(async () => (await pushNow(page))?.drawn, { timeout: 30_000 }).toMatch(/^gpu/)
  await expect.poll(async () => (await pushNow(page))!.tick, { timeout: 30_000 }).toBeGreaterThan(60)
  const p = (await pushNow(page))!
  // 1) 고르기 — 그 조각만 비동기로
  const panel = page.getByRole('complementary', { name: '고른 물체' })
  const rec0 = Number(await canvas(page).getAttribute('data-recorded'))
  await clickEdgeParticle(page, p.id, panel)
  const sec = panel.getByTestId('push-pick')
  await expect(sec).toContainText('GPU에서 그 조각만 읽음'); await expect(sec.locator('[data-push-live]')).toHaveAttribute('data-push-live', 'true')
  await expect(canvas(page)).toHaveAttribute('data-push-pick', new RegExp(`^${p.id}:\\d+:\\d+:webgpu:live$`))
  const log = await api<{ asked: number; answered: number | null; hit: boolean | null }[]>(page, 'pickLog')
  expect(log.some((x) => x.hit && x.answered !== null)).toBe(true)
  await expect.poll(async () => Number(await canvas(page).getAttribute('data-recorded')), { timeout: 15_000 }).toBeGreaterThan(rec0 + 0.5) // 바퀴가 안 멈춤
  const c0 = await api<{ picks: number }>(page, 'gpuCounters'); expect(c0.picks).toBeGreaterThan(0)
  await page.screenshot({ path: 'test-results/i118-pick-gpu.png' })
  // 2) 뜯기 → 돌려 보기
  await panel.getByRole('button', { name: /^뜯기/ }).click()
  await expect(page.getByRole('status').filter({ hasText: '뜯었어요' })).toBeVisible()
  await page.getByRole('button', { name: '라이브러리' }).click()
  await page.getByRole('complementary', { name: '라이브러리' }).locator('.library-item').first().click({ button: 'right' })
  await page.getByRole('menuitem', { name: /조각 펼쳐서 고치기/ }).click()
  const bench = page.getByTestId('fragment-bench')
  await bench.getByRole('button', { name: /^돌려 보기/ }).click()
  const fid = bench.getByTestId('bench-fidelity'); await expect(fid).toBeVisible()
  const worst = Object.fromEntries(await fid.locator('li[data-worst]').evaluateAll((els) => els.map((e) => { const d = (e as unknown as { dataset: Record<string, string> }).dataset; return [d.key, d.worst] })))
  // SwiftShader는 CPU 기준과 비트까지 같았음(I118 3절) → 전달된 단계까지 맞추면 같아야 함. 실제 GPU에서는 BOUNDED/DIVERGED일 수 있음(그렇게 말하면 됨)
  expect(worst[`${p.id}:tick`], JSON.stringify(worst)).toBe('EXACT'); expect(worst[p.id], JSON.stringify(worst)).toBe('EXACT')
  await expect(fid).toContainText(/같은 백엔드 재생 아님/)
  await fid.scrollIntoViewIfNeeded(); await page.screenshot({ path: 'test-results/i118-pick-gpu-bench.png' })
  await page.keyboard.press('Escape'); await page.keyboard.press('Escape')
  // 3) 되풀이: 끄기(노드 지움) ↔ 켜기(실행 취소) · 작품 바꾸기(밀어내기 없는 작품 ↔ 있는 작품)
  const ready = async () => { await result(page); await expect.poll(async () => (await pushNow(page))?.backend, { timeout: 30_000 }).toBe('webgpu') }
  const open = async (buf: Buffer) => {
    await page.getByLabel('작품 파일 열기').setInputFiles({ name: 'w.json', mimeType: 'application/json', buffer: buf })
    const dlg = page.getByRole('alertdialog', { name: '저장하지 않은 변경' }); if (await dlg.isVisible({ timeout: 1500 }).catch(() => false)) await dlg.getByRole('button', { name: '저장하지 않고 계속' }).click()
  }
  const gpu = () => api<{ created: number; destroyed: number; tmpMade: number; tmpFreed: number }>(page, 'gpuCounters')
  const runs = async () => (await api<{ runs: unknown[] }[]>(page, 'hosts')).reduce((n, h) => n + h.runs.length, 0)
  const seen: { live: number; tmp: number; runs: number }[] = []
  let plain: Buffer | null = null // 밀어내기 장이 없는 작품(바꿔 열기용 — 첫 끄기 뒤 저장)
  for (let k = 0; k < 3; k++) {
    await structure(page)
    await page.getByRole('complementary', { name: '작품 구성' }).getByRole('button', { name: LABEL, exact: true }).click()
    await page.getByRole('button', { name: '선택 노드 삭제', exact: true }).click()
    await result(page); await expect(page.getByTestId('stage-push-note')).toBeHidden()
    await structure(page); plain ??= await savedProjectBytes(page)
    await page.getByRole('button', { name: '실행 취소', exact: true }).click()
    await ready()
    await open(plain!); await result(page); await expect(page.getByTestId('stage-push-note')).toBeHidden()
    await expect.poll(async () => { const c = await gpu(); return c.created - c.destroyed }, { timeout: 15_000 }).toBe(0) // 작품을 바꾸면 GPU 상태 0
    await open(withPush); await ready()
    const c = await gpu(); seen.push({ live: c.created - c.destroyed, tmp: c.tmpMade - c.tmpFreed, runs: await runs() })
  }
  for (const s of seen) { expect(s.live, JSON.stringify(seen)).toBeLessThanOrEqual(1); expect(s.runs).toBeLessThanOrEqual(1); expect(s.tmp).toBeLessThanOrEqual(4) } // 읽는 중인 잠깐 버퍼 몇 개만
  expect(errors).toEqual([])
})
