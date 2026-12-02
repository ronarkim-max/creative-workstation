// PRINCIPLE-MAP-01 "원리 지도" — 구조에서 읽은 역할(입력·처리·출력·상태·시간) · 출력마다 어디서 오는가 · 나눌 수 있는 조각 · 바깥에 기대는 것.
// 읽기만 한다(작품·원본을 바꾸지 않음). 분류는 loop/principle-map.ts — 여기는 보여 주기와 "조각만 따로 돌려 보기"·"식 내보내기"(새 파일 내려받기).
import { useMemo, useState } from 'react'
import type { Project } from '../model/types.ts'
import { MAP_GRADE_TEXT, PIECE_TEXT, ROLE_TEXT, pieceGroups, type PrincipleMap, type Role } from '../loop/principle-map.ts'
import { runPiece, splitProject } from '../loop/principle-split.ts'
import { composeChain, exportOffers, exprToGnSpec, exprToMaxpat, EXPORT_TEXT } from '../loop/principle-export.ts'

const ROLES: Role[] = ['input', 'process', 'output', 'state', 'time', 'unknown']
const KIND_TEXT: Record<PrincipleMap['kind'], string> = { renat: '이 작품', maxpat: 'Max 패치 파일', gn: 'Geometry Nodes 그룹' }
const VERDICT_TEXT = { standalone: '독립 실행 가능', 'not-standalone': '독립 실행 불가', unknown: '모름' } as const
const STATUS_TEXT = { inside: '안에 있음', provided: '같이 받음', missing: '없음', unknown: '모름', runtime: '바깥 것이 켜져 있어야 함' } as const

function save(name: string, text: string, type: string) {
  const a = document.createElement('a'), url = URL.createObjectURL(new Blob([text], { type }))
  a.href = url; a.download = name; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 1000)
}

/** map = 읽은 지도. project를 주면(이 작품) 조각 따로 돌려 보기·식 내보내기가 함께 나온다 */
export function PrincipleMapPanel({ map, project }: { map: PrincipleMap; project?: Project }) {
  const [ran, setRan] = useState<Record<string, string>>({})
  // FX-17(E-07): 닫힌 지도는 요약 줄만 — 조각 나누기·식 사슬·노드 표는 열었을 때만 셈·그림(1000노드 값 바꾸기 한 번에 15%를 쓰던 몫)
  const [open, setOpen] = useState(false)
  const label = (id: string) => map.nodes.find((n) => n.id === id)?.label ?? id
  const count = (r: Role) => map.nodes.filter((n) => n.roles[0] === r).length
  const groups = useMemo(() => (open ? pieceGroups(map) : []), [map, open])
  const split = useMemo(() => (open && project ? splitProject(project) : null), [project, open])
  const chains = useMemo(() => {
    if (!open || !project) return []
    const c = project.composition, heads = c.nodeOrder.filter((id) => { const n = c.nodes[id]; return !!n?.code && n.kind === 'mapper' && !c.edgeOrder.some((e) => { const x = c.edges[e]; const t = x && c.nodes[x.target.nodeId]; return x?.source.nodeId === id && !!t?.code && t.kind === 'mapper' && c.edgeOrder.filter((k) => c.edges[k]?.target.nodeId === t.id).length === 1 }) })
    return heads.map((id) => ({ id, chain: composeChain(project, id) })).filter((x): x is { id: string; chain: { source: string; nodes: string[] } } => !('error' in x.chain))
  }, [project, open])
  const ind = map.independence
  return <details className="principle-map" data-principle-map={map.kind} data-verdict={ind.verdict} open={open} onToggle={(e) => setOpen(e.currentTarget.open)}>
    <summary>원리 지도 · {KIND_TEXT[map.kind]} — {ROLES.filter((r) => count(r)).map((r) => `${ROLE_TEXT[r]} ${count(r)}`).join(' · ')} · {VERDICT_TEXT[ind.verdict]}</summary>
    {open && <>
    <p className="muted">구조에서 읽은 것이에요(읽기만). “짜 맞춤”은 물체 설명에 따른 우리 해석 — 실제 실행에서 잰 것이 아니에요. 모르는 것은 ‘모름’으로 둬요.</p>
    <table className="principle-map-roles"><thead><tr><th>노드</th><th>역할</th><th>근거</th></tr></thead>
      <tbody>{map.nodes.map((n) => <tr key={n.id} data-role={n.roles[0]}><td>{n.label}</td><td>{n.roles.map((r) => ROLE_TEXT[r]).join(' + ')}{n.limit ? ' · 제한' : ''}</td><td>{MAP_GRADE_TEXT[n.grade]} — {n.why}</td></tr>)}</tbody></table>
    {map.relations.length > 0 && <><h4>출력마다 어디서 오나</h4><ul>{map.relations.map((r) => <li key={r.output}><b>{label(r.output)}</b> ← 입력 {r.inputs.length ? r.inputs.map(label).join(', ') : '없음'}
      {r.time.length ? ` · 시간 ${r.time.map(label).join(', ')}` : ''}{r.state.length ? ` · 기억 ${r.state.map(label).join(', ')}` : ''}{r.unknown.length ? ` · 모름 ${r.unknown.map(label).join(', ')}` : ''}</li>)}</ul></>}
    <h4>나눌 수 있는 조각 {groups.length}</h4>
    <ul>{groups.map((g, i) => { const piece = split?.pieces.find((p) => p.cut.nodes.length && p.cut.nodes.every((id) => g.nodes.includes(id))); const key = `${g.kind}-${i}`
      return <li key={key} data-piece={g.kind}><b>{PIECE_TEXT[g.kind]}</b> — {g.says}
        {piece && <> <button onClick={() => { const r = runPiece(piece, 2); setRan((s) => ({ ...s, [key]: r.problems.length ? `못 돌림: ${r.problems.join(' · ')}` : `따로 돌림 — 노드 ${piece.cut.nodes.length} · 잘린 입력 ${piece.cut.closure.sockets.length}(0으로) · 나가는 곳 ${piece.cut.closure.outlets.length} · 잰 출력 ${r.outputs.length}줄${r.outputs[0] ? `(${r.outputs[0].what} ${r.outputs[0].values.slice(0, 4).map((v) => v.toFixed(3)).join(' ')}…)` : ''}` })) }}>이 조각만 따로 돌려 보기</button>{ran[key] && <span role="status"> {ran[key]}</span>}</>}
      </li> })}</ul>
    <h4>바깥에 기대는 것 — {ind.says}</h4>
    {ind.needs.length > 0 && <ul>{ind.needs.map((n, i) => <li key={i} data-need={n.status}>{STATUS_TEXT[n.status]} · {n.name} — {n.detail}</li>)}</ul>}
    {chains.length > 0 && <><h4>식 내보내기(새 파일 — 원본을 바꾸지 않아요)</h4>
      <ul>{chains.map(({ id, chain }) => <li key={id} data-export={id}><code>{chain.source.length > 120 ? `${chain.source.slice(0, 120)}…` : chain.source}</code>{chain.nodes.length > 1 ? ` (식 ${chain.nodes.length}개를 이어 붙임)` : ''}
        <ul>{exportOffers(chain.source).map((o) => <li key={o.target} data-target={o.target} data-ok={o.ok ? 'true' : 'false'}>{EXPORT_TEXT[o.target]}: {o.ok ? '됨' : '안 됨'} — {o.says}
          {o.ok && o.target === 'blender-gn' && <> <button onClick={() => { const s = exprToGnSpec(chain.source); if (!('error' in s)) save(`renat-gn-${id}.json`, JSON.stringify(s, null, 1), 'application/json') }}>Blender용 노드 사슬(spec) 내려받기</button></>}
          {o.ok && o.target === 'max' && <> <button onClick={() => { const m = exprToMaxpat(chain.source, label(id)); if (!('error' in m)) save(`renat-${id}.maxpat`, m.text, 'application/json') }}>.maxpat 내려받기</button></>}</li>)}</ul></li>)}</ul>
      <p className="muted">Blender: 내려받은 spec을 <code>integrations/blender-embed/gn_from_spec.py</code>가 새 .blend로 지어요. Max: 실제 Max에서 돌려 본 것이 아니에요(식을 Max expr 글로 옮김).</p></>}
    </>}
  </details>
}
