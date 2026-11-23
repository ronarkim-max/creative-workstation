/**
 * PK-11 부분 채택 — 미리 넣어 보기(사본) · 기여 재기 · 궤적 구간 채택.
 * 원래 작품에 실제로 넣는 것은 기존 길(proposalFromPicks → 원래 작품 실행 취소 1번)이고, 여기는 **사본**에서만 계산한다(원래·버전·라이브러리 안 바뀜).
 */
import type { NodeId, Project, RecordingMaterial } from '../model/types.ts'
import type { CommandState } from '../model/commands.ts'
import { proposalFromPicks, type PickedItem, type Version } from './branch.ts'
import { adoptNeeds, type AdoptItem, type AdoptPlan } from './adopt-plan.ts'
import { runDoc } from './adopt-compare.ts'
import { plainGrid } from './port-run.ts'
import { recordingNode } from './recording.ts'
import { fnv1a } from './closure.ts'

/** 고른 것을 원래(on — 없으면 갈라질 때)에 넣어 본 사본. 넣을 수 없으면 이유 */
export function adoptedDoc(v: Version, picks: readonly PickedItem[], on?: CommandState): { ok: true; document: Project } | { ok: false; message: string } {
  const r = proposalFromPicks(v, picks, '미리 넣어 보기', on)
  if (!r.ok) return { ok: false, message: r.error.message }
  return { ok: true, document: r.preview.document }
}

export interface Contribution {
  key: string; label: string
  /** changes = 이 항목만(+필수) 넣으면 고른 물체 출력이 바뀜 · same = 이 조건에서 안 바뀜 · blocked = 혼자 넣을 수 없음 */
  effect: 'changes' | 'same' | 'blocked'
  maxAbs: number | null; firstAt: number | null; with: string[]; why: string
}
/**
 * BRANCH-01 "결과에서 고르면 궤적 의존성으로 **기여** 변경 + 의존 변경 표시": 항목마다 그것만(+없으면 넣을 수 없는 필수) 원래 사본에 넣고
 * 같은 seed·같은 시계로 돌려 고른 물체(focus)의 출력이 실제로 바뀌는지 잰다(실험 근거 — 이 시간·바깥 입력 0에서만 · 다른 조건에선 다를 수 있음).
 * 순위·점수 없음 — 바뀜/그대로만. 자동으로 빼지 않는다.
 */
export function measureContribution(v: Version, plan: AdoptPlan, focus: readonly NodeId[], on?: CommandState, seconds = 3): Contribution[] {
  const before = on?.document ?? v.experiment.base.document
  const g = plainGrid(seconds), spec = { t: g.t, dt: g.dt, from: g.from }
  const base = runDoc(before, spec)
  const keysFor = (r: ReturnType<typeof runDoc>) => [...r.series.keys()].filter((k) => focus.includes(k.startsWith('fm:') ? k.slice(3) : k.split(':')[0]!))
  return plan.items.filter((it) => !it.blocked).map((it): Contribution => {
    const needs = adoptNeeds(plan, new Set([it.key]), on?.document).filter((n) => n.hard).map((n) => n.needs)
    const picks: PickedItem[] = [it, ...needs]
    const d = adoptedDoc(v, picks, on)
    if (!d.ok) return { key: it.key, label: it.label, effect: 'blocked', maxAbs: null, firstAt: null, with: needs.map((n) => n.label), why: d.message }
    const r = runDoc(d.document, spec)
    let max = 0, first: number | null = null, compared = 0
    for (const k of new Set([...keysFor(base), ...keysFor(r)])) {
      const a = base.series.get(k), b = r.series.get(k)
      if (!a || !b) { first ??= 0; max = Infinity; continue }
      for (let i = 0; i < a.length; i++) { const x = a[i], y = b[i]; if (x == null || y == null) { if (x !== y) { first ??= g.t[i]!; max = Infinity } continue } compared++; const dd = Math.abs(x - y); if (dd > 0 && first === null) first = g.t[i]!; max = Math.max(max, dd) }
    }
    const changes = first !== null
    return { key: it.key, label: it.label, effect: changes ? 'changes' : 'same', maxAbs: Number.isFinite(max) ? max : null, firstAt: first, with: needs.map((n) => n.label),
      why: changes ? `넣으면 ${first!.toFixed(2)}초부터 고른 물체 출력이 바뀜${needs.length ? `(필수 ${needs.length}개와 함께)` : ''}` : compared ? `이 ${seconds}초·바깥 입력 0에서는 고른 물체 출력이 그대로(다른 조건에선 다를 수 있음)` : '고른 물체 출력을 잴 수 없음(결과에 안 닿음)' }
  })
}

/**
 * PK-11 궤적 구간 채택(TEAR-SEPARATE-01 "움직임 따로"): 버전이 [from, to]초에 실제로 낸 한 출력의 값 열을 **기록 재료 노드**로 만들어 원래 작품에 더한다.
 * 계산(법칙)이 아니라 그 결과 값이다(baked) — 노드 이름·태그·사실 줄에 그렇게 적는다. 값은 받은 그대로(반올림 없음), 시각은 그 구간 시작부터의 밀리초.
 * 기록 노드는 0..1로 내므로 범위(spec.min~max)를 그 값들이 들어가는 [min(0,최소), max(1,최대)]로 둔다(0..1 안의 값이면 그대로 나옴).
 * 이은 곳은 없다 — 사람이 구조에서 잇는다(결과에 몰래 잇지 않음).
 */
export function segmentPick(o: { versionId: string; versionName: string; key: string; label: string; elapsed: readonly number[]; values: readonly (number | null)[]; from: number; to: number; position: { x: number; y: number } }): { ok: true; item: PickedItem } | { ok: false; message: string } {
  // 결과 화면 기록은 간격 0인 바퀴(멈춤·같은 시각)가 있을 수 있다 — 기록 재료는 시각이 늘어나야 하므로 같은 시각의 뒤 값은 빼고 센다(숨기지 않음)
  const idx: number[] = []
  let sameTime = 0
  for (let i = 0; i < o.elapsed.length; i++) {
    if (!(o.elapsed[i]! >= o.from - 1e-9 && o.elapsed[i]! <= o.to + 1e-9 && o.values[i] !== null && o.values[i] !== undefined)) continue
    const last = idx[idx.length - 1]
    if (last !== undefined && Math.round(o.elapsed[i]! * 1e6) <= Math.round(o.elapsed[last]! * 1e6)) { sameTime++; continue }
    idx.push(i)
  }
  if (idx.length < 2) return { ok: false, message: '그 구간에 값이 두 개 이상 있어야 해요' }
  const t0 = o.elapsed[idx[0]!]!, vals = idx.map((i) => o.values[i] as number)
  let lo = Math.min(0, ...vals), hi = Math.max(1, ...vals); if (hi === lo) hi = lo + 1
  const dts = idx.slice(1).map((i, j) => o.elapsed[i]! - o.elapsed[idx[j]!]!), gapAfter = Math.max(...dts) * 1000 * 2.5
  const material: RecordingMaterial = {
    kind: 'recording',
    rec: { spec: { id: o.key, label: `${o.label} (버전 ${o.versionName})`.slice(0, 120), min: lo, max: hi, gapAfter }, samples: idx.map((i, j) => ({ device: { clock: 'monotonic' as const, value: Math.round((o.elapsed[i]! - t0) * 1e9) / 1e6, epoch: 0 }, receivedMs: Math.round((o.elapsed[i]! - t0) * 1e9) / 1e6, value: vals[j]! })), gaps: [], dropped: 0 },
    sourceId: `version:${o.versionId}:${o.key}:${o.from.toFixed(3)}-${o.to.toFixed(3)}`,
    sourceName: `${o.label} · 버전 "${o.versionName}" ${o.from.toFixed(2)}~${o.to.toFixed(2)}초${sameTime ? ` · 같은 시각 값 ${sameTime}개 뺌` : ''}`.slice(0, 100),
  }
  const id = `rec-adopt-${fnv1a(material.sourceId + JSON.stringify(vals)).slice(0, 10)}`
  const node = recordingNode(id, material)
  node.tags = [...(node.tags ?? []), 'baked', 'adopted-segment', `lineage:version:${o.versionId}`]
  return { ok: true, item: { kind: 'segment', key: `s:${id}`, label: `궤적 구간 · ${o.label} ${o.from.toFixed(2)}~${o.to.toFixed(2)}초(결과 값 — 계산 아님)`, node, position: o.position } }
}

/** 고른 항목 중 원래와 충돌하는 것(가져오기 전 한 번 더 확인) */
export const conflictsIn = (picks: readonly AdoptItem[]) => picks.filter((p) => p.conflict && !p.blocked)
