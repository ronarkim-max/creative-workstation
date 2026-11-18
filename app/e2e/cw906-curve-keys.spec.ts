import { test, expect } from './fixtures.ts'
test.use({ outsideBlender: true }) // BLEND-ALL-01: 이 파일은 따로 설치한 Blender 다리 길을 본다(기본 꺼짐 — 사람이 켠 것과 같게)

// CW-906 "모든 주요 조작에 키보드/수치 접근" — Mapping 곡선의 점 더하기·빼기가 더블클릭으로만 되던 것을 키보드로(11-14 찾음 · 코드로 고침).
// 화면 시험: 점에 초점 → + 로 더하기 · Delete로 빼기 · 끝점은 빼지 않고 이유 · 실행 취소. 마우스를 쓰지 않는다(설정 단계 제외).
test('CW-906 Mapping 곡선: 키보드로 점 더하기(+)·빼기(Delete) — 끝점은 빼지 않고 이유를 말하며, 실행 취소로 되돌린다', async ({ page }) => {
  await page.addInitScript(() => {
    const w = globalThis as unknown as { __s?: (s: unknown) => void; __bs?: (s: unknown) => void; __v?: (v: unknown) => void; __sets: { value: number }[]; creativeConnections: unknown }
    w.__sets = []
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
      blenderSet: (x: { value: number }) => { w.__sets.push(x); return Promise.resolve({ status: 'sent' }) },
    })
  })
  await page.goto('/?start=example')
  await page.getByRole('button', { name: '구조', exact: true }).click()
  await page.evaluate(() => {
    const w = globalThis as unknown as { __s: (s: unknown) => void; __bs: (s: unknown) => void }
    w.__s({ v: 1, root: '/p/out', ops: [{ path: '/p/out', name: 'out', type: 'nullTOP', family: 'TOP', x: 200, y: 0, inputs: [], refs: ['/p/level'], pars: [] }, { path: '/p/level', name: 'level', type: 'analyzeCHOP', family: 'CHOP', x: 0, y: 0, inputs: [], refs: [], pars: [], chans: ['chan1'] }] })
    w.__bs({ v: 1, root: '/Scene', ops: [{ path: '/Cube/Wave', name: 'Wave', type: 'WAVE', family: 'MOD', x: 0, y: 0, inputs: [], refs: [], pars: [{ name: 'height', label: 'Height', value: 0.5, mode: 'constant' }] }, { path: '/Scene', name: 'Scene', type: 'SCENE', family: 'COMP', x: 0, y: 0, inputs: ['/Cube/Wave'], refs: [], pars: [] }] })
  })
  await page.getByRole('navigation', { name: '구조 고르기' }).getByRole('button', { name: 'TouchDesigner 실제 구조' }).click()
  await page.getByTestId('td-structure-canvas').locator('.react-flow__node', { hasText: 'level' }).click()
  const panel = page.getByLabel('level 매개변수')
  await panel.getByLabel('Blender 범위 시작').fill('0'); await panel.getByLabel('Blender 범위 끝').fill('2')
  await panel.getByRole('button', { name: '잇기', exact: true }).click()
  const send = (v: number) => page.evaluate((v) => (globalThis as unknown as { __v: (v: unknown) => void }).__v([v]), v)
  const last = () => page.evaluate(() => (globalThis as unknown as { __sets: { value: number }[] }).__sets.at(-1)?.value)
  await send(0.2); await send(0.8); await expect.poll(last).toBeCloseTo(1.6)
  await panel.getByRole('button', { name: '펼치기' }).click()
  const ed = panel.getByRole('group', { name: 'Mapping Wave · Height' })
  const points = ed.getByRole('slider', { name: /점/ })
  await expect(points).toHaveCount(2)
  await ed.getByRole('slider', { name: 'Mapping Wave · Height 점 1' }).focus(); await page.keyboard.press('+')
  await expect(points).toHaveCount(3)
  await expect(ed.getByRole('slider', { name: 'Mapping Wave · Height 점 2' })).toHaveAttribute('aria-valuetext', /입력 0\.50/)
  await ed.getByRole('slider', { name: 'Mapping Wave · Height 점 2' }).focus(); await page.keyboard.press('Insert')
  await expect(points).toHaveCount(4)
  await ed.getByRole('slider', { name: 'Mapping Wave · Height 점 3' }).focus(); await page.keyboard.press('Delete')
  await expect(points).toHaveCount(3)
  await ed.getByRole('slider', { name: 'Mapping Wave · Height 점 1' }).focus(); await page.keyboard.press('Delete')
  await expect(points).toHaveCount(3)
  await expect(page.getByText('양 끝 점은 뺄 수 없어요.')).toBeVisible()
  await page.getByRole('region', { name: '작품 보기 영역' }).focus()
  await page.keyboard.press('Control+z'); await expect(points).toHaveCount(4)
  await page.keyboard.press('Control+z'); await expect(points).toHaveCount(3)
  await page.keyboard.press('Control+z'); await expect(points).toHaveCount(2)
})
