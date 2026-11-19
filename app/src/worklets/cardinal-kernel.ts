/**
 * CARDINAL-WASM-01: 카디널 엔진 트랙의 소리 커널 — engine/cardinal-lite(Rack 엔진 + Fundamental 모듈, GPL-3.0-or-later)를 wasi-sdk로 빌드한 wasm을 돌린다.
 * 랙 커널(rack-dsp.ts)과 같은 모양(build·noteOn·noteOff·stop·process …)이라 music-dsp는 손대지 않고 withCardinal로 트랙마다 고른다:
 * 그래프 트랙의 rack이 { engine: 'cardinal', patch }이면 이 커널, 아니면 원래 랙 커널.
 * 실시간(cw-music 처리기)과 WAV(music-render)가 같은 wasm·같은 함수 → 같은 소리. 블록 크기는 호출 묶음일 뿐(엔진이 프레임마다 같은 일).
 * wasm 모듈은 밖에서 받는다(getModule) — 처리기는 메시지로 받은 WebAssembly.Module, WAV·시험은 같은 파일 바이트를 컴파일한 것.
 * 실시간 안전: process 안에서 새 배열을 만들지 않음(wasm 메모리의 고정 출력 칸을 미리 잡은 보기로 읽음). 인스턴스는 build(그래프 교체 — 메시지 처리) 때만.
 * 모노 음(마지막 음 우선): 0번 모듈(시퀀서 자리) 게이트 10V · V/oct = (음높이 − 60)/12 (0V = C4). 세기는 아직 안 씀(ASSUMPTION CARDINAL-VEL).
 */
// oxlint-disable no-explicit-any
/** 처리기 범위의 형식 라이브러리에는 WebAssembly가 없어 여기서만 느슨하게 씀(모듈은 불투명한 값) */
export type WasmModule = object
const WA = (globalThis as any).WebAssembly
const WASI_ERRNO_BADF = 8, WASI_ERRNO_NOSYS = 52

function wasiStubs(mem: () => any) {
  const u32 = (p: number, v: number) => new DataView(mem().buffer).setUint32(p, v, true)
  return {
    environ_sizes_get: (c: number, s: number) => { u32(c, 0); u32(s, 0); return 0 },
    environ_get: () => 0,
    clock_time_get: (_id: number, _prec: bigint, out: number) => { new DataView(mem().buffer).setBigUint64(out, 0n, true); return 0 }, // 결정적: 시계 0
    fd_close: () => 0,
    fd_prestat_get: () => WASI_ERRNO_BADF,
    fd_prestat_dir_name: () => WASI_ERRNO_BADF,
    fd_seek: () => WASI_ERRNO_NOSYS,
    fd_write: (_fd: number, iovs: number, n: number, written: number) => { const d = new DataView(mem().buffer); let t = 0; for (let i = 0; i < n; i++) t += d.getUint32(iovs + i * 8 + 4, true); d.setUint32(written, t, true); return 0 },
    proc_exit: (c: number) => { throw new Error(`cardinal wasm exit ${c}`) },
  }
}

export interface CardinalEngine {
  ok: boolean; error: string; patch: string
  load(patch: string): boolean
  note(gate: number, voct: number): void
  param(id: number, i: number, v: number): boolean
  /** n 프레임(최대 cl_max)을 그려 고정 출력 칸 보기를 돌려줌 */
  render(n: number): Float32Array
  frame(): number
}

/** wasm 인스턴스 하나 = 엔진 하나(트랙 하나) */
export function cardinalEngine(mod: WasmModule, sampleRate: number): CardinalEngine {
  let memory: any = null
  const inst = new WA.Instance(mod, { wasi_snapshot_preview1: wasiStubs(() => memory) })
  const x = inst.exports
  memory = x.memory
  x._initialize()
  const max = x.cl_max() as number
  let outView = new Float32Array(memory.buffer, x.cl_out(), max)
  const view = (n: number) => { if (outView.buffer !== memory.buffer) outView = new Float32Array(memory.buffer, x.cl_out(), max); return n === max ? outView : outView.subarray(0, n) }
  const e: CardinalEngine = {
    ok: false, error: 'not loaded', patch: '',
    load(patch: string) {
      const text = `rate ${sampleRate}\n${patch}\n`, bytes = new Uint8Array(text.length) // 처리기 범위에는 TextEncoder가 없음 — 패치 글은 ASCII(cardinalProblems가 검사)
      for (let i = 0; i < text.length; i++) bytes[i] = text.charCodeAt(i) & 0x7f
      if (bytes.length >= x.cl_buf_size()) { e.ok = false; e.error = 'patch too long'; return false }
      new Uint8Array(memory.buffer, x.cl_buf(), bytes.length).set(bytes)
      e.ok = x.cl_load(bytes.length) === 1; e.patch = patch
      if (!e.ok) { const p = x.cl_error() as number, m = new Uint8Array(memory.buffer, p); let k = 0; while (m[k] && k < 255) k++; e.error = String.fromCharCode(...m.subarray(0, k)) } else e.error = ''
      return e.ok
    },
    note(gate, voct) { if (e.ok) x.cl_note(x.cl_frame(), gate, voct) },
    param(id, i, v) { return e.ok && x.cl_param(id, i, v) === 1 },
    render(n) { x.cl_render(n); return view(n) },
    frame() { return x.cl_frame() as number },
  }
  return e
}

/** 랙 커널과 같은 모양의 카디널 커널 */
export function cardinalKernel(SR: number, getModule: () => WasmModule | null) {
  type Card = { engine: 'cardinal'; patch: string; eng: CardinalEngine | null; noteId: number; voices: number; waiting: boolean; voct: number }
  function build(g: any, prev: Card | null): Card {
    if (prev && prev.engine === 'cardinal' && prev.patch === g.patch && prev.eng) return prev // 같은 패치: 상태(소리·엔벨로프) 이어 씀
    const mod = getModule()
    const c: Card = { engine: 'cardinal', patch: g.patch, eng: null, noteId: -1, voices: 0, waiting: !mod, voct: 0 }
    if (mod) { const eng = cardinalEngine(mod, SR); eng.load(g.patch); c.eng = eng }
    return c
  }
  function noteOn(c: Card, id: number, pitch: number) { if (!c.eng) return; c.noteId = id; c.voices = 1; c.voct = (pitch - 60) / 12; c.eng.note(10, c.voct) }
  function noteOff(c: Card, id: number) { if (!c.eng || id !== c.noteId) return; c.noteId = -1; c.eng.note(0, c.voct) } // 놓을 때 음높이는 그대로(릴리스 동안 음이 바뀌지 않게)
  function stop(c: Card) { if (!c.eng) return; c.noteId = -1; c.voices = 0; c.eng.note(0, c.voct) }
  const MAX = 8192
  function process(c: Card, L: Float32Array, R: Float32Array, o: number, n: number) {
    if (!c.eng || !c.eng.ok) { for (let i = 0; i < n; i++) { L[o + i] = 0; R[o + i] = 0 } return }
    for (let done = 0; done < n;) {
      const k = Math.min(MAX, n - done), v = c.eng.render(k)
      for (let i = 0; i < k; i++) { const s = v[i]!; L[o + done + i] = s; R[o + done + i] = s }
      done += k
    }
  }
  return {
    build, noteOn, noteOff, stop, process,
    refreshSample() {}, setProbe() {}, readProbe: () => [] as number[], active: (c: Card) => (c.noteId >= 0 ? 1 : 0), paramOf: () => NaN,
    status: (c: Card) => (c.eng ? (c.eng.ok ? 'ok' : `error: ${c.eng.error}`) : c.waiting ? 'waiting-wasm' : 'none'),
  }
}

/** 트랙마다 고르기: rack 스펙이 engine 'cardinal'이면 카디널 커널, 아니면 원래 랙 커널. 이 둘 밖의 동작은 원래 랙 커널 그대로. */
export function withCardinal(rk: any, ck: ReturnType<typeof cardinalKernel>) {
  const is = (r: any) => !!r && r.engine === 'cardinal'
  return {
    build: (g: any, prev: any, sampleOf: any) => (g && g.engine === 'cardinal' ? ck.build(g, is(prev) ? prev : null) : rk.build(g, is(prev) ? null : prev, sampleOf)),
    refreshSample: (r: any, id: string, s: any) => (is(r) ? undefined : rk.refreshSample(r, id, s)),
    noteOn: (r: any, id: number, p: number, v: number) => (is(r) ? ck.noteOn(r, id, p) : rk.noteOn(r, id, p, v)),
    noteOff: (r: any, id: number) => (is(r) ? ck.noteOff(r, id) : rk.noteOff(r, id)),
    stop: (r: any) => (is(r) ? ck.stop(r) : rk.stop(r)),
    process: (r: any, L: Float32Array, R: Float32Array, o: number, n: number, tr: any) => (is(r) ? ck.process(r, L, R, o, n) : rk.process(r, L, R, o, n, tr)),
    setProbe: (r: any, p: any) => (is(r) ? undefined : rk.setProbe(r, p)),
    readProbe: (r: any) => (is(r) ? [] : rk.readProbe(r)),
    active: (r: any) => (is(r) ? ck.active(r) : rk.active(r)),
    paramOf: (r: any, id: string, name: string) => (is(r) ? NaN : rk.paramOf(r, id, name)),
  }
}
