/**
 * W2-AI(마스터 플랜 3절 B · 사용자 12-02 "원인 사슬을 Pd·TD 받은 값까지"): 그물 사건 장부가 TD 보냄 → TD가 계산해 보낸 값(/cw/td — 받기 노드 없음)
 * → 앱 안 Pd [r cw_td_bright] → 같은 트랙 [s cw_out_y] 받기 → 다시 TD 보냄을 **한 사건**으로 잇는다(Pd 단계 = 관찰).
 * 등급: e2e-fake — 진짜 Chromium·진짜 Web Audio(가짜 장치)·**진짜 Pd wasm**·진짜 하나로 보기 잇기·그물 중계기 / 가짜 데스크톱(TD 다리·TD 되돌림 소켓).
 */
import { expect, test } from './fixtures.ts'
import type { Page } from '@playwright/test'

type St = { program: string; write: string; state: string; value: number; seenBy?: { read: string; evidence: string } }
type Ev = { id: string; origin: { kind: string; label: string }; steps: St[] }
const events = (page: Page) => page.evaluate(() => (globalThis as unknown as { __cwChain: { chain: { events(): Ev[] } } }).__cwChain.chain.events().map((e) => ({ id: e.id, origin: e.origin, steps: e.steps.map((s) => ({ program: s.program, write: s.write, state: s.state, value: s.value, seenBy: s.seenBy })) })))
// [r cw_td_bright] → [* 2] → [s cw_out_y]
const PATCH = 'obj 10 10 r cw_td_bright;\nobj 10 40 * 2;\nobj 10 70 s cw_out_y;\nconnect 0 0 1 0;\nconnect 1 0 2 0;\n'

test('@realtime W2-AI: TD 보냄 → TD 되돌림 값 → 앱 안 Pd → [s cw_out_y] → TD 보냄이 한 사건', async ({ page }) => {
  test.setTimeout(120_000)
  await page.addInitScript(() => {
    const w = globalThis as unknown as { __cb: Record<string, (x: unknown) => void>; __td: unknown[]; creativeConnections: unknown }
    w.__cb = {}; w.__td = []
    const no = () => Promise.reject(new Error('not in this test'))
    const on = (k: string) => (cb: (x: unknown) => void) => { w.__cb[k] = cb; return () => undefined }
    w.creativeConnections = Object.freeze({
      askLocalAI: no, sendOsc: no, blenderRequest: no,
      tdWatch: () => Promise.resolve({ status: 'sent', count: 1 }), onTdValues: on('tv'),
      tdSet: (x: unknown) => { w.__td.push(x); return Promise.resolve({ status: 'sent' }) },
      startTdPicture: () => Promise.resolve({ status: 'listening' }), stopTdPicture: () => Promise.resolve({}), onTdFrame: on('tf'), onTdStructure: on('ts'), onTdPictureState: on('tps'),
      tdBackListen: (x: { on: boolean }) => Promise.resolve({ status: x.on ? 'listening' : 'stopped', port: 7414, listening: x.on, names: [], received: 0, dropped: 0 }),
      onTdBack: on('back'),
    })
  })
  await page.goto('/?start=example')
  const send = (k: string, x: unknown) => page.evaluate(([k, x]) => (globalThis as unknown as { __cb: Record<string, (x: unknown) => void> }).__cb[k as string]!(x), [k, x] as const)
  await expect.poll(() => page.evaluate(() => typeof (globalThis as unknown as { __cb: Record<string, unknown> }).__cb.ts)).toBe('function')
  await send('ts', { v: 1, root: '/cw_probe', ops: [{ path: '/cw_probe/motion', name: 'motion', type: 'constantCHOP', family: 'CHOP', x: 0, y: 0, inputs: [], refs: [], chans: ['motion'], pars: [{ name: 'const0value', label: 'Value', value: 0.5, mode: 'constant' }] }] })

  await page.getByRole('button', { name: '음악', exact: true }).click()
  await page.getByLabel('새 트랙 종류').selectOption({ label: 'FM 베이스' }); await page.getByRole('button', { name: '트랙 추가' }).click()
  const pdBtn = page.getByRole('button', { name: 'FM 베이스 Pure Data' }).last()
  await pdBtn.click()
  const panel = page.getByRole('region', { name: 'FM 베이스 Pd 구조' })
  await panel.getByLabel('FM 베이스 Pd 패치 글').fill(PATCH)
  await panel.getByRole('button', { name: '패치 고치기(실행 취소 한 칸)' }).click()
  await expect(panel).toContainText('상자 3개')

  // 하나로 보기: Pd [s cw_out_y]의 값 → TD motion 값(그물 받기 + 보내기 — 기존 잇기)
  await page.getByRole('button', { name: '구조', exact: true }).click(); await page.getByTestId('structure-tab-one').click()
  await page.locator('[data-one-port$=":2/out/@send"]').last().click()
  await page.locator('[data-one-port*="/cw_probe/motion/in/par:const0value"]').first().click()
  await expect(page.getByTestId('one-msg')).toContainText('TouchDesigner motion')

  await page.getByRole('button', { name: '음악', exact: true }).click()
  await page.getByRole('button', { name: '재생' }).first().click()
  const tdSent = () => page.evaluate(() => ((globalThis as unknown as { __td: { value: number }[] }).__td).map((x) => x.value))
  await expect.poll(() => page.evaluate(() => typeof (globalThis as unknown as { __cb: Record<string, unknown> }).__cb.back), { timeout: 10_000 }).toBe('function')
  await send('back', { bright: 0.1 }) // Pd → 0.2 → (처음 받은 값) → TD로 0.2
  const dbg = async () => JSON.stringify({ td: await tdSent(), out: await page.evaluate(() => (globalThis as unknown as { __cwMusic: { transport: { report: { trackOut?: unknown } | null; state: string } } }).__cwMusic.transport.report?.trackOut ?? null), ev: (await events(page)).slice(-4) })
  await expect.poll(async () => (await tdSent()).some((v) => Math.abs(v - 0.2) < 1e-6), { timeout: 20_000, message: 'td 0.2' }).toBe(true).catch(async (e) => { throw new Error(`${e.message} ${await dbg()}`) })
  await send('back', { bright: 0.3 }) // TD가 계산해 돌려보냄 → Pd → 0.6 → TD로 0.6
  await expect.poll(async () => (await tdSent()).some((v) => Math.abs(v - 0.6) < 1e-6), { timeout: 20_000 }).toBe(true)
  const ev = (await events(page)).find((e) => e.steps.some((s) => s.program === 'pd' && Math.abs(s.value - 0.3) < 1e-9))
  expect(ev, JSON.stringify(await events(page)).slice(0, 2000)).toBeTruthy()
  const kinds = ev!.steps.map((s) => `${s.program}:${s.state}:${s.value}`)
  expect(kinds).toEqual(expect.arrayContaining(['td:seen:0.2', 'pd:seen:0.3']))
  const pdStep = ev!.steps.find((s) => s.program === 'pd')!
  expect(pdStep.seenBy).toMatchObject({ evidence: 'observed' })
  expect(pdStep.write).toMatch(/^pd-in:.+:cw_td_bright$/)
  expect(ev!.steps.find((s) => s.program === 'td' && Math.abs(s.value - 0.6) < 1e-6)).toBeTruthy() // 같은 사건의 다음 보냄
  expect(ev!.steps[0]!.seenBy?.read).toBe('tdback:bright')
  await page.screenshot({ path: test.info().outputPath('pd-chain.png') })
})
