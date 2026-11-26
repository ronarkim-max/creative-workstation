/**
 * 음악 편집(MUSIC-V1 · 기본 명세 3절). 한 종류의 스텝 그리드: 트랙 추가 → 악기 → 스텝 클릭 → 재생. 같은 작품·같은 실행 취소.
 * 그리드: 클릭/Space 켬↔끔 · Alt+클릭 또는 A 강세 · 드래그 칠하기(실행 취소 한 칸) · Shift+클릭/Shift+방향키 범위 · 방향키 이동 · Delete 지우기 · [ ] 밀기 · Ctrl+C/V 고른 속성만.
 * 입력 칸에 포커스가 있으면 전역 단축키가 가로채지 않는다(입력이 먼저). Ctrl+Z는 앱의 실행 취소(같은 저장소)로 간다.
 */
import { CARDINAL_DEFAULT_PATCH } from '../model/music-cardinal.ts'
import { loadCardinal } from './cardinal-wasm-load.ts'
import { PD_DEFAULT_PATCH } from '../model/music-pd.ts'
import { loadPd } from './pd-wasm-load.ts'
import { PdPanel } from './pd-panel.tsx'
import { AskAIButton } from './ai-collab-host.tsx'
import { aiCollabBus } from './ai-collab-bus.ts'
import { musicStepsContext } from '../loop/ai-collab.ts'
import { useEffect, useMemo, useRef, useState, useSyncExternalStore, type KeyboardEvent as ReactKeyboardEvent, type PointerEvent as ReactPointerEvent } from 'react'
import type { DocumentStore } from '../model/history.ts'
import { TRACK_DIVS, ticksPerBar, type ArrLoop, type MusicSection, type MusicTrack, type StepState, type TrackDiv } from '../model/music.ts'
import {
  TRACK_PRESETS, addTrack, clearSteps, copyAttrs, cycleAccent, duplicateTrack, invertSteps, moveTrack, paintSteps, pasteAttrs, removeTrack, rotateSteps,
  setDiv, setLength, toggleStep, updateTrack, type StepAttr, type StepClip, type TrackPreset,
} from '../model/music-edit.ts'
import { moduleDef } from '../model/music-modules.ts'
import { MUSIC_EXAMPLES, musicExample, type MusicExampleId } from '../model/music-examples.ts'
import { musicBeatsPerBar, musicOrEmpty } from '../model/timeline.ts'
import { playMusicOf } from '../loop/play-music.ts'
import { worldLoop, worldLoopOps } from '../model/world-loop.ts'
import { renderMusic } from '../loop/music-render.ts'
import { stereoWav, WAV_DITHER_SEED, WAV_FORMATS } from '../loop/music-wav.ts'
import { transaction } from './editing.ts'
import { sampleWhy, sessionSamples, useSampleRestore } from './music-sample-store.ts'
import { fmtDb, measureLoudness } from '../loop/loudness.ts'
import { musicTransport, newMusicId, type MusicApi } from './music-shared.ts'
import { blendLinkRun } from './blend-link-run.ts' // #112: 3D 계산 값이 움직이는 연주 값(작품은 그대로)을 엔진에 보낼 사본에 입힘
import { StepDetail } from './music-detail.tsx'
import { ChainPanel } from './music-chain.tsx'
import { RackView } from './music-rack.tsx'
import { SeqRow } from './music-seq.tsx'
import { ArrangeView } from './music-arrange.tsx' // ARRANGE-01
import { arrangeView } from './arrange-view-state.ts'
import { arrangementEnd, barBeat, lensIn, lensOut, playingAt } from '../model/music-arrange.ts'
import { ClipRow, SeqKindPick } from './music-piano-roll.tsx' // SEQ-TYPES-01
import { SeqExtras } from './music-seq-extras.tsx'
import { seqOutRun } from './seq-out-run.ts'
import { paintPlayheads } from './music-seq-view.ts'
import { defaultRack } from '../model/music-rack.ts'
import './music.css'
import './ui-v3.css'
import { ArrowDown, ArrowUp, Copy, Download, FlipHorizontal2, Play, Plus, Redo2, Square, Trash2, Undo2, X } from 'lucide-react'
import { MoreMenu } from './more-menu.tsx'
import { MasterGraph, TrackMeter } from './rack-graphs.tsx'

export interface Sel { track: string; idx: number[]; anchor: number }

export function MusicEditor({ store, onClose }: { store: DocumentStore; onClose: () => void }) {
  const snap = useSyncExternalStore(store.subscribe, store.getSnapshot)
  const stored = snap.document.music
  // 재생은 작품 시간축의 템포 지도로(CW-302 S2 — 템포 하나). 시간축이 없으면 music 그대로(옛 작품). 빈 음악도 작품 템포로 시작
  const timeline = snap.document.timeline
  const raw = useMemo(() => musicOrEmpty({ music: stored, timeline }), [stored, timeline])
  const playMusic = useMemo(() => playMusicOf({ music: stored, timeline }), [stored, timeline]) // 템포 지도 + ART-TIDEWELL-01 고리 5 Pd 레인(loop/play-music.ts — 월드 시계와 같은 식)
  // ARRANGE-01: 편곡에서 고른 클립이 자기 내용을 가지면, 아래 편집 칸은 그 내용을 트랙 패턴 자리에 끼운 '보는 음악'을 고친다(렌즈 — model/music-arrange.ts). 재생·내보내기는 늘 진짜 음악(raw)
  const arr = useSyncExternalStore(arrangeView.subscribe, arrangeView.get), lens = arr.sel
  const music = useMemo(() => lensIn(raw, lens), [raw, lens])
  const busy = !!snap.gesture
  const [note, setNote] = useState('')
  const [sel, setSel] = useState<Sel | null>(null)
  const [focusTrack, setFocusTrack] = useState<string | null>(null)
  const [preset, setPreset] = useState<TrackPreset>('kick')
  const [more, setMore] = useState(false) // UX-R5-02 ⋯ 칸
  const [example, setExample] = useState<MusicExampleId>('basic')
  const bpb = musicBeatsPerBar(snap.document), TPB = ticksPerBar(bpb) // FX-10: 마디 번호·마디 수는 작품 박자(월드 타임라인과 같은 마디)
  const fromBar = Math.floor(arr.pos / TPB) + 1, setFromBar = (v: number) => arrangeView.setPos((v - 1) * TPB) // 재생·내보내기 시작 마디 = 편곡의 재생 위치(보기 상태 — 작품에 저장 안 함)
  const [wavFormat, setWavFormat] = useState(WAV_FORMATS[0]!.id) // WAV 내보내기 형식(내보내기 설정 — 작품에 저장 안 함)
  const [clip, setClip] = useState<StepClip | null>(null)
  const [rackOf, setRackOf] = useState<string | null>(null) // 랙을 연 트랙(보기 상태)
  const [attrs, setAttrs] = useState<StepAttr[]>(['offset', 'velocity'])
  const transport = useSyncExternalStore((f) => musicTransport.subscribe(f), () => musicTransport.state)
  const report = useSyncExternalStore((f) => musicTransport.subscribe(f), () => musicTransport.report)
  const notify = (t: string) => setNote(t)
  useSampleRestore(raw, notify) // FX-05: 가져온 WAV는 앱 관리 사본에서 저절로 다시 연결

  const apply = (f: (m: MusicSection) => MusicSection, label: string, whole = false): boolean => {
    if (store.getSnapshot().gesture) return false
    let next: MusicSection
    try { const r0 = musicOrEmpty(store.getSnapshot().document); next = whole ? f(r0) : lensOut(f(lensIn(r0, lens)), r0, lens) } catch (e) { notify(e instanceof Error ? e.message : String(e)); return false }
    const r = store.dispatch(transaction([{ type: 'music.set', args: { music: next } }], label))
    if (!r.ok) { notify(r.error.message); return false }
    return true
  }
  const api: MusicApi = { music, apply, notify, busy, beatsPerBar: bpb }
  // STIME-01: 되풀이 구간은 작품에 하나 — 편곡이 타임라인 구간도 보이고 고침(model/world-loop.ts · 한 거래 = 실행 취소 한 칸)
  const setWorldLoop = (l: ArrLoop | null, label: string): boolean => {
    if (store.getSnapshot().gesture) return false
    const ops = worldLoopOps(store.getSnapshot().document, l, 'music'); if (!ops.length) return true
    const r = store.dispatch(transaction(ops, label)); if (!r.ok) notify(r.error.message); return r.ok
  }
  const arrApi: MusicApi = { music: raw, apply: (f, label) => apply(f, label, true), notify, busy, loop: { now: worldLoop(snap.document), set: setWorldLoop }, beatsPerBar: bpb } // 편곡(클립 놓기)은 진짜 음악을 바로

  // 작품이 바뀌면(편집·실행 취소·파일 열기) 재생 계획을 경계 뒤에서 다시
  useEffect(() => { musicTransport.update(blendLinkRun.perform(playMusic)); seqOutRun.setMusic(playMusic) }, [playMusic]) // 없는 샘플은 트랙 머리에 표시(trackProblems)

  // 재생 위치 표시: 다시 그리지 않고 속성만(화면이 느려도 소리는 오디오 시계) — 트랙마다 들리는 스텝(music-seq.tsx)
  const gridRef = useRef<HTMLDivElement>(null)
  useEffect(() => {
    let raf = 0
    const tick = () => {
      const g = gridRef.current
      if (g) paintPlayheads(g, music.tracks, musicTransport.state === 'playing' ? musicTransport.heardTick() : null, (t, tick) => { const rt = raw.tracks.find((x) => x.id === t.id); if (!rt || rt.arr === undefined) return tick; const p = playingAt(rt, tick), mine = lens?.track === t.id ? lens.clip : null; return p && (mine ? p.clip?.id === mine : !(p.clip?.steps || p.clip?.midi)) ? p.local : null })
      raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [music, raw, lens])

  // ---------------------------------------------------- 칠하기(몸짓 하나 = 실행 취소 한 칸)
  const paint = useRef<{ track: string; state: StepState; cells: Set<number>; base: MusicSection; rawBase: MusicSection } | null>(null)
  const onCellDown = (e: ReactPointerEvent, t: MusicTrack, i: number) => {
    if (busy || e.button !== 0) return
    if (e.shiftKey && sel?.track === t.id) { const a = sel.anchor, lo = Math.min(a, i), hi = Math.max(a, i); setSel({ track: t.id, idx: range(lo, hi), anchor: a }); return }
    setSel({ track: t.id, idx: [i], anchor: i }); setFocusTrack(t.id)
    const s = t.steps[i]!
    const state: StepState = e.altKey ? (s.state === 'accent' ? 'on' : 'accent') : s.state === 'off' ? 'on' : 'off'
    const rawBase = musicOrEmpty(store.getSnapshot().document), base = lensIn(rawBase, lens)
    if (!store.beginGesture('music-paint', `스텝 칠하기 · ${t.name}`).ok) return
    paint.current = { track: t.id, state, cells: new Set([i]), base, rawBase }
    store.updateGesture(transaction([{ type: 'music.set', args: { music: lensOut(paintSteps(base, t.id, [i], state), rawBase, lens) } }], `스텝 칠하기 · ${t.name}`))
    ;(e.currentTarget as HTMLElement).releasePointerCapture?.(e.pointerId)
  }
  const onCellEnter = (t: MusicTrack, i: number) => {
    const p = paint.current
    if (!p || p.track !== t.id || p.cells.has(i)) return
    p.cells.add(i)
    store.updateGesture(transaction([{ type: 'music.set', args: { music: lensOut(paintSteps(p.base, p.track, [...p.cells], p.state), p.rawBase, lens) } }], '스텝 칠하기'))
    setSel({ track: t.id, idx: [...p.cells].sort((a, b) => a - b), anchor: [...p.cells][0]! })
  }
  useEffect(() => {
    const up = () => { if (paint.current) { paint.current = null; store.commitGesture() } }
    window.addEventListener('pointerup', up); window.addEventListener('pointercancel', up)
    return () => { window.removeEventListener('pointerup', up); window.removeEventListener('pointercancel', up) }
  }, [store])

  // ---------------------------------------------------- 키보드
  const focusCell = (track: string, i: number) => gridRef.current?.querySelector<HTMLElement>(`[data-track="${CSS.escape(track)}"] [data-step="${i}"]`)?.focus()
  const onCellKey = (e: ReactKeyboardEvent, t: MusicTrack, i: number) => {
    const ti = music.tracks.findIndex((x) => x.id === t.id)
    const move = (track: MusicTrack, j: number, extend: boolean) => {
      const k = Math.max(0, Math.min(track.length - 1, j))
      if (extend && sel?.track === track.id) setSel({ track: track.id, idx: range(Math.min(sel.anchor, k), Math.max(sel.anchor, k)), anchor: sel.anchor })
      else setSel({ track: track.id, idx: [k], anchor: k })
      setFocusTrack(track.id); focusCell(track.id, k)
    }
    const handled = () => { e.preventDefault(); e.stopPropagation() }
    const idx = sel?.track === t.id ? sel.idx : [i]
    if (e.key === 'ArrowRight') { handled(); move(t, i + 1, e.shiftKey) }
    else if (e.key === 'ArrowLeft') { handled(); move(t, i - 1, e.shiftKey) }
    else if (e.key === 'ArrowDown' && ti + 1 < music.tracks.length) { handled(); move(music.tracks[ti + 1]!, i, false) }
    else if (e.key === 'ArrowUp' && ti > 0) { handled(); move(music.tracks[ti - 1]!, i, false) }
    else if (e.key === ' ' || e.key === 'Enter') { handled(); apply((m) => toggleStep(m, t.id, i), `스텝 ${i + 1} 켜기/끄기 · ${t.name}`) }
    else if (!e.ctrlKey && !e.metaKey && (e.key === 'a' || e.key === 'A')) { handled(); apply((m) => cycleAccent(m, t.id, i), `강세 · ${t.name} ${i + 1}`) }
    else if (e.key === 'Delete' || e.key === 'Backspace') { handled(); apply((m) => clearSteps(m, t.id, idx), `스텝 지우기 · ${t.name}`) }
    else if (e.key === '[' || e.key === ']') { handled(); apply((m) => rotateSteps(m, t.id, e.key === ']' ? 1 : -1), `밀기 · ${t.name}`) }
    else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'c') { handled(); doCopy(t.id, idx) }
    else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'v') { handled(); doPaste(t.id, Math.min(...idx)) }
    else if (e.key === 'Escape') { handled(); setSel(null) }
    else if (!e.ctrlKey && !e.metaKey && !e.altKey && e.key.length === 1) e.preventDefault() // 앱 단축키(C 잡기·L 라이브러리)가 음악 편집 안에서 일어나지 않게
  }
  const doCopy = (track: string, idx: number[]) => { try { const c = copyAttrs(music, track, idx, attrs); setClip(c); notify(`복사 · ${idx.length}칸 · ${attrs.length}가지 속성`) } catch (e) { notify(String(e)) } }
  const doPaste = (track: string, at: number) => {
    if (!clip) { notify('먼저 복사하세요'); return }
    let info = { applied: 0, dropped: 0, locksDropped: 0 }
    const ok = apply((m) => { const r = pasteAttrs(m, clip, track, at); info = r; return r.music }, `속성 붙여넣기 · ${clip.attrs.join(',')}`)
    if (ok) notify(`붙여넣음 ${info.applied}칸${info.dropped ? ` · 길이 밖 ${info.dropped}칸 버림` : ''}${info.locksDropped ? ` · 같은 모듈이 없어 락 ${info.locksDropped}개 빠짐` : ''}`)
  }

  const exportWav = async () => {
    if (playMusic.tracks.some((t) => t.cardinal)) await loadCardinal() // CARDINAL-WASM-01: 카디널 트랙은 같은 wasm으로 그림
    if (playMusic.tracks.some((t) => t.pd)) await loadPd() // PD-LITE-01: Pd 트랙도 같은 wasm으로 그림
    // ARRANGE-01: 편곡한 작품은 시작 마디부터 편곡 끝(마디로 올림)까지 통째로 · 되풀이 구간은 따르지 않음(곧게 그림). 편곡 전 작품은 지금처럼 Bars 마디
    const endTick = arrangementEnd(raw), fromTick = (fromBar - 1) * TPB
    const range = endTick !== null && endTick > fromTick ? { from: fromTick, to: Math.ceil(endTick / TPB) * TPB } : null
    const r = renderMusic(playMusic, { sampleRate: 48000, tail: 0, ticksPerBar: TPB, ...(range ? { range } : { fromBar: fromBar - 1 }) })
    const fmt = WAV_FORMATS.find((f) => f.id === wavFormat) ?? WAV_FORMATS[0]!
    const w = stereoWav(r.L, r.R, r.sampleRate, fmt.format)
    download(new Blob([w.bytes as unknown as BlobPart], { type: 'audio/wav' }), `${snap.document.name || '음악'}.wav`)
    download(new Blob([JSON.stringify({ bpm: music.bpm, sampleRate: r.sampleRate, frames: r.frames, wav: { ...fmt.format, seed: fmt.format.dither ? (fmt.format.seed ?? WAV_DITHER_SEED) : undefined }, plan: r.plan, applied: r.applied, stats: r.stats }, null, 1)], { type: 'application/json' }), `${snap.document.name || '음악'}.events.json`)
    const lu = measureLoudness([r.L, r.R], r.sampleRate)
    notify(`WAV 내보냄 · ${fmt.label} · ${fromBar}마디부터 ${range ? (range.to - range.from) / TPB : music.bars}마디${bpb !== 4 ? `(${bpb}박 마디)` : ''}${range ? '(편곡 끝까지)' : ''} ${(r.frames / r.sampleRate).toFixed(2)}초 · 음 ${r.applied.length}개 · 통합 ${fmtDb(lu.integrated)} LUFS · 트루피크 ${fmtDb(lu.truePeakDb)} dBTP(근사)${r.stats.clipped ? ` · 클립 ${r.stats.clipped}` : ''}${w.clipped ? ` · 넘친 샘플 ${w.clipped}` : ''}${r.missingSamples.length ? ` · 없는 샘플 ${r.missingSamples.length}개(소리 없음)` : ''}`)
  }
  const play = async () => { if (!music.tracks.length) { notify('트랙을 먼저 더하세요'); return } await musicTransport.play(blendLinkRun.perform(playMusic), arrangeView.get().pos); if (musicTransport.state === 'failed') notify(musicTransport.error) }

  const trackProblems = (t: MusicTrack): string[] => {
    const out: string[] = []
    if (t.rack) { if (!t.rack.cables.some((c) => t.rack!.modules.find((m) => m.id === c.to.m)?.type === 'out')) out.push('랙의 트랙 출력에 케이블이 없어 소리가 나지 않아요'); return out }
    const inst = t.chain.find((m) => moduleDef(m.type)?.role === 'inst')
    // PD-NOINST-01(PC 11-25): Pd 패치가 있는 트랙은 Pd가 소리를 냄(체인 음원 없어도) — '소리 안 남' 경고를 내지 않음
    if (!inst && !t.pd?.patch) out.push('음원이 없어 소리가 나지 않아요')
    else if (inst?.bypass) out.push('음원이 바이패스되어 소리가 나지 않아요')
    if (inst?.type === 'sampler') {
      const a = music.assets.find((x) => x.id === inst.sample)
      if (!a) out.push('샘플이 비었어요')
      else if (a.kind === 'file' && !sessionSamples.has(a.file!.sha256)) out.push(`샘플 파일 없음: ${a.file!.name}${sampleWhy.has(a.file!.sha256) ? ` (${sampleWhy.get(a.file!.sha256)})` : ''} — 체인에서 다시 연결`)
      if ((inst.params.end ?? 1) <= (inst.params.start ?? 0)) out.push('샘플 시작이 끝보다 뒤라 소리가 없어요')
    }
    for (const s of t.steps) for (const l of s.locks ?? []) if (!t.chain.some((m) => m.id === l.module)) { out.push('락의 대상 모듈이 없어요(지워짐) — 그 락은 쉬어요'); return out }
    return out
  }

  const lensTrack = lens ? raw.tracks.find((t) => t.id === lens.track) : undefined, lensC = lensTrack?.arr?.find((c) => c.id === lens!.clip)
  const lensInfo = lensTrack && lensC && (lensC.steps || lensC.midi) ? { name: lensTrack.name, span: `${barBeat(lensC.start, bpb)}–${barBeat(lensC.start + lensC.length, bpb)}` } : null
  const selTrack = sel ? music.tracks.find((t) => t.id === sel.track) ?? null : null
  // AI-COLLAB-01: 고른 스텝이 Ctrl+I의 대상(지금 초점)
  useEffect(() => { aiCollabBus.setFocus('music-steps', sel ? (doc) => musicStepsContext(doc, sel.track, sel.idx) : null) }, [sel])
  const chainTrack = music.tracks.find((t) => t.id === (focusTrack ?? sel?.track)) ?? music.tracks[0] ?? null

  return (
    <div className="music-shell" role="region" aria-label="음악 편집" onKeyDown={(e) => { if (e.key === 'Enter' && e.target instanceof HTMLInputElement && (e.target.type === 'number' || e.target.type === 'text')) { e.target.blur(); return } if (e.key === 'Escape' && !(e.target instanceof HTMLElement && e.target.matches('input,select,textarea'))) { e.stopPropagation(); onClose() } }}>
      <div className="music-bar" role="toolbar" aria-label="음악 재생" onContextMenu={(e) => { if (e.target instanceof HTMLInputElement || e.target instanceof HTMLSelectElement) return; e.preventDefault(); setMore(true) }}>
        {/* UX-R5-02: 늘 보이는 것 = 재생 · BPM · 실행 취소 · 트랙 더하기 · 상태 · 미터. 나머지(길이·시작·Fill·예시·WAV·볼륨)는 ⋯(또는 이 줄 우클릭) */}
        <div className="mb-group" role="group" aria-label="재생 묶음">
        {transport === 'playing' ? <button onClick={() => musicTransport.stop()} aria-label="정지" className="mb-play" title="정지"><Square aria-hidden="true" size={13} strokeWidth={2} fill="currentColor" /></button> : <button onClick={() => void play()} aria-label="재생" className="mb-play" title="재생" disabled={transport === 'starting'}><Play aria-hidden="true" size={13} strokeWidth={2} fill="currentColor" /></button>}
        <label>BPM <input type="number" aria-label="BPM" min={20} max={400} step={1} value={music.bpm} onChange={(e) => { const v = Number(e.target.value); if (v >= 20 && v <= 400) apply((m) => ({ ...m, bpm: v }), `BPM ${v}`) }} /></label>
        </div>
        <div className="mb-group" role="group" aria-label="편집 묶음">
        <button onClick={() => store.undo()} disabled={!snap.canUndo || busy} aria-label="음악 실행 취소" title={`실행 취소${snap.undoLabels[0] ? ` · ${snap.undoLabels[0]}` : ''}`}><Undo2 aria-hidden="true" size={14} strokeWidth={1.7} /></button>
        <button onClick={() => store.redo()} disabled={!snap.canRedo || busy} aria-label="음악 다시 실행" title="다시 실행"><Redo2 aria-hidden="true" size={14} strokeWidth={1.7} /></button>
        </div>
        <div className="mb-group mb-add" role="group" aria-label="트랙 묶음">
        <select aria-label="새 트랙 종류" value={preset} onChange={(e) => setPreset(e.target.value as TrackPreset)}>{TRACK_PRESETS.map((p) => <option key={p.id} value={p.id}>{p.label}</option>)}</select>
        <button onClick={() => { let id = ''; if (apply((m) => { const r = addTrack(m, preset, newMusicId); id = r.trackId; return r.music }, `트랙 더하기 · ${preset}`)) { setFocusTrack(id); setSel(null) } }} aria-label="트랙 추가" title="이 종류로 트랙 더하기"><Plus aria-hidden="true" size={14} strokeWidth={1.8} /></button>
        </div>
        <div className="mb-group mb-monitor" role="group" aria-label="모니터 묶음">
        <span className="music-status" aria-live="polite">{transport === 'playing' ? '재생 중' : transport === 'failed' ? '소리를 못 켬' : '멈춤'}{report ? ` · 보이스 ${report.voices} · 놓침 ${report.missed}${report.clipped ? ` · 클립 ${report.clipped}` : ''}` : ''}</span>
        <MasterGraph />{report?.master && <span className="music-meter" aria-label="마스터 계량" title="단기 LUFS(3초) · 최근 트루피크(4배 보간) · 리미터 이득 — BS.1770 원문 대조 전 근사">LUFS {fmtDb(report.master.lufsS)} · TP {fmtDb(report.master.tpDb)}{report.master.grDb < -0.05 ? ` · GR ${fmtDb(report.master.grDb)}` : ''}</span>}
        </div>
        <MoreMenu label="음악 더 보기" open={more} setOpen={setMore}>
          <div className="more-row" role="group" aria-label="길이 묶음">
        <label title="루프·내보내기 길이(마디)">Bars <input type="number" aria-label="마디 수" min={1} max={64} value={music.bars} onChange={(e) => { const v = Math.round(Number(e.target.value)); if (v >= 1 && v <= 64) apply((m) => ({ ...m, bars: v }), `마디 ${v}`) }} /></label>
        <label title="재생·내보내기를 시작할 마디(그 앞에서 시작해 이어지는 음·락은 이 위치에서 다시 — 딜레이·리버브 꼬리는 없음)">From <input type="number" aria-label="시작 마디" min={1} max={999} value={fromBar} onChange={(e) => { const v = Math.round(Number(e.target.value)); if (v >= 1 && v <= 999) setFromBar(v) }} /></label>
        <label title="조건이 Fill인 스텝을 켬(연주 상태 — 작품에 저장 안 됨). 다음 회차부터 적용"><input type="checkbox" aria-label="Fill" checked={musicTransport.fill} onChange={(e) => musicTransport.setFill(e.target.checked)} />Fill</label>
          </div>
          <div className="more-row" role="group" aria-label="예시 묶음">
        <select aria-label="예시" value={example} onChange={(e) => setExample(e.target.value as MusicExampleId)}>{MUSIC_EXAMPLES.map((x) => <option key={x.id} value={x.id}>{x.label}</option>)}</select>
        <button onClick={() => apply(() => musicExample(example, newMusicId), `예시 ${music.tracks.length ? '로 바꾸기' : '넣기'} · ${MUSIC_EXAMPLES.find((x) => x.id === example)!.label}`)} title="지금 음악을 이 예시로 바꿈(실행 취소로 되돌림)">{music.tracks.length ? '예시로 바꾸기' : '예시 넣기'}</button>
          </div>
          <div className="more-row" role="group" aria-label="내보내기 묶음">
        <button onClick={exportWav} disabled={!music.tracks.length} aria-label="WAV 내보내기"><Download aria-hidden="true" size={13} strokeWidth={1.7} /> WAV</button>
        <select aria-label="WAV 형식" title="내보내기 형식(작품에 저장 안 됨). 정수로 줄일 때만 마지막에 한 번 TPDF 디더(시드 고정 — 같은 작품은 같은 파일)" value={wavFormat} onChange={(e) => setWavFormat(e.target.value)}>{WAV_FORMATS.map((f) => <option key={f.id} value={f.id}>{f.label}</option>)}</select>
          </div>
          <div className="more-row" role="group" aria-label="듣기 묶음">
        <label title="듣기 볼륨(작품에 저장 안 됨)">Vol <input type="range" aria-label="음악 볼륨" min={0} max={0.5} step={0.01} value={musicTransport.vol} onChange={(e) => musicTransport.setVolume(Number(e.target.value))} /></label>
          </div>
        </MoreMenu>
        <button className="music-close" onClick={onClose} aria-label="음악 편집 닫기" title="닫기"><X aria-hidden="true" size={15} strokeWidth={1.7} /></button>
      </div>
      {note && <div className="music-note" role="status">{note}</div>}
      {rackOf && music.tracks.find((t) => t.id === rackOf)?.rack ? <RackView api={api} store={store} track={music.tracks.find((t) => t.id === rackOf)!} onClose={() => setRackOf(null)} /> :
      <div className="music-body">
        <div className="music-main">
        <ArrangeView api={arrApi} onSeek={(tick) => { if (musicTransport.state === 'playing') void musicTransport.play(blendLinkRun.perform(playMusic), tick) }} />
        <div className="music-grid" ref={gridRef} aria-label="스텝 그리드">
          {lensInfo && <p className="arr-detail" role="status" data-testid="arr-detail">클립 내용 편집 · <b>{lensInfo.name}</b> {lensInfo.span} — 아래 {lensInfo.name} 줄은 이 클립의 내용이에요(다른 클립·기본 패턴은 그대로) <button className="link" onClick={() => arrangeView.select(null)}>기본 패턴 보기</button></p>}
          {music.tracks.length > 0 && <p className="seq-legend" aria-label="스텝 기호 설명"><span><b className="lg-on" />On</span><span><b className="lg-acc" />Accent</span><span title="락 · 락만">◆ ◇ Lock</span><span title="조건(1st·Fill·2:4)">Cond</span><span><b className="lg-prob" />Prob</span><span title="연타">┃┃ Ratchet</span><span title="미세 타이밍">▴ Nudge</span><span><b className="lg-now" />Now</span><span><b className="lg-sel" />Sel</span></p>}
          {!music.tracks.length && <p className="music-empty">빈 음악이에요 — 위의 <b>+</b>로 트랙을 더하거나 <button className="link" onClick={() => apply(() => musicExample(example, newMusicId), `예시 넣기 · ${MUSIC_EXAMPLES.find((x) => x.id === example)!.label}`)}>예시로 시작</button></p>}
          {music.tracks.map((t, ti) => {
            const probs = trackProblems(t)
            const instLabel = t.rack ? '랙 패치' : moduleDef(t.chain.find((m) => moduleDef(m.type)?.role === 'inst')?.type ?? '')?.label ?? '음원 없음'
            const head = <div className="music-head seq-head" onFocus={() => setFocusTrack(t.id)}>
              <div className="seq-head-main">
                <span className="seq-swatch" aria-hidden="true" />
                <input className="music-name" aria-label={`트랙 ${ti + 1} 이름`} value={t.name} maxLength={80} onChange={(e) => apply((m) => updateTrack(m, t.id, { name: e.target.value }), '트랙 이름')} />
                <button className="seq-ms" aria-pressed={t.mute} aria-label={`${t.name} 뮤트`} onClick={() => apply((m) => updateTrack(m, t.id, { mute: !t.mute }), `뮤트 · ${t.name}`)}>M</button>
                <button className="seq-ms" data-kind="solo" aria-pressed={t.solo} aria-label={`${t.name} 솔로`} onClick={() => apply((m) => updateTrack(m, t.id, { solo: !t.solo }), `솔로 · ${t.name}`)}>S</button>
                <span className="seq-meter"><TrackMeter trackId={t.id} h={24} label={t.name} /></span>
              </div>
              <div className="seq-head-meta">
                <SeqKindPick api={api} track={t} />
                <span className="music-inst" title="음원(체인의 첫 음원 모듈 또는 랙)">{instLabel}</span>
                <label title="스텝 수(트랙마다 달라도 됨 — 폴리미터)">길이<input type="number" aria-label={`${t.name} 길이`} min={1} max={64} value={t.length} onChange={(e) => { const v = Math.round(Number(e.target.value)); if (v >= 1 && v <= 64) apply((m) => setLength(m, t.id, v, newMusicId), `길이 ${v} · ${t.name}`) }} /></label>
                <select aria-label={`${t.name} 분할`} value={t.div} onChange={(e) => apply((m) => setDiv(m, t.id, e.target.value as TrackDiv), `분할 ${e.target.value} · ${t.name}`)}>{TRACK_DIVS.map((d) => <option key={d} value={d}>{d}</option>)}</select>
              </div>
              <div className="seq-head-tools">
                <button aria-label={`${t.name} 위로`} disabled={ti === 0} onClick={() => apply((m) => moveTrack(m, t.id, -1), `순서 · ${t.name}`)} title="위로"><ArrowUp aria-hidden="true" size={13} strokeWidth={1.7} /></button>
                <button aria-label={`${t.name} 아래로`} disabled={ti === music.tracks.length - 1} onClick={() => apply((m) => moveTrack(m, t.id, 1), `순서 · ${t.name}`)} title="아래로"><ArrowDown aria-hidden="true" size={13} strokeWidth={1.7} /></button>
                <button aria-label={`${t.name} 복제`} onClick={() => apply((m) => duplicateTrack(m, t.id, newMusicId).music, `복제 · ${t.name}`)} title="복제"><Copy aria-hidden="true" size={13} strokeWidth={1.7} /></button>
                <button aria-label={`${t.name} 반전`} onClick={() => apply((m) => invertSteps(m, t.id), `반전 · ${t.name}`)} title="반전(켬 ↔ 끔)"><FlipHorizontal2 aria-hidden="true" size={13} strokeWidth={1.7} /></button>
                <button aria-label={t.rack ? `${t.name} 랙` : `${t.name} 랙 만들기`} title={t.rack ? '이 트랙의 랙 열기(소리는 랙 패치가 냄)' : '기본 소리 패치로 랙을 만들어 열기(체인은 그대로 남음)'}
                  onClick={() => { if (t.rack || apply((m) => ({ ...m, tracks: m.tracks.map((x) => (x.id === t.id ? { ...x, rack: defaultRack(newMusicId) } : x)) }), `랙 만들기 · ${t.name}`)) setRackOf(t.id) }} className="seq-engine" data-on={t.rack ? '' : undefined}>{t.rack ? 'rack ›' : '+ rack'}</button>
                <button aria-label={`${t.name} 카디널 엔진`} aria-pressed={!!t.cardinal} title={t.cardinal ? '이 트랙 소리를 카디널 엔진(Rack·Fundamental wasm)이 냄 — 누르면 원래 소리로(패치는 실행 취소로 되돌림)' : '이 트랙 소리를 카디널 엔진으로(기본 패치: VCO → VCF ← LFO → VCA ← ADSR · 체인·랙은 그대로 남음)'}
                  onClick={() => apply((m) => ({ ...m, tracks: m.tracks.map((x) => { if (x.id !== t.id) return x; if (x.cardinal) { const { cardinal: _c, ...rest } = x; return rest } return { ...x, cardinal: { patch: CARDINAL_DEFAULT_PATCH } } }) }), t.cardinal ? `카디널 끔 · ${t.name}` : `카디널 엔진 · ${t.name}`)} className="seq-engine">cardinal</button>
                <button aria-label={`${t.name} Pure Data`} aria-pressed={!!t.pd} title={t.pd ? '이 트랙 소리를 앱 안 Pure Data(libpd wasm)가 냄 — AI·Pd MCP가 이 패치를 짓고 고침 · 누르면 원래 소리로(패치는 실행 취소로 되돌림)' : '이 트랙 소리를 앱 안 Pure Data로(기본 패치: cw_pitch → mtof → osc~ 두 개 → 게이트 엔벨로프 → dac~)'}
                  onClick={() => apply((m) => ({ ...m, tracks: m.tracks.map((x) => { if (x.id !== t.id) return x; if (x.pd) { const { pd: _p, ...rest } = x; return rest } return { ...x, pd: { patch: PD_DEFAULT_PATCH } } }) }), t.pd ? `Pd 끔 · ${t.name}` : `Pure Data · ${t.name}`)} className="seq-engine">pd</button>
                <button aria-label={`${t.name} 트랙 삭제`} onClick={() => { if (apply((m) => removeTrack(m, t.id), `트랙 삭제 · ${t.name}`)) { if (sel?.track === t.id) setSel(null); notify(`트랙 삭제 · ${t.name} — 실행 취소로 되돌릴 수 있어요`) } }} title="트랙 삭제" className="seq-del"><Trash2 aria-hidden="true" size={13} strokeWidth={1.7} /></button>
              </div>
              {probs.length > 0 && <span className="music-warn" role="note">{probs.join(' · ')}</span>}
            </div>
            if (t.seq === 'clip' && t.clip) return <ClipRow key={t.id} api={api} track={t} head={head} />
            return <SeqRow key={t.id} track={t} beatsPerBar={bpb} index={ti} selIdx={sel?.track === t.id ? sel.idx : null} chainHere={chainTrack?.id === t.id} head={head}
              focusable={(i) => (sel?.track === t.id && sel.idx.includes(i)) || (!sel && i === 0 && ti === 0)}
              onDown={(e, i) => onCellDown(e, t, i)} onEnter={(i) => onCellEnter(t, i)} onKey={(e, i) => onCellKey(e, t, i)} />
          })}
          <SeqExtras api={api} focusTrack={focusTrack ?? sel?.track ?? null} />
        </div>
        </div>
        <aside className="music-side">
          {selTrack && sel && <AskAIButton where={`음악 ${selTrack.name} 스텝 ${sel.idx.length}칸`} make={(doc) => musicStepsContext(doc, selTrack.id, sel.idx)} label={`AI와 함께 · 스텝 ${sel.idx.length}칸(패턴 변주)`} />}
          {selTrack && sel && <StepDetail api={api} track={selTrack} idx={sel.idx} attrs={attrs} setAttrs={setAttrs} clip={clip} onCopy={() => doCopy(selTrack.id, sel.idx)} onPaste={() => doPaste(selTrack.id, Math.min(...sel.idx))} />}
          {chainTrack?.pd && <PdPanel api={api} track={chainTrack as typeof chainTrack & { pd: { patch: string } }} />}
          {chainTrack && <ChainPanel api={api} track={chainTrack} />}
        </aside>
      </div>}
    </div>
  )
}

const range = (a: number, b: number): number[] => Array.from({ length: b - a + 1 }, (_, i) => a + i)
function download(blob: Blob, name: string) {
  const a = document.createElement('a')
  a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click(); a.remove()
  setTimeout(() => URL.revokeObjectURL(a.href), 5000)
}
