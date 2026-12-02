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
import { PD_EV_CAP, PD_FEV_CAP, PD_MSG_ARGS, PD_MSG_Q } from '../src/worklets/pd-msg.ts'
import { decodePdEv, pdEvReader, PD_EV_SYMS, type PdEvPack, type PdEvent } from '../src/worklets/pd-ev.ts'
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
/** 묶음에서 수 사건 몫 바이트(선택자 = &s_float인 사건 × 8칸 × 8 B) — 만든 칸을 직접 읽어 셈 */
const fbytes = (pk: PdEvPack) => { let n = 0; for (let i = 0; i < pk.n;) { const sz = 6 + 2 * pk.b![i + 4]!; if (pk.b![i + 3] === pk.fsel) n += sz * 8; i += sz } return n }
const NAMES = new WeakMap<object, Map<number, string>>()
/** 커널 사건 묶음을 풂(메인과 같은 decodePdEv) — drop = 두 칸 합 · edrop 사건 칸 · fdrop 수 칸 */
function evs(k: K, p: P): { ev: PdEvent[]; drop: number; edrop: number; fdrop: number } {
  const pk = k.events(p); if (!pk) return { ev: [], drop: 0, edrop: 0, fdrop: 0 }
  let nm = NAMES.get(p); if (!nm) { nm = new Map(); NAMES.set(p, nm) }
  const ev = decodePdEv(pk, nm), r = { ev, drop: pk.drop + pk.fdrop, edrop: pk.drop, fdrop: pk.fdrop }
  return r
}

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
    const N = PD_EV_CAP + 476 // 진짜 사건(symbol — 보고 칸 상한은 수 사건에만, 5차 D2)
    const p = k.build({ engine: 'pd', patch: fudi([`obj 10 10 r go`, `obj 10 40 until`, 'obj 10 70 f', 'obj 50 70 + 1', 'obj 10 100 makefilename n%d', 'obj 10 130 s cw_out_n', 'connect 0 0 1 0', 'connect 1 0 2 0', 'connect 2 0 3 0', 'connect 3 0 2 1', 'connect 2 0 4 0', 'connect 4 0 5 0']) }, null)
    play(k, p, 0, 64); evs(k, p)
    k.message(p, { send: 'go', atoms: [N] })
    play(k, p, 64, 64)
    const { ev, drop } = evs(k, p)
    expect(ev.length).toBe(PD_EV_CAP); expect(drop).toBe(N - PD_EV_CAP) // 사건 칸(1024)
    expect(ev.map((e) => e.atoms[0])).toEqual(Array.from({ length: PD_EV_CAP }, (_, i) => `n${i}`))
    for (let i = 1; i < ev.length; i++) expect(ev[i]!.seq).toBe(ev[i - 1]!.seq + 1)
    expect(k.health(p).evDrop).toBe(N - PD_EV_CAP)
    play(k, p, 128, 64)
    expect(evs(k, p)).toEqual({ ev: [], drop: 0, edrop: 0, fdrop: 0 }) // 비운 뒤에는 새 것만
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
  it('커널 호출 크기 동등성: 처리기 128프레임과 4096프레임 호출이 같은 PCM · 같은 사건([vline~]이 보낸 표본에서 시작) — renderMusic WAV 경로 비교는 pd-bitsame', () => {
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
  it('처리기 보고(rackExtras.into)의 trackEv[트랙] → pdOut.events 차례 · 연속 값은 그대로 · 버린 수는 pdHealth와 화면 줄', () => {
    const pk = pdKernel(SR, () => mod as never), RK = withPd({ build: () => null }, pk)
    const tr = { id: 'trk-ev', rack: pk.build({ engine: 'pd', patch: fudi(['obj 10 10 r in', 'obj 10 40 s cw_out_e', 'connect 0 0 1 0', 'obj 10 70 r n', 'obj 10 100 until', 'obj 10 130 s cw_out_e', 'connect 2 0 3 0', 'connect 3 0 4 0']) }, null) }
    const X = rackExtras(() => [tr], RK as never)
    pk.message(tr.rack, { send: 'in', atoms: ['symbol', 'x'], at: 10 }); pk.message(tr.rack, { send: 'in', atoms: [3], at: 20 })
    play(pk, tr.rack, 0, 64)
    const r: Record<string, unknown> = {}; X.into(r)
    pdOut.receive(r.trackOut) // 연속 값(예전 길)
    pdOut.receiveEv(r.trackEv)
    const got = pdOut.events('/pd/trk-ev')
    expect(got.map((e) => [e.frame, e.sel, e.atoms])).toEqual([[10, 'symbol', ['x']], [20, 'float', [3]]])
    expect(pdOut.get('/pd/trk-ev', 'cw_out_e')?.value).toBe(3)
    expect(pdOut.events('/pd/trk-ev', got[0]!)).toEqual([got[1]])
    pk.message(tr.rack, { send: 'n', atoms: [PD_EV_CAP + 5] }); play(pk, tr.rack, 64, 64)
    const r2: Record<string, unknown> = {}; X.into(r2); pdOut.receiveEv(r2.trackEv)
    expect(pdOut.eventLoss('/pd/trk-ev').drop).toBe(5)
    const h = (r2.pdHealth as Record<string, Parameters<typeof pdHealthText>[0]>)['trk-ev']!
    expect(h.evDrop).toBe(5); expect(pdHealthText(h, null)).toMatch(/사건 5개/)
  })
})

describe('RUE P1-msg Codex 1차 검토 고침', () => {
  const ECHO = fudi(['obj 10 10 r in', 'obj 10 40 s cw_out_echo', 'connect 0 0 1 0'])
  it('1 사건 시각 기준: 첫 process가 frame0=48000 · 프레임이 건너뜀 · 지난 시각·바로 보냄도 그 블록 프레임', () => {
    const k = pdKernel(SR, () => mod as never), p = k.build({ engine: 'pd', patch: ECHO }, null)
    k.message(p, { send: 'in', atoms: [], at: 48000 }); k.message(p, { send: 'in', atoms: ['symbol', 'a'], at: 48000 + 17 })
    play(k, p, 48000, 64)
    expect(evs(k, p).ev.map((e) => [e.frame, e.sel])).toEqual([[48000, 'bang'], [48017, 'symbol']])
    play(k, p, 48064, 640); evs(k, p)
    k.message(p, { send: 'in', atoms: [1], at: 100 }) // 이미 지남
    k.message(p, { send: 'in', atoms: [2], at: 200000 + 33 })
    play(k, p, 200000, 64) // 프레임이 건너뜀(48704 → 200000)
    expect(evs(k, p).ev.map((e) => [e.frame, e.atoms[0]])).toEqual([[200000, 1], [200033, 2]])
    expect(k.health(p).msgLate).toBe(1)
    k.message(p, { send: 'in', atoms: [3] }) // 블록 사이 바로: 지금 Pd 시간 = 그린 블록 끝
    expect(evs(k, p).ev.map((e) => [e.frame, e.atoms[0]])).toEqual([[200064, 3]])
  })
  it('2 엔진 세대: 같은 트랙에 엔진을 새로 만들어도(seq가 1부터) 메인 커서 (gen, seq) 뒤의 새 사건이 숨지 않음', () => {
    const path = '/pd/trk-gen', send = (k: K, p: P, n: number, f0: number) => { for (let i = 0; i < n; i++) k.message(p, { send: 'in', atoms: [i], at: f0 + i }) }
    const report = (k: K, p: P) => { const X = rackExtras(() => [{ id: 'trk-gen', rack: p }], withPd({ build: () => null }, k) as never), r: Record<string, unknown> = {}; X.into(r); pdOut.receiveEv(r.trackEv) }
    const k1 = pdKernel(SR, () => mod as never), p1 = k1.build({ engine: 'pd', patch: ECHO }, null)
    send(k1, p1, 5, 0); play(k1, p1, 0, 64); report(k1, p1)
    const seen = pdOut.events(path), cur = seen.at(-1)!
    expect(seen.length).toBe(5)
    const k2 = pdKernel(SR, () => mod as never), p2 = k2.build({ engine: 'pd', patch: ECHO }, null) // 새 엔진(처리기 다시 켬과 같음)
    send(k2, p2, 3, 0); play(k2, p2, 0, 64); report(k2, p2)
    const after = pdOut.events(path, cur)
    expect(after.map((e) => e.atoms[0])).toEqual([0, 1, 2])
    expect(after[0]!.gen).toBe(cur.gen + 1); expect(after[0]!.seq).toBeLessThanOrEqual(cur.seq)
  })
  it('3 전달 실패를 이유별로: 받는 곳 없음(msgNoRecv) · 잘못(msgBad) · 예약 칸이 모자라 앞당김(msgEarly — 늦음과 따로)', () => {
    const k = pdKernel(SR, () => mod as never), p = k.build({ engine: 'pd', patch: ECHO }, null)
    k.message(p, { send: 'nobody', atoms: ['x'], at: 10 }) // 큐는 받음 · 보낼 때 받는 곳 없음
    play(k, p, 0, 64)
    expect(k.health(p).msgNoRecv).toBe(1)
    expect(k.message(p, { send: 'in', atoms: [Number.POSITIVE_INFINITY] })).toBe(false); expect(k.health(p).msgBad).toBe(1)
    for (let i = 0; i < PD_MSG_Q; i++) expect(p.eng!.msg('in', [], 1e6)).toBe(1) // C 예약 칸을 먼저 다 씀
    expect(p.eng!.msgFree()).toBe(0)
    k.message(p, { send: 'in', atoms: ['symbol', 'soon'], at: 64 + 20 })
    play(k, p, 64, 64); evs(k, p)
    expect(k.health(p).msgEarly).toBe(1); expect(k.health(p).msgLate).toBe(0)
    expect(pdHealthText(k.health(p), null)).toMatch(/앞당겨.*1개/)
  })
  it('4 수 사건이 1024개를 넘어도 bang·symbol 사건은 남음(칸을 나눔) · 수는 수 칸에서 버린 수', () => {
    const k = pdKernel(SR, () => mod as never)
    const p = k.build({ engine: 'pd', patch: fudi(['obj 10 10 r n', 'obj 10 40 until', 'obj 10 70 f', 'obj 50 70 + 1', 'obj 10 100 s cw_out_f', 'obj 200 10 r b', 'obj 200 40 s cw_out_b',
      'connect 0 0 1 0', 'connect 1 0 2 0', 'connect 2 0 3 0', 'connect 3 0 2 1', 'connect 2 0 4 0', 'connect 5 0 6 0']) }, null)
    k.message(p, { send: 'n', atoms: [PD_FEV_CAP + 6] }); k.message(p, { send: 'b', atoms: [] }); k.message(p, { send: 'b', atoms: ['symbol', 'z'] })
    const E = evs(k, p)
    expect(E.ev.filter((e) => e.name === 'cw_out_b').map((e) => e.sel)).toEqual(['bang', 'symbol'])
    const nf = E.ev.filter((e) => e.name === 'cw_out_f').length
    expect(nf).toBe(Math.floor(2300 / 64)) // 보고 상한 안 수 사건(한 이름이니 앞에서부터)
    expect(E.ev.filter((e) => e.name === 'cw_out_f').map((e) => e.atoms[0])).toEqual(Array.from({ length: nf }, (_, i) => i)) // 차례 유지
    expect(k.health(p).evCut).toBe(PD_FEV_CAP - nf) // C 칸(PD_FEV_CAP)에 든 1024개 중 보고 상한 몫
    expect(E.edrop).toBe(0); expect(E.fdrop).toBe(6) // C 수 칸(PD_FEV_CAP) 넘침은 정확히 6(6차 — 보고 상한 몫과 따로)
    expect(k.outputs(p)).toEqual({ cw_out_f: PD_FEV_CAP + 5 }) // 넘는 수는 이름별 마지막 값으로 남음
    expect(PD_EV_CAP).toBe(1024)
  })
  it('7 정수 시각 오차: 1분 동안 정수 표본 시각 사건의 맞추기 전 어긋남이 1e-7 미만(그래서 1e-6 맞춤) · 일부러 낸 분수 시각은 그대로', () => {
    const k = pdKernel(SR, () => mod as never), p = k.build({ engine: 'pd', patch: ECHO }, null)
    const L = new Float32Array(64), R = new Float32Array(64)
    let worst = 0
    for (let f = 0; f < SR * 60; f += 64) {
      const at = f + ((f / 64) * 7) % 64
      k.message(p, { send: 'in', atoms: [], at }); k.process(p, L, R, 0, 64, { frame0: f })
      const raw = p.eng!.M.raw(0, 0); worst = Math.max(worst, Math.abs(raw - Math.round(raw)))
      const e = evs(k, p).ev; expect(e.length).toBe(1); if (e[0]!.frame !== at) throw new Error(`frame ${e[0]!.frame} != ${at}`)
    }
    console.log('PD_TIME_WORST', worst)
    expect(worst).toBeLessThan(1e-7)
    // 분수 시각: Pd 시계 자체 정밀도(1분 뒤 약 4e-7 표본 — 단위 294/표본 · double)만큼 어긋나지만 1e-6 맞춤에 걸리지 않음(그보다 고운 분수 시각은 Pd도 구분 못 함)
    for (const frac of [0.25, 0.001, 1e-5]) { k.message(p, { send: 'in', atoms: [], at: SR * 60 + 10 + frac }); play(k, p, SR * 60, 64); const fr = evs(k, p).ev[0]!.frame; expect(Math.abs(fr - (SR * 60 + 10 + frac))).toBeLessThan(1e-6); expect(fr).not.toBe(SR * 60 + 10) }
  })
  it('5 처음 보는 글은 Pd 기호표에 한 번(상한 = 보낸 서로 다른 글 수) · 같은 글을 다시 보내면 0', () => {
    const k = pdKernel(SR, () => mod as never), p = k.build({ engine: 'pd', patch: ECHO }, null), eng = p.eng!
    let f = 0
    const round = (w: string) => { k.message(p, { send: 'in', atoms: ['symbol', w], at: f + 5 }); play(k, p, f, 64); f += 64; evs(k, p) }
    for (let i = 0; i < 3; i++) round(`w${i}`)
    const a0 = eng.allocs(); for (let i = 3; i < 13; i++) round(`w${i}`); const a1 = eng.allocs()
    expect(a1 - a0).toBeGreaterThan(0); expect(a1 - a0).toBeLessThanOrEqual(10 * 2) // 새 기호 하나 = 기호 + 글(getbytes 둘)
    for (let i = 3; i < 13; i++) round(`w${i}`)
    expect(eng.allocs()).toBe(a1)
  })
})

describe('RUE P1-msg Codex 2차 검토 고침', () => {
  const ECHO = fudi(['obj 10 10 r in', 'obj 10 40 s cw_out_echo', 'connect 0 0 1 0'])
  it('2 처리기를 다시 띄워 엔진 세대 번호가 같고 순번이 더 커도(seq 10 > 5) 메인이 새 세대로 봄 — 처리기 시작 id(boot)', () => {
    const rd = pdEvReader(512), mk = (boot: number, gen: number, seqs: number[]): PdEvPack => {
      const ev: number[] = [], nm: number[] = []
      for (const q of seqs) ev.push(q, q * 10, 7, 8, 0, 0) // 이름 기호 7 · 선택자 기호 8 · 원자 0
      for (const [id, t] of [[7, 'cw_out_a'], [8, 'bang']] as const) nm.push(id, t.length, ...t.split('').map((c) => c.charCodeAt(0)))
      return { boot, gen, b: new Float64Array([...ev, ...nm]), n: ev.length, no: ev.length, nn: nm.length, drop: 0, fdrop: 0, symOver: 0 }
    }
    rd.read(mk(1, 1, [1, 2, 3, 4, 5]))
    const cur = rd.since(null).at(-1)!
    rd.read(mk(2, 1, [10, 11])) // 새 처리기: 엔진 세대 1 그대로 · 순번은 더 큼
    const after = rd.since(cur)
    expect(after.map((e) => e.seq)).toEqual([10, 11]); expect(after[0]!.gen).toBe(cur.gen + 1); expect(after[0]!.name).toBe('cw_out_a')
  })
  it('1·3 처음 본 기호는 이름 자리로(글은 메인이 만듦) · 상한 4096을 넘으면 이름 없이 오지만 사건은 빠지지 않음(? · unnamed · symOver · 화면 줄)', () => {
    const k = pdKernel(SR, () => mod as never)
    const p = k.build({ engine: 'pd', patch: fudi(['obj 10 10 r go', 'obj 10 40 until', 'obj 10 70 f', 'obj 50 70 + 1', 'obj 10 100 makefilename s%d', 'obj 10 130 s cw_out_x', 'obj 200 10 r late', 'obj 200 40 s cw_out_late',
      'connect 0 0 1 0', 'connect 1 0 2 0', 'connect 2 0 3 0', 'connect 3 0 2 1', 'connect 2 0 4 0', 'connect 4 0 5 0', 'connect 6 0 7 0']) }, null)
    const X = rackExtras(() => [{ id: 'trk-sym', rack: p }], withPd({ build: () => null }, k) as never)
    let cur: PdEvent | null = null; const xs: PdEvent[] = []
    const report = () => { const r: Record<string, unknown> = {}; X.into(r); pdOut.receiveEv(r.trackEv); const got = pdOut.events('/pd/trk-sym', cur, 'cw_out_x'); xs.push(...got); cur = got.at(-1) ?? cur } // 보고마다 커서로 읽는 소비자
    for (let i = 0; i < 5; i++) { k.message(p, { send: 'go', atoms: [1000] }); report() } // 서로 다른 기호 5000개(s0…s4999)
    expect(xs.length).toBe(5000)
    expect(xs[0]!.atoms).toEqual(['s0']); expect(xs[100]!.atoms).toEqual(['s100'])
    const unknown = xs.filter((e) => e.atoms[0] === '?').length
    expect(unknown).toBeGreaterThan(0) // 상한 뒤 기호는 '?' — 사건 수는 그대로 5000
    k.message(p, { send: 'late', atoms: [] }); report() // 상한 뒤 처음 듣는 이름 cw_out_late
    const lost = pdOut.eventLoss('/pd/trk-sym')
    expect(pdOut.events('/pd/trk-sym').filter((e) => e.name === '?').length).toBe(1) // 이름 모름 — 조용히 빠지지 않고 '?'로 남음
    expect(lost.unnamed).toBe(1); expect(lost.symOver).toBeGreaterThanOrEqual(unknown)
    const h = k.health(p); expect(h.evSymOver).toBeGreaterThan(0); expect(pdHealthText(h, null)).toMatch(/이름표가 넘쳐/)
    expect(PD_EV_SYMS).toBe(4096)
  })
  it('4 메인 장부도 사건과 수를 따로: bang 하나 뒤 수가 많이 와도(메인 수 목록 512를 넘게) bang이 남음 · 수만 밀려남(fevicted)', () => {
    const k = pdKernel(SR, () => mod as never)
    const p = k.build({ engine: 'pd', patch: fudi(['obj 10 10 r go', 'obj 10 40 until', 'obj 10 70 f', 'obj 50 70 + 1', 'obj 10 100 s cw_out_f', 'obj 200 10 r b', 'obj 200 40 s cw_out_b',
      'connect 0 0 1 0', 'connect 1 0 2 0', 'connect 2 0 3 0', 'connect 3 0 2 1', 'connect 2 0 4 0', 'connect 5 0 6 0']) }, null)
    const X = rackExtras(() => [{ id: 'trk-split', rack: p }], withPd({ build: () => null }, k) as never)
    const rep = () => { const r: Record<string, unknown> = {}; X.into(r); pdOut.receiveEv(r.trackEv) }
    k.message(p, { send: 'b', atoms: [] }); rep()
    let floats = 0
    for (let i = 0; i < 20; i++) { k.message(p, { send: 'go', atoms: [100] }); rep(); floats += Math.min(100, Math.floor(2300 / 64)) } // 보고마다 수 35개(상한)
    const all = pdOut.events('/pd/trk-split')
    expect(all.filter((e) => e.name === 'cw_out_b').map((e) => e.sel)).toEqual(['bang']) // 수 폭주가 사건 목록을 밀지 않음
    expect(all.filter((e) => e.name === 'cw_out_f').length).toBe(512)
    expect(pdOut.eventLoss('/pd/trk-split').fevicted).toBe(floats - 512) // 메인 수 목록에서 밀린 수
  })
  it('5 사건을 읽지 않는 동안에도 C가 버린 수를 health가 바로 보임(evDrop · 화면 줄)', () => {
    const k = pdKernel(SR, () => mod as never)
    const p = k.build({ engine: 'pd', patch: fudi(['obj 10 10 r go', 'obj 10 40 until', 'obj 10 70 s cw_out_b', 'connect 0 0 1 0', 'connect 1 0 2 0']) }, null)
    k.message(p, { send: 'go', atoms: [1100] }) // 읽지 않음 → C 칸 1024 · 76 버림
    const h = k.health(p)
    expect(h.evDrop).toBe(1100 - 1024)
    expect(pdHealthText(h, null)).toMatch(/버린 사건 76개/)
  })
  it('6 예약 칸이 모자란 미래 메시지가 받는 곳이 없으면 앞당김으로 세지 않음(못 보냄만)', () => {
    const k = pdKernel(SR, () => mod as never), p = k.build({ engine: 'pd', patch: ECHO }, null)
    for (let i = 0; i < PD_MSG_Q; i++) p.eng!.msg('in', [], 1e6)
    k.message(p, { send: 'nobody', atoms: ['x'], at: 30 })
    play(k, p, 0, 64)
    expect(k.health(p).msgEarly).toBe(0); expect(k.health(p).msgNoRecv).toBe(1)
  })
  it('1 C 새 기호 상한: 앱이 보낸 처음 보는 글로 Pd 기호표에 만드는 수는 엔진마다 4096까지(넘으면 거절·셈) · 이미 있는 글은 늘 됨', () => {
    const k = pdKernel(SR, () => mod as never), p = k.build({ engine: 'pd', patch: ECHO }, null)
    const before = p.eng!.M.newSyms()
    let ok = 0
    for (let i = 0; i < 4200; i++) if (k.message(p, { send: 'in', atoms: ['symbol', `zz${i}`] })) ok++
    expect(ok).toBe(4096 - before); expect(p.eng!.M.newSyms()).toBe(4096)
    expect(k.health(p).msgSymCap).toBe(4200 - ok)
    expect(k.message(p, { send: 'in', atoms: ['symbol', 'zz5'] })).toBe(true) // 이미 있는 기호
    expect(k.message(p, { send: 'in', atoms: ['symbol', 'cw_out_echo'] })).toBe(true) // Pd가 이미 가진 기호
    expect(pdHealthText(k.health(p), null)).toMatch(/상한에 걸려/)
    evs(k, p)
  })
})

describe('RUE P1-msg Codex 3차 검토 고침', () => {
  const ECHO = fudi(['obj 10 10 r in', 'obj 10 40 s cw_out_echo', 'connect 0 0 1 0'])
  it('2 평상시 0 · 첫 등장 상한 따로: 처음 보는 글은 메시지를 **받을 때** 기호표에 한 번(기호당 getbytes ≤ 2) · 그리기(process) 안 보내기는 0', () => {
    const k = pdKernel(SR, () => mod as never), p = k.build({ engine: 'pd', patch: ECHO }, null), eng = p.eng!
    play(k, p, 0, 640); evs(k, p)
    let f = 640
    for (let r = 0; r < 5; r++) {
      const a0 = eng.allocs()
      k.message(p, { send: 'in', atoms: ['fresh_sel_' + r, 'fresh_arg_' + r], at: f + 10 }) // 처음 보는 기호 둘(받을 때 등록)
      const a1 = eng.allocs()
      expect(a1 - a0).toBeGreaterThanOrEqual(2); expect(a1 - a0).toBeLessThanOrEqual(4) // 첫 등장: 기호 둘 × getbytes 둘
      play(k, p, f, 64); f += 64 // 그리기 안에서 예약 시계가 보냄 — 기호는 이미 있음
      expect(eng.allocs()).toBe(a1) // 평상시(그리기) 0
      expect(evs(k, p).ev.map((e) => e.sel)).toEqual(['fresh_sel_' + r])
    }
  })
  it('3 1000자를 넘는 기호는 앞 1000자 + 잘렸다고 셈(조용히 자르지 않음 · 화면 줄)', () => {
    const k = pdKernel(SR, () => mod as never)
    const p = k.build({ engine: 'pd', patch: fudi(['obj 10 10 r in', 'obj 10 40 list tosymbol', 'obj 10 70 s cw_out_long', 'connect 0 0 1 0', 'connect 1 0 2 0']) }, null)
    const X = rackExtras(() => [{ id: 'trk-long', rack: p }], withPd({ build: () => null }, k) as never), r: Record<string, unknown> = {}
    p.eng!.fudi(`__send in ${Array.from({ length: 1500 }, (_, i) => 97 + (i % 26)).join(' ')};`)
    X.into(r); pdOut.receiveEv(r.trackEv)
    const e = pdOut.events('/pd/trk-long')
    expect(e.length).toBe(1); expect(e[0]!.sel).toBe('symbol'); expect((e[0]!.atoms[0] as string).length).toBe(1000)
    expect(pdOut.eventLoss('/pd/trk-long').symCut).toBe(1)
    const h = k.health(p); expect(h.evSymCut).toBe(1); expect(pdHealthText(h, null)).toMatch(/잘린/)
  })
  it('4(검토 덧) 선택자 이름을 몰라도 수 사건은 수 목록으로(커널이 &s_float 주소를 묶음에 실음)', () => {
    const rd = pdEvReader(512)
    const ev = [1, 5, 7, 99, 1, 1, 0, 0.5, 2, 6, 7, 98, 0, 0] // 둘째: 선택자 98(bang — 이름 모름)
    const nm = [7, 1, 120] // 이름 기호 7 = 'x'만(선택자 이름 없음)
    rd.read({ boot: 1, gen: 1, b: new Float64Array([...ev, ...nm]), n: ev.length, no: ev.length, nn: nm.length, drop: 0, fdrop: 0, symOver: 0, fsel: 99 } as PdEvPack)
    expect(rd.st.fl.map((e) => e.sel)).toEqual(['float']); expect(rd.st.ev.map((e) => e.sel)).toEqual(['?'])
  })
  it('7 처리기 시작 id(boot)는 커널(처리기)마다 — 다른 처리기를 만든 뒤 앞 처리기에서 새 엔진을 지어도 그 처리기 id 그대로', () => {
    const k1 = pdKernel(SR, () => mod as never, 11), p1 = k1.build({ engine: 'pd', patch: ECHO }, null)
    const k2 = pdKernel(SR, () => mod as never, 22), p2 = k2.build({ engine: 'pd', patch: ECHO }, null)
    const p1b = k1.build({ engine: 'pd', patch: ECHO }, null) // 처리기 1의 새 엔진
    for (const [k, p] of [[k1, p1], [k2, p2], [k1, p1b]] as const) k.message(p, { send: 'in', atoms: [] })
    expect([k1.events(p1)!.boot, k2.events(p2)!.boot, k1.events(p1b)!.boot]).toEqual([11, 22, 11])
  })
  it('9(검토 덧) 이름 찾기(pde_symfind)가 Pd 표와 같음: 있는 이름 · 없는 이름(만들지 않음) · 같은 해시 칸에 든 두 이름', () => {
    const djb2 = (s: string) => { let h = 5381; for (const c of s) h = (Math.imul(h, 33) + c.charCodeAt(0)) >>> 0; return h & 16383 }
    const by = new Map<number, string>(); let a = '', b = ''
    for (let i = 0; !a; i++) { const n = `rc${i}`, h = djb2(n); const o = by.get(h); if (o) { a = o; b = n } else by.set(h, n) }
    const k = pdKernel(SR, () => mod as never), p = k.build({ engine: 'pd', patch: fudi([`obj 10 10 r ${a}`, 'obj 10 40 s cw_out_a', `obj 100 10 r ${b}`, 'obj 100 40 s cw_out_b', 'connect 0 0 1 0', 'connect 2 0 3 0']) }, null)
    expect(k.message(p, { send: a, atoms: ['symbol', 'x'] })).toBe(true); expect(k.message(p, { send: b, atoms: ['symbol', 'y'] })).toBe(true)
    const n0 = p.eng!.M.newSyms()
    expect(k.message(p, { send: 'no_such_receiver_zz', atoms: [] })).toBe(false); expect(p.eng!.M.newSyms()).toBe(n0)
    expect(evs(k, p).ev.map((e) => [e.name, e.atoms[0]])).toEqual([['cw_out_a', 'x'], ['cw_out_b', 'y']])
  })
  it('6(검토 덧) 읽은 뒤에도 버린 수가 두 번 세지지 않음 · 보고 칸은 보고마다 새 칸(쓴 만큼 — 돌려받지 않음)', () => {
    const k = pdKernel(SR, () => mod as never)
    const p = k.build({ engine: 'pd', patch: fudi(['obj 10 10 r go', 'obj 10 40 until', 'obj 10 70 s cw_out_b', 'connect 0 0 1 0', 'connect 1 0 2 0']) }, null)
    k.message(p, { send: 'go', atoms: [5] }); const a = k.events(p)!.b; k.message(p, { send: 'go', atoms: [5] }); const b = k.events(p)!.b
    expect(a).not.toBe(b); expect(b!.length).toBe(5 * 6); expect(a!.length).toBeLessThan(100) // 쓴 만큼(사건 5개 × 6칸 · 첫 칸만 처음 본 이름 둘)
    k.message(p, { send: 'go', atoms: [1100] })
    expect(k.health(p).evDrop).toBe(76)
    evs(k, p)
    expect(k.health(p).evDrop).toBe(76)
    expect(k.message(p, { evBack: a })).toBe(false) // 예전 돌려받기는 받지 않음
  })
})

describe('RUE P1-msg Codex 4차 검토 고침', () => {
  const ECHO = fudi(['obj 10 10 r in', 'obj 10 40 s cw_out_echo', 'connect 0 0 1 0'])
  it('3 기호 미리 등록은 큐 여유·받는 곳을 본 뒤에만: 큐가 차서 거절되는 메시지·받는 곳 없는 미래 메시지는 기호 예산을 쓰지 않음 · 상한 넘을 메시지는 하나도 등록 안 함', () => {
    const k = pdKernel(SR, () => mod as never), p = k.build({ engine: 'pd', patch: ECHO }, null)
    for (let i = 0; i < PD_MSG_Q; i++) expect(k.message(p, { send: 'in', atoms: [i], at: 1e6 + i })).toBe(true) // 큐를 채움
    const n0 = p.eng!.M.newSyms()
    for (let i = 0; i < 50; i++) expect(k.message(p, { send: 'in', atoms: ['symbol', `full_${i}`], at: 1e6 })).toBe(false)
    expect(p.eng!.M.newSyms()).toBe(n0); expect(k.health(p).msgDrop).toBe(50)
    const k2 = pdKernel(SR, () => mod as never), p2 = k2.build({ engine: 'pd', patch: ECHO }, null), m0 = p2.eng!.M.newSyms()
    expect(k2.message(p2, { send: 'nobody_here', atoms: ['symbol', 'never_made'], at: 100 })).toBe(false) // 받는 곳 없음 — 바로 보낼 때와 같은 분류
    expect(p2.eng!.M.newSyms()).toBe(m0); expect(k2.health(p2).msgNoRecv).toBe(1)
    // 상한 바로 앞: 새 기호 둘이 필요한데 하나만 남음 → 메시지 거절 · 하나도 등록 안 함
    for (let i = 0; p2.eng!.M.newSyms() < 4095; i++) k2.message(p2, { send: 'in', atoms: ['symbol', `fill_${i}`] })
    expect(k2.message(p2, { send: 'in', atoms: ['two_a', 'two_b'], at: 200 })).toBe(false)
    expect(p2.eng!.M.newSyms()).toBe(4095); expect(k2.health(p2).msgSymCap).toBe(1)
  })
  it('4 사건만 있는 보고의 겉(evOut)은 트랙이 사라지면 그 자리를 지움(키가 쌓이지 않음)', () => {
    const k = pdKernel(SR, () => mod as never)
    let cur: { id: string; rack: P }[] = []
    const X = rackExtras(() => cur, withPd({ build: () => null }, k) as never)
    let maxKeys = 0
    for (let i = 0; i < 100; i++) {
      const p = k.build({ engine: 'pd', patch: ECHO }, null); cur = [{ id: `t${i}`, rack: p }]
      k.message(p, { send: 'in', atoms: [] })
      const r: Record<string, unknown> = {}; X.into(r)
      if (r.trackEv) maxKeys = Math.max(maxKeys, Object.keys(r.trackEv as object).length)
    }
    expect(maxKeys).toBeLessThanOrEqual(1 + 8) // 트랙 수 + 8을 넘으면 빈 자리를 지움
  })
})

describe('RUE P1-msg Claude 5차 검토 고침', () => {
  it('D1 통째 다시 짓는 동안 보낸 미래 메시지는 거절하지 않고 다 지은 뒤 배달됨(/tmp/rv-scripts/rebuild.mts)', () => {
    const A = fudi(['obj 10 10 r in', 'obj 10 40 s cw_out_echo', 'connect 0 0 1 0'])
    const k = pdKernel(SR, () => mod as never)
    let p = k.build({ engine: 'pd', patch: A }, null)
    let f = 0
    const blk = (n: number) => { play(k, p, f, n * 64); f += n * 64 }
    blk(10); evs(k, p)
    p = k.build({ engine: 'pd', patch: 'clear;\n' + A }, p) // 통째 다시 짓기(줄임 → 지움 → 지음)
    let sent = 0, refused = 0
    for (let i = 0; i < 400; i++) { blk(1); if (p.clearing || p.building !== null) { if (k.message(p, { send: 'in', atoms: [i], at: f + 2000 })) sent++; else refused++ } }
    blk(200)
    expect(sent).toBeGreaterThan(0); expect(refused).toBe(0)
    expect(evs(k, p).ev.filter((e) => e.name === 'cw_out_echo').length).toBe(sent)
    expect(k.health(p).msgNoRecv).toBe(0)
  })
  it('D2 숫자 사건 보고 몫은 보고당 2.3 KB 이하(사용자 승인값) — 줄기 16개 · 넘는 수는 이름별 마지막 값(trackOut)으로 남고 fcut으로 셈 · 진짜 사건은 줄이지 않음', () => {
    const L: string[] = [], C: string[] = []
    for (let i = 0; i < 16; i++) { const b = L.length; L.push(`obj ${i * 40} 10 osc~ ${i + 1}`, `obj ${i * 40} 40 snapshot~`, `obj ${i * 40} 70 s cw_out_s${i}`, `obj ${i * 40} 100 env~`, `obj ${i * 40} 130 t b`); C.push(`connect ${b} 0 ${b + 1} 0`, `connect ${b} 0 ${b + 3} 0`, `connect ${b + 3} 0 ${b + 4} 0`, `connect ${b + 4} 0 ${b + 1} 0`, `connect ${b + 1} 0 ${b + 2} 0`) }
    L.push('obj 700 10 r go', 'obj 700 40 until', 'obj 700 70 s cw_out_bang'); C.push(`connect ${L.length - 3} 0 ${L.length - 2} 0`, `connect ${L.length - 2} 0 ${L.length - 1} 0`)
    const k = pdKernel(SR, () => mod as never), p = k.build({ engine: 'pd', patch: fudi([...L, ...C]) }, null)
    let fdrop = 0, reports = 0
    for (let r = 0; r < 20; r++) {
      play(k, p, r * 4096, 4096)
      const pk = k.events(p)!
      expect(fbytes(pk)).toBeLessThanOrEqual(2300) // 보고당 수 사건 몫 바이트(만든 칸에서 직접 셈)
      expect(pk.b!.byteLength).toBeLessThanOrEqual(2300 + pk.nn * 8 + (pk.nc ?? 0) * 8) // 그 밖은 처음 본 이름·줄인 수 자리뿐
      fdrop += pk.fcut ?? 0; reports++
      expect(Object.keys(k.outputs(p)!).length).toBe(16) // 연속 값(이름별 마지막 수)은 다 있음
    }
    expect(fdrop).toBeGreaterThan(0)
    k.message(p, { send: 'go', atoms: [300] }); play(k, p, 20 * 4096, 4096)
    const E = evs(k, p)
    expect(E.ev.filter((e) => e.name === 'cw_out_bang').length).toBe(300) // 진짜 사건은 줄이지 않음(이 보고는 2.3 KB를 넘어도 됨)
    expect(reports).toBe(20)
  })
})

describe('RUE P1-msg Claude 6차 검토 고침(사용자 11-27 "이름별 공평 분배"·"사건 수만큼 허용")', () => {
  const STREAMS = (n: number) => { const L: string[] = [], C: string[] = []; for (let i = 0; i < n; i++) { const b = L.length; L.push(`obj ${i * 40} 10 osc~ ${i + 1}`, `obj ${i * 40} 40 snapshot~`, `obj ${i * 40} 70 s cw_out_s${i}`, `obj ${i * 40} 100 env~`, `obj ${i * 40} 130 t b`); C.push(`connect ${b} 0 ${b + 1} 0`, `connect ${b} 0 ${b + 3} 0`, `connect ${b + 3} 0 ${b + 4} 0`, `connect ${b + 4} 0 ${b + 1} 0`, `connect ${b + 1} 0 ${b + 2} 0`) } return { L, C } }
  it('floatloss(/tmp/rv-scripts/floatloss.mts): 줄기 16개 + 음 번호 cw_out_note 20개 → 20/20 사건으로 · 보고당 수 몫 ≤ 2.3 KB · 줄인 수는 이름별(줄기만)', () => {
    const { L, C } = STREAMS(16)
    L.push('obj 700 10 r hit', 'obj 700 40 s cw_out_note'); C.push(`connect ${L.length - 2} 0 ${L.length - 1} 0`)
    const k = pdKernel(SR, () => mod as never), p = k.build({ engine: 'pd', patch: fudi([...L, ...C]) }, null)
    const X = rackExtras(() => [{ id: 'trk-fl', rack: p }], withPd({ build: () => null }, k) as never)
    let f = 0, got = 0, cur: PdEvent | null = null; const notes: number[] = []
    for (let r = 0; r < 20; r++) {
      play(k, p, f, 2048); f += 2048; k.message(p, { send: 'hit', atoms: [60 + r] }); play(k, p, f, 2048); f += 2048
      const rr: Record<string, unknown> = {}; X.into(rr)
      const pk = (rr.trackEv as Record<string, PdEvPack>)['trk-fl']!
      expect(fbytes(pk)).toBeLessThanOrEqual(2300)
      pdOut.receiveEv(rr.trackEv)
      const ne = pdOut.events('/pd/trk-fl', cur); cur = ne.at(-1) ?? cur // 보고마다 커서로 읽는 소비자
      for (const e of ne) if (e.name === 'cw_out_note') { got++; notes.push(e.atoms[0] as number) }
    }
    expect(got).toBe(20)
    expect(notes).toEqual(Array.from({ length: 20 }, (_, i) => 60 + i))
    const cut = pdOut.eventLoss('/pd/trk-fl').cut
    expect(cut.has('cw_out_note')).toBe(false); expect(cut.get('cw_out_s0')).toBeGreaterThan(0) // 줄어든 것은 줄기뿐
    expect(k.health(p).evDrop).toBe(0) // 큐는 넘치지 않음
  })
  it('2 경고 문구: 줄기 4개(큐 안 넘침) → "보고 크기 상한으로 줄인 …"만 · 큐 넘침 줄은 없음 · 이름별 수를 적음', () => {
    const { L, C } = STREAMS(4)
    const k = pdKernel(SR, () => mod as never), p = k.build({ engine: 'pd', patch: fudi([...L, ...C]) }, null)
    const X = rackExtras(() => [{ id: 'trk-4', rack: p }], withPd({ build: () => null }, k) as never)
    for (let r = 0; r < 10; r++) { play(k, p, r * 4096, 4096); const rr: Record<string, unknown> = {}; X.into(rr); pdOut.receiveEv(rr.trackEv) }
    const h = k.health(p), t = pdHealthText(h, null, pdOut.eventLoss('/pd/trk-4').cut)
    if (h.evCut) { expect(t).toMatch(/보고 크기 상한.*줄인 수 사건/); expect(t).toMatch(/cw_out_s0 \d+/) }
    expect(t).not.toMatch(/큐.*넘쳐/); expect(h.evDrop).toBe(0)
  })
})

describe('RUE P1-msg Claude 7차 D4: 이름이 상한(35)보다 많을 때 — 드문 이름 먼저 · 같은 몫은 커서로 돌아가며', () => {
  const run = (n: number) => { // /tmp/rv-scripts/floatloss-n.mts·starve.mts를 옮김
    const L: string[] = [], C: string[] = []
    for (let i = 0; i < n; i++) { const b = L.length; L.push(`obj ${i * 40} 10 osc~ ${i + 1}`, `obj ${i * 40} 40 snapshot~`, `obj ${i * 40} 70 s cw_out_s${i}`, `obj ${i * 40} 100 env~`, `obj ${i * 40} 130 t b`); C.push(`connect ${b} 0 ${b + 1} 0`, `connect ${b} 0 ${b + 3} 0`, `connect ${b + 3} 0 ${b + 4} 0`, `connect ${b + 4} 0 ${b + 1} 0`, `connect ${b + 1} 0 ${b + 2} 0`) }
    L.push('obj 700 10 r hit', 'obj 700 40 s cw_out_note'); C.push(`connect ${L.length - 2} 0 ${L.length - 1} 0`)
    const k = pdKernel(SR, () => mod as never), p = k.build({ engine: 'pd', patch: fudi([...L, ...C]) }, null)
    const names = new Map<number, string>(), per = new Map<string, number>(), notes: number[] = []
    let f = 0
    for (let r = 0; r < 20; r++) {
      play(k, p, f, 2048); f += 2048; k.message(p, { send: 'hit', atoms: [60 + r] }); play(k, p, f, 2048); f += 2048
      const pk = k.events(p)!
      expect(fbytes(pk)).toBeLessThanOrEqual(2300)
      for (const e of decodePdEv(pk, names)) { per.set(e.name, (per.get(e.name) ?? 0) + 1); if (e.name === 'cw_out_note') notes.push(e.atoms[0] as number) }
    }
    return { per, notes }
  }
  for (const n of [36, 40]) it(`floatloss-n: 줄기 ${n}개 + 음 번호 → 20/20 차례대로`, () => {
    expect(run(n).notes).toEqual(Array.from({ length: 20 }, (_, i) => 60 + i))
  })
  it('starve: 줄기 40개 · 20보고 안에 모든 이름이 한 번 이상 사건으로', () => {
    const { per } = run(40)
    expect(Array.from({ length: 40 }, (_, i) => 'cw_out_s' + i).filter((x) => !per.get(x))).toEqual([])
  })
})
