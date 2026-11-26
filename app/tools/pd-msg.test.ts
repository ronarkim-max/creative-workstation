/**
 * RUE-13 P1-msg(Pd 통합 엔진 계획 §10) — 메시지 형식화 회귀 시험. 등급: 실제 엔진(진짜 libpd wasm `src/worklets/pd/pd-lite.wasm`을 Node에서, 오디오 장치 없음).
 * 고치기 전 코드(symbol·list·bang 길 없음 · [s cw_out_…]는 수만)에서 모두 실패하는 것을 먼저 확인했다(PD_ENGINE_RUN 8절).
 *  - 앱 → Pd: symbol·list(수와 글 섞임)·bang·anything을 표본 시각(at = 엔진 프레임)과 함께 → [print] 기록 · [s cw_out_echo]로 되돌아온 사건 시각이 보낸 시각과 같음
 *  - Pd → 앱: [s cw_out_*]의 bang·float·symbol·list·anything이 사건 큐(시각·순번)로 · 수는 예전처럼 이름별 마지막 값(trackOut)에도
 *  - 같은 블록 사건 순서 보존 · 넘치면 버린 수 · 긴 목록은 잘랐다고 표시
 *  - 평상시 오디오 스레드 새 할당 0(Pd getbytes/resizebytes 수 — wasm 링크 --wrap)
 *  - 실시간(처리기 128프레임) = WAV(4096프레임) 같은 PCM·같은 사건
 */
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import { pdEngine, pdKernel } from '../src/worklets/pd-kernel.ts'
import { PD_EV_CAP, PD_MSG_ARGS, PD_MSG_Q, type PdEvent } from '../src/worklets/pd-msg.ts'
import { rackExtras } from '../src/worklets/rack-extras.ts'
import { withPd } from '../src/worklets/pd-kernel.ts'
import { pdOut } from '../src/loop/pd-out.ts'
import { pdHealthText } from '../src/app/pd-health-text.ts'

// oxlint-disable-next-line no-explicit-any
const mod = new (globalThis as any).WebAssembly.Module(readFileSync(resolve('src/worklets/pd/pd-lite.wasm'))) as object
const SR = 48000
const fudi = (lines: string[]) => lines.map((x) => `${x};`).join('\n')
type K = ReturnType<typeof pdKernel>
type P = ReturnType<K['build']>
/** 블록(64)마다 tr.frame0을 주며 n 프레임 그림(처리기와 같은 꼴) → 그 동안 L */
function play(k: K, p: P, frame0: number, frames: number, q = 64) {
  const L = new Float32Array(frames), R = new Float32Array(frames)
  for (let o = 0; o < frames; o += q) k.process(p, L, R, o, Math.min(q, frames - o), { frame0: frame0 + o })
  return L
}
const evs = (k: K, p: P): { ev: PdEvent[]; drop: number } => k.events(p) ?? { ev: [], drop: 0 }

describe('RUE P1-msg 앱 → Pd: symbol·list·bang·anything (표본 시각)', () => {
  it('바로 보냄: [r in] → [print got] 기록이 차례대로 · 수 하나는 예전 send와 같은 뜻', () => {
    const k = pdKernel(SR, () => mod as never)
    const p = k.build({ engine: 'pd', patch: fudi(['obj 10 10 r in', 'obj 10 40 print got', 'connect 0 0 1 0']) }, null)
    expect(k.status(p)).toBe('ok')
    p.eng!.log()
    expect(k.message(p, { send: 'in', atoms: [] })).toBe(true)
    expect(k.message(p, { send: 'in', atoms: ['symbol', 'hello'] })).toBe(true)
    expect(k.message(p, { send: 'in', atoms: [1, 'a', 2.5] })).toBe(true)
    expect(k.message(p, { send: 'in', atoms: ['foo', 3, 'bar'] })).toBe(true)
    expect(k.message(p, { send: 'in', atoms: [7] })).toBe(true)
    expect(k.message(p, { send: 'in', v: 8 })).toBe(true) // 예전 길 그대로
    expect(p.eng!.log().trim().split('\n')).toEqual(['got: bang', 'got: symbol hello', 'got: 1 a 2.5', 'got: foo 3 bar', 'got: 7', 'got: 8'])
  })
  it('잘못된 것은 거절(false): 받는 곳 없음 · 원자 수 상한 · ASCII 밖·빈칸 든 글 · 수가 아님', () => {
    const k = pdKernel(SR, () => mod as never)
    const p = k.build({ engine: 'pd', patch: fudi(['obj 10 10 r in']) }, null)
    expect(k.message(p, { send: 'nobody', atoms: ['x'] })).toBe(false)
    expect(k.message(p, { send: 'in', atoms: Array.from({ length: PD_MSG_ARGS + 1 }, () => 1) })).toBe(false)
    expect(k.message(p, { send: 'in', atoms: ['한글'] })).toBe(false)
    expect(k.message(p, { send: 'in', atoms: ['a b'] })).toBe(false)
    expect(k.message(p, { send: 'in', atoms: [Number.NaN] })).toBe(false)
    expect(k.message(p, { send: 'in', atoms: Array.from({ length: PD_MSG_ARGS }, (_, i) => i) })).toBe(true)
  })
  it('시각 붙여 보냄 → Pd → [s cw_out_echo] 사건의 시각이 보낸 표본과 같음(블록 안 오프셋 · 여러 블록 뒤) · 같은 시각은 보낸 차례', () => {
    const k = pdKernel(SR, () => mod as never)
    const p = k.build({ engine: 'pd', patch: fudi(['obj 10 10 r in', 'obj 10 40 s cw_out_echo', 'connect 0 0 1 0']) }, null)
    const F = 48000 // 엔진 프레임(처리기 currentFrame 꼴)
    play(k, p, F - 640, 640); evs(k, p)
    expect(k.message(p, { send: 'in', atoms: ['symbol', 'b'], at: F + 10 })).toBe(true)
    expect(k.message(p, { send: 'in', atoms: ['symbol', 'a'], at: F + 10 })).toBe(true) // 같은 시각 — 보낸 차례(b 다음 a)
    expect(k.message(p, { send: 'in', atoms: [1, 'x', 2], at: F + 37 })).toBe(true)
    expect(k.message(p, { send: 'in', atoms: [], at: F + 200 })).toBe(true)
    expect(k.message(p, { send: 'in', atoms: ['go', 4], at: F + 5 })).toBe(true) // 늦게 보냈지만 시각이 앞
    play(k, p, F, 512)
    const { ev, drop } = evs(k, p)
    expect(drop).toBe(0)
    expect(ev.map((e) => [e.frame, e.sel, e.atoms])).toEqual([
      [F + 5, 'go', [4]], [F + 10, 'symbol', ['b']], [F + 10, 'symbol', ['a']], [F + 37, 'list', [1, 'x', 2]], [F + 200, 'bang', []],
    ])
    for (let i = 1; i < ev.length; i++) expect(ev[i]!.seq).toBe(ev[i - 1]!.seq + 1)
    expect(ev.every((e) => e.name === 'cw_out_echo')).toBe(true)
  })
  it('지난 시각(늦음)은 그 블록 처음에 보내고 셈 · 큐가 차면 거절하고 버린 수를 셈', () => {
    const k = pdKernel(SR, () => mod as never)
    const p = k.build({ engine: 'pd', patch: fudi(['obj 10 10 r in', 'obj 10 40 s cw_out_echo', 'connect 0 0 1 0']) }, null)
    play(k, p, 0, 640); evs(k, p)
    expect(k.message(p, { send: 'in', atoms: ['symbol', 'late'], at: 100 })).toBe(true) // 이미 지난 프레임
    play(k, p, 640, 64)
    const a = evs(k, p).ev
    expect(a.map((e) => [e.frame, e.atoms])).toEqual([[640, ['late']]])
    expect(k.health(p).msgLate).toBe(1)
    let ok = 0
    for (let i = 0; i < PD_MSG_Q + 20; i++) if (k.message(p, { send: 'in', atoms: [i], at: 100000 + i })) ok++
    expect(ok).toBe(PD_MSG_Q); expect(k.health(p).msgDrop).toBe(20)
  })
})

describe('RUE P1-msg Pd → 앱: 사건 큐(시각·순번)와 연속 값', () => {
  const TYPES = fudi([
    'obj 10 10 r go', 'obj 10 40 t b b b b b', 'msg 10 80 bang', 'msg 60 80 symbol hi', 'msg 110 80 1 two 3', 'msg 160 80 set 9', 'msg 210 80 0.25', 'obj 10 120 s cw_out_a',
    'connect 0 0 1 0', 'connect 1 4 2 0', 'connect 1 3 3 0', 'connect 1 2 4 0', 'connect 1 1 5 0', 'connect 1 0 6 0',
    'connect 2 0 7 0', 'connect 3 0 7 0', 'connect 4 0 7 0', 'connect 5 0 7 0', 'connect 6 0 7 0',
  ])
  it('bang·symbol·list·anything·float이 한 블록 안에서 그 차례 · 같은 시각 · 수는 예전처럼 trackOut 마지막 값', () => {
    const k = pdKernel(SR, () => mod as never)
    const p = k.build({ engine: 'pd', patch: TYPES }, null)
    play(k, p, 1000, 128); evs(k, p)
    expect(k.message(p, { send: 'go', atoms: [], at: 1000 + 128 + 33 })).toBe(true)
    play(k, p, 1128, 128)
    expect(k.outputs(p)).toEqual({ cw_out_a: 0.25 }) // 연속 값(예전 꼴 그대로 — 사건은 따로)
    const ev = evs(k, p).ev
    expect(ev.map((e) => [e.sel, e.atoms])).toEqual([['bang', []], ['symbol', ['hi']], ['list', [1, 'two', 3]], ['set', [9]], ['float', [0.25]]])
    expect(new Set(ev.map((e) => e.frame))).toEqual(new Set([1161]))
  })
  it('같은 블록 사건 N개 순서 보존 · 넘치면 앞 것을 지키고 버린 수를 보고(사건 큐 · health)', () => {
    const k = pdKernel(SR, () => mod as never)
    const N = PD_EV_CAP + 476
    const p = k.build({ engine: 'pd', patch: fudi([`obj 10 10 r go`, `obj 10 40 until`, 'obj 10 70 f', 'obj 50 70 + 1', 'obj 10 100 s cw_out_n', 'connect 0 0 1 0', 'connect 1 0 2 0', 'connect 2 0 3 0', 'connect 3 0 2 1', 'connect 2 0 4 0']) }, null)
    play(k, p, 0, 64); evs(k, p)
    k.message(p, { send: 'go', atoms: [N] })
    play(k, p, 64, 64)
    const { ev, drop } = evs(k, p)
    expect(ev.length).toBe(PD_EV_CAP); expect(drop).toBe(N - PD_EV_CAP)
    expect(ev.map((e) => e.atoms[0])).toEqual(Array.from({ length: PD_EV_CAP }, (_, i) => i))
    for (let i = 1; i < ev.length; i++) expect(ev[i]!.seq).toBe(ev[i - 1]!.seq + 1)
    expect(k.health(p).evDrop).toBe(N - PD_EV_CAP)
    play(k, p, 128, 64)
    expect(evs(k, p)).toEqual({ ev: [], drop: 0 }) // 비운 뒤에는 새 것만
  })
  it(`긴 목록은 사건에 앞 원자만 담고 원래 길이(more)를 남김`, () => {
    const k = pdKernel(SR, () => mod as never)
    const p = k.build({ engine: 'pd', patch: fudi(['obj 10 10 r in', 'obj 10 40 s cw_out_l', 'connect 0 0 1 0']) }, null)
    p.eng!.fudi(`__send in ${Array.from({ length: 40 }, (_, i) => i).join(' ')};`)
    const e = evs(k, p).ev[0]!
    expect(e.sel).toBe('list'); expect(e.atoms.length).toBe(32); expect(e.more).toBe(40)
  })
})

describe('RUE P1-msg 할당 · 실시간 = WAV', () => {
  it('평상시 경로(시각 붙은 symbol·list 보내기 + 사건 받기, 같은 글 반복) 오디오 스레드 Pd 새 할당 0', () => {
    const k = pdKernel(SR, () => mod as never)
    const p = k.build({ engine: 'pd', patch: fudi(['obj 10 10 r in', 'obj 10 40 s cw_out_echo', 'connect 0 0 1 0', 'obj 100 10 osc~ 220', 'obj 100 40 dac~', 'connect 3 0 4 0']) }, null)
    const eng = p.eng!
    expect(eng.allocs()).toBeGreaterThan(0) // 계수기가 실제로 셈(짓기 때 할당)
    let f = 0
    const round = () => { for (let i = 0; i < 20; i++) { k.message(p, { send: 'in', atoms: ['note', i % 4, 'on'], at: f + 64 + (i * 7) % 64 }); k.message(p, { send: 'in', atoms: ['symbol', 'tick'], at: f + 70 }) } play(k, p, f, 256); f += 256; evs(k, p) }
    round(); round() // 데우기(처음 보는 기호 'note'·'on'·'tick'은 Pd 기호표에 한 번)
    const a0 = eng.allocs()
    for (let r = 0; r < 50; r++) round()
    expect(eng.allocs() - a0).toBe(0)
  })
  it('처리기 128프레임과 WAV 4096프레임이 같은 PCM · 같은 사건([vline~]이 보낸 표본에서 시작)', () => {
    const patch = fudi(['obj 10 10 r in', 'obj 10 40 route go', 'obj 10 70 vline~', 'obj 10 100 dac~', 'obj 120 70 s cw_out_g', 'connect 0 0 1 0', 'connect 1 0 2 0', 'connect 2 0 3 0', 'connect 2 0 3 1', 'connect 1 0 4 0'])
    const runQ = (q: number) => {
      const k = pdKernel(SR, () => mod as never), p = k.build({ engine: 'pd', patch }, null)
      for (const [at, v] of [[1000, 0.5], [1001, 0.25], [3333, 0.75], [6000, 0]] as const) k.message(p, { send: 'in', atoms: ['go', v], at })
      const L = play(k, p, 0, 8192, q)
      return { L, ev: evs(k, p).ev.map((e) => [e.frame, e.atoms]) }
    }
    const a = runQ(128), b = runQ(4096)
    expect(Array.from(b.L)).toEqual(Array.from(a.L))
    expect(b.ev).toEqual(a.ev)
    expect(a.ev).toEqual([[1000, [0.5]], [1001, [0.25]], [3333, [0.75]], [6000, [0]]])
    expect(a.L[999]).toBe(0); expect(a.L[1000]).toBe(0.5); expect(a.L[1001]).toBe(0.25); expect(a.L[3332]).toBe(0.25); expect(a.L[3333]).toBe(0.75); expect(a.L[6000]).toBe(0)
  })
  it('엔진 직접: 예전 수 길(pde_at·take)은 그대로 · msg 칸 상한을 알려 줌', () => {
    const e = pdEngine(mod as never, SR)
    expect(e.msgFree()).toBe(PD_MSG_Q)
    e.fudi('obj 10 10 r x; obj 10 40 s cw_out_x; connect 0 0 1 0;'); e.listen('cw_out_x')
    expect(e.at('x', 1, 3, 0, 0, 0)).toBe(1)
    expect(e.take()).toEqual({ cw_out_x: 3 })
  })
})

describe('RUE P1-msg 보고 → 메인 장부', () => {
  it('처리기 보고(rackExtras.into)의 trackOut[트랙]["@ev"] → pdOut.events 차례 · 연속 값은 그대로 · 버린 수는 pdHealth와 화면 줄', () => {
    const pk = pdKernel(SR, () => mod as never), RK = withPd({ build: () => null }, pk)
    const tr = { id: 'trk-ev', rack: pk.build({ engine: 'pd', patch: fudi(['obj 10 10 r in', 'obj 10 40 s cw_out_e', 'connect 0 0 1 0', 'obj 10 70 r n', 'obj 10 100 until', 'obj 10 130 s cw_out_e', 'connect 2 0 3 0', 'connect 3 0 4 0']) }, null) }
    const X = rackExtras(() => [tr], RK as never)
    pk.message(tr.rack, { send: 'in', atoms: ['symbol', 'x'], at: 10 }); pk.message(tr.rack, { send: 'in', atoms: [3], at: 20 })
    play(pk, tr.rack, 0, 64)
    const r: Record<string, unknown> = {}; X.into(r)
    pdOut.receive(r.trackOut)
    const got = pdOut.events('/pd/trk-ev')
    expect(got.map((e) => [e.frame, e.sel, e.atoms])).toEqual([[10, 'symbol', ['x']], [20, 'float', [3]]])
    expect(pdOut.get('/pd/trk-ev', 'cw_out_e')?.value).toBe(3)
    expect(pdOut.events('/pd/trk-ev', got[0]!.seq)).toEqual([got[1]])
    pk.message(tr.rack, { send: 'n', atoms: [PD_EV_CAP + 5] }); play(pk, tr.rack, 64, 64)
    const r2: Record<string, unknown> = {}; X.into(r2); pdOut.receive(r2.trackOut)
    expect(pdOut.eventLoss('/pd/trk-ev').drop).toBe(5)
    const h = (r2.pdHealth as Record<string, Parameters<typeof pdHealthText>[0]>)['trk-ev']!
    expect(h.evDrop).toBe(5); expect(pdHealthText(h, null)).toMatch(/사건 5개/)
  })
})
