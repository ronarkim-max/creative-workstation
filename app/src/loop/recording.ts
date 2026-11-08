/**
 * PD-12 GAP-007 + PD-08A A3: 바깥에서 받은 값(지금은 Live 값)을 **받은 그대로 기록** → 작품 재료(기록 노드).
 *  - 원본: 값·받은 시각(앱 단조 시계 ms)·끊김을 그대로(RecordingMaterial = SensorRecording 모양). 고치지 않는다.
 *  - 읽기(그래프): 작품 시계를 기록 시간으로 — 되풀이·빠르기는 사람이 고르는 값. 사이 값은 'hold'(마지막 값) 또는 'linear'(직선, 보간이라고 표시).
 *    끊긴 구간·기록 밖은 0(지어내지 않음) — 몇 %가 끊김/보간인지 사실로 말함.
 *  - 바깥 입력 노드와 달리 기록 노드는 **결정적**(같은 기록 → 같은 결과) — 다시 돌리기·나란히 재기·소리 파일로 그리기에 그대로 쓸 수 있다.
 */
import type { GraphNode, RecordingMaterial } from '../model/types.ts'
import { replay, type SensorInput } from './sensor-input.ts'

export const RECORDING_PORT = 'value'
export const isRecordingNode = (n: GraphNode | undefined): n is GraphNode & { material: RecordingMaterial } => !!n && n.kind === 'source' && n.material?.kind === 'recording'

export function recordingNode(id: string, m: RecordingMaterial): GraphNode {
  return {
    id, kind: 'source', label: `기록: ${m.sourceName}`.slice(0, 120), mock: false, effects: ['pure', 'reads-time'], tags: ['recorded', 'measured'],
    ports: [{ id: RECORDING_PORT, label: '값(0..1)', direction: 'out', domain: 'control' }],
    params: [
      { id: 'linear', label: '사이 값: 1 직선(보간, 기본 — GAP-030) · 0 마지막 값(원본 그대로)', base: 1, min: 0, max: 1 },
      { id: 'speed', label: '빠르기', base: 1, min: 0.25, max: 4 },
      { id: 'loop', label: '되풀이(1) · 한 번(0)', base: 1, min: 0, max: 1 },
    ],
    feedthrough: [],
    material: structuredClone(m),
  }
}

const books = new WeakMap<RecordingMaterial, SensorInput>()
const bookOf = (m: RecordingMaterial) => { let b = books.get(m); if (!b) { b = replay(m.rec as never); books.set(m, b) } return b }
const param = (n: GraphNode, id: string, d: number) => { const v = n.params.find((p) => p.id === id)?.base; return typeof v === 'number' && Number.isFinite(v) ? v : d }

/** 작품 시각 t(초)의 기록 값(0..1, 그 기록의 최소~최대) · 등급(원본/보간/유지/끊김/기록 밖) */
export function recordingAt(n: GraphNode & { material: RecordingMaterial }, t: number): { value: number; grade: 'exact' | 'interpolated' | 'held' | 'gap' | 'unrecorded' } {
  const m = n.material, s = m.rec.samples
  if (s.length < 2 || !Number.isFinite(t) || t < 0) return { value: 0, grade: 'unrecorded' }
  const a = s[0]!.device.value, z = s[s.length - 1]!.device.value, span = z - a
  let local = t * 1000 * Math.min(4, Math.max(0.25, param(n, 'speed', 1)))
  if (param(n, 'loop', 1) >= 0.5) local = span > 0 ? local % span : 0
  else if (local > span) return { value: 0, grade: 'unrecorded' }
  const r = bookOf(m).valueAt(a + local, param(n, 'linear', 0) >= 0.5 ? 'linear' : 'hold')
  if (r.value === null) return { value: 0, grade: r.grade }
  const { min, max } = m.rec.spec
  return { value: (r.value - min) / (max - min), grade: r.grade }
}

/** 사람·AI가 읽는 기록 사실 */
export function recordingFacts(m: RecordingMaterial): string {
  const s = m.rec.samples, span = s.length > 1 ? (s[s.length - 1]!.device.value - s[0]!.device.value) / 1000 : 0
  return `기록(받은 그대로): 값 ${s.length}개 · ${span.toFixed(1)}초 · 끊김 ${m.rec.gaps.length}번${m.rec.dropped ? ` · 넘쳐 버린 값 ${m.rec.dropped}개` : ''} · 범위 ${m.rec.spec.min}~${m.rec.spec.max}${m.rec.spec.unit ? ` ${m.rec.spec.unit}` : ''}`
}
