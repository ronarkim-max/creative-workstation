/**
 * PD-MCP-PORT-01 6B — 오프라인 실행 틀: 패치 글 + 시간 → 진짜 Pd 엔진에서 블록 처리(실시간 아님, 결정적) → 출력 채널 + 프로브 신호.
 *
 * 두 엔진(같은 C: Pure Data f009fd8 + libpd ba0dc63 + engine/puredata-lite/pd_engine.c):
 *  - 'wasm'  : 앱이 실제로 쓰는 app/src/worklets/pd/pd-lite.wasm 을 Node에서 새 인스턴스로(읽기만 — 앱 오디오 스레드는 건드리지 않음).
 *              출력이 2채널뿐이라 프로브는 "프로브 2개당 한 번 더 그림": 사본에서 원래 dac~는 범위 밖 채널(999)로 보내 조용히 하고,
 *              프로브 탭을 dac~ 1·2 로. 엔진이 결정적이라(새 인스턴스·같은 글) 각 그림의 같은 지점 신호는 같다(시험이 확인).
 *  - 'native': pd-serve(engine/puredata-lite/build-serve.sh → /home/claude/pd-native/pd-serve)의 INTROSPECT 명령 — 조작 주인과 계측이
 *              한 바이너리(앞 integrations/pd-port/dsptest/native/dsptest_host.c의 계측을 옮김, 11-25 PD-INTEG).
 *              채널 = 2 + 프로브 수로 한 번에 그림 + 실제 DSP 정렬 순서 + 객체별 CPU(ns) + RSS.
 *              PD_DSPTEST_HOST에 옛 dsptest-host 경로를 주면 그 길(파일 인자)을 그대로 쓴다.
 * 오디오 스레드·네트워크와 무관한 시험 도구(오프라인).
 */
import { execFileSync } from 'node:child_process'
import { existsSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { pdEngine } from '../../src/worklets/pd-kernel.ts'
import { asciiPrep, parsePatch, toFudi, withProbeTaps, type PdCanvas, type Probe } from './patch.ts'

const HERE = dirname(fileURLToPath(import.meta.url))
/** PD_DSPTEST_WASM: 다른 wasm(예 승인된 External을 넣어 다시 지은 pd-lite-ext.wasm — integrations/pd-port/ext-build/ext-wasm.cjs)으로 시험 */
export const WASM_PATH = process.env.PD_DSPTEST_WASM ?? resolve(HERE, '../../src/worklets/pd/pd-lite.wasm')
export const PD_SERVE = process.env.PD_SERVE ?? '/home/claude/pd-native/pd-serve'
/** 옛 계측 주인(따로 바이너리) — 환경으로 주거나, pd-serve가 INTROSPECT를 모르는 옛 판일 때(다른 갈래가 같은 자리에 옛 판을 지은 경우) 있으면 */
const OLD_HOST = '/home/claude/pd-native-c/dsptest-host'
let serveCan: boolean | null = null
/** 이 pd-serve가 INTROSPECT를 아는가(한 번만 물어봄 — 약 10ms) */
function serveIntrospects(): boolean {
  if (serveCan !== null) return serveCan
  if (!existsSync(PD_SERVE)) return (serveCan = false)
  try { serveCan = execFileSync(PD_SERVE, [], { input: 'INTROSPECT 3\n0 2QUIT 0\n', stdio: ['pipe', 'pipe', 'pipe'] }).toString('latin1').includes('"engine":"pd-serve-instrumented"') } catch { serveCan = false }
  return serveCan
}
const legacyHost = () => process.env.PD_DSPTEST_HOST ?? (!serveIntrospects() && existsSync(OLD_HOST) ? OLD_HOST : undefined)
export const NATIVE_HOST = process.env.PD_DSPTEST_HOST ?? PD_SERVE

export interface RunOptions { seconds: number; sampleRate?: number; probes?: Probe[]; engine?: 'wasm' | 'native'; block?: number;
  /** 그리기 전에 보낼 FUDI(예: `__send freq 220;`) — 시간 0에 */ before?: string }
export interface NativeReport { engine: string; sr: number; block: number; nch: number; frames: number; chainSize: number; sortNs: number; renderNs: number; otherNs: number;
  rssKb: { start: number; afterPatch: number; afterRender: number }; timerOverheadNs: number; objects: { path: string; text: string; ns: number; calls: number }[]; dspOrder: string[]; log: string }
export interface RunResult { engine: 'wasm' | 'native'; sampleRate: number; frames: number; out: Float32Array[]; probes: Record<string, Float32Array>; log: string;
  graph?: { objects: { i: number; ok: number; text: string }[] }; native?: NativeReport; renders: number; ms: number; fudi: string
  /** 엔진에 넣기 전 ASCII 밖 글자를 U+XXXX로 바꾼 주석(원본 글은 그대로) */ commentsEscaped: { path: string; from: string; to: string }[] }

/** pd-serve 한 번 켜서 FUDI → INTROSPECT → QUIT (동기, 오프라인). 답 = 보고 JSON 한 줄 + float32 교차. */
export function introspectServe(fudi: string, seconds: number, nch: number, sr = 48000): { raw: Float32Array; rep: NativeReport } {
  const req = (c: string, b: string | Buffer) => { const buf = Buffer.isBuffer(b) ? b : Buffer.from(b); return Buffer.concat([Buffer.from(`${c} ${buf.length}\n`), buf]) }
  const input = Buffer.concat([req('FUDI', fudi), req('INTROSPECT', `${seconds} ${nch}`), req('QUIT', '')])
  const outb = execFileSync(PD_SERVE, [String(sr)], { input, maxBuffer: 1 << 30, stdio: ['pipe', 'pipe', 'pipe'] })
  const replies: { tag: string; body: Buffer }[] = []
  for (let at = 0; at < outb.length;) {
    const nl = outb.indexOf(10, at); const [tag, n] = outb.subarray(at, nl).toString().split(' '); const len = Number(n)
    replies.push({ tag: tag!, body: outb.subarray(nl + 1, nl + 1 + len) }); at = nl + 1 + len
  }
  const r = replies[2]
  if (!r || r.tag !== 'OK') throw new Error(`pd-serve INTROSPECT 실패: ${r?.body.toString() ?? replies.map((x) => x.tag).join(',')}`)
  const j = r.body.indexOf(10)
  const rep = JSON.parse(r.body.subarray(0, j).toString('utf8')) as NativeReport
  const bytes = r.body.subarray(j + 1); const raw = new Float32Array(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.length))
  return { raw, rep }
}

let pdxCan: boolean | null = null
/** 이 pd-serve가 D1 __pdx(.pd 레코드를 Pd 파일 읽기 길로)를 아는가 — 모르면 하위 패치를 옛 꼴(__send pd-이름)로 */
function servePdx(): boolean {
  if (pdxCan !== null) return pdxCan
  try { const { rep } = introspectServe('__pdx 1;\n#X obj 10 10 print pdx;\n__pdx 0;\n', 0.01, 2); pdxCan = !/no method for '__pdx'/.test(rep.log) } catch { pdxCan = false }
  return pdxCan
}
const nativeFudi = (t: PdCanvas) => toFudi(t, servePdx() ? 'pdx' : 'legacy')
let mod: object | null = null
// oxlint-disable-next-line no-explicit-any
const wasmModule = () => (mod ??= new (globalThis as any).WebAssembly.Module(readFileSync(WASM_PATH)) as object)

export const nativeAvailable = () => !!legacyHost() || serveIntrospects()

function drawWasm(fudi: string, frames: number, sr: number, block: number, before?: string) {
  const e = pdEngine(wasmModule(), sr)
  if (!e.ok) throw new Error('pd wasm init 실패')
  // fudi()가 −1이면(ASCII 밖 글자·너무 김) 패치가 하나도 안 지어진 것 — 조용한 무음 대신 오류(11-25 결함 4)
  const feed = (t: string, what: string) => { if (e.fudi(t) < 0) throw new Error(`pd wasm이 받지 않음: ${what}(${e.error || 'fudi −1'}) — 글자 ${t.length}자, ASCII 밖 ${[...t].filter((c) => c.charCodeAt(0) > 0x7e).length}자`) }
  feed(fudi, '패치 글'); if (before) feed(before, 'before 글'); feed('__dsp 1;', 'DSP 켜기')
  const L = new Float32Array(frames), R = new Float32Array(frames)
  for (let f = 0; f < frames; f += block) { const v = e.render(block); for (let i = 0; i < block; i++) { L[f + i] = v[i * 2]!; R[f + i] = v[i * 2 + 1]! } }
  return { L, R, log: e.log(), graph: e.graph() }
}

/** 패치 실행. patch = 앱 FUDI 글 또는 .pd 파일 글. 원본 글은 바뀌지 않는다(사본에만 탭). */
export function runPatch(patch: string | PdCanvas, o: RunOptions): RunResult {
  const t0 = performance.now()
  const sr = o.sampleRate ?? 48000, block = o.block ?? 64, engine = o.engine ?? 'wasm'
  const frames = Math.floor((o.seconds * sr) / block) * block
  const prep = asciiPrep(typeof patch === 'string' ? parsePatch(patch) : patch)
  const tree = prep.tree // 주석의 ASCII 밖 글자는 U+XXXX로 바꾼 사본(두 엔진 같은 글 → 비트 같음)
  if (engine === 'wasm' && prep.nonAsciiBoxes.length) {
    const b = prep.nonAsciiBoxes.slice(0, 3).map((x) => `${x.path} ${x.head} "${x.text}"`).join(' · ')
    throw new Error(`ASCII 밖 글자가 상자·메시지 글에 있음(앱 wasm Pd는 ASCII만 받음 — 뜻이 바뀌므로 바꾸지 않음): ${b}${prep.nonAsciiBoxes.length > 3 ? ` 외 ${prep.nonAsciiBoxes.length - 3}개` : ''}. ASCII 이름으로 바꾸거나 engine:'native'(pd-serve, UTF-8 받음)`)
  }
  const probes = o.probes ?? []
  const baseFudi = toFudi(tree)
  if (engine === 'native') {
    if (!nativeAvailable()) throw new Error(`계측 주인 없음: ${NATIVE_HOST} (integrations/pd-port/dsptest/native/build.sh)`)
    const nch = 2 + probes.length
    const fudi = nativeFudi(withProbeTaps(tree, probes, 3)) + (o.before ?? '')
    let raw: Float32Array, rep: NativeReport
    const LEGACY_HOST = legacyHost()
    if (LEGACY_HOST) {
      const dir = mkdtempSync(join(tmpdir(), 'pd-dsptest-'))
      writeFileSync(join(dir, 'p.fudi'), fudi)
      execFileSync(LEGACY_HOST, [join(dir, 'p.fudi'), String(frames / sr), join(dir, 'o.f32'), String(nch), join(dir, 'r.json'), String(sr)], { stdio: 'pipe' })
      raw = new Float32Array(readFileSync(join(dir, 'o.f32')).buffer.slice(0))
      rep = JSON.parse(readFileSync(join(dir, 'r.json'), 'utf8')) as NativeReport
    } else ({ raw, rep } = introspectServe(fudi, frames / sr, nch, sr))
    const n = rep.frames, ch = Array.from({ length: nch }, () => new Float32Array(n))
    for (let i = 0; i < n; i++) for (let c = 0; c < nch; c++) ch[c]![i] = raw[i * nch + c]!
    const pr: Record<string, Float32Array> = {}; probes.forEach((p, i) => { pr[p.id] = ch[2 + i]! })
    return { engine, sampleRate: sr, frames: n, out: [ch[0]!, ch[1]!], probes: pr, log: rep.log, native: rep, renders: 1, ms: performance.now() - t0, fudi, commentsEscaped: prep.commentsEscaped }
  }
  const main = drawWasm(baseFudi, frames, sr, block, o.before)
  const pr: Record<string, Float32Array> = {}; let renders = 1
  for (let i = 0; i < probes.length; i += 2) {
    const pair = probes.slice(i, i + 2)
    const r = drawWasm(toFudi(withProbeTaps(tree, pair, 1, true)), frames, sr, block, o.before); renders++
    pr[pair[0]!.id] = r.L; if (pair[1]) pr[pair[1].id] = r.R
  }
  // oxlint-disable-next-line no-explicit-any
  let graph: any; try { graph = JSON.parse(main.graph) } catch { graph = undefined }
  return { engine, sampleRate: sr, frames, out: [main.L, main.R], probes: pr, log: main.log, graph, renders, ms: performance.now() - t0, fudi: baseFudi, commentsEscaped: prep.commentsEscaped }
}
