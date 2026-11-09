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
import { isMeshRead, isMeshWrite, meshStep } from '../loop/mesh.ts'
import type { ExternalBinding, NodeId, Project } from '../model/types.ts'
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
export interface MeshNow { raw: number | null; sent: number | null; status: 'waiting' | 'sent' | 'not-connected' | 'refused' | 'reading' | 'no-value'; at: number; id?: string; loopback?: boolean; echo?: boolean }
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

/** 받기 노드 하나의 지금 값(받은 그대로) — 없거나 오래되면 null */
export function readRaw(b: ExternalBinding, t = Date.now()): number | null {
  if (b.program === 'td') { const v = tdChannelValues.get(`${b.path}\u0000${b.chan}`); return v && t - v.at < FRESH_MS ? v.value : null }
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

/** 사용자 결정 전 기본: 자동으로 되돌리지 않음(MESH-RESTORE-Q 권장안) */
export const MESH_AUTO_RESTORE = false
/** 그물이 멈췄고 우리가 값을 넣었던 프로그램(사람이 '원래대로'를 고를 수 있게) */
export const pendingRestore = new Set<'ableton' | 'max'>()
/** 사람이 고를 때만: 그물이 넣은 값을 원래대로(CAS — 사람이 바꾼 값은 둠) */
export async function restoreMeshWrites(program: 'ableton' | 'max'): Promise<unknown> {
  const c = window.creativeConnections
  pendingRestore.delete(program)
  return program === 'ableton' ? c?.abletonLiveWrites?.({ action: 'restore' }) : c?.maxBridgeWrites?.({ action: 'restore' })
}

export function useMeshRunner() {
  useEffect(() => {
    const c = window.creativeConnections
    if (!c) return
    const last = new Map<NodeId, { v: number; at: number }>(), t0 = performance.now()
    let wroteLive = false, wroteMax = false
    const send = (b: ExternalBinding, value: number, id?: string) => {
      const x = { path: b.path, par: 'par' in b ? b.par : '', value }
      // 총괄(요청 PK-03 #1 승인): Live·Max 다리에는 trace id를 실어 앱 meshTrace와 다리 trace를 그대로 잇는다
      const xi = id ? { ...x, id } : x
      return b.program === 'td-par' ? c.tdSet?.(x) : b.program === 'max' ? c.maxSet?.(xi) : b.program === 'blender' ? c.blenderSet?.(x) : b.program === 'ableton' ? c.abletonSet?.(xi) : undefined
    }
    // PK-03 (review 2026-11-09 #3): the mesh "stops" for a program when the work no longer has any write node to it (the person
    // deleted it, undid it, opened another work) — not only when the app closes. Then the bridge puts back what WE put there (CAS:
    // only values still exactly ours; a person's change is kept). PENDING-USER: whether to put back automatically at all (it can
    // undo a state the person found with the mesh and wanted to keep — partial adoption) — see pk-reports/PK-03.md 2단계 보완.
    const restore = (program: 'ableton' | 'max') => {
      // 총괄 결정(2026-11-09): 그물이 멈출 때 **자동으로** 되돌리는 것은 새 자동 쓰기 — 사용자 규칙 "PK-18 전 위험한 자동 쓰기 금지"와
      // 부분 채택(그물로 찾은 상태 남기기) 때문에 끔. 되돌리기는 사람이 고를 때만(restoreMeshWrites). 사용자 결정 MESH-RESTORE-Q.
      if (!MESH_AUTO_RESTORE) { if (program === 'ableton') wroteLive = false; else wroteMax = false; pendingRestore.add(program); return }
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
      let any = false
      for (const id of doc.composition.nodeOrder) {
        const n = doc.composition.nodes[id]
        if (!isMeshRead(n)) continue
        any = true
        const v = readRaw(n.external, t)
        if (v !== null) raw.set(id, v)
        const loopback = loops.has(id)
        next.set(id, { raw: v, sent: null, status: v === null ? 'no-value' : 'reading', at: t, ...(loopback ? { loopback, echo: v !== null && isEcho(n.external, v, t) } : {}) })
      }
      if (!any) { if (now.size) publish(new Map()); return }
      for (const w of meshStep(doc, raw, (performance.now() - t0) / 1000)) {
        const prev = last.get(w.nodeId), v = Math.round(w.value * 1e6) / 1e6
        const cur = now.get(w.nodeId)
        next.set(w.nodeId, { raw: null, sent: v, status: cur?.status === 'sent' || cur?.status === 'not-connected' || cur?.status === 'refused' ? cur.status : 'waiting', at: t })
        if (prev && Math.abs(prev.v - v) <= 1e-4 * Math.max(1, Math.abs(v)) && t - prev.at < 1000) continue
        // real-app 2026-11-08: Live가 10번/초 값 바꾸기 중 멈춤(응답 없음) — 원인 확정 전까지 Live로는 4번/초까지만, 1% 넘게 바뀔 때만(1초마다는 그대로)
        if (w.binding.program === 'ableton' && prev && t - prev.at < LIVE_MIN_MS) continue
        if (w.binding.program === 'ableton' && prev && Math.abs(prev.v - v) < 0.01 * Math.max(1e-6, Math.abs(liveSpan(doc, w.nodeId))) && t - prev.at < 1000) continue
        last.set(w.nodeId, { v, at: t })
        if (w.binding.program === 'ableton') wroteLive = true
        if (w.binding.program === 'max') wroteMax = true
        // trace id (§16.2-2): kept here with what was sent; the bridges keep their own sequence + what Live/Max did with it
        // (liveWrites/maxWrites stats.trace). The id goes over the wire to Live·Max (requests/PK-03 #1, approved 2026-11-09).
        const tr = meshTrace.add({ nodeId: w.nodeId, key: targetKey(w.binding), program: w.binding.program, path: w.binding.path, par: 'par' in w.binding ? w.binding.par : '', value: v, at: t })
        next.set(w.nodeId, { ...next.get(w.nodeId)!, id: tr.id })
        const p = send(w.binding, v, tr.id)
        if (!p) { tr.status = 'not-connected'; next.set(w.nodeId, { raw: null, sent: v, status: 'not-connected', at: t, id: tr.id }); continue }
        void p.then((r) => { tr.status = r.status === 'sent' || r.status === 'applied' ? 'sent' : r.status === 'not-connected' ? 'not-connected' : 'refused'; const e = now.get(w.nodeId); if (e) publish(new Map(now).set(w.nodeId, { ...e, status: tr.status })) })
          .catch(() => { tr.status = 'refused'; const e = now.get(w.nodeId); if (e) publish(new Map(now).set(w.nodeId, { ...e, status: 'refused' })) })
      }
      publish(next)
    }
    const timer = window.setInterval(tick, 1000 / MESH_HZ)
    return () => {
      window.clearInterval(timer)
      // app closing (useMeshRunner lives for the whole app): same rule as a stopped mesh
      if (wroteLive) restore('ableton')
      if (wroteMax) restore('max')
    }
  }, [])
}
