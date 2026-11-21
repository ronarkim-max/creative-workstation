/**
 * ARRANGE-01 편곡 화면의 보기 상태(작품 데이터 아님 · 이 창 동안): 고른 클립 · 재생을 시작할 위치(틱) · 확대 · 맞춤 격자.
 * 위치(arrangePos)는 세계 시간의 위치와 같은 수(틱 = 박 × 3840) — 월드 타임라인이 같은 저장소를 읽고 씀(/home/claude/audit/world-time-contract.md).
 */
import type { ClipLens } from '../model/music-arrange.ts'

export const SNAPS = [{ id: 'bar', label: '마디', ticks: 15360 }, { id: 'beat', label: '박', ticks: 3840 }, { id: '16', label: '1/16', ticks: 960 }, { id: 'off', label: '끔', ticks: 1 }] as const
export type SnapId = (typeof SNAPS)[number]['id']
export interface ArrangeView { sel: ClipLens | null; pos: number; pxPerBeat: number; snap: SnapId; open: boolean }

let state: ArrangeView = { sel: null, pos: 0, pxPerBeat: 24, snap: 'bar', open: true }
const subs = new Set<() => void>()
const set = (p: Partial<ArrangeView>) => { state = { ...state, ...p }; subs.forEach((f) => f()) }
export const arrangeView = {
  get: (): ArrangeView => state,
  subscribe: (f: () => void) => { subs.add(f); return () => { subs.delete(f) } },
  select: (sel: ClipLens | null) => { if (sel?.track !== state.sel?.track || sel?.clip !== state.sel?.clip) set({ sel }) },
  setPos: (tick: number) => set({ pos: Math.max(0, Math.round(tick)) }),
  zoom: (pxPerBeat: number) => set({ pxPerBeat: Math.max(2, Math.min(160, pxPerBeat)) }),
  setSnap: (snap: SnapId) => set({ snap }),
  setOpen: (open: boolean) => set({ open }),
  /** 시험·새 작품 */
  reset: () => set({ sel: null, pos: 0, pxPerBeat: 24, snap: 'bar', open: true }),
}
/** 재생을 시작할 위치(틱) — 월드 타임라인·편곡 눈금자가 같이 씀 */
export const arrangePos = { get: () => state.pos, set: arrangeView.setPos, subscribe: arrangeView.subscribe }
export const snapTicks = (id: SnapId): number => SNAPS.find((s) => s.id === id)!.ticks
export const snapTo = (tick: number, id: SnapId): number => { const g = snapTicks(id); return Math.max(0, Math.round(tick / g) * g) }
