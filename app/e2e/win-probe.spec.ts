import { test, expect } from './fixtures.ts'

// WIN-KIT-01 (2026-11-17): Windows 실측 단추 — 시험 기록(CW_DEVICE_LOG)이 켜진 실행본에서만 보이고, 재서 시험 기록(deviceNote)에 남기기만 한다.
// 가짜 다리: deviceNote(기록 모음) · winKitBulk(받은 글을 그대로 "다시 읽은 글"로 돌려줌 — 시간은 데스크톱 몫이라 여기선 숫자만). 진짜 Chromium에서 잼.

type W = { __notes: Record<string, unknown>[]; __bulk: number; creativeConnections: unknown; localStorage: Storage }

async function fakeBridge(page: import('@playwright/test').Page, logged: boolean) {
  await page.addInitScript(({ logged }) => {
    const w = globalThis as unknown as W
    w.__notes = []; w.__bulk = 0
    const no = () => Promise.reject(new Error('not in this test'))
    w.creativeConnections = Object.freeze({
      askLocalAI: no, sendOsc: no, blenderRequest: no,
      mcpBuild: no, mcpStatus: () => Promise.resolve({ builds: [] }),
      deviceNote: (x: Record<string, unknown>) => { if (logged && !x.ping) w.__notes.push(x); return Promise.resolve({ logged }) },
      winKitBulk: (json: string) => { w.__bulk = json.length; return Promise.resolve(logged ? { status: 'measured', writeMs: 12, readMs: 7, bytes: json.length, files: 3, diskBytes: json.length, missing: 0, json } : { status: 'off' }) },
    })
  }, { logged })
}
async function openExternal(page: import('@playwright/test').Page) {
  await page.goto('/?start=example')
  await page.getByRole('button', { name: '구조', exact: true }).click()
  await page.getByText('외부 프로그램 연결 · Max / TouchDesigner / Blender').click()
}
const notes = (page: import('@playwright/test').Page) => page.evaluate(() => (globalThis as unknown as W).__notes)

test('Windows 실측: 시험 기록이 꺼진 실행본에서는 단추가 없고 아무것도 남기지 않음', async ({ page }) => {
  await fakeBridge(page, false)
  await openExternal(page)
  await expect(page.getByRole('button', { name: 'Max 잇기 시작' })).toBeVisible()
  await expect(page.getByRole('group', { name: 'Windows 실측' })).toHaveCount(0)
  await expect(page.getByRole('button', { name: '저장소 부족 흉내' })).toHaveCount(0)
  expect(await notes(page)).toEqual([])
})

test('Windows 실측: 켤 때 복구 물음 기록 · 화면 점검 · 저장소 부족 흉내(쓰레기는 지움·원래 자동 저장 그대로) · 대량 저장·검색 · 프레임 재기', async ({ page }) => {
  test.setTimeout(90_000)
  await fakeBridge(page, true)
  await openExternal(page)
  // 켤 때: 복구 물음이 없었음을 남김(작품 내용·이름은 없음)
  await expect.poll(async () => (await notes(page)).find((n) => n.kind === 'recovery-probe')).toMatchObject({ kind: 'recovery-probe', prompt: false })
  const result = page.getByRole('status', { name: 'Windows 실측 결과' })

  await page.getByRole('button', { name: '화면 점검' }).click()
  await expect(result).toContainText('닿을 수 없음/가려짐', { timeout: 10_000 })
  const sp = (await notes(page)).find((n) => n.kind === 'screen-probe')!
  expect(sp).toMatchObject({ view: 'structure', dpr: 1 })
  expect(typeof sp.problems).toBe('number')
  expect(JSON.stringify(sp)).not.toMatch(/Sensor|Mapper/) // 작품 내용은 남기지 않음(조작 이름 몇 개만)

  const autosaveBefore = await page.evaluate(() => (globalThis as unknown as W).localStorage.getItem('cw.autosave.v1'))
  await page.getByRole('button', { name: '저장소 부족 흉내' }).click()
  await expect(result).toContainText('가득 참', { timeout: 30_000 })
  const qp = (await notes(page)).find((n) => n.kind === 'quota-probe')!
  expect(qp).toMatchObject({ full: true, originalIntact: true })
  expect(String(qp.warning)).toContain('자동 저장을 하지 못했어요') // 정직한 경고(앱의 실제 자동 저장 함수가 낸 글)
  const left = await page.evaluate(() => { const s = (globalThis as unknown as W).localStorage; const k: string[] = []; for (let i = 0; i < s.length; i++) k.push(s.key(i)!); return k.filter((x) => x.startsWith('cw.winkit')) })
  expect(left).toEqual([]) // 쓰레기·시험 열쇠는 모두 지움
  expect(await page.evaluate(() => (globalThis as unknown as W).localStorage.getItem('cw.autosave.v1'))).toBe(autosaveBefore)

  await page.getByRole('button', { name: '대량 저장·검색' }).click()
  await expect(result).toContainText('200개', { timeout: 30_000 })
  const bs = (await notes(page)).find((n) => n.kind === 'bulk-search')!
  expect(bs).toMatchObject({ status: 'measured', items: 200, dropped: 0, broken: false, writeMs: 12, readMs: 7 })
  expect(Number(bs.searchMax)).toBeGreaterThanOrEqual(0)
  expect(await page.evaluate(() => (globalThis as unknown as W).__bulk)).toBeGreaterThan(200 * 1000) // 항목마다 작품 글을 실음(대량)

  await page.getByRole('button', { name: '프레임 10초' }).click()
  await expect(result).toContainText('p95', { timeout: 30_000 }) // 3초 기다림 + 10초 잼
  const fp = (await notes(page)).find((n) => n.kind === 'frame-probe')!
  expect(Number(fp.frames)).toBeGreaterThan(30)
  expect(fp).toMatchObject({ view: 'structure' })
  expect(typeof fp.budgetMs).toBe('number')
})
