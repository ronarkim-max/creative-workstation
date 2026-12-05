/**
 * TXN-GROUP-01 측정: 여섯 프로그램에 걸친 묶음 하나(TD·외부 Blender 다리·Live·Max·내장 Blender·우리 작품)를
 * 걸음 자리 × 실패 종류마다 실패를 주입해 돌리고, 끝난 뒤 **각 프로그램에서 실제로 다시 읽은 값**이 기대와 같은지 센다.
 *
 * 무엇이 진짜인가(evidence README에 그대로):
 *  - 내장 Blender: 진짜 bpy(Blender 5.3.0) 사이드카 프로세스, 관리 사본에 edit(expect CAS)·read.
 *  - 우리 작품: 진짜 DocumentStore(param.set).
 *  - TD·Blender 다리·Live·Max: 진짜 데스크톱 다리 코드(connections.cjs)와 진짜 다리 스크립트 + 진짜 TCP — 그러나 **프로그램은 가짜**
 *    (loopback_peer.py의 가짜 TD·가짜 bpy, 가짜 LiveAPI·가짜 Max 패치). 실제 TouchDesigner·Blender 앱·Ableton·Max 실행은 아니다.
 *  - 실패: "답 잃음"·"거절"은 앱 쪽에서 주입(그 프로그램은 실제로 받거나 안 받음). "사람이 그새 바꿈"은 진짜로 그 프로그램 값을
 *    expect 없이 바꿈 → 진짜 CAS가 거절. "앱 꺼짐"은 묶음 기록을 저장한 직후 예외로 멈추고 새 GroupStore(같은 저장소)가 recover.
 *
 * 실행: cd app && node tools/txn-measure-entry.ts [--out ../docs/working/evidence/TXN-20261118/measurements.json] [--quick]
 */
import { spawn, type ChildProcess } from 'node:child_process'
import { copyFileSync, mkdirSync, mkdtempSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { createInterface } from 'node:readline'
import { createDocumentStore, type DocumentStore } from '../src/model/history.ts'
import { createSeedProject } from '../src/model/seed.ts'
import { structureStores, type StructureSource } from '../src/loop/td-structure.ts'
import { documentPort, externalPort, GroupStore } from '../src/app/external-group.ts'
import type { Group, GroupStep, Ports, SendAnswer, StepEngine, StepPort } from '../src/loop/external-group.ts'

const HERE = dirname(fileURLToPath(import.meta.url)), ROOT = join(HERE, '..', '..')
const require = createRequire(import.meta.url)
type Wire = { setters: Record<'td' | 'blender' | 'live' | 'max', (e: object) => Promise<{ status: string; detail?: string }>>; live: { o: Record<string, Record<string, unknown>> }; max: { freq: { v: number } }; last: Record<string, { ops: { path: string; pars: { name: string; value: unknown }[] }[] }>; stop: () => Promise<void> }
const wireMod = require('./txn-wire.cjs') as { start: (on: (k: string, s: unknown) => void) => Promise<Wire> }

// ---------- 진짜 bpy 사이드카(대화형)
class Sidecar {
  private child: ChildProcess
  private waiting = new Map<number, (r: Record<string, unknown>) => void>()
  private ready: Promise<void>
  private n = 100
  readonly gen = { work: 'txn', seq: 1 }
  constructor(py: string) {
    this.child = spawn(py, [join(ROOT, 'integrations', 'blender_sidecar.py'), '--stdio'], { stdio: ['pipe', 'pipe', 'pipe'] })
    let ok: () => void; this.ready = new Promise((r) => { ok = r })
    createInterface({ input: this.child.stdout! }).on('line', (l) => {
      if (!l.startsWith('CWJ ')) return
      const j = JSON.parse(l.slice(4)) as Record<string, unknown>
      if (typeof j.note === 'string' && j.note.startsWith('ready')) { ok(); return }
      const f = this.waiting.get(j.id as number); if (f) { this.waiting.delete(j.id as number); f(j) }
    })
  }
  async ask(body: Record<string, unknown>): Promise<Record<string, unknown>> {
    await this.ready
    const id = ++this.n
    return new Promise((res) => { this.waiting.set(id, res); this.child.stdin!.write(JSON.stringify({ ...body, id, gen: this.gen }) + '\n') })
  }
  stop() { this.child.kill() }
}
const REF = { object: 'Branches', modifier: 'GeometryNodes', group: 'CW_Branches' }
async function spread(s: Sidecar): Promise<number | undefined> {
  const r = await s.ask({ type: 'read' }) as { scene?: { groups: { name: string; interface?: { name: string; dir: string; value?: number }[] }[] } }
  return r.scene?.groups.find((g) => g.name === 'CW_Branches')?.interface?.find((i) => i.name === 'Spread' && i.dir === 'in')?.value
}
function sidecarPort(s: Sidecar): StepPort {
  return {
    async send(step, forward) {
      const r = await s.ask({ type: 'edit', edits: [{ op: 'set-interface', ref: REF, input: 'Spread', value: forward ? step.after : step.before, expect: forward ? step.before : step.after }] }) as { ok: boolean; code?: string; error?: string }
      if (r.ok) return { status: 'applied' }
      const m = /\(now ([^,)]+)/.exec(r.error ?? '')
      return r.code === 'conflict' ? { status: 'conflict', detail: r.error, ...(m ? { now: Number(m[1]) } : {}) } : { status: 'refused', detail: r.error }
    },
    observe: () => spread(s),
  }
}

// ---------- 걸음
const ENGINE_STEPS: Record<StepEngine, Omit<GroupStep, 'id'>> = {
  td: { engine: 'td', label: 'TD look 해상도', where: { path: '/cw_probe/look', par: 'resolutionw' }, before: 1280, after: 800 },
  blender: { engine: 'blender', label: 'Blender 다리 Subdivision levels', where: { path: '/Cube.001/Subdivision', par: 'levels' }, before: 2, after: 3 },
  live: { engine: 'live', label: 'Live Filter Freq', where: { path: '/live/t0/d0', par: 'p1' }, before: 0.6, after: 0.9 },
  max: { engine: 'max', label: 'Max freq', where: { path: '/max/freq', par: 'value' }, before: 220, after: 330 },
  'embedded-blender': { engine: 'embedded-blender', label: '내장 Blender Spread', where: { input: 'Spread' }, before: 0.5, after: 0.9 },
  internal: { engine: 'internal', label: '작품 Rate', where: { nodeId: 'node-sensor-noise', paramId: 'rate' }, before: 0.5, after: 0.8 },
  // CM-03 Code Mode Blender 걸음: 이 측정의 ORDERS에는 없음(cm-write 시험이 따로 잼) — 형식만 채움
  'cm-blender': { engine: 'cm-blender', label: 'Code Mode Blender 물체 위치', where: { path: '/Cube', par: 'location' }, before: 0, after: 1 },
  'cm-ext': { engine: 'cm-ext', label: 'Code Mode Max·TD 물체', where: { runId: 'cmr_x' }, before: 'absent', after: 'present' },
}
const HUMAN: Record<StepEngine, number> = { td: 640, blender: 1, live: 0.3, max: 440, 'embedded-blender': 0.25, internal: 0.2, 'cm-blender': 0.5, 'cm-ext': 0.5 }
const ORDERS: StepEngine[][] = [['td', 'blender', 'live', 'max', 'embedded-blender', 'internal'], ['internal', 'embedded-blender', 'max', 'live', 'blender', 'td']]
const KINDS = ['refuse', 'human-before', 'lose-applied', 'lose-unsent', 'crash-sending', 'crash-in-flight', 'crash-rollback', 'human-during-rollback', 'undo-human', 'undo-lose'] as const
type Kind = typeof KINDS[number] | 'commit-undo' | 'real-refuse'

interface Rig { wire: Wire; side: Sidecar; store: DocumentStore; storage: Storage }
const rate = (st: DocumentStore) => (st.getSnapshot().document.composition.nodes['node-sensor-noise' as never] as unknown as { params: { id: string; base: number }[] }).params.find((p) => p.id === 'rate')!.base
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))
const near = (a: unknown, b: unknown) => typeof a === 'number' && typeof b === 'number' ? Math.abs(a - b) <= 1e-4 * Math.max(1, Math.abs(b)) : a === b

/** 그 프로그램에서 지금 값을 다시 읽음(외부 다리는 받은 최신 구조 — 기대값이 보일 때까지 최대 3초 기다리고, 아니면 그때 값) */
async function readNow(r: Rig, e: StepEngine, want?: unknown): Promise<unknown> {
  if (e === 'internal') return rate(r.store)
  if (e === 'embedded-blender') return spread(r.side)
  if (e === 'live') return r.wire.live.o['live_set tracks 0 devices 0 parameters 1']!.value
  if (e === 'max') return r.wire.max.freq.v
  const src = e as 'td' | 'blender', s = ENGINE_STEPS[e]
  const val = () => r.wire.last[src]?.ops.find((o) => o.path === s.where.path)?.pars.find((p) => p.name === s.where.par)?.value
  const end = Date.now() + 3000
  while (want !== undefined && !near(val(), want) && Date.now() < end) await sleep(40)
  return val()
}
/** 사람이 바꾼 값이 다리 구조로 앱에 올 때까지(최대 3초) — 앱이 받은 구조가 낡으면 앱 쪽 CAS가 보수적으로 멈춤(덮지 않음) */
async function seenInStructure(r: Rig, src: string, s: Omit<GroupStep, 'id'>, v: unknown) {
  const end = Date.now() + 3000
  while (Date.now() < end && !near(r.wire.last[src]?.ops.find((o) => o.path === s.where.path)?.pars.find((p) => p.name === s.where.par)?.value, v)) await sleep(40)
}
/** 사람(또는 다른 쪽)의 쓰기: CAS 없이 그 프로그램에 직접 */
async function humanSet(r: Rig, e: StepEngine, v: number): Promise<void> {
  const s = ENGINE_STEPS[e]
  if (e === 'internal') { const x = r.store.dispatch({ id: `human-${Date.now()}-${Math.random()}`, label: '사람', origin: 'user', ops: [{ type: 'param.set', args: { nodeId: 'node-sensor-noise', paramId: 'rate', base: v } as never }] }); if (!x.ok) throw new Error(x.error.message); return }
  if (e === 'embedded-blender') { const x = await r.side.ask({ type: 'edit', edits: [{ op: 'set-interface', ref: REF, input: 'Spread', value: v }] }); if (!x.ok) throw new Error(String(x.error)); return }
  if (e === 'live') { r.wire.live.o['live_set tracks 0 devices 0 parameters 1']!.value = v; await seenInStructure(r, 'ableton', s, v); return } // 사람이 Live 화면에서 돌림
  if (e === 'max') { r.wire.max.freq.v = v; await seenInStructure(r, 'max', s, v); return } // 사람이 Max 숫자 상자를 바꿈
  const x = await r.wire.setters[e as 'td' | 'blender']({ path: s.where.path, par: s.where.par, value: v, confirm: true }) // TD·Blender 다리: expect 없는 쓰기(사람 쪽)
  if (x.status !== 'applied') throw new Error(`${e} 사람 쓰기 안 됨: ${x.detail}`)
  await readNow(r, e, v)
}
async function resetAll(r: Rig) { for (const e of ORDERS[0]!) if (!near(await readNow(r, e), ENGINE_STEPS[e].before)) await humanSet(r, e, ENGINE_STEPS[e].before as number) }

function basePorts(r: Rig): Ports {
  const set = (k: 'td' | 'blender' | 'live' | 'max') => () => r.wire.setters[k] as never
  return { td: externalPort('td', set('td')), blender: externalPort('blender', set('blender')), live: externalPort('live', set('live')), max: externalPort('max', set('max')), 'embedded-blender': sidecarPort(r.side), internal: documentPort(() => r.store) }
}
/** 한 걸음의 보내기에 주입 */
function wrap(ports: Ports, e: StepEngine, forward: boolean, f: (inner: StepPort, step: GroupStep) => Promise<SendAnswer>): Ports {
  const inner = ports[e]!
  return { ...ports, [e]: { ...inner, send: (step: GroupStep, fw: boolean) => (fw === forward ? f(inner, step) : inner.send(step, fw)) } }
}

interface CaseOut { order: number; position: number; engine: StepEngine; kind: Kind; phase: string; states: string[]; expected: Record<string, unknown>; actual: Record<string, unknown>; match: boolean; phaseOk: boolean; ms: number; recovered?: boolean; note?: string; log?: { at: number; text: string }[] }

async function runCase(r: Rig, order: StepEngine[], oi: number, k: number, kind: Kind): Promise<CaseOut> {
  await resetAll(r)
  const t0 = Date.now()
  const steps: GroupStep[] = order.map((e, i) => ({ id: `${e}-${i}`, ...ENGINE_STEPS[e] }))
  let ports = basePorts(r)
  const target = order[k]!, touched = new Map<StepEngine, number>()
  let gs = new GroupStore(() => r.storage, `run-${oi}-${k}-${kind}-a`)
  const id = `g-${oi}-${k}-${kind}-${t0}`
  let expectPhase: string[] = ['rolled-back'], recovered = false, inflight: Promise<unknown> | null = null
  const crashOn = (pred: (g: Group) => boolean, act?: (g: Group) => void) => { let fired = false; gs.subscribe(() => { const g = gs.get(id); if (!fired && g && pred(g)) { fired = true; act?.(g); throw new Error('앱 꺼짐(주입)') } }) }
  switch (kind) {
    case 'commit-undo': case 'undo-human': case 'undo-lose': expectPhase = ['committed']; break
    case 'refuse': ports = wrap(ports, target, true, async () => ({ status: 'refused', detail: '주입: 거절' })); break
    case 'real-refuse': steps[k] = { ...steps[k]!, after: 5000 }; break // Max 범위 20..2000 밖 — 진짜 다리가 거절
    case 'human-before': ports = wrap(ports, target, true, async (inner, step) => { await humanSet(r, target, HUMAN[target]); touched.set(target, HUMAN[target]); return inner.send(step, true) }); break
    case 'lose-applied': ports = wrap(ports, target, true, async (inner, step) => { await inner.send(step, true); return { status: 'unknown', detail: '주입: 답 잃음(실제로는 보냄)' } }); expectPhase = ['committed', 'rolled-back']; break
    case 'lose-unsent': ports = wrap(ports, target, true, async () => ({ status: 'unknown', detail: '주입: 답 잃음(보내지 않음)' })); break
    case 'crash-sending': crashOn((g) => g.state[k] === 'sending'); break
    case 'crash-in-flight': crashOn((g) => g.state[k] === 'sending', (g) => { inflight = ports[target]!.send(g.steps[k]!, true) }); break // 보낸 뒤 답 전에 꺼짐
    case 'crash-rollback': ports = wrap(ports, order[order.length - 1]!, true, async () => ({ status: 'refused', detail: '주입: 마지막 걸음 거절' })); crashOn((g) => g.state.filter((s) => s === 'undone').length === k + 1 && k < order.length - 1); break
    case 'human-during-rollback': {
      const last = order.length - 1
      ports = wrap(ports, order[last]!, true, async () => { await humanSet(r, target, HUMAN[target]); touched.set(target, HUMAN[target]); return { status: 'refused', detail: '주입: 마지막 걸음 거절' } })
      if (k === last) { touched.clear(); ports = wrap(basePorts(r), order[last]!, true, async () => ({ status: 'refused', detail: '주입: 마지막 걸음 거절' })) }
      expectPhase = k === last ? ['rolled-back'] : ['needs-person']; break
    }
  }
  let g: Group | undefined
  try { g = await gs.run(`${kind}@${k}`, steps, ports, id) } catch (e) {
    if (!/앱 꺼짐/.test(String(e))) throw e
    if (inflight) await inflight
    gs = new GroupStore(() => r.storage, `run-${oi}-${k}-${kind}-b`) // 다시 켠 앱: 같은 저장소의 기록만
    const out = await gs.recover(basePorts(r)); recovered = out.recovered.some((x) => x.id === id)
    g = gs.get(id)
    if (kind === 'crash-rollback' && k === order.length - 1) expectPhase = ['rolled-back']
  }
  if (kind === 'crash-rollback' && k === order.length - 1) recovered = true // 마지막 자리는 꺼짐 없이 끝까지(비교용)
  if (g && (kind === 'commit-undo' || kind === 'undo-human' || kind === 'undo-lose') && g.phase === 'committed') {
    // 묶음이 끝까지 된 것을 확인하고 → 묶음 실행 취소
    const allAfter = await Promise.all(order.map((e, i) => readNow(r, e, steps[i]!.after))).then((v) => v.every((x, i) => near(x, steps[i]!.after)))
    if (!allAfter) return { order: oi, position: k, engine: target, kind, phase: 'committed-but-values-differ', states: g.state, expected: {}, actual: {}, match: false, phaseOk: false, ms: Date.now() - t0 }
    let up = basePorts(r)
    if (kind === 'undo-human') { await humanSet(r, target, HUMAN[target]); touched.set(target, HUMAN[target]) }
    if (kind === 'undo-lose') { let lost = false; up = wrap(up, target, false, async (inner, step) => { const real = await inner.send(step, false); if (lost) return real; lost = true; if (process.env.TXN_DEBUG) process.stderr.write('inner ' + JSON.stringify(real) + '\n'); return { status: 'unknown', detail: '주입: 되돌리기 첫 답 잃음(실제로는 보냄)' } }) }
    g = await gs.undo(id, up)
    expectPhase = kind === 'undo-human' ? ['needs-person'] : ['undone']
  }
  if (!g) throw new Error('묶음 기록이 없음')
  // 기대 값: committed → 모두 after · 그 밖 → 모두 before, 사람이 바꾼 것은 사람 값
  const committed = g.phase === 'committed'
  const expected: Record<string, unknown> = {}, actual: Record<string, unknown> = {}
  for (let i = 0; i < order.length; i++) {
    const e = order[i]!, want = touched.has(e) ? touched.get(e)! : committed ? steps[i]!.after : steps[i]!.before
    expected[e] = want; actual[e] = await readNow(r, e, want)
  }
  const match = order.every((e) => near(actual[e], expected[e]))
  // needs-person이면 사람 몫으로 남은 걸음 = 사람이 바꾼 걸음과 정확히 같아야 함
  const personSteps = order.filter((_, i) => !['pending', 'refused', 'conflict', 'undone', 'not-applied'].includes(g!.state[i]!))
  const phaseOk = expectPhase.includes(g.phase) && (g.phase !== 'needs-person' || (personSteps.length === touched.size && personSteps.every((e) => touched.has(e))))
  return { order: oi, position: k, engine: target, kind, phase: g.phase, states: [...g.state], expected, actual, match, phaseOk, ms: Date.now() - t0, log: g.log.slice(-12), ...(kind.startsWith('crash') ? { recovered } : {}) }
}

class MemStorage { private m = new Map<string, string>(); getItem(k: string) { return this.m.get(k) ?? null } setItem(k: string, v: string) { this.m.set(k, v) } removeItem(k: string) { this.m.delete(k) } clear() { this.m.clear() } key(i: number) { return [...this.m.keys()][i] ?? null } get length() { return this.m.size } }

export async function measure(opts: { py: string; quick?: boolean; only?: string }) {
  const dir = mkdtempSync(join(tmpdir(), 'cw-txn-')), copy = join(dir, 'copy.blend')
  copyFileSync(join(ROOT, 'app', 'e2e', 'assets', 'blend', 'gn-a.blend'), copy)
  const wire = await wireMod.start((k, s) => structureStores[k as StructureSource].set(s as never))
  const side = new Sidecar(opts.py)
  const opened = await side.ask({ type: 'open', path: copy }) as { ok: boolean; error?: string; autoexec?: unknown }
  if (!opened.ok) throw new Error(`사이드카 open: ${opened.error}`)
  const ping = await side.ask({ type: 'ping' }) as { note?: string }
  const r: Rig = { wire, side, store: createDocumentStore(createSeedProject()), storage: new MemStorage() as unknown as Storage }
  const cases: CaseOut[] = []
  try {
    for (let oi = 0; oi < ORDERS.length; oi++) {
      const order = ORDERS[oi]!
      cases.push(await runCase(r, order, oi, 0, 'commit-undo'))
      const mi = order.indexOf('max'); cases.push(await runCase(r, order, oi, mi, 'real-refuse'))
      for (const kind of (opts.only ? [opts.only as typeof KINDS[number]] : opts.quick ? ['refuse', 'crash-in-flight'] as const : KINDS)) for (let k = 0; k < order.length; k++) {
        const c = await runCase(r, order, oi, k, kind); cases.push(c)
        process.stderr.write(`${c.match && c.phaseOk ? 'ok ' : 'XX '} ${oi} ${k} ${kind} ${c.phase} ${c.states.join(',')}\n`); if (!(c.match && c.phaseOk) && process.env.TXN_DEBUG) process.stderr.write(JSON.stringify(c.log ?? []) + '\n')
      }
    }
  } finally { side.stop(); await wire.stop() }
  const ok = cases.filter((c) => c.match && c.phaseOk)
  const byKind = Object.fromEntries([...new Set(cases.map((c) => c.kind))].map((k) => { const l = cases.filter((c) => c.kind === k); return [k, { cases: l.length, ok: l.filter((c) => c.match && c.phaseOk).length, phases: [...new Set(l.map((c) => c.phase))] }] }))
  return {
    id: 'TXN-GROUP-01', at: new Date().toISOString(), blender: ping.note,
    what: '여섯 프로그램 묶음 × 걸음 자리 6 × 실패 종류, 순서 2가지. 끝난 뒤 각 프로그램에서 다시 읽은 값 = 기대값(committed → 모두 바꾼 값, 그 밖 → 모두 원래 값, 사람이 바꾼 값은 사람 값)인지, 묶음 단계가 기대와 같은지(needs-person이면 사람 몫 걸음 = 사람이 바꾼 걸음).',
    real: { embeddedBlender: '진짜 bpy 사이드카(관리 사본)', document: '진짜 DocumentStore', bridges: '진짜 desktop/connections.cjs + 진짜 다리 스크립트 + 진짜 TCP · 프로그램은 가짜(loopback_peer 가짜 TD·가짜 bpy, 가짜 LiveAPI·가짜 Max 패치) — 실제 TD·Blender 앱·Ableton·Max 아님' },
    total: cases.length, ok: ok.length, valuesMatch: cases.filter((c) => c.match).length, phaseAsExpected: cases.filter((c) => c.phaseOk).length,
    note: 'ok = 값 일치 그리고 단계 기대 일치. 값이 맞는데 단계가 needs-person인 경우는 앱이 결과를 확인하지 못해(답 잃음 + 2초 안에 새 구조 없음) 사람 몫으로 남긴 것 — 덮어쓰지 않는 안전한 쪽이지만 자동 복구 완료로 세지 않음.',
    byKind, failures: cases.filter((c) => !(c.match && c.phaseOk)), cases,
  }
}

export async function main(argv = process.argv.slice(2)) {
  const out = argv.includes('--out') ? argv[argv.indexOf('--out') + 1]! : null
  const res = await measure({ py: process.env.CW_BPY_PYTHON ?? 'python3', quick: argv.includes('--quick'), ...(argv.includes('--only') ? { only: argv[argv.indexOf('--only') + 1]! } : {}) })
  const line = `TXN ${res.ok}/${res.total} (값 ${res.valuesMatch} · 단계 ${res.phaseAsExpected}) · ${Object.entries(res.byKind).map(([k, v]) => `${k} ${v.ok}/${v.cases}`).join(' · ')}`
  console.log(line)
  if (out) { mkdirSync(dirname(out), { recursive: true }); writeFileSync(out, JSON.stringify(res, null, 1)) }
  process.exit(res.ok === res.total ? 0 : 1)
}
