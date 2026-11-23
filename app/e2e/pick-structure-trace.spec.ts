/**
 * R0-PICK-TRACE-01 보조 증거(e2e-fake — 진짜 Chromium의 진짜 앱 화면 · 가짜 데스크톱, **진짜 Blender 아님**).
 * 계약의 PT05(네이티브: 실제 Windows 앱 + 실제 Blender)를 대신하지 않는다 — 그 칸은 UNVERIFIED로 남는다.
 * 여기서 보는 것: 결과의 Blender 그림을 눌러 고른 물체의 "구조에서 보기" → Blender 실제 구조 탭에서 **그 물체가 골라져 있고 값이 바로 보임** →
 * 사람이 손으로 다른 물체를 고르면 그대로 → 같은 물체를 다시 요청하면 다시 그 물체로. jsdom 시험(pick-structure-trace.test.tsx)이 못 하는
 * 구조 그래프(React Flow)의 실제 고른 표시와 손으로 누르기를 진짜 브라우저에서 확인한다.
 */
import { readFile } from 'node:fs/promises'
import { expect, test } from './fixtures.ts'
import { recordedAtLeast } from './wait.ts'
test.use({ outsideBlender: true }) // BLEND-ALL-01: 이 파일은 따로 설치한 Blender 다리 길을 본다(기본 꺼짐 — 사람이 켠 것과 같게)

test('결과에서 고른 Blender 물체의 "구조에서 보기"가 Blender 실제 구조에서 그 물체를 골라 값을 바로 보이고, 손으로 고른 것을 덮지 않으며, 다시 요청하면 다시 그 물체로', async ({ page }) => {
  test.setTimeout(60_000)
  const exact = (JSON.parse(await readFile(new URL('../src/loop/blender-pick.fixture.json', import.meta.url), 'utf8')) as Record<string, unknown>).exact
  await page.addInitScript((exact) => {
    const w = globalThis as unknown as { __bl?: (f: unknown) => void; __bs?: (s: unknown) => void; __writes: string[]; creativeConnections: unknown }
    w.__writes = []
    const no = () => Promise.reject(new Error('not in this test'))
    const write = (name: string) => (...a: unknown[]) => { w.__writes.push(`${name} ${JSON.stringify(a)}`); return Promise.resolve({ status: 'applied', detail: '' }) }
    w.creativeConnections = Object.freeze({
      askLocalAI: no, sendOsc: no, blenderRequest: no,
      startBlenderPicture: () => Promise.resolve({ status: 'listening', port: 7422 }), stopBlenderPicture: () => Promise.resolve({ status: 'stopped' }),
      onBlenderFrame: (cb: (f: unknown) => void) => { w.__bl = cb; return () => { w.__bl = undefined } },
      onBlenderStructure: (cb: (s: unknown) => void) => { w.__bs = cb; return () => { w.__bs = undefined } },
      blenderPick: () => Promise.resolve({ status: 'applied', detail: '', data: exact }),
      blenderSet: write('blenderSet'), // 있어야 값 칸이 고칠 수 있는 칸으로 보임(실기기와 같은 모양) — 이 시험에서 불리면 안 됨
    })
  }, exact)
  await page.goto('/?start=example'); await recordedAtLeast(page, 0.6)
  const obj = (name: string, x: number, y: number, v: number) => ({ path: `/${name}`, name, type: 'MESH', family: 'OBJ', x, y, inputs: [], refs: [], pars: [{ name: 'location_x', label: 'Location X', value: v, mode: 'constant' }] })
  const structure = { v: 1, root: '/Scene', ops: [obj('Front', 0, 0, 1.25), obj('Back', 0, -200, -7.5), { path: '/Scene', name: 'Scene', type: 'SCENE', family: 'COMP', x: 320, y: -100, inputs: ['/Front', '/Back'], refs: [], pars: [] }] }
  await page.evaluate((s) => { (globalThis as unknown as { __bs?: (s: unknown) => void }).__bs?.(s) }, structure)
  void page.evaluate(async () => {
    const W = 64, H = 36, rgba = new Uint8Array(W * H * 4).fill(200); let seq = 0
    const end = performance.now() + 50000
    while (performance.now() < end) { seq++; (globalThis as unknown as { __bl?: (f: unknown) => void }).__bl?.({ width: W, height: H, rgba, seq, session: 1 }); await new Promise((r) => setTimeout(r, 66)) }
  }).catch(() => undefined) // 시험이 끝나면 페이지가 닫혀 끊김
  const blender = page.getByTestId('blender-picture')
  await expect(blender).toBeVisible()
  await expect(blender).toHaveAttribute('data-frame-bridge-id', /^\d+$/)
  const box = (await blender.boundingBox())!
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2)
  const panel = page.getByTestId('blender-pick')
  await expect(panel.locator('header')).toContainText('Front')
  await page.screenshot({ path: 'test-results/pick-trace-1-picked.png' })

  // 1) 구조에서 보기 → 그 물체가 골라져 있고 값이 바로 보임(다시 찾아 누르지 않음)
  await panel.locator('li[data-path="/Front"]').getByRole('button', { name: '세부 수정' }).click()
  await expect(page.getByRole('button', { name: 'Blender 실제 구조' })).toHaveAttribute('aria-pressed', 'true')
  const params = page.locator('.td-params:not(.muted)')
  await expect(params.locator('strong').first()).toHaveText('/Front')
  await expect(params.locator('input').first()).toHaveValue('1.25')
  const canvas = page.getByTestId('blender-structure-canvas')
  await expect(canvas.locator('.react-flow__node.selected')).toHaveCount(1)
  await expect(canvas.locator('.react-flow__node.selected')).toContainText('Front')
  await page.screenshot({ path: 'test-results/pick-trace-2-structure-front.png' })

  // 2) 사람이 손으로 다른 물체를 고름 → 그대로(지난 요청이 되돌리지 않음), 새 구조가 와도 그대로
  await canvas.locator('.react-flow__node', { hasText: 'Back' }).click()
  await expect(params.locator('strong').first()).toHaveText('/Back')
  await expect(params.locator('input').first()).toHaveValue('-7.5')
  await page.evaluate((s) => { (globalThis as unknown as { __bs?: (s: unknown) => void }).__bs?.(s) }, { ...structure, ops: structure.ops.map((o) => ({ ...o })) })
  await expect(params.locator('strong').first()).toHaveText('/Back')

  // 3) 결과로 돌아가 같은 물체를 다시 요청 → 다시 그 물체로
  await page.getByRole('button', { name: '결과', exact: true }).click()
  await page.getByTestId('blender-pick').locator('li[data-path="/Front"]').getByRole('button', { name: '세부 수정' }).click()
  await expect(params.locator('strong').first()).toHaveText('/Front')
  await expect(canvas.locator('.react-flow__node.selected')).toContainText('Front')

  // 4) 우리 구조 탭을 다녀와도 지난 요청이 되살아나지 않음
  await page.getByRole('button', { name: '우리 구조' }).click()
  await page.getByRole('button', { name: 'Blender 실제 구조' }).click()
  await expect(page.locator('.td-params.muted')).toBeVisible()
  await expect(params).toHaveCount(0)

  // 읽기만: 다리 쓰기 0번 · 작품 실행 취소 기록 없음
  expect(await page.evaluate(() => (globalThis as unknown as { __writes: string[] }).__writes)).toEqual([])
  await expect(page.getByRole('button', { name: '실행 취소', exact: true })).toBeDisabled()
})
