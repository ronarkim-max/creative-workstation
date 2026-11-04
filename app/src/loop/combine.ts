/**
 * COMBINE-01 (사용자 2026-11-04: "TD·Blender가 실제로 이어진 하나의 결합 작업물"): Blender 화면을 TD 안의 우리
 * from_blender 단계로 보낼지. 기본은 켜짐, 이 컴퓨터에서 기억. 실제 보내기는 데스크톱(메인 프로세스)이 한다.
 */
const KEY = 'cw.blenderToTd.v1'
let on: boolean = (() => { try { return globalThis.localStorage?.getItem(KEY) !== '0' } catch { return true } })()
const listeners = new Set<() => void>()
export const blenderToTdStore = {
  get: () => on,
  set(v: boolean) {
    if (v === on) return
    on = v
    try { globalThis.localStorage?.setItem(KEY, v ? '1' : '0') } catch { /* 이번 실행 동안만 */ }
    listeners.forEach((f) => f())
  },
  subscribe(f: () => void) { listeners.add(f); return () => { listeners.delete(f) } },
}
