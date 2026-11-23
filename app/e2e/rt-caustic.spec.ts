/**
 * TIDE-CAUSTIC-01(TIDE-WATER-01 '남은 것' — 장 I·II 아래 ⅓이 Cycles보다 어두움): 결정·물을 **지나는** 빛과 방출 겉면 빛
 *  ① 투과 그림자 + 빛 모임(blend-rt-caustic): 투과 광선에 보이는 빛만 · 장면 Cycles caustics_refractive · 투과 튐 상한 · 재질 투과·흡수를 따름
 *  ② 방출 겉면 → 간접광 점(blend-rt-emit): 방출 세기(장면 값)를 따름 · RT_NO_BOUNCE면 없음
 * 장면 값을 따르는지: 칸 없음 = refractive 끔 = 빛 transmission 끔 = 투과 튐 1(두 겉면이 필요) → 모두 예전(막힘)과 같은 그림 · 흡수 ×4 → 줄어듦 · 투과 0.5 → 줄어듦 ·
 * 와트 두 배 → 지난 몫 두 배 · 방출 세기 두 배 → 비춘 몫 두 배. 앨리어싱: 지난 몫의 고주파 1× ≤ 4배 그려 줄인 기준 × 1.2.
 * 등급: e2e-visual + 수 — 진짜 Chromium WebGL2(SwiftShader) · 작은 시험 장면(바닥 · 유리 판 · 위 스폿 · 방출 상자) · RT_LINEAR(장면 선형 그림).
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

test('TIDE-CAUSTIC-01 유리를 지나는 빛 · 방출 겉면 빛 · 장면 값을 따름 · 앨리어싱 없음', async ({ page }) => {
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
    const meshes = [mesh('Floor', box([-6, -6, -0.2], [6, 6, 0]), 'Rock'), mesh('Slab', box([-1.2, -1.2, 1.0], [1.2, 1.2, 1.5]), 'Glass'), mesh('Lamp', box([2.4, -0.4, 0.3], [3.2, 0.4, 0.9]), 'Lamp')]
    const fit = api.fitOf(meshes)
    const cam = { name: 'Cam', active: true, type: 'PERSP', matrix: [1, 0, 0, 0.6, 0, 0.581, -0.814, -7, 0, 0.814, 0.581, 5, 0, 0, 0, 1], frame: [[0.5, 0.28125, -0.975917], [0.5, -0.28125, -0.975917], [-0.5, -0.28125, -0.975917], [-0.5, 0.28125, -0.975917]] }
    const M = (name: string, o: Any) => ({ name, baseColor: [0.5, 0.5, 0.5, 1], metallic: 0, roughness: 0.7, ior: 1.45, transmission: 0, emission: [0, 0, 0], emissionStrength: 0, alpha: 1, ...o })
    type O = { k?: number; sigma?: number; tw?: number; cau?: false | { refractive?: boolean; transmission?: number }; tvis?: boolean; emit?: number }
    const scene = (o: O = {}) => ({
      materials: [M('Rock', {}), M('Glass', { baseColor: [0.95, 0.97, 1, 1], roughness: 0.08, ior: 1.5, transmission: o.tw ?? 1, volume: { density: 0, color: [1, 1, 1], anisotropy: 0, absorption: [0.3, 0.2, 0.1].map((x) => x * (o.sigma ?? 1)) } }),
        M('Lamp', { baseColor: [0.2, 0.2, 0.2, 1], emission: [1, 0.8, 0.6], emissionStrength: o.emit ?? 0 })],
      lights: [{ name: 'Key', type: 'SPOT', color: [1, 1, 1], energy: 300 * (o.k ?? 1), radius: 0.1, spotSize: 1.3, spotBlend: 0.3, shadow: true, matrix: [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 5, 0, 0, 0, 1],
        visible: { camera: false, diffuse: true, glossy: true, transmission: o.tvis !== false, volume_scatter: true } }],
      world: { color: [0, 0, 0], strength: 0 }, exposure: 0,
      ...(o.cau === false ? {} : { bounce: api.bounceOf({ bounces: 0, vpl: [], caustics: { refractive: o.cau?.refractive ?? true, reflective: true, transmission: o.cau?.transmission ?? 12 } }) }) })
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
    const mean = (q: Any) => { let a = 0; for (let i = 0; i < q.L.length; i++) a += q.L[i]; return a / q.L.length }
    const maxAbs = (a: Any, b: Any) => { let m = 0; for (let i = 0; i < a.buf.length; i++) m = Math.max(m, Math.abs(a.buf[i] - b.buf[i])); return m }
    const diffHf = (a: Any, b: Any) => { let s = 0, n = 0; for (let y = 1; y < a.h - 1; y++) for (let x = 1; x < a.w - 1; x++) { const i = y * a.w + x, d = (j: number) => a.L[j] - b.L[j], v = d(i); if (Math.abs(v) < 0.002) continue; s += Math.abs(d(i - 1) - 2 * v + d(i + 1)) + Math.abs(d(i - a.w) - 2 * v + d(i + a.w)); n++ } return s / Math.max(1, n) }
    const errs: number[] = [], pngs: Record<string, string> = {}, m: Record<string, number> = {}, raw: Record<string, Any> = {}
    const run = (k: string, s: Any, defs?: string[]) => { const x = shot('c', s, defs); errs.push(x.err); pngs[k] = x.png; m[k] = mean(lum(x)); raw[k] = x; return x }
    run('old', scene({ cau: false })); run('base', scene()); run('refrOff', scene({ cau: { refractive: false } })); run('tvisOff', scene({ tvis: false })); run('tb1', scene({ cau: { transmission: 1 } }))
    run('sigma4', scene({ sigma: 4 })); run('sigma4old', scene({ sigma: 4, cau: false })); run('tw05', scene({ tw: 0.5 })); run('tw05old', scene({ tw: 0.5, cau: false })); run('x2', scene({ k: 2 })); run('x2old', scene({ k: 2, cau: false }))
    // 방출만(빛 0 W — 예전 '한 번 튐' 근사가 섞이지 않게)
    run('emit', scene({ emit: 2, k: 0 })); run('emitNB', scene({ emit: 2, k: 0 }), ['RT_LINEAR', 'RT_NO_BOUNCE']); run('emit2', scene({ emit: 4, k: 0 })); run('emit2NB', scene({ emit: 4, k: 0 }), ['RT_LINEAR', 'RT_NO_BOUNCE'])
    const same = { refrOff: maxAbs(raw.old, raw.refrOff), tvisOff: maxAbs(raw.old, raw.tvisOff), tb1: maxAbs(raw.old, raw.tb1) }
    // 앨리어싱: 화면 값(톤 뒤)으로 지난 몫(켬 − 끔)의 고주파 1× ↔ 4배 그려 4×4 평균
    const on1 = shot('c', scene(), []), off1 = shot('c', scene({ cau: false }), []), on4 = shot('big', scene(), []), off4 = shot('big', scene({ cau: false }), [])
    errs.push(on1.err, off1.err, on4.err, off4.err)
    return { m, errs, same, hf1: diffHf(lum(on1), lum(off1)), hf4: diffHf(lum(on4, 4), lum(off4, 4)), pngs }
  })
  mkdirSync('test-results', { recursive: true })
  for (const [k, v] of Object.entries(r.pngs as Record<string, string>)) writeFileSync(`test-results/rt-caustic-${k}.png`, Buffer.from(v.split(',')[1]!, 'base64'))
  console.log('TIDE-CAUSTIC-01', JSON.stringify({ ...r, pngs: undefined }))
  expect(r.errs.every((e: number) => e === 0)).toBe(true)
  const m = r.m as Record<string, number>
  // ① 유리 밑 바닥이 밝아짐(투과 그림자 — 예전엔 유리가 불투명하게 막음)
  const thru = m.base! - m.old!
  expect(thru).toBeGreaterThan(m.old! * 0.05)
  // 장면 값을 따름: 칸 없음 = refractive 끔 = 빛 transmission 끔 = 투과 튐 1 → 예전과 같은 그림(8비트 화소 차 ≤ 1)
  expect(r.same.refrOff).toBeLessThanOrEqual(1); expect(r.same.tvisOff).toBeLessThanOrEqual(1); expect(r.same.tb1).toBeLessThanOrEqual(1)
  // 흡수 ×4 · 투과 0.5 → 지난 몫이 줄어듦 · 와트 두 배 → 지난 몫 두 배(8비트 선형 ±25 %)
  // (판 자신의 모습도 흡수·투과로 바뀌므로 같은 재질의 '예전' 그림과 견줌)
  expect(m.sigma4! - m.sigma4old!).toBeLessThan(thru * 0.85); expect(m.sigma4! - m.sigma4old!).toBeGreaterThan(0)
  expect(m.tw05! - m.tw05old!).toBeLessThan(thru * 0.6); expect(m.tw05! - m.tw05old!).toBeGreaterThan(0)
  const thru2 = m.x2! - m.x2old!
  expect(thru2 / thru).toBeGreaterThan(1.5); expect(thru2 / thru).toBeLessThan(2.5)
  // ② 방출 겉면이 바닥을 비춤(간접광 점) · 방출 세기 두 배 → 비춘 몫 두 배 · RT_NO_BOUNCE면 그 몫 없음
  const lit = m.emit! - m.emitNB!, lit2 = m.emit2! - m.emit2NB!
  expect(lit).toBeGreaterThan(0.0005)
  expect(lit2 / lit).toBeGreaterThan(1.5); expect(lit2 / lit).toBeLessThan(2.5)
  // ③ 앨리어싱 없음: 지난 몫의 고주파 1× ≤ 4배 기준 × 1.2(빛 무늬는 화소 넓이로 흐림 — 밉)
  expect(r.hf1).toBeLessThan(r.hf4 * 1.2 + 1e-4)
})
