/**
 * CV 레인과 시퀀서 출력(SEQ-TYPES-01 · SEQ-OUT-01) — 음악 편집 화면 아래 칸.
 * 레인: 캔버스 누르기 = 점(1/16에 붙음 · 같은 자리면 바꿈) · Alt+누르기 = 점 지우기 · 끌기 = 그 점 값 옮기기. 대상(Target)이 있으면 앱 안 모듈 값을 움직임.
 * 출력: 트랙의 Note·Gate·Pitch·Vel 또는 레인 값을 Blender(앱 안)·TouchDesigner·Max·Pd로. 주소 /cw/seq/<name>(Blender = 3D 잇기에서 'Seq out · <name>' 고르기).
 */
import { BandsPanel } from './music-bands-panel.tsx'
import { useRef, useState, useSyncExternalStore, type PointerEvent as ReactPointerEvent } from 'react'
import { ticksPerBar, type MusicSection, type MusicTrack } from '../model/music.ts'
import { moduleDef } from '../model/music-modules.ts'
import { OUT_APPS, laneValueAt, outAddress, type CvLane, type LaneCurve, type OutApp, type OutWhat } from '../model/music-seqtypes.ts'
import { addLane, addOut, removeLane, removeLanePoint, removeOut, setLanePoint, setLaneSpan, updateLane, updateOut } from '../model/music-edit-seq.ts'
import { arrangementEnd } from '../model/music-arrange.ts'
import { newMusicId, type MusicApi } from './music-shared.ts'
import { seqOutRun } from './seq-out-run.ts'
import { arrLanePx, lanePolySamples, useArrLaneScroll } from './arr-lane-scroll.ts'
import { arrangeView } from './arrange-view-state.ts'

const APP_LABEL: Record<OutApp, string> = { blender: 'Blender', touchdesigner: 'TouchDesigner', max: 'Max', pd: 'Pd' }
const WHATS: [OutWhat, string][] = [['note', 'Note'], ['gate', 'Gate'], ['pitch', 'Pitch'], ['vel', 'Velocity'], ['lane', 'CV lane']]
const LANE_SNAP = 960

function paramsOf(t: MusicTrack) {
  return t.chain.flatMap((m) => (moduleDef(m.type)?.params ?? []).filter((p) => !p.choices).map((p) => ({ module: m.id, param: p.id, min: p.min, max: p.max, label: `${moduleDef(m.type)?.label ?? m.type} · ${p.label}` })))
}

function LaneRow({ api, track: t, lane: l }: { api: MusicApi; track: MusicTrack; lane: CvLane }) {
  const TICKS_PER_BAR = ticksPerBar(api.beatsPerBar) // FX-10: 레인 마디 = 작품 박자
  const ref = useRef<HTMLDivElement>(null)
  const [curve, setCurve] = useState<LaneCurve>('linear')
  const [dragTick, setDragTick] = useState<number | null>(null)
  const [cur, setCur] = useState(0) // CW-906: 키보드 커서(틱) — ←→로 옮기고 Insert/Enter = 점, ↑↓ = 그 점 값, Delete = 그 점 빼기
  const params = paramsOf(t)
  const arrSpan = l.span === 'arr'
  const zoom = useArrLaneScroll(arrSpan), wide = arrLanePx(l.length, zoom.pxPerBeat) // ARRANGE-3: 편곡 길이 레인은 편곡 보기와 같은 확대·같은 스크롤
  const w = arrSpan ? wide.px : Math.min(34816, Math.round(l.length * (34 / 960)))
  const N = arrSpan ? lanePolySamples(w) : 128
  const at = (e: ReactPointerEvent) => { const r = ref.current!.getBoundingClientRect(); return { tick: Math.max(0, Math.min(l.length - 1, Math.round(((e.clientX - r.left) / r.width) * l.length / LANE_SNAP) * LANE_SNAP)), value: Math.max(0, Math.min(1, 1 - (e.clientY - r.top) / r.height)) } }
  const apply = (f: Parameters<MusicApi['apply']>[0], label: string) => api.apply(f, `${label} · ${l.name}`)
  const pts = Array.from({ length: N + 1 }, (_, i) => { const tk = (i / N) * l.length; return `${(i / N) * 100},${(1 - laneValueAt(l, Math.min(l.length - 1, tk))) * 100}` }).join(' ')
  const pIdx = l.param ? params.findIndex((p) => p.module === l.param!.module && p.param === l.param!.param) : -1
  return <div className="lane-row" data-lane={l.id} data-span={l.span}>
    <div className="lane-head">
      <input type="text" aria-label={`${l.name} 레인 이름`} value={l.name} maxLength={40} onChange={(e) => apply((m) => updateLane(m, t.id, l.id, { name: e.target.value }), 'Lane name')} />
      <select aria-label={`${l.name} Target`} title="앱 안 모듈 값(없으면 출력 전용)" value={pIdx} onChange={(e) => { const p = params[Number(e.target.value)]; apply((m) => updateLane(m, t.id, l.id, { param: p ? { module: p.module, param: p.param, min: p.min, max: p.max } : null }), 'Lane target') }}>
        <option value={-1}>Out only</option>{params.map((p, i) => <option key={`${p.module}.${p.param}`} value={i}>{p.label}</option>)}
      </select>
      <label>Bars <input type="number" aria-label={`${l.name} 레인 마디`} min={1} max={arrSpan ? 260000 : 64} value={Math.round(l.length / TICKS_PER_BAR) || 1} onChange={(e) => { const v = Math.round(Number(e.target.value)); if (v >= 1 && v <= (arrSpan ? 260000 : 64)) apply((m) => updateLane(m, t.id, l.id, { length: v * TICKS_PER_BAR }), `Lane bars ${v}`) }} /></label>
      <label title="켜면 이 곡선이 편곡 시간줄 전체에 한 번 놓여요(되풀이 없음 · 마지막 점 뒤는 그 값 유지). 끄면 레인 길이로 되풀이"><input type="checkbox" aria-label={`${l.name} 편곡 길이`} checked={arrSpan} onChange={(e) => { const on = e.target.checked; api.apply((m) => { const r = setLaneSpan(m, t.id, l.id, on, Math.max(arrangementEnd(m) ?? 0, l.length)); if (r.dropped) api.notify(`64마디 뒤의 점 ${r.dropped}개가 빠졌어요(실행 취소로 되돌림)`); return r.music }, `Lane ${on ? '편곡 길이' : '되풀이'} · ${l.name}`) }} /> 편곡 길이</label>
      {arrSpan && <span className="lane-zoom" title="가로 확대는 편곡 보기의 −/+ · Ctrl+휠과 같이 움직여요(같은 박 = 같은 폭)">{wide.scaled ? '줄여 보임' : '편곡 확대'} <button aria-label={`${l.name} 레인 축소`} onClick={() => arrangeView.zoom(zoom.pxPerBeat / 1.5)}>−</button><button aria-label={`${l.name} 레인 확대`} onClick={() => arrangeView.zoom(zoom.pxPerBeat * 1.5)}>+</button></span>}
      <select aria-label={`${l.name} Curve`} value={curve} onChange={(e) => setCurve(e.target.value as LaneCurve)}><option value="linear">Linear</option><option value="smooth">Smooth</option><option value="hold">Hold</option></select>
      <button aria-label={`${l.name} 레인 삭제`} onClick={() => apply((m) => removeLane(m, t.id, l.id), 'Lane delete')}>×</button>
    </div>
    <div className="lane-scroll" ref={zoom.box} data-arr-zoom={arrSpan ? zoom.pxPerBeat : undefined} onScroll={arrSpan ? zoom.onScroll : undefined}
      onWheel={(e) => { if (arrSpan && (e.ctrlKey || e.metaKey)) { e.preventDefault(); arrangeView.zoom(zoom.pxPerBeat * (e.deltaY < 0 ? 1.2 : 1 / 1.2)) } }}>
    <div className="lane-canvas" ref={ref} role="group" aria-label={`${l.name} 곡선`} aria-description="←→ = 커서 · Insert/Enter = 점 · ↑↓ = 값(Shift = 잘게) · Delete = 점 빼기" style={{ width: Math.max(160, w) }} tabIndex={0}
      onKeyDown={(e) => {
        const step = LANE_SNAP, has = l.points.some((p) => p.tick === cur)
        if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') { e.preventDefault(); setCur((c) => Math.max(0, Math.min(Math.floor((l.length - 1) / step) * step, c + (e.key === 'ArrowRight' ? step : -step)))) }
        else if (e.key === 'Insert' || e.key === 'Enter') { e.preventDefault(); apply((m) => setLanePoint(m, t.id, l.id, cur, laneValueAt(l, cur), curve), 'Point') }
        else if ((e.key === 'ArrowUp' || e.key === 'ArrowDown') && has) { e.preventDefault(); const d = (e.key === 'ArrowUp' ? 1 : -1) * (e.shiftKey ? 0.01 : 0.05), v = Math.max(0, Math.min(1, laneValueAt(l, cur) + d)); apply((m) => setLanePoint(m, t.id, l.id, cur, Math.round(v * 1000) / 1000, curve), 'Point') }
        else if ((e.key === 'Delete' || e.key === 'Backspace') && has) { e.preventDefault(); apply((m) => removeLanePoint(m, t.id, l.id, cur), 'Point delete') }
      }}
      onPointerDown={(e) => {
        if (e.button !== 0) return
        const p = at(e)
        if (e.altKey) { apply((m) => removeLanePoint(m, t.id, l.id, p.tick), 'Point delete'); return }
        e.currentTarget.setPointerCapture(e.pointerId); setDragTick(p.tick)
        apply((m) => setLanePoint(m, t.id, l.id, p.tick, p.value, curve), 'Point')
      }}
      onPointerUp={(e) => { if (dragTick === null) return; const p = at(e); setDragTick(null); if (Math.abs(p.value - laneValueAt(l, dragTick)) > 0.01) apply((m) => setLanePoint(m, t.id, l.id, dragTick, p.value, curve), 'Point') }}>
      <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true"><polyline points={pts} fill="none" stroke="#ffd84a" strokeWidth="1.5" vectorEffect="non-scaling-stroke" /></svg>
      <span className="lane-cursor" aria-hidden="true" data-tick={cur} style={{ position: 'absolute', top: 0, bottom: 0, width: 1, background: 'currentColor', opacity: 0.5, left: `${(cur / l.length) * 100}%` }} />
      {l.points.map((p) => <span key={p.tick} className="lane-point" data-tick={p.tick} aria-label={`point ${p.tick} ${p.value.toFixed(2)} ${p.curve}`} style={{ left: `${(p.tick / l.length) * 100}%`, top: `${(1 - p.value) * 100}%` }} />)}
    </div>
    </div>
  </div>
}

export function SeqExtras({ api, focusTrack }: { api: MusicApi; focusTrack: string | null }) {
  const music: MusicSection = api.music
  const view = useSyncExternalStore(seqOutRun.subscribe, seqOutRun.getView)
  const [form, setForm] = useState<{ track: string; what: OutWhat; lane: string; app: OutApp; name: string }>({ track: '', what: 'gate', lane: '', app: 'touchdesigner', name: 'gate1' })
  if (!music.tracks.length) return null
  const target = music.tracks.find((t) => t.id === focusTrack) ?? music.tracks[0]!
  const ftrack = music.tracks.find((t) => t.id === form.track) ?? target
  const lanesOf = ftrack.lanes ?? []
  const range = (what: OutWhat): [number, number] => (what === 'pitch' ? [0, 127] : [0, 1])
  return <div className="seq-extras">
    <section className="seq-lanes" aria-label="CV lanes">
      <h4>CV lanes <button aria-label={`${target.name} CV 레인 추가`} disabled={(target.lanes?.length ?? 0) >= 8} onClick={() => api.apply((m) => addLane(m, target.id, newMusicId, `CV ${(target.lanes?.length ?? 0) + 1}`, undefined, api.beatsPerBar).music, `+ CV lane · ${target.name}`)}>+ {target.name}</button></h4>
      {music.tracks.flatMap((t) => (t.lanes ?? []).map((l) => <LaneRow key={l.id} api={api} track={t} lane={l} />))}
    </section>
    <section className="seq-outs" aria-label="Seq outputs">
      <h4>Outputs <span className="out-status" role="status">{view.running ? 'Live' : 'Idle'} · {OUT_APPS.map((a) => `${APP_LABEL[a]} ${view.sent[a] ?? 0}`).join(' · ')}{view.errors ? ` · err ${view.errors}` : ''}{view.lateMaxMs !== null ? ` · late ≤${view.lateMaxMs}ms` : ''} · 도착 모름(UDP)</span></h4>
      {(music.outs ?? []).map((o) => {
        const t = music.tracks.find((x) => x.id === o.track)
        return <div key={o.id} className="out-row" data-out={o.id}>
          <input type="checkbox" aria-label={`${o.name} 출력 켬`} checked={o.on} onChange={(e) => api.apply((m) => updateOut(m, o.id, { on: e.target.checked }), `Out ${o.on ? 'off' : 'on'} · ${o.name}`)} />
          <span>{t?.name ?? '?'} · {WHATS.find((w) => w[0] === o.what)?.[1]}{o.what === 'lane' ? ` (${t?.lanes?.find((l) => l.id === o.lane)?.name ?? '?'})` : ''} → <b>{APP_LABEL[o.app]}</b> <code>{o.app === 'blender' ? `Seq out · ${o.name}` : outAddress(o)}</code></span>
          {o.what !== 'note' && <><label>Min <input type="number" aria-label={`${o.name} Min`} value={o.min} step="any" onChange={(e) => { const v = Number(e.target.value); if (Number.isFinite(v)) api.apply((m) => updateOut(m, o.id, { min: v }), `Out min · ${o.name}`) }} /></label>
            <label>Max <input type="number" aria-label={`${o.name} Max`} value={o.max} step="any" onChange={(e) => { const v = Number(e.target.value); if (Number.isFinite(v)) api.apply((m) => updateOut(m, o.id, { max: v }), `Out max · ${o.name}`) }} /></label></>}
          {o.app === 'pd' && <span className="out-status" title={view.last.pd ?? ''}>{view.last.pd ? view.last.pd.slice(0, 40) : `앱 안 Pd [r cw_seq_${o.name}]`}</span>}
          {o.app === 'blender' && <span className="out-status">3D 잇기에서 고르기</span>}
          <button aria-label={`${o.name} 출력 삭제`} onClick={() => api.apply((m) => removeOut(m, o.id), `Out delete · ${o.name}`)}>×</button>
        </div>
      })}
      <form className="out-row" aria-label="출력 추가" onSubmit={(e) => {
        e.preventDefault()
        if (!/^[a-z0-9_]{1,32}$/.test(form.name)) { api.notify('Name: a-z 0-9 _ (1~32)'); return }
        if (form.what === 'lane' && !lanesOf.some((l) => l.id === form.lane)) { api.notify('CV lane을 먼저 고르세요'); return }
        const [min, max] = range(form.what)
        api.apply((m) => addOut(m, { track: ftrack.id, what: form.what, ...(form.what === 'lane' ? { lane: form.lane } : {}), app: form.app, name: form.name, min, max, on: true }, newMusicId).music, `+ Out ${form.name}`)
      }}>
        <select aria-label="출력 트랙" value={ftrack.id} onChange={(e) => setForm({ ...form, track: e.target.value, lane: '' })}>{music.tracks.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}</select>
        <select aria-label="출력 종류" value={form.what} onChange={(e) => setForm({ ...form, what: e.target.value as OutWhat })}>{WHATS.map(([w, n]) => <option key={w} value={w}>{n}</option>)}</select>
        {form.what === 'lane' && <select aria-label="출력 레인" value={form.lane} onChange={(e) => setForm({ ...form, lane: e.target.value })}><option value="">—</option>{lanesOf.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}</select>}
        <select aria-label="출력 앱" value={form.app} onChange={(e) => setForm({ ...form, app: e.target.value as OutApp })}>{OUT_APPS.map((a) => <option key={a} value={a}>{APP_LABEL[a]}</option>)}</select>
        <input type="text" aria-label="출력 이름" value={form.name} maxLength={32} onChange={(e) => setForm({ ...form, name: e.target.value })} />
        <button aria-label="출력 추가하기">+ Out</button>
      </form>
    </section>
    <BandsPanel api={api} />
  </div>
}
