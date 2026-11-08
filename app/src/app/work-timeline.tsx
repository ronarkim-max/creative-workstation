import { useEffect, useRef, useState, useSyncExternalStore } from 'react'
import { structureStores } from '../loop/td-structure.ts'
import { findWorkClock, playEdit, seekEdits, stageAt, STAGES, type WorkClock } from '../loop/work-timeline.ts'
import { setWatchExtra, tdChannelValues } from './route-runner.ts'
import './connections.ts'

/** 결과 화면 아래쪽 이만큼(px) 안으로 마우스가 오면 타임라인이 나타남 */
const REVEAL_PX = 150
const HIDE_MS = 2500
const fmt = (t: number) => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`

/**
 * RESULT-TIMELINE-01(사용자 2026-11-08 "결과 창에 타임라인" · "평소엔 숨김, 필요할 때 나타남" · 옛 승인 RES-01 "상시 타임라인 없음"과 함께):
 * 평소에는 아무것도 안 보이고, 결과 화면 아래쪽으로 마우스를 가져가거나 T를 누르면 나타난다(가만히 두면 사라짐, 끄는 동안·고정하면 그대로).
 * 작품 시간은 TD가 센다 — 여기서는 tree_ctrl 값(재생·옮기기)만 바꾸고, TD가 보낸 tree_clock 값을 보여 준다.
 * ASSUMPTION(Claude 2026-11-08): 재생·옮기기는 보는 자리를 바꾸는 것(재생 막대)이라 작품 실행 취소에 넣지 않는다 — 작품 값은 안 바뀜.
 */
export function WorkTimeline() {
  const snap = useSyncExternalStore(structureStores.td.subscribe, structureStores.td.get)
  // 구조는 1초에 한 번 바뀌어 온다 — 한 번 시계가 안 보였다고 타임라인을 바로 없애지 않고 5초 동안 마지막 것을 쓴다(실제 PC 2026-11-08: 깜박임)
  const found = findWorkClock(snap?.structure ?? null), foundKey = found ? JSON.stringify(found) : ''
  const [held, setHeld] = useState<WorkClock | null>(null)
  useEffect(() => {
    if (foundKey) { setHeld(JSON.parse(foundKey) as WorkClock); return }
    const id = window.setTimeout(() => setHeld(null), 5000); return () => window.clearTimeout(id)
  }, [foundKey])
  const clock = found ?? held
  const [shown, setShown] = useState(false), [pinned, setPinned] = useState(false), [drag, setDrag] = useState<number | null>(null), [focused, setFocused] = useState(false)
  const [t, setT] = useState<number | null>(null), [note, setNote] = useState(''), [playing, setPlaying] = useState<boolean | null>(null)
  const seekid = useRef(0), seekedAt = useRef(0)
  useEffect(() => { if (clock) seekid.current = Math.max(seekid.current, clock.seekid) }, [clock])
  // TD가 보내는 작품 시간을 지켜봄(나타나 있을 때만)
  const clockPath = clock?.clockPath
  useEffect(() => {
    if (!clockPath || !(shown || pinned)) { setWatchExtra('work-timeline', []); return }
    setWatchExtra('work-timeline', [{ path: clockPath, chan: 't' }])
    const id = window.setInterval(() => { const v = tdChannelValues.get(`${clockPath}\u0000t`); if (v && Date.now() - v.at < 2000 && v.at > seekedAt.current) setT(v.value) }, 100) // 옮긴 뒤에는 TD가 새 시간을 보낼 때까지 옮긴 자리로
    return () => { window.clearInterval(id); setWatchExtra('work-timeline', []) }
  }, [clockPath, shown, pinned])
  // 나타나기: 결과 화면 아래쪽으로 마우스 · T 키(입력 중이 아닐 때). 가만히 두면 사라짐.
  useEffect(() => {
    if (!clockPath) return
    let timer = 0
    const hideLater = () => { window.clearTimeout(timer); timer = window.setTimeout(() => setShown(false), HIDE_MS) }
    const move = (e: PointerEvent) => {
      const stage = document.querySelector('.result-stage-container')?.getBoundingClientRect()
      if (!stage || e.clientX < stage.left || e.clientX > stage.right) return
      if (e.clientY >= stage.bottom - REVEAL_PX && e.clientY <= stage.bottom) { setShown(true); hideLater() }
    }
    const key = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement | null
      if (e.key.toLowerCase() !== 't' || e.ctrlKey || e.metaKey || e.altKey || (el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.tagName === 'SELECT' || el.isContentEditable))) return
      setShown((s) => !s); hideLater()
    }
    window.addEventListener('pointermove', move, { passive: true }); window.addEventListener('keydown', key)
    return () => { window.clearTimeout(timer); window.removeEventListener('pointermove', move); window.removeEventListener('keydown', key) }
  }, [clockPath])
  if (!clock) return null
  const visible = shown || pinned || focused || drag !== null // 쓰는 동안(끌기·키보드)은 안 사라짐
  const x = window.creativeConnections
  const send = async (edits: { path: string; par: string; value: number }[], what: string) => {
    if (!x?.tdSet) { setNote('이 실행본은 TD 값을 바꿀 수 없어요'); return false }
    for (const e of edits) {
      const r = await x.tdSet({ ...e, confirm: true }).catch((err: unknown) => ({ status: 'rejected' as const, detail: err instanceof Error ? err.message : String(err) }))
      if (r.status !== 'applied') { setNote(`${what} 못 했어요 · ${r.status === 'not-connected' ? 'TD가 이어져 있지 않아요' : r.detail ?? r.status}`); return false }
    }
    setNote(''); return true
  }
  const isPlaying = playing ?? clock.playing
  const togglePlay = () => { void send([playEdit(clock, !isPlaying)], isPlaying ? '멈추기' : '재생').then((ok) => { if (ok) setPlaying(!isPlaying) }) }
  const at = drag ?? t ?? 0
  const commit = () => { if (drag === null) return; const to = drag; setDrag(null); seek(to) }
  const seek = (to: number) => { const edits = seekEdits({ ...clock, seekid: seekid.current }, to); seekid.current += 1; void send(edits, '옮기기').then((ok) => { if (ok) { seekedAt.current = Date.now(); setT(to) } }) }
  return <div className="work-timeline" data-shown={visible ? 'true' : 'false'} aria-hidden={!visible} role="group" aria-label="작품 시간(타임라인)"
    onPointerEnter={() => setShown(true)} onFocusCapture={() => setFocused(true)} onBlurCapture={() => setFocused(false)}>
    <button onClick={togglePlay} aria-label={isPlaying ? '작품 시간 멈추기' : '작품 시간 재생'} tabIndex={visible ? 0 : -1}>{isPlaying ? '❚❚' : '▶'}</button>
    <div className="work-timeline-bar">
      {STAGES.map((st) => <span key={st.label} className="work-timeline-stage" style={{ left: `${st.from * 100}%` }}>{st.label}</span>)}
      <input type="range" aria-label="작품 시간" min={0} max={clock.cycle} step={0.1} value={at} tabIndex={visible ? 0 : -1}
        onChange={(e) => setDrag(Number(e.target.value))} onPointerUp={commit} onKeyUp={commit} onBlur={commit} />
    </div>
    <output aria-live="off">{t === null && drag === null ? '시간 받는 중' : `${fmt(at)} / ${fmt(clock.cycle)} · ${stageAt(at, clock.cycle)}`}</output>
    <button aria-pressed={pinned} onClick={() => setPinned(!pinned)} title="고정하면 가만히 있어도 안 사라져요(T 키로도 열고 닫음)" tabIndex={visible ? 0 : -1}>고정</button>
    {note && <small role="status" className="work-timeline-note">{note}</small>}
  </div>
}
