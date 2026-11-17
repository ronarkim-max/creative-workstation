/**
 * BLEND-EMBED-01(#112) 갈래 C — #111 첨부 .blend를 **내장 Blender 사이드카가 읽은 장면**(BlendScene, 원본은 읽기만 · 안 Python 자동 실행 끔)으로 근거에 옮김.
 * 사이드카가 없으면 지금처럼 파일별 이유(ref-analyze-project.ts의 unsupported)로 남는다 — 지어내지 않음.
 * 근거 등급: 노드·링크·인터페이스 값은 실제 파일 안 구조라 'structure'.
 *   - graph: GN 그룹마다 노드(이름·종류·값 있는 입력)와 링크(소켓까지)
 *   - modulation: 그룹 입력(인터페이스)에서 링크를 따라 그룹 출력까지 간 값 사슬 — "무엇이 무엇을 움직이나"
 *   - (식 expr은 없음 — GN은 식 글이 아님)
 * 읽지 못한 범위(없는 이미지·외부 라이브러리·지원 안 하는 소켓)는 notRead로 그대로.
 */
import type { AnalysisStatus, Evidence, RefAttachment } from './ref-evidence.ts'
import type { BlendScene, GnGroup } from './blend-sidecar.ts'

/** 그룹 입력 → 그룹 출력까지 링크를 따라간 노드 이름 사슬(깊이 상한 — 고리에서 끝남) */
export function gnChains(g: GnGroup, maxDepth = 24): string[][] {
  const out = new Map<string, string[]>()
  for (const l of g.links) { const k = l.from.node; out.set(k, [...(out.get(k) ?? []), l.to.node]) }
  const starts = g.nodes.filter((n) => n.type === 'NodeGroupInput').map((n) => n.name)
  const ends = new Set(g.nodes.filter((n) => n.type === 'NodeGroupOutput').map((n) => n.name))
  const chains: string[][] = []
  const walk = (at: string, path: string[]) => {
    if (chains.length >= 32) return
    if (ends.has(at) || path.length >= maxDepth) { chains.push(path); return }
    const next = out.get(at) ?? []
    if (!next.length) { chains.push(path); return }
    for (const n of next) { if (path.includes(n)) { chains.push([...path, n]); continue } walk(n, [...path, n]) }
  }
  for (const s of starts) walk(s, [s])
  return chains
}

const label = (g: GnGroup, name: string) => { const n = g.nodes.find((x) => x.name === name); return n ? `${n.label || n.name}(${n.type.replace(/^GeometryNode|^ShaderNode|^FunctionNode/, '')})` : name }

export function blendEvidence(scene: BlendScene, a: RefAttachment): AnalysisStatus {
  const ev: Evidence[] = []
  for (const g of scene.groups) {
    const nodes = g.nodes.map((n) => ({ id: n.name, kind: n.type, label: n.label || n.name,
      params: Object.fromEntries(n.inputs.filter((s) => !s.linked && typeof s.value === 'number').map((s) => [s.name, s.value as number])) }))
    const edges = g.links.map((l) => ({ from: `${l.from.node}.${l.from.socket}`, to: `${l.to.node}.${l.to.socket}` }))
    const users = scene.objects.filter((o) => o.modifiers.some((m) => m.group === g.name)).map((o) => o.name)
    ev.push({ id: `${a.id}:graph:${g.name}`, attachmentId: a.id, feature: 'graph', grade: 'structure', method: '내장 Blender(헤드리스·자동 스크립트 끔)가 읽은 Geometry Nodes 그룹 노드·소켓 링크 그대로',
      summary: `GN 그룹 '${g.name}'${users.length ? `(${users.join(', ')})` : ''}: 노드 ${nodes.length}개 · 링크 ${edges.length}개 · 입력 ${g.interface.filter((i) => i.dir === 'in').map((i) => `${i.name}=${typeof i.value === 'number' ? i.value : '?'}`).join(', ') || '없음'}`,
      data: { nodes, edges, interface: g.interface, objects: users } })
    const ch = gnChains(g)
    ev.push({ id: `${a.id}:modulation:${g.name}`, attachmentId: a.id, feature: 'modulation', grade: 'structure', method: '그룹 입력에서 링크를 따라 그룹 출력까지 간 값 사슬',
      summary: ch.length ? `값 사슬 ${ch.length}개: ${ch.slice(0, 3).map((c) => c.map((n) => label(g, n)).join(' → ')).join(' | ')}` : '그룹 입력에서 출력으로 이어진 사슬 없음',
      data: { chains: ch, group: g.name } })
  }
  if (!scene.groups.length) ev.push({ id: `${a.id}:graph`, attachmentId: a.id, feature: 'graph', grade: 'structure', method: '내장 Blender가 읽은 물체·모디파이어',
    summary: `GN 그룹 없음 · 물체 ${scene.objects.length}개(${scene.objects.slice(0, 4).map((o) => `${o.name}:${o.type}`).join(', ')})`, data: { nodes: scene.objects.map((o) => ({ id: o.name, kind: o.type, label: o.name })), edges: [] } })
  const notRead = [...scene.missing.map((m) => `없음: ${m}`), ...scene.unsupported.map((u) => `지원 안 함: ${u}`)].slice(0, 20)
  return notRead.length ? { state: 'partial', evidence: ev, notRead, why: '일부는 파일 밖 자료·지원 안 하는 소켓이라 확인 못 함' } : { state: 'ok', evidence: ev, notRead: [] }
}
