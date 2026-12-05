/**
 * MESH-01 중계기: 작품의 받기 노드마다 그 프로그램이 지금 가진 값을 모으고(TD 채널 · Live 값 · Max UI 값 · Blender 값),
 * 법칙대로 계산해 보내기 노드마다 그 프로그램으로 보낸다(10번/초, 같은 값은 1초마다만). 앱은 그림·소리를 만들지 않는다.
 * 받지 못한 값은 지어내지 않는다(그 보내기는 쉰다). 보내는 길은 각 프로그램의 빠른 길(답을 기다리지 않음 — 보낸 것 ≠ 적용된 것:
 * 받기 쪽이 실제로 바뀐 값을 읽어 다음 바퀴에 씀).
 */
import { useEffect } from 'react'
import { activeDocument } from './links-doc.ts'
import { tdChannelValues } from './route-runner.ts'
import { bridgeValues } from './bridges.ts'
import { structureStores } from '../loop/td-structure.ts'
import { liveInputs } from '../loop/live-input.ts'
import { APP_FED_TAG, blendKey, isMeshRead, isMeshWrite, meshDrivenPorts, meshPlan, programOf, upstreamBlendMeasures, type BlendFeed, type MeshSend as PlannedSend, type BlendDrive as BlendDriveT } from '../loop/mesh.ts'
import { driveId, parseBlendReadKey, parseDriveId } from '../loop/mesh-embed.ts'
import { blendBridge } from './blend-client.ts'
import { blendLinkRun } from './blend-link-run.ts'
import { beatsOf, bumpChain, hopsNow, meshChain, meshHistory, scheduleBeats } from './mesh-chain-run.ts'
import { compScheduleOf } from './comp-schedule-panel.tsx'
import { resultClock } from './result-clock.ts'
import { blendSync, type BlendLive } from './blend-client.ts'
import { measurePort } from '../model/blend.ts'
import type { SimLive } from '../loop/sim-live.ts'
import { ADAPTER_CAPS } from '../loop/adapter-caps.ts'
import { meshTarget } from './mesh-resolve.ts'
import { pdOut, pdSourceState, pdSourceWhy } from '../loop/pd-out.ts'
import { DelayQueue, changed, delayPaths, type DelayPaths } from '../loop/mesh-delay.ts'
import type { ExternalBinding, NodeId, Project } from '../model/types.ts'
import type { ExternalResult } from './connections.ts'
import './connections.ts'

export const MESH_HZ = 10
const LIVE_MIN_MS = 500
/** 그 Live 보내기의 범위 폭(같은 값을 받는 받기의 이 값을 0으로·1로) — 없으면 1 */
function liveSpan(p: Project, id: NodeId): number {
  const b = p.composition.nodes[id]?.external
  const r = p.composition.nodeOrder.map((x) => p.composition.nodes[x]).find((n) => isMeshRead(n) && n.external.program === 'ableton' && b?.program === 'ableton' && n.external.path === b.path && 'par' in n.external && n.external.par === b.par)
  const lo = r?.params.find((q) => q.id === 'lo')?.base ?? 0, hi = r?.params.find((q) => q.id === 'hi')?.base ?? 1
  return hi - lo || 1
}
const FRESH_MS = 2500
/**
 * MeshNow.loopback: this read node reads the very value a write node of the same mesh sends to (same program · path · value name) —
 * what it reads is partly our own write coming back (§16.2 echo), not only the program's own change.
 * MeshNow.echo: the value read now equals what we sent there in the last ECHO_MS (most likely our own value coming back).
 * mesh.ts's first mesh never builds such a pair (LIVE-HANG); a person may — the panel can say so instead of hiding it.
 */
export interface MeshNow { raw: number | null; sent: number | null; status: 'waiting' | 'sent' | 'not-connected' | 'refused' | 'reading' | 'no-value' | 'unresolved'; at: number; id?: string; loopback?: boolean; echo?: boolean; /** I119-B: 미해결 이유·후보 경로(고르지 않음) · 옮겨진 대상 */ why?: string; candidates?: string[]; movedTo?: string }
export const ECHO_MS = 1500

/** the program value a binding points at (TD channels and TD values are different things: a td read is a channel, never a td-par value) */
export function targetKey(b: ExternalBinding): string | null {
  if (b.program === 'td') return null
  const program = b.program === 'td-par' ? 'td' : b.program
  return 'par' in b ? `${program}\u0000${b.path}\u0000${b.par}` : null
}
/** PK-03 §16.2-2 trace (app side): one entry per value the mesh sent — its id, where, what, when, what came back */
export interface MeshSend { id: string; nodeId: NodeId; key: string | null; program: ExternalBinding['program']; path: string; par: string; value: number; at: number; status: MeshNow['status'] }
const TRACE_MAX = 256
let traceSeq = 0
const trace: MeshSend[] = []
export const meshTrace = {
  list: (): readonly MeshSend[] => trace,
  add(e: Omit<MeshSend, 'id' | 'status'>): MeshSend { const x: MeshSend = { ...e, id: `m${(++traceSeq).toString(36)}`, status: 'waiting' }; trace.push(x); if (trace.length > TRACE_MAX) trace.splice(0, trace.length - TRACE_MAX); return x },
  /** the newest send to that program value within ms before t */
  lastTo(key: string, t: number, ms = ECHO_MS): MeshSend | undefined { for (let i = trace.length - 1; i >= 0; i--) { const e = trace[i]!; if (t - e.at > ms) return undefined; if (e.key === key) return e } return undefined },
  reset() { trace.length = 0; traceSeq = 0 },
}
/** read nodes that read a value some write node of the same document also sends to */
export function loopbackReads(p: Project): Set<NodeId> {
  const written = new Set<string>(), out = new Set<NodeId>()
  for (const id of p.composition.nodeOrder) { const n = p.composition.nodes[id]; if (isMeshWrite(n)) { const k = targetKey(n.external); if (k) written.add(k) } }
  for (const id of p.composition.nodeOrder) { const n = p.composition.nodes[id]; if (isMeshRead(n)) { const k = targetKey(n.external); if (k && written.has(k)) out.add(id) } }
  return out
}
/** is the value read now (most likely) our own last value sent there coming back? */
export function isEcho(b: ExternalBinding, value: number, t: number): boolean {
  const k = targetKey(b), e = k ? meshTrace.lastTo(k, t) : undefined
  return !!e && Math.abs(e.value - value) <= 1e-4 * Math.max(1, Math.abs(e.value))
}
let now = new Map<NodeId, MeshNow>(), version = 0
const subs = new Set<() => void>()
export const meshLive = {
  get: (id: NodeId) => now.get(id), version: () => version,
  subscribe(f: () => void) { subs.add(f); return () => { subs.delete(f) } },
}
const publish = (next: Map<NodeId, MeshNow>) => { now = next; version++; subs.forEach((f) => f()) }
/** 시험·진단용(다른 __cw* 와 같이) — 받기·보내기 노드의 지금 값과 보낸 기록 */
;(globalThis as unknown as { __cwMesh?: unknown }).__cwMesh = { live: meshLive, trace: meshTrace }

/** 받기 노드 하나의 지금 값(받은 그대로) — 없거나 오래되면 null */
export function readRaw(b: ExternalBinding, t = Date.now()): number | null {
  if (b.program === 'td') { const v = tdChannelValues.get(`${b.path}\u0000${b.chan}`); return v && t - v.at < FRESH_MS ? v.value : null }
  if (b.program === 'pd') return pdOut.get(b.path, b.chan)?.value ?? null // PD-OUT-01: 재생 중 처리기 보고의 마지막 값(멈추면 지워짐 — 지어내지 않음)
  if (b.program === 'ableton') { const v = liveInputs.rawOf(b.path, b.par); return v && v.value !== null && t - v.at < FRESH_MS ? v.value : null }
  if (b.program === 'max') {
    const s = structureStores.max.get()?.structure, bv = bridgeValues.get('max')
    if (!s) return null
    // Max 다리의 실시간 값 = [소리 세기, UI 상자 값(패치 순서, 앞 7개)] — 구조의 UI 상자 순서와 같다(cw_max_patch.js tick·snapshot)
    const ui = s.ops.filter((o) => o.pars.some((p) => p.name === 'value')), i = ui.findIndex((o) => o.path === b.path)
    const fast = i >= 0 && i < 7 && t - bv.at < FRESH_MS ? bv.values[i + 1] : null
    if (typeof fast === 'number' && Number.isFinite(fast)) return fast
    const v = s.ops.find((o) => o.path === b.path)?.pars.find((p) => p.name === b.par)?.value
    return typeof v === 'number' && Number.isFinite(v) ? v : null
  }
  if (b.program === 'blender' || b.program === 'td-par') {
    const s = structureStores[b.program === 'blender' ? 'blender' : 'td'].get()?.structure
    const v = s?.ops.find((o) => o.path === b.path)?.pars.find((p) => p.name === b.par)?.value
    return typeof v === 'number' && Number.isFinite(v) ? v : null
  }
  return null
}

/** programs the mesh wrote to (wrote[p]) that the work no longer has any write node for — its mesh to that program has stopped */
export function meshStopped(doc: Project | undefined, wrote: { ableton: boolean; max: boolean }): ('ableton' | 'max')[] {
  const has = { ableton: false, max: false }
  if (doc) for (const id of doc.composition.nodeOrder) { const n = doc.composition.nodes[id]; if (isMeshWrite(n) && (n.external.program === 'ableton' || n.external.program === 'max')) has[n.external.program] = true }
  return (['ableton', 'max'] as const).filter((p) => wrote[p] && !has[p])
}

/** 사용자 결정 MESH-RESTORE-01(2026-11-09 10:54, 권장안 채택): 그물이 멈춰도 자동으로 되돌리지 않음 — 사람이 그대로 두거나 직접 되돌림 */
export const MESH_AUTO_RESTORE = false
/**
 * 사용자 결정 AUTOMATION-WRITE-01(2026-11-09 10:54): Live 자동화가 걸린 파라미터에는 그물 쓰기를 기본으로 막고 이유를 보인다.
 * 사람이 그 파라미터의 제어권을 명시적으로 넘기는 길은 넓힐 자리만 — 지금은 켜지 않음(이 값을 바꾸는 코드·명령 없음, 켜려면 사용자 승인).
 */
export const AUTOMATION_HANDOVER = false
type MeshProg = 'ableton' | 'max'
/** 그물이 멈췄고 우리가 값을 넣었던 프로그램(사람이 '원래대로'를 고를 수 있게) */
export const pendingRestore = new Set<MeshProg>()
/** 그물이 이번에 값을 넣은 곳(프로그램마다 'path|par') — "N개" 알림용. 되돌리기·그대로 두기를 고르면 비움 */
const writtenKeys: Record<MeshProg, Set<string>> = { ableton: new Set(), max: new Set() }
/** Live 다리가 그물 쓰기를 거절한 곳과 그 이유(cw_live.js refusedBy, 'path|par' → 영어 이유) */
let liveRefused: Record<string, string> = {}
let lastRestore: { program: MeshProg; text: string; at: number } | null = null
export const meshWrites = {
  pending: (): MeshProg[] => [...pendingRestore],
  count: (p: MeshProg) => writtenKeys[p].size,
  refusal: (path: string, par: string): string | undefined => liveRefused[`${path}|${par}`],
  last: () => lastRestore,
}
const bump = () => { version++; subs.forEach((f) => f()) }
/** 시험용: 안 상태 비우기 */
export function resetMeshWrites() { pendingRestore.clear(); writtenKeys.ableton.clear(); writtenKeys.max.clear(); liveRefused = {}; lastRestore = null }
/** Live 다리의 영어 거절 이유 → 사람이 알아볼 말(모르는 이유는 원문 그대로 — 지어내지 않음) */
export function liveRefusalWords(reason: string): string {
  if (/has automation in this Set/.test(reason)) return 'Live 세트에서 이 파라미터에 자동화가 있어요 — 그물은 자동화를 덮지 않아요(읽기만). Live에서 자동화를 지우거나 다른 노브를 고르세요.'
  if (/automation is overridden/.test(reason)) return 'Live에서 이 파라미터의 자동화가 잠시 덮인 상태예요(Re-Enable Automation 켜짐) — Live에서 다시 켤 때까지 그물은 읽기만 해요.'
  if (/is_enabled|macro|live\.remote/i.test(reason)) return `Live가 이 파라미터를 막아 두었어요(매크로·원격 제어 등) — 읽기만. (${reason})`
  if (/points at another Live object/.test(reason)) return '트랙·장치가 옮겨져 그 자리가 다른 파라미터가 됐어요 — 쓰지 않았어요.'
  return reason
}
/** 다리에서 받은 쓰기 기록(stats.refusedBy)을 반영 */
export function noteLiveStats(data: unknown) {
  const r = (data as { refusedBy?: unknown } | undefined)?.refusedBy
  const next: Record<string, string> = {}
  if (r && typeof r === 'object') for (const [k, v] of Object.entries(r as Record<string, unknown>)) if (typeof v === 'string' && k.length < 300) next[k] = v.slice(0, 300)
  const same = Object.keys(next).length === Object.keys(liveRefused).length && Object.entries(next).every(([k, v]) => liveRefused[k] === v)
  if (!same) { liveRefused = next; bump() }
}
export function noteMeshWrite(program: MeshProg, path: string, par: string) { writtenKeys[program].add(`${path}|${par}`) }
export function noteMeshStopped(program: MeshProg) { if (writtenKeys[program].size) { pendingRestore.add(program); bump() } }
/** 사람이 "그대로 두기"를 고름: 알림만 닫음(값은 그 프로그램에 그대로) */
export function keepMeshWrites(program: MeshProg) { pendingRestore.delete(program); writtenKeys[program].clear(); lastRestore = { program, text: '그대로 두었어요', at: Date.now() }; bump() }
/** 사람이 고를 때만: 그물이 넣은 값을 원래대로(CAS — 우리 값 그대로인 곳만, 사람이 나중에 바꾼 값은 둠) */
export async function restoreMeshWrites(program: MeshProg): Promise<unknown> {
  const c = window.creativeConnections
  const r = await (program === 'ableton' ? c?.abletonLiveWrites?.({ action: 'restore' }) : c?.maxBridgeWrites?.({ action: 'restore' }))
  const d = (r?.data ?? {}) as { restored?: unknown; kept?: unknown }
  const ok = r?.status === 'applied' || r?.status === 'sent'
  const text = !r ? '다리가 없어 되돌리지 못했어요' : ok
    ? `${typeof d.restored === 'number' ? d.restored : '?'}개 원래대로${typeof d.kept === 'number' && d.kept > 0 ? ` · ${d.kept}개는 그 뒤에 바뀌어서 두었어요(덮지 않음)` : ''}`
    : r.status === 'not-connected' ? '연결이 없어 되돌리지 못했어요 — 이어지면 다시 누를 수 있어요' : `되돌리지 못했어요: ${r.detail || r.status}`
  if (ok) { pendingRestore.delete(program); writtenKeys[program].clear() }
  lastRestore = { program, text, at: Date.now() }; bump()
  return r
}

/**
 * BLEND-MAX-01(사용자 결정 11-23 ①(가)): 그물 보내기가 거슬러 닿는 내장 Blender 잰 값 포트의 지금 값(사이드카가 실제로 평가한 마지막 값).
 * 장면을 여는 중·오류·아직 평가 전이면 그 장면 값은 없음(보내기는 쉼 — 지어내지 않음). 평가 중(busy — 재생 중 프레임마다)이면 마지막 평가 값.
 * 실시간 화면(RT-VIEW-01)의 미리 받는 프레임 평가는 쓰지 않는다(그 답은 앞 프레임 것 · 잰 값 없음) — 열쇠·캐시를 건드리지 않음.
 */
export function blendMeasuresNow(doc: Project, liveOf: (id: NodeId) => BlendLive | null = (id) => blendSync.live(id)): { values: Map<string, number>; fed: NodeId[]; waiting: Map<NodeId, string> } {
  const values = new Map<string, number>(), fed: NodeId[] = [], waiting = new Map<NodeId, string>(), scenes = new Map<NodeId, BlendLive | null>()
  // MESH-EMBED-01: 그물이 모는 장면 입력(driveId)도 잰 값을 먹을 수 있음 — 같은 규칙
  const targets: [NodeId, BlendFeed[]][] = [...doc.composition.nodeOrder.filter((id) => isMeshWrite(doc.composition.nodes[id])).map((id): [NodeId, BlendFeed[]] => [id, upstreamBlendMeasures(doc, id)]),
    ...meshDrivenPorts(doc).map((d): [NodeId, BlendFeed[]] => [driveId(d.nodeId, d.port), d.blends])]
  for (const [id, feeds] of targets) {
    if (!feeds.length) continue
    fed.push(id)
    for (const f of feeds) {
      if (!scenes.has(f.nodeId)) scenes.set(f.nodeId, liveOf(f.nodeId))
      const l = scenes.get(f.nodeId), ok = !!l && l.evalSeq > 0 && (l.state === 'ready' || l.state === 'busy')
      const m = ok ? l!.measures.find((x) => measurePort(x.object, x.name) === f.port) : undefined
      if (m && Number.isFinite(m.value)) { values.set(blendKey(f), m.value); continue }
      if (!waiting.has(id)) waiting.set(id, !l || l.evalSeq === 0 || l.state === 'opening' || l.state === 'idle' ? '내장 Blender 잰 값이 아직 안 왔어요(장면 평가 전) — 오면 보내요'
        : l.state === 'error' ? `내장 Blender 장면 오류라 잰 값이 없어요 — 보내지 않아요(${(l.error ?? '').slice(0, 80)})`
        : `내장 Blender 평가에 ${f.port.slice(2)} 값이 없어요 — 보내지 않아요`)
    }
  }
  return { values, fed, waiting }
}

/** MESH-EMBED-01 사건 장부: 잰 값 받기 키(`장면:m:물체:값`)의 지금 값(사이드카가 실제로 평가한 마지막 값 — 없으면 null) */
export function blendReadNow(key: string, liveOf: (id: NodeId) => BlendLive | null = (id) => blendSync.live(id)): number | null {
  const k = parseBlendReadKey(key); if (!k) return null
  const l = liveOf(k.scene); if (!l || l.evalSeq === 0 || (l.state !== 'ready' && l.state !== 'busy')) return null
  const m = l.measures.find((x) => measurePort(x.object, x.name) === k.port)
  return m && Number.isFinite(m.value) ? m.value : null
}

/** 결과 바퀴가 지금 쓰는 상태 값(고른 물체 패널과 같은 모양 — controlAt live) */
export function simLiveValues(sim: SimLive): Map<string, number> {
  const live = new Map<string, number>()
  for (const [id, e] of sim.forms) { live.set(`${id}:energy`, e.form.energy()); live.set(id, e.form.energy()) }
  for (const [id, e] of sim.entries) live.set(id, e.sim.coherence())
  for (const [id, e] of sim.oscs) { const { r, psi } = e.osc.order(); live.set(`${id}:order`, r); live.set(`${id}:beat`, Math.sin(psi)); live.set(id, r) }
  for (const [id, e] of sim.exprs) live.set(id, e.prev)
  return live
}
/** sim(AI-XBUILD-MUST-01): 앱 계산이 먹이는 보내기(APP_FED_TAG)의 지금 값 — 없으면 그런 보내기는 쉰다 */
export function useMeshRunner(sim?: SimLive) {
  useEffect(() => {
    const c = window.creativeConnections
    if (!c) return
    const last = new Map<NodeId, { v: number; at: number }>(), t0 = performance.now()
    let wroteLive = false, wroteMax = false
    const send = (b: ExternalBinding, value: number, id?: string) => {
      const x = { path: b.path, par: 'par' in b ? b.par : '', value }
      // 총괄(요청 PK-03 #1 승인): Live·Max 다리에는 trace id를 실어 앱 meshTrace와 다리 trace를 그대로 잇는다
      const xi = id ? { ...x, id } : x
      // PK-04 5차: 보내는 길은 실행 계약과 같은 표 하나(adapter-caps — 어댑터 원본과 대조 시험). 쓰는 길이 없는 값(TD 채널·MIDI·마이크)은 보내지 않음
      const w = ADAPTER_CAPS[b.program].write
      if (!w) return undefined
      const fn = c[w.connection] as ((i: typeof xi) => Promise<ExternalResult>) | undefined
      return fn?.call(c, w.traceId ? xi : x)
    }
    // PK-03 (review 2026-11-09 #3): the mesh "stops" for a program when the work no longer has any write node to it (the person
    // deleted it, undid it, opened another work) — not only when the app closes. Then the bridge puts back what WE put there (CAS:
    // only values still exactly ours; a person's change is kept). PENDING-USER: whether to put back automatically at all (it can
    // undo a state the person found with the mesh and wanted to keep — partial adoption) — see pk-reports/PK-03.md 2단계 보완.
    const restore = (program: 'ableton' | 'max') => {
      // 총괄 결정(2026-11-09): 그물이 멈출 때 **자동으로** 되돌리는 것은 새 자동 쓰기 — 사용자 규칙 "PK-18 전 위험한 자동 쓰기 금지"와
      // 부분 채택(그물로 찾은 상태 남기기) 때문에 끔. 되돌리기는 사람이 고를 때만(restoreMeshWrites). 사용자 결정 MESH-RESTORE-Q.
      if (!MESH_AUTO_RESTORE) { if (program === 'ableton') wroteLive = false; else wroteMax = false; noteMeshStopped(program); return }
      if (program === 'ableton') { wroteLive = false; void c.abletonLiveWrites?.({ action: 'restore' }).catch(() => undefined); return }
      // Max: the same CAS restore lives in cw_max_patch.js ('maxWrites'); the app reaches it once requests/PK-03-live-max-writes.md
      // adds maxBridgeWrites to the desktop bridge (owner: 총괄). Until then this does nothing (no new automatic write).
      wroteMax = false
      const mw = (c as unknown as { maxBridgeWrites?: (i: { action: 'restore' }) => Promise<unknown> }).maxBridgeWrites
      if (mw) void mw({ action: 'restore' }).catch(() => undefined)
    }
    const tick = () => {
      const doc: Project | undefined = activeDocument.get()?.getSnapshot().document
      const stopped = meshStopped(doc, { ableton: wroteLive, max: wroteMax })
      for (const prog of stopped) restore(prog)
      if (!doc) return
      const raw = new Map<NodeId, number>(), next = new Map(now), t = Date.now(), loops = loopbackReads(doc)
      const nowMs = performance.now(), tm = (nowMs - t0) / 1000 // #119-C 그물 시계(지연 기록) · 앱 단조 시계(사건 장부) — 8차: 같은 한 시각(지연된 보내기가 그 시각의 원인을 찾음)
      const hops = hopsNow(doc)
      // MESH-EMBED-01: 앱 안 Blender 잰 값도 다음 입력 — 사건 장부에 넣음(값이 바뀌면 관찰)
      for (const h of hops) for (const r of h.reads) if (parseBlendReadKey(r.read)) meshChain.observe(r.read, blendReadNow(r.read), nowMs, `앱 안 Blender ${r.read.slice(r.read.indexOf(':m:') + 3)}`)
      let any = false
      for (const id of doc.composition.nodeOrder) {
        const n = doc.composition.nodes[id]
        if (!isMeshRead(n)) continue
        any = true
        // PD-OUT-01: 앱 안 Pd 원천 — 트랙·[s cw_out_…]가 작품에 없으면 '원천 없음'(받지 않음)
        const pst = n.external.program === 'pd' ? pdSourceState(doc, n.external.path, n.external.chan) : 'ok'
        if (pst !== 'ok' && n.external.program === 'pd') { meshHistory.cut(id, tm); meshChain.observe(id, null, nowMs, n.label.replace(/^.*받기: /, '')); next.set(id, { raw: null, sent: null, status: 'unresolved', at: t, why: pdSourceWhy(pst, n.external.chan), candidates: [] }); continue }
        const tg = meshTarget(n.external) // I119-B: 같은 대상인가 — 아니면 그 값을 받지 않음(다른 물체의 값을 몰래 쓰지 않음)
        if (!tg.ok) { meshHistory.cut(id, tm); next.set(id, { raw: null, sent: null, status: tg.r.state === 'unchecked' ? 'no-value' : 'unresolved', at: t, why: tg.why, candidates: tg.candidates }); continue }
        const v = readRaw(tg.b, t)
        if (v !== null) { raw.set(id, v); meshHistory.push(id, tm, v); if (changed(prevRaw.get(id), v)) delayedChange(doc, id, tm) } else meshHistory.cut(id, tm)
        prevRaw.set(id, v ?? NaN)
        meshChain.observe(id, v, nowMs, n.label.replace(/^.*받기: /, ''))
        const loopback = loops.has(id)
        next.set(id, { raw: v, sent: null, status: v === null ? 'no-value' : 'reading', at: t, ...(loopback ? { loopback, echo: v !== null && isEcho(n.external, v, t) } : {}) })
      }
      const fed = !!sim && doc.composition.nodeOrder.some((id) => isMeshWrite(doc.composition.nodes[id]) && !!doc.composition.nodes[id]!.tags?.includes(APP_FED_TAG))
      const bl = blendMeasuresNow(doc) // BLEND-MAX-01: 내장 Blender 잰 값 → 그물
      if (!any && !fed && !bl.fed.length) { releaseDrives(doc, new Set()); if (now.size) publish(new Map()); return }
      for (const [id, why] of bl.waiting) next.set(id, { raw: null, sent: null, status: 'no-value', at: t, why })
      const plan = meshPlan(doc, (id, at) => meshHistory.at(id, at), tm, fed && sim ? { live: simLiveValues(sim), t: sim.lastT } : undefined, bl.values)
      meshChain.rests = plan.rests; meshChain.gates = plan.gates
      for (const [id, r] of plan.rests) if (!bl.waiting.has(id)) next.set(id, { raw: null, sent: null, status: 'no-value', at: t, why: r.why })
      const due: (PlannedSend & { beats: number })[] = []
      flushDelayed(doc, tm) // 8차: 이 바퀴 앞에 나와야 했던 지연 사건부터 순서대로(바쁘면 타이머가 늦음) · 그 뒤로 이 시각보다 앞의 사건은 받지 않음
      for (const w of plan.sends) emitSend(doc, w, next, t, nowMs, due)
      // MESH-EMBED-01: 앱 안 Blender 장면 입력 몰기(실시간 값 — 작품 값·Undo 기록은 그대로) · 적용 = 그 값이 들어간 사이드카 평가가 끝남
      const driving = new Set<NodeId>(), bridge = !!blendBridge()
      for (const d of plan.drives) emitDrive(doc, d, next, t, nowMs, driving, bridge)
      for (const id of plan.rests.keys()) { const d = parseDriveId(id); if (d) driving.add(d.scene) } // 쉬는 입력은 마지막 값 그대로(되돌리지 않음 — 보내기와 같음)
      releaseDrives(doc, driving)
      const store = activeDocument.get()
      if (due.length && store) for (const [id, why] of scheduleBeats(doc, compScheduleOf(store).sched, resultClock.now !== null, due)) { const d = due.find((x) => x.nodeId === id)!; next.set(id, { raw: null, sent: d.value, status: 'waiting', at: t, why }) }
      meshChain.expire(nowMs); bumpChain()
      publish(next)
    }
    /** 보내기 하나(바퀴 · 8차: 지연 사건 시각의 계산도 같은 길) — due: 박 예약 모음(지연 사건 계산은 박 보내기를 하지 않음: null) */
    function emitSend(doc: Project, w: PlannedSend, next: Map<NodeId, MeshNow>, t: number, nowMs: number, due: (PlannedSend & { beats: number })[] | null) {
        const prev = last.get(w.nodeId), v = Math.round(w.value * 1e6) / 1e6
        const cur = now.get(w.nodeId)
        const tg = meshTarget(w.binding) // I119-B: 미해결이면 보내지 않고 이유 — 옮겨진 것(같은 ID)이 확인되면 새 경로로
        if (!tg.ok) { next.set(w.nodeId, { raw: null, sent: null, status: tg.r.state === 'unchecked' ? 'waiting' : 'unresolved', at: t, why: tg.why, candidates: tg.candidates }); return }
        const beats = beatsOf(doc.composition.nodes[w.nodeId])
        if (beats > 0) { // #119-C 박에 맞춰 보내기 — 공통 시간표 예약(같은 박 = 같은 사건). 옮겨진 대상은 예약 길이 옛 경로를 써서 쉼(바로 다시 고르기)
          if (tg.b !== w.binding) next.set(w.nodeId, { raw: null, sent: null, status: 'unresolved', at: t, why: `옮겨진 대상(${tg.b.path})은 박 예약으로 보내지 않아요 — 다시 고르기로 경로를 고친 뒤`, candidates: [tg.b.path] })
          else due?.push({ ...w, value: Math.round(w.value * 1e6) / 1e6, beats })
          return
        }
        if (tg.b !== w.binding) w.binding = tg.b
        next.set(w.nodeId, { raw: null, sent: v, ...(tg.r.state === 'moved' ? { movedTo: tg.r.path, why: tg.r.why } : {}), status: cur?.status === 'sent' || cur?.status === 'not-connected' || cur?.status === 'refused' ? cur.status : 'waiting', at: t })
        if (prev && Math.abs(prev.v - v) <= 1e-4 * Math.max(1, Math.abs(v)) && t - prev.at < 1000) return
        // real-app 2026-11-08: Live가 10번/초 값 바꾸기 중 멈춤(응답 없음) — 원인 확정 전까지 Live로는 4번/초까지만, 1% 넘게 바뀔 때만(1초마다는 그대로)
        if (w.binding.program === 'ableton' && prev && t - prev.at < LIVE_MIN_MS) return
        if (w.binding.program === 'ableton' && prev && Math.abs(prev.v - v) < 0.01 * Math.max(1e-6, Math.abs(liveSpan(doc, w.nodeId))) && t - prev.at < 1000) return
        last.set(w.nodeId, { v, at: t })
        if (w.binding.program === 'ableton') { wroteLive = true; noteMeshWrite('ableton', w.binding.path, 'par' in w.binding ? w.binding.par : '') }
        if (w.binding.program === 'max') { wroteMax = true; noteMeshWrite('max', w.binding.path, 'par' in w.binding ? w.binding.par : '') }
        // trace id (§16.2-2): kept here with what was sent; the bridges keep their own sequence + what Live/Max did with it
        // (liveWrites/maxWrites stats.trace). The id goes over the wire to Live·Max (requests/PK-03 #1, approved 2026-11-09).
        const tr = meshTrace.add({ nodeId: w.nodeId, key: targetKey(w.binding), program: w.binding.program, path: w.binding.path, par: 'par' in w.binding ? w.binding.par : '', value: v, at: t })
        next.set(w.nodeId, { ...next.get(w.nodeId)!, id: tr.id })
        // #119-C 다단 사건: 바뀐 값만(1초 되보냄은 관찰할 변화가 없음) · 그 값에 쓰인 받기의 사건을 이어받음
        const step = meshChain.repeats(w.nodeId, v) ? null : meshChain.send(w.nodeId, programOf(w.binding), v, nowMs, w.from ?? [], { traceId: tr.id, fromAt: msOf(w.fromAt) })
        const p = send(w.binding, v, tr.id)
        if (!p) { tr.status = 'not-connected'; if (step) meshChain.result(step, 'not-connected', nowMs, '안 이어짐(보내는 길 없음)'); next.set(w.nodeId, { raw: null, sent: v, status: 'not-connected', at: t, id: tr.id }); return }
        void p.then((r) => { tr.status = r.status === 'sent' || r.status === 'applied' ? 'sent' : r.status === 'not-connected' ? 'not-connected' : 'refused'; if (step) { meshChain.result(step, r.status, performance.now(), r.detail); bumpChain() } const e = now.get(w.nodeId); if (e) publish(new Map(now).set(w.nodeId, { ...e, status: tr.status })) })
          .catch(() => { tr.status = 'refused'; if (step) meshChain.result(step, 'refused', performance.now(), '보내기 실패'); const e = now.get(w.nodeId); if (e) publish(new Map(now).set(w.nodeId, { ...e, status: 'refused' })) })
    }
    function emitDrive(doc: Project, d: BlendDriveT, next: Map<NodeId, MeshNow>, t: number, nowMs: number, driving: Set<NodeId>, bridge: boolean) {
        const id = driveId(d.nodeId, d.port), v = Math.round(d.value * 1e6) / 1e6, prev = last.get(id), cur = now.get(id)
        driving.add(d.nodeId)
        if (!bridge) { next.set(id, { raw: null, sent: v, status: 'not-connected', at: t, why: '이 실행본에는 내장 Blender가 없어요(데스크톱 앱에서만)' }); return }
        next.set(id, { raw: null, sent: v, status: cur?.status === 'sent' ? 'sent' : 'waiting', at: t, ...(cur?.id ? { id: cur.id } : {}) })
        if (prev && Math.abs(prev.v - v) <= 1e-4 * Math.max(1, Math.abs(v))) return // 같은 값은 다시 몰지 않음(평가 한 바퀴씩 들기 때문 — 1초 되보냄 없음)
        last.set(id, { v, at: t })
        const step = meshChain.repeats(id, v) ? null : meshChain.send(id, 'blender', v, nowMs, d.from ?? [], { fromAt: msOf(d.fromAt) })
        void blendSync.driveEval(doc, d.nodeId, new Map([[d.port, v]])).then((r) => {
          if (r && step) meshChain.result(step, 'applied', performance.now())
          if (step) bumpChain()
          const e = now.get(id); if (e) publish(new Map(now).set(id, { ...e, status: r ? 'sent' : 'waiting', ...(r ? {} : { why: '앱 안 Blender가 아직 이 값으로 평가하지 못했어요(여는 중·늦은 답·오류)' }) }))
        })
    }
    // 8차 지연 사건(loop/mesh-delay): 받기 값이 바뀐 때 + 길의 지연 = 그 값이 나와야 할 그물 시각 → 그때 그 시각으로 계산해 지연된 보내기만 보냄
    const dq = new DelayQueue(), prevRaw = new Map<NodeId, number>()
    let paths: { doc: Project; p: DelayPaths } | null = null
    const pathsOf = (doc: Project) => (paths?.doc === doc ? paths.p : (paths = { doc, p: delayPaths(doc) }).p)
    const timers = new Set<number>()
    /** 장부 원인 시각: 받기를 읽은 그물 시각(초) → 앱 시계(ms) */
    const msOf = (fa?: Record<NodeId, number>) => fa && Object.fromEntries(Object.entries(fa).map(([k, x]) => [k, t0 + x * 1000]))
    function delayedChange(doc: Project, read: NodeId, tm: number) {
      for (const lag of pathsOf(doc).lags.get(read) ?? []) {
        const at = tm + lag
        if (!dq.add(at)) continue
        const h = window.setTimeout(() => { timers.delete(h); const d = activeDocument.get()?.getSnapshot().document; if (d) flushDelayed(d, (performance.now() - t0) / 1000) }, Math.max(0, (at - (performance.now() - t0) / 1000) * 1000))
        timers.add(h)
      }
    }
    function flushDelayed(doc: Project, upTo: number) {
      const ts = dq.take(upTo)
      if (!ts.length) return
      const ws = pathsOf(doc).writes, bl = blendMeasuresNow(doc)
      for (const at of ts) {
        const next = new Map(now), t = Date.now(), nowMs = performance.now()
        const plan = meshPlan(doc, (id, x) => meshHistory.at(id, x), at, undefined, bl.values)
        for (const w of plan.sends) if (ws.has(w.nodeId) && !beatsOf(doc.composition.nodes[w.nodeId])) emitSend(doc, w, next, t, nowMs, null)
        const driving = new Set<NodeId>(), bridge = !!blendBridge()
        for (const d of plan.drives) if (ws.has(driveId(d.nodeId, d.port))) emitDrive(doc, d, next, t, nowMs, driving, bridge)
        bumpChain(); publish(next)
      }
    }
    // MESH-EMBED-01: 그물이 더는 몰지 않는 장면(잇기를 끊음·실행 취소·다른 작품)은 실시간 값을 떼고 작품 값으로 — 음악 잇기가 같은 장면을 모는 중이면 그쪽에 맡김
    const drivenScenes = new Set<NodeId>()
    function releaseDrives(doc: Project, driving: ReadonlySet<NodeId>) {
      for (const sc of [...drivenScenes]) {
        if (driving.has(sc)) continue
        drivenScenes.delete(sc)
        for (const k of [...last.keys()]) if (k.startsWith(`blend:${sc}#`)) last.delete(k)
        const v = blendLinkRun.getView()
        if (doc.composition.nodes[sc] && !(v.running && v.nodeId === sc)) blendSync.release(doc, sc)
      }
      for (const sc of driving) drivenScenes.add(sc)
    }
    const timer = window.setInterval(tick, 1000 / MESH_HZ)
    // AUTOMATION-WRITE-01: 그물이 Live에 쓰는 동안 2초마다 다리의 쓰기 기록(읽기만)을 받아 거절 이유를 판에 보임
    let asking = false
    const stats = window.setInterval(() => {
      if (!wroteLive || asking || !c.abletonLiveWrites) return
      asking = true
      void c.abletonLiveWrites({ action: 'stats' }).then((r) => { if (r?.data) noteLiveStats(r.data) }).catch(() => undefined).finally(() => { asking = false })
    }, 2000)
    return () => {
      window.clearInterval(timer); window.clearInterval(stats); for (const h of timers) window.clearTimeout(h); timers.clear(); dq.clear()
      // app closing (useMeshRunner lives for the whole app): same rule as a stopped mesh
      if (wroteLive) restore('ableton')
      if (wroteMax) restore('max')
    }
  }, [sim])
}
