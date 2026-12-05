/**
 * PERF-GRAPH-01 측정용 큰 작품(시험 전용 — 제품 길에 없음). 가이드 P0-04 "대규모 그래프와 고밀도 시뮬레이션 최적화 · 실제 효과를 측정하면서".
 * 노드 n개(200·500·1000 …)를 카탈로그의 진짜 노드 틀(loop/templates.ts template)로 만들고 **실제 연결**로 잇는다 — 모두 결과(Result)에 닿음:
 *   한 묶음(12) = 잡음 둘 → Mapper → 식 → 게이트(열림 = 둘째 잡음) → 지연 → 입자 시뮬레이션(force) → 결합 발진기(coupling ← 정렬도)
 *                → 3D 형태(push ← 발진기 order · field ← 입자 그림) → 배운 대응(x ← 형태 energy · y ← 잡음) → FM 소리(mod ← 배운 대응 · motion ← 형태 ripple) → Result 소리
 *                + 식 소리(in ← 지연) → Result 소리
 *   다섯 묶음마다 하나는 입자 대신 입자 밀어내기 장(cx ← Mapper · inside → 발진기 coupling)으로 바꿈(종류 섞기). 남는 자리는 Mapper 줄(→ 마지막 소리 motion).
 * 같은 n이면 늘 같은 작품(id·좌표 고정 — 비교 가능).
 * density 'dense'(기본) = 카탈로그 기본 크기(입자 300 · 형태 detail 4 · 밀어내기 1만 — 고밀도 시뮬레이션) ·
 * 'light' = 같은 노드·같은 연결에 상태 크기만 가장 작게(입자 10 · 형태 detail 1 · 발진기 2 · 밀어내기 1) — 그래프 크기 자체의 비용(화면·거래)을 시뮬레이션 계산과 떼어 잼.
 */
import type { Edge, GraphNode, Project } from '../model/types.ts'
import { createSeedProject } from '../model/seed.ts'
import { template, type CatalogKind } from '../loop/templates.ts'

export function bigGraphProject(n: number, density: 'dense' | 'light' = 'dense'): Project {
  const L = density === 'light'
  const nodes: GraphNode[] = [], edges: Edge[] = [], layout: Record<string, { x: number; y: number }> = {}
  const out = template('output'); out.id = 'node-result'; out.label = 'Result'
  const add = (kind: CatalogKind, id: string, x: number, y: number, label?: string, set?: Record<string, number>) => {
    const node = template(kind); node.id = id; node.label = label ?? `${node.label} ${id.slice(5)}`
    if (set) for (const p of node.params) if (p.id in set) p.base = Math.min(p.max, Math.max(p.min, set[p.id]!))
    nodes.push(node); layout[id] = { x, y }; return id
  }
  const link = (a: string, ap: string, b: string, bp: string) => { edges.push({ id: `edge-${edges.length}-${a.slice(5)}-${b.slice(5)}`, source: { nodeId: a, portId: ap }, target: { nodeId: b, portId: bp } }) }
  const GROUP = 12, groups = Math.floor((n - 1) / GROUP)
  let lastAudio: string | null = null
  for (let g = 0; g < groups; g++) {
    const x0 = (g % 6) * 3400, y0 = Math.floor(g / 6) * 420, at = (i: number) => [x0 + i * 280, y0 + (i % 2) * 140] as const
    const id = (k: string) => `node-g${g}-${k}`
    const s1 = add('source', id('src'), ...at(0), undefined, { seed: g % 999, rate: 0.3 + (g % 7) / 10 })
    const s2 = add('source', id('src2'), ...at(1), undefined, { seed: (g + 500) % 999 })
    const m = add('mapper', id('map'), ...at(2)); link(s1, 'out', m, 'in')
    const ex = add('expr', id('expr'), ...at(3)); link(m, 'out', ex, 'in')
    const gt = add('gate', id('gate'), ...at(4)); link(ex, 'out', gt, 'in'); link(s2, 'out', gt, 'open')
    const dl = add('delay', id('delay'), ...at(5)); link(gt, 'out', dl, 'in')
    const push = g % 5 === 4
    const st = push ? add('push-field', id('push'), ...at(6), undefined, L ? { count: 1 } : undefined) : add('sim', id('sim'), ...at(6), undefined, { seed: g % 999, ...(L ? { count: 10 } : {}) })
    if (push) link(m, 'out', st, 'cx'); else link(dl, 'out', st, 'force')
    const os = add('osc', id('osc'), ...at(7), undefined, { seed: g % 999, ...(L ? { count: 2 } : {}) }); link(st, push ? 'inside' : 'coherence', os, 'coupling')
    const fm = add('form3d', id('form'), ...at(8), undefined, { seed: g % 999, ...(L ? { detail: 1 } : {}) }); link(os, 'order', fm, 'push'); if (!push) link(st, 'out', fm, 'field')
    const wk = add('wek', id('wek'), ...at(9)); link(fm, 'energy', wk, 'x'); link(s1, 'out', wk, 'y')
    const au = add('audio', id('audio'), ...at(10), undefined, { carrier: 110 + (g % 40) * 20 }); link(wk, 'out', au, 'mod'); link(fm, 'ripple', au, 'motion'); link(au, 'out', out.id, 'audio')
    const ev = add('expr-voice', id('voice'), ...at(11)); link(dl, 'out', ev, 'in'); link(ev, 'out', out.id, 'audio')
    lastAudio = au
  }
  // 남는 자리: Mapper 줄(앞 것에서 이어 받고, 마지막 소리의 motion으로 — 결과에 닿음)
  let prev: string | null = null
  for (let i = nodes.length; i < n - 1; i++) {
    const m = add('mapper', `node-tail-${i}`, (i % 20) * 280, -600 - Math.floor(i / 20) * 160)
    if (prev) link(prev, 'out', m, 'in')
    if (lastAudio) link(m, 'out', lastAudio, 'motion')
    prev = m
  }
  nodes.push(out); layout[out.id] = { x: 6 * 3400 + 400, y: 0 }
  const base = createSeedProject()
  return {
    ...base, id: `perf-graph-${n}${L ? '-light' : ''}`, name: `PERF-GRAPH 노드 ${n}${L ? ' (가벼운 상태)' : ''}`,
    composition: { nodes: Object.fromEntries(nodes.map((x) => [x.id, x])), nodeOrder: nodes.map((x) => x.id), edges: Object.fromEntries(edges.map((e) => [e.id, e])), edgeOrder: edges.map((e) => e.id) },
    layout: { nodes: layout },
  }
}
