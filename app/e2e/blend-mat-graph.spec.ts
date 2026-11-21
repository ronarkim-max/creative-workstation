/**
 * MAT-NODES-01(사용자 2026-11-21 19:09 "아직 안된것 일단 구현하고" — 재질 노드 그래프): 내장 Blender 탭의 'Geometry Nodes | 재질 노드' 전환과 재질 그래프의 화면 동작.
 * 등급: e2e(진짜 Chromium · 진짜 앱 화면·명령·Undo) + **가짜 사이드카**(src/test/fake-blend-sidecar.ts withMaterial — 진짜 Blender 아님).
 * 진짜 Blender는 blend-mat-real.spec.ts(Electron) · integrations/tests/test_blender_mat_nodes.py가 같은 편집을 몬다.
 */
import { expect, type Page } from '@playwright/test'
import { test } from './fixtures.ts'
import { installFakeBlend } from '../src/test/fake-blend-sidecar.ts'

const stage = (page: Page) => page.locator('section.blend-stage')
async function evalAfter(page: Page, seq: string) {
  await expect(stage(page)).not.toHaveAttribute('data-blend-eval', seq)
  await expect(stage(page)).toHaveAttribute('data-blend-state', 'ready')
  return (await stage(page).getAttribute('data-blend-eval'))!
}
async function open(page: Page, opts: { withMaterial?: boolean }) {
  await page.addInitScript(installFakeBlend, opts)
  await page.goto('/?start=example')
  await page.getByRole('button', { name: '구조', exact: true }).click()
  const imp = page.getByRole('button', { name: 'Blender 장면 가져오기(.blend)' })
  if (!(await imp.isVisible())) await page.getByText('외부 프로그램 연결 · Max / TouchDesigner / Blender').click()
  await imp.click()
  await expect(page.getByText(/가져왔어요/).first()).toBeVisible()
  await page.getByRole('navigation', { name: '구조 고르기' }).getByRole('button', { name: '내장 Blender · Geometry Nodes' }).click()
  await expect(stage(page)).toHaveAttribute('data-blend-state', 'ready')
}

test('MAT-NODES-01 재질 노드 그래프: 전환 · 실제 노드·선 · 색 값(숫자 칸·색 고르기) → 3D 재질 지문이 바뀜 · 출력 값 · 키보드로 잇기 · × 끊기 · 실행 취소로 처음', async ({ page }) => {
  test.setTimeout(120_000)
  const errors: string[] = []; page.on('pageerror', (e) => errors.push(e.message))
  await open(page, { withMaterial: true })
  const kinds = page.getByRole('tablist', { name: '내장 Blender 노드 그래프 종류' })
  await expect(kinds.getByRole('tab', { name: 'Geometry Nodes' })).toHaveAttribute('aria-selected', 'true') // 처음은 옛 화면 그대로
  await expect(page.getByTestId('gn-graph')).toBeVisible()
  await kinds.getByRole('tab', { name: '재질 노드 (1)' }).click()
  const me = page.getByRole('region', { name: '내장 Blender 재질 노드 편집' }), graph = me.getByTestId('mat-graph')
  await expect(page.getByTestId('gn-graph')).toHaveCount(0)
  // 1) 읽은 노드 3개 · 선 1개 · Blender가 안 보이는 소켓(off)은 줄이 없음
  await expect(graph).toHaveAttribute('data-gn-nodes', '3'); await expect(graph).toHaveAttribute('data-gn-wires', '1')
  await expect(graph.locator('.react-flow__edge path.react-flow__edge-path')).toHaveCount(1)
  await expect(graph.locator('[data-gn-socket="BSDF:in:0"]')).toBeVisible(); await expect(graph.locator('[data-gn-socket="BSDF:in:2"]')).toHaveCount(0)
  const base = graph.locator('[data-gn-node="BSDF"] [data-gn-color]'), tint = graph.locator('[data-gn-node="Tint"] [data-gn-color]')
  await expect(base).toHaveAttribute('data-gn-color', '0.55,0.38,0.2,1'); await expect(tint).toHaveAttribute('data-gn-color', '0.9,0.1,0.1,1')
  let seq = (await stage(page).getAttribute('data-blend-eval'))!
  const k0 = (await stage(page).getAttribute('data-blend-material-key'))!, h0 = (await stage(page).getAttribute('data-blend-mesh-hash'))!
  await graph.scrollIntoViewIfNeeded(); await page.screenshot({ path: 'test-results/mat-graph.png' })

  // 2) 숫자 칸으로 색 값 → 값이 그대로(반올림 없음) · 재질 지문이 바뀜(메시 지문은 그대로 — 점 자리는 안 바뀜)
  const g = graph.getByRole('spinbutton', { name: 'BSDF Base Color G', exact: true })
  await g.fill('0.9123'); await g.press('Enter'); seq = await evalAfter(page, seq)
  await expect(base).toHaveAttribute('data-gn-color', '0.55,0.9123,0.2,1')
  const k1 = (await stage(page).getAttribute('data-blend-material-key'))!
  expect(k1).not.toBe(k0); expect(await stage(page).getAttribute('data-blend-mesh-hash')).toBe(h0)
  // 3) 색 고르기 단추: 화면색 #ff0000 → 선형 (1, 0, 0) · 알파는 그대로
  await graph.getByLabel('BSDF Base Color 색 고르기').fill('#ff0000'); seq = await evalAfter(page, seq)
  await expect(base).toHaveAttribute('data-gn-color', '1,0,0,1')
  // 4) 숫자 값(거칠기) · 출력에 든 값(RGB 노드)
  const r = graph.getByRole('spinbutton', { name: 'BSDF Roughness', exact: true }); await r.fill('0.25'); await r.press('Enter'); seq = await evalAfter(page, seq)
  await expect(graph.getByRole('spinbutton', { name: 'BSDF Roughness', exact: true })).toHaveValue('0.25')
  const tb = graph.getByRole('spinbutton', { name: 'Tint Color 값 B', exact: true }); await tb.fill('0.7'); await tb.press('Enter'); seq = await evalAfter(page, seq)
  await expect(tint).toHaveAttribute('data-gn-color', '0.9,0.1,0.7,1')
  // 5) 키보드로 잇기(끌기의 대안): Tint → Base Color → 선 2개 · 그 입력은 '이어짐'(값 칸 없음)
  const kb = me.getByRole('group', { name: '키보드로 재질 잇기' })
  await kb.getByRole('combobox', { name: '이을 재질 출력' }).selectOption({ label: 'Tint · Color' }); await kb.getByRole('combobox', { name: '이을 재질 입력' }).selectOption({ label: 'BSDF · Base Color' })
  await kb.getByRole('button', { name: '잇기' }).click(); seq = await evalAfter(page, seq)
  await expect(graph).toHaveAttribute('data-gn-wires', '2'); await expect(base).toHaveCount(0)
  await expect(graph.locator('[data-gn-node="BSDF"] .gn-row', { hasText: 'Base Color' })).toContainText('이어짐')
  // 6) × 끊기
  await graph.getByRole('button', { name: '끊기 Tint · Color → BSDF · Base Color' }).click(); seq = await evalAfter(page, seq)
  await expect(graph).toHaveAttribute('data-gn-wires', '1'); await expect(base).toHaveAttribute('data-gn-color', '1,0,0,1')
  // 7) 실행 취소 ×6 → 처음 값 · 처음 재질 지문
  for (let i = 0; i < 6; i++) { await page.getByRole('button', { name: /^실행 취소/ }).first().click(); seq = await evalAfter(page, seq) }
  await expect(base).toHaveAttribute('data-gn-color', '0.55,0.38,0.2,1'); await expect(tint).toHaveAttribute('data-gn-color', '0.9,0.1,0.1,1')
  expect(await stage(page).getAttribute('data-blend-material-key')).toBe(k0)
  // 8) 장면 그래프의 재질 칸 '노드' 단추 · GN으로 돌아가기
  await kinds.getByRole('tab', { name: 'Geometry Nodes' }).click(); await expect(page.getByTestId('gn-graph')).toBeVisible(); await expect(me).toHaveCount(0)
  const sg = page.getByTestId('blend-scene-graph'); await sg.scrollIntoViewIfNeeded()
  await sg.getByRole('button', { name: '재질 노드 열기 Bark' }).click()
  await expect(graph).toBeVisible(); await expect(me.getByRole('navigation', { name: /지금 보는 곳/ })).toContainText('Tree')
  await expect(kinds.getByRole('tab', { name: '재질 노드 (1)' })).toHaveAttribute('aria-selected', 'true')
  expect(errors).toEqual([])
})

test('MAT-NODES-01 재질 노드 트리를 못 읽은 장면(옛 사이드카 답)에는 전환 줄이 없음 — Geometry Nodes 화면 그대로', async ({ page }) => {
  await open(page, {})
  await expect(page.getByTestId('gn-graph')).toBeVisible()
  await expect(page.getByRole('tablist', { name: '내장 Blender 노드 그래프 종류' })).toHaveCount(0)
  await expect(page.getByRole('button', { name: /재질 노드 열기/ })).toHaveCount(0)
})
