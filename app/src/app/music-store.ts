/** 음악 편집이 쓰는 지금 문서 저장소(MUSIC-V1): App이 렌더할 때 알려 줌(원본/실험 전환·파일 열기에서 바뀜). 같은 값이면 아무 일도 없음 */
import { useSyncExternalStore } from 'react'
import type { DocumentStore } from '../model/history.ts'

let current: DocumentStore | null = null
const listeners = new Set<() => void>()
export function setMusicStore(s: DocumentStore): void { if (current !== s) { current = s; queueMicrotask(() => { for (const f of listeners) f() }) } }
export const subscribeMusicStore = (f: () => void) => { listeners.add(f); return () => { listeners.delete(f) } }
export const musicStoreNow = (): DocumentStore | null => current

/**
 * FX-16(사용자 2026-11-26 13:3x "코드로" — SURVEY_D_H H-04/H-D7): 음악 보기가 열려 있나. 음악은 보기 전환(결과·구조·나란히·음악)의 하나인데
 * 열린 동안에도 위 막대의 옛 보기(예: 나란히)가 눌린 채(굵게·aria-pressed) 남아 두 보기가 눌린 듯 보였다 → 막대가 이 값을 읽어 음악이 열리면 옛 보기를 '안 눌림'으로.
 * 아래 보기 상태(view)는 그대로 — 음악을 닫으면 그 보기로 돌아옴.
 */
let musicOpen = false
const openSubs = new Set<() => void>()
export const musicView = {
  open: () => musicOpen,
  set(v: boolean) { if (v !== musicOpen) { musicOpen = v; for (const f of openSubs) f() } },
  subscribe(f: () => void) { openSubs.add(f); return () => { openSubs.delete(f) } },
}
export const useMusicOpen = () => useSyncExternalStore(musicView.subscribe, musicView.open, musicView.open)
