/**
 * PK-09 소리 쪽 궤적(E1 unit): 식 소리 처리기 원문(EXPR_VOICE_WORKLET)을 가짜 AudioWorkletGlobalScope(currentFrame 포함)에서 돌려
 * 0.25초마다 보고하는 그 순간 상태로 renderExprVoice를 이어 그리면 **같은 샘플**이 나오는지 · PK-08 탭 PCM(샘플 번호)과 같은 구간을 대조하는지.
 * 실제 브라우저·스피커는 e2e/real-app(UNVERIFIED).
 */
import { describe, expect, it } from 'vitest'
import { EXPR_VOICE_WORKLET, exprVoiceNode, programOf, renderExprVoice } from './expr-voice.ts'
import { AudioTapStore, type ExprVoiceState } from './audio-selection.ts'
import { audioTrack, compareAudio } from './trajectory.ts'
import { createSeedProject } from '../model/seed.ts'

type Proc = { port: { onmessage: ((m: { data: unknown }) => void) | null }; process(i: unknown, o: Float32Array[][], p: Record<string, Float32Array>): boolean }
/** 처리기를 currentFrame이 있는 가짜 틀에 올려 seconds초 돌림. 시작 장치 샘플 = at0(목소리는 그 뒤에 생김 — 자기 시계 ≠ 장치 시계) */
function runWorklet(source: string, seconds: number, sr: number, xOf: (block: number) => number, at0 = 7_000) {
  let Cls: (new () => Proc) | undefined
  const reports: { state?: ExprVoiceState }[] = []
  const scope = { currentFrame: at0 }
  class Base { port = { onmessage: null as ((m: { data: unknown }) => void) | null, postMessage: (m: unknown) => { reports.push(m as { state?: ExprVoiceState }) } } }
  new Function('scope', 'sampleRate', 'registerProcessor', 'AudioWorkletProcessor', `with (scope) { ${EXPR_VOICE_WORKLET} }`)(scope, sr, (_: string, c: new () => Proc) => { Cls = c }, Base)
  const proc = new Cls!()
  proc.port.onmessage!({ data: { prog: programOf(source) } })
  const n = Math.round(seconds * sr), out = new Float32Array(n)
  for (let i = 0, b = 0; i < n; i += 128, b++) { const blk = new Float32Array(Math.min(128, n - i)); proc.process([], [[blk]], { x: new Float32Array([xOf(b)]), level: new Float32Array([1]) }); out.set(blk, i); scope.currentFrame += blk.length }
  return { out, reports, at0 }
}

const SR = 16000
const SRC = 'ph = (ph + 220 * dt * (1 + x)) % 1; sin(2 * pi * ph) * 0.5 + prev * 0.3'

describe('식 소리 처리기 상태 보고 → 같은 샘플로 이어 그리기', () => {
  it('보고에 장치 샘플 번호·자기 시계·앞 값·이름 붙인 상태가 있고, 그 상태에서 renderExprVoice로 이으면 비트까지 같음', () => {
    const { out, reports, at0 } = runWorklet(SRC, 1, SR, () => 0.25)
    const st = reports.find((r) => r.state)!.state!
    expect(st.own).toBe(4096) // 0.25초 = 4000샘플 → 128칸 32개 뒤 보고
    expect(st.at).toBe(at0 + st.own)
    expect(st.vars.length).toBe(1)
    const r = renderExprVoice(SRC, (out.length - st.own) / SR, SR, () => Math.fround(0.25), 1, st)
    let same = 0; for (let i = 0; i < r.pcm.length; i++) if (r.pcm[i] === out[st.own + i]) same++
    expect(same).toBe(r.pcm.length)
    // 출발 상태 없이(처음부터) 그리면 그 뒤 샘플과 다름 — 상태가 실제로 쓰임
    const fresh = renderExprVoice(SRC, (out.length - st.own) / SR, SR, () => Math.fround(0.25))
    expect(fresh.pcm.some((v, i) => v !== out[st.own + i])).toBe(true)
  })
})

/** 처리기 출력을 탭처럼(장치 샘플 번호로) 저장에 넣는다 */
function storeFrom(out: Float32Array, at0: number, reports: { state?: ExprVoiceState }[], id: string, opts: { gain?: number; dropFrom?: number; dropLen?: number } = {}) {
  const s = new AudioTapStore(30); s.context('app-audio:test', SR)
  for (let i = 0; i < out.length; i += 2048) {
    if (opts.dropFrom !== undefined && i >= opts.dropFrom && i < opts.dropFrom + (opts.dropLen ?? 0)) continue
    const chunk = out.slice(i, i + 2048).map((v) => v * (opts.gain ?? 1))
    s.chunk(id, at0 + i, chunk, chunk.length, {})
  }
  for (const r of reports) if (r.state) s.exprState(id, r.state)
  return s
}

describe('PK-08 탭 PCM과 같은 샘플 구간 대조', () => {
  const p = createSeedProject(), node = exprVoiceNode('voice-x', SRC)
  void p
  const { out, reports, at0 } = runWorklet(SRC, 2, SR, () => 0.25)
  it('고른 구간 앞의 처리기 상태에서 다시 그림 → 모든 칸 EXACT(같은 장치 샘플 번호)', () => {
    const s = storeFrom(out, at0, reports, 'voice-x')
    const tr = audioTrack(s, 'voice-x', { clockId: s.clockId, sampleRate: SR, startSample: at0 + 9000, endSample: at0 + 20000 }, node)!
    expect(tr.start!.at).toBeLessThanOrEqual(at0 + 9000)
    expect(tr.fidelity!.segments.map((x) => x.grade)).toEqual(['EXACT'])
    expect(tr.fidelity!.gain).toBeCloseTo(1, 9)
  })
  it('원래 기록이 끊긴 칸은 UNVERIFIED(원래 소리를 모름) · 나머지는 EXACT', () => {
    const s = storeFrom(out, at0, reports, 'voice-x', { dropFrom: 12288, dropLen: 2048 })
    const tr = audioTrack(s, 'voice-x', { clockId: s.clockId, sampleRate: SR, startSample: at0 + 9000, endSample: at0 + 20000 }, node)!
    expect(tr.gaps.length).toBe(1)
    const g = tr.fidelity!.segments.map((x) => x.grade)
    expect(g).toContain('UNVERIFIED'); expect(g[0]).toBe('EXACT')
  })
  it('문(gate) 세기가 0.5였던 소리 → DIVERGED + 세기 비 ×0.5라고 말함(모양은 같음)', () => {
    const s = storeFrom(out, at0, reports, 'voice-x', { gain: 0.5 })
    const f = audioTrack(s, 'voice-x', { clockId: s.clockId, sampleRate: SR, startSample: at0 + 9000, endSample: at0 + 20000 }, node)!.fidelity!
    expect(f.segments.every((x) => x.grade === 'DIVERGED')).toBe(true)
    expect(f.gain).toBeCloseTo(0.5, 6)
    expect(f.why.join()).toMatch(/세기 비 ×0\.500/)
  })
  it('x가 구간 안에서 바뀜(처리기는 실제로 바뀐 x, 다시 그리기는 결과 바퀴 목표값 계단) → 달라진 칸부터 DIVERGED, 이유를 말함', () => {
    const w = runWorklet(SRC, 2, SR, (b) => (b < 120 ? 0.25 : 0.8))
    const s = storeFrom(w.out, w.at0, w.reports, 'voice-x')
    // 결과 바퀴가 넣은 목표값은 조금 늦게(16000+1000샘플) 기록됐다고 침
    s.control({ frame: w.at0 + 120 * 128 + 1000, fm: new Map(), expr: new Map([['voice-x', { source: SRC, x: 0.8, level: 1 }]]), audible: ['voice-x'], volume: 1 })
    const f = audioTrack(s, 'voice-x', { clockId: s.clockId, sampleRate: SR, startSample: w.at0 + 9000, endSample: w.at0 + 24000 }, node)!.fidelity!
    expect(f.segments[0]!.grade).toBe('EXACT')
    expect(f.segments.some((x) => x.grade === 'DIVERGED')).toBe(true)
    expect(f.why.join()).toMatch(/x가 구간 안에서 바뀜/)
  })
  it('상태 보고가 없으면(옛 엔진) · FM 소리는 → UNVERIFIED + 이유(지어내지 않음)', () => {
    const s = storeFrom(out, at0, [], 'voice-x')
    const f = audioTrack(s, 'voice-x', { clockId: s.clockId, sampleRate: SR, startSample: at0 + 9000, endSample: at0 + 12000 }, node)!.fidelity!
    expect(f.segments.every((x) => x.grade === 'UNVERIFIED')).toBe(true)
    expect(f.segments[0]!.warnings.join()).toMatch(/처리기 상태 보고가 없음/)
    const fm = createSeedProject().composition.nodes['node-audio-fm']!
    const s2 = storeFrom(out, at0, reports, 'node-audio-fm')
    expect(audioTrack(s2, 'node-audio-fm', { clockId: s2.clockId, sampleRate: SR, startSample: at0 + 9000, endSample: at0 + 12000 }, fm)!.fidelity!.why.join()).toMatch(/FM·Web Audio/)
  })
  it('compareAudio: 한 샘플만 달라도 그 칸은 EXACT 아님', () => {
    const a = Float32Array.from({ length: 4096 }, (_, i) => Math.sin(i / 10)), b = a.slice(); b[3000] = b[3000]! + 1e-7
    expect(compareAudio(a, [], b, 0, 1e-6).map((x) => x.grade)).toEqual(['EXACT', 'BOUNDED'])
  })
})
