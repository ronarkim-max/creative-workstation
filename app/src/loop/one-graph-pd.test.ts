/**
 * RUE P2 — 구조 보기(하나로)의 Pd 상자 계층 + 실행 섬 자리. 등급: unit(진짜 정본 파서 parsePd·진짜 importDef/withSource 길 · 엔진 없음).
 * 확인하는 뜻: 하위 패치 안 상자가 품은 상자(within)·길 이름표와 함께 보임 · 정의(abstraction·[clone])는 판마다 노드 하나 + 인스턴스 'ref' 선 ·
 * 작품에 없는 정의는 ghost(지어내지 않음) · 맨 위 상자 id·편집 가능은 예전 그대로 · 정본 없는 옛 트랙은 계층 없음 · 섬 = 트랙 하나(경계 = 트랙 입출력·이름).
 */
import { describe, expect, it } from 'vitest'
import { buildOneGraph } from './one-graph.ts'
import { pdDefId, pdInnerId, PD_DEF_PORT } from './one-graph-pd.ts'
import { createSeedProject } from '../model/seed.ts'
import { addTrack } from '../model/music-edit.ts'
import { importDef, withSource, type PdStore } from '../model/pd-defs.ts'
import { ISLAND_CONTRACT, pdIslands } from '../model/pd-island.ts'
import type { Project } from '../model/types.ts'

const pd = (...lines: string[]) => ['#N canvas 0 50 450 300 12;', ...lines, ''].join('\n')
const VOICE = pd('#X obj 10 10 inlet;', '#X obj 10 40 + 1;', '#X obj 10 70 outlet;', '#X connect 0 0 1 0;', '#X connect 1 0 2 0;')
const MAIN = pd(
  '#X obj 10 10 r cw_in;',
  '#N canvas 0 0 300 200 inner 0;',
  '#X obj 10 10 inlet;', '#X obj 10 40 * 2;', '#X obj 10 70 outlet;', '#X connect 0 0 1 0;', '#X connect 1 0 2 0;',
  '#X restore 10 40 pd inner;',
  '#X obj 10 70 voice 5;',
  '#X obj 10 100 clone voice 3;',
  '#X obj 10 130 clone nodef 2;',
  '#X obj 10 160 s cw_out;',
  '#X connect 0 0 1 0;', '#X connect 1 0 2 0;', '#X connect 2 0 5 0;',
)

function project(store: PdStore): Project {
  const p = createSeedProject(); let k = 0
  const mm = addTrack(p.music!, 'empty', (x: string) => `${x}og${++k}`).music
  return { ...p, music: { ...mm, tracks: mm.tracks.map((t, i) => (i === mm.tracks.length - 1 ? { ...t, pd: store } : t)) } }
}
function sourceStore(): PdStore {
  const r = importDef([], 'voice', VOICE, '/tmp/voice.pd'); if (!r.ok) throw new Error(r.why)
  const w = withSource({ patch: '', defs: r.defs, use: { voice: r.def.version } }, MAIN); if (!w.ok) throw new Error(w.why)
  return w.store
}

describe('구조 보기 — Pd 상자 계층(RUE P2)', () => {
  const p = project(sourceStore()), t = p.music!.tracks.at(-1)!
  const g = buildOneGraph({ project: p, td: null, max: null, blender: null, live: null })
  const mine = g.nodes.filter((n) => n.program === 'pd' && n.path.startsWith(`${t.id}/`))

  it('하위 패치 안 상자: 품은 상자(within)·깊이·길 이름표 · 편집 불가(Pd 구조 칸) · 안쪽 선', () => {
    const inner = mine.filter((n) => n.type.includes('하위 패치 안'))
    expect(inner.map((n) => n.label)).toEqual(['inner › inlet', 'inner › * 2', 'inner › outlet'])
    for (const n of inner) { expect(n.editable).toBe(false); expect(n.depth).toBe(1); expect(n.within).toMatch(new RegExp(`^pd:${t.id}:\\d+$`)) }
    const owner = g.nodes.find((n) => n.id === inner[0]!.within)!
    expect(owner.label).toContain('inner'); expect(owner.editable).toBe(true) // 맨 위 상자는 예전 그대로
    const ids = new Set(inner.map((n) => n.id))
    expect(g.edges.filter((e) => ids.has(e.from.node) && ids.has(e.to.node)).length).toBe(2)
  })

  it('정의: 판마다 노드 하나 · abstraction + [clone] 인스턴스 → ref 선 · 정의 안 상자 · 없는 정의는 ghost', () => {
    const defs = mine.filter((n) => n.id.startsWith(`pd:${t.id}:def:`) && !n.id.slice(pdDefId(t.id, '').length).includes(':'))
    const voice = defs.find((n) => n.label.startsWith('정의 voice@1'))!
    expect(voice.label).toContain('복제 3개'); expect(voice.label).toContain('인스턴스 2개'); expect(voice.ghost).toBeFalsy()
    const refs = g.edges.filter((e) => e.kind === 'ref' && e.to.node === voice.id)
    expect(refs.length).toBe(2); for (const e of refs) { expect(e.from.port).toBe(PD_DEF_PORT); expect(e.via).toBe('pdDef'); expect(e.editable).toBe(false) }
    expect(mine.filter((n) => n.within === voice.id).map((n) => n.label)).toEqual(['voice@1 › inlet', 'voice@1 › + 1', 'voice@1 › outlet'])
    const ghost = defs.find((n) => n.label.startsWith('정의 nodef@?'))
    expect(ghost?.ghost).toBe(true); expect(mine.some((n) => n.within === ghost!.id)).toBe(false) // 작품에 없는 정의의 속은 지어내지 않음 · 모르는 상자 [x]는 정의로 짐작하지 않음(parsePd obj)
  })

  it('정본 없는(옛) 트랙은 계층을 더하지 않음 · 맨 위 상자 id는 정본 유무와 무관하게 같은 꼴', () => {
    const flat = project({ patch: 'obj 10 10 r cw_in; obj 10 40 s cw_out; connect 0 0 1 0;' })
    const tf = flat.music!.tracks.at(-1)!
    const gf = buildOneGraph({ project: flat, td: null, max: null, blender: null, live: null })
    const ns = gf.nodes.filter((n) => n.program === 'pd' && n.path.startsWith(`${tf.id}/`))
    expect(ns.map((n) => n.id)).toEqual([`pd:${tf.id}:0`, `pd:${tf.id}:1`])
    expect(ns.some((n) => n.within !== undefined)).toBe(false)
    expect(pdInnerId('a', 'b')).toBe('pd:a:n:b')
  })
})

describe('실행 섬 자리(RUE P2 — 섬 = 트랙 하나 · 분할은 P3)', () => {
  it('Pd 트랙마다 섬 하나 · plan track · 경계 = 이름 받기/보내기 · 정본이 있으면 계층 상자 전부', () => {
    const p = project(sourceStore()), t = p.music!.tracks.at(-1)!
    const isl = pdIslands(p.music).find((x) => x.trackId === t.id)!
    expect(isl.plan).toBe('track'); expect(isl.id).toBe(`island:${t.id}`)
    expect(isl.boundary.receives).toEqual(['cw_in']); expect(isl.boundary.sends).toEqual(['cw_out'])
    expect(isl.boxes.length).toBeGreaterThan(6) // 맨 위 6 + 하위 패치 안 3
    expect(pdIslands(p.music).length).toBe(p.music!.tracks.filter((x) => x.pd).length)
  })
  it('계약 값(§2): 64블록 · 고리 64 이상 · 시각 붙은 사건 · 동기 왕복 없음 · 고칠 수 없음', () => {
    expect(ISLAND_CONTRACT).toEqual({ audioBlock: 64, loopMin: 64, messages: 'timestamped-events', syncRoundTrip: false })
    expect(Object.isFrozen(ISLAND_CONTRACT)).toBe(true)
  })
})
