import { test, expect } from './fixtures.ts'
import { timersPass } from './wait.ts'

/** 결과 화면 도구가 입력 없이 숨는 시간(app/src/app/auto-hide.ts useAutoHide 기본값). */
const HIDE_DELAY_MS = 2000

test('결과는 연속 출력, 구조와 나란히는 편집 상태를 보존한다', { tag: '@core' }, async ({ page }) => {
  await page.goto('/?start=example')
  const stage=page.getByRole('region',{name:'결과 전용 화면'}), editor=page.locator('.editor-workspace')
  await expect(stage).toBeVisible(); await expect(editor).not.toBeVisible()
  await expect(page.getByLabel('작품 구성',{exact:true})).not.toBeVisible()
  await expect(page.getByLabel('Inspector',{exact:true})).not.toBeVisible()
  await expect(page.getByLabel('AI에게 요청할 변경')).not.toBeVisible()
  await expect(page.getByRole('slider',{name:'미리보기 시간'})).toHaveCount(0)
  await page.getByRole('button',{name:'구조',exact:true}).click()
  await expect(stage).not.toBeVisible();await expect(editor).toBeVisible()
  await expect(editor.locator('canvas')).toHaveCount(0)
  await expect(editor.locator('[data-slot=particles],[data-slot=audio]')).toHaveCount(0)
  await expect(page.getByRole('button',{name:'실행 취소',exact:true})).toBeDisabled()
  await page.getByLabel('AI에게 요청할 변경').fill('보기 전환에도 보존')
  await page.getByRole('button',{name:'Mapper',exact:true}).click()
  const amount=page.getByRole('spinbutton',{name:'Amount 값'});await amount.fill('0.8');await amount.press('Enter')
  await page.getByRole('button',{name:'속성 패널 분리'}).click()
  await page.getByRole('button',{name:'결과',exact:true}).click()
  await expect(page.getByRole('region',{name:'속성',exact:true})).toBeVisible()
  await page.getByRole('button',{name:'나란히',exact:true}).click()
  await expect(stage).toBeVisible();await expect(editor).toBeVisible()
  await expect(amount).toHaveValue('0.8');await expect(page.getByLabel('AI에게 요청할 변경')).toHaveValue('보기 전환에도 보존')
  await page.getByRole('button',{name:'실행 취소',exact:true}).click();await expect(amount).toHaveValue('0.6')
  await page.getByRole('button',{name:'속성 패널 복귀'}).click()
  await page.screenshot({path:'test-results/views-split.png'})
  await page.getByRole('button',{name:'결과',exact:true}).click();await page.screenshot({path:'test-results/views-result.png'})
})

test('하단 매뉴얼은 클릭·키보드 선택 설명과 실제 목차를 제공한다', async ({page})=>{
  await page.goto('/?start=example')
  const manual=page.getByLabel('매뉴얼',{exact:true})
  await expect(manual).toBeVisible()
  // 처음엔 접혀 있고(구조 넓게 2안), 열면 다시 켜도 열린 채
  await expect(manual.getByRole('button',{name:'ⓘ 매뉴얼'})).toHaveAttribute('aria-expanded','false')
  await manual.getByRole('button',{name:'ⓘ 매뉴얼'}).click()
  await page.reload()
  await expect(manual.getByRole('button',{name:'ⓘ 매뉴얼'})).toHaveAttribute('aria-expanded','true')
  await page.getByRole('button',{name:'구조',exact:true}).click()
  await expect(manual.locator('article')).toHaveAttribute('data-manual-id','structure')
  await page.getByRole('button',{name:'노드 추가',exact:true}).focus()
  await expect(manual.locator('article')).toHaveAttribute('data-manual-id','nodes')
  await page.getByRole('button',{name:'FM 음색 AI 조정',exact:true}).focus()
  await expect(manual.locator('article')).toHaveAttribute('data-manual-id','ai')
  await manual.getByRole('button',{name:'전체 매뉴얼'}).click()
  await expect(manual.getByRole('navigation',{name:'매뉴얼 목차'}).getByRole('button')).toHaveCount(19) // 2026-11-07: 실제 구조·라이브러리 항목 더함 · 2026-11-14(CW-008): 글로 쓴 규칙·조각 작업대·도구·Max 파일 더함
  await manual.getByRole('button',{name:'외부 연동',exact:true}).click()
  await expect(manual).toContainText('수신 여부는 확인하지 않습니다')
  await page.screenshot({path:'test-results/views-manual.png'})
  await page.setViewportSize({width:390,height:844})
  for(const name of ['결과','구조','나란히']) {
    await page.getByRole('button',{name,exact:true}).click()
    expect(await page.evaluate('document.querySelector(".workstation").scrollWidth<=innerWidth && document.querySelector(".workstation").scrollHeight<=innerHeight+1')).toBe(true)
    await expect(manual).toBeVisible()
  }
})

test('결과 도구는 켜고 끌 수 있고 같은 초안·속성·Undo를 유지한다', async ({page})=>{
 await page.goto('/?start=example')
 const canvas=page.getByTestId('clean-result-canvas')
 const initial=await canvas.evaluate((el:{toDataURL:()=>string})=>el.toDataURL())
 await expect.poll(()=>canvas.evaluate((el:{toDataURL:()=>string})=>el.toDataURL())).not.toBe(initial)
 await expect(page.locator('.stage-transport')).toHaveCount(0)
 await page.getByRole('button',{name:'작품 목록 도구 전환'}).click()
 await page.getByRole('button',{name:'Mapper',exact:true}).click()
 await page.getByRole('button',{name:'속성 도구 전환'}).click()
 const amount=page.getByRole('spinbutton',{name:'Amount 값'})
 await amount.fill('0.8');await amount.press('Enter')
 await page.getByRole('button',{name:'속성 도구 전환'}).click();await expect(amount).not.toBeVisible()
 await page.getByRole('button',{name:'AI 요청 도구 전환'}).click()
 const draft=page.getByLabel('AI에게 요청할 변경');await draft.fill('서랍을 닫아도 보존')
 await page.getByRole('button',{name:'도구 서랍 닫기'}).click();await expect(draft).not.toBeVisible()
 await page.getByRole('button',{name:'AI 요청 도구 전환'}).click();await expect(draft).toHaveValue('서랍을 닫아도 보존')
 await page.getByRole('button',{name:'구조',exact:true}).click();await expect(amount).toHaveValue('0.8')
 await page.getByRole('button',{name:'실행 취소',exact:true}).click();await expect(amount).toHaveValue('0.6')
 await page.getByRole('button',{name:'속성 패널 분리'}).click()
 await page.getByRole('button',{name:'결과',exact:true}).click()
 await expect(amount).toBeVisible();await expect(page.locator('[data-panel-id=inspector]')).toHaveClass(/floating/)
 await page.getByRole('button',{name:'속성 패널 복귀'}).click();await expect(amount).not.toBeVisible()
 await page.getByRole('button',{name:'속성 도구 전환'}).click();await expect(amount).toHaveValue('0.6')
 await page.getByRole('button',{name:'속성 패널 분리'}).click();await page.getByRole('button',{name:'도구 서랍 닫기'}).click();await expect(amount).toBeVisible()
 await page.getByRole('button',{name:'구조',exact:true}).click();await page.getByRole('button',{name:'속성 패널 복귀'}).click();await expect(amount).toBeVisible()
 await expect(page.getByRole('alert')).toHaveCount(0)
})

test('결과 화면 몰입(E4-RESULT-Q 2안): 가만히 있으면 도구가 사라지고, 움직이거나 키를 누르면 나타나며, 열린 창·입력 중엔 계속, "도구 계속 보이기"로 끌 수 있다', async ({ page }) => {
  await page.addInitScript(() => { try { if (!globalThis.sessionStorage.getItem('t')) { globalThis.sessionStorage.setItem('t', '1'); globalThis.localStorage.setItem('cw.keepTools.v1', '0') } } catch { /* */ } })
  await page.goto('/?start=example')
  const main = page.locator('main.workstation')
  await expect(main).toHaveAttribute('data-chrome', 'on')
  await expect(main).toHaveAttribute('data-chrome', 'off', { timeout: 4000 }) // 2초 가만히
  await expect(page.locator('.workspace-viewbar')).toHaveCSS('opacity', '0')
  await page.screenshot({ path: 'test-results/result-immersive-idle.png' })
  await page.mouse.move(700, 400); await page.mouse.move(720, 410)
  await expect(main).toHaveAttribute('data-chrome', 'on')
  await expect(page.locator('.workspace-viewbar')).toHaveCSS('opacity', '1')
  await page.screenshot({ path: 'test-results/result-immersive-active.png' })
  // 글자 입력 중엔 숨지 않는다
  await page.getByPlaceholder(/말로 고르기/).focus()
  await timersPass(page, HIDE_DELAY_MS + 600) // "숨지 않음" 확인 — 없음을 보려면 앱의 숨기기 시간(2초)을 넘겨 기다려야 함(조건 기다림 불가)
  await expect(main).toHaveAttribute('data-chrome', 'on')
  await page.getByPlaceholder(/말로 고르기/).blur()
  // 키보드만으로도 나타난다
  await expect(main).toHaveAttribute('data-chrome', 'off', { timeout: 4000 })
  await page.keyboard.press('Shift')
  await expect(main).toHaveAttribute('data-chrome', 'on')
  // 도구 계속 보이기 → 다시 켜도 계속
  await page.getByRole('button', { name: '도구 계속 보이기' }).click()
  await page.reload()
  await timersPass(page, HIDE_DELAY_MS + 600) // "숨지 않음" 확인 — 없음을 보려면 앱의 숨기기 시간(2초)을 넘겨 기다려야 함(조건 기다림 불가)
  await expect(main).toHaveAttribute('data-chrome', 'on')
  await expect(page.getByRole('button', { name: '도구 계속 보이기' })).toHaveAttribute('aria-pressed', 'true')
  // 위 띠가 두 줄로 넘어가도(Windows 글꼴·배율) 보기 탭과 겹치지 않고, 그림은 맨 위부터 (Codex Windows 확인 관찰 2026-11-04)
  await page.addStyleTag({ content: '.workspace-toolbar *{font-size:22px!important}' })
  // PD-11: 위 띠와 보기 탭이 한 줄(보기 탭이 위 띠 안) — 글자가 커져도 보기 탭이 위 띠 밖으로 넘쳐 겹치지 않는다
  const box = await page.evaluate(() => { const q = (s: string) => (globalThis as unknown as { document: { querySelector(s: string): { getBoundingClientRect(): { top: number; bottom: number } } } }).document.querySelector(s).getBoundingClientRect(); return { headerTop: q('.workspace-toolbar').top, header: q('.workspace-toolbar').bottom, tabsTop: q('.workspace-viewbar').top, tabs: q('.workspace-viewbar').bottom, stage: q('.result-stage').top } })
  expect(box.tabsTop).toBeGreaterThanOrEqual(box.headerTop - 0.5)
  expect(box.tabs).toBeLessThanOrEqual(box.header + 0.5)
  expect(box.stage).toBe(0)
  // 구조 화면에서는 숨기지 않는다
  await page.getByRole('button', { name: '도구 계속 보이기' }).click()
  await page.getByRole('button', { name: '구조', exact: true }).click()
  await timersPass(page, HIDE_DELAY_MS + 600) // "숨지 않음" 확인 — 없음을 보려면 앱의 숨기기 시간(2초)을 넘겨 기다려야 함(조건 기다림 불가)
  await expect(main).toHaveAttribute('data-chrome', 'on')
})

test('BAR-STILL-01: 결과 화면 도구가 숨었다 나타나도 보기 단추가 제자리 — 숨은 채 "구조"를 눌러(누름 → 도구 보임 → 뗌) 구조 보기로', async ({ page }) => {
  // 진짜 종단 TRACE-01이 부하 때 잡은 결함: 숨으면 "음악" 단추가 위 막대에서 아래 구석으로 빠져 가운데 맞춘 보기 단추가 약 30px 옆에 있었고,
  // 누르는 순간 도구가 보이며 단추가 되돌아와 '나란히' 위에서 떼어짐 → 아무 보기도 안 바뀜.
  await page.addInitScript(() => { try { globalThis.localStorage.setItem('cw.keepTools.v1', '0') } catch { /* */ } })
  await page.goto('/?start=example')
  const main = page.locator('main.workstation'), views = page.getByRole('navigation', { name: '보기 방식' })
  await expect(page.getByRole('button', { name: '음악', exact: true })).toHaveCount(1)
  const rect = () => page.evaluate(() => {
    type El = { textContent: string | null; getBoundingClientRect(): { x: number; y: number; width: number; height: number } } // e2e 형식에는 DOM이 없음
    const all = (globalThis as unknown as { document: { querySelectorAll(s: string): Iterable<El> } }).document.querySelectorAll('nav[aria-label="보기 방식"] button')
    const b = [...all].find((x) => x.textContent?.trim() === '구조')!.getBoundingClientRect(); return { x: b.x, y: b.y, w: b.width, h: b.height }
  })
  await expect(main).toHaveAttribute('data-chrome', 'on')
  await expect(page.locator('.workspace-viewbar .music-open.in-bar')).toBeVisible()
  const shown = await rect()
  await expect(main).toHaveAttribute('data-chrome', 'off', { timeout: 4000 }) // 2초 가만히
  await expect(page.locator('.music-open:not(.in-bar)')).toBeVisible() // 숨은 동안 음악 단추는 아래 구석에(그대로)
  await expect(page.getByRole('button', { name: '음악', exact: true })).toHaveCount(1) // 막대에 남긴 자리는 단추가 아님
  expect(await rect(), '도구가 숨어도 구조 단추 자리 그대로').toEqual(shown)
  // 사람이 누르는 순서 그대로: 숨은 막대의 "구조" 자리에서 누름 → 그 누름으로 도구가 보임 → 뗌
  await page.mouse.move(shown.x + shown.w / 2, shown.y + shown.h / 2)
  await page.mouse.down()
  await expect(main).toHaveAttribute('data-chrome', 'on')
  await expect(page.locator('.workspace-viewbar .music-open.in-bar')).toBeVisible()
  expect(await rect(), '도구가 다시 보여도 구조 단추 자리 그대로').toEqual(shown)
  await page.mouse.up()
  await expect(views.getByRole('button', { name: '구조', exact: true })).toHaveAttribute('aria-pressed', 'true')
  await expect(main).toHaveAttribute('data-view', 'structure')
})

test('VIEW-POS-01: 보기마다 구조 화면의 위치·확대를 따로 기억한다(Issue #45) — 구조에서 옮긴 화면은 나란히에 안 따라가고, 다녀오면 그대로', async ({ page }) => {
  await page.goto('/?start=example')
  await page.getByRole('button',{name:'구조',exact:true}).click()
  const viewport = page.locator('.react-flow__viewport'), pane = page.locator('.react-flow__pane')
  await expect(viewport).toBeVisible()
  await expect.poll(() => viewport.getAttribute('style')).toContain('translate')
  const box = (await pane.boundingBox())!
  await page.mouse.move(box.x + 40, box.y + box.height - 40); await page.mouse.down(); await page.mouse.move(box.x + 240, box.y + box.height - 140, { steps: 8 }); await page.mouse.up()
  const moved = await viewport.getAttribute('style')
  await page.getByRole('button',{name:'나란히',exact:true}).click()
  await expect.poll(() => viewport.getAttribute('style')).not.toBe(moved) // 나란히는 자기 화면(처음이면 칸에 맞춤)
  await page.getByRole('button',{name:'구조',exact:true}).click()
  await expect.poll(() => viewport.getAttribute('style')).toBe(moved) // 구조로 돌아오면 옮겨 둔 그대로
})

test('CW-904: 구조·나란히의 화면 위치·확대가 따로 남고, 앱을 다시 열어도(새로 고침) 섞이지 않고 그대로 · 실행 취소 기록은 늘지 않음 · 다른 작품에는 안 따라감', async ({ page }) => {
  await page.goto('/?start=example')
  const viewport = page.locator('.react-flow__viewport'), pane = page.locator('.react-flow__pane')
  const drag = async (dx: number, dy: number) => { const box = (await pane.boundingBox())!; await page.mouse.move(box.x + 60, box.y + box.height - 60); await page.mouse.down(); await page.mouse.move(box.x + 60 + dx, box.y + box.height - 60 + dy, { steps: 8 }); await page.mouse.up() }
  await page.getByRole('button',{name:'구조',exact:true}).click()
  await expect.poll(() => viewport.getAttribute('style')).toContain('translate')
  await drag(180, -90)
  const structure = await viewport.getAttribute('style')
  await page.getByRole('button',{name:'나란히',exact:true}).click()
  await expect.poll(() => viewport.getAttribute('style')).not.toBe(structure)
  await drag(-70, -40)
  const split = await viewport.getAttribute('style')
  expect(split).not.toBe(structure)
  await expect(page.getByRole('button', { name: '실행 취소', exact: true })).toBeDisabled() // 화면을 옮긴 것은 작품 기록이 아님
  // 앱을 다시 엶(같은 작품)
  await page.goto('/?start=example')
  await page.getByRole('button',{name:'구조',exact:true}).click()
  await expect.poll(() => viewport.getAttribute('style')).toBe(structure)
  await page.getByRole('button',{name:'나란히',exact:true}).click()
  await expect.poll(() => viewport.getAttribute('style')).toBe(split)
  await page.getByRole('button',{name:'구조',exact:true}).click()
  await expect.poll(() => viewport.getAttribute('style')).toBe(structure) // 다녀와도 섞이지 않음
  await expect(page.getByRole('button', { name: '실행 취소', exact: true })).toBeDisabled()
  // 다른 작품은 자기 화면(처음이면 칸에 맞춤) — 앞 작품의 자리를 물려받지 않음
  await page.goto('/?start=sim')
  await page.getByRole('button',{name:'구조',exact:true}).click()
  await expect.poll(() => viewport.getAttribute('style')).toContain('translate')
  expect(await viewport.getAttribute('style')).not.toBe(structure)
})
