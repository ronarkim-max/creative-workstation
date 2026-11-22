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

test('BLEND-FULL-01 TD 그림이 와도 작품의 내장 Blender 장면이 결과 칸 전체 · 원래 메인(TD 그림 캔버스)은 가려짐 · 작게를 누르면 작은 칸', async ({ page }) => {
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
  // TD처럼 JPEG를 계속 보냄 → TD 그림이 와도(BLEND-FULL-01) 내장 Blender 장면이 결과 칸 전체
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
  await expect(s.locator('header strong')).not.toContainText('(작게)')
  const pic = (await page.locator('.stage-picture').boundingBox())!, sb = (await s.boundingBox())!
  expect(Math.abs(sb.width - pic.width) < 2 && Math.abs(sb.height - pic.height) < 2, `장면 ${sb.width}×${sb.height} · 결과 칸 ${pic.width}×${pic.height}`).toBe(true)
  await expect(page.getByTestId('clean-result-canvas')).toBeHidden() // 원래 메인(TD 실제 그림)은 안 보임
  // 장면 위 물체 단추가 다른 것에 덮이지 않고 보통 누르기로 눌림(작은 칸 시절엔 force가 필요했음)
  await s.getByRole('button', { name: 'CW_Crystal_3' }).click()
  await expect(s).toHaveAttribute('data-blend-chosen', 'CW_Crystal_3')
  await page.screenshot({ path: test.info().outputPath('blend-full.png') })
  // '작게' → 예전 작은 칸 · 원래 메인이 다시 보임
  await s.getByRole('button', { name: '작게' }).click()
  await expect(s.locator('header strong')).toContainText('(작게)')
  await expect(page.getByTestId('clean-result-canvas')).toBeVisible()
  await pumping
})
