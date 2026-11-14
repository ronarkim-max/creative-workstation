/**
 * PK-10: 이식 뒤 — ID 대응표로 궤적 열쇠 옮기기. trajectory.ts에서 옮김(크기 상한 — 동작 그대로, 2026-11-14).
 */
import type { GraphNode, NodeId } from '../model/types.ts'
import { fnv1a } from './closure.ts'
import { hashOf, type FragmentTrajectory, type StateRecord } from './trajectory.ts'

// ───────────────────────────── PK-10: 이식 뒤 — ID 대응표로 궤적 열쇠 옮기기 ─────────────────────────────

/** 규칙 둘이 이름(라벨)·출처 태그·연결 ID만 다르고 같은 계산인가(노드 ID는 idOf로 맞춤) */
function sameRuleUnder(oldRule: string, newRule: string, idOf: ReadonlyMap<NodeId, NodeId>): boolean {
  try {
    const a = JSON.parse(oldRule) as { nodes: GraphNode[]; edges: { source: { nodeId: string; portId: string }; target: { nodeId: string; portId: string } }[] }
    const b = JSON.parse(newRule) as typeof a
    const norm = (n: GraphNode, id: string) => JSON.stringify({ ...n, id, label: '', tags: (n.tags ?? []).filter((t) => !t.startsWith('lineage:')) })
    if (a.nodes.length !== b.nodes.length || a.edges.length !== b.edges.length) return false
    const bn = new Map(b.nodes.map((n) => [n.id, n]))
    for (const n of a.nodes) { const to = idOf.get(n.id), m = to ? bn.get(to) : undefined; if (!m || norm(n, to!) !== norm(m, to!)) return false }
    const e = (x: (typeof a.edges)[number], map: (s: string) => string | undefined) => `${map(x.source.nodeId)}.${x.source.portId}>${map(x.target.nodeId)}.${x.target.portId}`
    const ea = new Set(a.edges.map((x) => e(x, (s) => idOf.get(s)))), eb = b.edges.map((x) => e(x, (s) => s))
    return eb.every((x) => ea.has(x))
  } catch { return false }
}

/**
 * 붙이면 노드 ID가 바뀐다(원래 ID-붙임표시). 궤적의 열쇠(소켓·바깥 입력·상태·출력·사건·effect·소리)를 대응표로 옮겨, B 안에 붙은 그 조각을 **같은 기록으로** 다시 잴 수 있게 한다.
 * newRuleJson(B에서 그 노드들로 다시 뽑은 규칙)이 라벨·태그·연결 ID 말고 같은 계산이면 지문도 새 규칙 것으로(→ 재현 검사 'check'), 아니면 옛 지문 그대로(→ 'drive' — 고쳐 붙였음).
 */
/** 조각의 잘린 입력(소켓)도 같은 대응표로 — B 안에 붙은 조각을 **원래 인터페이스**(A에서 잘린 그대로)로 다시 잴 때. B에서 실제로 이은 것과는 별개 */
export const remapSockets = <S extends { nodeId: NodeId }>(sockets: readonly S[], idOf: ReadonlyMap<NodeId, NodeId>): S[] => sockets.map((s) => ({ ...s, nodeId: idOf.get(s.nodeId) ?? s.nodeId }))
export function remapTrajectory(t: FragmentTrajectory, idOf: ReadonlyMap<NodeId, NodeId>, newRuleJson?: string, oldRuleJson?: string): { trajectory: FragmentTrajectory; sameRule: boolean } {
  const id = (x: NodeId) => idOf.get(x) ?? x
  const key = (k: string) => { const i = k.indexOf(':'); return i < 0 ? id(k) : `${id(k.slice(0, i))}${k.slice(i)}` }
  const sock = (k: string) => { const i = k.lastIndexOf('.'); return `${id(k.slice(0, i))}${k.slice(i)}` }
  const same = !!newRuleJson && !!oldRuleJson && fnv1a(oldRuleJson) === t.fragment.fingerprint && sameRuleUnder(oldRuleJson, newRuleJson, idOf)
  const st = (s: StateRecord): StateRecord => ({ ...s, nodeId: id(s.nodeId), data: s.data.map((a) => [...a]), scalars: { ...s.scalars }, hidden: [...s.hidden] })
  const out: FragmentTrajectory = {
    ...t,
    fragment: { nodes: t.fragment.nodes.map(id), fingerprint: same ? fnv1a(newRuleJson!) : t.fragment.fingerprint },
    sockets: t.sockets.map((s) => ({ ...s, key: sock(s.key), nodeId: id(s.nodeId), values: [...s.values] })),
    externals: t.externals.map((s) => ({ ...s, nodeId: id(s.nodeId), values: [...s.values] })),
    state: t.state.map(st),
    outputs: t.outputs.map((o) => ({ ...o, key: key(o.key), nodeId: id(o.nodeId), values: [...o.values] })),
    events: t.events.map((e) => ({ ...e, nodeId: id(e.nodeId), indices: [...e.indices] })),
    effects: t.effects.map((e) => ({ ...e, nodeId: id(e.nodeId) })),
    audio: t.audio.map((a) => ({ ...a, voiceId: id(a.voiceId) })),
    invalidations: t.invalidations.map((x) => ({ ...x, ...(x.nodeId ? { nodeId: id(x.nodeId) } : {}) })),
    ...(t.end ? { end: { t: t.end.t, state: t.end.state.map(st) } } : {}),
    hash: '',
  }
  out.hash = hashOf(out)
  return { trajectory: out, sameRule: same }
}
