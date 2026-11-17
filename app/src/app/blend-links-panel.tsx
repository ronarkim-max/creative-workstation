/**
 * BLEND-EMBED-01(#112) 합침 — 구조 보기 '내장 Blender' 탭의 **음악과 잇기** 칸: 이 장면이 쓰는 입력(박 → GN 입력)과 출력(3D 계산 값 → 음악 모듈 값)을 보이고 직접 고친다.
 * 사용자 원문(2026-11-17 08:52): "시퀀서 박으로 Geometry Nodes 입력을 움직이고, 3D에서 계산된 값을 다시 신스 파라미터에 연결".
 * 범위 숫자를 고치거나 줄을 지우면 작품 명령 `blend.links`(실행 취소 한 칸). 지금 값은 재생 중 실제로 보낸 값·실제 평가 값(초당 5번까지 갱신).
 * 왕복 오차는 추정(±왕복/2) — 실제 실행 시각이라고 하지 않는다.
 */
import { useSyncExternalStore } from 'react'
import { isBlendNode, MEASURE_LABEL, type BlendLinkSpec, type BlendRangeMap } from '../model/blend.ts'
import type { DocumentStore } from '../model/history.ts'
import type { Project } from '../model/types.ts'
import { blendLinkRun, playMusicOf, usableLinks } from './blend-link-run.ts'

let putN = 0
const fmt = (v: number | undefined) => (v === undefined ? '—' : Math.abs(v) >= 100 ? v.toFixed(0) : v.toFixed(3))

function Range({ label, map, k1, k2, onSet }: { label: string; map: BlendRangeMap; k1: keyof BlendRangeMap; k2: keyof BlendRangeMap; onSet: (m: BlendRangeMap) => void }) {
  const box = (k: keyof BlendRangeMap, name: string) => <input type="number" step="any" aria-label={`${label} ${name}`} defaultValue={map[k]} key={`${k}:${map[k]}`} style={{ width: 64 }}
    onBlur={(e) => { const v = Number(e.currentTarget.value); if (Number.isFinite(v) && v !== map[k]) onSet({ ...map, [k]: v }); else e.currentTarget.value = String(map[k]) }}
    onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur() }} />
  return <span>{box(k1, '시작')} ~ {box(k2, '끝')}</span>
}

export function BlendLinksPanel({ project, store }: { project: Project; store: DocumentStore }) {
  const view = useSyncExternalStore(blendLinkRun.subscribe, blendLinkRun.getView)
  const id = [...project.composition.nodeOrder].reverse().find((n) => { const x = project.composition.nodes[n]; return isBlendNode(x) && !!x.blend.links })
  const node = id ? project.composition.nodes[id] : undefined
  if (!id || !isBlendNode(node) || !node.blend.links) return null
  const links = node.blend.links, music = playMusicOf(project), { idle } = usableLinks(node, music)
  const put = (next: BlendLinkSpec, label: string) => { store.dispatch({ id: `blend-links-${++putN}`, label, origin: 'user', ops: [{ type: 'blend.links', args: { nodeId: id, links: next.inputs.length + next.outputs.length ? next : null } }] }) }
  const trackName = (tid: string) => (tid === 'ret' ? '리턴' : music.tracks.find((t) => t.id === tid)?.name ?? '(없는 트랙)')
  const modName = (tid: string, mid: string) => (tid === 'ret' ? music.ret.chain : music.tracks.find((t) => t.id === tid)?.chain)?.find((m) => m.id === mid)?.type ?? '(없는 모듈)'
  const live = view.nodeId === id
  const st = live ? view.stats : null
  return <section className="blend-links" aria-label="내장 Blender 장면과 음악 잇기" data-blend-links-running={live && view.running ? 'true' : 'false'} style={{ padding: 8, borderTop: '1px solid rgba(128,128,128,.3)' }}>
    <header><strong>음악과 잇기</strong> <span className="muted" role="status">{live && view.running ? '재생 중 — 실제 값으로 움직이는 중' : '음악을 재생하면 움직여요(작품 값은 그대로 — 연주 값)'}</span></header>
    <ul aria-label="들어가는 쪽: 앱 → 3D" style={{ listStyle: 'none', padding: 0, margin: '6px 0' }}>
      {links.inputs.map((l) => <li key={l.id} data-blend-link={l.id} style={{ display: 'flex', flexWrap: 'wrap', gap: 6, alignItems: 'center' }}>
        <span>{l.source.kind === 'step-envelope' ? `시퀀서 '${trackName(l.source.trackId)}' 박` : l.source.label} → <b>{l.ref.object} · {l.input}</b>(Geometry Nodes 입력)</span>
        <Range label={`${l.input} 범위`} map={l.map} k1="outMin" k2="outMax" onSet={(m) => put({ ...links, inputs: links.inputs.map((x) => (x.id === l.id ? { ...x, map: m } : x)) }, `잇기 범위: ${l.input}`)} />
        <span role="status" aria-label={`${l.input} 지금 보낸 값`}>{idle[l.id] ? `쉼 · ${idle[l.id]}` : `지금 ${fmt(live ? view.inputs[l.id] : undefined)}`}</span>
        <button aria-label={`잇기 지우기: ${l.input}`} onClick={() => put({ ...links, inputs: links.inputs.filter((x) => x.id !== l.id) }, `잇기 지우기: ${l.input}`)}>지우기</button>
      </li>)}
    </ul>
    <ul aria-label="나오는 쪽: 3D → 음악" style={{ listStyle: 'none', padding: 0, margin: '6px 0' }}>
      {links.outputs.map((o) => { const now = live ? view.outputs[o.id] : undefined; return <li key={o.id} data-blend-link={o.id} style={{ display: 'flex', flexWrap: 'wrap', gap: 6, alignItems: 'center' }}>
        <span><b>{o.object} {MEASURE_LABEL[o.measure]}</b>(내장 Blender가 실제로 계산) → {trackName(o.target.trackId)} · {modName(o.target.trackId, o.target.moduleId)} · <b>{o.target.param}</b></span>
        <span>3D 값 <Range label={`${o.object} ${MEASURE_LABEL[o.measure]} 범위`} map={o.map} k1="inMin" k2="inMax" onSet={(m) => put({ ...links, outputs: links.outputs.map((x) => (x.id === o.id ? { ...x, map: m } : x)) }, `잇기 범위: ${o.object} ${MEASURE_LABEL[o.measure]}`)} /></span>
        <span>→ {o.target.param} <Range label={`${o.target.param} 범위`} map={o.map} k1="outMin" k2="outMax" onSet={(m) => put({ ...links, outputs: links.outputs.map((x) => (x.id === o.id ? { ...x, map: m } : x)) }, `잇기 범위: ${o.target.param}`)} /></span>
        <span role="status" aria-label={`${o.target.param} 지금 값`}>{idle[o.id] ? `쉼 · ${idle[o.id]}` : now ? `지금 ${fmt(now.measured)} → ${fmt(now.value)}` : '지금 —'}</span>
        <button aria-label={`잇기 지우기: ${o.target.param}`} onClick={() => put({ ...links, outputs: links.outputs.filter((x) => x.id !== o.id) }, `잇기 지우기: ${o.target.param}`)}>지우기</button>
      </li> })}
    </ul>
    {st && <p className="muted" role="note">3D에 보낸 요청 {st.sent} · 그사이 합친 값 {st.coalesced} · 받은 평가 {st.replies} · 버린 늦은 답 {st.staleDropped + st.lateTimedOut} · 음악에 넣은 값 {st.musicSent}
      {view.estimatedErrorMs !== null ? ` · 왕복 ${Math.round(st.lastRttMs ?? 0)}ms(실행 시각 오차 추정 ±${Math.round(view.estimatedErrorMs)}ms)` : ''}</p>}
  </section>
}
