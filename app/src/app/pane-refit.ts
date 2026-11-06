// PANE-REFIT(real-app 2026-11-07): 칸 크기가 크게 바뀌면(구조 ↔ 나란히, 칸 교환) 구조 그림을 새 칸에 다시 맞춘다.
// 선 하나를 빼서 아래 목록이 한 줄 줄어드는 정도의 작은 높이 변화나, 누르고 끄는 중에는 보는 자리를 옮기지 않는다(손 밑의 그림이 뛰지 않게).
export type PaneSize = { w: number; h: number }
export function bigResize(prev: PaneSize | null, next: PaneSize): boolean {
  if (!prev) return false // 처음 크기는 React Flow의 fitView가 맞춘다
  return Math.abs(next.w - prev.w) >= 24 || Math.abs(next.h - prev.h) >= 120
}
let pressed = false
if (typeof window !== 'undefined') {
  window.addEventListener('pointerdown', () => { pressed = true }, true)
  window.addEventListener('pointerup', () => { pressed = false }, true)
  window.addEventListener('pointercancel', () => { pressed = false }, true)
}
export const pointerPressed = () => pressed
/** 크기 변화를 지켜보다 크게 바뀌면 두 프레임 뒤(React Flow가 새 크기를 잰 뒤) fit을 부른다. */
export function watchPaneRefit(el: HTMLElement, onReady: () => void, fit: () => void): () => void {
  let frame = 0, last: PaneSize | null = null
  const measure = () => {
    const now = { w: el.clientWidth, h: el.clientHeight }
    if (now.w <= 0 || now.h <= 0) return
    onReady()
    const big = bigResize(last, now); last = now
    if (big && !pressed) { cancelAnimationFrame(frame); frame = requestAnimationFrame(() => { frame = requestAnimationFrame(fit) }) }
  }
  measure(); const observer = new ResizeObserver(measure); observer.observe(el)
  return () => { observer.disconnect(); cancelAnimationFrame(frame) }
}
