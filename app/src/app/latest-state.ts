/**
 * GIZMO-COMMIT-01(사용자 2026-11-26 "코드로"): 상태 + 그 상태의 **가장 새 값**(그리기 전에도).
 * React 처리기는 마지막으로 그려진 렌더의 값을 봄 → 화면 줄이 바쁘면 '이동 → 바로 Enter'가 그리기 전 값으로 확정됐다(3D G/R/S, SURVEY_D_H H-D4).
 * 처리기는 ref(넣은 즉시 바뀜)를 읽고, 그리기는 state를 씀. set은 둘을 함께 바꾼다.
 */
import { useCallback, useRef, useState, type MutableRefObject } from 'react'

export function useLatest<T>(initial: T): [T, MutableRefObject<T>, (v: T) => void] {
  const [state, setState] = useState<T>(initial)
  const ref = useRef<T>(initial)
  const set = useCallback((v: T) => { ref.current = v; setState(v) }, [])
  return [state, ref, set]
}
