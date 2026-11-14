/**
 * CW-504·505 뜯은 규칙의 Closure — "이 조각을 다른 곳에서 돌리려면 무엇이 필요한가"를 작품 그래프에서 **계산**한다(FRAG-01·BIND-01·CUT-01 정밀화).
 *
 * 고정 카탈로그가 아니다: 어떤 노드든 그래프에서 잘린 연결·상태 슬롯·effect 선언만 읽는다(새 종류의 생성 규칙도 잘리지 않음).
 *  - sockets  : 바깥에서 들어오던 연결(잘림) — 꽂을 때 무엇을 이어야 하는지. 이을 것이 없으면 그 입력은 0(조용히 지어내지 않음).
 *  - outlets  : 바깥으로 나가던 연결(잘림) — 원래 무엇을 움직였는지.
 *  - state    : 상태 슬롯. 뜯을 때 그 순간 상태를 담지 않으면 "처음부터 다시 생김" — 같은 모습이라고 하지 않음.
 *  - bindings : 바깥 입력·바깥 쓰기·장치 출력(effect) — 다른 곳에서는 장치·프로그램이 있어야 함.
 *  - replay   : 노드별 다시 돌리기 보증(replay.ts)의 가장 약한 것.
 *  - lineage  : 원래 작품 id·판·조각 지문(규칙 JSON의 FNV-1a) — 같은 원본에서 왔는지 비교용(암호학적 보증 아님).
 * runnable: 'runnable'(그대로 돌아감) · 'needs-inputs'(잘린 입력이 있음 — 이으면 원래처럼, 안 이으면 0) · 'needs-binding'(장치·프로그램 필요).
 */
import type { NodeId, Project } from '../model/types.ts'
import { replayOf, type ReplayGrade } from '../model/replay.ts'

/**
 * PK-09(§12.2 3단계): 뜯을 때 그 소켓의 원래 입력을 기록했나 — recorded(받은 그대로)·reconstructed(기록에서 다시 계산)·not-available(숫자 하나가 아닌 입력 등) +
 * 담은 구간(결과 시계) + 궤적 해시. 궤적 자체는 Closure 밖 독립 객체(CUT-01) — 여기는 참조만. 옛 조각에는 없음.
 */
export interface SocketRecord { status: 'recorded' | 'reconstructed' | 'not-available'; why: string; from: number; to: number; trajectory: string }
/**
 * PK-10: fromKind·fromPort·shape·tags = 원래 무엇에서 받았나(노드 종류·포트)와 이 입력의 값 형태·의미 태그 — 다른 작품에 다시 이을 때 ID가 달라도 역할·형태·의미로 후보를 찾는 근거.
 * 옛 조각에는 없음(그러면 이름·분야·단위로만 찾음).
 */
export interface Socket { nodeId: NodeId; portId: string; label: string; domain: string; unit?: string; from: string; fromKind?: string; fromPort?: string; shape?: string; tags?: string[]; record?: SocketRecord }
/** PK-10: toKind·toPort·unit = 원래 무엇의 어느 입력으로 갔나·내는 값의 단위(옛 조각에는 없음) */
export interface Outlet { nodeId: NodeId; portId: string; label: string; to: string; toKind?: string; toPort?: string; unit?: string }
export interface StateNeed { nodeId: NodeId; slot: string; label: string; carried: boolean; why: string }
export interface Binding { nodeId: NodeId; label: string; effect: string }
export interface Closure {
  nodes: NodeId[]
  sockets: Socket[]
  outlets: Outlet[]
  state: StateNeed[]
  bindings: Binding[]
  replay: { grade: ReplayGrade; byNode: Record<NodeId, ReplayGrade> }
  lineage: { projectId: string; revision: number; fingerprint: string }
  runnable: 'runnable' | 'needs-inputs' | 'needs-binding'
  /** PK-09: 이 조각을 위해 기록한 경계 궤적 참조(0..n — 궤적은 밖에 따로, CUT-01). 옛 조각에는 없음 */
  trajectories?: { id: string; hash: string; from: number; to: number }[]
}

const ORDER: ReplayGrade[] = ['deterministic', 'needs-state', 'needs-record', 'undeclared']
export const fnv1a = (s: string) => { let h = 0x811c9dc5; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 0x01000193) >>> 0; return h.toString(16).padStart(8, '0') }

export function closureOf(p: Project, ids: readonly NodeId[], ruleJson: string, revision: number, carriedState: ReadonlySet<string> = new Set()): Closure {
  const { nodes, edges, edgeOrder, nodeOrder } = p.composition
  const keep = new Set(ids.filter((id) => nodes[id]))
  const sockets: Socket[] = [], outlets: Outlet[] = []
  for (const eid of edgeOrder) {
    const e = edges[eid]
    if (!e) continue
    const inS = keep.has(e.source.nodeId), inT = keep.has(e.target.nodeId)
    if (inT && !inS) {
      const port = nodes[e.target.nodeId]!.ports.find((x) => x.id === e.target.portId)
      if (!sockets.some((s) => s.nodeId === e.target.nodeId && s.portId === e.target.portId))
        sockets.push({ nodeId: e.target.nodeId, portId: e.target.portId, label: port?.label ?? e.target.portId, domain: port?.domain ?? '?', ...(port?.unit ? { unit: port.unit } : {}), from: nodes[e.source.nodeId]?.label ?? e.source.nodeId,
          ...(nodes[e.source.nodeId] ? { fromKind: nodes[e.source.nodeId]!.kind, fromPort: e.source.portId } : {}), ...(port?.shape ? { shape: port.shape } : {}), ...(port?.tags?.length ? { tags: [...port.tags] } : {}) })
    } else if (inS && !inT) {
      const sp = nodes[e.source.nodeId]!.ports.find((x) => x.id === e.source.portId)
      outlets.push({ nodeId: e.source.nodeId, portId: e.source.portId, label: sp?.label ?? e.source.portId, to: nodes[e.target.nodeId]?.label ?? e.target.nodeId, ...(nodes[e.target.nodeId] ? { toKind: nodes[e.target.nodeId]!.kind, toPort: e.target.portId } : {}), ...(sp?.unit ? { unit: sp.unit } : {}) })
    }
  }
  const state: StateNeed[] = [], bindings: Binding[] = [], byNode: Record<NodeId, ReplayGrade> = {}
  for (const id of nodeOrder) {
    if (!keep.has(id)) continue
    const n = nodes[id]!
    for (const s of n.state ?? []) {
      const carried = carriedState.has(`${id}/${s.id}`)
      state.push({ nodeId: id, slot: s.id, label: s.label, carried, why: carried ? '그 순간 상태를 함께 담음' : '상태는 담지 않음 — 꽂으면 처음부터 다시 생김(같은 모습이 아닐 수 있음)' })
    }
    for (const ef of n.effects ?? []) if (ef === 'external-read' || ef === 'external-write' || ef === 'device-output') bindings.push({ nodeId: id, label: n.label, effect: ef })
    byNode[id] = replayOf(n).grade
  }
  const grade = Object.values(byNode).reduce<ReplayGrade>((w, g) => ORDER.indexOf(g) > ORDER.indexOf(w) ? g : w, 'deterministic')
  return {
    nodes: nodeOrder.filter((id) => keep.has(id)), sockets, outlets, state, bindings,
    replay: { grade, byNode },
    lineage: { projectId: p.id, revision, fingerprint: fnv1a(ruleJson) },
    runnable: bindings.some((b) => b.effect === 'external-read') ? 'needs-binding' : sockets.length ? 'needs-inputs' : 'runnable',
  }
}

/** 한 줄 설명(패널·라이브러리용). 비어 있는 말은 하지 않음 */
export function closureLine(c: Closure): string {
  const parts: string[] = []
  if (c.sockets.length) parts.push(`바깥에서 받아야 하는 것 ${c.sockets.map((s) => `${s.label}(원래 ${s.from}에서)`).join(', ')}`)
  const lost = c.state.filter((s) => !s.carried)
  if (lost.length) parts.push(`상태(${lost.map((s) => s.label).join(', ')})는 담지 않음 — 꽂으면 처음부터`)
  if (c.bindings.some((b) => b.effect === 'external-read')) parts.push('바깥 입력 장치가 있어야 함')
  const rec = c.sockets.filter((s) => s.record && s.record.status !== 'not-available')
  if (rec.length) parts.push(`원래 입력 기록 ${rec.length}개(${(rec[0]!.record!.to - rec[0]!.record!.from).toFixed(1)}초)`)
  const none = c.sockets.filter((s) => s.record?.status === 'not-available')
  if (none.length) parts.push(`기록 못 한 입력 ${none.map((s) => s.label).join(', ')}(단독 실행에서 비어 있음)`)
  return parts.join(' · ') || '그대로 돌아감(잘린 입력·상태·장치 없음)'
}
