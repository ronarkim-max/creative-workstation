import { describe, expect, it } from 'vitest'
import type { Op } from './commands.ts'
import { createDocumentStore } from './history.ts'
import { linksOf } from './links.ts'
import { createSeedProject } from './seed.ts'
import { parseProject, serializeProject } from './session.ts'
import type { LinkRoute } from './types.ts'

const route = (over: Partial<LinkRoute> = {}): LinkRoute => ({ id: 'r1', from: { path: '/p/level', chan: 'chan1' }, to: { path: '/Cube/Wave', par: 'height', label: 'Wave · Height' }, inMin: 0, inMax: 1, outMin: 0, outMax: 2, round: false, on: true, ...over })
let n = 0
const tx = (ops: Op[]) => ({ id: `t${++n}`, label: 'test', origin: 'user' as const, ops })

describe('COMBINE-01 작품 안 잇기·합성', () => {
  it('옛 작품에는 없고 기본값(잇기 없음·하나만 앞에·Blender → TD 켜짐)으로 읽힌다', () => {
    const p = createSeedProject()
    expect(p.pictures).toBeUndefined()
    expect(linksOf(p)).toEqual({ routes: [], mix: { mode: 'front', front: 'td', top: 'blender', blend: 'screen', opacity: 1 }, blenderToTd: true })
  })
  it('잇기 추가·수정·삭제, 합성·Blender → TD 바꾸기가 하나씩 실행 취소·다시 실행된다', () => {
    const store = createDocumentStore(createSeedProject())
    const doc = () => linksOf(store.getSnapshot().document)
    expect(store.dispatch(tx([{ type: 'link.route.add', args: { route: route() } }])).ok).toBe(true)
    expect(store.dispatch(tx([{ type: 'link.route.update', args: { routeId: 'r1', changes: { outMax: 4, on: false } } }])).ok).toBe(true)
    expect(store.dispatch(tx([{ type: 'link.mix.set', args: { mix: { mode: 'layer', front: 'td', top: 'td', blend: 'multiply', opacity: 0.4 } } }])).ok).toBe(true)
    expect(store.dispatch(tx([{ type: 'link.blenderToTd.set', args: { on: false } }])).ok).toBe(true)
    expect(doc()).toMatchObject({ routes: [{ outMax: 4, on: false }], mix: { mode: 'layer', blend: 'multiply' }, blenderToTd: false })
    store.undo(); expect(doc().blenderToTd).toBe(true)
    store.undo(); expect(doc().mix.mode).toBe('front')
    store.undo(); expect(doc().routes[0]).toMatchObject({ outMax: 2, on: true })
    store.undo(); expect(doc().routes).toEqual([])
    store.redo(); store.redo(); expect(doc().routes[0]).toMatchObject({ outMax: 4 })
    expect(store.dispatch(tx([{ type: 'link.route.remove', args: { routeId: 'r1' } }])).ok).toBe(true)
    expect(doc().routes).toEqual([])
  })
  it('규칙에 어긋나면 거절하고 작품은 그대로', () => {
    const store = createDocumentStore(createSeedProject())
    const bad: Op[] = [
      { type: 'link.route.add', args: { route: route({ inMax: 0 }) } },
      { type: 'link.route.add', args: { route: route({ to: { path: 'Cube', par: 'height', label: 'x' } }) } },
      { type: 'link.route.add', args: { route: route({ to: { path: '/Cube', par: 'a b', label: 'x' } }) } },
      { type: 'link.route.add', args: { route: { ...route(), extra: 1 } as unknown as LinkRoute } },
      { type: 'link.route.remove', args: { routeId: 'missing' } },
      { type: 'link.mix.set', args: { mix: { mode: 'layer', front: 'td', top: 'td', blend: 'evil' as 'normal', opacity: 0.5 } } },
      { type: 'link.mix.set', args: { mix: { mode: 'layer', front: 'td', top: 'td', blend: 'normal', opacity: 2 } } },
    ]
    for (const op of bad) expect(store.dispatch(tx([op])).ok).toBe(false)
    store.dispatch(tx([{ type: 'link.route.add', args: { route: route() } }]))
    expect(store.dispatch(tx([{ type: 'link.route.add', args: { route: route() } }])).ok).toBe(false) // 같은 id
    expect(store.dispatch(tx([{ type: 'link.route.update', args: { routeId: 'r1', changes: { inMin: 1 } } }])).ok).toBe(false) // inMin = inMax
    expect(store.dispatch(tx([{ type: 'link.route.update', args: { routeId: 'r1', changes: { to: 'x' } as never } }])).ok).toBe(false) // 대상은 못 바꿈
    for (let i = 2; i <= 8; i++) store.dispatch(tx([{ type: 'link.route.add', args: { route: route({ id: `r${i}` }) } }]))
    expect(store.dispatch(tx([{ type: 'link.route.add', args: { route: route({ id: 'r9' }) } }])).ok).toBe(false) // 최대 8
    expect(linksOf(store.getSnapshot().document).routes).toHaveLength(8)
  })
  it('저장·열기로 함께 옮겨지고, 모양이 어긋난 파일은 거절한다', () => {
    const store = createDocumentStore(createSeedProject())
    store.dispatch(tx([{ type: 'link.route.add', args: { route: route() } }, { type: 'link.blenderToTd.set', args: { on: false } }]))
    const text = serializeProject(store.getSnapshot().document)
    const back = parseProject(text)
    expect(back.ok && linksOf(back.document)).toEqual(linksOf(store.getSnapshot().document))
    const data = JSON.parse(text) as { links: Record<string, unknown> }
    expect(parseProject(JSON.stringify({ ...data, links: { ...data.links, extra: 1 } })).ok).toBe(false)
    expect(parseProject(JSON.stringify({ ...data, links: { ...data.links, blenderToTd: 'yes' } })).ok).toBe(false)
    expect(parseProject(JSON.stringify({ ...data, links: { ...data.links, routes: [{ ...route(), inMin: 1 }] } })).ok).toBe(false)
    expect(parseProject(serializeProject(createSeedProject())).ok).toBe(true) // 옛 모양(links 없음)
  })
})

describe('MAP-01/02 작품 안 곡선·부드럽게', () => {
  it('곡선·부드럽게를 바꾸고 실행 취소하며, 규칙에 어긋나면 거절하고, 저장·열기로 옮겨진다', () => {
    const store = createDocumentStore(createSeedProject())
    store.dispatch(tx([{ type: 'link.route.add', args: { route: route() } }]))
    const doc = () => linksOf(store.getSnapshot().document).routes[0]!
    expect(store.dispatch(tx([{ type: 'link.route.update', args: { routeId: 'r1', changes: { curve: [[0, 0], [0.5, 0.2], [1, 1]], smooth: 0.5 } } }])).ok).toBe(true)
    expect(doc()).toMatchObject({ curve: [[0, 0], [0.5, 0.2], [1, 1]], smooth: 0.5 })
    for (const bad of [[[0, 0]], [[0.1, 0], [1, 1]], [[0, 0], [0.5, 2], [1, 1]], [[0, 0], [0.6, 0], [0.5, 0], [1, 1]], Array.from({ length: 9 }, (_, i) => [i / 8, 0])]) {
      expect(store.dispatch(tx([{ type: 'link.route.update', args: { routeId: 'r1', changes: { curve: bad as [number, number][] } } }])).ok).toBe(false)
    }
    expect(store.dispatch(tx([{ type: 'link.route.update', args: { routeId: 'r1', changes: { smooth: 9 } } }])).ok).toBe(false)
    const back = parseProject(serializeProject(store.getSnapshot().document))
    expect(back.ok && linksOf(back.document).routes[0]).toMatchObject({ curve: [[0, 0], [0.5, 0.2], [1, 1]], smooth: 0.5 })
    store.undo(); expect(doc().curve).toBeUndefined()
  })
})

describe('똑같이 ↔ 새롭게(잇기)', () => {
  it('0~1만 받고, 실행 취소되며, 저장·열기로 옮겨진다', () => {
    const store = createDocumentStore(createSeedProject())
    store.dispatch(tx([{ type: 'link.route.add', args: { route: route() } }]))
    const doc = () => linksOf(store.getSnapshot().document).routes[0]!
    expect(store.dispatch(tx([{ type: 'link.route.update', args: { routeId: 'r1', changes: { novelty: 0.4 } } }])).ok).toBe(true)
    expect(doc().novelty).toBe(0.4)
    for (const bad of [-0.1, 1.5, Number.NaN]) expect(store.dispatch(tx([{ type: 'link.route.update', args: { routeId: 'r1', changes: { novelty: bad } } }])).ok).toBe(false)
    const back = parseProject(serializeProject(store.getSnapshot().document))
    expect(back.ok && linksOf(back.document).routes[0]!.novelty).toBe(0.4)
    store.undo(); expect(doc().novelty).toBeUndefined()
  })
})

describe('MAP 묶기', () => {
  it('같은 TD 채널의 잇기 여러 개를 한 묶음으로 한 번에 만들고 실행 취소하며, 다른 채널을 같은 묶음에 넣으면 거절', () => {
    const store = createDocumentStore(createSeedProject())
    const g = (id: string, par: string) => route({ id, group: 'g1', to: { path: '/Cube/Wave', par, label: par } })
    expect(store.dispatch(tx([{ type: 'link.route.add', args: { route: g('a', 'height') } }, { type: 'link.route.add', args: { route: g('b', 'speed') } }])).ok).toBe(true)
    expect(linksOf(store.getSnapshot().document).routes.map((r) => r.group)).toEqual(['g1', 'g1'])
    expect(store.dispatch(tx([{ type: 'link.route.add', args: { route: { ...g('c', 'x'), from: { path: '/p/other', chan: 'c' } } } }])).ok).toBe(false)
    expect(store.dispatch(tx([{ type: 'link.route.add', args: { route: { ...g('d', 'y'), group: '' } } }])).ok).toBe(false)
    store.undo(); expect(linksOf(store.getSnapshot().document).routes).toEqual([])
    const back = (() => { store.redo(); return parseProject(serializeProject(store.getSnapshot().document)) })()
    expect(back.ok && linksOf(back.document).routes[1]!.group).toBe('g1')
  })
})

describe('UCR-FORMAT-Q v3: 잇기는 그래프 안', () => {
  const v2 = (links?: unknown) => { const p = JSON.parse(serializeProject(createSeedProject())) as Record<string, unknown>; p.schemaVersion = 2; delete p.pictures; if (links) p.links = links; return JSON.stringify(p) }
  const mix = { mode: 'layer', front: 'td', top: 'blender', blend: 'multiply', opacity: 0.5 }
  it('옛 v2 파일의 잇기를 열 때 TD 채널 → 잇기 → Blender 값 노드로 옮기고, 내용(범위·곡선·합성)은 그대로', () => {
    const r1 = route({ curve: [[0, 0], [0.5, 0.8], [1, 1]], smooth: 1.5 }), r2 = route({ id: 'r2', to: { path: '/Sphere', par: 'scale', label: 'Sphere 크기' }, on: false })
    const text = v2({ routes: [r1, r2], mix, blenderToTd: false })
    const parsed = parseProject(text)
    expect(parsed.ok).toBe(true); if (!parsed.ok) return
    const doc = parsed.document
    expect(doc.schemaVersion).toBe(3)
    expect(linksOf(doc)).toEqual({ routes: [r1, r2], mix, blenderToTd: false })
    const kinds = doc.composition.nodeOrder.map((id) => doc.composition.nodes[id]!.kind)
    expect(kinds.filter((k) => k === 'mapping')).toHaveLength(2)
    expect(kinds.filter((k) => k === 'external')).toHaveLength(3) // TD 채널 1개(둘이 함께 씀) + Blender 값 2개
    // 다시 저장하면 v3, 다시 열면 같은 것
    const again = parseProject(serializeProject(doc))
    expect(again.ok && linksOf(again.document)).toEqual(linksOf(doc))
    expect(JSON.parse(serializeProject(doc)).schemaVersion).toBe(3)
    expect(JSON.parse(text).schemaVersion).toBe(2) // 원래 글은 안 바뀜
  })
  it('잇기가 없던 v2 파일은 노드가 늘지 않는다 · 잇기 id가 노드 id와 겹치면 열지 않고 이유', () => {
    const p = parseProject(v2())
    expect(p.ok && p.document.composition.nodeOrder.length).toBe(5)
    const clash = parseProject(v2({ routes: [route({ id: 'node-mapper' })], mix, blenderToTd: true }))
    expect(clash.ok).toBe(false)
    expect(!clash.ok && clash.error.message).toContain('clashes with a node id')
  })
  it('잇기를 지우면 그 잇기만 쓰던 외부 노드도 지우고, 같은 TD 채널을 쓰는 다른 잇기가 있으면 남긴다 · 실행 취소 1번에 되살아남', () => {
    const store = createDocumentStore(createSeedProject())
    store.dispatch(tx([{ type: 'link.route.add', args: { route: route() } }, { type: 'link.route.add', args: { route: route({ id: 'r2', to: { path: '/Sphere', par: 'scale', label: 'S' } }) } }]))
    const nodes = () => store.getSnapshot().document.composition.nodeOrder.length
    expect(nodes()).toBe(5 + 2 + 3)
    expect(store.dispatch(tx([{ type: 'link.route.remove', args: { routeId: 'r2' } }])).ok).toBe(true)
    expect(nodes()).toBe(5 + 1 + 2) // r2와 Sphere 값만 빠짐, TD 채널은 r1이 씀
    store.undo()
    expect(nodes()).toBe(10)
    expect(linksOf(store.getSnapshot().document).routes.map((r) => r.id)).toEqual(['r1', 'r2'])
  })
  it('사람이 TD 채널 노드를 지우면 그 잇기는 잇기로 치지 않는다(중계 안 함, 잇기 노드는 남음)', () => {
    const store = createDocumentStore(createSeedProject())
    store.dispatch(tx([{ type: 'link.route.add', args: { route: route() } }]))
    const td = store.getSnapshot().document.composition.edges['r1~in']!.source.nodeId
    expect(store.dispatch(tx([{ type: 'node.remove', args: { nodeId: td } }])).ok).toBe(true)
    expect(linksOf(store.getSnapshot().document).routes).toEqual([])
    expect(store.getSnapshot().document.composition.nodes['r1']?.kind).toBe('mapping')
  })
})
