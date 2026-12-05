/**
 * RT-VIEW-01 RT2: 뷰포트 캔버스에 붙는 장면 빛 렌더 **성능 수**(data-rt-*) — RT3(화면 표시 fps)·RT4(품질 대조)·e2e가 읽음. 1초마다.
 *  data-rt = 'on'(장면 빛) | '' · data-rt-tier · data-rt-scale · data-rt-fps · data-rt-gpu-ms · data-rt-cpu-ms · data-rt-size(내부 그림 W×H) · data-rt-frames · data-rt-lights · data-rt-shadows · data-rt-passes
 */
import { useEffect, useState } from 'react'
import type { GlRenderer } from './blend-gl.ts'
import { rtDebugLabel } from './blend-rt-debug.ts'

export function rtAttrsOf(s: GlRenderer['rt'] | undefined): Record<string, string> {
  if (!s) return { 'data-rt': '' }
  return { 'data-rt': 'on', 'data-rt-tier': s.tier, 'data-rt-scale': String(s.scale), 'data-rt-fps': s.fps.toFixed(1), 'data-rt-gpu-ms': s.gpuMs.toFixed(1), 'data-rt-cpu-ms': s.cpuMs.toFixed(1),
    'data-rt-size': `${s.w}x${s.h}`, 'data-rt-frames': String(s.frames), 'data-rt-lights': String(s.lights), 'data-rt-shadows': String(s.shadows), 'data-rt-passes': String(s.passes), 'data-rt-mode': s.mode ?? 'full' }
}
/** RT-PC-A11Y-01: 렌더러 성능(품질 단계·GPU ms)을 머리글 **글**에도 — data 속성만으로는 사람·접근성 트리(PC 점검 agent-desktop)가 못 읽음. 물체 칸(nodeId)마다 1초마다 */
export interface RtGpu { tier: string; gpuMs: number; /** 지난 1초에 실제로 그린 장 수 */ fps: number; /** RT-BLANK-01: 실시간 길을 낮춘 까닭(머리글 글) */ issue?: string | null
  /** RT-TDR-01: 시험으로 끈 항(CW_RT_OFF·CW_RT_FORCE) · 렌더러가 줄인 것(예 그림자 탭 P43 상한) */ note?: string }
const gpus = new Map<string, RtGpu>(), subs = new Set<() => void>()
export const rtGpu = {
  get: (id: string): RtGpu | null => gpus.get(id) ?? null,
  subscribe(f: () => void) { subs.add(f); return () => { subs.delete(f) } },
  set(id: string, g: RtGpu | null) {
    const o = gpus.get(id)
    if (!g) { if (o) { gpus.delete(id); subs.forEach((f) => f()) } return }
    if (o && o.tier === g.tier && o.gpuMs === g.gpuMs && o.fps === g.fps && (o.issue ?? null) === (g.issue ?? null) && (o.note ?? '') === (g.note ?? '')) return
    gpus.set(id, g); subs.forEach((f) => f())
  },
}
export const TIER_KO: Record<string, string> = { high: '높음', mid: '중간', low: '낮음' }
export function useRtStats(gl: { current: GlRenderer | null }, on: boolean, id?: string): Record<string, string> {
  const [a, setA] = useState<Record<string, string>>({ 'data-rt': '' })
  useEffect(() => {
    if (!on) return
    let last = -1, lastAt = 0
    const t = setInterval(() => {
      const s = gl.current?.rt, at = performance.now()
      setA(rtAttrsOf(s))
      // fps = 지난 1초 동안 실제로 다 그린 장 수(그리기 요청 수가 아님 — GPU가 느리면 요청보다 적음)
      const drawn = s && last >= 0 && at > lastAt ? Math.round(((s.frames - last) * 1000) / (at - lastAt)) : 0
      last = s?.frames ?? -1; lastAt = at
      const issue = gl.current?.rtIssue ?? null // RT-BLANK-01: 스튜디오 빛으로 내려가 장면 빛 수가 없어도 까닭은 글로
      const note = [rtDebugLabel(), ...(s?.cuts ?? []).filter((c) => !c.startsWith('끔 '))].filter(Boolean).join(' · ') // RT-TDR-01
      if (id) rtGpu.set(id, s && s.frames > 0 ? { tier: s.tier, gpuMs: Math.round(s.gpuMs * 10) / 10, fps: Math.max(0, drawn), ...(issue ? { issue } : {}), ...(note ? { note } : {}) } : issue || note ? { tier: '', gpuMs: 0, fps: 0, ...(issue ? { issue } : {}), ...(note ? { note } : {}) } : null)
    }, 1000)
    return () => { clearInterval(t); if (id) rtGpu.set(id, null) }
  }, [on, gl, id])
  return on ? a : OFF
}
const OFF = { 'data-rt': '' }
