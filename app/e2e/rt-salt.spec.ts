/**
 * TIDE-SALT-01(PC P42 65a6e30 · 장 IV 프레임 4241 · 장면 카메라): ① 동굴 벽 소금꽃이 흰 구름 덩어리처럼 크고 대비가 셈 ② 둔덕 아래쪽 약한 세로 결.
 * 고침: ① 소금꽃 = 소금 결정 피복(efflorescence) — 피는 자리(능선·틈 가장자리) 안에서 여러 옥타브 잔 잡음('Bloom Crust')이 문턱을 넘는 곳만 작은 덩이 · 엷은 막 ·
 *        회백·반투명 · 젖은 쪽 어둡게(Blender 노드 값 = 사이드카 surfaceLayers crust) · 잡음 옥타브는 화소 크기로 대역 제한
 *      ② 원인(VM 재현 — 진짜 장면 프레임 4241 · PC 화면 크기 2790×1015 '낮음'): 흘러내린 줄(3.3 cm)이 누운 둔덕 껍질에 화면 ~6 화소 주기로 남은 것 — 되접힘 아님 · 줄 끄면 사라짐.
 *        고침 'Drip Slope': 줄은 가파른 면에만(물이 타고 흘러내리는 선 벽 · |법선 z| 0.3 → 0.6에서 1 → 0).
 * 등급: e2e-visual + 수 — 진짜 Chromium WebGL2(SwiftShader) · 손으로 만든 조수정 비슷한 장면(src/test/rt-fixture.ts) · 같은 메시·카메라에 층 값만 바꿔 그림.
 *  덩이: 소금꽃 켬 − 끔(물체 속성 0) 휘도 차 > 0.03인 화소의 4-이웃 덩이 넓이 분포(tools/rt-metrics blobAreas) — 예전 층(덩이 = 볼록 점 속성 그대로) vs 새 층.
 *  세로 결: 둔덕만 그린 그림의 가로/세로 2차 차분 비(hvRatio) — 줄 켬(기울기 가리개 없음 / 있음) vs 줄 끔 · 선 벽 가까이는 줄이 그대로 보임.
 * 진짜 장면 수치(Cycles 대조 · PC 크기 재현)는 tools/rt-compare.ts(--hv · --camera-frame).
 */
import { test, expect } from './fixtures.ts'
import { fileURLToPath } from 'node:url'
import { mkdirSync, writeFileSync } from 'node:fs'
import { rolldown } from 'rolldown'
import { blobAreas, blobStats, hvRatio, type Img } from '../tools/rt-metrics.ts'

const here = (p: string) => fileURLToPath(new URL(p, import.meta.url))
type Any = any // eslint-disable-line @typescript-eslint/no-explicit-any
async function bundle() {
  const b = await rolldown({ input: here('../src/app/blend-rt-test-entry.ts'), platform: 'browser', logLevel: 'warn' })
  try { const { output } = await b.generate({ format: 'iife' }); return (output.find((o) => o.type === 'chunk') as { code: string }).code } finally { await b.close() }
}
const W = 480, H = 270
async function open(page: Any) {
  await page.route('http://rt.test/**', (route: Any) => route.fulfill({ contentType: 'text/html', body: `<html><body style="margin:0;background:#000"><canvas id="c" width="${W}" height="${H}"></canvas></body></html>` }))
  await page.goto('http://rt.test/')
  await page.addScriptTag({ content: await bundle() })
  await page.addScriptTag({ content: `globalThis.__saltLib = ${PAGE_LIB.toString()}` }) // 페이지 안 공용(아래 PAGE_LIB)
}
/** 페이지 안 공용: 조수정 비슷한 메시(점 속성 볼록 · 물체 속성) · 층 값(build_tidewell 노드 값) · 그리기 */
const PAGE_LIB = () => {
  const g = globalThis as Any, api = g.__blendRt
  const all = api.tidewellLikeMeshes().filter((m: Any) => m.object === 'Cavern' || m.object === 'Mound')
  for (const m of all) {
    const n = m.positions.length / 3, a = new Float32Array(n)
    for (let i = 0; i < n; i++) { const x = m.positions[i * 3], y = m.positions[i * 3 + 1], z = m.positions[i * 3 + 2]; const c = Math.sin(x * 4) * Math.cos(y * 4 + z * 3); a[i] = c * c * c * 1.1 } // 볼록 점 속성: 좁은 능선·틈(진짜 장면 tw_convex 분포처럼 능선 > 0.5는 일부)
    m.vertexScalar = a; m.vertexScalarName = 'tw_convex.0'; m.props = { tw_salt_bloom: 0.95, tw_wet_line_wall: 0.2, tw_wet_line_crust: 0.0 }
  }
  // build_tidewell.py cavern_material 노드 값(사이드카 surface_layers가 읽는 그대로) — crust 없음 = TIDE-SALT-01 전(예전 층)
  const CRUST = { scale: 18, detail: 6, rough: 0.62, lacunarity: 2, from: 0.75, to: 0.77, spread: 0.42, opacity: 0.78, film: 0.15, damp: 0.5, rim: [-0.5, -0.22, 0, 0.6] }
  const WET = (o: { crust?: boolean; drip?: number; slope?: boolean; dry?: boolean }) => ({ kind: 'wetbloom', wetTop: o.dry ? -1 : 0.2, wetBottom: o.dry ? -1.1 : 0.02, ...(o.dry ? {} : { wetProp: 'tw_wet_line_wall' }), wetDark: 0.42, wetRough: 0.12, wetCoat: 0.8,
    drip: [0.82, o.drip ?? 0], dripScale: 1.6, attr: 'tw_convex', comp: 0, ridge: [0.12, 0.7], bloomProp: 'tw_salt_bloom', bloomRough: 0.78, crevice: [-0.8, -0.08, 0.55, 1],
    bloomColor: o.crust ? [0.58, 0.59, 0.58] : [0.84, 0.85, 0.86], ...(o.crust ? { crust: CRUST } : {}), ...(o.slope ? { dripSlope: [0.3, 0.6, 1, 0] } : {}) })
  const scene = (o: Parameters<typeof WET>[0]) => { const sc = api.rtSceneOf(api.TIDEWELL_SCENE)
    sc.materials = sc.materials.map((m: Any) => (m.name === 'TW_CavernMat' || m.name === 'TW_SaltCrustMat' ? { ...m, surfaceLayers: [WET(o)] } : m)); return sc }
  const track = (bloom: number) => ({ frame: 100, matrices: new Map(), energy: new Map(), color: new Map(), materials: new Map(), world: {}, geometry: [], other: new Map([['Cavern|prop:tw_salt_bloom', [bloom]], ['Mound|prop:tw_salt_bloom', [bloom]]]) })
  const canvas = g.document.getElementById('c'), fit = api.fitOf(all)
  const camOf = (zoom: number, dy = 0.2) => api.cameraMatrices({ ...api.TIDEWELL_CAMERA, frame: api.TIDEWELL_CAMERA.frame.map((v: number[]) => [v[0]! / zoom, v[1]! / zoom + (zoom > 1 ? dy : 0), v[2]!]) }, canvas.width, canvas.height, fit)
  const shot = (meshes: Any[], sc: Any, tier: string, cam: Any, bloom: number) => {
    const rr = api.createRenderer(canvas); rr.setMeshes(meshes); rr.setScene(sc); rr.setTier(tier)
    rr.draw({ ...cam, grid: false, time: 1, track: track(bloom) })
    const gl = canvas.getContext('webgl2'), buf = new Uint8Array(canvas.width * canvas.height * 4); gl.readPixels(0, 0, canvas.width, canvas.height, gl.RGBA, gl.UNSIGNED_BYTE, buf)
    const rgb: number[] = new Array(canvas.width * canvas.height * 3)
    for (let y = 0; y < canvas.height; y++) for (let x = 0; x < canvas.width; x++) { const s = ((canvas.height - 1 - y) * canvas.width + x) * 4, d = (y * canvas.width + x) * 3; rgb[d] = buf[s]!; rgb[d + 1] = buf[s + 1]!; rgb[d + 2] = buf[s + 2]! }
    const png = canvas.toDataURL('image/png'); rr.dispose?.(); return { rgb, err: gl.getError(), png }
  }
  return { all, scene, camOf, shot }
}
const img = (s: { rgb: number[] }): Img => ({ w: W, h: H, rgb: Uint8Array.from(s.rgb) })
const lumOf = (im: Img) => { const L = new Float32Array(im.w * im.h); for (let i = 0; i < L.length; i++) L[i] = (0.2126 * im.rgb[i * 3]! + 0.7152 * im.rgb[i * 3 + 1]! + 0.0722 * im.rgb[i * 3 + 2]!) / 255; return L }
/** 소금꽃 켬 − 끔 휘도 차 > 0.03 → 덩이 분포 · 평균 차 */
function bloomBlobs(on: Img, off: Img) {
  const A = lumOf(on), B = lumOf(off), m = new Uint8Array(A.length); let d = 0
  for (let i = 0; i < A.length; i++) { const x = A[i]! - B[i]!; d += x; m[i] = x > 0.03 ? 1 : 0 }
  const s = blobStats(blobAreas(m, W, H)); return { ...s, coverage: s.total / A.length, meanDL: d / A.length }
}
function save(name: string, png: string) { mkdirSync('test-results', { recursive: true }); writeFileSync(`test-results/rt-salt-${name}.png`, Buffer.from(png.split(',')[1]!, 'base64')) }

test('TIDE-SALT-01 소금꽃이 큰 흰 덩어리가 아닌 잔 결정 덩이 분포 · 시간(소금꽃 양)에 따라 늘어남 · 먼 곳 잔 잡음이 되접히지 않음', async ({ page }) => {
  test.setTimeout(300_000)
  await open(page)
  const r = await page.evaluate(() => {
    const L = (globalThis as Any).__saltLib() as Any, cav = L.all.filter((m: Any) => m.object === 'Cavern'), far = L.camOf(1), near = L.camOf(4)
    const out: Any = {}
    for (const [k, crust] of [['old', false], ['new', true]] as const) {
      const sc = L.scene({ crust })
      out[`${k}-far-on`] = L.shot(cav, sc, 'high', far, 0.95); out[`${k}-far-off`] = L.shot(cav, sc, 'high', far, 0)
      out[`${k}-near-on`] = L.shot(cav, sc, 'high', near, 0.95); out[`${k}-near-off`] = L.shot(cav, sc, 'high', near, 0)
    }
    const sc = L.scene({ crust: true })
    out['new-far-early'] = L.shot(cav, sc, 'high', far, 0.3) // 장 I 값(0.3) — 장 IV 0.95보다 덜 핌
    out['new-far-on-low'] = L.shot(cav, sc, 'low', far, 0.95); out['new-far-off-low'] = L.shot(cav, sc, 'low', far, 0)
    return out
  })
  const errs = Object.values(r).map((s: Any) => s.err)
  for (const k of ['old-far-on', 'new-far-on', 'old-near-on', 'new-near-on']) save(k, (r as Any)[k].png)
  const R = r as Record<string, { rgb: number[] }>
  const old = bloomBlobs(img(R['old-far-on']!), img(R['old-far-off']!)), neu = bloomBlobs(img(R['new-far-on']!), img(R['new-far-off']!))
  const early = bloomBlobs(img(R['new-far-early']!), img(R['new-far-off']!)), near = bloomBlobs(img(R['new-near-on']!), img(R['new-near-off']!)), oldNear = bloomBlobs(img(R['old-near-on']!), img(R['old-near-off']!))
  const all: [number, number, number, number] = [0, 0, 1, 1]
  const hvFarOn = hvRatio(img(R['new-far-on-low']!), all), hvFarOff = hvRatio(img(R['new-far-off-low']!), all)
  const hvNearOn = hvRatio(img(R['new-near-on']!), all), hvNearOff = hvRatio(img(R['new-near-off']!), all)
  console.log('TIDE-SALT-01 blobs', JSON.stringify({ old, neu, early, near, oldNear, hvFarOn, hvFarOff, hvNearOn, hvNearOff, errs }))
  expect(errs.every((e) => e === 0)).toBe(true)
  // 덩이 크기 분포: 예전 층(덩이 = 볼록 점 속성 그대로 — 큰 구름) → 새 층(잔 결정 덩이 여럿)
  // 처음 돌린 값(VM SwiftShader 480×270): 먼 곳 넓이 가중 중앙값 913 → 482 화소 · 가장 큰 덩이 몫 0.14 → 0.089 · 평균 밝아짐 0.0091 → 0.0061
  //                                       가까이(×4) 10313 → 4460 · 0.41 → 0.29 · 덩이 14 → 108개 (진짜 장면 PC 크기: 7154 → 802 · 0.15 → 0.038 — tools/rt-compare)
  expect(old.coverage).toBeGreaterThan(0.03)
  expect(neu.coverage).toBeGreaterThan(0.01) // 소금꽃은 여전히 핌(지운 게 아님)
  expect(neu.weightedMedian).toBeLessThan(old.weightedMedian * 0.7)
  expect(neu.largestShare).toBeLessThan(old.largestShare * 0.8)
  expect(neu.count).toBeGreaterThan(old.count)
  expect(neu.meanDL).toBeLessThan(old.meanDL * 0.85) // 대비가 약해짐(회백 · 반투명)
  expect(near.weightedMedian).toBeLessThan(oldNear.weightedMedian * 0.6)
  expect(near.largestShare).toBeLessThan(oldNear.largestShare * 0.85)
  expect(near.count).toBeGreaterThan(oldNear.count * 3)
  // 시간: 소금꽃 양 0.3(장 I) < 0.95(장 IV) — 덮임이 늘어남(트랙 값만 바꿈)
  expect(early.coverage).toBeLessThan(neu.coverage * 0.7)
  // 가까이(망원 ×4): 잔 결정 덩이가 보임(고주파가 늘어남) · 먼 곳 '낮음'은 잔 잡음이 대역 제한돼 고주파가 크게 늘지 않음
  expect(hvNearOn.hf).toBeGreaterThan(hvNearOff.hf * 1.02)
  expect(hvFarOn.hf).toBeLessThan(hvFarOff.hf * 1.25)
  expect(Math.abs(hvFarOn.ratio - hvFarOff.ratio)).toBeLessThan(hvFarOff.ratio * 0.06)
})

test('TIDE-SALT-01 둔덕(누운 면) 세로 결: 흘러내린 줄이 가파른 면에만 — 누운 둔덕에는 세로 결 없음 · 선 벽 가까이는 줄이 그대로', async ({ page }) => {
  test.setTimeout(300_000)
  await open(page)
  const r = await page.evaluate(() => {
    const L = (globalThis as Any).__saltLib() as Any, cav = L.all.filter((m: Any) => m.object === 'Cavern')
    // 카메라 앞 2.5 m에 판 하나(누운 면 |법선 z| 0.85 = 둔덕 껍질 윗면 · 선 면 0 = 벽) — 줄 주기 3.3 cm ≈ 화면 ~6 화소(PC P42 둔덕처럼 가까운 몫 · 되접힘 아님)
    const plate = (nz: number) => { const c = [3.568 - 0.891 * 2.5, -1.585 + 0.396 * 2.5, 1.581 - 0.221 * 2.5], h = [0.914, -0.406, 0], k = Math.sqrt(1 - nz * nz)
      const n = [h[0]! * k, h[1]! * k, nz], u = [-h[1]!, h[0]!, 0], v = [n[1]! * u[2]! - n[2]! * u[1]!, n[2]! * u[0]! - n[0]! * u[2]!, n[0]! * u[1]! - n[1]! * u[0]!], P: number[] = [], I: number[] = [], N = 8
      for (let j = 0; j <= N; j++) for (let i = 0; i <= N; i++) { const a = (i / N - 0.5) * 1.6, b = (j / N - 0.5) * 1.6; P.push(c[0]! + u[0]! * a + v[0]! * b, c[1]! + u[1]! * a + v[1]! * b, c[2]! + u[2]! * a + v[2]! * b) }
      for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const q = j * (N + 1) + i; I.push(q, q + 1, q + N + 2, q, q + N + 2, q + N + 1) }
      return { object: 'Mound', positions: new Float32Array(P), indices: new Uint32Array(I), smooth: true, materials: ['TW_SaltCrustMat'], vertexScalar: new Float32Array(P.length / 3), vertexScalarName: 'tw_convex.0', props: { tw_salt_bloom: 0 } } }
    const lying = [plate(0.85)], standing = [plate(0.0)], cam = L.camOf(1), wc = L.camOf(10), out: Any = {}
    out['lying-off'] = L.shot(lying, L.scene({ crust: true, drip: 0, dry: true }), 'low', cam, 0)
    out['lying-on-noslope'] = L.shot(lying, L.scene({ crust: true, drip: 0.75, dry: true }), 'low', cam, 0)
    out['lying-on'] = L.shot(lying, L.scene({ crust: true, drip: 0.75, slope: true, dry: true }), 'low', cam, 0)
    out['standing-off'] = L.shot(standing, L.scene({ crust: true, drip: 0, dry: true }), 'low', cam, 0)
    out['standing-on'] = L.shot(standing, L.scene({ crust: true, drip: 0.75, slope: true, dry: true }), 'low', cam, 0)
    out['wall-off'] = L.shot(cav, L.scene({ crust: true, drip: 0 }), 'high', wc, 0)
    out['wall-on'] = L.shot(cav, L.scene({ crust: true, drip: 0.75, slope: true }), 'high', wc, 0)
    return out
  })
  const R = r as Record<string, { rgb: number[]; err: number; png: string }>
  for (const k of ['lying-on-noslope', 'lying-on', 'standing-on', 'wall-on']) save(k, R[k]!.png)
  const all: [number, number, number, number] = [0, 0, 1, 1], hv = (k: string) => hvRatio(img(R[k]!), all)
  // 줄 몫 = 줄 켬 − 끔 휘도 차의 평균 크기(같은 메시·카메라 — 줄 층만 다름)
  const dl = (a: string, b: string) => { const A = lumOf(img(R[a]!)), B = lumOf(img(R[b]!)); let d = 0; for (let i = 0; i < A.length; i++) d += Math.abs(A[i]! - B[i]!); return d / A.length }
  const s = { lyingNoSlope: dl('lying-on-noslope', 'lying-off'), lying: dl('lying-on', 'lying-off'), standing: dl('standing-on', 'standing-off'), wOff: hv('wall-off'), wOn: hv('wall-on'), sOff: hv('standing-off'), sOn: hv('standing-on') }
  console.log('TIDE-SALT-01 grain', JSON.stringify({ ...s, errs: Object.values(R).map((x) => x.err) }))
  expect(Object.values(R).every((x) => x.err === 0)).toBe(true)
  // 기울기 가리개가 없으면(고치기 전 층) 누운 면에도 줄이 들어감 — 이 시험이 그 결함을 잡는지 같이 확인
  expect(s.lyingNoSlope).toBeGreaterThan(0.002)
  // 고친 뒤: 누운 면(|법선 z| 0.85)에는 줄 몫이 없음(줄 끈 그림과 같음)
  expect(s.lying).toBeLessThan(0.0002)
  // 선 면(벽)은 같은 거리에서 줄이 그대로(세로 줄 — 가로/세로 비가 오름) · 선 벽 가까이(망원 ×10)도 의도한 흘러내린 줄이 보임
  expect(s.standing).toBeGreaterThan(0.002)
  expect(s.sOn.ratio).toBeGreaterThan(s.sOff.ratio * 1.1)
  expect(s.wOn.ratio).toBeGreaterThan(s.wOff.ratio * 1.12)
})
