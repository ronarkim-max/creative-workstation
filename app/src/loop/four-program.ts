/**
 * FOUR-01 (사용자 2026-11-08 15:33): "블렌더, TD, 맥스, 에이블턴 이 4개를 다 활용을 해가지고 하나의 작품으로 만들어서 화면에 띄우고,
 * 그 작품에서 특정 부분을 선택하고 분리하고 결합하고 그런 거를 다 가능하게".
 *
 * 지금 이어진 네 프로그램의 **실제 구조**에서 한 작품을 짓는다(가짜 노드 없음 — 받은 구조에 없는 것은 쓰지 않고 이유를 말함):
 *   Live 값(장치 노브 등, 읽기만) ─→ 앱 입자 무리(실제 시뮬레이션)의 힘
 *   입자 무리 ─→ 앱 3D 형태(실제 표면) ─→ 결과 그림 ─→ TD from_app(앱 그림이 TD 안에서 합쳐짐)
 *   입자 정렬(0..1) ─→ Max 숫자 상자(앱이 값만 넣음) ─→ **Max가 직접 계산하고 소리를 냄**(같은 계산을 앱이 또 하지 않음 — DEDUP 2026-11-08).
 *   Max가 없을 때만 앱이 그 계산을 식으로 맡아 식 소리 ─→ 결과 소리.
 *   입자 정렬 ─→ TD 'swarm' 채널(OSC) ─→ TD 자기 그림(look) · 잇기(Mapping) ─→ Blender 물체 값 ─→ Blender 그림 ─→ TD from_blender
 * 결과 = TD out_picture(TD + Blender + 앱이 함께 만든 한 그림) + 앱 식 소리.
 *
 * ASSUMPTION(Claude, 2026-11-08 — 사용자 "구현 방식은 Claude가 정함"): 어느 Live 값·Max 상자·Blender 값을 쓸지는 아래 규칙으로 고른 시작점이다.
 * 사람이 구조에서 다른 것으로 바꿀 수 있다(같은 노드·잇기). 고르는 규칙은 취향이 아니라 "받은 구조에서 이을 수 있는 첫 것".
 */
import type { GraphNode, LinkRoute, Project } from '../model/types.ts'
import type { Op } from '../model/commands.ts'
import type { TdOp, TdStructure } from './td-structure.ts'
import { liveInputNode, LIVE_INPUT_PORT } from './live-input.ts'
import { maxRule } from './max-to-expr.ts'
import { exprNode } from './templates.ts'
import { simNode } from './particles.ts'
import { formNode } from './form3d.ts'
import { exprVoiceNode } from './expr-voice.ts'

export type Program = 'live' | 'max' | 'td' | 'blender'
export const PROGRAM_NAMES: Record<Program, string> = { live: 'Ableton Live', max: 'Max', td: 'TouchDesigner', blender: 'Blender' }

export interface FourInputs { td: TdStructure | null; blender: TdStructure | null; ableton: TdStructure | null; max: TdStructure | null }
export interface LivePick { path: string; par: string; label: string }
export interface FourChoice {
  live: LivePick | null
  /** inputPath = 그 계산이 시작하는 Max 숫자 상자(앱이 이 값을 바꾸면 Max가 직접 계산) */
  max: { path: string; source: string; boxes: string[]; notes: string[]; inputPath: string | null } | null
  route: Omit<LinkRoute, 'id'> | null
  /** 프로그램마다: 무엇을 썼나 / 왜 못 썼나 */
  report: Record<Program, { used: boolean; text: string }>
}

const num = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v)

/** Live: 장치 노브 → 트랙 값 → 곡 값 순서로 숫자 값 하나(클립 제외) */
export function pickLive(s: TdStructure | null): LivePick | null {
  if (!s) return null
  // 켜기 스위치·버튼(두 값)과 우리·다른 도구가 넣은 연결 장치(CW Bridge·Producer Pal 등)는 빼고, 사람이 돌리는 값부터
  const order = ['DEVICE', 'TRACK', 'SONG'], bridgeLike = /producer.?pal|cw.?bridge|creative.?workstation|ableton.?mcp/i
  for (const fam of order) for (const o of s.ops.filter((x) => x.family === fam && !bridgeLike.test(x.name))) {
    const q = o.pars.find((p) => num(p.value) && !/device on|activator|on\/off|button|toggle|\bmute|\bsolo|\barm/i.test(`${p.name} ${p.label}`))
    if (q) return { path: o.path, par: q.name, label: `${o.name} · ${q.label}` }
  }
  return null
}

/** Max: 옮길 수 있는 계산 사슬 중 가장 긴 것(상자 여럿을 지나는 실제 계산) */
export function pickMax(s: TdStructure | null): FourChoice['max'] {
  if (!s) return null
  let best: FourChoice['max'] = null
  for (const b of s.ops.filter((o) => o.family === 'BOX' && o.inputs.length > 0)) {
    const r = maxRule(s.ops, b.path)
    if ('error' in r) continue
    const byPath = new Map(s.ops.map((o) => [o.path, o]))
    let cur: TdOp | undefined = b, inputPath: string | null = null
    for (let k = 0; cur && k < 64; k++) { const up: TdOp | undefined = cur.inputs[0] ? byPath.get(cur.inputs[0]) : undefined; if (up && up.name === r.stopAt) { inputPath = up.path; break } cur = up }
    if (!best || r.boxes.length > best.boxes.length) best = { path: b.path, source: r.source, boxes: r.boxes, notes: r.notes, inputPath }
  }
  return best
}

/** Blender에서 받을 수 있는 값(일반 숫자) 중: 돌기(z) → 크기 → 첫 것 */
function pickBlenderTarget(s: TdStructure): { op: TdOp; par: string; label: string; value: number } | null {
  const all = s.ops.flatMap((o) => o.pars.filter((p) => p.mode === 'constant' && num(p.value)).map((p) => ({ op: o, par: p.name, label: `${o.name} · ${p.label}`, value: p.value as number })))
  return all.find((x) => /rot.*(z|2)/i.test(`${x.par} ${x.label}`)) ?? all.find((x) => /scale/i.test(`${x.par} ${x.label}`)) ?? all[0] ?? null
}

export function chooseFour(i: FourInputs): FourChoice {
  const live = pickLive(i.ableton), max = pickMax(i.max)
  const swarm = i.td?.ops.find((o) => o.family === 'CHOP' && o.name === 'swarm' && (o.chans ?? []).includes('swarm'))
  const target = i.blender ? pickBlenderTarget(i.blender) : null
  const rotation = target ? /rot/i.test(`${target.par} ${target.label}`) : false
  const route: FourChoice['route'] = swarm && target ? {
    from: { path: swarm.path, chan: 'swarm' }, to: { path: target.op.path, par: target.par, label: target.label },
    inMin: 0, inMax: 1, outMin: target.value, outMax: rotation ? target.value + Math.PI : target.value + (Math.abs(target.value) || 1), round: false, on: true,
  } : null
  return {
    live, max, route,
    report: {
      live: live ? { used: true, text: `${live.label} → 입자 무리의 힘(읽기만, Live 값은 그대로)` } : { used: false, text: i.ableton ? 'Live 세트에 이을 숫자 값이 없어요' : 'Live 구조를 아직 못 받았어요(Live에서 CreativeWorkstation 연결)' },
      max: max ? { used: true, text: max.inputPath ? `입자 정렬 → Max 상자 ${max.boxes.join(' → ')}(Max가 직접 계산·소리 — 앱은 같은 계산을 안 함)` : `Max 상자 ${max.boxes.join(' → ')}의 입력 상자를 못 찾아 앱이 그 계산을 맡음: ${max.source}` } : { used: false, text: i.max ? 'Max 패치에 옮길 수 있는 계산 상자가 없어요' : 'Max 구조를 아직 못 받았어요(creative_workstation_bridge 패치 열기)' },
      td: i.td ? (swarm ? { used: true, text: '앱 그림 → TD from_app에서 합쳐짐 · 입자 정렬 → TD swarm 채널(TD 그림 결이 바뀜)' } : { used: true, text: '앱 그림 → TD from_app에서 합쳐짐 · TD에 swarm 채널이 없어 Blender 잇기는 못 함(새 /cw_probe 필요)' }) : { used: false, text: 'TD 구조를 아직 못 받았어요(TD에 /cw_probe)' },
      blender: route ? { used: true, text: `TD swarm → ${target!.label}(잇기) · Blender 그림 → TD 안에서 합쳐짐` } : { used: false, text: !i.blender ? 'Blender 구조를 아직 못 받았어요(Blender 켜기)' : !target ? 'Blender에 이을 숫자 값이 없어요' : 'TD swarm 채널이 없어 이을 수 없어요' },
    },
  }
}

export const FOUR_IDS = { live: 'node-four-live', sim: 'node-four-swarm', form: 'node-four-skin', max: 'node-four-max', voice: 'node-four-voice' } as const
/** 위상을 쌓아 x(Hz)로 도는 소리 + 한 샘플 되먹임(prev) — x가 바뀌어도 끊기지 않음 */
export const FOUR_VOICE = 'ph = (ph + x * dt) % 1; 0.5 * sin(2 * pi * ph + prev * 0.6)'

/**
 * 작품 문서에 넣을 것(한 거래 — 실행 취소 한 번). liveRange = Live가 알려 준 그 값의 범위(없으면 0..1).
 * 결과 노드는 빈 작품의 Result(첫 output 노드).
 */
export function fourProgramOps(p: Project, c: FourChoice, liveRange: { lo: number; hi: number } | null, routeId: string): { ops: Op[]; nodes: string[] } {
  const out = p.composition.nodeOrder.find((id) => p.composition.nodes[id]!.kind === 'output')!
  const ops: Op[] = [], nodes: string[] = []
  let e = 0
  const add = (node: GraphNode, x: number, y: number) => { ops.push({ type: 'node.add', args: { node, position: { x, y } } }); nodes.push(node.id) }
  const link = (from: string, fp: string, to: string, tp: string) => ops.push({ type: 'edge.connect', args: { edge: { id: `edge-four-${++e}`, source: { nodeId: from, portId: fp }, target: { nodeId: to, portId: tp } } } })
  if (c.live) add(liveInputNode(FOUR_IDS.live, c.live, liveRange?.lo ?? 0, liveRange?.hi ?? 1), 40, 200)
  const sim = simNode(FOUR_IDS.sim); sim.label = '입자 무리(실제 시뮬레이션)'; add(sim, 300, 200)
  const form = formNode(FOUR_IDS.form); form.label = '3D 표면(실제 계산)'; add(form, 600, 200)
  // DEDUP(CW-EXT-ROLE-DEDUP 승인 · 사용자 2026-11-08 21:13 "같은 계산 두 번 하지 않기. 이거는 적용해야 돼"):
  // Max가 이어져 있으면 그 계산(scale → mtof → 소리)은 Max만 한다 — 앱은 값을 Max 숫자 상자에 넣기만(App.tsx fourMaxIn) 하고 같은 식을 따로 돌리지 않는다.
  // Max가 없을 때만 앱이 그 계산을 맡는다(그때는 하나뿐이라 두 번이 아님).
  const appComputes = !(c.max && c.max.inputPath)
  if (appComputes) {
    const max = exprNode(FOUR_IDS.max, c.max?.source ?? '440 * pow(2, ((48 + 36 * x) - 69) / 12)')
    max.label = c.max ? `Max 계산을 앱이 맡음(Max 입력 상자를 못 찾음): ${c.max.boxes.join(' → ')}`.slice(0, 120) : '음 높이 → Hz(우리 식 · Max 없음)'
    if (c.max) max.tags = ['from-max', 'structure']
    add(max, 560, 520)
    const voice = exprVoiceNode(FOUR_IDS.voice, FOUR_VOICE); voice.label = '식 소리(샘플마다 계산)'; voice.params = voice.params.map((q) => q.id === 'level' ? { ...q, base: 0.2 } : q); add(voice, 820, 520)
  }
  if (c.live) link(FOUR_IDS.live, LIVE_INPUT_PORT, FOUR_IDS.sim, 'force')
  link(FOUR_IDS.sim, 'out', FOUR_IDS.form, 'field')
  link(FOUR_IDS.sim, 'coherence', FOUR_IDS.form, 'pulse')
  link(FOUR_IDS.form, 'out', out, 'image')
  if (appComputes) {
    link(FOUR_IDS.sim, 'coherence', FOUR_IDS.max, 'in')
    link(FOUR_IDS.max, 'out', FOUR_IDS.voice, 'in')
    link(FOUR_IDS.voice, 'out', out, 'audio')
  }
  if (c.route) ops.push({ type: 'link.route.add', args: { route: { id: routeId, ...c.route } } })
  ops.push({ type: 'link.blenderToTd.set', args: { on: true } })
  return { ops, nodes }
}

/** 이 작품의 부분을 프로그램별로(결과 화면 "이 작품의 부분" — 고르기·뜯기·결합의 출발점) */
export function fourParts(p: Project): { program: Program | 'app'; nodeId: string; label: string }[] {
  return p.composition.nodeOrder.flatMap((id) => {
    const n = p.composition.nodes[id]!
    if (n.kind === 'output') return []
    const program: Program | 'app' = n.external?.program === 'ableton' ? 'live' : n.tags?.includes('from-max') ? 'max' : n.kind === 'external' ? (n.external?.program === 'blender' ? 'blender' : 'td') : n.kind === 'mapping' ? 'blender' : 'app'
    return [{ program, nodeId: id, label: n.label }]
  })
}
