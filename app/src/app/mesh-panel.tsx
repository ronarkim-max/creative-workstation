import { useSyncExternalStore } from 'react'
import { MESH_NAMES, isMeshRead, isMeshWrite, meshDrivenPorts, meshLoops, parseMeasurePort, programOf, upstreamBlendMeasures, upstreamReads, type MeshChoice, type MeshProgram } from '../loop/mesh.ts'
import { keepMeshWrites, liveRefusalWords, meshLive, meshWrites, restoreMeshWrites } from './mesh-runner.ts'
import type { Project } from '../model/types.ts'
import type { DocumentStore } from '../model/history.ts'
import { repickOps } from './mesh-resolve.ts'
import { transaction } from './editing.ts'
import { MeshChainSection } from './mesh-chain-panel.tsx'
import { driveId } from '../loop/mesh-embed.ts'
import { isBlendNode } from '../model/blend.ts'

/** AUTOMATION-WRITE-01: 이 보내기(Live)를 다리가 거절한 이유(있으면) */
function refusal(p: Project, id: string): string | undefined {
  const b = p.composition.nodes[id]?.external
  return b?.program === 'ableton' && 'par' in b ? meshWrites.refusal(b.path, b.par) : undefined
}
const fmt = (v: number | null | undefined) => v === null || v === undefined ? '—' : Math.abs(v) >= 100 ? v.toFixed(1) : v.toFixed(3)
const STATUS: Record<string, string> = { sent: '보냄', waiting: '보내는 중', 'not-connected': '안 이어짐', refused: '거절됨', reading: '받는 중', 'no-value': '값 안 옴', unresolved: '미해결' }

/**
 * MESH-01 결과 화면의 판: 이 작품의 잇기(어느 프로그램이 어느 프로그램을 움직이나)와 지금 흐르는 값, 프로그램을 지나 닫히는 고리.
 * 고치기(법칙 식·범위·잇기 더하기/끊기)는 구조 화면의 같은 노드에서(새 도구 없음). 결과 그림은 TD가 Blender 그림과 합친 것 — 앱은 그리지 않음.
 */
export function MeshPanel({ title = '네 프로그램 그물 · 서로 움직임', project, store, missing, onOpen, onRebuild, onClose }: {
  title?: string
  project: Project
  /** I119-B '바로 다시 고르기'(없으면 단추 없이 이유·후보만) */
  store?: DocumentStore
  missing: MeshChoice['missing']
  onOpen: (p: Exclude<MeshProgram, 'pd'> | 'app') => void // PD-OUT-01: 앱 안 Pd는 받기만 — 보내는 쪽(r.to)이 될 일이 없음
  onRebuild: () => void
  onClose: () => void
}) {
  useSyncExternalStore(meshLive.subscribe, meshLive.version)
  const c = project.composition
  const writes = c.nodeOrder.filter((id) => isMeshWrite(c.nodes[id]))
  const rows = writes.flatMap((w) => {
    const wn = c.nodes[w]!, to = programOf(wn.external!)
    return upstreamReads(project, w).map((r) => ({ key: `${r}>${w}`, from: programOf(c.nodes[r]!.external!), to, read: r, write: w }))
  })
  // BLEND-MAX-01: 내장 Blender 잰 값 → 바깥 보내기(그물이 사이드카의 지금 값을 읽음)
  const blendRows = writes.flatMap((w) => upstreamBlendMeasures(project, w).map((f) => ({ key: `${f.nodeId}:${f.port}>${w}`, scene: f.nodeId, port: f.port, write: w, to: programOf(c.nodes[w]!.external!) })))
  // MESH-EMBED-01: 바깥 받기·잰 값 → 앱 안 Blender 장면 입력(그물이 실시간 값으로 몲 — 작품 값은 그대로)
  const driveRows = meshDrivenPorts(project).flatMap((d) => {
    const n = c.nodes[d.nodeId], x = isBlendNode(n) ? n.blend.exposed.find((e) => e.param === d.port) : undefined, id = driveId(d.nodeId, d.port), into = x ? `${x.ref.object} · ${x.input}` : d.port
    return [...d.reads.map((r) => ({ key: `${r}>${id}`, from: MESH_NAMES[programOf(c.nodes[r]!.external!)], what: c.nodes[r]!.label.replace(/^.*받기: /, ''), read: r as string | null, id, into, lk: programOf(c.nodes[r]!.external!) as string })),
      ...d.blends.map((f) => ({ key: `${f.nodeId}:${f.port}>${id}`, from: '앱 안 Blender', what: f.port.slice(2), read: null, id, into, lk: 'blend' }))]
  })
  const loops = meshLoops(project)
  const reads = c.nodeOrder.filter((id) => isMeshRead(c.nodes[id]))
  // I119-B: 미해결 잇기를 사람이 후보 하나로 바로 다시 고름 — 그 잇기만 다시 씀(실행 취소 한 칸). 앱이 고르지 않음.
  const repick = (nodeId: string, path: string) => { const ops = store && repickOps(project, nodeId, path); if (ops) store!.dispatch(transaction(ops, `잇기 다시 고르기 · ${path}`)) }
  return <aside className="four-panel mesh-panel" aria-label="네 프로그램 그물" onContextMenu={(e) => e.stopPropagation()}>
    <header><strong>{title}</strong><button aria-label="그물 판 닫기" onClick={onClose}>×</button></header>
    <p className="muted">앱은 그리지도 소리 내지도 않아요 — 네 프로그램이 서로의 값을 바꿔요. 그림은 TD(+ Blender), 소리는 Live·Max.</p>
    <ul aria-label="잇기">{rows.map((r) => {
      const rl = meshLive.get(r.read), wl = meshLive.get(r.write)
      return <li key={r.key} data-link={`${r.from}>${r.to}`}><b>{MESH_NAMES[r.from]} → {MESH_NAMES[r.to]}</b>
        <span>{c.nodes[r.read]!.label.replace(/^.*받기: /, '')} {fmt(rl?.raw)} → {c.nodes[r.write]!.label.replace(/^.*보내기: /, '')} {fmt(wl?.sent)} <small className="muted">{refusal(project, r.write) ? '막힘' : STATUS[rl?.status === 'unresolved' ? 'unresolved' : wl?.status ?? rl?.status ?? 'waiting']}</small>
          {refusal(project, r.write) && <small className="mesh-refusal" data-testid="mesh-refusal" role="note">{liveRefusalWords(refusal(project, r.write)!)}</small>}
          {[rl, wl].map((x, i) => x?.status === 'unresolved' || x?.movedTo ? <small key={i} className="mesh-refusal" data-testid="mesh-unresolved" role="note">{x.status === 'unresolved' ? `미해결 — ${x.why}${x.candidates?.length ? ` · 후보: ${x.candidates.join(', ')}` : ''} · ${store && x.candidates?.length ? '바로 다시 고르거나 ' : ''}구조에서 잇기를 다시 고르세요(보내지 않음)` : `${x.why} → ${x.movedTo}`}
            {store && x.status === 'unresolved' && x.candidates?.map((path) => <button key={path} className="mesh-repick" data-testid="mesh-repick" title="이 대상으로 이 잇기만 다시 이어요(실행 취소 됨)" onClick={() => repick(i ? r.write : r.read, path)}>{path}(으)로 다시 잇기</button>)}</small> : null)}</span>
        <button onClick={() => onOpen(r.to === 'pd' ? 'app' : r.to)}>{MESH_NAMES[r.to]} 구조</button></li>
    })}
    {blendRows.map((r) => {
      const wl = meshLive.get(r.write), m = parseMeasurePort(r.port)
      return <li key={r.key} data-link={`blend>${r.to}`} data-testid="mesh-blend-row"><b>앱 안 Blender → {MESH_NAMES[r.to]}</b>
        <span>{c.nodes[r.scene]?.label ?? r.scene} · {m ? `${m.object} ${m.measure}` : r.port}(사이드카 평가 값) → {c.nodes[r.write]!.label.replace(/^.*보내기: /, '')} {fmt(wl?.sent)} <small className="muted">{STATUS[wl?.status ?? 'no-value']}</small>
          {wl?.status === 'no-value' && wl.why && <small className="mesh-refusal" data-testid="mesh-blend-wait" role="note">{wl.why}</small>}</span>
        <button onClick={() => onOpen(r.to === 'pd' ? 'app' : r.to)}>{MESH_NAMES[r.to]} 구조</button></li>
    })}
    {driveRows.map((r) => {
      const rl = r.read ? meshLive.get(r.read) : undefined, dl = meshLive.get(r.id)
      return <li key={r.key} data-link={`${r.lk}>blend`} data-testid="mesh-blend-drive-row"><b>{r.from} → 앱 안 Blender</b>
        <span>{r.what} {r.read ? fmt(rl?.raw) : ''} → {r.into}(GN 입력 · 실시간 값) {fmt(dl?.sent)} <small className="muted">{STATUS[dl?.status ?? 'no-value']}</small>
          {dl?.why && dl.status !== 'sent' && <small className="mesh-refusal" data-testid="mesh-blend-drive-wait" role="note">{dl.why}</small>}</span>
        <button onClick={() => onOpen('blender')}>Blender 구조</button></li>
    })}</ul>
    <MeshChainSection project={project} store={store} />
    {rows.some((r) => r.from === 'live') && !rows.some((r) => r.to === 'live') && <p className="muted" data-testid="mesh-live-note">Ableton Live는 지금 받기만 해요 — Live 노브를 돌리면 그물이 움직여요. Live로 값을 거듭 보내면 Live가 멈춰서(실제 PC에서 세 번) 원인을 찾을 때까지 보내지 않아요.</p>}
    {loops.length > 0 && <p data-testid="mesh-loops">고리(프로그램을 지나 다시 돌아옴): {loops.map((l) => [...l, l[0]!].map((p) => MESH_NAMES[p]).join(' → ')).join(' · ')}</p>}
    {Object.keys(missing).length > 0 && <ul className="muted" aria-label="빠진 프로그램">{(Object.entries(missing) as [MeshProgram, string][]).map(([p, why]) => <li key={p} data-program={p}><b>{MESH_NAMES[p]}</b><span>안 씀 — {why}</span><span /></li>)}</ul>}
    <div className="four-actions">
      <button onClick={() => onOpen('app')}>잇기·법칙 고치기(우리 구조)</button>
      {Object.keys(missing).length > 0 && <button onClick={onRebuild}>지금 이어진 것으로 다시 짓기</button>}
      <span className="muted">받기 {reads.length} · 보내기 {writes.length} · 10번/초</span>
    </div>
    <p className="muted">고르기·뜯기·꽂기: TD·Blender 그림의 단계는 결과 화면 아래 단계 띠·각 구조 탭에서, 잇기·법칙은 우리 구조에서 골라 복제·지우기·식 고치기(실행 취소 됨).</p>
  </aside>
}

const PROG_NAME = { ableton: 'Ableton Live', max: 'Max' } as const
/**
 * MESH-RESTORE-01(사용자 2026-11-09 10:54): 그물이 멈춰도 자동으로 되돌리지 않는다. 대신 이 알림 — 그대로 두기(찾은 상태 남김) /
 * 원래대로(CAS: 그물이 넣은 값 그대로인 곳만, 사람이 그 뒤에 바꾼 값은 덮지 않음). 어느 작품을 보든 보이게 앱 전체에 한 번.
 */
export function MeshRestoreNotice() {
  useSyncExternalStore(meshLive.subscribe, meshLive.version)
  const pending = meshWrites.pending(), last = meshWrites.last()
  const recent = last && Date.now() - last.at < 8000 ? last : null
  if (!pending.length && !recent) return null
  return <div className="mesh-restore" role="status" data-testid="mesh-restore">
    {pending.map((p) => <p key={p} data-program={p}>그물이 멈췄어요 — 그물이 {PROG_NAME[p]}에 넣은 값 {meshWrites.count(p)}곳은 그대로예요.
      <button onClick={() => keepMeshWrites(p)}>그대로 두기</button>
      <button onClick={() => { void restoreMeshWrites(p) }} title="그물이 넣은 값 그대로인 곳만 되돌려요. 그 뒤에 사람이 바꾼 값은 덮지 않아요.">원래대로</button></p>)}
    {recent && !pending.includes(recent.program) && <p className="muted" data-testid="mesh-restore-result">{PROG_NAME[recent.program]}: {recent.text}</p>}
  </div>
}
