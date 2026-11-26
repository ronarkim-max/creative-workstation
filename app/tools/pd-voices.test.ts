/**
 * W1 FX-07·FX-08·FX-09(SURVEY_C D-C3·D-C4·D-C5) 회귀 시험 — 등급: 실제 엔진(진짜 libpd wasm `src/worklets/pd/pd-lite.wasm`을 Node에서, 오디오 장치 없음).
 * 고치기 전 코드에서 셋 다 실패하는 것을 먼저 확인했다(보고서 참고).
 * - FX-07 화음: 스텝 [60,64,67] → Pd에 음마다 `[r cw_note]` 목록 `보이스 음높이 세기`(놓으면 세기 0) → 세 음이 모두 PCM에 들림.
 *   단음 계약(cw_pitch·cw_vel·cw_gate)은 그대로(마지막 음 · 단음 패치는 전처럼).
 * - FX-08 샘플 정확: 음 시작을 블록 안 오프셋과 함께 Pd 논리 시간으로 보냄 → `[vline~]`은 정확한 표본에서 시작(6000·18000·30000 — 64 배수가 아닌 프레임).
 *   `[sig~]`·`[line~]`은 Pd 자신의 규칙(블록 단위)대로 — Pd 안 [delay]로 같은 시각을 잡은 것과 표본까지 같음(= 진짜 Pd 동작).
 * - FX-09 다시 짓기: 재생 중 패치를 통째로 바꿔도 wasm 인스턴스를 새로 만들지 않고(같은 Pd에서 지우고 짓기), 소리는 짧게 줄였다 키워 딸깍 없음 · 실패하면 앞 그래프 그대로.
 */
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import { pdKernel } from '../src/worklets/pd-kernel.ts'
import { setPdModule } from '../src/worklets/pd-module.ts'
import { addTrack, paintSteps } from '../src/model/music-edit.ts'
import { emptyMusic, musicProblems, type MusicSection } from '../src/model/music.ts'
import { pdProblems } from '../src/model/music-pd.ts'
import { renderMusic } from '../src/loop/music-render.ts'

// oxlint-disable-next-line no-explicit-any
const mod = new (globalThis as any).WebAssembly.Module(readFileSync(resolve('src/worklets/pd/pd-lite.wasm'))) as object
const fudi = (lines: string[]) => lines.map((x) => `${x};`).join('\n')

/** Pd 트랙 하나(체인 없음 · 리미터 끔 → PCM = Pd 출력 × 트랙·마스터 이득) */
function pdMusic(patch: string, steps: number[], edit?: (m: MusicSection) => MusicSection): MusicSection {
  let k = 0; const id = (p: string) => `${p}v${++k}`
  let m = addTrack(emptyMusic(), 'bass', id).music
  m = paintSteps(m, m.tracks[0]!.id, steps, 'on')
  m = { ...m, bpm: 120, bars: 1, master: { ...m.master, limiter: { on: false, ceiling: -1, release: 0.1 } }, tracks: m.tracks.map((t) => ({ ...t, div: '1/16' as const, chain: [], pd: { patch } })) }
  if (edit) m = edit(m)
  expect(pdProblems(m.tracks[0]!.pd, 'p')).toEqual([])
  expect(musicProblems(m)).toEqual([])
  return m
}
const firstOn = (x: Float32Array, from: number) => { for (let i = from; i < x.length; i++) if (Math.abs(x[i]!) > 1e-6) return i; return -1 }
const firstOff = (x: Float32Array, from: number) => { for (let i = from; i < x.length; i++) if (Math.abs(x[i]!) <= 1e-6) return i; return -1 }
/** 한 주파수의 세기(Goertzel, 창 안 RMS 크기 꼴) */
function tone(x: Float32Array, hz: number, sr: number) {
  const w = (2 * Math.PI * hz) / sr, c = 2 * Math.cos(w); let s1 = 0, s2 = 0
  for (let i = 0; i < x.length; i++) { const s0 = x[i]! + c * s1 - s2; s2 = s1; s1 = s0 }
  return Math.sqrt(Math.max(0, s1 * s1 + s2 * s2 - c * s1 * s2)) / x.length
}

/** 보이스 셋: [r cw_note] → [route 1 2 3] → 보이스마다 [unpack f f] 음높이 → mtof → osc~ · 세기 → sig~ → *~ → 합 → dac~ (clone 없이 — 추상화 파일이 필요 없음) */
const POLY3 = (() => {
  const L = ['obj 10 10 r cw_note', 'obj 10 40 route 1 2 3', 'obj 10 300 *~ 0.2', 'obj 10 330 dac~']
  const C = ['connect 0 0 1 0', 'connect 2 0 3 0', 'connect 2 0 3 1']
  for (let v = 0; v < 3; v++) {
    const b = L.length // unpack, mtof, osc~, sig~, *~
    L.push(`obj ${10 + v * 120} 80 unpack f f`, `obj ${10 + v * 120} 110 mtof`, `obj ${10 + v * 120} 140 osc~`, `obj ${70 + v * 120} 140 sig~`, `obj ${10 + v * 120} 180 *~`)
    C.push(`connect 1 ${v} ${b} 0`, `connect ${b} 0 ${b + 1} 0`, `connect ${b + 1} 0 ${b + 2} 0`, `connect ${b} 1 ${b + 3} 0`, `connect ${b + 2} 0 ${b + 4} 0`, `connect ${b + 3} 0 ${b + 4} 1`, `connect ${b + 4} 0 2 0`)
  }
  return fudi([...L, ...C])
})()

describe('W1 Pd 보이스·샘플 정확·다시 짓기(FX-07·08·09)', () => {
  it('FX-07 화음 [60,64,67] → [r cw_note]가 보이스 1·2·3을 받아 세 음이 모두 들림 · 놓으면 세기 0으로 조용 · 단음 계약은 전처럼(cw_pitch = 마지막 음)', () => {
    setPdModule(mod)
    const m = pdMusic(POLY3, [0], (x) => ({ ...x, tracks: x.tracks.map((t) => ({ ...t, gate: 0.5, steps: t.steps.map((s, i) => (i === 0 ? { ...s, pitches: [60, 64, 67] } : s)) })) }))
    const r = renderMusic(m, { sampleRate: 48000 })
    const win = r.L.subarray(600, 600 + 4800) // 스텝 0(0..6000 프레임 · 게이트 반 = 3000) 안
    const hz = (p: number) => 440 * Math.pow(2, (p - 69) / 12)
    const want = [60, 64, 67].map((p) => tone(win, hz(p), 48000)), off = tone(win, hz(62), 48000)
    for (const w of want) { expect(w).toBeGreaterThan(0.01); expect(w).toBeGreaterThan(off * 5) }
    const late = r.L.subarray(6000, 12000) // 놓은 뒤(세기 0 → sig~ 0)
    expect(Math.max(...Array.from(late, Math.abs))).toBeLessThan(1e-6)
    // 단음 계약: [r cw_pitch] → sig~ 는 예전처럼 마지막 음(67)
    const mono = renderMusic(pdMusic(fudi(['obj 10 10 r cw_pitch', 'obj 10 40 sig~', 'obj 10 70 dac~', 'connect 0 0 1 0', 'connect 1 0 2 0']), [0], (x) => ({ ...x, tracks: x.tracks.map((t) => ({ ...t, steps: t.steps.map((s, i) => (i === 0 ? { ...s, pitches: [60, 64, 67] } : s)) })) })), { sampleRate: 48000 })
    expect(mono.L[1000]! / mono.L[5000]!).toBeCloseTo(1, 6)
    const g = mono.L[1000]! / 67 // 트랙·마스터 이득
    expect(mono.L[1000]! / g).toBeCloseTo(67, 3)
    setPdModule(null)
  })
  it('FX-07 보이스 번호: 겹치는 음은 다른 보이스 · 놓은 보이스는 다시 씀 · 같은 보이스로 켬/끔이 짝(kernel 직접)', () => {
    const k = pdKernel(48000, () => mod)
    const patch = fudi(['obj 10 10 r cw_note', 'obj 10 40 unpack f f f', 'obj 10 70 s cw_out_seen', 'connect 0 0 1 0', 'connect 1 0 2 0'])
    const p = k.build({ engine: 'pd', patch }, null)
    expect(k.status(p)).toBe('ok')
    const seen: number[][] = []
    // [s cw_out_…]는 이름마다 마지막 값 하나 → 한 사건씩 처리하고 읽음
    const L = new Float32Array(64), R = new Float32Array(64)
    const step = (f: () => void) => { f(); k.process(p, L, R, 0, 64); const o = k.outputs(p); seen.push(o ? [o.cw_out_seen!] : []) }
    step(() => k.noteOn(p, 1, 60, 1)); step(() => k.noteOn(p, 2, 64, 1)); step(() => k.noteOff(p, 1)); step(() => k.noteOn(p, 3, 67, 1))
    // 보이스 번호(목록 첫 원소)만 [s]로 나옴 — 켬 1, 켬 2, 끔 1, 켬 1(놓은 보이스를 다시)
    expect(seen.map((x) => x[0])).toEqual([1, 2, 1, 1])
    expect(k.active(p)).toBe(2)
    k.stop(p); expect(k.active(p)).toBe(0)
  })
  it('FX-08 [vline~] 음 시작 = 목표 표본(6000·18000·30000 — 64 배수 아님) · 끝도 정확 · 처리기 블록 37·64·128·256에서 같음', () => {
    setPdModule(mod)
    const VL = fudi(['obj 10 10 r cw_gate', 'msg 10 40 \\$1 0', 'obj 10 70 vline~', 'obj 10 100 dac~', 'connect 0 0 1 0', 'connect 1 0 2 0', 'connect 2 0 3 0', 'connect 2 0 3 1'])
    const m = pdMusic(VL, [1, 3, 5], (x) => ({ ...x, tracks: x.tracks.map((t) => ({ ...t, gate: 0.5 })) }))
    const a = renderMusic(m, { sampleRate: 48000, block: 128 })
    expect(a.stats.missed).toBe(0)
    expect([firstOn(a.L, 0), firstOn(a.L, 12000), firstOn(a.L, 24000)]).toEqual([6000, 18000, 30000])
    expect([firstOff(a.L, 6000), firstOff(a.L, 18000), firstOff(a.L, 30000)]).toEqual([9000, 21000, 33000]) // 게이트 반(3000프레임)
    for (const block of [37, 64, 256]) { const b = renderMusic(m, { sampleRate: 48000, block }); expect(Array.from(b.L), `block ${block}`).toEqual(Array.from(a.L)) }
    setPdModule(null)
  })
  it('FX-08 진짜 Pd 기준: 시퀀서 음 = Pd 안 [delay]로 같은 시각에 낸 메시지와 표본까지 같음([vline~]은 그 표본 · [sig~]는 Pd 규칙대로 그 블록 처음)', () => {
    setPdModule(mod)
    // 스텝 1 = 6000 프레임 = 125 ms. 기준(Pd 자신의 시계): [r cw_play](재생기가 블록마다 1) → [change] → [sel 1] → [del 125] → 메시지 → 받는 것
    // 비교(시퀀서): [r cw_gate] → [change] → [sel 1] → [t b] → 같은 메시지 → 같은 받는 것. 두 패치는 상자 번호까지 같은 꼴.
    const pat = (head: string, mid: string, msg: string, sink: string) => fudi([`obj 10 10 r ${head}`, 'obj 10 40 change', 'obj 10 70 sel 1', `obj 10 100 ${mid}`, `msg 10 130 ${msg}`, `obj 10 160 ${sink}`, 'obj 10 190 dac~',
      'connect 0 0 1 0', 'connect 1 0 2 0', 'connect 2 0 3 0', 'connect 3 0 4 0', 'connect 4 0 5 0', 'connect 5 0 6 0', 'connect 5 0 6 1'])
    for (const [msg, sink] of [['1 0', 'vline~'], ['1', 'sig~']] as const) {
      const r1 = renderMusic(pdMusic(pat('cw_play', 'del 125', msg, sink), []), { sampleRate: 48000 })
      const r2 = renderMusic(pdMusic(pat('cw_gate', 't b', msg, sink), [1]), { sampleRate: 48000 })
      const on1 = firstOn(r1.L, 0), on2 = firstOn(r2.L, 0)
      expect(on1, sink).toBeGreaterThan(0)
      expect(on2, sink).toBe(on1)
      if (sink === 'vline~') expect(on1).toBe(6000)
      else expect(on1).toBe(5952) // [sig~]: Pd는 블록 단위 — 6000이 든 블록(5952..6015)의 처음(진짜 Pd 시계로 낸 것과 같음)
      expect(Array.from(r2.L.subarray(0, 9000))).toEqual(Array.from(r1.L.subarray(0, 9000)))
    }
    setPdModule(null)
  })
  it('FX-09 재생 중 통째로 다시 짓기: 새 wasm 인스턴스 없음(같은 Pd) · 줄였다 키워 딸깍 없음 · 새 소리로 바뀜 · 고칠 수 없는 글이면 앞 그래프 그대로', () => {
    const k = pdKernel(48000, () => mod)
    const sine = (hz: number) => fudi([`obj 10 10 osc~ ${hz}`, 'obj 10 40 *~ 0.1', 'obj 10 70 dac~', 'connect 0 0 1 0', 'connect 1 0 2 0', 'connect 1 0 2 1'])
    const a = k.build({ engine: 'pd', patch: sine(220) }, null)
    const L = new Float32Array(48000), R = new Float32Array(48000)
    k.process(a, L, R, 0, 1000)
    const b = k.build({ engine: 'pd', patch: sine(330) }, a) // 앞부분부터 바뀜(이어 붙이기 아님)
    expect(b.eng).toBe(a.eng) // 인스턴스를 새로 만들지 않음
    for (let o = 1000; o < 24000;) { const n = Math.min(128, 24000 - o); k.process(b, L, R, o, n); o += n }
    let jump = 0; for (let i = 1; i < 24000; i++) jump = Math.max(jump, Math.abs(L[i]! - L[i - 1]!))
    expect(jump).toBeLessThan(0.01) // 사인 0.1 × 2π·330/48000 ≈ 0.0043 + 줄이기 기울기 — 위상이 튀면(예전) 0.1 가까이
    const zc = (x: Float32Array) => { let c = 0; for (let i = 1; i < x.length; i++) if (x[i - 1]! < 0 && x[i]! >= 0) c++; return c }
    expect(zc(L.subarray(12000, 24000))).toBe(83) // 330 Hz × 0.25 s ≈ 82.5
    expect(Math.max(...Array.from(L.subarray(12000, 24000), Math.abs))).toBeCloseTo(0.1, 2)
    // 실패: ASCII 밖 글(엔진이 받지 못함) → 앞 그래프(330)가 계속 소리 냄 · 상태에 이유
    const c = k.build({ engine: 'pd', patch: sine(440) + '\ntext 1 1 가;' }, b)
    for (let o = 24000; o < 48000;) { const n = Math.min(128, 48000 - o); k.process(c, L, R, o, n); o += n }
    expect(zc(L.subarray(36000, 48000))).toBe(83)
    expect(k.status(c)).toBe('ok'); expect(k.note(c)).toMatch(/ASCII/)
  })
  it('FX-09 큰 패치(상자 801·연결 800): 처리기 블록 하나에 문장 16개까지만 지음(DSP 끈 채) · 다 지은 구조 = 한 번에 지은 구조 · 그동안 조용 → 다시 키움', () => {
    const k = pdKernel(48000, () => mod)
    const big = Array.from({ length: 400 }, (_, i) => `obj ${i} 10 osc~ ${100 + i};\nobj ${i} 40 *~ 0.001;\nconnect ${2 * i} 0 ${2 * i + 1} 0;`).join('\n') + '\nobj 0 900 dac~;\n' + Array.from({ length: 400 }, (_, i) => `connect ${2 * i + 1} 0 800 0;`).join('\n')
    const a = k.build({ engine: 'pd', patch: fudi(['obj 10 10 osc~ 220', 'obj 10 40 *~ 0.1', 'obj 10 70 dac~', 'connect 0 0 1 0', 'connect 1 0 2 0']) }, null)
    const L = new Float32Array(64), R = new Float32Array(64)
    k.process(a, L, R, 0, 64)
    const b = k.build({ engine: 'pd', patch: big }, a)
    const eng = b.eng!, orig = eng.fudi.bind(eng); let most = 0, calls = 0
    eng.fudi = (t: string) => { const n = (t.match(/;/g) ?? []).length; if (!/^__dsp|^clear/.test(t)) { most = Math.max(most, n); calls++ } return orig(t) }
    let blocks = 0; while (b.want !== null || b.building !== null) { k.process(b, L, R, 0, 64); blocks++; if (b.building !== null) expect(Math.max(...Array.from(L, Math.abs))).toBe(0) }
    expect(most).toBeLessThanOrEqual(16); expect(calls).toBe(Math.ceil(1601 / 16))
    const ref = k.build({ engine: 'pd', patch: big }, null)
    expect(JSON.parse(eng.graph())).toEqual(JSON.parse(ref.eng!.graph()))
    for (let i = 0; i < 4; i++) k.process(b, L, R, 0, 64)
    expect(Math.max(...Array.from(L, Math.abs))).toBeGreaterThan(0.01) // 다 짓고 키운 뒤 소리
    expect(blocks).toBeGreaterThan(100)
  })
})
