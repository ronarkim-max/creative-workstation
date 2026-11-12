/**
 * MIC-INPUT-01 — 마이크를 작품의 **입력 노드**로 (사용자 2026-11-12 17:44: "자연 입력: 마이크부터 구현해. 사용자가 켤 때만 작동하고
 * 원본 오디오는 저장·전송하지 않도록 해. 카메라는 이후로 미뤄." · DECISION_REQUESTS R3-Q1 1안).
 *
 * MIDI 입력(midi-input.ts)과 같은 모양·같은 원칙:
 *  - 노드: kind 'source' · effect external-read · external { program 'mic', path 'mic', par 'level' | 'pitch' } · 출력 'value'
 *    = (받은 값 − 최소) / (최대 − 최소). 최소·최대는 사람이 바꿀 수 있다(잘라 내지 않음).
 *  - **원본 소리는 남기지 않는다**: 이 장부에 들어오는 것은 세기(RMS)·음높이(Hz) **숫자 두 개뿐**이고, 그것도 지금 값만(기록·파일·전송 없음).
 *    소리 표본 자체는 mic-device.ts의 분석 버퍼(매번 덮어씀)에만 잠깐 있고 어디에도 복사하지 않는다.
 *  - 정직: 마이크를 끄면 값을 지운다(남은 값으로 계속 움직이는 척하지 않음). 음높이를 못 잡는 동안(조용함·잡음)은 **마지막으로 잡은 음높이**를 유지하고
 *    화면 글이 그렇게 말한다. 한 번도 못 잡았으면 값 없음(0 — 지어내지 않음).
 *  - 출처 구별: 'device'(진짜 마이크) / 'fake'(시험용, `?fakeMic=1`에서만) — 가짜는 노드 이름에 "가짜 마이크(시험)".
 *
 * 범위 밖(정직): 카메라 · 여러 마이크 고르기 · 음색(스펙트럼) · 박자 추출 · 최근 구간을 기록 노드로 잡기(MIDI의 "기록 잡기")는 아직 아님.
 */
import type { GraphNode, NodeId, Project } from '../model/types.ts'
import type { Op } from '../model/commands.ts'

export const MIC_PORT = 'value'
export const MIC_PATH = 'mic'
export type MicPar = 'level' | 'pitch'
export type MicSource = 'device' | 'fake'
export const MIC_PARS: Record<MicPar, { label: string; unit: string; lo: number; hi: number; min: number; max: number }> = {
  level: { label: '세기', unit: 'RMS', lo: 0, hi: 0.3, min: 0, max: 1 },
  pitch: { label: '음높이', unit: 'Hz', lo: 80, hi: 800, min: 20, max: 4000 },
}

export const isMicInput = (n: GraphNode | undefined): n is GraphNode & { external: { program: 'mic'; path: string; par: MicPar; label: string } } =>
  !!n && n.kind === 'source' && n.external?.program === 'mic' && !!n.effects?.includes('external-read')

export function micInputNode(id: string, par: MicPar, source: MicSource): GraphNode {
  const d = MIC_PARS[par], label = `${source === 'fake' ? '가짜 마이크(시험)' : '마이크'} ${d.label}`
  return {
    id, kind: 'source', label, mock: source === 'fake', effects: ['external-read'], tags: ['mic-input', ...(source === 'fake' ? ['fake'] : [])],
    external: { program: 'mic', path: MIC_PATH, par, label },
    ports: [{ id: MIC_PORT, label: '값(0..1)', direction: 'out', domain: 'control' }],
    params: [{ id: 'lo', label: '이 값을 0으로', base: d.lo, min: d.min, max: d.max, unit: d.unit }, { id: 'hi', label: '이 값을 1로', base: d.hi, min: d.min, max: d.max, unit: d.unit }],
    feedthrough: [],
  }
}

/** 마이크 값 하나를 그 조절 입력에 잇는 한 묶음(노드 더하기 + 잇기 — 같은 값 노드가 이미 있으면 그것을 이음, 입력이 하나만 받으면 있던 연결을 바꿈) */
export function micConnectOps(project: Project, par: MicPar, source: MicSource, target: { nodeId: NodeId; portId: string }, id: string, position: { x: number; y: number }): Op[] {
  const c = project.composition
  const port = c.nodes[target.nodeId]?.ports.find((q) => q.id === target.portId)
  if (!port || port.direction !== 'in') return []
  const ops: Op[] = []
  const existing = c.nodeOrder.find((nid) => { const n = c.nodes[nid]; return isMicInput(n) && n.external.par === par })
  const from = existing ?? id
  if (!existing) ops.push({ type: 'node.add', args: { node: micInputNode(id, par, source), position } })
  const into = c.edgeOrder.map((e) => c.edges[e]!).filter((e) => e.target.nodeId === target.nodeId && e.target.portId === target.portId)
  if (into.some((e) => e.source.nodeId === from && e.source.portId === MIC_PORT)) return existing ? [] : ops
  const occupied = into[0]
  if (occupied && port.accepts !== 'multi') ops.push({ type: 'edge.disconnect', args: { edgeId: occupied.id } })
  ops.push({ type: 'edge.connect', args: { edge: { id: `edge-mic-${id}`, source: { nodeId: from, portId: MIC_PORT }, target } } })
  return ops
}

/** 표본 묶음의 세기(RMS 0..1) */
export function rms(samples: ArrayLike<number>): number {
  let s = 0
  for (let i = 0; i < samples.length; i++) s += samples[i]! * samples[i]!
  return samples.length ? Math.sqrt(s / samples.length) : 0
}

/**
 * 음높이(Hz) — 정규화한 자기상관의 첫 뚜렷한 봉우리. 조용하거나(세기 < quiet) 뚜렷하지 않으면(봉우리 < clarity) null(지어내지 않음).
 * 60~1000Hz만 본다(목소리·흥얼거림·휘파람 낮은 쪽). 표본 묶음은 읽기만 하고 남기지 않는다.
 */
export function detectPitch(samples: ArrayLike<number>, sampleRate: number, opts: { quiet?: number; clarity?: number } = {}): number | null {
  const n = samples.length, quiet = opts.quiet ?? 0.01, clarity = opts.clarity ?? 0.8
  if (n < 256 || !(sampleRate > 0) || rms(samples) < quiet) return null
  const minLag = Math.max(2, Math.floor(sampleRate / 1000)), maxLag = Math.min(n >> 1, Math.ceil(sampleRate / 60))
  let energy = 0
  for (let i = 0; i < n; i++) energy += samples[i]! * samples[i]!
  if (!(energy > 0)) return null
  const corr = (lag: number) => { let s = 0, e = 0; for (let i = 0; i + lag < n; i++) { s += samples[i]! * samples[i + lag]!; e += samples[i]! * samples[i]! + samples[i + lag]! * samples[i + lag]! } return e > 0 ? (2 * s) / e : 0 }
  // 첫 내리막을 지난 뒤의 가장 높은 봉우리의 0.95 이상인 **첫** 봉우리(배음 한 옥타브 아래로 떨어지는 것 방지)
  let lag = minLag, prev = corr(lag)
  const cs: number[] = []
  for (let l = minLag; l <= maxLag; l++) cs.push(corr(l))
  let start = 0
  while (start + 1 < cs.length && cs[start + 1]! < cs[start]!) start++
  let best = -1
  for (let i = start; i < cs.length; i++) if (cs[i]! > best) best = cs[i]!
  if (best < clarity) return null
  for (let i = Math.max(1, start); i + 1 < cs.length; i++) if (cs[i]! >= best * 0.95 && cs[i]! >= cs[i - 1]! && cs[i]! >= cs[i + 1]!) { lag = minLag + i; prev = cs[i]!; break }
  // 포물선 보간으로 봉우리 자리를 표본 사이까지
  const i = lag - minLag, a = cs[i - 1] ?? prev, b = cs[i]!, c = cs[i + 1] ?? prev, denom = a - 2 * b + c
  const shift = denom !== 0 ? 0.5 * (a - c) / denom : 0
  return sampleRate / (lag + (Math.abs(shift) < 1 ? shift : 0))
}

const raw = new Map<MicPar, { value: number; at: number; source: MicSource }>()
const subs = new Set<() => void>()
function normalized(n: GraphNode, value: number): number {
  const lo = n.params.find((x) => x.id === 'lo')?.base ?? 0, hi = n.params.find((x) => x.id === 'hi')?.base ?? 1
  return hi === lo ? 0 : (value - lo) / (hi - lo)
}

/** 마이크에서 뽑은 **숫자**의 지금 값(세기·음높이). 소리 표본은 여기 오지 않는다 */
export const micInputs = {
  receive(par: MicPar, value: number, source: MicSource, now = Date.now()) {
    if (!Number.isFinite(value)) return
    raw.set(par, { value, at: now, source })
    subs.forEach((f) => f())
  },
  rawOf(par: MicPar) { return raw.get(par) ?? null },
  /** 결과 바퀴가 읽는 값(마이크가 꺼져 있거나 아직 못 잡았으면 없음) */
  valueFor(p: Project, id: NodeId): number | undefined {
    const n = p.composition.nodes[id]
    if (!isMicInput(n)) return undefined
    const r = raw.get(n.external.par)
    return r ? normalized(n, r.value) : undefined
  },
  subscribe(f: () => void) { subs.add(f); return () => { subs.delete(f) } },
  /** 마이크를 끔: 값을 지운다 */
  clear() { raw.clear(); subs.forEach((f) => f()) },
}
