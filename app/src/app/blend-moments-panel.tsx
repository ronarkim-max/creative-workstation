/**
 * MOMENT-01 — 내장 Blender 탭 '음악과 잇기' 아래 두 칸(새 엔진 없음 — 사이드카 `state` + 이미 있는 작품 명령).
 *  ① 순간 잡기: 재생 중 지금 실제로 들어간 3D 입력·음악 연주 값·잰 3D 값·장면 상태 지문(사이드카가 Blender에서 직접 읽음)을 한 번에 → `blend.moments`(실행 취소 한 칸).
 *     "그 순간으로"는 그 값을 작품 값으로 굳힘(param.set + music.set, 실행 취소 한 칸) — 잇기 없이 다시 열어도 같은 장면·같은 소리에서 시작.
 *  ② Blender에서 고친 파일 받아들이기: 사람이 Blender 창에서 고쳐 저장한 .blend(절대 경로)를 읽기만 해서 지금 장면과 비교 →
 *     값·연결·물체 변환과 구조 고침(노드·모디파이어·재질 노드·물체·키프레임 — EXT-EDIT-IN-01, 되돌리기는 사이드카가 지금 장면에서)은 작품 명령(실행 취소 한 칸)으로,
 *     못 옮기는 고침은 이유와 함께 보임(Blender가 거절한 것은 그 이유). 그 파일은 고치지 않는다.
 * ASSUMPTION(MOMENT-01): 칸 자리·낱말·경로를 글로 넣는 방식은 임시 — 사람 확인 전(요청표 62와 같은 성격).
 */
import { useState } from 'react'
import { adoptResolve, changeTally, momentOps, momentRecord, stateDiff, type StateChange } from '../loop/blend-moment.ts'
import { BLEND_LIMITS, MEASURE_LABEL, type BlendMomentRecord } from '../model/blend.ts'
import type { DocumentStore } from '../model/history.ts'
import { MUSIC_PPQ } from '../model/music.ts'
import type { Project } from '../model/types.ts'
import { blendSync } from './blend-client.ts'
import { blendBridge } from './blend-bridge.ts'
import { topologyNote, type TopologyNote } from '../loop/blend-topology.ts'
import { blendLinkRun } from './blend-link-run.ts'
import { musicTransport } from './music-shared.ts'

let n = 0

/** D8-A: Blender 창에서 고쳐 저장한 파일을 그대로 새 앱 관리 사본으로(데스크톱 blendAdoptFile) → blend.keep(실행 취소 한 칸). 정점·면을 지어내거나 근사하지 않음 */
export async function adoptWholeFile(store: DocumentStore, nodeId: string, path: string): Promise<string> {
  const x = blendBridge()
  if (!x?.blendAdoptFile) return '데스크톱 앱에서만 돼요(파일 사본은 데스크톱이 만듦)'
  const r = await x.blendAdoptFile({ path }).catch((e: unknown) => ({ status: 'error' as const, why: e instanceof Error ? e.message : String(e) }))
  if (r.status !== 'ok') return `사본을 못 만들었어요(${r.why})`
  const d = store.dispatch({ id: `blend-keep-file-${++n}`, label: 'Blender에서 고친 파일 그대로', origin: 'user', ops: [{ type: 'blend.keep', args: { nodeId, copy: r.copy, sha256: r.sha256 } }] })
  return d.ok ? `이 파일 그대로 작품 장면이 됐어요(사본 ${r.sha256.slice(0, 8)} · 실행 취소 한 번이면 예전 사본)` : `못 바꿨어요(${d.error.message})`
}
const KIND: Record<string, string> = {
  'interface-value': 'GN 입력 값', 'node-input': '노드 입력 값', 'link-add': '연결 더하기', 'link-remove': '연결 빼기', transform: '물체 위치·회전·크기',
  'node-add': '노드 더하기', 'node-remove': '노드 빼기', 'node-mute': '노드 끄기', 'node-setting': '노드 설정', 'link-mute': '연결 끄기',
  'modifier-add': '모디파이어 더하기', 'modifier-remove': '모디파이어 빼기', 'modifier-order': '모디파이어 차례', 'modifier-toggle': '모디파이어 켜기·끄기', 'modifier-group': '모디파이어 그룹',
  'object-add': '물체 더하기', 'object-remove': '물체 빼기', parent: '부모', visibility: '숨김', material: '재질', 'group-add': '그룹 더하기', 'group-remove': '그룹 빼기', 'interface-shape': '그룹 입력 모양', frame: '프레임',
  'node-prop': '노드 숫자 설정', 'node-ramp': '색 램프', 'node-curve': '곡선 점', 'node-move': '노드 자리', 'node-output': '값 노드 출력', 'modifier-prop': '모디파이어 설정',
  'material-data': '재질 데이터', 'mesh-edit': '메시 점 고침', 'shape-keys': '모양 열쇠', animation: '키프레임', driver: '드라이버',
}
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms))

/** 맞춤이 도는 중이 아닐 때의 입력·대표 값·장면 상태(한 바퀴 사이에 잡힌 것만 — 아니면 몇 번 다시) */
async function captureMomentNow(project: Project, nodeId: string, label: string): Promise<{ ok: true; record: BlendMomentRecord } | { ok: false; why: string }> {
  for (let i = 0; i < 8; i++) {
    const now = blendSync.inputsNow(project, nodeId)
    if (!now) return { ok: false, why: '이 장면이 아직 열리지 않았어요' }
    const tick = musicTransport.state === 'playing' ? musicTransport.heardTick() : 0
    const st = await blendSync.state(nodeId)
    if (!st) return { ok: false, why: '장면 상태를 읽지 못했어요(장면이 열려 있지 않거나 답이 늦음)' }
    const again = blendSync.inputsNow(project, nodeId)
    if (again && st.roundsBefore === st.roundsAfter && again.rounds === now.rounds && JSON.stringify([...again.inputs]) === JSON.stringify([...now.inputs])) {
      const node = project.composition.nodes[nodeId]
      return { ok: true, record: momentRecord({
        id: `moment-${Date.now().toString(36)}-${++n}`, label, tick: Math.max(0, Math.round(tick)), beat: Math.floor(tick / MUSIC_PPQ),
        inputs: now.inputs, music: blendLinkRun.musicNow(), measures: now.measures, sceneHash: st.hash, edits: node?.blend?.edits.length ?? 0,
        note: musicTransport.state === 'playing' ? '재생 중 잡음 — 들리는 위치 기준' : '멈춘 상태에서 잡음',
      }) }
    }
    await wait(25)
  }
  return { ok: false, why: '3D가 계속 움직여 한 바퀴 사이를 잡지 못했어요 — 다시 눌러 보세요' }
}

export function BlendMomentsBox({ project, store, nodeId }: { project: Project; store: DocumentStore; nodeId: string }) {
  const node = project.composition.nodes[nodeId]
  const [msg, setMsg] = useState('')
  const [path, setPath] = useState('')
  const [found, setFound] = useState<StateChange[] | null>(null)
  const [topo, setTopo] = useState<TopologyNote | null>(null)
  const [sure, setSure] = useState(false) // D8-A: 파일 통째로 바꾸기 전 한 번 더(작품 편집 기록이 지워짐)
  if (!node?.blend) return null
  const moments = node.blend.moments ?? []
  const putMoments = (next: BlendMomentRecord[], label: string) => store.dispatch({ id: `blend-moments-${++n}`, label, origin: 'user', ops: [{ type: 'blend.moments', args: { nodeId, moments: next.length ? next : null } }] })
  return <section className="blend-moments" aria-label="순간 잡기와 Blender에서 고친 것 받아들이기" style={{ padding: 8, borderTop: '1px solid rgba(128,128,128,.3)' }}>
    <header><strong>순간</strong> <span className="muted">재생 중 지금 실제 3D 입력·음악 값·3D 측정값·장면 상태를 한 번에 잡아요</span></header>
    <button disabled={moments.length >= BLEND_LIMITS.moments} onClick={async () => {
      const r = await captureMomentNow(project, nodeId, `${moments.length + 1}번째 순간`)
      if (!r.ok) { setMsg(r.why); return }
      putMoments([...moments, r.record], '순간 잡기')
      setMsg(`잡음: ${r.record.beat}박 · 입력 ${r.record.inputs.length} · 음악 값 ${r.record.music.length} · 장면 지문 ${r.record.sceneHash.slice(0, 8)}`)
    }}>지금 순간 잡기</button>
    <ul aria-label="잡은 순간" style={{ listStyle: 'none', padding: 0, margin: '4px 0' }}>
      {moments.map((m) => <li key={m.id} data-moment={m.id} style={{ display: 'flex', flexWrap: 'wrap', gap: 6, alignItems: 'center' }}>
        <b>{m.label}</b><span>{m.beat}박</span>
        <span>{m.measures.map((x) => `${x.object} ${MEASURE_LABEL[x.name]} ${Number.isInteger(x.value) ? x.value : x.value.toFixed(3)}`).join(' · ') || '측정값 없음'}</span>
        <span className="muted">지문 {m.sceneHash.slice(0, 8)}</span>
        <button onClick={() => {
          const r = momentOps(project, nodeId, m)
          if (!r.ok) { setMsg(r.why); return }
          if (!r.ops.length) { setMsg('이미 그 순간의 값이에요'); return }
          store.dispatch({ id: `blend-moment-go-${++n}`, label: `그 순간으로: ${m.label}`, origin: 'user', ops: r.ops })
          setMsg(`그 순간 값으로 굳혔어요(실행 취소 한 번으로 되돌림)${r.skipped.length ? ` · 뺀 것: ${r.skipped.join(' · ')}` : ''}`)
        }}>그 순간으로</button>
        <button aria-label={`순간 지우기: ${m.label}`} onClick={() => putMoments(moments.filter((x) => x.id !== m.id), '순간 지우기')}>지우기</button>
      </li>)}
    </ul>
    <details><summary>Blender에서 고친 파일 받아들이기</summary>
      <p className="muted">Blender 창에서 고쳐 저장한 .blend의 절대 경로 — 읽기만 해요(그 파일·원본 사본은 그대로).</p>
      <input aria-label="고친 .blend 경로" value={path} onChange={(e) => { setPath(e.currentTarget.value); setFound(null); setSure(false) }} style={{ width: '60%' }} />
      <button disabled={!/\.blend$/i.test(path.trim())} onClick={async () => {
        const [mine, theirs] = [await blendSync.state(nodeId), await blendSync.state(nodeId, path.trim())]
        if (!mine || !theirs) { setMsg('두 장면 상태를 읽지 못했어요(경로·장면 열림 확인)'); setFound(null); return }
        const ch = stateDiff(mine.state, theirs.state, node.blend!.exposed)
        setFound(ch); setSure(false); setTopo(topologyNote(project, nodeId, mine.state, theirs.state)); setMsg(ch.length ? `고친 것 ${ch.length} · 옮길 수 있는 것 ${ch.filter((c) => c.adopt).length}` : '다른 점이 없어요')
      }}>비교</button>
      {found && found.length > 0 && <>
        <ul aria-label="Blender에서 고친 것" style={{ margin: '4px 0' }}>
          {found.map((c, i) => <li key={i} data-change={c.kind} data-adopt={c.adopt ? 'yes' : 'no'}>{KIND[c.kind] ?? c.kind} · {c.where}: {JSON.stringify(c.before)} → {JSON.stringify(c.after)}{c.why ? ` — 못 옮김: ${c.why}` : ''}</li>)}
        </ul>
        <button disabled={!found.some((c) => c.adopt)} onClick={async () => {
          const res = await adoptResolve(nodeId, found, (edits) => blendSync.invertEach(nodeId, edits))
          if (!res.ok) { setMsg(`받아들이지 못했어요(${res.why})`); return }
          const r = res.ops.length ? store.dispatch({ id: `blend-adopt-${++n}`, label: 'Blender에서 고친 것 받아들이기', origin: 'user', ops: res.ops }) : null
          const t = changeTally(res.changes), left = res.changes.filter((c) => !c.adopt)
          setMsg(`${!r ? '받아들인 것 없음' : r.ok ? `받아들임 ${res.ops.length}` : `받아들이지 못했어요(${r.error.message})`} · 못 옮김 ${left.length} (${Object.entries(t).map(([k, v]) => `${KIND[k] ?? k} ${v.adopted}/${v.total}`).join(', ')})`)
          setFound(left.length ? left : null); setSure(false)
        }}>옮길 수 있는 것 받아들이기</button>
        {found.some((c) => !c.adopt) && (!sure
          ? <button title="정점·면 고침처럼 명령으로 못 옮기는 것까지: 그 파일 그대로를 작품의 새 장면 사본으로(그 파일·원본은 그대로 · 실행 취소 한 칸 = 예전 사본)" onClick={() => setSure(true)}>이 파일 그대로 작품 장면으로(정점까지 · 실행 취소 한 칸)…</button>
          : <p role="alert">위 차이 {found.length}개가 <b>전부</b> 들어가요(앱에서 바꾼 것이 그 파일에 없으면 되돌아감 · 작품 편집 기록 {node.blend.edits.length}개는 이 파일로 대신해 지워짐). 비교한 뒤 그 파일을 다시 저장했다면 먼저 다시 비교하세요.
            {topo && (topo.changed.length > 0 || topo.gone.length > 0) && <> 점·면이 바뀐 물체: {topo.changed.join(', ') || '없음'} · 없어지는 물체: {topo.gone.join(', ') || '없음'} · 끊기는 잇기 {topo.broken.length}{topo.broken.length ? `(${topo.broken.slice(0, 4).join(' · ')})` : ''} · 뜻이 바뀔 수 있어 다시 볼 잇기 {topo.review.length}{topo.review.length ? `(${topo.review.slice(0, 4).join(' · ')})` : ''} — 잇기는 저절로 고치지 않아요.</>}{' '}
            <button onClick={async () => { const r = await adoptWholeFile(store, nodeId, path.trim()); setMsg(r); setSure(false); if (r.startsWith('이 파일 그대로')) setFound(null) }}>그래도 이 파일 그대로</button> <button onClick={() => setSure(false)}>그만</button></p>)}
      </>}
    </details>
    {msg && <p role="status" className="muted">{msg}</p>}
  </section>
}
