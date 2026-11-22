/**
 * RT-VIEW-01 RT2: 뷰포트 캔버스에 붙는 장면 빛 렌더 **성능 수**(data-rt-*) — RT3(화면 표시 fps)·RT4(품질 대조)·e2e가 읽음. 1초마다.
 *  data-rt = 'on'(장면 빛) | '' · data-rt-tier · data-rt-scale · data-rt-fps · data-rt-gpu-ms · data-rt-cpu-ms · data-rt-size(내부 그림 W×H) · data-rt-frames · data-rt-lights · data-rt-shadows · data-rt-passes
 */
import { useEffect, useState } from 'react'
import type { GlRenderer } from './blend-gl.ts'

export function rtAttrsOf(s: GlRenderer['rt'] | undefined): Record<string, string> {
  if (!s) return { 'data-rt': '' }
  return { 'data-rt': 'on', 'data-rt-tier': s.tier, 'data-rt-scale': String(s.scale), 'data-rt-fps': s.fps.toFixed(1), 'data-rt-gpu-ms': s.gpuMs.toFixed(1), 'data-rt-cpu-ms': s.cpuMs.toFixed(1),
    'data-rt-size': `${s.w}x${s.h}`, 'data-rt-frames': String(s.frames), 'data-rt-lights': String(s.lights), 'data-rt-shadows': String(s.shadows), 'data-rt-passes': String(s.passes) }
}
export function useRtStats(gl: { current: GlRenderer | null }, on: boolean): Record<string, string> {
  const [a, setA] = useState<Record<string, string>>({ 'data-rt': '' })
  useEffect(() => {
    if (!on) return
    const t = setInterval(() => setA(rtAttrsOf(gl.current?.rt)), 1000)
    return () => clearInterval(t)
  }, [on, gl])
  return on ? a : OFF
}
const OFF = { 'data-rt': '' }
