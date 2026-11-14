import { expect, test } from './fixtures.ts'
import { readFile } from 'node:fs/promises'

test('노드 생성·독립 복제·삭제를 Undo와 파일 왕복으로 보존한다', { tag: '@core' }, async ({ page }) => {
  const errors: string[] = []
  page.on('pageerror', error => errors.push(error.message))
  await page.goto('/?start=example'); await page.getByRole('button', { name: '구조', exact: true }).click()
  await page.getByLabel('추가할 노드 종류').selectOption('mapper')
  await page.getByRole('button', { name: '노드 추가', exact: true }).click()
  await expect(page.locator('.react-flow__node')).toHaveCount(6)
  await expect(page.locator('.react-flow__edge')).toHaveCount(5)
  const amount = page.getByRole('spinbutton', { name: 'Amount 값' })
  await amount.fill('0.8'); await amount.press('Enter')
  await page.getByRole('button', { name: '선택 노드 복제', exact: true }).click()
  await expect(page.locator('.react-flow__node')).toHaveCount(7)
  await expect(amount).toHaveValue('0.8')
  await amount.fill('0.3'); await amount.press('Enter')
  const [download] = await Promise.all([
    page.waitForEvent('download'), page.getByRole('button', { name: /^저장( •)?$/ }).click(),
  ])
  const path = await download.path(); if (!path) throw Error('Missing saved project')
  const bytes = await readFile(path)
  await page.getByRole('button', { name: '선택 노드 삭제', exact: true }).click()
  await expect(page.locator('.react-flow__node')).toHaveCount(6)
  await page.getByRole('button', { name: '실행 취소', exact: true }).click()
  await expect(page.locator('.react-flow__node')).toHaveCount(7)
  await page.getByRole('button', { name: '다시 실행', exact: true }).click()
  await expect(page.locator('.react-flow__node')).toHaveCount(6)
  await page.getByLabel('작품 파일 열기').setInputFiles({ name: 'nodes.json', mimeType: 'application/json', buffer: bytes })
  await page.getByRole('alertdialog', { name: '저장하지 않은 변경' }).getByRole('button', { name: '저장하지 않고 계속' }).click() // 저장 뒤 지웠으니 묻는다(PROJECT-RECOVERY-01)
  await expect(page.locator('.react-flow__node')).toHaveCount(7)
  await expect(page.locator('.react-flow__edge')).toHaveCount(5)
  await expect(page.getByRole('button', { name: '실행 취소', exact: true })).toBeDisabled()
  await expect(page.getByRole('alert')).toHaveCount(0)
  await page.setViewportSize({ width: 390, height: 844 })
  await expect.poll(() => page.evaluate('document.documentElement.scrollWidth <= innerWidth')).toBe(true)
  await expect(page.getByRole('button', { name: '노드 추가', exact: true })).toBeVisible()
  await expect(page.getByRole('alert')).toHaveCount(0)
  await expect(page.locator('.react-flow__node')).toHaveCount(7)
  await page.screenshot({ path: 'test-results/node-tools-mobile.png', fullPage: true })
  expect(errors).toEqual([])
})

test('구조 화면: 선을 눌러 고르고 Backspace로 끊으면 실행 취소로 돌아오고, 노드는 같이 지워지지 않는다', async ({ page }) => {
  await page.goto('/?start=example'); await page.getByRole('button', { name: '구조', exact: true }).click()
  const edges = page.locator('.react-flow__edge'), nodes = page.locator('.react-flow__node')
  await expect(edges.first()).toBeAttached() // 그래프가 그려진 뒤에 센다(느린 기계에서 0으로 세던 경쟁)
  const e0 = await edges.count(), n0 = await nodes.count()
  expect(e0).toBeGreaterThan(0)
  // 눌리는 범위가 굵은지: 투명 눌림 선이 32px
  const hit = page.locator('.react-flow__edge-interaction').first()
  await expect(hit).toHaveAttribute('stroke-width', '32')
  await nodes.first().click() // 노드를 먼저 골라 둔다 — 선 삭제가 이 노드를 같이 지우면 안 됨
  // 실제 마우스로: 화면 안에서 맨 위에 보이는 선의 가운데를 찾아 누른다
  const spot = await page.evaluate(`(() => {
    for (const el of document.querySelectorAll('.react-flow__edge-interaction')) {
      const m = el.getPointAtLength(el.getTotalLength() / 2), c = el.getScreenCTM(); if (!c) continue
      const x = m.x * c.a + c.e, y = m.y * c.d + c.f
      if (x < 0 || y < 0 || x > innerWidth || y > innerHeight) continue
      if (document.elementFromPoint(x, y) === el) return { x, y, id: el.closest('.react-flow__edge')?.getAttribute('data-id') }
    }
    return null
  })()`) as { x: number; y: number; id: string } | null
  expect(spot).not.toBeNull()
  await page.mouse.click(spot!.x, spot!.y)
  await expect(page.locator(`.react-flow__edge[data-id="${spot!.id}"]`)).toHaveClass(/selected/)
  await page.keyboard.press('Backspace')
  await expect(edges).toHaveCount(e0 - 1)
  await expect(nodes).toHaveCount(n0)
  await page.getByRole('button', { name: '실행 취소', exact: true }).click()
  await expect(edges).toHaveCount(e0)
})

test('EDGE-VCV 선 색: 선은 보내는 단자의 종류 색을 따른다(단자 글자와 같은 색)', async ({ page }) => {
  await page.goto('/?start=example'); await page.getByRole('button', { name: '구조', exact: true }).click()
  const edge = page.locator('.react-flow__edge[data-id="edge-sensor-mapper"]')
  await expect(edge).toHaveClass(/edge-domain-control/)
  const [line, label] = await page.evaluate(`(() => {
    const path = document.querySelector('.react-flow__edge[data-id="edge-sensor-mapper"] .react-flow__edge-path')
    const small = document.querySelector('.port-row[data-domain="control"] small')
    return [getComputedStyle(path).stroke, small ? getComputedStyle(small).color : null]
  })()`) as [string, string | null]
  expect(label).not.toBeNull()
  expect(line).toBe(label)
  await expect(page.locator('.react-flow__edge.edge-domain-image')).not.toHaveCount(0)
})

test('EDGE-VCV: 꽂힌 선의 끝을 집어 빈 곳에 놓으면 빠지고(실행 취소로 돌아옴), 다른 입력에 꽂으면 옮겨진다', async ({ page }) => {
  await page.goto('/?start=example'); await page.getByRole('button', { name: '구조', exact: true }).click()
  const edges = page.locator('.react-flow__edge')
  const edge = page.locator('.react-flow__edge[data-id="edge-sensor-mapper"]')
  await expect(edge).toHaveCount(1) // 그래프가 그려진 뒤에 센다(느린 기계에서 0으로 세던 경쟁 — 묶인 앱 시험에서 드러남)
  const e0 = await edges.count()
  const plugAt = async () => {
    const b = await edge.locator('.react-flow__edgeupdater-target').boundingBox()
    expect(b).not.toBeNull()
    return { x: b!.x + b!.width / 2, y: b!.y + b!.height / 2 }
  }
  const pane = await page.getByTestId('structure-canvas').boundingBox()
  // 1) 빈 곳에 놓기 = 빼기
  let p = await plugAt()
  await page.mouse.move(p.x, p.y); await page.mouse.down()
  await page.mouse.move(p.x + 40, p.y + 40, { steps: 5 }); await page.mouse.move(pane!.x + 30, pane!.y + pane!.height - 30, { steps: 10 }); await page.mouse.up()
  await expect(edges).toHaveCount(e0 - 1)
  await page.getByRole('button', { name: '실행 취소', exact: true }).click()
  await expect(edges).toHaveCount(e0)
  // 2) 다른 입력에 꽂기 = 옮기기(선 수 그대로, 그 입력으로)
  const other = await page.evaluate(`(() => {
    const h = document.querySelector('.react-flow__node[data-id="node-audio-fm"] .react-flow__handle.target[data-handleid="motion"]')
    if (!h) return null
    const r = h.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2, node: h.closest('.react-flow__node').getAttribute('data-id'), port: h.getAttribute('data-handleid') }
  })()`) as { x: number; y: number; node: string; port: string } | null
  expect(other).not.toBeNull()
  p = await plugAt()
  await page.mouse.move(p.x, p.y); await page.mouse.down()
  await page.mouse.move(p.x + 30, p.y + 30, { steps: 5 }); await page.mouse.move(other!.x, other!.y, { steps: 10 }); await page.mouse.up()
  await expect(edge).toHaveCount(0) // 옛 선은 빠지고
  await expect(edges).toHaveCount(e0) // 새 자리에 하나(선 수 그대로)
  await expect(page.locator('.edge-list li[data-edge-id="edge-sensor-mapper"]')).toHaveCount(0)
  await expect(page.locator('.edge-list')).toContainText('Sensor/Noise · Signal → Audio FM (Mock) · Motion') // 사람이 읽는 이름(EDGE-LIST-TEXT)
  await page.getByRole('button', { name: '실행 취소', exact: true }).click()
  await expect(edge).toHaveCount(1) // 한 번에 되돌아옴
  // 3) 종류가 다른 입력(그림)에도 옮겨 꽂을 수 있다(실행 안 되는 구조도 남기고 고칠 수 있게 — 판정이 이유를 말함). 찬 입력이면 교체.
  //    한 번의 실행 취소로 옮긴 선과 교체된 선이 둘 다 돌아온다.
  const wrong = await page.evaluate(`(() => {
    const h = document.querySelector('.react-flow__node[data-id="node-result"] .react-flow__handle.target[data-handleid="image"]')
    if (!h) return null
    const r = h.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }
  })()`) as { x: number; y: number } | null
  expect(wrong).not.toBeNull()
  p = await plugAt()
  await page.mouse.move(p.x, p.y); await page.mouse.down()
  await page.mouse.move(p.x + 30, p.y + 30, { steps: 5 }); await page.mouse.move(wrong!.x, wrong!.y, { steps: 10 }); await page.mouse.up()
  await expect(edge).toHaveCount(0)
  await expect(page.getByText('Sensor/Noise → Result: 서로 다른 종류')).toBeVisible()
  await expect(page.locator('.react-flow__edge[data-id="edge-particle-result"]')).toHaveCount(0) // 찬 입력 → 교체
  await page.getByRole('button', { name: '실행 취소', exact: true }).click()
  await expect(edge).toHaveCount(1)
  await expect(page.locator('.react-flow__edge[data-id="edge-particle-result"]')).toHaveCount(1)
  await expect(edges).toHaveCount(e0)
  // 4) Ctrl+끌기 = 복제: 원래 선은 그대로, 같은 곳에서 새 선이 하나 더(실행 취소 한 번에 빠짐). 빈 곳에 놓으면 아무 일 없음.
  p = await plugAt()
  await page.keyboard.down('Control')
  await page.mouse.move(p.x, p.y); await page.mouse.down()
  await page.mouse.move(p.x + 30, p.y + 30, { steps: 5 }); await page.mouse.move(other!.x, other!.y, { steps: 10 }); await page.mouse.up()
  await page.keyboard.up('Control')
  await expect(edge).toHaveCount(1)
  await expect(edges).toHaveCount(e0 + 1)
  await page.getByRole('button', { name: '실행 취소', exact: true }).click()
  await expect(edges).toHaveCount(e0)
  p = await plugAt()
  await page.keyboard.down('Control')
  await page.mouse.move(p.x, p.y); await page.mouse.down()
  await page.mouse.move(p.x + 40, p.y + 40, { steps: 5 }); await page.mouse.move(pane!.x + 30, pane!.y + pane!.height - 30, { steps: 10 }); await page.mouse.up()
  await page.keyboard.up('Control')
  await expect(edge).toHaveCount(1)
  await expect(edges).toHaveCount(e0)
})

test('UX-MULTISELECT: 작품 목록에서 Shift+클릭 범위·Ctrl+클릭 더하기/빼기·Ctrl+A, Delete로 함께 지우고 실행 취소 한 번에 돌아온다', async ({ page }) => {
  await page.goto('/?start=example'); await page.getByRole('button', { name: '구조', exact: true }).click()
  const list = page.getByRole('complementary', { name: '작품 구성' })
  const item = (name: string) => list.getByRole('button', { name, exact: true })
  const pressed = async () => (await list.getByRole('button').evaluateAll((els) => els.filter((e) => e.getAttribute('aria-pressed') === 'true').map((e) => e.textContent)))
  await item('Mapper').click()
  await item('Particle Motion (Mock)').click({ modifiers: ['Shift'] })
  expect(await pressed()).toEqual(['Mapper', 'Audio FM (Mock)', 'Particle Motion (Mock)'])
  await item('Audio FM (Mock)').click({ modifiers: ['Control'] })
  expect(await pressed()).toEqual(['Mapper', 'Particle Motion (Mock)'])
  await expect(list).toContainText('2개 고름')
  await expect(page.locator('.react-flow__node.selected')).toHaveCount(2) // 구조 화면에도 둘 다 표시
  const n0 = await page.locator('.react-flow__node').count()
  await page.keyboard.press('Delete')
  await expect(page.locator('.react-flow__node')).toHaveCount(n0 - 2)
  await page.getByRole('button', { name: '실행 취소', exact: true }).click()
  await expect(page.locator('.react-flow__node')).toHaveCount(n0)
  await item('Result').click(); await page.keyboard.press('Control+a')
  expect((await pressed()).length).toBe(await list.getByRole('button').count())
})

test('NODE-ADD-OVERLAP·NODE-REVEAL(real-app): 노드 추가는 다른 노드를 덮지 않고, 화면 밖이면 그 노드로 옮겨 보여 준다', async ({ page }) => {
  await page.goto('/?start=example'); await page.getByRole('button', { name: '구조', exact: true }).click()
  const canvas = page.getByTestId('structure-canvas'), nodes = canvas.locator('.react-flow__node')
  await expect(nodes.first()).toBeVisible() // 그래프가 그려진 뒤에 센다
  const n0 = await nodes.count()
  await page.getByRole('button', { name: '노드 추가' }).click()
  await expect(nodes).toHaveCount(n0 + 1)
  const fresh = canvas.locator('.react-flow__node.selected')
  await expect(fresh).toHaveCount(1)
  await expect.poll(async () => { const c = (await canvas.boundingBox())!, b = (await fresh.boundingBox())!; return b.y >= c.y - 1 && b.y + b.height <= c.y + c.height + 1 && b.x >= c.x - 1 && b.x + b.width <= c.x + c.width + 1 }).toBe(true)
  const boxes = await nodes.evaluateAll((els) => els.map((e) => { const r = e.getBoundingClientRect(); return { sel: e.classList.contains('selected'), l: r.left, t: r.top, r: r.right, b: r.bottom } }))
  const me = boxes.find((b) => b.sel)!
  for (const o of boxes.filter((b) => !b.sel)) expect(me.l < o.r && me.r > o.l && me.t < o.b && me.b > o.t, '새 노드가 다른 노드와 겹치지 않음').toBe(false)
})

test('CW-703 식 노드: 더하고 · 틀린 식은 적용 못 함(이유) · 맞는 식 적용 → 실행 취소로 원래 식', async ({ page }) => {
  await page.goto('/?start=example'); await page.getByRole('button', { name: '구조', exact: true }).click()
  await page.getByLabel('추가할 노드 종류').selectOption('expr')
  await page.getByRole('button', { name: '노드 추가', exact: true }).click()
  const code = page.getByRole('textbox', { name: '식' })
  await expect(code).toHaveValue('x')
  await code.fill('x + eval(1)')
  await expect(page.getByTestId('code-problem')).toContainText('모르는 이름 "eval"')
  await expect(page.getByRole('button', { name: '식 적용' })).toBeDisabled()
  await code.fill('x * (1 + sin(t * 3))')
  await page.getByRole('button', { name: '식 적용' }).click()
  await expect(code).toHaveValue('x * (1 + sin(t * 3))')
  await page.getByRole('button', { name: '실행 취소', exact: true }).click()
  await expect(page.getByRole('textbox', { name: '식' })).toHaveValue('x')
})

test('CW-605/606·PD-10 도구: 방금 한 변경(Mapper Amount) 저장 → 격리 시험 통과 → 사람이 등록 → 역할에 다른 Mapper(고른 것 먼저) → 쓰기 → 실행 취소 → 값 고치면 새 판(다시 등록) → 휴지통·되살리기', async ({ page }) => {
  await page.goto('/?start=example'); await page.getByRole('button', { name: '구조', exact: true }).click()
  await page.getByRole('button', { name: 'Mapper', exact: true }).first().click()
  const amount = page.getByRole('spinbutton', { name: 'Amount 값' })
  await amount.fill('0.9'); await amount.press('Enter')
  await page.getByRole('button', { name: '도구로 저장' }).click()
  const pick = page.getByLabel('도구 고르기')
  await expect(pick.locator('option')).toHaveCount(2)
  await pick.selectOption({ index: 1 })
  await expect(pick).toContainText('시험 통과 · 등록 전')
  await expect(page.getByRole('button', { name: '이 작품에 쓰기' })).toBeDisabled()
  await page.getByRole('button', { name: '등록', exact: true }).click()
  await expect(pick).toContainText('등록됨')
  // 다른 Mapper를 하나 더하고(Amount 0.6) 그 노드에 도구를 쓰면 0.9가 됨
  await page.getByLabel('추가할 노드 종류').selectOption('mapper')
  await page.getByRole('button', { name: '노드 추가', exact: true }).click()
  await expect(amount).toHaveValue('0.6')
  const role = page.getByLabel('도구 역할 $1에 쓸 노드')
  await expect(role.locator('option')).toHaveCount(2) // Mapper 두 개 — 이름이 아니라 모양(종류·값)으로
  await expect(role.locator('option').first()).toHaveText(/Mapper/)
  await page.getByRole('button', { name: '이 작품에 쓰기' }).click()
  await expect(amount).toHaveValue('0.9')
  await page.getByRole('button', { name: '실행 취소', exact: true }).click()
  await expect(amount).toHaveValue('0.6')
  // 고치기: 기록한 값을 0.4로 → 새 판(다시 시험 통과 · 등록 전), 이미 쓴 작품은 그대로
  const v = page.getByLabel('도구 값 $1.amount')
  await v.fill('0.4'); await v.blur()
  await expect(pick).toContainText('시험 통과 · 등록 전')
  await page.getByRole('button', { name: '등록', exact: true }).click()
  await page.getByRole('button', { name: '이 작품에 쓰기' }).click()
  await expect(amount).toHaveValue('0.4')
  // 휴지통 → 되살리기
  await page.getByRole('button', { name: '휴지통으로' }).click()
  await expect(pick).toHaveCount(0) // 쓸 수 있는 도구가 없으면 고르기 칸도 없음
  await page.getByRole('button', { name: '휴지통 1' }).click()
  await page.getByRole('list', { name: '도구 휴지통' }).getByRole('button', { name: '되살리기' }).click()
  await expect(pick.locator('option')).toHaveCount(2)
  // 찾는 길: 고른 Mapper에 맞는 도구가 바로 보이고, 이름으로 찾기에서 없는 이름이면 목록에서 빠짐
  await expect(page.getByLabel('고른 노드에 맞는 도구')).toContainText('Amount')
  await page.getByLabel('도구 찾기').fill('없는이름')
  await pick.selectOption('')
  await expect(pick.locator('option')).toHaveCount(1)
  await page.setViewportSize({ width: 390, height: 844 })
  await expect.poll(() => page.evaluate('document.documentElement.scrollWidth <= innerWidth')).toBe(true)
})
