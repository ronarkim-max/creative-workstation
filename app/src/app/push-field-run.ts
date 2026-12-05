/**
 * #118 대조 틀을 묶인 앱·시험에서 부르는 입구(다른 *-run.ts와 같은 방식 — 전역 이름 하나). 화면 단추는 만들지 않는다(새 UX 아님 — 3단계에서 결과 보기에 붙음).
 * compare(): 같은 seed·같은 고정 dt로 CPU 기준과 WebGPU를 N단계 돌려 차이·합의 오차 안인지·계산 길 표시 글을 돌려준다. PC 실측(요청표 83)도 이 입구를 쓴다.
 */
import { PUSH_TOLERANCE, comparePushStates, initPushState, insideRatio, pushFieldSettings, withinTolerance } from '../loop/push-field.ts'
import { PushFieldGpu, probeWebGpu, pushBackendLabel, runPushBoth } from './push-field-gpu.ts'
import { pushHosts, pushHostsSnapshot } from './push-field-host.ts'
import { pushPickLog } from './push-pick.ts'

export async function pushFieldCompare(o: { params?: { id: string; base: number }[]; steps?: number; dt?: number } = {}) {
  const s = pushFieldSettings(o.params ?? []), steps = Math.max(1, Math.min(10000, Math.round(o.steps ?? 120))), dt = o.dt ?? 1 / 60
  const r = await runPushBoth(s, dt, steps)
  const diff = r.gpu ? comparePushStates(r.cpu, r.gpu, s.count) : null
  // 대조가 헛되지 않은지: GPU 상태가 처음 상태에서 실제로 움직였나(안 돌았는데 차이 0인 경우를 걸러냄)
  const moved = r.gpu ? comparePushStates({ ...initPushState(s.count, s.seed, s.bound), inside: 0 }, r.gpu, s.count).maxPos : null
  const kind = r.gpu ? 'webgpu' as const : 'cpu' as const, ran = r.ran
  return {
    settings: s, steps, dt, probe: r.probe, backend: kind, label: pushBackendLabel({ kind, probe: r.probe, count: s.count, ran }),
    diff, moved, ok: diff ? withinTolerance(diff) : null, tolerance: PUSH_TOLERANCE, cpuMs: r.cpuMs, gpuMs: r.gpuMs, draw: r.draw,
    ran, insideCpu: insideRatio(r.cpu, ran), insideGpu: r.gpu ? r.gpu.inside / Math.max(1, s.count) : null, counters: { ...PushFieldGpu.counters },
  }
}

;(globalThis as unknown as { __cwPushField?: unknown }).__cwPushField = {
  probe: probeWebGpu, compare: pushFieldCompare,
  // 3단계(결과 화면에 붙은 실행기): 지금 상태 · 시험 손잡이(장치 손실 흉내 · 요약 답 늦추기) — 화면 단추 없음
  hosts: pushHostsSnapshot, gpuCounters: () => ({ ...PushFieldGpu.counters }),
  loseDevice: (id: string) => pushHosts().some((h) => h.loseDevice(id)),
  delayRead: (ms: number) => { for (const h of pushHosts()) h.delayReadMs = Math.max(0, ms) },
  // 남은 일: 고르기 기록(요청·답 시각 — 바퀴를 막지 않았는지) · 결과 화면 픽셀에서 입자 자리(e2e가 누를 곳 — CPU 길은 장부 배열, GPU 길은 그 조각을 읽음)
  pickLog: () => pushPickLog.map((x) => ({ ...x })),
  screenOf: async (nodeId: string, i: number) => {
    const c = document.querySelector<HTMLCanvasElement>('[data-testid=clean-result-canvas]'); if (!c) return null
    const r = c.getBoundingClientRect()
    for (const h of pushHosts()) { const e = h.book?.pushes.get(nodeId); if (e?.backend === 'cpu' && e.cpu) return { x: r.left + (e.cpu.pos[4 * i]! / e.settings.bound * 0.5 + 0.5) * r.width, y: r.top + (0.5 - e.cpu.pos[4 * i + 1]! / e.settings.bound * 0.5) * r.height, tick: e.cpu.tick } }
    for (const h of pushHosts()) { const run = h.runs.get(nodeId); const g = run?.gpu; if (g) { const all = await g.read(); return { x: r.left + (all.pos[4 * i]! / g.bound * 0.5 + 0.5) * r.width, y: r.top + (0.5 - all.pos[4 * i + 1]! / g.bound * 0.5) * r.height, tick: all.tick } } }
    return null
  },
}
