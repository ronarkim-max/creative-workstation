import { describe, expect, it } from 'vitest'
import { createDocumentStore } from '../model/history.ts'
import { transaction } from '../app/editing.ts'
import { analyzeExecution } from '../model/execution.ts'
import { exprParsed, pictureParsed } from '../model/expr.ts'
import { FAKE, c, op } from './ext-random.fixture.ts'
import { EXT_RANDOM_TAG, extCanvas, extRandomOps, extRandomWork, extRerollOps, extSlots, type ExtSources } from './ext-random.ts'
import { isMeshRead, isMeshWrite } from './mesh.ts'
import type { Topology } from './start.ts'

const NONE: ExtSources = { td: null, blender: null, ableton: null, max: null }
const build = (seed: number, src: ExtSources, shape?: Topology) => {
  const p = extCanvas('t'), r = extRandomOps(p, seed, src, shape ? { shape } : {}), s = createDocumentStore(p)
  s.dispatch(transaction(r.ops, 'x'))
  return { ...r, doc: s.getSnapshot().document, store: s }
}

describe('EXT-RANDOM-01 외부 앱 구조 기반 랜덤 생성', () => {
  it('받을 값은 어디서든, 보낼 자리는 우리 다리 자리만(원본 보호) · Live 보내기 없음', () => {
    const { reads, writes } = extSlots(FAKE)
    expect(reads.map((s) => s.label)).toEqual(expect.arrayContaining(['noise1 · chan1', 'Cube · location_z', 'CW_Tree · growth']))
    expect(writes.every((w) => (w.b.program === 'td-par' && w.b.path.startsWith('/cw_probe/')) || (w.b.program === 'blender' && w.b.path.includes('CW_')))).toBe(true)
    expect(writes.some((w) => w.b.path === '/objects/Cube')).toBe(false)
    expect(writes.some((w) => w.b.path === '/project1/sculpt')).toBe(false)
    const live: ExtSources = { ...NONE, ableton: { v: 1, root: '/', ops: [op('/live/track/1/device/0', 'DEVICE', [c('Cutoff', 0.5), c('Device On', 1)])] } }
    const l = extSlots(live)
    expect(l.reads.map((s) => s.label)).toEqual(['0 · Cutoff'])
    expect(l.writes).toEqual([])
  })

  it('같은 시드 + 같은 구조 = 같은 작품, 다른 시드는 다른 작품', () => {
    expect(JSON.stringify(build(42, FAKE).ops)).toBe(JSON.stringify(build(42, FAKE).ops))
    const many = new Set([1, 2, 3, 4, 5, 6].map((s) => JSON.stringify(build(s, FAKE).ops)))
    expect(many.size).toBeGreaterThan(4)
  })

  it('MOCK 노드 0 · 모든 식이 문법에 맞음 · 0-지연 고리 없음 · 모든 위상 · 실제 외부 노드와 연결이 생김', () => {
    const seen = new Set<Topology>()
    for (let seed = 1; seed <= 80; seed++) for (const src of [FAKE, NONE]) {
      const { doc, report } = build(seed, src)
      seen.add(report.shape)
      const nodes = Object.values(doc.composition.nodes)
      expect(nodes.filter((n) => n.mock)).toEqual([])
      for (const n of nodes) if (n.code?.lang === 'expr') expect((n.kind === 'visual' ? pictureParsed : exprParsed)(n.code.source).ok, `${seed} ${n.code.source}`).toBe(true)
      const ex = analyzeExecution(doc.composition)
      expect(ex.ok && ex.executable, `seed ${seed} ${JSON.stringify(ex.ok && ex.edges.filter((e) => e.status !== "executable"))}`).toBe(true)
      expect(nodes.filter((n) => n.kind === 'audio').length).toBeLessThanOrEqual(4) // 식 소리 목소리 상한 안(넘으면 소리 안 남)
      // 식 그림이 늘 하나 이상(결과 화면이 MOCK 미리보기로 남지 않음)
      expect(nodes.some((n) => n.kind === 'visual' && n.code?.lang === 'expr')).toBe(true)
      if (src === NONE) expect(nodes.filter((n) => n.kind === 'external')).toEqual([])
    }
    expect([...seen].sort()).toEqual(['branch', 'chain', 'feedback', 'grown', 'two-winds'])
    const withApps = [1, 2, 3, 4, 5, 6, 7, 8].map((s) => build(s, FAKE).doc)
    expect(withApps.some((d) => Object.values(d.composition.nodes).some(isMeshRead))).toBe(true)
    expect(withApps.some((d) => Object.values(d.composition.nodes).some(isMeshWrite))).toBe(true)
  })

  it('만든 노드는 모두 끝(보내기·Result)에 닿는다 · 생성 표시가 붙음', () => {
    for (let seed = 1; seed <= 40; seed++) {
      const { doc } = build(seed, FAKE), es = Object.values(doc.composition.edges)
      const result = Object.values(doc.composition.nodes).find((n) => n.kind === 'output')!.id
      const reach = new Set<string>([result, ...Object.values(doc.composition.nodes).filter(isMeshWrite).map((n) => n.id)])
      for (let i = 0; i < 20; i++) for (const e of es) if (reach.has(e.target.nodeId)) reach.add(e.source.nodeId)
      for (const n of Object.values(doc.composition.nodes)) {
        expect(reach.has(n.id), `seed ${seed} ${n.id}`).toBe(true)
        if (n.kind !== 'output') expect(n.tags).toContain(EXT_RANDOM_TAG)
      }
    }
  })

  it('단위 맞춤: 보내기 앞에는 0..1을 받는 쪽 범위로 펴는 맵퍼 식이 꼭 있다', () => {
    for (let seed = 1; seed <= 40; seed++) {
      const { doc } = build(seed, FAKE)
      for (const w of Object.values(doc.composition.nodes).filter(isMeshWrite)) {
        const into = Object.values(doc.composition.edges).filter((e) => e.target.nodeId === w.id).map((e) => doc.composition.nodes[e.source.nodeId]!)
        expect(into.length).toBeGreaterThan(0)
        // 보내기 위에는 받은 실제 값이 꼭 있음(중계기는 받은 값 없이 지어내 보내지 않음 — meshStep)
        const up = new Set([w.id]); for (let i = 0; i < 20; i++) for (const e of Object.values(doc.composition.edges)) if (up.has(e.target.nodeId)) up.add(e.source.nodeId)
        expect([...up].some((id) => isMeshRead(doc.composition.nodes[id])), `seed ${seed}`).toBe(true)
        for (const m of into) expect(m.code?.source).toMatch(/^-?[\d.]+ \+ -?[\d.e-]+ \* clamp\(x, 0, 1\)$/)
      }
    }
    const spread = extSlots(FAKE).writes.find((w) => w.label.includes('spread'))!
    expect([spread.lo, spread.hi]).toEqual([0, 10])
  })

  it('되먹임: 프로그램을 지나 돌아오는 고리(보내기·받기가 같은 프로그램) — 앱이 없으면 기억 식(prev)', () => {
    const viaApp = build(3, FAKE, 'feedback').doc, ns = Object.values(viaApp.composition.nodes)
    const back = ns.find((n) => n.label.includes('되먹임으로 돌아옴'))!
    const w = ns.filter(isMeshWrite)
    expect(back).toBeTruthy()
    const prog = (n: typeof back) => (n.external as { program: string } | undefined)?.program?.replace('td-par', 'td')
    expect(w.some((x) => prog(x) === prog(back))).toBe(true)
    const inApp = Object.values(build(3, NONE, 'feedback').doc.composition.nodes)
    expect(inApp.some((n) => /\bprev\b/.test(n.code?.source ?? '') && n.kind === 'mapper')).toBe(true)
  })

  it('앱이 없으면 앱 안 실제 계산만 쓰고 그렇다고 말함', () => {
    const { report, doc } = build(9, NONE)
    expect(report.programs).toEqual([])
    expect(report.why).toContain('이어진 외부 앱이 없어 앱 안 실제 계산만')
    expect(Object.values(doc.composition.nodes).every((n) => !n.mock)).toBe(true)
  })

  it('REACH-RATIO-01 배치: Result로 들어가는 선은 모두 왼쪽에서 옴(거꾸로 돌아 두 노드 밑으로 지나가지 않음) — 시드 200 × 외부 앱 있음/없음 · 다섯 모양', () => {
    for (const src of [FAKE, NONE]) for (let seed = 1; seed <= 200; seed++) {
      const { doc } = build(seed, src)
      const result = Object.values(doc.composition.nodes).find((n) => n.kind === 'output')!.id
      const rx = doc.layout.nodes[result]!.x
      for (const e of Object.values(doc.composition.edges)) if (e.target.nodeId === result) expect(doc.layout.nodes[e.source.nodeId]!.x, `seed ${seed} ${e.source.nodeId}`).toBeLessThanOrEqual(rx - 300)
      // Result가 다른 노드와 겹치지 않음(노드 폭 약 185 · 높이 약 90)
      const ry = doc.layout.nodes[result]!.y
      for (const id of doc.composition.nodeOrder) if (id !== result) { const q = doc.layout.nodes[id]!; expect(Math.abs(q.x - rx) >= 200 || Math.abs(q.y - ry) >= 120, `seed ${seed} ${id} 겹침`).toBe(true) }
    }
  })
  it('시작 카드 작품: Result도 실제 출력 · 추천은 규칙 설명(실제 AI 아님) · 일부만 다시는 고른 식만 바꿈', () => {
    const w = extRandomWork(5, FAKE, 'random')
    expect(Object.values(w.project.composition.nodes).every((n) => !n.mock)).toBe(true)
    const rec = extRandomWork(5, FAKE, 'recommend', new Date('2026-11-16T23:00:00'))
    expect(rec.why).toContain('실제 AI 아님')
    const s = createDocumentStore(w.project); s.dispatch(transaction(w.ops, 'x'))
    const before = s.getSnapshot().document
    const ops = extRerollOps(before, 77, new Set(['pictures']))
    expect(ops.length).toBeGreaterThan(0)
    s.dispatch(transaction(ops, 'y'))
    const after = s.getSnapshot().document
    expect(after.composition.edgeOrder).toEqual(before.composition.edgeOrder)
    for (const id of before.composition.nodeOrder) {
      const a = before.composition.nodes[id]!, b = after.composition.nodes[id]!
      if (a.kind !== 'visual') expect(b.code?.source).toBe(a.code?.source)
    }
  })
})
