/**
 * TIDE-SKILLS2-01(PC P40 · 11-23): 실시간 화면이 소금꽃·젖은 선의 **시간 변화**를 안 따름(TIDE-SKILLS-01 한계) · 결정 면이 고른 광택.
 * 고침: 사이드카가 이름 붙은 노드 값(surfaceLayers) + 점 속성(vertexScalar — 볼록·결정 축 높이) + 물체 속성 시간 값(tracks 'prop:')을 보내고 셰이더가 화소마다 따라 함.
 * 등급: e2e-visual + 수 — 진짜 Chromium WebGL2(SwiftShader) · 손으로 만든 조수정 비슷한 장면(src/test/rt-fixture.ts) · 같은 메시·카메라에 **트랙 표본만** 바꿔 그림:
 *  ① 소금꽃 0.05 → 1(장 III → IV 키 값) = 동굴 능선 화소가 밝아짐 ② 젖은 선 0.75 → 1.7(범람 키) = 그 높이 띠가 어두워짐 ③ 결정 층(성장 줄·얼룩)이 결정 화소를 바꿈.
 * 진짜 장면 수치(Cycles 대조)는 tools/rt-compare.ts.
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

test('TIDE-SKILLS2-01 소금꽃·젖은 선이 트랙(물체 속성) 값을 따라 바뀜 · 결정 겉면 층이 결정 화소를 바꿈', async ({ page }) => {
  test.setTimeout(240_000)
  const W = 320, H = 180
  await page.route('http://rt.test/**', (route: Any) => route.fulfill({ contentType: 'text/html', body: `<html><body style="margin:0;background:#000"><canvas id="c" width="${W}" height="${H}"></canvas></body></html>` }))
  await page.goto('http://rt.test/')
  await page.addScriptTag({ content: await bundle() })
  const r = await page.evaluate(async () => {
    const g = globalThis as Any, api = g.__blendRt
    const all = api.tidewellLikeMeshes().filter((m: Any) => m.object === 'Crystal' || m.object === 'Cavern')
    for (const m of all) { // 점 속성: 동굴 = 볼록(물결 모양 능선·틈) · 결정 = 축 높이(z)
      const n = m.positions.length / 3, a = new Float32Array(n)
      for (let i = 0; i < n; i++) { const x = m.positions[i * 3], y = m.positions[i * 3 + 1], z = m.positions[i * 3 + 2]; a[i] = m.object === 'Cavern' ? Math.sin(x * 4) * Math.cos(y * 4 + z * 3) * 0.9 : z }
      m.vertexScalar = a; m.vertexScalarName = m.object === 'Cavern' ? 'tw_convex.0' : 'tw_local.2'; m.props = m.object === 'Cavern' ? { tw_salt_bloom: 0.3, tw_wet_line_wall: 0.75, tw_wet_line_crust: 0.12 } : undefined
    }
    const WET = (prop: string, top: number) => ({ kind: 'wetbloom', wetTop: top, wetBottom: 0.02, wetProp: prop, wetDark: 0.42, wetRough: 0.12, wetCoat: 0.8, drip: [0.82, 0.75], dripScale: 1.6,
      attr: 'tw_convex', comp: 0, ridge: [0.12, 0.7], bloomProp: 'tw_salt_bloom', bloomColor: [0.84, 0.85, 0.86], bloomRough: 0.78, crevice: [-0.8, -0.08, 0.55, 1] })
    const CRY = { kind: 'crystal', attr: 'tw_local', comp: 2, bandFreq: 30, bandRough: 0.35, milky: [0.32, 0, 0, 0.22], smudge: [4.5, 0.5, 0.72, 0.3] }
    const scene = (crystalLayers: boolean) => { const sc = api.rtSceneOf(api.TIDEWELL_SCENE)
      sc.materials = sc.materials.map((m: Any) => m.name === 'TW_CavernMat' ? { ...m, surfaceLayers: [WET('tw_wet_line_wall', 0.75)] } : m.name === 'TW_SaltCrustMat' ? { ...m, surfaceLayers: [WET('tw_wet_line_crust', 0.12)] } : m.name === 'TW_CrystalMat' && crystalLayers ? { ...m, roughness: 0.05, surfaceLayers: [CRY] } : m.name === 'TW_CrystalMat' ? { ...m, roughness: 0.05 } : m)
      return sc }
    const track = (bloom: number, wet: number) => ({ frame: 100, matrices: new Map(), energy: new Map(), color: new Map(), materials: new Map(), world: {}, geometry: [], other: new Map([['Cavern|prop:tw_salt_bloom', [bloom]], ['Cavern|prop:tw_wet_line_wall', [wet]]]) })
    const canvas = g.document.getElementById('c'), fit = api.fitOf(all), cam = api.cameraMatrices(api.TIDEWELL_CAMERA, canvas.width, canvas.height, fit)
    const shot = (meshes: Any[], sc: Any, tr: Any) => {
      const rr = api.createRenderer(canvas); rr.setMeshes(meshes); rr.setScene(sc); rr.setTier('high')
      rr.draw({ ...cam, grid: false, time: 1, ...(tr ? { track: tr } : {}) })
      const gl = canvas.getContext('webgl2'), buf = new Uint8Array(canvas.width * canvas.height * 4); gl.readPixels(0, 0, canvas.width, canvas.height, gl.RGBA, gl.UNSIGNED_BYTE, buf)
      const lum = new Float32Array(canvas.width * canvas.height); for (let i = 0; i < lum.length; i++) lum[i] = (0.2126 * buf[i * 4] + 0.7152 * buf[i * 4 + 1] + 0.0722 * buf[i * 4 + 2]) / 255
      rr.dispose?.(); return { lum, err: gl.getError() }
    }
    const cav = all.filter((m: Any) => m.object === 'Cavern')
    const dry = shot(cav, scene(false), track(0.05, 0.75)), bloom = shot(cav, scene(false), track(1, 0.75)), flood = shot(cav, scene(false), track(0.05, 1.7))
    const cr = all.filter((m: Any) => m.object === 'Crystal'), plain = shot(cr, scene(false), null), lay = shot(cr, scene(true), null)
    const mean = (a: Float32Array) => a.reduce((s, v) => s + v, 0) / a.length
    let diff = 0, lit = 0; for (let i = 0; i < plain.lum.length; i++) { if (plain.lum[i]! > 0.02 || lay.lum[i]! > 0.02) { lit++; diff += Math.abs(plain.lum[i]! - lay.lum[i]!) } }
    return { dry: mean(dry.lum), bloom: mean(bloom.lum), flood: mean(flood.lum), crystalDiff: diff / Math.max(1, lit), crystalPx: lit, err: [dry, bloom, flood, plain, lay].map((x) => x.err) }
  })
  mkdirSync('test-results', { recursive: true })
  await page.locator('#c').screenshot({ path: 'test-results/rt-layers.png' })
  console.log('TIDE-SKILLS2-01 layers', JSON.stringify(r))
  expect(r.err.every((e: number) => e === 0)).toBe(true)
  // 처음 돌린 값(VM SwiftShader 320×180 · 화면 전체 평균 휘도): 마름 0.4955 · 소금꽃 1 → 0.5096(+0.014) · 젖은 선 1.7 → 0.4872(−0.008) · 결정 층 차 0.011
  expect(r.bloom).toBeGreaterThan(r.dry + 0.007) // 소금꽃이 피면 능선이 하얗게(트랙 값만 바꿈)
  expect(r.flood).toBeLessThan(r.dry - 0.004) // 젖은 선이 오르면 그 띠가 어두워짐
  expect(r.crystalPx).toBeGreaterThan(200)
  expect(r.crystalDiff).toBeGreaterThan(0.004) // 성장 줄·얼룩이 결정 광택을 바꿈
})
