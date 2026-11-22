/**
 * WORLD-TIME-01 값 레인 한 줄 + WORLD-TIME-4(사용자 2026-11-21 19:09 "아직 안된것 일단 구현하고"): 여러 점 고르기·같이 옮기기·복사/붙이기 · 고른 점의 곡선 · 눈금 맞춤 · 쉬기.
 *  - 누르기 = 점(눈금에 맞춤) · 점 누르기 = 고르기(Ctrl/Shift = 더 고르기) · 고른 점 끌기 = 같이 옮기기 · Shift+빈 곳 끌기 = 상자로 고르기
 *  - 키보드(레인에 초점): N/Insert = 재생 막대 자리에 점 · Ctrl+A 전부 · Ctrl+C 복사 · Ctrl+V 재생 막대 자리에 붙이기 · Delete 고른 점 빼기 · Esc 고르기 풀기
 *    점에 초점: 방향키 = 옮기기(고른 점이면 고른 것 전부) · Delete
 *  - 편집마다 실행 취소 한 칸(timeline.set 하나). 고르기·복사한 것은 보기 상태(작품에 저장 안 함).
 */
import { useEffect, useMemo, useRef, useState, type KeyboardEvent as ReactKeyboardEvent, type PointerEvent as ReactPointerEvent } from 'react'
import type { LaneCurve } from '../model/music-seqtypes.ts'
import type { CompTimeline, Project } from '../model/types.ts'
import { lanesOf, pdLaneTarget, movedBeats, moveWorldLanePoints, pasteWorldLanePoints, removeWorldLane, removeWorldLanePoints, setWorldLaneOff, setWorldLanePoint, snapWorldBeat, worldLaneParamAt, worldLaneValueAt, type WorldLane } from '../model/world-lanes.ts'
import { laneClip } from './world-lane-touch.ts'

const LANE_H = 64
type SetTimeline = (f: (t: CompTimeline) => CompTimeline, label: string) => boolean

interface Props { lane: WorldLane; project: Project; beat: number; ppb: number; width: number; curve: LaneCurve; /** 눈금(박) */ grid: number; setTimeline: SetTimeline; sel: readonly number[]; onSel: (beats: number[]) => void; focused: boolean; onNote: (text: string) => void }

export function LaneRow({ lane: l, project, beat, ppb, width, curve, grid, setTimeline, sel, onSel, focused, onNote }: Props) {
  const node = project.composition.nodes[l.node], param = node?.params.find((q) => q.id === l.param)
  const pdT = pdLaneTarget(l), pdTrack = pdT ? project.music?.tracks.find((t) => t.id === pdT.trackId) : undefined
  const name = node && param ? `${node.label} · ${param.label}` : pdT ? (pdTrack?.pd ? `${/^pd\b/i.test(pdTrack.name) ? '' : 'Pd '}${pdTrack.name} · [r ${pdT.name}]` : `Pd ${pdT.trackId} · [r ${pdT.name}](없는 Pd 트랙 — 쉬는 레인)`) : `${l.node} · ${l.param}(없는 노드 값 — 쉬는 레인)`
  const now = l.off ? null : worldLaneParamAt(l, beat)
  const drag = useRef<{ from: number; x: number; y: number; dBeat: number; dValue: number; moved: boolean } | null>(null)
  const [ghost, setGhost] = useState<{ dBeat: number; dValue: number } | null>(null)
  const box = useRef<{ x0: number; y0: number } | null>(null)
  const [boxNow, setBoxNow] = useState<{ x0: number; y0: number; x1: number; y1: number } | null>(null)
  const canvas = useRef<HTMLDivElement>(null), row = useRef<HTMLDivElement>(null)
  useEffect(() => { if (focused) row.current?.scrollIntoView({ block: 'nearest' }) }, [focused])
  // 키보드로 옮긴 점은 박이 바뀌어 새로 그려짐 → 초점을 옮긴 점에 다시(방향키를 이어서 누를 수 있게)
  const refocus = useRef<number | null>(null)
  useEffect(() => { const b = refocus.current; if (b === null) return; refocus.current = null; canvas.current?.querySelector<HTMLElement>(`.wt-point[data-beat="${b}"]`)?.focus({ preventScroll: true }) })
  const snap = (b: number) => snapWorldBeat(b, grid)
  const xy = (e: ReactPointerEvent<HTMLElement>, el: HTMLElement) => { const r = el.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top, h: r.height } }
  const at = (e: ReactPointerEvent<HTMLElement>, el: HTMLElement) => { const q = xy(e, el); return { beat: snap(Math.max(0, q.x / ppb)), value: Math.max(0, Math.min(1, 1 - q.y / q.h)) } }
  const tlOf = (pts: WorldLane): CompTimeline => ({ ...(project.timeline as CompTimeline), lanes: [pts] })
  const picked = sel.filter((b) => l.points.some((p) => p.beat === b))
  // 끄는 동안: 고른 점들이 옮겨진 모습(작품은 놓을 때 한 번만 바뀜)
  const shown = ghost && picked.length && project.timeline ? lanesOf(moveWorldLanePoints(tlOf(l), l.id, picked, ghost.dBeat, ghost.dValue))[0] ?? l : l
  const shownSel = ghost && picked.length ? new Set(movedBeats(l, picked, ghost.dBeat)) : new Set(picked)
  const total = width / ppb, N = Math.min(2000, Math.max(64, Math.round(width / 4)))
  // PERF-LINK-01: 곡선 점(최대 2000개)은 레인·폭이 바뀔 때만 다시 셈 — 재생 중 막대가 움직일 때마다 다시 세던 것이 화면 스레드의 큰 몫이었음
  const line = useMemo(() => Array.from({ length: N + 1 }, (_, i) => { const b = (i / N) * total, v = worldLaneValueAt(shown, b) ?? 0; return `${b * ppb},${(1 - v) * LANE_H}` }).join(' '), [shown, N, total, ppb])
  const move = (beats: readonly number[], dBeat: number, dValue: number, label: string) => {
    if (!beats.length || (!dBeat && !dValue)) return
    const next = movedBeats(l, beats, dBeat), el = document.activeElement
    const at = el instanceof HTMLElement && el.classList.contains('wt-point') && canvas.current?.contains(el) ? beats.indexOf(Number(el.dataset.beat)) : -1
    if (at >= 0) refocus.current = movedBeats(l, [beats[at]!], dBeat)[0] ?? null
    if (setTimeline((t) => moveWorldLanePoints(t, l.id, beats, dBeat, dValue), `${label} · ${name}`)) onSel(next)
  }
  const remove = (beats: readonly number[]) => { if (beats.length && setTimeline((t) => removeWorldLanePoints(t, l.id, beats), `타임라인 점 빼기 · ${name}`)) onSel([]) }
  const laneKeys = (e: ReactKeyboardEvent<HTMLElement>) => {
    const mod = e.ctrlKey || e.metaKey, k = e.key.toLowerCase()
    if (mod && k === 'a') { e.preventDefault(); onSel(l.points.map((p) => p.beat)); return }
    if (mod && k === 'c') { if (!picked.length) return; e.preventDefault(); const n = laneClip.set(l.points.filter((p) => picked.includes(p.beat))); onNote(`점 ${n}개 복사 — 레인에 초점을 두고 Ctrl+V(재생 막대 자리에 붙음)`); return }
    if (mod && k === 'v') {
      const clip = laneClip.get(); if (!clip.length) return
      e.preventDefault()
      const at0 = snap(beat), first = Math.min(...clip.map((p) => p.beat))
      if (setTimeline((t) => pasteWorldLanePoints(t, l.id, clip, at0), `타임라인 점 붙이기 · ${name}`)) onSel(clip.map((p) => snapWorldBeat(at0 + (p.beat - first))))
      return
    }
    if (e.key === 'Escape' && picked.length) { e.preventDefault(); e.stopPropagation(); onSel([]); return }
    if (e.target !== e.currentTarget) return
    if (e.key === 'Delete' || e.key === 'Backspace') { if (picked.length) { e.preventDefault(); remove(picked) } return }
    // CW-906: 누르기의 키보드 대안 — 재생 막대 자리에 지금 값(레인 값, 없으면 노드 값)으로 점 하나
    if (e.key !== 'Insert' && k !== 'n') return
    e.preventDefault()
    const v = worldLaneValueAt(l, beat) ?? (param && l.max > l.min ? (param.base - l.min) / (l.max - l.min) : 0.5), b = snap(beat)
    if (setTimeline((t) => setWorldLanePoint(t, l.id, b, v, curve), `타임라인 점 · ${name}`)) onSel([b])
  }
  return <div ref={row} className="wt-row wt-lane" data-lane={l.id} data-node={l.node} data-param={l.param} data-points={l.points.length} data-now={now === null ? '' : now.toFixed(4)} data-off={l.off ? 'true' : undefined} data-selected={picked.length} data-focus={focused || undefined}>
    <div className="wt-head">
      <span className="wt-lane-name" title={name}>{name}</span>
      <small data-testid="lane-now">{l.off ? '쉬는 중 — 노드 값 그대로' : now === null ? '점 없음 — 노드 값 그대로' : `지금 ${Math.round(now * 1000) / 1000}`}</small>
      <button aria-pressed={!!l.off} aria-label={`${name} 레인 쉬기`} title="쉬기: 점은 남고, 값은 손으로 정한 노드 값 그대로(다시 누르면 타임라인이 다시 움직임)" onClick={() => setTimeline((t) => setWorldLaneOff(t, l.id, !l.off), `${l.off ? '타임라인 레인 켜기' : '타임라인 레인 쉬기'} · ${name}`)}>{l.off ? '켜기' : '쉬기'}</button>
      <button aria-label={`${name} 레인 빼기`} onClick={() => setTimeline((t) => removeWorldLane(t, l.id), `타임라인 레인 빼기 · ${name}`)}>×</button>
    </div>
    <div className="wt-canvas" ref={canvas} style={{ width, height: LANE_H }} role="group" tabIndex={0} aria-label={`${name} 값 레인`} aria-description="누르기 = 점 · 점 끌기 = 옮기기(고른 점은 같이) · Shift+끌기 = 상자로 고르기 · Alt+누르기 = 점 빼기 · 키보드: Insert 또는 N = 재생 막대 자리에 지금 값으로 점 · Ctrl+A 전부 고르기 · Ctrl+C 복사 · Ctrl+V 재생 막대 자리에 붙이기 · Delete 고른 점 빼기(점에 초점을 두면 방향키로 옮김)"
      onKeyDown={laneKeys}
      onPointerDown={(e) => {
        if (e.button !== 0 || e.target !== e.currentTarget && !(e.target instanceof SVGElement)) return
        if (e.shiftKey) { const q = xy(e, e.currentTarget); e.currentTarget.setPointerCapture(e.pointerId); box.current = { x0: q.x, y0: q.y }; setBoxNow({ x0: q.x, y0: q.y, x1: q.x, y1: q.y }); return }
        const q = at(e, e.currentTarget)
        if (setTimeline((t) => setWorldLanePoint(t, l.id, q.beat, q.value, curve), `타임라인 점 · ${name}`)) onSel([q.beat])
      }}
      onPointerMove={(e) => { if (!box.current || !canvas.current) return; const q = xy(e, canvas.current); setBoxNow({ ...box.current, x1: q.x, y1: q.y }) }}
      onPointerUp={() => {
        const b = boxNow; box.current = null; setBoxNow(null); if (!b) return
        const [xa, xb] = [Math.min(b.x0, b.x1), Math.max(b.x0, b.x1)], [ya, yb] = [Math.min(b.y0, b.y1), Math.max(b.y0, b.y1)]
        onSel(l.points.filter((p) => { const x = p.beat * ppb, y = (1 - p.value) * LANE_H; return x >= xa - 6 && x <= xb + 6 && y >= ya - 6 && y <= yb + 6 }).map((p) => p.beat))
      }}>
      <svg width={width} height={LANE_H} aria-hidden="true"><polyline points={line} fill="none" stroke="var(--accent, #ffd84a)" strokeWidth="1.5" opacity={l.off ? 0.35 : 1} strokeDasharray={l.off ? '4 4' : undefined} /></svg>
      {boxNow && <span className="wt-box" aria-hidden="true" style={{ left: Math.min(boxNow.x0, boxNow.x1), top: Math.min(boxNow.y0, boxNow.y1), width: Math.abs(boxNow.x1 - boxNow.x0), height: Math.abs(boxNow.y1 - boxNow.y0) }} />}
      {shown.points.map((q) => <button key={q.beat} className="wt-point" data-beat={q.beat} data-value={q.value} data-curve={q.curve} aria-pressed={shownSel.has(q.beat)} aria-label={`${name} 점 · ${q.beat}박 · ${Math.round((l.min + (l.max - l.min) * q.value) * 1000) / 1000} · ${q.curve === 'hold' ? '계단' : q.curve === 'smooth' ? '부드럽게' : '직선'}`} style={{ left: q.beat * ppb, top: (1 - q.value) * LANE_H }}
        onPointerDown={(e) => {
          if (e.button !== 0) return
          e.stopPropagation()
          if (e.altKey) { remove([q.beat]); return }
          if (e.ctrlKey || e.metaKey || e.shiftKey) { onSel(picked.includes(q.beat) ? picked.filter((b) => b !== q.beat) : [...picked, q.beat]); return }
          if (!picked.includes(q.beat)) onSel([q.beat])
          e.currentTarget.setPointerCapture(e.pointerId); drag.current = { from: q.beat, x: e.clientX, y: e.clientY, dBeat: 0, dValue: 0, moved: false }
        }}
        onPointerMove={(e) => {
          const d = drag.current; if (!d) return
          const raw = (e.clientX - d.x) / ppb, g = grid > 0 ? grid : 1 / 16
          d.dBeat = Math.round(raw / g) * g; d.dValue = -(e.clientY - d.y) / LANE_H; d.moved ||= Math.abs(e.clientX - d.x) + Math.abs(e.clientY - d.y) > 2
          if (d.moved) setGhost({ dBeat: d.dBeat, dValue: d.dValue })
        }}
        onPointerUp={() => { const d = drag.current; drag.current = null; setGhost(null); if (d?.moved && (d.dBeat !== 0 || Math.abs(d.dValue) > 0.004)) move(picked.includes(d.from) ? picked : [d.from], d.dBeat, d.dValue, '타임라인 점 옮기기') }}
        onKeyDown={(e) => {
          if (e.ctrlKey || e.metaKey) return
          const step = e.shiftKey ? 0.01 : 0.05, mine = picked.includes(q.beat) ? picked : [q.beat], g = grid > 0 ? grid : 1 / 16
          if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); remove(mine) }
          else if (e.key === 'ArrowUp' || e.key === 'ArrowDown') { e.preventDefault(); if (mine.length === 1) setTimeline((t) => setWorldLanePoint(t, l.id, q.beat, q.value + (e.key === 'ArrowUp' ? step : -step), q.curve), `타임라인 점 · ${name}`); else move(mine, 0, e.key === 'ArrowUp' ? step : -step, '타임라인 점 옮기기') }
          else if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') { e.preventDefault(); move(mine, e.key === 'ArrowRight' ? g : -g, 0, '타임라인 점 옮기기') }
          else if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); onSel(e.shiftKey ? (picked.includes(q.beat) ? picked.filter((b) => b !== q.beat) : [...picked, q.beat]) : [q.beat]) }
        }} />)}
      <span className="wt-playhead" aria-hidden="true" style={{ left: beat * ppb }} />
    </div>
  </div>
}
