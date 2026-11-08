/**
 * PD-12 GAP-025 "MIDI 우클릭 학습 · 실센서·가짜 fixture 구별"(인터뷰 원문 → 마스터 플랜 PD-12).
 *
 * MIDI 노브(CC) 하나를 작품의 **입력 노드**로 — Live 값 입력(live-input.ts)과 같은 모양·같은 원칙:
 *  - 노드: kind 'source' · effect external-read · external { program 'midi', path: 장치 이름, par: 'cc:<채널>:<번호>' } · 출력 'value'
 *    = (받은 값 − 최소) / (최대 − 최소). 최소·최대는 0·127로 시작, **사람이 바꿀 수 있다**(잘라 내지 않음 — 넘으면 넘는 대로).
 *  - 받은 그대로: 값·받은 시각을 최근 2분 보관 → "최근 10초 기록 잡기"로 결정적 기록 노드(sensor-input 계약, PD-12 GAP-007과 같은 길).
 *  - 정직: MIDI CC는 **바뀔 때만** 온다(노브를 안 돌리면 조용함) → 마지막으로 받은 값이 지금 노브 자리(Live 값처럼 2초 끊김 판정을 하지 않음).
 *    아직 한 번도 안 왔으면 값 없음(0 — 지어내지 않음), 장치가 빠지면(Web MIDI statechange) 그 장치 값을 지운다. 다시 돌리기에는 기록이 필요(needs-record).
 *  - **배우기(learn)**: 구조에서 조절 입력을 우클릭 → "MIDI 노브로 움직이기" → 다음에 들어온 CC 하나가 그 입력에 이어짐(노드 더하기 + 잇기 = 실행 취소 한 칸).
 *  - 출처 구별: 받은 메시지마다 'device'(Web MIDI 진짜 장치) / 'fake'(시험용 가짜, `?fakeMidi=1`에서만 열림)를 남기고 화면에 보여 준다.
 *    가짜를 진짜처럼 보이지 않게 — 노드 이름·상태 글에 "가짜 MIDI(시험)"가 붙는다.
 *
 * 범위 밖(정직): 노트·피치벤드·NRPN·14비트 CC·MIDI clock(GAP-023)·Ableton Link는 아직 아님. 실제 장치 연결은 사람이 "MIDI 장치 켜기"를 누를 때만.
 */
import type { GraphNode, NodeId, Project, RecordingMaterial } from '../model/types.ts'
import type { Op } from '../model/commands.ts'
import { SensorInput } from './sensor-input.ts'

export const MIDI_INPUT_PORT = 'value'
export type MidiSource = 'device' | 'fake'
export interface MidiCc { port: string; channel: number; cc: number; value: number; source: MidiSource }

export const isMidiInput = (n: GraphNode | undefined): n is GraphNode & { external: { program: 'midi'; path: string; par: string; label: string } } =>
  !!n && n.kind === 'source' && n.external?.program === 'midi' && !!n.effects?.includes('external-read')

export const ccPar = (channel: number, cc: number) => `cc:${channel}:${cc}`

/** 바이트 3개(상태·데이터1·데이터2) → CC면 그 값, 아니면 null. 채널은 1..16으로 보임 */
export function parseCc(data: ArrayLike<number>): { channel: number; cc: number; value: number } | null {
  if (data.length < 3) return null
  const status = data[0]!, d1 = data[1]!, d2 = data[2]!
  if ((status & 0xf0) !== 0xb0 || d1 > 127 || d2 > 127 || d1 < 0 || d2 < 0) return null
  return { channel: (status & 0x0f) + 1, cc: d1, value: d2 }
}

export function midiInputNode(id: string, m: { port: string; channel: number; cc: number; source: MidiSource }): GraphNode {
  const fake = m.source === 'fake' ? '가짜 MIDI(시험) ' : 'MIDI '
  const label = `${fake}CC${m.cc} · ${m.channel}채널 · ${m.port}`.slice(0, 120)
  return {
    id, kind: 'source', label, mock: m.source === 'fake', effects: ['external-read'], tags: ['midi-input', ...(m.source === 'fake' ? ['fake'] : [])],
    external: { program: 'midi', path: m.port.slice(0, 128), par: ccPar(m.channel, m.cc), label: label.slice(0, 128) },
    ports: [{ id: MIDI_INPUT_PORT, label: '값(0..1)', direction: 'out', domain: 'control' }],
    params: [{ id: 'lo', label: '이 값을 0으로', base: 0, min: -127, max: 254 }, { id: 'hi', label: '이 값을 1로', base: 127, min: -127, max: 254 }],
    feedthrough: [],
  }
}

function normalized(n: GraphNode, raw: number): number {
  const lo = n.params.find((x) => x.id === 'lo')?.base ?? 0, hi = n.params.find((x) => x.id === 'hi')?.base ?? 127
  return hi === lo ? 0 : (raw - lo) / (hi - lo)
}

/** 배운 CC를 그 조절 입력에 잇는 한 묶음(노드 더하기 + 잇기, 그 입력이 하나만 받으면 있던 연결을 바꿈) */
export function learnOps(project: Project, msg: Pick<MidiCc, 'port' | 'channel' | 'cc' | 'source'>, target: { nodeId: NodeId; portId: string }, id: string, position: { x: number; y: number }): Op[] {
  const c = project.composition
  const port = c.nodes[target.nodeId]?.ports.find((q) => q.id === target.portId)
  if (!port || port.direction !== 'in') return []
  const ops: Op[] = []
  // 같은 장치·같은 CC 입력 노드가 이미 있으면 새로 만들지 않고 그것을 잇는다(노브 하나 = 노드 하나)
  const existing = c.nodeOrder.find((nid) => { const n = c.nodes[nid]; return isMidiInput(n) && n.external.path === msg.port.slice(0, 128) && n.external.par === ccPar(msg.channel, msg.cc) })
  const from = existing ?? id
  if (!existing) ops.push({ type: 'node.add', args: { node: midiInputNode(id, msg), position } })
  const into = c.edgeOrder.map((e) => c.edges[e]!).filter((e) => e.target.nodeId === target.nodeId && e.target.portId === target.portId)
  if (into.some((e) => e.source.nodeId === from && e.source.portId === MIDI_INPUT_PORT)) return ops // 이미 이어짐
  const occupied = into[0]
  if (occupied && port.accepts !== 'multi') ops.push({ type: 'edge.disconnect', args: { edgeId: occupied.id } })
  ops.push({ type: 'edge.connect', args: { edge: { id: `edge-midi-${id}`, source: { nodeId: from, portId: MIDI_INPUT_PORT }, target } } })
  return ops
}

const HISTORY = 2400 // 최근 2분 · 20번/초 기준
const key = (port: string, par: string) => `${port}\u0000${par}`
const raw = new Map<string, { value: number; at: number; source: MidiSource }>()
const history = new Map<string, { at: number; value: number }[]>()
const subs = new Set<() => void>()
let learner: ((m: MidiCc) => void) | null = null

export const midiInputs = {
  /** 들어온 CC 하나(장치든 가짜든). 배우는 중이면 그 한 번은 배우기에 쓰인다(값도 그대로 남김) */
  receive(m: MidiCc, now = Date.now()) {
    const k = key(m.port.slice(0, 128), ccPar(m.channel, m.cc))
    raw.set(k, { value: m.value, at: now, source: m.source })
    const h = history.get(k) ?? []
    if (!h.length || h[h.length - 1]!.at <= now) h.push({ at: now, value: m.value })
    if (h.length > HISTORY) h.splice(0, h.length - HISTORY)
    history.set(k, h)
    const l = learner
    if (l) { learner = null; l(m) }
    subs.forEach((f) => f())
  },
  /** 다음 CC 하나를 기다림. 돌려준 함수로 취소(Esc) */
  learn(cb: (m: MidiCc) => void): () => void { learner = cb; subs.forEach((f) => f()); return () => { if (learner === cb) { learner = null; subs.forEach((f) => f()) } } },
  get learning() { return learner !== null },
  rawOf(port: string, par: string) { return raw.get(key(port, par)) ?? null },
  /** 결과 바퀴가 읽는 값: 마지막으로 받은 노브 자리(한 번도 안 왔으면 없음 — 지어내지 않음) */
  valueFor(p: Project, id: NodeId): number | undefined {
    const n = p.composition.nodes[id]
    if (!isMidiInput(n)) return undefined
    const r = raw.get(key(n.external.path, n.external.par))
    if (!r) return undefined
    return normalized(n, r.value)
  },
  /** 그 CC의 최근 seconds초를 받은 그대로 기록 재료로(2개보다 적으면 null) */
  capture(n: GraphNode, seconds: number, now = Date.now()): RecordingMaterial | null {
    if (!isMidiInput(n)) return null
    const h = (history.get(key(n.external.path, n.external.par)) ?? []).filter((x) => x.at >= now - seconds * 1000)
    if (h.length < 2) return null
    const lo = n.params.find((x) => x.id === 'lo')?.base ?? 0, hi = n.params.find((x) => x.id === 'hi')?.base ?? 127
    const min = Math.min(lo, hi), max = Math.max(lo, hi) === min ? min + 1 : Math.max(lo, hi)
    // MIDI는 바뀔 때만 오므로 사이 값은 "마지막 값 유지"가 원본에 맞다(끊김 판정은 넉넉히 — 노브를 안 돌린 시간은 끊김이 아님)
    const s = new SensorInput({ id: `${n.external.path}.${n.external.par}`, label: n.external.label, min, max, gapAfter: seconds * 1000 + 1 }, 4000)
    for (const x of h) s.push({ device: { clock: 'monotonic', value: x.at, epoch: 0 }, receivedMs: x.at, value: x.value })
    const rec = s.record()
    return { kind: 'recording', rec: { spec: rec.spec, samples: rec.samples.map((x) => ({ device: { clock: 'monotonic', value: x.device.value, epoch: x.device.epoch }, receivedMs: x.receivedMs, value: x.value })), gaps: rec.gaps, dropped: rec.dropped }, sourceId: `${n.external.path}/${n.external.par}`, sourceName: n.external.label }
  },
  subscribe(f: () => void) { subs.add(f); return () => { subs.delete(f) } },
  /** 장치가 빠짐: 그 장치에서 받은 값을 지움(남은 값으로 계속 움직이는 척하지 않게) — 기록(history)은 원본이라 남김 */
  unplug(port: string) { for (const k of [...raw.keys()]) if (k.startsWith(`${port.slice(0, 128)}\u0000`)) raw.delete(k); subs.forEach((f) => f()) },
  /** 시험용 */
  reset() { raw.clear(); history.clear(); learner = null },
}
