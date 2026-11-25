/**
 * PD-OUT-01(사용자 11-25 '코드로') — 등급 e2e: 진짜 Chromium · 진짜 Web Audio(가짜 출력 장치) · 앱 처리기 + **진짜 Pd wasm** · 데스크톱 다리는 가짜(Blender).
 * 확인하는 뜻: Pd 트랙 패치의 [s cw_out_…] 값이 처리기 보고(trackOut)로 메인 스레드에 오고([osc~ 1] → [snapshot~] → [f] → [s cw_out_lfo] — 움직이는 값),
 * Pd 구조 칸 안의 기존 잇기 고르기(새 화면 없음)로 [s cw_out_lvl] → Blender 값을 이으면 범위를 바꾼 값이 가짜 Blender로 감 · 같은 값은 다시 안 보냄 ·
 * 패치에서 그 [s]를 지우면 '원천 없음'으로 보이고 보내지 않음 · 실행 취소로 잇기가 빠짐.
 * 확인 못 함: 진짜 Blender·TD·Max(PC) · TD 값·Max 상자로 가는 그물 길은 단위 시험(src/loop/pd-out.test.ts — 하나로 보기 편집 → 그물 계산)만.
 */
import { expect, test } from './fixtures.ts'
import type { Page } from '@playwright/test'
test.use({ outsideBlender: true })

type T = { transport: { state: string; report: { pdWasm?: boolean; trackOut?: Record<string, Record<string, number>> } | null } }
const outs = (page: Page) => page.evaluate(() => (globalThis as unknown as { __cwMusic: T }).__cwMusic.transport.report?.trackOut ?? null)
const sets = (page: Page) => page.evaluate(() => (globalThis as unknown as { __sets: { path: string; par: string; value: number }[] }).__sets.slice())
// [sig~ 0.25](고정 값) · [osc~ 1](1 Hz 사인) — 둘 다 [env~]가 내는 박(512표본)마다 [snapshot~]로 잡아 [f] → [s]
const PATCH = 'obj 10 10 sig~ 0.25;\nobj 10 40 snapshot~;\nobj 10 70 f;\nobj 10 100 s cw_out_lvl;\nobj 120 40 env~;\nobj 120 70 t b b;\nobj 200 10 osc~ 1;\nobj 200 40 snapshot~;\nobj 200 70 f;\nobj 200 100 s cw_out_lfo;\n'
  + 'connect 0 0 1 0;\nconnect 0 0 4 0;\nconnect 4 0 5 0;\nconnect 5 0 1 0;\nconnect 5 1 7 0;\nconnect 1 0 2 0;\nconnect 2 0 3 0;\nconnect 6 0 7 0;\nconnect 7 0 8 0;\nconnect 8 0 9 0;\n'

test('@realtime PD-OUT-01: Pd [s cw_out_…] → trackOut → 기존 잇기로 Blender 값(범위 바꿈 · 같은 값 안 보냄) · [s] 지우면 원천 없음', async ({ page }) => {
  await page.addInitScript(() => {
    const w = globalThis as unknown as { __bs?: (s: unknown) => void; __sets: unknown[]; creativeConnections: unknown }
    w.__sets = []
    const no = () => Promise.reject(new Error('not in this test'))
    w.creativeConnections = Object.freeze({
      askLocalAI: no, sendOsc: no, blenderRequest: no,
      startBlenderPicture: () => Promise.resolve({ status: 'listening', port: 7422 }), stopBlenderPicture: () => Promise.resolve({ status: 'stopped' }),
      onBlenderFrame: () => () => undefined,
      onBlenderStructure: (cb: (s: unknown) => void) => { w.__bs = cb; return () => undefined },
      tdWatch: () => Promise.resolve({ status: 'sent', count: 0 }),
      onTdValues: () => () => undefined,
      blenderSet: (x: unknown) => { w.__sets.push(x); return Promise.resolve({ status: 'sent' }) },
      onBlenderPictureState: () => () => undefined,
    })
  })
  await page.goto('/?start=example')
  const blender = (h: number) => page.evaluate((h) => (globalThis as unknown as { __bs: (s: unknown) => void }).__bs({ v: 1, root: '/Scene', ops: [
    { path: '/Cube', name: 'Cube', type: 'MESH', family: 'OBJ', x: 0, y: 0, inputs: [], refs: [], pars: [] },
    { path: '/Cube/Wave', name: 'Wave', type: 'WAVE', family: 'MOD', x: 220, y: 0, inputs: ['/Cube'], refs: [], pars: [{ name: 'height', label: 'Height', value: h, mode: 'constant' }] }] }), h)
  await expect.poll(() => page.evaluate(() => typeof (globalThis as unknown as { __bs?: unknown }).__bs)).toBe('function')
  await blender(0.1) // 정수가 아닌 지금 값 — 받는 값이 정수면 잇기가 '정수'로 반올림함(기존 규칙)

  await page.getByRole('button', { name: '음악', exact: true }).click()
  await page.getByLabel('새 트랙 종류').selectOption({ label: 'FM 베이스' }); await page.getByRole('button', { name: '트랙 추가' }).click()
  await page.getByRole('button', { name: 'FM 베이스 Pure Data' }).click()
  const panel = page.getByRole('region', { name: 'FM 베이스 Pd 구조' })
  await panel.getByLabel('FM 베이스 Pd 패치 글').fill(PATCH)
  await panel.getByRole('button', { name: '패치 고치기(실행 취소 한 칸)' }).click()
  await expect(panel).toContainText('상자 10개')

  // 기존 잇기 고르기(같은 칸) — Pd 원천 목록에 [s cw_out_…] 둘
  const route = panel.locator('details.td-route')
  await expect(route.getByLabel('Pd 값').locator('option')).toHaveText(['[s cw_out_lvl]', '[s cw_out_lfo]'])
  await route.getByLabel('Pd 값').selectOption('cw_out_lvl')
  await route.getByLabel('Blender 값').selectOption({ label: 'Wave · Height (0.100)' })
  await route.getByLabel('Pd 범위 시작').fill('0'); await route.getByLabel('Pd 범위 끝').fill('1')
  await route.getByLabel('Blender 범위 시작').fill('0'); await route.getByLabel('Blender 범위 끝').fill('2')
  await route.getByRole('button', { name: '잇기', exact: true }).click()
  await expect(route.getByRole('list', { name: 'FM 베이스에서 나가는 잇기' })).toContainText('FM 베이스.lvl')
  expect(await sets(page)).toEqual([]) // 재생 전: 값이 없으니 보내지 않음(지어내지 않음)

  // 재생 → 진짜 Pd가 낸 값이 trackOut으로 → 0.25 × 2 = 0.5가 Blender로
  await page.getByRole('button', { name: '재생' }).click()
  await expect.poll(async () => (await outs(page)) !== null, { timeout: 20_000 }).toBe(true)
  const lfo: number[] = []
  await expect.poll(async () => { const o = await outs(page); const v = o && Object.values(o)[0]?.cw_out_lfo; if (typeof v === 'number' && !lfo.includes(v)) lfo.push(v); return lfo.length }, { timeout: 15_000 }).toBeGreaterThanOrEqual(5)
  for (const v of lfo) expect(Math.abs(v)).toBeLessThanOrEqual(1 + 1e-6) // 1 Hz 사인 — 움직이는 진짜 값
  await expect.poll(async () => (await sets(page)).length, { timeout: 10_000 }).toBeGreaterThanOrEqual(1)
  const first = (await sets(page))[0]!
  expect(first.path).toBe('/Cube/Wave'); expect(first.par).toBe('height'); expect(first.value).toBeCloseTo(0.5, 6)
  await blender(first.value) // Blender 구조에 보임 → 2초 다시 보내기도 멈춤
  await expect(route).toContainText('Blender 구조에 보임')
  const n = (await sets(page)).length
  await page.waitForTimeout(2500) // 같은 값(0.25)이 보고마다 와도 다시 안 보냄을 보려면 기다릴 수밖에 없음
  expect((await sets(page)).length).toBe(n)
  await page.screenshot({ path: 'test-results/pd-out-route.png' })

  // 사람이 패치에서 [s cw_out_lvl]를 지움 → '원천 없음' · 더 안 보냄
  await panel.getByLabel('FM 베이스 Pd 패치 글').fill(PATCH.replace('obj 10 100 s cw_out_lvl;', 'obj 10 100 print gone;'))
  await panel.getByRole('button', { name: '패치 고치기(실행 취소 한 칸)' }).click()
  await expect(route).toContainText('원천 없음 — Pd 패치에 [s cw_out_lvl]가 없어요')
  const m = (await sets(page)).length
  await page.waitForTimeout(1500)
  expect((await sets(page)).length).toBe(m)
  await page.getByRole('button', { name: '정지' }).click()

  // 실행 취소 두 번: 패치 → 잇기 빠짐
  await page.getByRole('button', { name: '음악 실행 취소' }).click()
  await page.getByRole('button', { name: '음악 실행 취소' }).click()
  await expect(route.getByRole('list', { name: 'FM 베이스에서 나가는 잇기' })).toHaveCount(0)
})
