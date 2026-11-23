import { test, expect } from './fixtures.ts'
test.use({ outsideBlender: true }) // BLEND-ALL-01: 이 파일은 따로 설치한 Blender 다리 길을 본다(기본 꺼짐 — 사람이 켠 것과 같게)

/**
 * ROUTE-UNDO-VALUE-01(사용자 2026-11-09 14:3x "켜기 전 값으로") — 등급 fake(가짜 데스크톱 다리, 진짜 앱 화면·진짜 실행 취소).
 * 가짜 Blender는 다리와 같게: 빠른 길(confirm 없음)은 그냥 적용, 사람 한 번 쓰기(confirm + expect)는 지금 값이 expect와 다르면
 * "changed in Blender since the app saw it"으로 거절.
 */
test('ROUTE-UNDO-VALUE-01: 잇기를 실행 취소하면 받는 Blender 값을 켜기 전 값으로 한 번(CAS, 답 확인) · 다시 실행하면 다시 잇기 · 끄기는 그대로 · 사람이 바꾼 뒤 지우면 덮지 않음', async ({ page }) => {
  await page.addInitScript(() => {
    const w = globalThis as unknown as { __s?: (s: unknown) => void; __bs?: (s: unknown) => void; __v?: (v: unknown) => void; __sets: unknown[]; __height: number; creativeConnections: unknown }
    w.__sets = []; w.__height = 0.5
    const no = () => Promise.reject(new Error('not in this test'))
    w.creativeConnections = Object.freeze({
      askLocalAI: no, sendOsc: no, blenderRequest: no,
      startTdPicture: () => Promise.resolve({ status: 'listening', port: 7421 }), stopTdPicture: () => Promise.resolve({ status: 'stopped' }),
      onTdFrame: () => () => undefined, onTdThumb: () => () => undefined,
      onTdStructure: (cb: (s: unknown) => void) => { w.__s = cb; return () => undefined },
      startBlenderPicture: () => Promise.resolve({ status: 'listening', port: 7422 }), stopBlenderPicture: () => Promise.resolve({ status: 'stopped' }),
      onBlenderFrame: () => () => undefined,
      onBlenderStructure: (cb: (s: unknown) => void) => { w.__bs = cb; return () => undefined },
      tdWatch: () => Promise.resolve({ status: 'sent', count: 0 }),
      onTdValues: (cb: (v: unknown) => void) => { w.__v = cb; return () => undefined },
      blenderSet: (x: { value: number; confirm?: true; expect?: number }) => {
        w.__sets.push(x)
        if (!x.confirm) { w.__height = x.value; return Promise.resolve({ status: 'sent' }) }
        if (x.expect !== undefined && Math.abs(w.__height - x.expect) > 1e-6 * Math.max(1, Math.abs(x.expect))) return Promise.resolve({ status: 'rejected', detail: `changed in Blender since the app saw it (now ${w.__height}); not overwritten` })
        w.__height = x.value; return Promise.resolve({ status: 'applied' })
      },
      onBlenderPictureState: () => () => undefined,
    })
  })
  await page.goto('/?start=example')
  await page.getByRole('button', { name: '구조', exact: true }).click()
  const blender = (h: number) => page.evaluate((h) => (globalThis as unknown as { __bs: (s: unknown) => void }).__bs({ v: 1, root: '/Scene', ops: [
    { path: '/Cube', name: 'Cube', type: 'MESH', family: 'OBJ', x: 0, y: 0, inputs: [], refs: [], pars: [] },
    { path: '/Cube/Wave', name: 'Wave', type: 'WAVE', family: 'MOD', x: 220, y: 0, inputs: ['/Cube'], refs: [], pars: [{ name: 'height', label: 'Height', value: h, mode: 'constant' }] },
    { path: '/Scene', name: 'Scene', type: 'SCENE', family: 'COMP', x: 440, y: 0, inputs: ['/Cube/Wave'], refs: [], pars: [] }] }), h)
  await page.evaluate(() => (globalThis as unknown as { __s: (s: unknown) => void }).__s({ v: 1, root: '/p/out', ops: [
    { path: '/p/out', name: 'out', type: 'nullTOP', family: 'TOP', x: 200, y: 0, inputs: [], refs: ['/p/level'], pars: [] },
    { path: '/p/level', name: 'level', type: 'analyzeCHOP', family: 'CHOP', x: 0, y: 0, inputs: [], refs: [], pars: [], chans: ['chan1'] }] }))
  await blender(0.5) // 잇기를 켜기 전 Blender 값 = 0.5
  const g = () => page.evaluate(() => { const w = globalThis as unknown as { __sets: { value: number; confirm?: true; expect?: number }[]; __height: number }; return { sets: w.__sets, height: w.__height } })
  const confirmed = async () => (await g()).sets.filter((s) => s.confirm)
  const td = (v: number) => page.evaluate((v) => (globalThis as unknown as { __v: (v: unknown) => void }).__v([v]), v)

  await page.getByRole('navigation', { name: '구조 고르기' }).getByRole('button', { name: 'TouchDesigner 실제 구조' }).click()
  await page.getByTestId('td-structure-canvas').locator('.react-flow__node', { hasText: 'level' }).click()
  const panel = page.getByLabel('level 매개변수')
  await panel.getByLabel('Blender 값').selectOption({ label: 'Wave · Height (0.500)' })
  await panel.getByLabel('TD 범위 시작').fill('0'); await panel.getByLabel('TD 범위 끝').fill('1')
  await panel.getByLabel('Blender 범위 시작').fill('0'); await panel.getByLabel('Blender 범위 끝').fill('2')
  await panel.getByRole('button', { name: '잇기', exact: true }).click()
  const list = panel.getByRole('list', { name: 'level에서 나가는 잇기' })
  await expect(list.getByRole('button', { name: '지우기' })).toHaveAttribute('title', /켜기 전 값으로 한 번 되돌려요/)
  await expect(list.getByRole('button', { name: '끄기' })).toHaveAttribute('title', /지금 값 그대로/)

  // 잇기가 흐름: 0.75 → 1.5 (Blender가 받고, 구조에 보임)
  await td(0.75)
  await expect.poll(async () => (await g()).height).toBe(1.5)
  await blender(1.5)
  await expect(list).toContainText('Blender 구조에 보임')

  // ① 실행 취소(잇기 만들기를 되돌림) → 켜기 전 값 0.5로 한 번, 기대값 = 잇기가 마지막에 넣은 1.5
  const undo = page.getByRole('button', { name: '실행 취소' })
  await undo.click()
  await expect(list).toHaveCount(0)
  await expect.poll(confirmed).toEqual([{ path: '/Cube/Wave', par: 'height', value: 0.5, confirm: true, expect: 1.5 }])
  expect((await g()).height).toBe(0.5)
  await expect(page.getByText(/켜기 전 값 0\.5\(으\)로 되돌렸어요 · Blender가 적용했다고 답했어요/)).toBeVisible()
  await page.screenshot({ path: 'test-results/route-undo-value-restored.png' })
  await blender(0.5)

  // ② 다시 실행 → 잇기가 돌아와 다시 보냄
  await page.getByRole('button', { name: '다시 실행' }).click()
  await expect(list.getByRole('button', { name: '끄기' })).toBeVisible()
  await td(1)
  await expect.poll(async () => (await g()).height).toBe(2)
  await blender(2)

  // ③ 끄기만 하면 값은 그대로(아무것도 안 보냄)
  await list.getByRole('button', { name: '끄기' }).click()
  await expect(list.getByRole('button', { name: '켜기' })).toBeVisible()
  await page.waitForTimeout(400) // 보내지 않음을 보려면 잠깐 기다릴 수밖에 없음
  expect(await confirmed()).toHaveLength(1); expect((await g()).height).toBe(2)

  // ④ 사람이 Blender에서 1.9로 바꾼 뒤 지우기 → 덮지 않음(앱이 받은 구조로 막아 보내지도 않음) · 이유와 켜기 전 값을 보임
  await page.evaluate(() => { (globalThis as unknown as { __height: number }).__height = 1.9 })
  await blender(1.9)
  await list.getByRole('button', { name: '지우기' }).click()
  await expect(list).toHaveCount(0)
  await expect(page.getByText(/덮지 않았어요 · 켜기 전 값은 0\.5였어요/)).toBeVisible()
  expect(await confirmed()).toHaveLength(1); expect((await g()).height).toBe(1.9)
  await page.screenshot({ path: 'test-results/route-undo-value-kept.png' })
})
