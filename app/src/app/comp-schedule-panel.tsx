/**
 * CW-302 공통 시간표 칸(외부 연결 칸 안): 상태(대기·정지·미지원·정확도 모름 — 가짜 값 없이 그대로) + 박자를 이끄는 쪽(leader).
 * S2(11-16 21:59 승인): 작품 시간축 — 템포 지도·마디당 박·반복·leader·템포 주인을 **작품에 저장**(명령 timeline.set · Undo 한 칸).
 *  시간축이 있으면 이것이 작품 템포 하나(장면 막대 박자·음악 BPM이 0박 템포를 따라감). 없으면 옛 작품처럼(leader는 이번 실행에서만).
 * S3: Blender·Ableton Live·Max 실행기도 같은 줄에(기존 다리 공개 함수만).
 */
import { loopToBeats, worldLoop, worldLoopOps } from '../model/world-loop.ts'
import { useEffect, useState, useSyncExternalStore } from 'react'
import type { DocumentStore } from '../model/history.ts'
import type { CompTimeline, LeaderKind } from '../model/types.ts'
import { defaultTimeline } from '../model/timeline.ts'
import { DOMAIN_LABEL, LEADER_LABEL, leaderFor } from '../loop/comp-sched.ts'
import { createCompScheduleApp, type CompScheduleApp, type Ext } from './comp-schedule.ts'
import { resultClock } from './result-clock.ts'
import { schedEngine } from './sched-audio.ts'
import { bridgeValues } from './bridges.ts'
import { transaction } from './editing.ts'
import { NumberField } from './number-field.tsx'
import { LatCompRows } from './lat-comp-panel.tsx'

const apps = new WeakMap<DocumentStore, CompScheduleApp>()
let tdOn = false, blenderOn = false
const noop = () => {}

/** 기존 다리(window.creativeConnections)의 공개 함수만으로 외부 네 앱을 잇는다 — 없는 앱은 기다림 */
function bridgeExt(): Ext | null {
  const b = typeof window === 'undefined' ? undefined : window.creativeConnections
  if (!b) return null
  const bridgeOn = (p: 'live' | 'max') => bridgeValues.get(p === 'live' ? 'ableton' : 'max').state === 'connected'
  return {
    ...(b.tdSet ? { tdSet: (i: { path: string; par: string; value: number }) => b.tdSet!(i), tdConnected: () => tdOn, onTdConnection: (f: (on: boolean) => void) => b.onTdPictureState?.((s) => { tdOn = s === 'connected'; f(tdOn) }) ?? noop } : {}),
    ...(b.blenderSet ? { blenderSet: (i: { path: string; par: string; value: number }) => b.blenderSet!(i) } : {}),
    ...(b.abletonSet ? { abletonSet: (i: { path: string; par: string; value: number }) => b.abletonSet!(i) } : {}),
    ...(b.maxSet ? { maxSet: (i: { path: string; par: string; value: number }) => b.maxSet!(i) } : {}),
    connected: (p) => (p === 'blender' ? blenderOn : bridgeOn(p)),
    onConnection: (p, f) => {
      if (p === 'blender') return b.onBlenderPictureState?.((s) => { if (s === 'connected' || s === 'waiting' || s.startsWith('refused')) { blenderOn = s === 'connected'; f(blenderOn) } }) ?? noop
      let prev = bridgeOn(p)
      return bridgeValues.subscribe(() => { const on = bridgeOn(p); if (on !== prev) { prev = on; f(on) } })
    },
    liveBeat: () => {
      const v = bridgeValues.get('ableton'), [tempo, beat, playing] = v.values
      if (v.state !== 'connected' || typeof tempo !== 'number' || typeof beat !== 'number') return null
      return { beat, bpm: tempo, playing: playing === 1, atMs: performance.now() - Math.max(0, Date.now() - v.at) } // 받은 때(Date) → 앱 단조 시계
    },
  }
}

/** 앱의 공통 예약 하나(작품 기록마다) — 처음 부를 때 실제 길(결과 시계·소리 처리기·외부 다리)에 잇는다 */
export function compScheduleOf(store: DocumentStore): CompScheduleApp {
  let a = apps.get(store)
  if (!a) { a = createCompScheduleApp(store, { clock: resultClock, engine: schedEngine, ext: bridgeExt }); apps.set(store, a) }
  return a
}

const STATE_TEXT = { ready: '준비', waiting: '기다리는 중', stopped: '멈춤', unsupported: '지원 안 됨' } as const
const NF = { width: '5.5em', display: 'inline-block' } as const // 좁은 외부 연결 칸에서 한 줄에
const LEADER_OPTIONS: LeaderKind[] = ['app-result', 'td', 'blender', 'live', 'max']

export function CompSchedulePanel({ store }: { store: DocumentStore }) {
  const app = compScheduleOf(store)
  const [, bump] = useState(0)
  const [err, setErr] = useState('')
  const tl = useSyncExternalStore(store.subscribe, () => store.getSnapshot().document.timeline)
  useEffect(() => { const off = app.sched.on(() => bump((n) => n + 1)); const id = setInterval(() => bump((n) => n + 1), 1000); return () => { off(); clearInterval(id) } }, [app])
  const s = app.sched, lines = s.statusLines(), now = s.now()
  const saveTl = (next: CompTimeline | null, label: string) => {
    const r = store.dispatch(transaction([{ type: 'timeline.set', args: { timeline: next } }], label))
    setErr(r.ok ? '' : r.error.message)
  }
  // STIME-01: 반복 = 작품의 되풀이 구간 하나(편곡·월드 타임라인과 같은 것 — model/world-loop.ts)
  const wl = loopToBeats(worldLoop(store.getSnapshot().document))
  const setLoop = (l: CompTimeline['loop'], label: string) => {
    const ops = worldLoopOps(store.getSnapshot().document, l && { from: Math.round(l.startBeat * 3840), to: Math.round((l.startBeat + l.lengthBeats) * 3840) }, 'timeline')
    if (!ops.length) return
    const r = store.dispatch(transaction(ops, label)); setErr(r.ok ? '' : r.error.message)
  }
  const edit = (f: (t: CompTimeline) => void, label: string) => { if (!tl) return; const next = JSON.parse(JSON.stringify(tl)) as CompTimeline; f(next); saveTl(next, label) }
  const setLeader = (k: LeaderKind) => {
    if (tl) edit((t) => { t.leader = k }, `박자를 이끄는 쪽: ${LEADER_LABEL[k]}`) // 작품에 저장(Undo 한 칸)
    else { s.setLeader(leaderFor(k)); bump((n) => n + 1) } // 시간축이 없는 옛 작품: 이번 실행에서만
  }
  const tempoNow = s.tempo()
  return <section className="comp-schedule" aria-label="공통 시간표">
    <p><b>공통 시간표</b> · 작품 시간 {now.seconds.toFixed(2)}초 · {(now.beat ?? 0).toFixed(2)}박(세대 {now.epoch}){s.paused ? ' · 멈춤' : ''}
      {' '}<label>박자를 이끄는 쪽 <select aria-label="박자를 이끄는 쪽" value={s.leader.kind} onChange={(e) => setLeader(e.target.value as LeaderKind)}>
        {LEADER_OPTIONS.map((k) => <option key={k} value={k}>{k === 'app-result' ? '결과 화면(기본)' : `${LEADER_LABEL[k]}(끊기면 멈춤)`}</option>)}
      </select></label></p>
    {!tl ? <p>작품 시간축 없음 — 장면 박자·음악 BPM이 각자(옛 작품 그대로) · <button onClick={() => saveTl(defaultTimeline(store.getSnapshot().document), '작품 시간축 저장')}>작품에 시간축 저장(템포 하나로)</button></p>
      : <div className="comp-timeline" role="group" aria-label="작품 시간축">
        <ul aria-label="템포 지도">{tl.tempo.map((p, i) => <li key={i}>
          {i === 0 ? '0박부터' : <NumberField style={NF} label={`템포 점 ${i + 1} 박`} min={0.25} max={1e6} step={0.25} value={p.atBeat} onCommit={(v) => edit((t) => { t.tempo[i]!.atBeat = v; t.tempo.sort((a, b) => a.atBeat - b.atBeat) }, `템포 점 ${i + 1}: ${v}박`)} />}
          {' '}<NumberField style={NF} label={`템포 점 ${i + 1} BPM`} min={20} max={400} step={0.1} value={p.bpm} onCommit={(v) => edit((t) => { t.tempo[i]!.bpm = v }, `작품 템포: ${i === 0 ? '' : `${p.atBeat}박부터 `}${v} BPM`)} />BPM
          {i > 0 && <button aria-label={`템포 점 ${i + 1} 빼기`} onClick={() => edit((t) => { t.tempo.splice(i, 1) }, '템포 점 빼기')}>빼기</button>}
        </li>)}</ul>
        <button onClick={() => edit((t) => { const last = t.tempo[t.tempo.length - 1]!; t.tempo.push({ atBeat: last.atBeat + 4 * t.beatsPerBar, bpm: last.bpm }) }, '템포 바뀌는 점 더하기')}>템포 바뀌는 점 더하기</button>
        {' '}<NumberField style={NF} label="시간축 마디당 박" min={1} max={32} integer value={tl.beatsPerBar} onCommit={(v) => edit((t) => { t.beatsPerBar = v }, `마디당 ${v}박`)} />박/마디
        {' '}<label><input type="checkbox" aria-label="반복" checked={!!wl} onChange={(e) => setLoop(e.target.checked ? { startBeat: 0, lengthBeats: 4 * tl.beatsPerBar } : null, e.target.checked ? '반복 켜기' : '반복 끄기')} />반복</label>
        {wl && <> <NumberField style={NF} label="반복 시작 박" min={0} max={1e6} step={0.25} value={wl.startBeat} onCommit={(v) => setLoop({ ...wl, startBeat: v }, `반복 시작 ${v}박`)} /> <NumberField style={NF} label="반복 길이 박" min={0.25} max={1e5} step={0.25} value={wl.lengthBeats} onCommit={(v) => setLoop({ ...wl, lengthBeats: v }, `반복 길이 ${v}박`)} />박</>}
        {' '}<label>템포 주인 <select aria-label="템포 주인" value={tl.tempoOwner} onChange={(e) => edit((t) => { t.tempoOwner = e.target.value as 'app' | 'live' }, `템포 주인: ${e.target.value === 'live' ? 'Ableton Live' : '이 작품'}`)}>
          <option value="app">이 작품(Live 템포에 쓰지 않음)</option><option value="live">Ableton Live(작품이 Live 템포를 따라감)</option>
        </select></label>
        {' '}<button onClick={() => saveTl(null, '작품 시간축 빼기')}>시간축 빼기</button>
        <p className="muted">지금 템포 {tempoNow.map((p) => `${p.atBeat}박~ ${p.bpm}`).join(' · ')} BPM{s.liveTempo !== null ? ` (Live가 알린 템포 — 작품 파일은 ${tl.tempo[0]!.bpm})` : ''} · 장면 박자·음악 BPM이 이 템포를 따라가요(한 거래 · Undo 한 칸)</p>
      </div>}
    {err && <p role="alert">{err}</p>}
    <ul aria-label="실행기 상태">{s.executors().map((e) => <li key={e.id}>{DOMAIN_LABEL[e.domain]} · {e.id} · {STATE_TEXT[e.state()]} · 시각 {e.capability.reportsActualTime === 'exact' ? '실제' : e.capability.reportsActualTime === 'observed' ? '추정(확인 왕복)' : '모름'}</li>)}</ul>
    <LatCompRows />
    {lines.length > 0 && <ul aria-label="공통 시간표 알림">{lines.map((l) => <li key={l}>{l}</li>)}</ul>}
    <p className="muted">허용 오차: 앱 소리끼리 1샘플 · 앱 그림 33ms · 외부 앱 ±20ms — 확인 못 하면 "정확도 모름"으로 계속. 박으로 예약한 것은 템포가 바뀌면 그 박으로 다시 맞춤(이미 보낸 외부 명령은 취소 못 함). 이미 나온 소리·외부 앱에 생긴 일은 Undo로 되돌아가지 않아요. Max 시각은 〔미확인 — 실측 전〕.</p>
  </section>
}
