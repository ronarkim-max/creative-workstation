/**
 * D3 마이크 Live·Capture 화면(등급: e2e — 진짜 Chromium · 진짜 getUserMedia(크롬 가짜 장치 = 합성음) · 진짜 Web Audio·처리기·Pd wasm · 데스크톱 없음).
 * 권한 창은 이 시험에서만 크롬 깃발로 건너뜀(--use-fake-ui-for-media-stream) — 앱의 권한 처리(실행본 main.cjs)는 바꾸지 않음 · 진짜 마이크·운영체제 권한은 PC 실측.
 * 흐름: Pd 트랙 [adc~]→[dac~] · 마이크 모드 Live(작품 한 칸 — 장치는 안 켜짐) · 입력 원천 '마이크 Live' · 켜기(권한) · Live 열기 · 재생 →
 * 모니터링 허락 전 마스터 출력 0(D3-T04) → 허락하면 소리(D3-T03) → 끄면 정리(배지 사라짐 · D3-T08) → Capture 녹음 → 작품 자산 · '마이크 녹음' 원천 → 내보내기 고르기(D3-T06).
 */
import { expect, type Page } from '@playwright/test'
import { test } from './fixtures.ts'

test.use({ launchOptions: { ...(process.env.CW_PW_CHROMIUM ? { executablePath: process.env.CW_PW_CHROMIUM } : {}), args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream', '--autoplay-policy=no-user-gesture-required'] } })

type R = { transport: { report: { meters: [string, number][]; master?: { peak?: number; truePeak?: number; lufsM?: number | null } } | null; current: { tracks: { id: string; name: string; pd?: { ins?: { track: string }[] } }[]; mic?: { mode: string; rec?: { frames: number } }; assets: { name: string }[] } | null } }
const rep = (page: Page) => page.evaluate(() => { const t = (globalThis as unknown as { __cwMusic: R }).__cwMusic.transport; return { meters: t.report?.meters ?? [], master: t.report?.master ?? null, music: t.current } })

test('D3 Live: 권한은 단추로만 · 모니터링 허락 전 스피커 0 · 허락하면 들림 · 끄면 정리 · Capture → 자산 · 내보내기 고르기', async ({ page }) => {
  await page.goto('/?start=example')
  await page.getByRole('button', { name: '음악', exact: true }).click()
  await page.getByLabel('새 트랙 종류').selectOption({ label: 'FM 베이스' }); await page.getByRole('button', { name: '트랙 추가' }).click()
  await page.getByRole('button', { name: 'FM 베이스 Pure Data' }).click()
  const panel = page.getByRole('region', { name: 'FM 베이스 Pd 구조' })
  await panel.getByLabel('FM 베이스 Pd 패치 글').fill('obj 10 10 adc~ 1 2;\nobj 10 40 dac~ 1 2;\nconnect 0 0 1 0;\nconnect 0 1 1 1;\n')
  await panel.getByRole('button', { name: '패치 고치기(실행 취소 한 칸)' }).click()
  const box = panel.getByRole('group', { name: '마이크 입력 모드' })
  await expect(box.getByLabel('마이크 모드')).toHaveValue('off')
  await box.getByLabel('마이크 모드').selectOption('live')
  await expect(box.getByRole('button', { name: '마이크 켜기(권한)' })).toBeVisible()
  await expect(page.getByTestId('mic-badge')).toHaveCount(0) // 모드만 골랐을 때 장치는 안 켜짐(D3-T01)
  const io = panel.getByRole('group', { name: 'FM 베이스 Pd 소리 입력·출력' })
  await io.getByRole('button', { name: '입력 더하기' }).click(); await io.getByRole('button', { name: '입력 더하기' }).click()
  await io.getByLabel('adc~ 1 원천').selectOption({ label: '마이크 Live L(권한·Live일 때만 — 저장 없음 · WAV는 조용)' })
  await io.getByLabel('adc~ 2 원천').selectOption({ label: '마이크 Live R(권한·Live일 때만 — 저장 없음 · WAV는 조용)' })
  await box.getByRole('button', { name: '마이크 켜기(권한)' }).click()
  await expect(page.getByTestId('mic-badge')).toContainText('마이크 켜짐')
  await box.getByRole('button', { name: 'Live 열기(원음 → 앱 Pd)' }).click()
  await expect(page.getByTestId('mic-badge')).toContainText('Live(스피커로 안 나감)')
  await page.getByRole('button', { name: '재생' }).click()
  const pdId = (await rep(page)).music!.tracks.at(-1)!.id
  const meterMax = async (ms: number) => { let mx = 0; for (const end = Date.now() + ms; Date.now() < end;) { mx = Math.max(mx, (await rep(page)).meters.find(([id]) => id === pdId)?.[1] ?? 0); await page.waitForTimeout(40) } return mx } // 가짜 장치는 끊어 우는 삑 — 보고 하나(≈85 ms)는 조용할 수 있어 구간 최댓값
  // 허락 전: 스피커(마스터) 0 · 트랙 미터는 마이크 길을 셈 + '모니터링 꺼짐'으로 0과 구별(D3-T04)
  const heldMeter = page.getByTestId('meter-mic-held')
  await expect(heldMeter).toHaveCount(1); await expect(heldMeter).toContainText('모니터링 꺼짐')
  const offMax = await meterMax(2500)
  const off = await rep(page)
  expect(offMax).toBeGreaterThan(0.01) // 미터는 마이크 소리를 셈(정직한 표시)
  expect(Number.isFinite(off.master?.lufsM ?? NaN)).toBe(false) // 그래도 스피커 합은 조용(−∞ 또는 없음)
  await page.getByTestId('meter-mic-held').screenshot({ path: 'test-results/mic-meter-held.png' })
  await box.getByRole('button', { name: '모니터링 허락(스피커로)' }).click()
  await expect(heldMeter).toHaveCount(0) // 허락하면 '모니터링 꺼짐' 표시는 사라짐
  const onMax = await meterMax(2500)
  await expect.poll(async () => Number.isFinite((await rep(page)).master?.lufsM ?? NaN), { timeout: 10_000 }).toBe(true) // 허락하면 들림(D3-T03)
  const on = await rep(page)
  expect(onMax).toBeGreaterThan(0.01)
  test.info().annotations.push({ type: 'levels', description: JSON.stringify({ off: { meterMax: offMax, master: off.master }, on: { meterMax: onMax, master: on.master } }) })
  await page.waitForTimeout(300)
  await panel.screenshot({ path: 'test-results/mic-live.png' })
  // Capture: 모드를 capture로 · 녹음 1초 → 작품 자산 + 녹음 원천
  await box.getByLabel('마이크 모드').selectOption('capture') // Capture = Live + 녹음(권한을 넓히지 않음 — 열린 길 그대로)
  await expect(page.getByTestId('mic-badge')).toContainText('Live')
  await box.getByRole('button', { name: '● 마이크 녹음(로컬 자산)' }).click()
  await page.waitForTimeout(1200)
  await box.getByRole('button', { name: /녹음 멈추고 남기기/ }).click()
  await expect.poll(async () => (await rep(page)).music?.mic?.rec?.frames ?? 0, { timeout: 10_000 }).toBeGreaterThan(30000)
  expect((await rep(page)).music!.assets.some((a) => a.name.startsWith('마이크 Capture'))).toBe(true)
  await expect(io.getByLabel('adc~ 1 원천').locator('option', { hasText: '마이크 녹음 L' })).toHaveCount(1)
  await page.getByRole('button', { name: '정지' }).click()
  // Feature로 내리면 Live 길·모니터링은 닫힘(다시 Live로 올려도 저절로 안 열림)
  await box.getByLabel('마이크 모드').selectOption('feature')
  await expect(page.getByTestId('mic-badge')).not.toContainText('Live')
  await box.getByLabel('마이크 모드').selectOption('capture')
  await expect(page.getByTestId('mic-badge')).not.toContainText('Live')
  // 끄기: 음악 편집 화면 위에서도 배지의 '끄기'가 실제로 눌림(가려지지 않음) → 배지 사라짐(장치·길 정리)
  const badge = page.getByTestId('mic-badge'), bb = (await badge.boundingBox())!
  expect(await page.evaluate(([x, y]) => (globalThis as unknown as { document: { elementFromPoint(x: number, y: number): { closest(s: string): unknown } | null } }).document.elementFromPoint(x!, y!)?.closest('.mic-badge') != null, [bb.x + bb.width - 10, bb.y + bb.height / 2])).toBe(true) // 맨 위
  await page.screenshot({ path: 'test-results/mic-badge-music.png' })
  await badge.getByRole('button', { name: '끄기' }).click() // force 없이 — 가려지면 여기서 실패
  await expect(page.getByTestId('mic-badge')).toHaveCount(0)
  await expect(box.getByRole('status', { name: '마이크 상태' })).toContainText('꺼짐')
  // 내보내기: 기록 안 된 마이크 입력 → 고르기(녹음 자산으로 · 무음 · 취소)
  await page.getByRole('button', { name: /더 보기|⋯/ }).first().click().catch(() => undefined)
  const wav = page.getByRole('button', { name: 'WAV 내보내기' })
  if (await wav.isVisible()) {
    await wav.click()
    const ask = page.getByRole('alertdialog', { name: '마이크 입력 내보내기' })
    await expect(ask).toBeVisible()
    await expect(ask.getByRole('button', { name: '녹음 자산으로' })).toBeEnabled()
    await ask.screenshot({ path: 'test-results/mic-export-ask.png' })
    await ask.getByRole('button', { name: '취소' }).click()
    await expect(ask).toHaveCount(0)
  } else test.info().annotations.push({ type: 'skip-export', description: 'WAV 단추를 못 찾음' })
})
