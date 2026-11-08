/**
 * PD-11 숫자 조절 모양(2안 비교): A = 링 노브(색 호 + 아래 숫자, 레퍼런스 175223) · B = 가로 막대 + 숫자(Ableton·Bitwig).
 * 같은 값·같은 제스처이고 겉모양만 다르다. 이 컴퓨터에 기억(작품 파일·실행 취소와 무관). 기본 B 막대(KNOB-01, 사용자 2026-11-09 — DESIGN_SYSTEM_V2 §6-5의 "기본 A"를 대체).
 */
export type KnobStyle = 'ring' | 'bar'
const KEY = 'cw.knobStyle.v1'
let current: KnobStyle = (() => { try { return window.localStorage.getItem(KEY) === 'ring' ? 'ring' : 'bar' } catch { return 'bar' } })() // KNOB-01(사용자 2026-11-09): 기본 = 막대 B
const listeners = new Set<() => void>()
export const knobStyle = {
  get: (): KnobStyle => current,
  set(next: KnobStyle) {
    current = next
    try { window.localStorage.setItem(KEY, next) } catch { /* 저장 못 해도 지금 화면은 바뀜 */ }
    listeners.forEach((l) => l())
  },
  subscribe(l: () => void) { listeners.add(l); return () => { listeners.delete(l) } },
}
export const KNOB_STYLE_LABEL: Record<KnobStyle, string> = { ring: 'A · 링 노브', bar: 'B · 가로 막대' }
