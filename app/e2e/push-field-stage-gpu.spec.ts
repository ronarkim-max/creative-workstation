/**
 * #118 3단계(WebGPU 켠 브라우저) — 입자 밀어내기 장을 제품 길에: 노드 추가 → 결과의 그림 입력에 연결 → Inspector에서 값 고침 → 결과 화면 그림·요약 값이 바뀜 →
 * 실행 취소·다시 실행 → 저장·다시 열기 그대로. 등급: e2e(진짜 Chromium · 진짜 앱 화면·명령·Undo).
 *  - 기본 실행(깃발 없음): 이 VM은 WebGPU 어댑터 null → CPU 대체 길 · 이유·상한을 결과 화면 안내 줄에.
 *  - --enable-unsafe-webgpu: SwiftShader 소프트웨어 WebGPU(실제 GPU 아님) → GPU 계산·그리기 · 늦은 요약 답에 바퀴가 안 기다림 · 지난 세대 값 안 섞임 ·
 *    장치 손실 → CPU로 처음부터(글) · 노드를 지우면 GPU 자원 해제.
 * 확인 못 함: Windows 묶음 앱·실제 GPU 1만 개 p50/p95(요청표 83).
 */
import { expect } from '@playwright/test'
import { test } from './fixtures.ts'
import { LABEL, build, canvas, pushNow, result, setParam, structure, warmPixels } from './push-stage.ts'

// 이 파일은 WebGPU를 켠 브라우저(소프트웨어 어댑터 허용)로 돈다 — 기본 실행의 CPU 대체 길은 push-field-stage.spec.ts
test.use({ launchOptions: { ...(process.env.CW_PW_CHROMIUM ? { executablePath: process.env.CW_PW_CHROMIUM } : {}), args: ['--enable-unsafe-webgpu'] } })
test('#118 3단계(WebGPU): 결과 화면이 GPU로 계산·그림(실제 GPU 아님 표시) · 늦은 요약에 바퀴가 안 기다림 · 지난 세대 값 안 섞임 · 장치 손실 → CPU 처음부터 · 지우면 자원 해제 @realtime', async ({ page }) => {
  test.setTimeout(180_000)
  const errors: string[] = []; page.on('pageerror', (e) => errors.push(e.message))
  await page.goto('/')
  const probe = await page.evaluate(() => (globalThis as unknown as { __cwPushField: { probe(): Promise<{ ok: boolean; reason: string }> } }).__cwPushField.probe())
  test.skip(!probe.ok, `WebGPU 못 씀(${probe.reason}) — PC 몫(요청표 83)`)
  const api = <T,>(f: string, ...a: unknown[]) => page.evaluate(([f, a]) => (globalThis as unknown as { __cwPushField: Record<string, (...x: unknown[]) => unknown> }).__cwPushField[f as string]!(...(a as unknown[])), [f, a] as const) as Promise<T>
  await build(page)
  await result(page)
  await expect.poll(async () => (await pushNow(page))?.drawn, { timeout: 30_000 }).toMatch(/^gpu/) // gpu = 캔버스 표시 · gpu-read = 이 VM처럼 표시가 안 되는 기계의 그려서 읽어 얹기
  await expect.poll(async () => (await pushNow(page))!.tick, { timeout: 30_000 }).toBeGreaterThan(30) // GPU 요약 답이 옴
  const note = page.getByTestId('stage-push-note')
  await expect(note).toContainText(/10,000개 · WebGPU 계산\(소프트웨어 .+ — 실제 GPU 아님\)/)
  if ((await pushNow(page))!.drawn === 'gpu-read') await expect(note).toContainText('그려서 읽어 얹기') // 대체 그리기는 숨기지 않음
  expect(await warmPixels(page)).toBeGreaterThan(300) // compute가 쓴 버퍼를 그리기가 읽어 결과 그림에 얹음
  await page.screenshot({ path: 'test-results/i118-stage-gpu.png' })
  let p = (await pushNow(page))!
  expect(p.backend).toBe('webgpu'); expect(p.ran).toBe(10000); expect(p.value).toBeGreaterThan(0)
  // 요약 답을 0.4초씩 늦춤: 결과 바퀴(기록 길이)는 계속 감 · 값은 늦게 오지만 옴
  await api('delayRead', 400)
  const rec0 = Number(await canvas(page).getAttribute('data-recorded'))
  await expect.poll(async () => Number(await canvas(page).getAttribute('data-recorded')), { timeout: 15_000 }).toBeGreaterThan(rec0 + 1.5)
  // 늦은 답이 날아다니는 중에 세대를 바꿈(Seed) → 옛 세대 답은 버림 · 새 세대 값의 단계 번호는 처음부터
  p = (await pushNow(page))!; const oldGen = p.gen, oldTick = p.tick
  await structure(page); await setParam(page, 'Seed', 77); await result(page)
  await expect.poll(async () => { const q = (await pushNow(page))!; return q.gen > oldGen && q.tick >= 0 }, { timeout: 30_000 }).toBe(true)
  p = (await pushNow(page))!
  expect(p.tick, `새 세대 값(tick ${p.tick})이 옛 세대(tick ${oldTick})보다 작아야 — 옛 답이 섞이지 않음`).toBeLessThan(oldTick)
  const hosts = await api<{ counters: { stale: number }; runs: { id: string }[] }[]>('hosts')
  expect(hosts.reduce((s, h) => s + h.counters.stale, 0)).toBeGreaterThan(0)
  await api('delayRead', 0)
  // 장치 손실 → CPU로 처음부터 · 이유 글
  expect(await api<boolean>('loseDevice', p.id)).toBe(true)
  await expect.poll(async () => (await pushNow(page))?.backend, { timeout: 15_000 }).toBe('cpu')
  await expect(note).toContainText(/GPU 장치 손실.*CPU로 처음부터 다시/)
  await expect.poll(async () => (await pushNow(page))?.drawn, { timeout: 10_000 }).toBe('cpu')
  // 노드 지움 → 만든 GPU 자원 = 지운 자원
  await structure(page)
  await page.getByRole('complementary', { name: '작품 구성' }).getByRole('button', { name: LABEL, exact: true }).click()
  await page.getByRole('button', { name: '선택 노드 삭제', exact: true }).click()
  await result(page)
  await expect.poll(async () => { const c = await api<{ created: number; destroyed: number }>('gpuCounters'); return c.created > 0 && c.created === c.destroyed }, { timeout: 15_000 }).toBe(true)
  await expect(note).toBeHidden()
  expect(errors).toEqual([])
})
