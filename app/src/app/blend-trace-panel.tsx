/**
 * TRACE-01(노션 6절 · R4 PK-06) — 구조 보기 '내장 Blender' 탭의 **원인 추적** 칸.
 * 고른 물체 → 실제 구조(모디파이어 차례·가리키는 물체·GN 그룹·재질·부모·인스턴스) + GN 입력·노드·연결 + 음악과 잇기를 한 사슬로 보이고,
 * 줄마다 근거 등급을 자동으로 붙인다: 확정(구조에서 직접 읽음) · 측정(실제로 평가·꺼 보기) · 추정(이름·개수·같이 움직임 — 원인으로 확인 못 함).
 * '꺼 보기': 원인 하나를 사이드카가 한 요청 안에서 끄고 재고 되돌림 → 3D 대표 값 · 뷰포트 그림 · (잇기를 지난) 음악 값과 그 값으로 그린 소리의 차이를 한 번에.
 * 작품은 바뀌지 않는다(명령 없음 · Undo 기록 없음). '작품에 남기기'만 명령 `blend.traces`(실행 취소 한 칸).
 * 계산은 loop/blend-trace.ts(시험 blend-trace.test.ts) · 그림 차이는 blend-view.ts pictureDiff · 소리는 내보내기와 같은 renderMusic.
 */
import { useEffect, useMemo, useState, useSyncExternalStore } from 'react'
import type { Ablation, ObjectTrace, TraceGrade } from '../loop/blend-sidecar.ts'
import { causeChain, crossMedia, GRADE_HELP, GRADE_LABEL, pcmDiff, toRecord, type CauseRow, type CrossMedia } from '../loop/blend-trace.ts'
import { musicPerformCopy } from '../loop/blend-link.ts'
import { renderMusic } from '../loop/music-render.ts'
import { BLEND_LIMITS, BLEND_MEASURES, isBlendNode, MEASURE_LABEL } from '../model/blend.ts'
import type { DocumentStore } from '../model/history.ts'
import type { Project } from '../model/types.ts'
import { blendSync } from './blend-client.ts'
import { playMusicOf } from './blend-link-run.ts'
import { blendTab } from './blend-tab.ts'
import { pictureDiff } from './blend-view.ts'
import { CrossChainSection } from './cross-chain-section.tsx'
import type { TraceRecord } from '../loop/blend-trace.ts'

const COLOR: Record<TraceGrade, string> = { structure: '#8fd', measured: '#fd8', estimated: '#f9a' }
const SOUND_RATE = 24000
let keepN = 0
const num = (v: number | null | undefined) => (v === null || v === undefined ? '없음' : Math.abs(v) >= 100 ? v.toFixed(0) : v.toFixed(3))

export function BlendTracePanel({ project, store }: { project: Project; store: DocumentStore }) {
  const target = useSyncExternalStore(blendTab.subscribe, blendTab.get)
  useSyncExternalStore(blendSync.subscribe, blendSync.version)
  const ids = project.composition.nodeOrder.filter((id) => isBlendNode(project.composition.nodes[id]))
  const nodeId = target && ids.includes(target.nodeId) ? target.nodeId : ids[ids.length - 1]
  const node = nodeId ? project.composition.nodes[nodeId] : undefined
  const live = nodeId ? blendSync.live(nodeId) : null, scene = live?.scene ?? null
  // 이 칸에서 직접 고른 물체는 결과 화면에서 새로 고르기(target.n이 바뀜) 전까지만
  const [picked, setPicked] = useState<{ n: number; name: string } | null>(null)
  const wanted = (picked && picked.n === (target?.n ?? 0) ? picked.name : '') || (target?.nodeId === nodeId ? target?.object : '') || ''
  const object = scene?.objects.some((o) => o.name === wanted) ? wanted : scene?.objects.find((o) => o.modifiers.some((m) => m.group))?.name ?? scene?.objects[0]?.name ?? ''
  const [trace, setTrace] = useState<{ key: string; trace: ObjectTrace } | null>(null)
  const [ablation, setAblation] = useState<{ key: string; ablation: Ablation } | null>(null)
  const [cross, setCross] = useState<{ key: string; cross: CrossMedia } | null>(null)
  const [busy, setBusy] = useState(''), [note, setNote] = useState('')
  const ready = live?.state === 'ready'
  const key = `${nodeId}\u0000${object}\u0000${live?.evalSeq ?? 0}`
  const objKey = `${nodeId}\u0000${object}`
  useEffect(() => {
    if (!nodeId || !object || !ready) return
    let stop = false
    void blendSync.trace(nodeId, { type: 'trace', what: 'object', object }).then((r) => { if (!stop && r?.what === 'object') setTrace({ key: objKey, trace: r.trace }) })
    return () => { stop = true }
  }, [nodeId, object, ready, objKey])
  const music = useMemo(() => playMusicOf(project), [project])
  const links = isBlendNode(node) ? node.blend.links ?? null : null
  const chain = useMemo(() => (scene && object ? causeChain({ object, scene, trace: trace?.key === objKey ? trace.trace : null, links,
    trackName: (id) => music.tracks.find((t) => t.id === id)?.name ?? id, ablation: ablation?.key === key ? ablation.ablation : null }) : null), [scene, object, trace, objKey, links, music, ablation, key])
  if (!nodeId || !isBlendNode(node) || !scene || !chain) return null
  const measureAll = async () => {
    if (!chain.ref) return
    setBusy('all'); setNote('')
    const r = await blendSync.trace(nodeId, { type: 'trace', what: 'ablate', ref: chain.ref, measures: [...BLEND_MEASURES] })
    setBusy('')
    if (r?.what === 'ablate') setAblation({ key, ablation: r.ablation }); else setNote('지금은 꺼 볼 수 없어요 — 계산이 끝난 뒤(재생 잇기가 도는 중이면 멈춘 뒤) 다시 눌러요')
  }
  const tryOff = async (row: CauseRow) => {
    if (!chain.ref) return
    setBusy(row.id); setNote('')
    const r = await blendSync.trace(nodeId, { type: 'trace', what: 'ablate', ref: chain.ref, measures: [...BLEND_MEASURES], only: [row.id], withMeshes: true })
    const one = r?.what === 'ablate' ? r.ablation.results[0] : undefined
    if (!r || r.what !== 'ablate' || !one) { setBusy(''); setNote('지금은 꺼 볼 수 없어요 — 계산이 끝난 뒤(재생 잇기가 도는 중이면 멈춘 뒤) 다시 눌러요'); return }
    const c = crossMedia(one, r.ablation.base.measures, links)
    if (one.skipped) c.notes.push(`꺼 보기 건너뜀: ${one.skipped}`)
    if (one.meshes && live) c.picture = pictureDiff(live.meshes, one.meshes)
    if (c.params.length) {
      // 소리: 잇기가 이 대표 값을 보낼 때의 음악 값(앞·뒤)을 넣어 같은 엔진으로 한 마디씩 그려 비교(작품의 음악은 그대로 — 사본)
      try {
        const over = (side: 'paramFrom' | 'paramTo') => new Map(c.params.map((p) => [p.linkId, { trackId: p.trackId, moduleId: p.moduleId, param: p.param, value: p[side] }]))
        const a = renderMusic(musicPerformCopy(music, over('paramFrom')), { sampleRate: SOUND_RATE, bars: 1 }), b = renderMusic(musicPerformCopy(music, over('paramTo')), { sampleRate: SOUND_RATE, bars: 1 })
        c.sound = { ...pcmDiff(a.L, b.L), seconds: a.frames / SOUND_RATE, sampleRate: SOUND_RATE }
      } catch (e) { c.notes.push(`소리를 그리지 못했어요: ${e instanceof Error ? e.message : String(e)}`) }
    }
    if (!r.ablation.restored) c.notes.push('주의: 꺼 보기 뒤 장면이 처음과 달라요')
    setCross({ key, cross: c }); setBusy('')
    setAblation((prev) => ({ key, ablation: prev?.key === key ? { ...prev.ablation, results: [...prev.ablation.results.filter((x) => x.id !== one.id), one] } : { ...r.ablation, results: [one] } }))
  }
  const saved = node.blend.traces ?? []
  const put = (next: typeof saved, label: string) => { const r = store.dispatch({ id: `blend-traces-${++keepN}`, label, origin: 'user', ops: [{ type: 'blend.traces', args: { nodeId, traces: next.length ? next : null } }] }); setNote(r.ok ? '' : r.error.message) }
  const keep = () => {
    if (saved.length >= BLEND_LIMITS.traces) { setNote(`남긴 기록이 가득이에요(${BLEND_LIMITS.traces}) — 먼저 하나를 지워요`); return }
    let id = `trace-${saved.length + 1}`; for (let k = 2; saved.some((s) => s.id === id); k++) id = `trace-${saved.length + k}`
    put([...saved, toRecord(id, chain, ablation?.key === key ? '꺼 보기로 잰 줄 포함' : '꺼 보기 전(구조·추정 줄만)')], `원인 추적 기록 남기기: ${object}`)
  }
  const keepChain = (make: (id: string) => TraceRecord, label: string) => {
    if (saved.length >= BLEND_LIMITS.traces) { setNote(`남긴 기록이 가득이에요(${BLEND_LIMITS.traces}) — 먼저 하나를 지워요`); return }
    let id = `chain-${saved.length + 1}`; for (let k = 2; saved.some((s) => s.id === id); k++) id = `chain-${saved.length + k}`
    put([...saved, make(id)], label)
  }
  const x = cross?.key === key ? cross.cross : null
  return <section className="blend-trace" aria-label="내장 Blender 원인 추적" data-trace-object={object} data-trace-structure={chain.counts.structure} data-trace-measured={chain.counts.measured} data-trace-estimated={chain.counts.estimated}
    style={{ padding: 8, borderTop: '1px solid rgba(255,255,255,.12)' }}>
    <header style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
      <strong>원인 추적</strong>
      <label>물체 <select aria-label="추적할 물체" value={object} onChange={(e) => setPicked({ n: target?.n ?? 0, name: e.target.value })}>{scene.objects.map((o) => <option key={o.name} value={o.name}>{o.name}</option>)}</select></label>
      <span role="status">확정 {chain.counts.structure} · 측정 {chain.counts.measured} · 추정 {chain.counts.estimated}</span>
      <button disabled={!chain.ref || !ready || !!busy} onClick={() => void measureAll()} title="입력·노드·연결을 하나씩 잠시 끄고 실제 메시가 달라지는지 재요(작품은 그대로 — 끝나면 처음 상태로 돌려놓아요)">{busy === 'all' ? '재는 중…' : '전부 꺼 보며 재기'}</button>
      <button disabled={!!busy} onClick={keep} title="지금 보이는 줄과 등급을 작품에 남겨요(실행 취소 한 번)">작품에 남기기</button>
    </header>
    <p className="muted" style={{ margin: '4px 0' }}>{(['structure', 'measured', 'estimated'] as const).map((g) => <span key={g} style={{ marginRight: 10 }}><b style={{ color: COLOR[g] }}>{GRADE_LABEL[g]}</b> {GRADE_HELP[g]}</span>)}</p>
    {note && <p role="alert" style={{ color: '#f99', margin: '4px 0' }}>{note}</p>}
    {chain.notes.map((n) => <p key={n} className="muted" style={{ margin: '2px 0' }}>{n}</p>)}
    <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12 }}>
      <thead><tr><th style={{ textAlign: 'left' }}>등급</th><th style={{ textAlign: 'left' }}>원인 → 결과</th><th style={{ textAlign: 'left' }}>근거</th><th /></tr></thead>
      <tbody>{chain.rows.map((r) => <tr key={r.id} data-trace-row={r.id} data-grade={r.grade} data-changed={r.effect ? String(r.effect.changed) : ''}>
        <td><b style={{ color: COLOR[r.grade] }} title={GRADE_HELP[r.grade]}>{GRADE_LABEL[r.grade]}</b></td>
        <td>{r.from} → {r.to} <small className="muted">({r.medium})</small></td>
        <td>{r.why}</td>
        <td>{r.ablatable && <button disabled={!ready || !!busy} aria-label={`꺼 보기: ${r.from}`} onClick={() => void tryOff(r)}>{busy === r.id ? '…' : '꺼 보기'}</button>}</td>
      </tr>)}</tbody>
    </table>
    {x && <div className="blend-trace-cross" role="group" aria-label="원인 하나를 껐을 때 매체별 차이" data-cross-cause={x.cause.id} data-cross-mesh={String(x.meshChanged)} data-cross-picture={x.picture ? x.picture.changedShare.toFixed(4) : ''} data-cross-sound={x.sound ? String(x.sound.changed) : ''} data-cross-sound-rms={x.sound ? x.sound.rmsDiff.toExponential(3) : ''}
      style={{ marginTop: 6, padding: 6, background: 'rgba(255,255,255,.05)', borderRadius: 6 }}>
      <strong>‘{x.cause.label}’을(를) 잠시 껐을 때</strong> <small className="muted">— 잰 뒤 처음 상태로 돌려놓았어요 · 작품·실행 취소 기록은 그대로</small>
      <ul style={{ margin: '4px 0', paddingLeft: 18 }}>
        <li><b>3D</b> {x.meshChanged ? '메시가 달라짐' : '메시 그대로'} — {x.three.filter((t) => t.to === null || Math.abs(t.to - t.from) > 1e-9).map((t) => `${t.object} ${MEASURE_LABEL[t.measure]} ${num(t.from)} → ${num(t.to)}`).join(' · ') || '대표 값 변화 없음'}</li>
        <li><b>그림</b> {x.picture ? `뷰포트 칸의 ${(x.picture.changedShare * 100).toFixed(1)}%가 달라짐(${x.picture.cells}칸 중 · 모양만 — 색·재질은 보지 않음)` : '비교할 그림 없음'}</li>
        <li><b>소리</b> {x.params.length ? x.params.map((p) => `${p.param} ${num(p.paramFrom)} → ${num(p.paramTo)}`).join(' · ') : '소리로 가는 잇기 없음'}
          {x.sound && <> — 한 마디({x.sound.seconds.toFixed(2)}초)를 그려 비교: 차이 RMS {x.sound.rmsDiff.toExponential(2)}(원래 {x.sound.rmsBase.toExponential(2)}) {x.sound.changed ? '· 소리가 달라짐' : '· 소리 그대로'} <small className="muted">(잇기가 이 값을 보낼 때의 소리 · 계산으로 그린 것 — 귀로 들은 것은 아님)</small></>}</li>
      </ul>
      {x.notes.map((n) => <p key={n} className="muted" style={{ margin: '2px 0' }}>{n}</p>)}
    </div>}
    <CrossChainSection project={project} nodeId={nodeId} node={node} scene={scene} music={music} links={links} meshes={live?.meshes ?? []} cameras={live?.cameras ?? []} ready={ready} keep={keepChain} />
    {saved.length > 0 && <details open><summary>작품에 남긴 추적 기록 {saved.length}</summary>
      <ul style={{ margin: '4px 0', paddingLeft: 18 }}>{saved.map((s) => <li key={s.id} data-trace-saved={s.id}>{s.object} — 확정 {s.counts.structure} · 측정 {s.counts.measured} · 추정 {s.counts.estimated}{s.note ? ` · ${s.note}` : ''}
        {' '}<button aria-label={`추적 기록 지우기: ${s.id}`} onClick={() => put(saved.filter((q) => q.id !== s.id), `원인 추적 기록 지우기: ${s.object}`)}>지우기</button></li>)}</ul>
    </details>}
  </section>
}
