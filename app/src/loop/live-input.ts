/**
 * PD-08A A3 "Live의 바뀜을 우리 생성 관계의 **입력**으로"(전에는 구조 탭에 보이기만): Live 세트의 값 하나(장치 파라미터·볼륨·팬·템포 …)를
 * 작품의 입력 노드로. Live 장치(CW Bridge)가 그 값들을 10번/초 보내고(watch), 결과 바퀴가 지금 값을 읽는다.
 *  - 노드: kind 'source' · effect external-read · external { program 'ableton', path, par } · 출력 'value' = (원래 값 − 최소) / (최대 − 최소)
 *    최소·최대는 Live가 알려 준 그 파라미터의 범위로 시작하고 **사람이 바꿀 수 있다**(그 범위 안을 0..1로 — 잘라 내지 않음, 넘으면 넘는 대로).
 *  - 정직: 값이 안 오면(끊김·아직 안 옴) 0 + 화면에 "안 옴". 바깥 입력이라 다시 돌리기(같은 결과)에는 기록이 필요(replay.ts needs-record).
 *  - 원본: Live 값을 읽기만 — 바꾸는 것은 구조 탭의 값 고치기(따로, 답을 기다림).
 */
import type { GraphNode, NodeId, Project, RecordingMaterial } from '../model/types.ts'
import { SensorInput } from './sensor-input.ts'

export const LIVE_INPUT_PORT = 'value'
export const MAX_LIVE_INPUTS = 8
export interface LiveTarget { path: string; par: string; label: string }
export const isLiveInput = (n: GraphNode | undefined): n is GraphNode & { external: { program: 'ableton'; path: string; par: string; label: string } } =>
  !!n && n.kind === 'source' && n.external?.program === 'ableton' && !!n.effects?.includes('external-read')

export function liveInputNode(id: string, t: LiveTarget, lo: number, hi: number): GraphNode {
  const a = Number.isFinite(lo) ? lo : 0, b = Number.isFinite(hi) && hi !== a ? hi : a + 1
  return {
    id, kind: 'source', label: `Live 값: ${t.label}`.slice(0, 120), mock: false, effects: ['external-read'], tags: ['live-input'],
    external: { program: 'ableton', path: t.path, par: t.par, label: t.label.slice(0, 128) },
    ports: [{ id: LIVE_INPUT_PORT, label: '값(0..1)', direction: 'out', domain: 'control' }],
    params: [{ id: 'lo', label: '이 값을 0으로', base: a, min: Math.min(a, b) - Math.abs(b - a), max: Math.max(a, b) + Math.abs(b - a) }, { id: 'hi', label: '이 값을 1로', base: b, min: Math.min(a, b) - Math.abs(b - a), max: Math.max(a, b) + Math.abs(b - a) }],
    feedthrough: [],
  }
}

/** 작품의 Live 입력들(작품 순서, 앞 8개) — Live에 "이 값들을 보내 줘"로 보낼 목록 */
export function liveInputTargets(p: Project): { id: NodeId; path: string; par: string }[] {
  return p.composition.nodeOrder.flatMap((id) => { const n = p.composition.nodes[id]; return isLiveInput(n) ? [{ id, path: n.external.path, par: n.external.par }] : [] }).slice(0, MAX_LIVE_INPUTS)
}

/** 받은 원래 값 → 0..1(그 노드의 최소·최대) */
export function normalized(n: GraphNode, raw: number): number {
  const lo = n.params.find((x) => x.id === 'lo')?.base ?? 0, hi = n.params.find((x) => x.id === 'hi')?.base ?? 1
  return hi === lo ? 0 : (raw - lo) / (hi - lo)
}

/**
 * 받은 값 장부(화면 하나 — 모듈 하나). Live가 보낸 watch 순서 = 그 판(rev)의 목록 순서.
 * 목록이 바뀌는 순간과 새 목록의 첫 값 사이에는 옛 순서의 값이 올 수 있어서, Live가 값과 함께 보낸 판이 지금 판일 때만 받는다.
 */
const raw = new Map<string, { value: number | null; at: number }>()
/** PD-12: 값마다 받은 그대로 최근 2분(10번/초 × 120) — 기록 잡기용. 값이 안 온(null) 때는 남기지 않음(끊김은 시간 간격으로 보임) */
const HISTORY = 1200
const history = new Map<string, { at: number; value: number }[]>()
let order: string[] = [], rev = 0
const key = (path: string, par: string) => `${path}\u0000${par}`
const subs = new Set<() => void>()
export const liveInputs = {
  /** 보낸 목록(앱 → Live)과 그 판 */
  setOrder(list: readonly { path: string; par: string }[]): number { order = list.map((x) => key(x.path, x.par)); return ++rev },
  get rev() { return rev },
  /** Live가 보낸 값(그 판의 순서) */
  values(w: { rev: number; values: readonly (number | null)[] }, now = Date.now()) {
    if (w.rev !== rev) return
    const list = w.values
    order.forEach((k, i) => {
      const v = list[i], ok = typeof v === 'number' && Number.isFinite(v)
      raw.set(k, { value: ok ? v : null, at: now })
      if (ok) { const h = history.get(k) ?? []; if (!h.length || h[h.length - 1]!.at < now) h.push({ at: now, value: v }); if (h.length > HISTORY) h.splice(0, h.length - HISTORY); history.set(k, h) }
    })
    subs.forEach((f) => f())
  },
  rawOf(path: string, par: string) { return raw.get(key(path, par)) ?? null },
  /** 결과 바퀴가 읽는 값: 2초 넘게 안 오면 없음(0 — 지어내지 않음) */
  valueFor(p: Project, id: NodeId, now = Date.now()): number | undefined {
    const n = p.composition.nodes[id]
    if (!isLiveInput(n)) return undefined
    const r = raw.get(key(n.external.path, n.external.par))
    if (!r || r.value === null || now - r.at > 2000) return undefined
    return normalized(n, r.value)
  },
  subscribe(f: () => void) { subs.add(f); return () => { subs.delete(f) } },
  /** 시험용 */
  /**
   * 그 Live 값의 최근 seconds초를 **받은 그대로** 기록 재료로(값 · 받은 시각 · 끊김). 0..1 범위는 그 입력 노드의 최소·최대.
   * 기록이 2개보다 적으면 null.
   */
  capture(n: GraphNode, seconds: number, now = Date.now()): RecordingMaterial | null {
    if (!isLiveInput(n)) return null
    const h = (history.get(key(n.external.path, n.external.par)) ?? []).filter((x) => x.at >= now - seconds * 1000)
    if (h.length < 2) return null
    const lo = n.params.find((x) => x.id === 'lo')?.base ?? 0, hi = n.params.find((x) => x.id === 'hi')?.base ?? 1
    const s = new SensorInput({ id: `${n.external.path}.${n.external.par}`, label: n.external.label, min: Math.min(lo, hi), max: Math.max(lo, hi) === Math.min(lo, hi) ? Math.min(lo, hi) + 1 : Math.max(lo, hi), gapAfter: 500 }, 4000)
    for (const x of h) s.push({ device: { clock: 'monotonic', value: x.at, epoch: 0 }, receivedMs: x.at, value: x.value })
    const rec = s.record()
    return { kind: 'recording', rec: { spec: rec.spec, samples: rec.samples.map((x) => ({ device: { clock: 'monotonic', value: x.device.value, epoch: x.device.epoch }, receivedMs: x.receivedMs, value: x.value })), gaps: rec.gaps, dropped: rec.dropped }, sourceId: `${n.external.path}/${n.external.par}`, sourceName: n.external.label }
  },
  reset() { raw.clear(); history.clear(); order = []; rev = 0 },
}
