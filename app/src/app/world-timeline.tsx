/**
 * WORLD-TIME-01(사용자 2026-11-21 15:27 "타임라인이 없거든. 그 시간축 기반의 편집도 가능하게 타임라인도 만들어주고 … 모든 워크스테이션에서 다 호환이 되는
 * 그 월드 타임라인 … 시퀀서랑 연동"): 월드 타임라인 칸 — 어느 보기(결과·구조·나란히·음악)에서나 위 막대의 '타임라인'(Alt+5)으로 아래에 연다.
 *  - 눈금자(마디.박 + 초) · 재생 막대 · 재생/멈추기 · 옮기기(눈금자 누르기·끌기) · 반복 구간(작품의 timeline.loop — 켜면 끝에서 처음으로 돌아감).
 *  - 값 레인: 노드 값 하나를 골라 레인을 더하고, 눌러 점을 찍고 끌어 옮긴다(직선·부드럽게·계단). 작품에 저장(timeline.lanes) · 편집마다 실행 취소 한 칸.
 *  - 다른 프로그램이 따라오는지(Blender 프레임 · TD·Max OSC · Pd)를 정직하게 한 줄씩.
 * 시계는 하나(loop/world-clock.ts — 음악 재생기의 소리 시계). 이 파일은 화면만. main.tsx가 띄움(App.tsx를 키우지 않음 — music-host와 같은 길).
 * ASSUMPTION WORLD-TD-OWN-CLOCK: TD가 자기 작품 시계를 가진 작품(tree_clock — RESULT-TIMELINE-01의 결과 화면 막대)은 그대로 둔다. 월드 시간은 TD에 world_* 값으로 따로 감.
 */
import { useEffect, useRef, useState, useSyncExternalStore, type PointerEvent as ReactPointerEvent } from 'react'
import { createPortal } from 'react-dom'
import type { DocumentStore } from '../model/history.ts'
import type { LaneCurve } from '../model/music-seqtypes.ts'
import { defaultTimeline } from '../model/timeline.ts'
import type { CompTimeline, Project } from '../model/types.ts'
import { addWorldLane, lanesOf, moveWorldLanePoint, removeWorldLane, removeWorldLanePoint, setWorldLanePoint, worldLaneParamAt, worldLaneValueAt, WORLD_LANE_MAX, type WorldLane } from '../model/world-lanes.ts'
import { barBeatText, beatsToSeconds, worldClock } from '../loop/world-clock.ts'
import { transaction } from './editing.ts'
import { musicStoreNow, subscribeMusicStore } from './music-store.ts'
import { musicTransport } from './music-shared.ts'
import { worldRun, type FollowApp } from './world-clock-run.ts'
import './world-timeline.css'

const APP_NAME: Record<FollowApp, string> = { blender: 'Blender', td: 'TouchDesigner', max: 'Max', pd: 'Pure Data' }
const fmtSec = (s: number) => `${Math.floor(s / 60)}:${(s % 60).toFixed(2).padStart(5, '0')}`
const HEAD_W = 220, LANE_H = 64

export function WorldTimelineHost() {
  const store = useSyncExternalStore(subscribeMusicStore, musicStoreNow)
  const [open, setOpen] = useState(() => { try { return new URLSearchParams(window.location.search).get('timeline') === '1' } catch { return false } })
  useEffect(() => { if (store) return worldRun.attach(store) }, [store])
  useEffect(() => {
    const k = (e: KeyboardEvent) => { if (e.altKey && !e.ctrlKey && !e.metaKey && e.key === '5') { e.preventDefault(); setOpen((o) => !o) } }
    window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k)
  }, [])
  const slot = useSlot()
  if (!store) return null
  const button = <button className="world-open" aria-pressed={open} onClick={() => setOpen(!open)} title="월드 타임라인 열기·닫기 · Alt+5" aria-keyshortcuts="Alt+5">타임라인</button>
  return <>
    {slot && createPortal(button, slot)}
    {open && <WorldTimeline store={store} onClose={() => setOpen(false)} />}
  </>
}
/** 위 막대의 음악 단추 자리(같은 칸에 나란히) — 작업 화면이 시작된 뒤에만 있음 */
function useSlot(): HTMLElement | null {
  const [slot, setSlot] = useState<HTMLElement | null>(null)
  useEffect(() => {
    const find = () => setSlot(document.querySelector<HTMLElement>('[data-music-slot]'))
    find()
    const o = new MutationObserver(find); o.observe(document.body, { childList: true, subtree: true })
    return () => o.disconnect()
  }, [])
  return slot && slot.isConnected ? slot : null
}

function useDoc(store: DocumentStore): Project { return useSyncExternalStore(store.subscribe, () => store.getSnapshot().document) }

function WorldTimeline({ store, onClose }: { store: DocumentStore; onClose: () => void }) {
  const p = useDoc(store)
  const w = useSyncExternalStore(worldClock.subscribe, worldClock.get)
  const follow = useSyncExternalStore(worldRun.subscribe, worldRun.getView)
  const tstate = useSyncExternalStore((f) => musicTransport.subscribe(f), () => musicTransport.state)
  const [ppb, setPpb] = useState(24) // 박 하나의 너비(px) — 보기 상태
  const [note, setNote] = useState('')
  const [pick, setPick] = useState('')
  const [curve, setCurve] = useState<LaneCurve>('linear')
  const scroll = useRef<HTMLDivElement>(null)
  const tl = p.timeline, lanes = lanesOf(tl), bpb = w.beatsPerBar
  const lastPoint = Math.max(0, ...lanes.flatMap((l) => l.points.map((q) => q.beat)))
  const loopEnd = w.loop ? w.loop.startBeat + w.loop.lengthBeats : 0
  // 끝이 없는 타임라인: 지금 자리·마지막 점·반복 끝보다 늘 8마디 더(재생이 가면 따라 길어짐)
  const totalBeats = Math.max(16 * bpb, (Math.ceil(Math.max(w.positionBeats, lastPoint, loopEnd) / bpb) + 8) * bpb)
  const width = totalBeats * ppb

  const setTimeline = (f: (t: CompTimeline) => CompTimeline, label: string): boolean => {
    if (store.getSnapshot().gesture) return false
    const doc = store.getSnapshot().document
    const r = store.dispatch(transaction([{ type: 'timeline.set', args: { timeline: f(doc.timeline ?? defaultTimeline(doc)) } }], label))
    if (!r.ok) { setNote(r.error.message); return false }
    setNote(''); return true
  }
  // 재생 막대가 보이는 곳 밖으로 나가면 따라감(재생 중)
  useEffect(() => {
    const el = scroll.current; if (!el || !w.playing) return
    const x = w.positionBeats * ppb
    if (x < el.scrollLeft || x > el.scrollLeft + el.clientWidth - HEAD_W - 40) el.scrollLeft = Math.max(0, x - 80)
  }, [w.positionBeats, w.playing, ppb])

  const beatAt = (e: ReactPointerEvent<HTMLElement>, snap = 0.25) => { const r = e.currentTarget.getBoundingClientRect(), b = Math.max(0, (e.clientX - r.left) / ppb); return e.shiftKey ? b : Math.round(b / snap) * snap }
  const seeking = useRef(false)
  const params = Object.values(p.composition.nodes).flatMap((n) => n.params.map((q) => ({ key: `${n.id}\u0000${q.id}`, node: n.id, param: q.id, min: q.min, max: q.max, label: `${n.label} · ${q.label}` }))).filter((x) => x.max > x.min)
  const free = params.filter((x) => !lanes.some((l) => l.node === x.node && l.param === x.param))
  const addLane = () => {
    const x = free.find((q) => q.key === pick) ?? free[0]; if (!x) return
    if (lanes.length >= WORLD_LANE_MAX) { setNote(`레인은 ${WORLD_LANE_MAX}개까지`); return }
    const cur = p.composition.nodes[x.node]!.params.find((q) => q.id === x.param)!.base, v = Math.round(((cur - x.min) / (x.max - x.min)) * 1000) / 1000
    // 처음 점 하나 = 지금 값(레인을 더해도 결과가 갑자기 바뀌지 않게)
    const id = `wl-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`
    setTimeline((t) => setWorldLanePoint(addWorldLane(t, { id, node: x.node, param: x.param, min: x.min, max: x.max, points: [] }), id, 0, v, 'linear'), `타임라인 레인 더하기 · ${x.label}`)
    setPick('')
  }
  const loopOn = !!tl?.loop
  const setLoop = (on: boolean, startBar?: number, bars?: number) => setTimeline((t) => {
    const { lanes: keep, ...rest } = t
    const loop = on ? { startBeat: Math.max(0, ((startBar ?? (t.loop ? t.loop.startBeat / t.beatsPerBar + 1 : Math.floor(w.positionBeats / bpb) + 1)) - 1) * t.beatsPerBar), lengthBeats: Math.max(1, bars ?? (t.loop ? t.loop.lengthBeats / t.beatsPerBar : 4)) * t.beatsPerBar } : null
    return { ...rest, loop, ...(keep ? { lanes: keep } : {}) }
  }, on ? '타임라인 반복 구간' : '타임라인 반복 끄기')

  const bars = Array.from({ length: Math.ceil(totalBeats / bpb) }, (_, i) => i)
  const barEvery = ppb * bpb < 36 ? Math.ceil(36 / (ppb * bpb)) : 1
  return <section className="world-timeline" role="region" aria-label="월드 타임라인" data-playing={w.playing} data-beat={w.positionBeats.toFixed(3)} data-seconds={w.positionSeconds.toFixed(3)} data-lanes={lanes.length} data-loop={w.loop ? `${w.loop.startBeat}:${w.loop.lengthBeats}` : ''}>
    <header className="wt-bar">
      <strong>월드 타임라인</strong>
      <button className="primary" onClick={() => { if (!w.playing) setNote(''); worldClock.toggle() }} aria-label={w.playing ? '타임라인 멈추기' : '타임라인 재생'} title="시퀀서·값 레인·다른 프로그램이 같이 가요(소리 시계가 주인)">{w.playing ? '■ 멈추기' : '▶ 재생'}</button>
      <button onClick={() => worldClock.seek(0)} title="처음(1.1)으로">⏮ 처음</button>
      <output className="wt-pos" aria-live="off" data-testid="world-pos">{barBeatText(w.positionBeats, bpb)} · {fmtSec(w.positionSeconds)} · {Math.round(w.bpm * 100) / 100} BPM</output>
      <label className="wt-loop"><input type="checkbox" checked={loopOn} onChange={(e) => setLoop(e.target.checked)} /> 반복</label>
      {!tl?.loop && w.loop && <span className="muted" data-testid="world-arr-loop" title="음악 탭 편곡의 되풀이 구간 — 재생기가 그 구간을 돌아요(여기서 '반복'을 켜면 타임라인 구간이 먼저)">편곡 구간 {barBeatText(w.loop.startBeat, bpb)}–{barBeatText(w.loop.startBeat + w.loop.lengthBeats, bpb)}</span>}
      {tl?.loop && <>
        <label>마디 <input type="number" aria-label="반복 시작 마디" min={1} max={9999} value={Math.round(tl.loop.startBeat / tl.beatsPerBar) + 1} onChange={(e) => { const v = Math.round(Number(e.target.value)); if (v >= 1) setLoop(true, v) }} /></label>
        <label>길이 <input type="number" aria-label="반복 길이(마디)" min={1} max={999} value={Math.max(1, Math.round(tl.loop.lengthBeats / tl.beatsPerBar))} onChange={(e) => { const v = Math.round(Number(e.target.value)); if (v >= 1) setLoop(true, undefined, v) }} /></label>
      </>}
      <span className="wt-zoom"><button aria-label="타임라인 좁게" onClick={() => setPpb((x) => Math.max(6, x / 1.5))}>−</button><button aria-label="타임라인 넓게" onClick={() => setPpb((x) => Math.min(96, x * 1.5))}>＋</button></span>
      <button className="wt-close" aria-label="타임라인 닫기" onClick={onClose}>×</button>
    </header>
    <ul className="wt-follow" aria-label="같이 가는 프로그램">
      <li data-follow="sequencer" data-state="following"><b>시퀀서</b> 같은 시계{tstate === 'failed' ? ` · ${musicTransport.error}` : ''}</li>
      {(Object.keys(APP_NAME) as FollowApp[]).map((a) => <li key={a} data-follow={a} data-state={follow[a].state} title={follow[a].why}><b>{APP_NAME[a]}</b> {follow[a].state === 'following' ? '따라감' : '안 따라감'} · {follow[a].why}</li>)}
    </ul>
    <div className="wt-scroll" ref={scroll}>
      <div className="wt-row wt-ruler-row">
        <div className="wt-head">눈금자 <small>마디.박 · 초</small></div>
        <div className="wt-ruler" style={{ width }} role="slider" tabIndex={0} aria-label="타임라인 자리(박)" aria-valuemin={0} aria-valuemax={totalBeats} aria-valuenow={Math.round(w.positionBeats * 100) / 100} aria-valuetext={`${barBeatText(w.positionBeats, bpb)} · ${fmtSec(w.positionSeconds)}`}
          onKeyDown={(e) => { const d = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0; if (d) { e.preventDefault(); worldClock.seek(Math.max(0, w.positionBeats + d * (e.shiftKey ? bpb : 1))) } else if (e.key === 'Home') { e.preventDefault(); worldClock.seek(0) } else if (e.key === ' ') { e.preventDefault(); worldClock.toggle() } }}
          onPointerDown={(e) => { if (e.button !== 0) return; e.currentTarget.setPointerCapture(e.pointerId); seeking.current = true; worldClock.seek(beatAt(e)) }}
          onPointerMove={(e) => { if (seeking.current && !w.playing) worldClock.seek(beatAt(e)) }}
          onPointerUp={(e) => { if (seeking.current && w.playing) worldClock.seek(beatAt(e)); seeking.current = false }}>
          {tl?.loop && <span className="wt-loop-region" aria-hidden="true" style={{ left: tl.loop.startBeat * ppb, width: tl.loop.lengthBeats * ppb }} />}
          {bars.filter((i) => i % barEvery === 0).map((i) => <span key={i} className="wt-bar-mark" aria-hidden="true" style={{ left: i * bpb * ppb }}>{i + 1}<small>{fmtSec(beatsToSeconds(worldClock.tempo(), i * bpb)).replace(/\.\d+$/, '')}</small></span>)}
          <span className="wt-playhead" aria-hidden="true" style={{ left: w.positionBeats * ppb }} />
        </div>
      </div>
      {lanes.map((l) => <LaneRow key={l.id} lane={l} project={p} beat={w.positionBeats} ppb={ppb} width={width} curve={curve} setTimeline={setTimeline} />)}
      {!lanes.length && <p className="wt-empty muted">값 레인이 없어요 — 아래에서 노드 값을 골라 더하면, 그 값이 시간에 따라 움직여요(재생하거나 눈금자를 끌어 보세요).</p>}
    </div>
    <footer className="wt-add">
      <select aria-label="레인으로 움직일 노드 값" value={pick} onChange={(e) => setPick(e.target.value)} disabled={!free.length}>
        {!free.length && <option value="">{params.length ? '모든 값에 레인이 있어요' : '움직일 노드 값이 없어요'}</option>}
        {free.map((x) => <option key={x.key} value={x.key}>{x.label}</option>)}
      </select>
      <button onClick={addLane} disabled={!free.length}>레인 더하기</button>
      <label>곡선 <select aria-label="새 점의 곡선" value={curve} onChange={(e) => setCurve(e.target.value as LaneCurve)}><option value="linear">직선</option><option value="smooth">부드럽게</option><option value="hold">계단</option></select></label>
      <small className="muted">레인을 눌러 점 · 끌어 옮기기 · Alt+누르기 또는 Delete = 점 빼기 · 편집마다 실행 취소 한 칸</small>
      {note && <small role="status" className="wt-note">{note}</small>}
    </footer>
  </section>
}

function LaneRow({ lane: l, project, beat, ppb, width, curve, setTimeline }: { lane: WorldLane; project: Project; beat: number; ppb: number; width: number; curve: LaneCurve; setTimeline: (f: (t: CompTimeline) => CompTimeline, label: string) => boolean }) {
  const node = project.composition.nodes[l.node], param = node?.params.find((q) => q.id === l.param)
  const name = node && param ? `${node.label} · ${param.label}` : `${l.node} · ${l.param}(없는 노드 값 — 쉬는 레인)`
  const now = worldLaneParamAt(l, beat)
  const drag = useRef<{ from: number; beat: number; value: number } | null>(null)
  const [ghost, setGhost] = useState<{ beat: number; value: number } | null>(null)
  const at = (e: ReactPointerEvent<HTMLElement>, el: HTMLElement) => { const r = el.getBoundingClientRect(), b = Math.max(0, (e.clientX - r.left) / ppb); return { beat: e.shiftKey ? Math.round(b * 16) / 16 : Math.round(b * 4) / 4, value: Math.max(0, Math.min(1, 1 - (e.clientY - r.top) / r.height)) } }
  const total = width / ppb, N = Math.min(2000, Math.max(64, Math.round(width / 4)))
  const shown = ghost && drag.current ? { ...l, points: [...l.points.filter((q) => q.beat !== drag.current!.from && q.beat !== ghost.beat), { beat: ghost.beat, value: ghost.value, curve: l.points.find((q) => q.beat === drag.current!.from)?.curve ?? curve }].sort((a, b) => a.beat - b.beat) } : l
  const line = Array.from({ length: N + 1 }, (_, i) => { const b = (i / N) * total, v = worldLaneValueAt(shown, b) ?? 0; return `${b * ppb},${(1 - v) * LANE_H}` }).join(' ')
  const canvas = useRef<HTMLDivElement>(null)
  return <div className="wt-row wt-lane" data-lane={l.id} data-node={l.node} data-param={l.param} data-points={l.points.length} data-now={now === null ? '' : now.toFixed(4)}>
    <div className="wt-head">
      <span className="wt-lane-name" title={name}>{name}</span>
      <small data-testid="lane-now">{now === null ? '점 없음 — 노드 값 그대로' : `지금 ${Math.round(now * 1000) / 1000}`}</small>
      <button aria-label={`${name} 레인 빼기`} onClick={() => setTimeline((t) => removeWorldLane(t, l.id), `타임라인 레인 빼기 · ${name}`)}>×</button>
    </div>
    <div className="wt-canvas" ref={canvas} style={{ width, height: LANE_H }} role="group" tabIndex={0} aria-label={`${name} 값 레인`} aria-description="누르기 = 점 · 점 끌기 = 옮기기 · Alt+누르기 = 점 빼기 · 키보드: Insert 또는 N = 재생 막대 자리에 지금 값으로 점(점에 초점을 두면 방향키로 옮김 · Delete로 뺌)"
      onKeyDown={(e) => {
        // CW-906: 누르기의 키보드 대안 — 재생 막대 자리에 지금 값(레인 값, 없으면 노드 값)으로 점 하나
        if (e.target !== e.currentTarget || (e.key !== 'Insert' && e.key.toLowerCase() !== 'n')) return
        e.preventDefault()
        const v = worldLaneValueAt(l, beat) ?? (param && l.max > l.min ? (param.base - l.min) / (l.max - l.min) : 0.5)
        setTimeline((t) => setWorldLanePoint(t, l.id, Math.round(beat * 4) / 4, v, curve), `타임라인 점 · ${name}`)
      }}
      onPointerDown={(e) => {
        if (e.button !== 0 || e.target !== e.currentTarget && !(e.target instanceof SVGElement)) return
        const q = at(e, e.currentTarget)
        setTimeline((t) => setWorldLanePoint(t, l.id, q.beat, q.value, curve), `타임라인 점 · ${name}`)
      }}>
      <svg width={width} height={LANE_H} aria-hidden="true"><polyline points={line} fill="none" stroke="var(--accent, #ffd84a)" strokeWidth="1.5" /></svg>
      {shown.points.map((q) => <button key={q.beat} className="wt-point" data-beat={q.beat} data-value={q.value} aria-label={`${name} 점 · ${q.beat}박 · ${Math.round((l.min + (l.max - l.min) * q.value) * 1000) / 1000}`} style={{ left: q.beat * ppb, top: (1 - q.value) * LANE_H }}
        onPointerDown={(e) => {
          if (e.button !== 0) return
          e.stopPropagation()
          if (e.altKey) { setTimeline((t) => removeWorldLanePoint(t, l.id, q.beat), `타임라인 점 빼기 · ${name}`); return }
          e.currentTarget.setPointerCapture(e.pointerId); drag.current = { from: q.beat, beat: q.beat, value: q.value }
        }}
        onPointerMove={(e) => { if (!drag.current || !canvas.current) return; const x = at(e, canvas.current); drag.current = { ...drag.current, ...x }; setGhost(x) }}
        onPointerUp={() => { const d = drag.current; drag.current = null; setGhost(null); if (d && (d.beat !== d.from || Math.abs(d.value - q.value) > 0.004)) setTimeline((t) => moveWorldLanePoint(t, l.id, d.from, d.beat, d.value), `타임라인 점 옮기기 · ${name}`) }}
        onKeyDown={(e) => {
          const step = e.shiftKey ? 0.01 : 0.05
          if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); setTimeline((t) => removeWorldLanePoint(t, l.id, q.beat), `타임라인 점 빼기 · ${name}`) }
          else if (e.key === 'ArrowUp' || e.key === 'ArrowDown') { e.preventDefault(); setTimeline((t) => setWorldLanePoint(t, l.id, q.beat, q.value + (e.key === 'ArrowUp' ? step : -step), q.curve), `타임라인 점 · ${name}`) }
          else if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') { e.preventDefault(); setTimeline((t) => moveWorldLanePoint(t, l.id, q.beat, q.beat + (e.key === 'ArrowRight' ? 0.25 : -0.25), q.value), `타임라인 점 옮기기 · ${name}`) }
        }} />)}
      <span className="wt-playhead" aria-hidden="true" style={{ left: beat * ppb }} />
    </div>
  </div>
}
