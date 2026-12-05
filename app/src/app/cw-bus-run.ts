/**
 * CW-BUS-01 화면 쪽(앱 안 Pd 몫): 버스 값 → 그 이름을 [r cw_bus_<이름>]로 듣는 Pd 트랙에 보냄 · Pd [s cw_out_<이름>] 값 → 버스(다른 프로그램 모두가 받음).
 * 켜는 때: 작품의 Pd 패치가 버스 이름(cw_bus_ · cw_out_)을 쓸 때 — 아니면 소켓을 열지 않음. AI가 프로그램을 지을 때는 데스크톱이 스스로 켬.
 */
import { useEffect } from 'react'
import { activeDocument } from './links-doc.ts'
import { musicTransport } from './music-shared.ts'
import { pdOut } from '../loop/pd-out.ts'
import type { Project } from '../model/types.ts'
import './connections.ts'

const R = /\b(?:r|receive)\s+cw_bus_([a-z][a-z0-9_]{0,31})\b/g
/** Pd 패치 글이 듣는 버스 이름들 */
export function pdBusNames(patch: string): Set<string> { const out = new Set<string>(); for (const m of patch.matchAll(R)) out.add(m[1]!); return out }
/** 이 작품이 버스를 쓰나(Pd가 버스를 듣거나 Pd [s cw_out_…]가 있음) */
export function usesBus(p: Project | undefined): boolean { return (p?.music?.tracks ?? []).some((t) => !!t.pd && (/\bcw_bus_[a-z]/.test(t.pd.patch) || /\b(?:s|send)\s+cw_out_[a-z]/.test(t.pd.patch))) }
/** 버스 묶음 → Pd 트랙에(보낸 [r] 수) */
export function busToPd(batch: Record<string, number>, doc: Project | undefined, send = (track: string, name: string, v: number) => musicTransport.pdSend(track, name, v)): number {
  let n = 0
  for (const t of doc?.music?.tracks ?? []) {
    if (!t.pd) continue
    const want = pdBusNames(t.pd.patch)
    for (const [name, v] of Object.entries(batch)) if (want.has(name) && typeof v === 'number' && Number.isFinite(v)) { if (send(t.id, `cw_bus_${name}`, v)) n++ }
  }
  return n
}
/** Pd 값 중 버스로 보낼 것(바뀐 것만) — sent는 지난번 보낸 값 */
export function pdToBus(values: Map<string, number>, sent: Map<string, number>): Record<string, number> {
  const out: Record<string, number> = {}
  for (const [chan, v] of values) {
    if (!chan.startsWith('cw_out_')) continue
    const name = chan.slice(7)
    if (!/^[a-z][a-z0-9_]{0,31}$/.test(name) || sent.get(name) === v) continue
    out[name] = v; sent.set(name, v)
  }
  return out
}

export function useCwBus() {
  useEffect(() => {
    const c = window.creativeConnections
    if (!c?.onBus || !c.busPut) return
    const doc = () => activeDocument.get()?.getSnapshot().document
    const off = c.onBus((batch) => { busToPd(batch, doc()) })
    const sent = new Map<string, number>()
    let timer: ReturnType<typeof setTimeout> | null = null, started = false
    const push = () => {
      timer = null
      if (!usesBus(doc())) return
      if (!started) { started = true; void c.busStart?.() }
      const b = pdToBus(pdOut.byName(), sent)
      if (Object.keys(b).length) void c.busPut!(b)
    }
    const offPd = pdOut.subscribe(() => { if (!timer) timer = setTimeout(push, 33) })
    const offDoc = activeDocument.subscribe(() => { if (!started && usesBus(doc())) { started = true; void c.busStart?.() } })
    return () => { off(); offPd(); offDoc(); if (timer) clearTimeout(timer) }
  }, [])
}
