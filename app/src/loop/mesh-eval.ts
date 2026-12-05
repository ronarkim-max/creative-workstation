/**
 * #119-C 그물 한 바퀴의 계산(받기 → 법칙·게이트·지연·합류 → 보내기). 소리 조절 계산(control-graph controlAt)과 같은 노드 뜻을 쓰되,
 * 그물은 바깥 프로그램으로 **보내는** 길이라 "값이 없음"을 0으로 바꾸지 않는다 — 세 가지로 나눠 돌려준다:
 *  - 값(v) + 그 값에 실제로 쓰인 받기들(src — 다단 사건을 앞 단계와 잇는 데 씀)
 *  - 쉼(closed): 게이트가 닫힘 — 사람이 둔 조건이 막은 것(오류 아님)
 *  - 없음(missing): 받은 값이 안 옴 · 지연이 아직 안 참 · 그물이 따라 계산 못 하는 노드 — 그 보내기는 쉬고 이유를 보임(지어내지 않음)
 * 합류(입력 포트 combine): control-sum(하나라도 없으면 없음 · 닫힌 길은 뺌) · control-max(같은 규칙, 가장 큰 값) ·
 *   control-priority(연결 순서대로 — 없거나 닫힌 연결은 건너뛰고 다음) · 정책 없음 = 첫 연결(controlAt과 같음).
 * 지연(kind 'delay', control-ticks): 받기 값의 시각 기록(rawAt)에서 그만큼 앞의 값을 읽음 — 숨은 지연·0 지연 되먹임 없음(막힌 연결은 controlAt과 같은 판정으로 뺌).
 */
import type { Edge, GraphNode, NodeId, Project } from '../model/types.ts'
import { runExpr } from '../model/expr.ts'
import { isBlendNode } from '../model/blend.ts'
import { CONTROL_TICK_S, MAX_CONTROL_DEPTH, isStatefulExpr, mapperGain, zeroDelayCycleEdges } from './control-graph.ts'
import { GATE_OPEN, gateOpen, isGateNode } from './mesh-gate.ts'

export type RawAt = (id: NodeId, at: number) => number | undefined
/** srcAt: 받기마다 그 값을 읽은 그물 시각(초 — 지연이면 지금 − 지연) · 사건 장부가 그때의 원인을 찾음(mesh-delay 8차) */
export type MeshVal = { k: 'v'; v: number; src: NodeId[]; srcAt?: Record<NodeId, number> } | { k: 'closed'; why: string; gate: NodeId } | { k: 'missing'; why: string }
export interface MeshEnv {
  rawAt: RawAt
  /** 지금(그물 시계 초) — 이보다 앞을 읽다 없으면 '지연 채우는 중' */
  now: number
  /** 받기 값을 0..1로(mesh.ts normalizedRead) — 순환 import를 피해 받음 */
  normalize: (n: GraphNode, raw: number) => number
  isRead: (n: GraphNode | undefined) => boolean
  /** 내장 Blender 잰 값(키 = `${장면 노드}:${포트}`) */
  blendNow?: ReadonlyMap<string, number>
  /** 앱 계산이 먹이는 값(결과 바퀴의 지금 상태 — 상태 식·입자 등). 없으면 그런 노드는 없음 */
  appLive?: ReadonlyMap<string, number>
  /** 계산 중 본 게이트의 열림(판에 보이려고) */
  gates?: Map<NodeId, boolean>
}

const uniq = (xs: NodeId[]) => [...new Set(xs)]
/** 같은 받기를 두 시각에 읽었으면 늦은 쪽(장부는 가장 새 원인 + joins) */
const mergeAt = (xs: readonly { srcAt?: Record<NodeId, number> }[]): Record<NodeId, number> => { const o: Record<NodeId, number> = {}; for (const x of xs) for (const [k, t] of Object.entries(x.srcAt ?? {})) o[k] = Math.max(o[k] ?? -Infinity, t); return o }
export function meshEval(p: Project, nodeId: NodeId, portId: string, env: MeshEnv): MeshVal {
  const c = p.composition, blocked = zeroDelayCycleEdges(c), memo = new Map<string, MeshVal>()
  const label = (id: NodeId) => c.nodes[id]?.label ?? id
  const incoming = (id: NodeId, port: string): Edge[] => c.edgeOrder.map((e) => c.edges[e]!).filter((e) => !!e && !blocked.has(e.id) && e.target.nodeId === id && e.target.portId === port && !!c.nodes[e.source.nodeId])
  const out = (e: Edge, at: number, depth: number): MeshVal => {
    const id = e.source.nodeId, n = c.nodes[id]!
    if (depth > MAX_CONTROL_DEPTH) return { k: 'missing', why: `되먹임이 ${MAX_CONTROL_DEPTH}단을 넘음` }
    const key = `${id}:${e.source.portId}@${at}`, hit = memo.get(key)
    if (hit) return hit
    const v = compute(n, e.source.portId, at, depth)
    memo.set(key, v)
    return v
  }
  const compute = (n: GraphNode, srcPort: string, at: number, depth: number): MeshVal => {
    const id = n.id
    if (env.isRead(n)) {
      const raw = env.rawAt(id, at)
      if (raw === undefined || !Number.isFinite(raw)) return { k: 'missing', why: at < env.now - 1e-9 ? `지연 채우는 중 — ${label(id)}의 ${((env.now - at) * 1000).toFixed(0)} ms 앞 값이 아직 없음` : `${label(id)} 값이 안 옴` }
      return { k: 'v', v: env.normalize(n, raw), src: [id], srcAt: { [id]: at } }
    }
    if (isBlendNode(n)) {
      const v = env.blendNow?.get(`${id}:${srcPort}`)
      return typeof v === 'number' && Number.isFinite(v) ? { k: 'v', v, src: [`${id}:${srcPort}`] /* MESH-EMBED-01: 잰 값도 사건의 받기(다단 사건이 이어짐) — 키 = mesh.ts blendKey */ } : { k: 'missing', why: `내장 Blender ${srcPort.slice(2)} 값이 아직 안 옴` }
    }
    if (n.kind === 'delay') {
      if (n.delay?.unit !== 'control-ticks') return { k: 'missing', why: `지연 단위 ${n.delay?.unit ?? '없음'}는 그물에서 계산 못 함` }
      return inp(id, 'in', at - n.delay.amount * CONTROL_TICK_S, depth + 1)
    }
    if (isGateNode(n)) {
      const open = incoming(id, GATE_OPEN).length ? inp(id, GATE_OPEN, at, depth + 1) : null
      if (open && open.k !== 'v') return open
      const isOpen = !!open && gateOpen(n, open.v)
      env.gates?.set(id, isOpen)
      if (!isOpen) return { k: 'closed', gate: id, why: open ? `${label(id)} 닫힘(열림 ${open.v.toFixed(3)} ≤ 문턱)` : `${label(id)}: 열림 입력이 안 이어져 닫힘` }
      const x = inp(id, 'in', at, depth + 1)
      return x.k === 'v' ? { ...x, src: uniq([...x.src, ...open!.src]), srcAt: mergeAt([x, open!]) } : x
    }
    if (n.kind === 'mapper' && n.code?.lang === 'expr' && !isStatefulExpr(n)) {
      const x = inp(id, 'in', at, depth + 1)
      if (x.k !== 'v') return x
      const r = runExpr(n.code.source, x.v, at)
      return r.finite && Number.isFinite(r.value) ? { k: 'v', v: r.value, src: x.src, ...(x.srcAt ? { srcAt: x.srcAt } : {}) } : { k: 'missing', why: `${label(id)}: 식 결과가 수가 아님` }
    }
    if (n.kind === 'mapper' && !n.code && !n.js && !n.wek) {
      const x = inp(id, 'in', at, depth + 1)
      return x.k === 'v' ? { k: 'v', v: x.v * mapperGain(p, id), src: x.src, ...(x.srcAt ? { srcAt: x.srcAt } : {}) } : x
    }
    const live = env.appLive?.get(srcPort && srcPort !== 'out' ? `${id}:${srcPort}` : id) ?? env.appLive?.get(id)
    if (typeof live === 'number' && Number.isFinite(live)) return { k: 'v', v: live, src: [] }
    return { k: 'missing', why: `${label(id)}: 그물이 따라 계산 못 하는 노드(${n.kind}) — 0을 섞어 보내지 않음` }
  }
  const inp = (id: NodeId, port: string, at: number, depth: number): MeshVal => {
    const es = incoming(id, port)
    if (!es.length) return { k: 'v', v: 0, src: [] }
    const policy = c.nodes[id]?.ports.find((x) => x.id === port && x.direction === 'in')?.combine
    if (es.length === 1 || !policy || (policy !== 'control-sum' && policy !== 'control-max' && policy !== 'control-priority')) return out(es[0]!, at, depth)
    const vals = es.map((e) => out(e, at, depth))
    if (policy === 'control-priority') {
      const first = vals.find((v) => v.k === 'v')
      if (first) return first
      return vals.find((v) => v.k === 'missing') ?? vals[0]!
    }
    const miss = vals.find((v) => v.k === 'missing')
    if (miss) return miss
    const got = vals.filter((v): v is Extract<MeshVal, { k: 'v' }> => v.k === 'v')
    if (!got.length) return vals[0]!
    return { k: 'v', v: policy === 'control-max' ? Math.max(...got.map((g) => g.v)) : got.reduce((a, g) => a + g.v, 0), src: uniq(got.flatMap((g) => g.src)), srcAt: mergeAt(got) }
  }
  return inp(nodeId, portId, env.now, 0)
}

/**
 * 받기 값의 시각 기록(그물 시계 초) — 지연 노드가 앞의 값을 읽는 곳. 한 받기마다 최근 HISTORY_S초.
 * at 이전의 가장 늦은 표본을 돌려줌. 그 표본이 FRESH_S보다 오래됐거나(값이 끊김) 기록이 at까지 거슬러 가지 않으면 없음(지어내지 않음).
 */
export const HISTORY_S = 10
export class ReadHistory {
  private xs = new Map<NodeId, { t: number; v: number }[]>()
  private readonly fresh: number
  constructor(freshS = 2.5) { this.fresh = freshS }
  push(id: NodeId, t: number, v: number) {
    let a = this.xs.get(id); if (!a) { a = []; this.xs.set(id, a) }
    if (a.length && a[a.length - 1]!.t >= t) a[a.length - 1] = { t, v }; else a.push({ t, v })
    while (a.length > 2 && t - a[1]!.t > HISTORY_S) a.shift()
  }
  at(id: NodeId, at: number): number | undefined {
    const a = this.xs.get(id); if (!a?.length || at < a[0]!.t - 1e-9) return undefined
    let lo = 0, hi = a.length - 1
    while (lo < hi) { const m = (lo + hi + 1) >> 1; if (a[m]!.t <= at + 1e-9) lo = m; else hi = m - 1 } // 1e-9: 지연 사건 시각(바뀐 때 + 지연) − 지연이 부동소수로 바뀐 때보다 조금 앞서도 그 표본(mesh-delay)
    const s = a[lo]!
    return at - s.t <= this.fresh ? s.v : undefined
  }
  /** 이 받기 값이 지금 끊김(새 값 안 옴) — 지금 시각 값은 그 뒤로 없음 */
  cut(id: NodeId, t: number) { const a = this.xs.get(id); if (a?.length && a[a.length - 1]!.t < t) a.push({ t, v: NaN }) }
  clear() { this.xs.clear() }
}
