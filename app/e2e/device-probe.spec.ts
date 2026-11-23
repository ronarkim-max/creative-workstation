import { test, expect } from './fixtures.ts'

// DEVICE-KIT-01 · CW-105: 그림 방향 시험 단추 — 시험 기록(CW_DEVICE_LOG)이 켜진 실행본에서만 보이고,
// 앱 → (가짜 TD: 받은 그림을 실제 JPEG로 되돌려 보냄, 필요하면 위아래를 뒤집음) → 앱으로 돌아온 그림을 실제로 풀어 잰다.

type W = { __notes: object[]; __sent: number[]; __flip: boolean; creativeConnections: unknown }

async function fakeBridge(page: import('@playwright/test').Page, logged: boolean, flip: boolean) {
  await page.addInitScript(({ logged, flip }) => {
    const w = globalThis as unknown as W & { __frameCb?: (b: Uint8Array) => void }
    w.__notes = []; w.__sent = []; w.__flip = flip
    const no = () => Promise.reject(new Error('not in this test'))
    let last: { width: number; height: number; rgba: Uint8Array } | null = null
    // 가짜 TD: 마지막으로 받은 앱 그림(아래 줄부터)을 위에서 본 그림으로 돌려 JPEG로 30장/초
    const doc = (globalThis as unknown as { document: { createElement(t: 'canvas'): { width: number; height: number; getContext(k: '2d'): { createImageData(w: number, h: number): { data: Uint8ClampedArray }; putImageData(i: unknown, x: number, y: number): void } | null; toBlob(cb: (b: Blob | null) => void, t: string, q: number): void } } }).document
    setInterval(() => {
      if (!last || !w.__frameCb || last.width < 32) return
      const { width, height, rgba } = last, c = doc.createElement('canvas'); c.width = width; c.height = height
      const g = c.getContext('2d')!, img = g.createImageData(width, height), row = width * 4
      for (let y = 0; y < height; y++) img.data.set(rgba.subarray(y * row, (y + 1) * row), (w.__flip ? y : height - 1 - y) * row)
      for (let i = 3; i < img.data.length; i += 4) if (img.data[i] === 0) { img.data[i - 3] = 0; img.data[i - 2] = 0; img.data[i - 1] = 0; img.data[i] = 255 } // TD가 알파 0을 검게
      g.putImageData(img, 0, 0)
      c.toBlob((b: Blob | null) => { void b?.arrayBuffer().then((a) => w.__frameCb?.(new Uint8Array(a))) }, 'image/jpeg', 0.85)
    }, 33)
    w.creativeConnections = Object.freeze({
      askLocalAI: no, sendOsc: no, blenderRequest: no,
      mcpBuild: no, mcpStatus: () => Promise.resolve({ builds: [] }),
      appToTd: (x: { width: number; height: number; rgba: Uint8Array }) => { w.__sent.push(x.width); last = { ...x, rgba: new Uint8Array(x.rgba) }; return Promise.resolve({ status: 'sent', sent: w.__sent.length, dropped: 0 }) },
      onTdFrame: (cb: (b: Uint8Array) => void) => { w.__frameCb = cb; return () => { if (w.__frameCb === cb) w.__frameCb = undefined } },
      deviceNote: (x: { ping?: boolean }) => { if (logged && !x.ping) w.__notes.push(x); return Promise.resolve({ logged }) },
    })
  }, { logged, flip })
}

async function openExternal(page: import('@playwright/test').Page) {
  await page.goto('/?start=example')
  await page.getByRole('button', { name: '구조', exact: true }).click()
  await page.getByText('외부 프로그램 연결 · Max / TouchDesigner / Blender').click()
}

test('그림 방향 시험: 시험 기록이 꺼진 실행본에서는 단추가 없음', { tag: '@realtime' }, async ({ page }) => {
  await fakeBridge(page, false, false)
  await openExternal(page)
  await expect(page.getByRole('button', { name: 'Max 잇기 시작' })).toBeVisible()
  await expect(page.getByRole('button', { name: '그림 방향 시험' })).toHaveCount(0)
})

test('그림 방향 시험: 실제 JPEG로 돌아온 그림을 재서 기록 — 그대로면 ok, 위아래가 뒤집히면 flipped-v', { tag: '@realtime' }, async ({ page }) => {
  await fakeBridge(page, true, false)
  await openExternal(page)
  const result = page.getByRole('status', { name: '그림 방향 시험 결과' })
  await page.getByRole('button', { name: '그림 방향 시험' }).click()
  await expect(result).toContainText('방향 ok', { timeout: 10_000 })
  await expect(result).toContainText('투명 띠 hidden')
  // 그림 방향 시험 기록만(WIN-KIT-01부터 켤 때 복구 물음 기록 'recovery-probe'도 같은 기록에 남음 — 이 시험의 뜻은 그대로: 그림 시험 기록은 한 번)
  const notes = (await page.evaluate(() => (globalThis as unknown as W).__notes) as { kind: string; orientation: string; colourError: number; aspectError: number; received: { width: number } }[]).filter((n) => n.kind === 'picture-probe')
  expect(notes).toHaveLength(1)
  expect(notes[0]).toMatchObject({ kind: 'picture-probe', orientation: 'ok', aspectError: 0, received: { width: 640 } })
  expect(notes[0]!.colourError).toBeLessThanOrEqual(48)
  expect((await page.evaluate(() => (globalThis as unknown as W).__sent)).at(-1)).toBe(16) // 시험 뒤 TD from_app을 검게 비움
  await page.screenshot({ path: 'test-results/device-probe.png' })

  await page.evaluate(() => { (globalThis as unknown as W).__flip = true })
  await page.getByRole('button', { name: '그림 방향 시험' }).click()
  await expect(result).toContainText('방향 flipped-v', { timeout: 10_000 })
})
