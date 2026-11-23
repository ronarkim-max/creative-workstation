/**
 * PD-08A S1 "Live 드럼 패턴에서 머뭇거림을 꺼내 다른 현상을 만든다"(PD08A 심화 설계 5절 S1 — PROPOSED, 첫 조각).
 *
 * Live MIDI 클립의 노트를 **원래 값 그대로**(NoteMaterial) 노드에 남기고, 거기서 리듬 성질을 계산해 조절 신호로 낸다:
 *  - hit  : 마지막 타격의 세기(0..1) × e^(−지난 시간/Decay) — Live 확률(probability)은 Live가 재생 때 정하므로 여기서는 기대값(세기×확률)
 *  - push : 마지막 타격이 박자 칸에서 얼마나 밀리고 당겼나 d = start − Q(start), 칸 크기로 나눔(−0.5 당김 … +0.5 밀림), 다음 타격까지 유지
 *  - rest : 지금 멈춤 — 마지막 타격 뒤 Rest 박이 지나면 0 → 1로 오름(머뭇거림·쉼)
 * 정직(재료의 층 구분, 설계 1절 2):
 *  - 측정: 노트 시작·세기·확률·길이 — Live 원본에서 바로 계산(measured).
 *  - 해석: 박자 칸(Grid, 박당 몇 칸)은 **사람이 고르는 값**이다. 같은 노트도 칸이 바뀌면 "밀림"이 달라진다 — 숨기지 않고 값으로 둔다.
 *  - 모름: 이 리듬을 만든 원래 생성 규칙(사람이 쳤는지, 어떤 장치가 만들었는지)은 노트에서 알 수 없다 — 지어내지 않는다.
 * 시계: 작품 시계(초) × Tempo/60 = 박. Live 재생 위치와 맞춘 것이 아니다(Link·song position은 A5).
 * 원본 클립이 Live에서 바뀌어도 이 노드는 자동으로 다시 읽지 않는다(읽은 때의 사본 — 다시 읽기는 사람이 누름).
 */
import type { GraphNode, LiveNoteRaw, NoteMaterial } from '../model/types.ts'

export const GROOVE_PORTS = { hit: 'hit', push: 'push', rest: 'rest' } as const
export const isGrooveNode = (n: GraphNode | undefined): n is GraphNode & { material: NoteMaterial } => !!n && n.kind === 'source' && n.material?.kind === 'notes'

const clampTo = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v))
const param = (n: GraphNode, id: string, d: number) => { const v = n.params.find((p) => p.id === id)?.base; return typeof v === 'number' && Number.isFinite(v) ? v : d }

export function grooveNode(id: string, material: NoteMaterial): GraphNode {
  return {
    id, kind: 'source', label: `Live 리듬: ${material.sourceName || material.sourceId}`.slice(0, 120), mock: false,
    effects: ['pure', 'reads-time'], tags: ['live-clip', 'measured'],
    ports: [
      { id: GROOVE_PORTS.hit, label: '타격(세기)', direction: 'out', domain: 'control' },
      { id: GROOVE_PORTS.push, label: '밀림·당김', direction: 'out', domain: 'control' },
      { id: GROOVE_PORTS.rest, label: '멈춤', direction: 'out', domain: 'control' },
    ],
    params: [
      { id: 'grid', label: '박자 칸(박당, 해석)', base: 4, min: 1, max: 12 },
      { id: 'decay', label: '타격 사라짐', base: 0.2, min: 0.02, max: 2, unit: 's' },
      { id: 'rest', label: '멈춤으로 볼 쉼', base: 1, min: 0.25, max: 8, unit: 'beat' },
      { id: 'tempo', label: '템포', base: clampTo(Math.round(material.tempo * 100) / 100, 20, 300), min: 20, max: 300, unit: 'BPM' },
    ],
    feedthrough: [],
    material: structuredClone(material),
  }
}

/** 한 시각에 친 노트들 = 한 타격(코드·여러 북). 뮤트된 노트는 Live도 안 치므로 뺀다(원본에는 남음). */
export interface Onset { beat: number; velocity: number; expected: number; pitches: number[] }
export function onsetsOf(m: NoteMaterial): Onset[] {
  const out: Onset[] = []
  for (const n of [...m.notes].filter((x) => !x.mute).sort((a, b) => a.start - b.start)) {
    const last = out[out.length - 1]
    if (last && Math.abs(last.beat - n.start) < 1e-4) { last.velocity = Math.max(last.velocity, n.velocity); last.expected = Math.max(last.expected, n.velocity * n.probability); last.pitches.push(n.pitch); continue }
    out.push({ beat: n.start, velocity: n.velocity, expected: n.velocity * n.probability, pitches: [n.pitch] })
  }
  return out
}

/** 박자 칸과의 어긋남(칸 단위, −0.5..0.5). grid = 박당 칸 수 */
export const offsetOf = (beat: number, grid: number) => { const g = Math.max(1, grid), x = beat * g; return x - Math.ceil(x - 0.5) } // 꼭 반 칸이면 밀림(+0.5)으로 봄

const cache = new WeakMap<NoteMaterial, Onset[]>()
const onsetsCached = (m: NoteMaterial) => { let o = cache.get(m); if (!o) { o = onsetsOf(m); cache.set(m, o) } return o }

/** 작품 시각 t(초)의 그 출력 값. 결정적(같은 t → 같은 값). */
export function grooveAt(n: GraphNode & { material: NoteMaterial }, port: string, t: number): number {
  const m = n.material, on = onsetsCached(m), L = m.lengthBeats
  if (!on.length || !(L > 0) || !Number.isFinite(t) || t < 0) return 0
  const tempo = clampTo(param(n, 'tempo', m.tempo), 20, 300), beatsNow = (t * tempo) / 60
  const cycle = Math.floor(beatsNow / L), local = beatsNow - cycle * L
  // 지금 이전의 마지막 타격(이 바퀴에 없으면 앞 바퀴의 마지막 — 처음 바퀴 전에는 없음)
  let i = -1
  for (let k = on.length - 1; k >= 0; k--) if (on[k]!.beat <= local + 1e-9) { i = k; break }
  let lastBeat: number, last: Onset
  if (i >= 0) { last = on[i]!; lastBeat = cycle * L + last.beat }
  else { if (cycle === 0) return 0; last = on[on.length - 1]!; lastBeat = (cycle - 1) * L + last.beat }
  const sinceBeats = beatsNow - lastBeat, sinceSec = (sinceBeats * 60) / tempo
  if (port === GROOVE_PORTS.hit) return (last.expected / 127) * Math.exp(-sinceSec / clampTo(param(n, 'decay', 0.2), 0.02, 2))
  if (port === GROOVE_PORTS.push) return offsetOf(last.beat, Math.round(param(n, 'grid', 4)))
  if (port === GROOVE_PORTS.rest) { const thr = clampTo(param(n, 'rest', 1), 0.25, 8); return sinceBeats <= thr ? 0 : Math.min(1, (sinceBeats - thr) / thr) }
  return 0
}

/** 사람·AI가 읽는 리듬 사실: 측정한 것과 해석(박자 칸)에 기댄 것을 나눠 말한다. */
export interface GrooveFacts { onsets: number; notes: number; muted: number; lengthBeats: number; tempo: number; meanAbsMs: number; earliestMs: number; latestMs: number; swing: number | null; rests: number; ioiBeats: { min: number; max: number } | null }
export function grooveFacts(m: NoteMaterial, grid = 4, restBeats = 1): GrooveFacts {
  const on = onsetsOf(m), msPerBeat = 60000 / m.tempo, g = Math.max(1, Math.round(grid))
  const offs = on.map((o) => offsetOf(o.beat, g) / g * msPerBeat)
  // 스윙: 8분 뒷박(박 + 0.5) 근처 타격이 얼마나 늦나(박의 비율, 0.5 = 곧음, 0.66 ≈ 셋잇단 스윙) — 뒷박 타격이 없으면 null
  const offbeats = on.map((o) => o.beat % 1).filter((f) => f > 0.3 && f < 0.8)
  const swing = offbeats.length ? offbeats.reduce((s, f) => s + f, 0) / offbeats.length : null
  const iois = on.map((o, k) => (k + 1 < on.length ? on[k + 1]!.beat : on[0]!.beat + m.lengthBeats) - o.beat)
  return {
    onsets: on.length, notes: m.notes.length, muted: m.notes.filter((n) => n.mute).length, lengthBeats: m.lengthBeats, tempo: m.tempo,
    meanAbsMs: offs.length ? offs.reduce((s, v) => s + Math.abs(v), 0) / offs.length : 0,
    earliestMs: offs.length ? Math.min(...offs) : 0, latestMs: offs.length ? Math.max(...offs) : 0, swing,
    rests: iois.filter((d) => d > restBeats + 1e-9).length,
    ioiBeats: iois.length ? { min: Math.min(...iois), max: Math.max(...iois) } : null,
  }
}
export function grooveFactText(f: GrooveFacts, grid: number): string[] {
  const r = (v: number) => (Math.round(v * 10) / 10).toFixed(1)
  return [
    `측정(Live 원본): 타격 ${f.onsets}번(노트 ${f.notes}개${f.muted ? `, 뮤트 ${f.muted}` : ''}) · ${f.lengthBeats}박 · ${f.tempo} BPM${f.ioiBeats ? ` · 타격 사이 ${r(f.ioiBeats.min)}~${r(f.ioiBeats.max)}박` : ''}${f.swing !== null ? ` · 뒷박 위치 평균 ${f.swing.toFixed(2)}박(0.50=곧음)` : ''}`,
    `해석(박자 칸 박당 ${grid} — 바꿀 수 있음): 칸에서 평균 ${r(f.meanAbsMs)}ms 어긋남 · 가장 당김 ${r(f.earliestMs)}ms · 가장 밀림 ${r(f.latestMs)}ms · 멈춤(쉼이 길게) ${f.rests}번`,
    '모름: 이 리듬을 만든 원래 규칙(사람 연주·장치)은 노트에서 알 수 없어요 — 위 성질은 노트에서 계산한 것',
  ]
}

/**
 * S1의 되돌려 보내기: 지금 작품의 값(values — 타격마다 하나)을 **원래 타격 시각 그대로** 새 클립 노트로(리듬은 Live 원본, 높이·세기는 작품).
 * 높이: base 음에서 values를 0..span 반음으로 폄(음계로 반올림하지 않음 — 사람이 Live에서 고침). 원래 노트 길이 유지.
 */
export function notesOnGroove(m: NoteMaterial, values: readonly number[], base = 36, span = 24): { pitch: number; start: number; duration: number; velocity: number }[] {
  const on = onsetsOf(m), lo = Math.min(...values), hi = Math.max(...values), w = hi - lo || 1
  const dur = (o: Onset) => Math.min(...m.notes.filter((n) => !n.mute && Math.abs(n.start - o.beat) < 1e-4).map((n) => n.duration))
  return on.map((o, k) => {
    const v = values[k] ?? lo, u = (v - lo) / w
    return { pitch: clampTo(Math.round(base + u * span), 0, 127), start: Math.min(o.beat, m.lengthBeats - 1e-3), duration: Math.max(0.01, Math.min(dur(o), m.lengthBeats)), velocity: clampTo(Math.round(o.velocity), 1, 127) }
  })
}
export type { LiveNoteRaw }
