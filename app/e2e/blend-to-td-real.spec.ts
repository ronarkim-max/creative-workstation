/**
 * EMBED-TO-TD-01 진짜 종단(사용자 PC 실측 2026-11-22: Tidewell에서 TD로 간 것이 앱 3D 무대였지 내장 Blender 장면이 아니었음).
 * 묶인 앱(Electron · preload · file:// · 배포본 CSP) + 진짜 Blender(bpy 사이드카) + **가짜 TD**(이 시험이 TD 자리 7421에 붙는 TCP 손님 —
 * 진짜 TD 스크립트처럼 비밀 값 인사(CWH1) 후 앱이 보내는 CWB1을 받아 적음).
 * 확인: 'Blender 화면을 TD 안으로'(기본 켜짐)일 때 TD from_blender로 가는 그림 = 내장 장면 카드가 받은 **실제 사이드카 렌더 그 그림**(바이트 같음),
 *       바깥 Blender 다리는 없음 · 스위치를 끄면 더 안 감.
 * FX-13(사용자 11-26 "코드로"): 이 시험 장면은 실시간(RT) 화면이 켜지는 장면이라 결과 화면은 RT 그대로(진짜 그림이 덮지 않음 — RT-NO-AUTO-STILL) →
 *       11-22 판은 '결과 화면에 그림이 덮이길' 기다려 RT 기본 켬 뒤 120 s 실패했음. 지금 계약: TD 연결이 붙어 있으면 멈출 때 진짜 그림 한 장을 그려 TD로 ·
 *       화면은 RT 그대로 · 카드의 상태 글이 '보냄'. 확인하는 뜻(TD가 받은 바이트 = 사이드카가 실제로 그린 그 그림)은 그대로.
 * 등급: e2e-real-electron + real-blender(bpy) + fake-td(TCP). 진짜 TouchDesigner의 from_blender·/tidewell 화면은 PC 몫.
 * 쓰기: playwright.blend-real.config.ts 머리말.
 */
import { test, expect, _electron } from '@playwright/test'
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { cpSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { connect, type Socket } from 'node:net'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

type Any = any // eslint-disable-line @typescript-eslint/no-explicit-any
const here = (p: string) => fileURLToPath(new URL(p, import.meta.url))
const REPO = here('../../'), ELECTRON_DIR = process.env.CW_ELECTRON_LINUX_DIR, BPY = process.env.CW_BLENDER_SIDECAR
let appDir = '', home = ''
test.beforeAll(() => {
  test.skip(!ELECTRON_DIR || !BPY, 'CW_ELECTRON_LINUX_DIR(Electron)과 CW_BLENDER_SIDECAR(bpy가 깔린 Python)이 있어야 돎')
  test.setTimeout(300_000)
  const root = mkdtempSync(join(tmpdir(), 'cw-blend-td-'))
  appDir = join(root, 'resources', 'app'); home = join(root, 'home')
  mkdirSync(appDir, { recursive: true }); mkdirSync(home)
  for (const f of readdirSync(join(REPO, 'desktop'))) if ((f.endsWith('.cjs') && !f.includes('.test.')) || f === 'package.json') cpSync(join(REPO, 'desktop', f), join(appDir, f))
  cpSync(join(REPO, 'integrations'), join(root, 'integrations'), { recursive: true, filter: (s) => !s.includes('__pycache__') && !s.endsWith('/tests') })
  execFileSync('npx', ['vite', 'build', '--base', './', '--outDir', join(appDir, 'ui'), '--emptyOutDir'], { cwd: here('../'), stdio: 'pipe' })
  const csp = /^csp = "(.+)"$/m.exec(readFileSync(join(REPO, 'tools', 'package-windows.sh'), 'utf8'))?.[1]
  if (!csp) throw new Error('배포 CSP를 못 읽음')
  const index = join(appDir, 'ui', 'index.html')
  writeFileSync(index, readFileSync(index, 'utf8').replace('<head>', `<head><meta http-equiv="Content-Security-Policy" content="${csp}">`))
})

/** 가짜 TD: 인사 후 받은 CWB1(Blender 그림 → TD from_blender) 장을 모음 */
function fakeTd(token: string): Promise<{ sock: Socket; frames: { width: number; height: number; rgba: Buffer }[] }> {
  return new Promise((ok, fail) => {
    const frames: { width: number; height: number; rgba: Buffer }[] = []
    let buf = Buffer.alloc(0)
    const sock = connect(7421, '127.0.0.1', () => {
      const body = Buffer.from(JSON.stringify({ v: 1, token })), head = Buffer.alloc(8); Buffer.from('CWH1').copy(head); head.writeUInt32BE(body.length, 4)
      sock.write(Buffer.concat([head, body])); ok({ sock, frames })
    })
    sock.on('error', fail)
    sock.on('data', (d) => {
      buf = Buffer.concat([buf, d])
      while (buf.length >= 8) {
        const size = buf.readUInt32BE(4); if (buf.length < 8 + size) break
        const magic = buf.toString('ascii', 0, 4), body = buf.subarray(8, 8 + size); buf = buf.subarray(8 + size)
        if (magic === 'CWB1') frames.push({ width: body.readUInt16BE(0), height: body.readUInt16BE(2), rgba: Buffer.from(body.subarray(4)) })
      }
    })
  })
}

test('EMBED-TO-TD-01 진짜 종단: 내장 Blender 장면의 실제 렌더가 그대로 TD from_blender로(가짜 TD가 받은 바이트 = 카드의 렌더) · 끄면 안 감', async () => {
  const app = await _electron.launch({ executablePath: join(ELECTRON_DIR!, 'electron'),
    args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required', appDir],
    env: { ...process.env, HOME: home, XDG_CONFIG_HOME: join(home, '.config'), NODE_OPTIONS: '', CW_BLENDER_SIDECAR: BPY!, CW_TEST_BLEND: here('./assets/blend/test-gn-scene.blend') } as Record<string, string> })
  try {
    await app.context().addInitScript(() => { try { localStorage.setItem('cw.testScenes.v1', '1') } catch { /* 저장소 없음 */ } })
    const page = await app.firstWindow()
    if (await page.evaluate(() => localStorage.getItem('cw.testScenes.v1')) !== '1') { await page.evaluate(() => localStorage.setItem('cw.testScenes.v1', '1')); await page.reload() }
    await app.evaluate(({ BrowserWindow }) => { BrowserWindow.getAllWindows()[0]?.setContentSize(1440, 900) })
    const errors: string[] = []; page.on('pageerror', (e) => errors.push(e.message))

    // TD 자리를 열고(앱이 TD 화면 받기를 켬 — 외부 연결 판이 켜는 것과 같은 다리) 가짜 TD가 붙음 · 바깥 Blender 다리는 켜지 않음
    expect((await page.evaluate(() => (globalThis as Any).creativeConnections.startTdPicture!())).port).toBe(7421)
    const token = readFileSync(join(home, 'Documents', 'Creative-Workstation', 'link-token'), 'ascii').trim()
    const td = await fakeTd(token)
    await expect.poll(() => page.evaluate(() => (globalThis as Any).creativeConnections.blenderToTd!({ on: true }).then((r: { sent: number }) => r.sent)), { timeout: 5_000 }).toBe(0)

    // 내장 장면을 엶(가져오기와 같은 길) → 저절로 실제 사이드카 렌더(Solid)
    const exampleBtn = page.getByRole('button', { name: '내장 Blender 시험 장면' })
    await expect(exampleBtn).toBeEnabled({ timeout: 30_000 })
    await exampleBtn.click()
    const stage = page.locator('section.blend-stage')
    await expect(stage).toHaveAttribute('data-blend-state', 'ready', { timeout: 120_000 })
    await expect.poll(() => td.frames.length, { timeout: 120_000 }).toBeGreaterThan(0)
    const note = page.getByTestId('blend-td-note')
    await expect(note).toHaveAttribute('data-status', 'sent', { timeout: 20_000 })
    await expect(stage, 'RT 화면 그대로(TD용 그림이 결과 화면을 덮지 않음)').toHaveAttribute('data-blend-picture', 'mesh')
    console.log(`[FX-13] ${await note.textContent()} · 머리글 ${await page.getByTestId('blend-picture-kind').textContent()}`)
    await page.screenshot({ path: test.info().outputPath('fx13-real.png') })

    // 받은 장 = 카드에 보이는 렌더 그림을 같은 방법(긴 변 ≤ 1280 · 아래 줄부터)으로 푼 바이트
    const got = td.frames.at(-1)!
    writeFileSync(test.info().outputPath(`td-frame-${got.width}x${got.height}.rgba`), got.rgba) // 사람이 볼 수 있게(아래 줄부터 RGBA — 저장소 밖 test-results)
    // 화면 안에서 도는 글(이 시험 파일의 형식 검사에는 DOM이 없어 글로 넘김)
    const want = await page.evaluate(`(async () => {
      const img = document.querySelector('section.blend-stage img.blend-stage-render') // FX-13: RT 켬 장면은 이 그림이 숨은 채(화면은 RT) — 그래도 사이드카가 실제로 그린 그 그림
      const im = new Image(); im.src = img.src; await im.decode()
      const s = Math.min(1, 1280 / Math.max(im.naturalWidth, im.naturalHeight)), w = Math.round(im.naturalWidth * s), h = Math.round(im.naturalHeight * s)
      const c = document.createElement('canvas'); c.width = w; c.height = h
      const ctx = c.getContext('2d', { willReadFrequently: true }); ctx.setTransform(1, 0, 0, -1, 0, h); ctx.drawImage(im, 0, 0, w, h)
      const d = ctx.getImageData(0, 0, w, h).data
      let sum = 0; for (let i = 0; i < d.length; i += 4) sum += d[i] + d[i + 1] + d[i + 2]
      return { w, h, natural: [im.naturalWidth, im.naturalHeight], b64: btoa(String.fromCharCode(...new Uint8Array(await crypto.subtle.digest('SHA-256', d)))), mean: sum / (d.length / 4) / 765 }
    })()`) as { w: number; h: number; natural: number[]; b64: string; mean: number }
    expect([got.width, got.height]).toEqual([want.w, want.h])
    expect(createHash('sha256').update(got.rgba).digest('base64'), 'TD로 간 그림이 내장 Blender 렌더와 바이트까지 같음').toBe(want.b64)
    const counts = await page.evaluate(() => (globalThis as Any).creativeConnections.blenderToTd!({ on: true }))
    expect(counts.sent).toBeGreaterThanOrEqual(td.frames.length) // 같은 COMBINE-01 장 수(보낸 장)
    console.log(`[EMBED-TO-TD-01] 렌더 ${want.natural.join('×')} → TD ${got.width}×${got.height} · 평균 밝기 ${want.mean.toFixed(3)} · 보낸 장 ${counts.sent} 버린 장 ${counts.dropped}`)

    // 스위치를 끄면(작품 명령 — 실행 취소 가능) 새 렌더가 와도 안 감: 구조를 하나 바꿔 새 렌더를 부름
    await page.evaluate(() => (globalThis as Any).creativeConnections.blenderToTd!({ on: false }))
    const n = td.frames.length
    const r = await page.evaluate(() => (globalThis as Any).creativeConnections.blenderToTd!({ on: false, picture: { width: 16, height: 16, rgba: new Uint8Array(16 * 16 * 4) } }))
    expect(r.status).toBe('off')
    await page.waitForTimeout(500)
    expect(td.frames.length).toBe(n)
    expect(errors).toEqual([])
    td.sock.destroy()
  } finally { await app.close() }
})
