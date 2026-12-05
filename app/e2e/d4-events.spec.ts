/**
 * D4(FC-12) typed event — 등급 e2e-fake: 진짜 Chromium · 진짜 Web Audio(가짜 출력 장치) · 앱 처리기 + **진짜 Pd wasm** · 진짜 하나로 보기 잇기 · 진짜 결과 바퀴 /
 * 가짜 데스크톱(하나로 보기 탭이 뜨게 TD 구조 하나만).
 * D4-T04: Pd [r go] → [t b] → [s cw_out_ev]에 수 10번 → bang 10개 → 그물 Pd 받기 노드(사건 연산 'counter' — Inspector 칸에서 글로) → 결과 바퀴가 받은 값 정확히 10 ·
 *   실행 취소 한 칸이면 사건 연산이 빠지고 예전 동작(마지막 수 값)으로.
 */
import { expect, test } from './fixtures.ts'

const PATCH = 'obj 10 10 r go;\nobj 10 40 t b;\nobj 10 70 s cw_out_ev;\nconnect 0 0 1 0;\nconnect 1 0 2 0;\n'

test('@realtime D4-T04: bang 10개 → Counter 정확히 +10(결과 바퀴 값) · 사건 연산은 Inspector 한 줄 · 실행 취소 한 칸', async ({ page }) => {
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
  await expect(panel).toContainText('상자 3개')
  // 하나로 보기: [s cw_out_ev]의 값 → 입자 시뮬레이션 Force(그물 Pd 받기 노드)
  await page.getByRole('button', { name: '구조', exact: true }).click(); await page.getByTestId('structure-tab-one').click()
  await page.locator('[data-one-port$=":2/out/@send"]').last().click()
  await page.locator('[data-one-port="app:node-particles-sim/in/force"]').first().click()
  await expect(page.getByTestId('one-msg')).toContainText('cw_out_ev')
  // 우리 구조에서 그 받기 노드를 골라 Inspector의 사건 연산 칸에 'counter'
  await page.getByRole('navigation', { name: '구조 고르기' }).getByRole('button', { name: '우리 구조' }).click()
  await page.getByTestId('structure-canvas').locator('.react-flow__node', { hasText: 'cw_out_ev' }).first().click()
  const box = page.getByRole('group', { name: '사건 연산' })
  await box.getByLabel('사건 연산 글').fill('counter')
  await box.getByRole('button', { name: '적용(실행 취소 한 칸)' }).click()
  await expect(box.getByLabel('사건 연산 글')).toHaveValue('counter')
  await page.screenshot({ path: test.info().outputPath('d4-inspector.png') })
  await box.getByLabel('사건 연산 글').fill('counter | route')
  await expect(box).toContainText('1번째 단계') // 읽히지 않는 글은 넣지 않고 이유(값 연산이 끝이 아님)
  await expect(box.getByRole('button', { name: '적용(실행 취소 한 칸)' })).toBeDisabled()
  await box.getByLabel('사건 연산 글').fill('counter')
  // 재생 → 수 10번(같은 값이어도 [t b]가 bang 10개)
  await page.getByRole('button', { name: '음악', exact: true }).click()
  await page.getByRole('button', { name: '재생' }).first().click()
  const canvas = page.getByTestId('clean-result-canvas')
  const got = async () => { const e = (await canvas.getAttribute('data-ext')) ?? ''; const x = e.split(',').find((s) => s.startsWith('node-og-in-')); return x ? Number(x.split(':')[1]) : NaN }
  await expect.poll(got, { timeout: 15_000 }).toBe(0) // 처리기 시계가 오면 0(아직 사건 없음)
  await panel.getByLabel('받는 이름').selectOption('go')
  for (let i = 0; i < 10; i++) { await panel.getByLabel('보낼 수').fill('1'); await panel.getByRole('button', { name: '보내기(연주 값)' }).click() }
  await expect.poll(got, { timeout: 15_000, message: 'bang 10개 → Counter 10' }).toBe(10)
  await page.waitForTimeout(1500) // 더 오지 않음(같은 사건을 두 번 세지 않음 — 보고가 겹쳐도)
  expect(await got()).toBe(10)
  await page.getByRole('button', { name: '결과', exact: true }).click(); await page.screenshot({ path: test.info().outputPath('d4-counter.png') })
  // 실행 취소 한 칸: 사건 연산이 빠짐 → 예전 동작(마지막 수 값 — bang은 수가 아니라 값 장부에 없음 → 0)
  await page.keyboard.press('Control+z')
  await expect.poll(got, { timeout: 10_000 }).toBe(0)
})
