/**
 * 음악 시퀀서 ↔ 작품 구조 보기 잇기(MUSIC-STRUCT-01 · 사용자 결정 11-16 07:41 — 요청 표 36 길 ①).
 * 두 가지만 오간다(작품에 저장하지 않는 보기 상태):
 *  - pick: 시퀀서에서 고른 스텝(트랙 + 스텝 번호) → 구조 보기가 그 트랙의 파생 구조를 읽기 전용으로 그림
 *  - jump: 구조 보기에서 누른 모듈 → 음악 편집이 열리고 그 모듈(값 칸)로 초점 — 값은 음악 편집의 같은 편집 함수·같은 실행 취소로 고침
 * 음악 편집이 화면 전체를 덮으므로(z 60) 구조 보기로 가는 단추는 MusicHost가 띄운다(편집을 닫으면 고름은 남음).
 */
import { useEffect, useRef, useSyncExternalStore } from 'react'
import type { StructJump } from '../model/music-structure.ts'

export interface MusicStepPick { trackId: string; steps: number[] }
interface State { pick: MusicStepPick | null; jump: (StructJump & { n: number }) | null }
let state: State = { pick: null, jump: null }
let jumps = 0
const listeners = new Set<() => void>()
const emit = (next: State) => { state = next; for (const f of listeners) f() }
const subscribe = (f: () => void) => { listeners.add(f); return () => { listeners.delete(f) } }

export const musicLink = {
  get pick() { return state.pick },
  get jump() { return state.jump },
  subscribe,
  setPick(p: MusicStepPick | null) {
    const a = state.pick
    if (a === p || (a && p && a.trackId === p.trackId && a.steps.length === p.steps.length && a.steps.every((x, i) => x === p.steps[i]))) return
    emit({ ...state, pick: p })
  },
  /** 구조 보기에서 모듈을 누름 → 음악 편집으로 */
  requestJump(j: StructJump) { emit({ ...state, jump: { ...j, n: ++jumps } }) },
  /** 음악 편집이 그 자리로 간 뒤 지움(같은 요청을 두 번 받지 않게) */
  doneJump(n: number) { if (state.jump?.n === n) emit({ ...state, jump: null }) },
}
export const useMusicPick = () => useSyncExternalStore(subscribe, () => state.pick)
export const useMusicJump = () => useSyncExternalStore(subscribe, () => state.jump)

/** 그 자리 요소(음악 편집 안) — 체인 모듈·랙 모듈·믹서·리턴 모듈 */
export function jumpSelector(j: StructJump): string {
  if (j.to === 'mixer') return `.music-mixer[data-mixer="${CSS.escape(j.trackId)}"]`
  if (j.to === 'rack') return `.rack-panel[data-module="${CSS.escape(j.moduleId)}"]`
  return `.music-module[data-module="${CSS.escape(j.moduleId)}"]`
}

/**
 * 음악 편집 안에서 쓰는 잇기(한 줄로 붙이게 — 시퀀서 화면 파일을 크게 건드리지 않음):
 * 고른 스텝을 알리고, 들어온 jump를 받아 트랙·랙 보기를 맞춘 뒤 그 모듈의 첫 값 칸에 초점·강조.
 */
export function useMusicStructureLink(o: {
  sel: { track: string; idx: number[] } | null
  setSel: (s: { track: string; idx: number[]; anchor: number }) => void
  setFocusTrack: (id: string) => void
  setRackOf: (id: string | null) => void
}) {
  const { sel } = o
  // 처음 열릴 때(구조 보기에서 돌아올 때 포함) 편집기의 빈 고름이 남은 고름을 지우지 않게: 사람이 고름을 바꾼 뒤부터 알림
  const first = useRef(true)
  useEffect(() => {
    if (first.current) { first.current = false; if (!sel) return }
    musicLink.setPick(sel ? { trackId: sel.track, steps: [...sel.idx] } : null)
  }, [sel])
  const jump = useMusicJump()
  useEffect(() => {
    if (!jump) return
    const pick = musicLink.pick
    if (pick && 'trackId' in jump && pick.trackId === jump.trackId && pick.steps.length) o.setSel({ track: pick.trackId, idx: [...pick.steps], anchor: pick.steps[0]! }) // 고른 스텝도 그대로 보이게
    if (jump.to === 'rack') o.setRackOf(jump.trackId)
    else { o.setRackOf(null); if (jump.to !== 'return') o.setFocusTrack(jump.trackId) }
    const n = jump.n
    let tries = 0, raf = 0
    const find = () => { // 렌더(트랙 바꿈·랙 열기) 뒤 요소가 생길 때까지 몇 프레임 기다림
      const el = document.querySelector<HTMLElement>(jumpSelector(jump))
      if (el) {
        el.scrollIntoView?.({ block: 'center' })
        el.dataset.jump = '1'; window.setTimeout(() => { delete el.dataset.jump }, 2500)
        const field = el.querySelector<HTMLElement>('.music-param input[type=number], .rack-panel input[type=number]') ?? el.querySelector<HTMLElement>('input[type=number], input[type=range], select')
        field?.focus()
        musicLink.doneJump(n)
        return
      }
      if (++tries < 30) raf = requestAnimationFrame(find)
      else musicLink.doneJump(n)
    }
    raf = requestAnimationFrame(find)
    return () => cancelAnimationFrame(raf)
    // o의 함수들은 렌더마다 새로 오지만 jump가 바뀔 때만 한 번 가면 됨
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [jump])
}
