/**
 * EXT-STATE-01(가이드 P0-03 "하나의 프로젝트로 모든 프로그램의 작업 상태 저장·복원"): 작품 파일에 담긴 Max·TD 몫을 열면 외부 연결 판에 비교가 뜨고
 * (Max 연결됨 → 다름 · TD 연결 안 됨 → 모름), 사람이 'Max 복원'을 누를 때만 maxSet(지금 값을 expect로)이 나감 · 실행 취소 한 칸이면 원래 값 ·
 * 다시 저장하면 작품 파일의 Max 몫·구조 사본이 그대로/새로 담김. 열기만으로는 아무것도 보내지 않음(보이기만이 기본).
 * 등급: e2e-fake(가짜 데스크톱 다리 — 진짜 Max·TD 아님. 진짜는 CURRENT_STATE EXT-STATE-01 'PC 확인').
 */
import { readFile } from 'node:fs/promises'
import { expect, test } from './fixtures.ts'

test('EXT-STATE-01 작품 파일의 바깥 앱 상태: 열기 → 비교(보이기만) → Max 복원 → 실행 취소 → 다시 저장', async ({ page }) => {
  await page.addInitScript(() => {
    const w = globalThis as unknown as { __cb: Record<string, (x: unknown) => void>; __calls: unknown[]; __max: number; creativeConnections: unknown }
    w.__cb = {}; w.__calls = []; w.__max = 220
    const no = () => Promise.reject(new Error('not in this test'))
    const on = (k: string) => (cb: (x: unknown) => void) => { w.__cb[k] = cb; return () => undefined }
    w.creativeConnections = Object.freeze({
      askLocalAI: no, sendOsc: no, blenderRequest: no,
      startMax: () => Promise.resolve({ status: 'listening', port: 7424 }), stopMax: () => Promise.resolve({ status: 'stopped' }),
      onMaxStructure: on('ms'), onMaxValues: on('mv'), onMaxState: on('mst'),
      maxSet: (x: { path: string; value: number; expect?: number }) => {
        w.__calls.push(['max', x])
        if (x.expect !== undefined && x.expect !== w.__max) return Promise.resolve({ status: 'rejected', detail: `changed in Max since the app saw it (now ${w.__max}); not overwritten` })
        w.__max = x.value; return Promise.resolve({ status: 'applied' })
      },
      tdSet: (x: unknown) => { w.__calls.push(['td', x]); return Promise.resolve({ status: 'applied' }) },
    })
  })
  await page.goto('/?start=example')
  const send = (k: string, x: unknown) => page.evaluate(([k, x]) => (globalThis as unknown as { __cb: Record<string, (x: unknown) => void> }).__cb[k as string]!(x), [k, x] as const)
  const calls = () => page.evaluate(() => (globalThis as unknown as { __calls: [string, Record<string, unknown>][] }).__calls)
  const maxNow = (v: number) => ({ v: 1, root: '/max', ops: [
    { path: '/max/o3', name: 'mtof', type: 'mtof', family: 'BOX', x: 0, y: 0, inputs: [], refs: [], pars: [] },
    { path: '/max/freq', name: 'flonum', type: 'flonum', family: 'BOX', x: 0, y: 0, inputs: ['/max/o3'], refs: [], pars: [{ name: 'value', label: '값', value: v, mode: 'constant' }], uid: 'p:max:w#obj-9' },
  ] })

  // 작품 파일 하나 만들기: 지금 작품을 저장 → 그 글에 전에 담긴 Max·TD 몫(앱이 보낸 값 · 구조 사본)을 넣음
  const save = async () => { const [d] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: /^저장/ }).click()]); return JSON.parse((await readFile((await d.path())!)).toString()) as Record<string, unknown> }
  await page.getByRole('button', { name: '구조', exact: true }).click()
  const base = await save()
  expect(base).not.toHaveProperty('external') // 담을 것 없으면 칸도 없음(옛 앱도 열 수 있게)
  const file = { ...base, external: { v: 1, apps: {
    max: { savedAt: Date.UTC(2026, 10, 24, 9, 30), sets: [{ path: '/max/freq', par: 'value', value: 440, label: 'Max freq', uid: 'p:max:w#obj-9' }], plugs: [], builds: [], structure: maxNow(440), structureAt: 1 },
    td: { savedAt: Date.UTC(2026, 10, 24, 9, 30), sets: [{ path: '/cw_probe/level', par: 'value0', value: 0.6, label: 'TD 밝기' }], plugs: [], builds: [] },
  } } }
  await page.getByLabel('작품 파일 열기').setInputFiles({ name: 'ext-state.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(file)) })
  const dlg = page.getByRole('alertdialog', { name: '저장하지 않은 변경' }); if (await dlg.isVisible().catch(() => false)) await dlg.getByRole('button', { name: '저장하지 않고 계속' }).click()

  // 모두 끈 뒤 다시 켠 Max: 값이 220으로 돌아가 있음 · TD는 안 켬
  await send('mst', 'connected'); await send('ms', maxNow(220))
  await page.getByText('외부 프로그램 연결 · Max / TouchDesigner / Blender').click()
  const sec = page.getByRole('region', { name: '작품 파일의 바깥 앱 상태' })
  await expect(sec.getByTestId('ext-state-max')).toContainText('보낸 값 1(같음 0 · 다름 1 · 없음 0)')
  await expect(sec.getByTestId('ext-state-max')).toContainText('저장 뒤 그 앱에서 바뀐 것 1')
  await expect(sec.getByTestId('ext-state-td')).toContainText('연결 안 됨')
  await expect(sec.getByRole('button', { name: /^TouchDesigner 전부 되살리기/ })).toBeDisabled()
  await page.waitForTimeout(400)
  expect(await calls()).toEqual([]) // 열기·비교만으로는 아무것도 보내지 않음
  await sec.locator('[data-app="max"] summary').click()
  await expect(sec.locator('[data-app="max"] details li[data-status="differs"]')).toContainText('작품 파일 440 · 지금 220 · 다름')
  await sec.screenshot({ path: test.info().outputPath('ext-state-compare.png') })

  await sec.getByRole('button', { name: /^Max 전부 되살리기/ }).click()
  await expect(sec.getByTestId('ext-state-result')).toContainText('되살렸어요')
  expect((await calls()).at(-1)).toEqual(['max', expect.objectContaining({ path: '/max/freq', par: 'value', value: 440, expect: 220 })])
  await send('ms', maxNow(440))
  await expect(sec.getByTestId('ext-state-max')).toContainText('같음 1 · 다름 0')
  await expect(sec.getByRole('button', { name: /^Max 전부 되살리기/ })).toBeDisabled()
  await sec.screenshot({ path: test.info().outputPath('ext-state-restored.png') })

  // 실행 취소 한 칸 = 복원 전 값(220)으로
  await page.getByRole('button', { name: '실행 취소' }).click()
  await expect.poll(async () => (await calls()).at(-1)).toEqual(['max', expect.objectContaining({ path: '/max/freq', value: 220, expect: 440 })])
  await send('ms', maxNow(220))
  await expect(sec.getByTestId('ext-state-max')).toContainText('다름 1')

  // 다시 저장: 작품 파일의 몫(440 — 작품이 바라는 값)은 그대로 · TD 몫도 그대로 · Max 구조 사본은 지금 것으로
  const again = await save() as { external: { apps: { max: { sets: { value: number }[]; structure: unknown }; td: { sets: unknown[] } } } }
  expect(again.external.apps.max.sets).toEqual([expect.objectContaining({ path: '/max/freq', value: 440 })])
  expect(again.external.apps.max.structure).toEqual(maxNow(220))
  expect(again.external.apps.td.sets).toHaveLength(1)
})

/**
 * EXT-RESTORE-01(사용자 결정 11-25 13:42 '차이 보여 주고 고르기'): 다시 연 작품 파일 ↔ 지금 Max — 다름 2 · 같음 1 · 없어짐 1.
 * 열기만으로는 안 씀 → 다른 것 2개만 목록(같은 것은 '1개는 숨김' · 없어진 것은 '못 찾음') → 하나만 '되살리기' → maxSet 한 번(그 상자에만).
 * 등급: e2e-fake(가짜 데스크톱 다리 — 진짜 Max 아님).
 */
test('EXT-RESTORE-01 다시 열면 다른 것만 고르기 목록 → 하나 되살리기 = 쓰기 한 번', async ({ page }) => {
  await page.addInitScript(() => {
    const w = globalThis as unknown as { __cb: Record<string, (x: unknown) => void>; __calls: unknown[]; __v: Record<string, number>; creativeConnections: unknown }
    w.__cb = {}; w.__calls = []; w.__v = { '/max/freq': 220, '/max/gain': 0.2, '/max/rate': 3 }
    const no = () => Promise.reject(new Error('not in this test'))
    const on = (k: string) => (cb: (x: unknown) => void) => { w.__cb[k] = cb; return () => undefined }
    w.creativeConnections = Object.freeze({
      askLocalAI: no, sendOsc: no, blenderRequest: no,
      startMax: () => Promise.resolve({ status: 'listening', port: 7424 }), stopMax: () => Promise.resolve({ status: 'stopped' }),
      onMaxStructure: on('ms'), onMaxValues: on('mv'), onMaxState: on('mst'),
      maxSet: (x: { path: string; value: number; expect?: number }) => {
        w.__calls.push(['max', x])
        if (!(x.path in w.__v)) return Promise.resolve({ status: 'rejected', detail: 'no such box' })
        if (x.expect !== undefined && x.expect !== w.__v[x.path]) return Promise.resolve({ status: 'rejected', detail: `changed (now ${w.__v[x.path]})` })
        w.__v[x.path] = x.value; return Promise.resolve({ status: 'applied' })
      },
      tdSet: (x: unknown) => { w.__calls.push(['td', x]); return Promise.resolve({ status: 'applied' }) },
    })
  })
  await page.goto('/?start=example')
  const send = (k: string, x: unknown) => page.evaluate(([k, x]) => (globalThis as unknown as { __cb: Record<string, (x: unknown) => void> }).__cb[k as string]!(x), [k, x] as const)
  const calls = () => page.evaluate(() => (globalThis as unknown as { __calls: [string, Record<string, unknown>][] }).__calls)
  const box = (name: string, v: number) => ({ path: `/max/${name}`, name: 'flonum', type: 'flonum', family: 'BOX', x: 0, y: 0, inputs: [], refs: [], pars: [{ name: 'value', label: '값', value: v, mode: 'constant' }] })
  const maxNow = { v: 1, root: '/max', ops: [box('freq', 220), box('gain', 0.2), box('rate', 3)] } // /max/drop은 그새 지워짐

  const save = async () => { const [d] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: /^저장/ }).click()]); return JSON.parse((await readFile((await d.path())!)).toString()) as Record<string, unknown> }
  await page.getByRole('button', { name: '구조', exact: true }).click()
  const base = await save()
  const set = (name: string, value: number, label: string) => ({ path: `/max/${name}`, par: 'value', value, label })
  const file = { ...base, external: { v: 1, apps: { max: { savedAt: Date.UTC(2026, 10, 24, 9, 30), plugs: [], builds: [],
    sets: [set('freq', 440, 'Max freq'), set('gain', 0.8, 'Max gain'), set('rate', 3, 'Max rate'), set('drop', 7, 'Max drop')] } } } }
  await page.getByLabel('작품 파일 열기').setInputFiles({ name: 'ext-restore.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(file)) })
  const dlg = page.getByRole('alertdialog', { name: '저장하지 않은 변경' }); if (await dlg.isVisible().catch(() => false)) await dlg.getByRole('button', { name: '저장하지 않고 계속' }).click()

  await send('mst', 'connected'); await send('ms', maxNow)
  await page.getByText('외부 프로그램 연결 · Max / TouchDesigner / Blender').click()
  const sec = page.getByRole('region', { name: '작품 파일의 바깥 앱 상태' })
  const pick = sec.getByTestId('ext-state-pick-max')
  await expect(pick).toContainText('같은 것 1개는 숨김')
  await expect(pick.locator('li[data-status="differs"]')).toHaveCount(2)
  await expect(pick.locator('li[data-status="differs"]').first()).toContainText('작품 파일 440 · 지금 220')
  await expect(pick.locator('li[data-status="missing"]')).toContainText('못 찾음')
  await expect(pick.locator('li[data-status="missing"]')).toContainText('다른 상자에 쓰지 않아요')
  await expect(pick.locator('li[data-status="missing"]').getByRole('button')).toHaveCount(0)
  await expect(pick).not.toContainText('Max rate')
  await expect(pick).toContainText('그 앱 자신의 실행 취소')
  await expect(sec.getByRole('button', { name: /^Max 전부 되살리기 \(2\)/ })).toBeEnabled()
  await page.waitForTimeout(400)
  expect(await calls()).toEqual([]) // 열기만으로는 아무것도 안 씀(자동 덮기 없음)
  await page.setViewportSize({ width: 1400, height: 1800 })
  await pick.scrollIntoViewIfNeeded(); await pick.screenshot({ path: test.info().outputPath('ext-restore-pick.png') })

  await pick.getByRole('button', { name: '되살리기: Max gain' }).click()
  await expect(sec.getByTestId('ext-state-result')).toContainText('되살렸어요')
  const c = await calls()
  expect(c).toHaveLength(1)
  expect(c[0]).toEqual(['max', expect.objectContaining({ path: '/max/gain', par: 'value', value: 0.8, expect: 0.2 })])
  await send('ms', { ...maxNow, ops: [box('freq', 220), box('gain', 0.8), box('rate', 3)] })
  await expect(pick.locator('li[data-status="differs"]')).toHaveCount(1)
  await expect(pick).toContainText('같은 것 2개는 숨김')
  await pick.screenshot({ path: test.info().outputPath('ext-restore-after.png') })
})
