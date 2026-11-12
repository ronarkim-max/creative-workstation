/**
 * MIC-INPUT-01 권한 경계 — **묶인 실제 앱에서만**(진짜 main.cjs 권한 처리기 · 진짜 Electron). 독립 검토(Codex 2026-11-12) #1의 "실제 Electron 거절 시험".
 * 브라우저 모형(평소 `npm run check`)에서는 건너뛴다 — 거기에는 우리 권한 처리기가 없어 뜻이 없다.
 * 가짜 장치(`--use-fake-device-for-media-stream`)는 장치가 없는 기계에서 판정만 보려는 것 — 권한 창을 건너뛰는 설정은 쓰지 않는다.
 */
import { expect } from '@playwright/test'
import { test } from './fixtures.ts'

test('MIC-INPUT-01 묶인 앱 권한: 소리만 요청하면 열리고(끄면 놓음), 카메라·소리+카메라·화면 캡처는 거절', async ({ page }) => {
  test.skip(!process.env.CW_PACKAGED_APP, '묶인 앱에서만(진짜 권한 처리기)')
  await page.goto('/?start=example')
  // 화면 안에서 도는 글(문자열)로 — 이 시험 폴더의 타입 설정에는 DOM이 없다
  const ask = (c: unknown) => page.evaluate(`(async () => { try { const s = await navigator.mediaDevices.getUserMedia(${JSON.stringify(c)}); const kinds = s.getTracks().map((t) => t.kind).join(); s.getTracks().forEach((t) => t.stop()); return 'ok:' + kinds } catch (e) { return 'no:' + e.name } })()`) as Promise<string>
  expect(await ask({ audio: true })).toBe('ok:audio')
  expect(await ask({ video: true })).toMatch(/^no:/)
  expect(await ask({ audio: true, video: true })).toMatch(/^no:/)
  expect(await page.evaluate(`(async () => { try { const s = await navigator.mediaDevices.getDisplayMedia({ video: true }); s.getTracks().forEach((t) => t.stop()); return 'ok' } catch (e) { return 'no:' + e.name } })()`)).toMatch(/^no:/)
  // 안에 든 프레임(같은 파일이라도)은 마이크를 못 연다
  const framed = await page.evaluate(`new Promise((done) => {
    const f = document.createElement('iframe'); f.src = location.href; f.allow = 'microphone'
    f.onload = () => { const nav = f.contentWindow && f.contentWindow.navigator; if (!nav || !nav.mediaDevices) { done('no:blocked-frame'); return } nav.mediaDevices.getUserMedia({ audio: true }).then((s) => { s.getTracks().forEach((t) => t.stop()); done('ok') }, (e) => done('no:' + e.name)) }
    f.onerror = () => done('no:frame-error'); setTimeout(() => done('no:frame-timeout'), 4000)
    document.body.append(f)
  })`) as string
  expect(framed).toMatch(/^no:/)
})
