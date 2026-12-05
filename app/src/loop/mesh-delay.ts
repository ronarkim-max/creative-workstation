/**
 * #119-C 지연 끼우기의 "짧은 입력도 보장"(사용자 결정 11-27 "코드로: 짧은 입력도 보장 (권장)" — DECISION_REQUESTS 끝 · DEV_CHECKS §19 8차).
 *
 * 그전: 지연은 받기 값의 10 Hz 표본 기록(ReadHistory)을 지금 바퀴 시각 − 지연에서 읽었다. 바퀴 간격이 바쁠 때 길어지면(예: 400 ms) 두 바퀴의
 * '늦춰 읽는 자리' 사이에 표본이 둘 이상 들어 그 가운데 한 바퀴짜리 값(짧은 펄스)을 건너뛰었다 — 지연 뒤에 안 나옴.
 * 지금: 받기 값이 **바뀐 때**(그 바퀴 시각)를 사건으로 적고, 그 사건이 지연 뒤 나와야 할 때(바뀐 때 + 길의 지연 합)를 줄(DelayQueue)에 넣는다.
 * 그물 중계기는 그때마다(타이머 — 바쁘면 늦게 불려도) **그 시각으로** 지연된 보내기를 계산해 보내고, 바퀴마다 지난 자리를 먼저 순서대로 비운다.
 * → 바뀐 값은 하나도 빠지지 않고, 바뀐 순서 그대로, 타이머가 제때면 바뀐 간격 그대로 나간다(바쁘면 늦지만 순서·빠짐없음은 그대로 — 간격은 줄 수 있음).
 * 한계(그대로 둠): 받기 값 자체는 그물 바퀴가 읽을 때만 안다 — 두 바퀴 사이에 왔다 사라진 값은 지연 없는 길처럼 못 본다.
 * 앱 안 Blender 잰 값(blendNow)은 시각 기록이 없어 지연 계산에서도 지금 값이다(이 고침 밖 — 예전과 같음).
 */
import type { NodeId, Project } from '../model/types.ts'
import { isBlendNode } from '../model/blend.ts'
import { CONTROL_TICK_S, MAX_CONTROL_DEPTH, zeroDelayCycleEdges } from './control-graph.ts'
import { HISTORY_S } from './mesh-eval.ts'
import { isMeshRead, isMeshWrite, meshDrivenPorts } from './mesh.ts'
import { driveId } from './mesh-embed.ts'

export interface DelayPaths {
  /** 받기마다 그 받기에서 보내기(또는 모는 장면 입력)까지 가는 길의 지연 합(초, > 0만 · 같은 값은 하나로) */
  lags: Map<NodeId, number[]>
  /** 지연을 거치는 길이 하나라도 있는 보내기 노드 id · 장면 입력 driveId */
  writes: Set<NodeId>
}
const EPS = 1e-6
/** 그물 계산(mesh-eval meshEval)과 같은 길: 막힌 0 지연 되먹임 연결은 빼고, 받기·내장 Blender 장면에서 멈춤 */
export function delayPaths(p: Project): DelayPaths {
  const c = p.composition, blocked = zeroDelayCycleEdges(c), lags = new Map<NodeId, number[]>(), writes = new Set<NodeId>()
  const into = (id: NodeId, port?: string) => c.edgeOrder.map((e) => c.edges[e]!).filter((e) => !!e && !blocked.has(e.id) && e.target.nodeId === id && (port === undefined || e.target.portId === port) && !!c.nodes[e.source.nodeId])
  const walk = (write: NodeId, id: NodeId, port: string | undefined, acc: number, depth: number, seen: Set<string>) => {
    for (const e of into(id, port)) {
      const n = c.nodes[e.source.nodeId]!
      if (isMeshRead(n)) {
        if (acc > EPS) { const a = lags.get(n.id) ?? []; if (!a.some((x) => Math.abs(x - acc) < EPS)) a.push(acc); lags.set(n.id, a); writes.add(write) }
        continue
      }
      if (isBlendNode(n) || depth >= MAX_CONTROL_DEPTH) continue
      const next = acc + (n.kind === 'delay' && n.delay?.unit === 'control-ticks' ? n.delay.amount * CONTROL_TICK_S : 0)
      if (next > HISTORY_S) continue // 기록보다 먼 지연은 meshEval도 '없음'
      const k = `${n.id}@${next.toFixed(6)}`
      if (seen.has(k)) continue
      seen.add(k)
      walk(write, n.id, undefined, next, depth + 1, seen)
    }
  }
  for (const id of c.nodeOrder) if (isMeshWrite(c.nodes[id])) walk(id, id, 'in', 0, 0, new Set())
  for (const d of meshDrivenPorts(p)) walk(driveId(d.nodeId, d.port), d.nodeId, d.port, 0, 0, new Set())
  for (const a of lags.values()) a.sort((x, y) => x - y)
  return { lags, writes }
}

/**
 * 지연된 사건이 나와야 할 그물 시각(초)의 줄. 한 번 계산한 시각(mark)보다 앞의 것은 받지 않음(그물 계산 시각이 늘 앞으로만 감 —
 * 지연 없는 길이 과거 값으로 되돌아가지 않음).
 */
export class DelayQueue {
  private xs: number[] = []
  private done = -Infinity
  /** 이 시각에 나와야 할 사건 — 이미 계산한 시각 이하이거나 같은 시각이 있으면 무시. 넣었으면 true */
  add(t: number): boolean {
    if (!Number.isFinite(t) || t <= this.done + EPS || this.xs.some((x) => Math.abs(x - t) < EPS)) return false
    let i = this.xs.length; while (i > 0 && this.xs[i - 1]! > t) i--
    this.xs.splice(i, 0, t)
    return true
  }
  /** upTo 이하의 사건 시각을 순서대로 꺼냄 · 계산한 시각을 upTo로 */
  take(upTo: number): number[] {
    let n = 0; while (n < this.xs.length && this.xs[n]! <= upTo + EPS) n++
    const out = this.xs.splice(0, n)
    this.mark(upTo)
    return out
  }
  /** 그물이 이 시각으로 계산했음(바퀴) */
  mark(t: number) { if (t > this.done) this.done = t }
  get size() { return this.xs.length }
  next(): number | undefined { return this.xs[0] }
  clear() { this.xs = []; this.done = -Infinity }
}

/** 받기 값이 바뀌었나(앞 표본과 비교 — 처음 값 · 끊겼다 다시 온 값도 바뀜) */
export const changed = (prev: number | undefined, v: number) => prev === undefined || !Number.isFinite(prev) || Math.abs(prev - v) > 1e-9 * Math.max(1, Math.abs(v))
