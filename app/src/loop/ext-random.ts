/**
 * EXT-RANDOM-01(사용자 결정 2026-11-16 21:59 — 요청표 49 권장안 승인 · EXTERNAL-BASE-01 "mock가 존재하면 안되니까 … 작품을 외부 워크스테이션에 기반으로"):
 * '구조부터 랜덤 생성'·'추천 받기'가 MOCK 씨앗(Sensor/Noise·Mapper·Audio FM·Particle Motion) 대신
 *   ① 받아 둔 외부 앱 **실제 구조**(TD CHOP 채널·값 · Blender 물체 값 · Max 상자 · Live 장치 노브)와
 *   ② 앱 안 **실제 계산** 노드(식 · 결합 발진기 · 식 소리 · 식 그림)
 * 로 무작위 잇기 그물을 짓는다. MOCK 노드는 하나도 만들지 않는다(시험이 고정).
 *
 * - 시드 고정: 같은 시드 + 같은 받은 구조 = 같은 작품(id·식·값·연결까지).
 * - 위상: 기존 TOPOLOGY(이어진 줄·갈라진 조절·두 바람 더하기·되먹임·자라난 그물) 그대로. 점수·취향으로 거르지 않음(급진 실험 흐름).
 * - 단위 맞춤: 받기 노드의 "이 값을 0으로·1로"(lo·hi)가 그 프로그램 값을 0..1로, 법칙(식)이 0..1을 0..1로, 보내기 앞 맵퍼 식이
 *   0..1을 받는 쪽 범위(lo..hi)로 편다 — 모두 글로 보이는 식이라 사람이 고침.
 * - 고리는 지연 있게: 프로그램을 지나서(보내기 → 그 프로그램이 계산 → 같은 프로그램 받기 — mesh와 같은 원리) 또는 앱 안에서는
 *   기억 식(prev — 한 조절 바퀴 늦게)으로. 0-지연 고리를 만들지 않음.
 * - 매체 순서를 정해 두지 않음: 어느 받기든 어느 보내기·소리·그림으로 갈 수 있음.
 * - ASSUMPTION(Claude, 원본 보호): **보내기는 우리 다리 자리에만**(TD /cw_probe 안 Constant 값 · Max 패치의 `…_in` 상자 · Blender `CW_` 물체 값).
 *   사람 원본 작품의 다른 값에는 쓰지 않음. Live는 보내기 없음(LIVE-HANG · mesh LIVE_WRITE_SAFE). 받기는 어디서든(읽기만).
 */
import type { ExternalBinding, GraphNode, NodeId, Project } from '../model/types.ts'
import type { Op } from '../model/commands.ts'
import type { TdPar, TdStructure } from './td-structure.ts'
import { seededRandom } from './signal.ts'
import { aiCanvasProject, exprNode } from './templates.ts'
import { MAX_EXPR_VOICES, exprVoiceNode } from './expr-voice.ts'
import { exprPictureNode } from './expr-picture.ts'
import { oscNode } from './oscillators.ts'
import { LIVE_WRITE_SAFE, MESH_NAMES, MESH_TAG, VALUE_PORT, readNode, writeNode, type MeshProgram } from './mesh.ts'
import { expectFrom } from './target-resolve.ts'
import { TOPOLOGY_LABEL, type Topology } from './start.ts'

export interface ExtSources { td: TdStructure | null; blender: TdStructure | null; ableton: TdStructure | null; max: TdStructure | null }
export interface Slot { b: ExternalBinding; label: string; lo: number; hi: number; program: MeshProgram }
export const EXT_RANDOM_TAG = 'ext-random'

const num = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v)
const TOGGLE = /device on|activator|on\/off|button|toggle|\bmute|\bsolo|\barm/i
const BRIDGE = /producer.?pal|cw.?bridge|creative.?workstation|ableton.?mcp/i
/** 값 하나의 범위: 그 프로그램이 선언한 범위 → 이름으로 아는 것(회전) → 지금 값 둘레 */
function rangeOf(p: TdPar): [number, number] {
  if (p.range && num(p.range[0]) && num(p.range[1]) && p.range[0] !== p.range[1]) return [p.range[0], p.range[1]]
  if (/rotation/i.test(p.name)) return [0, Math.PI * 2]
  const v = num(p.value) ? p.value : 0
  if (v >= 0 && v <= 1) return [0, 1]
  const w = Math.max(1, Math.abs(v))
  return [v - w, v + w]
}
const constNum = (p: TdPar) => p.mode === 'constant' && num(p.value)

/** 받은 실제 구조에서 받을 수 있는 값·보낼 수 있는 자리(원본 보호 규칙대로) — 순서는 구조 순서(시드 재현) */
export function extSlots(s: ExtSources): { reads: Slot[]; writes: Slot[] } {
  const reads: Slot[] = [], writes: Slot[] = []
  for (const o of s.td?.ops ?? []) {
    for (const ch of (o.chans ?? []).slice(0, 4)) reads.push({ b: { program: 'td', path: o.path, chan: ch }, label: `${o.name} · ${ch}`, lo: 0, hi: 1, program: 'td' })
    if (o.path.startsWith('/cw_probe/') && o.family === 'CHOP' && !/out_picture|plug_|view_src/.test(o.path))
      for (const p of o.pars.filter((q) => constNum(q) && /^const\d+value$|^value\d+$/.test(q.name)).slice(0, 4)) { const [lo, hi] = rangeOf(p); writes.push({ b: { program: 'td-par', path: o.path, par: p.name, label: `${o.name} · ${p.label || p.name}` }, label: `${o.name} · ${p.label || p.name}`, lo, hi, program: 'td' }) }
  }
  for (const o of s.blender?.ops ?? []) {
    if (o.family !== 'OBJ') continue
    const ps = o.pars.filter(constNum).slice(0, 6)
    for (const p of ps) { const [lo, hi] = rangeOf(p); reads.push({ b: { program: 'blender', path: o.path, par: p.name, label: `${o.name} · ${p.label || p.name}` }, label: `${o.name} · ${p.label || p.name}`, lo, hi, program: 'blender' }) }
    if (o.name.startsWith('CW_')) for (const p of ps) { const [lo, hi] = rangeOf(p); writes.push({ b: { program: 'blender', path: o.path, par: p.name, label: `${o.name} · ${p.label || p.name}` }, label: `${o.name} · ${p.label || p.name}`, lo, hi, program: 'blender' }) }
  }
  for (const o of s.max?.ops ?? []) {
    const p = o.pars.find((q) => q.name === 'value' && num(q.value))
    if (!p) continue
    const [lo, hi] = rangeOf(p), name = o.path.split('/').pop() ?? o.name
    const expect = expectFrom(o, 'value') // USER_ACTION_QUEUE 101: 잇는 순간 본 상자(저장 id 포함) — 앞 상자를 지워 차례 이름이 밀려도 같은 상자로/미해결
    reads.push({ b: { program: 'max', path: o.path, par: 'value', label: name, expect }, label: `${name} · Max 값`, lo, hi, program: 'max' })
    if (/_in$/.test(o.path)) writes.push({ b: { program: 'max', path: o.path, par: 'value', label: name, expect }, label: `${name} · Max 입력 상자`, lo, hi, program: 'max' })
  }
  for (const o of (s.ableton?.ops ?? []).filter((x) => x.family === 'DEVICE' && !BRIDGE.test(x.name)))
    for (const p of o.pars.filter((q) => constNum(q) && !TOGGLE.test(`${q.name} ${q.label}`)).slice(0, 4)) {
      const [lo, hi] = rangeOf(p), label = `${o.name} · ${p.label || p.name}`
      reads.push({ b: { program: 'ableton', path: o.path, par: p.name, label }, label, lo, hi, program: 'live' })
      if (LIVE_WRITE_SAFE) writes.push({ b: { program: 'ableton', path: o.path, par: p.name, label }, label, lo, hi, program: 'live' })
    }
  return { reads, writes }
}

/** 법칙 조각(0..1 → 0..1쯤 — 넘어도 자르지 않음, 보내기 앞 맵퍼가 자름) · 모두 글로 보이는 식 */
const LAWS: readonly ((r: () => number) => string)[] = [
  () => 'x',
  () => '1 - x',
  () => 'x * x',
  () => 'sqrt(abs(x))',
  (r) => `0.5 + 0.5 * sin(2 * pi * x * ${1 + Math.floor(r() * 4)} + t * ${(0.2 + r() * 2).toFixed(2)})`,
  (r) => `abs(sin(t * ${(0.1 + r() * 1.5).toFixed(2)})) * x`,
  (r) => `step(${(0.2 + r() * 0.6).toFixed(2)}, x)`,
  (r) => `mix(x, 0.5 + 0.5 * cos(t * ${(0.1 + r()).toFixed(2)}), ${(r() * 0.7).toFixed(2)})`,
  (r) => `clamp((x - ${(r() * 0.4).toFixed(2)}) * ${(1 + r() * 3).toFixed(2)}, 0, 1)`,
]
/** 앱 안에서 스스로 움직이는 시작(입력 없음 — 결과 시계 t만) */
const TIME_SOURCES: readonly ((r: () => number) => string)[] = [
  (r) => `0.5 + 0.5 * sin(t * ${(0.1 + r() * 2).toFixed(2)})`,
  (r) => `abs(sin(t * ${(0.05 + r()).toFixed(2)}) * cos(t * ${(0.07 + r() * 0.6).toFixed(2)}))`,
  (r) => `0.5 + 0.5 * tanh(3 * sin(t * ${(0.1 + r() * 1.2).toFixed(2)}))`,
]
const VOICES: readonly ((r: () => number) => string)[] = [
  (r) => `0.6 * sin(2 * pi * ${Math.round(80 + r() * 400)} * t + prev * x * ${(0.5 + r() * 2).toFixed(2)})`,
  (r) => `0.5 * sin(2 * pi * (${Math.round(60 + r() * 300)} + ${Math.round(40 + r() * 400)} * x) * t)`,
  (r) => `0.4 * tanh(${(1 + r() * 4).toFixed(2)} * sin(2 * pi * ${Math.round(100 + r() * 500)} * t) * (0.3 + x))`,
]
const PICTURES: readonly ((r: () => number) => string)[] = [
  (r) => `0.5 + 0.5 * sin(${Math.round(4 + r() * 20)} * u + t + 6 * x) * cos(${Math.round(4 + r() * 20)} * v - t)`,
  (r) => `step(${(0.2 + r() * 0.5).toFixed(2)} + 0.3 * x, abs(sin(${Math.round(3 + r() * 12)} * (u - 0.5) * (v - 0.5) + t)))`,
  (r) => `0.5 + 0.5 * cos(${Math.round(6 + r() * 30)} * sqrt((u - 0.5) * (u - 0.5) + (v - 0.5) * (v - 0.5)) - ${(1 + r() * 3).toFixed(2)} * t + 4 * x)`,
]

export interface ExtRandomReport {
  shape: Topology
  /** 쓴 프로그램(받기·보내기 어느 쪽이든) */
  programs: MeshProgram[]
  reads: number
  writes: number
  /** 앱 안 실제 계산으로 만든 것(식 소리·식 그림·발진기·시간 식) */
  inApp: string[]
  /** 사람에게 보일 한 줄(무엇을 무작위로 잇고 무엇이 왜 빠졌는지) */
  why: string
}

/**
 * 무작위 잇기 그물(한 거래 — 실행 취소 한 번). p는 빈 작품(Result 하나 — aiCanvasProject). 앱이 하나도 없어도 앱 안 실제 노드만으로 짓는다.
 * 노드·연결 id에 stamp를 붙이지 않고 시드만으로 정한다 → 같은 시드 = 같은 작품.
 */
export function extRandomOps(p: Project, seed: number, sources: ExtSources, opts: { shape?: Topology } = {}): { ops: Op[]; report: ExtRandomReport } {
  const r = seededRandom(seed * 104729 + 7)
  const tag = `x${Math.abs(Math.floor(seed)) % 1000000}`
  const pick = <T,>(xs: readonly T[]): T => xs[Math.floor(r() * xs.length)]!
  const result = p.composition.nodeOrder.find((id) => p.composition.nodes[id]?.kind === 'output')
  const { reads: allReads, writes: allWrites } = extSlots(sources)
  const ops: Op[] = [], inApp: string[] = [], usedProg = new Set<MeshProgram>()
  let ec = 0, nc = 0
  // 받은 값이 위에 있는 노드(보내기는 이런 곳에만 — 중계기(meshStep)는 받은 실제 값이 있어야 보냄 · 지어내지 않음)
  const fed = new Set<NodeId>()
  const edge = (from: NodeId, fromPort: string, to: NodeId, toPort: string) => (fed.has(from) && fed.add(to), ops.push({ type: 'edge.connect', args: { edge: { id: `edge-${tag}-${++ec}`, source: { nodeId: from, portId: fromPort }, target: { nodeId: to, portId: toPort } } } }))
  const add = (node: GraphNode, x: number, y: number) => { node.tags = [...new Set([...(node.tags ?? []), EXT_RANDOM_TAG])]; ops.push({ type: 'node.add', args: { node, position: { x, y } } }); return node.id }
  const law = (src: string, label: string, x: number, y: number) => { const n = exprNode(`node-${tag}-law-${++nc}`, src); n.label = label; n.tags = [MESH_TAG, 'law']; return add(n, x, y) }

  // 위상(기존 다섯 모양 — 비율은 start.ts와 같게)
  const roll = r()
  const shape: Topology = opts.shape ?? (roll < 0.3 ? 'chain' : roll < 0.45 ? 'branch' : roll < 0.6 ? 'two-winds' : roll < 0.75 ? 'feedback' : 'grown')

  // 시작(출력 하나 = [노드, 포트]): 받기 또는 앱 안 시간 식·발진기
  type Out = [NodeId, string]
  const readPool = [...allReads]
  const takeRead = (): Out | null => {
    if (!readPool.length) return null
    const s = readPool.splice(Math.floor(r() * readPool.length), 1)[0]!
    usedProg.add(s.program)
    const id = `node-${tag}-in-${++nc}`; fed.add(id)
    return [add(readNode(id, s.b, s.label, s.lo, s.hi), 40, 60 + nc * 120), VALUE_PORT]
  }
  const takeInApp = (): Out => {
    if (r() < 0.35) { const id = add(oscNode(`node-${tag}-osc-${++nc}`), 40, 60 + nc * 120); inApp.push('결합 발진기'); return [id, r() < 0.5 ? 'order' : 'beat'] }
    const n = exprNode(`node-${tag}-time-${++nc}`, pick(TIME_SOURCES)(r)); n.label = '시간 식(스스로 움직임)'
    inApp.push('시간 식'); return [add(n, 40, 60 + nc * 120), 'out']
  }
  const start = (): Out => (allReads.length && r() < 0.75 ? takeRead() : null) ?? takeInApp()

  // 끝(입력 하나 = [노드, 포트, 0..1을 펴는 맵퍼 식 | null]): 보내기 · 식 소리 → Result 소리 · 식 그림 → Result 그림
  type In = { node: NodeId; port: string; mapTo: Slot | null }
  const writePool = [...allWrites]
  let voices = 0, pictures = 0
  const sinkVoice = (): In => { const id = add(exprVoiceNode(`node-${tag}-voice-${++nc}`, pick(VOICES)(r)), 1100, 60 + nc * 90); if (result) edge(id, 'out', result, 'audio'); voices++; inApp.push('식 소리'); return { node: id, port: 'in', mapTo: null } }
  const sinkPicture = (): In => { const id = add(exprPictureNode(`node-${tag}-pic-${++nc}`, pick(PICTURES)(r)), 1100, 60 + nc * 90); if (result) ops.push({ type: 'edge.connect', args: { edge: { id: `edge-${tag}-${++ec}`, source: { nodeId: id, portId: 'out' }, target: { nodeId: result, portId: 'image' } }, ...(pictures > 0 ? { layer: true } : {}) } }); pictures++; inApp.push('식 그림'); return { node: id, port: 'in', mapTo: null } }
  const sinkWrite = (): In | null => {
    if (!writePool.length) return null
    const s = writePool.splice(Math.floor(r() * writePool.length), 1)[0]!
    usedProg.add(s.program)
    return { node: add(writeNode(`node-${tag}-out-${++nc}`, s.b, s.label), 1400, 60 + nc * 120), port: 'in', mapTo: s }
  }
  const sink = (from: Out): In => { const k = r(); return (k < 0.5 && fed.has(from[0]) ? sinkWrite() : null) ?? (k < 0.75 && voices < MAX_EXPR_VOICES ? sinkVoice() : sinkPicture()) }
  /** out → (맵퍼) → in. 보내기는 0..1을 받는 쪽 범위로 펴는 식을 끼움(단위 맞춤) */
  const into = (from: Out, to: In, y: number) => {
    if (!to.mapTo) { edge(from[0], from[1], to.node, to.port); return }
    const s = to.mapTo, m = law(`${s.lo} + ${s.hi - s.lo} * clamp(x, 0, 1)`, `0..1 → ${MESH_NAMES[s.program]} 범위(${s.lo}~${s.hi})`, 1250, y)
    edge(from[0], from[1], m, 'in'); edge(m, 'out', to.node, to.port)
  }
  const step = (from: Out, x: number, y: number): Out => { const id = law(pick(LAWS)(r), '법칙(무작위 · 글로 고침)', x, y); edge(from[0], from[1], id, 'in'); return [id, 'out'] }

  if (shape === 'chain') {
    let o = start(); const n = 1 + Math.floor(r() * 3)
    for (let i = 0; i < n; i++) o = step(o, 300 + i * 260, 80)
    const k = 1 + Math.floor(r() * 2); for (let i = 0; i < k; i++) into(o, sink(o), 80 + i * 140)
  } else if (shape === 'branch') {
    const o = step(start(), 300, 200), k = 2 + Math.floor(r() * 2)
    for (let i = 0; i < k; i++) { const q = step(o, 560, 60 + i * 160); into(q, sink(q), 60 + i * 160) }
  } else if (shape === 'two-winds') {
    const a = start(), b = start(), m = law(pick(LAWS)(r), '두 바람 더하기 → 법칙', 400, 200)
    edge(a[0], a[1], m, 'in'); edge(b[0], b[1], m, 'in')
    const k = 1 + Math.floor(r() * 2); for (let i = 0; i < k; i++) into([m, 'out'], sink([m, 'out']), 120 + i * 140)
  } else if (shape === 'feedback') {
    // 프로그램을 지나는 고리: 같은 프로그램에 보내기·받기가 둘 다 있으면 그 프로그램이 지연(실제 계산 시간)이 됨
    const progs = [...new Set(allWrites.map((w) => w.program))].filter((pg) => allReads.some((rd) => rd.program === pg))
    if (progs.length) {
      const pg = pick(progs), w = allWrites.filter((x) => x.program === pg), rd = allReads.filter((x) => x.program === pg)
      const ws = pick(w), rs = pick(rd)
      writePool.splice(writePool.indexOf(ws), 1); readPool.splice(readPool.indexOf(rs), 1); usedProg.add(pg)
      const bid = `node-${tag}-in-${++nc}`; fed.add(bid)
      const back: Out = [add(readNode(bid, rs.b, `${rs.label}(되먹임으로 돌아옴)`, rs.lo, rs.hi), 40, 400), VALUE_PORT]
      const mix = law(`mix(x, ${(0.3 + r() * 0.5).toFixed(2)}, 0.5)`, `되먹임 섞기(${MESH_NAMES[pg]}을 지나 돌아옴 — 지연은 그 프로그램 계산 시간)`, 400, 300)
      const a = start(); edge(a[0], a[1], mix, 'in'); edge(back[0], back[1], mix, 'in')
      into([mix, 'out'], { node: add(writeNode(`node-${tag}-out-${++nc}`, ws.b, ws.label), 1400, 300), port: 'in', mapTo: ws }, 300)
      into([mix, 'out'], sink([mix, 'out']), 460)
    } else {
      // 앱 안 고리: 기억 식(prev = 한 조절 바퀴 전 자기 값) — 0-지연 고리 없음
      const a = step(start(), 300, 200)
      const mem = law(`${(0.6 + r() * 0.35).toFixed(2)} * prev + ${(0.05 + r() * 0.3).toFixed(2)} * x`, '되먹임(기억 — 한 바퀴 전 자기 값을 섞음)', 560, 200)
      edge(a[0], a[1], mem, 'in')
      const k = 1 + Math.floor(r() * 2); for (let i = 0; i < k; i++) into([mem, 'out'], sink([mem, 'out']), 120 + i * 140)
    }
  } else {
    // 자라난 그물: 시작 2~4 · 법칙 2~6(입력 1~2개) · 아무도 읽지 않은 끝은 모두 끝으로 — 만든 노드는 전부 어딘가에 닿음
    const outs: Out[] = [], used = new Set<string>()
    const ns = 2 + Math.floor(r() * 3); for (let i = 0; i < ns; i++) outs.push(start())
    const nl = 2 + Math.floor(r() * 5)
    for (let i = 0; i < nl; i++) {
      const id = law(pick(LAWS)(r), `법칙 g${i + 1}`, 300 + (i % 3) * 260, 60 + i * 110)
      const srcs = r() < 0.45 ? [pick(outs), pick(outs)] : [pick(outs)]
      for (const s of srcs.filter((v, k, a) => a.indexOf(v) === k)) { edge(s[0], s[1], id, 'in'); used.add(`${s[0]}|${s[1]}`) }
      outs.push([id, 'out'])
    }
    outs.filter((o) => !used.has(`${o[0]}|${o[1]}`)).forEach((o, i) => into(o, sink(o), 80 + i * 130))
  }
  // ASSUMPTION(Claude): 결과 화면이 MOCK 미리보기(가짜 입자)로 남지 않게 식 그림이 하나도 없으면 마지막 법칙에서 식 그림 하나를 더 받는다
  // (매체 순서를 정하는 것이 아니라 결과 화면을 실제 계산으로 — 소리는 무작위로 있거나 없음)
  if (!pictures) { const last = [...ops].reverse().find((o) => o.type === 'node.add' && (o.args as { node: GraphNode }).node.kind === 'mapper' && !(o.args as { node: GraphNode }).node.label.startsWith('0..1 →')); const from: Out = last ? [(last.args as { node: GraphNode }).node.id, 'out'] : takeInApp(); edge(from[0], from[1], sinkPicture().node, 'in') }
  // REACH-RATIO-01이 찾은 배치 결함(2026-11-22): 식 소리·식 그림(x 1100)은 빈 작품의 Result(x 900)보다 **오른쪽**에 놓여 Result로 가는 선이 늘 거꾸로 돌아
  // 두 노드 밑으로 지나감(구조 보기에서 선 길이의 절반 넘게 가려짐 — 선을 눌러 고르기 어려움). Result를 Result로 들어가는 노드들의 오른쪽(+300)·가운데 높이로 옮김(같은 거래 · 실행 취소 한 번).
  // 같은 날: 법칙 사이 간격 220(노드 폭 약 185 → 틈 35)은 작은 창에서 법칙→법칙 선이 몇 화소만 남아 끝의 단자 밑에 묻힘 → 260.
  if (result) {
    const into = new Set(ops.flatMap((o) => (o.type === 'edge.connect' && (o.args as { edge: { target: { nodeId: string }; source: { nodeId: string } } }).edge.target.nodeId === result ? [(o.args as { edge: { source: { nodeId: string } } }).edge.source.nodeId] : [])))
    const at = ops.flatMap((o) => (o.type === 'node.add' && into.has((o.args as { node: GraphNode }).node.id) ? [(o.args as { position: { x: number; y: number } }).position] : []))
    if (at.length) {
      const all = ops.flatMap((o) => (o.type === 'node.add' ? [(o.args as { position: { x: number; y: number } }).position] : []))
      const x = Math.max(...at.map((q) => q.x)) + 300
      let y = Math.round(at.reduce((a, q) => a + q.y, 0) / at.length)
      if (all.some((q) => Math.abs(q.x - x) < 200 && Math.abs(q.y - y) < 120)) y = Math.max(...all.map((q) => q.y)) + 140 // 같은 줄의 보내기 노드(x 1400)와 겹치면 그 아래로
      ops.push({ type: 'node.move', args: { nodeId: result, x, y } })
    }
  }
  const programs = [...usedProg]
  const rd = ops.filter((o) => o.type === 'node.add' && (o.args as { node: GraphNode }).node.effects?.includes('external-read')).length
  const wr = ops.filter((o) => o.type === 'node.add' && (o.args as { node: GraphNode }).node.effects?.includes('external-write')).length
  const none = !allReads.length && !allWrites.length
  const why = `${[programs.length ? `${programs.map((x) => MESH_NAMES[x]).join('·')}의 실제 값 ${rd}개를 받아${wr ? ` ${wr}곳으로 보내고` : ''}` : '', inApp.length ? `앱 안 실제 계산(${[...new Set(inApp)].join('·')})으로` : ''].filter(Boolean).join(', ')} 무작위로 이었어요(구조 모양: ${TOPOLOGY_LABEL[shape]}). 취향으로 거르지 않아요 · MOCK 노드 없음.${none ? ' 이어진 외부 앱이 없어 앱 안 실제 계산만 썼어요.' : !allWrites.length ? ' 보낼 자리(우리 다리 자리: TD /cw_probe · Max …_in · Blender CW_)가 없어 받기만 했어요.' : ''}`
  return { ops, report: { shape, programs, reads: rd, writes: wr, inApp: [...new Set(inApp)], why } }
}

/** 시작 카드 '일부만 다시'(이 생성기 작품): 연결 모양은 그대로 두고 고른 식만 새 시드로 다시 씀(한 거래) */
export const EXT_PARTS: readonly { id: string; label: string }[] = [
  { id: 'laws', label: '법칙(식)' }, { id: 'voices', label: '식 소리' }, { id: 'pictures', label: '식 그림' }, { id: 'shape', label: '연결 모양·받는 값' },
]
export const isExtRandomWork = (p: Project) => p.composition.nodeOrder.some((id) => p.composition.nodes[id]?.tags?.includes(EXT_RANDOM_TAG))
export function extRerollOps(p: Project, seed: number, parts: ReadonlySet<string>): Op[] {
  const r = seededRandom(seed * 7919 + 3), pick = <T,>(xs: readonly T[]): T => xs[Math.floor(r() * xs.length)]!
  const ops: Op[] = []
  for (const id of p.composition.nodeOrder) {
    const n = p.composition.nodes[id]
    if (!n?.tags?.includes(EXT_RANDOM_TAG) || !n.code) continue
    const role = n.kind === 'audio' ? 'voices' : n.kind === 'visual' ? 'pictures' : n.tags.includes('law') && !n.label.startsWith('0..1 →') ? 'laws' : null
    if (!role || !parts.has(role)) continue
    const src = role === 'voices' ? pick(VOICES)(r) : role === 'pictures' ? pick(PICTURES)(r) : n.label.startsWith('되먹임') ? n.code.source : pick(LAWS)(r)
    if (src !== n.code.source) ops.push({ type: 'node.code.set', args: { nodeId: id, source: src } })
  }
  return ops
}

/** 빈 작품(Result 하나) — Result는 이 앱의 실제 출력(식 소리·식 그림을 그대로 냄)이라 MOCK 표시를 떼어 둠 */
export function extCanvas(name: string): Project {
  const project = aiCanvasProject(name)
  for (const id of project.composition.nodeOrder) { const n = project.composition.nodes[id]!; if (n.kind === 'output') n.mock = false }
  return project
}

/** 시작 카드: 빈 작품(실제 Result) + 이 생성기 거래. 추천 = 같은 생성기 + 규칙 설명(실제 AI 아님) */
export function extRandomWork(seed: number, sources: ExtSources, kind: 'random' | 'recommend', now: Date = new Date()): { project: Project; ops: Op[]; title: string; why: string; report: ExtRandomReport } {
  const project = extCanvas(`랜덤 생성 #x${Math.abs(Math.floor(seed)) % 1000000}`)
  if (kind === 'random') { const { ops, report } = extRandomOps(project, seed, sources); project.name += ` · ${TOPOLOGY_LABEL[report.shape]}`; return { project, ops, title: '구조부터 랜덤 생성', why: report.why, report } }
  const r = seededRandom(seed * 31 + 17), env = r() < 0.5, hour = now.getHours()
  // 라이브러리 조각 꽂기 추천은 뺌: 그 조각(모양·조각 노드)이 아직 MOCK이라 MOCK 노드 0 약속을 깸
  const shape: Topology | undefined = env ? (hour < 6 || hour >= 22 ? 'feedback' : hour < 12 ? 'chain' : hour < 18 ? 'grown' : 'two-winds') : undefined
  const { ops, report } = extRandomOps(project, Math.floor(r() * 1e6) + 1, sources, shape ? { shape } : {})
  project.name += ` · ${TOPOLOGY_LABEL[report.shape]}`
  return env
    ? { project, ops, title: '지금 시각의 모양', why: `지금 ${hour}시 규칙으로 고른 연결 모양(${TOPOLOGY_LABEL[report.shape]}). ${report.why} (규칙 기반 추천 · 실제 AI 아님)`, report }
    : { project, ops, title: '취향과 상관없는 조합', why: `당신의 지난 작업과 무관하게. ${report.why} (규칙 기반 추천 · 실제 AI 아님)`, report }
}
