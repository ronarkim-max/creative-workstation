// RUE P1-io 검토 1차 D1 회귀: 하나로 보기 Pd 선 잇기(pdPatchOp)가 MusicPd.ins·outs를 지우지 않는다(고치기 전 'ins undefined'로 실패 — 재현 /tmp/p1io-review)
import { expect, it } from 'vitest'
import { buildOneGraph } from '../src/loop/one-graph.ts'
import { planOneEdit } from '../src/loop/one-graph-edit.ts'
import { createSeedProject } from '../src/model/seed.ts'
import { createDocumentStore } from '../src/model/history.ts'
import { addTrack } from '../src/model/music-edit.ts'
import type { Project } from '../src/model/types.ts'

it('하나로 보기 Pd 선 잇기 뒤 ins·outs 보존', () => {
  let p = createSeedProject() as Project
  let k = 0; const nid = (x: string) => `${x}rv${++k}`
  let m = addTrack(p.music, 'chord', nid).music; m = addTrack(m, 'empty', nid).music
  const [a, b] = m.tracks.slice(-2)
  const patch = 'obj 10 10 adc~ 1 2;\nobj 10 40 *~ 0.5;\nobj 10 70 dac~ 1 2 3;\nconnect 0 0 1 0;\nconnect 1 0 2 0;\n'
  m = { ...m, tracks: m.tracks.map((t) => (t.id === b!.id ? { ...t, pd: { patch, ins: [{ track: a!.id, ch: 0 }, { track: a!.id, ch: 1 }], outs: 3 } } : t)) }
  p = { ...p, music: m }
  const store = createDocumentStore(p)
  const doc = store.getSnapshot().document, g = buildOneGraph({ project: doc })
  const r = planOneEdit(g, { type: 'connect', from: { node: `pd:${b!.id}:1`, port: 'out:0' }, to: { node: `pd:${b!.id}:2`, port: 'in:1' } }, { project: doc })
  if (!r.ok) throw new Error(r.why)
  const d = store.dispatch({ id: 'rv', label: r.note, origin: 'user', ops: r.ops }); if (!d.ok) throw new Error(d.error.message)
  const pd = store.getSnapshot().document.music!.tracks.find((t) => t.id === b!.id)!.pd!
  expect(pd.patch).toContain('connect 1 0 2 1')
  expect(pd.ins).toEqual([{ track: a!.id, ch: 0 }, { track: a!.id, ch: 1 }])
  expect(pd.outs).toBe(3)
})
