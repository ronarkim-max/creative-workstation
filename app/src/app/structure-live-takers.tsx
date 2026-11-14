// 구조 화면의 Ableton·Max 탭 도구(실시간 값 · Live 클립 만들기 · Live 값·그루브 가져오기 · Max 규칙 가져오기) — td-structure-view.tsx에서 옮김(STRUCT-WIRING-02, 동작 그대로)
import { NumberField } from './number-field.tsx'
import { useEffect, useMemo, useState, useSyncExternalStore } from 'react'
import { transportFollow } from './transport-follow.ts'
import { type TdOp } from '../loop/td-structure.ts'
import { bridgeValues, type BridgeKey } from './bridges.ts'
import { offlineJsBox, jsRenderNote } from './js-box.ts'
import { renderWork, wavBytes } from './render-wav.ts'
import { CLIP_SOURCES, emptySlots, emptyMidiSlots, notesFrom, sampleAt, sampleWork, type ClipSource } from '../loop/live-clip.ts'
import type { NoteMaterial, Project } from '../model/types.ts'
import type { DocumentStore } from '../model/history.ts'
import { recordingFacts, recordingNode } from '../loop/recording.ts'
import { exprToMax, maxRule } from '../loop/max-to-expr.ts'
import { exprNode } from '../loop/templates.ts'
import { LIVE_INPUT_PORT, MAX_LIVE_INPUTS, isLiveInput, liveInputNode, liveInputTargets, liveInputs } from '../loop/live-input.ts'
import { GROOVE_PORTS, grooveFactText, grooveFacts, grooveNode, isGrooveNode, notesOnGroove, onsetsOf } from '../loop/groove.ts'

/** Ableton·Max가 보내는 실시간 값(10번/초) — 그 프로그램이 지금 실제로 하는 것(템포·박·세기 등) */
export function BridgeLive({ k }: { k: BridgeKey }) {
  const v = useSyncExternalStore(bridgeValues.subscribe, () => bridgeValues.get(k))
  const named = bridgeValues.named(k)
  const follow = useSyncExternalStore(transportFollow.subscribe, transportFollow.get)
  return <p className="structure-report" data-testid={`bridge-live-${k}`} data-state={v.state}>{k === 'ableton' ? 'Ableton' : 'Max'} 지금 · {v.state === 'connected' ? '연결됨' : '기다리는 중'}{named.length ? ' · ' : ''}{named.map((x) => `${x.name} ${x.value === null ? '—' : x.value.toFixed(x.name === '템포' ? 1 : 3)}`).join(' · ')}
    {k === 'ableton' && <label title="Link 아님 — Live 곡 위치(10번/초)를 따라가요, 0.1초 안팎 어긋남. Live가 멈추면 결과는 제 빠르기로"> <input type="checkbox" checked={follow} onChange={(e) => transportFollow.set(e.target.checked)} /> 결과 시계를 Live 재생 위치에 맞추기</label>}</p>
}

/**
 * PD-08A A2: 지금 작품의 실제 출력 → Live MIDI 트랙의 빈 칸에 새 4마디 클립(덮지 않음, Live 답을 기다림) · 노트 하나 바로 들어 보기(CW Bridge 장치 MIDI out).
 * 대응 규칙은 ASSUMPTION(live-clip.ts) — 화면에 그대로 적는다.
 */
export function LiveClipMaker({ project, ops }: { project: Project; ops: TdOp[] }) {
  const slots = useMemo(() => emptyMidiSlots(ops), [ops])
  const tempo = Number(ops.find((o) => o.path === '/live')?.pars.find((p) => p.name === 'tempo')?.value) || 120
  const [source, setSource] = useState<ClipSource>('form'), [slot, setSlot] = useState(''), [note, setNote] = useState('')
  const pick = slots.find((x) => x.slot === slot) ?? slots[0]
  const c = window.creativeConnections
  const make = async () => {
    if (!pick || !c?.abletonClip) return
    const values = sampleWork(project, source, 4, tempo)
    if (!values) { setNote(`이 작품에는 ${CLIP_SOURCES.find((x) => x.id === source)!.label} 출력이 없어요`); return }
    const notes = notesFrom(values), label = CLIP_SOURCES.find((x) => x.id === source)!.label
    const r = await c.abletonClip({ path: pick.slot, length: 16, name: `CW · ${label}`.slice(0, 64), notes })
    setNote(r.status === 'applied' ? `${pick.name}에 새 클립(4마디 · 노트 ${notes.length}개 · ${label}) — Live에서 재생해 들어 보세요` : `못 만들었어요: ${r.detail ?? r.status}`)
  }
  // PD-08A A2: 지금 작품의 소리(FM·식 소리 — 화면에서 듣는 같은 엔진)를 4마디 WAV로 그려 Live 오디오 트랙 빈 칸에
  const audioSlots = useMemo(() => emptySlots(ops, 'audio'), [ops]), [aslot, setAslot] = useState(''), [rendering, setRendering] = useState(false)
  const apick = audioSlots.find((x) => x.slot === aslot) ?? audioSlots[0]
  const [bar, setBar] = useState(1)
  const midiTracks = useMemo(() => ops.filter((o) => o.family === 'TRACK' && o.type === 'midi'), [ops])
  const toArrangement = async () => {
    const track = pick?.track ?? midiTracks[0]?.path
    if (!track || !c?.abletonArrangementClip) return
    const values = sampleWork(project, source, 4, tempo)
    if (!values) { setNote(`이 작품에는 ${CLIP_SOURCES.find((x) => x.id === source)!.label} 출력이 없어요`); return }
    const notes = notesFrom(values), label = CLIP_SOURCES.find((x) => x.id === source)!.label, start = (Math.max(1, Math.round(bar)) - 1) * 4
    const r = await c.abletonArrangementClip({ track, start, length: 16, name: `CW · ${label}`.slice(0, 64), notes })
    const tname = midiTracks.find((t) => t.path === track)?.name ?? track
    setNote(r.status === 'applied' ? `${tname} Arrangement ${bar}마디부터 새 클립(4마디 · 노트 ${notes.length}개)` : `못 만들었어요: ${r.detail ?? r.status}`)
  }
  const makeAudio = async () => {
    if (!apick || !c?.saveRender || !c.abletonAudioClip || rendering) return
    setRendering(true)
    try {
      const r = await renderWork(project, (16 * 60) / tempo, undefined, offlineJsBox())
      if (!r) { setNote('이 작품에는 소리 노드(FM·식 소리)가 이어져 있지 않아요'); return }
      const { bytes, clipped } = wavBytes(r.pcm, r.sampleRate)
      const saved = await c.saveRender({ name: 'CW 작품 소리', wav: bytes })
      const res = await c.abletonAudioClip({ path: apick.slot, render: saved.id, name: 'CW · 작품 소리' })
      setNote(res.status === 'applied' ? `${apick.name}에 새 오디오 클립(4마디 · ${r.seconds.toFixed(2)}초 · 소리 ${r.voices}개 · 최대 ${r.peak.toFixed(2)}${clipped ? ` · 잘린 샘플 ${clipped}` : ''}${jsRenderNote(r.js)}) — 파일: ${saved.path}` : `파일은 남겼지만(${saved.path}) Live에 못 넣었어요: ${res.detail ?? res.status}`)
    } catch (e) { setNote(`소리를 그리지 못했어요: ${e instanceof Error ? e.message : String(e)}`) } finally { setRendering(false) }
  }
  return <section className="live-clip" aria-label="작품 → Live 클립">
    <strong>작품 → Live 클립</strong>
    <label>무엇을 들을까 <select aria-label="클립으로 보낼 출력" value={source} onChange={(e) => setSource(e.target.value as ClipSource)}>{CLIP_SOURCES.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}</select></label>
    <label>어디에 <select aria-label="클립 넣을 곳" value={pick?.slot ?? ''} onChange={(e) => setSlot(e.target.value)}>{slots.length ? slots.map((s) => <option key={s.slot} value={s.slot}>{s.name} · 빈 칸 {Number(s.slot.split('/c')[1]) + 1}</option>) : <option value="">MIDI 트랙의 빈 칸 없음</option>}</select></label>
    <button disabled={!pick || !c?.abletonClip} onClick={() => { void make() }}>지금 작품 4마디 → 새 MIDI 클립</button>
    <button disabled={!c?.abletonNote} onClick={() => { void c?.abletonNote?.({ pitch: 60, velocity: 100, duration: 300 }).then((r) => setNote(r.status === 'sent' ? 'CW Bridge 장치에서 C4 한 음을 보냈어요(그 트랙 악기로)' : 'Live에 연결 안 됨')) }}>노트 하나 들어 보기</button>
    <label>Arrangement 마디 <NumberField label="Arrangement 시작 마디" min={1} max={9999} integer value={bar} onCommit={setBar} style={{ width: '5em' }} /></label>
    <button disabled={!midiTracks.length || !c?.abletonArrangementClip} onClick={() => { void toArrangement() }}>4마디 → Arrangement(빈 자리만)</button>
    <label>소리 넣을 곳 <select aria-label="소리 파일(오디오) 넣을 곳" value={apick?.slot ?? ''} onChange={(e) => setAslot(e.target.value)}>{audioSlots.length ? audioSlots.map((s) => <option key={s.slot} value={s.slot}>{s.name} · 빈 칸 {Number(s.slot.split('/c')[1]) + 1}</option>) : <option value="">오디오 트랙의 빈 칸 없음</option>}</select></label>
    <button disabled={!apick || !c?.saveRender || !c?.abletonAudioClip || rendering} onClick={() => { void makeAudio() }}>{rendering ? '그리는 중…' : '지금 작품 소리 4마디 → 새 오디오 클립'}</button>
    <small className="muted">16분음표마다 그 출력을 단조 5음 음계(C3~, 2옥타브)에 놓음 · 템포 {tempo.toFixed(0)} · 있는 클립은 덮지 않음 · 소리는 파일로 굳혀 넣음(실시간 오디오 아님 · 바깥 입력은 0)</small>
    {note && <p role="status">{note}</p>}
  </section>
}

/**
 * PD-08A S1: Live MIDI 클립 → 작품의 리듬 노드(원본 노트를 읽기만) → 원하는 조절 입력에 잇기 → 그 리듬 그대로 새 Live 클립.
 * 한 동작씩: 고르고 가져오기 · (선택) 잇기 · (선택) 되돌려 보내기. 모두 실행 취소 한 칸(작품 쪽) · Live 원본 클립은 안 바뀜.
 */
/** 작품의 조절 입력 자리(노드 · 포트) — 바깥에서 온 값을 꽂을 곳 */
function controlTargets(project: Project, skip: (n: Project['composition']['nodes'][string]) => boolean) {
  return project.composition.nodeOrder.flatMap((id) => {
    const n = project.composition.nodes[id]
    if (!n || skip(n)) return []
    return n.ports.filter((q) => q.direction === 'in' && q.domain === 'control').map((q) => ({ key: `${id}|${q.id}`, label: `${n.label} · ${q.label}` }))
  })
}
/** 같은 출력 → 같은 입력 선이 이미 있음(두 번 누름 — 2026-11-08 real Live에서 "invalid project"로 보였음) */
function alreadyLinked(project: Project, from: { nodeId: string; portId: string }, target: string): boolean {
  const [nodeId, portId] = target.split('|') as [string, string]
  return project.composition.edgeOrder.some((e) => { const x = project.composition.edges[e]!; return x.source.nodeId === from.nodeId && x.source.portId === from.portId && x.target.nodeId === nodeId && x.target.portId === portId })
}
/** 한 출력 → 한 입력 잇기(그 입력이 하나만 받으면 있던 연결을 바꿈 — 같은 실행 취소 한 칸) */
function linkOps(project: Project, from: { nodeId: string; portId: string }, target: string): import('../model/commands.ts').Op[] {
  const [nodeId, portId] = target.split('|') as [string, string]
  if (alreadyLinked(project, from, target)) return []
  const occupied = project.composition.edgeOrder.map((e) => project.composition.edges[e]!).find((e) => e.target.nodeId === nodeId && e.target.portId === portId)
  const port = project.composition.nodes[nodeId]?.ports.find((q) => q.id === portId)
  const ops: import('../model/commands.ts').Op[] = []
  if (occupied && port?.accepts !== 'multi') ops.push({ type: 'edge.disconnect', args: { edgeId: occupied.id } })
  ops.push({ type: 'edge.connect', args: { edge: { id: `edge-in-${Date.now().toString(36)}`, source: from, target: { nodeId, portId } } } })
  return ops
}

/**
 * PD-08A A3: Live 값(장치 노브·볼륨·팬·템포) → 작품 입력 노드. Live가 10번/초 보내고 결과 바퀴가 지금 값을 읽는다(읽기만).
 * 0..1로 펴는 범위는 Live가 알려 준 범위로 시작하고 노드 값(이 값을 0으로·1로)에서 사람이 바꾼다.
 */
export function LiveInputTaker({ project, ops, store }: { project: Project; ops: TdOp[]; store: DocumentStore }) {
  const c = window.creativeConnections
  const choices = useMemo(() => ops.filter((o) => o.family !== 'CLIP').flatMap((o) => o.pars.filter((q) => typeof q.value === 'number').map((q) => ({ key: `${o.path}|${q.name}`, path: o.path, par: q.name, label: `${o.name} · ${q.label}` }))), [ops])
  const inputs = project.composition.nodeOrder.filter((id) => isLiveInput(project.composition.nodes[id]))
  const targets = useMemo(() => controlTargets(project, (n) => isLiveInput(n)), [project])
  const [pick, setPick] = useState(''), [target, setTarget] = useState(''), [note, setNote] = useState(''), [, setTick] = useState(0)
  useEffect(() => { let last = 0; return liveInputs.subscribe(() => { const t = Date.now(); if (t - last > 200) { last = t; setTick((x) => x + 1) } }) }, [])
  const chosen = choices.find((x) => x.key === pick) ?? choices[0]
  const add = async () => {
    if (!chosen || !c?.abletonWatch) return
    const now = liveInputTargets(project).map(({ path, par }) => ({ path, par }))
    if (now.length >= MAX_LIVE_INPUTS) { setNote(`Live 입력은 ${MAX_LIVE_INPUTS}개까지예요`); return }
    const list = [...now, { path: chosen.path, par: chosen.par }], rev = liveInputs.setOrder(list)
    const r = await c.abletonWatch({ targets: list, rev })
    const range = r.ranges?.[list.length - 1]
    if (r.status !== 'applied' || !range) { setNote(`Live가 그 값을 못 찾았어요: ${r.detail ?? r.status}`); return }
    const id = `node-live-input-${Date.now().toString(36)}`
    const res = store.dispatch({ id: `live-input-${id}`, label: `Live 값 입력: ${chosen.label}`, origin: 'user', ops: [{ type: 'node.add', args: { node: liveInputNode(id, chosen, range.lo ?? 0, range.hi ?? 1), position: { x: 40, y: 900 + 40 * inputs.length } } }] })
    setNote(res.ok ? `작품 입력으로 넣었어요 — Live 범위 ${range.lo}~${range.hi}를 0..1로(노드에서 바꿈) · 이제 어디에 이을지 고르세요` : `작품에 못 넣었어요: ${res.error.message}`)
  }
  const last = inputs[inputs.length - 1]
  // PD-12 GAP-007: 받은 그대로 최근 10초 → 작품 재료(기록 노드, 결정적 — 다시 돌리기·소리 파일에 그대로)
  const capture = (id: string) => {
    const n = project.composition.nodes[id]; if (!n) return
    const m = liveInputs.capture(n, 10)
    if (!m) { setNote('기록할 값이 아직 없어요(Live에서 값이 오고 있어야 해요)'); return }
    const nid = `node-recording-${Date.now().toString(36)}`
    const res = store.dispatch({ id: `rec-${nid}`, label: `기록 잡기: ${m.sourceName}`, origin: 'user', ops: [{ type: 'node.add', args: { node: recordingNode(nid, m), position: { x: 260, y: 900 + 40 * inputs.length } } }] })
    setNote(res.ok ? `작품 재료로 남겼어요 — ${recordingFacts(m)} · 구조에서 이어 쓰세요` : `못 남겼어요: ${res.error.message}`)
  }
  const link = () => {
    if (!last || !target) return
    const ops = linkOps(project, { nodeId: last, portId: LIVE_INPUT_PORT }, target)
    if (!ops.length) { setNote(`이미 이어져 있어요: ${project.composition.nodes[last]!.label} → ${targets.find((x) => x.key === target)?.label}`); return }
    const res = store.dispatch({ id: `live-input-link-${Date.now()}`, label: 'Live 값 잇기', origin: 'user', ops })
    setNote(res.ok ? `이었어요: ${project.composition.nodes[last]!.label} → ${targets.find((x) => x.key === target)?.label} — Live에서 노브를 돌려 보세요` : `못 이었어요: ${res.error.message}`)
  }
  return <section className="live-clip" aria-label="Live 값 → 작품 입력">
    <strong>Live 값 → 작품 입력</strong>
    <label>값 <select aria-label="작품 입력으로 쓸 Live 값" value={chosen?.key ?? ''} onChange={(e) => setPick(e.target.value)}>{choices.map((x) => <option key={x.key} value={x.key}>{x.label}</option>)}</select></label>
    <button disabled={!chosen || !c?.abletonWatch} onClick={() => { void add() }}>작품 입력으로</button>
    {last && <><label>어디에 <select aria-label="Live 값을 이을 곳" value={target} onChange={(e) => setTarget(e.target.value)}><option value="">고르기</option>{targets.map((t) => <option key={t.key} value={t.key}>{t.label}</option>)}</select></label>
      <button disabled={!target} onClick={link}>잇기</button></>}
    {inputs.length > 0 && <ul className="muted" aria-label="받는 Live 값">{inputs.map((id) => { const n = project.composition.nodes[id]!, e = isLiveInput(n) ? n.external : null, r = e ? liveInputs.rawOf(e.path, e.par) : null, v = liveInputs.valueFor(project, id); return <li key={id} data-live-input={id}>{n.label}: {v !== undefined && r ? `${r.value} → ${v.toFixed(3)}` : '안 옴(0으로 계산)'} <button onClick={() => capture(id)} aria-label={`최근 10초 기록 잡기: ${n.label}`}>최근 10초 기록 잡기</button></li> })}</ul>}
    <small className="muted">읽기만(Live 값은 그대로) · 10번/초 · 끊기면 0(지어내지 않음) · 다시 돌리기에는 기록이 필요한 바깥 입력</small>
    {note && <p role="status">{note}</p>}
  </section>
}

const GROOVE_OUT_LABEL: Record<string, string> = { [GROOVE_PORTS.hit]: '타격(세기)', [GROOVE_PORTS.push]: '밀림·당김', [GROOVE_PORTS.rest]: '멈춤' }
export function LiveGrooveTaker({ project, ops, store }: { project: Project; ops: TdOp[]; store: DocumentStore }) {
  const c = window.creativeConnections
  const clips = useMemo(() => ops.filter((o) => o.family === 'CLIP' && ops.find((t) => t.path === o.path.replace(/\/c\d+$/, ''))?.type === 'midi'), [ops])
  const grooves = project.composition.nodeOrder.filter((id) => isGrooveNode(project.composition.nodes[id]))
  const targets = useMemo(() => controlTargets(project, (n) => isGrooveNode(n)), [project])
  const [clip, setClip] = useState(''), [out, setOut] = useState<string>(GROOVE_PORTS.push), [target, setTarget] = useState(''), [note, setNote] = useState(''), [busy, setBusy] = useState(false)
  const [back, setBack] = useState<ClipSource>('form')
  const pickClip = clips.find((x) => x.path === clip) ?? clips[0]
  const groove = grooves[grooves.length - 1], gnode = groove ? project.composition.nodes[groove] : undefined
  const take = async () => {
    if (!pickClip || !c?.abletonReadClip || busy) return
    setBusy(true)
    try {
      const r = await c.abletonReadClip({ path: pickClip.path })
      if (r.status !== 'applied' || !r.clip) { setNote(`못 읽었어요: ${r.detail ?? r.status}`); return }
      if (!r.clip.notes.length) { setNote('그 클립에 노트가 없어요'); return }
      const material: NoteMaterial = { kind: 'notes', notes: r.clip.notes, lengthBeats: r.clip.length, tempo: r.clip.tempo, sourceId: pickClip.path, sourceName: r.clip.name || pickClip.name }
      const id = `node-live-groove-${Date.now().toString(36)}`, n = grooveNode(id, material)
      const res = store.dispatch({ id: `groove-${id}`, label: `Live 리듬 가져오기: ${material.sourceName}`, origin: 'user', ops: [{ type: 'node.add', args: { node: n, position: { x: 40, y: 760 + 40 * grooves.length } } }] })
      if (!res.ok) { setNote(`작품에 못 넣었어요: ${res.error.message}`); return }
      setNote(['가져왔어요(Live 클립은 그대로) — 구조에 "Live 리듬" 노드', ...grooveFactText(grooveFacts(material, 4), 4)].join('\n'))
    } finally { setBusy(false) }
  }
  const link = () => {
    if (!groove || !target) return
    const ops = linkOps(project, { nodeId: groove, portId: out }, target)
    if (!ops.length) { setNote(`이미 이어져 있어요: ${GROOVE_OUT_LABEL[out]} → ${targets.find((x) => x.key === target)?.label}`); return }
    const res = store.dispatch({ id: `groove-link-${Date.now()}`, label: `Live 리듬 잇기: ${GROOVE_OUT_LABEL[out]}`, origin: 'user', ops })
    setNote(res.ok ? `이었어요: ${GROOVE_OUT_LABEL[out]} → ${targets.find((x) => x.key === target)?.label}${ops.length > 1 ? ' (있던 연결 하나를 바꿈 — 실행 취소로 되돌려요)' : ''}` : `못 이었어요: ${res.error.message}`)
  }
  const sendBack = async () => {
    if (!gnode || !isGrooveNode(gnode) || !c?.abletonClip) return
    const m = gnode.material, tempo = gnode.params.find((q) => q.id === 'tempo')?.base ?? m.tempo
    const slots = emptyMidiSlots(ops), track = m.sourceId.replace(/\/c\d+$/, ''), slot = slots.find((s) => s.track === track) ?? slots[0]
    if (!slot) { setNote('MIDI 트랙에 빈 칸이 없어요'); return }
    const values = sampleAt(project, back, onsetsOf(m).map((o) => (o.beat * 60) / tempo))
    if (!values) { setNote(`이 작품에는 ${CLIP_SOURCES.find((x) => x.id === back)!.label} 출력이 없어요`); return }
    const notes = notesOnGroove(m, values)
    const r = await c.abletonClip({ path: slot.slot, length: m.lengthBeats, name: `${m.sourceName.startsWith('CW · ') ? '' : 'CW · '}${m.sourceName} 리듬`.slice(0, 64), notes })
    setNote(r.status === 'applied' ? `${slot.name} 빈 칸에 새 클립 — 원래 리듬(타격 ${notes.length}번) 그대로, 높이는 ${CLIP_SOURCES.find((x) => x.id === back)!.label}` : `못 만들었어요: ${r.detail ?? r.status}`)
  }
  return <section className="live-clip" aria-label="Live 클립 → 작품 리듬">
    <strong>Live 클립 → 작품 리듬</strong>
    <label>클립 <select aria-label="리듬을 가져올 Live 클립" value={pickClip?.path ?? ''} onChange={(e) => setClip(e.target.value)}>{clips.length ? clips.map((x) => <option key={x.path} value={x.path}>{x.name} (트랙 {Number(x.path.split('/')[2]!.slice(1)) + 1} · 칸 {Number(x.path.split('/c')[1]) + 1})</option>) : <option value="">MIDI 클립 없음</option>}</select></label>
    <button disabled={!pickClip || !c?.abletonReadClip || busy} onClick={() => { void take() }}>{busy ? '읽는 중…' : '리듬 가져오기(읽기만)'}</button>
    {groove && <>
      <label>무엇을 <select aria-label="리듬에서 이을 성질" value={out} onChange={(e) => setOut(e.target.value)}>{Object.entries(GROOVE_OUT_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></label>
      <label>어디에 <select aria-label="리듬을 이을 곳" value={target} onChange={(e) => setTarget(e.target.value)}><option value="">고르기</option>{targets.map((t) => <option key={t.key} value={t.key}>{t.label}</option>)}</select></label>
      <button disabled={!target} onClick={link}>잇기</button>
      <label>되돌려 보낼 높이 <select aria-label="리듬 클립의 높이로 쓸 출력" value={back} onChange={(e) => setBack(e.target.value as ClipSource)}>{CLIP_SOURCES.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}</select></label>
      <button disabled={!c?.abletonClip} onClick={() => { void sendBack() }}>이 리듬 그대로 → 새 Live 클립</button>
    </>}
    <small className="muted">노트는 원래 값 그대로 저장 · 밀림은 박자 칸(바꿀 수 있는 해석)에서 계산 · 원래 생성 규칙은 알 수 없음 · Live 재생 위치와 맞춘 것 아님(템포만)</small>
    {note && <p role="status" style={{ whiteSpace: 'pre-line' }}>{note}</p>}
  </section>
}

/**
 * PD-08A A6 · S4: Max 패치에서 고른 상자까지의 실제 계산(+ − × ÷ · scale · expr · mtof …)을 우리 식 노드로(규칙 이식 — 출력 복사 아님).
 * Max 원본은 그대로. 옮길 수 없는 상자에서는 멈추고 이유.
 */
export function MaxRuleTaker({ ops, store, project }: { ops: TdOp[]; store: DocumentStore; project: Project }) {
  const boxes = useMemo(() => ops.filter((o) => o.family === 'BOX' && o.inputs.length > 0), [ops])
  const [pick, setPick] = useState(''), [note, setNote] = useState('')
  const chosen = boxes.find((b) => b.path === pick) ?? boxes[0]
  const take = () => {
    if (!chosen) return
    const r = maxRule(ops, chosen.path)
    if ('error' in r) { setNote(`못 옮겨요: ${r.error}`); return }
    const id = `node-max-rule-${Date.now().toString(36)}`, n = exprNode(id, r.source)
    n.label = `Max 계산: ${r.boxes.join(' → ')}`.slice(0, 120); n.tags = ['from-max', 'structure']
    const res = store.dispatch({ id: `max-rule-${id}`, label: `Max 계산 가져오기: ${chosen.name}`, origin: 'user', ops: [{ type: 'node.add', args: { node: n, position: { x: 40, y: 1000 } } }] })
    setNote(res.ok ? `우리 식으로 옮겼어요(Max 원본은 그대로): ${r.source}${r.stopAt ? ` · 입력 x = ${r.stopAt}` : ''}${r.notes.length ? ` · 주의: ${r.notes.join(' / ')}` : ''}` : `못 넣었어요: ${res.error.message}`)
  }
  // 반대 방향: 우리 식 노드 → 새 Max 패치 창(같은 뜻을 확인한 것만 — 시계·상태·조건식은 거절)
  const exprs = project.composition.nodeOrder.filter((id) => project.composition.nodes[id]?.code?.lang === 'expr')
  const [epick, setEpick] = useState('')
  const echosen = exprs.find((id) => id === epick) ?? exprs[0]
  const toMax = async () => {
    const n = echosen ? project.composition.nodes[echosen] : undefined, c = window.creativeConnections
    if (!n?.code || !c?.maxNewPatch) return
    const r = exprToMax(n.code.source)
    if (!r.ok) { setNote(`Max로 못 옮겨요: ${r.error}`); return }
    const res = await c.maxNewPatch({ expr: r.text, name: n.label.slice(0, 60) })
    const file = res.path ?? ''
    setNote(res.status === 'opened' ? `새 Max 패치 파일을 만들고 Max로 열었어요(원래 패치는 그대로): [expr ${r.text}] — ${file}` : res.status === 'saved' ? `새 Max 패치 파일만 만들었어요(열지는 못함): ${file}` : `Max로 못 열었어요: ${res.detail ?? res.status}`)
  }
  if (!boxes.length && !exprs.length) return null
  return <section className="live-clip" aria-label="Max 계산 → 우리 식">
    <strong>Max 계산 → 우리 식</strong>
    <label>어느 상자까지 <select aria-label="옮길 Max 상자" value={chosen?.path ?? ''} onChange={(e) => setPick(e.target.value)}>{boxes.map((b) => <option key={b.path} value={b.path}>{b.name}</option>)}</select></label>
    <button onClick={take}>그 계산을 우리 식 노드로</button>
    {exprs.length > 0 && <><label>우리 식 <select aria-label="Max로 보낼 우리 식" value={echosen ?? ''} onChange={(e) => setEpick(e.target.value)}>{exprs.map((id) => <option key={id} value={id}>{project.composition.nodes[id]!.label}</option>)}</select></label>
      <button disabled={!window.creativeConnections?.maxNewPatch} onClick={() => { void toMax() }}>그 식을 새 Max 패치로</button></>}
    <small className="muted">위로 이어진 계산 상자를 따라가 숫자 상자에서 멈춤 · 모르는 상자는 옮기지 않고 이유 · 첫 인자 그대로 실수 계산</small>
    {note && <p role="status">{note}</p>}
  </section>
}
