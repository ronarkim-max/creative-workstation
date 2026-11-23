/**
 * RT-STRIPES-01(PC P41 7421f0b · NVIDIA · 장 IV 프레임 4241 · 단계 '낮음'): 동굴 벽·둔덕 전체에 짧은 세로 획(줄무늬)이 촘촘히 — P40에는 없음.
 * 원인(VM에서 같은 장면·같은 프레임으로 재현 · tools/rt-compare --rt-only): TIDE-SKILLS2-01 흘러내린 젖은 줄(Drip Streaks)의 주기가 3.3 cm라 몇 m 밖 벽에서는
 * 화소보다 촘촘 → 되접힘(앨리어싱). 고침: 화면 미분으로 대역 제한(화소당 위상 변화가 줄 폭에 가까우면 그 화소 평균으로) · 좌표 래핑 · 정수 해시.
 * 등급: e2e-visual + 수 — 진짜 Chromium WebGL2(SwiftShader) · 손으로 만든 조수정 비슷한 장면 · 같은 메시·카메라에 흘러내린 줄만 켜고 끔.
 *  수: 세로 줄 에너지 = 가로 이웃 2차 차분 평균 / 세로 이웃 2차 차분 평균(밝은 화소) — 줄을 켜도 먼 곳에서 거의 안 오름(예전엔 크게 오름).
 *  낮은 정밀도 모의(RT_HALF — 중간 값 fp16 반올림) 포함 · 가까이(망원 ×10) 보면 줄이 그대로 보임(의도한 무늬 유지) · 먼 곳 평균 어두움(젖음 몫)은 남음.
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

test('RT-STRIPES-01 흘러내린 줄·성장 줄이 먼 곳에서 세로 획(되접힘)을 만들지 않음 · 낮은 정밀도 모의 · 가까이서는 줄이 보임', async ({ page }) => {
  test.setTimeout(300_000)
  const W = 480, H = 270
  await page.route('http://rt.test/**', (route: Any) => route.fulfill({ contentType: 'text/html', body: `<html><body style="margin:0;background:#000"><canvas id="c" width="${W}" height="${H}"></canvas></body></html>` }))
  await page.goto('http://rt.test/')
  await page.addScriptTag({ content: await bundle() })
  const r = await page.evaluate(async () => {
    const g = globalThis as Any, api = g.__blendRt
    const all = api.tidewellLikeMeshes().filter((m: Any) => m.object === 'Crystal' || m.object === 'Cavern')
    for (const m of all) {
      const n = m.positions.length / 3, a = new Float32Array(n)
      for (let i = 0; i < n; i++) { const x = m.positions[i * 3], y = m.positions[i * 3 + 1], z = m.positions[i * 3 + 2]; a[i] = m.object === 'Cavern' ? Math.sin(x * 4) * Math.cos(y * 4 + z * 3) * 0.9 : z }
      m.vertexScalar = a; m.vertexScalarName = m.object === 'Cavern' ? 'tw_convex.0' : 'tw_local.2'; m.props = m.object === 'Cavern' ? { tw_salt_bloom: 0.3, tw_wet_line_wall: 0.2 } : undefined
    }
    // 조수정 실제 값(사이드카 surfaceLayers — Drip Mask 0.82 → 0.75 · Drip Streaks 배율 1.6) · 젖은 선은 낮게(줄만 보이게)
    const WET = (drip: number) => ({ kind: 'wetbloom', wetTop: 0.2, wetBottom: 0.02, wetProp: 'tw_wet_line_wall', wetDark: 0.42, wetRough: 0.12, wetCoat: 0.8, drip: [0.82, drip], dripScale: 1.6,
      attr: 'tw_convex', comp: 0, ridge: [0.12, 0.7], bloomProp: 'tw_salt_bloom', bloomColor: [0.84, 0.85, 0.86], bloomRough: 0.78, crevice: [-0.8, -0.08, 0.55, 1] })
    const CRY = (freq: number) => ({ kind: 'crystal', attr: 'tw_local', comp: 2, bandFreq: freq, bandRough: freq ? 0.5 : 0, milky: [0.32, 0, 0, 0.22] })
    const scene = (drip: number, freq: number) => { const sc = api.rtSceneOf(api.TIDEWELL_SCENE)
      sc.materials = sc.materials.map((m: Any) => m.name === 'TW_CavernMat' || m.name === 'TW_SaltCrustMat' ? { ...m, surfaceLayers: [WET(drip)] } : m.name === 'TW_CrystalMat' ? { ...m, roughness: 0.05, surfaceLayers: [CRY(freq)] } : m)
      return sc }
    const canvas = g.document.getElementById('c'), fit = api.fitOf(all)
    const camOf = (zoom: number) => api.cameraMatrices({ ...api.TIDEWELL_CAMERA, frame: api.TIDEWELL_CAMERA.frame.map((v: number[]) => [v[0]! / zoom, v[1]! / zoom + (zoom > 1 ? 0.2 : 0), v[2]!]) }, canvas.width, canvas.height, fit)
    const shot = (meshes: Any[], sc: Any, tier: string, zoom: number, half: boolean) => {
      api.setRtShaderDefines(half ? ['RT_HALF'] : [])
      const rr = api.createRenderer(canvas); rr.setMeshes(meshes); rr.setScene(sc); rr.setTier(tier)
      rr.draw({ ...camOf(zoom), grid: false, time: 1 })
      const gl = canvas.getContext('webgl2'), buf = new Uint8Array(canvas.width * canvas.height * 4); gl.readPixels(0, 0, canvas.width, canvas.height, gl.RGBA, gl.UNSIGNED_BYTE, buf)
      const lum = new Float32Array(canvas.width * canvas.height); for (let i = 0; i < lum.length; i++) lum[i] = (0.2126 * buf[i * 4] + 0.7152 * buf[i * 4 + 1] + 0.0722 * buf[i * 4 + 2]) / 255
      const png = canvas.toDataURL('image/png'); rr.dispose?.(); api.setRtShaderDefines([]); return { lum, err: gl.getError(), png }
    }
    const w = canvas.width, h = canvas.height
    // 세로 줄 에너지: 밝은 화소에서 |가로 2차 차분| 평균 / |세로 2차 차분| 평균 · 평균 휘도
    const stats = (s: { lum: Float32Array }) => { let dx = 0, dy = 0, n = 0, sum = 0
      for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) { const i = y * w + x, v = s.lum[i]!; if (v < 0.03) continue
        dx += Math.abs(s.lum[i - 1]! - 2 * v + s.lum[i + 1]!); dy += Math.abs(s.lum[i - w]! - 2 * v + s.lum[i + w]!); n++; sum += v }
      return { ratio: dx / Math.max(1e-6, dy), hf: (dx + dy) / Math.max(1, n), mean: sum / Math.max(1, n), n } }
    const cav = all.filter((m: Any) => m.object === 'Cavern'), cr = all.filter((m: Any) => m.object === 'Crystal'), out: Any = {}, errs: number[] = []
    const pngs: Record<string, string> = {}, keep = (k: string, s: Any) => { errs.push(s.err); out[k] = stats(s); if (/^(far-on-low|far-off-low|near-on|near-off)$/.test(k)) pngs[k] = s.png }
    for (const tier of ['low', 'high']) for (const half of [false, true]) {
      const t = `${tier}${half ? '-half' : ''}`
      keep(`far-off-${t}`, shot(cav, scene(0, 0), tier, 1, half)); keep(`far-on-${t}`, shot(cav, scene(0.75, 0), tier, 1, half))
    }
    keep('near-off', shot(cav, scene(0, 0), 'high', 10, false)); keep('near-on', shot(cav, scene(0.75, 0), 'high', 10, false))
    keep('near-on-half', shot(cav, scene(0.75, 0), 'high', 10, true))
    keep('cry-off', shot(cr, scene(0, 0), 'low', 1, false)); keep('cry-on', shot(cr, scene(0, 400), 'low', 1, false)); keep('cry-on-half', shot(cr, scene(0, 400), 'low', 1, true))
    return { ...out, err: errs, pngs }
  })
  mkdirSync('test-results', { recursive: true })
  for (const [k, v] of Object.entries(r.pngs as Record<string, string>)) writeFileSync(`test-results/rt-stripes-${k}.png`, Buffer.from(v.split(',')[1]!, 'base64'))
  delete r.pngs
  console.log('RT-STRIPES-01', JSON.stringify(r))
  expect(r.err.every((e: number) => e === 0)).toBe(true)
  for (const t of ['low', 'high', 'low-half', 'high-half']) {
    const off = r[`far-off-${t}`], on = r[`far-on-${t}`]
    expect(off.n).toBeGreaterThan(5000)
    // 먼 곳: 줄을 켜도 세로 고주파가 거의 안 오름(되접힘 없음) — 고치기 전 셰이더로 돌려 본 값: 비 낮음 ×1.07 · 높음 ×1.21 · 고주파 낮음 ×1.41 · 높음 ×1.44(고친 뒤 ×1.00~1.01)
    expect(on.ratio).toBeLessThan(off.ratio * 1.04)
    expect(on.hf).toBeLessThan(off.hf * 1.08)
    expect(on.mean).toBeLessThan(off.mean - 0.002) // 젖은 줄의 평균 어두움은 남음(무늬를 지운 게 아니라 화소 평균)
  }
  // 가까이: 줄이 화소 여러 개 폭 → 세로 줄이 그대로 보임(의도한 무늬) · 낮은 정밀도 모의에서도 같은 줄(좌표 래핑)
  expect(r['near-on'].ratio).toBeGreaterThan(r['near-off'].ratio * 1.12)
  // 고치기 전(래핑 없이 세계 x·k ≈ 1300 rad를 fp16으로): 가까이 줄이 부서짐 — 비 ×1.12 · 고주파 ×1.29(고친 뒤 ×1.00)
  expect(Math.abs(r['near-on-half'].ratio - r['near-on'].ratio)).toBeLessThan(r['near-on'].ratio * 0.06)
  expect(Math.abs(r['near-on-half'].hf - r['near-on'].hf)).toBeLessThan(r['near-on'].hf * 0.15)
  // 결정 성장 줄(주기가 화소보다 짧게 400/m): 고주파가 줄 없는 결정보다 크게 늘지 않음 · 낮은 정밀도 모의도
  // 고치기 전: 고주파 ×1.17(고친 뒤 ×1.02)
  expect(r['cry-on'].hf).toBeLessThan(r['cry-off'].hf * 1.06)
  expect(r['cry-on-half'].hf).toBeLessThan(r['cry-off'].hf * 1.06)
})
