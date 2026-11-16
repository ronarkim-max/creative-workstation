import { describe, expect, it } from 'vitest'
import { createDocumentStore } from '../model/history.ts'
import { createSeedProject } from '../model/seed.ts'
import { musicExample } from '../model/music-examples.ts'
import { defaultRack } from '../model/music-rack.ts'
import { dryRun } from '../model/session.ts'
import type { Project } from '../model/types.ts'
import { adoptItems, baseProposalFor, conflictsNow, editItem, externalContext, itemsFromAnswer, MAX_TARGETS, musicModuleContext, musicStepsContext, nodeContext, rackModuleContext, targetKey } from './ai-collab.ts'

let n = 0
const id = () => `t${++n}`
const withMusic = (): Project => ({ ...createSeedProject(), music: musicExample('drums-fm', id) })
const tx = (ops: unknown[], label = '사람') => ({ id: `u${++n}`, label, origin: 'user' as const, ops: ops as never })

describe('AI-COLLAB-01 문맥 수집', () => {
  it('구조 노드: 값마다 대상(범위 그대로) · 결과에서 고른 것도 같은 대상', () => {
    const doc = createSeedProject(), nid = doc.composition.nodeOrder.find((k) => doc.composition.nodes[k]!.params.length)!
    const c = nodeContext(doc, nid)!, r = nodeContext(doc, nid, 'result')!
    expect(c.targets.length).toBe(doc.composition.nodes[nid]!.params.length)
    expect(c.targets[0]).toMatchObject({ nodeId: nid, min: doc.composition.nodes[nid]!.params[0]!.min })
    expect(r.source).toBe('result'); expect(r.targets).toEqual(c.targets)
    expect(nodeContext(doc, 'nope')).toBeNull()
  })
  it('음악 스텝: 칸마다 켬·세기·확률·게이트, 칸이 많으면 다리 상한 32 안으로(뺀 속성을 알림)', () => {
    const doc = withMusic(), t = doc.music!.tracks[0]!
    const few = musicStepsContext(doc, t.id, [0, 1])!
    expect(few.targets.map((x) => x.paramId)).toEqual(['step1.on', 'step1.vel', 'step1.prob', 'step1.gate', 'step2.on', 'step2.vel', 'step2.prob', 'step2.gate'])
    expect(few.targets[0]!.int).toBe(true)
    const many = musicStepsContext(doc, t.id, Array.from({ length: t.length }, (_, i) => i))!
    expect(many.targets.length).toBeLessThanOrEqual(MAX_TARGETS)
    expect(many.hint).toMatch(/뺐어요/)
  })
  it('음악 모듈·랙 모듈(+들어오는 케이블)·외부 단계(상수 숫자만)', () => {
    const doc = withMusic(), t = doc.music!.tracks.find((x) => x.chain.some((m) => m.params && Object.keys(m.params).length))!
    const mod = t.chain.find((m) => m.type !== 'note')!
    const mc = musicModuleContext(doc, t.id, mod.id)!
    expect(mc.source).toBe('music-module'); expect(mc.targets.length).toBeGreaterThan(0)
    const rack = defaultRack(id)
    const doc2: Project = { ...doc, music: { ...doc.music!, tracks: doc.music!.tracks.map((x) => (x.id === t.id ? { ...x, rack } : x)) } }
    const target = rack.cables[0]!.to.m
    const rc = rackModuleContext(doc2, t.id, target)!
    expect(rc.targets.some((x) => x.paramId.startsWith('c.'))).toBe(true)
    const ext = externalContext('td', { path: '/p/noise1', name: 'noise1', type: 'noiseTOP', family: 'TOP', x: 0, y: 0, inputs: [], refs: [], pars: [{ name: 'amp', label: 'Amp', value: 0.5, mode: 'constant', range: [0, 2] }, { name: 'off', label: 'Off', value: 1, mode: 'expression', expr: 'absTime.seconds' }, { name: 'nm', label: 'Name', value: 'x', mode: 'constant' }] }, () => 0.5)!
    expect(ext.targets.map((x) => x.paramId)).toEqual(['amp']) // 식·글은 덮어쓰지 않음
    expect(ext.targets[0]).toMatchObject({ min: 0, max: 2 })
  })
})

describe('AI-COLLAB-01 제안 → 검토 → 부분 채택 → 실행 취소', () => {
  it('대상 밖·범위 밖 AI 답은 통째로 거절', () => {
    const doc = withMusic(), c = musicStepsContext(doc, doc.music!.tracks[0]!.id, [0])!
    expect(() => itemsFromAnswer(c, [{ nodeId: 'x', paramId: 'y', value: 1 }])).toThrow(/대상 밖/)
    expect(() => itemsFromAnswer(c, [{ nodeId: c.targets[1]!.nodeId, paramId: 'step1.vel', value: 500 }])).toThrow(/범위 밖/)
  })
  it('음악 스텝: 둘 중 하나만 채택 · 사람이 값을 고쳐 채택 → 한 번의 실행 취소로 원래대로(기존 제안 경로, origin ai)', () => {
    const doc = withMusic(), store = createDocumentStore(doc), t = doc.music!.tracks[0]!
    const c = musicStepsContext(doc, t.id, [0, 1])!
    const items = itemsFromAnswer(c, [{ nodeId: `music:${t.id}`, paramId: 'step1.vel', value: 30 }, { nodeId: `music:${t.id}`, paramId: 'step2.on', value: 2 }])
    const human = editItem(c, items[0]!, 41.6) // 사람이 AI 값 30 → 42로(정수 반올림)
    expect(human.item.value).toBe(42)
    const picked = [human.item, { ...items[1]!, pick: false }]
    expect(adoptItems(store, c, picked, 'AI와 함께')).toEqual({ ok: true })
    const after = store.getCommittedState().document.music!.tracks[0]!
    expect(after.steps[0]!.velocity).toBe(42)
    expect(after.steps[1]!.state).toBe(t.steps[1]!.state) // 안 고른 항목은 그대로
    expect(store.getHistory().past.at(-1)!.origin).toBe('ai')
    store.undo()
    expect(store.getCommittedState().document.music).toEqual(doc.music)
  })
  it('충돌: 제안을 받은 뒤 사람이 같은 칸을 바꾸면 그 항목에 표시 · 다른 트랙 편집은 적용 뒤에도 남음', () => {
    const doc = withMusic(), store = createDocumentStore(doc), [a, b] = doc.music!.tracks
    const c = musicStepsContext(doc, a!.id, [0])!, base = store.getCommittedState()
    const items = itemsFromAnswer(c, [{ nodeId: `music:${a!.id}`, paramId: 'step1.vel', value: 20 }])
    const bp = baseProposalFor(base, c, items, 'AI')!
    expect(dryRun(store, bp).status).toBe('ready')
    // 사람이 다른 트랙(b)의 음량을 바꿈 → 기존 판정은 "그대로 못 씀"(옛 판의 음악 칸을 그대로 쓰면 b를 되돌리게 되어 범위 밖 쓰기로 거절)
    //  — 그래서 적용은 지금 문서 위에서 다시 만든다(아래) · 항목 충돌은 없음
    const m1 = { ...doc.music!, tracks: doc.music!.tracks.map((x) => (x.id === b!.id ? { ...x, mix: { ...x.mix, gain: -9 } } : x)) }
    store.dispatch(tx([{ type: 'music.set', args: { music: m1 } }]))
    const v = dryRun(store, bp)
    expect(v.status).toBe('failed')
    expect(v.status === 'failed' && v.error.code).toBe('out-of-scope')
    expect(conflictsNow(c, store.getCommittedState().document, items).size).toBe(0)
    // 사람이 같은 칸(a 스텝1 세기)을 바꿈 → 그 항목 충돌
    const m2 = { ...m1, tracks: m1.tracks.map((x) => (x.id === a!.id ? { ...x, steps: x.steps.map((s, i) => (i === 0 ? { ...s, velocity: 99 } : s)) } : x)) }
    store.dispatch(tx([{ type: 'music.set', args: { music: m2 } }]))
    expect(conflictsNow(c, store.getCommittedState().document, items).get(targetKey({ nodeId: `music:${a!.id}`, paramId: 'step1.vel' }))).toBe(99)
    // 사람이 그래도 적용을 고르면: 지금 문서 위에서 → b의 사람 편집은 남음
    expect(adoptItems(store, c, items, 'AI').ok).toBe(true)
    const now = store.getCommittedState().document.music!
    expect(now.tracks.find((x) => x.id === b!.id)!.mix.gain).toBe(-9)
    expect(now.tracks.find((x) => x.id === a!.id)!.steps[0]!.velocity).toBe(20)
  })
  it('구조 노드 값: 사람이 고친 값으로 채택 · 실행 취소 한 칸', () => {
    const doc = createSeedProject(), store = createDocumentStore(doc), nid = doc.composition.nodeOrder.find((k) => doc.composition.nodes[k]!.params.length)!
    const c = nodeContext(doc, nid)!, p = c.targets[0]!
    const mid = (p.min + p.max) / 2
    const [it] = itemsFromAnswer(c, [{ nodeId: nid, paramId: p.paramId, value: p.max }])
    const edited = editItem(c, it!, mid).item
    expect(adoptItems(store, c, [edited], 'AI').ok).toBe(true)
    expect(store.getCommittedState().document.composition.nodes[nid]!.params[0]!.base).toBe(mid)
    store.undo()
    expect(store.getCommittedState().document.composition.nodes[nid]!.params[0]!.base).toBe(p.base)
  })
  it('랙: 모듈 값 + 들어오는 케이블 감쇠를 한 번에 · 실행 취소', () => {
    const base = withMusic(), t = base.music!.tracks[0]!, rack = defaultRack(id)
    const doc: Project = { ...base, music: { ...base.music!, tracks: base.music!.tracks.map((x) => (x.id === t.id ? { ...x, rack } : x)) } }
    const store = createDocumentStore(doc), cab = rack.cables[0]!, c = rackModuleContext(doc, t.id, cab.to.m)!
    const att = c.targets.find((x) => x.paramId === `c.${cab.id}.atten`)!
    const items = itemsFromAnswer(c, [{ nodeId: att.nodeId, paramId: att.paramId, value: 0.5 }])
    expect(adoptItems(store, c, items, 'AI').ok).toBe(true)
    expect(store.getCommittedState().document.music!.tracks[0]!.rack!.cables.find((x) => x.id === cab.id)!.atten).toBe(0.5)
    store.undo()
    expect(store.getCommittedState().document.music!.tracks[0]!.rack).toEqual(rack)
  })
})
