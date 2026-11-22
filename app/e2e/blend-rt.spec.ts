/**
 * RT-VIEW-01 RT2 — 장면 빛 실시간 렌더러(blend-gl + blend-rt-*)를 진짜 Chromium WebGL2(이 VM은 SwiftShader 소프트웨어 GL)에서 그려 봄.
 * 등급: e2e-visual(그림을 찍어 사람이 봄 — /tmp/rt2/shots) + 수(밝기·대비·장면 빛 ≠ 스튜디오 빛 · 성능 수 data-rt-*에 쓰는 RtStats).
 * 장면: 「조수정」 장 II 프레임 1760 진짜 빛·카메라·세계 값(src/test/rt-fixture.ts). 진짜 평가 메시가 /tmp/rt2/f1760.bin에 있으면(tools/rt-export-tidewell.py) 그것으로,
 * 없으면 손으로 만든 비슷한 장면으로. 진짜 메시일 때는 같은 시점의 진짜 Cycles 렌더(integrations/artworks/tidewell/renders/tidewell_ch2_f1760.png)와 밝기를 견줌(로그 + 느슨한 범위).
 */
import { test, expect } from './fixtures.ts'
import { fileURLToPath } from 'node:url'
import { existsSync, readFileSync, mkdirSync } from 'node:fs'
import { rolldown } from 'rolldown'

const here = (p: string) => fileURLToPath(new URL(p, import.meta.url))
const SHOTS = process.env.CW_RT_SHOTS ?? '/tmp/rt2/shots'
const MESH = process.env.CW_RT_MESH ?? '/tmp/rt2/f1760'
const REF = here('../../integrations/artworks/tidewell/renders/tidewell_ch2_f1760.png')
async function bundle() {
  const b = await rolldown({ input: here('../src/app/blend-rt-test-entry.ts'), platform: 'browser', logLevel: 'warn' })
  try { const { output } = await b.generate({ format: 'iife' }); return (output.find((o) => o.type === 'chunk') as { code: string }).code } finally { await b.close() }
}
type Any = any // eslint-disable-line @typescript-eslint/no-explicit-any
// RT3 합칠 때: e2e 형식 검사에는 dom 형식이 없음(page.evaluate 안에서만 쓰는 이름) — 이 파일 안에서만
type HTMLCanvasElement = Any; type WebGL2RenderingContext = Any; declare const document: Any; declare const Image: Any

async function setup(page: Any, w: number, h: number) {
  await page.route('http://rt.test/**', async (route: Any) => {
    const u = new URL(route.request().url()).pathname
    if (u === '/') return route.fulfill({ contentType: 'text/html', body: `<html><body style="margin:0;background:#000"><canvas id="c" width="${w}" height="${h}" style="width:${w}px;height:${h}px;display:block"></canvas><img id="ref"></body></html>` })
    if (u === '/mesh.bin') return route.fulfill({ body: readFileSync(`${MESH}.bin`) })
    if (u === '/mesh.json') return route.fulfill({ contentType: 'application/json', body: readFileSync(`${MESH}.json`) })
    if (u === '/ref.png') return route.fulfill({ contentType: 'image/png', body: readFileSync(REF) })
    return route.fulfill({ status: 404 })
  })
  await page.goto('http://rt.test/')
  await page.addScriptTag({ content: await bundle() })
}
/** 그 쪽에서: 렌더러를 만들고 장면을 올려 n번 그림(한 장마다 1화소 읽기로 GPU 끝까지 기다려 시간을 잼) */
const renderIn = (page: Any, opt: { real: boolean; rt: boolean; n: number; tier?: string; only?: string }) => page.evaluate(async (o: Any) => {
  const g = globalThis as Any, api = g.__blendRt, c = document.getElementById('c') as HTMLCanvasElement
  let meshes
  if (o.real) { const head = await (await fetch('/mesh.json')).json(); meshes = api.meshesFromExport(head, await (await fetch('/mesh.bin')).arrayBuffer()) } else meshes = api.tidewellLikeMeshes()
  const r = api.createRenderer(c); if (!r) return { ok: false }
  r.setMeshes(meshes)
  if (o.rt) { const sc = api.rtSceneOf(api.TIDEWELL_SCENE); if (o.only) sc.lights = sc.lights.filter((l: Any) => o.only.split(',').includes(l.name)); r.setScene(sc); if (o.tier) r.setTier(o.tier) }
  const fit = api.fitOf(meshes), m = api.cameraMatrices(api.TIDEWELL_CAMERA, c.width, c.height, fit)
  const gl = c.getContext('webgl2') as WebGL2RenderingContext, px = new Uint8Array(4), ms: number[] = []
  const tiers: string[] = [], errs: string[] = []
  for (let i = 0; i < o.n; i++) { const t0 = performance.now(); r.draw({ ...m, grid: false, time: 1.5 }); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); const e = gl.getError(); if (e) errs.push(`${i}:${e}`); ms.push(performance.now() - t0); if (i < o.n - 1) { await new Promise((res) => setTimeout(res, 20)); tiers.push(r.rt?.tier ?? '') } }
  // 밝기 통계(그린 직후 같은 틱 — preserveDrawingBuffer 없이도 읽힘)
  const W = c.width, H = c.height, buf = new Uint8Array(W * H * 4); gl.readPixels(0, 0, W, H, gl.RGBA, gl.UNSIGNED_BYTE, buf)
  await new Promise((res) => setTimeout(res, 20)); tiers.push(r.rt?.tier ?? '')
  let sum = 0, sq = 0, bright = 0; const n = W * H
  for (let i = 0; i < n; i++) { const l = (0.2126 * buf[i * 4]! + 0.7152 * buf[i * 4 + 1]! + 0.0722 * buf[i * 4 + 2]!) / 255; sum += l; sq += l * l; if (l > 0.5) bright++ }
  const mean = sum / n
  return { ok: true, ms, mean, std: Math.sqrt(Math.max(0, sq / n - mean * mean)), bright: bright / n, stats: r.rt ? { ...r.rt } : null, tris: r.triangles, err: gl.getError(), tiers, errs }
}, opt)
async function refLuma(page: Any) {
  return page.evaluate(async () => {
    const im = new Image(); im.src = '/ref.png'; await im.decode()
    const cv = document.createElement('canvas'); cv.width = im.width; cv.height = im.height; const x = cv.getContext('2d')!; x.drawImage(im, 0, 0)
    const d = x.getImageData(0, 0, im.width, im.height).data; let s = 0, sq = 0; const n = im.width * im.height
    for (let i = 0; i < n; i++) { const l = (0.2126 * d[i * 4]! + 0.7152 * d[i * 4 + 1]! + 0.0722 * d[i * 4 + 2]!) / 255; s += l; sq += l * l }
    return { mean: s / n, std: Math.sqrt(sq / n - (s / n) ** 2), w: im.width, h: im.height }
  })
}

test('RT-VIEW-01 RT2: 조수정 장면 빛 실시간 렌더 — 장면 빛 ≠ 스튜디오 빛 · 그림자·투과·안개 차례 · 성능 수', async ({ page }) => {
  test.setTimeout(240_000)
  mkdirSync(SHOTS, { recursive: true })
  await setup(page, 640, 360)
  const studio = await renderIn(page, { real: false, rt: false, n: 1 })
  expect(studio.ok).toBe(true)
  await page.locator('#c').screenshot({ path: `${SHOTS}/fixture-studio.png` })
  await setup(page, 640, 360)
  const rt = await renderIn(page, { real: false, rt: true, n: 3, tier: 'high' })
  await page.locator('#c').screenshot({ path: `${SHOTS}/fixture-rt.png` })
  console.log('RT2 fixture', JSON.stringify({ studio: { mean: studio.mean, std: studio.std }, rt: { mean: rt.mean, std: rt.std, bright: rt.bright, ms: rt.ms, stats: rt.stats } }))
  expect(rt.ok).toBe(true); expect(rt.err).toBe(0)
  expect(rt.stats).not.toBeNull()
  expect(rt.stats.lights).toBe(5) // 다섯 빛 모두(0 W 없음)
  expect(rt.stats.shadows).toBe(5) // high = 빛 다섯 모두(점 빛은 한 방향 그림자 — 근사 표)
  expect(rt.stats.trans).toBeGreaterThan(0) // 결정·염수 투과 차례
  expect(rt.stats.fogSteps).toBe(32) // 안개 상자(TW_MistMat 부피)
  // 장면 빛(어두운 동굴 · 센 빛 몇 개)은 스튜디오 빛(고른 회색)과 다른 그림: 더 어둡고 대비가 있음 · 검정 한 판은 아님
  expect(rt.mean).toBeGreaterThan(0.02); expect(rt.mean).toBeLessThan(0.6)
  expect(rt.std).toBeGreaterThan(0.03)
  expect(Math.abs(rt.mean - studio.mean)).toBeGreaterThan(0.02)
})

test('RT-VIEW-01 RT2: 진짜 평가 메시(있을 때) — 같은 시점 Cycles 렌더와 밝기 견주기 · 단계별 시간', async ({ page }) => {
  test.skip(!existsSync(`${MESH}.bin`), `진짜 메시 없음(${MESH}.bin — tools/rt-export-tidewell.py)`)
  test.setTimeout(400_000)
  mkdirSync(SHOTS, { recursive: true })
  await setup(page, 640, 360)
  const ref = await refLuma(page)
  const out: Record<string, Any> = {}
  for (const tier of ['high', 'low']) {
    await setup(page, 640, 360)
    out[tier] = await renderIn(page, { real: true, rt: true, n: 2, tier, ...(process.env.CW_RT_ONLY ? { only: process.env.CW_RT_ONLY } : {}) }) // CW_RT_ONLY=빛,이름 — 빛 하나씩 보기(진단)
    await page.locator('#c').screenshot({ path: `${SHOTS}/tidewell-f1760-rt-${tier}.png` })
  }
  console.log('RT2 real', JSON.stringify({ ref, high: { mean: out.high.mean, std: out.high.std, ms: out.high.ms, stats: out.high.stats, tris: out.high.tris }, low: { mean: out.low.mean, ms: out.low.ms, stats: out.low.stats } }))
  expect(out.high.ok).toBe(true); expect(out.high.err).toBe(0)
  expect(out.high.tris).toBeGreaterThan(200_000)
  // 같은 장면·시점: 평균 밝기가 Cycles의 0.5~2배 안(근사 — 같은 그림이라 주장하지 않음)
  expect(out.high.mean / ref.mean).toBeGreaterThan(0.5); expect(out.high.mean / ref.mean).toBeLessThan(2)
})

test('RT-VIEW-01 RT2: 1080p 성능 · 33 ms 넘으면 저절로 단계를 내림(이 VM = 소프트웨어 GL)', async ({ page }) => {
  test.setTimeout(400_000)
  const real = existsSync(`${MESH}.bin`)
  await setup(page, 1920, 1080)
  const auto = await renderIn(page, { real, rt: true, n: 8 }) // 단계 고정 없음: mid에서 시작
  console.log('RT2 1080p auto', JSON.stringify({ real, ms: auto.ms.map((x: number) => Math.round(x)), tiers: auto.tiers, errs: auto.errs, stats: auto.stats }))
  await page.locator('#c').screenshot({ path: `${SHOTS}/${real ? 'tidewell' : 'fixture'}-1080p-auto.png` })
  expect(auto.ok).toBe(true); expect(auto.err, `GL 오류 ${auto.err}`).toBe(0)
  // SwiftShader에서는 한 장이 33 ms를 넘음 → 셋째 장 뒤에는 low(배율 0.5) — PC GPU에서는 high/mid 그대로여야 함(미측정 · PC 확인)
  if (Math.min(...auto.ms) > 33) expect(auto.tiers.at(-1)).toBe('low')
  expect(auto.stats.w).toBe(Math.round(1920 * auto.stats.scale))
})
