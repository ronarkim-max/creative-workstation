/**
 * TIDE-RENDER-01(2026-11-22 사용자 PC P32: Tidewell을 열고 결과 화면 '최종 렌더' → 거의 검정 그림 · EEVEE 미리보기는 회색 덩어리).
 * 원인: 자유 시점의 처음 자리 = 평가 메시 **전체** 맞춤(blend-orbit defaultView) → 동굴(Cavern — 안쪽을 보는 닫힌 벽) 바깥 36 m에서 벽 뒷면만 봄.
 *   빛 5개·결정·염수는 전부 동굴 안, 세계는 거의 검정 → Cycles는 검은 덩어리, EEVEE는 임시 스튜디오 세계가 동굴 겉을 비춰 회색 덩어리.
 * 고침: blend-orbit startView — 맞춤 시점이 닫힌 껍데기 바깥이면(outsideShell) 장면 카메라 자리·방향에서 시작(blend-stage가 씀).
 * 등급: 진짜 종단에 가까운 통합 — **진짜 Blender**(CW_BLENDER_SIDECAR = bpy가 깔린 python)의 사이드카 evaluate가 준 실제 메시로
 *   앱과 같은 함수(fitOf · startView · cameraWorld · clipRange · FOV)가 시점을 정하고, 앱과 같은 render 요청(view·fit · CYCLES)으로 그린 PNG를 잼.
 *   bpy가 없으면 건너뜀(통과 아님). 화면(Electron) 단추 누르기는 여기 없음 — e2e/artwork-tidewell-real.spec.ts가 처음 시점 표시를 봄.
 * 문턱 근거: render_tidewell.py 장 렌더(renders/*.png) 평균 휘도 0.097(장 I · 가장 어두움) ~ 0.46 · 고치기 전 앱 시점 0.0205(최대 0.027, 0.2 넘는 화소 0%)
 *   · 고친 시점(프레임 1, 344×180·8샘플) 0.078(0.2 넘는 화소 10%). → 평균 > 0.04 그리고 0.2 넘는 화소 > 2%(작은 그림·적은 샘플 여유).
 */
import { spawn } from 'node:child_process'
import { copyFileSync, mkdtempSync, readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { createInterface } from 'node:readline'
import { inflateSync } from 'node:zlib'
import { describe, expect, it } from 'vitest'
import { FOV, cameraWorld, clipRange, defaultView, startView, type OrbitView } from '../src/app/blend-orbit.ts'
import { fitOf } from '../src/app/blend-view.ts'
import type { BlendCamera, EvaluatedMesh } from '../src/loop/blend-sidecar.ts'

const PY = process.env.CW_BLENDER_SIDECAR
const W = 160, H = 90, SAMPLES = 4

/** PNG(8비트 RGB/RGBA · 비월 없음 — Blender가 쓰는 것) → 화소 휘도(Rec.709, sRGB 값 그대로) */
function pngLuma(buf: Buffer): { mean: number; bright: number; max: number } {
  let p = 8, w = 0, h = 0, ch = 0
  const idat: Buffer[] = []
  while (p < buf.length) {
    const n = buf.readUInt32BE(p), t = buf.toString('latin1', p + 4, p + 8), d = buf.subarray(p + 8, p + 8 + n)
    if (t === 'IHDR') { w = d.readUInt32BE(0); h = d.readUInt32BE(4); if (d[8] !== 8 || d[12] !== 0) throw new Error('8비트·비월 없음만'); ch = d[9] === 6 ? 4 : d[9] === 2 ? 3 : 0; if (!ch) throw new Error('RGB/RGBA만') }
    if (t === 'IDAT') idat.push(d)
    p += 12 + n
  }
  const raw = inflateSync(Buffer.concat(idat)), stride = w * ch, img = new Uint8Array(w * h * ch)
  for (let y = 0; y < h; y++) {
    const f = raw[y * (stride + 1)]!, row = raw.subarray(y * (stride + 1) + 1, (y + 1) * (stride + 1))
    for (let x = 0; x < stride; x++) {
      const a = x >= ch ? img[y * stride + x - ch]! : 0, b = y ? img[(y - 1) * stride + x]! : 0, c = x >= ch && y ? img[(y - 1) * stride + x - ch]! : 0
      const pr = f === 0 ? 0 : f === 1 ? a : f === 2 ? b : f === 3 ? (a + b) >> 1 : (() => { const q = a + b - c, pa = Math.abs(q - a), pb = Math.abs(q - b), pc = Math.abs(q - c); return pa <= pb && pa <= pc ? a : pb <= pc ? b : c })()
      img[y * stride + x] = (row[x]! + pr) & 255
    }
  }
  let sum = 0, bright = 0, max = 0
  for (let i = 0; i < w * h; i++) { const L = (0.2126 * img[i * ch]! + 0.7152 * img[i * ch + 1]! + 0.0722 * img[i * ch + 2]!) / 255; sum += L; if (L > 0.2) bright++; if (L > max) max = L }
  return { mean: sum / (w * h), bright: bright / (w * h), max }
}

describe.skipIf(!PY)('TIDE-RENDER-01 Tidewell 최종 렌더(진짜 Blender · 앱과 같은 시점 계산)', () => {
  it('맞춤 시점은 동굴 바깥(검정에 가까움 — 고치기 전 원인) · 고친 처음 시점 = 장면 카메라 자리 → Cycles 그림이 검정이 아님', async () => {
    const dir = mkdtempSync(join(process.env.TMPDIR ?? tmpdir(), 'tw-render-')), blend = join(dir, 'tidewell.blend')
    copyFileSync(resolve('../integrations/artworks/tidewell/blender/tidewell.blend'), blend) // 원본은 건드리지 않음(사본)
    const car = spawn(PY!, [resolve('../integrations/blender_sidecar.py'), '--stdio'], { stdio: ['pipe', 'pipe', 'ignore'] })
    const waiting = new Map<number, (r: Record<string, unknown>) => void>()
    createInterface({ input: car.stdout! }).on('line', (l) => { if (!l.startsWith('CWJ ')) return; const r = JSON.parse(l.slice(4)) as { id: number }; waiting.get(r.id)?.(r as Record<string, unknown>); waiting.delete(r.id) })
    let id = 0
    const ask = (body: Record<string, unknown>) => new Promise<Record<string, unknown>>((done) => { const n = ++id; waiting.set(n, done); car.stdin!.write(JSON.stringify({ ...body, id: n, gen: { work: 'tw-render', seq: n } }) + '\n') })
    try {
      expect((await ask({ type: 'open', path: blend })).ok).toBe(true)
      const ev = await ask({ type: 'evaluate', measures: [] }) as { ok: boolean; meshes: EvaluatedMesh[]; cameras: BlendCamera[] }
      expect(ev.ok).toBe(true)
      const fit = fitOf(ev.meshes)!, aspect = W / H
      const start = startView(ev.meshes, fit, aspect, ev.cameras)
      expect(start.from).toBe('camera')
      const shoot = async (v: OrbitView, name: string) => {
        const out = join(dir, name)
        const r = await ask({ type: 'render', out, width: W, height: H, engine: 'CYCLES', samples: SAMPLES, fit, view: { matrix: cameraWorld(v), fov: FOV, ...clipRange(v, fit.r) } })
        expect(r.ok, String(r.error)).toBe(true); expect(r.view).toBe('free'); expect(r.engine).toBe('CYCLES')
        return pngLuma(readFileSync(out))
      }
      const before = await shoot(defaultView(fit, aspect), 'fit.png')
      const after = await shoot(start.view, 'start.png')
      console.log(`TIDE-RENDER-01 휘도: 맞춤(고치기 전) 평균 ${before.mean.toFixed(4)} · 밝은 화소 ${(before.bright * 100).toFixed(1)}% · 처음 시점(고친 뒤) 평균 ${after.mean.toFixed(4)} · 밝은 화소 ${(after.bright * 100).toFixed(1)}% · ${dir}`)
      expect(before.mean).toBeLessThan(0.04); expect(before.bright).toBeLessThan(0.02) // 원인 재현: 동굴 겉만
      expect(after.mean).toBeGreaterThan(0.04); expect(after.bright).toBeGreaterThan(0.02)
    } finally { car.stdin!.end(); await new Promise((r) => car.once('exit', r)) }
  }, 900_000)
})
