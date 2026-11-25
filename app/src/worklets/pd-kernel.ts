/**
 * PD-LITE-01(사용자 11-19 22:13 "퓨어 데이터를 또 우리 프로그램에다가 그 결합을 시키는 거를 또 하자"): 'Pd' 트랙의 소리 커널.
 * engine/puredata-lite(Pure Data f009fd8 + libpd ba0dc63, BSD-3 — "Standard Improved BSD License")를 wasi-sdk로 빌드한 wasm을 돌린다.
 * 카디널 커널과 같은 모양(build·noteOn·noteOff·stop·process …) — withPd로 트랙마다 고른다: rack이 { engine: 'pd', patch }이면 이 커널.
 * 실시간(cw-music 처리기)과 WAV(music-render)가 같은 wasm·같은 함수 → 같은 소리. Pd는 64프레임 블록으로만 돌므로
 * 커널이 64프레임씩 미리 그려 두고(고정 칸 · 할당 없음) 호출 묶음 크기와 상관없이 같은 표본을 낸다.
 * 패치 = FUDI 글(Pd MCP가 보내는 것과 같은 말: obj·msg·floatatom·connect·clear …) — pd-canvas 하위 패치에 짓는다.
 * 음: 시퀀서 음마다 [r cw_pitch](MIDI 음높이) 다음 [r cw_vel](0..1 세기) 다음 [r cw_gate] 1, 놓으면 [r cw_gate] 0.
 * 인스턴스(= Pd 하나)는 build(그래프 교체 — 메시지 처리) 때만 만든다. 패치가 앞 패치에 글을 이어 붙인 것이면 그 나머지만 보내 상태를 잇는다.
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
  const e: PdEngine = {
    ok: x.pde_init(sampleRate) === 1, error: '',
    fudi(text) { const n = put(text); if (n < 0) { e.error = 'fudi: ASCII 글만 · 너무 김'; return -1 } return x.pde_fudi(n) as number },
    send(name, v) { const n = put(name); return n > 0 && x.pde_float(n, v) === 1 },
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
/** 카디널 커널과 같은 모양의 Pd 커널 */
export function pdKernel(SR: number, getModule: () => WasmModule | null) {
  type P = { engine: 'pd'; patch: string; eng: PdEngine | null; noteId: number; waiting: boolean; buf: Float32Array; at: number; heard: Set<string> }
  /** 패치에 있는 [s cw_out_…]·[send cw_out_…](같은 Pd 물체 — SEMPORT-05: Max에서 옮긴 패치는 send로 씀)를 모두 듣기(만든 뒤 · 이어 붙인 뒤 — 처리 전에 묶어야 첫 값부터 옴) */
  function hear(p: P) { if (!p.eng) return; for (const nm of p.patch.match(/\b(?:s|send) cw_out_[A-Za-z0-9_]+/g) ?? []) { const n = nm.slice(nm.indexOf('cw_out_')); if (!p.heard.has(n)) { p.heard.add(n); p.eng.listen(n) } } }
  function build(g: any, prev: P | null): P {
    if (prev && prev.eng && prev.patch === g.patch) return prev // 같은 패치: 상태 이어 씀
    if (prev && prev.eng && typeof g.patch === 'string' && g.patch.startsWith(prev.patch) && !/(^|\n)\s*clear\s*;/.test(g.patch.slice(prev.patch.length))) {
      prev.eng.fudi(g.patch.slice(prev.patch.length)); const q = { ...prev, patch: g.patch }; hear(q); return q // 이어 붙인 것만(MCP가 한 줄씩 짓는 길) — 소리 끊김 없음
    }
    const mod = getModule()
    const p: P = { engine: 'pd', patch: g.patch, eng: null, noteId: -1, waiting: !mod, buf: new Float32Array(BLOCK * 2), at: BLOCK, heard: new Set() }
    if (mod) { const eng = pdEngine(mod, SR); if (eng.ok) { eng.fudi(g.patch); eng.fudi('__dsp 1;') } p.eng = eng; hear(p) }
    return p
  }
  function noteOn(p: P, id: number, pitch: number, vel: number) { if (!p.eng) return; p.noteId = id; p.eng.send('cw_pitch', pitch); p.eng.send('cw_vel', Number.isFinite(vel) ? Math.max(0, Math.min(1, vel)) : 1); p.eng.send('cw_gate', 1) }
  function noteOff(p: P, id: number) { if (!p.eng || id !== p.noteId) return; p.noteId = -1; p.eng.send('cw_gate', 0) }
  function stop(p: P) { if (!p.eng) return; p.noteId = -1; p.eng.send('cw_gate', 0) }
  function process(p: P, L: Float32Array, R: Float32Array, o: number, n: number) {
    if (!p.eng || !p.eng.ok) { for (let i = 0; i < n; i++) { L[o + i] = 0; R[o + i] = 0 } return }
    for (let i = 0; i < n; i++) {
      if (p.at >= BLOCK) { const v = p.eng.render(BLOCK); p.buf.set(v); p.at = 0 }
      L[o + i] = p.buf[p.at * 2]!; R[o + i] = p.buf[p.at * 2 + 1]!; p.at++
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
  return {
    build, noteOn, noteOff, stop, process, message, outputs,
    refreshSample() {}, setProbe() {}, readProbe: () => [] as number[], active: (p: P) => (p.noteId >= 0 ? 1 : 0), paramOf: () => NaN,
    status: (p: P) => (p.eng ? (p.eng.ok ? 'ok' : `error: ${p.eng.error}`) : p.waiting ? 'waiting-wasm' : 'none'),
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
    process: (r: any, L: Float32Array, R: Float32Array, o: number, n: number, tr: any) => (is(r) ? pk.process(r, L, R, o, n) : inner.process(r, L, R, o, n, tr)),
    setProbe: (r: any, p: any) => (is(r) ? undefined : inner.setProbe(r, p)),
    readProbe: (r: any) => (is(r) ? [] : inner.readProbe(r)),
    active: (r: any) => (is(r) ? pk.active(r) : inner.active(r)),
    paramOf: (r: any, id: string, name: string) => (is(r) ? NaN : inner.paramOf(r, id, name)),
    message: (r: any, m: any) => (is(r) ? pk.message(r, m) : inner.message ? inner.message(r, m) : false),
    outputs: (r: any) => (is(r) ? pk.outputs(r) : inner.outputs ? inner.outputs(r) : null),
  }
}
