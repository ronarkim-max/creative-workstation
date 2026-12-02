/**
 * RUE P1-io (c) Pd → 앱 안 시각 — 등급 e2e-fake: 진짜 Chromium · 진짜 Web Audio(가짜 출력 장치) · 앱 처리기 + **진짜 Pd wasm** · 진짜 하나로 보기 잇기 ·
 * 진짜 결과 화면(실제 입자 시뮬레이션) / 가짜 데스크톱(하나로 보기 탭이 뜨게 TD 구조 하나만 — TD로는 아무것도 안 보냄).
 * 확인하는 뜻: Pd 트랙 [s cw_out_force]의 값 → (하나로 보기에서 Pd [s]의 '값'을 입자 시뮬레이션 Force에 이음 = 그물 Pd 받기 노드) → 결과 바퀴 바깥 입력 장부
 *   → 입자 시뮬레이션이 그 값으로 움직임(data-sim · 화면). 전에는 장부에 Pd가 없어 늘 0(이 시험의 '0 → 1' 차이가 안 났음).
 * 값은 처리기 보고(약 85 ms마다)로 오고, 재생이 멈추면 지움(지어내지 않음).
 */
import { expect, test } from './fixtures.ts'
import type { Page } from '@playwright/test'

const PATCH = 'obj 10 10 r lvl;\nobj 10 40 s cw_out_force;\nconnect 0 0 1 0;\n'
const sim = async (page: Page) => Number((await page.getByTestId('clean-result-canvas').getAttribute('data-sim'))!.split(':')[1])

test('@realtime RUE P1-io: Pd [s cw_out_force] → 입자 시뮬레이션 Force → 결과 화면이 Pd 값을 따라 움직임', async ({ page }) => {
  test.setTimeout(150_000)
  await page.addInitScript(() => {
    const w = globalThis as unknown as { __cb: Record<string, (x: unknown) => void>; creativeConnections: unknown }
    w.__cb = {}
    const no = () => Promise.reject(new Error('not in this test'))
    const on = (k: string) => (cb: (x: unknown) => void) => { w.__cb[k] = cb; return () => undefined }
    w.creativeConnections = Object.freeze({ askLocalAI: no, sendOsc: no, blenderRequest: no, tdWatch: () => Promise.resolve({ status: 'sent', count: 1 }), onTdValues: on('tv'), tdSet: () => Promise.resolve({ status: 'sent' }),
      startTdPicture: () => Promise.resolve({ status: 'listening' }), stopTdPicture: () => Promise.resolve({}), onTdFrame: on('tf'), onTdStructure: on('ts'), onTdPictureState: on('tps') })
  })
  await page.goto('/?start=sim')
  await page.waitForFunction(() => typeof (globalThis as unknown as { __cb: Record<string, unknown> }).__cb.ts === 'function')
  await page.evaluate(() => (globalThis as unknown as { __cb: Record<string, (x: unknown) => void> }).__cb.ts!({ v: 1, root: '/cw_probe', ops: [{ path: '/cw_probe/motion', name: 'motion', type: 'constantCHOP', family: 'CHOP', x: 0, y: 0, inputs: [], refs: [], chans: ['motion'], pars: [{ name: 'const0value', label: 'Value', value: 0.5, mode: 'constant' }] }] }))

  await page.getByRole('button', { name: '음악', exact: true }).click()
  await page.getByLabel('새 트랙 종류').selectOption({ label: 'FM 베이스' }); await page.getByRole('button', { name: '트랙 추가' }).click()
  await page.getByRole('button', { name: 'FM 베이스 Pure Data' }).last().click()
  const panel = page.getByRole('region', { name: 'FM 베이스 Pd 구조' })
  await panel.getByLabel('FM 베이스 Pd 패치 글').fill(PATCH)
  await panel.getByRole('button', { name: '패치 고치기(실행 취소 한 칸)' }).click()
  await expect(panel).toContainText('상자 2개')

  // 하나로 보기: Pd [s cw_out_force]의 '값' → 입자 시뮬레이션 Force(우리 노드 받기)
  await page.getByRole('button', { name: '구조', exact: true }).click(); await page.getByTestId('structure-tab-one').click()
  await page.locator('[data-one-port$=":1/out/@send"]').last().click()
  await page.locator('[data-one-port="app:node-particles-sim/in/force"]').first().click()
  await expect(page.getByTestId('one-msg')).not.toBeEmpty()
  await expect(page.getByTestId('one-msg')).toContainText('cw_out_force')
  await expect(page.getByTestId('one-msg')).toContainText('Particles')

  await page.getByRole('button', { name: '음악', exact: true }).click()
  await page.getByRole('button', { name: '재생' }).first().click()
  const send = async (v: number) => { await panel.getByLabel('받는 이름').selectOption('lvl'); await panel.getByLabel('보낼 수').fill(String(v)); await panel.getByRole('button', { name: '보내기(연주 값)' }).click() }
  const canvas = page.getByTestId('clean-result-canvas')
  const ext = async () => (await canvas.getAttribute('data-ext')) ?? ''
  await send(0)
  await page.getByRole('button', { name: '결과', exact: true }).click()
  await expect(canvas).toHaveAttribute('data-sim', /node-particles-sim:/)
  // 결과 바퀴가 이번 바퀴에 받은 바깥 입력 — 하나로 보기 잇기가 만든 Pd 받기 노드(이 템플릿의 바깥 입력은 이것 하나 · 전에는 장부에 Pd가 없어 늘 0)
  await expect(canvas).toHaveAttribute('data-ext', /^node-og-in-[\w-]+:-?[\d.]+$/)
  const pdId = (await ext()).split(':')[0]!
  const got = async () => Number((await ext()).split(',').find((x) => x.startsWith(`${pdId}:`))!.split(':')[1])
  await expect.poll(got).toBe(0)
  /** 최근 10표본(100 ms 간격)의 중앙값 — 시뮬레이션 출력은 흔들려서 한 표본으로 판정하지 않음 */
  const med = async () => { const o: number[] = []; for (let i = 0; i < 10; i++) { o.push(await sim(page)); await page.waitForTimeout(100) } o.sort((x, y) => x - y); return (o[4]! + o[5]!) / 2 }
  const viaMusic = async (v: number) => { await page.getByRole('button', { name: '음악', exact: true }).click(); await send(v); await page.getByRole('button', { name: '결과', exact: true }).click() }
  await page.waitForTimeout(1500)
  const low = await med()
  await page.screenshot({ path: test.info().outputPath('pd-visual-0.png') })
  await viaMusic(5) // Pd → [s cw_out_force] 5 → Force 받기(받기 범위 0..1의 5배)
  await expect.poll(got, { timeout: 10_000 }).toBe(5) // 결과 바퀴가 받은 값 = Pd 값(처리기 보고 약 85 ms마다)
  let high = 0
  await expect.poll(async () => (high = await med()), { timeout: 20_000, intervals: [0], message: `Pd 5 → 결과 시뮬레이션 값이 올라야 함(0일 때 중앙값 ${low})` }).toBeGreaterThan(low + 0.02)
  await page.screenshot({ path: test.info().outputPath('pd-visual-5.png') })
  await viaMusic(0.25)
  await expect.poll(got, { timeout: 10_000 }).toBe(0.25)
  // 재생을 멈추면 Pd 값을 지움 → 결과 바퀴는 0으로(남은 값으로 움직이는 척하지 않음)
  await page.getByRole('button', { name: '음악', exact: true }).click(); await page.getByRole('button', { name: '정지' }).first().click(); await page.getByRole('button', { name: '결과', exact: true }).click()
  await expect.poll(got, { timeout: 10_000 }).toBe(0)
  console.log('PD_VISUAL', JSON.stringify({ low, high }))
})

test('@realtime RUE P1-io: Pd 입력·출력 상자 — 다른 트랙 소리를 [adc~]로 · 출력 채널 수 · 처리기가 받음 · 실행 취소 한 칸', async ({ page }) => {
  test.setTimeout(120_000)
  await page.goto('/?start=example')
  await page.getByRole('button', { name: '음악', exact: true }).click()
  for (let i = 0; i < 2; i++) { await page.getByLabel('새 트랙 종류').selectOption({ label: 'FM 베이스' }); await page.getByRole('button', { name: '트랙 추가' }).click() }
  await page.getByRole('button', { name: 'FM 베이스 Pure Data' }).last().click()
  const panel = page.getByRole('region', { name: /Pd 구조$/ })
  const box = panel.getByRole('group', { name: /Pd 소리 입력·출력/ })
  await expect(box).toContainText('정확히 64표본')
  await box.getByRole('button', { name: '입력 더하기' }).click()
  await box.getByRole('button', { name: '입력 더하기' }).click()
  await expect(box.getByLabel('adc~ 1 원천')).toBeVisible(); await expect(box.getByLabel('adc~ 2 원천')).toBeVisible()
  const opts = await box.getByLabel('adc~ 1 원천').locator('option').allTextContents()
  expect(opts.some((o) => o.endsWith(' L')) && opts.some((o) => o.endsWith(' R')) && opts.some((o) => o.startsWith('이 트랙'))).toBe(true)
  await box.getByLabel(/Pd 출력 채널 수/).fill('4')
  await expect(box).toContainText('3..4는 다른 Pd 트랙의 입력 원천으로만')
  // 다른 Pd 트랙의 [dac~ 3]도 원천으로 고를 수 있게 됨(자기 트랙 Pd 3·Pd 4)
  await expect(box.getByLabel('adc~ 2 원천').locator('option', { hasText: 'Pd 4' })).toHaveCount(1)
  await box.getByLabel('adc~ 2 원천').selectOption({ label: '이 트랙 Pd 3' })
  // 처리기가 받은 설정(Pd 건강 보고 — 입력 2 · 출력 4)
  await page.getByRole('button', { name: '재생' }).first().click()
  const io = () => page.evaluate(() => { const r = (globalThis as unknown as { __cwMusic: { transport: { report: { pdHealth?: Record<string, { nin?: number; nout?: number }> } | null } } }).__cwMusic.transport.report; return Object.values(r?.pdHealth ?? {}).map((h) => `${h.nin}/${h.nout}`) })
  await expect.poll(io, { timeout: 15_000 }).toContain('2/4')
  await page.screenshot({ path: test.info().outputPath('pd-io-box.png') })
  await page.getByRole('button', { name: '정지' }).first().click()
  const before = await box.getByLabel('adc~ 2 원천').inputValue()
  expect(before.endsWith('\u00002')).toBe(true) // 이 트랙 Pd 3 = 채널 순번 2
  await page.getByRole('button', { name: '음악 실행 취소' }).click() // 원천 고르기 한 칸만 되돌림
  await expect.poll(() => box.getByLabel('adc~ 2 원천').inputValue()).not.toBe(before)
  await expect(box.getByLabel(/Pd 출력 채널 수/)).toHaveValue('4') // 그 앞 칸(출력 4)은 그대로
})

test('RUE P1-io 검토 D2: Pd 트랙 효과 줄 표시 — 새로 Pd로 바꾼 트랙은 효과가 들림 · 끄면 "꺼짐 — 켜면 들림" · 켜기 · 실행 취소 한 칸', async ({ page }) => {
  await page.goto('/?start=example')
  await page.getByRole('button', { name: '음악', exact: true }).click()
  await page.getByLabel('새 트랙 종류').selectOption({ label: 'FM 베이스' }); await page.getByRole('button', { name: '트랙 추가' }).click()
  const chain = page.getByRole('region', { name: 'FM 베이스 체인' }).last()
  await chain.getByLabel('넣을 모듈').selectOption('filter'); await chain.getByRole('button', { name: '모듈 넣기' }).click()
  const note = page.getByRole('status', { name: 'FM 베이스 Pd 효과 줄' })
  await expect(note).toHaveCount(0) // Pd가 아니면 표시 없음
  await page.getByRole('button', { name: 'FM 베이스 Pure Data' }).last().click()
  await expect(note).toHaveAttribute('data-pd-fx', 'on') // 새로 Pd로 바꾼 트랙 = 효과 들림(표지 fx)
  await note.getByRole('button', { name: '효과 끄기(예전처럼)' }).click()
  await expect(note).toHaveAttribute('data-pd-fx', 'off'); await expect(note).toContainText('효과 꺼짐 — 켜면 들림')
  await page.screenshot({ path: test.info().outputPath('pd-fx-off.png') })
  await note.getByRole('button', { name: '효과 켜기' }).click()
  await expect(note).toHaveAttribute('data-pd-fx', 'on')
  await page.getByRole('button', { name: '음악 실행 취소' }).click() // 켜기 한 칸만 되돌림
  await expect(note).toHaveAttribute('data-pd-fx', 'off')
})
