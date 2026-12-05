/**
 * FX-01(FINAL-COMPLETION · SURVEY_A_F D-1 · F-07): 앱이 꺼진 뒤 끝나지 않은 여러 앱 묶음(TXN-GROUP-01)을 다시 켠 앱이 찾아 되돌린다.
 * 전에는 엔진 `recover()`를 부르는 곳이 제품에 없어, 반쯤 들어간 TD 값이 알림 없이 남았다.
 *  - 지난 실행 기록(localStorage `cw.externalTx.v1`의 groups)에 '보내는 중'·'됨'인 걸음이 남은 묶음을 깔고 앱을 켠다.
 *  - 그 앱(TD) 다리가 붙어 구조가 오기 전에는 보내지 않고 '기다림'을 알린다. 붙은 뒤에 우리 값 그대로인 것만 원래 값으로(CAS).
 *  - 사람이 그 사이 TD에서 바꾼 값은 덮지 않고 그 걸음 이름과 이유를 알린다.
 * 등급: e2e-fake(진짜 앱 화면·묶음 엔진·PK-18 거래 · 가짜 데스크톱: TD 다리 — 실제 TD 아님).
 */
import { expect, type Page } from '@playwright/test'
import { test } from './fixtures.ts'

const P = (n: string) => `/cw_probe/${n}`
const step = (id: string, par: string, label: string, before: number, after: number) => ({ id, engine: 'td', label, where: { path: P('turn'), par }, before, after })
/** 지난 실행(run 'gOLD')에서 Rotate는 됨 · Scale X는 보내는 중에 꺼진 묶음 */
const openGroup = { id: 'grp-old', label: '복사본 값 2개 원래로', run: 'gOLD', steps: [step('s0', 'rotate', 'turn · Rotate', 10, 3), step('s1', 'sx', 'turn · Scale X', 2, 1)], state: ['applied', 'sending'], phase: 'running', log: [{ at: 1, text: '2걸음 묶음 시작(td)' }] }

async function open(page: Page, td: Record<string, number>) {
  await page.addInitScript(([g, t]) => {
    const w = globalThis as unknown as { __s?: (s: unknown) => void; __calls: unknown[]; __td: Record<string, number>; creativeConnections: unknown }
    if (!sessionStorage.getItem('seeded')) { sessionStorage.setItem('seeded', '1'); localStorage.setItem('cw.externalTx.v1', JSON.stringify({ v: 1, txs: [], meta: {}, groups: [g] })) }
    w.__calls = []; w.__td = { ...(t as Record<string, number>) }
    const no = () => Promise.reject(new Error('not in this test'))
    w.creativeConnections = Object.freeze({
      askLocalAI: no, sendOsc: no, blenderRequest: no,
      startTdPicture: () => Promise.resolve({ status: 'listening', port: 7421 }), stopTdPicture: () => Promise.resolve({ status: 'stopped' }),
      onTdFrame: () => () => undefined, onTdThumb: () => () => undefined,
      onTdStructure: (cb: (s: unknown) => void) => { w.__s = cb; return () => undefined },
      tdView: () => Promise.resolve({ status: 'sent' }),
      tdSet: (x: { par: string; value: number; expect: number }) => {
        w.__calls.push(['set', x])
        const now = w.__td[x.par]
        if (now !== x.expect) return Promise.resolve({ status: 'rejected', detail: `changed in TouchDesigner since the app saw it (now ${now}); not overwritten` })
        w.__td[x.par] = x.value; return Promise.resolve({ status: 'applied', detail: '' })
      },
    })
  }, [openGroup, td] as const)
  await page.goto('/?start=example')
  await page.getByRole('button', { name: '구조', exact: true }).click()
  const calls = () => page.evaluate(() => (globalThis as unknown as { __calls: unknown[] }).__calls.length)
  const tdNow = () => page.evaluate(() => ({ ...(globalThis as unknown as { __td: Record<string, number> }).__td }))
  const attach = () => page.evaluate((path) => { const w = globalThis as unknown as { __s: (s: unknown) => void; __td: Record<string, number> }; w.__s({ v: 1, root: path, ops: [
    { path, name: 'turn', type: 'transformTOP', family: 'TOP', x: 0, y: 0, inputs: [], refs: [], pars: [{ name: 'rotate', label: 'Rotate', value: w.__td.rotate, mode: 'constant' }, { name: 'sx', label: 'Scale X', value: w.__td.sx, mode: 'constant' }] },
  ] }) }, P('turn'))
  const saved = () => page.evaluate(() => (JSON.parse(localStorage.getItem('cw.externalTx.v1') ?? '{}') as { groups?: { id: string; phase: string }[] }).groups?.find((g) => g.id === 'grp-old')?.phase)
  return { calls, tdNow, attach, saved }
}

test('FX-01 다시 켠 뒤: TD가 붙기 전엔 기다림을 알리고, 붙으면 끝나지 않은 묶음을 원래 값으로 되돌리고 알림', async ({ page }) => {
  const { calls, tdNow, attach, saved } = await open(page, { rotate: 3, sx: 1 })
  await expect(page.getByText(/지난 실행에서 끝나지 않은 여러 앱 묶음.*복사본 값 2개 원래로.*TouchDesigner 연결을 기다려요/).last()).toBeVisible()
  expect(await calls()).toBe(0) // 붙기 전에는 아무것도 보내지 않음
  await attach()
  await expect.poll(tdNow).toEqual({ rotate: 10, sx: 2 })
  await expect(page.getByText(/지난 실행에서 끝나지 않은 묶음 「복사본 값 2개 원래로」.*2곳.*원래 값으로 되돌렸어요/).last()).toBeVisible()
  await expect.poll(saved).toBe('rolled-back')
  await page.screenshot({ path: 'test-results/group-recover.png' })
  // 다시 켜도 또 하지 않음(끝난 묶음)
  await page.reload()
  await page.getByRole('button', { name: '구조', exact: true }).click()
  await attach()
  await page.waitForTimeout(500)
  expect(await calls()).toBe(0)
})

test('FX-01 다시 켠 뒤: 사람이 그 사이 TD에서 바꾼 값은 덮지 않고 그 걸음과 이유를 알림', async ({ page }) => {
  const { tdNow, attach, saved } = await open(page, { rotate: 45, sx: 1 })
  await attach()
  await expect.poll(tdNow).toEqual({ rotate: 45, sx: 2 }) // Rotate는 사람 값 그대로, Scale X만 원래로
  await expect(page.getByText(/끝나지 않은 묶음 「복사본 값 2개 원래로」.*1\/2곳만 원래 값.*turn · Rotate\(TouchDesigner\): 그새 사람·다른 쪽이 바꿔 덮지 않았어요/).last()).toBeVisible()
  await expect.poll(saved).toBe('needs-person')
})
