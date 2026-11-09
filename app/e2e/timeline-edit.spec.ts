/**
 * TIMELINE-EDIT-01(사용자 2026-11-09 14:3x "새 분기로") 화면 시험(E2 browser-e2e, 진짜 Chromium · TD는 가짜 다리):
 * 시간 막대에서 구간을 골라 "편집" → 구간 시작 순간의 기록된 값에 바꾼 값을 얹어 새 복사본(같은 "이 순간부터 다시" 길) ·
 * 버전 메모 = 구간·그 구간에 기록된 바뀜·바꾼 값(지어내지 않음) · 기록은 그대로 · 원래 TD 값은 건드리지 않음(tdSet 안 부름) ·
 * 실행 취소 = 복사본 지우기, 다시 실행 = 바꾼 값 그대로 다시 만들기 · 버전 나무는 복사본이 실제로 받은 값과 비교.
 */
import { test, expect } from './fixtures.ts'

type Call = [string, { id?: string; ops?: { path: string; pars: { name: string; value: unknown }[] }[]; path?: string | null }]

test('TIMELINE-EDIT-01: 구간을 골라 편집하면 시작 순간 값 + 바꾼 값으로 새 분기 · 메모 · 기록·원래 그대로 · 실행 취소/다시 실행', async ({ page }) => {
  await page.addInitScript(() => {
    const w = globalThis as unknown as { __s?: (s: unknown) => void; __calls: unknown[]; creativeConnections: unknown }
    w.__calls = []
    const no = () => Promise.reject(new Error('not in this test'))
    w.creativeConnections = Object.freeze({
      askLocalAI: no, sendOsc: no, blenderRequest: no,
      startTdPicture: () => Promise.resolve({ status: 'listening', port: 7421 }), stopTdPicture: () => Promise.resolve({ status: 'stopped' }),
      onTdFrame: () => () => undefined, onTdThumb: () => () => undefined,
      onTdStructure: (cb: (s: unknown) => void) => { w.__s = cb; return () => undefined },
      tdView: (x: unknown) => { w.__calls.push(['view', x]); return Promise.resolve({ status: 'sent' }) },
      tdSet: (x: unknown) => { w.__calls.push(['set', x]); return Promise.resolve({ status: 'applied' }) },
      tdBranch: (x: unknown) => { w.__calls.push(['branch', x]); return Promise.resolve({ status: 'applied' }) },
      tdUnbranch: (x: unknown) => { w.__calls.push(['unbranch', x]); return Promise.resolve({ status: 'applied' }) },
    })
  })
  await page.goto('/?start=example')
  await page.getByRole('button', { name: '구조', exact: true }).click()
  const P = (n: string) => `/cw_probe/${n}`
  const snap = (rotate: number, scale: number) => ({ v: 1, root: P('out_picture'), ops: [
    { path: P('out_picture'), name: 'out_picture', type: 'nullTOP', family: 'TOP', x: 200, y: 0, inputs: [P('turn')], refs: [], pars: [] },
    { path: P('turn'), name: 'turn', type: 'transformTOP', family: 'TOP', x: 0, y: 0, inputs: [], refs: [], pars: [
      { name: 'rotate', label: 'Rotate', value: rotate, mode: 'constant' }, { name: 'sx', label: 'Scale X', value: scale, mode: 'constant' },
      { name: 'tx', label: 'Translate X', value: 0, mode: 'expression', expr: 'absTime.seconds' }] },
  ] })
  const send = (s: unknown) => page.evaluate((x) => (globalThis as unknown as { __s: (s: unknown) => void }).__s(x), s)
  await send(snap(3, 1)); await send(snap(7, 1)); await send(snap(10, 2))
  await page.getByRole('navigation', { name: '구조 고르기' }).getByRole('button', { name: /TouchDesigner 실제 구조/ }).click()
  const bar = page.getByLabel('TouchDesigner 시간 기록')
  const calls = () => page.evaluate(() => (globalThis as unknown as { __calls: Call[] }).__calls.filter((c) => c[0] !== 'view'))
  // 구간: 첫 순간(rotate 3)에서 Shift+→ 로 둘째 순간(rotate 7)까지
  const slider = bar.getByRole('slider', { name: '기록된 순간' })
  await slider.focus(); await page.keyboard.press('Home'); await page.keyboard.press('Shift+ArrowRight')
  await expect(bar).toContainText('기록 2개 · 편집하면 시작 순간에서 갈라져요')
  await expect(bar.getByTestId('td-range')).toBeVisible()
  await bar.getByRole('button', { name: '이 구간 편집 · 새 분기로' }).click()
  const editor = bar.getByRole('group', { name: '이 순간 값으로 새 분기' })
  await expect(editor.getByLabel('고칠 단계')).toHaveValue(P('turn')) // 고칠 값이 있는 단계(뿌리 null은 값 없음)
  const rotate = editor.getByRole('spinbutton', { name: 'Rotate 새 값' })
  await expect(rotate).toHaveValue('3') // 구간 시작 순간의 기록된 값
  await expect(editor.getByRole('spinbutton', { name: 'Translate X 새 값' })).toHaveCount(0) // 식은 잠금
  await rotate.fill('90')
  await expect(editor).toContainText('바꿀 값 1개: turn.Rotate')
  await page.screenshot({ path: 'test-results/timeline-edit.png' })
  await editor.getByRole('button', { name: '새 분기 만들기 (값 1개 바꿔서)' }).click()
  await expect(bar).toContainText('복사본을 만들었어요')
  await expect.poll(calls).toHaveLength(1)
  const [kind, sent] = (await calls())[0]!
  expect(kind).toBe('branch') // 원래 값 바꾸기(set)는 부르지 않음 — 원래 작품 그대로
  const turn = sent.ops!.find((o) => o.path === P('turn'))!
  expect(turn.pars.find((p) => p.name === 'rotate')!.value).toBe(90) // 바꾼 값
  expect(turn.pars.find((p) => p.name === 'sx')!.value).toBe(1) // 그 순간의 나머지 값 그대로
  // 버전 메모: 구간·기록 수·그 구간에 기록된 바뀜·바꾼 값
  const list = bar.getByRole('list', { name: 'TD 복사본' })
  await expect(list).toContainText(/메모: 구간 .*–.*기록 2개\)의 시작 순간에서 갈라짐 · 이 구간에 기록된 바뀜: turn\.rotate · 바꾼 값: turn\.Rotate 3 → 90/)
  // 기록은 그대로: 다시 첫 순간을 열면 3
  await slider.focus(); await page.keyboard.press('Home')
  await bar.getByRole('button', { name: '이 순간 편집 · 새 분기로' }).click()
  await expect(editor.getByRole('spinbutton', { name: 'Rotate 새 값' })).toHaveValue('3')
  await editor.getByRole('button', { name: '닫기' }).click()
  // 버전 나무: 복사본이 실제로 받은 값(rotate 90 · sx 1)과 지금 원래(10 · 2)를 비교 → 다른 값 2개, 원래로 가져오기는 90
  await page.getByRole('button', { name: '결과', exact: true }).click()
  await page.getByRole('navigation', { name: '버전 비교' }).getByRole('button', { name: '나무' }).click()
  const td = page.getByRole('region', { name: '버전 나무' }).getByRole('list', { name: 'TouchDesigner 버전' })
  await expect(td.getByRole('button', { name: /부터 다시 · 복사본/ })).toContainText('지금 원래와 다른 값 2개')
  await expect(td).toContainText('바꾼 값: turn.Rotate 3 → 90')
  await td.getByRole('button', { name: '원래로 가져오기…' }).click()
  await expect(td.getByRole('group', { name: '복사본 값을 원래로 가져오기' })).toContainText('지금 10 → 90')
  // 실행 취소 = 복사본 지우기 · 다시 실행 = 바꾼 값 그대로 다시 만듦
  await page.keyboard.press('Escape') // 버전 나무 닫기
  await page.getByRole('button', { name: '구조', exact: true }).click()
  const undoBtn = page.getByRole('button', { name: '실행 취소' })
  await expect(undoBtn).toHaveAttribute('title', /부터 다시 · 값 1개 바꿈 · 구간$/)
  await undoBtn.click()
  await expect.poll(calls).toContainEqual(['unbranch', { id: sent.id }])
  await page.getByRole('button', { name: '다시 실행' }).click()
  await expect.poll(async () => (await calls()).filter((c) => c[0] === 'branch')).toHaveLength(2)
  const again = (await calls()).filter((c) => c[0] === 'branch')[1]![1]
  expect(again.id).toBe(sent.id)
  expect(again.ops!.find((o) => o.path === P('turn'))!.pars.find((p) => p.name === 'rotate')!.value).toBe(90)
  expect((await calls()).some((c) => c[0] === 'set')).toBe(false)
})
