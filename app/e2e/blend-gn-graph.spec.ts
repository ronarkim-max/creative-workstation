/**
 * GN-NODES-01(사용자 2026-11-21 15:26): "구조에서 봤을 때 그 내장 블렌더 구조 편집이 있잖아. 여기에 보면은 노드 형식으로 안 돼 있는데 노드 형식으로 돼 있게 만들어줘.
 * 왜 여기만 노드 형식이 아닌지 모르겠는데 노드 형식으로 바꿔야 돼."
 * 내장 Blender 탭이 노드 그래프: 그룹 = 노드 상자·소켓·선(값·끄기는 노드 안, 끌어 잇기, 선 위 ×로 끊기) · 장면 = 물체 → 수정자 → 평가된 결과.
 * 등급: e2e(진짜 Chromium · 진짜 앱 화면·명령·Undo) + **가짜 사이드카**(src/test/fake-blend-sidecar.ts — 진짜 Blender 아님). 진짜 Blender는 blend-embed-real · blend-all-real이 같은 그래프를 몬다.
 */
import { expect, type Page } from '@playwright/test'
import { test } from './fixtures.ts'
import { installFakeBlend } from '../src/test/fake-blend-sidecar.ts'

const stage = (page: Page) => page.locator('section.blend-stage')
const hash = async (page: Page) => (await stage(page).getAttribute('data-blend-mesh-hash'))!
async function evalAfter(page: Page, seq: string) {
  await expect(stage(page)).not.toHaveAttribute('data-blend-eval', seq)
  await expect(stage(page)).toHaveAttribute('data-blend-state', 'ready')
  return (await stage(page).getAttribute('data-blend-eval'))!
}
const center = async (page: Page, sel: string) => { const b = (await page.locator(sel).boundingBox())!; return { x: b.x + b.width / 2, y: b.y + b.height / 2 } }

test('GN-NODES-01 내장 Blender 구조가 노드 그래프: 노드 상자·소켓·선이 보이고, 노드 안에서 값·끄기 → 메시가 바뀜 · 선 끊기 · 소켓 끌어 잇기 · 실행 취소로 처음 메시', async ({ page }) => {
  test.setTimeout(120_000)
  const errors: string[] = []; page.on('pageerror', (e) => errors.push(e.message))
  await page.addInitScript(installFakeBlend, {})
  await page.goto('/?start=example')
  await page.getByRole('button', { name: '구조', exact: true }).click()
  const imp = page.getByRole('button', { name: 'Blender 장면 가져오기(.blend)' })
  if (!(await imp.isVisible())) await page.getByText('외부 프로그램 연결 · Max / TouchDesigner / Blender').click()
  await imp.click()
  await expect(page.getByText(/가져왔어요/)).toBeVisible()
  await page.getByRole('navigation', { name: '구조 고르기' }).getByRole('button', { name: '내장 Blender · Geometry Nodes' }).click()
  const gn = page.getByRole('region', { name: '내장 Blender Geometry Nodes 편집' }), st = page.getByRole('region', { name: '내장 Blender 구조 고치기' })
  const graph = gn.getByTestId('gn-graph')
  await expect(stage(page)).toHaveAttribute('data-blend-state', 'ready')
  let seq = (await stage(page).getAttribute('data-blend-eval'))!
  const h0 = await hash(page)

  // 1) 그래프 모양: 읽은 노드 5개가 상자 · 연결 2개가 선(캔버스 위 실제 SVG 길) · 소켓이 손잡이 · 옛 목록(값 목록·연결 목록)은 없음
  await expect(graph).toHaveAttribute('data-gn-nodes', '5'); await expect(graph).toHaveAttribute('data-gn-wires', '2')
  await expect(graph.locator('.react-flow__node [data-gn-node]')).toHaveCount(5)
  await expect(graph.locator('.react-flow__edge path.react-flow__edge-path')).toHaveCount(2)
  await expect(graph.locator('[data-gn-socket="Grid:out:0"]')).toBeVisible(); await expect(graph.locator('[data-gn-socket="Set Position:in:0"]')).toBeVisible()
  await expect(gn.getByText('노드 값(이어지지 않은 입력')).toHaveCount(0); await expect(gn.locator('svg[role=img]')).toHaveCount(0)
  // 상자가 Blender의 왼→오른 흐름대로: Grid가 Set Position 왼쪽, Group Output이 가장 오른쪽
  const bx = async (n: string) => (await graph.locator(`[data-gn-node="${n}"]`).boundingBox())!.x
  expect(await bx('Grid')).toBeLessThan(await bx('Set Position')); expect(await bx('Set Position')).toBeLessThan(await bx('Group Output'))
  // 값 칸은 그 노드 상자 안에 있음
  await expect(graph.locator('[data-gn-node="Grid"]').getByRole('spinbutton', { name: 'Grid Size' })).toHaveValue('2')
  await graph.scrollIntoViewIfNeeded(); await page.screenshot({ path: 'test-results/gn-graph-group.png' })

  // 2) 노드 안에서 값 고치기 → 메시가 달라짐
  const size = graph.locator('[data-gn-node="Grid"]').getByRole('spinbutton', { name: 'Grid Size' })
  await size.fill('4'); await size.press('Enter')
  seq = await evalAfter(page, seq)
  const h1 = await hash(page); expect(h1).not.toBe(h0)
  // 3) 노드 안에서 끄기 → 또 달라짐 · 상자가 꺼진 모양
  await graph.locator('[data-gn-node="Set Position"]').getByRole('checkbox', { name: '노드 끄기 Set Position' }).click()
  await expect(graph.locator('[data-gn-node="Set Position"]')).toHaveAttribute('data-gn-mute', 'true')
  seq = await evalAfter(page, seq)
  const h2 = await hash(page); expect(h2).not.toBe(h1)
  await page.getByRole('button', { name: /^실행 취소/ }).first().click(); seq = await evalAfter(page, seq)
  expect(await hash(page)).toBe(h1); await expect(graph.locator('[data-gn-node="Set Position"]')).toHaveAttribute('data-gn-mute', 'false')
  // 4) 선 위 ×로 끊기 → 선이 하나 줄고 메시가 달라짐
  await graph.getByRole('button', { name: '끊기 Grid · Mesh → Set Position · Geometry' }).click()
  seq = await evalAfter(page, seq)
  await expect(graph).toHaveAttribute('data-gn-wires', '1')
  const h3 = await hash(page); expect(h3).not.toBe(h1)
  // 5) 출력 소켓에서 입력 소켓으로 끌어 잇기 → 선이 돌아오고 메시가 h1로
  const a = await center(page, '[data-gn-socket="Grid:out:0"]'), b = await center(page, '[data-gn-socket="Set Position:in:0"]')
  await page.mouse.move(a.x, a.y); await page.mouse.down(); await page.mouse.move((a.x + b.x) / 2, (a.y + b.y) / 2, { steps: 5 }); await page.mouse.move(b.x, b.y, { steps: 5 }); await page.mouse.up()
  seq = await evalAfter(page, seq)
  await expect(graph).toHaveAttribute('data-gn-wires', '2'); expect(await hash(page)).toBe(h1)
  await expect(gn).toContainText('편집 기록 3')
  // 6) 실행 취소 ×3 → 처음 메시 · 처음 그래프
  for (let i = 0; i < 3; i++) { await page.getByRole('button', { name: /^실행 취소/ }).first().click(); seq = await evalAfter(page, seq) }
  expect(await hash(page)).toBe(h0); await expect(graph).toHaveAttribute('data-gn-wires', '2')
  await expect(graph.locator('[data-gn-node="Grid"]').getByRole('spinbutton', { name: 'Grid Size' })).toHaveValue('2')

  // 7) 장면 그래프: 물체 → GN 수정자 → 평가된 결과가 선으로 이어진 노드 · 수정자 노드의 '노드 그래프 열기' → 빵부스러기에 그 그룹
  const sg = st.getByTestId('blend-scene-graph')
  await sg.scrollIntoViewIfNeeded()
  await expect(sg.locator('[data-blend-obj="Tree"]')).toBeVisible(); await expect(sg.locator('[data-blend-mod="GeometryNodes"]')).toBeVisible(); await expect(sg.locator('[data-blend-out="Tree"]')).toBeVisible()
  await expect(sg.locator('.react-flow__edge path.react-flow__edge-path')).not.toHaveCount(0)
  const ox = (await sg.locator('[data-blend-obj="Tree"]').boundingBox())!.x, mx = (await sg.locator('[data-blend-mod="GeometryNodes"]').boundingBox())!.x, rx = (await sg.locator('[data-blend-out="Tree"]').boundingBox())!.x
  expect(ox).toBeLessThan(mx); expect(mx).toBeLessThan(rx)
  await page.screenshot({ path: 'test-results/gn-graph-scene.png' })
  await sg.getByRole('button', { name: '그룹 열기 GeometryNodes' }).click()
  await expect(gn.getByRole('navigation', { name: /지금 보는 곳/ })).toContainText('Tree'); await expect(gn.getByRole('navigation', { name: /지금 보는 곳/ }).getByRole('button', { name: 'Branch' })).toHaveAttribute('aria-current', 'location')
  await expect(graph).toHaveAttribute('data-gn-readonly', 'false')
  expect(errors).toEqual([])
})

test('Codex 6차: 노드를 더했다 빼면(새로 만든 관찰자의 측정 알림이 없어도) 기억한 노드 크기에서 그 노드가 빠짐 — 기억 수 = 지금 노드 수(컴포넌트 길)', async ({ page }) => {
  test.setTimeout(120_000)
  await page.addInitScript(installFakeBlend, {})
  await page.goto('/?start=example')
  await page.getByRole('button', { name: '구조', exact: true }).click()
  const imp = page.getByRole('button', { name: 'Blender 장면 가져오기(.blend)' })
  if (!(await imp.isVisible())) await page.getByText('외부 프로그램 연결 · Max / TouchDesigner / Blender').click()
  await imp.click()
  await expect(page.getByText(/가져왔어요/)).toBeVisible()
  await page.getByRole('navigation', { name: '구조 고르기' }).getByRole('button', { name: '내장 Blender · Geometry Nodes' }).click()
  const gn = page.getByRole('region', { name: '내장 Blender Geometry Nodes 편집' }), graph = gn.getByTestId('gn-graph')
  await expect(stage(page)).toHaveAttribute('data-blend-state', 'ready')
  await expect(graph).toHaveAttribute('data-gn-nodes', '5'); await expect(graph).toHaveAttribute('data-gn-measured', '5') // 다섯 다 잼
  let seq = (await stage(page).getAttribute('data-blend-eval'))!
  await gn.getByRole('button', { name: '노드 더하기' }).click(); seq = await evalAfter(page, seq)
  await expect(graph).toHaveAttribute('data-gn-nodes', '6'); await expect(graph).toHaveAttribute('data-gn-measured', '6')
  const added = await graph.locator('.react-flow__node [data-gn-node]').evaluateAll((els) => els.map((e) => e.getAttribute('data-gn-node')))
  const name = added.find((n) => n && !['Group Input', 'Group Output'].includes(n) && n.includes('.'))
    ?? (await graph.locator('[data-gn-node]').last().getAttribute('data-gn-node'))!
  // 측정 알림 없는 지우기 길: 전역 ResizeObserver를 아무것도 안 하는 것으로 바꿈 — **이 뒤에 새로 만드는** 관찰자(노드를 빼면 React Flow가 다시 붙으며 만듦)는 알림을 안 보냄.
  //   이미 있던 관찰자 몫까지 막는 것은 아님(그 몫이 알림을 보내도 결과는 같음 — 빠진 노드의 기억이 없어야 함)
  await page.evaluate(() => { const g = globalThis as unknown as { ResizeObserver: unknown }; g.ResizeObserver = class { observe() {} unobserve() {} disconnect() {} } })
  await graph.getByRole('button', { name: `노드 빼기 ${name}`, exact: true }).click(); seq = await evalAfter(page, seq)
  await expect(graph).toHaveAttribute('data-gn-nodes', '5')
  await expect(graph, '지운 노드의 기억은 빠짐').toHaveAttribute('data-gn-measured', '5')
})

test('VIEW3D-05 GN 존·그룹 노드: 반복 존이 칸으로 보이고(든 노드) 존 안 노드 값을 고침 · 그룹 노드 안으로 들어가 값을 고침(ref.group = 안쪽 그룹) · 실행 취소 한 칸씩', async ({ page }) => {
  test.setTimeout(120_000)
  await page.addInitScript(installFakeBlend, { zones: true })
  await page.goto('/?start=example')
  await page.getByRole('button', { name: '구조', exact: true }).click()
  const imp = page.getByRole('button', { name: 'Blender 장면 가져오기(.blend)' })
  if (!(await imp.isVisible())) await page.getByText('외부 프로그램 연결 · Max / TouchDesigner / Blender').click()
  await imp.click()
  await expect(page.getByText(/가져왔어요/)).toBeVisible()
  await page.getByRole('navigation', { name: '구조 고르기' }).getByRole('button', { name: '내장 Blender · Geometry Nodes' }).click()
  const gn = page.getByRole('region', { name: '내장 Blender Geometry Nodes 편집' }), graph = gn.getByTestId('gn-graph')
  await expect(stage(page)).toHaveAttribute('data-blend-state', 'ready')
  type E = { op: string; ref?: { group: string }; node?: string; value?: unknown }
  const sent = () => page.evaluate(() => (globalThis as unknown as { __fakeBlend: { log: { type: string; edits?: unknown[] }[] } }).__fakeBlend.log.filter((r) => r.type === 'edit').flatMap((r) => (r.edits ?? []) as E[]).filter((e) => e.op === 'set-input'))
  // 1) 반복 존 = 칸 하나(입력 → Twist → 출력) — 그룹 안 다른 노드는 안 듦
  await expect(graph).toHaveAttribute('data-gn-zones', '1')
  const zone = graph.locator('[data-gn-zone="repeat"]')
  await expect(zone).toHaveAttribute('data-gn-zone-members', 'Repeat Input|Twist|Repeat Output')
  await expect(zone).toContainText('반복 존 · Repeat Input → Repeat Output')
  const zb = (await zone.boundingBox())!, tb = (await graph.locator('[data-gn-node="Twist"]').boundingBox())!
  expect(tb.x >= zb.x && tb.y >= zb.y && tb.x + tb.width <= zb.x + zb.width && tb.y + tb.height <= zb.y + zb.height).toBe(true)
  await page.screenshot({ path: 'test-results/gn-zone.png' })
  // 존 안 노드 값(반복 횟수)을 고침 = 기존 set-input 한 칸
  const it = graph.locator('[data-gn-node="Repeat Input"]').getByRole('spinbutton').first()
  await it.fill('5'); await it.press('Enter')
  await expect.poll(async () => (await sent()).length).toBe(1)
  expect((await sent())[0]).toMatchObject({ ref: { group: 'Branch' }, node: 'Repeat Input', value: 5 })
  await page.keyboard.press('Control+z')
  await expect.poll(async () => (await sent()).at(-1)).toMatchObject({ node: 'Repeat Input', value: 3 })
  // 2) 그룹 노드 → 안 보기 → 안쪽 그룹 Leaf가 고칠 수 있는 그래프(읽기만 아님) · 값 고침 = ref.group 'Leaf'
  await graph.getByRole('button', { name: '그룹 안 보기 Leaf' }).click()
  await expect(gn).toHaveAttribute('data-blend-group', 'Leaf')
  await expect(gn.getByTestId('gn-graph')).toHaveAttribute('data-gn-readonly', 'false')
  await expect(gn.getByText(/이 그룹을 쓰는 곳 \d+곳이 함께 바뀌어요/)).toBeVisible()
  const v = gn.getByTestId('gn-graph').locator('[data-gn-node="Scale"]').getByRole('spinbutton').first()
  await v.fill('0.75'); await v.press('Enter')
  await expect.poll(async () => (await sent()).length).toBe(3)
  expect((await sent())[2]).toMatchObject({ op: 'set-input', ref: { group: 'Leaf' }, node: 'Scale', value: 0.75 })
  await page.keyboard.press('Control+z')
  await expect.poll(async () => (await sent()).at(-1)).toMatchObject({ ref: { group: 'Leaf' }, node: 'Scale', value: 0.5 })
  // 빵부스러기로 돌아감
  await gn.getByRole('navigation', { name: /지금 보는 곳/ }).getByRole('button', { name: 'Branch' }).click()
  await expect(gn).toHaveAttribute('data-blend-group', 'Branch')
})
