/**
 * TIDE-LIGHT-01(TIDE-ROCK-01 '다음 후보' · 장 IV 벽 화면 밝기 Cycles 0.121 / 실시간 0.201): 빛마다 하나씩 켜서 잰 원인(tools/rt-light-split.ts · rt-cycles-lights.py)
 *  ① 톤: 근사 AgX(three.js + Look 대비)가 어두운 곳에서 Blender보다 밝음(선형 벽은 실시간이 오히려 어두웠음) → 사이드카가 Blender OCIO 그대로 만든 보기 변환 표(view.lut)
 *  ② 그림자: 다섯 칸이라 여섯째 빛(CausticDown)은 그림자 없이 벽까지 · '낮음'은 셋 → 모든 단계에서 그림자 켠 빛은 다
 *  ③ 세계 빛: 가림 없이 닫힌 동굴 벽까지(장 I 벽 실시간 0.0018 · Cycles 0) → 사이드카 world.visibility(BVH 광선)
 *  ④ 튄 빛: Cycles 벽이 받는 PoolGlow 빛의 ~96 %가 튄 빛 → 간접광 점(사이드카 bounce)
 * 등급: e2e-visual + 수 — 진짜 Chromium WebGL2(SwiftShader) · 조수정 비슷한 시험 장면 · RT_LINEAR(장면 선형 그림)과 견줌.
 */
import { test, expect } from './fixtures.ts'
import { fileURLToPath } from 'node:url'
import { mkdirSync, writeFileSync } from 'node:fs'
import { rolldown } from 'rolldown'

const here = (p: string) => fileURLToPath(new URL(p, import.meta.url))
type Any = any // eslint-disable-line @typescript-eslint/no-explicit-any
async function bundle() {
  const b = await rolldown({ input: here('../src/app/blend-rt-test-entry.ts'), platform: 'browser', logLevel: 'warn' })
  try { const { output } = await b.generate({ format: 'iife' }); return (output.find((o) => o.type === 'chunk') as { code: string }).code } finally { await b.close() }
}
/** 'Standard' 보기 변환 표(시험용 — 표시 = sRGB(선형)) : 표가 쓰이면 그림 = 선형 그림 × 2^노출 */
function standardLut(n = 33, lo = -13, hi = 7) {
  const enc = (x: number) => { const c = Math.min(1, x); return c <= 0.0031308 ? c * 12.92 : 1.055 * c ** (1 / 2.4) - 0.055 }
  const u = new Uint8Array(n * n * n * 6), f = (i: number) => Math.round(enc(2 ** (lo + (hi - lo) * i / (n - 1))) * 65535)
  for (let b = 0; b < n; b++) for (let g = 0; g < n; g++) for (let r = 0; r < n; r++) { const j = ((b * n + g) * n + r) * 6;[f(r), f(g), f(b)].forEach((v, c) => { u[j + c * 2] = v & 255; u[j + c * 2 + 1] = v >> 8 }) }
  return { n, lo, hi, rgb16: Buffer.from(u).toString('base64'), key: 'Standard|None|1|sRGB' }
}

test('TIDE-LIGHT-01 보기 변환 표 · 빛마다 그림자 · 세계 빛 보이는 몫 · 간접광 점', async ({ page }) => {
  test.setTimeout(300_000)
  const W = 320, H = 180
  await page.route('http://rt.test/**', (route: Any) => route.fulfill({ contentType: 'text/html', body: `<html><body style="margin:0;background:#000"><canvas id="c" width="${W}" height="${H}"></canvas></body></html>` }))
  await page.goto('http://rt.test/')
  await page.addScriptTag({ content: await bundle() })
  const r = await page.evaluate(async (LUT: Any) => {
    const g = globalThis as Any, api = g.__blendRt, meshes = api.tidewellLikeMeshes(), fit = api.fitOf(meshes)
    const shot = (scene: Any, tier: string, defs: string[] = []) => {
      const canvas = g.document.getElementById('c'); api.setRtShaderDefines(defs)
      const rr = api.createRenderer(canvas); rr.setMeshes(meshes); rr.setScene(scene); rr.setTier(tier)
      const cam = api.cameraMatrices(api.TIDEWELL_CAMERA, canvas.width, canvas.height, fit)
      const t0 = performance.now(); rr.draw({ ...cam, grid: false, time: 1 }); const ms = performance.now() - t0
      const gl = canvas.getContext('webgl2'), w = canvas.width, h = canvas.height, buf = new Uint8Array(w * h * 4); gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, buf)
      const stats = rr.rt ? { ...rr.rt } : null, err = gl.getError(), png = canvas.toDataURL('image/png'); rr.dispose?.(); api.setRtShaderDefines([]); return { buf, w, h, err, stats, ms, png }
    }
    const lin = (v: number) => { const c = v / 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4 }
    /** 가운데(비네트 거의 없음) 사각형 평균 — 선형 휘도 */
    const mean = (s: Any, x0 = 0.3, x1 = 0.7, y0 = 0.3, y1 = 0.7) => { let a = 0, n = 0
      for (let y = Math.floor(s.h * y0); y < s.h * y1; y++) for (let x = Math.floor(s.w * x0); x < s.w * x1; x++) { const i = (y * s.w + x) * 4; a += 0.2126 * lin(s.buf[i]) + 0.7152 * lin(s.buf[i + 1]) + 0.0722 * lin(s.buf[i + 2]); n++ }
      return a / n }
    const base = () => { const s = api.rtSceneOf(api.TIDEWELL_SCENE); return { ...s, exposure: 0 } }
    // ① 표: Standard 표면 그림 = 선형 그림(블룸 0.04 몫만큼만 다름) · 표 없음(AgX 근사)은 다른 곡선
    const linear = shot(base(), 'high', ['RT_LINEAR']), withLut = shot({ ...base(), viewLut: api.viewLutOf(LUT) }, 'high'), agx = shot(base(), 'high')
    // ② 여섯째 빛도 그림자('낮음'까지)
    const six = base(); six.lights = [...six.lights, { ...six.lights[0], name: 'Sixth', energy: six.lights[0].energy * 0.01 }]
    const low = shot(six, 'low')
    // ③ 세계 빛 보이는 몫: 빛 없이 밝은 세계 · 0이면 겉면은 어두움(방출만) · 1이면 밝음
    const worldOnly = (vis: number | undefined) => ({ ...base(), lights: [], world: { ...base().world, color: [0.2, 0.2, 0.2], strength: 1, fog: undefined, fogVolumes: [], ...(vis !== undefined ? { visibility: vis } : {}) } })
    const w0 = shot(worldOnly(0), 'high', ['RT_LINEAR']), w1 = shot(worldOnly(1), 'high', ['RT_LINEAR']), wNone = shot(worldOnly(undefined), 'high', ['RT_LINEAR'])
    // ④ 간접광 점: 빛 하나(PoolGlow)의 덩이를 동굴 가운데 바닥에 — 있으면 밝아짐 · 와트 두 배면 더한 몫도 두 배(지금 와트를 따름)
    const one = (k: number, vpl: boolean) => { const s = base(), L = s.lights.find((l: Any) => l.name === 'PoolGlow'); s.lights = [{ ...L, energy: L.energy * k }]
      s.world = { ...s.world, color: [0, 0, 0], fog: undefined, fogVolumes: [] }
      if (vpl) s.bounce = api.bounceOf({ bounces: 4, vpl: [[fit.c[0], fit.c[1], fit.c[2] - fit.r * 0.3, 0, 0, 1, 0.5, 'TW_CavernMat', { PoolGlow: 1 }]] })
      return s }
    const v0 = shot(one(1, false), 'high', ['RT_LINEAR']), v1 = shot(one(1, true), 'high', ['RT_LINEAR']), v0b = shot(one(2, false), 'high', ['RT_LINEAR']), v1b = shot(one(2, true), 'high', ['RT_LINEAR'])
    const full = (s: Any) => mean(s, 0, 1, 0, 1)
    const diff = (a: Any, b: Any) => { let d = 0, n = 0; for (let y = Math.floor(a.h * 0.3); y < a.h * 0.7; y++) for (let x = Math.floor(a.w * 0.3); x < a.w * 0.7; x++) { const i = (y * a.w + x) * 4; for (let c = 0; c < 3; c++) d += Math.abs(a.buf[i + c] - b.buf[i + c]) / 255; n += 3 } return d / n }
    return { lin: mean(linear), lut: mean(withLut), agx: mean(agx), dLut: diff(withLut, linear), dAgx: diff(agx, linear), errs: [linear, withLut, agx, low, w0, w1, v0, v1].map((s) => s.err), lowStats: low.stats, highStats: agx.stats,
      w0: full(w0), w1: full(w1), wNone: full(wNone), v0: full(v0), v1: full(v1), v0b: full(v0b), v1b: full(v1b), ms: { agx: agx.ms, lut: withLut.ms, vpl: v1.ms, novpl: v0.ms },
      pngs: { linear: linear.png, lut: withLut.png, agx: agx.png, vpl0: v0.png, vpl1: v1.png } }
  }, standardLut())
  mkdirSync('test-results', { recursive: true })
  for (const [k, v] of Object.entries(r.pngs as Record<string, string>)) writeFileSync(`test-results/rt-light-${k}.png`, Buffer.from(v.split(',')[1]!, 'base64'))
  console.log('TIDE-LIGHT-01', JSON.stringify({ ...r, pngs: undefined }))
  expect(r.errs.every((e: number) => e === 0)).toBe(true)
  // ① 표를 쓰면 그림 = 장면 선형(노출 0 · Standard) — 블룸 0.04 몫 안 · 근사 AgX는 다른 값
  expect(r.lut / r.lin).toBeGreaterThan(0.95); expect(r.lut / r.lin).toBeLessThan(1.12)
  expect(r.dLut).toBeLessThan(0.02); expect(r.dAgx).toBeGreaterThan(r.dLut * 2.5) // 화소마다: 표 = 선형 그림 · 근사 AgX는 곡선이 달라 떨어짐
  // ② 낮음에서도 빛 여섯 모두 그림자(예전 셋)
  expect(r.lowStats.lights).toBe(6); expect(r.lowStats.shadows).toBe(6); expect(r.highStats.shadows).toBe(5)
  // ③ 닫힌 장면(보이는 몫 0) — 세계 빛이 겉면에 안 옴 · 칸 없으면 예전(1)
  expect(r.w0).toBeLessThan(r.w1 * 0.25); expect(Math.abs(r.wNone - r.w1)).toBeLessThan(r.w1 * 0.02)
  // ④ 간접광 점이 더해짐 · 지금 와트를 따름(두 배 → 더한 몫 두 배 · 선형 그림이 8비트라 ±20 %)
  const d1 = r.v1 - r.v0, d2 = r.v1b - r.v0b
  expect(d1).toBeGreaterThan(r.v0 * 0.03); expect(d2 / d1).toBeGreaterThan(1.6); expect(d2 / d1).toBeLessThan(2.4)
})
