import type { TdStructure } from './td-structure.ts'
import type { ExtSources } from './ext-random.ts'

/** 시험용 가짜 받은 구조(TD CHOP 채널·우리 다리 Constant · Blender 물체·CW_ 물체) — e2e도 같은 모양을 씀 */
export const op = (path: string, family: string, pars: TdStructure['ops'][number]['pars'], chans?: string[]) => ({ path, name: path.split('/').pop()!, type: family.toLowerCase(), family, x: 0, y: 0, inputs: [], refs: [], pars, ...(chans ? { chans } : {}) })
export const c = (name: string, value: number, range?: [number, number]) => ({ name, label: name, value, mode: 'constant' as const, ...(range ? { range } : {}) })
export const FAKE: ExtSources = {
  td: { v: 1, root: '/', ops: [op('/project1/noise1', 'CHOP', [], ['chan1', 'chan2']), op('/cw_probe/tree_ctrl', 'CHOP', [c('const0value', 0.2), c('const1value', 0.7)]), op('/project1/sculpt', 'SOP', [c('radius', 3)])] },
  blender: { v: 1, root: '/', ops: [op('/objects/Cube', 'OBJ', [c('location_z', 2), c('rotation_z', 1)]), op('/objects/CW_Tree', 'OBJ', [c('growth', 0.4, [0, 1]), c('spread', 3, [0, 10])])] },
  ableton: null,
  max: null,
}
