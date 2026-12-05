/**
 * D8-B·C(승인 명세 D8 · 사용자 2026-12-03 "명세상 막힌 것은 적용해"): 내장 Blender 3D 뷰포트 편집 모드 — Tab → 점·변·면 고르기 → G(숫자 입력) →
 * 다시 읽은 실제 메시 → 실행 취소 한 칸 → 면 밀어내기(E) · 합치기(M) · 나누기 → 위상 바뀜 표시(T06) → 셰이프 키 메시 거절(T07) · 끌기 중 사이드카 부름 0(T08).
 * 등급: e2e(진짜 Chromium · 진짜 앱 명령·Undo) + **가짜 사이드카**(진짜 Blender 아님 — 진짜 bmesh는 integrations/tests/test_blender_mesh_edit.py).
 */
import { expect, type Page } from '@playwright/test'
import { test } from './fixtures.ts'
import { installFakeBlend } from '../src/test/fake-blend-sidecar.ts'
import { installFakeBlendMesh } from '../src/test/fake-blend-mesh.ts'

const stage = (page: Page) => page.locator('section.blend-stage')
type Log = { type: string; edits?: { op: string; co?: number[] }[] }[]
const log = (page: Page) => page.evaluate(() => (globalThis as unknown as { __fakeBlend: { log: Log } }).__fakeBlend.log.map((r) => ({ type: r.type, edits: r.edits?.map((e) => ({ op: e.op, co: e.co })) })))

async function open(page: Page, opts: { meshShapeKeys?: boolean } = {}) {
  await page.addInitScript(installFakeBlend, {})
  await page.addInitScript(installFakeBlendMesh, opts)
  await page.goto('/?start=example')
  await page.getByRole('button', { name: '구조', exact: true }).click()
  const row = page.getByRole('button', { name: 'Blender 장면 가져오기(.blend)' })
  if (!(await row.isVisible())) await page.getByText('외부 프로그램 연결 · Max / TouchDesigner / Blender').click()
  await row.click()
  await page.getByRole('button', { name: '결과', exact: true }).click()
  await expect(stage(page)).toHaveAttribute('data-blend-state', 'ready')
  const vp = page.getByTestId('blend-viewport'), box = (await vp.boundingBox())!
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2)
  await expect(stage(page)).toHaveAttribute('data-blend-chosen', 'Tree')
  await vp.focus()
  return { vp, box }
}

test('D8-B·C 편집 모드: Tab → 점 G(숫자) → 실제 메시 다시 읽기 → 실행 취소 한 칸 → 면 밀어내기 · 합치기 · 나누기 → 위상 바뀜 표시', async ({ page }) => {
  test.setTimeout(120_000)
  const errors: string[] = []; page.on('pageerror', (e) => errors.push(e.message))
  const { vp, box } = await open(page)
  await page.keyboard.press('Tab')
  const cage = page.getByTestId('blend-mesh-cage')
  await expect(cage).toHaveAttribute('data-mesh-object', 'Tree')
  await expect(cage).toHaveAttribute('data-mesh-counts', '8,12,6') // 사이드카가 읽어 준 기본 메시(지어내지 않음)
  await expect(page.getByTestId('blend-mesh-bar')).toBeVisible()
  // 점 모드 · 상자 고르기(B) = 화면 전체 → 8점
  await page.keyboard.press('b')
  await page.mouse.move(box.x + 4, box.y + 4); await page.mouse.down(); await page.mouse.move(box.x + box.width - 4, box.y + box.height - 4, { steps: 4 }); await page.mouse.up()
  await expect(cage).toHaveAttribute('data-mesh-sel', '8')
  await page.keyboard.press('Alt+a'); await expect(cage).toHaveAttribute('data-mesh-sel', '0')
  // 면 모드: 위 면 하나를 눌러 고름(앞에서 보이는 면 — 4점)
  await page.keyboard.press('3'); await expect(cage).toHaveAttribute('data-mesh-mode', 'face')
  await page.keyboard.press('a'); await expect(cage).toHaveAttribute('data-mesh-sel-faces', '6')
  await page.keyboard.press('1'); await page.keyboard.press('Alt+a')
  // 점 모드 · A = 모두
  await page.keyboard.press('a')
  const co0 = (await cage.getAttribute('data-mesh-sel-co'))!
  expect(co0.split(';')).toHaveLength(8)
  // G → Z → 0.5 → Enter (끌기 중 마우스를 많이 움직여도 사이드카 부름 0 — T08)
  const n0 = (await log(page)).length
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2)
  await page.keyboard.press('g')
  await expect(vp).toHaveAttribute('data-blend-transform', /^G · /)
  for (let i = 0; i < 30; i++) await page.mouse.move(box.x + box.width / 2 + i * 3, box.y + box.height / 2 - i * 2)
  await page.keyboard.press('z'); await page.keyboard.type('0.5')
  await expect(vp).toHaveAttribute('data-blend-transform', /^G Z · 0\.000, 0\.000, 0\.500/)
  expect((await log(page)).slice(n0)).toEqual([]) // 미리 보기는 앱 안 계산만
  await page.keyboard.press('Enter')
  // T02: 다시 읽은 값(사이드카가 가진 값)이 z + 0.5
  const want = co0.split(';').map((p) => { const [x, y, z] = p.split(',').map(Number); return [x!.toFixed(4), y!.toFixed(4), (z! + 0.5).toFixed(4)].join(',') }).join(';')
  await expect(cage).toHaveAttribute('data-mesh-sel-co', want)
  const after = (await log(page)).slice(n0)
  expect(after.filter((r) => r.type === 'edit').flatMap((r) => r.edits ?? []).map((e) => e.op)).toEqual(['mesh-verts']) // 확정 쓰기 1번
  expect(after.filter((r) => r.type === 'mesh').length).toBeLessThanOrEqual(1) // 다시 읽기 1번
  // T04: 실행 취소 한 칸 = 전 메시
  await page.keyboard.press('Control+z')
  await expect(cage).toHaveAttribute('data-mesh-sel-co', co0)
  // 면 밀어내기: 3 → A → E → Z 0.5 → Enter → 점 16(가짜 — 고른 점 복사) · 위상 바뀜 표시(T06)
  await vp.focus()
  await page.keyboard.press('3'); await page.keyboard.press('a')
  await page.keyboard.press('e'); await page.keyboard.press('z'); await page.keyboard.type('0.5'); await page.keyboard.press('Enter')
  await expect(cage).toHaveAttribute('data-mesh-counts', /^16,/)
  await expect(page.getByTestId('blend-mesh-note')).toContainText('위상이 바뀜')
  await expect(cage).toHaveAttribute('data-mesh-sel', '8') // 밀어낸 새 점이 골라짐(Blender처럼)
  const ops = (await log(page)).filter((r) => r.type === 'edit').flatMap((r) => r.edits ?? []).map((e) => e.op)
  expect(ops.at(-1)).toBe('mesh-op')
  await page.keyboard.press('Control+z')
  await expect(cage).toHaveAttribute('data-mesh-counts', '8,12,6')
  expect((await log(page)).filter((r) => r.type === 'edit').flatMap((r) => r.edits ?? []).map((e) => e.op).at(-1)).toBe('mesh-restore') // 실행 취소 = 체크포인트로
  // 합치기(M) · 나누기(단추)
  await vp.focus(); await page.keyboard.press('1'); await page.keyboard.press('a'); await page.keyboard.press('m')
  await expect(cage).toHaveAttribute('data-mesh-counts', /^1,/)
  await page.keyboard.press('Control+z'); await expect(cage).toHaveAttribute('data-mesh-counts', '8,12,6')
  await vp.focus(); await page.keyboard.press('a')
  await page.getByTestId('blend-mesh-bar').getByRole('button', { name: '나누기' }).click()
  await expect(cage).toHaveAttribute('data-mesh-counts', /^20,/)
  await page.screenshot({ path: 'test-results/mesh-edit-subdivide.png' })
  // Tab = 끝(케이지 사라짐)
  await vp.focus(); await page.keyboard.press('Tab')
  await expect(cage).toHaveCount(0)
  expect(errors).toEqual([])
})

test('D8-T07 셰이프 키가 있는 메시: 편집 모드가 이유와 거절(아무것도 안 보냄)', async ({ page }) => {
  await open(page, { meshShapeKeys: true })
  await page.keyboard.press('Tab')
  await expect(page.getByTestId('blend-note')).toContainText('셰이프 키')
  await expect(page.getByTestId('blend-mesh-cage')).toHaveCount(0)
  expect((await log(page)).filter((r) => r.type === 'edit').flatMap((r) => r.edits ?? []).filter((e) => e.op.startsWith('mesh-'))).toEqual([])
})

test('D8-BEVEL Ctrl+B 모서리 깎기: 끌기·휠(분할)·숫자(폭) 중 사이드카 부름 0 → Enter = mesh-op bevel 한 번(폭·분할 그대로) → 실행 취소 한 칸 · Esc = 아무것도 안 보냄', async ({ page }) => {
  test.setTimeout(120_000)
  const errors: string[] = []; page.on('pageerror', (e) => errors.push(e.message))
  const { vp, box } = await open(page)
  await page.keyboard.press('Tab')
  const cage = page.getByTestId('blend-mesh-cage')
  await expect(cage).toHaveAttribute('data-mesh-counts', '8,12,6')
  await page.keyboard.press('2'); await page.keyboard.press('a')
  await expect(cage).toHaveAttribute('data-mesh-sel-edges', '12')
  const raw = () => page.evaluate(() => (globalThis as unknown as { __fakeBlend: { log: { type: string; edits?: { op: string; kind?: string; mode?: string; params?: unknown }[] }[] } }).__fakeBlend.log.map((r) => ({ type: r.type, edits: r.edits?.map((e) => ({ op: e.op, kind: e.kind, mode: e.mode, params: e.params })) })))
  // Esc = 취소(아무것도 안 보냄)
  const n0 = (await log(page)).length
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2)
  await page.keyboard.press('Control+b')
  await expect(vp).toHaveAttribute('data-mesh-bevel', /^edge\|/)
  await page.keyboard.press('Escape')
  await expect(vp).toHaveAttribute('data-mesh-bevel', '')
  expect((await log(page)).slice(n0)).toEqual([])
  // Ctrl+B → 끌기(폭) → 근사 미리 보기 → 휠 위 둘(분할 3) → 숫자 0.1(폭) → Enter
  await page.keyboard.press('Control+b')
  for (let i = 0; i < 25; i++) await page.mouse.move(box.x + box.width / 2 + 4 * i, box.y + box.height / 2 + 2 * i)
  await expect(vp).toHaveAttribute('data-mesh-bevel', /^edge\|0\.\d*[1-9]\d*\|1$/) // 끈 만큼 폭(0보다 큼) · 분할 1
  await expect(page.getByTestId('blend-mesh-bevel-preview')).toBeVisible()
  await page.mouse.wheel(0, -120); await page.mouse.wheel(0, -120)
  await expect(vp).toHaveAttribute('data-mesh-bevel', /\|3$/)
  await page.keyboard.type('0.1')
  await expect(vp).toHaveAttribute('data-mesh-bevel', 'edge|0.1000|3')
  expect((await log(page)).slice(n0)).toEqual([]) // T08: 끄는 동안 사이드카 부름 0(미리 보기는 화면만)
  await page.keyboard.press('Enter')
  await expect(cage).toHaveAttribute('data-mesh-counts', /^44,/) // 가짜: 변 12 × 분할 3 = 새 점 36
  const after = (await raw()).slice(n0)
  expect(after.filter((r) => r.type === 'edit').flatMap((r) => r.edits ?? [])).toEqual([{ op: 'mesh-op', kind: 'bevel', mode: 'edge', params: { width: 0.1, segments: 3 } }]) // 확정 쓰기 1번
  expect(after.filter((r) => r.type === 'mesh').length).toBeLessThanOrEqual(2) // 미리 시험 1 + 다시 읽기 1
  await expect(page.getByTestId('blend-mesh-note')).toContainText('위상이 바뀜')
  await page.keyboard.press('Control+z')
  await expect(cage).toHaveAttribute('data-mesh-counts', '8,12,6')
  expect((await log(page)).filter((r) => r.type === 'edit').flatMap((r) => r.edits ?? []).map((e) => e.op).at(-1)).toBe('mesh-restore')
  // V = 점 깎기 · 단추로도 시작
  await vp.focus(); await page.keyboard.press('1'); await page.keyboard.press('a')
  await page.getByTestId('blend-mesh-bar').getByRole('button', { name: '모서리 깎기' }).click()
  await vp.focus(); await page.keyboard.press('v'); await page.keyboard.type('0.05')
  await expect(vp).toHaveAttribute('data-mesh-bevel', /^vert\|0\.0500\|/)
  await page.keyboard.press('Enter')
  await expect(cage).toHaveAttribute('data-mesh-counts', /^16,/)
  expect(errors).toEqual([])
})

test('D8-OPS 연산 칸(표): I = 안쪽 면 · 미리 보기 = 버릴 사본(편집 0) · Esc 취소 = 메시 그대로 · 확정 = mesh-op 한 번(params) · 실행 취소 한 칸 · 처음 점으로 합치기', async ({ page }) => {
  test.setTimeout(120_000)
  const errors: string[] = []; page.on('pageerror', (e) => errors.push(e.message))
  const { vp } = await open(page)
  await page.keyboard.press('Tab')
  const cage = page.getByTestId('blend-mesh-cage')
  await expect(cage).toHaveAttribute('data-mesh-counts', '8,12,6')
  await page.keyboard.press('3'); await page.keyboard.press('a')
  type R = { type: string; geometry?: boolean; try?: unknown; edits?: { op: string; kind?: string; params?: unknown }[] }
  const raw = () => page.evaluate(() => (globalThis as unknown as { __fakeBlend: { log: R[] } }).__fakeBlend.log.map((r) => ({ type: r.type, geometry: r.geometry, try: !!r.try, edits: r.edits?.map((e) => ({ op: e.op, kind: e.kind, params: e.params })) })))
  const n0 = (await raw()).length
  await page.keyboard.press('i')
  const ops = page.getByTestId('blend-mesh-ops')
  await expect(ops).toHaveAttribute('data-op', 'inset')
  await expect(page.getByTestId('blend-mesh-op-preview')).toBeVisible() // 버릴 사본의 결과 선
  await expect(page.getByTestId('blend-mesh-ops-status')).toContainText('점 8→32')
  await ops.getByLabel('두께(로컬)').fill('0.25')
  await expect(page.getByTestId('blend-mesh-ops-status')).toContainText('미리 보기')
  let after = (await raw()).slice(n0)
  expect(after.filter((r) => r.type === 'edit')).toEqual([]) // 미리 보기는 장면을 안 바꿈
  expect(after.filter((r) => r.type === 'mesh' && r.try).every((r) => r.geometry)).toBe(true)
  await ops.getByRole('button', { name: '취소' }).click()
  await expect(ops).toHaveCount(0); await expect(page.getByTestId('blend-mesh-op-preview')).toHaveCount(0)
  await expect(cage).toHaveAttribute('data-mesh-counts', '8,12,6')
  // 다시 I → 확정
  await vp.focus(); await page.keyboard.press('i')
  await ops.getByLabel('깊이(로컬)').fill('0.1')
  await expect(page.getByTestId('blend-mesh-op-preview')).toBeVisible()
  await ops.getByRole('button', { name: '확정' }).click()
  await expect(cage).toHaveAttribute('data-mesh-counts', /^32,/)
  after = (await raw()).slice(n0)
  expect(after.filter((r) => r.type === 'edit').flatMap((r) => r.edits ?? [])).toEqual([{ op: 'mesh-op', kind: 'inset', params: { thickness: 0.1, depth: 0.1, individual: false } }])
  await page.keyboard.press('Control+z')
  await expect(cage).toHaveAttribute('data-mesh-counts', '8,12,6')
  // 처음 점으로 합치기: 점 모드 · 연산 칸에서 고름
  await vp.focus(); await page.keyboard.press('1'); await page.keyboard.press('a')
  await page.getByTestId('blend-mesh-ops-open').click()
  await ops.getByLabel('연산').selectOption('merge-first')
  await expect(ops.getByLabel('처음 고른 점')).toHaveText('점 0')
  await expect(page.getByTestId('blend-mesh-ops-status')).toContainText('점 8→1')
  await ops.getByRole('button', { name: '확정' }).click()
  await expect(cage).toHaveAttribute('data-mesh-counts', /^1,/)
  expect((await raw()).filter((r) => r.type === 'edit').flatMap((r) => r.edits ?? []).at(-1)).toEqual({ op: 'mesh-op', kind: 'merge-first', params: { at: 0 } })
  await page.keyboard.press('Control+z')
  await expect(cage).toHaveAttribute('data-mesh-counts', '8,12,6')
  expect(errors).toEqual([])
})

test('D8-CKPT-LIFE 메시 기록 정리 화면: 화면이 보낸 참조 = 작품·실행 취소 기록의 체크포인트(complete) · 수·크기 · 확인 후 격리 · 되돌리기 · 기한 지난 것은 한 번 더 확인 뒤 삭제 · 자동 정리 기본 끔', async ({ page }) => {
  test.setTimeout(120_000)
  // 가짜 데스크톱 정리(판단·파일 일은 진짜 desktop/blend-mesh-gc.cjs — blend-mesh-gc.test.cjs) — 받은 요청을 적고 정해진 답
  await page.addInitScript(() => {
    const g = globalThis as unknown as { creativeConnections: Record<string, unknown>; __gc: unknown[] }
    g.__gc = []
    const files = [{ name: 'ck-old.mesh.blend', bytes: 2048, stamp: '1:2:2048:5' }]
    let q = 0
    const install = () => { if (!g.creativeConnections) return setTimeout(install, 5); g.creativeConnections.blendMeshGc = async (a: { action: string }) => {
      g.__gc.push(structuredClone(a))
      if (a.action === 'status') return { status: 'ok', candidates: { count: q ? 0 : 1, bytes: q ? 0 : 2048, files: q ? [] : files }, kept: { old: 0, recent: 0, odd: 0, referenced: 1 }, quarantine: { count: q, bytes: q * 2048, batches: q ? [{ id: 'b', at: 0, purgeAt: 0, count: q, bytes: 2048 }] : [] }, expired: { count: q, bytes: q * 2048 }, graceMs: 7 * 86_400_000 }
      if (a.action === 'quarantine') { q = 1; return { status: 'quarantined', moved: 1, bytes: 2048, skipped: 0, batch: 'b' } }
      if (a.action === 'restore') { q = 0; return { status: 'restored', restored: 1, conflicts: 0 } }
      if (a.action === 'purge') { q = 0; return { status: 'purged', deleted: 1, bytes: 2048, restored: 0 } }
      return { status: 'rejected', why: 'x' }
    } }
    install()
  })
  const { vp } = await open(page)
  await page.keyboard.press('Tab')
  const cage = page.getByTestId('blend-mesh-cage')
  await page.keyboard.press('1'); await page.keyboard.press('a'); await page.keyboard.press('m')
  await expect(cage).toHaveAttribute('data-mesh-counts', /^1,/)
  await page.keyboard.press('Control+z') // 합치기는 다시 하기 기록에만 — 그래도 참조
  await expect(cage).toHaveAttribute('data-mesh-counts', '8,12,6')
  await vp.focus(); await page.keyboard.press('Tab')
  const gc = page.getByTestId('blend-mesh-gc')
  await gc.getByRole('button', { name: '메시 기록 정리' }).click()
  await expect(page.getByTestId('blend-mesh-gc-count')).toHaveText('안 쓰는 메시 기록 1개 · 2.0 KB')
  const sent = () => page.evaluate(() => (globalThis as unknown as { __gc: { action: string; refs?: string[]; complete?: boolean; files?: unknown[] }[] }).__gc)
  const st = (await sent())[0]!
  expect(st.action).toBe('status'); expect(st.complete).toBe(true)
  const edits = await page.evaluate(() => (globalThis as unknown as { __fakeBlend: { log: { edits?: { op: string; ckpt?: string }[] }[] } }).__fakeBlend.log.flatMap((r) => r.edits ?? []).filter((e) => e.op === 'mesh-op').map((e) => e.ckpt))
  expect(edits.length).toBe(1)
  expect(st.refs).toContain(edits[0]) // 실행 취소한 연산의 체크포인트도 참조로 보냄
  await expect(gc.getByRole('checkbox', { name: '자동 정리(기본 끔)' })).not.toBeChecked()
  await gc.getByRole('button', { name: '확인 후 격리…' }).click()
  await expect(gc).toContainText('7일 동안 되돌릴 수 있고')
  expect((await sent()).some((a) => a.action === 'quarantine')).toBe(false) // 확인 전에는 안 옮김
  await gc.getByRole('button', { name: '격리', exact: true }).click()
  await expect(page.getByTestId('blend-mesh-gc-msg')).toHaveText('1개 격리 · 2.0 KB')
  expect((await sent()).find((a) => a.action === 'quarantine')!.files).toEqual([{ name: 'ck-old.mesh.blend', stamp: '1:2:2048:5' }])
  await expect(page.getByTestId('blend-mesh-gc-quarantine')).toHaveAttribute('data-count', '1')
  await gc.getByRole('button', { name: '모두 되돌리기' }).click()
  await expect(page.getByTestId('blend-mesh-gc-msg')).toHaveText('1개 되돌림')
  await gc.getByRole('button', { name: '확인 후 격리…' }).click(); await gc.getByRole('button', { name: '격리', exact: true }).click()
  await page.getByTestId('blend-mesh-gc-purge').click()
  await expect(gc).toContainText('되돌릴 수 없어요')
  expect((await sent()).some((a) => a.action === 'purge')).toBe(false)
  await gc.getByRole('button', { name: '영구 삭제' }).click()
  await expect(page.getByTestId('blend-mesh-gc-msg')).toContainText('1개 영구 삭제')
  expect((await sent()).filter((a) => a.action === 'purge').every((a) => a.complete === true)).toBe(true)
})
