/**
 * PK-12 2단계 — AI에게 주는 **함수 단위 힌트·포트 방향**(BUILD_SPEC PK-12 "topological target schema").
 * real-app 2026-11-07(qwen3:4b 실제 답)의 실패는 모델 탓만이 아니었다: 출력 포트를 "to"에 쓰고, 새 법칙의 x를 안 잇고, 결과에 안 닿는 노드를 더했다.
 * 도구가 "어느 포트가 입력/출력인지, 무엇이 이미 이어졌는지, 이 출력을 어디에 이으면 결과까지 가는지"를 주지 않았기 때문 — 그것을 그래프에서 **읽어** 준다.
 * 지어내지 않음: 모두 지금 작품 그래프·plan(실행자 판정)에서 계산. 저장 형식 안 바꿈. 취향·점수 없음.
 */
import type { NodeId, Project } from '../model/types.ts'
import { FUNCS, parseExpr } from '../model/expr.ts'
import { influence, plan, type Plan } from './plan.ts'

export interface PortHint { port: string; domain: string; unit?: string; from?: string[]; to?: string[] }
export interface NodeHint {
  id: NodeId
  in: PortHint[]
  out: PortHint[]
  /** 결과(소리·그림)까지 가는가 · 몇 단계 */
  reachesResult: boolean
  steps?: number
  /** 식 노드: 쓰는 함수·변수, x(in)가 이어졌나, 상태가 있나 — 함수 단위 힌트 */
  law?: { functions: string[]; variables: string[]; xConnected: boolean; stateful: boolean; parseError?: string }
}
const isHidden = (p: Project, id: NodeId) => { const n = p.composition.nodes[id]; return !n || n.kind === 'external' || n.kind === 'mapping' || !!n.effects?.includes('external-write') }

/** 식이 쓰는 함수·변수(글에서 — 해석기 FUNCS 목록과 대조) */
function lawOf(source: string, xConnected: boolean, picture = false): NonNullable<NodeHint['law']> {
  const r = parseExpr(source, { picture })
  const words = new Set(source.match(/[A-Za-z_][A-Za-z0-9_]*/g) ?? [])
  const functions = [...words].filter((w) => Object.hasOwn(FUNCS, w) || w === 'delay'), variables = [...words].filter((w) => ['x', 't', 'pi', 'prev', 'px', 'dt', ...(picture ? ['u', 'v'] : [])].includes(w))
  return { functions, variables, xConnected, stateful: r.ok ? r.usesState || r.sets.length > 0 : /prev|px/.test(source), ...(r.ok ? {} : { parseError: `${r.at}번째 글자: ${r.error}` }) }
}

export function nodeHints(p: Project, pl: Plan = plan(p)): NodeHint[] {
  const c = p.composition, edges = c.edgeOrder.map((e) => c.edges[e]!).filter(Boolean)
  return c.nodeOrder.filter((id) => !isHidden(p, id)).map((id) => {
    const n = c.nodes[id]!, inf = influence(pl, id)
    const ports = (dir: 'in' | 'out') => n.ports.filter((x) => x.direction === dir).map((x): PortHint => {
      const from = dir === 'in' ? edges.filter((e) => e.target.nodeId === id && e.target.portId === x.id && !isHidden(p, e.source.nodeId)).map((e) => `${e.source.nodeId}.${e.source.portId}`) : undefined
      const to = dir === 'out' ? edges.filter((e) => e.source.nodeId === id && e.source.portId === x.id && !isHidden(p, e.target.nodeId)).map((e) => `${e.target.nodeId}.${e.target.portId}`) : undefined
      return { port: x.id, domain: x.domain, ...(x.unit ? { unit: x.unit } : {}), ...(from ? { from } : {}), ...(to ? { to } : {}) }
    })
    const xConnected = edges.some((e) => e.target.nodeId === id && e.target.portId === 'in')
    return { id, in: ports('in'), out: ports('out'), reachesResult: !!inf.path, ...(inf.path ? { steps: inf.path.length - 1 } : {}), ...(n.code?.lang === 'expr' ? { law: lawOf(n.code.source, xConnected, n.kind === 'visual') } : {}) }
  })
}

/**
 * 이 출력을 어디에 이으면 결과까지 가나: 같은 도메인의 입력 포트 중 그 노드가 결과에 닿는 것(자기 자신·이미 이어진 짝 빼고).
 * 비어 있으면 빈 목록 — 억지 후보를 만들지 않음.
 */
export function resultTargets(p: Project, nodeId: NodeId, portId: string, limit = 6, pl: Plan = plan(p)): string[] {
  const c = p.composition, src = c.nodes[nodeId]?.ports.find((x) => x.id === portId && x.direction === 'out')
  if (!src) return []
  const reach = new Set(pl.nodes.filter((n) => influence(pl, n.id).path).map((n) => n.id))
  const taken = new Set(c.edgeOrder.map((e) => c.edges[e]!).filter((e) => e && e.source.nodeId === nodeId && e.source.portId === portId).map((e) => `${e.target.nodeId}.${e.target.portId}`))
  const out: string[] = []
  for (const id of c.nodeOrder) {
    if (id === nodeId || isHidden(p, id) || !reach.has(id)) continue
    for (const x of c.nodes[id]!.ports) if (x.direction === 'in' && x.domain === src.domain && !taken.has(`${id}.${x.id}`)) out.push(`${id}.${x.id}`)
    if (out.length >= limit) break
  }
  return out.slice(0, limit)
}

/** 결과에 안 닿는 노드 하나의 고칠 힌트(관찰 실패의 fix) */
export function reachFix(p: Project, nodeId: NodeId, pl: Plan = plan(p)): string | undefined {
  const n = p.composition.nodes[nodeId]
  if (!n) return undefined
  const outs = n.ports.filter((x) => x.direction === 'out').map((x) => ({ port: x.id, to: resultTargets(p, nodeId, x.id, 4, pl) })).filter((x) => x.to.length)
  if (!outs.length) return `${nodeId}의 출력과 같은 도메인의 입력 중 결과에 닿는 곳이 없어요 — 결과(Result)에 직접 잇거나 다른 종류를 쓰세요`
  return outs.map((x) => `${nodeId}.${x.port} → ${x.to.join(' | ')}`).join(' · ')
}
