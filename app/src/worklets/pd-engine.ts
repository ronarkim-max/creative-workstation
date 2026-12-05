/**
 * 앱 안 Pd wasm 인스턴스 하나(= Pd 하나) — pd-kernel.ts에서 옮김(RUE P3 독립 검토 1차 1: 크기 상한 때문에 · 내용 그대로).
 * pdEngineSteps: 만들기를 두 걸음으로(① wasm 인스턴스(첫 메모리 32 MB) ② C 초기화·pde_init) — 소리 스레드에서 한 처리기 부름에 한 걸음만 하려고
 * (worklets/pd-islands.ts 섬 준비). pdEngine = 두 걸음을 한 번에(예전 그대로).
 */
// oxlint-disable no-explicit-any
import type { WasmModule } from './cardinal-kernel.ts'
import { engineMsg, type EngineMsg } from './pd-msg.ts'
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
  /** FUDI 글을 처리(mcp_host.pd와 같은 뜻) → 처리한 메시지 수(<0 거절) */
  fudi(text: string): number
  /** text의 [from, to) 부분만 처리 — 잘라 낸 새 글을 만들지 않음(소리 스레드에서 나눠 짓기) */
  fudiRange(text: string, from: number, to: number): number
  /** [r 이름]에 수 하나 */
  send(name: string, v: number): boolean
  /** [r 이름]에 수 n개(1이면 수, 여럿이면 목록)를 frames 표본 뒤 Pd 논리 시간에(0 = 바로). 1 예약 · 2 칸이 차서 바로 · 0 받는 곳 없음 */
  at(name: string, n: number, a: number, b: number, c: number, frames: number): number
  /** 예약 시계 남은 칸(예전 wasm은 0 — 미리 보내지 않음) */
  atFree(): number
  /** pd-canvas 상자를 앞에서부터 n개 지움 → 1 더 있음 · 0 다 지움 · −1 캔버스 없음(예전 wasm: 'clear' 한 번 → 0) */
  clearSome(n: number): number
  /** [s 이름]으로 나오는 수를 받기 시작 */
  listen(name: string): boolean
  /** 받은 수들(이름 → 마지막 값), 비움 */
  take(): Record<string, number>
  /** 64의 배수 n 프레임 → 출력 채널 수만큼 교차한 보기(처음은 스테레오 · 다음 호출까지만 유효) */
  render(n: number): Float32Array
  /** RUE P1-io: [adc~] 입력 수 · [dac~] 출력 수(2..8)를 바꿈(Pd가 DSP를 다시 짬 — 그리기 밖에서만) → 됐나(예전 wasm·범위 밖이면 false) */
  io(nin: number, nout: number): boolean
  /** 지금 출력 채널 수(처음 2) */
  readonly nout: number
  /** 다음 render가 읽는 입력 칸(입력 채널 수만큼 교차 · 64프레임 블록이면 앞 64 × 입력 수) — 예전 wasm은 빈 배열 */
  input(): Float32Array
  /** D1 3차: 지운 숨은 엔진 상태 수(host 안 사용자 캔버스 밖 것·주인 없는 맨 위 캔버스) · 막은 'pd' 전역 명령 수 — 예전 wasm은 0 */
  hidden(): { swept: number; blocked: number; reset: number }
  /** pd-canvas 구조 JSON 글 */
  graph(): string
  /** Pd 인쇄 글(오류 포함), 비움 */
  log(): string
  /** RUE P1-msg: [r 이름]에 symbol·list·bang·anything(pd-msg.ts) · 남은 예약 칸 · 다음 그리기 첫 프레임 · 쌓인 사건 비움 · Pd 할당 수(시험) */
  msg: EngineMsg['msg']; msgFree: EngineMsg['msgFree']; frame: EngineMsg['frame']; allocs: EngineMsg['allocs']
  /** 사건 읽기 손잡이(pd-msg engineMsg 그대로) */ M: EngineMsg
}

const cstr = (mem: any, p: number, n: number) => { const m = new Uint8Array(mem.buffer, p, n); let s = ''; for (let i = 0; i < n; i++) s += String.fromCharCode(m[i]!); return s }

/** wasm 인스턴스 하나 = Pd 하나(트랙 하나) */
export function pdEngine(mod: WasmModule, sampleRate: number): PdEngine { const st = pdEngineSteps(mod, sampleRate); st.step(); return st.step()! }
/** 두 걸음: 첫 step() = 인스턴스 만들기(null) · 둘째 step() = 초기화 → 엔진 */
export function pdEngineSteps(mod: WasmModule, sampleRate: number) {
  let memory: any = null, inst: any = null
  return { step(): PdEngine | null {
    if (!inst) { inst = new WA.Instance(mod, { wasi_snapshot_preview1: wasiStubs(() => memory) }); memory = inst.exports.memory; return null }
    return finish(inst, sampleRate)
  } }
}
function finish(inst: any, sampleRate: number): PdEngine {
  const memory: any = inst.exports.memory
  const x = inst.exports
  x._initialize()
  const max = x.pde_maxframes() as number, cap = x.pde_inbuf_size() as number
  // 메모리 보기는 한 번 만들고 메모리가 자랄 때만 다시(검토 ⑧ — 부를 때마다 새 배열을 만들지 않음)
  const maxch = x.pde_maxch ? (x.pde_maxch() as number) : 2 // RUE P1-io: 다채널 칸(예전 wasm은 스테레오만)
  let inb = new Uint8Array(memory.buffer, x.pde_inbuf(), cap), out = new Float32Array(memory.buffer, x.pde_outbuf(), max * maxch), outN = 0, outV = out, nout = 2
  let args = x.pde_argbuf ? new Float32Array(memory.buffer, x.pde_argbuf(), 8) : null
  let ain = x.pde_audioin ? new Float32Array(memory.buffer, x.pde_audioin(), max * maxch) : new Float32Array(0)
  const fresh = () => { if (inb.buffer !== memory.buffer) { inb = new Uint8Array(memory.buffer, x.pde_inbuf(), cap); out = new Float32Array(memory.buffer, x.pde_outbuf(), max * maxch); outN = 0; if (args) args = new Float32Array(memory.buffer, x.pde_argbuf(), 8); if (x.pde_audioin) ain = new Float32Array(memory.buffer, x.pde_audioin(), max * maxch) } }
  /** text[from, to)를 입력 칸에 바로 씀(처리기 범위에는 TextEncoder가 없음 — FUDI는 ASCII만, pdProblems가 검사) → 길이 · 못 쓰면 −1 */
  const put = (t: string, from: number, to: number) => {
    const n = to - from; if (n < 0 || n >= cap) return -1
    fresh()
    for (let i = 0; i < n; i++) { const c = t.charCodeAt(from + i); if (c > 0x7e) return -1; inb[i] = c }
    return n
  }
  const NOT_ASCII = 'fudi: ASCII 글만 · 너무 김'
  const M = engineMsg(x, () => memory, () => { fresh(); return inb })
  const e: PdEngine = {
    msg: M.msg, msgFree: M.msgFree, frame: M.frame, allocs: M.allocs, M,
    ok: x.pde_init(sampleRate) === 1, error: '',
    fudi(text) { return e.fudiRange(text, 0, text.length) },
    hidden: () => ({ swept: x.pde_hidden_swept ? (x.pde_hidden_swept() as number) : 0, blocked: x.pde_pd_blocked ? (x.pde_pd_blocked() as number) : 0, reset: x.pde_globals_reset_count ? (x.pde_globals_reset_count() as number) : 0 }),
    fudiRange(text, from, to) { const n = put(text, from, to); if (n < 0) { e.error = NOT_ASCII; return -1 } return x.pde_fudi(n) as number },
    send(name, v) { const n = put(name, 0, name.length); return n > 0 && x.pde_float(n, v) === 1 },
    at(name, n, a, b, c, frames) {
      if (!x.pde_at) return e.send(name, a) ? 1 : 0 // 예전 wasm(pde_at 없음): 바로, 수 하나만
      const k = put(name, 0, name.length); if (k <= 0) return 0
      args![0] = a; args![1] = b; args![2] = c
      return x.pde_at(k, n, frames) as number
    },
    atFree: () => (x.pde_at_free ? (x.pde_at_free() as number) : 0), // 예전 wasm(칸 수를 모름): 0 → 미리 보내지 않음(예전처럼 다음 블록 처음 · 늦음으로 셈) — 순서를 깨지 않는 쪽
    clearSome(n) { if (x.pde_clear_some) return x.pde_clear_some(n) as number; e.fudi('clear;'); return 0 },
    listen(name) { const n = put(name, 0, name.length); return n > 0 && x.pde_listen(n) === 1 },
    take() { const n = x.pde_take() as number, o: Record<string, number> = {}; if (n <= 0) return o; for (const l of cstr(memory, x.pde_replybuf(), n).split('\n')) { const i = l.lastIndexOf(' '); if (i > 0) o[l.slice(0, i)] = Number(l.slice(i + 1)) } return o },
    render(n) { x.pde_render(n); fresh(); if (outN !== n * nout) { outN = n * nout; outV = out.subarray(0, outN) } return outV },
    io(nin, no) { if (!x.pde_io || x.pde_io(nin, no) !== 1) return false; if (no !== nout) { nout = no; outN = 0 } return true },
    get nout() { return nout },
    input() { fresh(); return ain },
    graph() { const n = x.pde_graph() as number; return n > 0 ? cstr(memory, x.pde_replybuf(), n) : '' },
    log() { const n = x.pde_takelog() as number; return n > 0 ? cstr(memory, x.pde_replybuf(), n) : '' },
  }
  if (!e.ok) e.error = 'pd init failed'
  return e
}

