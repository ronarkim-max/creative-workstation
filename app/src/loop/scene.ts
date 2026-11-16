/**
 * PD-12 GAP-023 장면 전환 — SCENE-01(사용자 2026-11-09 07:28 "기존 버전을 장면으로").
 * 인터뷰 17라운드 원문: "장면 전환: 즉시, 서서히, 박자·마디에 맞춰, 노브로 섞기. 모두." · "박자·템포: 그때그때 선택(작품마다 켜고 끔)."
 *
 * 장면 = 버전(분기). 여기서 더하는 것은 **연주 값**뿐: 결과 바퀴가 읽는 문서를 두 장면 사이로 섞는다.
 *  - 작품 기록(원래 작품·각 버전)은 바꾸지 않는다 → 실행 취소와 무관, 원본 보호. 섞인 자리를 작품에 남기려면 "이 장면을 작품에 남기기"(한 번 = 실행 취소 한 칸).
 *  - 숫자 값(노드 params의 base)은 서서히 섞고(둘 다 정수인 값 — detail·seed·개수 — 은 반에서 한 번에), 노드·연결이 다르면 **도착 장면의 구조**를 처음부터 쓴다(구조는 반쯤 있을 수 없음 — 한계로 표시).
 *    도착 장면에만 있는 노드는 자기 값으로, 출발 장면에만 있던 노드는 사라진다. 숫자가 아닌 값·상태(입자 자리·소리 위상)는 섞지 않는다(이어서 흐름).
 *  - 박자: 작품의 템포(켜졌을 때만)로 "다음 박/다음 마디"까지 기다렸다가 즉시 또는 서서히. 템포는 작품 파일에 남는다(작품마다 켜고 끔).
 *    Ableton Link·MIDI clock 맞추기는 아직(정직: 이 템포는 앱 안 시계 기준).
 *  - 노브로 섞기: 0..1 값 하나(화면 막대)로 두 장면 사이 어디든 — 연주 값이라 실행 취소에 쌓이지 않는다.
 */
import type { Project, TempoPoint, Timing } from '../model/types.ts'
import { nextBoundary } from './shadow.ts'
import { beatGrid } from '../model/timeline.ts'

export type SceneTransition =
  | { kind: 'instant' }
  | { kind: 'fade'; seconds: number }

export type SceneWhen = 'now' | 'beat' | 'bar'

export const DEFAULT_TIMING: Timing = { on: false, bpm: 120, beatsPerBar: 4 }
/** 작품 박자 — 작품 시간축이 있으면 그 0박 템포·마디당 박(템포 하나 — CW-302 S2), 켜기/끄기는 timing 그대로 */
export const timingOf = (p: Project): Timing => {
  const t = p.timing ?? DEFAULT_TIMING
  return p.timeline ? { on: t.on, bpm: p.timeline.tempo[0]!.bpm, beatsPerBar: p.timeline.beatsPerBar } : t
}

/** 다음 박·마디 시각(결과 시계 초). 템포가 꺼져 있으면 지금 */
export function sceneStartAt(now: number, when: SceneWhen, t: Timing, tempo?: readonly TempoPoint[]): number {
  if (when === 'now' || !t.on || !(t.bpm > 0)) return now
  const g = beatGrid(t, when, now, tempo) // 작품 시간축이 있으면 그 템포 지도(CW-302 S2 — 음악과 같은 박)
  return nextBoundary(now, g.every, g.offset)
}

/** 두 문서를 k(0 = from, 1 = to)로 섞은 연주용 문서. 구조는 to를 쓰고, 같은 노드·같은 값이 둘 다 숫자일 때만 섞는다 */
export function morphProject(from: Project, to: Project, k: number): Project {
  const kk = Math.min(1, Math.max(0, Number.isFinite(k) ? k : 1))
  if (kk >= 1) return to
  const fromNodes = from.composition.nodes
  const nodes: Project['composition']['nodes'] = {}
  for (const id of to.composition.nodeOrder) {
    const n = to.composition.nodes[id]!, a = fromNodes[id]
    if (!a) { nodes[id] = n; continue }
    nodes[id] = { ...n, params: n.params.map((q) => {
      const pa = a.params.find((x) => x.id === q.id)
      if (!pa || !Number.isFinite(pa.base) || !Number.isFinite(q.base) || pa.base === q.base) return q
      // 둘 다 정수(detail·seed·개수 같은 값)면 사이 값이 없다 → 반에서 한 번에(소수로 섞으면 형태·입자가 바퀴마다 새로 만들어짐 — 실측 시험)
      if (Number.isInteger(pa.base) && Number.isInteger(q.base)) return kk < 0.5 ? { ...q, base: pa.base } : q
      return { ...q, base: pa.base + (q.base - pa.base) * kk }
    }) }
  }
  return { ...to, composition: { ...to.composition, nodes } }
}

/** 구조가 다른가(노드·연결 집합) — 서서히 바꿔도 구조는 한 번에 바뀐다는 표시용 */
export function structureDiffers(a: Project, b: Project): boolean {
  const ka = [...a.composition.nodeOrder].sort().join('|'), kb = [...b.composition.nodeOrder].sort().join('|')
  if (ka !== kb) return true
  const ea = a.composition.edgeOrder.map((e) => { const x = a.composition.edges[e]!; return `${x.source.nodeId}.${x.source.portId}>${x.target.nodeId}.${x.target.portId}` }).sort().join('|')
  const eb = b.composition.edgeOrder.map((e) => { const x = b.composition.edges[e]!; return `${x.source.nodeId}.${x.source.portId}>${x.target.nodeId}.${x.target.portId}` }).sort().join('|')
  return ea !== eb
}

export interface ScenePlan { fromId: string; toId: string; startAt: number; seconds: number }

/**
 * 장면 연주기: 지금 어느 장면에서 어느 장면으로 가는 중인지와 섞는 정도(k). 결과 시계(초)로만 계산(결정적).
 * 노브 모드(manual)면 k는 사람이 준 값.
 */
export class ScenePlayer {
  plan: ScenePlan | null = null
  manual: { fromId: string; toId: string; k: number } | null = null
  /** 지금 서 있는 장면(전환이 끝나면 도착 장면). null = 원래 작품 */
  current: string | null = null
  /** 결과 바퀴가 마지막으로 본 시각(화면 상태 글용) */
  lastT: number | null = null

  go(toId: string, now: number, when: SceneWhen, transition: SceneTransition, timing: Timing, tempo?: readonly TempoPoint[]) {
    this.manual = null
    const fromId = this.current ?? 'original'
    this.plan = { fromId, toId, startAt: sceneStartAt(now, when, timing, tempo), seconds: transition.kind === 'fade' ? Math.max(0, transition.seconds) : 0 }
  }
  mix(fromId: string, toId: string, k: number) { this.plan = null; this.manual = { fromId, toId, k: Math.min(1, Math.max(0, k)) } }
  /** 지금 시각의 (from, to, k). 전환이 끝났으면 current를 도착으로 옮긴다 */
  at(now: number): { fromId: string; toId: string; k: number; waiting: boolean } | null {
    if (this.manual) return { ...this.manual, waiting: false }
    const p = this.plan
    if (!p) return this.current ? { fromId: this.current, toId: this.current, k: 1, waiting: false } : null
    if (now < p.startAt) return { fromId: p.fromId, toId: p.toId, k: 0, waiting: true }
    const k = p.seconds > 0 ? (now - p.startAt) / p.seconds : 1
    if (k >= 1) { this.current = p.toId; this.plan = null; return { fromId: p.toId, toId: p.toId, k: 1, waiting: false } }
    return { fromId: p.fromId, toId: p.toId, k, waiting: false }
  }
  stop() { this.plan = null; this.manual = null; this.current = null }
}
