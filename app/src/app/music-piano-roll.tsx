/**
 * MIDI 클립 · 피아노롤(SEQ-TYPES-01). 트랙 줄의 스텝 격자 자리에 들어감(트랙 머리는 그대로).
 * 조작: 빈 칸 누르고 끌기 = 음 그리기(길이) · 음 누르고 끌기 = 옮기기(가로 시간 · 세로 음높이) · 음 오른쪽 끝 끌기 = 늘이기 ·
 *       Shift+누르기 = 여러 개 고르기 · Delete = 지우기 · Ctrl+D = 복제(고른 묶음 길이만큼 뒤로) · Q = Quantize · 방향키 = 옮기기(Shift: 옥타브/마디).
 * 끌기는 놓을 때 한 번만 작품에 넣음(실행 취소 한 칸). 격자(Grid)는 스냅 단위 — Off면 틱 그대로(마이크로 타이밍).
 * 시간 축: 스텝 격자와 같은 비율(16분 = 34px) — 다른 트랙과 같은 시각이 같은 가로 위치.
 */
import { useRef, useState, type KeyboardEvent as ReactKeyboardEvent, type PointerEvent as ReactPointerEvent, type ReactNode } from 'react'
import { MUSIC_PPQ, ticksPerBar, type MusicTrack } from '../model/music.ts'
import type { ClipNote, SeqKind } from '../model/music-seqtypes.ts'
import { addNotes, duplicateNotes, editNotes, putClip, quantizeClip, removeNotes, setClipLength, setSeqKind } from '../model/music-edit-seq.ts'
import { readMidi, writeMidi } from '../loop/midi-file.ts'
import { newMusicId, type MusicApi } from './music-shared.ts'
import './music-piano-roll.css'

const PX_PER_TICK = 34 / 960
const ROW_PX = 12
const GRIDS: [string, number][] = [['1/4', 3840], ['1/8', 1920], ['1/16', 960], ['1/32', 480], ['1/16t', 640], ['Off', 1]]
const NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B']
const pitchName = (p: number): string => `${NAMES[p % 12]}${Math.floor(p / 12) - 1}`
const pos = (tick: number, TICKS_PER_BAR: number): string => { const bar = Math.floor(tick / TICKS_PER_BAR) + 1, beat = Math.floor((tick % TICKS_PER_BAR) / MUSIC_PPQ) + 1, sub = Math.floor((tick % MUSIC_PPQ) / 960) + 1; return `${bar}.${beat}.${sub}` }

/** 트랙 머리에 넣는 종류 고르기 */
export function SeqKindPick({ api, track: t }: { api: MusicApi; track: MusicTrack }) {
  const kind: SeqKind = t.seq ?? 'step'
  return <select className="seq-kind" aria-label={`${t.name} Seq`} title="Seq type: Step / MIDI clip" value={kind}
    onChange={(e) => api.apply((m) => setSeqKind(m, t.id, e.target.value as SeqKind, api.beatsPerBar), `${e.target.value === 'clip' ? 'MIDI clip' : 'Step'} · ${t.name}`)}>
    <option value="step">Step</option><option value="clip">MIDI</option>
  </select>
}

type Drag = { kind: 'draw'; tick: number; pitch: number; end: number } | { kind: 'move' | 'size'; ids: string[]; x0: number; y0: number; dTick: number; dPitch: number }

export function ClipRow({ api, track: t, head }: { api: MusicApi; track: MusicTrack; head: ReactNode }) {
  const TICKS_PER_BAR = ticksPerBar(api.beatsPerBar) // FX-10: 마디 = 작품 박자
  const clip = t.clip
  const [sel, setSel] = useState<string[]>([])
  const [grid, setGrid] = useState(960)
  const [drag, setDrag] = useState<Drag | null>(null)
  const [low, setLow] = useState<number | null>(null)
  const fileRef = useRef<HTMLInputElement>(null)
  const notes = clip?.notes ?? []
  // 음역: 기본 48..71(C3..B4)에 고정 — 그리는 동안 줄이 움직이지 않게. 음이 그 밖에 있을 때만 넓힘 · ▲▼로 옮김
  const lo = low ?? Math.max(0, Math.min(48, ...notes.map((n) => n.pitch)))
  const hi = Math.min(127, Math.max(lo + 23, ...notes.map((n) => n.pitch)))
  const rows = hi - lo + 1
  const width = Math.round((clip?.length ?? TICKS_PER_BAR) * PX_PER_TICK)
  const snap = (tick: number) => (grid <= 1 ? Math.round(tick) : Math.floor(tick / grid) * grid)
  const at = (e: ReactPointerEvent, el: HTMLElement) => { const r = el.getBoundingClientRect(); return { tick: Math.max(0, (e.clientX - r.left) / PX_PER_TICK), pitch: hi - Math.floor((e.clientY - r.top) / ROW_PX) } }
  const shown = notes.map((n) => {
    if (!drag || drag.kind === 'draw' || !drag.ids.includes(n.id)) return n
    return drag.kind === 'move' ? { ...n, tick: Math.max(0, n.tick + drag.dTick), pitch: Math.max(0, Math.min(127, n.pitch + drag.dPitch)) } : { ...n, dur: Math.max(1, n.dur + drag.dTick) }
  })
  if (!clip) return null
  const apply = (f: Parameters<MusicApi['apply']>[0], label: string) => api.apply(f, `${label} · ${t.name}`)
  const span = () => { const s = notes.filter((n) => sel.includes(n.id)); return s.length ? Math.max(...s.map((n) => n.tick + n.dur)) - Math.min(...s.map((n) => n.tick)) : grid }

  const onGridDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (e.button !== 0 || e.target !== e.currentTarget) return
    const p = at(e, e.currentTarget), tick = snap(p.tick)
    e.currentTarget.setPointerCapture(e.pointerId)
    setSel([]); setDrag({ kind: 'draw', tick, pitch: p.pitch, end: tick + (grid <= 1 ? 240 : grid) })
  }
  const onNoteDown = (e: ReactPointerEvent<HTMLButtonElement>, n: ClipNote) => {
    if (e.button !== 0) return
    e.stopPropagation()
    const r = e.currentTarget.getBoundingClientRect(), edge = e.clientX > r.right - 6
    const ids = e.shiftKey ? (sel.includes(n.id) ? sel.filter((x) => x !== n.id) : [...sel, n.id]) : sel.includes(n.id) ? sel : [n.id]
    setSel(ids)
    ;(e.currentTarget.parentElement as HTMLElement).setPointerCapture(e.pointerId)
    setDrag({ kind: edge ? 'size' : 'move', ids, x0: e.clientX, y0: e.clientY, dTick: 0, dPitch: 0 })
  }
  const onMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (!drag) return
    if (drag.kind === 'draw') { const p = at(e, e.currentTarget); setDrag({ ...drag, end: Math.max(drag.tick + 1, grid <= 1 ? Math.round(p.tick) : Math.ceil(p.tick / grid) * grid) }); return }
    const dt = (e.clientX - drag.x0) / PX_PER_TICK, q = grid <= 1 ? Math.round(dt) : Math.round(dt / grid) * grid
    setDrag({ ...drag, dTick: q, dPitch: drag.kind === 'move' ? -Math.round((e.clientY - drag.y0) / ROW_PX) : 0 })
  }
  const onUp = () => {
    const d = drag; setDrag(null)
    if (!d) return
    if (d.kind === 'draw') {
      if (d.pitch < 0 || d.pitch > 127 || d.tick >= clip.length) return
      let ids: string[] = []
      if (apply((m) => { const r = addNotes(m, t.id, [{ tick: d.tick, dur: Math.max(1, d.end - d.tick), pitch: d.pitch, vel: 100 }], newMusicId); ids = r.ids; return r.music }, `음 ${pitchName(d.pitch)}`)) setSel(ids)
      return
    }
    if (!d.dTick && !d.dPitch) return
    apply((m) => editNotes(m, t.id, d.ids, d.kind === 'move' ? { dTick: d.dTick, dPitch: d.dPitch } : { dDur: d.dTick }), d.kind === 'move' ? 'Move' : 'Length')
  }
  const onKey = (e: ReactKeyboardEvent) => {
    if ((e.target as HTMLElement).tagName === 'INPUT' || (e.target as HTMLElement).tagName === 'SELECT') return
    const ids = sel.length ? sel : []
    if ((e.key === 'Delete' || e.key === 'Backspace') && ids.length) { e.preventDefault(); if (apply((m) => removeNotes(m, t.id, ids), 'Delete')) setSel([]) }
    else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'd' && ids.length) { e.preventDefault(); let nid: string[] = []; if (apply((m) => { const r = duplicateNotes(m, t.id, ids, span(), newMusicId); nid = r.ids; return r.music }, 'Duplicate')) setSel(nid) }
    else if ((e.key === 'Insert' || (e.key.toLowerCase() === 'n' && !e.ctrlKey && !e.metaKey))) {
      // CW-906: 칸을 끌어 그리기의 키보드 대안 — 고른 음 바로 뒤(없으면 0틱)에 같은 높이(없으면 음역 가운데) 한 칸 길이 음 더하기
      e.preventDefault()
      const last = notes.filter((n) => ids.includes(n.id)).sort((x, y) => (x.tick + x.dur) - (y.tick + y.dur)).at(-1)
      const len = Math.max(1, grid <= 1 ? 240 : grid), tick = last ? last.tick + last.dur : 0, pitch = last ? last.pitch : Math.round((lo + hi) / 2)
      if (tick + len <= clip.length) { let nid: string[] = []; if (apply((m) => { const r = addNotes(m, t.id, [{ tick, dur: len, pitch, vel: 100 }], newMusicId); nid = r.ids; return r.music }, `음 ${pitchName(pitch)}`)) setSel(nid) }
    }
    else if (e.key.toLowerCase() === 'q' && !e.ctrlKey && !e.metaKey) { e.preventDefault(); apply((m) => quantizeClip(m, t.id, Math.max(1, grid), 1, false, ids.length ? ids : undefined), 'Quantize') }
    else if (ids.length && ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.key)) {
      e.preventDefault()
      const v = e.key === 'ArrowUp' ? 1 : e.key === 'ArrowDown' ? -1 : 0, h = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0
      apply((m) => editNotes(m, t.id, ids, { dPitch: v * (e.shiftKey ? 12 : 1), dTick: h * (e.shiftKey ? TICKS_PER_BAR : Math.max(1, grid)) }), 'Move')
    }
  }
  const one = sel.length ? notes.find((n) => n.id === sel[0]) : undefined
  const importMid = async (f: File) => {
    try {
      const r = readMidi(new Uint8Array(await f.arrayBuffer()), newMusicId)
      if (apply((m) => putClip(m, t.id, r.clip), `MIDI import ${f.name}`)) api.notify(`MIDI ${r.clip.notes.length} notes${r.dropped ? ` · ${r.dropped} dropped` : ''}${r.bpm ? ` · file BPM ${r.bpm}` : ''}`)
    } catch (err) { api.notify(`MIDI import: ${err instanceof Error ? err.message : String(err)}`) }
  }
  const exportMid = () => {
    const bytes = writeMidi(clip, api.music.bpm)
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([bytes as BlobPart], { type: 'audio/midi' })); a.download = `${t.name || 'clip'}.mid`; document.body.appendChild(a); a.click(); a.remove()
  }
  return (
    <div className="music-row seq-row clip-row" data-track={t.id} data-color={t.color} data-muted={t.mute || undefined}>
      <div className="seq-headcol">
        {head}
        <div className="clip-tools" role="toolbar" aria-label={`${t.name} MIDI`}>
          <label title="Snap">Grid <select aria-label={`${t.name} Grid`} value={grid} onChange={(e) => setGrid(Number(e.target.value))}>{GRIDS.map(([n, v]) => <option key={n} value={v}>{n}</option>)}</select></label>
          <label title="Clip length (bars)">Bars <input type="number" aria-label={`${t.name} 클립 마디`} min={1} max={64} value={Math.round(clip.length / TICKS_PER_BAR) || 1} onChange={(e) => { const v = Math.round(Number(e.target.value)); if (v >= 1 && v <= 64) apply((m) => setClipLength(m, t.id, v * TICKS_PER_BAR), `Bars ${v}`) }} /></label>
          <button aria-label={`${t.name} Quantize`} title="Q" onClick={() => apply((m) => quantizeClip(m, t.id, Math.max(1, grid), 1, false, sel.length ? sel : undefined), 'Quantize')}>Q</button>
          <button aria-label={`${t.name} 음 복제`} title="Ctrl+D" disabled={!sel.length} onClick={() => { let nid: string[] = []; if (apply((m) => { const r = duplicateNotes(m, t.id, sel, span(), newMusicId); nid = r.ids; return r.music }, 'Duplicate')) setSel(nid) }}>Dup</button>
          <button aria-label={`${t.name} 음 지우기`} title="Delete" disabled={!sel.length} onClick={() => { if (apply((m) => removeNotes(m, t.id, sel), 'Delete')) setSel([]) }}>Del</button>
          <label title="Velocity (selected)">Vel <input type="number" aria-label={`${t.name} Velocity`} min={1} max={127} disabled={!one} value={one?.vel ?? 100} onChange={(e) => { const v = Math.round(Number(e.target.value)); if (v >= 1 && v <= 127) apply((m) => editNotes(m, t.id, sel, { vel: v }), `Vel ${v}`) }} /></label>
          <button aria-label={`${t.name} 음역 위`} title="Octave up" onClick={() => setLow(Math.min(104, lo + 12))}>▲</button>
          <button aria-label={`${t.name} 음역 아래`} title="Octave down" onClick={() => setLow(Math.max(0, lo - 12))}>▼</button>
          <button aria-label={`${t.name} MIDI 가져오기`} onClick={() => fileRef.current?.click()}>Import</button>
          <button aria-label={`${t.name} MIDI 내보내기`} onClick={exportMid}>Export</button>
          <input ref={fileRef} type="file" accept=".mid,.midi,audio/midi" hidden aria-label={`${t.name} MIDI 파일`} onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) void importMid(f) }} />
        </div>
      </div>
      <div className="clip-roll" role="group" aria-label={`${t.name} 피아노롤`} aria-description="Insert/N = 음 더하기 · 방향키 = 옮기기(Shift = 옥타브·마디) · Delete · Q · Ctrl+D" tabIndex={0} onKeyDown={onKey}>
        <div className="clip-keys" aria-hidden="true" style={{ height: rows * ROW_PX }}>
          {Array.from({ length: rows }, (_, i) => { const p = hi - i; return <div key={p} className="clip-key" data-black={[1, 3, 6, 8, 10].includes(p % 12) || undefined} style={{ height: ROW_PX }}>{p % 12 === 0 ? pitchName(p) : ''}</div> })}
        </div>
        <div className="clip-grid" data-clip-grid style={{ width, height: rows * ROW_PX, backgroundSize: `${Math.max(4, grid * PX_PER_TICK)}px ${ROW_PX}px, ${MUSIC_PPQ * PX_PER_TICK}px 100%, ${TICKS_PER_BAR * PX_PER_TICK}px 100%` }}
          onPointerDown={onGridDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={() => setDrag(null)}>
          {shown.map((n) => n.pitch >= lo && n.pitch <= hi && (
            <button key={n.id} className="clip-note" data-note={n.id} data-sel={sel.includes(n.id) || undefined} aria-pressed={sel.includes(n.id)}
              aria-label={`${pitchName(n.pitch)} · ${pos(n.tick, TICKS_PER_BAR)} · ${n.dur} ticks · vel ${n.vel}`}
              style={{ left: n.tick * PX_PER_TICK, top: (hi - n.pitch) * ROW_PX, width: Math.max(4, n.dur * PX_PER_TICK), height: ROW_PX - 1, opacity: 0.45 + 0.55 * (n.vel / 127) }}
              onPointerDown={(e) => onNoteDown(e, n)} />
          ))}
          {drag?.kind === 'draw' && <div className="clip-note clip-ghost" aria-hidden="true" style={{ left: drag.tick * PX_PER_TICK, top: (hi - drag.pitch) * ROW_PX, width: Math.max(4, (drag.end - drag.tick) * PX_PER_TICK), height: ROW_PX - 1 }} />}
        </div>
        <span className="clip-count" aria-live="polite">{notes.length} notes{sel.length ? ` · ${sel.length} sel` : ''}</span>
      </div>
    </div>
  )
}
