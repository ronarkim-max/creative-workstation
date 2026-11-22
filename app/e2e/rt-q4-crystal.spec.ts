/**
 * RT-Q4(PC P38 · 11-23): 재생 중 장 I(프레임 ~470) 결정이 **평평한 하늘색 판** — 어린 결정은 점마다 방출(tw_age → Age Glow)이 세고 동굴은 검어
 * 굴절로 읽을 것이 없는데, 예전 투과 셰이더는 앞 겉면 방출 하나만 더해 면마다 같은 색이었음(멈춘 1319는 늙은 결정 — 방출 0 · 그래서 좋아 보였음).
 * 고침: 결정 속 방출(안쪽 벽마다 다시 보임 · 비스듬할수록·거칠수록 되비침으로 모임) + 뒷면 깊이로 잰 진짜 두께.
 * 등급: e2e-visual + 수 — 진짜 Chromium WebGL2(SwiftShader)로 손으로 만든 결정 다발(src/test/rt-fixture.ts)에 어린 결정 방출을 주고 그림:
 * 결정 화소 안 휘도 퍼짐(표준편차/평균 — 평평한 판이면 작음)과 가장 밝은 10 %/가장 어두운 10 % 비. 대조 수치(진짜 장면 · Cycles)는 tools/rt-compare.ts.
 */
import { test, expect } from './fixtures.ts'
import { fileURLToPath } from 'node:url'
import { mkdirSync } from 'node:fs'
import { rolldown } from 'rolldown'

const here = (p: string) => fileURLToPath(new URL(p, import.meta.url))
type Any = any // eslint-disable-line @typescript-eslint/no-explicit-any
async function bundle() {
  const b = await rolldown({ input: here('../src/app/blend-rt-test-entry.ts'), platform: 'browser', logLevel: 'warn' })
  try { const { output } = await b.generate({ format: 'iife' }); return (output.find((o) => o.type === 'chunk') as { code: string }).code } finally { await b.close() }
}

test('RT-Q4 어린(빛나는) 결정이 평평한 판이 아님 — 결정 화소 안 면마다 밝기 차이 · 모서리·비스듬한 면이 더 밝음', async ({ page }) => {
  test.setTimeout(240_000)
  const W = 480, H = 270
  await page.route('http://rt.test/**', (route: Any) => route.fulfill({ contentType: 'text/html', body: `<html><body style="margin:0;background:#000"><canvas id="c" width="${W}" height="${H}"></canvas><canvas id="m" width="${W}" height="${H}"></canvas></body></html>` }))
  await page.goto('http://rt.test/')
  await page.addScriptTag({ content: await bundle() })
  const r = await page.evaluate(async () => {
    const g = globalThis as Any, api = g.__blendRt
    const all = api.tidewellLikeMeshes().filter((m: Any) => m.object === 'Crystal' || m.object === 'Cavern')
    const cr = all.find((m: Any) => m.object === 'Crystal'), n = cr.positions.length / 3, ve = new Float32Array(n * 3)
    for (let i = 0; i < n; i++) ve.set([0.105, 0.255, 0.3], i * 3) // 조수정 Age Glow(tw_age 0) × 0.3 — 장 I 어린 결정(진짜 사이드카 값)
    cr.vertexEmission = ve; cr.vertexEmissionMaterial = 'TW_CrystalMat'
    const sc = api.rtSceneOf(api.TIDEWELL_SCENE)
    sc.lights = [] // 장 I처럼 빛이 거의 닿지 않는 어두운 결정 — 보이는 것은 결정 방출뿐(굴절로 읽을 밝은 뒤가 없음)
    sc.materials = sc.materials.map((m: Any) => (m.name === 'TW_CrystalMat' ? { ...m, roughness: 0.32 } : m)) // 진짜 평가값(Melt Frost 평균)
    const shot = (canvas: Any, meshes: Any[]) => {
      const rr = api.createRenderer(canvas); rr.setMeshes(meshes); rr.setScene(sc); rr.setTier('high')
      const fit = api.fitOf(all), m = api.cameraMatrices(api.TIDEWELL_CAMERA, canvas.width, canvas.height, fit)
      rr.draw({ ...m, grid: false, time: 1 })
      const gl = canvas.getContext('webgl2'), buf = new Uint8Array(canvas.width * canvas.height * 4); gl.readPixels(0, 0, canvas.width, canvas.height, gl.RGBA, gl.UNSIGNED_BYTE, buf)
      return { buf, err: gl.getError() }
    }
    const full = shot(g.document.getElementById('c'), all), only = shot(g.document.getElementById('m'), [cr])
    // 결정 안쪽 화소만(가리개를 2화소 깎음 — 실루엣 가장자리의 섞인 화소를 빼야 '판 안' 밝기 차이만 셈)
    const cnv = g.document.getElementById("c"), w = cnv.width, h = cnv.height, inside = new Uint8Array(w * h), lum = new Float32Array(w * h)
    for (let i = 0; i < w * h; i++) { inside[i] = Math.max(only.buf[i * 4]!, only.buf[i * 4 + 1]!, only.buf[i * 4 + 2]!) >= 24 ? 1 : 0; lum[i] = (0.2126 * full.buf[i * 4]! + 0.7152 * full.buf[i * 4 + 1]! + 0.0722 * full.buf[i * 4 + 2]!) / 255 }
    const core = (x: number, y: number) => { for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) { const xx = x + dx, yy = y + dy; if (xx < 0 || yy < 0 || xx >= w || yy >= h || !inside[yy * w + xx]) return false } return true }
    const L: number[] = []; let grad = 0
    for (let y = 0; y < h - 1; y++) for (let x = 0; x < w - 1; x++) { if (!core(x, y)) continue; const i = y * w + x; L.push(lum[i]!); grad += Math.abs(lum[i + 1]! - lum[i]!) + Math.abs(lum[i + w]! - lum[i]!) }
    L.sort((a, b) => a - b)
    const mean = L.reduce((s2, v) => s2 + v, 0) / Math.max(1, L.length), sd = Math.sqrt(L.reduce((s2, v) => s2 + (v - mean) ** 2, 0) / Math.max(1, L.length))
    const avg = (a: number[]) => a.reduce((s2, v) => s2 + v, 0) / Math.max(1, a.length)
    const lo = L.slice(0, Math.max(1, Math.floor(L.length * 0.1))), hi = L.slice(Math.floor(L.length * 0.9))
    return { px: L.length, mean, cv: sd / Math.max(1e-6, mean), spread: avg(hi) / Math.max(1e-6, avg(lo)), grad: grad / Math.max(1, L.length), err: full.err }
  })
  mkdirSync('test-results', { recursive: true })
  await page.locator('#c').screenshot({ path: 'test-results/rt-q4-crystal.png' })
  console.log('RT-Q4 crystal', JSON.stringify(r))
  expect(r.err).toBe(0)
  expect(r.px).toBeGreaterThan(500) // 결정이 화면에 있음
  // 고치기 전 셰이더로 이 시험을 돌린 값(VM SwiftShader · 결정 안쪽 화소 ≈ 39.6k): cv 0.016 · 밝은10%/어두운10% 1.05 · 화소 기울기 0.0006(= 한 색 판)
  // 고친 뒤: cv 0.045 · 1.17 · 0.0117 — 문턱은 그 사이(면마다 다른 밝기가 있음을 뜻함 · Cycles와 같다는 뜻은 아님)
  expect(r.cv).toBeGreaterThan(0.03)
  expect(r.spread).toBeGreaterThan(1.1)
  expect(r.grad).toBeGreaterThan(0.005)
})
