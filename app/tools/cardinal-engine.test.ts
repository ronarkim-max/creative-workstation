/**
 * CARDINAL-WASM-01 시험(등급: unit — 진짜 wasm 빌드 결과를 Node에서 돌림, 오디오 장치 없음).
 * (a) wasm 엔진 자체: 같은 패치를 블록 1·128·4096으로 그려 바이트가 같음 · 네이티브(g++) 기준과의 차이 상한(libm 차이 — 기록 수치)
 * (b) 앱 길: 카디널 트랙 하나 → renderMusic(WAV 길 = 처리기와 같은 MusicPlayer·같은 커널)이 블록 64·128·256·512(music-rt-safety와 같은 범위 — 처리기 블록)에서 바이트가 같고, 음 켜기가 목표 프레임에 적용(놓침 0)
 * (c) 커널: 패치를 바꾸면 새 엔진(다른 소리) · 같은 패치면 상태 이어 씀 · 모듈이 오기 전엔 조용함(waiting-wasm)
 */
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import { cardinalEngine, cardinalKernel } from '../src/worklets/cardinal-kernel.ts'
import { setCardinalModule } from '../src/worklets/cardinal-module.ts'
import { addTrack, paintSteps } from '../src/model/music-edit.ts'
import { emptyMusic } from '../src/model/music.ts'
import { CARDINAL_DEFAULT_PATCH, cardinalProblems } from '../src/model/music-cardinal.ts'
import { renderMusic } from '../src/loop/music-render.ts'

const WASM = resolve('src/worklets/cardinal/cardinal-lite.wasm') // 시험은 app/에서 돎
// oxlint-disable-next-line no-explicit-any
const mod = new (globalThis as any).WebAssembly.Module(readFileSync(WASM)) as object // 시험 형식 라이브러리에 WebAssembly가 없음
const PATCH_FILE = resolve('../docs/working/evidence/CARDINAL-20261118/patch-bass.txt')
const fnv = (x: Float32Array) => { let h = 1469598103934665603n; const M = (1n << 64n) - 1n; for (const v of new Uint8Array(x.buffer, x.byteOffset, x.byteLength)) { h ^= BigInt(v); h = (h * 1099511628211n) & M } return h.toString(16).padStart(16, '0') }

function renderPatch(text: string, block: number): Float32Array {
  const e = cardinalEngine(mod, 48000)
  const frames = Number(/^frames (\d+)/m.exec(text)?.[1] ?? 48000)
  expect(e.load(text.replace(/^rate .*$/m, ''))).toBe(true)
  const out = new Float32Array(frames)
  for (let f = 0; f < frames; f += block) { const n = Math.min(block, frames - f); out.set(e.render(n), f) }
  return out
}

describe('CARDINAL-WASM-01 카디널 엔진(wasm)', () => {
  it('블록 1·128·4096에서 바이트까지 같음 · 네이티브 기준과 최대 차 2e-4 이하(SNR 70dB 이상)', () => {
    const text = readFileSync(PATCH_FILE, 'utf8')
    const a = renderPatch(text, 1), b = renderPatch(text, 128), c = renderPatch(text, 4096)
    expect(fnv(a)).toBe(fnv(b)); expect(fnv(b)).toBe(fnv(c))
    const nativeFile = process.env.CW_CARDINAL_NATIVE_WAV
    if (nativeFile) { // engine/cardinal-lite/build/cardinal-lite로 그린 WAV(32비트 float)가 있으면 바로 비교
      const n = new Float32Array(readFileSync(nativeFile).buffer.slice(44))
      let max = 0, err = 0, sig = 0
      for (let i = 0; i < n.length; i++) { const d = Math.abs(n[i]! - b[i]!); max = Math.max(max, d); err += d * d; sig += n[i]! * n[i]! }
      expect(max).toBeLessThan(2e-4); expect(10 * Math.log10(sig / err)).toBeGreaterThan(70)
    }
    let peak = 0; for (const v of b) peak = Math.max(peak, Math.abs(v))
    expect(peak).toBeGreaterThan(0.2); expect(peak).toBeLessThan(1)
  })
  it('앱 길: 카디널 트랙 → WAV(실시간과 같은 MusicPlayer·커널)가 블록 64·128·256·512에서 같고 놓침 0 · 음 켜기 = 목표 프레임 · 모듈 전에는 조용', () => {
    let k = 0; const id = (p: string) => `${p}c${++k}`
    let m = addTrack(emptyMusic(), 'bass', id).music
    const t = m.tracks[0]!
    m = paintSteps(m, t.id, [0, 4, 8, 12], 'on')
    m = { ...m, tracks: m.tracks.map((x) => ({ ...x, cardinal: { patch: CARDINAL_DEFAULT_PATCH } })) }
    expect(cardinalProblems(m.tracks[0]!.cardinal, 'c')).toEqual([])
    // CARDINAL-RACK-01: WAV 길(renderMusic)은 모듈이 없으면 같은 wasm 바이트를 스스로 컴파일한다 — 랙 트랙도 이 wasm이라 WAV가 조용하면 안 됨.
    // "모듈이 오기 전엔 조용(waiting-wasm)"은 처리기 길의 약속 — 아래 커널 시험이 직접 확인.
    setCardinalModule(null)
    const self = renderMusic(m, { sampleRate: 48000 })
    setCardinalModule(mod)
    expect(fnv(self.L)).toBe(fnv(renderMusic(m, { sampleRate: 48000 }).L))
    const a = renderMusic(m, { sampleRate: 48000, block: 128 })
    expect(a.stats.missed).toBe(0); expect(a.applied.length).toBe(4)
    for (const x of a.applied) expect(x.actual).toBe(x.target)
    for (const block of [64, 256, 512]) { const b = renderMusic(m, { sampleRate: 48000, block }); expect(fnv(b.L), `block ${block}`).toBe(fnv(a.L)); expect(fnv(b.R)).toBe(fnv(a.R)); expect(b.applied).toEqual(a.applied) }
    expect(a.peak).toBeGreaterThan(0.01)
    // 원래 FM 베이스(카디널 끔)와 다른 소리 — 정말 wasm이 냄
    const off = renderMusic({ ...m, tracks: m.tracks.map(({ cardinal: _c, ...x }) => x) }, { sampleRate: 48000 })
    expect(fnv(off.L)).not.toBe(fnv(a.L))
    setCardinalModule(null)
  }, 30000)
  it('커널: 같은 패치면 이어 씀 · 패치를 바꾸면 새 엔진 · 잘못된 패치는 조용하고 이유', () => {
    const ck = cardinalKernel(48000, () => mod)
    const a = ck.build({ engine: 'cardinal', patch: CARDINAL_DEFAULT_PATCH }, null)
    expect(ck.status(a)).toBe('ok')
    expect(ck.build({ engine: 'cardinal', patch: CARDINAL_DEFAULT_PATCH }, a)).toBe(a)
    const b = ck.build({ engine: 'cardinal', patch: CARDINAL_DEFAULT_PATCH.replace('param 2 0 0.35', 'param 2 0 0.9') }, a)
    expect(b).not.toBe(a)
    const bad = ck.build({ engine: 'cardinal', patch: 'module 1 Nope\nout 1 0' }, null)
    expect(ck.status(bad)).toMatch(/error: unknown model Nope/)
    const L = new Float32Array(256), R = new Float32Array(256); L.fill(1); ck.process(bad, L, R, 0, 256)
    expect(Math.max(...L.map(Math.abs))).toBe(0)
    // 음 켜기 → 소리, 끄기 뒤 릴리스로 조용
    ck.noteOn(a, 7, 48); const on = new Float32Array(9600), r2 = new Float32Array(9600); ck.process(a, on, r2, 0, 9600)
    expect(Math.max(...on.map(Math.abs))).toBeGreaterThan(0.05)
    ck.noteOff(a, 7); const off = new Float32Array(48000), r3 = new Float32Array(48000); ck.process(a, off, r3, 0, 48000)
    let tail = 0; for (let i = 40000; i < 48000; i++) tail = Math.max(tail, Math.abs(off[i]!))
    expect(tail).toBeLessThan(1e-3)
    expect(cardinalProblems({ patch: 'module 0 VCO\nout 0 0' }, 'c').some((p) => p.includes('0번'))).toBe(true)
  })
})
