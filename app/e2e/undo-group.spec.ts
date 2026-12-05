/**
 * UNDO-GROUP-01: 한 행동이 외부 앱 값 여러 곳을 바꾸면 화면의 실행 취소(단추·Ctrl+Z) 한 번에 모두 · 일부 실패하면 앞서 바꾼 값까지 원래대로 ·
 * 그새 사람이 그 앱에서 바꾼 값은 덮지 않고 알림. 길 = 버전 나무 '복사본 값을 원래로'(EXT-ADOPT-Q)에서 값 두 개.
 * 등급: e2e-fake(진짜 앱 화면·실행 취소·묶음 엔진·PK-18 거래 · 가짜 데스크톱: TD 다리 — 실제 TD 아님).
 */
import { expect, type Page } from '@playwright/test'
import { test } from './fixtures.ts'

const P = (n: string) => `/cw_probe/${n}`
type Mode = { refuse?: string; human?: { par: string; value: number } }

async function open(page: Page) {
  await page.addInitScript(() => {
    const w = globalThis as unknown as { __s?: (s: unknown) => void; __calls: unknown[]; __td: Record<string, number>; __mode: Mode; creativeConnections: unknown }
    w.__calls = []; w.__td = { rotate: 10, sx: 2 }; w.__mode = {}
    const no = () => Promise.reject(new Error('not in this test'))
    w.creativeConnections = Object.freeze({
      askLocalAI: no, sendOsc: no, blenderRequest: no,
      startTdPicture: () => Promise.resolve({ status: 'listening', port: 7421 }), stopTdPicture: () => Promise.resolve({ status: 'stopped' }),
      onTdFrame: () => () => undefined, onTdThumb: () => () => undefined,
      onTdStructure: (cb: (s: unknown) => void) => { w.__s = cb; return () => undefined },
      tdView: () => Promise.resolve({ status: 'sent' }),
      tdBranch: () => Promise.resolve({ status: 'applied' }),
      // TD 다리처럼: expect가 지금 값과 다르면 덮지 않고 지금 값을 알려 줌(CAS)
      tdSet: (x: { par: string; value: number; expect: number }) => {
        w.__calls.push(['set', x])
        if (w.__mode.refuse === x.par) return Promise.resolve({ status: 'rejected', detail: `${x.par}: out of range` })
        const now = w.__td[x.par]
        if (now !== x.expect) return Promise.resolve({ status: 'rejected', detail: `changed in TouchDesigner since the app saw it (now ${now}); not overwritten` })
        w.__td[x.par] = x.value; return Promise.resolve({ status: 'applied', detail: '' })
      },
    })
  })
  await page.goto('/?start=example')
  await page.getByRole('button', { name: '구조', exact: true }).click()
  const snap = (rotate: number, scale: number) => ({ v: 1, root: P('out_picture'), ops: [
    { path: P('out_picture'), name: 'out_picture', type: 'nullTOP', family: 'TOP', x: 200, y: 0, inputs: [P('turn')], refs: [], pars: [] },
    { path: P('turn'), name: 'turn', type: 'transformTOP', family: 'TOP', x: 0, y: 0, inputs: [], refs: [], pars: [{ name: 'rotate', label: 'Rotate', value: rotate, mode: 'constant' }, { name: 'sx', label: 'Scale X', value: scale, mode: 'constant' }] },
  ] })
  const send = (s: unknown) => page.evaluate((x) => (globalThis as unknown as { __s: (s: unknown) => void }).__s(x), s)
  await send(snap(3, 1)); await send(snap(10, 2))
  await page.getByRole('navigation', { name: '구조 고르기' }).getByRole('button', { name: /TouchDesigner 실제 구조/ }).click()
  const time = page.getByLabel('TouchDesigner 시간 기록')
  await time.getByRole('slider', { name: '기록된 순간' }).focus(); await page.keyboard.press('Home')
  await time.getByRole('button', { name: '이 순간부터 다시 · 복사본으로' }).click()
  await page.getByRole('button', { name: '결과', exact: true }).click()
  await page.getByRole('navigation', { name: '버전 비교' }).getByRole('button', { name: '나무' }).click()
  const tree = page.getByRole('region', { name: '버전 나무' })
  await tree.getByRole('button', { name: '원래로 가져오기…' }).click()
  const box = tree.getByRole('group', { name: '복사본 값을 원래로 가져오기' })
  const td = () => page.evaluate(() => ({ ...(globalThis as unknown as { __td: Record<string, number> }).__td }))
  const mode = (m: Mode) => page.evaluate((x) => { (globalThis as unknown as { __mode: Mode }).__mode = x }, m)
  const human = (par: string, value: number) => page.evaluate(([p, v]) => { (globalThis as unknown as { __td: Record<string, number> }).__td[p as string] = v as number }, [par, value] as const)
  return { box, td, mode, human }
}

test('UNDO-GROUP-01 값 두 개 = 실행 취소 한 번 · 다시 실행 한 번 · 그새 사람이 바꾼 값은 덮지 않고 알림', async ({ page }) => {
  const { box, td, human } = await open(page)
  await box.getByRole('button', { name: '고른 값 원래로 (2개)' }).click()
  await expect(box.getByRole('status')).toContainText('2곳(TouchDesigner) 바뀜')
  expect(await td()).toEqual({ rotate: 3, sx: 1 })
  await page.getByRole('button', { name: '구조', exact: true }).click()
  const undoBtn = page.getByRole('button', { name: '실행 취소', exact: true })
  await expect(undoBtn).toHaveAttribute('title', /복사본 값 2개 원래로 \(한 번에 2곳: TouchDesigner\)/)
  await undoBtn.click()
  await expect.poll(td).toEqual({ rotate: 10, sx: 2 }) // 한 번에 둘 다
  await expect(page.getByRole('status').filter({ hasText: '2곳(TouchDesigner) 모두 원래 값' }).last()).toBeVisible()
  await page.screenshot({ path: 'test-results/undo-group.png' })
  await page.getByRole('button', { name: '다시 실행', exact: true }).click()
  await expect.poll(td).toEqual({ rotate: 3, sx: 1 })
  // 사람이 TD에서 Rotate를 바꿈 → 실행 취소가 Rotate는 덮지 않고, Scale X만 되돌리며 그렇다고 말함
  await human('rotate', 45)
  await page.keyboard.press('Control+z')
  await expect.poll(td).toEqual({ rotate: 45, sx: 2 })
  await expect(page.getByText(/1\/2곳만 원래 값.*turn · Rotate\(TouchDesigner\): 그새 사람·다른 쪽이 바꿔 덮지 않았어요/).last()).toBeVisible()
})

test('UNDO-GROUP-01 일부 실패 → 앞서 바꾼 값까지 원래대로 · 실행 취소 기록에 남기지 않음', async ({ page }) => {
  const { box, td, mode } = await open(page)
  await mode({ refuse: 'sx' })
  await box.getByRole('button', { name: '고른 값 원래로 (2개)' }).click()
  await expect(box.getByRole('status')).toContainText('못 했어요')
  await expect(box.getByRole('status')).toContainText('앞서 바꾼 1곳은 원래 값으로 되돌렸어요')
  expect(await td()).toEqual({ rotate: 10, sx: 2 })
  const sets = await page.evaluate(() => (globalThis as unknown as { __calls: [string, { par: string; value: number }][] }).__calls.map((c) => `${c[1].par}=${c[1].value}`))
  expect(sets).toEqual(['rotate=3', 'sx=1', 'rotate=10']) // 거꾸로 보상
  await page.getByRole('button', { name: '구조', exact: true }).click()
  await expect(page.getByRole('button', { name: '실행 취소', exact: true })).not.toHaveAttribute('title', /복사본 값/)
})
