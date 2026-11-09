/**
 * PK-16 요청 반영(I2 통합 도우미 2026-11-09, PK-16-source-analysis (a)(d)) — 구조 화면 "이 파일의 원리".
 * 가짜 데스크톱의 analyze 답은 진짜 다리 코드가 가짜 SDK에서 낸 답 파일(toe-source.fixture.json · blend-source.fixture.json — python 시험이 다리와 같은지 지킴).
 * TD: 읽기만 한 번 묻고 → 되먹임(정확)·Filter(근사 + 실제 출력과 잰 오차) → [작품에 넣기] → 우리 구조에 식 노드 → 실행 취소 한 번이면 빠짐.
 * Blender: 성장 값 사슬과 함께 "같이 보이지만 원인이라 하지 않음"(애드온 노드)을 숨기지 않음.
 * 사본 만들기(PK16-Q1·Q2 답 전)는 없음 — 화면이 그렇다고 말함. 등급: e2e-fake(진짜 Blender·TD 아님 — real-app은 PK-16 보고서 1~9).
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
  await expect(box).toContainText('분석 사본은 아직 앱이 만들지 않아요')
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
