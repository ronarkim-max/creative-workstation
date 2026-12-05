/**
 * ARRANGE-01 편곡 보기(사용자 2026-11-21 15:27 "진짜 에이블톤 같은 시퀀서로 무한히 길게"). 가로 = 시간(마디.박 눈금자) · 세로 = 트랙 · 블록 = 클립.
 *  - 빈 곳 두 번 누르기 = 새 클립(자기 내용) · 끌기 = 옮기기 · 오른쪽 끝 끌기 = 길이 · Alt+끌기 또는 Ctrl+D = 복제 · Ctrl+E = 재생 위치에서 자르기 · Delete = 지우기 · L = 클립 안 되풀이.
 *  - 클립을 고르면 아래 편집 칸(스텝 그리드·피아노롤)이 그 클립의 내용을 고친다(연결 클립이면 트랙 기본 패턴).
 *  - ARRANGE-2: 왼쪽 끝 끌기(Alt+←→) = 앞 자르기/늘이기(내용은 시간줄에 붙어 있음) · 다른 트랙 줄로 끌기(Alt+↑↓) = 트랙 사이 옮기기 · Ctrl/Shift+누르기 = 여러 클립(Ctrl+A 모두) — 같이 옮기고 지움.
 *  - 눈금자 누르기 = 재생 위치(재생 중이면 그 자리로) · Shift+끌기 = 되풀이 구간. 길이 제한 없음 — 오른쪽으로 계속 늘어남.
 *  - ARRANGE-3: 여러 클립을 다른 트랙 줄로 끌기·Alt+↑↓ = 묶음째(트랙 간격 그대로) · 여러 개 고른 채 Ctrl+D = 전부 복제(묶음 뒤에) · 두 번 누르기/F2 = 이름 바꾸기(Enter 저장 · Esc 취소).
 *  - 편곡 안 한 트랙은 '∞ 기본 패턴 되풀이' 한 줄(옛 방식 그대로) — 두 번 누르면 그 트랙의 편곡을 시작(0에 연결 클립 하나).
 * 모든 편집은 한 번의 실행 취소 한 칸(api.apply). 재생 위치 선은 다시 그리지 않고 스타일만(소리는 오디오 시계).
 */
import { useEffect, useRef, useState, useSyncExternalStore, type KeyboardEvent as ReactKeyboardEvent, type PointerEvent as ReactPointerEvent } from 'react'
import { MUSIC_PPQ, ticksPerBar, type ArrClip, type ArrLoop, type MusicTrack } from '../model/music.ts'
import { ARR_MIN_LEN, addClip, arrangementEnd, barBeat, clipEnd, duplicateClip, moveClip, moveClipToTrackReport, moveClips, removeClip, removeClips, resizeClip, setClipLoop, setLoopRegion, splitClip, startArrange, stopArrange, trimClipLeft, unlinkClip } from '../model/music-arrange.ts'
import { CLIP_NAME_MAX, clampShift, duplicateClips, moveClipsAcross, renameClip } from '../model/music-arrange3.ts'
import { SNAPS, arrangeScroll, arrangeView, selectedClips, snapTicks, snapTo, type SnapId } from './arrange-view-state.ts'
import { musicTransport, newMusicId, type MusicApi } from './music-shared.ts'
import './music-arrange.css'

const HEAD_W = 132
type Drag = { kind: 'move' | 'resize' | 'trim' | 'dup'; track: string; clip: string; x0: number; start: number; length: number; dx: number; over: string } | { kind: 'loop'; x0: number; x1: number }

export function ArrangeView({ api, onSeek }: { api: MusicApi; onSeek: (tick: number) => void }) {
  const { music, apply } = api
  const bpb = api.beatsPerBar ?? 4, TICKS_PER_BAR = ticksPerBar(bpb) // FX-10: 마디 = 작품 박자(월드 타임라인과 같은 번호)
  // STIME-01: 되풀이 구간은 작품에 하나(타임라인과 같은 것 — model/world-loop.ts)
  const loopNow = api.loop ? api.loop.now : music.loop ?? null
  const setLoop = (l: ArrLoop | null, label: string) => (api.loop ? api.loop.set(l, label) : apply((m) => setLoopRegion(m, l), label))
  const view = useSyncExternalStore(arrangeView.subscribe, arrangeView.get)
  const ppt = view.pxPerBeat / MUSIC_PPQ // 틱당 픽셀
  const end = arrangementEnd(music)
  const scroller = useRef<HTMLDivElement>(null), head = useRef<HTMLDivElement>(null)
  const [drag, setDrag] = useState<Drag | null>(null)
  const [viewW, setViewW] = useState(900)
  const [renaming, setRenamingRaw] = useState<string | null>(null)
  const renameOpen = useRef<string | null>(null) // Enter/Esc 뒤 사라지는 칸의 blur가 두 번 저장하지 않게
  const setRenaming = (id: string | null) => { renameOpen.current = id; setRenamingRaw(id) }
  // ARRANGE-3: 가로 스크롤을 편곡 길이 CV 레인과 나눔(같은 확대)
  useEffect(() => { const el = scroller.current; if (el) el.scrollLeft = arrangeScroll.get(); return arrangeScroll.subscribe((px, from) => { if (from !== scroller && scroller.current) scroller.current.scrollLeft = px }) }, [view.open])
  useEffect(() => { const el = scroller.current; if (!el) return; const fit = () => setViewW(el.clientWidth); fit(); if (typeof ResizeObserver === 'undefined') return; const ro = new ResizeObserver(fit); ro.observe(el); return () => ro.disconnect() }, [])
  // 길이 제한 없음: 마지막 클립(또는 재생 위치·되풀이 끝) 뒤로 늘 8마디 여유 — 놓을수록 늘어남
  const lastTick = Math.max(end ?? 0, view.pos, loopNow?.to ?? 0)
  const widthTicks = Math.max(lastTick + 8 * TICKS_PER_BAR, Math.ceil((viewW - HEAD_W) / ppt))
  const bars = Math.ceil(widthTicks / TICKS_PER_BAR)
  const barPx = TICKS_PER_BAR * ppt, labelEvery = barPx >= 34 ? 1 : barPx >= 17 ? 2 : barPx >= 8 ? 4 : barPx >= 4 ? 8 : 16
  const tickAtX = (clientX: number): number => { const el = scroller.current!; const r = el.getBoundingClientRect(); return Math.max(0, (clientX - r.left - HEAD_W + el.scrollLeft) / ppt) }
  const sel = view.sel, selTrack = sel ? music.tracks.find((t) => t.id === sel.track) : undefined, selClip = selTrack?.arr?.find((c) => c.id === sel!.clip)
  useEffect(() => { if (sel && !selClip) arrangeView.select(null) }, [sel, selClip])
  // 글쇠로 복제·자르기 한 뒤: 초점이 클립에 있었으면 새로 고른 클립으로 옮김(다음 글쇠가 방금 만든 클립에 가게 — 옛 클립을 고치지 않게)
  useEffect(() => {
    const a = document.activeElement
    if (!sel || !(a instanceof HTMLElement) || !a.dataset.arrClip || a.dataset.arrClip === sel.clip) return
    scroller.current?.querySelector<HTMLElement>(`[data-arr-clip="${CSS.escape(sel.clip)}"]`)?.focus()
  }, [sel])
  // 고른 클립이 글쇠로 화면 밖으로 옮겨지면 따라감
  useEffect(() => { if (sel && selClip) scroller.current?.querySelector<HTMLElement>(`[data-arr-clip="${CSS.escape(sel.clip)}"]`)?.scrollIntoView?.({ block: 'nearest', inline: 'nearest' }) }, [sel, selClip?.start, selClip?.length]) // eslint-disable-line react-hooks/exhaustive-deps

  // 재생 위치 선(다시 그리지 않음) + 따라가기
  useEffect(() => {
    let raf = 0
    const tick = () => {
      const el = head.current, sc = scroller.current
      if (el && sc) {
        const playing = musicTransport.state === 'playing', t = playing ? musicTransport.heardTick() : arrangeView.get().pos
        const x = HEAD_W + t * (arrangeView.get().pxPerBeat / MUSIC_PPQ)
        el.style.transform = `translateX(${x}px)`; el.dataset.tick = String(Math.round(t)); el.dataset.playing = playing ? '1' : ''
        if (playing && (x > sc.scrollLeft + sc.clientWidth - 40 || x < sc.scrollLeft + HEAD_W)) sc.scrollLeft = Math.max(0, x - HEAD_W - 40)
      }
      raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [])

  const g = snapTicks(view.snap, bpb)
  const act = {
    remove: (t: MusicTrack, c: ArrClip) => { if (apply((m) => removeClip(m, t.id, c.id, newMusicId), `클립 지우기 · ${t.name}`)) arrangeView.select(null) },
    dup: (t: MusicTrack, c: ArrClip, at?: number) => { let id = ''; if (apply((m) => { const r = duplicateClip(m, t.id, c.id, newMusicId, at); id = r.clipId; return r.music }, `클립 복제 · ${t.name}`)) arrangeView.select({ track: t.id, clip: id }) },
    split: (t: MusicTrack, c: ArrClip) => { const at = snapTo(view.pos, view.snap, bpb); if (at <= c.start || at >= clipEnd(c)) { api.notify('재생 위치가 이 클립 안에 있어야 잘라요 — 눈금자를 눌러 위치를 옮기세요'); return } apply((m) => splitClip(m, t.id, c.id, at, newMusicId).music, `클립 자르기 · ${t.name} ${barBeat(at, bpb)}`) },
    loop: (t: MusicTrack, c: ArrClip) => apply((m) => setClipLoop(m, t.id, c.id, !c.loop, newMusicId), `클립 되풀이 ${c.loop ? '끔' : '켬'} · ${t.name}`),
    move: (t: MusicTrack, c: ArrClip, start: number) => { if (start !== c.start) apply((m) => moveClip(m, t.id, c.id, start, newMusicId), `클립 옮기기 · ${t.name} → ${barBeat(start, bpb)}`) },
    resize: (t: MusicTrack, c: ArrClip, length: number) => { if (length !== c.length) apply((m) => resizeClip(m, t.id, c.id, length, newMusicId), `클립 길이 · ${t.name}`) },
    trim: (t: MusicTrack, c: ArrClip, start: number) => { if (start !== c.start) apply((m) => trimClipLeft(m, t.id, c.id, start, newMusicId), `클립 앞 자르기 · ${t.name} → ${barBeat(start, bpb)}`) },
    toTrack: (t: MusicTrack, c: ArrClip, to: MusicTrack, start: number) => {
      let note = ''
      if (apply((m) => { const r = moveClipToTrackReport(m, t.id, c.id, to.id, start, newMusicId); note = [r.locksDropped ? `락 ${r.locksDropped}개는 뺐어요(그 트랙의 모듈 값이라)` : '', r.startedArrange ? `${to.name}의 편곡을 시작했어요` : ''].filter(Boolean).join(' · '); return r.music }, `클립 옮기기 · ${t.name} → ${to.name} ${barBeat(start, bpb)}`)) { arrangeView.select({ track: to.id, clip: c.id }); if (note) api.notify(note); requestAnimationFrame(() => scroller.current?.querySelector<HTMLElement>(`[data-arr-clip="${CSS.escape(c.id)}"]`)?.focus()) } // 줄이 바뀌면 단추가 새로 생김 — 초점을 따라 옮김(다음 글쇠가 이 클립에)
    },
    moveMany: (delta: number, shift = 0) => {
      const list = selectedClips(view)
      if (!shift) { apply((m) => moveClips(m, list, delta, newMusicId), `클립 ${list.length}개 옮기기`); return }
      if (!clampShift(music, list, shift)) { api.notify('맨 위·맨 아래 트랙을 넘어 옮길 수는 없어요'); return }
      let r: ReturnType<typeof moveClipsAcross> | null = null
      if (apply((m) => { r = moveClipsAcross(m, list, delta, shift, newMusicId); return r.music }, `클립 ${list.length}개 옮기기 · 트랙 ${shift > 0 ? '+' : ''}${clampShift(music, list, shift)}줄`) && r) {
        const done: ReturnType<typeof moveClipsAcross> = r
        arrangeView.setMany(done.moved)
        const names = done.startedArrange.map((id) => music.tracks.find((x) => x.id === id)?.name ?? id)
        const note = [done.locksDropped ? `락 ${done.locksDropped}개는 뺐어요(그 트랙의 모듈 값이라)` : '', names.length ? `${names.join('·')}의 편곡을 시작했어요` : ''].filter(Boolean).join(' · ')
        if (note) api.notify(note)
        const lead = done.moved[0]; if (lead) requestAnimationFrame(() => scroller.current?.querySelector<HTMLElement>(`[data-arr-clip="${CSS.escape(lead.clip)}"]`)?.focus())
      }
    },
    dupMany: () => { const list = selectedClips(view); let ids: { track: string; clip: string }[] = []; if (apply((m) => { const r = duplicateClips(m, list, newMusicId); ids = r.ids; return r.music }, `클립 ${list.length}개 복제`)) arrangeView.setMany(ids) },
    rename: (t: MusicTrack, c: ArrClip, name: string) => { if (name.trim().slice(0, CLIP_NAME_MAX) !== (c.name ?? '')) apply((m) => renameClip(m, t.id, c.id, name), `클립 이름 · ${t.name} "${name.trim()}"`) },
    removeMany: () => { const list = selectedClips(view); if (apply((m) => removeClips(m, list), `클립 ${list.length}개 지우기`)) arrangeView.select(null) },
    unlink: (t: MusicTrack, c: ArrClip) => apply((m) => unlinkClip(m, t.id, c.id, newMusicId), `클립 내용 따로 · ${t.name}`),
  }
  const begin = (t: MusicTrack, length?: number) => { let id = ''; if (apply((m) => { const n = startArrange(m, t.id, length ?? Math.max(end ?? 0, 4 * TICKS_PER_BAR), newMusicId); id = n.tracks.find((x) => x.id === t.id)!.arr![0]!.id; return n }, `편곡 시작 · ${t.name}`)) arrangeView.select({ track: t.id, clip: id }) }

  const newAt = (t: MusicTrack, at: number) => { let id = ''; if (apply((m) => { const r = addClip(m, t.id, at, Math.max(TICKS_PER_BAR, g), newMusicId); id = r.clipId; return r.music }, `새 클립 · ${t.name} ${barBeat(at, bpb)}`)) arrangeView.select({ track: t.id, clip: id }) }
  const onClipDown = (e: ReactPointerEvent<HTMLElement>, t: MusicTrack, c: ArrClip) => {
    if (api.busy || e.button !== 0) return
    e.stopPropagation()
    if (e.ctrlKey || e.metaKey || e.shiftKey) { arrangeView.toggle({ track: t.id, clip: c.id }); return } // 여러 클립 고르기
    const inSel = selectedClips(view).some((x) => x.clip === c.id)
    if (!(inSel && view.multi.length)) arrangeView.select({ track: t.id, clip: c.id }) // 여러 개를 고른 채 그중 하나를 끌면 고른 것을 지킴
    const edge = (e.target as HTMLElement).dataset.edge
    setDrag({ kind: edge === '1' ? 'resize' : edge === 'L' ? 'trim' : e.altKey ? 'dup' : 'move', track: t.id, clip: c.id, x0: e.clientX, start: c.start, length: c.length, dx: 0, over: t.id })
    e.currentTarget.setPointerCapture?.(e.pointerId)
  }
  /** 포인터 아래의 트랙 줄(트랙 사이 옮기기) */
  const rowAt = (y: number, fallback: string): string => {
    for (const el of scroller.current?.querySelectorAll<HTMLElement>('[data-arr-track]') ?? []) { const r = el.getBoundingClientRect(); if (y >= r.top && y < r.bottom) return el.dataset.arrTrack ?? fallback }
    return fallback
  }
  const onMove = (e: ReactPointerEvent) => { setDrag((d) => (!d ? d : d.kind === 'loop' ? { ...d, x1: e.clientX } : { ...d, dx: e.clientX - d.x0, over: d.kind === 'move' || (d.kind === 'dup' && !view.multi.length) ? rowAt(e.clientY, d.over) : d.over })) }
  /** 여러 개를 끄는 중 몇 줄 위·아래인지(묶음이 트랙 밖으로 안 나가게 줄임) */
  const rowShift = (d: Extract<Drag, { clip: string }>): number => { const i = music.tracks.findIndex((x) => x.id === d.track), j = music.tracks.findIndex((x) => x.id === d.over); return i < 0 || j < 0 ? 0 : clampShift(music, selectedClips(view), j - i) }
  const preview = (d: Extract<Drag, { clip: string }>): { start: number; length: number } => {
    const dt = d.dx / ppt
    if (d.kind === 'resize') return { start: d.start, length: Math.max(Math.max(ARR_MIN_LEN, Math.min(g, d.length)), snapTo(d.start + d.length + dt, view.snap, bpb) - d.start) }
    if (d.kind === 'trim') { const end = d.start + d.length, st = Math.min(snapTo(d.start + dt, view.snap, bpb), end - Math.max(ARR_MIN_LEN, Math.min(g, d.length))); return { start: Math.max(0, st), length: end - Math.max(0, st) } }
    return { start: snapTo(d.start + dt, view.snap, bpb), length: d.length }
  }
  const onUp = () => {
    const d = drag; setDrag(null)
    if (!d) return
    if (d.kind === 'loop') {
      const a = snapTo(tickAtX(Math.min(d.x0, d.x1)), view.snap, bpb), b = snapTo(tickAtX(Math.max(d.x0, d.x1)), view.snap, bpb)
      if (b - a >= ARR_MIN_LEN) setLoop({ from: a, to: b }, `되풀이 구간 ${barBeat(a, bpb)} – ${barBeat(b, bpb)}`)
      return
    }
    if (Math.abs(d.dx) < 3 && d.over === d.track) return
    const t = music.tracks.find((x) => x.id === d.track), c = t?.arr?.find((x) => x.id === d.clip)
    if (!t || !c) return
    const p = preview(d), to = music.tracks.find((x) => x.id === d.over)
    if (d.kind === 'resize') act.resize(t, c, p.length)
    else if (d.kind === 'trim') act.trim(t, c, p.start)
    else if (d.kind === 'move' && view.multi.length) act.moveMany(p.start - c.start, rowShift(d))
    else if (d.kind === 'move' && to && to.id !== t.id) act.toTrack(t, c, to, p.start)
    else if (d.kind === 'dup') act.dup(t, c, p.start); else act.move(t, c, p.start)
  }
  const onRulerDown = (e: ReactPointerEvent<HTMLElement>) => {
    if (e.button !== 0) return
    if (e.shiftKey) { setDrag({ kind: 'loop', x0: e.clientX, x1: e.clientX }); e.currentTarget.setPointerCapture?.(e.pointerId); return }
    const t = snapTo(tickAtX(e.clientX), view.snap, bpb); arrangeView.setPos(t); onSeek(t)
  }
  const onLaneDouble = (e: React.MouseEvent, t: MusicTrack) => {
    if (api.busy) return
    if (t.arr === undefined) { begin(t); return }
    const g2 = Math.max(g, 960)
    newAt(t, Math.floor(tickAtX(e.clientX) / g2) * g2)
  }
  const onClipKey = (e: ReactKeyboardEvent, t: MusicTrack, c: ArrClip) => {
    const mod = e.ctrlKey || e.metaKey, done = () => { e.preventDefault(); e.stopPropagation() }
    const many = view.multi.length > 0 && selectedClips(view).some((x) => x.clip === c.id)
    if (mod && e.key.toLowerCase() === 'a') { done(); arrangeView.setMany([{ track: t.id, clip: c.id }, ...music.tracks.flatMap((x) => (x.arr ?? []).filter((y) => y.id !== c.id).map((y) => ({ track: x.id, clip: y.id })))]) }
    else if (many && (e.key === 'Delete' || e.key === 'Backspace')) { done(); act.removeMany() }
    else if (many && !e.shiftKey && !e.altKey && (e.key === 'ArrowRight' || e.key === 'ArrowLeft')) { done(); act.moveMany((e.key === 'ArrowRight' ? 1 : -1) * Math.max(g, 240)) }
    else if (many && e.altKey && (e.key === 'ArrowUp' || e.key === 'ArrowDown')) { done(); act.moveMany(0, e.key === 'ArrowDown' ? 1 : -1) }
    else if (many && mod && e.key.toLowerCase() === 'd') { done(); act.dupMany() }
    else if (e.key === 'F2') { done(); setRenaming(c.id) }
    else if (e.altKey && (e.key === 'ArrowUp' || e.key === 'ArrowDown')) { done(); const i = music.tracks.findIndex((x) => x.id === t.id), to = music.tracks[i + (e.key === 'ArrowDown' ? 1 : -1)]; if (to) act.toTrack(t, c, to, c.start) }
    else if (e.altKey && (e.key === 'ArrowRight' || e.key === 'ArrowLeft')) { done(); act.trim(t, c, Math.max(0, c.start + (e.key === 'ArrowRight' ? 1 : -1) * Math.max(g, 240))) }
    else if (e.key === 'Delete' || e.key === 'Backspace') { done(); act.remove(t, c) }
    else if (mod && e.key.toLowerCase() === 'd') { done(); act.dup(t, c) }
    else if (mod && e.key.toLowerCase() === 'e') { done(); act.split(t, c) }
    else if (!mod && e.key.toLowerCase() === 'l') { done(); act.loop(t, c) }
    else if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') { done(); const d = (e.key === 'ArrowRight' ? 1 : -1) * Math.max(g, 240); if (e.shiftKey) act.resize(t, c, Math.max(ARR_MIN_LEN, c.length + d)); else act.move(t, c, Math.max(0, c.start + d)) }
    else if (e.key === 'Enter') { done(); document.querySelector<HTMLElement>(`.music-grid [data-track="${CSS.escape(t.id)}"] [data-step], .music-grid [data-track="${CSS.escape(t.id)}"] [tabindex="0"]`)?.focus() }
    else if (e.key === 'Escape') { done(); arrangeView.select(null) }
  }
  const refocus = (id: string) => requestAnimationFrame(() => scroller.current?.querySelector<HTMLElement>(`[data-arr-clip="${CSS.escape(id)}"]`)?.focus())
  const loopDrag = drag?.kind === 'loop' ? { a: snapTo(tickAtX(Math.min(drag.x0, drag.x1)), view.snap, bpb), b: snapTo(tickAtX(Math.max(drag.x0, drag.x1)), view.snap, bpb) } : null
  const loop = loopDrag ? { from: loopDrag.a, to: loopDrag.b } : loopNow

  return <section className="arr" aria-label="편곡" data-open={view.open || undefined} data-end-tick={end ?? ''} data-bars={bars} data-bar-px={barPx}>
    <div className="arr-bar" role="toolbar" aria-label="편곡 도구">
      <button className="arr-fold" aria-expanded={view.open} onClick={() => arrangeView.setOpen(!view.open)} title="편곡 보기 접기/펴기">편곡</button>
      <span className="arr-pos" aria-label="재생 위치" title="재생을 시작할 위치(마디.박) — 눈금자를 눌러 옮김">{barBeat(view.pos, bpb)}</span>
      <span className="arr-len" title="편곡의 끝 = 마지막 클립의 끝(길이 제한 없음)">{end === null ? '끝없이 되풀이(편곡 전)' : `끝 ${barBeat(end, bpb)} · ${Math.ceil(end / TICKS_PER_BAR)}마디`}</span>
      <label>맞춤 <select aria-label="맞춤 격자" value={view.snap} onChange={(e) => arrangeView.setSnap(e.target.value as SnapId)}>{SNAPS.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}</select></label>
      <button aria-label="편곡 축소" title="축소" onClick={() => arrangeView.zoom(view.pxPerBeat / 1.5)}>−</button>
      <button aria-label="편곡 확대" title="확대" onClick={() => arrangeView.zoom(view.pxPerBeat * 1.5)}>+</button>
      <button aria-label="새 클립" title="재생 위치에 새 클립(고른 클립의 트랙 · 없으면 첫 트랙) — 줄의 빈 곳을 두 번 눌러도 돼요" disabled={!music.tracks.length}
        onClick={() => { const t = selTrack ?? music.tracks[0]; if (!t) return; if (t.arr === undefined) { begin(t); return } newAt(t, snapTo(view.pos, view.snap, bpb)) }}>+ 클립</button>
      <button aria-pressed={!!loopNow} aria-label="되풀이 구간" title="되풀이 구간 켬/끔 — 눈금자를 Shift+끌어 구간을 정함(없으면 고른 클립, 그것도 없으면 재생 위치부터 4마디)"
        onClick={() => setLoop(loopNow ? null : selClip ? { from: selClip.start, to: clipEnd(selClip) } : { from: view.pos, to: view.pos + 4 * TICKS_PER_BAR }, loopNow ? '되풀이 구간 끔' : '되풀이 구간 켬')}>⟲ 구간</button>
      {selTrack && selClip && <span className="arr-clip-tools" role="group" aria-label="고른 클립">
        <b>{selTrack.name} · {barBeat(selClip.start, bpb)}–{barBeat(clipEnd(selClip), bpb)}{view.multi.length ? ` 외 ${view.multi.length}개` : ''}</b>
        <button onClick={() => (view.multi.length ? act.dupMany() : act.dup(selTrack, selClip))} title="복제(Ctrl+D) — 바로 뒤에(여러 개면 묶음 뒤에 전부)">복제</button>
        {!view.multi.length && <button onClick={() => setRenaming(selClip.id)} title="이름 바꾸기(F2 · 두 번 누르기)">이름</button>}
        <button onClick={() => act.split(selTrack, selClip)} title="재생 위치에서 자르기(Ctrl+E)">자르기</button>
        <button aria-pressed={selClip.loop} onClick={() => act.loop(selTrack, selClip)} title="클립 안에서 내용을 되풀이(L)">되풀이</button>
        {!selClip.steps && !selClip.midi && <button onClick={() => act.unlink(selTrack, selClip)} title="지금은 트랙 기본 패턴을 같이 씀 — 누르면 이 클립만의 내용(사본)이 됨">내용 따로</button>}
        <button onClick={() => act.remove(selTrack, selClip)} title="지우기(Delete)">지우기</button>
      </span>}
    </div>
    {view.open && <div className="arr-scroll" ref={scroller} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={() => setDrag(null)} onScroll={(e) => arrangeScroll.set(e.currentTarget.scrollLeft, scroller)}
      onWheel={(e) => { if (e.ctrlKey || e.metaKey) { e.preventDefault(); arrangeView.zoom(view.pxPerBeat * (e.deltaY < 0 ? 1.2 : 1 / 1.2)) } }}>
      <div className="arr-canvas" style={{ width: HEAD_W + widthTicks * ppt }}>
        <div className="arr-ruler" role="slider" aria-label="시간 눈금자" aria-valuemin={0} aria-valuenow={Math.round(view.pos / MUSIC_PPQ)} aria-valuetext={barBeat(view.pos, bpb)} tabIndex={0} onPointerDown={onRulerDown}
          onKeyDown={(e) => { if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') { e.preventDefault(); const t = Math.max(0, view.pos + (e.key === 'ArrowRight' ? 1 : -1) * Math.max(g, 960)); arrangeView.setPos(t); onSeek(t) } else if (e.key === 'Home') { e.preventDefault(); arrangeView.setPos(0); onSeek(0) } }}
          title="누르기 = 재생 위치 · Shift+끌기 = 되풀이 구간">
          <span className="arr-ruler-pad" style={{ width: HEAD_W }} />
          {Array.from({ length: Math.ceil(bars / labelEvery) }, (_, i) => i * labelEvery).map((b) => <span key={b} className="arr-bar-no" style={{ left: HEAD_W + b * barPx }}>{b + 1}</span>)}
          {loop && <span className="arr-loop" data-testid="arr-loop" style={{ left: HEAD_W + loop.from * ppt, width: (loop.to - loop.from) * ppt }} />}
        </div>
        {music.tracks.map((t) => <div key={t.id} className="arr-row" data-arr-track={t.id} data-color={t.color} data-muted={t.mute || undefined}>
          <div className="arr-name" style={{ width: HEAD_W }}>
            <span title={t.name}>{t.name}</span>
            {t.arr !== undefined && <button className="arr-inf" aria-label={`${t.name} 끝없이 되풀이로`} title="이 트랙의 편곡을 끝내고 기본 패턴을 끝없이 되풀이(클립은 실행 취소로 되돌림)" onClick={() => apply((m) => stopArrange(m, t.id), `편곡 끝 · ${t.name}`)}>∞</button>}
          </div>
          <div className="arr-lane" aria-label={`${t.name} 클립 줄`} onDoubleClick={(e) => { if (e.target === e.currentTarget) onLaneDouble(e, t) }} style={{ backgroundSize: `${barPx}px 100%` }}>
            {t.arr === undefined
              ? <button className="arr-clip arr-forever" data-testid="arr-forever" onDoubleClick={() => begin(t)} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); begin(t) } }} title="옛 방식: 기본 패턴이 처음부터 끝없이 되풀이 — 두 번 누르면(또는 Enter) 이 트랙의 편곡을 시작해요(0에 클립 하나)">∞ 기본 패턴 되풀이 · 두 번 눌러 편곡 시작</button>
              : t.arr.map((c) => {
                const picked = sel?.track === t.id && sel.clip === c.id, also = view.multi.some((x) => x.clip === c.id), own = !!(c.steps || c.midi)
                const lead = drag && drag.kind !== 'loop' ? drag : null, d = lead && lead.clip === c.id ? lead : null
                const inGroup = !!lead && lead.kind === 'move' && view.multi.length > 0 && (picked || also)
                const group = inGroup ? preview(lead!).start - lead!.start : 0 // 여러 개를 같이 끄는 중
                const away = inGroup ? rowShift(lead!) !== 0 : !!d && (d.kind === 'move') && d.over !== t.id
                const p = d && d.kind !== 'dup' ? preview(d) : { start: Math.max(0, c.start + group), length: c.length }
                return <button key={c.id} className="arr-clip" data-arr-clip={c.id} data-own={own || undefined} data-loop={c.loop || undefined} data-also={also || undefined} data-away={away || undefined} aria-pressed={picked || also}
                  aria-label={`${t.name} 클립 ${barBeat(c.start, bpb)}–${barBeat(clipEnd(c), bpb)}${own ? '' : ' · 연결'}${c.loop ? '' : ' · 한 번'}`}
                  style={{ left: p.start * ppt, width: Math.max(4, p.length * ppt - 1) }}
                  onPointerDown={(e) => onClipDown(e, t, c)} onKeyDown={(e) => onClipKey(e, t, c)} onDoubleClick={(e) => { e.stopPropagation(); if (api.busy) return; setRenaming(c.id); document.querySelector(`.music-grid [data-track="${CSS.escape(t.id)}"]`)?.scrollIntoView?.({ block: 'nearest' }) }}>
                  <span className="arr-clip-name">{c.name ?? (own ? (c.midi ? 'MIDI' : '스텝') : '연결')}{c.loop ? '' : ' →|'}</span>
                  <span className="arr-edge arr-edge-l" data-edge="L" aria-hidden="true" />
                  <span className="arr-edge" data-edge="1" aria-hidden="true" />
                </button>
              })}
            {drag && drag.kind === 'dup' && drag.track === t.id && Math.abs(drag.dx) >= 3 && <span className="arr-clip arr-ghost" style={{ left: preview(drag).start * ppt, width: drag.length * ppt - 1 }} />}
            {t.arr?.filter((c) => c.id === renaming).map((c) => <input key={c.id} className="music-name arr-rename" aria-label={`${t.name} 클립 이름`} defaultValue={c.name ?? ''} maxLength={CLIP_NAME_MAX} autoFocus placeholder={c.midi ? 'MIDI' : c.steps ? '스텝' : '연결'}
              style={{ left: c.start * ppt, width: Math.max(90, c.length * ppt - 1) }}
              onFocus={(e) => e.currentTarget.select()}
              onKeyDown={(e) => { e.stopPropagation(); if (e.key === 'Enter') { e.preventDefault(); act.rename(t, c, e.currentTarget.value); setRenaming(null); refocus(c.id) } else if (e.key === 'Escape') { e.preventDefault(); setRenaming(null); refocus(c.id) } }}
              onBlur={(e) => { if (renameOpen.current === c.id) { act.rename(t, c, e.currentTarget.value); setRenaming(null) } }} />)}
            {drag && drag.kind === 'move' && view.multi.length > 0 && rowShift(drag) !== 0 && selectedClips(view).flatMap((r) => {
              const i = music.tracks.findIndex((x) => x.id === r.track), c = music.tracks[i]?.arr?.find((x) => x.id === r.clip)
              return c && music.tracks[i + rowShift(drag)]?.id === t.id ? [<span key={r.clip} className="arr-clip arr-ghost" data-testid="arr-drop" style={{ left: Math.max(0, c.start + preview(drag).start - drag.start) * ppt, width: c.length * ppt - 1 }} />] : []
            })}
            {drag && drag.kind === 'move' && !view.multi.length && drag.over === t.id && drag.track !== t.id && <span className="arr-clip arr-ghost" data-testid="arr-drop" style={{ left: preview(drag).start * ppt, width: drag.length * ppt - 1 }} />}
          </div>
        </div>)}
        {!music.tracks.length && <p className="arr-empty">트랙을 더하면 여기에 클립을 놓아요</p>}
        <div className="arr-head" ref={head} data-testid="arr-playhead" aria-hidden="true" />
      </div>
    </div>}
  </section>
}
