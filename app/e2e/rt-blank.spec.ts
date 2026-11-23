/**
 * RT-BLANK-01(PC P44 · Windows NVIDIA ANGLE D3D11 · 조수정 장 IV 프레임 4241 '중간'): 머리글은 "GPU 13.2 ms"를 재는데 3D 화면은 통째로 비어 회색 바탕만 보임.
 * VM(Chromium WebGL2 소프트웨어)에서는 재현이 안 돼(원인 미확정) — 그래서 **어떤 까닭이든** 빈 화면만 남지 않게: 실시간 길이 못 그리면 까닭을 글로 남기고
 * 한 단 낮은 길로(지금 길 → 안전 길(P43 방식 셰이더) → 스튜디오 빛) 바로 다시 그림.
 * 확인: ① 보기 표·간접광 점·세계 보이는 몫이 없는 답(옛 사이드카·칸 빠진 답)도 그대로 그림(까닭 없음) ② 일부러 깨진 셰이더(지금 길만) → 안전 길 + 까닭 글
 * ③ 둘 다 깨짐 → 스튜디오 빛 + 까닭 ④ 캔버스에 아무것도 안 그리는 셰이더(PC 빈 화면 모양) → 가운데 화소 검사가 잡아 안전 길로 그 장을 다시 ⑤ GPU 문맥 잃음 → 까닭 글 · 되살면 안전 길로 다시 그림.
 * 등급: e2e-visual + 수 — 진짜 Chromium WebGL2 · 조수정 비슷한 시험 장면. PC D3D11 원인 자체를 재현한 시험은 아님(정직).
 */
import { test, expect } from './fixtures.ts'
import { fileURLToPath } from 'node:url'
import { rolldown } from 'rolldown'

const here = (p: string) => fileURLToPath(new URL(p, import.meta.url))
type Any = any // eslint-disable-line @typescript-eslint/no-explicit-any
/** 'Standard' 보기 변환 표(rt-light와 같음) — 표가 있는 답(지금 길의 3D 텍스처)도 그대로 그려지는지 */
function standardLut(n = 33, lo = -13, hi = 7) {
  const enc = (x: number) => { const c = Math.min(1, x); return c <= 0.0031308 ? c * 12.92 : 1.055 * c ** (1 / 2.4) - 0.055 }
  const u = new Uint8Array(n * n * n * 6), f = (i: number) => Math.round(enc(2 ** (lo + (hi - lo) * i / (n - 1))) * 65535)
  for (let b = 0; b < n; b++) for (let g = 0; g < n; g++) for (let r = 0; r < n; r++) { const j = ((b * n + g) * n + r) * 6;[f(r), f(g), f(b)].forEach((v, c) => { u[j + c * 2] = v & 255; u[j + c * 2 + 1] = v >> 8 }) }
  return { n, lo, hi, rgb16: Buffer.from(u).toString('base64'), key: 'Standard|None|1|sRGB' }
}
async function bundle() {
  const b = await rolldown({ input: here('../src/app/blend-rt-test-entry.ts'), platform: 'browser', logLevel: 'warn' })
  try { const { output } = await b.generate({ format: 'iife' }); return (output.find((o) => o.type === 'chunk') as { code: string }).code } finally { await b.close() }
}

test('RT-BLANK-01 실시간 화면이 못 그리면 까닭을 글로 · 한 단 낮은 길로 그림(빈 화면 없음)', async ({ page }) => {
  test.setTimeout(300_000)
  const W = 320, H = 180
  await page.route('http://rt.test/**', (route: Any) => route.fulfill({ contentType: 'text/html', body: `<html><body style="margin:0;background:#000"><canvas id="c" width="${W}" height="${H}"></canvas></body></html>` }))
  await page.goto('http://rt.test/')
  await page.addScriptTag({ content: await bundle() })
  const r = await page.evaluate(async (LUT: Any) => {
    const g = globalThis as Any, api = g.__blendRt, meshes = api.tidewellLikeMeshes(), fit = api.fitOf(meshes)
    const fresh = () => { const old = g.document.getElementById('c'); const c = g.document.createElement('canvas'); c.id = 'c'; c.width = old.width; c.height = old.height; old.replaceWith(c); return c }
    /** 가운데 칸: 알파가 있는 화소 몫 · 밝기 평균(0..255) */
    const look = (canvas: Any) => { const gl = canvas.getContext('webgl2'), w = canvas.width, h = canvas.height, buf = new Uint8Array(w * h * 4); gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, buf)
      let lit = 0, sum = 0, n = 0; for (let y = Math.floor(h * 0.25); y < h * 0.75; y++) for (let x = Math.floor(w * 0.25); x < w * 0.75; x++) { const i = (y * w + x) * 4; if (buf[i + 3]! > 0) lit++; sum += buf[i]! + buf[i + 1]! + buf[i + 2]!; n++ }
      return { alpha: lit / n, mean: sum / n / 3 } }
    const shot = async (scene: Any, defs: string[] = []) => {
      const canvas = fresh(); api.setRtShaderDefines(defs)
      const rr = api.createRenderer(canvas); rr.setMeshes(meshes); rr.setScene(scene); rr.setTier('mid')
      const cam = api.cameraMatrices(api.TIDEWELL_CAMERA, canvas.width, canvas.height, fit)
      rr.draw({ ...cam, grid: false, time: 1 })
      await new Promise((d) => setTimeout(d, 300)) // RT-TDR-01: 빈 화면은 문맥 잃음이 아닌지 잠깐 확인한 뒤 한 단 낮춰 그 장을 다시 그림(blend-rt-ladder CONFIRM_MS)
      rr.draw({ ...cam, grid: false, time: 1 }); const px = look(canvas) // 캔버스는 합성 뒤 지워짐(preserveDrawingBuffer 없음) — 다시 그리고 바로 읽음
      const out = { ...px, mode: rr.rtMode, issue: rr.rtIssue, statsMode: rr.rt?.mode ?? null, checks: rr.rt?.health?.checks ?? 0, glError: rr.rt?.health?.glError ?? null }
      rr.dispose(); api.setRtShaderDefines([]); return out
    }
    const base = () => api.rtSceneOf(api.TIDEWELL_SCENE)
    const full = () => ({ ...base(), viewLut: api.viewLutOf(LUT), world: { ...base().world, visibility: 0.5 }, bounce: api.bounceOf({ bounces: 4, vpl: [[fit.c[0], fit.c[1], fit.c[2] - fit.r * 0.3, 0, 0, 1, 0.5, 'TW_CavernMat', { PoolGlow: 1 }]] }) })
    const bare = () => { const s = base(); delete s.viewLut; delete s.bounce; if (s.view) delete s.view.lut; s.world = { ...s.world }; delete s.world.visibility; s.materials = s.materials.map((m: Any) => { const x = { ...m }; delete x.relief; return x }); return s }
    const ok = await shot(full()), noLut = await shot(bare())
    const brokeFull = await shot(full(), ['RT_BREAK_FULL']), brokeAll = await shot(full(), ['RT_BREAK_ALL']), blank = await shot(full(), ['RT_BLANK_FULL'])
    // ⑤ 문맥 잃음 → 되살림(같은 캔버스 · 렌더러가 스스로 다시 만듦)
    const canvas = fresh(), rr = api.createRenderer(canvas); rr.setMeshes(meshes); rr.setScene(full()); rr.setTier('mid')
    const cam = api.cameraMatrices(api.TIDEWELL_CAMERA, canvas.width, canvas.height, fit); rr.draw({ ...cam, grid: false, time: 1 })
    const before = look(canvas), lose = canvas.getContext('webgl2').getExtension('WEBGL_lose_context')
    lose.loseContext(); await new Promise((d) => setTimeout(d, 200))
    const lostIssue = rr.rtIssue, lostMode = rr.rtMode
    lose.restoreContext(); await new Promise((d) => setTimeout(d, 600))
    rr.draw({ ...cam, grid: false, time: 1 }); const after = look(canvas)
    const restored = { before, after, lostIssue, lostMode, issue: rr.rtIssue, mode: rr.rtMode, statsMode: rr.rt?.mode ?? null }
    rr.dispose()
    return { ok, noLut, brokeFull, brokeAll, blank, restored }
  }, standardLut())
  console.log('RT-BLANK-01', JSON.stringify(r))
  // ① 보통 · 칸 빠진 답: 지금 길 그대로 · 까닭 없음 · 그림 있음
  for (const s of [r.ok, r.noLut]) { expect(s.mode).toBe('full'); expect(s.issue).toBeNull(); expect(s.alpha).toBe(1); expect(s.mean).toBeGreaterThan(3); expect(s.checks).toBeGreaterThan(0); expect(s.glError).toBeNull() }
  // ② 지금 길 셰이더만 깨짐 → 안전 길(같은 장면 빛) · 까닭 = 셰이더 못 만듦 + 컴파일 기록 첫 줄
  expect(r.brokeFull.mode).toBe('safe'); expect(r.brokeFull.statsMode).toBe('safe'); expect(r.brokeFull.alpha).toBe(1); expect(r.brokeFull.mean).toBeGreaterThan(3)
  expect(r.brokeFull.issue).toMatch(/^실시간 길 셰이더 못 만듦\(셰이더 컴파일 실패 .*deliberately broken.*\) → 안전 길\(P43 방식\)으로 그림$/)
  // 안전 길 그림은 지금 길과 가까움(같은 빛·재질 — 빠진 것은 간접광 점·물 안쪽·노드 바위·톤 표뿐 · 이 시험 장면은 그 칸이 거의 없음)
  expect(Math.abs(r.brokeFull.mean - r.noLut.mean)).toBeLessThan(r.noLut.mean * 0.5)
  // ③ 둘 다 깨짐 → 스튜디오 빛(그림은 나옴) · 까닭 두 단
  expect(r.brokeAll.mode).toBe('studio'); expect(r.brokeAll.alpha).toBeGreaterThan(0.5); expect(r.brokeAll.issue).toMatch(/^안전 길\(P43 방식\) 셰이더 못 만듦.* → 스튜디오 빛으로 그림$/)
  // ④ 캔버스에 아무것도 안 그림(PC 모양) → 첫 장의 가운데 화소 검사가 잡고 그 장을 안전 길로 다시 — 빈 화면이 안 남음
  expect(r.blank.mode).toBe('safe'); expect(r.blank.alpha).toBe(1); expect(r.blank.mean).toBeGreaterThan(3); expect(r.blank.issue).toMatch(/^실시간 길 빈 화면\(가운데 화소 알파 0\) → 안전 길\(P43 방식\)으로 그림$/)
  // ⑤ 문맥 잃음: 까닭 글 · 되살면 안전 길로 다시 그림
  expect(r.restored.before.alpha).toBe(1)
  expect(r.restored.lostIssue).toBe('실시간 길 그리는 중 GPU 문맥 잃음(다시 여는 중) → 안전 길(P43 방식)으로 그림')
  expect(r.restored.mode).toBe('safe'); expect(r.restored.statsMode).toBe('safe'); expect(r.restored.after.alpha).toBe(1); expect(r.restored.after.mean).toBeGreaterThan(3)
  expect(r.restored.issue).toContain('다시 열었음')
})
