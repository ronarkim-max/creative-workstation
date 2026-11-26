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
const WA = (globalThis as any).WebAssembly
const BADF = 8, NOSYS = 52

/** Pd(libpd)가 들여오는 WASI 함수: 파일·소켓·시계 없음(처리기 안). 인쇄는 Pd 자신의 인쇄 갈고리로 받으므로 fd_write는 버림. */
function wasiStubs(mem: () => any) {
  const dv = () => new DataView(mem().buffer)
  const no = () => NOSYS
  return {
    environ_sizes_get: (c: number, s: number) => { dv().setUint32(c, 0, true); dv().setUint32(s, 0, true); return 0 },
    environ_get: () => 0,
    clock_time_get: (_id: number, _p: bigint, out: number) => { dv().setBigUint64(out, 0n, true); return 0 }, // 결정적: 시계 0(Pd의 논리 시간은 DSP가 셈)
    fd_close: () => 0, fd_fdstat_get: () => BADF, fd_fdstat_set_flags: () => BADF, fd_filestat_get: () => BADF,
    fd_prestat_get: () => BADF, fd_prestat_dir_name: () => BADF, fd_read: () => BADF, fd_readdir: () => BADF, fd_seek: () => NOSYS, fd_tell: () => NOSYS,
    fd_write: (_fd: number, iovs: number, n: number, written: number) => { const d = dv(); let t = 0; for (let i = 0; i < n; i++) t += d.getUint32(iovs + i * 8 + 4, true); d.setUint32(written, t, true); return 0 },
    path_create_directory: no, path_filestat_get: no, path_open: no, path_remove_directory: no, path_rename: no, path_unlink_file: no,
    poll_oneoff: no, sock_accept: no, sock_recv: no, sock_send: no,
    proc_exit: (c: number) => { throw new Error(`pd wasm exit ${c}`) },
  }
}

export interface PdEngine {
  ok: boolean; error: string
  /** FUDI 글을 처리(mcp_host.pd와 같은 뜻) → 처리한 메시지 수 */
  fudi(text: string): number
  /** [r 이름]에 수 하나 */
  send(name: string, v: number): boolean
  /** [r 이름]에 수 n개(1이면 수, 여럿이면 목록)를 frames 표본 뒤 Pd 논리 시간에(0 = 바로). 1 예약 · 2 칸이 차서 바로 · 0 받는 곳 없음 */
  at(name: string, n: number, a: number, b: number, c: number, frames: number): number
  /** [s 이름]으로 나오는 수를 받기 시작 */
  listen(name: string): boolean
  /** 받은 수들(이름 → 마지막 값), 비움 */
  take(): Record<string, number>
  /** 64의 배수 n 프레임 → 스테레오 교차 보기(다음 호출까지만 유효) */
  render(n: number): Float32Array
  /** pd-canvas 구조 JSON 글 */
  graph(): string
  /** Pd 인쇄 글(오류 포함), 비움 */
  log(): string
}

const ascii = (s: string, cap: number): Uint8Array | null => {
  if (s.length >= cap) return null
  const b = new Uint8Array(s.length)
  for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); if (c > 0x7e) return null; b[i] = c } // 처리기 범위에는 TextEncoder가 없음 — FUDI는 ASCII만(pdProblems가 검사)
  return b
}
const cstr = (mem: any, p: number, n: number) => { const m = new Uint8Array(mem.buffer, p, n); let s = ''; for (let i = 0; i < n; i++) s += String.fromCharCode(m[i]!); return s }

/** wasm 인스턴스 하나 = Pd 하나(트랙 하나) */
export function pdEngine(mod: WasmModule, sampleRate: number): PdEngine {
  let memory: any = null
  const inst = new WA.Instance(mod, { wasi_snapshot_preview1: wasiStubs(() => memory) })
  const x = inst.exports
  memory = x.memory
  x._initialize()
  const max = x.pde_maxframes() as number, cap = x.pde_inbuf_size() as number
  const put = (s: string) => { const b = ascii(s, cap); if (!b) return -1; new Uint8Array(memory.buffer, x.pde_inbuf(), b.length).set(b); return b.length }
  let out = new Float32Array(memory.buffer, x.pde_outbuf(), max * 2)
  let args = x.pde_argbuf ? new Float32Array(memory.buffer, x.pde_argbuf(), 8) : null
  const e: PdEngine = {
    ok: x.pde_init(sampleRate) === 1, error: '',
    fudi(text) { const n = put(text); if (n < 0) { e.error = 'fudi: ASCII 글만 · 너무 김'; return -1 } return x.pde_fudi(n) as number },
    send(name, v) { const n = put(name); return n > 0 && x.pde_float(n, v) === 1 },
    at(name, n, a, b, c, frames) {
      if (!x.pde_at) return e.send(name, a) ? 1 : 0 // 예전 wasm(pde_at 없음): 바로, 수 하나만
      const k = put(name); if (k <= 0) return 0
      if (args!.buffer !== memory.buffer) args = new Float32Array(memory.buffer, x.pde_argbuf(), 8)
      args![0] = a; args![1] = b; args![2] = c
      return x.pde_at(k, n, frames) as number
    },
    listen(name) { const n = put(name); return n > 0 && x.pde_listen(n) === 1 },
    take() { const n = x.pde_take() as number, o: Record<string, number> = {}; if (n <= 0) return o; for (const l of cstr(memory, x.pde_replybuf(), n).split('\n')) { const i = l.lastIndexOf(' '); if (i > 0) o[l.slice(0, i)] = Number(l.slice(i + 1)) } return o },
    render(n) { x.pde_render(n); if (out.buffer !== memory.buffer) out = new Float32Array(memory.buffer, x.pde_outbuf(), max * 2); return out.subarray(0, n * 2) },
    graph() { const n = x.pde_graph() as number; return n > 0 ? cstr(memory, x.pde_replybuf(), n) : '' },
    log() { const n = x.pde_takelog() as number; return n > 0 ? cstr(memory, x.pde_replybuf(), n) : '' },
  }
  if (!e.ok) e.error = 'pd init failed'
  return e
}

const BLOCK = 64
/** 보이스 수 상한(앱이 배정하는 번호 1..PD_VOICES) */
export const PD_VOICES = 32
/** 통째 다시 짓기 때 줄이기·키우기 길이(프레임) */
export const PD_FADE = 128
/** 통째 다시 짓기에서 블록(64프레임)마다 보내는 FUDI 문장 수 — 큰 패치(수백 상자)를 한 처리기 호출에 다 짓지 않게(VM: 상자 800개 한 번에 40~118 ms) */
export const PD_BUILD_SLICE = 16
/** pos부터 탈출하지 않은 ';'를 n개 지난 자리(글 끝이면 길이) — 문장을 잘라 보내려고(배열 없이) */
function afterStatements(t: string, pos: number, n: number) {
  for (let i = pos; i < t.length; i++) { const c = t.charCodeAt(i); if (c === 92) { i++; continue } if (c === 59 && --n === 0) return i + 1 }
  return t.length
}
const PRE = 64
/** music-dsp가 주는 미리 보기: [from, to) 프레임 안 이 트랙의 음 켬(k 3)·끔(k 0)을 차례대로 */
export type PdAhead = (from: number, to: number, visit: (k: number, f: number, id: number, pitch: number, vel: number) => void) => void
/** 카디널 커널과 같은 모양의 Pd 커널 */
export function pdKernel(SR: number, getModule: () => WasmModule | null) {
  type P = { engine: 'pd'; patch: string; eng: PdEngine | null; noteId: number; waiting: boolean; buf: Float32Array; at: number; heard: Set<string>
    /** 보이스 i(번호 i+1)의 음 id(-1 빔)·음높이·켠 차례 */ vId: Float64Array; vPitch: Float32Array; vAge: Float64Array; clock: number
    /** 미리 보낸 사건(k·id) — music-dsp가 그 프레임에 다시 부르면 건너뜀 */ preK: Int8Array; preId: Float64Array; preN: number
    /** 통째 다시 짓기 대기 글 · 짓는 중인 글과 보낸 자리 · 지금 이득(0..1) · 받지 못한 글의 이유 */ want: string | null; building: string | null; bpos: number; gain: number; note: string }
  /** 패치에 있는 [s cw_out_…]·[send cw_out_…](같은 Pd 물체 — SEMPORT-05: Max에서 옮긴 패치는 send로 씀)를 모두 듣기(만든 뒤 · 이어 붙인 뒤 — 처리 전에 묶어야 첫 값부터 옴) */
  function hear(p: P) { if (!p.eng) return; for (const nm of p.patch.match(/\b(?:s|send) cw_out_[A-Za-z0-9_]+/g) ?? []) { const n = nm.slice(nm.indexOf('cw_out_')); if (!p.heard.has(n)) { p.heard.add(n); p.eng.listen(n) } } }
  /** 엔진이 받을 수 있는 글인가(ASCII · 길이) — 아니면 이유 */
  const refuse = (t: unknown) => (typeof t !== 'string' ? '패치가 글이 아님' : t.length >= 256 * 1024 ? '패치가 너무 김' : /[^\x09\x0a\x0d\x20-\x7e]/.test(t) ? 'ASCII 글만(Pd FUDI)' : '') // oxlint-disable-line no-control-regex
  function fresh(g: any): P {
    const mod = getModule()
    const p: P = { engine: 'pd', patch: g.patch, eng: null, noteId: -1, waiting: !mod, buf: new Float32Array(BLOCK * 2), at: BLOCK, heard: new Set(),
      vId: new Float64Array(PD_VOICES).fill(-1), vPitch: new Float32Array(PD_VOICES), vAge: new Float64Array(PD_VOICES), clock: 0, preK: new Int8Array(PRE), preId: new Float64Array(PRE), preN: 0, want: null, building: null, bpos: 0, gain: 1, note: '' }
    if (mod) { const eng = pdEngine(mod, SR); if (eng.ok) { eng.fudi(g.patch); eng.fudi('__dsp 1;') } p.eng = eng; hear(p) }
    return p
  }
  function build(g: any, prev: P | null): P {
    if (!prev || !prev.eng || !prev.eng.ok) return fresh(g)
    const live = prev.want ?? prev.building ?? prev.patch
    if (live === g.patch) return prev // 같은 패치: 상태 이어 씀(대기 중이면 그 대기 그대로)
    if (prev.want === null && prev.building === null && typeof g.patch === 'string' && g.patch.startsWith(prev.patch) && !/(^|\n)\s*clear\s*;/.test(g.patch.slice(prev.patch.length))) {
      const r = prev.eng.fudi(g.patch.slice(prev.patch.length)) // 이어 붙인 것만(MCP가 한 줄씩 짓는 길) — 소리 끊김 없음
      if (r < 0) { prev.note = `이어 짓기 거절: ${refuse(g.patch) || prev.eng.error}`; return prev }
      prev.patch = g.patch; prev.note = ''; hear(prev); return prev
    }
    if (prev.building === null && prev.patch === g.patch) { prev.want = null; prev.note = ''; return prev } // 대기 취소(앞 글로 돌아옴) — 다시 키움
    const why = refuse(g.patch)
    if (why) { prev.note = `다시 짓기 거절(앞 그래프 그대로): ${why}`; return prev } // 실패하면 이전 그래프 유지
    prev.want = g.patch; prev.note = ''; return prev // 소리를 줄인 뒤 process가 블록 경계에서 바꿔 끼움
  }
  /** 같은 Pd에서 통째로 바꿔 끼우기(소리가 0일 때 · 블록 경계): DSP 끄고 지움 → 블록마다 PD_BUILD_SLICE 문장씩 지음 → 다 지으면 DSP 켬
   *  (DSP를 끈 채 지어야 상자마다 DSP 정렬을 다시 하지 않음 — Pd는 DSP가 켜져 있으면 신호 상자·연결마다 사슬을 다시 짬) */
  function swap(p: P) {
    const e = p.eng!
    p.building = p.want; p.want = null; p.bpos = 0
    e.fudi('__dsp 0;'); e.fudi('clear;')
  }
  function buildSlice(p: P) {
    const e = p.eng!, t = p.building!
    const end = afterStatements(t, p.bpos, PD_BUILD_SLICE)
    if (end > p.bpos && e.fudi(t.slice(p.bpos, end)) < 0) p.note = `다시 짓기 실패: ${e.error}`
    p.bpos = end
    if (end >= t.length) { e.fudi('__dsp 1;'); p.patch = t; p.building = null; hear(p) }
  }
  function voiceOn(p: P, id: number, pitch: number, vel: number, off: number) {
    const e = p.eng!
    let v = -1
    for (let i = 0; i < PD_VOICES; i++) if (p.vId[i]! < 0) { v = i; break }
    if (v < 0) { let best = Infinity; for (let i = 0; i < PD_VOICES; i++) if (p.vAge[i]! < best) { best = p.vAge[i]!; v = i } e.at('cw_note', 3, v + 1, p.vPitch[v]!, 0, off) } // 다 참: 가장 오래된 것을 놓고 씀
    p.vId[v] = id; p.vPitch[v] = pitch; p.vAge[v] = ++p.clock
    e.at('cw_note', 3, v + 1, pitch, vel, off)
  }
  function deliverOn(p: P, id: number, pitch: number, vel: number, off: number) {
    const e = p.eng!, v = Number.isFinite(vel) ? Math.max(0, Math.min(1, vel)) : 1
    p.noteId = id
    e.at('cw_pitch', 1, pitch, 0, 0, off); e.at('cw_vel', 1, v, 0, 0, off); e.at('cw_gate', 1, 1, 0, 0, off)
    voiceOn(p, id, pitch, v, off)
  }
  function deliverOff(p: P, id: number, off: number) {
    const e = p.eng!
    for (let i = 0; i < PD_VOICES; i++) if (p.vId[i] === id) { p.vId[i] = -1; e.at('cw_note', 3, i + 1, p.vPitch[i]!, 0, off); break }
    if (id === p.noteId) { p.noteId = -1; e.at('cw_gate', 1, 0, 0, 0, off) }
  }
  /** 미리 보낸 사건이면 지우고 true */
  function takePre(p: P, k: number, id: number) {
    for (let i = 0; i < p.preN; i++) if (p.preK[i] === k && p.preId[i] === id) { p.preN--; p.preK[i] = p.preK[p.preN]!; p.preId[i] = p.preId[p.preN]!; return true }
    return false
  }
  function noteOn(p: P, id: number, pitch: number, vel: number) { if (!p.eng) return; if (id >= 0 && takePre(p, 3, id)) return; deliverOn(p, id, pitch, vel, 0) }
  function noteOff(p: P, id: number) { if (!p.eng) return; if (id >= 0 && takePre(p, 0, id)) return; deliverOff(p, id, 0) }
  function stop(p: P) {
    if (!p.eng) return
    p.noteId = -1; p.preN = 0; p.eng.send('cw_gate', 0)
    for (let i = 0; i < PD_VOICES; i++) if (p.vId[i]! >= 0) { p.vId[i] = -1; p.eng.at('cw_note', 3, i + 1, p.vPitch[i]!, 0, 0) }
  }
  // 미리 보기 방문(할당 없게 커널 하나에 한 벌)
  let curP: P | null = null, curB = 0
  const visit = (k: number, f: number, id: number, pitch: number, vel: number) => {
    const p = curP!
    if (id < 0 || p.preN >= PRE) return // 짝을 못 맞출 사건은 미리 보내지 않음(그 프레임에 예전 길)
    const off = f - curB
    if (k === 3) deliverOn(p, id, pitch, vel, off); else deliverOff(p, id, off)
    p.preK[p.preN] = k; p.preId[p.preN] = id; p.preN++
  }
  function process(p: P, L: Float32Array, R: Float32Array, o: number, n: number, tr?: { frame0: number; ahead?: PdAhead }) {
    if (!p.eng || !p.eng.ok) { for (let i = 0; i < n; i++) { L[o + i] = 0; R[o + i] = 0 } return }
    for (let i = 0; i < n; i++) {
      if (p.at >= BLOCK) {
        if (p.want !== null && p.gain <= 0) swap(p)
        if (p.building !== null) buildSlice(p)
        if (tr && tr.ahead) { curP = p; curB = tr.frame0 + i; tr.ahead(curB, curB + BLOCK, visit); curP = null }
        const v = p.eng.render(BLOCK); p.buf.set(v); p.at = 0
      }
      const g = p.gain
      L[o + i] = p.buf[p.at * 2]! * g; R[o + i] = p.buf[p.at * 2 + 1]! * g; p.at++
      if (p.want !== null || p.building !== null) { if (g > 0) p.gain = Math.max(0, g - 1 / PD_FADE) } else if (g < 1) p.gain = Math.min(1, g + 1 / PD_FADE)
    }
  }
  /** 앱 → Pd: { send: 이름, v: 수 } 또는 { fudi: 글 } (FUDI는 MCP 실시간 짓기 — 작품 글은 앱이 따로 갱신해 다음 build가 같은 상태를 다시 짓는다) */
  function message(p: P, m: any): boolean {
    if (!p.eng || !m || typeof m !== 'object') return false
    if (typeof m.send === 'string' && typeof m.v === 'number' && Number.isFinite(m.v)) return p.eng.send(m.send, m.v)
    return false
  }
  /** Pd → 앱: 듣는 [s cw_out_…]에서 온 마지막 값들(없으면 null) */
  function outputs(p: P): Record<string, number> | null {
    if (!p.eng) return null
    const o = p.eng.take(); return Object.keys(o).length ? o : null
  }
  const held = (p: P) => { let c = 0; for (let i = 0; i < PD_VOICES; i++) if (p.vId[i]! >= 0) c++; return c }
  return {
    build, noteOn, noteOff, stop, process, message, outputs,
    refreshSample() {}, setProbe() {}, readProbe: () => [] as number[], active: held, paramOf: () => NaN,
    status: (p: P) => (p.eng ? (p.eng.ok ? 'ok' : `error: ${p.eng.error}`) : p.waiting ? 'waiting-wasm' : 'none'),
    /** 마지막 다시 짓기·이어 짓기를 받지 못한 이유(없으면 '') */
    note: (p: P) => p.note,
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
  }
}
