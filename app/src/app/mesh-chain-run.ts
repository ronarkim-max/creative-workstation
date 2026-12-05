/**
 * #119-C 화면 쪽: 그물 중계기(mesh-runner) 한 바퀴마다 다단 사건 장부(loop/mesh-chain ChainTracker)에 받은 값·보낸 것·다리 답을 넣고,
 * 박에 맞춰 보내기(보내기 노드 값 'beats' > 0)는 CW-302 공통 시간표(comp-schedule — 기존 ExternalExecutor 길)로 **같은 박 = 같은 예약(requestId)**.
 * 새 패널 없음 — 그물 판(mesh-panel)이 이 장부를 읽어 보인다.
 */
import { ChainTracker, meshHops, type ChainStep, type Hop } from '../loop/mesh-chain.ts'
import { ReadHistory } from '../loop/mesh-eval.ts'
import { withPdHops } from '../loop/pd-chain.ts'
import { isMeshRead, isMeshWrite, programOf, type MeshSend } from '../loop/mesh.ts'
import { structureStores } from '../loop/td-structure.ts'
import type { CompSchedule, Ticket } from '../loop/comp-sched.ts'
import type { GraphNode, NodeId, Project } from '../model/types.ts'

export const meshChain = new ChainTracker()
export const meshHistory = new ReadHistory()
let ver = 0
const subs = new Set<() => void>()
export const meshChainLive = { version: () => ver, subscribe(f: () => void) { subs.add(f); return () => { subs.delete(f) } } }
export const bumpChain = () => { ver++; subs.forEach((f) => f()) }

let hopKey = '', hops: Hop[] = []
/** 지금 작품·받은 구조의 단계(바뀔 때만 다시) */
export function hopsNow(doc: Project): Hop[] {
  const s = { td: structureStores.td.get()?.structure ?? null, max: structureStores.max.get()?.structure ?? null, blender: structureStores.blender.get()?.structure ?? null, ableton: structureStores.ableton.get()?.structure ?? null }
  const c = doc.composition
  const shape = c.nodeOrder.filter((id) => isMeshRead(c.nodes[id]) || isMeshWrite(c.nodes[id])).map((id) => `${id}:${JSON.stringify(c.nodes[id]!.external)}`).join('|') + '#' + c.edgeOrder.join(',')
  const pd = (doc.music?.tracks ?? []).map((t) => (t.pd ? `${t.id}:${t.pd.patch}` : '')).join('|') // W2-AI: Pd 단계는 패치 구조를 봄(바뀌어도 사건 원인은 그대로 — shape에 안 넣음)
  const k = `${shape}#${(['td', 'max', 'blender', 'ableton'] as const).map((x) => s[x] ? s[x].ops.length : -1).join(',')}#${pd}`
  if (k !== hopKey) { hopKey = k; hops = withPdHops(meshHops(doc, s), doc); meshChain.setHops(hops, shape) }
  return hops
}

/** 박에 맞춰 보내기: 보내기 노드의 값 'beats'(0 또는 없음 = 바로) */
export const BEATS_PARAM = 'beats'
export const beatsOf = (n: GraphNode | undefined): number => { const v = n?.params.find((p) => p.id === BEATS_PARAM)?.base; return typeof v === 'number' && v > 0 && Number.isFinite(v) ? v : 0 }
export function withBeats(n: GraphNode, beats: number): GraphNode {
  const next = structuredClone(n), k = Math.max(0, Math.min(64, beats))
  next.params = next.params.filter((p) => p.id !== BEATS_PARAM)
  if (k > 0) next.params.push({ id: BEATS_PARAM, label: '박마다 보내기(같은 박의 보내기는 같은 사건)', base: k, min: 0, max: 64 })
  return next
}
/** 박 예약을 거는 때: 다음 박까지 이보다 가까우면(초) — 그물 바퀴 10번/초보다 조금 길게 */
export const LEAD_S = 0.3
const EXEC: Record<string, string> = { td: 'td', max: 'max', blender: 'blender', live: 'live' }
const armed = new Map<NodeId, string>()
const ticketStep = new Map<string, ChainStep>()
let listening: CompSchedule | null = null
const accText = (t: Ticket) => !t.accuracy ? undefined : t.accuracy.grade === 'unknown' ? `정확도 모름(${t.accuracy.why})` : t.accuracy.grade === 'actual' ? '실제 시각' : `추정 ±${t.accuracy.errorMs.toFixed(1)} ms`
function listen(s: CompSchedule) {
  if (listening === s) return
  listening = s
  s.on((t) => { const st = ticketStep.get(t.requestId); if (!st) return; meshChain.ticket(st, t.status, performance.now(), accText(t), t.withinTolerance, t.reason); bumpChain() })
}
let reqSeq = 0
/**
 * 박 보내기 한 바퀴: 다음 박이 LEAD_S 안에 오는 보내기를 모아 **한 예약**(같은 requestId 앞자리 · 실행기마다 표 하나)으로.
 * 작품 시간이 멈췄으면(결과 시계가 안 돎·leader 끊김) 보내지 않고 이유. 돌려줌 = 보내기마다 쉬는 이유(판에).
 */
export function scheduleBeats(doc: Project, sched: CompSchedule, running: boolean, due: readonly (MeshSend & { beats: number })[]): Map<NodeId, string> {
  const why = new Map<NodeId, string>()
  if (!due.length) return why
  listen(sched)
  if (!running || sched.paused) { for (const d of due) why.set(d.nodeId, sched.paused ?? '작품 시간이 멈춰 있어요(결과 화면이 돌 때 작품 박이 감) — 박 예약을 기다려요'); return why }
  const now = sched.now(), beat = now.beat ?? 0
  const groups = new Map<number, (MeshSend & { beats: number })[]>()
  for (const d of due) {
    const next = (Math.floor(beat / d.beats + 1e-9) + 1) * d.beats, at = sched.at({ beat: next })
    const k = `${now.epoch}:${next}`
    if (armed.get(d.nodeId) === k) { why.set(d.nodeId, `${next}박에 예약됨`); continue }
    if (at.seconds - now.seconds > LEAD_S) { why.set(d.nodeId, `다음 ${next}박을 기다려요(${d.beats}박마다)`); continue }
    if (!groups.has(next)) groups.set(next, [])
    groups.get(next)!.push(d)
  }
  for (const [b, ds] of groups) {
    const at = sched.at({ beat: b }), requestId = `mesh-b${now.epoch}-${b}-${(++reqSeq).toString(36)}`
    const out = sched.schedule(at, ds.map((d) => ({ executorId: EXEC[programOf(d.binding)]!, kind: doc.composition.nodes[d.nodeId]!.kind, change: { nodeId: d.nodeId, param: 'par' in d.binding ? d.binding.par : 'value', value: d.value } })), requestId)
    const ms = performance.now() + (at.seconds - now.seconds) * 1000
    out.tickets.forEach((t, i) => {
      const d = ds[i]!
      armed.set(d.nodeId, `${now.epoch}:${b}`)
      const st = meshChain.send(d.nodeId, programOf(d.binding), d.value, ms, d.from ?? [], { sched: { requestId, beat: b, status: t.status } })
      ticketStep.set(t.requestId, st)
      meshChain.ticket(st, t.status, performance.now(), accText(t), t.withinTolerance, t.reason)
      why.set(d.nodeId, `${b}박 예약(${requestId}) · ${t.status}${t.reason ? ` — ${t.reason}` : ''}`)
    })
    if (ticketStep.size > 2000) ticketStep.delete(ticketStep.keys().next().value!)
  }
  bumpChain()
  return why
}
export function resetChain() { meshChain.reset(); meshHistory.clear(); armed.clear(); ticketStep.clear(); hopKey = ''; bumpChain() }
;(globalThis as unknown as { __cwChain?: unknown }).__cwChain = { chain: meshChain, history: meshHistory }
