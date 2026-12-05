/**
 * I119-A 실측(이 VM에서 가능한 구간만 — TD·Max·Windows 실앱은 PC 확인 몫, USER_ACTION_QUEUE):
 *  1) 내장 Blender: 진짜 bpy 사이드카(integrations/blender_sidecar.py --stdio) — 노브 하나(GN 그룹 입력 Spread)를 바꾸는 edit(stamp) + evaluate(stamp).
 *     단계: 호스트 송신(app) → 사이드카 받음·적용(되읽기)·평가 끝(ext:blender-sidecar) → 호스트 답 받음(app).
 *     같은 시계 구간 = 실측 · 다른 시계 구간 = NTP 어긋남 추정(±RTT/2) · 전체(송신→답)는 앱 시계 실측.
 *  2) 내장 Pd: 진짜 libpd wasm 커널 — [r] → 출력 표본(표본 시계 실측, loop/pd-latency.ts).
 *  3) loopback: 앱 OSC 인코더(desktop/connections-seq.cjs encodeSeqOsc)로 만든 진짜 UDP 패킷 → 127.0.0.1 받는 소켓(OS loopback)
 *     · FUDI 한 줄 TCP loopback. 같은 프로세스 시계 실측. **TD·Max·외부 Pd는 아님**(받는 쪽이 우리 시험 소켓).
 * 실행: cd app && node tools/latency-measure.ts [--out ../docs/working/evidence/I119-20261122/measurements.json] [--n 60]
 */
import { spawn } from 'node:child_process'
import { createInterface } from 'node:readline'
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir, cpus } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { createRequire } from 'node:module'
import dgram from 'node:dgram'
import net from 'node:net'
import { EventLedger, OffsetFilter, spans, endToEnd, stats, type Mark, type Span } from '../src/loop/latency-events.ts'
import { measurePdLatency } from '../src/loop/pd-latency.ts'

const HERE = dirname(fileURLToPath(import.meta.url)), ROOT = join(HERE, '..', '..')
const require = createRequire(import.meta.url)
const arg = (k: string) => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : undefined }
const N = Number(arg('--n') ?? 60)
const now = () => performance.now()

async function blender() {
  const tmp = mkdtempSync(join(tmpdir(), 'cw-i119-')), copy = join(tmp, 'copy.blend')
  copyFileSync(join(ROOT, 'app', 'e2e', 'assets', 'blend', 'gn-a.blend'), copy)
  const py = process.env.CW_BPY_PYTHON ?? 'python3'
  const child = spawn(py, [join(ROOT, 'integrations', 'blender_sidecar.py'), '--stdio'], { stdio: ['pipe', 'pipe', 'inherit'] })
  const waiting = new Map<number, (r: Record<string, unknown>, at: number) => void>()
  let ready!: () => void; const isReady = new Promise<void>((r) => { ready = r })
  createInterface({ input: child.stdout! }).on('line', (l) => {
    const at = now()
    if (!l.startsWith('CWJ ')) return
    const j = JSON.parse(l.slice(4)) as Record<string, unknown>
    if (typeof j.note === 'string' && j.note.startsWith('ready')) { ready(); return }
    const f = waiting.get(j.id as number); if (f) { waiting.delete(j.id as number); f(j, at) }
  })
  await isReady
  let id = 10
  const gen = { work: 'i119', seq: 1 }
  const ask = (body: Record<string, unknown>) => new Promise<{ r: Record<string, unknown>; t0: number; t3: number }>((res) => {
    const n = ++id; const t0 = now(); waiting.set(n, (r, t3) => res({ r, t0, t3 })); child.stdin!.write(JSON.stringify({ ...body, id: n, gen }) + '\n')
  })
  await ask({ type: 'open', path: copy })
  const REF = { object: 'Branches', modifier: 'GeometryNodes', group: 'CW_Branches' }
  const off = new OffsetFilter('app', 'ext:blender-sidecar')
  const ledger = new EventLedger('shown')
  const rows: { spans: Span[]; total: Span | null }[] = []
  for (let i = 0; i < 5; i++) await ask({ type: 'evaluate', stamp: true, measures: ['area'] }) // 데우기
  for (let i = 0; i < N; i++) {
    const v = 0.1 + (i % 9) / 10, evId = `k${i}`
    const e = await ask({ type: 'edit', stamp: true, edits: [{ op: 'set-interface', ref: REF, input: 'Spread', value: v }] })
    const clk = e.r.clk as { recv: number; start: number; end: number }
    off.add(e.t0, clk.recv, clk.end, e.t3)
    const rb = (e.r.readback as { value: number }[] | undefined)?.[0]?.value
    const ev = await ask({ type: 'evaluate', stamp: true, measures: ['area'] })
    const c2 = ev.r.clk as { recv: number; start: number; end: number }
    off.add(ev.t0, c2.recv, c2.end, ev.t3)
    const area = (ev.r.measures as { name: string; value: number }[]).find((x) => x.name === 'area')?.value
    const X = 'ext:blender-sidecar'
    ledger.begin({ id: evId, gen: 'i119#1', route: 'app>embedded-blender' }, { stage: 'send', clock: 'app', ms: e.t0, evidence: 'sent' })
    const add = (mk: Mark) => ledger.mark('i119#1', evId, mk)
    add({ stage: 'recv', clock: X, ms: clk.recv, evidence: 'received' })
    if (typeof rb === 'number' && Math.abs(rb - v) < 1e-5) add({ stage: 'applied', clock: X, ms: e.r.appliedAt as number, evidence: 'readback' })
    if (typeof area === 'number') add({ stage: 'done', clock: X, ms: c2.end, evidence: 'observed', note: `area ${area.toFixed(4)}` })
    add({ stage: 'shown', clock: 'app', ms: ev.t3, evidence: 'observed' })
  }
  ledger.expire(Infinity, 0)
  const best = off.best()
  for (const e of ledger.list()) rows.push({ spans: spans(e.marks, best ? [best] : []), total: endToEnd(e.marks) })
  child.stdin!.write('{"type":"quit"}\n'); child.kill()
  const by = (f: string, t: string) => rows.map((r) => r.spans.find((s) => s.from === f && s.to === t)).filter((s): s is Span => !!s && s.ms !== null)
  const sum = (f: string, t: string) => { const xs = by(f, t); return { grade: xs[0]?.grade ?? 'unknown', errMs: xs.length ? Math.max(...xs.map((s) => s.errMs)) : null, ...stats(xs.map((s) => s.ms!)) } }
  return {
    what: '진짜 bpy 사이드카(내장 Blender) · GN 그룹 입력 Spread 한 번 바꾸고 평가 · 사건 하나 = edit(stamp)+evaluate(stamp)',
    offset: best, missing: ledger.missing, duplicates: ledger.duplicates, orphans: ledger.orphans,
    spans: { 'send→recv': sum('send', 'recv'), 'recv→applied': sum('recv', 'applied'), 'applied→done': sum('applied', 'done'), 'done→shown': sum('done', 'shown') },
    total: { grade: 'measured', ...stats(rows.map((r) => r.total?.ms ?? NaN)) },
  }
}

async function udpLoopback() {
  const { encodeSeqOsc } = require('../../desktop/connections-seq.cjs') as { encodeSeqOsc: (a: string, x: number[]) => Buffer }
  const rx = dgram.createSocket('udp4'), tx = dgram.createSocket('udp4')
  await new Promise<void>((r) => rx.bind(0, '127.0.0.1', () => r()))
  const port = (rx.address() as { port: number }).port
  const ledger = new EventLedger('recv')
  const sentAt = new Map<number, number>(), lat: number[] = []
  let dup = 0
  rx.on('message', (b) => {
    const at = now(), seq = Math.round(b.readFloatBE(b.length - 4))
    const t0 = sentAt.get(seq); if (t0 === undefined) return
    if (!ledger.mark('udp#1', `u${seq}`, { stage: 'recv', clock: 'app', ms: at, evidence: 'received' })) dup++
    else lat.push(at - t0)
  })
  for (let i = 0; i < N * 4; i++) {
    const p = encodeSeqOsc('/cw/seq/i119', [i]); const t0 = now(); sentAt.set(i, t0)
    ledger.begin({ id: `u${i}`, gen: 'udp#1', route: 'app>udp-loopback' }, { stage: 'send', clock: 'app', ms: t0, evidence: 'sent' })
    await new Promise<void>((r) => tx.send(p, port, '127.0.0.1', () => r()))
    await new Promise((r) => setTimeout(r, 2))
  }
  await new Promise((r) => setTimeout(r, 200))
  ledger.expire(Infinity, 0); rx.close(); tx.close()
  return { what: '앱 OSC 인코더로 만든 진짜 UDP 패킷 → 127.0.0.1 시험 소켓(OS loopback) · 같은 프로세스 시계 실측 · TD·Max 아님', missing: ledger.missing, duplicates: dup, ...stats(lat) }
}

async function tcpFudiLoopback() {
  const lat: number[] = []
  const sent = new Map<number, number>()
  const srv = net.createServer((s) => {
    let buf = ''
    s.on('data', (d) => { const at = now(); buf += d.toString('ascii'); let i; while ((i = buf.indexOf(';')) >= 0) { const line = buf.slice(0, i); buf = buf.slice(i + 1); const seq = Number(line.trim().split(/\s+/).pop()); const t0 = sent.get(seq); if (t0 !== undefined) lat.push(at - t0) } })
  })
  await new Promise<void>((r) => srv.listen(0, '127.0.0.1', () => r()))
  const port = (srv.address() as { port: number }).port
  const c = net.connect(port, '127.0.0.1'); c.setNoDelay(true)
  await new Promise<void>((r) => c.on('connect', () => r()))
  for (let i = 0; i < N * 4; i++) { sent.set(i, now()); c.write(`__send cw_i119 ${i};\n`); await new Promise((r) => setTimeout(r, 2)) }
  await new Promise((r) => setTimeout(r, 200))
  c.destroy(); srv.close()
  return { what: 'FUDI 한 줄(Pd MCP 다리와 같은 말) TCP 127.0.0.1 · Nagle 끔 · 같은 프로세스 시계 실측 · 외부 Pd 아님', missing: N * 4 - lat.length, ...stats(lat) }
}

async function main() {
  // oxlint-disable-next-line no-explicit-any
  const pdMod = new (globalThis as any).WebAssembly.Module(readFileSync(join(ROOT, 'app', 'src', 'worklets', 'pd', 'pd-lite.wasm'))) as object
  const out = {
    when: new Date().toISOString(), host: { cpus: cpus().length, node: process.version, platform: process.platform }, n: N,
    grade: 'VM 실측(진짜 bpy·진짜 libpd wasm·진짜 OS 소켓) — Windows·TD·Max·실기기 오디오 출력 아님. VM은 2코어이고 다른 작업이 함께 돎(부하 영향 있음)',
    blender: await blender(),
    pd: measurePdLatency(pdMod, { trials: N }),
    udp: await udpLoopback(),
    tcpFudi: await tcpFudiLoopback(),
  }
  const o = arg('--out')
  if (o) { mkdirSync(dirname(o), { recursive: true }); writeFileSync(o, JSON.stringify(out, null, 1) + '\n') }
  console.log(JSON.stringify(out, null, 1))
}
void main()
