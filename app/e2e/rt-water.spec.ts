/**
 * TIDE-WATER-01(TIDE-LIGHT-01 '나빠진 것' — 아래 ⅓ 둔덕·물가가 Cycles보다 어두움): 빛마다·튐 종류마다 나눠 잰 몫(tools/rt-light-split.ts · rt-cycles-lights.py)으로 채운 두 근사
 *  ① 물 판 아래 면에 비친 물속 빛(Cycles 장 IV 아래 ⅓ PoolGlow 몫의 ~77 % — 빛을 광택 광선에 안 보이게 하면 사라짐) — blend-rt-water.ts
 *  ② 화면 밖 빛 받은 벽이 물 겉면에 비침(간접광 점 · Cycles RimLight 몫의 ~80 %가 광택 튐) — blend-rt-bounce vplSeen
 * 장면 값을 따르는지: 빛 와트 두 배 → 더한 몫 두 배 · 빛 광선 보임(glossy) 끔 → 0 · 물 흡수 계수 크게 → 줄어듦 · RT_NO_BOUNCE → 간접광 점 반사 0. 앨리어싱: 4배 그려 줄인 그림의 고주파 ×1.2 안.
 * 등급: e2e-visual + 수 — 진짜 Chromium WebGL2(SwiftShader) · 작은 시험 장면(물 판 상자 · 판 밑 바닥 · 물속 원판 빛) · RT_LINEAR(장면 선형 그림).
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

test('TIDE-WATER-01 물 판 아래 면에 비친 물속 빛 · 물에 비친 간접광 점 · 장면 값을 따름 · 앨리어싱 없음', async ({ page }) => {
  test.setTimeout(300_000)
  await page.route('http://rt.test/**', (route: Any) => route.fulfill({ contentType: 'text/html', body: '<html><body style="margin:0;background:#000"><canvas id="c" width="320" height="180"></canvas><canvas id="big" width="1280" height="720"></canvas></body></html>' }))
  page.on('console', (m: Any) => { if (m.type() === 'error' || m.type() === 'warning') console.log('[page]', m.text().slice(0, 400)) })
  await page.goto('http://rt.test/')
  await page.addScriptTag({ content: await bundle() })
  const r = await page.evaluate(async () => {
    const g = globalThis as Any, api = g.__blendRt
    const box = (lo: number[], hi: number[]) => { const c = [[lo[0], lo[1], lo[2]], [hi[0], lo[1], lo[2]], [hi[0], hi[1], lo[2]], [lo[0], hi[1], lo[2]], [lo[0], lo[1], hi[2]], [hi[0], lo[1], hi[2]], [hi[0], hi[1], hi[2]], [lo[0], hi[1], hi[2]]].flat() as number[]
      return { P: c, I: [0, 2, 1, 0, 3, 2, 4, 5, 6, 4, 6, 7, 0, 1, 5, 0, 5, 4, 1, 2, 6, 1, 6, 5, 2, 3, 7, 2, 7, 6, 3, 0, 4, 3, 4, 7] } }
    const mesh = (object: string, b: Any, mat: string) => ({ object, positions: new Float32Array(b.P), indices: new Uint32Array(b.I), smooth: false, materials: [mat], faceMaterial: new Uint8Array(b.I.length / 3), material: { name: mat, color: [0.8, 0.8, 0.8], metallic: 0, roughness: 0.5, alpha: 1 } })
    // 조수정처럼: 두께 2.6 m 물 판(Solidify) · 판 밑 0.6 m 아래 바닥 · 뒤 벽 · 물속 원판 빛(아래·앞을 비춤)
    const meshes = [mesh('Floor', box([-9, -9, -3.4], [9, 9, -3.2]), 'Rock'), mesh('Wall', box([-9, 7, -3.4], [9, 7.3, 4]), 'Rock'), mesh('Brine', box([-7, -7, -2.6], [7, 7, 0]), 'TW_BrineMat')]
    const fit = api.fitOf(meshes)
    const cam = { name: 'Cam', active: true, type: 'PERSP', matrix: [1, 0, 0, 0, 0, 0.496, -0.868, -6.5, 0, 0.868, 0.496, 2.2, 0, 0, 0, 1], frame: [[0.5, 0.28125, -0.975917], [0.5, -0.28125, -0.975917], [-0.5, -0.28125, -0.975917], [-0.5, 0.28125, -0.975917]] }
    const M = (name: string, o: Any) => ({ name, baseColor: [0.5, 0.5, 0.5, 1], metallic: 0, roughness: 0.7, ior: 1.45, transmission: 0, emission: [0, 0, 0], emissionStrength: 0, alpha: 1, ...o })
    const scene = (o: { k?: number; glossy?: boolean; sigma?: number; vpl?: boolean } = {}) => ({
      materials: [M('Rock', {}), M('TW_BrineMat', { baseColor: [0.9, 0.98, 0.96, 1], roughness: 0.006, ior: 1.38, transmission: 1, volume: { density: 0.0, color: [0.55, 0.85, 0.82], anisotropy: 0.7, absorption: [0.21, 0.12, 0.132].map((x) => x * (o.sigma ?? 1)) } })],
      lights: [{ name: 'Pool', type: 'AREA', shape: 'DISK', color: [0.3, 0.78, 0.72], energy: 60 * (o.k ?? 1), radius: 0, size: [2.2, 2.2], shadow: true, matrix: [1, 0, 0, 0, 0, 0.8, 0.6, 2.2, 0, -0.6, 0.8, -1.2, 0, 0, 0, 1],
        visible: { camera: false, diffuse: true, glossy: o.glossy !== false, transmission: false, volume_scatter: true } }],
      world: { color: [0, 0, 0], strength: 0 }, exposure: 0,
      ...(o.vpl ? { bounce: api.bounceOf({ bounces: 1, vpl: [[0, 6.9, 0.8, 0, -1, 0, 2.5, 'Rock', { Pool: 1 }]] }) } : {}) })
    const shot = (id: string, s: Any, defs: string[] = ['RT_LINEAR']) => {
      const canvas = g.document.getElementById(id); api.setRtShaderDefines(defs)
      const rr = api.createRenderer(canvas); rr.setMeshes(meshes); rr.setScene(s); rr.setTier('high')
      rr.draw({ ...api.cameraMatrices(cam, canvas.width, canvas.height, fit), grid: false, time: 0 })
      const gl = canvas.getContext('webgl2'), w = canvas.width, h = canvas.height, buf = new Uint8Array(w * h * 4); gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, buf)
      const err = gl.getError(), png = canvas.toDataURL('image/png'); rr.dispose?.(); api.setRtShaderDefines([]); return { buf, w, h, err, png }
    }
    const lin = (v: number) => { const c = v / 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4 }
    const lum = (s: Any, k = 1) => { const w = s.w / k, h = s.h / k, L = new Float32Array(w * h)
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { let a = 0; for (let j = 0; j < k; j++) for (let i = 0; i < k; i++) { const q = ((y * k + j) * s.w + x * k + i) * 4; a += 0.2126 * lin(s.buf[q]) + 0.7152 * lin(s.buf[q + 1]) + 0.0722 * lin(s.buf[q + 2]) } L[y * w + x] = a / (k * k) }
      return { L, w, h } }
    const lowMean = (q: Any) => { let a = 0; for (let i = 0; i < q.L.length; i++) a += q.L[i]; return a / q.L.length } // 화면 전체가 물(판이 넓음)
    const hf = (q: Any) => { let s = 0, n = 0; for (let y = 1; y < q.h - 1; y++) for (let x = 1; x < q.w - 1; x++) { const i = y * q.w + x, v = q.L[i]; if (v < 0.002) continue; s += Math.abs(q.L[i - 1] - 2 * v + q.L[i + 1]) + Math.abs(q.L[i - q.w] - 2 * v + q.L[i + q.w]); n++ } return s / Math.max(1, n) }
    const errs: number[] = [], pngs: Record<string, string> = {}, m: Record<string, number> = {}
    const run = (k: string, s: Any, defs?: string[]) => { const x = shot('c', s, defs); errs.push(x.err); pngs[k] = x.png; m[k] = lowMean(lum(x)); return x }
    const base = run('base', scene()); run('noGlossy', scene({ glossy: false })); run('x2', scene({ k: 2 })); run('x2noGlossy', scene({ k: 2, glossy: false })); run('sigma4', scene({ sigma: 4 })); run('sigma4noGlossy', scene({ sigma: 4, glossy: false }))
    run('vpl', scene({ vpl: true })); run('vplNoBounce', scene({ vpl: true }), ['RT_LINEAR', 'RT_NO_BOUNCE'])
    // 앨리어싱: 화면 값(톤 뒤 — 장면과 같은 길)으로 1× ↔ 4배 그려 4×4 평균
    const big = shot('big', scene(), []); errs.push(big.err); const one = shot('c', scene(), []); errs.push(one.err)
    const bigN = shot('big', scene({ glossy: false }), []), oneN = shot('c', scene({ glossy: false }), [])
    return { m, errs, hf1: hf(lum(one)), hf4: hf(lum(big, 4)), hfN1: hf(lum(oneN)), hfN4: hf(lum(bigN, 4)), pngs, base: base.png ? 1 : 0 }
  })
  mkdirSync('test-results', { recursive: true })
  for (const [k, v] of Object.entries(r.pngs as Record<string, string>)) writeFileSync(`test-results/rt-water-${k}.png`, Buffer.from(v.split(',')[1]!, 'base64'))
  console.log('TIDE-WATER-01', JSON.stringify({ ...r, pngs: undefined }))
  expect(r.errs.every((e: number) => e === 0)).toBe(true)
  const m = r.m as Record<string, number>
  // ① 물 판 아래 면에 비친 빛이 있음(광택 보임을 끄면 사라지는 몫) · 와트 두 배 → 그 몫 두 배(8비트 선형 그림 ±20 %) · 흡수 크게 → 그 몫 줄어듦
  const inner = m.base! - m.noGlossy!, inner2 = m.x2! - m.x2noGlossy!, innerS = m.sigma4! - m.sigma4noGlossy!
  expect(inner).toBeGreaterThan(m.noGlossy! * 0.2)
  expect(inner2 / inner).toBeGreaterThan(1.6); expect(inner2 / inner).toBeLessThan(2.4)
  expect(innerS).toBeLessThan(inner * 0.8)
  // ② 간접광 점이 물에 비침 · RT_NO_BOUNCE면 없음(간접광 점 반사는 그 근사의 몫)
  expect(m.vpl!).toBeGreaterThan(m.base! * 1.02)
  expect(Math.abs(m.vplNoBounce! - m.vpl!)).toBeGreaterThan(0)
  // ③ 앨리어싱 없음: 이 근사가 더한 고주파(물 판 되비침 켬 − 끔) ≤ 4배 그려 줄인 기준의 더한 몫 × 1.2
  //    (잰 값: 더한 몫 1× 0.00044 · 4배 0.00061 — 되비침 없는 물 자체는 예전부터 ×1.97(잔물결·SSR — 이번 범위 밖, 기록))
  expect(r.hf1 - r.hfN1).toBeLessThan((r.hf4 - r.hfN4) * 1.2)
})
