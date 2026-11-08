/**
 * PD-11 노브 2안 비교(DESIGN_SYSTEM_V2_PD11.md §4): A = 링 노브(색 호 + 아래 숫자), B = 가로 막대 + 숫자.
 * 같은 값·같은 제스처(끌기 한 번 = 실행 취소 한 칸)이고 모양만 다르다. 기본 A, 사람이 고르면 이 컴퓨터에 기억한다.
 */
export type KnobStyle = 'ring' | 'bar'
const KEY = 'cw.knob.v1'

const read = (): KnobStyle => { try { return localStorage.getItem(KEY) === 'bar' ? 'bar' : 'ring' } catch { return 'ring' } }
let current: KnobStyle = read()
const listeners = new Set<() => void>()

export const knobPreference = {
  get: (): KnobStyle => current,
  set(next: KnobStyle) {
    if (next === current) return
    current = next
    try { localStorage.setItem(KEY, next) } catch { /* 저장 못 해도 이번 실행에는 적용 */ }
    for (const l of listeners) l()
  },
  subscribe(listener: () => void) { listeners.add(listener); return () => { listeners.delete(listener) } },
}
