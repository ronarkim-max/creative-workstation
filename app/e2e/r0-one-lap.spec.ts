/**
 * R0 한 바퀴(CW-ITERATIVE-WHOLE-01 §3 R0 · §9 첫 실질 작업 지시) — e2e(진짜 Chromium의 결과 바퀴·Web Audio·라이브러리 저장소, 외부 프로그램 없음).
 * 조각 시험(PD-03~06 · PK-10 · PK-17)은 단계마다 page.goto로 앱을 다시 켠다. 여기서는 **사람처럼 한 세션에서 이어서**:
 * 결과에서 고르기 → 원인 → 뜯기(상태 담음) → 고쳐 돌려 보기 → (앱 안에서) 다른 작품으로 → 이식(미리 보기·붙이고 잇기) → 실제 소리 →
 * 방법을 도구로 저장·등록 → (앱 안에서) 세 번째 작품에 도구 쓰기 → 실행 취소 → 앱을 다시 켜도 조각·도구가 남음.
 * 등급: e2e-fake가 아닌 브라우저 실제 계산이지만 Blender·TD·Max·Windows 실행본은 없음(real-app 아님).
 */
import { expect, type Page } from '@playwright/test'
import { test } from './fixtures.ts'
import { recordedAtLeast } from './wait.ts'
import { readFile } from 'node:fs/promises'
test.use({ outsideBlender: true }) // BLEND-ALL-01: 이 파일은 따로 설치한 Blender 다리 길을 본다(기본 꺼짐 — 사람이 켠 것과 같게)

const palette = async (page: Page, command: string) => {
  await page.getByRole('button', { name: '명령 검색' }).click()
  await page.getByRole('combobox', { name: '명령 검색' }).fill(command)
  await page.keyboard.press('Enter')
  const dlg = page.getByRole('alertdialog', { name: '저장하지 않은 변경' })
  if (await dlg.isVisible().catch(() => false)) await dlg.getByRole('button', { name: '저장하지 않고 계속' }).click()
}

test('R0 한 바퀴: 한 세션에서 고르기 → 원인 → 뜯기 → 고치기 → 다른 작품에 이식 → 소리 → 도구 → 세 번째 작품 → 실행 취소 → 다시 켜도 남음', async ({ page }) => {
  test.setTimeout(180_000)
  const shot = (name: string) => page.screenshot({ path: `test-results/r0-${name}.png` })

  // 1) 작품 1(A): 결과에서 3D 표면을 직접 고름 → 원인
  await page.goto('/?start=work1')
  await recordedAtLeast(page, 3)
  const c = page.getByTestId('clean-result-canvas'), box = (await c.boundingBox())!, panel = page.getByRole('complementary', { name: '고른 물체' })
  for (const [dx, dy] of [[0, 0], [8, 6], [-9, 7], [6, -10], [-12, -6]]) {
    await page.mouse.click(box.x + box.width / 2 + dx, box.y + box.height * 0.52 + dy)
    if (await panel.isVisible() && /3D 형태의 한 자리/.test(await panel.innerText())) break
  }
  await expect(panel).toContainText('3D 형태의 한 자리')
  await expect(panel.getByRole('list', { name: '3D 형태의 원인' }).locator('li[data-port="push"]')).toContainText('Mapper')
  await shot('1-pick-cause')

  // 2) 뜯기: 위쪽은 잘라 바깥 입력으로, 표면의 그 순간 상태는 담음
  await panel.getByText('어디서 자를까 · 상태 담기').click()
  const cut = panel.locator('details.object-cut')
  for (const name of ['Particles (실제 시뮬레이션)', '결합 발진기(박동)', 'Mapper', 'Sensor/Noise']) await cut.getByRole('checkbox', { name, exact: true }).uncheck()
  await cut.locator('li', { hasText: '3D 형태 (실제 표면 계산)' }).getByRole('checkbox', { name: '그 순간 상태도 담기' }).check()
  await panel.getByRole('button', { name: /^뜯기/ }).click()
  await expect(page.getByRole('status').filter({ hasText: '뜯었어요' })).toBeVisible()

  // 3) 변형: 조각을 펼쳐 법칙(Tension)을 고쳐 돌려 보면 실제 출렁임이 달라짐
  await page.getByRole('button', { name: '라이브러리', exact: true }).click()
  const drawer = page.getByRole('complementary', { name: '라이브러리' })
  await drawer.locator('.library-item').first().click({ button: 'right' })
  await page.getByRole('menuitem', { name: /조각 펼쳐서 고치기/ }).click()
  const bench = page.getByTestId('fragment-bench')
  await bench.getByLabel('3D 형태 (실제 표면 계산) Tension').fill('30')
  await bench.getByRole('button', { name: /^돌려 보기/ }).click()
  await expect(bench.locator('.bench-series[data-what="3D 표면 출렁임"]')).toHaveAttribute('data-same', 'false')
  await shot('2-bench-changed')

  // 4) 다른 작품(B: 바람 → 입자 → 소리)으로 — 앱을 다시 켜지 않고 앱 안에서 바꿈. 라이브러리의 조각은 그대로 있어야 함.
  await palette(page, '입자 → 소리 예제로 시작')
  await page.getByRole('button', { name: '결과', exact: true }).click()
  await recordedAtLeast(page, 2)
  if (!(await drawer.isVisible())) await page.getByRole('button', { name: '라이브러리', exact: true }).click()
  await expect(drawer.locator('.library-item').first()).toBeVisible()
  await drawer.locator('.library-item').first().click({ button: 'right' })
  await page.getByRole('menuitem', { name: /조각 펼쳐서 고치기/ }).click()
  const asm = bench.getByTestId('bench-port')
  await expect(asm).toContainText('작품 B의 결과 화면 기록')
  await asm.getByLabel('Push 받을 곳').selectOption('node-mapper.out')
  await asm.getByLabel('3D 형태 (실제 표면 계산) · Energy 보낼 곳').selectOption('node-audio-fm.mod')
  await asm.getByRole('button', { name: '전체 작품에서 미리 돌려 보기' }).click()
  await expect(bench.getByTestId('bench-port-preview')).toContainText('기준선: A 기록')
  await shot('3-port-preview')
  await asm.getByRole('button', { name: '이렇게 붙이고 잇기' }).click()
  await expect(page.getByRole('status').filter({ hasText: '조각을 붙이고 이었어요' })).toBeVisible()
  await page.getByRole('button', { name: '라이브러리', exact: true }).click()

  // 5) 실제 소리: B의 Web Audio 변조 지수가 숫자로 나옴(붙인 표면이 소리의 원인)
  await page.getByRole('button', { name: '결과', exact: true }).click()
  const stage = page.getByRole('region', { name: '결과 전용 화면' })
  await stage.hover(); await page.getByRole('button', { name: '소리 켜기' }).click()
  const meter = page.getByTestId('audio-plug-meter')
  await expect(meter).toHaveAttribute('data-audio-state', 'sounding')
  await expect.poll(async () => Number.isFinite(Number(await meter.getAttribute('data-audio-index')))).toBe(true)
  await shot('4-b-sound')

  // 6) 방법을 도구로 저장 → 사람이 등록
  await page.getByRole('button', { name: '구조', exact: true }).click()
  await page.getByRole('button', { name: '도구로 저장' }).click()
  await expect(page.getByRole('status').filter({ hasText: '도구로 저장했어요' })).toBeVisible()
  const pick = page.getByLabel('도구 고르기')
  await pick.selectOption({ index: 1 })
  await page.getByRole('button', { name: '등록', exact: true }).click()
  await expect(pick).toContainText('등록됨')

  // 7) 세 번째 작품(C: 처음 예제)에서 도구 쓰기 → 조각은 뜯은 순간 상태에서 → 실행 취소 한 번
  await palette(page, '예제로 시작')
  if (!(await page.locator('.react-flow').isVisible())) await page.getByRole('button', { name: '구조', exact: true }).click()
  const nodes = await page.locator('.react-flow__node').count()
  await page.getByLabel('도구 고르기').selectOption({ index: 1 })
  await page.getByRole('button', { name: '미리 보기', exact: true }).click()
  const pv = page.getByTestId('skill-preview')
  await expect(pv).toHaveAttribute('data-ok', 'true')
  await page.getByRole('button', { name: '이 작품에 쓰기' }).click()
  await expect(page.getByRole('status').filter({ hasText: '도구를 썼어요' })).toBeVisible()
  await expect(page.getByRole('status').filter({ hasText: '조각 1개는 돌기 시작할 때 뜯은 순간 상태를 넣어 봐요' })).toBeVisible() // R0-STATE-FEEDBACK-01(WIP)의 조건부 글 — 단정하지 않음
  await expect(page.locator('.react-flow__node', { hasText: '3D 형태 (실제 표면 계산)' })).toHaveCount(1)
  await shot('5-skill-applied')
  await page.getByRole('button', { name: '실행 취소', exact: true }).click()
  await expect(page.locator('.react-flow__node')).toHaveCount(nodes)

  // 8) 앱을 다시 켜도(새로 고침) 하던 작업을 이어서 할 수 있고, 뜯은 조각과 등록한 도구가 남음
  await page.reload()
  const recover = page.getByRole('alertdialog', { name: '저장하지 않은 작업 복구' })
  await expect(recover).toBeVisible()
  await recover.getByRole('button', { name: '이어서 하기' }).click()
  await page.getByRole('button', { name: '구조', exact: true }).click()
  await expect(page.getByLabel('도구 고르기').locator('option')).toHaveCount(2) // "고르기" 자리 + 등록한 도구
  await expect(page.getByLabel('도구 고르기')).toContainText('등록됨')
  await page.getByRole('button', { name: '결과', exact: true }).click()
  await page.getByRole('button', { name: '라이브러리', exact: true }).click()
  await expect(page.getByRole('complementary', { name: '라이브러리' }).locator('.library-item').first()).toBeVisible()
  await shot('6-after-reload')
})

/**
 * R0 외부 쪽 한 걸음(e2e-fake — 진짜 Chromium의 앱 화면 · **가짜 데스크톱, 진짜 Blender 아님**): 결과의 Blender 그림에서 고른 물체가
 * 다시 찾아 누르는 일 없이 구조 → 뜯기 → 라이브러리 "외부 조각"까지 이어지는가(D → E). R0-PICK-TRACE-01 전에는 "구조에서 보기" 뒤에
 * 사람이 그래프에서 그 물체를 다시 찾아야 했다. 실제 Blender에서의 같은 길은 UNVERIFIED(USER_ACTION_QUEUE UA-20261111-001).
 */
test('R0 외부 한 걸음(가짜 데스크톱): Blender 그림에서 고르기 → 구조에서 보기(그 물체가 골라짐) → 라이브러리로 뜯기 → 외부 조각으로 남음', async ({ page }) => {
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
  await panel.locator('li[data-path="/Front"]').getByRole('button', { name: '세부 수정' }).click()
  const params = page.getByLabel('Front 매개변수')
  await expect(params.locator('strong').first()).toHaveText('/Front') // 다시 찾아 누르지 않음
  await params.getByRole('button', { name: '라이브러리로 뜯기' }).click()
  await expect(params).toContainText('뜯었어요 · Front')
  await page.getByRole('button', { name: '결과', exact: true }).click()
  await page.keyboard.press('Escape') // 고른 물체 패널을 닫아야 라이브러리 서랍이 보임
  await page.getByRole('button', { name: '라이브러리', exact: true }).click()
  const ext = page.getByRole('complementary', { name: '라이브러리' }).getByRole('region', { name: '외부 조각' })
  await expect(ext.getByRole('button', { name: /Front .*Blender 조각/ })).toBeVisible()
  await page.screenshot({ path: 'test-results/r0-ext-fragment.png' })
  expect(await page.evaluate(() => (globalThis as unknown as { __writes: string[] }).__writes)).toEqual([]) // 고르기·보기·뜯기는 Blender에 아무것도 쓰지 않음
})
