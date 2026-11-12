import { test, expect } from './fixtures.ts'
import { appRuns, recordedAtLeast } from './wait.ts'
import { dragPick, tearSomething } from './loop-helpers.ts'

// 버전 나무 · 이것만 가져오기 · 시간 막대 · 복사본 값 · 합치기 — 예전 loop.spec.ts(2776줄)를 주제별로 나눈 것 중 하나(시험 내용·이름 그대로, STRUCT-WIRING-01)

test('버전 나무: 원래 작품에서 갈라진 버전, 그 버전에서 다시 갈라진 버전이 가지로 보이고, 바뀐 값 수가 보이며, 누르면 그 버전으로 간다', async ({ page }) => {
  await page.goto('/?start=example')
  const stage = page.getByRole('region', { name: '결과 전용 화면' })
  await recordedAtLeast(page, 2.5)
  const library = page.getByRole('complementary', { name: '라이브러리' })
  const restartFirst = async () => {
    await page.keyboard.press('Escape')
    await stage.focus(); await page.keyboard.press('l')
    await library.locator('.library-item').first().click({ button: 'right' })
    await page.getByRole('menuitem', { name: '여기서부터 다시 (새 버전)' }).click()
    await expect(page.getByRole('status').filter({ hasText: '새 버전' }).last()).toBeVisible()
  }
  // 1) 원래 작품에서 뜯고 → 다시(버전 1)
  await tearSomething(page); await restartFirst()
  const bar = page.getByRole('navigation', { name: '버전 비교' })
  // 버전 1에서 값 하나 바꾸기
  await bar.getByRole('button', { name: '다시', exact: true }).click()
  await page.getByRole('button', { name: '구조', exact: true }).click()
  await page.getByRole('button', { name: 'Mapper', exact: true }).click()
  const amount = page.getByRole('spinbutton', { name: 'Amount 값' })
  await amount.fill('0.15'); await amount.press('Enter')
  await page.getByRole('button', { name: '결과', exact: true }).click()
  // 2) 버전 1을 보면서 뜯고 → 다시(버전 2, 버전 1의 가지)
  if (await library.isVisible()) await library.getByRole('button', { name: '라이브러리 닫기' }).click()
  await appRuns(page, 1.5)
  await tearSomething(page); await restartFirst()
  await bar.getByRole('button', { name: '나무' }).click()
  const tree = page.getByRole('region', { name: '버전 나무' })
  await expect(tree).toBeVisible()
  const root = tree.locator('.version-tree-root > li')
  await expect(root.locator('> ul > li')).toHaveCount(1) // 원래 작품 아래 가지 1개(버전 1)
  const v1 = root.locator('> ul > li').first()
  await expect(v1.locator('> .version-node')).toContainText('값 1개')
  await expect(v1.locator('> ul > li')).toHaveCount(1) // 버전 1 아래 가지 1개(버전 2)
  await expect(v1.locator('> ul > li > .version-node')).toHaveAttribute('aria-current', 'true') // 지금 보는 것
  await page.screenshot({ path: 'test-results/version-tree.png' })
  // 누르면 그 버전으로: 원래 작품
  await tree.getByRole('button', { name: /^원래 작품 · 우리 구조/ }).click()
  await expect(bar.getByRole('button', { name: '원래' })).toHaveAttribute('aria-pressed', 'true')
  await expect(tree.getByRole('button', { name: /^원래 작품 · 우리 구조/ })).toHaveAttribute('aria-current', 'true')
  // 버전 1로
  await v1.locator('> .version-node').click()
  await expect(v1.locator('> .version-node')).toHaveAttribute('aria-current', 'true')
  await tree.getByRole('button', { name: '버전 나무 닫기' }).click()
  await expect(tree).toHaveCount(0)
})

test('이것만 가져오기(결과에서): 버전에서 물체를 고르면 그 물체를 만드는 규칙에서 바꾼 값만 보이고, 원래 작품으로 가져오며(원래에서도 바뀌었으면 한 번 더 확인), 원래에서 실행 취소된다', async ({ page }) => {
  await page.goto('/?start=example')
  const stage = page.getByRole('region', { name: '결과 전용 화면' })
  await recordedAtLeast(page, 2.5)
  await tearSomething(page)
  await page.keyboard.press('Escape')
  await stage.focus(); await page.keyboard.press('l')
  const library = page.getByRole('complementary', { name: '라이브러리' })
  await library.locator('.library-item').first().click({ button: 'right' })
  await page.getByRole('menuitem', { name: '여기서부터 다시 (새 버전)' }).click()
  const bar = page.getByRole('navigation', { name: '버전 비교' })
  await bar.getByRole('button', { name: '다시', exact: true }).click()
  if (await library.isVisible()) await library.getByRole('button', { name: '라이브러리 닫기' }).click()
  // 버전에서 Mapper Amount 0.6 → 0.15
  const amount = page.getByRole('spinbutton', { name: 'Amount 값' })
  await page.getByRole('button', { name: '구조', exact: true }).click()
  await page.getByRole('button', { name: 'Mapper', exact: true }).click()
  await amount.fill('0.15'); await amount.press('Enter')
  // 원래 작품에서도 그새 같은 값을 0.3으로 바꿔 둠
  await page.getByRole('button', { name: 'A 원본' }).click()
  await amount.fill('0.3'); await amount.press('Enter')
  await page.getByRole('button', { name: 'B 실험' }).click()
  await page.getByRole('button', { name: '결과', exact: true }).click()
  // 버전 화면에서 물체 고르기 → 가져오기 칸
  await appRuns(page, 0.8)
  await dragPick(page)
  const panel = page.getByRole('complementary', { name: '고른 물체' })
  const bringBox = panel.getByRole('region', { name: '원래 작품으로 이것만 가져오기' })
  await expect(bringBox).toContainText('Mapper · Amount')
  await expect(bringBox).toContainText('0.600 → 0.150')
  await page.screenshot({ path: 'test-results/bring-only-this.png' })
  await bringBox.getByRole('button', { name: /원래 작품으로 가져오기 \(1개\)/ }).click()
  await expect(bringBox.getByRole('status')).toContainText('원래 작품에서도 그새 바뀐 값이 있어요: Mapper · Amount')
  await bringBox.getByRole('button', { name: '그래도 가져오기' }).click()
  await expect(bringBox.getByRole('status')).toContainText('원래 작품으로 가져왔어요 · 1개')
  // 원래 작품에 0.15, 실행 취소 → 0.3
  await panel.getByRole('button', { name: '고르기 지우기' }).click()
  await bar.getByRole('button', { name: '원래' }).click()
  await page.getByRole('button', { name: '구조', exact: true }).click()
  await page.getByRole('button', { name: 'Mapper', exact: true }).click()
  await expect(amount).toHaveValue('0.15')
  await expect(page.getByRole('button', { name: '실행 취소' })).toHaveAttribute('title', /이것만 가져오기: Amount/)
  await page.getByRole('button', { name: '실행 취소' }).click()
  await expect(amount).toHaveValue('0.3')
})

test('TIMELINE-UP(사용자 2026-11-06): 구조 화면 시간 막대를 확대·옮기기·전체로, 확대해도 순간을 집을 수 있다', async ({ page }) => {
  await page.addInitScript(() => {
    const w = globalThis as unknown as { __s?: (s: unknown) => void; creativeConnections: unknown }
    const no = () => Promise.reject(new Error('not in this test'))
    w.creativeConnections = Object.freeze({
      askLocalAI: no, sendOsc: no, blenderRequest: no,
      startTdPicture: () => Promise.resolve({ status: 'listening', port: 7421 }), stopTdPicture: () => Promise.resolve({ status: 'stopped' }),
      onTdFrame: () => () => undefined, onTdThumb: () => () => undefined,
      onTdStructure: (cb: (s: unknown) => void) => { w.__s = cb; return () => undefined },
      tdBranch: () => Promise.resolve({ status: 'applied' }), tdUnbranch: () => Promise.resolve({ status: 'applied' }),
    })
  })
  await page.goto('/?start=example')
  await page.getByRole('button', { name: '구조', exact: true }).click()
  const snap = (rotate: number) => ({ v: 1, root: '/cw_probe/out_picture', ops: [
    { path: '/cw_probe/out_picture', name: 'out_picture', type: 'nullTOP', family: 'TOP', x: 200, y: 0, inputs: ['/cw_probe/turn'], refs: [], pars: [] },
    { path: '/cw_probe/turn', name: 'turn', type: 'transformTOP', family: 'TOP', x: 0, y: 0, inputs: [], refs: [], pars: [{ name: 'rotate', label: 'Rotate', value: rotate, mode: 'constant' }] },
  ] })
  for (let k = 0; k < 6; k++) { await page.evaluate((x) => (globalThis as unknown as { __s: (s: unknown) => void }).__s(x), snap(k)); await page.waitForTimeout(150) }
  await page.getByRole('navigation', { name: '구조 고르기' }).getByRole('button', { name: /TouchDesigner 실제 구조/ }).click()
  const bar = page.getByLabel('TouchDesigner 시간 기록'), zoomBox = bar.getByRole('group', { name: '시간 막대 확대' })
  await expect(bar.locator('.td-tick')).toHaveCount(6)
  // TIMELINE-HAND: 앱이 하지 않은 변화(TD에서 rotate를 바꿈) 5번이 따로 보이고, 무엇이 바뀌었는지 말한다
  await expect(bar.locator('.td-mark-hand')).toHaveCount(5)
  await expect(bar.locator('.td-mark-hand').first()).toHaveAttribute('title', /TouchDesigner에서 바뀜 · turn\.rotate/)
  await expect(zoomBox.getByRole('button', { name: '전체' })).toBeDisabled()
  const slider = bar.getByRole('slider', { name: '기록된 순간' })
  await slider.focus()
  for (let k = 0; k < 5; k++) await page.keyboard.press('+') // 지금(오른쪽 끝) 쪽으로 크게
  await expect(zoomBox).toContainText('배')
  expect(await bar.locator('.td-tick').count()).toBeLessThan(6) // 오래된 순간은 구간 밖
  await zoomBox.getByRole('button', { name: '앞으로 옮기기' }).click()
  await expect(zoomBox.getByRole('button', { name: '뒤로 옮기기' })).toBeEnabled()
  // 확대한 채로 막대를 누르면 보이는 구간 안의 순간을 고른다
  const box = await slider.boundingBox()
  await page.mouse.click(box!.x + 2, box!.y + box!.height / 2)
  await expect(bar).toContainText('초 전')
  await page.keyboard.press('0')
  await expect(bar.locator('.td-tick')).toHaveCount(6)
  await expect(zoomBox.getByRole('button', { name: '전체' })).toBeDisabled()
})

test('버전 나무에 TD 복사본: 우리 버전이 없어도 나무가 열리고, TD 원래 → 복사본 가지에 지금과 다른 값 수가 보이며, 눌러서 결과 화면을 복사본 ↔ 원래로 바꾼다', async ({ page }) => {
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
      tdBranch: (x: unknown) => { w.__calls.push(['branch', x]); return Promise.resolve({ status: 'applied' }) },
      tdUnbranch: (x: unknown) => { w.__calls.push(['unbranch', x]); return Promise.resolve({ status: 'applied' }) },
    })
  })
  await page.goto('/?start=example')
  await page.getByRole('button', { name: '구조', exact: true }).click()
  const P = (n: string) => `/cw_probe/${n}`
  const snap = (rotate: number, scale: number) => ({ v: 1, root: P('out_picture'), ops: [
    { path: P('out_picture'), name: 'out_picture', type: 'nullTOP', family: 'TOP', x: 200, y: 0, inputs: [P('turn')], refs: [], pars: [] },
    { path: P('turn'), name: 'turn', type: 'transformTOP', family: 'TOP', x: 0, y: 0, inputs: [], refs: [], pars: [{ name: 'rotate', label: 'Rotate', value: rotate, mode: 'constant' }, { name: 'sx', label: 'Scale X', value: scale, mode: 'constant' }] },
  ] })
  const send = (s: unknown) => page.evaluate((x) => (globalThis as unknown as { __s: (s: unknown) => void }).__s(x), s)
  await send(snap(3, 1)); await send(snap(10, 2))
  await page.getByRole('navigation', { name: '구조 고르기' }).getByRole('button', { name: /TouchDesigner 실제 구조/ }).click()
  const time = page.getByLabel('TouchDesigner 시간 기록')
  await time.getByRole('slider', { name: '기록된 순간' }).focus(); await page.keyboard.press('Home')
  await time.getByRole('button', { name: '이 순간부터 다시 · 복사본으로' }).click()
  await expect(time).toContainText('복사본을 만들었어요')
  const sentId = await page.evaluate(() => ((globalThis as unknown as { __calls: [string, { id: string }][] }).__calls.find((c) => c[0] === 'branch')![1].id))
  await page.getByRole('button', { name: '결과', exact: true }).click()
  const bar = page.getByRole('navigation', { name: '버전 비교' })
  await expect(bar.getByRole('button', { name: '다시', exact: true })).toBeDisabled() // 우리 버전은 없음
  await bar.getByRole('button', { name: '나무' }).click()
  const td = page.getByRole('region', { name: '버전 나무' }).getByRole('list', { name: 'TouchDesigner 버전' })
  const copy = td.getByRole('button', { name: /부터 다시 · 복사본/ })
  await expect(copy).toContainText('지금 원래와 다른 값 2개') // rotate 3→10, Scale X 1→2
  await expect(td.getByRole('button', { name: /TouchDesigner 원래 작품/ })).toHaveAttribute('aria-current', 'true')
  await page.screenshot({ path: 'test-results/version-tree-td.png' })
  const views = () => page.evaluate(() => (globalThis as unknown as { __calls: [string, { path?: string | null }][] }).__calls.filter((c) => c[0] === 'view').map((c) => c[1].path))
  await copy.click()
  await expect.poll(async () => (await views()).at(-1)).toBe(`/cw_versions/v_${sentId}/out_picture`)
  await expect(copy).toHaveAttribute('aria-current', 'true')
  await td.getByRole('button', { name: /TouchDesigner 원래 작품/ }).click()
  await expect.poll(async () => (await views()).at(-1)).toBe(null)
  // COPY-DELETE(사용자 2026-11-06): 앱에서 복사본 지우기 → 실행 취소로 같은 id·같은 순간으로 되살림
  const calls = () => page.evaluate(() => (globalThis as unknown as { __calls: [string, { id?: string; ops?: unknown[] }][] }).__calls.filter((c) => c[0] !== 'view'))
  await td.getByRole('button', { name: '복사본 지우기' }).click()
  await expect.poll(async () => (await calls()).at(-1)).toEqual(['unbranch', { id: sentId }])
  await expect(copy).toHaveCount(0)
  await expect(page.getByRole('status').filter({ hasText: '복사본을 지웠어요' })).toBeVisible() // 목록 자리가 사라져도 결과는 앱 알림으로
  await page.keyboard.press('Control+z')
  await expect.poll(async () => (await calls()).at(-1)?.[0]).toBe('branch')
  const again = (await calls()).at(-1)![1]
  expect(again.id).toBe(sentId)
  expect(again.ops).toEqual((await calls()).find((c) => c[0] === 'branch')![1].ops)
  await expect(page.getByRole('region', { name: '버전 나무' }).getByRole('button', { name: /부터 다시 · 복사본/ })).toHaveCount(1) // 되살아나 나무에 다시
})

test('EXT-ADOPT-Q 복사본 값을 원래로: 그 순간 값 중 고른 것만 원래 TD로(바꾸기 전 값 = expect, 적용 확인), 실행 취소로 되돌림', async ({ page }) => {
  await page.addInitScript(() => {
    const w = globalThis as unknown as { __s?: (s: unknown) => void; __calls: unknown[]; creativeConnections: unknown }
    w.__calls = []
    const no = () => Promise.reject(new Error('not in this test'))
    w.creativeConnections = Object.freeze({
      askLocalAI: no, sendOsc: no, blenderRequest: no,
      startTdPicture: () => Promise.resolve({ status: 'listening', port: 7421 }), stopTdPicture: () => Promise.resolve({ status: 'stopped' }),
      onTdFrame: () => () => undefined, onTdThumb: () => () => undefined,
      onTdStructure: (cb: (s: unknown) => void) => { w.__s = cb; return () => undefined },
      tdView: () => Promise.resolve({ status: 'sent' }),
      tdBranch: () => Promise.resolve({ status: 'applied' }),
      tdSet: (x: unknown) => { w.__calls.push(['set', x]); return Promise.resolve({ status: 'applied', detail: '' }) },
    })
  })
  await page.goto('/?start=example')
  await page.getByRole('button', { name: '구조', exact: true }).click()
  const P = (n: string) => `/cw_probe/${n}`
  const snap = (rotate: number, scale: number) => ({ v: 1, root: P('out_picture'), ops: [
    { path: P('out_picture'), name: 'out_picture', type: 'nullTOP', family: 'TOP', x: 200, y: 0, inputs: [P('turn')], refs: [], pars: [] },
    { path: P('turn'), name: 'turn', type: 'transformTOP', family: 'TOP', x: 0, y: 0, inputs: [], refs: [], pars: [{ name: 'rotate', label: 'Rotate', value: rotate, mode: 'constant' }, { name: 'sx', label: 'Scale X', value: scale, mode: 'constant' }] },
  ] })
  const send = (s: unknown) => page.evaluate((x) => (globalThis as unknown as { __s: (s: unknown) => void }).__s(x), s)
  await send(snap(3, 1)); await send(snap(10, 2))
  await page.getByRole('navigation', { name: '구조 고르기' }).getByRole('button', { name: /TouchDesigner 실제 구조/ }).click()
  const time = page.getByLabel('TouchDesigner 시간 기록')
  await time.getByRole('slider', { name: '기록된 순간' }).focus(); await page.keyboard.press('Home')
  await time.getByRole('button', { name: '이 순간부터 다시 · 복사본으로' }).click()
  await page.getByRole('button', { name: '결과', exact: true }).click()
  await page.getByRole('navigation', { name: '버전 비교' }).getByRole('button', { name: '나무' }).click()
  const tree = page.getByRole('region', { name: '버전 나무' })
  await tree.getByRole('button', { name: '원래로 가져오기…' }).click()
  const box = tree.getByRole('group', { name: '복사본 값을 원래로 가져오기' })
  await expect(box).toContainText('turn · Rotate 지금 10 → 3')
  await box.getByRole('checkbox', { name: /Scale X/ }).uncheck()
  await page.screenshot({ path: 'test-results/ext-adopt.png' })
  await box.getByRole('button', { name: '고른 값 원래로 (1개)' }).click()
  await expect(box.getByRole('status')).toContainText('turn · Rotate → 3')
  const sets = () => page.evaluate(() => (globalThis as unknown as { __calls: [string, unknown][] }).__calls.filter((c) => c[0] === 'set').map((c) => c[1]))
  expect(await sets()).toEqual([{ path: P('turn'), par: 'rotate', value: 3, confirm: true, expect: 10 }])
  await page.getByRole('button', { name: '구조', exact: true }).click()
  await page.getByRole('button', { name: '실행 취소', exact: true }).click()
  await expect.poll(async () => (await sets()).at(-1)).toEqual({ path: P('turn'), par: 'rotate', value: 10, confirm: true, expect: 3 })
})

test('pull 병합: 버전 나무에서 "원래로 합치기" → 버전에서만 바뀐 값은 골라져 있고 둘 다 바뀐 값은 충돌(기본 원래 유지)로 나란히, 합치면 원래 작품에 실행 취소 1번', async ({ page }) => {
  await page.goto('/?start=example'); await page.getByRole('button', { name: '구조', exact: true }).click(); await page.getByRole('button', { name: 'Mapper', exact: true }).click()
  await page.getByRole('button', { name: '원본 보호 실험 만들기' }).click()
  const amount = page.getByRole('spinbutton', { name: 'Amount 값' })
  await page.getByLabel('Inspector').getByText('상세 매개변수', { exact: true }).click()
  const offset = page.getByRole('spinbutton', { name: 'Offset 값' })
  // 버전(B): Amount 0.9, Offset 0.4 · 원래(A): Offset -0.2
  await amount.fill('0.9'); await amount.press('Enter'); await offset.fill('0.4'); await offset.press('Enter')
  const rename = page.getByRole('textbox', { name: '노드 이름' }); await rename.fill('바람 세기'); await rename.press('Tab') // Q-11: 이름도 합쳐진다
  await page.getByRole('button', { name: 'A 원본', exact: true }).click()
  await page.getByRole('button', { name: 'Mapper', exact: true }).click()
  await offset.fill('-0.2'); await offset.press('Enter')
  await page.getByRole('button', { name: '결과', exact: true }).click()
  await page.getByRole('navigation', { name: '버전 비교' }).getByRole('button', { name: '나무' }).click()
  await page.getByRole('button', { name: /원래 작품으로 합치기: 실험/ }).click()
  const panel = page.getByRole('dialog', { name: '원래 작품으로 합치기' })
  await expect(panel.getByRole('checkbox', { name: /값 · 바람 세기 · Amount/ })).toBeChecked() // 값 이름은 버전 쪽 이름으로 보임
  const clash = panel.getByRole('group', { name: '충돌: 바람 세기 · Offset' })
  await expect(clash.getByRole('radio', { name: /원래 유지 -0.200/ })).toBeChecked()
  await expect(clash.getByRole('radio', { name: /버전 것으로 0.400/ })).not.toBeChecked()
  await expect(panel.getByRole('checkbox', { name: /이름 · Mapper → 바람 세기/ })).toBeChecked()
  await page.screenshot({ path: 'test-results/merge-panel.png' })
  await panel.getByRole('button', { name: '원래 작품으로 합치기 (2개)' }).click()
  await expect(page.getByRole('status').filter({ hasText: '원래 작품으로 합쳤어요 · 2개' })).toBeVisible()
  await page.getByRole('button', { name: '구조', exact: true }).click()
  await page.getByRole('button', { name: 'A 원본', exact: true }).click()
  await page.getByRole('button', { name: '바람 세기', exact: true }).click()
  await expect(amount).toHaveValue('0.9'); await expect(offset).toHaveValue('-0.2')
  await expect(page.getByRole('button', { name: '실행 취소', exact: true })).toHaveAttribute('title', /합치기: 실험/)
  await page.getByRole('button', { name: '실행 취소', exact: true }).click()
  await expect(amount).toHaveValue('0.6')
})
