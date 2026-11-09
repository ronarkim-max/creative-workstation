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
