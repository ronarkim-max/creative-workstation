/**
 * COMBINE-01 (2026-11-18) — **서로 다른 프로그램의 구조 조각**(Max 패치 사슬 · Blender GN 수학 사슬 · 르네트 식)을 이어 붙여
 * 하나의 새 도구(작품 안에서 실제로 도는 식 노드 사슬)로 만든다(노션 10절 ⚪).
 *  - 조각 읽기는 기존 것을 그대로 씀: Max = maxpat-rule.ruleFromMaxpat(정수 계산까지 Max 뜻 그대로 옮긴 식) · Blender = gn-rule.gnRule · 르네트 = 식 글 그대로.
 *  - 잇기 전에 입출력 단위를 검사(model/units.unitRelation — 기존 CW-307 규칙): 같은 차원 다른 단위는 **사이에 배율 식 노드를 보이게 넣고**,
 *    차원이 다르면 잇지 않고 이유를 말함(Mapping으로 뜻을 정해야 함). 단위를 모르면 "모름 — 값 그대로"라고 적음(몰래 맞추지 않음).
 *  - 결과는 보통 식 노드들(사람이 하나씩 고치고 지울 수 있음) — 새 엔진·새 저장소 없음. 도구로 저장은 기존 도구(skill) 경로.
 *  - 원본 등급은 조각마다 그대로(Max·Blender에서 옮긴 식 = RECONSTRUCTED: 원본 프로그램 실행 결과와 따로 대조해야 함 — tools/combine-measure.ts).
 */
import { exprNode } from './templates.ts'
import { gnRule } from './gn-rule.ts'
import { ruleFromMaxpat } from './maxpat-rule.ts'
import type { MaxpatAnalysis } from './maxpat-analyze.ts'
import type { GnGroup } from './blend-sidecar.ts'
import { exprParsed, runExpr } from '../model/expr.ts'
import { unitRelation, type UnitRelation } from '../model/units.ts'
import type { Op } from '../model/commands.ts'
import type { GraphNode, NodeId } from '../model/types.ts'

export type PieceOrigin = 'max' | 'blender' | 'renat'
export const ORIGIN_TEXT: Record<PieceOrigin, string> = { max: 'Max', blender: 'Blender', renat: '르네트' }
export interface PieceUnits { in?: string; out?: string }
export interface CombinePiece { origin: PieceOrigin; name: string; source: string; from: string; grade: 'SOURCE_VERIFIED' | 'RECONSTRUCTED'; units: PieceUnits; notes: string[] }
export type PieceError = { error: string; at?: string }

export function pieceFromMax(a: MaxpatAnalysis, targetPath: string, name: string, units: PieceUnits = {}): CombinePiece | PieceError {
  const r = ruleFromMaxpat(a, targetPath, 'exact')
  if ('error' in r) return { error: `Max ${a.source.name}: ${r.error}`, ...(r.at ? { at: r.at } : {}) }
  return { origin: 'max', name, source: r.source, from: `${a.source.name} ${r.input.label} → ${r.steps.map((s) => s.text).join(' → ')}`, grade: 'RECONSTRUCTED', units, notes: r.notes }
}
export function pieceFromGn(g: GnGroup, endNode: string, name: string, units: PieceUnits = {}): CombinePiece | PieceError {
  const end = g.nodes.find((n) => n.name === endNode)
  if (!end) return { error: `Blender ${g.name}: ${endNode} 노드가 없어요` }
  const r = gnRule(g, end)
  if (!r) return { error: `Blender ${g.name}: ${endNode}까지가 숫자 입력 하나의 수학 사슬이 아니에요(입력 여럿·모르는 연산·형상 노드) — 조각으로 옮기지 않아요`, at: endNode }
  return { origin: 'blender', name, source: r.source, from: `${g.name} 입력 ${r.input} → 노드 ${r.steps.length}개 → ${endNode}`, grade: 'RECONSTRUCTED', units, notes: [] }
}
export function pieceFromExpr(source: string, name: string, units: PieceUnits = {}): CombinePiece | PieceError {
  const p = exprParsed(source)
  if (!p.ok) return { error: `식을 읽을 수 없어요: ${p.error}` }
  return { origin: 'renat', name, source, from: '르네트 식', grade: 'SOURCE_VERIFIED', units, notes: [] }
}

export interface CombineJoin { after: number; from?: string; to?: string; relation: UnitRelation['kind']; factor?: number; says: string }
export interface CombinedTool { name: string; pieces: CombinePiece[]; joins: CombineJoin[]; nodes: GraphNode[]; says: string }

/** 차례대로 이음: 앞 조각의 출력 → 다음 조각의 x. 단위 사정은 줄마다 남김 */
export function combinePieces(name: string, pieces: readonly CombinePiece[], idPrefix = 'node-cb'): CombinedTool | PieceError {
  if (pieces.length < 2) return { error: '조각이 둘 이상이어야 이어요' }
  const nodes: GraphNode[] = [], joins: CombineJoin[] = []
  const tag = (pc: CombinePiece) => [`combine:${pc.origin}`, `combine-grade:${pc.grade}`]
  for (let i = 0; i < pieces.length; i++) {
    const pc = pieces[i]!
    if (i > 0) {
      const prev = pieces[i - 1]!, rel = unitRelation(prev.units.out, pc.units.in)
      if (rel.kind === 'mismatch') return { error: `${ORIGIN_TEXT[prev.origin]} ${prev.name}(${prev.units.out}) → ${ORIGIN_TEXT[pc.origin]} ${pc.name}(${pc.units.in}): 단위의 차원이 달라 잇지 않아요(${rel.from} → ${rel.to}) — 사이에 Mapping으로 뜻을 정해 주세요`, at: String(i) }
      if (rel.kind === 'convert') {
        const f = Number(rel.factor.toPrecision(12))
        const conv = { ...exprNode(`${idPrefix}-${i}u`, `x * ${f}`), label: `단위 ${prev.units.out} → ${pc.units.in}` }
        conv.ports = conv.ports.map((q) => ({ ...q, unit: q.direction === 'in' ? prev.units.out : pc.units.in }))
        conv.tags = ['combine:unit']
        nodes.push(conv)
        joins.push({ after: i - 1, from: prev.units.out, to: pc.units.in, relation: 'convert', factor: f, says: `${prev.units.out} → ${pc.units.in}: 사이에 x * ${f} 식 노드를 넣음(보이고 고칠 수 있음)` })
      } else joins.push({ after: i - 1, ...(prev.units.out ? { from: prev.units.out } : {}), ...(pc.units.in ? { to: pc.units.in } : {}), relation: rel.kind, says: rel.kind === 'same' ? `같은 단위(${pc.units.in})` : '단위를 모름 — 값 그대로 넘김(맞는지 사람이 봐야 함)' })
    }
    const n = { ...exprNode(`${idPrefix}-${i}`, pc.source), label: `${ORIGIN_TEXT[pc.origin]}: ${pc.name}` }
    n.ports = n.ports.map((q) => ({ ...q, ...(q.direction === 'in' && pc.units.in ? { unit: pc.units.in } : {}), ...(q.direction === 'out' && pc.units.out ? { unit: pc.units.out } : {}) }))
    n.tags = tag(pc)
    nodes.push(n)
  }
  return { name, pieces: [...pieces], joins, nodes, says: `${pieces.map((p) => `${ORIGIN_TEXT[p.origin]} ${p.name}`).join(' → ')} · 식 노드 ${nodes.length}개(단위 노드 ${nodes.length - pieces.length}개)` }
}
/** 작품에 넣는 명령: 노드 추가 + 사슬 연결 + (있으면) from → 머리, 꼬리 → to. 실행 취소 한 칸(부르는 쪽이 한 거래로 보냄) */
export function combineOps(t: CombinedTool, from?: { nodeId: NodeId; portId: string }, to?: { nodeId: NodeId; portId: string }, at = { x: 120, y: 120 }): Op[] {
  const ops: Op[] = t.nodes.map((n, i) => ({ type: 'node.add', args: { node: n, position: { x: at.x + i * 180, y: at.y } } }) as Op)
  const e = (id: string, s: { nodeId: string; portId: string }, d: { nodeId: string; portId: string }): Op => ({ type: 'edge.connect', args: { edge: { id, source: s, target: d } } }) as Op
  for (let i = 1; i < t.nodes.length; i++) ops.push(e(`${t.nodes[i]!.id}-e`, { nodeId: t.nodes[i - 1]!.id, portId: 'out' }, { nodeId: t.nodes[i]!.id, portId: 'in' }))
  if (from) ops.push(e(`${t.nodes[0]!.id}-ein`, from, { nodeId: t.nodes[0]!.id, portId: 'in' }))
  if (to) ops.push(e(`${t.nodes.at(-1)!.id}-eout`, { nodeId: t.nodes.at(-1)!.id, portId: 'out' }, to))
  return ops
}

/** 내부 식 엔진으로 차례대로(작품 그래프 없이 — 사람이 읽는 확인용. 작품 안 실행은 결과 바퀴가 함) */
export function runCombined(t: CombinedTool, x: number): number {
  let v = x
  for (const n of t.nodes) v = runExpr(n.code!.source, v, 0).value
  return v
}
