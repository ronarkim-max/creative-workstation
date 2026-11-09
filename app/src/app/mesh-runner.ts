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
import { isMeshRead, meshStep } from '../loop/mesh.ts'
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
export interface MeshNow { raw: number | null; sent: number | null; status: 'waiting' | 'sent' | 'not-connected' | 'refused' | 'reading' | 'no-value'; at: number }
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

export function useMeshRunner() {
  useEffect(() => {
    const c = window.creativeConnections
    if (!c) return
    const last = new Map<NodeId, { v: number; at: number }>(), t0 = performance.now()
    let wroteLive = false
    const send = (b: ExternalBinding, value: number) => {
      const x = { path: b.path, par: 'par' in b ? b.par : '', value }
      return b.program === 'td-par' ? c.tdSet?.(x) : b.program === 'max' ? c.maxSet?.(x) : b.program === 'blender' ? c.blenderSet?.(x) : b.program === 'ableton' ? c.abletonSet?.(x) : undefined
    }
    const tick = () => {
      const doc: Project | undefined = activeDocument.get()?.getSnapshot().document
      if (!doc) return
      const raw = new Map<NodeId, number>(), next = new Map(now), t = Date.now()
      let any = false
      for (const id of doc.composition.nodeOrder) {
        const n = doc.composition.nodes[id]
        if (!isMeshRead(n)) continue
        any = true
        const v = readRaw(n.external, t)
        if (v !== null) raw.set(id, v)
        next.set(id, { raw: v, sent: null, status: v === null ? 'no-value' : 'reading', at: t })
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
        const p = send(w.binding, v)
        if (!p) { next.set(w.nodeId, { raw: null, sent: v, status: 'not-connected', at: t }); continue }
        void p.then((r) => { const e = now.get(w.nodeId); if (e) publish(new Map(now).set(w.nodeId, { ...e, status: r.status === 'sent' || r.status === 'applied' ? 'sent' : r.status === 'not-connected' ? 'not-connected' : 'refused' })) })
          .catch(() => { const e = now.get(w.nodeId); if (e) publish(new Map(now).set(w.nodeId, { ...e, status: 'refused' })) })
      }
      publish(next)
    }
    const timer = window.setInterval(tick, 1000 / MESH_HZ)
    return () => {
      window.clearInterval(timer)
      // PK-03: 그물을 멈추면 Live에 우리가 넣은 값을 원래대로(Live가 아직 우리 값 그대로일 때만 — 사람이 돌린 값은 둠)
      if (wroteLive) void c.abletonLiveWrites?.({ action: 'restore' }).catch(() => undefined)
    }
  }, [])
}
