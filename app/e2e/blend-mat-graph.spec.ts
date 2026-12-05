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
async function open(page: Page, opts: { withMaterial?: boolean; matExtras?: boolean }) {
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

test('MAT-NODES-02 노드 상자 안 색 램프(점 더하기·끌기·자리·색·보간·빼기) · 곡선 점(더하기·y·손잡이 · 범위 밖 거절) · 참거짓 설정(Mix Clamp) · 실행 취소로 처음', async ({ page }) => {
  test.setTimeout(150_000)
  const errors: string[] = []; page.on('pageerror', (e) => errors.push(e.message))
  await open(page, { withMaterial: true, matExtras: true })
  await page.getByRole('tablist', { name: '내장 Blender 노드 그래프 종류' }).getByRole('tab', { name: '재질 노드 (1)' }).click()
  const graph = page.getByRole('region', { name: '내장 Blender 재질 노드 편집' }).getByTestId('mat-graph')
  await expect(graph).toHaveAttribute('data-gn-nodes', '6')
  const ramp = graph.locator('[data-gn-node="Ramp"] [data-gn-ramp]'), curve = graph.locator('[data-gn-node="Curve"] [data-gn-curve]'), clamp = graph.getByRole('checkbox', { name: 'Blend clamp_factor', exact: true })
  const r0 = '0:0/0/0/1 1:1/1/1/1', c0 = Array(4).fill('0,0 1,1').join(' | ')
  await expect(ramp).toHaveAttribute('data-gn-ramp', r0); await expect(curve).toHaveAttribute('data-gn-curve', c0); await expect(clamp).toBeChecked()
  let seq = (await stage(page).getAttribute('data-blend-eval'))!, steps = 0
  const k0 = (await stage(page).getAttribute('data-blend-material-key'))!
  // 1) 램프 점 더하기(가장 넓은 빈 곳 가운데 · 색 = 그 자리 색) → 2) 고른 점 색 R → 3) 보간 CONSTANT
  await graph.getByRole('button', { name: 'Ramp 램프 점 더하기' }).click(); seq = await evalAfter(page, seq); steps++
  await expect(ramp).toHaveAttribute('data-gn-ramp', '0:0/0/0/1 0.5:0.5/0.5/0.5/1 1:1/1/1/1')
  expect(await stage(page).getAttribute('data-blend-material-key')).not.toBe(k0)
  const red = graph.getByRole('spinbutton', { name: 'Ramp 램프 점 색 R', exact: true }); await red.fill('0.9'); await red.press('Enter'); seq = await evalAfter(page, seq); steps++
  await expect(ramp).toHaveAttribute('data-gn-ramp', '0:0/0/0/1 0.5:0.9/0.5/0.5/1 1:1/1/1/1')
  await graph.getByRole('combobox', { name: 'Ramp 램프 보간' }).selectOption('CONSTANT'); seq = await evalAfter(page, seq); steps++
  await expect(ramp).toHaveAttribute('data-gn-ramp-interp', 'CONSTANT')
  // 4) 점 끌기(손을 뗄 때 한 번) → 왼쪽으로
  const stopBtn = graph.getByRole('button', { name: 'Ramp 램프 점 2', exact: true }), bar = graph.locator('[data-gn-node="Ramp"] .gn-ramp-bar')
  const sb = (await stopBtn.boundingBox())!, bb = (await bar.boundingBox())!
  await page.mouse.move(sb.x + sb.width / 2, sb.y + sb.height / 2); await page.mouse.down()
  await page.mouse.move(bb.x + bb.width * 0.3, sb.y + sb.height / 2, { steps: 6 }); await page.mouse.up(); seq = await evalAfter(page, seq); steps++
  const dragged = Number((await ramp.getAttribute('data-gn-ramp'))!.split(' ')[1]!.split(':')[0])
  expect(dragged).toBeGreaterThan(0.2); expect(dragged).toBeLessThan(0.4)
  // 5) 자리 숫자 칸 → 0.75 · 6) 점 빼기
  const pos = graph.getByRole('spinbutton', { name: 'Ramp 램프 점 자리', exact: true }); await pos.fill('0.75'); await pos.press('Enter'); seq = await evalAfter(page, seq); steps++
  await expect(ramp).toHaveAttribute('data-gn-ramp', '0:0/0/0/1 0.75:0.9/0.5/0.5/1 1:1/1/1/1')
  await graph.getByRole('button', { name: 'Ramp 램프 점 빼기' }).click(); seq = await evalAfter(page, seq); steps++
  await expect(ramp).toHaveAttribute('data-gn-ramp', '0:0/0/0/1 1:1/1/1/1')
  // 7) 곡선(합친 것 C): 점 더하기 → 8) y 0.9 → 9) 손잡이 VECTOR · 범위 밖 y는 보내지 않고 이유를 말함
  await graph.getByRole('button', { name: 'Curve 곡선 점 더하기' }).click(); seq = await evalAfter(page, seq); steps++
  await expect(curve).toHaveAttribute('data-gn-curve', [...Array(3).fill('0,0 1,1'), '0,0 0.5,0.5 1,1'].join(' | '))
  const y = graph.getByRole('spinbutton', { name: 'Curve 곡선 점 y', exact: true }); await y.fill('0.9'); await y.press('Enter'); seq = await evalAfter(page, seq); steps++
  await graph.getByRole('combobox', { name: 'Curve 곡선 점 손잡이' }).selectOption('VECTOR'); seq = await evalAfter(page, seq); steps++
  await expect(curve).toHaveAttribute('data-gn-curve', [...Array(3).fill('0,0 1,1'), '0,0 0.5,0.9:VECTOR 1,1'].join(' | '))
  const y2 = graph.getByRole('spinbutton', { name: 'Curve 곡선 점 y', exact: true }); await y2.fill('1.5'); await y2.press('Enter')
  await expect(graph.locator('[data-gn-node="Curve"] [role=alert]')).toContainText('범위')
  await expect(graph.getByRole('spinbutton', { name: 'Curve 곡선 점 y', exact: true })).toHaveValue('0.9') // 거절된 값은 칸에 남지 않음
  // CW-906: 곡선 점은 그림의 원이라 키보드로 못 고름 → ‹ › 단추로 고르면 x·y 칸이 그 점 값(보내지 않음)
  await graph.getByRole('button', { name: 'Curve 곡선 다음 점 고르기' }).click()
  await expect(graph.getByRole('spinbutton', { name: 'Curve 곡선 점 y', exact: true })).toHaveValue('1')
  await graph.getByRole('button', { name: 'Curve 곡선 앞 점 고르기' }).click()
  await expect(graph.getByRole('spinbutton', { name: 'Curve 곡선 점 y', exact: true })).toHaveValue('0.9')
  expect(await stage(page).getAttribute('data-blend-eval')).toBe(seq)
  // 10) 참거짓 설정(Mix의 clamp_factor)
  await clamp.uncheck(); seq = await evalAfter(page, seq); steps++
  await expect(graph.getByRole('checkbox', { name: 'Blend clamp_factor', exact: true })).not.toBeChecked()
  await graph.scrollIntoViewIfNeeded(); await page.screenshot({ path: 'test-results/mat-ramp-curve.png' })
  // 실행 취소 ×steps → 처음
  for (let i = 0; i < steps; i++) { await page.getByRole('button', { name: /^실행 취소/ }).first().click(); seq = await evalAfter(page, seq) }
  await expect(ramp).toHaveAttribute('data-gn-ramp', r0); await expect(ramp).toHaveAttribute('data-gn-ramp-interp', 'LINEAR')
  await expect(curve).toHaveAttribute('data-gn-curve', c0); await expect(graph.getByRole('checkbox', { name: 'Blend clamp_factor', exact: true })).toBeChecked()
  expect(errors).toEqual([])
})

test('MAT-NODES-01 · 7단계 조사(11-26): 값을 세 번 고쳐 Blender에서 다시 읽는 동안 노드 상자의 style이 visibility:hidden으로 바뀐 기록이 없음(MutationObserver가 본 style 변화 기준 — 그 사이 숨었다 바로 돌아온 것까지 다 잡는다는 뜻은 아님)', async ({ page }) => {
  test.setTimeout(120_000)
  await open(page, { withMaterial: true })
  await page.getByRole('tablist', { name: '내장 Blender 노드 그래프 종류' }).getByRole('tab', { name: '재질 노드 (1)' }).click()
  const graph = page.getByRole('region', { name: '내장 Blender 재질 노드 편집' }).getByTestId('mat-graph')
  await expect(graph.locator('.react-flow__node[data-id="BSDF"]')).toBeVisible()
  // 처음 보인 뒤부터: 노드 상자가 숨겨지면(style visibility:hidden) 그 순간을 적음
  await page.evaluate(`(() => {
    globalThis.__hidden = []
    const root = document.querySelector('[data-testid="mat-graph"]')
    const look = (el) => { if (el instanceof HTMLElement && el.classList.contains('react-flow__node') && el.style.visibility === 'hidden') globalThis.__hidden.push(el.dataset.id || '?') }
    new MutationObserver((ms) => { for (const m of ms) { look(m.target); m.addedNodes.forEach((n) => { if (n instanceof Element) { look(n); n.querySelectorAll('.react-flow__node').forEach(look) } }) } })
      .observe(root, { subtree: true, childList: true, attributes: true, attributeFilter: ['style'] })
  })()`) // 화면 안에서 도는 글(이 시험 묶음의 형식 검사에는 DOM이 없어 글로 넘김)
  let seq = (await stage(page).getAttribute('data-blend-eval'))!
  for (const [name, v] of [['BSDF Roughness', '0.25'], ['Tint Color 값 B', '0.7'], ['BSDF Roughness', '0.4']] as const) {
    const f = graph.getByRole('spinbutton', { name, exact: true }); await f.fill(v); await f.press('Enter'); seq = await evalAfter(page, seq)
    await expect(graph.getByRole('spinbutton', { name, exact: true })).toHaveValue(v)
  }
  expect(await page.evaluate(() => (globalThis as unknown as { __hidden: string[] }).__hidden), '다시 읽는 동안 숨은 노드').toEqual([])
})
