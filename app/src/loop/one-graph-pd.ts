/**
 * RUE P2 — 구조 보기(하나로)의 Pd 상자 **계층**. 맨 위 캔버스 상자는 one-graph.ts가 짓고(예전 그대로 · 편집 길 그대로),
 * 여기는 .pd 정본이 있는 트랙만 그 아래를 더한다(정본 = model/pd-record.ts parsePd — 실제 레코드에서 읽음 · 지어내지 않음):
 *  - 하위 패치([pd 이름]·배열 그래프) 안 상자 — `within` = 그것을 품은 상자 · 이름표에 길(inner › …) · 안쪽 선
 *  - abstraction·[clone] 정의 — 판마다 정의 노드 하나(`정의 이름@판` · [clone]은 복제 수) + 인스턴스 상자 → 정의 'ref' 선 + 정의 안 상자(맨 위 캔버스만)
 * 안쪽 상자는 여기서 바로 고치지 않음(editable false) — 하위 패치는 Pd 구조 칸, 정의는 새 판(정의 수정은 새 버전 — 명세 D1 3절).
 * 실행 단위(섬)는 트랙 하나 · P3 1조각: 나눔 제안을 자리 노드 하나로 보임(적용 안 함 · 명세 D2 제안 우선) · 섬 경계 계약은 model/pd-island.ts.
 */
import { parsePd, type PdNode } from '../model/pd-record.ts'
import type { PdStore } from '../model/pd-defs.ts'
import { proposeIslands } from '../model/pd-island.ts'
import { islandRun } from '../model/pd-island-plan.ts'
import type { OneEdge, OneNode, OnePort } from './one-graph.ts'

export const PD_DEF_PORT = '@def'
export const pdInnerId = (trackId: string, nodeId: string) => `pd:${trackId}:n:${nodeId}`
export const pdDefId = (trackId: string, ref: string) => `pd:${trackId}:def:${ref}`

type Add = (n: OneNode) => OneNode
type Edge = (e: Omit<OneEdge, 'program'> & { program?: OneEdge['program'] }) => void
const portsOf = (n: PdNode, edges: { from: string; outlet: number; to: string; inlet: number }[]): OnePort[] => {
  let nIn = n.kind === 'text' ? 0 : 1, nOut = n.kind === 'text' ? 0 : 1
  for (const e of edges) { if (e.from === n.nodeId) nOut = Math.max(nOut, e.outlet + 1); if (e.to === n.nodeId) nIn = Math.max(nIn, e.inlet + 1) }
  const kind = /~/.test(n.cls) ? 'sound' as const : 'value' as const, p: OnePort[] = []
  for (let k = 0; k < nIn; k++) p.push({ id: `in:${k}`, name: `입구 ${k}`, dir: 'in', kind })
  for (let k = 0; k < nOut; k++) p.push({ id: `out:${k}`, name: `출구 ${k}`, dir: 'out', kind })
  return p
}
const label = (n: PdNode) => `${n.head === 'obj' || n.head === 'array' ? '' : `${n.head} `}${n.text}`.trim() || n.head

/**
 * @param rootId 맨 위 상자 번호 → one-graph.ts의 노드 id(예전 길과 같은 id를 씀 — 선택·편집이 이어지게)
 * @returns 더한 노드 수
 */
export function addPdHierarchy(t: { id: string; name: string; pd?: PdStore }, rootId: (i: number) => string, add: Add, edge: Edge, port: (nodeId: string, p: OnePort) => void): number {
  const pd = t.pd; if (!pd || pd.source === undefined) return 0
  const use = pd.use ?? {}, d = parsePd(pd.source, use), group = `Pd · ${t.name}`
  let n = 0
  const idOf = (nodeId: string) => { const top = d.nodes.find((x) => x.nodeId === nodeId); return top && top.canvasId === '' ? rootId(top.index) : pdInnerId(t.id, nodeId) }
  const canvasName = new Map(d.canvases.map((c) => [c.canvasId, c.name || '(이름 없음)']))
  const ownerOf = new Map(d.nodes.filter((x) => x.childCanvasId).map((x) => [x.childCanvasId!, x.nodeId]))
  const pathOf = (cv: string): string[] => { const out: string[] = []; let c: string | undefined = cv; for (let k = 0; c && k < 64; k++) { out.unshift(canvasName.get(c) ?? c); const own = ownerOf.get(c); c = own ? d.nodes.find((x) => x.nodeId === own)?.canvasId : undefined } return out }
  // 하위 패치 안 상자
  for (const x of d.nodes) {
    if (x.canvasId === '') continue
    const owner = ownerOf.get(x.canvasId), path = pathOf(x.canvasId)
    add({ id: pdInnerId(t.id, x.nodeId), program: 'pd', label: `${path.join(' › ')} › ${label(x)}`, type: `${x.head} (입출구 추정) · 하위 패치 안(Pd 구조 칸에서 고침)`, path: `${t.id}/${x.nodeId}`, ports: portsOf(x, d.edges), group, editable: false, within: owner ? idOf(owner) : undefined, depth: path.length })
    n++
  }
  for (const e of d.edges) if (e.canvasId !== '') edge({ id: `pd:${t.id}:w:${e.from}.${e.outlet}>${e.to}.${e.inlet}`, from: { node: idOf(e.from), port: `out:${e.outlet}` }, to: { node: idOf(e.to), port: `in:${e.inlet}` }, via: 'internal', editable: false, kind: 'wire' })
  // abstraction·[clone] 정의
  const refs = new Map<string, { name: string; ver: number | undefined; inst: PdNode[]; clones: number }>()
  for (const x of d.nodes) {
    if ((x.kind !== 'abstraction' && x.kind !== 'clone') || !x.definitionRef) continue
    const [name, v] = x.definitionRef.split('@') as [string, string]
    const r = refs.get(x.definitionRef) ?? { name, ver: v === '?' ? undefined : Number(v), inst: [], clones: 0 }
    r.inst.push(x); if (x.kind === 'clone') r.clones += x.instanceArgs?.length ?? 0
    refs.set(x.definitionRef, r)
  }
  for (const [ref, r] of refs) {
    const def = r.ver === undefined ? undefined : pd.defs?.find((q) => q.name === r.name && q.version === r.ver)
    const did = pdDefId(t.id, ref)
    add({ id: did, program: 'pd', label: `정의 ${ref}${r.clones ? ` · 복제 ${r.clones}개` : ''} · 인스턴스 ${r.inst.length}개`, type: def ? '정의(작품 안 판 — 고치면 새 판)' : '정의 없음(작품에 들이지 않음)', path: `${t.id}/def/${ref}`, ports: [{ id: PD_DEF_PORT, name: '인스턴스', dir: 'in', kind: 'any', synthetic: true }], group, editable: false, ...(def ? {} : { ghost: true }) })
    n++
    for (const x of r.inst) {
      port(idOf(x.nodeId), { id: PD_DEF_PORT, name: '정의', dir: 'out', kind: 'any', synthetic: true })
      edge({ id: `pd:${t.id}:ref:${x.nodeId}>${ref}`, from: { node: idOf(x.nodeId), port: PD_DEF_PORT }, to: { node: did, port: PD_DEF_PORT }, via: 'pdDef', editable: false, kind: 'ref', why: x.kind === 'clone' ? `[clone] — 정의 ${ref} 하나를 복제 ${x.instanceArgs?.length ?? 0}개로(인자 $1 = 복제 번호)` : `abstraction 인스턴스 — 정의 ${ref}(인자 ${x.instanceArgs?.join(' ') || '없음'})` })
    }
    if (!def) continue
    const dd = parsePd(def.text, use)
    for (const y of dd.nodes.filter((q) => q.canvasId === '')) {
      add({ id: `${did}:${y.nodeId}`, program: 'pd', label: `${ref} › ${label(y)}`, type: `${y.head} (입출구 추정) · 정의 안(고치면 새 판)`, path: `${t.id}/def/${ref}/${y.nodeId}`, ports: portsOf(y, dd.edges), group, editable: false, within: did, depth: 1 })
      n++
    }
    for (const e of dd.edges.filter((q) => q.canvasId === '')) edge({ id: `${did}:w:${e.from}.${e.outlet}>${e.to}.${e.inlet}`, from: { node: `${did}:${e.from}`, port: `out:${e.outlet}` }, to: { node: `${did}:${e.to}`, port: `in:${e.inlet}` }, via: 'internal', editable: false, kind: 'wire' })
  }
  // P3 1조각 — 섬 나눔 제안(보기만 · 실행 안 바꿈)
  const p = proposeIslands({ id: t.id, pd })
  const box = (id: string) => `#${id}`
  add({ id: `pd:${t.id}:islands`, program: 'pd', role: 'pseudo', ports: [], group, editable: false, path: `${t.id}/islands`,
    label: pd.plan ? (islandRun(pd).texts ? `섬 ${pd.plan.islands.length}개로 적용됨` : '섬 계획 적용됨 · 지금은 원래 계획(track)') : p.islands.length ? `섬 나눔 제안 · 섬 ${p.islands.length}개(적용 안 함)` : p.blocked.length ? '섬 나눔 안 됨' : '섬 나눔 후보 없음(한 덩어리)',
    type: [p.islands.length ? p.islands.map((g, k) => `섬 ${k + 1}: ${g.map(box).join(' ')}`).join(' · ') : '', p.blocked.length ? `못 나누는 이유: ${p.blocked.join(' · ')}` : '',
      Object.keys(p.tiedBy).length ? `이름으로 묶임: ${Object.entries(p.tiedBy).map(([k, v]) => `${k}(${v.map(box).join(' ')})`).join(' · ')}` : '', pd.plan ? `적용·되돌리기: Pd 구조 칸 '실행 섬 계획'${islandRun(pd).why ? ` — ${islandRun(pd).why}` : ''}` : '적용(검증 뒤): Pd 구조 칸 \'실행 섬 계획\'', '재빌드 비용: 섬 검증 때 실측(Pd 구조 칸) · 트랙 전체는 PoC-0'].filter(Boolean).join(' — ') })
  return n + 1
}
