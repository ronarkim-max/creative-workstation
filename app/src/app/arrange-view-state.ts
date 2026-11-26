/**
 * ARRANGE-01 편곡 화면의 보기 상태(작품 데이터 아님 · 이 창 동안): 고른 클립 · 재생을 시작할 위치(틱) · 확대 · 맞춤 격자.
 * 위치(arrangePos)는 세계 시간의 위치와 같은 수(틱 = 박 × 3840) — 월드 타임라인이 같은 저장소를 읽고 씀(/home/claude/audit/world-time-contract.md).
 */
import type { ClipLens } from '../model/music-arrange.ts'
import { ticksPerBar } from '../model/music.ts' // FX-10: 마디 = 같은 정규화(1..32 정수 박)

export const SNAPS = [{ id: 'bar', label: '마디', ticks: 15360 }, { id: 'beat', label: '박', ticks: 3840 }, { id: '16', label: '1/16', ticks: 960 }, { id: 'off', label: '끔', ticks: 1 }] as const
export type SnapId = (typeof SNAPS)[number]['id']
/** multi(ARRANGE-2): 같이 고른 다른 클립들(sel은 아래 편집 칸이 고치는 '주' 클립 — multi에는 안 들어감) */
export interface ArrangeView { sel: ClipLens | null; multi: readonly ClipLens[]; pos: number; pxPerBeat: number; snap: SnapId; open: boolean }

let state: ArrangeView = { sel: null, multi: [], pos: 0, pxPerBeat: 24, snap: 'bar', open: true }
const subs = new Set<() => void>()
const set = (p: Partial<ArrangeView>) => { state = { ...state, ...p }; subs.forEach((f) => f()) }
export const arrangeView = {
  get: (): ArrangeView => state,
  subscribe: (f: () => void) => { subs.add(f); return () => { subs.delete(f) } },
  select: (sel: ClipLens | null) => { if (sel?.track !== state.sel?.track || sel?.clip !== state.sel?.clip || state.multi.length) set({ sel, multi: [] }) },
  /** Ctrl/Shift+누르기: 고른 것에 더하거나 뺌(주 클립을 빼면 남은 것 중 하나가 주) */
  toggle: (c: ClipLens) => {
    const all = [...(state.sel ? [state.sel] : []), ...state.multi], had = all.some((x) => x.clip === c.clip)
    const next = had ? all.filter((x) => x.clip !== c.clip) : [c, ...all]
    set({ sel: next[0] ?? null, multi: next.slice(1) })
  },
  setMany: (list: readonly ClipLens[]) => set({ sel: list[0] ?? null, multi: list.slice(1) }),
  setPos: (tick: number) => set({ pos: Math.max(0, Math.round(tick)) }),
  zoom: (pxPerBeat: number) => set({ pxPerBeat: Math.max(2, Math.min(160, pxPerBeat)) }),
  setSnap: (snap: SnapId) => set({ snap }),
  setOpen: (open: boolean) => set({ open }),
  /** 시험·새 작품 */
  reset: () => set({ sel: null, multi: [], pos: 0, pxPerBeat: 24, snap: 'bar', open: true }),
}
/** 재생을 시작할 위치(틱) — 월드 타임라인·편곡 눈금자가 같이 씀 */
export const arrangePos = { get: () => state.pos, set: arrangeView.setPos, subscribe: arrangeView.subscribe }
/** FX-10: '마디' 맞춤은 작품 박자의 마디(beatsPerBar · 안 주면 4/4) */
export const snapTicks = (id: SnapId, beatsPerBar = 4): number => (id === 'bar' ? ticksPerBar(beatsPerBar) : SNAPS.find((s) => s.id === id)!.ticks)
export const snapTo = (tick: number, id: SnapId, beatsPerBar = 4): number => { const g = snapTicks(id, beatsPerBar); return Math.max(0, Math.round(tick / g) * g) }
/** 고른 클립 모두(주 + 같이 고른 것) */
export const selectedClips = (v: ArrangeView): ClipLens[] => [...(v.sel ? [v.sel] : []), ...v.multi]
/**
 * ARRANGE-3 가로 스크롤 위치(픽셀 — 편곡 보기와 편곡 길이 CV 레인이 같은 확대(pxPerBeat)라 같은 픽셀 = 같은 틱). 보기 상태와 따로 둠(스크롤마다 편곡 전체를 다시 그리지 않게).
 */
let scrollPx = 0
const scrollSubs = new Set<(px: number, from: unknown) => void>()
export const arrangeScroll = {
  get: () => scrollPx,
  /** from = 보낸 쪽(자기에게는 되돌려 알리지 않음) */
  set: (px: number, from: unknown) => { const v = Math.max(0, Math.round(px)); if (v === scrollPx) return; scrollPx = v; scrollSubs.forEach((f) => f(v, from)) },
  subscribe: (f: (px: number, from: unknown) => void) => { scrollSubs.add(f); return () => { scrollSubs.delete(f) } },
}
