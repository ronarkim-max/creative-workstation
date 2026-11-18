/**
 * ISOLATE-01 (2026-11-18) — 복잡한 프로젝트에서 **사람이 고른 원리 하나에 필요한 최소 부분만** 잘라 낸다(노션 8절 ⚪).
 * 고르는 법: 결과 하나(Blender: 값을 받는 노드 · Max: 출력 상자) 또는 원리 이름(Blender: 사람이 넣어 둔 Frame 라벨 · Max: 하위 패치 `p 이름`).
 * 자르는 법: 고른 자리에서 **실제 연결을 거슬러** 그 값에 닿는 것만 모은다(같은 결과에 안 닿는 노드·방해 사슬·장식은 빠짐).
 * 잘라 낸 것은 새 파일로만 쓴다(원본은 읽기만):
 *  - Blender: GnSliceSpec(version 2) → integrations/blender-embed/gn_from_spec.py가 진짜 bpy로 새 .blend(입력 여럿·Scene Time·clamp 그대로).
 *  - Max: 남긴 상자·선만 담은 새 .maxpat 글(하위 패치는 안쪽도 같은 규칙으로 · 입구/출구 번호를 지키려 그 하위 패치의 inlet/outlet은 모두 남김 — `structural`로 따로 적음).
 * 받는 범위(ASSUMPTION — 지어내지 않고 이유를 말함): Blender는 값 소켓의 수학(Math) 노드·그룹 입력·Scene Time만 거슬러 감 — 형상·필드·다른 노드를 만나면 거절.
 * Max는 선(입구 번호와 상관없이 모든 입구)과 이름 길(send/receive)을 거슬러 감. TouchDesigner는 범위 밖(.toe는 닫힌 형식).
 */
import type { GnGroup, GnNode } from './blend-sidecar.ts'
import { locate, portBoxes, type MaxpatAnalysis } from './maxpat-analyze.ts'
import type { MaxBox, MaxPatcher } from './maxpat-source.ts'

// ───────────────────────── Blender ─────────────────────────
export type SliceArg = number | { in: string } | { ref: string } | { time: 'seconds' | 'frame' }
export interface GnSliceSpec { version: 2; inputs: string[]; nodes: { id: string; op: string; clamp?: boolean; args: SliceArg[] }[]; out: SliceArg; source: string }
export interface GnIsolation {
  /** 무엇을 골랐나(사람 말) */
  picked: string
  /** 원래 그룹에서 남긴 노드 이름(수학 노드만 — 거슬러 간 순서와 상관없이 이름순) */
  nodes: string[]
  inputs: string[]
  time: boolean
  /** 원래 그룹에서 이 값을 받는 노드(결과 자리) — 견줄 때 그 결과를 읽음 */
  result: { node: string; socket: number }
  spec: GnSliceSpec
  /** 원래 그룹 노드 수 대비 */
  kept: { nodes: number; of: number }
  says: string
}
export type IsolateError = { error: string; at?: string }

const MATH_OPS = new Set(['ADD', 'SUBTRACT', 'MULTIPLY', 'DIVIDE', 'POWER', 'MULTIPLY_ADD', 'SINE', 'COSINE', 'TANGENT', 'ABSOLUTE', 'FLOOR', 'CEIL', 'ROUND', 'SQRT', 'EXPONENT', 'LOGARITHM', 'TANH', 'SIGN', 'MINIMUM', 'MAXIMUM', 'ARCTAN2'])

/** 결과 자리(노드·입력 소켓)에서 거슬러: 그 값에 닿는 수학 노드만 */
export function isolateGnValue(g: GnGroup, node: string, socket: number, picked: string, fromNode?: string): GnIsolation | IsolateError {
  const by = new Map(g.nodes.map((n) => [n.name, n])), host = by.get(node)
  if (!host) return { error: `${node}: 그런 노드가 없어요` }
  const inputs = new Set<string>(), keep = new Map<string, GnSliceSpec['nodes'][number]>(), order: string[] = []
  let time = false, guard = 0
  const linkInto = (to: string, index: number) => g.links.filter((l) => l.to.node === to && l.to.index === index)
  const from = (to: GnNode, index: number): SliceArg | IsolateError => {
    const ls = linkInto(to.name, index)
    if (ls.length > 1) return { error: `${to.label || to.name}: 한 소켓에 선이 ${ls.length}개 — 값 하나로 정할 수 없어요`, at: to.name }
    if (!ls.length) {
      const s = to.inputs.find((x) => x.index === index)
      if (!s || typeof s.value !== 'number' || !Number.isFinite(s.value)) return { error: `${to.label || to.name}의 ${index + 1}번째 입력: 숫자가 아니에요`, at: to.name }
      return s.value
    }
    const l = ls[0]!, src = by.get(l.from.node)
    if (!src) return { error: `${l.from.node}: 선이 없는 노드를 가리켜요`, at: to.name }
    if (src.type === 'NodeGroupInput') {
      const o = src.outputs.find((x) => x.index === l.from.index)
      if (!o || o.type !== 'VALUE') return { error: `그룹 입력 ${o?.name ?? l.from.index}: 숫자 입력이 아니에요`, at: src.name }
      inputs.add(o.name); return { in: o.name }
    }
    if (src.type === 'GeometryNodeInputSceneTime') { time = true; return { time: l.from.index === 1 || l.from.socket === 'Frame' ? 'frame' : 'seconds' } }
    if (src.type !== 'ShaderNodeMath') return { error: `${src.label || src.name}(${src.type}): 수학 노드가 아닌 것에서 값이 와요 — 이 잘라내기는 수학 노드·그룹 입력·Scene Time만 따라가요`, at: src.name }
    const r = visit(src); return 'error' in r ? r : { ref: src.name }
  }
  const visit = (n: GnNode): { ok: true } | IsolateError => {
    if (keep.has(n.name)) return { ok: true }
    if (++guard > 2000) return { error: '노드가 너무 많아요(2,000)' }
    if (!n.operation || !MATH_OPS.has(n.operation)) return { error: `${n.label || n.name}: 연산을 읽지 못했어요(꺼짐·애니메이션 있음·모르는 연산)`, at: n.name }
    keep.set(n.name, { id: n.name, op: n.operation, args: [] })
    const args: SliceArg[] = []
    for (let i = 0; i < 3; i++) { const a = from(n, i); if (typeof a === 'object' && 'error' in a) return a; args.push(a) }
    keep.get(n.name)!.args = args
    if (n.clamped) keep.get(n.name)!.clamp = true
    order.push(n.name) // 뒤에서부터 다 채운 다음에 넣음 = 앞 노드가 먼저(위상 순서)
    return { ok: true }
  }
  // fromNode: 그 노드의 값 자체에서 시작(원리 이름으로 고른 경우 — 결과 자리를 거치지 않음)
  const startNode = fromNode ? by.get(fromNode) : undefined
  if (fromNode && (!startNode || startNode.type !== 'ShaderNodeMath')) return { error: `${fromNode}: 수학 노드가 아니에요` }
  const out: SliceArg | IsolateError = startNode ? (() => { const v = visit(startNode); return 'error' in v ? v : { ref: startNode.name } })() : from(host, socket)
  if (typeof out === 'object' && 'error' in out) return out
  const inputOrder = g.interface.filter((i) => i.dir === 'in' && inputs.has(i.name)).map((i) => i.name)
  const spec: GnSliceSpec = { version: 2, inputs: inputOrder.length ? inputOrder : [...inputs], nodes: order.map((id) => keep.get(id)!), out, source: `${picked} (${g.name}에서 잘라 냄)` }
  const nodes = [...keep.keys()].sort()
  return { picked, nodes, inputs: spec.inputs, time, result: { node, socket }, spec, kept: { nodes: nodes.length, of: g.nodes.length },
    says: `${picked}: 그룹 노드 ${g.nodes.length}개 중 수학 노드 ${nodes.length}개 · 입력 ${spec.inputs.join(', ') || '없음'}${time ? ' · Scene Time' : ''}만 남김` }
}

/** 결과 하나를 고름: 값을 받는 노드(예: Combine XYZ)의 이름 — 첫 번째로 선이 들어오는 값 소켓(없으면 socket 번호를 직접) */
export function isolateGnResult(g: GnGroup, node: string, socket?: number): GnIsolation | IsolateError {
  const n = g.nodes.find((x) => x.name === node)
  if (!n) return { error: `${node}: 그런 노드가 없어요` }
  const s = socket ?? n.inputs.find((i) => i.type === 'VALUE' && g.links.some((l) => l.to.node === node && l.to.index === i.index))?.index
  if (s === undefined) return { error: `${n.label || node}: 선이 들어오는 숫자 입력이 없어요` }
  return isolateGnValue(g, node, s, `결과 ${n.label || node}`)
}

/**
 * 원리 이름으로 고름: 사람이 넣어 둔 Frame 라벨. 그 Frame 안 수학 노드 중 **Frame 안의 다른 수학 노드가 받지 않는 것**(그 원리의 끝)이 하나여야 한다
 * (Frame 밖으로는 여러 곳에 나가도 됨 — 다른 결과가 이 원리의 중간값을 나눠 쓸 수 있음). 끝이 여럿이면 어느 것인지 하나로 정할 수 없어 거절.
 */
export function isolateGnFrame(g: GnGroup, frame: string): GnIsolation | IsolateError {
  const inside = new Set(g.nodes.filter((n) => n.frame === frame && n.type === 'ShaderNodeMath').map((n) => n.name))
  if (!inside.size) return { error: `"${frame}": 그 이름의 Frame 안에 수학 노드가 없어요`, ...(g.nodes.some((n) => n.frame) ? {} : { at: '읽은 장면에 Frame 정보가 없음(옛 사이드카?)' }) }
  const ends = [...inside].filter((n) => !g.links.some((l) => l.from.node === n && inside.has(l.to.node)))
  if (ends.length !== 1) return { error: `"${frame}": 원리의 끝(Frame 안에서 더 쓰이지 않는 노드)이 ${ends.length}개예요(${ends.join(', ')}) — 어느 것인지 하나로 정할 수 없어요(결과를 직접 골라 주세요)` }
  const end = ends[0]!, use = g.links.find((l) => l.from.node === end)
  const r = isolateGnValue(g, use ? use.to.node : end, use ? use.to.index : 0, `원리 "${frame}"`, end)
  if ('error' in r) return r
  const missed = [...inside].filter((n) => !r.nodes.includes(n))
  return missed.length ? { ...r, says: `${r.says} · Frame 안이지만 끝에 닿지 않아 뺀 노드 ${missed.length}개(${missed.join(', ')})` } : r
}

/** 잘라 낸 spec을 우리 식으로 계산(입력 값·초) — 진짜 Blender 값과 견줄 기준이 아니라 사람이 읽는 확인용. Blender 수학 노드의 뜻(ShaderNodeMath 설명)을 따름 */
export function evalSlice(s: GnSliceSpec, vals: Readonly<Record<string, number>>, seconds = 0, frame = 0): number {
  const got = new Map<string, number>(), f = Math.fround
  const arg = (a: SliceArg): number => typeof a === 'number' ? f(a) : 'in' in a ? f(vals[a.in] ?? 0) : 'time' in a ? f(a.time === 'seconds' ? seconds : frame) : got.get(a.ref)!
  for (const n of s.nodes) {
    const [a, b, c] = n.args.map(arg) as [number, number, number]
    let v = 0
    switch (n.op) {
      case 'ADD': v = a + b; break; case 'SUBTRACT': v = a - b; break; case 'MULTIPLY': v = a * b; break; case 'DIVIDE': v = b === 0 ? 0 : a / b; break
      case 'POWER': v = a >= 0 || Number.isInteger(b) ? a ** b : 0; break; case 'MULTIPLY_ADD': v = a * b + c; break
      case 'SINE': v = Math.sin(a); break; case 'COSINE': v = Math.cos(a); break; case 'TANGENT': v = Math.tan(a); break; case 'ABSOLUTE': v = Math.abs(a); break
      case 'FLOOR': v = Math.floor(a); break; case 'CEIL': v = Math.ceil(a); break; case 'ROUND': v = Math.floor(a + 0.5); break; case 'SQRT': v = a > 0 ? Math.sqrt(a) : 0; break
      case 'EXPONENT': v = Math.exp(a); break; case 'LOGARITHM': v = a > 0 && b > 0 ? Math.log(a) / Math.log(b) : 0; break; case 'TANH': v = Math.tanh(a); break
      case 'SIGN': v = Math.sign(a); break; case 'MINIMUM': v = Math.min(a, b); break; case 'MAXIMUM': v = Math.max(a, b); break; case 'ARCTAN2': v = Math.atan2(a, b); break
    }
    if (n.clamp) v = Math.min(1, Math.max(0, v))
    got.set(n.id, f(v))
  }
  return arg(s.out)
}

// ───────────────────────── Max ─────────────────────────
export interface MaxIsolation {
  picked: string
  /** 남긴 상자 자리(원리에 필요한 것) */
  boxes: string[]
  /** 하위 패치 입구·출구 번호를 지키려고 남긴 inlet/outlet(원리에 쓰이지는 않음) */
  structural: string[]
  /** 견줄 때 계산하는 마지막 계산 상자(출력 상자로 들어가는 것) */
  target: string | null
  /** 새 .maxpat 글(원본 아님) */
  text: string
  kept: { boxes: number; of: number }
  says: string
}

const QUIET = new Set(['comment', 'panel', 'fpic'])
function allBoxes(p: MaxPatcher, out: MaxBox[] = []): MaxBox[] { for (const b of p.boxes) { out.push(b); if (b.sub) allBoxes(b.sub, out) } return out }

/** 고른 상자들에서 거슬러: 모든 입구의 선 · 하위 패치 출구 → 안쪽 outlet · 안쪽 inlet → 바깥 입구 · receive → 같은 이름 send */
function maxAncestors(a: MaxpatAnalysis, starts: readonly string[]): Set<string> | IsolateError {
  const seen = new Set<string>(), q = [...starts]
  const parentOf = (path: string) => path.split('/').filter(Boolean).slice(0, -1)
  while (q.length) {
    const path = q.pop()!
    if (seen.has(path)) continue
    const at = locate(a.source.root, path); if (!at) return { error: `${path}: 그런 상자가 없어요` }
    seen.add(path)
    const { box, patcher } = at
    for (const l of patcher.lines) {
      if (l.disabled || l.to.box !== box.id) continue
      const src = patcher.boxes.find((b) => b.id === l.from.box)!
      if (src.sub && src.sub.classnamespace === 'box') { const o = portBoxes(src.sub, 'out')[l.from.port]; if (!o) return { error: `${src.text}: ${l.from.port + 1}번째 출구 상자가 안쪽에 없어요`, at: src.path }; q.push(src.path, o.path) } else q.push(src.path)
    }
    if (box.maxclass === 'inlet') {
      const pp = parentOf(path); if (!pp.length) continue
      const owner = locate(a.source.root, `/${pp.join('/')}`); if (!owner) continue
      const k = portBoxes(patcher, 'in').indexOf(box)
      for (const l of owner.patcher.lines) if (!l.disabled && l.to.box === owner.box.id && l.to.port === k) { const src = owner.patcher.boxes.find((b) => b.id === l.from.box)!; q.push(owner.box.path); if (src.sub && src.sub.classnamespace === 'box') { const o = portBoxes(src.sub, 'out')[l.from.port]; if (o) q.push(src.path, o.path) } else q.push(src.path) }
    }
    if (box.cls === 'receive' || box.cls === 'receive~') for (const bus of a.buses) if (bus.receivers.includes(path)) q.push(...bus.senders)
  }
  return seen
}

/** 원본 글(JSON)에서 남길 상자·선만 담은 새 패치 — 하위 패치 안도 같은 규칙. 원본 객체는 바꾸지 않음 */
function prunePatcher(raw: Record<string, unknown>, path: string, keep: ReadonlySet<string>, structural: Set<string>): Record<string, unknown> {
  const boxes = (raw.boxes as { box: Record<string, unknown> }[]) ?? [], lines = (raw.lines as { patchline: { source: [string, number]; destination: [string, number] } }[]) ?? []
  const at = (id: string) => `${path === '/' ? '' : path}/${id}`
  const kept: { box: Record<string, unknown> }[] = [], ids = new Set<string>()
  for (const w of boxes) {
    const b = w.box, id = String(b.id), p = at(id)
    if (keep.has(p)) {
      const sub = b.patcher && typeof b.patcher === 'object' ? prunePatcher(b.patcher as Record<string, unknown>, p, keep, structural) : null
      kept.push({ box: sub ? { ...b, patcher: sub } : { ...b } }); ids.add(id)
    } else if (path !== '/' && (b.maxclass === 'inlet' || b.maxclass === 'outlet')) { kept.push({ box: { ...b } }); ids.add(id); structural.add(p) }
  }
  return { ...raw, boxes: kept, lines: lines.filter((l) => ids.has(l.patchline.source[0]) && ids.has(l.patchline.destination[0])).map((l) => ({ patchline: { ...l.patchline } })) }
}

function maxIsolate(a: MaxpatAnalysis, rawText: string, starts: string[], picked: string, target: string | null): MaxIsolation | IsolateError {
  const anc = maxAncestors(a, starts); if ('error' in anc) return anc
  // 하위 패치 안의 것이 남으면 그 하위 패치 상자도 남김
  for (const p of [...anc]) { const parts = p.split('/').filter(Boolean); for (let k = 1; k < parts.length; k++) anc.add(`/${parts.slice(0, k).join('/')}`) }
  let doc: { patcher: Record<string, unknown> }
  try { doc = JSON.parse(rawText.charCodeAt(0) === 0xfeff ? rawText.slice(1) : rawText) as typeof doc } catch { return { error: '원본 글을 다시 읽지 못했어요' } }
  const structural = new Set<string>()
  const patcher = prunePatcher(doc.patcher, '/', anc, structural)
  const boxes = [...anc].filter((p) => !structural.has(p)).sort(), all = allBoxes(a.source.root).filter((b) => !QUIET.has(b.maxclass))
  const note = { box: { id: 'cw-isolate-note', maxclass: 'comment', numinlets: 1, numoutlets: 0, patching_rect: [10, 4, 640, 20], text: `Renat Table이 ${a.source.name}에서 잘라 낸 ${picked} — 새 파일(원본 아님). 실제 Max에서 열어 본 것은 아님.` } }
  const text = JSON.stringify({ ...doc, patcher: { ...patcher, boxes: [note, ...(patcher.boxes as object[])] } }, null, '\t') + '\n'
  return { picked, boxes, structural: [...structural].sort(), target, text, kept: { boxes: boxes.length, of: all.length },
    says: `${picked}: 상자 ${all.length}개(설명·판 제외) 중 ${boxes.length}개만 남김${structural.size ? ` · 하위 패치 입구·출구 번호를 지키려 ${structural.size}개 더 남김` : ''}` }
}

/** 출력 상자 하나를 고름(예: 마지막 숫자 상자) */
export function isolateMaxOutput(a: MaxpatAnalysis, rawText: string, outputPath: string): MaxIsolation | IsolateError {
  const at = locate(a.source.root, outputPath); if (!at) return { error: `${outputPath}: 그런 상자가 없어요` }
  const into = at.patcher.lines.filter((l) => !l.disabled && l.to.box === at.box.id)
  const feeder = into.length === 1 ? at.patcher.boxes.find((b) => b.id === into[0]!.from.box) : undefined
  // 마지막이 하위 패치면 그 안의 출구 상자부터 계산(Max 뜻 모형이 하위 패치 상자 자체는 계산하지 않음)
  const target = !feeder ? null : feeder.sub ? portBoxes(feeder.sub, 'out')[into[0]!.from.port]?.path ?? null : feeder.path
  return maxIsolate(a, rawText, [outputPath], `출력 ${at.box.varname ?? at.box.text ?? at.box.maxclass}`, target)
}

/** 원리 이름으로 고름: 하위 패치 `p 이름` — 그 하위 패치와 그 안에 닿는 것 전부(결과 자리 = 하위 패치 첫 출구가 이어진 계산 상자, 있으면) */
export function isolateMaxSubpatch(a: MaxpatAnalysis, rawText: string, name: string): MaxIsolation | IsolateError {
  const subs = allBoxes(a.source.root).filter((b) => b.cls === 'patcher' && b.args.join(' ') === name)
  if (subs.length !== 1) return { error: `"${name}": 그 이름의 하위 패치가 ${subs.length}개예요 — 하나여야 골라요` }
  const s = subs[0]!, outs = s.sub ? portBoxes(s.sub, 'out') : []
  if (!s.sub || !outs.length) return { error: `"${name}": 출구가 없는 하위 패치예요` }
  return maxIsolate(a, rawText, [s.path, ...outs.map((o) => o.path)], `원리 "${name}"`, outs[0]!.path)
}
