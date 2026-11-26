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
import { PD_DEFAULT_PATCH, pdProblems, type PdGraph } from '../src/model/music-pd.ts'
import { renderMusic } from '../src/loop/music-render.ts'
import { pdHealthText, routedVoices } from '../src/app/pd-health-text.ts'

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
    // 이득은 따로 잰 기준으로(같은 트랙에 [sig~ 1] — 상수 1이 나오는 패치): 출력 / 기준 = 67
    const one = renderMusic(pdMusic(fudi(['obj 10 10 sig~ 1', 'obj 10 70 dac~', 'connect 0 0 1 0']), [0]), { sampleRate: 48000 })
    expect(one.L[1000]!).toBeGreaterThan(0)
    expect(mono.L[1000]! / one.L[1000]!).toBeCloseTo(67, 3)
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
    expect([82, 83]).toContain(zc(L.subarray(12000, 24000))) // 330 Hz × 0.25 s = 82.5(위상에 따라 82·83)
    expect(Math.max(...Array.from(L.subarray(12000, 24000), Math.abs))).toBeCloseTo(0.1, 2)
    // 실패: ASCII 밖 글(엔진이 받지 못함) → 앞 그래프(330)가 계속 소리 냄 · 상태에 이유
    const c = k.build({ engine: 'pd', patch: sine(440) + '\ntext 1 1 가;' }, b)
    for (let o = 24000; o < 48000;) { const n = Math.min(128, 48000 - o); k.process(c, L, R, o, n); o += n }
    expect([82, 83]).toContain(zc(L.subarray(36000, 48000)))
    expect(k.status(c)).toBe('ok'); expect(k.health(c).note).toMatch(/ASCII/)
  })
  it('FX-09 큰 패치(상자 801·연결 800): 처리기 블록 하나에 문장 16개까지만 지음(DSP 끈 채) · 다 지은 구조 = 한 번에 지은 구조 · 그동안 조용 → 다시 키움', () => {
    const k = pdKernel(48000, () => mod)
    const big = Array.from({ length: 400 }, (_, i) => `obj ${i} 10 osc~ ${100 + i};\nobj ${i} 40 *~ 0.001;\nconnect ${2 * i} 0 ${2 * i + 1} 0;`).join('\n') + '\nobj 0 900 dac~;\n' + Array.from({ length: 400 }, (_, i) => `connect ${2 * i + 1} 0 800 0;`).join('\n')
    const a = k.build({ engine: 'pd', patch: fudi(['obj 10 10 osc~ 220', 'obj 10 40 *~ 0.1', 'obj 10 70 dac~', 'connect 0 0 1 0', 'connect 1 0 2 0']) }, null)
    const L = new Float32Array(64), R = new Float32Array(64)
    k.process(a, L, R, 0, 64)
    const b = k.build({ engine: 'pd', patch: big }, a)
    const eng = b.eng!, orig = eng.fudiRange.bind(eng); let most = 0, calls = 0
    eng.fudiRange = (t: string, s0: number, e0: number) => { const n = (t.slice(s0, e0).match(/;/g) ?? []).length; if (!/^__dsp|^clear/.test(t)) { most = Math.max(most, n); calls++ } return orig(t, s0, e0) }
    let blocks = 0; while (b.want !== null || b.building !== null) { k.process(b, L, R, 0, 64); blocks++; if (b.building !== null) expect(Math.max(...Array.from(L, Math.abs))).toBe(0) }
    expect(most).toBeLessThanOrEqual(16); expect(calls).toBe(Math.ceil(1601 / 16))
    const ref = k.build({ engine: 'pd', patch: big }, null)
    expect(JSON.parse(eng.graph())).toEqual(JSON.parse(ref.eng!.graph()))
    for (let i = 0; i < 4; i++) k.process(b, L, R, 0, 64)
    expect(Math.max(...Array.from(L, Math.abs))).toBeGreaterThan(0.01) // 다 짓고 키운 뒤 소리
    expect(blocks).toBeGreaterThan(100)
  })

  // ---------------------------------------------------------------- Codex 검토(REVIEW_CODEX_W1_PD) 뒤 — 고치기 전 코드에서 실패하는 것부터
  // 받는 곳 넷이 다 있어야 음마다 예약 칸 넷~다섯을 씀(검토 재현과 같은 꼴)
  const PITCH_VL = fudi(['obj 10 10 r cw_pitch', 'msg 10 40 \\$1 0', 'obj 10 70 vline~', 'obj 10 100 dac~', 'obj 200 10 r cw_vel', 'obj 200 40 r cw_gate', 'obj 200 70 r cw_note', 'connect 0 0 1 0', 'connect 1 0 2 0', 'connect 2 0 3 0'])
  /** 한 블록(프레임 64..127)에 음 켬 n개를 미리 보기로 — 음 i: 오프셋 floor(i*64/n), 음높이 i+1. 커널 직접(가짜 큐) */
  function crowd(n: number) {
    const k = pdKernel(48000, () => mod)
    const p = k.build({ engine: 'pd', patch: PITCH_VL }, null)
    const ev = Array.from({ length: n }, (_, i) => ({ f: 64 + Math.floor((i * 64) / n), id: 100 + i, pitch: i + 1, done: false }))
    const ahead = (from: number, to: number, visit: (k: number, f: number, id: number, pitch: number, vel: number) => boolean | void) => { for (const e of ev) if (!e.done && e.f >= from && e.f < to && visit(3, e.f, e.id, e.pitch, 1)) e.done = true }
    const L = new Float32Array(256), R = new Float32Array(256)
    for (let f = 0; f < 256; f++) { for (const e of ev) if (e.f === f && !e.done) { k.noteOn(p, e.id, e.pitch, 1); e.done = true } k.process(p, L, R, f, 1, { frame0: f, ahead }) } // 한 프레임씩(큐 길과 같은 꼴)
    return { k, p, L, ev }
  }
  it('검토 ①② 한 블록에 음 100개: 모두 그 표본에(예전: 미리 보낸 칸 64 · 시계 256칸을 넘으면 블록 처음으로 먼저 감 → 순서·시각 깨짐)', () => {
    const { k, p, L, ev } = crowd(100)
    for (let s = 64; s < 128; s++) { const last = ev.filter((e) => e.f <= s).at(-1)!; expect(L[s], `표본 ${s}`).toBe(last.pitch) }
    expect(k.health(p)).toMatchObject({ late: 0, overflow: 0, note: '' })
  })
  it('검토 ① 한 블록에 음 600개(시계 칸보다 많음): 넣을 수 있는 앞쪽은 그 표본에, 나머지는 순서를 지켜 다음 블록 처음으로(늦음으로 셈) — 먼저 가서 앞 음을 덮지 않음', () => {
    const { k, p, L, ev } = crowd(600)
    const h = k.health(p)
    expect(h.overflow).toBe(0); expect(h.late).toBeGreaterThan(0); expect(h.late).toBeLessThan(600)
    const ontime = ev.slice(0, 600 - h.late)
    for (let s = 64; s < 128; s++) { const last = ontime.filter((e) => e.f <= s).at(-1)!; expect(L[s], `표본 ${s}`).toBe(last.pitch) }
    expect(L[128]).toBe(600) // 늦은 것은 차례대로 다음 블록 처음 → 마지막 음
  })
  it('2차 예전 wasm(pde_at_free·pde_clear_some 없음): 칸 수를 모르면 미리 보내지 않음 → 한 블록 100음이 먼저 가지 않고 차례대로 다음 블록 처음(늦음으로 셈) · 지우기는 clear 한 번', () => {
    const W = (globalThis as any).WebAssembly, Orig = W.Instance
    W.Instance = function (m: object, imp: object) { const i = new Orig(m, imp), ex: Record<string, unknown> = { ...i.exports }; delete ex.pde_at_free; delete ex.pde_clear_some; return { exports: ex } }
    try {
      const { k, p, L, ev } = crowd(100)
      const first = ev.filter((e) => e.f === 64).at(-1)!.pitch // 블록 처음(64)에 든 음만 제때
      for (let s = 64; s < 128; s++) expect(L[s], `표본 ${s}`).toBe(first) // 뒤 음이 먼저(블록 처음에) 가서 덮지 않음
      expect(L[128]).toBe(100); expect(k.health(p).late).toBe(ev.filter((e) => e.f > 64).length); expect(k.health(p).overflow).toBe(0)
      expect(p.eng!.atFree()).toBe(0); expect(p.eng!.clearSome(4)).toBe(0); expect(JSON.parse(p.eng!.graph()).objects.length).toBe(0)
    } finally { W.Instance = Orig }
  })
  it('검토 ③⑤ 다시 짓는 중에 켠 음·걸려 있던 음은 다 지은 뒤 새 그래프에 보냄(예전: 받을 곳 없는 때 보내고 끝 → 영영 안 감)', () => {
    const k = pdKernel(48000, () => mod)
    const pad = Array.from({ length: 40 }, (_, i) => `obj ${i} 300 f`) // 수신기를 뒤쪽 문장에(16문장씩 지으므로 몇 블록 뒤에 생김)
    const next = fudi([...pad, 'obj 10 10 r cw_pitch', 'obj 10 40 sig~', 'obj 10 70 dac~', 'connect 40 0 41 0', 'connect 41 0 42 0'])
    let p = k.build({ engine: 'pd', patch: PITCH_VL }, null)
    const L = new Float32Array(64), R = new Float32Array(64)
    k.process(p, L, R, 0, 64)
    k.noteOn(p, 1, 30, 1) // 걸려 있는 음(앞 그래프)
    p = k.build({ engine: 'pd', patch: next }, p)
    while (p.building === null) k.process(p, L, R, 0, 64)
    k.noteOn(p, 2, 50, 1) // 짓는 중
    let guard = 0; while ((p.building !== null || p.want !== null || p.gain < 1) && guard++ < 100) k.process(p, L, R, 0, 64)
    k.process(p, L, R, 0, 64)
    expect(L[63]).toBe(50) // 다 지은 뒤 보냄
    expect(k.active(p)).toBe(2)
    k.noteOff(p, 2); k.process(p, L, R, 0, 64)
    expect(k.active(p)).toBe(1) // 켬·끔 짝 그대로
  })
  it('검토 ④ 나눠 짓다 엔진이 거절하면 앞 패치 글로 다시 지어 앞 그래프를 지키고 실패를 표시', () => {
    const k = pdKernel(48000, () => mod)
    const a = fudi(['obj 10 10 osc~ 220', 'obj 10 40 *~ 0.1', 'obj 10 70 dac~', 'connect 0 0 1 0', 'connect 1 0 2 0'])
    const big = Array.from({ length: 30 }, (_, i) => `obj ${i} 10 f ${i};`).join('\n')
    let p = k.build({ engine: 'pd', patch: a }, null)
    const before = JSON.parse(p.eng!.graph())
    const L = new Float32Array(64), R = new Float32Array(64)
    k.process(p, L, R, 0, 64)
    p = k.build({ engine: 'pd', patch: big }, p)
    const eng = p.eng!, orig = eng.fudiRange.bind(eng); let n = 0
    eng.fudiRange = (t: string, s: number, e: number) => (t === big && ++n === 2 ? -1 : orig(t, s, e)) // 두 번째 조각을 엔진이 거절했다고 침
    let guard = 0; while ((p.building !== null || p.want !== null || p.gain < 1) && guard++ < 200) k.process(p, L, R, 0, 64)
    expect(JSON.parse(eng.graph())).toEqual(before)
    expect(p.patch).toBe(a)
    expect(k.health(p).note).toMatch(/되돌림/)
    expect(k.status(p)).toMatch(/^ok/)
  })
  it('검토 ⑦⑩ 큰 이어 붙이기도 나눠 짓기(한 번에 16문장까지) · 지우기도 나눠서(clear 한 번에 몰지 않음)', () => {
    const k = pdKernel(48000, () => mod)
    const base = fudi(['obj 10 10 osc~ 220', 'obj 10 40 *~ 0.1', 'obj 10 70 dac~', 'connect 0 0 1 0', 'connect 1 0 2 0'])
    const more = Array.from({ length: 200 }, (_, i) => `obj ${i} 100 osc~ ${300 + i};\nobj ${i} 130 *~ 0.001;\nconnect ${3 + 2 * i} 0 ${4 + 2 * i} 0;\nconnect ${4 + 2 * i} 0 2 0;`).join('\n')
    let p = k.build({ engine: 'pd', patch: base }, null)
    const eng = p.eng!, calls: string[] = []
    const fr = eng.fudiRange.bind(eng), fu = eng.fudi.bind(eng), cs = eng.clearSome.bind(eng)
    eng.fudi = (t: string) => { calls.push(t); return fu(t) }
    eng.fudiRange = (t: string, s: number, e: number) => { calls.push(t.slice(s, e)); return fr(t, s, e) }
    let cleared = 0; eng.clearSome = (m: number) => { expect(m).toBeLessThanOrEqual(64); const r = cs(m); cleared++; return r }
    const L = new Float32Array(64), R = new Float32Array(64)
    p = k.build({ engine: 'pd', patch: base + '\n' + more }, p)
    let guard = 0; while ((p.building !== null || p.want !== null || p.gain < 1) && guard++ < 400) k.process(p, L, R, 0, 64)
    const ref = k.build({ engine: 'pd', patch: base + '\n' + more }, null)
    expect(JSON.parse(eng.graph())).toEqual(JSON.parse(ref.eng!.graph()))
    for (const c of calls) expect((c.match(/;/g) ?? []).length, c.slice(0, 40)).toBeLessThanOrEqual(16)
    expect(calls.some((c) => /^\s*clear\s*;/.test(c))).toBe(false)
    expect(cleared).toBeGreaterThan(0) // 통째 다시 짓기가 되었고 지우기는 조각으로
    // 작은 이어 붙이기(16문장 이하)는 예전처럼 바로 — 소리 줄이지 않음
    const q = k.build({ engine: 'pd', patch: base + '\n' + more + '\nobj 900 10 f;' }, p)
    expect(q.building).toBe(null); expect(q.want).toBe(null); expect(q.gain).toBe(1)
  })
  it('검토 ⑨ 새 Pd 트랙 기본 패치가 화음을 냄([r cw_note] 보이스 넷) · 단음 계약(cw_pitch 등)은 그대로 보냄', () => {
    setPdModule(mod)
    const m = pdMusic(PD_DEFAULT_PATCH, [0], (x) => ({ ...x, tracks: x.tracks.map((t) => ({ ...t, gate: 1, steps: t.steps.map((s, i) => (i === 0 ? { ...s, pitches: [60, 64, 67] } : s)) })) }))
    const r = renderMusic(m, { sampleRate: 48000 })
    const win = r.L.subarray(800, 5600) // 스텝 0 안(0..6000)
    const hz = (p: number) => 440 * Math.pow(2, (p - 69) / 12)
    const off = Math.max(tone(win, hz(57), 48000), tone(win, hz(70), 48000)) // 세 음·옥타브 밖
    for (const p of [60, 64, 67]) { const w = tone(win, hz(p), 48000); expect(w, `음 ${p}`).toBeGreaterThan(0.005); expect(w).toBeGreaterThan(off * 5) }
    setPdModule(null)
  })

  // ---------------------------------------------------------------- Codex 2차 검토(REVIEW_CODEX_W1_PD_2) — 고치기 전 코드에서 실패하는 것부터
  const run = (k: ReturnType<typeof pdKernel>, p: ReturnType<ReturnType<typeof pdKernel>['build']>, max = 400) => { const L = new Float32Array(64), R = new Float32Array(64); let g = 0; while (p.building !== null || p.want !== null || p.clearing || p.gain < 1) { if (g++ >= max) throw new Error(`run: ${max}블록 안에 다 짓지 못함`); k.process(p, L, R, 0, 64) } for (let i = 0; i < 3; i++) k.process(p, L, R, 0, 64); return L }
  const long = (hz: number, n: number) => fudi([`obj 10 10 osc~ ${hz}`, 'obj 10 40 *~ 0.1', 'obj 10 70 dac~', 'connect 0 0 1 0', 'connect 1 0 2 0', 'connect 1 0 2 1', ...Array.from({ length: n }, (_, i) => `obj ${i} 300 f ${i}`)])
  const failOn = (eng: { fudiRange: (t: string, s: number, e: number) => number }, bad: (t: string, n: number) => boolean) => { const orig = eng.fudiRange, seen = new Map<string, number>(); eng.fudiRange = (t, s0, e0) => { const n = (seen.get(t) ?? 0) + 1; seen.set(t, n); return bad(t, n) ? -1 : orig(t, s0, e0) }; return () => { eng.fudiRange = orig } }
  it('2차 P1 다시 짓기도 되돌리기도 실패하면 DSP를 켜지 않음(조용) · 이유가 반쯤 지은 그래프라고 정직하게 · 같은 글을 다시 넣으면 다시 지음', () => {
    const k = pdKernel(48000, () => mod)
    const A = long(220, 30), B = long(330, 30)
    let p = k.build({ engine: 'pd', patch: A }, null); run(k, p)
    p = k.build({ engine: 'pd', patch: B }, p)
    const undo = failOn(p.eng!, (_t, n) => n === 2) // B의 둘째 조각 · A(되돌리기)의 둘째 조각 모두 거절
    const L = run(k, p)
    expect(Math.max(...Array.from(L, Math.abs))).toBe(0) // 첫 조각(osc~ → dac~)이 남아도 DSP 꺼짐
    expect(k.health(p).note).toMatch(/조용/); expect(k.health(p).note).not.toMatch(/빈 그래프/); expect(k.health(p).stale).toBe(true)
    undo()
    p = k.build({ engine: 'pd', patch: B }, p) // 같은 글을 다시 넣음 → 다시 지음
    const L2 = run(k, p)
    expect(Math.max(...Array.from(L2, Math.abs))).toBeGreaterThan(0.05); expect(k.health(p).note).toBe(''); expect(k.health(p).stale).toBe(false)
  })
  it('2차 P1 짓다 실패했을 때 그 사이 들어온 최신 편집(C)이 있으면 C를 지음(앞 글 A로 덮지 않음) · 앞 글로 되돌린 경우는 저장 글과 다르다고 표시', () => {
    const k = pdKernel(48000, () => mod)
    const A = long(220, 30), B = long(330, 30), C = long(440, 3)
    let p = k.build({ engine: 'pd', patch: A }, null); run(k, p)
    p = k.build({ engine: 'pd', patch: B }, p)
    failOn(p.eng!, (t, n) => t === B && n === 2)
    const L0 = new Float32Array(64), R0 = new Float32Array(64)
    while (p.building === null) k.process(p, L0, R0, 0, 64)
    p = k.build({ engine: 'pd', patch: C }, p) // B를 짓는 중에 사람이 C를 넣음
    run(k, p)
    expect(p.patch).toBe(C)
    expect(JSON.parse(p.eng!.graph()).objects[0].text).toBe('osc~ 440')
    expect(k.health(p).stale).toBe(false)
    // 최신 요청 없이 실패 → A로 되돌림 · 저장 글(B')과 도는 그래프(C)가 다름을 표시
    const B2 = long(550, 30)
    p = k.build({ engine: 'pd', patch: B2 }, p); failOn(p.eng!, (t, n) => t === B2 && n === 2); run(k, p)
    expect(p.patch).toBe(C); expect(k.health(p).stale).toBe(true); expect(k.health(p).note).toMatch(/되돌림/)
  })
  it('2차·3차 DSP 켜기 시간: 처음 켬·바꿔 끼움·작은 이어 짓기 모두 잼 · 짓는 중이면 building · 0·음수·잰 값을 구분해 표시', () => {
    const k = pdKernel(48000, () => mod)
    let p = k.build({ engine: 'pd', patch: long(220, 3) }, null)
    expect(k.health(p)).toMatchObject({ dspN: 1, dspWhat: 0 }); // 처음 켬
    run(k, p)
    p = k.build({ engine: 'pd', patch: long(330, 40) }, p)
    const L = new Float32Array(64), R = new Float32Array(64)
    while (p.building === null) k.process(p, L, R, 0, 64)
    expect(k.health(p).building).toBe(true)
    run(k, p)
    const h = k.health(p); expect(h.building).toBe(false); expect(h.dspMs).toBeGreaterThanOrEqual(0); expect(h.dspN).toBe(2); expect(h.dspWhat).toBe(1)
    expect(pdHealthText(h, null)).toMatch(/DSP 다시 짜기 ([\d.e-]+ ms|측정값 0 — 시계 정밀도로 구분 안 됨) · 바꿔 끼울 때/)
    p = k.build({ engine: 'pd', patch: p.patch + 'obj 5 5 f;\n' }, p); expect(p.want).toBe(null)
    expect(k.health(p)).toMatchObject({ dspN: 3, dspWhat: 2 })
    expect(pdHealthText({ ...h, building: true }, null)).toMatch(/다시 짓는 중/)
    expect(pdHealthText({ ...h, dspMs: -1 }, null)).toMatch(/DSP 다시 짜기 측정 안 됨/)
    expect(pdHealthText({ ...h, dspMs: 2.5 }, null)).toMatch(/DSP 다시 짜기 2\.5 ms/)
  })
  // 예전(W1 검토 전) 기본 패치 — 1e681b19^ app/src/model/music-pd.ts의 생성식 그대로(보이스 넷 · 저장된 작품에 남아 있을 수 있는 글)
  const OLD4 = (() => {
    const L = ['obj 20 20 r cw_note;', 'obj 20 50 route 1 2 3 4;', 'obj 20 400 dac~;'], C = ['connect 0 0 1 0;']
    for (let v = 0; v < 4; v++) {
      const x = 20 + v * 160, b = L.length
      L.push(`obj ${x} 90 unpack f f;`, `obj ${x} 120 mtof;`, `obj ${x} 160 osc~;`, `obj ${x + 60} 140 * 2;`, `obj ${x + 60} 170 osc~;`, `obj ${x + 60} 200 *~ 0.5;`, `obj ${x} 240 +~;`, `obj ${x} 330 *~;`,
        `obj ${x + 90} 120 * 0.2;`, `msg ${x + 90} 150 \\$1 15;`, `obj ${x + 90} 180 vline~;`)
      C.push(`connect 1 ${v} ${b} 0;`, `connect ${b} 0 ${b + 1} 0;`, `connect ${b + 1} 0 ${b + 2} 0;`, `connect ${b + 1} 0 ${b + 3} 0;`, `connect ${b + 3} 0 ${b + 4} 0;`, `connect ${b + 4} 0 ${b + 5} 0;`,
        `connect ${b + 2} 0 ${b + 6} 0;`, `connect ${b + 5} 0 ${b + 6} 1;`, `connect ${b + 6} 0 ${b + 7} 0;`, `connect ${b} 1 ${b + 8} 0;`, `connect ${b + 8} 0 ${b + 9} 0;`, `connect ${b + 9} 0 ${b + 10} 0;`,
        `connect ${b + 10} 0 ${b + 7} 1;`, `connect ${b + 7} 0 2 0;`, `connect ${b + 7} 0 2 1;`)
    }
    return [...L, ...C].join('\n')
  })()
  it('4차 P2 [route]의 불일치(마지막) 출구가 쓰이면 받는 번호를 모름(null) → "안 들림"이라 단정하지 않음 · 진짜 예전 4보이스 패치에서 보이스 5는 알림', () => {
    const k = pdKernel(48000, () => mod)
    const g = (t: string) => JSON.parse(k.build({ engine: 'pd', patch: t }, null).eng!.graph()) as PdGraph
    const other = fudi(['obj 0 0 r cw_note', 'obj 0 30 route 1', 'obj 0 60 print one', 'obj 80 60 print rest', 'connect 0 0 1 0', 'connect 1 0 2 0', 'connect 1 1 3 0'])
    expect(routedVoices(g(other))).toBe(null) // 2 이상은 [print rest]가 받음
    const base = { late: 0, overflow: 0, note: '', building: false, stale: false, dspMs: 0.2, dspN: 1, dspWhat: 0 }
    expect(pdHealthText({ ...base, held: 0b10 }, routedVoices(g(other)))).not.toMatch(/안 들림/)
    expect(pdHealthText({ ...base, held: 0b10000 }, routedVoices(g(OLD4)))).toMatch(/보이스 번호 1~4만 받음 — 지금 걸린 보이스 5번/)
  })
  it('4차 P2 DSP 시간: 0은 "측정값 0 — 시계 정밀도로 구분 안 됨"(해상도를 가정해 "미만"이라 하지 않음) · 아주 작은 음수도 반올림으로 0이 되지 않고 "측정 안 됨"', () => {
    const base = { late: 0, overflow: 0, note: '', building: false, stale: false, dspMs: 0, dspN: 1, dspWhat: 1, held: 0 }
    expect(pdHealthText(base, null)).toMatch(/DSP 다시 짜기 측정값 0 — 시계 정밀도로 구분 안 됨/)
    expect(pdHealthText(base, null)).not.toMatch(/미만/)
    expect(pdHealthText({ ...base, dspMs: -0.0001 }, null)).toMatch(/측정 안 됨/)
    expect(pdHealthText({ ...base, dspMs: 0.0002 }, null)).toMatch(/DSP 다시 짜기 0\.0002 ms/)
    const k = pdKernel(48000, () => mod)
    const p = k.build({ engine: 'pd', patch: long(220, 3) }, null)
    p.dspMs = -0.0001; expect(k.health(p).dspMs).toBeLessThan(0) // 보고에서 0으로 뭉개지지 않음
  })
  it('4차 P2 실패로 멈춘 뒤 다시 짓기를 요청한 직후(첫 process 전) 켬·끔도 반쯤 지은 그래프에 가지 않음 — 다 지은 뒤 걸린 음만', () => {
    const k = pdKernel(48000, () => mod)
    const A = PRINT + '\n' + Array.from({ length: 30 }, (_, i) => `obj ${i} 400 f;`).join('\n'), B = long(220, 30)
    let p = k.build({ engine: 'pd', patch: A }, null); run(k, p)
    p = k.build({ engine: 'pd', patch: B }, p)
    const undo = failOn(p.eng!, (_t, n) => n === 2)
    run(k, p); expect(k.health(p).note).toMatch(/조용/); undo()
    p.eng!.log()
    p = k.build({ engine: 'pd', patch: A }, p) // 다시 짓기 요청
    k.noteOn(p, 7, 65, 0.5); k.noteOn(p, 8, 67, 0.5); k.noteOff(p, 7) // 요청과 첫 process 사이
    expect(said(p)).toEqual([]) // 반쯤 지은 그래프([print] 있음)에 안 감
    run(k, p)
    expect(said(p)).toEqual(['G: 1', 'V: 2 67 0.5']) // 다 지은 뒤 걸린 음(8 — 보이스 2)만
  })
  it('3차 P2 받는 보이스: [r cw_note] → 수만 든 [route]의 번호(기본 8·예전 4·좌표만 고친 기본) · 지금 걸린 보이스 기준으로 알림(놓으면 사라짐)', () => {
    const k = pdKernel(48000, () => mod)
    const g = (t: string) => JSON.parse(k.build({ engine: 'pd', patch: t }, null).eng!.graph()) as PdGraph
    expect(routedVoices(g(PD_DEFAULT_PATCH))).toEqual([1, 2, 3, 4, 5, 6, 7, 8])
    expect(routedVoices(g(PD_DEFAULT_PATCH.replace('obj 20 50 route', 'obj 33 77 route')))).toEqual([1, 2, 3, 4, 5, 6, 7, 8]) // 좌표만 고침
    expect(routedVoices(g(OLD4))).toEqual([1, 2, 3, 4]) // 진짜 예전 네 보이스 기본 패치(1e681b19^ 생성식 그대로)
    expect(routedVoices(g(fudi(['obj 0 0 r cw_note', 'obj 0 30 unpack f f f', 'connect 0 0 1 0'])))).toBe(null) // 다 받음
    const base = { late: 0, overflow: 0, note: '', building: false, stale: false, dspMs: 0.2, dspN: 1, dspWhat: 0 }
    const v8 = [1, 2, 3, 4, 5, 6, 7, 8]
    expect(pdHealthText({ ...base, held: 1 << 8 }, v8)).toMatch(/이 패치는 보이스 번호 1~8만 받음 — 지금 걸린 보이스 9번은 안 들림/) // 1~8은 놓고 9만 남음
    expect(pdHealthText({ ...base, held: 0xff }, v8)).not.toMatch(/보이스 번호/)
    expect(pdHealthText({ ...base, held: 0 }, v8)).not.toMatch(/보이스 번호/) // 다 놓으면 사라짐
    expect(pdHealthText({ ...base, held: 0b110000 }, [1, 2, 3, 4])).toMatch(/1~4만 받음 — 지금 걸린 보이스 5·6번/)
    // 커널: 아홉 켬 → 1~8 놓음 → held = 보이스 9만
    const p = k.build({ engine: 'pd', patch: PD_DEFAULT_PATCH }, null)
    for (let i = 1; i <= 9; i++) k.noteOn(p, i, 50 + i, 0.5)
    for (let i = 1; i <= 8; i++) k.noteOff(p, i)
    expect(k.health(p).held).toBe(1 << 8)
    k.noteOff(p, 9); expect(k.health(p).held).toBe(0)
  })
  it('2차 P2 지우기 실패(-1)는 끝난 것으로 치지 않음 — 조용 + 이유', () => {
    const k = pdKernel(48000, () => mod)
    let p = k.build({ engine: 'pd', patch: long(220, 3) }, null); run(k, p)
    p = k.build({ engine: 'pd', patch: long(330, 3) }, p)
    p.eng!.clearSome = () => -1
    const L = run(k, p, 50)
    expect(Math.max(...Array.from(L, Math.abs))).toBe(0); expect(k.health(p).note).toMatch(/지우기/)
  })
  it('2차 P1 지우기 한 번의 상자 수를 잰 시간에 맞춤(느리면 반으로 — 상자마다 선 수가 달라 개수만으로는 시간이 안 정해짐)', () => {
    const k = pdKernel(48000, () => mod)
    let p = k.build({ engine: 'pd', patch: long(220, 200) }, null); run(k, p)
    p = k.build({ engine: 'pd', patch: long(330, 3) }, p)
    const ns: number[] = [], cs = p.eng!.clearSome.bind(p.eng!)
    p.eng!.clearSome = (n: number) => { ns.push(n); const t = performance.now(); while (performance.now() - t < 1); return cs(n) } // 부를 때마다 1 ms 넘게
    run(k, p)
    expect(ns.slice(0, 6)).toEqual([32, 16, 8, 4, 2, 1]); expect(Math.max(...ns.slice(5))).toBe(1)
    expect(JSON.parse(p.eng!.graph()).objects[0].text).toBe('osc~ 330') // 다 지우고 새로 지음
  })
  it('2차 P2 바꿔 끼우기 전(소리 줄이는 중)에 앞 글로 돌아오면(Undo) 지우지 않고 취소 — 상자 상태 그대로', () => {
    const k = pdKernel(48000, () => mod)
    const A = fudi(['obj 10 10 r cw_x', 'obj 10 40 f', 'obj 10 70 s cw_out_f', 'connect 0 0 1 0', 'connect 1 0 2 0'])
    let p = k.build({ engine: 'pd', patch: A }, null)
    const L = new Float32Array(64), R = new Float32Array(64)
    k.message(p, { send: 'cw_x', v: 7 }); k.process(p, L, R, 0, 64); k.outputs(p)
    p = k.build({ engine: 'pd', patch: long(330, 3) }, p); k.process(p, L, R, 0, 32)
    let cleared = 0; const cs = p.eng!.clearSome.bind(p.eng!); p.eng!.clearSome = (n: number) => { cleared++; return cs(n) }
    p = k.build({ engine: 'pd', patch: A }, p) // Undo
    run(k, p)
    expect(cleared).toBe(0); expect(p.want).toBe(null)
    k.message(p, { send: 'cw_x', v: Number.NaN }) // (NaN은 안 감)
    p.eng!.fudi('__send cw_x;'); k.process(p, L, R, 0, 64) // bang → [f]가 기억한 7을 다시 냄 = 상자 상태가 남음
    expect(k.outputs(p)).toEqual({ cw_out_f: 7 })
  })
  it('2차 P2 이어 붙이기 경계: 16문장까지만 바로, 17문장(끝에 빈칸 없음)은 나눠 짓기', () => {
    const k = pdKernel(48000, () => mod)
    const A = long(220, 0)
    const add = (n: number) => Array.from({ length: n }, (_, i) => `obj ${i} 500 f ${i};`).join('\n')
    let p = k.build({ engine: 'pd', patch: A }, null)
    p = k.build({ engine: 'pd', patch: A + '\n' + add(16) }, p); expect(p.want).toBe(null)
    p = k.build({ engine: 'pd', patch: A + '\n' + add(16) + '\n' + add(17) }, p); expect(p.want).not.toBe(null)
  })
  // [r cw_note] → [print V] — 커널이 보낸 cw_note를 빠짐없이 차례대로(Pd 인쇄 기록)
  const PRINT = fudi(['obj 10 10 r cw_note', 'obj 10 40 print V', 'connect 0 0 1 0', 'obj 100 10 r cw_gate', 'obj 100 40 print G', 'connect 2 0 3 0'])
  const said = (p: { eng: { log(): string } | null }) => p.eng!.log().split('\n').filter((l) => /^[VG]: /.test(l))
  it('2차·3차 걸린 음 다시 시작(resend): 보이스마다 정확히 한 번(번호·음높이·세기) · 짓는 중 끈 음은 안 감 · 짓는 중 정지면 안 감 · 바꾸기 전 정지는 앞 그래프 게이트를 끔', () => {
    const k = pdKernel(48000, () => mod)
    const L = new Float32Array(64), R = new Float32Array(64)
    let p = k.build({ engine: 'pd', patch: long(220, 3) }, null); run(k, p)
    k.noteOn(p, 1, 60, 0.5); k.noteOn(p, 2, 64, 0.25); k.noteOn(p, 3, 67, 0.75)
    p = k.build({ engine: 'pd', patch: PRINT + '\n' + Array.from({ length: 20 }, (_, i) => `obj ${i} 400 f;`).join('\n') }, p)
    while (p.building === null) k.process(p, L, R, 0, 64)
    k.noteOff(p, 2) // 짓는 중 끔
    p.eng!.log(); run(k, p)
    expect(said(p)).toEqual(['G: 1', 'V: 1 60 0.5', 'V: 3 67 0.75']) // 보이스 2는 안 감 · 1·3 한 번씩 · 단음 게이트(마지막 음 3) 다시
    expect(k.active(p)).toBe(2)
    // 정지 중 짓기: 다 지은 뒤 아무것도 다시 보내지 않음
    p = k.build({ engine: 'pd', patch: PRINT }, p); while (p.building === null) k.process(p, L, R, 0, 64)
    k.stop(p); p.eng!.log(); run(k, p)
    expect(said(p)).toEqual([]); expect(k.active(p)).toBe(0)
    // 바꾸기 전(줄이는 중) 정지: 앞 그래프 게이트를 끔
    const G = fudi(['obj 10 10 r cw_gate', 'obj 10 40 sig~', 'obj 10 70 dac~', 'connect 0 0 1 0', 'connect 1 0 2 0'])
    p = k.build({ engine: 'pd', patch: G }, p); run(k, p)
    k.noteOn(p, 9, 60, 1); k.process(p, L, R, 0, 64); expect(L[63]).toBe(1)
    p = k.build({ engine: 'pd', patch: long(330, 3) }, p); k.process(p, L, R, 0, 16)
    k.stop(p); k.process(p, L, R, 0, 64)
    expect(L[63]).toBe(0)
  })
  it('2차·3차 보이스 훔치기: 33번째 음은 가장 오래된 보이스 1을 "1 41 0"으로 실제로 놓고 그 자리에 켬 · 훔친 옛 음의 끔은 아무것도 안 보냄 · 새 음의 끔이 "1 90 0"', () => {
    const k = pdKernel(48000, () => mod)
    const p = k.build({ engine: 'pd', patch: PRINT }, null)
    const L = new Float32Array(64), R = new Float32Array(64)
    for (let i = 1; i <= 32; i++) k.noteOn(p, i, 40 + i, 0.5)
    k.process(p, L, R, 0, 64); p.eng!.log()
    k.noteOn(p, 33, 90, 0.25); k.process(p, L, R, 0, 64)
    expect(said(p)).toEqual(['G: 1', 'V: 1 41 0', 'V: 1 90 0.25']) // 놓기가 먼저, 그다음 새 음
    expect(k.active(p)).toBe(32)
    k.noteOff(p, 1); k.process(p, L, R, 0, 64); expect(said(p)).toEqual([]) // 훔친 옛 음 끔 → 안 감
    k.noteOff(p, 33); k.process(p, L, R, 0, 64); expect(said(p)).toEqual(['V: 1 90 0', 'G: 0'])
    expect(k.active(p)).toBe(31)
  })
  it('3차 P1 바꿔 끼우기 대기 중(지우기 전) 끈 음 → Undo로 취소해도 앞 그래프에서 실제로 꺼짐(예전: 생략된 끔 때문에 gate 1로 계속 울림) · 켠 음도 앞 그래프에서 남', () => {
    const k = pdKernel(48000, () => mod)
    const A = fudi(['obj 10 10 r cw_gate', 'obj 10 40 sig~', 'obj 10 70 dac~', 'connect 0 0 1 0', 'connect 1 0 2 0'])
    let p = k.build({ engine: 'pd', patch: A }, null)
    k.noteOn(p, 1, 60, 1); expect(run(k, p)[63]).toBe(1) // ① A에서 음 켬
    p = k.build({ engine: 'pd', patch: long(330, 3) }, p); expect(p.want).not.toBe(null) // ② B 요청(아직 안 지움)
    k.noteOff(p, 1) // ③ 끔
    p = k.build({ engine: 'pd', patch: A }, p); expect(p.want).toBe(null) // ④ Undo → 대기 취소
    const L2 = run(k, p) // ⑤ 계속
    expect(Math.max(...Array.from(L2, Math.abs))).toBe(0); expect(k.active(p)).toBe(0)
    // 켬 쪽: 대기 중 켠 음 → 취소 뒤 A에서 울림
    p = k.build({ engine: 'pd', patch: long(330, 3) }, p)
    k.noteOn(p, 2, 62, 1)
    p = k.build({ engine: 'pd', patch: A }, p)
    expect(run(k, p)[63]).toBe(1); expect(k.active(p)).toBe(1)
  })
  it('3차 P2 실패로 멈춘(DSP 꺼진) 반쯤 지은 그래프에는 음 메시지를 보내지 않음 — 상태만 · 다시 지으면 걸린 음을 그때 보냄', () => {
    const k = pdKernel(48000, () => mod)
    const A = PRINT + '\n' + Array.from({ length: 30 }, (_, i) => `obj ${i} 400 f;`).join('\n'), B = long(220, 30)
    let p = k.build({ engine: 'pd', patch: A }, null); run(k, p)
    p = k.build({ engine: 'pd', patch: B }, p)
    const undo = failOn(p.eng!, (_t, n) => n === 2) // B 둘째 조각 · A(되돌리기) 둘째 조각 거절 → 멈춤(A 첫 조각 = [r cw_note]→[print]가 남음)
    run(k, p); expect(k.health(p).note).toMatch(/조용/)
    expect(JSON.parse(p.eng!.graph()).objects.some((o: { text: string }) => o.text === 'print V')).toBe(true) // 반쯤 지은 그래프에 받는 곳이 있음
    p.eng!.log()
    const L = new Float32Array(64), R = new Float32Array(64)
    k.noteOn(p, 5, 70, 0.5); k.process(p, L, R, 0, 64); k.noteOff(p, 5); k.noteOn(p, 6, 72, 0.5); k.process(p, L, R, 0, 64)
    expect(said(p)).toEqual([]); expect(k.active(p)).toBe(1)
    undo(); p = k.build({ engine: 'pd', patch: A }, p); run(k, p)
    expect(said(p)).toEqual(['G: 1', 'V: 1 72 0.5']) // 다 지은 뒤 걸린 음(6)만
  })
})

