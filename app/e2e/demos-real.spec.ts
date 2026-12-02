/**
 * 데모 5종 재현 시험(사용자 12-02 09:40 "우리 프로그램에서 장점인 것들 … 각각 5개가 따로따로") — 데모마다 시험 하나, 그 장점의 핵심 동작만.
 * 등급: e2e-real-electron(묶인 앱 · 배포 CSP) + real-blender(bpy 사이드카) + real-audio-engine(Pd wasm · 가짜 출력 장치). 모델 답이 필요한 데모 03만 가짜 CLI(모델 답만 가짜).
 * 작품 파일: integrations/artworks/demo-0N/project/demo-0N.cw.json(짓기 글 build_project.ts) · 순서 글: docs/working/demos/DEMO_0N.md.
 * 확인 못 함: Windows 배포본·진짜 GPU·소리를 귀로 듣기·진짜 Claude(데모 03) — PC·사람 몫.
 */
import { test, expect } from '@playwright/test'
import { readFileSync } from 'node:fs'
import { ART, areaText, dump, freshHome, importBlend, launch, openWork, setupDemoApp, settle, sha, shot, stage, startBlank, teardownDemoApp, view } from './demo-real-kit.ts'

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
  void sha; void readFileSync
})
