import { useMemo } from 'react'

/** 작은 곡선 그림(라이브러리 항목·고른 물체·조각 작업대가 같이 씀). loop-ui ↔ fragment-bench 순환을 끊으려고 따로 둠(STRUCT-WIRING-01). */
export function Sparkline({ values, width = 120, height = 28, label }: { values: readonly number[]; width?: number; height?: number; label?: string }) {
  const d = useMemo(() => {
    if (values.length < 2) return ''
    const max = Math.max(...values, 1e-6)
    return values.map((v, i) => `${i ? 'L' : 'M'}${((i / (values.length - 1)) * width).toFixed(1)},${(height - 2 - (v / max) * (height - 4)).toFixed(1)}`).join(' ')
  }, [values, width, height])
  return <svg className="sparkline" width={width} height={height} viewBox={`0 0 ${width} ${height}`} role={label ? 'img' : undefined} aria-label={label} aria-hidden={label ? undefined : true}><path d={d} fill="none" stroke="currentColor" strokeWidth="1.5" /></svg>
}
