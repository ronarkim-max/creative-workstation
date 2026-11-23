/**
 * 음악 랙 화면(MUSIC-RACK · docs/working/MUSIC_CHASSIS_RACK_DESIGN_20261115.md 2절). 3단 랙(위 = 효과·믹스·출력 · 가운데 = 음원·변조 · 아래 = 연주·클록),
 * 모듈마다 전면 패널(폭 = hp) · 항상 보이는 단자 · 케이블(SVG — 단자 DOM 위치에서 계산, 확대·스크롤·창 크기 변화마다 다시).
 * 케이블(Chassis 매뉴얼 Patching): 빈 단자에서 끌면 새 케이블 · 케이블이 꽂힌 단자에서 끌면 그 끝을 떼어 옮김(빈 곳에 놓으면 뺌) · Ctrl/⌘ 끌기 = 하나 더 ·
 * 끌기 중 Esc = 취소(배선 그대로) · 케이블 누르고 Delete = 빼기 · 단자 오른쪽 클릭 또는 m = 케이블 조작(감쇠·오프셋·slew·모양) · q = 단자 검색해 잇기.
 * 모든 바꿈은 음악 칸 명령 하나(실행 취소 한 칸). 값 막대 끌기 하나 = 실행 취소 한 칸(손잡이 gesture).
 * 디자인 마감(패널 그래픽·케이블 애니메이션)은 후속 — 지금은 조작·신호가 먼저.
 */
import { RackVcvIO } from './music-rack-vcv-io.tsx'
import { AskAIButton } from './ai-collab-host.tsx'
import { rackModuleContext } from '../loop/ai-collab.ts'
import { RackLinks } from './music-rack-links.tsx'
import { useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore, type KeyboardEvent as ReactKeyboardEvent, type PointerEvent as ReactPointerEvent } from 'react'
import type { DocumentStore } from '../model/history.ts'
import type { MusicSection, MusicTrack } from '../model/music.ts'
import { takeBuiltin } from '../model/music-edit.ts'
import { CHASSIS_34, RACK_MODULES, rackDef, type PortKind, type RackModuleDef, type RackParamDef, type RackRow } from '../model/music-rack-defs.ts'
import {
  addRackModule, connectRack, disconnectRack, inputSource, moveCableEnd, removeRackModule, resetRackModule, setBusLink, setCableMods, setRackBypass, setRackParam, setRackSample,
  type CableEnd, type MusicRack, type RackCable, type RackModule,
} from '../model/music-rack.ts'
import { builtinPcm } from '../loop/music-samples.ts'
import { transaction } from './editing.ts'
import { sessionSamples } from './music-transport.ts'
import { musicTransport, newMusicId, type MusicApi } from './music-shared.ts'
import { KnobField } from './knob.tsx'
import { moduleShort, paramShort } from './music-terms.ts'
import './music-rack.css'
import { MoreMenu } from './more-menu.tsx'
import { ArrowLeft, Plus } from 'lucide-react'
import { AdsrGraph, FilterGraph, FracasGraph, ScopeView, TonGraph, TrackMeter } from './rack-graphs.tsx'

const HP = 18 // 1hp = 18px(확대 1일 때)
/** RACK-SEE-01(사용자 11-18 23:06 "다 잘려 있고 … 볼 수가 없는 게 제일 크거든"): hp 폭만으로는 단추·숫자 칸·단자 이름이 잘림(3hp = 54px) → 모듈은 이 폭보다 좁지 않게(내용이 다 보이는 폭) */
export const PANEL_MIN = 184
/** UX-R5-01: 신호 색은 테마 토큰(theme-r5.css --sig-*) — 케이블도 단자와 같은 색(5차 판: 색 = 신호 종류) */
const JACK_COLOR: Record<PortKind, string> = { audio: 'var(--sig-audio)', cv: 'var(--sig-cv)', pitch: 'var(--sig-pitch)', gate: 'var(--sig-gate)', clock: 'var(--sig-clock)' }
const JACK_MARK: Record<PortKind, string> = { audio: '∿', cv: '~', pitch: '♪', gate: '▮', clock: '◷' }
const CABLE_COLOR = JACK_COLOR
const ROW_NAME: Record<RackRow, string> = { 2: '위 줄 · 효과·믹스·출력', 1: '가운데 줄 · 음원·변조', 0: '아래 줄 · 연주·클록' }
/** 화면에 보이는 줄 이름(짧게 — 사용자 11-19 22:15 "짧은 표현, 짧은 단어") · 읽기 도구 이름(aria-label)은 ROW_NAME 그대로 */
const ROW_SHORT: Record<RackRow, string> = { 2: 'FX · Mix · Out', 1: 'Voice · Mod', 0: 'Play · Clock' }
const CELL = 76 // 노브 한 칸(ui-v3 .knob-grid와 같은 폭)

type JackKey = string // `${m}|${side}|${p}`
const jk = (m: string, side: 'in' | 'out', p: string): JackKey => `${m}|${side}|${p}`

const toU = (p: RackParamDef, v: number) => (p.log && p.min > 0 ? Math.log(v / p.min) / Math.log(p.max / p.min) : (v - p.min) / (p.max - p.min || 1))
const fromU = (p: RackParamDef, u: number) => { const x = Math.min(1, Math.max(0, u)); let v = p.log && p.min > 0 ? p.min * Math.pow(p.max / p.min, x) : p.min + x * (p.max - p.min); if (p.int) v = Math.round(v); return v }
const fmt = (v: number) => (Math.abs(v) >= 100 ? Math.round(v) : Math.round(v * 1000) / 1000)

/** 엔진 모듈 순번 = rack.modules 중 정의가 있는 것의 순서(loop/music-graph.ts engineRack과 같음) */
const engineIndex = (r: MusicRack, id: string) => r.modules.filter((m) => rackDef(m.type)).findIndex((m) => m.id === id)

export function RackView({ api, store, track, onClose }: { api: MusicApi; store: DocumentStore; track: MusicTrack; onClose: () => void }) {
  const rack = track.rack!
  const { notify } = api
  const [zoom, setZoom] = useState(1)
  const [more, setMore] = useState(false) // UX-R5-02 ⋯ 칸
  const [drag, setDrag] = useState<null | { from: { m: string; side: 'in' | 'out'; p: string }; move?: { cable: string; end: 'from' | 'to' }; x: number; y: number; snap: JackKey | null }>(null)
  const [selCable, setSelCable] = useState<string | null>(null)
  const [menu, setMenu] = useState<null | { m: string; side: 'in' | 'out'; p: string }>(null)
  const [search, setSearch] = useState<null | { m: string; side: 'in' | 'out'; p: string; q: string; at: number }>(null)
  const [probe, setProbeKey] = useState<JackKey | null>(null)
  const [palette, setPalette] = useState('')
  const [, setTick] = useState(0)
  const innerRef = useRef<HTMLDivElement>(null)
  const scrollRef = useRef<HTMLDivElement>(null)
  const jacks = useRef(new Map<JackKey, HTMLElement>())
  const gest = useRef(false)

  const applyRack = (f: (r: MusicRack) => MusicRack, label: string) => api.apply((m) => withRack(m, track.id, f), `${label} · ${track.name} 랙`)
  // 값 막대 끌기: 손잡이 하나 = 실행 취소 한 칸
  const base = useRef<MusicSection | null>(null)
  const gestureSet = (f: (r: MusicRack) => MusicRack, label: string) => {
    if (!gest.current) {
      if (!store.beginGesture('music-rack', label).ok) return
      gest.current = true; base.current = store.getSnapshot().document.music ?? null
    }
    if (!base.current) return
    store.updateGesture(transaction([{ type: 'music.set', args: { music: withRack(base.current, track.id, f) } }], label))
  }
  useEffect(() => {
    const up = () => { if (gest.current) { gest.current = false; base.current = null; store.commitGesture() } }
    window.addEventListener('pointerup', up); window.addEventListener('pointercancel', up)
    return () => { window.removeEventListener('pointerup', up); window.removeEventListener('pointercancel', up) }
  }, [store])

  // 케이블 좌표: 단자 DOM 위치 → 안쪽 요소 좌표(확대 나눔)
  const pos = (k: JackKey): { x: number; y: number } | null => {
    const el = jacks.current.get(k), inner = innerRef.current
    if (!el || !inner) return null
    const a = el.getBoundingClientRect(), b = inner.getBoundingClientRect()
    return { x: (a.left + a.width / 2 - b.left) / zoom, y: (a.top + a.height / 2 - b.top) / zoom }
  }
  useLayoutEffect(() => { setTick((t) => t + 1) }, [rack, zoom]) // 그린 뒤 단자 위치로 다시
  useEffect(() => {
    const re = () => setTick((t) => t + 1)
    const ro = new ResizeObserver(re); if (innerRef.current) ro.observe(innerRef.current)
    window.addEventListener('resize', re)
    return () => { ro.disconnect(); window.removeEventListener('resize', re) }
  }, [])

  // 스코프
  const probeData = useSyncExternalStore((f) => musicTransport.subscribe(f), () => musicTransport.probeData)
  const playing = useSyncExternalStore((f) => musicTransport.subscribe(f), () => musicTransport.state) === 'playing'
  const showProbe = (m: string, side: 'in' | 'out', p: string) => {
    const k = jk(m, side, p); if (probe === k) return
    setProbeKey(k)
    const mod = rack.modules.find((x) => x.id === m), d = mod && rackDef(mod.type)
    if (!d) return
    const port = (side === 'in' ? d.ins : d.outs).findIndex((x) => x.id === p)
    musicTransport.setProbe(track.id, { m: engineIndex(rack, m), side: side === 'in' ? 0 : 1, port })
  }
  useEffect(() => () => musicTransport.setProbe(track.id, null), [track.id])

  const kindOf = (m: string, side: 'in' | 'out', p: string): PortKind => { const mod = rack.modules.find((x) => x.id === m), d = mod && rackDef(mod.type); return ((side === 'in' ? d?.ins : d?.outs)?.find((x) => x.id === p)?.kind) ?? 'cv' }
  const cablesAt = (m: string, side: 'in' | 'out', p: string) => rack.cables.filter((c) => (side === 'in' ? c.to.m === m && c.to.p === p : c.from.m === m && c.from.p === p))
  const label = (m: string, side: 'in' | 'out', p: string) => { const mod = rack.modules.find((x) => x.id === m), d = mod && rackDef(mod.type); return `${d?.label ?? '?'} ${(side === 'in' ? d?.ins : d?.outs)?.find((x) => x.id === p)?.label ?? p}` }

  const connect = (a: { m: string; side: 'in' | 'out'; p: string }, b: { m: string; side: 'in' | 'out'; p: string }) => {
    if (a.side === b.side) { notify('입력과 출력을 이어야 해요'); return false }
    const from: CableEnd = a.side === 'out' ? { m: a.m, p: a.p } : { m: b.m, p: b.p }, to: CableEnd = a.side === 'in' ? { m: a.m, p: a.p } : { m: b.m, p: b.p }
    let why = ''
    const ok = applyRack((r) => { const res = connectRack(r, from, to, newMusicId); if (!res.ok) { why = res.why; throw new Error(res.why) } return res.rack }, `케이블 ${label(from.m, 'out', from.p)} → ${label(to.m, 'in', to.p)}`)
    if (!ok && why) notify(why)
    return ok
  }

  // ------------------------------------------------ 끌기
  const startDrag = (e: ReactPointerEvent, m: string, side: 'in' | 'out', p: string) => {
    if (e.button !== 0 || api.busy) return
    e.preventDefault(); e.stopPropagation()
    const here = cablesAt(m, side, p)
    const inner = innerRef.current!.getBoundingClientRect()
    const x = (e.clientX - inner.left) / zoom, y = (e.clientY - inner.top) / zoom
    if (here.length && !(e.ctrlKey || e.metaKey)) {
      const c = here[here.length - 1]!
      // 이 끝을 떼어 듦: 잡은 쪽의 반대 끝에서 선이 나옴
      const other = side === 'in' ? { m: c.from.m, side: 'out' as const, p: c.from.p } : { m: c.to.m, side: 'in' as const, p: c.to.p }
      setDrag({ from: other, move: { cable: c.id, end: side === 'in' ? 'to' : 'from' }, x, y, snap: null })
    } else setDrag({ from: { m, side, p }, x, y, snap: null })
  }
  useEffect(() => {
    if (!drag) return
    const move = (e: PointerEvent) => {
      const inner = innerRef.current!.getBoundingClientRect()
      const x = (e.clientX - inner.left) / zoom, y = (e.clientY - inner.top) / zoom
      const want = drag.from.side === 'out' ? 'in' : 'out'
      let best: JackKey | null = null, bd = 28 / zoom
      for (const [k, el] of jacks.current) {
        if (k.split('|')[1] !== want) continue
        const r = el.getBoundingClientRect(), cx = (r.left + r.width / 2 - inner.left) / zoom, cy = (r.top + r.height / 2 - inner.top) / zoom
        const d = Math.hypot(cx - x, cy - y); if (d < bd) { bd = d; best = k }
      }
      setDrag((g) => (g ? { ...g, x, y, snap: best } : g))
    }
    const up = () => {
      const g = drag
      setDrag(null)
      if (!g) return
      if (g.snap) {
        const [m, side, p] = g.snap.split('|') as [string, 'in' | 'out', string]
        if (g.move) {
          let why = ''
          const ok = applyRack((r) => { const res = moveCableEnd(r, g.move!.cable, g.move!.end, { m, p }, newMusicId); if (!res.ok) { why = res.why; throw new Error(res.why) } return res.rack }, `케이블 옮기기 → ${label(m, side, p)}`)
          if (!ok && why) notify(why)
        } else connect(g.from, { m, side, p })
      } else if (g.move) applyRack((r) => disconnectRack(r, g.move!.cable), '케이블 빼기') // 매뉴얼: 끝을 떼어 다른 곳에 놓으면 뽑힘
    }
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.stopPropagation(); setDrag(null) } }
    window.addEventListener('pointermove', move); window.addEventListener('pointerup', up); window.addEventListener('keydown', key, true)
    return () => { window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up); window.removeEventListener('keydown', key, true) }
  })

  const jackKey = (e: ReactKeyboardEvent, m: string, side: 'in' | 'out', p: string) => {
    if (e.key === 'q') { e.preventDefault(); setSearch({ m, side, p, q: '', at: 0 }) }
    else if (e.key === 'm') { e.preventDefault(); setMenu({ m, side, p }) }
  }

  // ------------------------------------------------ 그리기
  const rows: RackRow[] = [2, 1, 0]
  const cablePath = (c: RackCable) => {
    const a = pos(jk(c.from.m, 'out', c.from.p)), b = pos(jk(c.to.m, 'in', c.to.p))
    if (!a || !b) return null
    // RACK-SEE-01: 아래로 처지는 곡선 · 거의 같은 세로줄이면 옆으로 휘어 단자 이름 줄을 덮지 않게
    const sag = Math.min(120, 30 + Math.abs(a.x - b.x) * 0.15), side = Math.abs(a.x - b.x) < 60 ? 46 : 0
    return `M${a.x},${a.y} C${a.x + side},${a.y + sag} ${b.x + side},${b.y + sag} ${b.x},${b.y}`
  }
  const dragPath = () => {
    if (!drag) return null
    const a = pos(jk(drag.from.m, drag.from.side, drag.from.p)), b = drag.snap ? pos(drag.snap) : { x: drag.x, y: drag.y }
    if (!a || !b) return null
    return `M${a.x},${a.y} C${a.x},${a.y + 60} ${b.x},${b.y + 60} ${b.x},${b.y}`
  }
  const allJacks = useMemo(() => rack.modules.flatMap((m) => { const d = rackDef(m.type); return d ? [...d.ins.map((p) => ({ m: m.id, side: 'in' as const, p: p.id, text: `${d.label} ${p.label} 입력` })), ...d.outs.map((p) => ({ m: m.id, side: 'out' as const, p: p.id, text: `${d.label} ${p.label} 출력` }))] : [] }), [rack])

  return (
    <div className="rack-shell" role="region" aria-label={`${track.name} 랙`} onKeyDown={(e) => {
      if (e.key === 'Escape' && !(e.target instanceof HTMLElement && e.target.matches('input,select,textarea'))) { e.stopPropagation(); if (menu || search) { setMenu(null); setSearch(null) } else onClose() }
      if ((e.key === 'Delete' || e.key === 'Backspace') && selCable && !(e.target instanceof HTMLElement && e.target.matches('input,select,textarea'))) { e.preventDefault(); applyRack((r) => disconnectRack(r, selCable), '케이블 빼기'); setSelCable(null) }
    }}>
      <div className="rack-bar" role="toolbar" aria-label="랙 도구" onContextMenu={(e) => { if (e.target instanceof HTMLInputElement || e.target instanceof HTMLSelectElement) return; e.preventDefault(); setMore(true) }}>
        {/* UX-R5-02: 늘 보이는 것 = 돌아가기 · 이름 · 모듈 넣기. 연결 정책·확대·patch.json·랙 빼기는 ⋯(또는 이 줄 우클릭) */}
        <button onClick={onClose} aria-label="스텝으로" title="스텝으로"><ArrowLeft aria-hidden="true" size={14} strokeWidth={1.8} /></button>
        <strong>{track.name} 랙</strong>
        <div className="rack-add" role="group" aria-label="모듈 넣기">
        <input aria-label="모듈 찾기" placeholder="모듈 찾기" value={palette} onChange={(e) => setPalette(e.target.value)} />
        <select aria-label="넣을 랙 모듈" id={`rack-add-${track.id}`} defaultValue="">
          <option value="" disabled>모듈 고르기</option>
          {RACK_MODULES.filter((d) => d.status !== 'planned' && (!palette || `${d.label} ${d.ref ?? ''} ${d.type}`.toLowerCase().includes(palette.toLowerCase()))).map((d) => <option key={d.type} value={d.type}>{d.label}{d.ref ? ` (${d.ref})` : ''}{d.status === 'partial' ? ' · 일부' : ''}</option>)}
        </select>
        <button aria-label="랙 모듈 넣기" onClick={() => {
          const sel = document.getElementById(`rack-add-${track.id}`) as HTMLSelectElement | null, type = sel?.value
          if (!type) { notify('넣을 모듈을 고르세요'); return }
          api.apply((m) => {
            let mm = m, r = m.tracks.find((t) => t.id === track.id)!.rack!
            const res = addRackModule(r, type, newMusicId); r = res.rack
            if (rackDef(type)?.sample) { const b = takeBuiltin(mm, 'break', newMusicId); mm = b.music; r = setRackSample(r, res.id, b.assetId) }
            return withRack(mm, track.id, () => r)
          }, `랙 모듈 넣기 · ${rackDef(type)?.label}`)
        }} title="고른 모듈 넣기"><Plus aria-hidden="true" size={14} strokeWidth={1.8} /></button>
        </div>
        <MoreMenu label="랙 더 보기" open={more} setOpen={setMore}>
          <div className="more-row">
        <span className="rack-policy" tabIndex={0} aria-label={`연결 정책 · ${rack.policy === 'chassis' ? 'Chassis식: 한 입력에 여러 케이블 = 합산' : 'Grid식: 입력 하나에 케이블 하나'}`} title={`${rack.policy === 'chassis' ? 'Chassis식: 한 입력에 여러 케이블 = 합산' : 'Grid식: 입력 하나에 케이블 하나'} (패치마다 저장)`}>{rack.policy === 'chassis' ? 'Chassis' : 'Grid'} ⓘ</span>
          </div>
          <div className="more-row">
        <label>확대 <input type="range" aria-label="랙 확대" min={0.5} max={2} step={0.05} value={zoom} onChange={(e) => setZoom(Number(e.target.value))} /> {Math.round(zoom * 100)}%</label>
          </div>
          <div className="more-row">
        <RackVcvIO rack={rack} name={track.name} applyRack={applyRack} notify={notify} />
          </div>
          <div className="more-row">
        <button aria-label="랙 빼기(체인으로)" onClick={() => api.apply((m) => ({ ...m, tracks: m.tracks.map((t) => { if (t.id !== track.id) return t; const { rack: _r, ...rest } = t; return rest }) }), `랙 빼기 · ${track.name}`)} title="이 트랙을 원래 체인 소리로(랙은 실행 취소로 되돌림)">랙 빼기</button>
          </div>
        </MoreMenu>
      </div>
      <div className="rack-scroll" ref={scrollRef} onScroll={() => setTick((t) => t + 1)}>
        <div className="rack-inner" ref={innerRef} style={{ transform: `scale(${zoom})`, transformOrigin: '0 0', width: `${100 / zoom}%` }}>
          {rows.map((row) => (
            <div key={row} className="rack-row" role="group" aria-label={ROW_NAME[row]} data-short={ROW_SHORT[row]} data-row={row}>
              {rack.modules.filter((m) => m.row === row).sort((a, b) => a.x - b.x).map((m) => {
                const d = rackDef(m.type)
                if (!d) return <div key={m.id} className="rack-panel rack-unknown">모르는 모듈 {m.type}</div>
                return <Panel key={m.id} m={m} d={d} rack={rack} track={track} api={api} jacks={jacks} onJackDown={startDrag} onJackKey={jackKey} onJackHover={showProbe}
                  onJackMenu={(mm, side, p) => setMenu({ m: mm, side, p })} drag={drag} applyRack={applyRack} gestureSet={gestureSet} />
              })}
            </div>
          ))}
          <svg className="rack-cables" aria-hidden="true">
            {rack.cables.map((c) => {
              const d = cablePath(c); if (!d) return null
              const k = kindOf(c.from.m, 'out', c.from.p)
              return <g key={c.id} className="rack-cable" data-cable={c.id} data-sel={selCable === c.id || undefined}>
                <path d={d} className="rack-cable-hit" onPointerDown={(e) => { e.stopPropagation(); setSelCable(c.id) }} />
                <path d={d} style={{ stroke: CABLE_COLOR[k] }} strokeWidth={selCable === c.id ? 4 : 2.5} strokeLinecap="round" fill="none" opacity={selCable === c.id ? 1 : 0.85} />
              </g>
            })}
            {drag && <path d={dragPath() ?? ''} style={{ stroke: 'var(--text)' }} strokeDasharray="6 4" strokeWidth={2} fill="none" />}
          </svg>
        </div>
      </div>
      <div className="rack-foot">
        <ScopeView fmt={fmt} data={probeData} playing={playing} label={probe ? label(probe.split('|')[0]!, probe.split('|')[1] as 'in' | 'out', probe.split('|')[2]!) : null} />
        {selCable && <span role="status">케이블 고름 — Delete로 빼기 · <button onClick={() => { applyRack((r) => disconnectRack(r, selCable), '케이블 빼기'); setSelCable(null) }}>케이블 빼기</button></span>}
        <details className="rack-parity"><summary>34개 모듈 대응표</summary>
          <table><thead><tr><th>레퍼런스</th><th>우리 모듈</th><th>상태</th></tr></thead><tbody>
            {CHASSIS_34.map((ref) => { const d = RACK_MODULES.find((x) => x.ref === ref); return <tr key={ref}><td>{ref}</td><td>{d?.label ?? '—'}</td><td>{d ? (d.status === 'implemented' ? '구현' : d.status === 'partial' ? '일부 구현' : '계획') : '계획'}</td></tr> })}
          </tbody></table>
        </details>
      </div>
      {menu && <CableMenu rack={rack} at={menu} label={label} onClose={() => setMenu(null)} applyRack={applyRack} />}
      {search && <JackSearch at={search} jacks={allJacks.filter((j) => j.side !== search.side)} self={label(search.m, search.side, search.p)} onClose={() => setSearch(null)} onPick={(j, close) => { connect({ m: search.m, side: search.side, p: search.p }, j); if (close) setSearch(null) }} />}
    </div>
  )
}

export function withRack(m: MusicSection, trackId: string, f: (r: MusicRack) => MusicRack): MusicSection {
  return { ...m, tracks: m.tracks.map((t) => (t.id === trackId && t.rack ? { ...t, rack: f(t.rack) } : t)) }
}

// ------------------------------------------------------------ 패널
function Panel({ m, d, rack, track, api, jacks, onJackDown, onJackKey, onJackHover, onJackMenu, drag, applyRack, gestureSet }: {
  m: RackModule; d: RackModuleDef; rack: MusicRack; track: MusicTrack; api: MusicApi; jacks: { current: Map<JackKey, HTMLElement> }
  onJackDown: (e: ReactPointerEvent, m: string, side: 'in' | 'out', p: string) => void; onJackKey: (e: ReactKeyboardEvent, m: string, side: 'in' | 'out', p: string) => void
  onJackHover: (m: string, side: 'in' | 'out', p: string) => void; onJackMenu: (m: string, side: 'in' | 'out', p: string) => void
  drag: { from: { side: 'in' | 'out' }; snap: JackKey | null } | null; applyRack: (f: (r: MusicRack) => MusicRack, label: string) => boolean; gestureSet: (f: (r: MusicRack) => MusicRack, label: string) => void
}) {
  const want = drag ? (drag.from.side === 'out' ? 'in' : 'out') : null
  const jack = (side: 'in' | 'out', p: { id: string; label: string; kind: PortKind; bus?: string }) => {
    const k = jk(m.id, side, p.id), n = (side === 'in' ? rack.cables.filter((c) => c.to.m === m.id && c.to.p === p.id) : rack.cables.filter((c) => c.from.m === m.id && c.from.p === p.id)).length
    const src = side === 'in' ? inputSource(rack, m, p.id) : null
    return <span key={k} className="rack-jack-wrap">
      <button ref={(el) => { if (el) jacks.current.set(k, el); else jacks.current.delete(k) }} data-jack={k} className="rack-jack" data-kind={p.kind} data-side={side} data-want={want === side || undefined} data-snap={drag?.snap === k || undefined}
        style={{ borderColor: JACK_COLOR[p.kind] }} aria-label={`${d.label} ${p.label} ${side === 'in' ? '입력' : '출력'}${n ? ` · 케이블 ${n}` : src?.kind === 'bus' ? ' · 버스' : ''}`}
        onPointerDown={(e) => onJackDown(e, m.id, side, p.id)} onKeyDown={(e) => onJackKey(e, m.id, side, p.id)} onPointerEnter={() => onJackHover(m.id, side, p.id)} onFocus={() => onJackHover(m.id, side, p.id)}
        onContextMenu={(e) => { e.preventDefault(); onJackMenu(m.id, side, p.id) }}>{JACK_MARK[p.kind]}</button>
      <span className="rack-jack-label" title={p.label}>{p.label}</span>
      {side === 'in' && p.bus && rack.policy === 'chassis' && <button className="rack-bus" aria-pressed={!(m.unbus ?? []).includes(p.id)} aria-label={`${d.label} ${p.label} 버스 따르기`} title={n ? '케이블이 버스보다 우선' : '케이블이 없으면 버스를 따름 — 눌러 끊기/잇기'}
        onClick={() => applyRack((r) => setBusLink(r, m.id, p.id, (m.unbus ?? []).includes(p.id)), `버스 ${(m.unbus ?? []).includes(p.id) ? '잇기' : '끊기'} · ${d.label} ${p.label}`)}>⛓{n ? '·' : ''}</button>}
    </span>
  }
  const cells = paramCells(d.params)
  // 유로랙식 폭: 노브 칸 수만큼(한 줄 최대 4칸) · hp 칸(18px)에 맞춰 올림 · 최소 PANEL_MIN(RACK-SEE-01)
  const span = cells.reduce((a, c) => a + c.span, 0), cols = Math.min(4, Math.max(2, span > 8 ? 4 : span > 4 ? 3 : 2))
  const width = Math.ceil(Math.max(PANEL_MIN, cols * (CELL + 4) + 12, d.hp * HP) / HP) * HP
  const big = d.ref ?? moduleShort(d.label)
  return <div className="rack-panel" style={{ width, ['--rack-cols' as string]: cols }} data-hp={Math.round(width / HP)} role="group" aria-label={`랙 모듈 ${d.label}`} data-type={d.type} data-bypass={m.bypass || undefined}>
    <div className="rack-panel-head" title={`${d.label}${d.ref ? ` (${d.ref})` : ''} — ${d.does}`}><strong>{big}</strong>{big !== d.label && <small>{d.label}</small>}</div>
    <div className="rack-panel-tools">
      <label title="바이패스"><input type="checkbox" aria-label={`${d.label} 바이패스`} checked={m.bypass} onChange={(e) => applyRack((r) => setRackBypass(r, m.id, e.target.checked), `바이패스 · ${d.label}`)} />byp</label>
      <button aria-label={`${d.label} 초기화`} onClick={() => applyRack((r) => resetRackModule(r, m.id), `초기화 · ${d.label}`)}>init</button>
      <AskAIButton where={`랙 ${d.label}`} make={(doc) => rackModuleContext(doc, track.id, m.id)} label="AI" />
      {!d.single && <button aria-label={`${d.label} 빼기`} onClick={() => applyRack((r) => removeRackModule(r, m.id), `모듈 빼기 · ${d.label}`)}>×</button>}
    </div>
    <ModuleGraph m={m} d={d} track={track} set={(ps, live) => { const f = (r: MusicRack) => Object.entries(ps).reduce((acc, [k, v]) => setRackParam(acc, m.id, k, v as number), r); if (live) gestureSet(f, `${d.label} 그래프`); else applyRack(f, `${d.label} 그래프`) }} />
    {d.type === 'coupe' && <CoupeView m={m} music={api.music} />}
    {d.type === 'tresse' && <TresseField m={m} d={d} gestureSet={gestureSet} />}
    {(d.type === 'qmap' || d.type === 'liasse') && <RackLinks m={m} d={d} rack={rack} applyRack={applyRack} />}
    <div className="rack-params">
      {cells.map((c) => {
        const one = (p: RackParamDef) => <Knob key={p.id} d={d} p={p} short={c.n ? stripNum(paramShort(p.label), c.n) : paramShort(p.label)} value={m.params[p.id] ?? p.def} set={(v, live) => (live ? gestureSet((r) => setRackParam(r, m.id, p.id, v), `${d.label} ${p.label}`) : applyRack((r) => setRackParam(r, m.id, p.id, v), `${d.label} ${p.label}`))} />
        if (!c.n) return one(c.items[0]!)
        // 같은 번호 묶음(mode n + amt n …): 한 칸 · 위에 고르기·켜기, 아래에 노브
        const top = c.items.filter((p) => p.choices || isToggle(p)), knobs = c.items.filter((p) => !(p.choices || isToggle(p)))
        return <div key={`g${c.n}`} className="rack-cell" role="group" aria-label={`${d.label} ${c.n}번`} style={{ gridColumn: `span ${Math.min(cols, c.span)}` }}>
          <span className="rack-cell-n" aria-hidden>{c.n}</span>
          {top.length > 0 && <div className="rack-cell-top">{top.map(one)}</div>}
          {knobs.length > 0 && <div className="rack-cell-knobs">{knobs.map(one)}</div>}
        </div>
      })}
    </div>
    <div className="rack-jacks">
      {d.ins.length > 0 && <div className="rack-jack-row" data-side="in">{d.ins.map((p) => jack('in', p))}</div>}
      {d.outs.length > 0 && <div className="rack-jack-row" data-side="out">{d.outs.map((p) => jack('out', p))}</div>}
    </div>
    <span hidden>{track.id}</span>
  </div>
}

/** UX-R5-01: 모듈마다 동작을 보여 주는 그래프(진짜 값) — 없는 모듈은 노브만 */
function ModuleGraph({ m, d, track, set }: { m: RackModule; d: RackModuleDef; track: MusicTrack; set: (p: Record<string, number>, live: boolean) => void }) {
  const v = (id: string) => m.params[id] ?? d.params.find((p) => p.id === id)?.def ?? 0
  const g = d.type === 'svf' ? <FilterGraph cut={v('cut')} res={v('res')} set={(p, live) => set(p as Record<string, number>, live)} />
    : d.type === 'adsr' ? <AdsrGraph a={v('a')} d={v('d')} s={v('s')} r={v('r')} />
    : d.type === 'ton' ? <TonGraph pw={v('pw')} />
    : d.type === 'fracas' ? <FracasGraph params={Object.fromEntries(d.params.map((p) => [p.id, v(p.id)]))} />
    : d.type === 'out' ? <div className="rg-out"><TrackMeter trackId={track.id} h={120} label={`${track.name} 출력`} /><small>peak</small></div>
    : null
  return g ? <div className="rack-screen">{g}</div> : null
}

const isToggle = (p: RackParamDef) => !p.choices && !!p.int && p.min === 0 && p.max === 1
const stripNum = (t: string, n: string) => t.replace(new RegExp(`\\s*${n}$`), '') || t
type Cell = { n: string | null; items: RackParamDef[]; span: number }
/** 값들을 칸으로: id 끝 번호가 같은 값이 둘 이상이면 한 칸(예: vanne md1+am1 → "1") · 나머지는 한 칸에 하나. 칸 폭 = 노브 수(고르기·켜기는 위에 얹혀 폭을 늘리지 않음) */
function paramCells(params: readonly RackParamDef[]): Cell[] {
  const by = new Map<string, RackParamDef[]>()
  for (const p of params) { const n = /(\d+)$/.exec(p.id)?.[1]; if (n) by.set(n, [...(by.get(n) ?? []), p]) }
  const out: Cell[] = [], done = new Set<string>()
  for (const p of params) {
    const n = /(\d+)$/.exec(p.id)?.[1], g = n ? by.get(n)! : null
    if (n && g && g.length > 1) { if (done.has(n)) continue; done.add(n); out.push({ n, items: g, span: Math.max(1, g.filter((q) => !(q.choices || isToggle(q))).length) }); continue }
    out.push({ n: null, items: [p], span: 1 })
  }
  return out
}

/** 값 하나: 고르기(select) · 켜기(checkbox) · 나머지는 노브+숫자 칸(KnobField — 끌기·휠·키보드·두 번 눌러 기본값·직접 숫자). 읽기 도구 이름은 그대로 `${모듈} ${값}` */
function Knob({ d, p, short, value, set }: { d: RackModuleDef; p: RackParamDef; short: string; value: number; set: (v: number, live: boolean) => void }) {
  const name = `${d.label} ${p.label}`
  const dragging = useRef(false)
  if (p.choices) return <label className="rack-param rack-choice" title={p.label}><span>{short}</span><select aria-label={name} value={value} onChange={(e) => set(Number(e.target.value), false)}>{p.choices.map((c, i) => <option key={i} value={i}>{c}</option>)}</select></label>
  if (isToggle(p)) return <label className="rack-param rack-toggle" title={p.label}><input type="checkbox" aria-label={name} checked={value > 0.5} onChange={(e) => set(e.target.checked ? 1 : 0, false)} /><span>{short}</span></label>
  // 노브 끌기 하나 = 실행 취소 한 칸(gesture, 창 pointerup에서 닫힘) · 휠·키보드·숫자 칸은 바꿀 때마다 한 칸
  return <div className="rack-knob" onPointerDownCapture={() => { dragging.current = true }} onPointerUpCapture={() => { dragging.current = false }} onPointerCancelCapture={() => { dragging.current = false }}>
    <KnobField name={short} label={name} value={value} toU={(v) => toU(p, v)} fromU={(u) => fromU(p, u)} min={p.min} max={p.max} step={p.int ? 1 : 'any'} suffix={p.unit} def={p.def}
      onChange={(v) => set(v, dragging.current)} hint={`${p.label} ${fmt(p.min)}..${fmt(p.max)}${p.unit ?? ''}`} />
  </div>
}

function CoupeView({ m, music }: { m: RackModule; music: MusicSection }) {
  const ref = useRef<HTMLCanvasElement>(null)
  const asset = music.assets.find((a) => a.id === m.sample)
  const pcm = asset ? (asset.kind === 'builtin' ? builtinPcm(asset.builtin ?? '') : asset.file ? sessionSamples.get(asset.file.sha256) ?? null : null) : null
  useEffect(() => {
    const c = ref.current; if (!c) return
    const g = c.getContext('2d'); if (!g) return
    const W = c.width, H = c.height
    g.clearRect(0, 0, W, H)
    for (let k = 1; k <= 8; k++) {
      if ((m.params[`on${k}`] ?? 1) < 0.5) continue
      const s = m.params[`s${k}`] ?? 0, e = m.params[`e${k}`] ?? 1
      g.fillStyle = `hsla(${k * 45},70%,55%,0.25)`; g.fillRect(s * W, 0, Math.max(1, (e - s) * W), H)
    }
    if (pcm) {
      const ch = pcm.ch[0]!, step = Math.max(1, Math.floor(ch.length / W))
      g.strokeStyle = '#cfe'; g.beginPath()
      for (let x = 0; x < W; x++) { let lo = 0, hi = 0; for (let i = x * step; i < Math.min(ch.length, (x + 1) * step); i++) { const v = ch[i]!; if (v < lo) lo = v; if (v > hi) hi = v } g.moveTo(x, H / 2 - hi * H / 2); g.lineTo(x, H / 2 - lo * H / 2) }
      g.stroke()
    }
  }, [m, pcm])
  return <div className="rack-coupe"><canvas ref={ref} width={200} height={60} aria-label={`샘플 파형 · ${asset?.name ?? '샘플 없음'} · 헤드 구간 색 띠`} role="img" />{!pcm && <small>샘플 없음{asset?.kind === 'file' ? ' — 파일을 다시 연결' : ''}</small>}</div>
}

function TresseField({ m, d, gestureSet }: { m: RackModule; d: RackModuleDef; gestureSet: (f: (r: MusicRack) => MusicRack, label: string) => void }) {
  const ref = useRef<SVGSVGElement>(null)
  const [held, setHeld] = useState<string | null>(null) // 'l' 또는 채널 번호
  const at = (e: { clientX: number; clientY: number }) => { const r = ref.current!.getBoundingClientRect(); return { x: Math.min(200, Math.max(0, ((e.clientX - r.left) / r.width) * 200)), y: Math.min(200, Math.max(0, ((e.clientY - r.top) / r.height) * 200)) } }
  const put = (who: string, p: { x: number; y: number }) => gestureSet((r) => (who === 'l' ? setRackParam(setRackParam(r, m.id, 'lx', p.x), m.id, 'ly', p.y) : setRackParam(setRackParam(r, m.id, `x${who}`, p.x), m.id, `y${who}`, p.y)), who === 'l' ? `${d.label} 듣는 사람` : `${d.label} 채널 ${who} 위치`)
  return <svg ref={ref} className="rack-tresse" viewBox="0 0 200 200" role="img" aria-label={`${d.label} 마당 — 점을 끌어 채널 위치, 빈 곳을 눌러 듣는 사람 위치`}
    onPointerDown={(e) => { const p = at(e); let who = 'l'; for (let k = 1; k <= 8; k++) { if (Math.hypot((m.params[`x${k}`] ?? 0) - p.x, (m.params[`y${k}`] ?? 0) - p.y) < 10) { who = String(k); break } } setHeld(who); (e.currentTarget as Element).setPointerCapture?.(e.pointerId); put(who, p) }}
    onPointerMove={(e) => { if (held) put(held, at(e)) }} onPointerUp={() => setHeld(null)}>
    <rect x={0} y={0} width={200} height={200} fill="#111" />
    <circle cx={m.params.lx} cy={m.params.ly} r={35} fill="none" stroke="#444" strokeDasharray="3 3" />
    {Array.from({ length: 8 }, (_, i) => i + 1).map((k) => <circle key={k} cx={m.params[`x${k}`]} cy={m.params[`y${k}`]} r={7} fill={`hsl(${k * 45},70%,55%)`} opacity={(m.params[`mu${k}`] ?? 0) > 0.5 ? 0.3 : 1}><title>{`채널 ${k}`}</title></circle>)}
    <path d={`M${(m.params.lx ?? 100) - 8},${m.params.ly} h16 M${m.params.lx},${(m.params.ly ?? 100) - 8} v16`} stroke="#fff" strokeWidth={2} />
  </svg>
}

function CableMenu({ rack, at, label, onClose, applyRack }: { rack: MusicRack; at: { m: string; side: 'in' | 'out'; p: string }; label: (m: string, s: 'in' | 'out', p: string) => string; onClose: () => void; applyRack: (f: (r: MusicRack) => MusicRack, label: string) => boolean }) {
  const list = rack.cables.filter((c) => (at.side === 'in' ? c.to.m === at.m && c.to.p === at.p : c.from.m === at.m && c.from.p === at.p))
  const field = (c: RackCable, k: 'atten' | 'offset' | 'slew' | 'shape', lo: number, hi: number, def: number, name: string, unit = '') => <label>{name}
    <input type="number" aria-label={`케이블 ${label(c.from.m, 'out', c.from.p)} → ${label(c.to.m, 'in', c.to.p)} ${name}`} key={`${c.id}-${c[k] ?? def}`} defaultValue={c[k] ?? def} min={lo} max={hi} step="any"
      onKeyDown={(e) => { if (e.key === 'Enter') (e.target as HTMLInputElement).blur() }} onBlur={(e) => { const v = Number(e.target.value); if (Number.isFinite(v) && v >= lo && v <= hi && v !== (c[k] ?? def)) applyRack((r) => setCableMods(r, c.id, { [k]: v }), `케이블 ${name}`) }} />{unit}</label>
  return <div className="rack-menu" role="dialog" aria-label={`케이블 조작 · ${label(at.m, at.side, at.p)}`}>
    <strong>{label(at.m, at.side, at.p)} · 케이블 {list.length}</strong>
    {!list.length && <p>이 단자에는 케이블이 없어요.</p>}
    {list.map((c) => <div key={c.id} className="rack-menu-cable"><span>{label(c.from.m, 'out', c.from.p)} → {label(c.to.m, 'in', c.to.p)}</span>
      {field(c, 'atten', -2, 2, 1, '감쇠')}{field(c, 'offset', -10, 10, 0, '오프셋', 'V')}{field(c, 'slew', 0, 1, 0, 'slew')}{field(c, 'shape', -1, 1, 0, '모양')}
      <button onClick={() => applyRack((r) => setCableMods(r, c.id, 'reset'), '케이블 조작 초기화')}>초기화</button>
      <button onClick={() => applyRack((r) => disconnectRack(r, c.id), '케이블 빼기')}>빼기</button></div>)}
    <button onClick={onClose}>닫기</button>
  </div>
}

function JackSearch({ at, jacks, self, onClose, onPick }: { at: { q: string }; jacks: { m: string; side: 'in' | 'out'; p: string; text: string }[]; self: string; onClose: () => void; onPick: (j: { m: string; side: 'in' | 'out'; p: string }, close: boolean) => void }) {
  const [q, setQ] = useState(at.q), [i, setI] = useState(0)
  const list = jacks.filter((j) => j.text.toLowerCase().includes(q.toLowerCase())).slice(0, 40)
  return <div className="rack-menu" role="dialog" aria-label={`단자 찾아 잇기 · ${self}`}>
    <input autoFocus aria-label="이을 단자 찾기" value={q} onChange={(e) => { setQ(e.target.value); setI(0) }}
      onKeyDown={(e) => { if (e.key === 'ArrowDown') { e.preventDefault(); setI((x) => Math.min(list.length - 1, x + 1)) } else if (e.key === 'ArrowUp') { e.preventDefault(); setI((x) => Math.max(0, x - 1)) } else if (e.key === 'Enter') { e.preventDefault(); const j = list[i]; if (j) onPick(j, e.metaKey || e.ctrlKey) } else if (e.key === 'Escape') { e.stopPropagation(); onClose() } }} />
    <ul role="listbox" aria-label="단자 후보">{list.map((j, k) => <li key={`${j.m}|${j.p}|${j.side}`} role="option" aria-selected={k === i} onClick={() => onPick(j, false)}>{j.text}</li>)}</ul>
    <small>Enter 잇기 · Ctrl/⌘+Enter 잇고 닫기 · Esc 닫기</small>
  </div>
}
