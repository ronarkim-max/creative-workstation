/**
 * RUE P1-io 수용 기준(Pd 통합 엔진 계획 §8) — 등급: 실제 엔진(진짜 libpd wasm · 음악 엔진 music-dsp · renderMusic = WAV 내보내기와 같은 함수, Node).
 *  ① 새 경로 입력 → 출력 임펄스: 트랙 소리 → Pd [adc~] → [dac~] 이 **정확히 64표본** 뒤(표본 수까지) · 트랙 차례(앞·뒤)와 무관 · 블록 크기(97·128·4096)와 무관(비트 같음)
 *  ② 고리: Pd 자기 되먹임([adc~] ← 자기 트랙)은 64표본 간격 메아리 · 둘이 서로 먹이는 고리도 정해진 값
 *  ③ 다채널 채널 순서: [dac~ 3 4] → 다른 Pd [adc~ 1 2] (차례 바꿔도 그대로)
 *  ④ Pd 트랙 소리가 Renat 효과 줄을 지남(VCA 레벨) · 바이패스한 효과는 효과 없는 것과 비트 같음
 *  ⑤ 작품 검사(pdProblems)·엔진 그래프(트랙 id → 순번)
 * 기존 경로 비트 같음은 pd-bitsame.test.ts(고정 지문) · 실시간 = WAV는 pd-io-rt.test.ts.
 */
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { beforeAll, describe, expect, it } from 'vitest'
import { setPdModule } from '../src/worklets/pd-module.ts'
import type { MusicTrack } from '../src/model/music.ts'
import { newPd, pdProblems, type MusicPd } from '../src/model/music-pd.ts'
import { addTrack } from '../src/model/music-edit.ts'
import { emptyMusic } from '../src/model/music.ts'
import { song, IMP, THRU, type T } from './pd-io-fixture.ts'
import { renderMusic } from '../src/loop/music-render.ts'
import { engineGraph } from '../src/loop/music-graph.ts'

beforeAll(() => { setPdModule(new (globalThis as unknown as { WebAssembly: { Module: new (b: Uint8Array) => object } }).WebAssembly.Module(readFileSync(resolve('src/worklets/pd/pd-lite.wasm')))) })

const imp = (track: string, at: number, send = 'imp') => [{ track, send, atoms: [1], at }, { track, send, atoms: [0], at: at + 1 }]
const nz = (a: Float32Array) => { const o: [number, number][] = []; for (let i = 0; i < a.length; i++) if (a[i] !== 0) o.push([i, +a[i]!.toFixed(6)]); return o }

describe('RUE P1-io ① 임펄스: 트랙 → Pd [adc~] → [dac~] = 정확히 64표본', () => {
  for (const F of [1000, 1037, 4096, 50001]) {
    it(`임펄스 ${F} → 듣는 소리는 ${F + 64} 한 표본만(원천 트랙은 음량 −60 dB = 0)`, () => {
      const m = song([{ id: 'src', pd: { patch: IMP }, gain: -60 }, { id: 'dst', pd: { patch: THRU, ins: [{ track: 'src', ch: 0 }, { track: 'src', ch: 1 }] } }])
      const W = renderMusic(m, { sampleRate: 48000, pdMessages: imp('src', F) })
      expect(nz(W.L)).toEqual([[F + 64, 1]]); expect(nz(W.R)).toEqual([[F + 64, 1]])
    })
  }
  it('트랙 차례와 무관: 받는 트랙이 원천보다 앞이어도 같은 표본(+64)', () => {
    const m = song([{ id: 'dst', pd: { patch: THRU, ins: [{ track: 'src', ch: 0 }, { track: 'src', ch: 1 }] } }, { id: 'src', pd: { patch: IMP }, gain: -60 }])
    const W = renderMusic(m, { sampleRate: 48000, pdMessages: imp('src', 1037) })
    expect(nz(W.L)).toEqual([[1101, 1]]); expect(nz(W.R)).toEqual([[1101, 1]])
  })
  it('블록 크기(128 · 256 · 4096)와 무관 — 시각 메시지 임펄스 · PCM 양 채널 비트 같음', () => {
    const m = song([{ id: 'dst', pd: { patch: THRU, ins: [{ track: 'src', ch: 0 }, { track: 'src', ch: 1 }] } }, { id: 'src', pd: { patch: IMP }, gain: -60 }])
    const msgs = [...imp('src', 777), ...imp('src', 20000), ...imp('src', 20063)]
    const r = [128, 256, 4096].map((block) => renderMusic(m, { sampleRate: 48000, pdMessages: msgs, block }))
    expect(nz(r[0]!.L)).toEqual([[841, 1], [20064, 1], [20127, 1]])
    for (const x of r.slice(1)) { expect(Buffer.compare(Buffer.from(x.L.buffer), Buffer.from(r[0]!.L.buffer))).toBe(0); expect(Buffer.compare(Buffer.from(x.R.buffer), Buffer.from(r[0]!.R.buffer))).toBe(0) }
  })
  it('블록 97(구간이 64 격자와 어긋남)도 — 메시지 없는 원천([osc~])이면 PCM 비트 같음(97 · 128 · 4096)', () => {
    // 메시지 시각은 블록 97에서 원래부터 늦게 배달됨(기준 커밋 f9f1e48f에서도 같음 — WAV pdMessages가 그린 Pd 블록 뒤에 옴) → 입력 길만 보려고 메시지 없는 원천
    const OSC = 'obj 10 10 osc~ 441;\nobj 10 40 dac~ 1 2;\nconnect 0 0 1 0;\nobj 100 10 osc~ 97;\nconnect 2 0 1 1;\n'
    const m = song([{ id: 'dst', pd: { patch: THRU, ins: [{ track: 'src', ch: 0 }, { track: 'src', ch: 1 }] } }, { id: 'src', pd: { patch: OSC }, gain: -60 }])
    const r = [97, 128, 4096].map((block) => renderMusic(m, { sampleRate: 48000, block }))
    expect(nz(r[1]!.L).length).toBeGreaterThan(90000) // 소리가 남(64표본 뒤부터)
    expect(r[1]!.L.slice(0, 64).every((v) => v === 0)).toBe(true)
    for (const x of [r[0]!, r[2]!]) { expect(Buffer.compare(Buffer.from(x.L.buffer), Buffer.from(r[1]!.L.buffer))).toBe(0); expect(Buffer.compare(Buffer.from(x.R.buffer), Buffer.from(r[1]!.R.buffer))).toBe(0) }
  })
  it('입력이 없는 원천(없는 트랙 id · 그 트랙에 없는 채널)은 조용함(0) — 지어내지 않음', () => {
    const m = song([{ id: 'src', pd: { patch: IMP }, gain: -60 }, { id: 'dst', pd: { patch: THRU, ins: [{ track: 'nope', ch: 0 }, { track: 'src', ch: 5 }] } }])
    const W = renderMusic(m, { sampleRate: 48000, pdMessages: imp('src', 1000) })
    expect(nz(W.L)).toEqual([]); expect(nz(W.R)).toEqual([])
  })
})

describe('RUE P1-io ② 고리', () => {
  it('자기 되먹임: [adc~] ← 자기 트랙 L(×0.5) — 64표본 간격 메아리 1, 0.5, 0.25 …', () => {
    // 임펄스 [r imp]→vline~ 와 [adc~ 1]×0.5 를 더해 [dac~ 1]
    const FB = 'obj 10 10 r imp;\nobj 10 40 vline~;\nobj 100 10 adc~ 1;\nobj 100 40 *~ 0.5;\nobj 10 70 dac~ 1;\nconnect 0 0 1 0;\nconnect 1 0 4 0;\nconnect 2 0 3 0;\nconnect 3 0 4 0;\n'
    const m = song([{ id: 'a', pd: { patch: FB, ins: [{ track: 'a', ch: 0 }] } }])
    const W = renderMusic(m, { sampleRate: 48000, pdMessages: imp('a', 1000) })
    // 받는 트랙(입력이 있음)은 64 격자 블록: 메시지 1000은 블록 960 안 오프셋 40 → 1000에서 소리 · 그 뒤 64마다 반씩
    expect(nz(W.L).slice(0, 5)).toEqual([[1000, 1], [1064, 0.5], [1128, 0.25], [1192, 0.125], [1256, 0.0625]])
  })
  it('둘이 서로 먹이는 고리(A ↔ B): 차례를 바꿔도 같은 PCM(정해진 값 — 지연 64씩)', () => {
    const A = 'obj 10 10 r imp;\nobj 10 40 vline~;\nobj 100 10 adc~ 1;\nobj 100 40 *~ 0.5;\nobj 10 70 dac~ 1;\nconnect 0 0 1 0;\nconnect 1 0 4 0;\nconnect 2 0 3 0;\nconnect 3 0 4 0;\n'
    const mk = (flip: boolean) => { const a: T = { id: 'a', pd: { patch: A, ins: [{ track: 'b', ch: 0 }] } }, b: T = { id: 'b', pd: { patch: A, ins: [{ track: 'a', ch: 0 }] }, gain: -60 }; return song(flip ? [b, a] : [a, b]) }
    const x = renderMusic(mk(false), { sampleRate: 48000, pdMessages: imp('a', 1000) }), y = renderMusic(mk(true), { sampleRate: 48000, pdMessages: imp('a', 1000) })
    expect(nz(x.L).slice(0, 3)).toEqual([[1000, 1], [1128, 0.25], [1256, 0.0625]]) // a → b(+64, ×0.5) → a(+64, ×0.5)
    expect(Buffer.compare(Buffer.from(x.L.buffer), Buffer.from(y.L.buffer))).toBe(0)
  })
})

describe('RUE P1-io ③ 다채널 채널 순서', () => {
  // 원천: [r imp]→[dac~ 3] · [r imp2]→[dac~ 4] (1·2 조용) · 받는 쪽 [adc~ 1 2] ← 원천 ch 2·3(= dac~ 3·4)
  const SRC4 = 'obj 10 10 r imp;\nobj 10 40 vline~;\nobj 100 10 r imp2;\nobj 100 40 vline~;\nobj 10 70 dac~ 3 4;\nconnect 0 0 1 0;\nconnect 2 0 3 0;\nconnect 1 0 4 0;\nconnect 3 0 4 1;\n'
  for (const order of ['원천 먼저', '받는 쪽 먼저'] as const) {
    it(`[dac~ 3] → [adc~ 1] = L · [dac~ 4] → [adc~ 2] = R (${order}) · 원천 트랙 L·R은 조용(3·4는 믹서로 안 감)`, () => {
      const s: T = { id: 's', pd: { patch: SRC4, outs: 4 } }, d: T = { id: 'd', pd: { patch: THRU, ins: [{ track: 's', ch: 2 }, { track: 's', ch: 3 }] } }
      const W = renderMusic(song(order === '원천 먼저' ? [s, d] : [d, s]), { sampleRate: 48000, pdMessages: [...imp('s', 2000), ...imp('s', 3000, 'imp2')] })
      expect(nz(W.L)).toEqual([[2064, 1]]); expect(nz(W.R)).toEqual([[3064, 1]])
    })
  }
  it('채널을 바꿔 이으면 바뀐 대로(ch 3 → R · ch 2 → L 아님)', () => {
    const s: T = { id: 's', pd: { patch: SRC4, outs: 4 } }, d: T = { id: 'd', pd: { patch: THRU, ins: [{ track: 's', ch: 3 }, { track: 's', ch: 2 }] } }
    const W = renderMusic(song([s, d]), { sampleRate: 48000, pdMessages: [...imp('s', 2000), ...imp('s', 3000, 'imp2')] })
    expect(nz(W.L)).toEqual([[3064, 1]]); expect(nz(W.R)).toEqual([[2064, 1]])
  })
})

describe('RUE P1-io ④ Pd 트랙 소리가 Renat 효과 줄을 지남(표지 fx — 검토 D2 사용자 12-02 "옛 작품은 효과 끈 채 열기")', () => {
  const vca = (level: number, bypass = false): MusicTrack['chain'] => [{ id: 'v1', type: 'vca', bypass, params: { level, slew: 0 } } as MusicTrack['chain'][number]]
  it('fx 켬 — VCA 레벨 0.5 → Pd 임펄스가 반', () => {
    const W = renderMusic(song([{ id: 'a', pd: { patch: IMP, fx: true }, chain: vca(0.5) }]), { sampleRate: 48000, pdMessages: imp('a', 1000) })
    expect(nz(W.L)).toEqual([[1000, 0.5]])
  })
  it('비교군: 옛 작품(표지 없음) + 효과 있는 체인 = 예전 소리(효과 빠짐 — 체인 없는 것과 비트 같음) · 켠 뒤 = 효과 적용', () => {
    const msgs = imp('a', 1000)
    const old = renderMusic(song([{ id: 'a', pd: { patch: IMP }, chain: vca(0.5) }]), { sampleRate: 48000, pdMessages: msgs })
    const none = renderMusic(song([{ id: 'a', pd: { patch: IMP } }]), { sampleRate: 48000, pdMessages: msgs })
    const on = renderMusic(song([{ id: 'a', pd: { patch: IMP, fx: true }, chain: vca(0.5) }]), { sampleRate: 48000, pdMessages: msgs })
    expect(Buffer.compare(Buffer.from(old.L.buffer), Buffer.from(none.L.buffer))).toBe(0); expect(Buffer.compare(Buffer.from(old.R.buffer), Buffer.from(none.R.buffer))).toBe(0)
    expect(nz(old.L)).toEqual([[1000, 1]]); expect(nz(on.L)).toEqual([[1000, 0.5]])
  })
  it('비교군(검토 D2 재현 꼴): 화음 프리셋(osc + 필터 체인)을 Pd로 — 옛 작품은 체인을 무시한 예전 RMS 그대로 · 새로 바꾼 트랙(newPd)은 필터가 들림', () => {
    let k = 0; const made = addTrack(emptyMusic(), 'chord', (p: string) => `${p}fx${++k}`)
    const patch = 'obj 10 10 osc~ 3000;\nobj 10 40 dac~ 1 2;\nconnect 0 0 1 0;\nconnect 0 0 1 1;\n'
    const base = { ...made.music, bars: 1, master: { ...made.music.master, gain: 0, limiter: { on: false, ceiling: -1, release: 0.1 } } }
    const mk = (pd: MusicPd, chain?: boolean) => ({ ...base, tracks: base.tracks.map((t) => ({ ...t, ...(chain === false ? { chain: [] } : {}), steps: t.steps.map((s) => ({ ...s, on: false })), pd })) })
    expect(made.music.tracks[0]!.chain.some((m) => m.type === 'filter')).toBe(true)
    const rms = (a: Float32Array) => { let s = 0; for (let i = 0; i < a.length; i++) s += a[i]! * a[i]!; return Math.sqrt(s / a.length) }
    const oldW = renderMusic(mk({ patch }), { sampleRate: 48000 }), ref = renderMusic(mk({ patch }, false), { sampleRate: 48000 }), fresh = renderMusic(mk(newPd(patch)), { sampleRate: 48000 })
    expect(Buffer.compare(Buffer.from(oldW.L.buffer), Buffer.from(ref.L.buffer))).toBe(0)
    expect(rms(fresh.L)).toBeLessThan(rms(ref.L) * 0.6) // 저역 필터 2000 Hz가 3000 Hz를 깎음(검토 측정 −7.9 dB)
  })
  it('바이패스한 효과 = 효과 없는 Pd 트랙과 비트 같음(fx 켬)', () => {
    const msgs = imp('a', 1000)
    const x = renderMusic(song([{ id: 'a', pd: { patch: IMP, fx: true }, chain: vca(0.5, true) }]), { sampleRate: 48000, pdMessages: msgs })
    const y = renderMusic(song([{ id: 'a', pd: { patch: IMP } }]), { sampleRate: 48000, pdMessages: msgs })
    expect(Buffer.compare(Buffer.from(x.L.buffer), Buffer.from(y.L.buffer))).toBe(0)
  })
  it('효과 줄 뒤 소리가 다른 Pd의 입력 원천(L) — VCA 0.5가 들어감(fx 켬)', () => {
    const W = renderMusic(song([{ id: 'a', pd: { patch: IMP, fx: true }, chain: vca(0.5), gain: -60 }, { id: 'd', pd: { patch: THRU, ins: [{ track: 'a', ch: 0 }, { track: 'a', ch: 1 }] } }]), { sampleRate: 48000, pdMessages: imp('a', 1000) })
    expect(nz(W.L)).toEqual([[1064, 0.5]])
  })
})

describe('RUE P1-io ⑤ 작품 검사 · 엔진 그래프', () => {
  it('ins·outs 꼴 검사', () => {
    expect(pdProblems({ patch: '', ins: [{ track: 'a', ch: 0 }], outs: 4 }, 'pd')).toEqual([])
    expect(pdProblems({ patch: '', outs: 1 }, 'pd').length).toBe(1)
    expect(pdProblems({ patch: '', outs: 9 }, 'pd').length).toBe(1)
    expect(pdProblems({ patch: '', ins: [{ track: 'a', ch: 8 }] }, 'pd').length).toBe(1)
    expect(pdProblems({ patch: '', ins: [{ track: '', ch: 0 }] }, 'pd').length).toBe(1)
    expect(pdProblems({ patch: '', ins: Array.from({ length: 9 }, () => ({ track: 'a', ch: 0 })) }, 'pd').length).toBe(1)
    expect(pdProblems({ patch: '', ins: [{ track: 'a', ch: 0, x: 1 }] }, 'pd').length).toBe(1)
    expect(pdProblems({ patch: '', foo: 1 }, 'pd').length).toBe(1)
    expect(pdProblems({ patch: '', fx: true }, 'pd')).toEqual([]); expect(pdProblems({ patch: '', fx: 1 }, 'pd').length).toBe(1)
  })
  it('엔진 그래프: 트랙 id → 순번 · 없는 트랙 −1 · 입력·출력이 없으면 예전 꼴 그대로({ engine, patch })', () => {
    const m = song([{ id: 'x', pd: { patch: IMP } }, { id: 'y', pd: { patch: THRU, ins: [{ track: 'x', ch: 1 }, { track: 'zz', ch: 0 }], outs: 3 } }])
    const g = engineGraph(m)
    expect(g.tracks[0]!.rack).toEqual({ engine: 'pd', patch: IMP })
    expect(g.tracks[1]!.rack).toEqual({ engine: 'pd', patch: THRU, ins: [{ t: 0, c: 1 }, { t: -1, c: 0 }], outs: 3 })
  })
})
