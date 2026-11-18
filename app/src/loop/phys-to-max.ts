/**
 * PHYS-TO-MAX-01 (2026-11-18) — Blender의 **물리 관계**(Geometry Nodes Simulation Zone이 프레임마다 푸는 상태 방정식)를 읽어
 * Max의 **신호 구조**(새 .maxpat: [gen~] 안의 history·연산 상자 되먹임)로 다시 짓는다. MAX-FEEDBACK-01(max-feedback.ts)의 반대 방향.
 *
 * 1) 읽기(`readSimPhysics`): integrations/blender-embed/gn_sim_read.py `read`가 .blend를 **스크립트를 돌리지 않고** 열어 꺼낸 노드·연결 목록에서
 *    상태(Simulation Zone의 실수 칸)마다 "다음 값 = 지금 상태·Delta Time·장면 프레임·그룹 입력 x·상수의 식"을 짓는다(공유 노드는 공유로 둠).
 *    받지 않는 것(이유를 말함 — 비슷한 식으로 바꾸지 않음): Cloth·Soft Body·Fluid 같은 모디파이어 물리와 리지드바디(풀이가 Blender 안에 있고
 *    파일에는 설정만 있음) · 점마다 다른 값(필드 — 위치·번호·무작위) · 벡터·정수 상태 · 반복 구간 · 모르는 노드.
 * 2) 짓기(`systemToMaxpat`): 상태마다 [history 이름 처음값], 식의 노드마다 gen 연산 상자 하나(+ - * / min max < > sin cos abs clamp floor),
 *    Delta Time = [elapsed]→[> 0]→[* 1/fps](첫 걸음 0 — Blender와 같게), 프레임 = [elapsed]→[+ 시작 프레임], x = [in 1], 나가는 값 = [out 1].
 *    gen~의 한 샘플 = Blender의 한 프레임.
 * 3) 기준(`simulateGenMaxpat`): 지은 .maxpat 글을 다시 파싱해 gen 상자를 **선 따라** 샘플마다 도는 **Max 뜻 모형** — 읽은 식(`runSystem`)과
 *    다른 코드 길. 등급 RECONSTRUCTED: **실제 Max에서 돌린 것이 아니다**.
 */
import { parseMaxpat, type MaxBox, type MaxPatcher } from './maxpat-source.ts'

/** gn_sim_read.py read 의 꼴(필요한 것만) */
export interface SimSock { i: number; name: string; id: string; type: string; default: number | number[] | null; linked: boolean }
export interface SimNode { name: string; type: string; inputs: SimSock[]; outputs: SimSock[]; operation?: string; use_clamp?: boolean; data_type?: string; value?: number; paired?: string; state_items?: { name: string; type: string }[] }
export interface SimLink { from: string; out: number; to: string; in: number; muted: boolean; valid: boolean }
export interface SimGroup { name: string; nodes: SimNode[]; links: SimLink[]; interface: { name: string; id: string; in_out: string; type: string }[] }
export interface SimObject { name: string; rigid_body: boolean; modifiers: { name: string; type: string; group?: SimGroup }[] }
export interface SimRead { blender: string; fps: number; frame_start: number; objects: SimObject[] }

export type POp = 'add' | 'sub' | 'mul' | 'div' | 'min' | 'max' | 'lt' | 'gt' | 'sin' | 'cos' | 'abs' | 'fmod' | 'madd'
export type PExpr =
  | { k: 'state'; name: string }
  | { k: 'new'; name: string }
  | { k: 'dt' } | { k: 'frame' } | { k: 'x' }
  | { k: 'const'; v: number }
  | { k: 'op'; op: POp; args: PExpr[]; clamp: boolean; at: string }
export interface PhysState { name: string; init: number; next: PExpr }
export interface PhysSystem { object: string; group: string; fps: number; frameStart: number; states: PhysState[]; out: PExpr; uses: { dt: boolean; frame: boolean; x: boolean }; text: string[]; nodes: number }
export type PhysRead = { ok: true; sys: PhysSystem } | { ok: false; why: string; at?: string }

const MOD_PHYSICS: Record<string, string> = { CLOTH: 'Cloth', SOFT_BODY: 'Soft Body', FLUID: 'Fluid', COLLISION: 'Collision', DYNAMIC_PAINT: 'Dynamic Paint', PARTICLE_SYSTEM: 'Particle System', OCEAN: 'Ocean' }
const MATH: Record<string, { op: POp; n: number }> = {
  ADD: { op: 'add', n: 2 }, SUBTRACT: { op: 'sub', n: 2 }, MULTIPLY: { op: 'mul', n: 2 }, DIVIDE: { op: 'div', n: 2 }, MINIMUM: { op: 'min', n: 2 }, MAXIMUM: { op: 'max', n: 2 },
  LESS_THAN: { op: 'lt', n: 2 }, GREATER_THAN: { op: 'gt', n: 2 }, SINE: { op: 'sin', n: 1 }, COSINE: { op: 'cos', n: 1 }, ABSOLUTE: { op: 'abs', n: 1 },
  FLOORED_MODULO: { op: 'fmod', n: 2 }, MULTIPLY_ADD: { op: 'madd', n: 3 },
}
/** 점마다 다른 값(필드)을 내는 노드 — 한 줄 신호로 옮기지 않는다 */
const FIELD = new Set(['GeometryNodeInputPosition', 'GeometryNodeInputIndex', 'GeometryNodeInputNamedAttribute', 'GeometryNodeInputNormal', 'GeometryNodeInputID', 'FunctionNodeRandomValue', 'GeometryNodeSampleIndex', 'GeometryNodeSampleNearest', 'GeometryNodeInputMeshFaceArea', 'ShaderNodeTexNoise', 'ShaderNodeTexWhiteNoise'])
/** Blender 소켓 값(한 자리 실수 float32) → 같은 float32가 되는 가장 짧은 십진수(사람이 읽고 고치기 쉽게 — 0.4000000059604645 → 0.4) */
export function f32Short(v: number): number {
  if (!Number.isFinite(v) || Math.fround(v) !== v) return v
  for (let d = 1; d <= 17; d++) { const c = Number(v.toPrecision(d)); if (Math.fround(c) === v) return c }
  return v
}
const num = (v: SimSock['default']): number | null => (typeof v === 'number' && Number.isFinite(v) ? f32Short(v) : null)

class Refuse extends Error { at?: string; constructor(why: string, at?: string) { super(why); if (at) this.at = at } }

/** .blend에서 읽은 그래프 → 상태 방정식. 받는 꼴이 아니면 이유 */
export function readSimPhysics(read: SimRead, objectName?: string): PhysRead {
  const obj = objectName ? read.objects.find((o) => o.name === objectName) : read.objects[0]
  if (!obj) return { ok: false, why: '물체를 찾을 수 없어요' }
  if (obj.rigid_body) return { ok: false, why: `${obj.name} — 리지드바디: 충돌·마찰 풀이가 Blender 물리 엔진 안에 있고 파일에는 설정 값만 있어요. 식으로 읽을 수 없어 옮기지 않아요`, at: obj.name }
  const phys = obj.modifiers.find((m) => MOD_PHYSICS[m.type])
  if (phys) return { ok: false, why: `${obj.name} — ${MOD_PHYSICS[phys.type]} 모디파이어: 풀이가 Blender 안에 있고 파일에는 설정·캐시만 있어요. 식으로 읽을 수 없어 옮기지 않아요(Geometry Nodes Simulation Zone으로 적은 물리만 옮겨요)`, at: phys.name }
  const gns = obj.modifiers.filter((m) => m.type === 'NODES' && m.group)
  if (gns.length !== 1) return { ok: false, why: `${obj.name} — Geometry Nodes 모디파이어가 ${gns.length}개예요(하나만 읽어요)` }
  const g = gns[0]!.group!
  try { return { ok: true, sys: build(read, obj.name, g) } } catch (e) { if (e instanceof Refuse) return { ok: false, why: e.message, ...(e.at ? { at: e.at } : {}) }; throw e }
}

function build(read: SimRead, objName: string, g: SimGroup): PhysSystem {
  const byName = new Map(g.nodes.map((n) => [n.name, n]))
  if (g.nodes.some((n) => n.type === 'GeometryNodeRepeatInput')) throw new Refuse('반복 구간(Repeat Zone)이 있어요 — Simulation Zone 하나만 옮겨요')
  const sims = g.nodes.filter((n) => n.type === 'GeometryNodeSimulationInput')
  if (sims.length !== 1) throw new Refuse(`Simulation Zone이 ${sims.length}개예요 — 하나만 옮겨요`)
  const si = sims[0]!, so = byName.get(si.paired ?? '')
  if (!so || !so.state_items) throw new Refuse('Simulation Zone의 짝(출력 노드)이 없어요', si.name)
  const linkInto = (node: string, i: number): SimLink | undefined => {
    const ls = g.links.filter((l) => l.to === node && l.in === i)
    if (ls.some((l) => l.muted || !l.valid)) throw new Refuse(`${node} — 꺼졌거나 잘못된 연결이 있어요`, node)
    return ls[0]
  }
  const sockIn = (n: SimNode, name: string) => { const s = n.inputs.find((q) => q.name === name); if (!s) throw new Refuse(`${n.name}에 ${name} 칸이 없어요`, n.name); return s }
  const floats: string[] = []
  for (const it of so.state_items) {
    if (it.type === 'GEOMETRY') continue
    if (it.type !== 'FLOAT') throw new Refuse(`상태 ${it.name}이(가) ${it.type === 'VECTOR' ? '벡터' : it.type} 칸이에요 — 실수 칸만 한 줄 신호로 옮겨요(벡터는 성분마다 나눠 적으면 옮겨요)`, so.name)
    floats.push(it.name)
  }
  if (!floats.length) throw new Refuse('Simulation Zone에 실수 상태가 없어요 — 옮길 관계가 없어요', so.name)
  for (const it of so.state_items.filter((q) => q.type === 'GEOMETRY')) {
    const l = linkInto(so.name, sockIn(so, it.name).i)
    if (l && !(l.from === si.name && si.outputs[l.out]?.name === it.name)) throw new Refuse(`구간 안에서 도형(${it.name})이 바뀌어요 — 점마다 다른 물리라 한 줄 신호로 옮기지 않아요`, l.from)
  }
  const memo = new Map<string, PExpr>(), used = new Set<string>()
  let count = 0
  const fromSocket = (nodeName: string, out: number, inside: boolean, depth: number): PExpr => {
    if (depth > 200) throw new Refuse('식이 너무 깊어요(200단)')
    const key = `${nodeName}:${out}`, hit = memo.get(key); if (hit) return hit
    const n = byName.get(nodeName); if (!n) throw new Refuse(`노드 ${nodeName}을(를) 찾을 수 없어요`)
    const o = n.outputs.find((q) => q.i === out)
    let e: PExpr
    if (FIELD.has(n.type)) throw new Refuse(`${n.name}(${n.type}) — 점마다 다른 값(필드)이거나 무작위 값이에요. 한 줄 신호 식으로 옮기지 않아요`, n.name)
    if (n === si) {
      if (o?.name === 'Delta Time') { e = { k: 'dt' }; used.add('dt') } else if (o && floats.includes(o.name)) e = { k: 'state', name: o.name }
      else throw new Refuse(`${si.name}의 ${o?.name ?? out} 칸은 식으로 옮기지 않아요`, si.name)
    } else if (n === so) {
      if (inside) throw new Refuse('구간 안에서 구간의 출력을 다시 써요', so.name)
      if (o && floats.includes(o.name)) e = { k: 'new', name: o.name }; else throw new Refuse(`${so.name}의 ${o?.name ?? out} 칸은 식으로 옮기지 않아요`, so.name)
    } else if (n.type === 'NodeReroute') {
      const l = linkInto(n.name, 0); if (!l) throw new Refuse(`${n.name} — 비어 있는 길목`, n.name)
      e = fromSocket(l.from, l.out, inside, depth + 1)
    } else if (n.type === 'ShaderNodeValue') { e = { k: 'const', v: f32Short(n.value ?? 0) }; count++ }
    else if (n.type === 'GeometryNodeInputSceneTime') {
      if (o?.name !== 'Frame') throw new Refuse(`${n.name}의 ${o?.name} — 장면 시간은 프레임 번호만 옮겨요`, n.name)
      e = { k: 'frame' }; used.add('frame')
    } else if (n.type === 'NodeGroupInput') {
      if (o?.name !== 'x' || o.type !== 'NodeSocketFloat') throw new Refuse(`그룹 입력 ${o?.name ?? out} — 실수 입력 x 하나만 옮겨요`, n.name)
      e = { k: 'x' }; used.add('x')
    } else if (n.type === 'ShaderNodeMath') {
      const m = MATH[n.operation ?? '']; if (!m) throw new Refuse(`${n.name} — 수학 연산 ${n.operation}은(는) 아직 옮기지 않아요`, n.name)
      const args: PExpr[] = []
      for (let i = 0; i < m.n; i++) {
        const s = n.inputs[i]; if (!s) throw new Refuse(`${n.name} 입력 ${i}이 없어요`, n.name)
        const l = linkInto(n.name, s.i)
        if (l) args.push(fromSocket(l.from, l.out, inside, depth + 1))
        else { const v = num(s.default); if (v === null) throw new Refuse(`${n.name} 입력 ${i}의 값을 읽을 수 없어요`, n.name); args.push({ k: 'const', v }) }
      }
      e = { k: 'op', op: m.op, args, clamp: !!n.use_clamp, at: n.name }; count++
    } else throw new Refuse(`${n.name}(${n.type}) — 이 노드는 아직 옮기지 않아요(받는 것: 수학 노드의 산술·비교·sin·cos·abs·나머지·곱해 더하기, Value, Reroute, 장면 프레임, Delta Time, 그룹 입력 x)`, n.name)
    memo.set(key, e); return e
  }
  const states: PhysState[] = floats.map((name) => {
    const sIn = sockIn(si, name), sOut = sockIn(so, name)
    if (linkInto(si.name, sIn.i)) throw new Refuse(`상태 ${name}의 처음 값이 다른 노드에서 와요 — 처음 값은 적힌 수만 옮겨요`, si.name)
    const init = num(sIn.default); if (init === null) throw new Refuse(`상태 ${name}의 처음 값을 읽을 수 없어요`, si.name)
    const l = linkInto(so.name, sOut.i)
    const next: PExpr = l ? fromSocket(l.from, l.out, true, 0) : { k: 'const', v: num(sOut.default) ?? 0 }
    return { name, init, next }
  })
  // 나가는 값: Group Output ← Set Position(Offset ← Combine XYZ의 Z)
  const outNode = g.nodes.find((n) => n.type === 'NodeGroupOutput'); if (!outNode) throw new Refuse('그룹 출력이 없어요')
  const l0 = linkInto(outNode.name, 0), sp = l0 && byName.get(l0.from)
  if (!sp || sp.type !== 'GeometryNodeSetPosition') throw new Refuse('그룹 출력 바로 앞이 Set Position이 아니에요 — 높이(Z)로 나가는 값 하나를 읽어요', outNode.name)
  const lOff = linkInto(sp.name, sockIn(sp, 'Offset').i), cx = lOff && byName.get(lOff.from)
  if (!cx || cx.type !== 'ShaderNodeCombineXYZ') throw new Refuse('Set Position의 Offset이 Combine XYZ에서 오지 않아요', sp.name)
  for (const ax of ['X', 'Y']) if (linkInto(cx.name, sockIn(cx, ax).i) || num(sockIn(cx, ax).default) !== 0) throw new Refuse(`Combine XYZ의 ${ax}에도 값이 있어요 — 높이(Z) 하나만 읽어요`, cx.name)
  for (const nm of ['Selection', 'Position']) { const s = sp.inputs.find((q) => q.name === nm); if (s && linkInto(sp.name, s.i)) throw new Refuse(`Set Position의 ${nm}이 이어져 있어요 — 모든 점을 같은 높이로 올리는 것만 읽어요`, sp.name) }
  const lz = linkInto(cx.name, sockIn(cx, 'Z').i)
  const out: PExpr = lz ? fromSocket(lz.from, lz.out, false, 0) : { k: 'const', v: num(sockIn(cx, 'Z').default) ?? 0 }
  const sys: PhysSystem = { object: objName, group: g.name, fps: read.fps, frameStart: read.frame_start, states, out, uses: { dt: used.has('dt'), frame: used.has('frame'), x: used.has('x') }, text: [], nodes: count }
  sys.text = [...states.map((s) => `${s.name}[n] = ${exprText(s.next)}   (${s.name}[−1] = ${fmt(s.init)})`), `out[n] = ${exprText(out)}`, ...(sys.uses.dt ? [`dt = n가 0이면 0, 아니면 1/${fmt(read.fps)}`] : [])]
  return sys
}

const fmt = (v: number) => String(Math.round(v * 1e9) / 1e9)
const SYM: Partial<Record<POp, string>> = { add: '+', sub: '−', mul: '·', div: '/', lt: '<', gt: '>' }
export function exprText(e: PExpr): string {
  switch (e.k) {
    case 'state': return `${e.name}[n−1]`
    case 'new': return `${e.name}[n]`
    case 'dt': return 'dt'
    case 'frame': return 'frame'
    case 'x': return 'x'
    case 'const': return fmt(e.v)
    case 'op': {
      const a = e.args.map((q) => exprText(q))
      const s = SYM[e.op] ? `(${a[0]} ${SYM[e.op]} ${a[1]})` : e.op === 'madd' ? `(${a[0]} · ${a[1]} + ${a[2]})` : e.op === 'fmod' ? `mod(${a[0]}, ${a[1]})` : `${e.op}(${a.join(', ')})`
      return e.clamp ? `clamp01${s.startsWith('(') ? s : `(${s})`}` : s
    }
  }
}

/** Blender 수학 노드의 뜻(배정밀도로 계산 — Blender는 한 자리 실수) */
function applyOp(op: POp, a: number[], clamp: boolean): number {
  const [p = 0, q = 0, r = 0] = a
  let v: number
  switch (op) {
    case 'add': v = p + q; break
    case 'sub': v = p - q; break
    case 'mul': v = p * q; break
    case 'div': v = q === 0 ? 0 : p / q; break
    case 'min': v = Math.min(p, q); break
    case 'max': v = Math.max(p, q); break
    case 'lt': v = p < q ? 1 : 0; break
    case 'gt': v = p > q ? 1 : 0; break
    case 'sin': v = Math.sin(p); break
    case 'cos': v = Math.cos(p); break
    case 'abs': v = Math.abs(p); break
    case 'fmod': v = q === 0 ? 0 : p - Math.floor(p / q) * q; break
    case 'madd': v = p * q + r; break
  }
  return clamp ? Math.min(1, Math.max(0, v)) : v
}

/** 읽은 식을 그대로 N걸음(걸음 n = 장면 프레임 frameStart+n). Blender처럼 첫 걸음의 dt는 0 */
export function runSystem(sys: PhysSystem, N: number, x = 0): number[] {
  let st = new Map(sys.states.map((s) => [s.name, s.init]))
  const out: number[] = []
  for (let n = 0; n < N; n++) {
    const env = { dt: n === 0 ? 0 : 1 / sys.fps, frame: sys.frameStart + n, x }
    const ev = (e: PExpr, cur: Map<string, number>, nw: Map<string, number> | null): number => {
      switch (e.k) {
        case 'state': return cur.get(e.name)!
        case 'new': if (!nw) throw new Error('new outside'); return nw.get(e.name)!
        case 'dt': return env.dt
        case 'frame': return env.frame
        case 'x': return env.x
        case 'const': return e.v
        case 'op': return applyOp(e.op, e.args.map((q) => ev(q, cur, nw)), e.clamp)
      }
    }
    const nw = new Map(sys.states.map((s) => [s.name, ev(s.next, st, null)]))
    out.push(ev(sys.out, st, nw)); st = nw
  }
  return out
}

// ---------- 새 .maxpat 짓기 ----------
const GEN: Record<POp, string> = { add: '+', sub: '-', mul: '*', div: '/', min: 'min', max: 'max', lt: '<', gt: '>', sin: 'sin', cos: 'cos', abs: 'abs', fmod: '', madd: '' }
const numText = (v: number) => String(v)

export interface PhysMaxpat { text: string; genBoxes: number; kept: string[]; lost: string[] }

export function systemToMaxpat(sys: PhysSystem, title = sys.object): PhysMaxpat {
  type B = { id: string; text: string; ins: number; outs: number }
  const boxes: B[] = [], lines: [string, number, string, number][] = []
  let k = 0
  const box = (text: string, ins: number, outs = 1) => { const b = { id: `g${++k}`, text, ins, outs }; boxes.push(b); return b.id }
  const hist = new Map(sys.states.map((s) => [s.name, box(`history ${s.name} ${numText(s.init)}`, 1)]))
  const memo = new Map<PExpr, string>()
  let elapsed: string | null = null, dtId: string | null = null, frameId: string | null = null, xId: string | null = null
  const el = () => (elapsed ??= box('elapsed', 0))
  const wire = (from: string, to: string, port: number) => { lines.push([from, 0, to, port]) }
  const newOf = new Map<string, string>()
  /** 식 → 상자 id(공유 식은 같은 상자) */
  const emit = (e: PExpr): string => {
    const hit = memo.get(e); if (hit) return hit
    let id: string
    switch (e.k) {
      case 'state': id = hist.get(e.name)!; break
      case 'new': id = newOf.get(e.name)!; break
      case 'dt': if (!dtId) { const gt = box('> 0', 2); wire(el(), gt, 0); dtId = box(`* ${String(1 / sys.fps)}`, 2); wire(gt, dtId, 0) } id = dtId; break
      case 'frame': if (!frameId) { frameId = box(`+ ${sys.frameStart}`, 2); wire(el(), frameId, 0) } id = frameId; break
      case 'x': id = (xId ??= box('in 1', 0)); break
      case 'const': id = box(`constant ${numText(e.v)}`, 0); break
      case 'op': {
        const binary = (sym: string, a: PExpr, b: PExpr): string => {
          // 오른쪽이 상수면 인자로(Max에서 흔한 꼴), 아니면 두 선
          const ia = emit(a)
          if (b.k === 'const') { const t = box(`${sym} ${numText(b.v)}`, 2); wire(ia, t, 0); return t }
          const t = box(sym, 2); wire(ia, t, 0); wire(emit(b), t, 1); return t
        }
        const [a, b, c] = e.args
        if (e.op === 'madd') { const m = binary('*', a!, b!); const t = c!.k === 'const' ? box(`+ ${numText(c!.v)}`, 2) : box('+', 2); wire(m, t, 0); if (c!.k !== 'const') wire(emit(c!), t, 1); id = t }
        else if (e.op === 'fmod') {
          // a − floor(a/b)·b  (Blender의 바닥 나머지 — gen의 %는 잘라 버리는 나머지라 음수에서 달라 쓰지 않음)
          const q = binary('/', a!, b!), f = box('floor', 1); wire(q, f, 0)
          const m = b!.k === 'const' ? box(`* ${numText(b!.v)}`, 2) : box('*', 2); wire(f, m, 0); if (b!.k !== 'const') wire(emit(b!), m, 1)
          const t = box('-', 2); wire(emit(a!), t, 0); wire(m, t, 1); id = t
        } else if (e.args.length === 1) { const t = box(GEN[e.op], 1); wire(emit(a!), t, 0); id = t }
        else id = binary(GEN[e.op], a!, b!)
        if (e.clamp) { const t = box('clamp 0 1', 3); wire(id, t, 0); id = t }
        break
      }
    }
    memo.set(e, id); return id
  }
  for (const s of sys.states) newOf.set(s.name, emit(s.next))
  for (const s of sys.states) wire(newOf.get(s.name)!, hist.get(s.name)!, 0)
  const o = box('out 1', 1, 0); wire(emit(sys.out), o, 0)
  const genBoxes = boxes.map((b, i) => ({ box: { id: b.id, maxclass: 'newobj', numinlets: b.ins, numoutlets: b.outs, outlettype: b.outs ? [''] : [], patching_rect: [20 + (i % 6) * 110, 20 + Math.floor(i / 6) * 40, 100, 22], text: b.text } }))
  const genLines = lines.map(([f, fp, t, tp]) => ({ patchline: { source: [f, fp], destination: [t, tp] } }))
  const note = `${title} — Blender Simulation Zone의 물리 관계(${sys.states.map((s) => s.name).join(', ')})를 gen~ history 되먹임으로 다시 지은 새 패치. 한 샘플 = Blender 한 프레임. 실제 Max에서 돌려 본 것이 아님.`
  const top = [
    { box: { id: 'cw-note', maxclass: 'comment', numinlets: 1, numoutlets: 0, patching_rect: [20, 10, 640, 34], text: note } },
    { box: { id: 'cw-x', maxclass: 'flonum', numinlets: 1, numoutlets: 2, outlettype: ['', 'bang'], parameter_enable: 0, patching_rect: [20, 60, 80, 22], varname: 'x' } },
    { box: { id: 'cw-sig', maxclass: 'newobj', numinlets: 1, numoutlets: 1, outlettype: ['signal'], patching_rect: [20, 95, 60, 22], text: 'sig~' } },
    { box: { id: 'cw-gen', maxclass: 'newobj', numinlets: 1, numoutlets: 1, outlettype: ['signal'], patching_rect: [20, 130, 120, 22], text: 'gen~', patcher: { fileversion: 1, appversion: { major: 9, minor: 0, revision: 0, architecture: 'x64', modernui: 1 }, classnamespace: 'dsp.gen', rect: [100, 100, 720, 480], boxes: genBoxes, lines: genLines } } },
    { box: { id: 'cw-snap', maxclass: 'newobj', numinlets: 2, numoutlets: 1, outlettype: [''], patching_rect: [20, 165, 90, 22], text: 'snapshot~ 50' } },
    { box: { id: 'cw-y', maxclass: 'flonum', numinlets: 1, numoutlets: 2, outlettype: ['', 'bang'], parameter_enable: 0, patching_rect: [20, 200, 80, 22], varname: 'y' } },
  ]
  const topLines = [['cw-x', 'cw-sig'], ['cw-sig', 'cw-gen'], ['cw-gen', 'cw-snap'], ['cw-snap', 'cw-y']].map(([s, d]) => ({ patchline: { source: [s, 0], destination: [d, 0] } }))
  const text = JSON.stringify({ patcher: { fileversion: 1, appversion: { major: 9, minor: 0, revision: 0, architecture: 'x64', modernui: 1 }, classnamespace: 'box', rect: [80, 80, 700, 260], boxes: top, lines: topLines } }, null, '\t') + '\n'
  const kept = [`상태 ${sys.states.length}개와 처음 값(${sys.states.map((s) => `${s.name}=${fmt(s.init)}`).join(', ')}) → history 상자`, `식의 노드 연결 모양(공유 노드는 한 상자로) — gen 상자 ${boxes.length}개`, '계수·상수의 숫자', ...(sys.uses.dt ? [`Delta Time(첫 프레임 0, 그다음 1/${fmt(sys.fps)}) → [elapsed]→[> 0]→[* 1/fps]`] : []), ...(sys.uses.frame ? [`장면 프레임 번호 → [elapsed]→[+ ${sys.frameStart}]`] : []), ...(sys.uses.x ? ['그룹 입력 x → [in 1](맨 위 flonum → sig~)'] : [])]
  const lost = [
    '걸음의 때: Blender는 프레임마다 한 걸음, gen~은 샘플마다 한 걸음 — Max에서 들으면 물리 시간이 샘플 속도로 빨라진다(dt는 상수로 남음 — 프레임 속도로 보려면 바깥에서 걸음을 늦춰야 함)',
    '도형: Blender 쪽은 이 값으로 메시를 올리는데, Max 쪽은 값(신호)만 나간다',
    '수의 정밀도: Blender는 한 자리 실수(float32), gen~은 64비트 실수 — 걸음이 쌓이면 아주 작은 차가 늘 수 있음. 상수는 같은 float32가 되는 가장 짧은 십진수로 적음(0.4000000059604645 → 0.4)',
    'Simulation Zone의 캐시·건너뛰기(Skip)·프레임을 건너뛸 때의 다시 계산은 옮기지 않음',
  ]
  return { text, genBoxes: boxes.length, kept, lost }
}

// ---------- Max 뜻 모형(gen~ 상자를 선 따라) ----------
/**
 * 지은 .maxpat 글을 **다시 파싱해서** [gen~] 안 상자를 샘플마다 선 따라 계산한다. readSimPhysics·runSystem의 식을 쓰지 않는다.
 * gen 뜻(Cycling '74 gen 연산 설명에 따라 적은 해석): history = 지난 샘플에 들어온 값(처음엔 인자) — 모든 상자를 계산한 뒤 새 값을 적음 ·
 * 이항 연산의 오른쪽 입구가 비어 있으면 인자 · elapsed = 시작 뒤 샘플 수(0부터) · / 와 0 나누기는 0 · clamp lo hi · floor.
 * RECONSTRUCTED — 실제 Max 실행 아님.
 */
export function simulateGenMaxpat(text: string, xs: readonly number[]): number[] | { error: string } {
  const p = parseMaxpat(text, 'phys.maxpat'); if (!p.ok) return { error: p.error }
  const genBox = p.source.root.boxes.find((b) => b.head === 'gen~'); const gp: MaxPatcher | null = genBox?.sub ?? null
  if (!gp || gp.classnamespace !== 'dsp.gen') return { error: 'gen~ 패치가 없어요' }
  const byId = new Map(gp.boxes.map((b) => [b.id, b]))
  const into = (b: MaxBox, port: number) => gp.lines.find((l) => !l.disabled && l.to.box === b.id && l.to.port === port)
  const hist = gp.boxes.filter((b) => b.head === 'history'), outBox = gp.boxes.find((b) => b.head === 'out')
  if (!outBox) return { error: 'out 상자가 없어요' }
  const mem = new Map(hist.map((h) => [h.id, Number(h.args[1] ?? 0)]))
  const res: number[] = []
  for (let n = 0; n < xs.length; n++) {
    const val = new Map<string, number>()
    const ev = (b: MaxBox, depth = 0): number => {
      if (depth > 500) throw new Error('너무 깊음')
      const hit = val.get(b.id); if (hit !== undefined) return hit
      const inp = (port: number, dflt: number) => { const l = into(b, port); return l ? ev(byId.get(l.from.box)!, depth + 1) : dflt }
      const arg = (i: number, d = 0) => (b.args[i] === undefined ? d : Number(b.args[i]))
      let v: number
      switch (b.head) {
        case 'history': v = mem.get(b.id)!; break
        case 'in': v = xs[n]!; break
        case 'elapsed': v = n; break
        case 'constant': v = arg(0); break
        case '+': v = inp(0, 0) + inp(1, arg(0)); break
        case '-': v = inp(0, 0) - inp(1, arg(0)); break
        case '*': v = inp(0, 0) * inp(1, arg(0)); break
        case '/': { const d = inp(1, arg(0)); v = d === 0 ? 0 : inp(0, 0) / d; break }
        case 'min': v = Math.min(inp(0, 0), inp(1, arg(0))); break
        case 'max': v = Math.max(inp(0, 0), inp(1, arg(0))); break
        case '<': v = inp(0, 0) < inp(1, arg(0)) ? 1 : 0; break
        case '>': v = inp(0, 0) > inp(1, arg(0)) ? 1 : 0; break
        case 'sin': v = Math.sin(inp(0, 0)); break
        case 'cos': v = Math.cos(inp(0, 0)); break
        case 'abs': v = Math.abs(inp(0, 0)); break
        case 'floor': v = Math.floor(inp(0, 0)); break
        case 'clamp': v = Math.min(inp(2, arg(1)), Math.max(inp(1, arg(0)), inp(0, 0))); break
        default: throw new Error(`모르는 gen 상자 ${b.text}`)
      }
      val.set(b.id, v); return v
    }
    try {
      const l = into(outBox, 0); res.push(l ? ev(byId.get(l.from.box)!) : 0)
      const nextMem = new Map(hist.map((h) => { const q = into(h, 0); return [h.id, q ? ev(byId.get(q.from.box)!) : mem.get(h.id)!] as [string, number] }))
      for (const [id, v] of nextMem) mem.set(id, v)
    } catch (e) { return { error: e instanceof Error ? e.message : String(e) } }
  }
  return res
}
