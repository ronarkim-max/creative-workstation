/**
 * 뜯은 규칙 붙이기(해체·재조합): 물체를 뜯을 때 함께 담은 "만드는 규칙"(실제 그래프 부분 {nodes, edges})을
 * 지금 작품에 새 노드·연결로 붙인다. ID는 겹치지 않게 새로 짓고(뒤에 붙임 표시), 원래 작품·라이브러리 항목은 그대로.
 * 붙인 규칙은 결과(Result)에 이어지지 않은 채로 들어간다 — 어디에 이을지는 사람이 구조에서 정한다(지어서 잇지 않음).
 * 라이브러리는 이 컴퓨터 저장소에서 읽은 것이라, 붙인 결과를 작품 파일 열기와 같은 엄격한 검사로 한 번 더 확인한다(어긋나면 통째로 거절).
 */
import { executeTransaction, type Op } from '../model/commands.ts'
import { parseProject, serializeProject } from '../model/session.ts'
import { extractRule } from './object.ts'
import type { Edge, GraphNode, Project } from '../model/types.ts'

export function buildRulePaste(project: Project, ruleJson: string, suffix: string, from?: Record<string, { x: number; y: number }>): { ops: Op[]; ids: string[] } {
  let rule: { nodes?: unknown; edges?: unknown }
  try { rule = JSON.parse(ruleJson) as typeof rule } catch { throw new Error('규칙을 읽을 수 없어요(저장된 내용이 깨졌어요).') }
  if (!Array.isArray(rule.nodes) || !Array.isArray(rule.edges) || rule.nodes.length === 0) throw new Error('붙일 규칙 노드가 없어요.')
  if (rule.nodes.length > 64 || rule.edges.length > 256) throw new Error('규칙이 너무 커요.')
  if (!/^[A-Za-z0-9_-]{1,16}$/.test(suffix)) throw new Error('붙임 표시가 올바르지 않아요.')
  const map = new Map<string, string>()
  for (const n of rule.nodes as GraphNode[]) {
    if (typeof n?.id !== 'string') throw new Error('규칙 노드 ID가 없어요.')
    const id = `${n.id}-${suffix}`.slice(0, 128)
    if (Object.hasOwn(project.composition.nodes, id) || map.has(n.id)) throw new Error('규칙 노드 ID가 겹쳐요.')
    map.set(n.id, id)
  }
  const xs = Object.values(project.layout.nodes).map((p) => p.x), ys = Object.values(project.layout.nodes).map((p) => p.y)
  const x0 = (xs.length ? Math.min(...xs) : 0), y0 = (ys.length ? Math.max(...ys) : 0) + 180
  // 원래 자리(from)가 있으면 서로의 위치를 그대로 두고 통째로 아래로 옮긴다(장면 그대로). 없으면 한 줄로.
  const src = (rule.nodes as GraphNode[]).map((n) => from?.[n.id]).filter((q): q is { x: number; y: number } => !!q && Number.isFinite(q.x) && Number.isFinite(q.y))
  const sx = src.length ? Math.min(...src.map((q) => q.x)) : 0, sy = src.length ? Math.min(...src.map((q) => q.y)) : 0
  const ops: Op[] = (rule.nodes as GraphNode[]).map((n, i) => {
    const q = from?.[n.id], position = q && src.length === (rule.nodes as GraphNode[]).length ? { x: x0 + q.x - sx, y: y0 + q.y - sy } : { x: x0 + i * 240, y: y0 }
    return { type: 'node.add', args: { node: { ...structuredClone(n), id: map.get(n.id)!, label: `${n.label} · 붙임`.slice(0, 128) }, position } }
  })
  for (const e of rule.edges as Edge[]) {
    const s = map.get(e?.source?.nodeId), t = map.get(e?.target?.nodeId)
    if (!s || !t || typeof e.id !== 'string') continue // 규칙 밖으로 나가는 연결은 담지 않았다
    ops.push({ type: 'edge.connect', args: { edge: { id: `${e.id}-${suffix}`.slice(0, 128), source: { nodeId: s, portId: e.source.portId }, target: { nodeId: t, portId: e.target.portId } } } })
  }
  const dry = executeTransaction({ document: project, revision: 0 }, { id: 'paste-check', label: 'check', origin: 'user', ops })
  // CW-200: 명령이 저장 가능 여부(파일 규칙)까지 검사한다 — 그 실패는 전과 같은 말로 알린다
  if (!dry.ok && dry.error.message.startsWith('the project could not be saved: ')) throw new Error(`규칙 모양이 작품 규칙과 맞지 않아요: ${dry.error.message.slice('the project could not be saved: '.length)}`)
  if (!dry.ok) throw new Error(`붙일 수 없어요: ${dry.error.message}`)
  let problem: string | null
  try { const strict = parseProject(serializeProject(dry.state.document)); problem = strict.ok ? null : strict.error.message } catch (e) { problem = e instanceof Error ? e.message : String(e) }
  if (problem) throw new Error(`규칙 모양이 작품 규칙과 맞지 않아요: ${problem}`)
  return { ops, ids: [...map.values()] }
}

/**
 * 장면 그대로 붙이기: 잡은 순간의 작품 전체(결과 출력 노드는 빼고 — 지금 작품의 결과가 하나여야 하므로)를 서로의 자리·연결 그대로
 * 지금 작품에 새 노드로. 잡은 순간 작품은 엄격 검사로 다시 읽는다.
 */
export function buildScenePaste(project: Project, projectJson: string, suffix: string): { ops: Op[]; ids: string[] } {
  const parsed = parseProject(projectJson)
  if (!parsed.ok) throw new Error(`잡은 순간의 작품을 열 수 없어요: ${parsed.error.message}`)
  const doc = parsed.document
  // 결과 출력과 외부 잇기 노드(v3: external·mapping — 붙이면 같은 TD → Blender 중계가 둘이 됨)는 빼고. 잇기는 v2 때도 장면 붙이기에 안 들어갔음.
  const ids = doc.composition.nodeOrder.filter((id) => !['output', 'external', 'mapping'].includes(doc.composition.nodes[id]?.kind ?? ''))
  return buildRulePaste(project, extractRule(doc, ids), suffix, doc.layout.nodes)
}
