/**
 * ARRANGE-3 편곡 길이 CV 레인(span 'arr')의 확대 보기: 가로 확대가 편곡 보기와 같음(같은 pxPerBeat → 같은 틱이 같은 폭) · 가로 스크롤도 편곡 보기와 같이 움직임.
 * 전에는 64마디 폭으로 줄여 그렸음(긴 편곡에서 점을 박 단위로 못 찍음).
 */
import { useEffect, useRef, useSyncExternalStore } from 'react'
import { MUSIC_PPQ } from '../model/music.ts'
import { arrangeScroll, arrangeView } from './arrange-view-state.ts'

/** 브라우저가 한 요소에 그릴 수 있는 폭 안(넘으면 줄여 그림 — 화면이 알림) */
export const ARR_LANE_MAX_PX = 4_000_000
export function arrLanePx(lengthTicks: number, pxPerBeat: number): { px: number; scaled: boolean } {
  const want = Math.round(lengthTicks * (pxPerBeat / MUSIC_PPQ))
  return want > ARR_LANE_MAX_PX ? { px: ARR_LANE_MAX_PX, scaled: true } : { px: want, scaled: false }
}
/** 곡선 그림의 표본 수(폭에 맞춰 — 넓게 확대해도 꺾임이 보이지 않게) */
export const lanePolySamples = (px: number): number => Math.max(128, Math.min(8192, Math.ceil(px / 4)))

/** 편곡 확대(pxPerBeat)를 읽고, 가로 스크롤 칸을 편곡 보기와 묶음 — on이 거짓이면 아무것도 안 함 */
export function useArrLaneScroll(on: boolean) {
  const pxPerBeat = useSyncExternalStore(arrangeView.subscribe, () => arrangeView.get().pxPerBeat)
  const box = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!on) return
    const el = box.current
    if (el) el.scrollLeft = arrangeScroll.get()
    return arrangeScroll.subscribe((px, from) => { if (from !== box && box.current) box.current.scrollLeft = px })
  }, [on, pxPerBeat])
  const onScroll = (e: React.UIEvent<HTMLDivElement>) => arrangeScroll.set(e.currentTarget.scrollLeft, box)
  return { pxPerBeat, box, onScroll }
}
