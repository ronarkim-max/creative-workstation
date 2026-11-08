/**
 * TREE-01 세계수: 받은 실제 구조(TD tree_out · Blender CW_Tree · Max 세계수 패치)로 잇기를 짓는다. 등급: unit(가짜 구조).
 * 확인하는 뜻: 앱 그림·소리 노드 없음 · TD 움직임이 같은 이름으로 Blender·Max에 감 · Max 소리 크기 → TD 빛(고리 TD → Max → TD) ·
 * 받지 못한 값은 보내지 않음 · 없는 프로그램은 빼고 이유 · 실행 취소 한 번.
 */
import { describe, expect, it } from 'vitest'
import { treeChoice, treeOps } from './tree-work.ts'
import { meshLoops, meshStep, isMeshWrite } from './mesh.ts'
import { aiCanvasProject } from './templates.ts'
import { createDocumentStore } from '../model/history.ts'
import { validateProject } from '../model/validate.ts'
import { zeroDelayCycleEdges } from './control-graph.ts'
import { serializeProject } from '../model/session.ts'
import type { TdOp, TdStructure } from './td-structure.ts'

const op = (o: Partial<TdOp> & Pick<TdOp, 'path' | 'name' | 'family'>): TdOp => ({ type: 'x', x: 0, y: 0, inputs: [], refs: [], pars: [], ...o })
const par = (name: string, value: number, mode: 'constant' | 'expression' = 'constant') => ({ name, label: name, value, mode })
const td: TdStructure = { v: 1, root: '/cw_probe/out_picture', ops: [
  op({ path: '/cw_probe/tree_out', name: 'tree_out', family: 'CHOP', chans: ['growth', 'sway', 'flutter', 'orbit', 'glow', 'wind'] }),
  op({ path: '/cw_probe/tree_ctrl', name: 'tree_ctrl', family: 'CHOP', pars: [par('const0value', 80), par('const1value', 1), { name: 'const2name', label: 'Name', value: 'boost' as unknown as number, mode: 'constant' }] }), // 기본값 0인 const2value는 TD가 안 실음
] }
const blender: TdStructure = { v: 1, root: '/CW_Tree', ops: [op({ path: '/CW_Tree', name: 'CW_Tree', family: 'OBJ', pars: ['growth', 'sway', 'flutter', 'orbit', 'glow'].map((k) => par(k, 0)) })] }
const max: TdStructure = { v: 1, root: '/max', ops: ['growth', 'sway', 'flutter', 'wind', 'glow'].map((k) => op({ path: `/max/${k}_in`, name: 'flonum', family: 'BOX', pars: [par('value', 0)] }))
  .concat([op({ path: '/max/level_out', name: 'flonum', family: 'BOX', pars: [par('value', 0)] })]) }

function built(c = treeChoice({ td, blender, max })) {
  const p = aiCanvasProject('세계수'), store = createDocumentStore(p)
  const { ops, links } = treeOps(p, c, 't1')
  const r = store.dispatch({ id: 'tree', label: '세계수', origin: 'user', ops })
  if (!r.ok) throw new Error(r.error.message)
  return { p, store, links, doc: store.getSnapshot().document }
}

describe('TREE-01 세계수 잇기', () => {
  it('TD 움직임 → Blender CW_Tree 값 5개 · Max 상자 5개 · Max 소리 크기 → TD boost — 고리 TD → Max → TD', () => {
    const { p, store, links, doc } = built()
    expect(validateProject(doc)).toEqual([])
    expect(links).toEqual([['td', 'blender'], ['td', 'max'], ['max', 'td']])
    const writes = doc.composition.nodeOrder.map((id) => doc.composition.nodes[id]!).filter(isMeshWrite)
    expect(writes.map((n) => `${n.external.program}:${n.external.path}:${'par' in n.external ? n.external.par : ''}`).sort()).toEqual([
      'blender:/CW_Tree:flutter', 'blender:/CW_Tree:glow', 'blender:/CW_Tree:growth', 'blender:/CW_Tree:orbit', 'blender:/CW_Tree:sway',
      'max:/max/flutter_in:value', 'max:/max/glow_in:value', 'max:/max/growth_in:value', 'max:/max/sway_in:value', 'max:/max/wind_in:value',
      'td-par:/cw_probe/tree_ctrl:const2value'])
    expect(doc.composition.nodeOrder.map((id) => doc.composition.nodes[id]!.kind).filter((k) => k === 'visual' || k === 'audio')).toEqual([])
    expect(meshLoops(doc).map((l) => l.join('>'))).toEqual(['td>max'])
    expect(zeroDelayCycleEdges(doc.composition).size).toBe(0)
    store.undo(); expect(serializeProject(store.getSnapshot().document)).toBe(serializeProject(p))
  })
  it('받은 값 그대로 보냄(growth 0.42 → Blender·Max 0.42) · 소리 크기 0.1 → 빛 0.4 · 받지 못한 것은 안 보냄', () => {
    const { doc } = built()
    const id = (pre: string) => doc.composition.nodeOrder.find((x) => x.startsWith(pre))!
    const out = meshStep(doc, new Map([[id('node-tree-td-growth'), 0.42], [id('node-tree-max-level'), 0.1]]), 0)
    expect(out.map((w) => [w.binding.program, w.binding.path, w.value])).toEqual([
      ['blender', '/CW_Tree', 0.42], ['max', '/max/growth_in', 0.42], ['td-par', '/cw_probe/tree_ctrl', 0.4]])
  })
  it('정직: 세계수 장면·TD 움직임·Max 패치가 없으면 빼고 이유', () => {
    const c = treeChoice({ td: { v: 1, root: '/cw_probe', ops: [] }, blender: null, max: { v: 1, root: '/max', ops: [] } })
    expect(c.missing.td).toContain('tree_td.py'); expect(c.missing.blender).toContain('Blender 구조'); expect(c.missing.max).toContain('creative_workstation_tree')
    const { ops, links } = treeOps(aiCanvasProject('세계수'), c, 't2')
    expect(ops).toEqual([]); expect(links).toEqual([])
  })
})
