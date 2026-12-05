/**
 * UX-R5-01 테마(사용자 2026-11-20 09:06 "다크모드 라이트모드 둘다 만들자"): 어두운 판·밝은 판.
 * 도구 화면만 바꾼다 — 작품 출력(3D·입자·TD·Blender 화면)의 색은 작품의 것이라 그대로. 이 컴퓨터에 기억(작품 파일·실행 취소와 무관).
 * 기본 = 어두운 판(ASSUMPTION — UX_REDESIGN_R5_20261120.md 4절).
 */
export type Theme = 'dark' | 'light'
const KEY = 'cw.theme.v1'
let current: Theme = (() => { try { return window.localStorage.getItem(KEY) === 'light' ? 'light' : 'dark' } catch { return 'dark' } })()
const listeners = new Set<() => void>()
const apply = () => { try { document.documentElement.dataset.theme = current; document.documentElement.style.colorScheme = current } catch { /* 문서 없음(시험) */ } }
apply()
export const theme = {
  get: (): Theme => current,
  set(next: Theme) {
    current = next
    try { window.localStorage.setItem(KEY, next) } catch { /* 저장 못 해도 지금 화면은 바뀜 */ }
    apply()
    listeners.forEach((l) => l())
  },
  toggle() { theme.set(current === 'dark' ? 'light' : 'dark') },
  subscribe(l: () => void) { listeners.add(l); return () => { listeners.delete(l) } },
}
export const THEME_LABEL: Record<Theme, string> = { dark: '어두운 판', light: '밝은 판' }
/** 캔버스·SVG가 그리는 색(CSS 변수 값) — 테마가 바뀌면 다시 읽음 */
export function cssVar(name: string, fallback = ''): string {
  try { return getComputedStyle(document.documentElement).getPropertyValue(name).trim() || fallback } catch { return fallback }
}
