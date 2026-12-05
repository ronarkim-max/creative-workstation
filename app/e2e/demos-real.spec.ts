/**
 * 데모 5종 재현 시험(사용자 12-02 09:40 "우리 프로그램에서 장점인 것들 … 각각 5개가 따로따로") — 데모마다 시험 하나, 그 장점의 핵심 동작만.
 * 등급: e2e-real-electron(묶인 앱 · 배포 CSP) + real-blender(bpy 사이드카) + real-audio-engine(Pd wasm · 가짜 출력 장치). 모델 답이 필요한 데모 03만 가짜 CLI(모델 답만 가짜).
 * 작품 파일: integrations/artworks/demo-0N/project/demo-0N.cw.json(짓기 글 build_project.ts) · 순서 글: docs/working/demos/DEMO_0N.md.
 * 확인 못 함: Windows 배포본·진짜 GPU·소리를 귀로 듣기·진짜 Claude(데모 03) — PC·사람 몫.
 */
import { test, expect } from '@playwright/test'
import type { Page } from '@playwright/test'
import { existsSync, readFileSync } from 'node:fs'
import { createSocket } from 'node:dgram'
import { join } from 'node:path'
import { ART, here, kit, keepTools, oscFloat, areaText, dump, tl, type Any, freshHome, importBlend, launch, openWork, setupDemoApp, settle, shot, stage, startBlank, teardownDemoApp, view } from './demo-real-kit.ts'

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
    // 노출 입력 슬라이더 값 = 작품 값(예전: 눈금이 범위/200이라 6을 6.045·2를 2.005로 잡음)
    await expect(gn.getByRole('slider', { name: '노출 입력 Sides' })).toHaveValue('6')
    await expect(gn.getByRole('slider', { name: '노출 입력 Height' })).toHaveValue('2')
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
    // 12-04 D8 바탕 메시: GN 없는 받침 'Plinth'를 결과에서 골라 Tab 편집 모드 → 면 모두 → I(안쪽 면 · 면마다 따로) → 확정 = 진짜 bmesh(8점 → 32점) → 실행 취소 한 칸
    await view(page, '결과')
    await settle(page)
    const hBase = await hash(), box2 = (await vp.boundingBox())!
    let onPlinth = false
    for (const [fx, fy] of [[0.5, 0.78], [0.35, 0.74], [0.65, 0.74], [0.5, 0.86], [0.3, 0.82], [0.7, 0.82], [0.5, 0.7], [0.42, 0.9], [0.58, 0.9]] as const) {
      await page.mouse.click(box2.x + box2.width * fx, box2.y + box2.height * fy)
      if ((await stage(page).getAttribute('data-blend-chosen')) === 'Plinth') { onPlinth = true; break }
    }
    expect(onPlinth, '결과 화면에서 받침 Plinth를 눌러 고름').toBe(true)
    await vp.focus(); await page.keyboard.press('Tab')
    const cage = page.getByTestId('blend-mesh-cage')
    await expect(cage).toHaveAttribute('data-mesh-object', 'Plinth', { timeout: 60_000 })
    await expect(cage).toHaveAttribute('data-mesh-counts', '8,12,6') // 진짜 사이드카가 읽은 바탕 메시
    await page.keyboard.press('3'); await page.keyboard.press('a')
    await expect(cage).toHaveAttribute('data-mesh-sel-faces', '6')
    await page.keyboard.press('i')
    const ops = page.getByTestId('blend-mesh-ops')
    await expect(ops).toHaveAttribute('data-op', 'inset')
    await ops.getByLabel('면마다 따로').check()
    await expect(page.getByTestId('blend-mesh-ops-status')).toContainText('점 8→32', { timeout: 60_000 }) // 미리 보기 = 버릴 사본의 진짜 결과
    await ops.getByRole('button', { name: '확정' }).click()
    await expect(cage).toHaveAttribute('data-mesh-counts', '32,60,30', { timeout: 60_000 }) // Blender bmesh inset_individual(면 6 × 새 점 4)
    await expect(page.getByTestId('blend-mesh-note')).toContainText('위상이 바뀜')
    await expect.poll(hash, { timeout: 60_000 }).not.toBe(hBase)
    N.plinth = { hBase, hInset: await hash() }
    await shot(page, 'demo-01-4-plinth-inset.png')
    await page.keyboard.press('Control+z') // 한 칸 = 그 메시만의 체크포인트로
    await expect(cage).toHaveAttribute('data-mesh-counts', '8,12,6', { timeout: 60_000 })
    await expect.poll(hash, { timeout: 60_000 }).toBe(hBase)
    await vp.focus(); await page.keyboard.press('Tab')
    await expect(cage).toHaveCount(0)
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
    // 12-04 P3·D2 섬 실행 계획: 작품에 채택해 둔 계획(짓기 글이 진짜 Pd wasm으로 검증한 지문) → 앱이 다시 열어도 그대로 믿음 → 정지 중 처리기가 섬 2개로 돎
    const plan = await page.evaluate(() => { const t = (globalThis as Any).__cwMusic.transport.current?.tracks.find((x: Any) => x.name === 'Pd 숨'); return t?.pd?.plan ? { islands: t.pd.plan.islands.length, stale: t.pd.plan.stale ?? null, fp: t.pd.plan.fp ?? null } : null })
    N.plan = plan
    expect(plan).toMatchObject({ islands: 2, stale: null })
    await view(page, '음악') // Pd 구조 칸은 첫 트랙(Pd 숨)으로 이미 열림 — 'Pure Data' 단추는 Pd를 끄는 단추라 누르지 않음
    const pdPanel = page.getByRole('region', { name: 'Pd 숨 Pd 구조' })
    const isl = pdPanel.getByRole('group', { name: 'Pd 숨 실행 섬 계획' })
    await expect(isl.getByRole('status', { name: '섬 계획 상태' })).toHaveText('섬 2개로 적용됨(검증한 지문 그대로)')
    await expect(isl.getByLabel('섬 검증 내용')).toContainText('12288프레임')
    await expect(pdPanel.getByRole('status', { name: 'Pd 처리기 상태' })).toContainText('섬 2개로 도는 중', { timeout: 30_000 })
    await shot(page, 'demo-02-4-islands.png')
    N.errors = errors
    expect(errors).toEqual([])
  } finally { dump('demo-02', N); console.log('DEMO-02', JSON.stringify(N)); await app.close().catch(() => undefined) }
})

const simCoh = (page: Page) => page.getByTestId('clean-result-canvas').getAttribute('data-sim').then((v) => (v ? Number(v.split(':')[1]) : NaN))
async function cohOver(page: Page, ms: number) { const xs: number[] = []; const t0 = Date.now(); while (Date.now() - t0 < ms) { const c = await simCoh(page); if (Number.isFinite(c)) xs.push(c); await page.waitForTimeout(200) } return xs.reduce((a, b) => a + b, 0) / Math.max(1, xs.length) }

test('DEMO-03 AI와 사람이 같은 작품: AI 후보 2개 → 사람이 하나만 채택 → 진짜 입자 계산이 바뀜 → 실행 취소 한 칸 = AI 적용 통째로', async () => {
  test.setTimeout(400_000)
  const N: Record<string, unknown> = {}
  const cliLog = join(kit.root, 'cli-d3.log')
  const { page, app, errors } = await launch({ CW_CLI_CLAUDE: here('./assets/ai/fake-claude-collab.cjs'), CW_FAKE_CLI_LOG: cliLog })
  try {
    await startBlank(page)
    await openWork(page, ART('demo-03', 'project', 'demo-03.cw.json'))
    await view(page, '결과')
    await expect.poll(() => simCoh(page), { timeout: 60_000 }).not.toBeNaN()
    N.cohBefore = await cohOver(page, 5000)
    await shot(page, 'demo-03-1-open.png')
    await view(page, '구조')
    await page.getByRole('complementary', { name: '작품 구성' }).getByRole('button', { name: '입자 무리', exact: true }).click()
    await page.keyboard.press('Control+i')
    const dlg = page.getByRole('dialog', { name: 'AI와 함께' })
    await expect(dlg).toContainText('입자 무리')
    await dlg.getByLabel('AI와 함께 요청').fill('입자를 모아 줘, 덜 흩어지게')
    await dlg.getByRole('button', { name: /에게 제안 받기$/ }).click()
    const table = dlg.getByRole('table', { name: 'AI 제안 항목' })
    await expect(table.getByRole('row')).toHaveCount(3, { timeout: 120_000 }) // 머리 + 후보 2개(Coupling · Noise)
    await shot(page, 'demo-03-2-candidates.png')
    await dlg.getByRole('checkbox', { name: /Noise.*쓰기/ }).uncheck() // 사람이 하나만 고름(부분 채택)
    await dlg.getByRole('button', { name: '고른 것 적용' }).click()
    await expect(dlg).toContainText('적용했어요')
    const log = dlg.getByRole('log', { name: 'AI·사람 활동 기록' })
    await expect(log).toContainText('적용 1/2개')
    N.log = await log.innerText()
    await shot(page, 'demo-03-3-adopted.png')
    const calls = readFileSync(cliLog, 'utf8').trim().split('\n').map((l) => JSON.parse(l) as { offered: string[]; changes: unknown[] })
    N.cli = calls
    expect(calls.at(-1)!.changes).toHaveLength(2)
    // 작품 값: Coupling 0.9(채택) · Noise 0.5(안 고름)
    const insp = page.getByLabel('Inspector')
    const det = insp.locator('details').filter({ hasText: '상세 매개변수' }); if ((await det.getAttribute('open')) === null) await det.locator('summary').click()
    await expect(insp.getByLabel('Coupling 값', { exact: true })).toHaveValue('0.9')
    await expect(insp.getByLabel('Noise 값', { exact: true })).toHaveValue('0.5')
    await page.keyboard.press('Escape')
    await view(page, '결과')
    N.cohAfter = await cohOver(page, 8000)
    console.log('DEMO-03 coh', N.cohBefore, N.cohAfter)
    expect(N.cohAfter as number, '진짜 입자 계산: 결합 0.1 → 0.9면 정렬도가 오름').toBeGreaterThan((N.cohBefore as number) + 0.15)
    // 실행 취소 한 칸 = AI 적용 통째로
    await view(page, '구조')
    await page.getByRole('button', { name: /^실행 취소/ }).first().click()
    await page.getByRole('complementary', { name: '작품 구성' }).getByRole('button', { name: '입자 무리', exact: true }).click()
    const det2 = insp.locator('details').filter({ hasText: '상세 매개변수' }); if ((await det2.getAttribute('open')) === null) await det2.locator('summary').click()
    await expect(insp.getByLabel('Coupling 값', { exact: true })).toHaveValue('0.1')
    // 12-04 D6 부분 채택: AI 칸 구조 제안(식 소리 둘 = 노드 추가 · 식 · 잇기 × 2) → 잇기 하나만 고르면 앱이 그것이 기대는 노드를 '같이 고르기'로 물음 →
    // 그 한 겹만 적용 → 남은 후보(원본 그대로)를 나중에 다시 열어 채택 → 실행 취소 한 칸 = 두 번째 채택만
    const collab = page.getByRole('dialog', { name: 'AI와 함께' })
    if (await collab.isVisible().catch(() => false)) await collab.getByRole('button', { name: 'AI와 함께 닫기' }).click()
    await page.getByRole('button', { name: '나란히', exact: true }).click()
    const tabs = page.getByRole('navigation', { name: '편집 도구 선택' })
    await tabs.getByRole('button', { name: 'AI 요청' }).click()
    await page.getByLabel('AI에게 요청할 변경').fill('입자 소리 위에 반짝임과 낮은 바닥을 더해 줘')
    await page.getByRole('button', { name: /에게 구조 제안 받기$/ }).click()
    await tabs.getByRole('button', { name: '변경 검토' }).click()
    const review = page.locator('.proposal-review').first()
    const groups = review.getByTestId('ai-plan-groups')
    await expect(groups).toBeVisible({ timeout: 120_000 })
    await groups.locator('label', { hasText: '개별 구조 변경 고르기' }).locator('input').check()
    const each = groups.getByRole('group', { name: '가져올 노드·연결·값' }).locator('label')
    await expect(each).toHaveCount(6) // 소리마다 노드 추가 · 식 · 잇기
    for (const i of [0, 3, 4, 5]) await each.nth(i).locator('input').uncheck() // 반짝임의 식·잇기만 남김(노드 추가는 뺌)
    await expect(groups.getByRole('status')).toContainText('기대는 것 1개')
    await expect(groups.getByRole('button', { name: '선택한 구조 변경만 남기기' })).toBeDisabled() // 깨진 채로는 못 넣음
    await shot(page, 'demo-03-4-needs.png')
    await groups.getByRole('button', { name: '같이 고르기' }).click()
    await groups.getByRole('button', { name: '선택한 구조 변경만 남기기' }).click()
    await review.getByRole('button', { name: '적용', exact: true }).click()
    const nodeN = (t: string) => page.locator('.react-flow__node', { hasText: t })
    await expect(nodeN('반짝임(식 소리)')).toHaveCount(1); await expect(nodeN('낮은 바닥(식 소리)')).toHaveCount(0)
    const held = review.getByTestId('ai-held')
    await expect(held).toContainText('남은 AI 후보 3개')
    N.held = await held.innerText()
    await held.getByRole('button', { name: '다시 보기' }).click()
    await expect(review.getByTestId('ai-plan-groups')).toContainText('(채택됨)')
    await review.getByTestId('ai-plan-groups').getByRole('button', { name: '선택한 구조 변경만 남기기' }).click()
    await review.getByRole('button', { name: '적용', exact: true }).click()
    await expect(nodeN('낮은 바닥(식 소리)')).toHaveCount(1); await expect(nodeN('반짝임(식 소리)')).toHaveCount(1)
    await expect(review.getByTestId('ai-held')).toHaveCount(0)
    await shot(page, 'demo-03-5-later.png')
    await page.locator('body').click({ position: { x: 2, y: 2 } })
    await page.keyboard.press('Control+z')
    await expect(nodeN('낮은 바닥(식 소리)')).toHaveCount(0); await expect(nodeN('반짝임(식 소리)')).toHaveCount(1)
    N.errors = errors
    expect(errors).toEqual([])
  } finally { dump('demo-03', N); console.log('DEMO-03', JSON.stringify(N)); await app.close().catch(() => undefined) }
})

test('DEMO-04 규칙·시뮬레이션이 월드 타임라인을 따라 변함: 레인 → 입자 Coupling → 진짜 정렬도 → 식 → FM 변조 · 자리마다 다르고 재생하면 장을 지남', async () => {
  test.setTimeout(400_000)
  const N: Record<string, unknown> = {}
  const { page, app, errors } = await launch()
  try {
    await keepTools(page)
    await startBlank(page)
    await openWork(page, ART('demo-04', 'project', 'demo-04.cw.json'))
    await view(page, '결과')
    await expect.poll(() => simCoh(page), { timeout: 60_000 }).not.toBeNaN()
    const st = page.getByRole('region', { name: '결과 전용 화면' })
    await st.hover(); await page.getByRole('button', { name: '소리 켜기' }).click()
    const meter = page.getByTestId('audio-plug-meter')
    await expect(meter).toHaveAttribute('data-audio-state', 'sounding', { timeout: 30_000 })
    const idx = async () => Number(await meter.getAttribute('data-audio-index'))
    await view(page, '타임라인'); await expect(tl(page)).toBeVisible()
    const lane = tl(page).locator('.wt-lane')
    await expect(lane).toHaveCount(1)
    const ruler = tl(page).getByRole('slider', { name: '타임라인 자리(박)' })
    const at = async (bars: number) => {
      await ruler.focus(); await page.keyboard.press('Home'); for (let i = 0; i < bars; i++) await page.keyboard.press('Shift+ArrowRight')
      await page.waitForTimeout(9000) // 입자가 그 결합에 자리 잡음(멈춘 자리에서도 시뮬레이션은 돎)
      const xs: { coh: number; idx: number }[] = []
      for (let i = 0; i < 15; i++) { xs.push({ coh: await simCoh(page), idx: await idx() }); await page.waitForTimeout(200) }
      const mean = (k: 'coh' | 'idx') => xs.map((x) => x[k]).filter(Number.isFinite).reduce((a, b) => a + b, 0) / xs.length
      return { bar: bars, lane: Number(await lane.getAttribute('data-now')), coh: mean('coh'), idx: mean('idx') }
    }
    const quiet = await at(0), gather = await at(3)
    await shot(page, 'demo-04-2-gathered.png')
    const scatter = await at(7)
    Object.assign(N, { quiet, gather, scatter })
    console.log('DEMO-04 at', JSON.stringify({ quiet, gather, scatter }))
    expect(quiet.lane).toBeCloseTo(0, 2); expect(gather.lane).toBeCloseTo(1, 2); expect(scatter.lane).toBeCloseTo(0, 2)
    expect(gather.coh, '레인 1(결합 1) 자리에서 입자가 모임').toBeGreaterThan(quiet.coh + 0.2)
    expect(scatter.coh, '다시 0이면 흩어짐').toBeLessThan(gather.coh - 0.2)
    expect(gather.idx, '식 1 + 6x²: 모이면 소리 변조가 큼').toBeGreaterThan(quiet.idx + 0.5)
    // 재생: 장을 지나며 레인 값·정렬도·변조가 함께 움직임
    await ruler.focus(); await page.keyboard.press('Home')
    await tl(page).getByRole('button', { name: '타임라인 재생' }).first().click()
    const seen: { lane: number; coh: number; idx: number }[] = []
    const t0 = Date.now()
    while (Date.now() - t0 < 20_000) { seen.push({ lane: Number(await lane.getAttribute('data-now')), coh: await simCoh(page), idx: await idx() }); await page.waitForTimeout(250) }
    await tl(page).getByRole('button', { name: '타임라인 멈추기' }).first().click()
    const u = (xs: number[]) => new Set(xs.filter(Number.isFinite).map((x) => x.toFixed(2))).size
    N.play = { n: seen.length, laneDistinct: u(seen.map((s) => s.lane)), cohRange: [Math.min(...seen.map((s) => s.coh)), Math.max(...seen.map((s) => s.coh))], idxRange: [Math.min(...seen.map((s) => s.idx)), Math.max(...seen.map((s) => s.idx))] }
    console.log('DEMO-04 play', JSON.stringify(N.play))
    expect((N.play as Any).laneDistinct).toBeGreaterThanOrEqual(5)
    expect((N.play as Any).cohRange[1] - (N.play as Any).cohRange[0]).toBeGreaterThan(0.3)
    await shot(page, 'demo-04-1-timeline.png')
    N.errors = errors
    expect(errors).toEqual([])
  } finally { dump('demo-04', N); console.log('DEMO-04', JSON.stringify(N)); await app.close().catch(() => undefined) }
})

/** WAV(16·24비트 정수 또는 32비트 실수) → 구간 RMS(초) */
function wavRms(b: Buffer, from: number, to: number) {
  expect(b.toString('ascii', 0, 4)).toBe('RIFF')
  let i = 12, fmt = { ch: 2, sr: 48000, bits: 16, float: false }, data = { at: 0, len: 0 }
  while (i + 8 <= b.length) {
    const id = b.toString('ascii', i, i + 4), len = b.readUInt32LE(i + 4)
    if (id === 'fmt ') fmt = { float: b.readUInt16LE(i + 8) === 3, ch: b.readUInt16LE(i + 10), sr: b.readUInt32LE(i + 12), bits: b.readUInt16LE(i + 22) }
    if (id === 'data') { data = { at: i + 8, len: Math.min(len, b.length - i - 8) }; break }
    i += 8 + len + (len % 2)
  }
  const bps = fmt.bits / 8, frame = bps * fmt.ch, n = Math.floor(data.len / frame)
  const rd = (o: number) => fmt.float ? b.readFloatLE(o) : bps === 2 ? b.readInt16LE(o) / 32768 : bps === 3 ? b.readIntLE(o, 3) / 8388608 : b.readInt32LE(o) / 2147483648
  let s = 0, c = 0
  for (let k = Math.floor(from * fmt.sr); k < Math.min(n, Math.floor(to * fmt.sr)); k++) { const v = rd(data.at + k * frame); s += v * v; c++ }
  return { rms: Math.sqrt(s / Math.max(1, c)), seconds: n / fmt.sr }
}

test('DEMO-05 실시간 인터랙티브: 입력(OSC) 하나에 앱 안 Pd 소리와 앱 안 Blender 그림이 함께 반응 · 들은 그대로 녹음한 WAV에 그 입력의 소리가 남음 · 같은 입력 → 받기 → 식 그림', async () => {
  test.setTimeout(400_000)
  const N: Record<string, unknown> = {}
  const { page, app, errors } = await launch()
  const tx = createSocket('udp4')
  let touch = 0, sending = true
  const timer = setInterval(() => { if (sending) tx.send(oscFloat('/cw/td/touch', touch), 7414, '127.0.0.1') }, 40)
  try {
    await keepTools(page)
    await startBlank(page)
    await importBlend(app, page, ART('demo-05', 'blender', 'demo-05.blend'))
    await openWork(page, ART('demo-05', 'project', 'demo-05.cw.json'))
    await view(page, '결과')
    await expect(stage(page)).toContainText('demo-05.blend', { timeout: 60_000 })
    await settle(page)
    await view(page, '타임라인'); await expect(tl(page)).toBeVisible()
    await tl(page).getByRole('button', { name: '타임라인 재생' }).first().click()
    await expect.poll(() => page.evaluate(() => !!(globalThis as Any).__cwMusic.transport.report?.pdWasm), { timeout: 30_000 }).toBe(true)
    // 그림: 입력을 따라 공이 부풂(진짜 평가 면적)
    const areaNow = async () => {
      await view(page, '구조')
      await page.getByRole('navigation', { name: '구조 고르기' }).getByRole('button', { name: '내장 Blender · Geometry Nodes' }).click()
      await expect(page.getByRole('status', { name: '3D에서 실제로 계산한 값' })).toContainText('면적', { timeout: 60_000 })
      const a = await areaText(page); await view(page, '결과'); return a
    }
    const areaAt = async (v: number) => { touch = v; await page.waitForTimeout(3000); await settle(page); await page.waitForTimeout(1000); return areaNow() }
    const lo = await areaAt(0)
    const hi = await areaAt(0.9)
    await shot(page, 'demo-05-1-touch-high.png')
    const lo2 = await areaAt(0)
    Object.assign(N, { areaLo: lo, areaHi: hi, areaLo2: lo2 })
    console.log('DEMO-05 area', lo, hi, lo2)
    expect(hi, '입력 0.9 → Swell 0.9 → 공이 큼').toBeGreaterThan(lo * 5)
    expect(lo2).toBeCloseTo(lo, 2)
    // 소리: 재생 중 음악 편집에서 '● 들은 그대로 녹음' — 앞 2초 입력 0(조용) · 뒤 2.5초 입력 0.9
    await view(page, '음악')
    const music = page.getByRole('region', { name: '음악 편집' }); await expect(music).toBeVisible({ timeout: 20_000 })
    if (!(await page.getByRole('button', { name: '들은 그대로 녹음' }).isVisible())) await page.getByRole('button', { name: '음악 더 보기' }).click()
    const wav = join(kit.root, 'demo-05-heard.wav')
    await app.evaluate((_e, p) => { (globalThis as unknown as { __demoSave: string }).__demoSave = p }, wav)
    await page.getByRole('button', { name: '들은 그대로 녹음' }).click()
    await expect(page.getByRole('status', { name: '녹음 중' })).toBeVisible({ timeout: 15_000 })
    await page.waitForTimeout(2000)
    touch = 0.9
    await page.waitForTimeout(2500)
    await shot(page, 'demo-05-2-recording.png')
    await page.getByRole('status', { name: '녹음 중' }).click()
    await expect(page.locator('.music-note')).toContainText('녹음 WAV 내보냄(들은 그대로', { timeout: 30_000 })
    await expect.poll(() => existsSync(wav) && readFileSync(wav).length > 1000, { timeout: 30_000 }).toBe(true)
    await page.waitForTimeout(500)
    const b = readFileSync(wav), all = wavRms(b, 0, 999)
    const quiet = wavRms(b, 0.3, 1.6), loud = wavRms(b, all.seconds - 1.8, all.seconds - 0.2)
    Object.assign(N, { seconds: all.seconds, quietRms: quiet.rms, loudRms: loud.rms, missed: await page.evaluate(() => (globalThis as Any).__cwMusic.transport.missed.length) })
    console.log('DEMO-05', JSON.stringify(N))
    expect(all.seconds).toBeGreaterThan(3.5)
    expect(loud.rms, '입력 0.9 동안 Pd 소리가 녹음에 남음').toBeGreaterThan(0.03)
    expect(quiet.rms, '입력 0 동안은 조용').toBeLessThan(loud.rms / 10)
    expect(N.missed).toBe(0)
    // 원래 길(FIX-TF-01): 같은 입력 → 받기 노드 → 결과 화면의 식 그림 x(예전엔 늘 0)
    await page.getByRole('button', { name: '정지' }).click().catch(() => undefined)
    await openWork(page, ART('demo-05', 'project', 'demo-05-picture.cw.json'))
    await view(page, '결과')
    const picX = async () => { const v = await page.getByTestId('clean-result-canvas').getAttribute('data-picture'); return v ? Number(v.split(',')[0]!.split(':')[2]) : NaN }
    touch = 0.2; await expect.poll(picX, { timeout: 30_000 }).toBeCloseTo(0.2, 2)
    touch = 0.9; await expect.poll(picX, { timeout: 30_000 }).toBeCloseTo(0.9, 2)
    await shot(page, 'demo-05-3-picture.png')
    // 입력이 끊기면 지어내지 않음(0) — 그때 화면에 무엇이 보이나
    sending = false
    await expect.poll(picX, { timeout: 30_000 }).toBe(0)
    N.pictureX = { lo: 0.2, hi: 0.9, stopped: 0 }
    await view(page, '구조')
    await page.getByRole('complementary', { name: '작품 구성' }).getByRole('button', { name: /TouchDesigner에서 받기: touch/ }).click()
    await page.waitForTimeout(1500)
    N.noValueInspector = (await page.getByLabel('Inspector').innerText()).slice(0, 600)
    await shot(page, 'demo-05-4-no-value.png')
    // 12-04 D4 사건(셋째 작품 demo-05-taps): Pd가 손이 0.5를 넘어 올라갈 때마다 bang 하나([s cw_out_tap]) → 받기 노드 사건 연산 counter가 잃지 않고 셈(0..10 → 0..1) → 식 그림 x = 횟수/10
    touch = 0; sending = true
    await openWork(page, ART('demo-05', 'project', 'demo-05-taps.cw.json'))
    await view(page, '타임라인') // 타임라인 단추는 켬/끔(앞에서 켠 채면 한 번 더)
    if (!(await tl(page).waitFor({ state: 'visible', timeout: 3000 }).then(() => true, () => false))) await view(page, '타임라인')
    await expect(tl(page)).toBeVisible({ timeout: 20_000 })
    await tl(page).getByRole('button', { name: '타임라인 재생' }).first().click()
    await expect.poll(() => page.evaluate(() => !!(globalThis as Any).__cwMusic.transport.report?.pdWasm), { timeout: 30_000 }).toBe(true)
    await view(page, '결과')
    await expect.poll(picX, { timeout: 30_000 }).toBeCloseTo(0, 2)
    for (let i = 0; i < 3; i++) { touch = 0.9; await page.waitForTimeout(1200); touch = 0; await page.waitForTimeout(1200) }
    await expect.poll(picX, { timeout: 15_000, message: '손 올림 3번 → bang 3개 → counter 3 → x 0.3' }).toBeCloseTo(0.3, 2)
    await page.waitForTimeout(1500); expect(await picX()).toBeCloseTo(0.3, 2) // 같은 사건을 두 번 세지 않음
    await shot(page, 'demo-05-5-taps.png')
    N.taps = { counted: 3, x: await picX() }
    await view(page, '타임라인'); await tl(page).getByRole('button', { name: '타임라인 멈추기' }).first().click().catch(() => undefined)
    N.errors = errors
    expect(errors).toEqual([])
  } finally { sending = false; clearInterval(timer); tx.close(); dump('demo-05', N); console.log('DEMO-05 end', JSON.stringify(N)); await app.close().catch(() => undefined) }
})
