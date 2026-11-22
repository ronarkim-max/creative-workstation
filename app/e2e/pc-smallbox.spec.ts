/**
 * PC-SMALLBOX-01(PC 실측 11-22 09:55 · 설치본 P30): 결과 화면 오른쪽 아래 작은 칸 '내장 Blender 장면(작게)'(TouchDesigner 그림이 앞에 있을 때)에서
 * 머리글 제목·'실제 평가'·그림 종류 글·단추, VIEW3D-04 손잡이 단추(옮기기·돌리기·크기·모두), '뷰포트 시점'·'전체 보기', 물체 단추(CW_CaveFloor·CW_Crystal_0~6)가
 * 서로 겹쳐 읽을 수 없었음. 원인: TD 그림이 앞이면 CSS가 큰 화면(.big)을 작은 칸 자리로 줄이기만 하고, 큰 화면용 '그림 위에 띄우기'(absolute) 자리는 그대로 —
 * 300px 칸 안에서 머리글·손잡이 단추·아래 도구가 같은 자리에 겹침. 등급: e2e(진짜 Chromium·진짜 배치) + 가짜 사이드카·가짜 TD 그림(JPEG).
 */
import { expect, type Locator, type Page } from '@playwright/test'
import { test } from './fixtures.ts'
import { installFakeBlend } from '../src/test/fake-blend-sidecar.ts'

const stage = (page: Page) => page.locator('section.blend-stage')
type Box = { x: number; y: number; width: number; height: number }
const overlap = (a: Box, b: Box) => Math.min(a.x + a.width, b.x + b.width) - Math.max(a.x, b.x) > 0.5 && Math.min(a.y + a.height, b.y + b.height) - Math.max(a.y, b.y) > 0.5
async function boxes(l: Locator): Promise<Box[]> { const n = await l.count(); const out: Box[] = []; for (let i = 0; i < n; i++) { const b = await l.nth(i).boundingBox(); if (b && b.width > 0 && b.height > 0) out.push(b) } return out }

test('PC-SMALLBOX-01 TD 그림이 앞일 때 작은 칸: 머리글·손잡이 단추·시점·전체 보기·물체 단추가 서로 안 겹치고 칸 안에 · 아래 입력 줄에 안 가림', async ({ page }) => {
  test.setTimeout(120_000)
  await page.addInitScript(installFakeBlend, { crystals: 7, camera: true })
  await page.addInitScript(() => {
    const w = globalThis as unknown as { __frame?: (b: Uint8Array) => void; creativeConnections: Record<string, unknown> }
    Object.assign(w.creativeConnections, {
      startTdPicture: () => Promise.resolve({ status: 'listening', port: 7421 }),
      stopTdPicture: () => Promise.resolve({ status: 'stopped' }),
      onTdFrame: (cb: (b: Uint8Array) => void) => { w.__frame = cb; return () => { w.__frame = undefined } },
    })
  })
  await page.goto('/?start=example')
  await page.getByRole('button', { name: '구조', exact: true }).click()
  const row = page.getByRole('button', { name: 'Blender 장면 가져오기(.blend)' })
  if (!(await row.isVisible())) await page.getByText('외부 프로그램 연결 · Max / TouchDesigner / Blender').click()
  await row.click()
  await page.getByRole('button', { name: '결과', exact: true }).click()
  await expect(stage(page)).toHaveAttribute('data-blend-state', 'ready')
  // TD처럼 JPEG를 계속 보냄 → TD 그림이 앞 → 큰 화면의 내장 Blender가 오른쪽 아래 작은 칸 자리로
  const pumping = page.evaluate(async () => {
    type Canvas = { width: number; height: number; getContext(k: '2d'): { fillStyle: string; fillRect(x: number, y: number, w: number, h: number): void }; toBlob(cb: (b: Blob | null) => void, type: string, q: number): void }
    const c = (globalThis as unknown as { document: { createElement(t: 'canvas'): Canvas } }).document.createElement('canvas'); c.width = 640; c.height = 360
    const g = c.getContext('2d'); g.fillStyle = '#204060'; g.fillRect(0, 0, 640, 360)
    const bytes = new Uint8Array(await (await new Promise<Blob>((ok) => c.toBlob((b: Blob | null) => ok(b!), 'image/jpeg', 0.8))).arrayBuffer())
    const end = performance.now() + 6000
    while (performance.now() < end) { (globalThis as unknown as { __frame?: (b: Uint8Array) => void }).__frame?.(bytes); await new Promise((r) => setTimeout(r, 33)) }
  })
  await expect(page.getByTestId('clean-result-canvas')).toHaveAttribute('data-external', 'true')
  const s = stage(page)
  await expect(s.locator('header strong')).toContainText('내장 Blender 장면(작게)')
  const vp = page.getByTestId('blend-viewport'); const v0 = (await vp.boundingBox())!
  await page.mouse.move(v0.x + 30, v0.y + v0.height / 2); await page.mouse.down(); await page.mouse.move(v0.x + 60, v0.y + v0.height / 2 + 10, { steps: 3 }); await page.mouse.up() // 둘러보기 → '전체 보기'
  await expect(s.getByRole('button', { name: '전체 보기' })).toBeVisible()
  await s.getByRole('button', { name: 'CW_Crystal_3' }).click({ force: true }) // 손잡이 도구 단추가 나오게(고른 물체) — 고치기 전에는 다른 것이 덮어 보통 누르기가 안 됨
  await expect(s).toHaveAttribute('data-blend-chosen', 'CW_Crystal_3')
  await expect(s.getByRole('button', { name: '돌리기' })).toBeVisible()
  await page.waitForTimeout(300)
  const sb = (await s.boundingBox({ timeout: 5000 }))!
  const head = await boxes(s.locator('header.blend-stage-head > *'))
  const tools3d = (await s.locator('.blend-tools3d').boundingBox({ timeout: 5000 }))!
  const select = (await s.getByLabel('뷰포트 시점').boundingBox({ timeout: 5000 }))!
  const whole = (await s.getByRole('button', { name: '전체 보기' }).boundingBox({ timeout: 5000 }))!
  const vb = (await vp.boundingBox({ timeout: 5000 }))!
  const og = s.getByRole('group', { name: '물체 고르기(키보드)' }), gb = (await og.boundingBox({ timeout: 5000 }))!
  const all = await boxes(og.getByRole('button'))
  // 물체 단추 줄은 넘치면 옆으로 밀기 — 보이는 부분(줄 상자 안)만 잼
  const clip = (b: Box): Box | null => { const x = Math.max(b.x, gb.x), y = Math.max(b.y, gb.y), r = Math.min(b.x + b.width, gb.x + gb.width), d = Math.min(b.y + b.height, gb.y + gb.height); return r - x > 0.5 && d - y > 0.5 ? { x, y, width: r - x, height: d - y } : null }
  const objs = all.map(clip).filter((b): b is Box => !!b)
  await page.screenshot({ path: 'test-results/pc-smallbox.png', clip: { x: sb.x - 20, y: sb.y - 20, width: sb.width + 40, height: sb.height + 40 } })
  expect(all.length).toBe(9); expect(objs.length).toBeGreaterThanOrEqual(2)
  expect(await og.evaluate((e) => e.scrollWidth > e.clientWidth)).toBe(true) // 9개가 한 줄 — 밀어서 봄
  const groups: [string, Box[]][] = [['머리글', head], ['손잡이 단추', [tools3d]], ['시점', [select]], ['전체 보기', [whole]], ['물체 단추', objs]]
  for (let i = 0; i < groups.length; i++) for (let j = i + 1; j < groups.length; j++) for (const a of groups[i]![1]) for (const b of groups[j]![1]) expect(overlap(a, b), `${groups[i]![0]} ↔ ${groups[j]![0]} 겹침 ${JSON.stringify(a)} ${JSON.stringify(b)}`).toBe(false)
  for (let i = 0; i < head.length; i++) for (let j = i + 1; j < head.length; j++) expect(overlap(head[i]!, head[j]!), `머리글 안 ${i}↔${j} 겹침`).toBe(false)
  for (const [n, bs] of groups) for (const b of bs) { // 칸 밖으로 안 나감(보이는 것은 칸 안)
    expect(b.x, n).toBeGreaterThanOrEqual(sb.x - 0.5); expect(b.x + b.width, n).toBeLessThanOrEqual(sb.x + sb.width + 0.5)
    expect(b.y, n).toBeGreaterThanOrEqual(sb.y - 0.5); expect(b.y + b.height, n).toBeLessThanOrEqual(sb.y + sb.height + 0.5)
  }
  const bar = (await page.getByLabel('말로 고르기').boundingBox({ timeout: 5000 }))!
  expect(sb.y + sb.height, '아래 입력 줄에 가리지 않음').toBeLessThanOrEqual(bar.y)
  // 손잡이 단추는 3D 그림 안(그림 위에 겹치는 것은 괜찮음 — 다른 글 위가 아님)
  expect(tools3d.y).toBeGreaterThanOrEqual(vb.y - 0.5); expect(tools3d.y + tools3d.height).toBeLessThanOrEqual(vb.y + vb.height + 0.5)
  await pumping
})
