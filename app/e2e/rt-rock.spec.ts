/**
 * TIDE-ROCK-01(TIDE-SALT-01 '남은 문제' · PC P42 장 IV 프레임 4241): 실시간 동굴 벽이 '구름'처럼 부드럽고 밝음 — Cycles는 각진 바위.
 * 원인(VM에서 법선 그림으로 잼 · tools/rt-compare --normals · rt-cycles-normals.py): ① 평평한 음영 메시인데 범프 재질이면 꼭짓점 법선(RT-Q2) — Cycles는 면 법선(변위 없이 면만으로 둘레 각 17.7° · 실시간 11.1°)
 * ② 범프가 노드와 다른 값 잡음(부드러운 덩이) ③ 바탕색을 덩어리로 흔듦(색 띠·알갱이 없음). 진짜 변위(BOTH)는 원인 아님(BUMP로 바꿔도 같음).
 * 고침: 평평한 음영이면 면 법선 · 사이드카 rock_relief(노드 값 그대로) → Voronoi F1 기울기·잡음 옥타브·변위 → Bump 사슬 · 색 띠 × 알갱이 · 대역 제한.
 * 등급: e2e-visual + 수 — 진짜 Chromium WebGL2(SwiftShader) · 손으로 만든 조수정 비슷한 동굴 · RT_NORMALS(셰이딩 법선 그림)로 잼.
 *  ① 노드 값 범프(relief)가 예전 근사보다 각짐(둘레 각·꺾임 몫) ② 같은 값을 따름(Bump 세기 0 → 각이 줄어듦 · 알갱이 범위를 1..1로 → 색 고주파 줄어듦)
 *  ③ 앨리어싱 없음(RT-STRIPES-01 규칙): 먼 곳 그림의 고주파가 4배 크게 그려 줄인 그림(화소 안 평균 = 기준)보다 크게 넘지 않음 · 낮은 정밀도 모의(RT_HALF)도.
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
/** 사이드카 rock_relief가 진짜 tidewell.blend(0c9de520)에서 읽은 값(integrations/tests/test_tidewell_relief.py가 같은 값을 확인) */
const RELIEF = { textures: [{ node: 'Voronoi Texture', kind: 'voronoi', scale: 9, rand: 1 }, { node: 'Grime', kind: 'noise', scale: 3, detail: 10, rough: 0.62, lacunarity: 2 },
  { node: 'Fine Grain', kind: 'noise', scale: 85, detail: 4, rough: 0.7, lacunarity: 2 }, { node: 'Salt Grains', kind: 'voronoi', scale: 22, rand: 1 }],
  bumps: [{ node: 'Rock Displacement', strength: 1, distance: 0.035, w: { 0: 0.6, 1: 1 } }, { node: 'Bump', strength: 0.5, distance: 0.05, w: { 3: 0.25, 0: 0.6, 1: 1 } }, { node: 'Grain Bump', strength: 0.25, distance: 0.004, w: { 2: 1 } }],
  albedo: { ramp: [[0, 0.06, 0.065, 0.075], [0.42, 0.32, 0.22, 0.2], [0.66, 0.3, 0.33, 0.37], [1, 0.62, 0.63, 0.66]], fac: { w: { 1: 0.62 }, c: 0, wave: 0.403 },
    wave: { scale: 0.42, distortion: 16, detail: 8, dscale: 2.5, drough: 0.62, phase: 0, dir: 2, profile: 0 }, grain: { tex: 3, range: [0, 1, 0.72, 1.18] } } }

test('TIDE-ROCK-01 노드 값 범프·면 법선으로 각진 바위 · 같은 값을 따름 · 먼 곳 앨리어싱 없음', async ({ page }) => {
  test.setTimeout(300_000)
  const W = 400, H = 225
  await page.route('http://rt.test/**', (route: Any) => route.fulfill({ contentType: 'text/html', body: `<html><body style="margin:0;background:#000"><canvas id="c" width="${W}" height="${H}"></canvas><canvas id="big" width="${W * 4}" height="${H * 4}"></canvas></body></html>` }))
  await page.goto('http://rt.test/')
  await page.addScriptTag({ content: await bundle() })
  const r = await page.evaluate(async (REL: Any) => {
    const g = globalThis as Any, api = g.__blendRt
    const cav0 = api.tidewellLikeMeshes().filter((m: Any) => m.object === 'Cavern')
    const sceneOf = (rel: Any) => { const sc = api.rtSceneOf(api.TIDEWELL_SCENE)
      sc.materials = sc.materials.map((m: Any) => m.name === 'TW_CavernMat' || m.name === 'TW_SaltCrustMat' ? { ...m, bump: ['Bump'], ...(rel ? { relief: rel, baseColor: [1, 1, 1, 1] } : { baseColor: [0.3, 0.25, 0.26, 1] }) } : m)
      return sc }
    const fit = api.fitOf(cav0)
    const shot = (id: string, smooth: boolean, rel: Any, defs: string[], zoom = 1) => {
      const canvas = g.document.getElementById(id), meshes = cav0.map((m: Any) => ({ ...m, smooth }))
      api.setRtShaderDefines(defs)
      const rr = api.createRenderer(canvas); rr.setMeshes(meshes); rr.setScene(sceneOf(rel)); rr.setTier('high')
      const cam = api.cameraMatrices({ ...api.TIDEWELL_CAMERA, frame: api.TIDEWELL_CAMERA.frame.map((v: number[]) => [v[0]! / zoom, v[1]! / zoom, v[2]!]) }, canvas.width, canvas.height, fit)
      rr.draw({ ...cam, grid: false, time: 1 })
      const gl = canvas.getContext('webgl2'), w = canvas.width, h = canvas.height, buf = new Uint8Array(w * h * 4); gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, buf)
      const png = id === 'c' ? canvas.toDataURL('image/png') : ''; const err = gl.getError(); rr.dispose?.(); api.setRtShaderDefines([]); return { buf, w, h, err, png }
    }
    // 법선 결: 화소 법선과 둘레(7×7) 평균 사이 각의 평균(도) · 이웃과 10°보다 크게 꺾이는 쌍 몫
    const normal = (s: Any) => { const { buf, w, h } = s, N = new Float32Array(w * h * 3), ok = new Uint8Array(w * h)
      for (let i = 0; i < w * h; i++) { const x = buf[i * 4] / 127.5 - 1, y = buf[i * 4 + 1] / 127.5 - 1, z = buf[i * 4 + 2] / 127.5 - 1, l = Math.hypot(x, y, z); if (l > 0.5) { N[i * 3] = x / l; N[i * 3 + 1] = y / l; N[i * 3 + 2] = z / l; ok[i] = 1 } }
      let dev = 0, n = 0, pairs = 0, sharp = 0; const c10 = Math.cos(10 * Math.PI / 180), dot = (a: number, b: number) => N[a * 3]! * N[b * 3]! + N[a * 3 + 1]! * N[b * 3 + 1]! + N[a * 3 + 2]! * N[b * 3 + 2]!
      for (let y = 3; y < h - 3; y++) for (let x = 3; x < w - 3; x++) { const i = y * w + x; if (!ok[i]) continue; let mx = 0, my = 0, mz = 0
        for (let dy = -3; dy <= 3; dy++) for (let dx = -3; dx <= 3; dx++) { const j = i + dy * w + dx; if (ok[j]) { mx += N[j * 3]!; my += N[j * 3 + 1]!; mz += N[j * 3 + 2]! } }
        dev += Math.acos(Math.min(1, (N[i * 3]! * mx + N[i * 3 + 1]! * my + N[i * 3 + 2]! * mz) / (Math.hypot(mx, my, mz) || 1))) * 180 / Math.PI; n++
        for (const j of [i + 1, i + w]) if (ok[j]) { pairs++; if (dot(i, j) < c10) sharp++ } }
      return { dev: dev / Math.max(1, n), edge: sharp / Math.max(1, pairs), n } }
    // 휘도 고주파(|2차 차분| 평균, 밝은 화소) — 큰 그림은 4×4 평균으로 줄여 같은 크기로(화소 안 평균 = 앨리어싱 없는 기준)
    const lumOf = (s: Any, k: number) => { const w = s.w / k, h = s.h / k, L = new Float32Array(w * h)
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { let a = 0; for (let j = 0; j < k; j++) for (let i = 0; i < k; i++) { const p = ((y * k + j) * s.w + x * k + i) * 4; a += 0.2126 * s.buf[p] + 0.7152 * s.buf[p + 1] + 0.0722 * s.buf[p + 2] } L[y * w + x] = a / (k * k * 255) }
      return { L, w, h } }
    const hf = (q: Any) => { let s = 0, n = 0, m = 0; for (let y = 1; y < q.h - 1; y++) for (let x = 1; x < q.w - 1; x++) { const i = y * q.w + x, v = q.L[i]; if (v < 0.03) continue; s += Math.abs(q.L[i - 1] - 2 * v + q.L[i + 1]) + Math.abs(q.L[i - q.w] - 2 * v + q.L[i + q.w]); n++; m += v } return { hf: s / Math.max(1, n), mean: m / Math.max(1, n), n } }
    const out: Any = {}, errs: number[] = [], pngs: Record<string, string> = {}
    const nrm = (k: string, smooth: boolean, rel: Any, zoom = 1) => { const s = shot('c', smooth, rel, ['RT_NORMALS'], zoom); errs.push(s.err); pngs[k] = s.png; out[k] = normal(s) }
    nrm('old-smooth', true, null); nrm('rel-smooth', true, REL); nrm('old-flat', false, null); nrm('rel-flat', false, REL)
    nrm('rel-nobump', true, { ...REL, bumps: REL.bumps.map((b: Any) => ({ ...b, strength: 0 })) })
    const col = (k: string, rel: Any, defs: string[] = []) => { const s = shot('c', false, rel, defs); errs.push(s.err); pngs[k] = s.png; out[k] = hf(lumOf(s, 1)) }
    col('col-rel', REL); col('col-nograin', { ...REL, albedo: { ...REL.albedo, grain: { tex: 3, range: [0, 1, 1, 1] } } })
    col('col-rel-half', REL, ['RT_HALF'])
    const big = shot('big', false, REL, []); errs.push(big.err); out['col-ref4'] = hf(lumOf(big, 4))
    return { ...out, err: errs, pngs }
  }, RELIEF)
  mkdirSync('test-results', { recursive: true })
  for (const [k, v] of Object.entries(r.pngs as Record<string, string>)) if (v) writeFileSync(`test-results/rt-rock-${k}.png`, Buffer.from(v.split(',')[1]!, 'base64'))
  delete r.pngs
  console.log('TIDE-ROCK-01', JSON.stringify(r))
  expect(r.err.every((e: number) => e === 0)).toBe(true)
  expect(r['rel-flat'].n).toBeGreaterThan(20000)
  // ① 각짐: 노드 값 범프가 예전 값 잡음 범프보다 둘레 각·꺾임 몫이 큼 · 평평한 음영(면 법선)이 가장 각짐(Cycles와 같은 순서)
  expect(r['rel-smooth'].edge).toBeGreaterThan(r['old-smooth'].edge * 1.2)
  expect(r['rel-flat'].dev).toBeGreaterThan(r['old-smooth'].dev * 1.3)
  expect(r['rel-flat'].edge).toBeGreaterThan(r['rel-smooth'].edge)
  // ② 같은 값을 따름: Bump 세기 0 → 둘레 각이 줄어듦 · 알갱이 범위 1..1 → 색 고주파가 줄어듦
  expect(r['rel-nobump'].dev).toBeLessThan(r['rel-smooth'].dev * 0.85)
  expect(r['col-nograin'].hf).toBeLessThan(r['col-rel'].hf)
  // ③ 앨리어싱 없음: 고주파가 4배 그려 줄인 기준의 ×1.2 안 — 잰 값: 대역 제한 ×1.05 · 대역 제한을 끈 셰이더(옥타브·Voronoi 기울기 그대로)로 돌리면 ×1.39(실패 확인) · 낮은 정밀도 모의도
  expect(r['col-rel'].hf).toBeLessThan(r['col-ref4'].hf * 1.2)
  expect(r['col-rel-half'].hf).toBeLessThan(r['col-ref4'].hf * 1.2)
  expect(Math.abs(r['col-rel'].mean - r['col-ref4'].mean)).toBeLessThan(0.02)
})
