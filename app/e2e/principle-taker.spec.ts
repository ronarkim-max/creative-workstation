/**
 * PK-16 요청 반영(I2 통합 도우미 2026-11-09, PK-16-source-analysis (a)(d)) — 구조 화면 "이 파일의 원리".
 * 가짜 데스크톱의 analyze 답은 진짜 다리 코드가 가짜 SDK에서 낸 답 파일(toe-source.fixture.json · blend-source.fixture.json — python 시험이 다리와 같은지 지킴).
 * TD: 읽기만 한 번 묻고 → 되먹임(정확)·Filter(근사 + 실제 출력과 잰 오차) → [작품에 넣기] → 우리 구조에 식 노드 → 실행 취소 한 번이면 빠짐.
 * Blender: 성장 값 사슬과 함께 "같이 보이지만 원인이라 하지 않음"(애드온 노드)을 숨기지 않음.
 * (b) 분석 사본(PK16-Q1·Q2 2026-11-09 13:59): 가짜 데스크톱의 sourceIntake* — 원본 옆 사본 경로를 보여 주고(앱은 열지 않음), 읽은 뒤 열린 파일이
 * 그 사본임을 디스크 지문으로 확인할 때만 원본 지문을 붙임 · 사본이 저장돼 바뀜/저장 안 한 변경이면 붙이지 않음. 실제 복사·해시는 desktop/source-intake.test.cjs(임시 폴더).
 * 데스크톱에 사본 길이 없는 옛 실행본이면 화면이 그렇다고 말함. 등급: e2e-fake(진짜 Blender·TD 아님 — real-app은 PK-16 보고서 1~9).
 */
import { readFile } from 'node:fs/promises'
import { expect, test } from './fixtures.ts'
test.use({ outsideBlender: true }) // BLEND-ALL-01: 이 파일은 따로 설치한 Blender 다리 길을 본다(기본 꺼짐 — 사람이 켠 것과 같게)

const fixture = async (name: string) => JSON.parse(await readFile(new URL(`../src/loop/${name}`, import.meta.url), 'utf8')) as Record<string, unknown>

test.describe.configure({ timeout: 60000 })

test('TD 네트워크에서 원리 읽기(읽기만) → 되먹임 규칙을 작품에 넣기 → 실행 취소 한 번', async ({ page }) => {
  const toe = await fixture('toe-source.fixture.json')
  await page.addInitScript((toe) => {
    const w = globalThis as unknown as { __cb: Record<string, (x: unknown) => void>; __asks: unknown[]; creativeConnections: unknown }
    w.__cb = {}; w.__asks = []
    const no = () => Promise.reject(new Error('not in this test'))
    const on = (k: string) => (cb: (x: unknown) => void) => { w.__cb[k] = cb; return () => undefined }
    w.creativeConnections = Object.freeze({
      askLocalAI: no, sendOsc: no, blenderRequest: no,
      startTdPicture: () => Promise.resolve({ status: 'listening' }), stopTdPicture: () => Promise.resolve({}), onTdFrame: on('tf'), onTdStructure: on('ts'),
      tdAnalyze: (x: unknown) => { w.__asks.push(x); return Promise.resolve({ status: 'applied', detail: '', data: toe }) },
    })
  }, toe)
  await page.goto('/?start=example')
  const send = (k: string, x: unknown) => page.evaluate(([k, x]) => (globalThis as unknown as { __cb: Record<string, (x: unknown) => void> }).__cb[k as string]!(x), [k, x] as const)
  await send('ts', { v: 1, root: '/project1/out1', ops: [{ path: '/project1/out1', name: 'out1', type: 'nullTOP', family: 'TOP', x: 0, y: 0, inputs: [], refs: [], pars: [] }] })
  await page.getByRole('button', { name: '구조', exact: true }).click()
  await page.getByRole('button', { name: 'TouchDesigner 실제 구조' }).click()
  const box = page.getByTestId('principle-taker')
  await expect(box).toContainText('이 실행본에는 분석 사본 만들기가 없어요')
  await expect(box.getByTestId('source-intake')).toHaveCount(0)
  await box.getByRole('button', { name: /원리 읽기\(읽기만\)/ }).click()
  await expect(box).toContainText('읽은 곳: /project1')
  expect(await page.evaluate(() => (globalThis as unknown as { __asks: unknown[] }).__asks)).toEqual([{}])
  const fb = box.locator('li[data-kind="feedback"]'), filter = box.locator('li[data-kind="filter"]')
  await expect(fb).toHaveAttribute('data-translation', 'exact')
  await expect(fb.locator('code')).toHaveText('clamp((x + (prev * 0.92)), 0, 1)')
  await expect(fb).toContainText('같이 보이지만 원인이라 하지 않음: out1도')
  await expect(filter).toHaveAttribute('data-translation', 'approximate')
  await expect(filter).toContainText('실제 출력과 잰 상대 오차') // 근사를 근사라고, 잰 값과 함께
  await box.getByText('경계 — 다른 곳에서 돌리려면').click()
  await expect(box).toContainText('보호된(개인) COMP: 안을 보지 않음')
  await fb.getByRole('button', { name: '작품에 넣기' }).click()
  await expect(box.getByRole('status')).toContainText('작품에 넣었어요(원본은 그대로')
  await page.screenshot({ path: 'test-results/pk16-principle-td.png' })
  await page.getByRole('button', { name: '우리 구조' }).click()
  const node = page.locator('.react-flow__node', { hasText: 'TD 원리: fb1의 되먹임' })
  await expect(node).toHaveCount(1)
  await page.getByRole('button', { name: '실행 취소' }).click()
  await expect(node).toHaveCount(0)
})

test('Blender 장면에서 원리 읽기: 성장 값 사슬 · 애드온 노드는 원인이라 하지 않음 · 연결 없으면 이유', async ({ page }) => {
  const blend = (await fixture('blend-source.fixture.json')).frame30
  await page.addInitScript((blend) => {
    const w = globalThis as unknown as { __cb: Record<string, (x: unknown) => void>; __n: number; creativeConnections: unknown }
    w.__cb = {}; w.__n = 0
    const no = () => Promise.reject(new Error('not in this test'))
    const on = (k: string) => (cb: (x: unknown) => void) => { w.__cb[k] = cb; return () => undefined }
    w.creativeConnections = Object.freeze({
      askLocalAI: no, sendOsc: no, blenderRequest: no,
      startBlenderPicture: () => Promise.resolve({ status: 'listening' }), stopBlenderPicture: () => Promise.resolve({}), onBlenderFrame: on('bf'), onBlenderStructure: on('bs'),
      blenderAnalyze: () => Promise.resolve(w.__n++ === 0 ? { status: 'not-connected', detail: '' } : { status: 'applied', detail: '', data: blend }),
    })
  }, blend)
  await page.goto('/?start=example')
  const send = (k: string, x: unknown) => page.evaluate(([k, x]) => (globalThis as unknown as { __cb: Record<string, (x: unknown) => void> }).__cb[k as string]!(x), [k, x] as const)
  await send('bs', { v: 1, root: '/Leaf', ops: [{ path: '/Leaf', name: 'Leaf', type: 'MESH', family: 'OBJ', x: 0, y: 0, inputs: [], refs: [], pars: [] }] })
  await page.getByRole('button', { name: '구조', exact: true }).click()
  await page.getByRole('button', { name: 'Blender 실제 구조' }).click()
  const box = page.getByTestId('principle-taker')
  await box.getByRole('button', { name: /원리 읽기\(읽기만\)/ }).click()
  await expect(box.getByRole('status')).toContainText('연결이 없어요')
  await box.getByRole('button', { name: /원리 읽기\(읽기만\)/ }).click()
  const gn = box.locator('li[data-kind="gn-chain"]')
  await expect(gn.locator('code')).toHaveText('min(((1 + t * 24) * 0.02), 1)')
  await expect(gn).toHaveAttribute('data-grade', 'SOURCE_VERIFIED')
  await expect(gn.getByTestId('principle-alternatives')).toContainText('Sverchok Twist')
  await expect(box.locator('li[data-kind="driver"] code')).toHaveText('((sin(((1 + t * 24) / 12)) * 0.5) + 1)')
  await page.screenshot({ path: 'test-results/pk16-principle-blender.png' })
})

// R2-PRINCIPLE-REUSE(2026-11-12): 외부 파일에서 읽은 원리가 한 작품에 갇히지 않는다 — 넣기 → 도구로 저장 → 등록 → **다른 작품**에서 쓰기 → 그 식 노드가 생기고 출처가 남음 → 실행 취소
test('R2 원리 재사용: Blender 드라이버 원리를 작품에 넣고 도구로 저장 → 다른 작품(입자 → 소리)에 쓰기 → 같은 식 노드 · 실행 취소 한 번', async ({ page }) => {
  const blend = (await fixture('blend-source.fixture.json')).frame30
  await page.addInitScript((blend) => {
    const w = globalThis as unknown as { __cb: Record<string, (x: unknown) => void>; creativeConnections: unknown }
    w.__cb = {}
    const no = () => Promise.reject(new Error('not in this test'))
    const on = (k: string) => (cb: (x: unknown) => void) => { w.__cb[k] = cb; return () => undefined }
    w.creativeConnections = Object.freeze({
      askLocalAI: no, sendOsc: no, blenderRequest: no,
      startBlenderPicture: () => Promise.resolve({ status: 'listening' }), stopBlenderPicture: () => Promise.resolve({}), onBlenderFrame: on('bf'), onBlenderStructure: on('bs'),
      blenderAnalyze: () => Promise.resolve({ status: 'applied', detail: '', data: blend }),
    })
  }, blend)
  await page.goto('/?start=example')
  const send = (k: string, x: unknown) => page.evaluate(([k, x]) => (globalThis as unknown as { __cb: Record<string, (x: unknown) => void> }).__cb[k as string]!(x), [k, x] as const)
  await send('bs', { v: 1, root: '/Leaf', ops: [{ path: '/Leaf', name: 'Leaf', type: 'MESH', family: 'OBJ', x: 0, y: 0, inputs: [], refs: [], pars: [] }] })
  await page.getByRole('button', { name: '구조', exact: true }).click()
  await page.getByRole('button', { name: 'Blender 실제 구조' }).click()
  const box = page.getByTestId('principle-taker')
  await box.getByRole('button', { name: /원리 읽기\(읽기만\)/ }).click()
  await box.locator('li[data-kind="driver"]').getByRole('button', { name: '작품에 넣기' }).click()
  await expect(box.getByRole('status')).toContainText('작품에 넣었어요')
  // 도구로 저장 → 사람이 등록
  await page.getByRole('button', { name: '도구로 저장' }).click()
  await expect(page.getByRole('status').filter({ hasText: '도구로 저장했어요' })).toBeVisible()
  const pick = page.getByLabel('도구 고르기')
  await pick.selectOption({ index: 1 })
  await page.getByRole('button', { name: '등록', exact: true }).click()
  await expect(pick).toContainText('등록됨')
  // 다른 작품으로(앱 안에서) → 도구 쓰기
  await page.getByRole('button', { name: '명령 검색' }).click()
  await page.getByRole('combobox', { name: '명령 검색' }).fill('입자 → 소리 예제로 시작')
  await page.keyboard.press('Enter')
  const dlg = page.getByRole('alertdialog', { name: '저장하지 않은 변경' })
  if (await dlg.isVisible().catch(() => false)) await dlg.getByRole('button', { name: '저장하지 않고 계속' }).click()
  await page.getByRole('button', { name: '구조', exact: true }).click()
  await page.getByRole('button', { name: '우리 구조' }).click()
  const nodes = page.getByTestId('structure-canvas').locator('.react-flow__node')
  await expect(nodes.first()).toBeVisible()
  const n0 = await nodes.count()
  await page.getByLabel('도구 고르기').selectOption({ index: 1 })
  await page.getByRole('button', { name: '미리 보기', exact: true }).click()
  await expect(page.getByTestId('skill-preview')).toHaveAttribute('data-ok', 'true')
  await page.getByRole('button', { name: '이 작품에 쓰기' }).click()
  await expect(page.getByRole('status').filter({ hasText: '도구를 썼어요' })).toBeVisible()
  await expect(nodes).toHaveCount(n0 + 1)
  await expect(nodes.filter({ hasText: 'Blender 원리' })).toHaveCount(1)
  await page.screenshot({ path: 'test-results/r2-principle-reuse.png' })
  // 다른 매체로: 그 원리 노드의 출력을 이 작품의 소리(FM 변조 입력)에 잇는다 — 실제 edge.connect, 그러면 실제 소리의 변조 지수가 그 식을 따라 움직인다
  const id = await nodes.filter({ hasText: 'Blender 원리' }).getAttribute('data-id')
  const editor = page.locator('details.connection-editor')
  await editor.locator('summary').click()
  const out = await editor.getByLabel('출력 포트').locator('option').evaluateAll((os, id) => os.map((o) => (o as unknown as { value: string }).value).find((v) => v.startsWith(`${id}/`)), id)
  expect(out, '원리 노드에 이을 수 있는 출력이 있어야 함').toBeTruthy()
  await editor.getByLabel('출력 포트').selectOption(out!)
  await editor.getByLabel('입력 포트').selectOption('node-audio-fm/mod')
  await editor.getByRole('checkbox', { name: '기존 연결 교체' }).check()
  await editor.getByRole('button', { name: '연결', exact: true }).click()
  await expect(page.locator('.edge-list')).toContainText(/Blender 원리.*→ Audio FM \(Mock\)/) // 소리의 변조 입력이 이제 그 원리에서 옴(전의 연결은 교체)
  await page.getByRole('button', { name: '결과', exact: true }).click()
  await page.getByRole('region', { name: '결과 전용 화면' }).hover(); await page.getByRole('button', { name: '소리 켜기' }).click()
  const meter = page.getByTestId('audio-plug-meter')
  await expect(meter).toHaveAttribute('data-audio-state', 'sounding')
  // 정량 대조(R2 반복 4): 그 원리는 ((sin(((1 + t*24)/12))*0.5)+1) = sin(2t + 1/12) — 주기 π초(≈3.14). 실제 소리의 변조 지수가 **그 주기로** 오르내리는지
  // 앱 시간(결과 바퀴가 쌓은 초)과 함께 재서 평균을 위로 지나는 간격으로 확인한다(전의 입자 구동 소리에는 이 주기가 없다).
  const canvas = page.getByTestId('clean-result-canvas')
  const series: [number, number][] = []
  const t0 = Number(await canvas.getAttribute('data-recorded'))
  await expect.poll(async () => {
    const t = Number(await canvas.getAttribute('data-recorded')), v = Number(await meter.getAttribute('data-audio-index'))
    if (Number.isFinite(t) && Number.isFinite(v) && (!series.length || t > series.at(-1)![0])) series.push([t, v])
    return t - t0
  }, { timeout: 30_000, intervals: [80] }).toBeGreaterThan(9)
  const mean = series.reduce((a, [, v]) => a + v, 0) / series.length
  const ups: number[] = []
  for (let i = 1; i < series.length; i++) { const [ta, a] = series[i - 1]!, [tb, b] = series[i]!; if (a < mean && b >= mean) ups.push(ta + (tb - ta) * ((mean - a) / (b - a))) }
  expect(ups.length, `평균을 위로 지난 횟수(표본 ${series.length}개)`).toBeGreaterThanOrEqual(2)
  const period = (ups.at(-1)! - ups[0]!) / (ups.length - 1)
  expect(period, '소리 변조 지수의 주기(초) — 원리 식의 π초').toBeGreaterThan(Math.PI * 0.85)
  expect(period).toBeLessThan(Math.PI * 1.15)
  await page.getByRole('button', { name: '소리 끄기' }).click()
  await page.getByRole('button', { name: '구조', exact: true }).click()
  await page.getByRole('button', { name: '실행 취소', exact: true }).click() // 잇기
  await page.getByRole('button', { name: '실행 취소', exact: true }).click() // 도구 쓰기
  await expect(nodes).toHaveCount(n0)
})

// TEAR-SEPARATE-01(2안, 2026-11-12): 다리가 따로 내보낸 움직임 단계(키프레임 표본)가 "움직임만" 후보로 뜨고, 물체 없이 작품에 들어간다
test('R3 도구 조합: 값 도구(Mapper Amount) + 원리 도구(Blender 드라이버)를 따로 저장·등록 → 다른 작품(입자 → 소리)에 둘 다 쓰기 → 두 효과가 함께 · 실행 취소 두 번으로 차례로 빠짐', async ({ page }) => {
  const blend = (await fixture('blend-source.fixture.json')).frame30
  await page.addInitScript((blend) => {
    const w = globalThis as unknown as { __cb: Record<string, (x: unknown) => void>; creativeConnections: unknown }
    w.__cb = {}
    const no = () => Promise.reject(new Error('not in this test'))
    const on = (k: string) => (cb: (x: unknown) => void) => { w.__cb[k] = cb; return () => undefined }
    w.creativeConnections = Object.freeze({
      askLocalAI: no, sendOsc: no, blenderRequest: no,
      startBlenderPicture: () => Promise.resolve({ status: 'listening' }), stopBlenderPicture: () => Promise.resolve({}), onBlenderFrame: on('bf'), onBlenderStructure: on('bs'),
      blenderAnalyze: () => Promise.resolve({ status: 'applied', detail: '', data: blend }),
    })
  }, blend)
  await page.goto('/?start=example')
  await page.evaluate((x) => (globalThis as unknown as { __cb: Record<string, (x: unknown) => void> }).__cb.bs!(x), { v: 1, root: '/Leaf', ops: [{ path: '/Leaf', name: 'Leaf', type: 'MESH', family: 'OBJ', x: 0, y: 0, inputs: [], refs: [], pars: [] }] })
  await page.getByRole('button', { name: '구조', exact: true }).click()
  const pick = page.getByLabel('도구 고르기')
  // 도구 목록은 새것이 위 — 순서가 아니라 이름으로 고른다
  const choose = async (name: string) => {
    const opt = page.getByLabel('도구 고르기').locator('option', { hasText: name })
    await expect(opt).toHaveCount(1)
    await page.getByLabel('도구 고르기').selectOption((await opt.getAttribute('value'))!)
    return opt
  }
  const register = async (n: number, name: string) => {
    await page.getByRole('button', { name: '도구로 저장' }).click()
    await expect(pick.locator('option')).toHaveCount(n + 1)
    const opt = await choose(name)
    await page.getByRole('button', { name: '등록', exact: true }).click()
    await expect(opt).toContainText('등록됨')
  }
  // 도구 1: 값 바꾸기
  await page.getByRole('button', { name: 'Mapper', exact: true }).first().click()
  const amount = page.getByRole('spinbutton', { name: 'Amount 값' })
  await amount.fill('0.9'); await amount.press('Enter')
  await register(1, 'Amount 변경')
  // 도구 2: 외부 파일에서 읽은 원리 넣기
  await page.getByRole('button', { name: 'Blender 실제 구조' }).click()
  const box = page.getByTestId('principle-taker')
  await box.getByRole('button', { name: /원리 읽기\(읽기만\)/ }).click()
  await box.locator('li[data-kind="driver"]').getByRole('button', { name: /작품에 넣기/ }).click()
  await expect(box.getByRole('status')).toContainText('작품에 넣었어요')
  await register(2, '원리 들여오기')
  // 다른 작품으로
  await page.getByRole('button', { name: '명령 검색' }).click()
  await page.getByRole('combobox', { name: '명령 검색' }).fill('입자 → 소리 예제로 시작')
  await page.keyboard.press('Enter')
  const dlg = page.getByRole('alertdialog', { name: '저장하지 않은 변경' })
  if (await dlg.isVisible().catch(() => false)) await dlg.getByRole('button', { name: '저장하지 않고 계속' }).click()
  await page.getByRole('button', { name: '구조', exact: true }).click()
  await page.getByRole('button', { name: '우리 구조' }).click()
  const nodes = page.getByTestId('structure-canvas').locator('.react-flow__node')
  await expect(nodes.first()).toBeVisible()
  const n0 = await nodes.count()
  await page.getByRole('button', { name: 'Mapper', exact: true }).first().click()
  const before = await amount.inputValue()
  expect(before).not.toBe('0.9')
  const use = async (name: string) => {
    await choose(name)
    await page.getByRole('button', { name: '미리 보기', exact: true }).click()
    await expect(page.getByTestId('skill-preview')).toHaveAttribute('data-ok', 'true')
    await page.getByRole('button', { name: '이 작품에 쓰기' }).click()
  }
  await use('Amount 변경')
  await expect(amount).toHaveValue('0.9')
  await use('원리 들여오기')
  await expect(nodes).toHaveCount(n0 + 1)
  await expect(nodes.filter({ hasText: 'Blender 원리' })).toHaveCount(1)
  await page.getByRole('button', { name: 'Mapper', exact: true }).first().click()
  await expect(amount).toHaveValue('0.9') // 두 도구의 효과가 함께 남아 있음
  const undo = page.getByRole('button', { name: '실행 취소', exact: true })
  await undo.click()
  await expect(nodes).toHaveCount(n0); await expect(amount).toHaveValue('0.9') // 나중 도구만 빠짐
  await undo.click()
  await expect(amount).toHaveValue(before)
})

test('움직임 따로: Blender 구조의 키프레임 움직임 단계 → 원리 후보(근사 · 움직임만) → 작품에 넣기 → 실행 취소', async ({ page }) => {
  const blend = (await fixture('blend-source.fixture.json')).frame30
  await page.addInitScript((blend) => {
    const w = globalThis as unknown as { __cb: Record<string, (x: unknown) => void>; creativeConnections: unknown }
    w.__cb = {}
    const no = () => Promise.reject(new Error('not in this test'))
    const on = (k: string) => (cb: (x: unknown) => void) => { w.__cb[k] = cb; return () => undefined }
    w.creativeConnections = Object.freeze({
      askLocalAI: no, sendOsc: no, blenderRequest: no,
      startBlenderPicture: () => Promise.resolve({ status: 'listening' }), stopBlenderPicture: () => Promise.resolve({}), onBlenderFrame: on('bf'), onBlenderStructure: on('bs'),
      blenderAnalyze: () => Promise.resolve({ status: 'applied', detail: '', data: blend }),
      blenderSet: () => Promise.resolve({ status: 'applied' }),
    })
  }, blend)
  await page.goto('/?start=example')
  const keys = Array.from({ length: 24 }, (_, k) => [1 + 2 * k, Math.round(Math.sin(k / 3) * 1000) / 1000])
  await page.evaluate((s) => (globalThis as unknown as { __cb: Record<string, (x: unknown) => void> }).__cb.bs!(s), { v: 1, root: '/Leaf', ops: [
    { path: '/Leaf/cw_motion', name: 'Leaf motion', type: 'ACTION', family: 'ANIM', x: -220, y: 0, inputs: [], refs: [], pars: [{ name: 'fps', label: 'frames per second', value: 24, mode: 'constant' }, { name: 'location_z', label: 'location[2] keyframes 1-47', value: 0, mode: 'constant', keys }] },
    { path: '/Leaf', name: 'Leaf', type: 'MESH', family: 'OBJ', x: 0, y: 0, inputs: [], refs: ['/Leaf/cw_motion'], pars: [{ name: 'location_x', label: 'Location X', value: 1, mode: 'constant' }] },
  ] })
  await page.getByRole('button', { name: '구조', exact: true }).click()
  const nodes = page.getByTestId('structure-canvas').locator('.react-flow__node'); await expect(nodes.first()).toBeVisible()
  const n0 = await nodes.count()
  await page.getByRole('button', { name: 'Blender 실제 구조' }).click()
  await expect(page.getByTestId('blender-structure-canvas').locator('.react-flow__node', { hasText: 'Leaf motion' })).toHaveCount(1) // 구조에 따로 보임
  // READ-ONLY-HONEST(실제 Blender 11-12): 움직임 단계는 읽기만 — 고칠 수 있는 칸처럼 보이지 않는다(물체 값 칸은 그대로 고칠 수 있음)
  const canvas = page.getByTestId('blender-structure-canvas')
  await canvas.locator('.react-flow__node', { hasText: 'Leaf motion' }).click()
  const pars = page.getByLabel('Leaf motion 매개변수')
  await expect(pars).toContainText('읽기만'); await expect(pars.getByRole('spinbutton')).toHaveCount(0)
  await canvas.locator('.react-flow__node', { hasText: /^OBJ/ }).click()
  await expect(page.getByLabel('Leaf 매개변수', { exact: true }).getByRole('spinbutton')).toHaveCount(1)
  const box = page.getByTestId('principle-taker')
  await box.getByRole('button', { name: /원리 읽기\(읽기만\)/ }).click()
  const motion = box.locator('li[data-kind="keyframes"]')
  await expect(motion).toHaveCount(1)
  await expect(motion).toHaveAttribute('data-translation', 'approximate')
  await expect(motion).toContainText('움직임만'); await expect(motion).toContainText('표본 24개')
  await expect(motion.locator('code')).toContainText('clamp(((t % 1.91667)')
  // EXPR-SHORT(실제 Blender 11-12): 긴 식은 앞부분만 — 전체는 title에
  await expect(motion.locator('code')).toContainText(/… \(전체 \d+자\)$/)
  expect(((await motion.locator('code').getAttribute('title')) ?? '').length).toBeGreaterThan(300)
  await motion.getByRole('button', { name: /작품에 넣기/ }).click()
  await expect(box.getByRole('status')).toContainText('작품에 넣었어요')
  expect(((await box.getByRole('status').textContent()) ?? '').length).toBeLessThan(420)
  await page.getByRole('button', { name: '우리 구조' }).click()
  await expect(nodes).toHaveCount(n0 + 1)
  await page.getByRole('button', { name: '실행 취소', exact: true }).click()
  await expect(nodes).toHaveCount(n0)
})

const SHA = 'a'.repeat(64)
const TD_COPY = 'C:/cw-analysis/garden_copy/garden.cw-analysis-20261109-142005.toe'

test('분석 사본(TD): 원본 고르기 → 원본 옆 사본 경로 보임(앱은 열지 않음) → 읽은 뒤 지문 확인 → 원리 기록에 원본 지문', async ({ page }) => {
  const toe = await fixture('toe-source.fixture.json')
  await page.addInitScript(([toe, SHA, TD_COPY]) => {
    const w = globalThis as unknown as { __cb: Record<string, (x: unknown) => void>; __checks: unknown[]; __picks: number; __list: unknown[]; __openSha: string; creativeConnections: unknown }
    w.__cb = {}; w.__checks = []; w.__picks = 0; w.__list = []; w.__openSha = SHA as string
    const no = () => Promise.reject(new Error('not in this test'))
    const on = (k: string) => (cb: (x: unknown) => void) => { w.__cb[k] = cb; return () => undefined }
    const record = { id: 'rec-1', app: 'touchdesigner', originalPath: 'C:/cw-analysis/garden_copy/garden.toe', originalSha256: SHA, copyPath: TD_COPY, copySha256: SHA, copiedAt: 5, size: 10, originalUnchanged: true }
    w.creativeConnections = Object.freeze({
      askLocalAI: no, sendOsc: no, blenderRequest: no,
      startTdPicture: () => Promise.resolve({ status: 'listening' }), stopTdPicture: () => Promise.resolve({}), onTdFrame: on('tf'), onTdStructure: on('ts'),
      tdAnalyze: () => Promise.resolve({ status: 'applied', detail: '', data: toe }),
      sourceIntakePick: (x: unknown) => { w.__picks++; if (JSON.stringify(x) !== '{"app":"touchdesigner"}') return Promise.resolve({ status: 'rejected' }); /* 렌더러는 필터 종류만 — 경로 없음 */ w.__list = [record]; return Promise.resolve({ status: 'ok', record }) },
      sourceIntakeList: () => Promise.resolve({ status: 'ok', intakes: w.__list }),
      sourceIntakeCheck: (x: { id: string; openPath: string }) => { w.__checks.push(x); return Promise.resolve({ status: 'ok', matches: 'copy', openSha256: w.__openSha, originalShaNow: SHA, record }) },
    })
  }, [toe, SHA, TD_COPY] as const)
  await page.goto('/?start=example')
  const send = (k: string, x: unknown) => page.evaluate(([k, x]) => (globalThis as unknown as { __cb: Record<string, (x: unknown) => void> }).__cb[k as string]!(x), [k, x] as const)
  await send('ts', { v: 1, root: '/project1/out1', ops: [{ path: '/project1/out1', name: 'out1', type: 'nullTOP', family: 'TOP', x: 0, y: 0, inputs: [], refs: [], pars: [] }] })
  await page.getByRole('button', { name: '구조', exact: true }).click()
  await page.getByRole('button', { name: 'TouchDesigner 실제 구조' }).click()
  const box = page.getByTestId('principle-taker')
  await expect(box.getByTestId('source-intake-copy')).toHaveCount(0) // 기록 없음 → 경로 안내 없음
  await box.getByRole('button', { name: '원본 고르기 → 옆에 분석 사본 만들기' }).click()
  await expect(box.getByTestId('source-intake-note')).toContainText('사본을 만들었어요(원본은 그대로')
  await expect(box.getByTestId('source-intake-note')).toContainText('TouchDesigner에서 아래 사본을 직접 여세요')
  await expect(box.getByTestId('source-intake-copy')).toContainText(TD_COPY)
  await expect(box.getByTestId('source-intake-copy')).toContainText('앱은 열지 않아요')
  expect(await page.evaluate(() => (globalThis as unknown as { __picks: number }).__picks)).toBe(1) // 경로를 렌더러가 넘기지 않음(열기 창은 데스크톱)
  await box.getByRole('button', { name: /원리 읽기\(읽기만\)/ }).click()
  const verdict = box.getByTestId('principle-intake')
  await expect(verdict).toHaveAttribute('data-status', 'copy-verified')
  await expect(verdict).toHaveAttribute('data-fingerprint', 'yes')
  await expect(verdict).toContainText('원본 지문 aaaaaaaaaaaa… 붙임')
  expect(await page.evaluate(() => (globalThis as unknown as { __checks: unknown[] }).__checks)).toEqual([{ id: 'rec-1', openPath: TD_COPY }])
  await box.locator('li[data-kind="feedback"]').getByRole('button', { name: '작품에 넣기' }).click()
  await expect(box.getByRole('status').last()).toContainText('원본 지문 aaaaaaaaaaaa…')
  await page.screenshot({ path: 'test-results/pk16-intake-td.png' })
  // 사본이 그 프로그램에서 저장돼 바뀌면: 같은 경로라도 원본 지문을 붙이지 않음
  await page.evaluate(() => { (globalThis as unknown as { __openSha: string }).__openSha = 'c'.repeat(64) })
  await box.getByRole('button', { name: '다시 읽기' }).click()
  await expect(verdict).toHaveAttribute('data-status', 'copy-changed')
  await expect(verdict).toContainText('원본 지문 없음(붙이지 않음)')
  await box.locator('li[data-kind="feedback"]').getByRole('button', { name: '작품에 넣기' }).click()
  await expect(box.getByRole('status').last()).toContainText('원본 지문 없음')
})

test('분석 사본(Blender): 열린 사본에 저장 안 한 변경이 있으면 원본 지문을 붙이지 않음 · 기록에 없는 파일이면 데스크톱에 묻지도 않음', async ({ page }) => {
  const frame = (await fixture('blend-source.fixture.json')).frame30 as { file: Record<string, unknown> }
  const dirty = { ...frame, file: { ...frame.file, dirty: true } }
  const other = { ...frame, file: { ...frame.file, path: 'C:/elsewhere/secret.blend' } }
  await page.addInitScript(([dirty, other, SHA]) => {
    const w = globalThis as unknown as { __cb: Record<string, (x: unknown) => void>; __checks: unknown[]; __n: number; creativeConnections: unknown }
    w.__cb = {}; w.__checks = []; w.__n = 0
    const no = () => Promise.reject(new Error('not in this test'))
    const on = (k: string) => (cb: (x: unknown) => void) => { w.__cb[k] = cb; return () => undefined }
    const record = { id: 'rec-b', app: 'blender', originalPath: 'C:/cw-analysis/garden.blend', originalSha256: SHA, copyPath: 'C:/cw-analysis/garden_copy.blend', copySha256: SHA, copiedAt: 5 }
    w.creativeConnections = Object.freeze({
      askLocalAI: no, sendOsc: no, blenderRequest: no,
      startBlenderPicture: () => Promise.resolve({ status: 'listening' }), stopBlenderPicture: () => Promise.resolve({}), onBlenderFrame: on('bf'), onBlenderStructure: on('bs'),
      blenderAnalyze: () => Promise.resolve({ status: 'applied', detail: '', data: w.__n++ === 0 ? dirty : other }),
      sourceIntakePick: () => Promise.resolve({ status: 'cancelled' }),
      sourceIntakeList: () => Promise.resolve({ status: 'ok', intakes: [record] }),
      sourceIntakeCheck: (x: unknown) => { w.__checks.push(x); return Promise.resolve({ status: 'ok', matches: 'copy', openSha256: SHA, originalShaNow: SHA }) },
    })
  }, [dirty, other, SHA] as const)
  await page.goto('/?start=example')
  const send = (k: string, x: unknown) => page.evaluate(([k, x]) => (globalThis as unknown as { __cb: Record<string, (x: unknown) => void> }).__cb[k as string]!(x), [k, x] as const)
  await send('bs', { v: 1, root: '/Leaf', ops: [{ path: '/Leaf', name: 'Leaf', type: 'MESH', family: 'OBJ', x: 0, y: 0, inputs: [], refs: [], pars: [] }] })
  await page.getByRole('button', { name: '구조', exact: true }).click()
  await page.getByRole('button', { name: 'Blender 실제 구조' }).click()
  const box = page.getByTestId('principle-taker')
  await expect(box.getByTestId('source-intake-copy')).toContainText('이 사본을 Blender에서 직접 여세요')
  await box.getByRole('button', { name: '원본 고르기 → 옆에 분석 사본 만들기' }).click()
  await expect(box.getByTestId('source-intake-note')).toContainText('고르기를 취소했어요')
  await box.getByRole('button', { name: /원리 읽기\(읽기만\)/ }).click()
  const verdict = box.getByTestId('principle-intake')
  await expect(verdict).toHaveAttribute('data-status', 'copy-unsaved-edits')
  await expect(verdict).toContainText('원본 지문 없음(붙이지 않음)')
  await box.getByRole('button', { name: '다시 읽기' }).click()
  await expect(verdict).toHaveAttribute('data-status', 'unknown-origin')
  expect(await page.evaluate(() => (globalThis as unknown as { __checks: unknown[] }).__checks)).toEqual([{ id: 'rec-b', openPath: 'C:/cw-analysis/garden_copy.blend' }]) // 기록에 없는 secret.blend는 데스크톱에 묻지 않음
})
