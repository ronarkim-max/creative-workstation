/**
 * TREE-01(사용자 2026-11-08 17:44·17:54): "블렌더로 씨앗에서부터 새싹이 되고 자라서 나무가 되는 과정을 3D로 디자인하고 그게 변화하고
 * 성장하고 하는 과정을 터치 디자이너로 모션을 만들고 이펙트를 더 좀 화려하게 입힌 다음에 그 움직임에 기반해가지고 맥스로 연결해서
 * 사운드를 디자인해줘" · "진짜 존나 웅장한 세계수처럼".
 *
 * 앱은 그림·소리를 만들지 않는다(MESH-01과 같은 받기 → 보내기 노드). 세 프로그램이 각자 만든 것:
 *   Blender(integrations/tree/tree_blender.py): 세계수 3D — 뼈대 곡선 + Geometry Nodes가 CW_Tree 값(growth…)만 따라 자람
 *   TD(tree_td.py): 움직임 tree_motion(growth·sway·flutter·orbit·glow·wind) + 이펙트(잔상·빛 번짐·색·꽃가루·안개) → 결과 그림
 *   Max(creative_workstation_tree.maxpat): 그 움직임으로 소리(뿌리 울림·합창·바람·잎·가지 종소리) · 소리 크기 level_out
 * 잇기: TD 움직임 → Blender CW_Tree 값 · TD 움직임 → Max 숫자 상자 · Max 소리 크기 → TD tree_ctrl boost(빛) — 고리 TD → Max → TD.
 * ASSUMPTION(Claude): 같은 이름 그대로 잇는다(법칙 없음 = 받은 값 그대로). 소리 → 빛만 법칙 min(1, 4x). 사람이 구조에서 법칙 노드를 끼워 바꿈.
 */
import type { ExternalBinding, NodeId, Project } from '../model/types.ts'
import type { Op } from '../model/commands.ts'
import type { TdOp, TdStructure } from './td-structure.ts'
import { exprNode } from './templates.ts'
import { MESH_TAG, VALUE_PORT, readNode, writeNode, type MeshChoice, type MeshProgram } from './mesh.ts'
import { BLENDER_OUTSIDE_MISSING, externalBlender } from './external-blender.ts'



export const TREE_TD_OUT = '/cw_probe/tree_out'
export const TREE_TD_CTRL = '/cw_probe/tree_ctrl'
export const TREE_CHANNELS = ['growth', 'sway', 'flutter', 'orbit', 'glow', 'wind'] as const
export const TREE_BLENDER_KEYS = ['growth', 'sway', 'flutter', 'orbit', 'glow'] as const
export const TREE_MAX_KEYS = ['growth', 'sway', 'flutter', 'wind', 'glow'] as const
const RANGE: Record<string, [number, number]> = { growth: [0, 1], sway: [-1, 1], flutter: [-1, 1], orbit: [-1, 1], glow: [0, 1.5], wind: [0, 1] }
export const TREE_LEVEL_LAW = 'min(1, 4 * x)'

export interface TreeInputs { td: TdStructure | null; blender: TdStructure | null; max: TdStructure | null }
export interface TreeChoice {
  tdReads: { chan: string; b: ExternalBinding }[]
  blenderWrites: { key: string; b: ExternalBinding }[]
  maxWrites: { key: string; b: ExternalBinding }[]
  maxLevel: ExternalBinding | null
  tdBoost: ExternalBinding | null
  missing: MeshChoice['missing']
}

const par = (o: TdOp | undefined, name: string) => o?.pars.find((p) => p.name === name)

/** 받은 실제 구조에서 세계수 잇기에 쓸 것만 고른다 — 없는 것은 빼고 이유(지어내지 않음) */
export function treeChoice(i: TreeInputs): TreeChoice {
  const missing: MeshChoice['missing'] = {}
  const out = i.td?.ops.find((o) => o.path === TREE_TD_OUT), ctrl = i.td?.ops.find((o) => o.path === TREE_TD_CTRL)
  const chans = new Set(out?.chans ?? [])
  const tdReads = TREE_CHANNELS.filter((c) => chans.has(c)).map((chan) => ({ chan, b: { program: 'td', path: TREE_TD_OUT, chan } as ExternalBinding }))
  if (!i.td) missing.td = 'TD 구조를 아직 못 받았어요(TD에 /cw_probe)'
  else if (!tdReads.length) missing.td = 'TD /cw_probe에 tree_out이 없어요 — TD Textport에서 integrations/tree/tree_td.py 실행'
  // TD 2025 Constant CHOP: tree_ctrl의 세 번째 값(boost) = const2value. TD 다리는 기본값(0)인 값은 구조에 안 싣는다(real-app 2026-11-08) —
  // 그래서 이름(const2name = boost)이 보이거나 값이 보이면 그 자리로 본다. 식이면 덮지 않음(TD 쪽도 거절).
  const boostPar = ctrl && par(ctrl, 'const2value')?.mode !== 'expression' && (par(ctrl, 'const2value') || ctrl.pars.some((q) => q.name === 'const2name')) ? 'const2value' : null
  const tdBoost: ExternalBinding | null = ctrl && boostPar ? { program: 'td-par', path: ctrl.path, par: boostPar, label: 'tree_ctrl · boost(빛)' } : null
  const tree = i.blender?.ops.find((o) => o.name === 'CW_Tree' && o.family === 'OBJ')
  const blenderWrites = TREE_BLENDER_KEYS.filter((k) => par(tree, k)?.mode === 'constant').map((key) => ({ key, b: { program: 'blender', path: tree!.path, par: key, label: `CW_Tree · ${key}` } as ExternalBinding }))
  if (!i.blender) missing.blender = externalBlender.get() ? 'Blender 구조를 아직 못 받았어요(Blender 켜기)' : BLENDER_OUTSIDE_MISSING
  else if (!blenderWrites.length) missing.blender = 'Blender에 CW_Tree가 없어요 — Blender Python 콘솔에서 integrations/tree/tree_blender.py 실행'
  const mx = i.max?.ops ?? []
  const maxWrites = TREE_MAX_KEYS.filter((k) => mx.some((o) => o.path === `/max/${k}_in`)).map((key) => ({ key, b: { program: 'max', path: `/max/${key}_in`, par: 'value', label: `${key}_in` } as ExternalBinding }))
  const level = mx.find((o) => o.path === '/max/level_out')
  const maxLevel: ExternalBinding | null = level ? { program: 'max', path: level.path, par: 'value', label: 'level_out' } : null
  if (!i.max) missing.max = 'Max 구조를 아직 못 받았어요(creative_workstation_tree 패치 열기)'
  else if (!maxWrites.length) missing.max = 'Max 패치에 growth_in… 상자가 없어요 — creative_workstation_tree.maxpat 열기'
  return { tdReads, blenderWrites, maxWrites, maxLevel, tdBoost, missing }
}

/** 한 거래로 짓는 잇기: TD 채널 받기 → (같은 이름) Blender·Max 보내기 · Max 소리 크기 → 법칙 → TD boost */
export function treeOps(p: Project, c: TreeChoice, stamp: string): { ops: Op[]; links: [MeshProgram, MeshProgram][] } {
  const ops: Op[] = [], links: [MeshProgram, MeshProgram][] = []
  const rid = (k: string) => `node-tree-td-${k}-${stamp}` as NodeId
  let e = 0
  const edge = (from: NodeId, fromPort: string, to: NodeId, toPort: string) => ops.push({ type: 'edge.connect', args: { edge: { id: `edge-tree-${stamp}-${++e}`, source: { nodeId: from, portId: fromPort }, target: { nodeId: to, portId: toPort } } } })
  c.tdReads.forEach((r, i) => {
    const [lo, hi] = [0, 1] // 받은 값 그대로(0으로·1로 = 0·1) — 범위는 판에 표시용 RANGE
    ops.push({ type: 'node.add', args: { node: readNode(rid(r.chan), r.b, `tree_out · ${r.chan}(${RANGE[r.chan]!.join('~')})`, lo, hi), position: { x: 40, y: 40 + i * 110 } } })
  })
  const has = new Set(c.tdReads.map((r) => r.chan))
  const targets: [MeshProgram, { key: string; b: ExternalBinding }[], number][] = [['blender', c.blenderWrites, 700], ['max', c.maxWrites, 1000]]
  for (const [prog, list, x] of targets) {
    list.forEach((w, i) => {
      if (!has.has(w.key)) return
      const id = `node-tree-${prog}-${w.key}-${stamp}` as NodeId
      ops.push({ type: 'node.add', args: { node: writeNode(id, w.b, w.b.program === 'blender' || w.b.program === 'max' ? w.b.label : w.key), position: { x, y: 40 + i * 110 } } })
      edge(rid(w.key), VALUE_PORT, id, 'in')
    })
    if (list.some((w) => has.has(w.key))) links.push(['td', prog])
  }
  if (c.maxLevel && c.tdBoost) {
    const lid = `node-tree-max-level-${stamp}` as NodeId, law = `node-tree-law-level-${stamp}` as NodeId, wid = `node-tree-td-boost-${stamp}` as NodeId
    ops.push({ type: 'node.add', args: { node: readNode(lid, c.maxLevel, 'level_out · 소리 크기', 0, 1), position: { x: 1000, y: 700 } } })
    const n = exprNode(law, TREE_LEVEL_LAW); n.label = 'Max 소리 크기 → TD 빛 법칙'; n.tags = [MESH_TAG, 'law']
    ops.push({ type: 'node.add', args: { node: n, position: { x: 1250, y: 700 } } })
    ops.push({ type: 'node.add', args: { node: writeNode(wid, c.tdBoost, 'tree_ctrl · boost(빛)'), position: { x: 1500, y: 700 } } })
    edge(lid, VALUE_PORT, law, 'in'); edge(law, 'out', wid, 'in')
    links.push(['max', 'td'])
  }
  void p
  return { ops, links }
}
