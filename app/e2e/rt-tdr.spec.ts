/**
 * RT-TDR-01(PC P45 · Windows NVIDIA ANGLE D3D11 · 조수정 장 IV 4241: "화면 문제: GPU 문맥 잃음(다시 열었음)" → 스튜디오 빛까지 두 단 내려감).
 * 확인: ① 문맥을 **한 번** 잃으면 안전 길로 한 단만 내려가 그 길에서 다시 그림(멈춤) ② 안전 길에서 **또** 잃을 때만 스튜디오 빛 ③ 진단 수(__cwRt.stats()와 같은 rtDiag:
 * 잃음 횟수 · 잃은 때 길 · 지금 길) ④ 시험 설정(CW_RT_OFF와 같은 rtDebug.set) → 렌더러가 그 항을 빼고 다시 만듦(stats.cuts · 그림은 나옴) · CW_RT_FORCE=safe 시작.
 * 등급: e2e-visual + 수 — 진짜 Chromium WebGL2(WEBGL_lose_context로 잃음 모의). PC D3D11의 진짜 잃음 원인을 재현한 시험은 아님(정직).
 * PC P45의 "같은 JS 일 안의 실패"(isContextLost()가 아직 false) 경합은 브라우저에서 못 만듦 → 단위 blend-rt-debug.test가 맡음.
 */
import { test, expect } from './fixtures.ts'
import { fileURLToPath } from 'node:url'
import { rolldown } from 'rolldown'

const here = (p: string) => fileURLToPath(new URL(p, import.meta.url))
type Any = any // eslint-disable-line @typescript-eslint/no-explicit-any
async function bundle() {
  const b = await rolldown({ input: here('../src/app/blend-rt-test-entry.ts'), platform: 'browser', logLevel: 'warn' })
  try { const { output } = await b.generate({ format: 'iife' }); return (output.find((o) => o.type === 'chunk') as { code: string }).code } finally { await b.close() }
}

test('RT-TDR-01 문맥 잃음 한 번 = 한 단(안전 길에서 멈춤) · 두 번이면 스튜디오 · 시험 설정으로 항 끄기', async ({ page }) => {
  test.setTimeout(300_000)
  const W = 320, H = 180
  await page.route('http://rt.test/**', (route: Any) => route.fulfill({ contentType: 'text/html', body: `<html><body style="margin:0;background:#000"><canvas id="c" width="${W}" height="${H}"></canvas></body></html>` }))
  await page.goto('http://rt.test/')
  await page.addScriptTag({ content: await bundle() })
  const r = await page.evaluate(async () => {
    const g = globalThis as Any, api = g.__blendRt, meshes = api.tidewellLikeMeshes(), fit = api.fitOf(meshes)
    const wait = (ms: number) => new Promise((d) => setTimeout(d, ms))
    const fresh = () => { const old = g.document.getElementById('c'); const c = g.document.createElement('canvas'); c.id = 'c'; c.width = old.width; c.height = old.height; old.replaceWith(c); return c }
    /** 캔버스는 합성 뒤 지워짐(preserveDrawingBuffer 없음) — 늘 그린 바로 뒤에 읽음 */
    const look = (canvas: Any) => { const gl = canvas.getContext('webgl2'), w = canvas.width, h = canvas.height, buf = new Uint8Array(w * h * 4); gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, buf)
      let lit = 0, sum = 0, n = 0; for (let y = Math.floor(h * 0.25); y < h * 0.75; y++) for (let x = Math.floor(w * 0.25); x < w * 0.75; x++) { const i = (y * w + x) * 4; if (buf[i + 3]! > 0) lit++; sum += buf[i]! + buf[i + 1]! + buf[i + 2]!; n++ }
      return { alpha: lit / n, mean: sum / n / 3 } }
    const open = () => { const canvas = fresh(), rr = api.createRenderer(canvas); rr.setMeshes(meshes); rr.setScene(api.rtSceneOf(api.TIDEWELL_SCENE)); rr.setTier('mid')
      const cam = api.cameraMatrices(api.TIDEWELL_CAMERA, canvas.width, canvas.height, fit), draw = () => rr.draw({ ...cam, grid: false, time: 1 }); draw(); return { canvas, rr, draw } }
    const snap = (x: Any) => (x.draw(), { mode: x.rr.rtMode, issue: x.rr.rtIssue, statsMode: x.rr.rt?.mode ?? null, ...look(x.canvas) })
    const loseOnce = async (x: Any) => { const lc = x.canvas.getContext('webgl2').getExtension('WEBGL_lose_context'); lc.loseContext(); await wait(200); const during = { mode: x.rr.rtMode, issue: x.rr.rtIssue }
      lc.restoreContext(); await wait(600); x.draw(); await wait(50); return { during, after: snap(x) } }
    // ①② 한 번 → 안전 길에서 멈춤(몇 장을 더 그려도) · 또 → 스튜디오
    const d0 = { ...api.rtDiagSnapshot() }
    const a = open(), first = snap(a)
    const once = await loseOnce(a); for (let i = 0; i < 4; i++) { a.draw(); await wait(30) } const stay = snap(a)
    const twice = await loseOnce(a); const diag = api.rtDiagSnapshot(); a.rr.dispose()
    // ④ 시험 설정: 항 끄기(앱에선 desktop 환경 변수 → rtDebug.set) · 렌더러가 바뀐 설정으로 다시 만듦
    const b = open(); b.draw(); const plain = { cuts: b.rr.rt?.cuts ?? [], ...look(b.canvas) }
    api.rtDebug.set(api.parseRtDebug({ CW_RT_OFF: 'vpl,water,relief,fog' })); await wait(50); b.draw(); await wait(50); b.draw()
    const offd = { cuts: b.rr.rt?.cuts ?? [], mode: b.rr.rtMode, fogSteps: b.rr.rt?.fogSteps, ...look(b.canvas) }
    api.rtDebug.set(api.parseRtDebug({ CW_RT_FORCE: 'safe' })); await wait(50); b.draw(); await wait(50); b.draw()
    const forced = { mode: b.rr.rtMode, statsMode: b.rr.rt?.mode ?? null, cuts: b.rr.rt?.cuts ?? [], ...look(b.canvas) }
    api.rtDebug.set(api.parseRtDebug({ CW_RT_FORCE: 'studio' })); await wait(50); b.draw(); await wait(50); b.draw()
    const studio = { mode: b.rr.rtMode, rt: !!b.rr.rt, ...look(b.canvas) }
    api.rtDebug.set(api.parseRtDebug({})); await wait(50); b.draw(); await wait(50)
    const back = { mode: b.rr.rtMode, cuts: b.rr.rt?.cuts ?? [] }
    b.rr.dispose()
    return { first, once, stay, twice, diag, d0, plain, offd, forced, studio, back }
  })
  console.log('RT-TDR-01', JSON.stringify(r))
  expect(r.first.mode).toBe('full'); expect(r.first.alpha).toBe(1)
  // ① 한 번 잃음 → 안전 길(한 단) · 되살면 안전 길로 그림 · 몇 장 더 그려도 안전 길
  expect(r.once.during.mode).toBe('safe'); expect(r.once.during.issue).toBe('실시간 길 그리는 중 GPU 문맥 잃음(다시 여는 중) → 안전 길(P43 방식)으로 그림')
  expect(r.once.after.mode).toBe('safe'); expect(r.once.after.statsMode).toBe('safe'); expect(r.once.after.alpha).toBe(1); expect(r.once.after.mean).toBeGreaterThan(3)
  expect(r.stay.mode).toBe('safe'); expect(r.stay.issue).toContain('(다시 열었음)')
  // ② 안전 길에서 또 잃음 → 스튜디오 빛(그림은 나옴)
  expect(r.twice.during.mode).toBe('studio'); expect(r.twice.during.issue).toMatch(/^안전 길\(P43 방식\) 그리는 중 GPU 문맥 잃음\(다시 여는 중\) · 문맥 잃음 \d+번 → 스튜디오 빛으로 그림$/)
  expect(r.twice.after.mode).toBe('studio'); expect(r.twice.after.alpha).toBeGreaterThan(0.5)
  // ③ 진단 수
  expect(r.diag.lost - r.d0.lost).toBe(2); expect(r.diag.restored - r.d0.restored).toBe(2); expect(r.diag.lostMode).toBe('safe'); expect(r.diag.mode).toBe('studio')
  // ④ 항 끄기 → 다시 만든 지금 길 · 그림 있음 · 끈 항이 글로
  expect(r.plain.cuts).toEqual([]); expect(r.offd.mode).toBe('full'); expect(r.offd.cuts).toEqual(['끔 vpl', '끔 water', '끔 relief', '끔 fog']); expect(r.offd.fogSteps).toBe(0); expect(r.offd.alpha).toBe(1); expect(r.offd.mean).toBeGreaterThan(3)
  expect(r.forced.mode).toBe('safe'); expect(r.forced.statsMode).toBe('safe'); expect(r.forced.cuts).toEqual(['끔 shadow8', '끔 pcfloop', '끔 vpl', '끔 water', '끔 relief', '끔 tone3d']); expect(r.forced.alpha).toBe(1)
  expect(r.studio.mode).toBe('studio'); expect(r.studio.rt).toBe(false); expect(r.studio.alpha).toBeGreaterThan(0.5)
  expect(r.back.mode).toBe('full'); expect(r.back.cuts).toEqual([])
})
