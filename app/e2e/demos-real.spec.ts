/**
 * 데모 5종 재현 시험(사용자 12-02 09:40 "우리 프로그램에서 장점인 것들 … 각각 5개가 따로따로") — 데모마다 시험 하나, 그 장점의 핵심 동작만.
 * 등급: e2e-real-electron(묶인 앱 · 배포 CSP) + real-blender(bpy 사이드카) + real-audio-engine(Pd wasm · 가짜 출력 장치). 모델 답이 필요한 데모 03만 가짜 CLI(모델 답만 가짜).
 * 작품 파일: integrations/artworks/demo-0N/project/demo-0N.cw.json(짓기 글 build_project.ts) · 순서 글: docs/working/demos/DEMO_0N.md.
 * 확인 못 함: Windows 배포본·진짜 GPU·소리를 귀로 듣기·진짜 Claude(데모 03) — PC·사람 몫.
 */
import { test, expect } from '@playwright/test'
import type { Page } from '@playwright/test'
import { ART, areaText, dump, tl, type Any, freshHome, importBlend, launch, openWork, setupDemoApp, settle, shot, stage, startBlank, teardownDemoApp, view } from './demo-real-kit.ts'

test.beforeAll(() => { test.setTimeout(300_000); setupDemoApp() })
test.afterAll(teardownDemoApp)
test.beforeEach(freshHome)

test('DEMO-01 결과 → 구조: 결과의 3D 물체를 누름 → 그것을 만든 실제 GN 노드 → 값 고침 → 진짜 Blender가 다시 계산 → 실행 취소 한 칸', async () => {
  test.setTimeout(600_000)
  const N: Record<string, unknown> = {}
  const { app, page, errors } = await launch()
  try {
    await startBlank(page)
    await importBlend(app, page, ART('demo-01', 'blender', 'demo-01.blend'))
    await openWork(page, ART('demo-01', 'project', 'demo-01.cw.json'))
    await view(page, '결과')
    await expect(stage(page)).toContainText('demo-01.blend', { timeout: 60_000 })
    await settle(page)
    await shot(page, 'demo-01-1-open.png')
    const hash = async () => (await stage(page).getAttribute('data-blend-mesh-hash'))!
    const h0 = await hash()
    // 결과에서 고르기
    const vp = page.getByTestId('blend-viewport'), box = (await vp.boundingBox())!
    let picked = false
    for (const [fx, fy] of [[0.5, 0.5], [0.5, 0.45], [0.5, 0.55], [0.45, 0.5], [0.55, 0.5], [0.5, 0.4], [0.5, 0.6]] as const) {
      await page.mouse.click(box.x + box.width * fx, box.y + box.height * fy)
      if (await stage(page).getByText('고른 물체: Tower').isVisible().catch(() => false)) { picked = true; break }
    }
    expect(picked, '결과 화면에서 Tower를 눌러 고름').toBe(true)
    await shot(page, 'demo-01-2-picked.png')
    // 그것을 만든 실제 노드로
    await stage(page).getByRole('button', { name: '세부 수정' }).click()
    const gn = page.getByRole('region', { name: '내장 Blender Geometry Nodes 편집' })
    await expect(gn).toHaveAttribute('data-blend-group', 'D1_Tower')
    N.gnNodes = await gn.locator('[data-gn-node]').count()
    expect(N.gnNodes, '진짜 .blend의 노드(Group Input/Output · Cylinder · Set Material)').toBe(4)
    const a0 = await areaText(page)
    // 직접 고치기: 노드 안의 값(Cylinder Radius 0.8 → 1.6) — 노출 입력이 아니라 그 물체를 만든 노드 자체
    const radius = gn.getByRole('spinbutton', { name: 'Cylinder Radius' })
    await expect(radius).toHaveValue(/^0\.8/)
    await radius.fill('1.6'); await radius.press('Enter')
    await expect.poll(() => areaText(page), { timeout: 60_000 }).toBeGreaterThan(a0 * 1.4)
    await settle(page)
    const h1 = await hash(), a1 = await areaText(page)
    Object.assign(N, { a0, a1, h0, h1 })
    expect(h1).not.toBe(h0)
    await shot(page, 'demo-01-3-edited.png')
    // 실행 취소 한 칸 → 처음 메시
    const undo = page.getByRole('button', { name: /^실행 취소/ }).first()
    await undo.click()
    await expect.poll(hash, { timeout: 60_000 }).toBe(h0)
    await expect(radius).toHaveValue(/^0\.8/)
    N.undoArea = await areaText(page)
    expect(N.undoArea as number).toBeCloseTo(a0, 3)
    N.errors = errors
    expect(errors).toEqual([])
  } finally { dump('demo-01', N); console.log('DEMO-01', JSON.stringify(N)); await app.close().catch(() => undefined) }
})

/** 음악 엔진·잇기·그물의 지금 값 */
const probe = (page: Page) => page.evaluate(() => {
  const g = globalThis as Any, t = g.__cwMusic.transport, v = g.__cwBlendLink.now(), m = g.__cwMesh
  const mesh = (id: string) => { const x = m?.live.get(id); return x ? { raw: x.raw as number | null, status: x.status as string } : null }
  return { state: t.state as string, missed: t.missed.length as number, pdWasm: !!t.report?.pdWasm, outputs: v.outputs as Record<string, { measured: number; value: number }>, beat: g.__cwWorld.clock.get().positionBeats as number, level: mesh('node-d2-pd-level') }
})
const uniq = (xs: number[]) => new Set(xs.filter(Number.isFinite).map((x) => x.toFixed(3))).size
async function sample(page: Page, ms: number) {
  const seen: { level: number; area: number; pd: number }[] = []
  const t0 = Date.now()
  while (Date.now() - t0 < ms) { const p = await probe(page), o = p.outputs['d2-area-pd']; seen.push({ level: p.level?.raw ?? NaN, area: o?.measured ?? NaN, pd: o?.value ?? NaN }); await page.waitForTimeout(150) }
  return seen
}

test('DEMO-02 매체 연결(양방향): 앱 안 Pd 소리 크기 → 앱 안 Blender Swell → 진짜 면적 → Pd 음 높이 · 법칙을 고치면 고리가 끊기고 실행 취소로 돌아옴', async () => {
  test.setTimeout(600_000)
  const N: Record<string, unknown> = {}
  const { app, page, errors } = await launch()
  try {
    await startBlank(page)
    await importBlend(app, page, ART('demo-02', 'blender', 'demo-02.blend'))
    await openWork(page, ART('demo-02', 'project', 'demo-02.cw.json'))
    await view(page, '결과')
    await expect(stage(page)).toContainText('demo-02.blend', { timeout: 60_000 })
    await settle(page)
    await view(page, '타임라인'); await expect(tl(page)).toBeVisible()
    await shot(page, 'demo-02-1-open.png')
    await tl(page).getByRole('button', { name: '타임라인 재생' }).first().click()
    await expect.poll(async () => (await probe(page)).state, { timeout: 30_000 }).toBe('playing')
    await expect.poll(async () => (await probe(page)).pdWasm, { timeout: 30_000 }).toBe(true)
    const seen = await sample(page, 15_000)
    const s1 = await probe(page)
    const fin = seen.filter((s) => Number.isFinite(s.area))
    N.play = { n: seen.length, levelDistinct: uniq(seen.map((s) => s.level)), levelRange: [Math.min(...seen.map((s) => s.level).filter(Number.isFinite)), Math.max(...seen.map((s) => s.level).filter(Number.isFinite))],
      areaDistinct: uniq(fin.map((s) => s.area)), areaRange: [Math.min(...fin.map((s) => s.area)), Math.max(...fin.map((s) => s.area))], pdDistinct: uniq(fin.map((s) => s.pd)), missed: s1.missed }
    console.log('DEMO-02 play', JSON.stringify(N.play))
    expect(s1.missed).toBe(0)
    expect((N.play as Any).levelDistinct, '소리 → : Pd [s cw_out_level]이 여러 값').toBeGreaterThanOrEqual(3)
    expect((N.play as Any).areaDistinct, '→ 3D: Swell을 따라 진짜 평가 면적이 여러 값').toBeGreaterThanOrEqual(3)
    expect((N.play as Any).pdDistinct, '3D → 소리: 면적 → Pd [r cw_area] 여러 값').toBeGreaterThanOrEqual(3)
    for (const s of fin) expect(s.pd).toBeCloseTo(Math.min(1, Math.max(0, (s.area - 2) / 39)), 5)
    await shot(page, 'demo-02-2-playing.png')
    // 사람이 법칙을 고침(재생 중): Swell = x → 0 — 소리가 더는 3D를 못 움직임
    await view(page, '구조')
    await page.getByRole('complementary', { name: '작품 구성' }).getByRole('button', { name: 'Pd 소리 크기 → Orb Swell(그대로)', exact: true }).click()
    const code = page.getByLabel('Inspector').getByLabel('식', { exact: true })
    await code.fill('0'); await page.getByLabel('Inspector').getByRole('button', { name: '식 적용' }).click()
    await page.waitForTimeout(4000)
    const cut = (await sample(page, 6000)).filter((s) => Number.isFinite(s.area))
    N.cut = { areaDistinct: uniq(cut.map((s) => s.area)), areaRange: [Math.min(...cut.map((s) => s.area)), Math.max(...cut.map((s) => s.area))] }
    console.log('DEMO-02 cut', JSON.stringify(N.cut))
    expect(Math.max(...cut.map((s) => s.area)), '법칙 0 → Swell 0 → 작은 공(면적 약 2)').toBeLessThan(2.5)
    await shot(page, 'demo-02-3-law-cut.png')
    // 실행 취소 한 칸 → 식 x · 다시 움직임
    await page.getByRole('button', { name: /^실행 취소/ }).first().click()
    await expect(code).toHaveValue('x')
    await page.waitForTimeout(3000)
    const back = (await sample(page, 8000)).filter((s) => Number.isFinite(s.area))
    N.undo = { areaDistinct: uniq(back.map((s) => s.area)), areaMax: Math.max(...back.map((s) => s.area)) }
    expect((N.undo as Any).areaDistinct).toBeGreaterThanOrEqual(3)
    expect((N.undo as Any).areaMax).toBeGreaterThan(4)
    await tl(page).getByRole('button', { name: '타임라인 멈추기' }).first().click().catch(() => undefined)
    N.errors = errors
    expect(errors).toEqual([])
  } finally { dump('demo-02', N); console.log('DEMO-02', JSON.stringify(N)); await app.close().catch(() => undefined) }
})
