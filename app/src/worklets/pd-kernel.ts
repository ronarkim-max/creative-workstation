/**
 * PD-LITE-01(사용자 11-19 22:13 "퓨어 데이터를 또 우리 프로그램에다가 그 결합을 시키는 거를 또 하자"): 'Pd' 트랙의 소리 커널.
 * engine/puredata-lite(Pure Data f009fd8 + libpd ba0dc63, BSD-3 — "Standard Improved BSD License")를 wasi-sdk로 빌드한 wasm을 돌린다.
 * 카디널 커널과 같은 모양(build·noteOn·noteOff·stop·process …) — withPd로 트랙마다 고른다: rack이 { engine: 'pd', patch }이면 이 커널.
 * 실시간(cw-music 처리기)과 WAV(music-render)가 같은 wasm·같은 함수 → 같은 소리. Pd는 64프레임 블록으로만 돌므로
 * 커널이 64프레임씩 미리 그려 두고(고정 칸 · 할당 없음) 호출 묶음 크기와 상관없이 같은 표본을 낸다.
 * 패치 = FUDI 글(Pd MCP가 보내는 것과 같은 말: obj·msg·floatatom·connect·clear …) — pd-canvas 하위 패치에 짓는다.
 * 음(단음 계약 — 예전 그대로): 시퀀서 음마다 [r cw_pitch](MIDI 음높이) 다음 [r cw_vel](0..1 세기) 다음 [r cw_gate] 1, 놓으면(마지막 음일 때) [r cw_gate] 0.
 * 음(보이스 — W1 FX-07): 같은 음마다 [r cw_note]에 목록 `보이스 음높이 세기`(보이스 1..PD_VOICES, 앱이 배정 — 빈 가장 작은 번호 · 다 차면 가장 오래된 것을 놓고 씀),
 *   놓으면 `보이스 음높이 0` — [poly]가 내는 꼴과 같아 [route 1 2 3 …]·[clone -s 1 …]·[unpack]으로 받는다. 화음 [60,64,67]은 보이스 셋.
 * 시각(W1 FX-08): 음 켬/끔은 그 음이 든 64프레임 블록을 그리기 **전에** 블록 안 오프셋과 함께 Pd 시계로 보낸다(pde_at — Pd의 [del]이 낸 메시지와 같은 논리 시간).
 *   → [vline~]은 정확한 표본에서 시작 · [sig~]·[line~]은 Pd 자신의 규칙대로 블록 단위(진짜 Pd와 같음). 미리 볼 수 없는 음(미리 온 사건 아님)은 예전처럼 다음 블록 처음.
 * 인스턴스(= Pd 하나)는 트랙에 Pd가 처음 생길 때만 만든다(W1 FX-09). 패치가 앞 패치에 글을 이어 붙인 것이면 그 나머지만 보내 상태를 잇고,
 *   통째로 바뀌면 **같은 인스턴스**에서 소리를 PD_FADE 프레임 줄인 뒤 블록 경계에서 DSP 끄고·지우고, 블록마다 PD_BUILD_SLICE 문장씩 짓고, 다 지으면 DSP 켜고 다시 키운다
 *   (새 wasm 인스턴스·pde_init 없음 — VM 7~61 ms였던 일). 남은 한 번 비용: 앞 패치 지우기(상자 수에 비례 — VM 상자 800개 24~37 ms)와 DSP 켜기 정렬.
 *   엔진이 받을 수 없는 글(ASCII 밖·너무 김)이면 앞 그래프를 그대로 두고 이유를 남긴다(note).
 */
// oxlint-disable no-explicit-any
import type { WasmModule } from './cardinal-kernel.ts'
import { guardPd, isStackOverflow, NOTE_STACK } from './pd-guard.ts'
import { msgQueue, okAtoms, okWord, type PdAtom } from './pd-msg.ts'
import { evState, type PdEvPack } from './pd-ev.ts'
export { pdEngine, pdEngineSteps, type PdEngine } from './pd-engine.ts'
import { pdEngine, type PdEngine } from './pd-engine.ts'

const BLOCK = 64
/** RUE P1-io: [adc~]·[dac~] 채널 상한(C PDE_MAXCH와 같음) */
export const PD_MAXCH = 8
/** 보이스 수 상한(앱이 배정하는 번호 1..PD_VOICES) */
export const PD_VOICES = 32
/** 통째 다시 짓기 때 줄이기·키우기 길이(프레임) */
export const PD_FADE = 128
/** 다시 짓기에서 블록(64프레임)마다 보내는 FUDI 문장 수 · 지우는 상자 수 — 큰 패치(수백 상자)를 한 처리기 호출에 다 하지 않게(VM: 상자 800개 짓기 40~118 ms · clear 12~37 ms) */
export const PD_BUILD_SLICE = 16
export const PD_CLEAR_SLICE = 32
/** 음 하나를 미리 보낼 때 드는 예약 칸(cw_pitch·cw_vel·cw_gate·cw_note + 훔치기 놓기) */
const AT_PER_NOTE = 5
/** pos부터 탈출하지 않은 ';'를 n개 지난 자리(글 끝이면 길이) — 문장을 잘라 보내려고(배열 없이) */
function afterStatements(t: string, pos: number, n: number) {
  for (let i = pos; i < t.length; i++) { const c = t.charCodeAt(i); if (c === 92) { i++; continue } if (c === 59 && --n === 0) return i + 1 }
  return t.length
}
/** Pd 트랙 건강(처리기 보고 pdHealth → Pd 구조 칸 상태 줄): 늦게 보낸 음 · 시계 넘침 · 이유 · 다시 짓는 중 · 저장 글 ≠ 도는 그래프 · 마지막 DSP 다시 짜기 ms·횟수 · 쓴 가장 큰 보이스 번호 */
export interface PdHealth { late: number; overflow: number; note: string; building: boolean; stale: boolean
  /** 마지막 DSP 켜기 ms(잰 그대로 — 반올림하지 않음: 음수·아주 작은 값도 그대로 · 시계는 performance 또는 Date) · 잰 횟수 · 무엇을 잴 때(0 처음 켬 · 1 바꿔 끼움 · 2 이어 짓기: DSP 켠 채 문장 넣기 전체) */ dspMs: number; dspN: number; dspWhat: number
  /** 지금 걸린 보이스(번호 i+1 = 비트 i) */ held: number
  /** RUE P1-msg: 시각 메시지를 늦게(지난 시각 → 블록 처음) · 앞당겨(예약 칸 모자람 → 시각 전 블록 처음) 보낸 수 · 받는 곳 없음 · 잘못 · 큐가 차서 버린 수 · Pd → 앱 사건 칸이 넘쳐 버린 수(누적) */
  msgLate: number; msgEarly: number; msgNoRecv: number; msgBad: number; msgDrop: number; evDrop: number
  /** 새 기호 상한에 걸려 안 보낸 메시지 · 엔진 준비 안 됨·예전 wasm · 이름 없이 간 기호 수 · 1000자 넘어 잘린 기호 수 */ msgSymCap: number; msgNoEngine: number; evSymOver: number; evSymCut: number
  /** RUE P1-io: 지금 [adc~] 입력 수 · [dac~] 출력 수 · 받지 못한 입출력 설정 이유(없으면 '') */ nin: number; nout: number; ioNote: string
  /** 6차: 보고 크기 상한(2.3 KB)으로 줄인 수 사건 수(큐 넘침 evDrop과 따로 — 이름별 수는 메인 pdOut.eventLoss().cut) */ evCut: number }
/** music-dsp가 주는 미리 보기: [from, to) 프레임 안 이 트랙의 음 켬(k 3)·끔(k 0)을 큐 차례대로. visit이 true면 미리 보냄(그 프레임에 다시 부르지 않음) */
export type PdAhead = (from: number, to: number, visit: (k: number, f: number, id: number, pitch: number, vel: number) => boolean) => void
// 받지 못한 이유(고정 글 — 소리 스레드에서 글을 만들지 않음)
const NOTE_APPEND = '이어 짓기 거절(앞 그래프 그대로): ASCII 글만 · 256 KB까지'
const NOTE_REFUSE = '다시 짓기 거절(앞 그래프 그대로): ASCII 글만 · 256 KB까지'
const NOTE_FAIL = '다시 짓기 실패 → 앞 패치 글로 되돌림(저장 글과 도는 그래프가 다름)'
const NOTE_FAIL_NEXT = '다시 짓기 실패 → 그 사이 들어온 최신 글을 지음'
const NOTE_FAIL2 = '다시 짓기·되돌리기 모두 실패 — 반쯤 지은 그래프라 조용히 멈춤(DSP 꺼짐) · 패치 글을 다시 넣으면 다시 지음'
const NOTE_IO = '입력·다채널 설정을 받지 못함(이 엔진 판에 없음) — 입력 없이 스테레오로'
const NOTE_CLEAR = '앞 그래프 지우기 실패(앱 안 Pd 캔버스 없음) — 조용히 멈춤(DSP 꺼짐)'
/** D1 E1: wasm 트랩 → 그 트랙만 멈춤 · 다음 새 글은 새 엔진(PD_UNIFIED_ENGINE_PLAN §14) */
const NOTE_TRAP = 'Pd 엔진 오류(wasm 트랩) — 이 트랙만 멈춤 · 패치 글을 고치면 새 엔진으로 다시 지음'
const HIRES = !!(globalThis as any).performance?.now
const clock: () => number = HIRES ? () => (globalThis as any).performance.now() : () => Date.now() // 처리기 범위에 performance가 없으면 Date(ms 단위 — 해상도 1 ms)
const ws = (c: number) => c !== c || c === 32 || c === 9 || c === 10 || c === 13 // NaN = 글 처음
const word = (c: number) => (c >= 48 && c <= 57) || (c >= 65 && c <= 90) || (c >= 97 && c <= 122) || c === 95
/** 카디널 커널과 같은 모양의 Pd 커널 */
/** boot = 처리기 시작 id(cw-music epoch — 사건 묶음의 세대 기준, 처리기마다) */
export function pdKernel(SR: number, getModule: () => WasmModule | null, boot = 0) {
  type P = { engine: 'pd'; patch: string; eng: PdEngine | null; noteId: number; noteP: number; noteV: number; waiting: boolean; buf: Float32Array; at: number; heard: Set<string>
    /** 보이스 i(번호 i+1)의 음 id(-1 빔)·음높이·세기·켠 차례 */ vId: Float64Array; vPitch: Float32Array; vVel: Float32Array; vAge: Float64Array; clock: number
    /** 통째 다시 짓기: 대기 글 · 지우는 중 · 짓는 중인 글과 보낸 자리 · 실패하면 되돌릴 글 */ want: string | null; clearing: boolean; building: string | null; bpos: number; back: string | null
    /** 지금 이득(0..1) · 받지 못한 글의 이유 · 미리 못 보내고 그 프레임에 보낸 음 수(예약 칸 모자람) · 시계 넘침 수 */ gain: number; note: string; late: number; overflow: number
    /** 마지막으로 받은 작품 글 · 앞 글로 되돌리는 중 · 실패로 멈춤(DSP 꺼짐) · 마지막 DSP 다시 짜기 ms와 횟수 · 쓴 가장 큰 보이스 번호 */ req: string; restoring: boolean; dead: boolean; dspMs: number; dspN: number; dspWhat: number
    /** 지금 한 번에 지울 상자 수(잰 시간으로 맞춤) */ cslice: number
    /** RUE P1-msg: 시각 붙은 메시지 큐 · 셈 [늦음, 앞당김, 받는 곳 없음, 잘못] · 큐가 차서 버린 수 · 사건 보고 상태 · Pd → 앱 사건 넘쳐 버린 수(누적) · tr 없을 때 셀 프레임 */
    mq: ReturnType<typeof msgQueue>; msgC: Float64Array; msgDrop: number; ev: ReturnType<typeof evState> | null; evDrop: number; evCut: number; frames: number
    /** RUE P1-io: [adc~] 입력 수 · [dac~] 출력 수 · 입력마다 원천(트랙 t · 채널 c) · 모으는 입력 블록(64 × nin, 칸 = 절대 프레임 % 64) · 지금 블록 첫 프레임(입력이 있을 때 — 64 격자) · 받지 못한 설정 이유 */
    nin: number; nout: number; ins: { t: number; c: number }[]; inb: Float32Array; blk: number; ioNote: string; rec?: { id: string; beat0: number; bpm: number } | null
    /** 검토 D2: 체인 효과를 지나나(작품 표지 MusicPd.fx — music-dsp가 읽음) */ fx: boolean
    trap?: boolean }
  /** 패치에 있는 [s cw_out_…]·[send cw_out_…](같은 Pd 물체 — SEMPORT-05)를 모두 듣기(지은 뒤 — 정규식 없이 훑음 · 새 이름만 글이 생김) */
  function hear(p: P) {
    if (!p.eng) return
    const t = p.patch
    for (let i = t.indexOf('cw_out_'); i >= 0; i = t.indexOf('cw_out_', i + 7)) {
      if (t.charCodeAt(i - 1) !== 32) continue
      if (!((t.charCodeAt(i - 2) === 115 && ws(t.charCodeAt(i - 3))) || (t.startsWith('send', i - 5) && ws(t.charCodeAt(i - 6))))) continue // [s 이름]·[send 이름]만
      let j = i + 7; while (j < t.length && word(t.charCodeAt(j))) j++
      if (j === i + 7) continue
      const n = t.slice(i, j); if (!p.heard.has(n)) { p.heard.add(n); p.eng.listen(n) }
    }
  }
  /** 엔진이 받을 수 있는 글인가(ASCII · 길이) */
  const accept = (t: unknown) => { if (typeof t !== 'string' || t.length >= 256 * 1024) return false; for (let i = 0; i < t.length; i++) { const c = t.charCodeAt(i); if (c > 0x7e || (c < 0x20 && c !== 9 && c !== 10 && c !== 13)) return false } return true }
  const busy = (p: P) => p.want !== null || p.clearing || p.building !== null
  /** 지금 그래프가 음을 받을 수 있나: 지우는/짓는 중·실패로 멈춤이면 아니고, 바꿔 끼우기 대기(줄이는 중)는 앞 그래프가 살아 있으니 받음(3차 검토 — 대기를 Undo로 취소해도 앞 그래프와 커널 상태가 같게) */
  const alive = (p: P) => !p.clearing && p.building === null && !p.dead
  function fresh(g: any, made?: PdEngine): P { // made: 미리 만든 엔진(섬 준비 — pd-islands.ts, 걸음으로 나눠 만든 것)
    const mod = made ? true : getModule()
    const p: P = { engine: 'pd', patch: g.patch, eng: null, noteId: -1, noteP: 0, noteV: 0, waiting: !mod, buf: new Float32Array(BLOCK * 2), at: BLOCK, heard: new Set(),
      vId: new Float64Array(PD_VOICES).fill(-1), vPitch: new Float32Array(PD_VOICES), vVel: new Float32Array(PD_VOICES), vAge: new Float64Array(PD_VOICES), clock: 0,
      want: null, clearing: false, building: null, bpos: 0, back: null, gain: 1, note: '', late: 0, overflow: 0, req: g.patch, restoring: false, dead: false, dspMs: 0, dspN: 0, dspWhat: 0, cslice: PD_CLEAR_SLICE,
      mq: msgQueue(), msgC: new Float64Array(6), msgDrop: 0, ev: null, evDrop: 0, evCut: 0, frames: 0, nin: 0, nout: 2, ins: [], inb: new Float32Array(0), blk: -1, ioNote: '', fx: false }
    if (mod) try { const eng = made ?? pdEngine(mod as WasmModule, SR); p.eng = eng; if (eng.ok) { p.ev = evState(eng.M, boot); setIo(p, g); eng.fudi(g.patch); const t0 = clock(); eng.fudi('__dsp 1;'); p.dspMs = clock() - t0; p.dspN = 1 } p.eng = eng; hear(p) } catch (e) { trapped(p, e) } // 처음 켬도 잼(dspWhat 0)
    return p
  }
  /** from부터 남은 문장이 16개 이하인가(17번째 ';' 앞에서 끝나고 그 뒤는 빈칸뿐) */
  function smallAppend(t: string, from: number) {
    const e = afterStatements(t, from, PD_BUILD_SLICE)
    for (let i = e; i < t.length; i++) { const c = t.charCodeAt(i); if (c !== 32 && c !== 9 && c !== 10 && c !== 13) return false }
    return true
  }
  /** RUE P1-io: 입력·출력 채널(g.ins = [{t 트랙 순번, c 채널}] — [adc~ 1]부터 · g.outs 2..8). 입력이 없고 출력 2면 예전 길 그대로(엔진을 건드리지 않음).
   *  수가 바뀌면 Pd가 DSP를 다시 짠다(그리기 밖 — 작품이 바뀔 때). 입력이 생기거나 없어지면 블록을 64 격자에 다시 맞춤(그 사이 ≤ 63프레임 조용함) */
  function setIo(p: P, g: any) {
    const ins = Array.isArray(g.ins) ? g.ins.slice(0, PD_MAXCH).map((x: any) => ({ t: Number.isInteger(x?.t) ? x.t : -1, c: Number.isInteger(x?.c) ? x.c : 0 })) : []
    const nin = ins.length, nout = Number.isInteger(g.outs) ? Math.max(2, Math.min(PD_MAXCH, g.outs)) : 2
    p.ins = ins; p.fx = g.fx === true; p.rec = g.rec && typeof g.rec.id === 'string' ? g.rec : null // D3: '@mic-rec' 녹음 자산(music-pd-io가 읽음)
    if (nin === p.nin && nout === p.nout) return
    if (!p.eng!.io(nin, nout)) { p.ioNote = NOTE_IO; return } // 예전 wasm: 예전 길 그대로(스테레오 · 입력 없음)
    // 검토 D4: 칸을 새로 잡을 때 겹치는 채널은 옮김(입력 수가 바뀌어도 이어지는 입력에 무음 없음 · 출력 수가 바뀌어도 지금 블록의 L·R 그대로 · p.at 그대로)
    // 입력이 처음 생김: 지금 블록이 이미 64 격자(처리기·WAV는 대개 그렇다)면 그 블록을 이어 씀(무음 없음), 아니면 다음 격자까지 ≤ 63프레임 조용함
    if (nin > 0 && p.nin === 0) p.blk = p.at < BLOCK && (p.frames - BLOCK) % BLOCK === 0 ? p.frames - BLOCK : -1
    const oi = p.inb, on = p.nin, ob = p.buf, oc = p.nout
    p.nin = nin; p.nout = nout; p.ioNote = ''
    if (nin !== on) { p.inb = new Float32Array(BLOCK * nin); for (let f = 0; f < BLOCK; f++) for (let k = 0; k < nin && k < on; k++) p.inb[f * nin + k] = oi[f * on + k]! }
    if (nout !== oc) { p.buf = new Float32Array(BLOCK * nout); for (let f = 0; f < BLOCK; f++) for (let c = 0; c < nout && c < oc; c++) p.buf[f * nout + c] = ob[f * oc + c]! }
  }
  function build(g: any, prev: P | null): P {
    if (!prev || !prev.eng || !prev.eng.ok) return fresh(g)
    setIo(prev, g)
    prev.req = g.patch // 저장 글(도는 그래프와 다르면 health.stale)
    if (prev.dead) { if (accept(g.patch)) prev.want = g.patch; return prev } // 멈춘 뒤: 글을 다시 넣으면(같은 글이어도) 다시 지음 · dead는 지우기를 시작할 때 풂(그 전 켬·끔이 반쯤 지은 그래프에 가지 않게 — 4차 검토)
    if (prev.want !== null && !prev.clearing && prev.building === null && g.patch === prev.patch) { prev.want = null; return prev } // 바꿔 끼우기 전 앞 글로 돌아옴(Undo): 지우지 않고 취소 — 상자 상태 그대로
    const live = prev.want ?? prev.building ?? prev.patch
    if (live === g.patch) return prev // 같은 패치: 상태 이어 씀(대기 중이면 그 대기 그대로)
    if (!accept(g.patch)) { prev.note = NOTE_REFUSE; return prev } // 실패하면 이전 그래프 유지
    if (!busy(prev) && g.patch.startsWith(prev.patch) && !/(^|\n)\s*clear\s*;/.test(g.patch.slice(prev.patch.length))) {
      const from = prev.patch.length
      if (smallAppend(g.patch, from)) { // 작은 이어 붙이기(16문장까지 — MCP가 한 줄씩): 바로 · 소리 끊김 없음(DSP 켠 채 — 신호 상자마다 Pd가 사슬을 다시 짬)
        const t0 = clock(), r = prev.eng.fudiRange(g.patch, from, g.patch.length); prev.dspMs = clock() - t0; prev.dspN++; prev.dspWhat = 2 // DSP 켠 채 — 문장 넣기 전체(사슬 다시 짜기 포함)를 잼
        if (r < 0) { prev.note = NOTE_APPEND; return prev }
        prev.patch = g.patch; prev.note = ''; hear(prev); return prev
      }
      // 큰 이어 붙이기(검토 ⑦): 통째 다시 짓기와 같은 길(줄이고 · 나눠서)
    }
    prev.want = g.patch; return prev // 소리를 줄인 뒤 process가 블록 경계에서 바꿔 끼움
  }
  /** 실패로 멈춤: DSP는 꺼진 채(반쯤 지은 그래프를 켜지 않음) · 이유 · 걸린 음 상태는 남겨 다음에 다 지으면 다시 보냄 */
  function trapped(p: P, e?: unknown) { p.trap = true; halt(p, isStackOverflow(e) ? NOTE_STACK : NOTE_TRAP); p.gain = 0 }
  function halt(p: P, note: string) { p.building = null; p.clearing = false; p.want = null; p.restoring = false; p.dead = true; p.note = note }
  /** 블록 경계 한 번(소리가 0일 때): 대기 → 지우기 시작 → 조각 지우기 → 조각 짓기 → 다 지으면 DSP 켜고 걸린 음 다시 시작 */
  function step(p: P) {
    const e = p.eng!
    if (p.want !== null && !p.clearing && p.building === null) {
      if (p.back === null && !p.dead) p.back = p.patch // 실패하면 되돌릴 글(마지막으로 다 지은 그래프)
      p.building = p.want; p.want = null; p.bpos = 0; p.clearing = true; p.dead = false
      e.fudi('__dsp 0;') // DSP를 끈 채 지우고 지음 — 상자마다 DSP 사슬을 다시 짜지 않게
    }
    if (p.clearing) { // 한 번에 지울 상자 수를 잰 시간에 맞춤(상자마다 선 수가 달라 개수만으로는 시간이 안 정해짐 — 2차 검토): 0.5 ms 넘으면 반, 0.125 ms 밑이면 두 배(1..PD_CLEAR_SLICE)
      const t0 = clock(), r = e.clearSome(p.cslice), d = clock() - t0
      if (d > 0.5 && p.cslice > 1) p.cslice >>= 1; else if (d < 0.125 && p.cslice < PD_CLEAR_SLICE) p.cslice <<= 1
      if (r < 0) { halt(p, NOTE_CLEAR); return } if (r > 0) return; p.clearing = false; return
    }
    if (p.building === null) return
    const t = p.building, end = afterStatements(t, p.bpos, PD_BUILD_SLICE)
    if (end > p.bpos && e.fudiRange(t, p.bpos, end) < 0) { // 엔진이 거절(검토 ④)
      p.building = null
      if (p.want !== null) { p.note = NOTE_FAIL_NEXT; p.restoring = false; step(p); return } // 그 사이 들어온 최신 글이 이김(사람의 마지막 편집)
      if (p.back !== null && t !== p.back) { p.want = p.back; p.restoring = true; p.note = NOTE_FAIL; step(p); return } // 마지막으로 다 지은 글로
      halt(p, NOTE_FAIL2); return
    }
    p.bpos = end
    if (end < t.length) return
    const t0 = clock(); e.fudi('__dsp 1;'); p.dspMs = clock() - t0; p.dspN++; p.dspWhat = 1 // DSP 사슬 다시 짜기는 쪼갤 수 없음(Pd canvas_start_dsp) — 재어 보고·화면에
    p.patch = t; p.building = null; p.back = null; p.dead = false
    if (!p.restoring) p.note = ''
    p.restoring = false
    hear(p); resend(p)
  }
  /** 걸린 음 다시 시작(검토 ③⑤): 짓는 동안 켠 음·그 전부터 걸린 음을 새 그래프에 음 시작으로 다시 보냄 — 상자 상태를 잇는 것이 아니라
   *  새 그래프에서 그 음들이 **다시 시작**한다(엔벨로프·메시지가 다시 돔). 짓는 동안 끈 음·정지한 음은 안 감 · 커널 상태 = 그래프 */
  function resend(p: P) {
    const e = p.eng!
    if (p.noteId >= 0) { e.at('cw_pitch', 1, p.noteP, 0, 0, 0); e.at('cw_vel', 1, p.noteV, 0, 0, 0); e.at('cw_gate', 1, 1, 0, 0, 0) }
    for (let i = 0; i < PD_VOICES; i++) if (p.vId[i]! >= 0) e.at('cw_note', 3, i + 1, p.vPitch[i]!, p.vVel[i]!, 0)
  }
  const at = (p: P, name: string, n: number, a: number, b: number, c: number, off: number) => { if (!alive(p)) return; if (p.eng!.at(name, n, a, b, c, off) === 2) p.overflow++ } // 지우는/짓는 중·멈춤이면 상태만(다 지은 뒤 resend)
  function voiceOn(p: P, id: number, pitch: number, vel: number, off: number) {
    let v = -1
    for (let i = 0; i < PD_VOICES; i++) if (p.vId[i]! < 0) { v = i; break }
    if (v < 0) { let best = Infinity; for (let i = 0; i < PD_VOICES; i++) if (p.vAge[i]! < best) { best = p.vAge[i]!; v = i } at(p, 'cw_note', 3, v + 1, p.vPitch[v]!, 0, off) } // 다 참: 가장 오래된 것을 놓고 씀
    p.vId[v] = id; p.vPitch[v] = pitch; p.vVel[v] = vel; p.vAge[v] = ++p.clock
    at(p, 'cw_note', 3, v + 1, pitch, vel, off)
  }
  function deliverOn(p: P, id: number, pitch: number, vel: number, off: number) {
    const v = Number.isFinite(vel) ? Math.max(0, Math.min(1, vel)) : 1
    p.noteId = id; p.noteP = pitch; p.noteV = v
    at(p, 'cw_pitch', 1, pitch, 0, 0, off); at(p, 'cw_vel', 1, v, 0, 0, off); at(p, 'cw_gate', 1, 1, 0, 0, off)
    voiceOn(p, id, pitch, v, off)
  }
  function deliverOff(p: P, id: number, off: number) {
    for (let i = 0; i < PD_VOICES; i++) if (p.vId[i] === id) { p.vId[i] = -1; at(p, 'cw_note', 3, i + 1, p.vPitch[i]!, 0, off); break }
    if (id === p.noteId) { p.noteId = -1; at(p, 'cw_gate', 1, 0, 0, 0, off) }
  }
  function noteOn(p: P, id: number, pitch: number, vel: number) { if (p.eng) deliverOn(p, id, pitch, vel, 0) }
  function noteOff(p: P, id: number) { if (p.eng) deliverOff(p, id, 0) }
  function stop(p: P) {
    if (!p.eng) return
    if (alive(p)) { p.eng.send('cw_gate', 0); for (let i = 0; i < PD_VOICES; i++) if (p.vId[i]! >= 0) p.eng.at('cw_note', 3, i + 1, p.vPitch[i]!, 0, 0) } // 앞 그래프가 살아 있으면(줄이는 중 포함) 끔 · 지우는/짓는 중이면 상태만
    p.noteId = -1; p.vId.fill(-1)
  }
  // 미리 보기 방문(할당 없게 커널 하나에 한 벌). 미리 보낼 수 없으면 false → music-dsp가 그 프레임에 차례대로 부름(다음 블록 처음 — 늦음으로 셈)
  let curP: P | null = null, curB = 0, refused = false
  const visit = (k: number, f: number, id: number, pitch: number, vel: number) => {
    const p = curP!
    if (!alive(p)) return false // 지우는/짓는 중·멈춤: 그 프레임에 상태만(다 지은 뒤 다시 보냄) · 줄이는 중이면 앞 그래프에 미리 보냄
    if (refused || p.eng!.atFree() < AT_PER_NOTE) { refused = true; p.late++; return false } // 칸 모자람: 이 사건과 그 블록 뒤 사건은 그 프레임에 차례대로(늦은 것이 앞 것보다 먼저 가지 않게)
    const off = f - curB
    if (k === 3) deliverOn(p, id, pitch, vel, off); else deliverOff(p, id, off)
    return true
  }
  /** 블록 하나 그리기(블록 경계): 다시 짓기 한 걸음 · 시각 · 메시지 · 미리 본 음 · (입력이 있으면 모은 입력 블록을 엔진에) · render */
  function block(p: P, b0: number, tr?: { frame0: number; ahead?: PdAhead }) {
    const e = p.eng!
    if (busy(p) && p.gain <= 0) step(p)
    e.frame(b0) // RUE P1-msg: 지금 Pd 논리 시간 = 이 블록 첫 프레임(바로 보내는 메시지·사건 시각의 기준 — 첫 블록·프레임 건너뜀도, 검토 1차 1)
    if (p.mq.count && alive(p)) p.mq.deliver(e.M, b0, BLOCK, p.msgC) // 이 블록 안(과 지난) 시각 메시지 — 지우는/짓는 중이면 다 지은 뒤
    if (tr && tr.ahead) { curP = p; curB = b0; refused = false; tr.ahead(curB, curB + BLOCK, visit); curP = null }
    if (p.nin) e.input().set(p.inb) // RUE P1-io: [b0 − 64, b0)에 모은 입력 → 이 블록의 [adc~](지연 정확히 64표본)
    const v = e.render(BLOCK); p.buf.set(v); p.at = 0; p.frames = b0 + BLOCK
  }
  /** tr.x: 출력 채널 3..nout을 받을 칸(music-pd-io — 트랙 L/R와 같은 자리) */
  function process(p: P, L: Float32Array, R: Float32Array, o: number, n: number, tr?: { frame0: number; ahead?: PdAhead; x?: Float32Array[] | null }) {
    if (!p.eng || !p.eng.ok) { for (let i = 0; i < n; i++) { L[o + i] = 0; R[o + i] = 0 } return }
    const nc = p.nout, x = tr && tr.x, grid = p.nin > 0 && !!tr // RUE P1-io: 입력이 있으면 블록 = 절대 프레임 64 격자(입력 모으기와 맞춤 — 트랙 차례·고리와 무관하게 지연 64)
    for (let i = 0; i < n; i++) {
      if (grid) { const f = tr!.frame0 + i; if (f % BLOCK === 0) { block(p, f, tr); p.blk = f } else if (p.blk < 0 || f - p.blk >= BLOCK || f < p.blk) { p.blk = -1; L[o + i] = 0; R[o + i] = 0; if (x) for (let c = 0; c < x.length; c++) x[c]![o + i] = 0; continue } p.at = f - p.blk }
      else if (p.at >= BLOCK) block(p, tr ? tr.frame0 + i : p.frames, tr)
      const g = p.gain, k = p.at * nc
      L[o + i] = p.buf[k]! * g; R[o + i] = p.buf[k + 1]! * g; p.at++
      if (x) for (let c = 0; c < x.length && c + 2 < nc; c++) x[c]![o + i] = p.buf[k + 2 + c]! * g
      if (busy(p)) { if (g > 0) p.gain = Math.max(0, g - 1 / PD_FADE) } else if (g < 1) p.gain = Math.min(1, g + 1 / PD_FADE)
    }
  }
  /** 앱 → Pd: { send: 이름, v: 수 }(예전 길 그대로) · RUE P1-msg { send: 이름, atoms: (수|글)[], at?: 엔진 프레임 } — 원자 [] = bang · 첫 글 = 선택자.
   *  at이 있으면 큐에 두었다가 그 블록에서 표본 오프셋으로(지난 시각은 블록 처음 · 늦음), 없으면 바로. 받지 않으면 false(큐가 차면 msgDrop) */
  function message(p: P, m: any): boolean {
    if (!p.eng || !m || typeof m !== 'object') return false
    if (m.evBack !== undefined) return false // (예전 사건 칸 돌려받기 — 이제 돌려받지 않음, pd-ev.ts)
    if (typeof m.send === 'string' && typeof m.v === 'number' && Number.isFinite(m.v) && m.atoms === undefined) return p.eng.send(m.send, m.v)
    if (!okWord(m.send) || !okAtoms(m.atoms)) { p.msgC[3]!++; return false }
    if (!p.ev && !p.eng.M.evCap()) { p.msgC[5]!++; return false } // 예전 wasm: 새 메시지 길 없음
    const a = m.atoms as PdAtom[]
    if (m.at !== undefined && !(typeof m.at === 'number' && Number.isFinite(m.at))) { p.msgC[3]!++; return false } // 시각이 있는데 수가 아님(NaN 등) — '바로'로 바꾸지 않고 거절(3차 5)
    if (m.at !== undefined) {
      // (4차 3) 미리 등록 전에 거절할 것부터 — 큐가 참 · 받는 [r]가 없음(바로 보낼 때와 같은 분류) · 새 기호가 상한을 넘음(하나도 등록하지 않음)
      const M = p.eng.M
      if (!p.mq.free) { p.msgDrop++; return false }
      if (alive(p) && !M.hasRecv(m.send)) { p.msgC[2]!++; return false } // 짓는 중엔 받는 [r]가 잠깐 없음 — 큐에 두고 배달 때 셈(5차 D1)
      let need = 0
      for (let i = 0; i < a.length; i++) { const w = a[i]; if (typeof w !== 'string' || M.symKnown(w)) continue; let dup = false; for (let j = 0; j < i; j++) if (a[j] === w) { dup = true; break } if (!dup) need++ }
      if (need && M.newSyms() + need > M.newSymMax()) { p.msgC[4]!++; return false }
      // 준비 단계(3차 2): 처음 보는 글은 지금(메시지 받을 때 — 그리기 밖) 기호표에 → 그리기 안 보내기는 늘 있는 기호만
      for (let i = 0; i < a.length; i++) { const w = a[i]; if (typeof w === 'string') M.presym(w) } // 돌림값은 버림: 상한은 위에서 셈 — 0이 나오는 것은 presym 없는 옛 wasm 캐시뿐(그 판은 보낼 때 만듦)
      if (p.mq.push(m.send, a, m.at)) return true
      p.msgDrop++; return false
    }
    const r = p.eng.msg(m.send, a, 0)
    if (r === 0) p.msgC[2]!++; else if (r === -1) p.msgC[3]!++; else if (r === -4) p.msgC[4]!++; else if (r < 0) p.msgC[5]!++
    return r > 0
  }
  /** Pd → 앱: 듣는 [s cw_out_…]에서 온 마지막 값들(연속 값 — 예전 그대로, 없으면 null) */
  function outputs(p: P): Record<string, number> | null {
    if (!p.eng) return null
    const o = p.eng.take(); return Object.keys(o).length ? o : null
  }
  /** RUE P1-msg Pd → 앱 사건 묶음(pd-ev.ts — 트랙마다 한 개를 고쳐 씀, 칸은 보고에 옮겨 보냄) · 없거나 칸이 안 돌아왔으면 null. 보고에서는 trackEv[트랙](rack-extras) */
  function events(p: P): PdEvPack | null {
    if (!p.ev) return null
    const k = p.ev.take(); if (k) { p.evDrop += k.drop + k.fdrop; p.evCut += k.fcut ?? 0 }
    return k
  }
  const heldMask = (p: P) => { let m = 0; for (let i = 0; i < PD_VOICES; i++) if (p.vId[i]! >= 0) m = (m | (1 << i)) >>> 0; return m }
  const held = (p: P) => { let c = 0; for (let i = 0; i < PD_VOICES; i++) if (p.vId[i]! >= 0) c++; return c }
  return {
    ...guardPd({ build, process, message, fresh, trapped }),
    noteOn, noteOff, stop, outputs, events,
    /** 미리 만든 엔진으로 새 트랙 상태(RUE P3 섬 준비) */ adopt: (g: any, eng: PdEngine): P => fresh(g, eng),
    refreshSample() {}, setProbe() {}, readProbe: () => [] as number[], active: held, paramOf: () => NaN,
    status: (p: P) => (p.eng ? (p.eng.ok ? 'ok' : `error: ${p.eng.error}`) : p.waiting ? 'waiting-wasm' : 'none'),
    /** 건강: 미리 못 보내 늦게 보낸 음 수 · 시계 넘침 수 · 마지막 다시 짓기/이어 짓기를 받지 못한 이유(없으면 '') — 처리기 보고(pdHealth)로 화면에 감 */
    health: (p: P): PdHealth => ({ late: p.late, overflow: p.overflow, note: p.note, building: busy(p), stale: p.dead || (!busy(p) && p.req !== p.patch), dspMs: p.dspMs, dspN: p.dspN, dspWhat: p.dspWhat, held: heldMask(p), msgLate: p.msgC[0]!, msgEarly: p.msgC[1]!, msgNoRecv: p.msgC[2]!, msgBad: p.msgC[3]!, msgSymCap: p.msgC[4]!, msgNoEngine: p.msgC[5]!, msgDrop: p.msgDrop,
      evDrop: p.evDrop + (p.eng ? p.eng.M.pendingDrop() : 0), evSymOver: p.ev ? p.ev.symOver : 0, evSymCut: p.ev ? p.ev.symCut : 0, evCut: p.evCut, nin: p.nin, nout: p.nout, ioNote: p.ioNote }), // 칸이 안 돌아와도 C가 지금 버린 수까지(2차 5)
  }
}

/** 트랙마다 고르기: rack이 engine 'pd'이면 Pd 커널, 아니면 안쪽 커널(카디널·랙) 그대로 */
export function withPd(inner: any, pk: ReturnType<typeof pdKernel>) {
  const is = (r: any) => !!r && r.engine === 'pd'
  return {
    ...inner,
    build: (g: any, prev: any, sampleOf: any) => (g && g.engine === 'pd' ? pk.build(g, is(prev) ? prev : null) : inner.build(g, is(prev) ? null : prev, sampleOf)),
    refreshSample: (r: any, id: string, s: any) => (is(r) ? undefined : inner.refreshSample(r, id, s)),
    noteOn: (r: any, id: number, p: number, v: number) => (is(r) ? pk.noteOn(r, id, p, v) : inner.noteOn(r, id, p, v)),
    noteOff: (r: any, id: number) => (is(r) ? pk.noteOff(r, id) : inner.noteOff(r, id)),
    stop: (r: any) => (is(r) ? pk.stop(r) : inner.stop(r)),
    process: (r: any, L: Float32Array, R: Float32Array, o: number, n: number, tr: any) => (is(r) ? pk.process(r, L, R, o, n, tr) : inner.process(r, L, R, o, n, tr)),
    setProbe: (r: any, p: any) => (is(r) ? undefined : inner.setProbe(r, p)),
    readProbe: (r: any) => (is(r) ? [] : inner.readProbe(r)),
    active: (r: any) => (is(r) ? pk.active(r) : inner.active(r)),
    paramOf: (r: any, id: string, name: string) => (is(r) ? NaN : inner.paramOf(r, id, name)),
    message: (r: any, m: any) => (is(r) ? pk.message(r, m) : inner.message ? inner.message(r, m) : false),
    outputs: (r: any) => (is(r) ? pk.outputs(r) : inner.outputs ? inner.outputs(r) : null),
    events: (r: any) => (is(r) ? pk.events(r) : null),
    health: (r: any) => (is(r) ? pk.health(r) : null),
  }
}
