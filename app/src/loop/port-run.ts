/**
 * PK-10 이식 미리 보기의 실행 부분 — 새 엔진이 아니라 **결과 화면과 같은 결과 바퀴(SimLive.step) + 같은 조절 계산(controlAt)**을 정해진 바퀴(시각·간격)로 돌린다.
 *  - 포트 값 재기(probe): 출력 포트는 "x 그대로" 식 노드를 잠깐 이은 **사본**에서 controlAt으로 읽는다(작품은 안 바뀜). 입력 포트는 그 포트로 들어오는 값을 그대로 읽는다.
 *  - 바퀴: 작품 B의 결과 화면 기록(PK-09 TrajectoryRecorder — B가 실제로 돈 시각·간격·바깥 입력 받은 그대로)이 있으면 그것, 없으면 A 기록의 바퀴, 그것도 없으면 1/30초 4초.
 *    바깥 입력은 기록이 없으면 0(그렇다고 경고 — 지어내지 않음).
 */
import type { NodeId, Project } from '../model/types.ts'
import { controlAt, isExternalInput } from './control-graph.ts'
import { SimLive } from './sim-live.ts'
import { exprNode } from './templates.ts'
import type { TrajectoryRecorder } from './trajectory.ts'

/** 잴 포트: out = 노드의 출력 포트 값 · in = 그 입력 포트로 들어오는 값(연결 합) */
export interface PortProbe { key: string; nodeId: NodeId; portId: string; direction?: 'out' | 'in' }
export interface ProbeProject { p: Project; reads: { nodeId: NodeId; portId: string }[] }

/** 출력 포트마다 "x 그대로" 식 노드를 이은 사본(결과에 안 닿음 — 상태 노드가 도는 범위·값은 그대로). 원래 작품은 안 바뀜 */
export function probeProject(p: Project, probes: readonly PortProbe[]): ProbeProject {
  const nodes = { ...p.composition.nodes }, edges = { ...p.composition.edges }, nodeOrder = [...p.composition.nodeOrder], edgeOrder = [...p.composition.edgeOrder]
  const reads = probes.map((q, i) => {
    if (q.direction === 'in') return { nodeId: q.nodeId, portId: q.portId }
    const id = `__probe-${i}`, eid = `__probe-edge-${i}`
    nodes[id] = exprNode(id, 'x'); nodeOrder.push(id)
    edges[eid] = { id: eid, source: { nodeId: q.nodeId, portId: q.portId }, target: { nodeId: id, portId: 'in' } }; edgeOrder.push(eid)
    return { nodeId: id, portId: 'in' }
  })
  return { p: { ...p, composition: { nodes, edges, nodeOrder, edgeOrder } }, reads }
}
export function probeValues(pp: ProbeProject, live: ReadonlyMap<NodeId, number>, t: number): (number | null)[] {
  return pp.reads.map((r) => { const v = controlAt(pp.p, r.nodeId, r.portId, t, undefined, live); return Number.isFinite(v) ? v : null })
}

export interface RunGrid { t: number[]; dt: number[]; from: string }
/** 1/30초 간격 seconds초(기록이 없을 때) */
export const plainGrid = (seconds = 4, dt = 1 / 30, start = 0): RunGrid => { const n = Math.round(seconds / dt); return { t: Array.from({ length: n }, (_, i) => start + (i + 1) * dt), dt: Array.from({ length: n }, () => dt), from: `앱 안 고정 간격 ${Math.round(1 / dt)}번/초 ${seconds}초` } }
/** 시작부터 지난 시간(바퀴 끝 기준) — 서로 다른 바퀴 둘을 같은 "지난 시간"으로 맞출 때 */
export const elapsedOf = (g: Pick<RunGrid, 't' | 'dt'>) => { const t0 = (g.t[0] ?? 0) - (g.dt[0] ?? 0); return g.t.map((x) => x - t0) }
/** 지난 시간 e에 그 바퀴 열의 값(그 시간 이하 마지막 바퀴 — 앞으로 당겨 쓰지 않음). 없으면 null */
export function valueAtElapsed(elapsed: readonly number[], values: readonly (number | null)[], e: number): number | null {
  let lo = 0, hi = elapsed.length - 1, at = -1
  while (lo <= hi) { const mid = (lo + hi) >> 1; if (elapsed[mid]! <= e + 1e-9) { at = mid; lo = mid + 1 } else hi = mid - 1 }
  return at < 0 ? null : (values[at] ?? null)
}

/** 작품 B의 결과 화면 기록(최근 seconds초): 바퀴 시각·간격 + B의 바깥 입력이 받은 그대로 값. 기록이 없으면 null */
export interface PortEnvironment extends RunGrid { ext: Map<NodeId, (number | null)[]> }
export function environmentOf(rec: TrajectoryRecorder | null | undefined, p: Project, seconds = 10): PortEnvironment | null {
  if (!rec || !rec.ticks.length) return null
  const end = rec.ticks[rec.ticks.length - 1]!
  // 끊김 없는 마지막 구간만(바퀴 번호가 이어지는 것)
  const take: typeof rec.ticks = []
  for (let i = rec.ticks.length - 1; i >= 0; i--) { const tk = rec.ticks[i]!; if (tk.t < end.t - seconds) break; if (take.length && take[0]!.seq !== tk.seq + 1) break; take.unshift(tk) }
  if (take.length < 2) return null
  const ext = new Map<NodeId, (number | null)[]>()
  for (const id of p.composition.nodeOrder) if (isExternalInput(p.composition.nodes[id])) ext.set(id, take.map((tk) => (tk.ext.has(id) ? tk.ext.get(id)! : null)))
  return { t: take.map((x) => x.t), dt: take.map((x) => x.dt), ext, from: `작품 B의 결과 화면 기록 ${(take[take.length - 1]!.t - take[0]!.t + take[0]!.dt).toFixed(1)}초(실제 바퀴 간격·바깥 입력 받은 그대로)` }
}

export interface RunResult { live: Map<string, (number | null)[]>; probes: (number | null)[][]; book: SimLive }
/**
 * 작품 하나를 정해진 바퀴로 돌린다(같은 SimLive.step). prime = 장부를 만든 뒤(시간 흐르기 전) 상태 넣기 · input = 바깥 입력 값(k번째 바퀴).
 * keys = 바퀴마다 남길 결과 바퀴 값 열쇠(live "id" / "id:port").
 */
export function runProject(p: Project, grid: Pick<RunGrid, 't' | 'dt'>, o: { input?: (id: NodeId, k: number) => number | undefined; prime?: (book: SimLive) => void; probes?: readonly PortProbe[]; keys?: readonly string[] } = {}): RunResult {
  const book = new SimLive()
  let k = 0
  if (o.input) book.externalInput = (id) => o.input!(id, k)
  book.prepare(p)
  o.prime?.(book)
  const pp = o.probes?.length ? probeProject(p, o.probes) : null
  const live = new Map<string, (number | null)[]>((o.keys ?? []).map((x) => [x, []]))
  const probes: (number | null)[][] = (o.probes ?? []).map(() => [])
  for (k = 0; k < grid.t.length; k++) {
    const now = book.step(p, grid.t[k]!, grid.dt[k]!)
    for (const [key, arr] of live) { const v = now.get(key); arr.push(typeof v === 'number' && Number.isFinite(v) ? v : null) }
    if (pp) probeValues(pp, now, grid.t[k]!).forEach((v, i) => probes[i]!.push(v))
  }
  return { live, probes, book }
}

/** 두 열(같은 지난 시간 기준)의 차이 — 점수가 아니라 원시 수치(최대 차·RMS·처음 달라진 시각·범위) */
export interface SeriesDiff { maxAbs: number | null; rms: number | null; divergedAt: number | null; compared: number }
export function diffSeries(e: readonly number[], a: readonly (number | null)[], b: readonly (number | null)[], tol = 1e-6): SeriesDiff {
  let max = 0, sq = 0, n = 0, div: number | null = null
  for (let i = 0; i < e.length; i++) {
    const x = a[i], y = b[i]
    if (x === null || x === undefined || y === null || y === undefined) continue
    const d = Math.abs(x - y); n++; sq += d * d; if (d > max) max = d
    if (div === null && d > tol) div = e[i]!
  }
  return n ? { maxAbs: max, rms: Math.sqrt(sq / n), divergedAt: div, compared: n } : { maxAbs: null, rms: null, divergedAt: null, compared: 0 }
}
