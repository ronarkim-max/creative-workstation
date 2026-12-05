/**
 * LAW-TRANSFER-01 (2026-11-25, 가이드 P1-06 "원리만 뽑아 다른 매체 노드에 적용 · 단순 복제에 그치지 않게") —
 * 작품 안 식 노드(글로 쓴 계산 규칙 x → 값) 하나의 **규칙만** 골라, 다른 매체(소리·3D·그림·입자…)의 조절 입력에 쓴다.
 *
 * 조각 이식(PK-10 port-plan)과 다른 점: 조각의 노드·상태·잘린 입력 전부가 아니라 **식 글 하나**만 옮기고, 그 규칙이 원래 내던 값의 범위를
 * 새 대상이 받는 범위로 맞춘다(같은 규칙의 "모양"을 다른 매체의 말로 다시 씀 — 값 그대로 복사가 아님).
 *  - 규칙: 원래 식 글 그대로 새 식 노드(사람이 구조에서 바로 고침 · 원래 식 노드·원래 연결은 그대로 둠).
 *  - 입력 x: 원래 식이 받던 원천을 그대로(같은 신호가 두 매체를 같은 규칙으로 움직임). 사람이 다른 원천으로 바꿀 수 있음.
 *  - 범위: port-map.ts 기본 Mapping(MAP-02 · TYPE-01)을 연결 위 보통 식 노드로. 받는 쪽 범위 = 같은 이름 매개변수의 **선언 범위**(MAP-02 원문) >
 *    지금 그 입력이 실제로 받는 값(관찰) > 없음(정하지 않고 그대로 + 확인 필요 — 지어내지 않음).
 *  - 단위: 차원이 다르면 후보에서 빼고 이유(TYPE-01). 0-지연 고리가 생기는 곳(새 대상이 식의 입력 쪽)도 빼고 이유.
 *  - 원래와 무엇이 다른지: 줄마다 근거 등급 — 실제(글·연결을 그대로 옮김, 앱 결과 바퀴로 잰 값) · 재구성(관찰 범위에서 정한 선형 맞춤) · 추정(근거가 모자라 정하지 않은 것).
 * 한 트랜잭션(실행 취소 한 번). 점수·순위 없음 — 원시 수치만.
 */
import { executeTransaction, type Op } from '../model/commands.ts'
import { analyzeExecution } from '../model/execution.ts'
import { unitRelation } from '../model/units.ts'
import type { GraphNode, NodeId, Project } from '../model/types.ts'
import { exprNode } from './templates.ts'
import { isStatefulExpr } from './control-graph.ts'
import { isShape } from './fragment.ts'
import { defaultMapping, mappingNode, observedRange, rangeText, type PortMapping, type RangeObs } from './port-map.ts'
import { diffSeries, elapsedOf, plainGrid, runProject, type RunGrid } from './port-run.ts'

export const LAW_TRANSFER_TAG = 'law-transfer'
export type LawGrade = '실제' | '재구성' | '추정'
export interface LawTarget { nodeId: NodeId; portId: string; label: string; media: string; replaces: string | null; unit: 'same' | 'unknown' | 'convert'; otherMedia: boolean }
export interface LawTargets { ok: boolean; why?: string; source?: string; from: { media: string[]; to: string[] }; targets: LawTarget[]; excluded: { label: string; why: string }[] }
export interface LawDiff { what: string; original: string; transferred: string; grade: LawGrade }
export interface LawTransfer {
  ops: Op[]; lawId: NodeId; mappingId: NodeId | null; mapping: PortMapping; after: Project
  /** 원래와 무엇이 다른지(줄마다 근거 등급) */
  diffs: LawDiff[]
  /** 같은 입력에서 원래 식과 새 식의 출력 차(앱 결과 바퀴 · 같은 출발) — 규칙이 그대로 옮겨졌는지 */
  lawCheck: { maxAbs: number | null; compared: number }
  /** 새 대상이 받는 값: 전 · 후 */
  received: { before: RangeObs | null; after: RangeObs | null }
  grid: string
}

const isLaw = (n: GraphNode | undefined): n is GraphNode => !!n && n.kind === 'mapper' && n.code?.lang === 'expr'
/** 매체 이름(사람 말) — 결과 화면에서 무엇을 움직이는가 */
export function mediaOf(n: GraphNode): string {
  if (n.kind === 'audio') return '소리'
  if (n.kind === 'visual') return isShape(n) ? '3D' : '그림'
  if (n.kind === 'output') return '결과'
  if (n.kind === 'external' || n.kind === 'mapping') return '바깥 프로그램'
  if (n.code?.lang === 'expr' || n.js) return '식'
  return '조절'
}
const ins = (p: Project, id: NodeId, port: string) => p.composition.edgeOrder.map((e) => p.composition.edges[e]!).filter((e) => e && e.target.nodeId === id && e.target.portId === port)
const outs = (p: Project, id: NodeId) => p.composition.edgeOrder.map((e) => p.composition.edges[e]!).filter((e) => e && e.source.nodeId === id)
/** 식 노드에 값을 보내는 모든 노드(거슬러 올라감) — 거기로 보내면 고리 */
function upstream(p: Project, id: NodeId): Set<NodeId> {
  const seen = new Set<NodeId>([id]), stack = [id]
  while (stack.length) { const x = stack.pop()!; for (const e of p.composition.edgeOrder.map((k) => p.composition.edges[k]!)) if (e && e.target.nodeId === x && !seen.has(e.source.nodeId)) { seen.add(e.source.nodeId); stack.push(e.source.nodeId) } }
  return seen
}

/** 이 식의 규칙을 쓸 수 있는 곳(다른 매체가 앞) · 뺀 곳과 이유 */
export function lawTargets(p: Project, lawId: NodeId): LawTargets {
  const law = p.composition.nodes[lawId]
  const empty = { from: { media: [], to: [] }, targets: [], excluded: [] }
  if (!isLaw(law)) return { ok: false, why: '조절 식 노드(글로 쓴 규칙)만 원리를 옮길 수 있어요 — 식 소리·식 그림·자유 코드는 아직 아님', ...empty }
  const toEdges = outs(p, lawId), fromNodes = toEdges.map((e) => p.composition.nodes[e.target.nodeId]).filter((n): n is GraphNode => !!n)
  const fromMedia = [...new Set(fromNodes.map(mediaOf))]
  const outUnit = fromNodes.flatMap((n) => n.ports.filter((q) => toEdges.some((e) => e.target.nodeId === n.id && e.target.portId === q.id)).map((q) => q.unit)).find((u) => u !== undefined)
  const up = upstream(p, lawId), targets: LawTarget[] = [], excluded: LawTargets['excluded'] = []
  for (const id of p.composition.nodeOrder) {
    const n = p.composition.nodes[id]!
    if (id === lawId) continue
    for (const q of n.ports) {
      if (q.direction !== 'in' || q.domain !== 'control') continue
      const label = `${n.label} · ${q.label}`
      if (toEdges.some((e) => e.target.nodeId === id && e.target.portId === q.id)) { excluded.push({ label, why: '이미 이 식을 받는 곳' }); continue }
      if (up.has(id)) { excluded.push({ label, why: '이 식의 입력 쪽이라 고리가 생겨요(0-지연)' }); continue }
      if (n.kind === 'external' || n.kind === 'mapping' || n.effects?.includes('external-write')) { excluded.push({ label, why: '바깥 프로그램에 쓰는 노드 — 여기서는 새로 쓰지 않아요(PK-18 전)' }); continue }
      const rel = unitRelation(outUnit, q.unit)
      if (rel.kind === 'mismatch') { excluded.push({ label, why: `단위 차원이 달라요(${outUnit} ↔ ${q.unit})` }); continue }
      const cur = ins(p, id, q.id)[0]
      const media = mediaOf(n)
      targets.push({ nodeId: id, portId: q.id, label, media, replaces: q.accepts === 'single' && cur ? (p.composition.nodes[cur.source.nodeId]?.label ?? cur.source.nodeId) : null, unit: rel.kind === 'same' ? 'same' : rel.kind === 'convert' ? 'convert' : 'unknown', otherMedia: !fromMedia.includes(media) })
    }
  }
  targets.sort((a, b) => Number(b.otherMedia) - Number(a.otherMedia))
  return { ok: true, source: law.code!.source, from: { media: fromMedia, to: fromNodes.map((n) => n.label) }, targets, excluded }
}

/** 원래 식의 출력이 가던 첫 입력(단위·이름) */
const firstDest = (p: Project, lawId: NodeId) => { const e = outs(p, lawId)[0]; const n = e ? p.composition.nodes[e.target.nodeId] : undefined; return { node: n, port: n?.ports.find((q) => q.id === e?.target.portId) } }

/** 규칙만 옮기기(한 트랜잭션 ops) + 원래와 무엇이 다른지. 원래 작품은 바뀌지 않음(dry-run 사본에서 잼) */
export function buildLawTransfer(p: Project, lawId: NodeId, target: { nodeId: NodeId; portId: string }, suffix: string, grid: Pick<RunGrid, 't' | 'dt' | 'from'> = plainGrid(4)): LawTransfer {
  const list = lawTargets(p, lawId)
  if (!list.ok) throw new Error(list.why)
  const t = list.targets.find((x) => x.nodeId === target.nodeId && x.portId === target.portId)
  if (!t) throw new Error(list.excluded.find((x) => x.label.startsWith(p.composition.nodes[target.nodeId]?.label ?? '\0'))?.why ?? '이 입력에는 규칙을 쓸 수 없어요')
  const to = { nodeId: t.nodeId, portId: t.portId } // 고른 것의 다른 칸(label 등)이 연결에 섞이지 않게
  const law = p.composition.nodes[lawId]!, dstNode = p.composition.nodes[t.nodeId]!, dstPort = dstNode.ports.find((q) => q.id === t.portId)!
  // 1) 원래 작품에서 잼: 원래 식의 출력 범위 · 새 대상이 지금 받는 값
  const before = runProject(p, grid, { probes: [{ key: 'law', nodeId: lawId, portId: 'out' }, { key: 'dst', nodeId: t.nodeId, portId: t.portId, direction: 'in' }] })
  const where = `원래 작품 · ${grid.from}`
  const srcObs = observedRange(before.probes[0]!, `${law.label} 출력 · ${where}`), dstObs = observedRange(before.probes[1]!, `${t.label}이(가) 받던 값 · ${where}`)
  const declared = dstNode.params.find((x) => x.id === t.portId)
  const dstRange: RangeObs | null = declared ? { min: declared.min, max: declared.max, mean: (declared.min + declared.max) / 2, n: 0, missing: 0, where: `${dstNode.label} · ${declared.label} 선언 범위`, evidence: 'SOURCE_VERIFIED' } : dstObs
  const origDest = firstDest(p, lawId)
  const mapping = defaultMapping({ srcUnit: origDest.port?.unit, dstUnit: dstPort.unit, src: srcObs, dst: dstRange, srcName: `${law.label} 출력`, dstName: t.label })
  // 2) ops: 규칙 노드(같은 글) ← 같은 원천 · → (범위 바꾸기) → 새 대상
  const lawIdNew = `law-${suffix}`, mapId = `law-${suffix}-map`
  const node = exprNode(lawIdNew, law.code!.source)
  node.label = `${law.label} · 원리 → ${dstNode.label}`.slice(0, 120)
  node.tags = [LAW_TRANSFER_TAG, `law-from:${lawId}`.slice(0, 200)]
  const pos = p.layout.nodes[lawId] ?? { x: 0, y: 0 }
  const ops: Op[] = [{ type: 'node.add', args: { node, position: { x: pos.x, y: pos.y + 180 } } }]
  const sources = ins(p, lawId, 'in')
  sources.forEach((e, i) => ops.push({ type: 'edge.connect', args: { edge: { id: `law-${suffix}-in${i}`, source: e.source, target: { nodeId: lawIdNew, portId: 'in' } } } }))
  const mNode = mappingNode(mapId, mapping, `${law.label} → ${t.label}`)
  const replace = dstPort.direction === 'in' && dstPort.accepts === 'single' && !!t.replaces
  if (mNode) {
    ops.push({ type: 'node.add', args: { node: mNode, position: { x: pos.x + 220, y: pos.y + 180 } } })
    ops.push({ type: 'edge.connect', args: { edge: { id: `law-${suffix}-m`, source: { nodeId: lawIdNew, portId: 'out' }, target: { nodeId: mapId, portId: 'in' } } } })
    ops.push({ type: 'edge.connect', args: { edge: { id: `law-${suffix}-out`, source: { nodeId: mapId, portId: 'out' }, target: to }, ...(replace ? { replace: true } : {}) } })
  } else ops.push({ type: 'edge.connect', args: { edge: { id: `law-${suffix}-out`, source: { nodeId: lawIdNew, portId: 'out' }, target: to }, ...(replace ? { replace: true } : {}) } })
  const dry = executeTransaction({ document: p, revision: 0 }, { id: 'law-check', label: 'check', origin: 'user', ops })
  if (!dry.ok) throw new Error(`쓸 수 없어요: ${dry.error.message}`)
  const ex = analyzeExecution(dry.state.document.composition)
  if (ex.ok) for (const e of ex.edges) if (e.edgeId.startsWith(`law-${suffix}`) && e.status === 'blocked') throw new Error(`쓸 수 없어요: ${e.edgeId} 연결이 막혀요(${e.reasons.join(', ')})`)
  // 3) 사본에서 잼: 같은 입력에서 원래 식 = 새 식인가 · 새 대상이 받는 값
  const after = runProject(dry.state.document, grid, { probes: [{ key: 'law', nodeId: lawId, portId: 'out' }, { key: 'new', nodeId: lawIdNew, portId: 'out' }, { key: 'dst', nodeId: t.nodeId, portId: t.portId, direction: 'in' }] })
  const e = elapsedOf(grid), check = diffSeries(e, after.probes[0]!, after.probes[1]!)
  const recvAfter = observedRange(after.probes[2]!, `${t.label}이(가) 받는 값 · 옮긴 뒤 사본 · ${grid.from}`)
  const stateful = isStatefulExpr(law)
  const fmtN = (v: number | null) => (v === null ? '잴 수 없음' : v.toExponential(2))
  const diffs: LawDiff[] = [
    { what: '규칙(식 글)', original: law.code!.source, transferred: law.code!.source, grade: '실제' },
    { what: '입력 x', original: sources.length ? sources.map((s) => p.composition.nodes[s.source.nodeId]?.label ?? s.source.nodeId).join(' + ') : '없음(0)', transferred: sources.length ? '같은 원천' : '없음(0) — 구조에서 이어 주세요', grade: '실제' },
    { what: '규칙이 그대로 옮겨졌나', original: `${law.label} 출력`, transferred: `같은 입력에서 차 최대 ${fmtN(check.maxAbs)} (${check.compared}바퀴)`, grade: '실제' },
    { what: '매체', original: list.from.media.join('·') || '이어진 곳 없음', transferred: t.media, grade: '실제' },
    { what: '값 범위', original: rangeText(srcObs), transferred: mapping.mode === 'none' ? `그대로(${mapping.why})` : `${rangeText(dstRange)} (${mapping.why})`, grade: mapping.basis === 'TYPE-01' ? '실제' : mapping.basis === 'MAP-02' ? '재구성' : '추정' },
    { what: '받는 곳이 받는 값', original: `${rangeText(dstObs)}${t.replaces ? ` · ${t.replaces}에서` : ''}`, transferred: `${rangeText(recvAfter)}${t.replaces ? ` · ${t.replaces} 연결은 빠짐` : ''}`, grade: '실제' },
    ...(stateful ? [{ what: '시간 상태(prev·delay·이름 줄)', original: '지금까지 쌓인 기억', transferred: '처음부터 시작 — 원래 식의 쌓인 기억은 담지 않음(시간이 지나면 달라질 수 있음)', grade: '추정' as const }] : []),
    { what: '원래 작품', original: `${law.label} → ${list.from.to.join(', ') || '없음'}`, transferred: '그대로(지우거나 바꾸지 않음)', grade: '실제' },
  ]
  return { ops, lawId: lawIdNew, mappingId: mNode ? mapId : null, mapping, after: dry.state.document, diffs, lawCheck: { maxAbs: check.maxAbs, compared: check.compared }, received: { before: dstObs, after: recvAfter }, grid: grid.from }
}
