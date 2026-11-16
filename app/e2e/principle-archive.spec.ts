/**
 * ARCHIVE-RESTORE-01(사용자 결정 2026-11-16 14:5x · 요청표 28 · CW-1002) — 원리 기록이 가득일 때 화면 길 끝까지.
 * 라이브러리에 원리 기록 200개(가득)를 미리 둠 → TD 원리 하나를 작품에 넣기 → 가장 오래된 것이 **보관 칸으로**(지우지 않음, 그렇다고 말함) →
 * 도구 자리 "원리 보관 1" → 되살리기(가득이라 맞바꿈 — 보관 칸엔 다음으로 오래된 것) → 다시 열기(새로 고침)에도 보관 칸 그대로 →
 * 완전히 지우기는 한 번 더 확인해야 지워짐. TD 답은 principle-taker.spec과 같은 가짜 다리(진짜 다리 코드가 낸 답 파일). 등급: e2e-fake.
 */
import { readFile } from 'node:fs/promises'
import { expect, test } from './fixtures.ts'

test.describe.configure({ timeout: 90000 })

const rec = (i: number) => ({
  principleId: `seed-${i}`, claim: `미리 둔 원리 ${i}`, adapterVersion: 't1', rightsAndLicenses: '시험', lastRevalidatedAt: i, sourceArtifactHash: null,
  prerequisites: [], applicability: [], counterexamples: [], alternativeExplanations: [], linkedFragmentIds: [], linkedSkillRevisions: [], linkedGeneratorIds: [],
  mathOrAlgorithm: null, evidence: [{ operation: 'read', grade: 'SOURCE_VERIFIED' }], origin: { app: 'touchdesigner', file: 'seed.toe', kind: 'feedback', where: {} },
})

test('원리 기록 가득 → 보관 칸으로 옮김 → 되살리기(맞바꿈) → 다시 열어도 그대로 → 완전히 지우기는 확인 뒤에만', async ({ page }) => {
  const toe = JSON.parse(await readFile(new URL('../src/loop/toe-source.fixture.json', import.meta.url), 'utf8')) as Record<string, unknown>
  const lib = JSON.stringify({ version: 1, items: [], externals: [], principles: Array.from({ length: 200 }, (_, i) => rec(i)) })
  await page.addInitScript(([toe, lib]) => {
    const w = globalThis as unknown as { __cb: Record<string, (x: unknown) => void>; creativeConnections: unknown; localStorage: Storage }
    if (!w.localStorage.getItem('cw.library.v1')) w.localStorage.setItem('cw.library.v1', lib as string)
    w.__cb = {}
    const no = () => Promise.reject(new Error('not in this test'))
    const on = (k: string) => (cb: (x: unknown) => void) => { w.__cb[k] = cb; return () => undefined }
    w.creativeConnections = Object.freeze({
      askLocalAI: no, sendOsc: no, blenderRequest: no,
      startTdPicture: () => Promise.resolve({ status: 'listening' }), stopTdPicture: () => Promise.resolve({}), onTdFrame: on('tf'), onTdStructure: on('ts'),
      tdAnalyze: () => Promise.resolve({ status: 'applied', detail: '', data: toe }),
    })
  }, [toe, lib] as const)
  await page.goto('/?start=example')
  await page.evaluate((x) => (globalThis as unknown as { __cb: Record<string, (x: unknown) => void> }).__cb.ts!(x), { v: 1, root: '/project1/out1', ops: [{ path: '/project1/out1', name: 'out1', type: 'nullTOP', family: 'TOP', x: 0, y: 0, inputs: [], refs: [], pars: [] }] })
  await page.getByRole('button', { name: '구조', exact: true }).click()
  const tools = page.getByRole('region', { name: '도구' })
  await expect(tools.getByRole('button', { name: /원리 보관/ })).toHaveCount(0) // 아직 보관된 것 없음 — 평소 화면 그대로
  await page.getByRole('button', { name: 'TouchDesigner 실제 구조' }).click()
  const box = page.getByTestId('principle-taker')
  await box.getByRole('button', { name: /원리 읽기\(읽기만\)/ }).click()
  await box.locator('li[data-kind="feedback"]').getByRole('button', { name: '작품에 넣기' }).click()
  await expect(page.getByText(/보관 칸으로 옮겼어요\(지우지 않음.*미리 둔 원리 0/)).toBeVisible() // 무엇을 옮겼는지 이름으로
  const open = tools.getByRole('button', { name: '원리 보관 1' })
  await open.click()
  const list = tools.getByRole('list', { name: '원리 보관 칸' })
  await expect(list.getByRole('listitem')).toHaveCount(1)
  await expect(list).toContainText('미리 둔 원리 0')
  await list.getByRole('button', { name: '되살리기' }).click()
  await expect(page.getByText(/맞바꿨어요/)).toBeVisible() // 가득이라 다음으로 오래된 것과 맞바꿈
  await expect(list).toContainText('미리 둔 원리 1'); await expect(list).not.toContainText('미리 둔 원리 0')
  // 다시 열기: 보관 칸이 저장돼 남음
  // 작품 쪽 자동 저장은 바뀐 뒤 0.8초 기다렸다 씀 — 빨리 다시 열면 복구 물음이 없을 수 있어 그 기록이 생길 때까지 기다림(시험 순서 맞춤 · 제품 동작 그대로)
  await expect.poll(() => page.evaluate(() => !!localStorage.getItem('cw.autosave.v1'))).toBe(true)
  await page.reload()
  // 작품에 원리를 넣었으니 복구 물음이 뜸(작품 쪽 — 라이브러리와 따로) · 이어서 하기
  await page.getByRole('alertdialog', { name: '저장하지 않은 작업 복구' }).getByRole('button', { name: '이어서 하기' }).click()
  await page.getByRole('button', { name: '구조', exact: true }).click()
  await tools.getByRole('button', { name: '원리 보관 1' }).click()
  await expect(list).toContainText('미리 둔 원리 1')
  // 영구 삭제는 확인 뒤에만
  await list.getByRole('button', { name: '완전히 지우기' }).click()
  await expect(list.getByRole('alert')).toHaveText('정말 지울까요? 되돌릴 수 없어요')
  await list.getByRole('button', { name: '그만두기' }).click()
  await expect(list.getByRole('listitem')).toHaveCount(1)
  await list.getByRole('button', { name: '완전히 지우기' }).click()
  await list.getByRole('button', { name: '정말 지우기' }).click()
  await expect(tools.getByRole('button', { name: /원리 보관/ })).toHaveCount(0)
})
