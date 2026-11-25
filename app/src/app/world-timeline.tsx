/**
 * WORLD-TIME-01(사용자 2026-11-21 15:27 "타임라인이 없거든. 그 시간축 기반의 편집도 가능하게 타임라인도 만들어주고 … 모든 워크스테이션에서 다 호환이 되는
 * 그 월드 타임라인 … 시퀀서랑 연동"): 월드 타임라인 칸 — 어느 보기(결과·구조·나란히·음악)에서나 위 막대의 '타임라인'(Alt+5)으로 아래에 연다.
 *  - 눈금자(마디.박 + 초) · 재생 막대 · 재생/멈추기 · 옮기기(눈금자 누르기·끌기) · 반복 구간(작품의 되풀이 구간 하나 — model/world-loop.ts · 편곡과 같은 것 · 재생기가 샘플 단위로 넘김).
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
import { arrangementEnd } from '../model/music-arrange.ts'
import { loopToBeats, worldLoop, worldLoopOps } from '../model/world-loop.ts'
import { MUSIC_PPQ } from '../model/music.ts'
import type { CompTimeline, Project } from '../model/types.ts'
import { addWorldLane, lanesOf, pdLaneNames, pdLaneNode, setWorldLaneCurve, setWorldLanePoint, WORLD_LANE_MAX } from '../model/world-lanes.ts'
import { LaneRow } from './world-lane-row.tsx'
import { laneFocus } from './world-lane-touch.ts'
import { barBeatText, beatsToSeconds, worldClock } from '../loop/world-clock.ts'
import { transaction } from './editing.ts'
import { musicStoreNow, subscribeMusicStore } from './music-store.ts'
import { musicTransport } from './music-shared.ts'
import { worldRun, type FollowApp } from './world-clock-run.ts'
import './world-timeline.css'

const APP_NAME: Record<FollowApp, string> = { blender: 'Blender', td: 'TouchDesigner', max: 'Max', pd: 'Pure Data' }
const fmtSec = (s: number) => `${Math.floor(s / 60)}:${(s % 60).toFixed(2).padStart(5, '0')}`
const HEAD_W = 220, NONE: readonly number[] = []

export function WorldTimelineHost() {
  const store = useSyncExternalStore(subscribeMusicStore, musicStoreNow)
  const [open, setOpen] = useState(() => { try { return new URLSearchParams(window.location.search).get('timeline') === '1' } catch { return false } })
  useEffect(() => { if (store) return worldRun.attach(store) }, [store])
  useEffect(() => {
    const k = (e: KeyboardEvent) => { if (e.altKey && !e.ctrlKey && !e.metaKey && e.key === '5') { e.preventDefault(); setOpen((o) => !o) } }
    window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k)
  }, [])
  // WORLD-TIME-4: 노브·노드 카드의 "그 레인으로 가기" → 칸을 열고 그 레인을 보임
  const focus = useSyncExternalStore(laneFocus.subscribe, laneFocus.get)
  const [seenFocus, setSeenFocus] = useState(focus?.n ?? 0)
  if (focus && focus.n !== seenFocus) { setSeenFocus(focus.n); if (!open) setOpen(true) }
  const slot = useSlot()
  const lastToggle = useRef(-1e9)
  if (!store) return null
  // RT-PC-A11Y-01(PC P36): 접근성 자동화(Windows UI Automation — agent-desktop)로 눌러도 칸이 안 열림. 눌림 단추(aria-pressed)는 UIA에서 Invoke 없이 Toggle로만 보이고,
  //   누르기 한 번이 두 번 들어오면(Toggle + 기본 동작) 열렸다 바로 닫힘 → 보통 단추(Invoke) + 열림 상태는 글(설명)·data-open으로 · 짧은 사이 두 번째 누름은 같은 누름으로 봄
  const button = <button className="world-open" data-open={open} aria-description={open ? '열림 — 누르면 닫힘' : '닫힘 — 누르면 열림'} onClick={() => { const t = performance.now(); if (t - lastToggle.current < 350) return; lastToggle.current = t; setOpen(!open) }} title="월드 타임라인 열기·닫기 · Alt+5" aria-keyshortcuts="Alt+5">타임라인</button>
  return <>
    {slot && createPortal(button, slot)}
    {open && <WorldTimeline store={store} onClose={() => setOpen(false)} focus={focus} />}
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

function WorldTimeline({ store, onClose, focus }: { store: DocumentStore; onClose: () => void; focus: { node: string; param?: string; n: number } | null }) {
  const p = useDoc(store)
  const w = useSyncExternalStore(worldClock.subscribe, worldClock.get)
  const follow = useSyncExternalStore(worldRun.subscribe, worldRun.getView)
  const tstate = useSyncExternalStore((f) => musicTransport.subscribe(f), () => musicTransport.state)
  const [ppb, setPpb] = useState(24) // 박 하나의 너비(px) — 보기 상태
  const [note, setNote] = useState('')
  const [pick, setPick] = useState('')
  const [curve, setCurve] = useState<LaneCurve>('linear')
  const [grid, setGrid] = useState(0.25) // 눈금 맞춤(박) — 보기 상태
  const [sel, setSel] = useState<{ lane: string; beats: number[] }>({ lane: '', beats: [] }) // 고른 점(한 레인) — 보기 상태
  const scroll = useRef<HTMLDivElement>(null)
  const box = useRef<HTMLElement>(null)
  // RT-PC-A11Y-01: 열린 칸이 결과 화면 아래(시점·물체·도구 줄)를 덮지 않게 그 높이만큼 작업 화면을 줄임(world-timeline.css)
  useEffect(() => {
    const el = box.current, root = document.documentElement; if (!el) return
    const put = () => root.style.setProperty('--world-timeline-h', `${Math.ceil(el.getBoundingClientRect().height)}px`)
    put(); const o = typeof ResizeObserver === 'function' ? new ResizeObserver(put) : null; o?.observe(el)
    return () => { o?.disconnect(); root.style.removeProperty('--world-timeline-h') }
  }, [])
  const tl = p.timeline, lanes = lanesOf(tl), bpb = w.beatsPerBar
  const lastPoint = Math.max(0, ...lanes.flatMap((l) => l.points.map((q) => q.beat)))
  const loopEnd = w.loop ? w.loop.startBeat + w.loop.lengthBeats : 0
  // 끝이 없는 타임라인: 지금 자리·마지막 점·반복 끝보다 늘 8마디 더(재생이 가면 따라 길어짐)
  //   + 편곡 끝까지(RT-PC-A11Y-01: 재생 자리 범위 입력이 작품 끝(조수정 64마디)까지 닿게)
  const arrEnd = p.music ? (arrangementEnd(p.music) ?? 0) / MUSIC_PPQ : 0
  const totalBeats = Math.max(16 * bpb, (Math.ceil(Math.max(w.positionBeats, lastPoint, loopEnd, arrEnd) / bpb) + 8) * bpb)
  const width = totalBeats * ppb

  const setTimeline = (f: (t: CompTimeline) => CompTimeline, label: string): boolean => {
    if (store.getSnapshot().gesture) return false
    const doc = store.getSnapshot().document
    const r = store.dispatch(transaction([{ type: 'timeline.set', args: { timeline: f(doc.timeline ?? defaultTimeline(doc)) } }], label))
    if (!r.ok) { setNote(r.error.message); return false }
    setNote(''); return true
  }
  // 재생 막대가 보이는 곳 밖으로 나가면 따라감 — 재생 중 + 멈춘 채 자리를 옮겼을 때도(ART-TIDEWELL-01: 키보드로 박 220까지 옮겨도 화면은 1~13마디에 머물러 막대가 안 보였음).
  //   자리가 바뀔 때만 도므로 사람이 멈춘 채 손으로 스크롤한 것은 덮지 않음
  useEffect(() => {
    const el = scroll.current; if (!el) return
    const x = w.positionBeats * ppb
    if (x < el.scrollLeft || x > el.scrollLeft + el.clientWidth - HEAD_W - 40) el.scrollLeft = Math.max(0, x - 80)
  }, [w.positionBeats, w.playing, ppb])

  const beatAt = (e: ReactPointerEvent<HTMLElement>, snap = 0.25) => { const r = e.currentTarget.getBoundingClientRect(), b = Math.max(0, (e.clientX - r.left) / ppb); return e.shiftKey ? b : Math.round(b / snap) * snap }
  const seeking = useRef(false)
  const params = Object.values(p.composition.nodes).flatMap((n) => n.params.map((q) => ({ key: `${n.id}\u0000${q.id}`, node: n.id, param: q.id, min: q.min, max: q.max, label: `${n.label} · ${q.label}` }))).filter((x) => x.max > x.min)
  // ART-TIDEWELL-01 고리 5: 앱 안 Pd 트랙의 [r 이름]도 같은 레인으로(범위 0..1 — 점을 찍기 전에는 Pd 값을 건드리지 않음)
  const pdParams = (p.music?.tracks ?? []).flatMap((t) => (t.pd ? pdLaneNames(t.pd.patch).map((name) => ({ key: `${pdLaneNode(t.id)}\u0000${name}`, node: pdLaneNode(t.id), param: name, min: 0, max: 1, label: `${/^pd\b/i.test(t.name) ? '' : 'Pd '}${t.name} · [r ${name}]`, pd: true as const })) : []))
  const free = [...params, ...pdParams].filter((x) => !lanes.some((l) => l.node === x.node && l.param === x.param))
  const addLane = () => {
    const x = free.find((q) => q.key === pick) ?? free[0]; if (!x) return
    if (lanes.length >= WORLD_LANE_MAX) { setNote(`레인은 ${WORLD_LANE_MAX}개까지`); return }
    const id = `wl-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`
    // Pd 받는 이름: 지금 값을 앱이 모름 → 점 없이(점을 찍기 전에는 Pd 값을 건드리지 않음)
    if ('pd' in x) { setTimeline((t) => addWorldLane(t, { id, node: x.node, param: x.param, min: x.min, max: x.max, points: [] }), `타임라인 레인 더하기 · ${x.label}`); setPick(''); return }
    const cur = p.composition.nodes[x.node]!.params.find((q) => q.id === x.param)!.base, v = Math.round(((cur - x.min) / (x.max - x.min)) * 1000) / 1000
    // 처음 점 하나 = 지금 값(레인을 더해도 결과가 갑자기 바뀌지 않게)
    setTimeline((t) => setWorldLanePoint(addWorldLane(t, { id, node: x.node, param: x.param, min: x.min, max: x.max, points: [] }), id, 0, v, 'linear'), `타임라인 레인 더하기 · ${x.label}`)
    setPick('')
  }
  // STIME-01: 되풀이 구간은 작품에 하나(model/world-loop.ts) — 편곡의 구간이든 여기서 켠 것이든 같은 것을 보이고 고침(재생기가 샘플 단위로 넘김)
  const wl = loopToBeats(worldLoop(p)), loopOn = !!wl
  const selN = lanes.some((l) => l.id === sel.lane) ? sel.beats.length : 0
  const setLoop = (on: boolean, startBar?: number, bars?: number): boolean => {
    if (store.getSnapshot().gesture) return false
    const doc = store.getSnapshot().document, cur = loopToBeats(worldLoop(doc)), b = doc.timeline?.beatsPerBar ?? bpb
    const startBeat = Math.max(0, ((startBar ?? (cur ? cur.startBeat / b + 1 : Math.floor(w.positionBeats / b) + 1)) - 1) * b)
    const lengthBeats = Math.max(1, bars ?? (cur ? Math.max(1, Math.round(cur.lengthBeats / b)) : 4)) * b
    const ops = worldLoopOps(doc, on ? { from: Math.round(startBeat * MUSIC_PPQ), to: Math.round((startBeat + lengthBeats) * MUSIC_PPQ) } : null, 'timeline')
    if (!ops.length) return true
    const r = store.dispatch(transaction(ops, on ? '타임라인 반복 구간' : '타임라인 반복 끄기'))
    if (!r.ok) { setNote(r.error.message); return false }
    setNote(''); return true
  }

  const bars = Array.from({ length: Math.ceil(totalBeats / bpb) }, (_, i) => i)
  const barEvery = ppb * bpb < 36 ? Math.ceil(36 / (ppb * bpb)) : 1
  return <section ref={box} className="world-timeline" role="region" aria-label="월드 타임라인" data-playing={w.playing} data-beat={w.positionBeats.toFixed(3)} data-seconds={w.positionSeconds.toFixed(3)} data-lanes={lanes.length} data-loop={w.loop ? `${w.loop.startBeat}:${w.loop.lengthBeats}` : ''}>
    <header className="wt-bar">
      <strong>월드 타임라인</strong>
      <button className="primary" onClick={() => { if (!w.playing) setNote(''); worldClock.toggle() }} aria-label={w.playing ? '타임라인 멈추기' : '타임라인 재생'} title="시퀀서·값 레인·다른 프로그램이 같이 가요(소리 시계가 주인)">{w.playing ? '■ 멈추기' : '▶ 재생'}</button>
      <button onClick={() => worldClock.seek(0)} title="처음(1.1)으로">⏮ 처음</button>
      <input type="range" className="wt-seek" aria-label="재생 자리(박)" min={0} max={totalBeats} step={1} value={Math.min(totalBeats, w.positionBeats)} aria-valuetext={`${barBeatText(w.positionBeats, bpb)} · ${fmtSec(w.positionSeconds)}`}
        title="재생 자리 — 끌기·화살표(1박)·값 넣기로 옮김(눈금자와 같은 시계)" onChange={(e) => worldClock.seek(Math.max(0, Number(e.target.value)))} />
      <output className="wt-pos" aria-live="off" data-testid="world-pos">{barBeatText(w.positionBeats, bpb)} · {fmtSec(w.positionSeconds)} · {Math.round(w.bpm * 100) / 100} BPM</output>
      <label className="wt-loop"><input type="checkbox" checked={loopOn} onChange={(e) => setLoop(e.target.checked)} /> 반복</label>
      {wl && <>
        <label>마디 <input type="number" aria-label="반복 시작 마디" min={1} max={9999} value={Math.round(wl.startBeat / bpb) + 1} onChange={(e) => { const v = Math.round(Number(e.target.value)); if (v >= 1) setLoop(true, v) }} /></label>
        <label>길이 <input type="number" aria-label="반복 길이(마디)" min={1} max={999} value={Math.max(1, Math.round(wl.lengthBeats / bpb))} onChange={(e) => { const v = Math.round(Number(e.target.value)); if (v >= 1) setLoop(true, undefined, v) }} /></label>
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
          {wl && <span className="wt-loop-region" aria-hidden="true" style={{ left: wl.startBeat * ppb, width: wl.lengthBeats * ppb }} />}
          {bars.filter((i) => i % barEvery === 0).map((i) => <span key={i} className="wt-bar-mark" aria-hidden="true" style={{ left: i * bpb * ppb }}>{i + 1}<small>{fmtSec(beatsToSeconds(worldClock.tempo(), i * bpb)).replace(/\.\d+$/, '')}</small></span>)}
          <span className="wt-playhead" aria-hidden="true" style={{ left: w.positionBeats * ppb }} />
        </div>
      </div>
      {lanes.map((l) => <LaneRow key={l.id} lane={l} project={p} beat={w.positionBeats} ppb={ppb} width={width} curve={curve} grid={grid} setTimeline={setTimeline} sel={sel.lane === l.id ? sel.beats : NONE} onSel={(beats) => setSel({ lane: l.id, beats })} focused={!!focus && l.node === focus.node && (!focus.param || l.param === focus.param)} onNote={setNote} />)}
      {!lanes.length && <p className="wt-empty muted">값 레인이 없어요 — 아래에서 노드 값을 골라 더하면, 그 값이 시간에 따라 움직여요(재생하거나 눈금자를 끌어 보세요).</p>}
    </div>
    <footer className="wt-add">
      <select aria-label="레인으로 움직일 노드 값" value={pick} onChange={(e) => setPick(e.target.value)} disabled={!free.length}>
        {!free.length && <option value="">{params.length ? '모든 값에 레인이 있어요' : '움직일 노드 값이 없어요'}</option>}
        {free.map((x) => <option key={x.key} value={x.key}>{x.label}</option>)}
      </select>
      <button onClick={addLane} disabled={!free.length}>레인 더하기</button>
      <label>곡선 <select aria-label="새 점의 곡선" title="점에서 다음 점까지의 모양 — 점을 골라 두면 고른 점의 곡선이 바뀌어요" value={curve} onChange={(e) => { const c = e.target.value as LaneCurve; setCurve(c); if (selN) setTimeline((t) => setWorldLaneCurve(t, sel.lane, sel.beats, c), `타임라인 점 곡선 · ${c === 'hold' ? '계단' : c === 'smooth' ? '부드럽게' : '직선'}`) }}><option value="linear">직선</option><option value="smooth">부드럽게</option><option value="hold">계단</option></select></label>
      <label>눈금 <select aria-label="눈금 맞춤" value={grid} onChange={(e) => setGrid(Number(e.target.value))}><option value={bpb}>마디</option><option value={1}>박</option><option value={0.5}>1/2박</option><option value={0.25}>1/4박</option><option value={0.0625}>1/16박</option></select></label>
      {selN > 0 && <small data-testid="lane-selected">점 {selN}개 고름</small>}
      <small className="muted">누르기 = 점 · 끌기 = 옮기기(고른 점 같이) · Shift+끌기 = 상자 고르기 · Ctrl+C/V 복사·붙이기 · Delete = 빼기 · 편집마다 실행 취소 한 칸</small>
      {note && <small role="status" className="wt-note">{note}</small>}
    </footer>
  </section>
}
