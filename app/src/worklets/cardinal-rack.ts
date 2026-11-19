/**
 * CARDINAL-RACK-01(사용자 11-19 22:12 "우리가 만들어뒀던 모듈이 완전히 카디널 기반으로 만들어져야 돼"): 랙 트랙의 소리 커널.
 * 우리 랙 모듈 36종을 Rack 엔진 모듈(engine/cardinal-lite/cw_*.cpp, rack::engine::Module을 이음)로 다시 만든 것을 cardinal-lite.wasm 안에서 돌린다.
 * 모양은 예전 JS 랙 커널(rack-dsp.ts rackKernel)과 같다(build · refreshSample · noteOn · noteOff · stop · process · setProbe · readProbe · active · paramOf) —
 * music-dsp는 손대지 않고 withCardinal이 랙 트랙을 여기로 보낸다. 예전 JS 커널은 비교 기준으로만 남는다(cardinal-rack.test.ts).
 * 실시간 안전: process 안에서 새 배열을 만들지 않음(wasm 메모리의 고정 출력 칸을 build 때 잡은 보기로 읽음). 인스턴스는 처음 build 때 하나(트랙 하나).
 * 그래프 글: engine/cardinal-lite/cw_host.cpp 머리 주석의 줄 문법. ID는 encodeURIComponent로 빈칸 없이(처리기 범위에 TextEncoder가 없어 ASCII만 보냄).
 */
// oxlint-disable no-explicit-any
import type { WasmModule } from './cardinal-kernel.ts'
const WA = (globalThis as any).WebAssembly
const WASI_ERRNO_BADF = 8, WASI_ERRNO_NOSYS = 52

function wasiStubs(mem: () => any) {
  const u32 = (p: number, v: number) => new DataView(mem().buffer).setUint32(p, v, true)
  return {
    environ_sizes_get: (c: number, s: number) => { u32(c, 0); u32(s, 0); return 0 },
    environ_get: () => 0,
    clock_time_get: (_id: number, _prec: bigint, out: number) => { new DataView(mem().buffer).setBigUint64(out, 0n, true); return 0 },
    fd_close: () => 0,
    fd_prestat_get: () => WASI_ERRNO_BADF,
    fd_prestat_dir_name: () => WASI_ERRNO_BADF,
    fd_seek: () => WASI_ERRNO_NOSYS,
    fd_write: (_fd: number, iovs: number, n: number, written: number) => { const d = new DataView(mem().buffer); let t = 0; for (let i = 0; i < n; i++) t += d.getUint32(iovs + i * 8 + 4, true); d.setUint32(written, t, true); return 0 },
    proc_exit: (c: number) => { throw new Error(`cardinal wasm exit ${c}`) },
  }
}

/** 예전 커널과 같은 씨앗(모듈 ID의 FNV-1a) — 무작위 모듈이 같은 수열을 냄 */
export function seedOf(str: string) { let h = 2166136261; for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619) } return h >>> 0 }
const tok = (s: string) => 'i' + encodeURIComponent(s).replace(/[^\x21-\x7e]/g, '_')
const num = (x: number) => String(x)
const bits = (a: boolean[]) => `${a.length} ${a.map((b) => (b ? 1 : 0)).join(' ')}`
const nums = (a: number[]) => `${a.length} ${a.map(num).join(' ')}`
/** 값·단자 이름은 그대로(정의의 ASCII 이름 — 모듈 코드가 이 이름으로 찾음). 빈칸·비ASCII만 바꿈 */
const word = (s: string) => (s ? s.replace(/[^\x21-\x7e]/g, '_') : '_')
const strs = (a: string[]) => `${a.length} ${a.map(word).join(' ')}`
const namesOf = (ix: Record<string, number>, k: number) => { const out = new Array<string>(k).fill('_'); for (const key of Object.keys(ix)) { const i = ix[key]!; if (i >= 0 && i < k) out[i] = key } return out }

/** EngineRack(loop/music-graph.ts engineRack) → 그래프 글. 샘플 ID → 칸 번호는 slotOf가 정함 */
export function rackText(g: any, slotOf: (id: string) => number): string {
  const L: string[] = []
  for (const m of g.mods) {
    const nin = m.nin | 0, nout = m.nout | 0
    L.push(`mod ${tok(m.id)} ${tok(m.type).slice(1)} ${m.bypass ? 1 : 0} ${nin} ${nout} ${m.members | 0} ${seedOf(m.id)} ${m.sample ? slotOf(m.sample) : -1}`)
    L.push(`names ${strs(m.names)}`, `p ${nums(m.p)}`, `con ${bits(m.con)}`, `outcon ${bits(m.outCon)}`, `bus ${nums(m.bus)}`, `stin ${bits(m.stIn ?? [])}`, `stout ${bits(m.stOut ?? [])}`)
    L.push(`inn ${strs(namesOf(m.inIx ?? {}, nin))}`, `outn ${strs(namesOf(m.outIx ?? {}, nout))}`)
  }
  for (const c of g.cables) L.push(`cable ${tok(c.id)} ${c.fm} ${c.fo} ${c.tm} ${c.ti} ${num(c.atten)} ${num(c.offset)} ${num(c.slew)} ${num(c.shape)} ${c.back ? 1 : 0}`)
  for (const e of g.maps ?? []) L.push(`map ${e.q} ${e.slot} ${e.tm} ${e.tp} ${num(e.lo)} ${num(e.hi)} ${e.log ? 1 : 0} ${e.int ? 1 : 0}`)
  L.push(`order ${nums(g.order)}`)
  return L.join('\n') + '\n'
}

interface CwRack {
  engine: 'cw-rack'; x: any; mem: any; ok: boolean; error: string; waiting: boolean
  outL: Float32Array; outR: Float32Array; probe: Float32Array; max: number
  ids: string[]; names: string[][]; slots: Map<string, number>; sent: Map<string, any>
}

/** 예전 랙 커널과 같은 모양의 카디널 랙 커널 */
export function cardinalRackKernel(SR: number, getModule: () => WasmModule | null) {
  function views(r: CwRack) {
    const b = r.mem.buffer
    if (r.outL.buffer !== b) { r.outL = new Float32Array(b, r.x.cr_out_l(), r.max); r.outR = new Float32Array(b, r.x.cr_out_r(), r.max); r.probe = new Float32Array(b, r.x.cr_probe(), 1024) }
  }
  function upload(r: CwRack, id: string, s: any) {
    const slot = r.slots.get(id); if (slot === undefined) return
    r.sent.set(id, s)
    if (!s || !s.ch || !s.ch.length) { r.x.cr_sample_alloc(slot, 1, 0, SR); r.x.cr_refresh_sample(slot); return }
    const nch = Math.min(2, s.ch.length), len = s.len | 0
    if (r.x.cr_sample_alloc(slot, nch, len, s.rate) !== 1) return
    for (let c = 0; c < nch; c++) { const p = r.x.cr_sample_ptr(slot, c); if (p) new Float32Array(r.mem.buffer, p, len).set(s.ch[c].subarray ? s.ch[c].subarray(0, len) : s.ch[c]) }
    r.x.cr_refresh_sample(slot)
  }
  function fresh(): CwRack | null {
    const mod = getModule(); if (!mod) return null
    let memory: any = null
    const inst = new WA.Instance(mod, { wasi_snapshot_preview1: wasiStubs(() => memory) })
    const x = inst.exports; memory = x.memory; x._initialize()
    const max = x.cr_max() as number
    const r: CwRack = { engine: 'cw-rack', x, mem: memory, ok: false, error: 'not built', waiting: false, outL: new Float32Array(0), outR: new Float32Array(0), probe: new Float32Array(0), max, ids: [], names: [], slots: new Map(), sent: new Map() }
    views(r)
    return r
  }
  function build(g: any, prev: CwRack | null, sampleOf: (id: string) => any): any {
    const r = prev && prev.engine === 'cw-rack' && prev.x ? prev : fresh()
    if (!r) return { engine: 'cw-rack', x: null, ok: false, error: 'waiting-wasm', waiting: true, ids: [], names: [] }
    for (const m of g.mods) if (m.sample && !r.slots.has(m.sample)) r.slots.set(m.sample, r.slots.size)
    const text = rackText(g, (id) => r.slots.get(id)!)
    if (text.length >= r.x.cr_buf_size()) { r.ok = false; r.error = 'graph too long'; return r }
    for (const m of g.mods) if (m.sample) { const s = sampleOf(m.sample); if (r.sent.get(m.sample) !== s) upload(r, m.sample, s) }
    const buf = new Uint8Array(r.mem.buffer, r.x.cr_buf(), text.length)
    for (let i = 0; i < text.length; i++) buf[i] = text.charCodeAt(i) & 0x7f
    r.ok = r.x.cr_build(text.length, SR) === 1
    if (!r.ok) { const p = r.x.cr_error() as number, mm = new Uint8Array(r.mem.buffer, p); let k = 0; while (mm[k] && k < 255) k++; r.error = String.fromCharCode(...mm.subarray(0, k)) } else { r.error = ''; r.ids = g.mods.map((m: any) => m.id); r.names = g.mods.map((m: any) => m.names) }
    views(r)
    return r
  }
  const live = (r: any): r is CwRack => !!r && !!r.x && r.ok
  function process(r: any, L: Float32Array, R: Float32Array, o: number, n: number, tr: any) {
    if (!live(r)) { for (let i = 0; i < n; i++) { L[o + i] = 0; R[o + i] = 0 } return }
    for (let done = 0; done < n;) {
      const k = Math.min(r.max, n - done)
      r.x.cr_process(k, tr.beat0 + done * tr.dBeat, tr.dBeat, tr.bpm, tr.frame0 + done)
      views(r)
      L.set(r.outL.subarray(0, k), o + done); R.set(r.outR.subarray(0, k), o + done)
      done += k
    }
  }
  return {
    build, process,
    refreshSample: (r: any, id: string, s: any) => { if (r && r.x && r.slots && r.slots.has(id)) { upload(r, id, s); views(r) } },
    noteOn: (r: any, id: number, p: number, v: number) => { if (live(r)) r.x.cr_note_on(id, p, v) },
    noteOff: (r: any, id: number) => { if (live(r)) r.x.cr_note_off(id) },
    stop: (r: any) => { if (live(r)) r.x.cr_stop() },
    setProbe: (r: any, p: { m: number; side: number; port: number } | null) => { if (live(r)) r.x.cr_set_probe(p ? 1 : 0, p ? p.m : 0, p ? p.side : 0, p ? p.port : 0) },
    readProbe: (r: any): number[] => { if (!live(r)) return []; r.x.cr_read_probe(); views(r); return Array.from(r.probe) },
    active: (r: any) => (live(r) ? (r.x.cr_active() as number) : 0),
    paramOf: (r: any, id: string, name: string) => { if (!live(r)) return NaN; const mi = r.ids.indexOf(id), pi = mi >= 0 ? r.names[mi]!.indexOf(name) : -1; return mi >= 0 && pi >= 0 ? (r.x.cr_param_of(mi, pi) as number) : NaN },
    status: (r: any) => (r && r.x ? (r.ok ? 'ok' : `error: ${r.error}`) : 'waiting-wasm'),
  }
}
