/**
 * 실제 소리(C7 실제 엔진 첫 조각): FM 합성 설정 계산(순수 함수, 시험 가능).
 *
 * 차용(CREATIVE_TECHNOLOGY_RESEARCH_PHILOSOPHY 8절 기록):
 *  - FM 합성: J. Chowning, "The Synthesis of Complex Audio Spectra by Means of Frequency Modulation" (JAES 1973).
 *    반송파 fc, 변조파 fm = fc × 비율, 변조 깊이(Hz) = I × fm. I(변조 지수)가 클수록 옆띠(sideband)가 많아져 소리가 밝아진다.
 *  - 실행은 브라우저 표준 Web Audio API(OscillatorNode·GainNode, AudioParam.setTargetAtTime) — 설치·비용 없음.
 * 우리 쪽 결정(ASSUMPTION): 변조파 비율은 노드에 값이 없으면 1(정수 비율 = 화음 같은 옆띠). 실시간 변조 지수 =
 * FM Index × 조절 입력(연결대로 계산: 센서 바람 → Mapper·Delay …, control-graph.ts) × 꽂은 움직임 배율. 노드에 'ratio' 값이 생기면 그것을 쓴다.
 *
 * 결과↔구조: 소리 노드가 결과(output) 노드의 소리 입력에 실제로 이어져 있을 때만 소리를 낸다(구조에 없는 소리를 지어내지 않음).
 */
import type { Project } from '../model/types.ts'
import { controlAt, type LiveValues } from './control-graph.ts'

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
  /** 지수의 두 몫(샘플 정확 목소리가 따로 받음): 작품의 기본 지수(FM Index 값) × 조절 입력 곱 — index = min(MAX_INDEX, indexBase × indexMul) */
  indexBase?: number
  indexMul?: number
  /** 변조 깊이(Hz) = index × modFreq, 안전 상한 MAX_DEPTH_HZ */
  depth: number
}

const num = (p: Project, id: string, param: string, fallback: number) => {
  const v = p.composition.nodes[id]?.params.find((x) => x.id === param)?.base
  return typeof v === 'number' && Number.isFinite(v) ? v : fallback
}
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v))

export const MAX_VOICES = 8

/** FM 소리 노드인가: 소리 종류이고 Carrier·FM Index 값이 있다(붙이거나 복제한 것도). */
export const isFmNode = (n: { kind: string; params: { id: string }[] } | undefined) =>
  !!n && n.kind === 'audio' && n.params.some((x) => x.id === 'carrier') && n.params.some((x) => x.id === 'index')

/** 소리 노드 하나의 설정(노드 ID를 받음). */
/**
 * 소리 노드 하나의 설정.
 * @param mod 조절(mod) 입력으로 들어오는 값(control-graph의 controlAt: 연결대로 바람·Mapper·Delay를 거친 것, 0..2로 자름)
 * @param plug 이 노드에 꽂은 움직임 배율(없으면 1)
 */
export function fmSettingsFor(p: Project, nodeId: string, mod: number, plug: number): FmSettings {
  const carrier = clamp(num(p, nodeId, 'carrier', 220), 20, 2000)
  const ratio = clamp(num(p, nodeId, 'ratio', 1), 0.01, 16)
  const modFreq = carrier * ratio
  const base = clamp(num(p, nodeId, 'index', 2.5), 0, 10)
  const m = clamp(Number.isFinite(mod) ? mod : 0, 0, 2)
  const index = clamp(base * m * clamp(Number.isFinite(plug) ? plug : 1, 0, 16), 0, MAX_INDEX)
  const mul = m * clamp(Number.isFinite(plug) ? plug : 1, 0, 16)
  return { active: true, carrier, ratio, modFreq, index, indexBase: base, indexMul: mul, depth: Math.min(MAX_DEPTH_HZ, index * modFreq) }
}

/** 결과(Result)의 소리 입력에 바로 이어진 FM 노드(작품 순서, 상한 전) — 실제 소리를 내는 후보 */
export function soundingFmIds(p: Project): string[] {
  const { nodes, edges, nodeOrder } = p.composition
  const reaching = new Set(Object.values(edges).filter((e) => {
    const t = nodes[e.target.nodeId]
    return t?.kind === 'output' && t.ports.some((port) => port.id === e.target.portId && port.domain === 'audio')
  }).map((e) => e.source.nodeId))
  return nodeOrder.filter((id) => reaching.has(id) && isFmNode(nodes[id]))
}

/**
 * 작품에서 실제로 소리를 내는 FM 노드들(결과의 소리 입력에 바로 이어진 것, 최대 MAX_VOICES, 작품 순서대로).
 * 붙이거나 복제한 소리 노드도 결과에 이으면 소리가 난다. 넘치는 것은 이유와 함께 센다.
 * @param t 결과 시계(초) — 조절 신호를 연결대로 그 시각에서 계산
 * @param off "잠깐 꺼 보기"한 조절 노드(작품은 그대로, Q-20) */
export function fmVoices(p: Project, t: number, plugFor: (nodeId: string) => number, off?: ReadonlySet<string>, live?: LiveValues): { voices: Map<string, FmSettings>; over: number } {
  const ids = soundingFmIds(p)
  const voices = new Map<string, FmSettings>()
  for (const id of ids.slice(0, MAX_VOICES)) voices.set(id, fmSettingsFor(p, id, controlAt(p, id, 'mod', t, off, live), plugFor(id)))
  return { voices, over: Math.max(0, ids.length - MAX_VOICES) }
}
