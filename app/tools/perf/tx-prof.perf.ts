/** Q-PERF-3 측정 보조: 1000노드 작품에서 값 바꾸기 거래(dispatch param.set)·끌기 한 걸음의 프로파일 → .check/perf-prof/tx.cpuprofile */
import { it } from 'vitest'
import { Session } from 'node:inspector'
import { writeFileSync, mkdirSync } from 'node:fs'
import { bigGraphProject } from '../../src/test/big-graph.ts'
import { createDocumentStore } from '../../src/model/history.ts'
it('tx prof', () => {
  const p = bigGraphProject(1000), store = createDocumentStore(p), mapper = p.composition.nodeOrder.find((id) => p.composition.nodes[id]!.kind === 'mapper')!
  let v = 0, tx = 0
  const T = (ops: unknown[]) => ({ id: `perf-${++tx}`, label: 'perf', origin: 'user' as const, ops }) as never
  const one = () => { v = (v + 0.01) % 1; const r = store.dispatch(T([{ type: 'param.set', args: { nodeId: mapper, paramId: 'amount', base: v } }])); if (!r.ok) throw new Error(r.error.message) }
  for (let i = 0; i < 5; i++) one()
  const s = new Session(); s.connect(); s.post('Profiler.enable'); s.post('Profiler.setSamplingInterval', { interval: 100 }); s.post('Profiler.start')
  const ts: number[] = []; for (let i = 0; i < 40; i++) { const a = performance.now(); one(); ts.push(performance.now() - a) }
  s.post('Profiler.stop', (_e, r) => { mkdirSync('.check/perf-prof', { recursive: true }); writeFileSync('.check/perf-prof/tx.cpuprofile', JSON.stringify(r.profile)) })
  ts.sort((a, b) => a - b); console.log('TX ms p50', ts[20], 'p95', ts[37])
})
