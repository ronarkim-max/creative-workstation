/**
 * 실제 소리(C7 실제 엔진 첫 조각): FM 합성 설정 계산(순수 함수, 시험 가능).
 *
 * 차용(CREATIVE_TECHNOLOGY_RESEARCH_PHILOSOPHY 8절 기록):
 *  - FM 합성: J. Chowning, "The Synthesis of Complex Audio Spectra by Means of Frequency Modulation" (JAES 1973).
 *    반송파 fc, 변조파 fm = fc × 비율, 변조 깊이(Hz) = I × fm. I(변조 지수)가 클수록 옆띠(sideband)가 많아져 소리가 밝아진다.
 *  - 실행은 브라우저 표준 Web Audio API(OscillatorNode·GainNode, AudioParam.setTargetAtTime) — 설치·비용 없음.
 * 우리 쪽 결정(ASSUMPTION): 변조파 비율은 노드에 값이 없으면 1(정수 비율 = 화음 같은 옆띠). 실시간 변조 지수 =
 * FM Index × 조절 입력(Mapper 값 × 바람, 입자를 움직이는 것과 같은 신호) × 꽂은 움직임 배율. 노드에 'ratio' 값이 생기면 그것을 쓴다.
 *
 * 결과↔구조: 소리 노드가 결과(output) 노드의 소리 입력에 실제로 이어져 있을 때만 소리를 낸다(구조에 없는 소리를 지어내지 않음).
 */
import type { Project } from '../model/types.ts'

export const FM_NODE = 'node-audio-fm'
export const MAX_INDEX = 20
export const MAX_DEPTH_HZ = 8000

export interface FmSettings {
  /** 소리를 낼 수 있는지. false면 이유(reason)가 있다. */
  active: boolean
  reason?: string
  carrier: number
  ratio: number
  modFreq: number
  /** 실시간 변조 지수 */
  index: number
  /** 변조 깊이(Hz) = index × modFreq, 안전 상한 MAX_DEPTH_HZ */
  depth: number
}

const num = (p: Project, id: string, param: string, fallback: number) => {
  const v = p.composition.nodes[id]?.params.find((x) => x.id === param)?.base
  return typeof v === 'number' && Number.isFinite(v) ? v : fallback
}
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v))

/** 소리 노드가 결과(output 종류) 노드의 audio 도메인 입력으로 바로 이어져 있는가. */
export function fmReachesResult(p: Project): boolean {
  const { nodes, edges } = p.composition
  return Object.values(edges).some((e) => {
    if (e.source.nodeId !== FM_NODE) return false
    const t = nodes[e.target.nodeId]
    return t?.kind === 'output' && t.ports.some((port) => port.id === e.target.portId && port.domain === 'audio')
  })
}

/**
 * @param control Mapper가 내는 조절 값(0..1, deriveMock의 amount와 같음)
 * @param wind 지금 바람(0..~1.35)
 * @param plug 소리에 꽂은 움직임 배율(없으면 1)
 */
export function fmSettings(p: Project, control: number, wind: number, plug: number): FmSettings {
  const carrier = clamp(num(p, FM_NODE, 'carrier', 220), 20, 2000)
  const ratio = clamp(num(p, FM_NODE, 'ratio', 1), 0.01, 16)
  const modFreq = carrier * ratio
  const base = clamp(num(p, FM_NODE, 'index', 2.5), 0, 10)
  const mod = clamp(control, 0, 1) * clamp(Number.isFinite(wind) ? wind : 0, 0, 2)
  const index = clamp(base * mod * clamp(Number.isFinite(plug) ? plug : 1, 0, 16), 0, MAX_INDEX)
  const depth = Math.min(MAX_DEPTH_HZ, index * modFreq)
  const out = { carrier, ratio, modFreq, index, depth }
  if (!p.composition.nodes[FM_NODE]) return { active: false, reason: '작품에 소리 노드가 없어요', ...out }
  if (!fmReachesResult(p)) return { active: false, reason: '소리 노드가 결과(Result)의 소리 입력에 이어져 있지 않아요', ...out }
  return { active: true, ...out }
}

export const MAX_VOICES = 8
/** FM 소리 노드인가: 소리 종류이고 Carrier·FM Index 값이 있다(붙이거나 복제한 것도). */
export const isFmNode = (n: { kind: string; params: { id: string }[] } | undefined) =>
  !!n && n.kind === 'audio' && n.params.some((x) => x.id === 'carrier') && n.params.some((x) => x.id === 'index')

/** 이 소리 노드의 조절(mod) 입력에 이어진 Mapper의 조절 값(deriveMock과 같은 식). 이어진 것이 없으면 0(순수한 반송파). */
export function controlFor(p: Project, nodeId: string): number {
  const { nodes, edges, edgeOrder } = p.composition
  for (const id of edgeOrder) {
    const e = edges[id]
    if (!e || e.target.nodeId !== nodeId || e.target.portId !== 'mod') continue
    const src = nodes[e.source.nodeId]
    if (src?.kind !== 'mapper') continue
    const v = (k: string, f: number) => { const x = src.params.find((q) => q.id === k)?.base; return typeof x === 'number' && Number.isFinite(x) ? x : f }
    return clamp(v('amount', 0) + v('offset', 0), 0, 1) * (1 - 0.5 * clamp(v('smoothing', 0), 0, 1))
  }
  return 0
}

/** 소리 노드 하나의 설정(노드 ID를 받음). */
export function fmSettingsFor(p: Project, nodeId: string, control: number, wind: number, plug: number): FmSettings {
  const carrier = clamp(num(p, nodeId, 'carrier', 220), 20, 2000)
  const ratio = clamp(num(p, nodeId, 'ratio', 1), 0.01, 16)
  const modFreq = carrier * ratio
  const base = clamp(num(p, nodeId, 'index', 2.5), 0, 10)
  const mod = clamp(control, 0, 1) * clamp(Number.isFinite(wind) ? wind : 0, 0, 2)
  const index = clamp(base * mod * clamp(Number.isFinite(plug) ? plug : 1, 0, 16), 0, MAX_INDEX)
  return { active: true, carrier, ratio, modFreq, index, depth: Math.min(MAX_DEPTH_HZ, index * modFreq) }
}

/**
 * 작품에서 실제로 소리를 내는 FM 노드들(결과의 소리 입력에 바로 이어진 것, 최대 MAX_VOICES, 작품 순서대로).
 * 붙이거나 복제한 소리 노드도 결과에 이으면 소리가 난다. 넘치는 것은 이유와 함께 센다.
 */
export function fmVoices(p: Project, wind: number, plugFor: (nodeId: string) => number): { voices: Map<string, FmSettings>; over: number } {
  const { nodes, edges, nodeOrder } = p.composition
  const reaching = new Set(Object.values(edges).filter((e) => {
    const t = nodes[e.target.nodeId]
    return t?.kind === 'output' && t.ports.some((port) => port.id === e.target.portId && port.domain === 'audio')
  }).map((e) => e.source.nodeId))
  const ids = nodeOrder.filter((id) => reaching.has(id) && isFmNode(nodes[id]))
  const voices = new Map<string, FmSettings>()
  for (const id of ids.slice(0, MAX_VOICES)) voices.set(id, fmSettingsFor(p, id, controlFor(p, id), wind, plugFor(id)))
  return { voices, over: Math.max(0, ids.length - MAX_VOICES) }
}
