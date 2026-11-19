/**
 * CHAIN-01 계산 시험(가짜 장면·가짜 평가 — 진짜 Blender로 잰 것은 docs/working/evidence/CHAIN-20261118/measure.mjs).
 * 확인: 결과 하나에서 경계(르네트↔Blender)를 넘는 고리를 차례대로 짓는가 · 다른 물체·다른 소리로 가는 잇기·잇기 없는 입력·출력에 안 닿는 노드는 사슬에 안 드는가 ·
 * 길이 없는 입력은 추정(그 트랙·스텝까지) · 뮤트 트랙은 스텝 없음·건너뜀 · 꺼 보기로 고리마다 측정(바뀜/변화 없음) · 작품 기록 모양이 model 검사를 통과하는가.
 */
import { describe, expect, it } from 'vitest'
import type { BlendScene, GnGroup, GnRef, Measure } from './blend-sidecar.ts'
import type { BlendLinks } from './blend-link.ts'
import { chainRecord, chainTargets, crossChain, firedStep, inputKey, inputValueAt, measureChain, pathFromInput, type ChainProbe } from './cross-chain.ts'
import { tracesProblem } from '../model/blend.ts'
import type { MusicSection } from '../model/music.ts'
import { MUSIC_PPQ } from '../model/music.ts'

const sock = (name: string, index: number, dir: 'in' | 'out') => ({ name, index, dir, type: 'VALUE', linked: false, editable: false })
const node = (name: string, type: string) => ({ name, type, label: '', location: [0, 0] as [number, number], inputs: [sock('A', 0, 'in'), sock('B', 1, 'in')], outputs: [sock('Value', 0, 'out')] })
const link = (a: string, b: string, sa = 'Value', sb = 'A') => ({ from: { node: a, socket: sa, dir: 'out' as const, index: 0 }, to: { node: b, socket: sb, dir: 'in' as const, index: 0 } })
// Leaf: Grow → Gain → Base → Scale → 출력 · Bias → Base · Ghost → Idle(출력에 안 닿음)
const leaf: GnGroup = {
  name: 'CW_Leaf',
  nodes: [node('Group Input', 'NodeGroupInput'), node('Group Output', 'NodeGroupOutput'), node('Gain', 'ShaderNodeMath'), node('Base', 'ShaderNodeMath'), node('Scale', 'GeometryNodeTransform'), node('Idle', 'ShaderNodeMath')],
  links: [link('Group Input', 'Gain', 'Grow'), link('Gain', 'Base'), link('Group Input', 'Base', 'Bias', 'B'), link('Base', 'Scale', 'Value', 'Scale'), link('Group Input', 'Scale', 'Geometry', 'Geometry'), link('Scale', 'Group Output', 'Geometry', 'Geometry'), link('Group Input', 'Idle', 'Ghost')],
  interface: [{ name: 'Geometry', index: 0, type: 'NodeSocketGeometry', dir: 'in' }, { name: 'Grow', index: 1, type: 'NodeSocketFloat', dir: 'in', value: 0.5 }, { name: 'Bias', index: 2, type: 'NodeSocketFloat', dir: 'in', value: 0.5 },
    { name: 'Ghost', index: 3, type: 'NodeSocketFloat', dir: 'in', value: 0.5 }, { name: 'Geometry', index: 0, type: 'NodeSocketGeometry', dir: 'out' }],
}
const stone: GnGroup = { name: 'CW_Stone', nodes: [node('Group Input', 'NodeGroupInput'), node('Group Output', 'NodeGroupOutput'), node('Raise', 'GeometryNodeTransform')],
  links: [link('Group Input', 'Raise', 'Lift', 'Translation'), link('Raise', 'Group Output', 'Geometry', 'Geometry')], interface: [{ name: 'Lift', index: 1, type: 'NodeSocketFloat', dir: 'in', value: 0 }] }
const scene: BlendScene = { file: { name: 's.blend', sha256: 'a'.repeat(64), blenderVersion: '5.3.0' }, groups: [leaf, stone], missing: [], unsupported: [],
  objects: [{ name: 'Leaf', type: 'MESH', modifiers: [{ name: 'GeometryNodes', type: 'NODES', group: 'CW_Leaf' }], location: [0, 0, 0] }, { name: 'Stone', type: 'MESH', modifiers: [{ name: 'GeometryNodes', type: 'NODES', group: 'CW_Stone' }], location: [4, 0, 0] }] }
const LEAF: GnRef = { object: 'Leaf', modifier: 'GeometryNodes', group: 'CW_Leaf' }, STONE: GnRef = { object: 'Stone', modifier: 'GeometryNodes', group: 'CW_Stone' }
const steps = (on: number[]) => Array.from({ length: 16 }, (_, i) => ({ id: `s${i}`, state: on.includes(i) ? ('on' as const) : ('off' as const) }))
const track = (id: string, on: number[], mute = false) => ({ id, name: id, color: 0, length: 16, div: '1/16', offset: 0, pitch: 36, velocity: 127, gate: 0.5, mode: 'pulse', mute, solo: false, steps: steps(on),
  chain: [{ id: 'm', type: 'fm', bypass: false, params: { index: 2.5, ratio: 1 } }], mix: { gain: 0, pan: 0, send: 0 } })
const music = (mute = false) => ({ v: 1, bpm: 120, seed: 1, bars: 1, tracks: [track('kick', [0, 4, 8, 12], mute), track('hat', [2, 6, 10, 14]), track('bass', [0])] }) as unknown as MusicSection
const links: BlendLinks = {
  inputs: [{ id: 'kick-grow', source: { kind: 'step-envelope', trackId: 'kick' }, ref: LEAF, input: 'Grow', map: { inMin: 0, inMax: 1, outMin: 0.2, outMax: 2 } },
    { id: 'hat-ghost', source: { kind: 'step-envelope', trackId: 'hat' }, ref: LEAF, input: 'Ghost', map: { inMin: 0, inMax: 1, outMin: 0, outMax: 1 } },
    { id: 'hat-lift', source: { kind: 'step-envelope', trackId: 'hat' }, ref: STONE, input: 'Lift', map: { inMin: 0, inMax: 1, outMin: 0, outMax: 1 } }],
  outputs: [{ id: 'leaf-index', measure: 'area', object: 'Leaf', target: { trackId: 'bass', moduleId: 'm', param: 'index' }, map: { inMin: 0, inMax: 200, outMin: 0, outMax: 12 } },
    { id: 'stone-ratio', measure: 'bbox-height', object: 'Stone', target: { trackId: 'bass', moduleId: 'm', param: 'ratio' }, map: { inMin: 0, inMax: 3, outMin: 1, outMax: 4 } }],
}
/** 가짜 평가: Leaf 면적 = 4 × (Grow×2 + Bias)² — 노드를 끄면 첫 입력이 지나감(Blender mute와 같은 뜻) */
function fakeProbe(): ChainProbe & { calls: number } {
  const area = (v: ReadonlyMap<string, number>, off?: string) => {
    const g = off === 'input:Grow' ? 0.5 : v.get(inputKey('Leaf', 'Grow')) ?? 0.5
    const gain = off === 'node:Gain' ? g : g * 2, base = off === 'node:Base' ? gain : gain + 0.5
    return off === 'node:Scale' ? 4 : 4 * base * base
  }
  const reply = (v: ReadonlyMap<string, number>, off?: string) => ({ measures: [{ name: 'area', object: 'Leaf', value: area(v, off) }, { name: 'bbox-height', object: 'Stone', value: 1 + (v.get(inputKey('Stone', 'Lift')) ?? 0) }] as Measure[] })
  const p = { calls: 0, evaluate: async (v: ReadonlyMap<string, number>) => { p.calls++; return reply(v) }, ablate: async (v: ReadonlyMap<string, number>, _r: GnRef, id: string) => { p.calls++; return reply(v, id) },
    restingValue: (o: string, i: string) => (scene.groups.find((g) => g.name === (o === 'Leaf' ? 'CW_Leaf' : 'CW_Stone'))!.interface.find((f) => f.name === i)?.value as number) ?? 0 }
  return p
}

describe('CHAIN-01 경계를 넘는 원인 사슬', () => {
  it('소리 값에서 거꾸로: 소리 ← 잇기(B→르) ← 면적 ← 모디파이어 ← 노드 ← 입력 ← 잇기(르→B) ← 트랙 ← 그 박에 친 칸', () => {
    const c = crossChain({ target: { kind: 'sound', trackId: 'bass', moduleId: 'm', param: 'index' }, music: music(), scene, links, beat: 0 })
    const ids = c.hops.map((h) => h.id)
    expect(ids).toEqual(expect.arrayContaining(['sound:bass.m.index', 'link-out:leaf-index', 'measure:Leaf.area', 'modifier:Leaf.GeometryNodes', 'node:Leaf.GeometryNodes:Gain', 'node:Leaf.GeometryNodes:Base',
      'node:Leaf.GeometryNodes:Scale', 'input:Leaf.GeometryNodes:Grow', 'link-in:kick-grow', 'track:kick', 'step:kick:0']))
    // 다른 소리 값(ratio)·다른 물체(Stone)·잇기 없는 입력(Bias)·출력에 안 닿는 노드(Idle)는 없음
    expect(ids.some((x) => /Stone|stone-ratio|hat-lift|Bias|Idle/.test(x))).toBe(false)
    const toward = Object.fromEntries(c.hops.map((h) => [h.id, h.toward]))
    expect(toward['step:kick:0']).toBe('track:kick'); expect(toward['track:kick']).toBe('link-in:kick-grow'); expect(toward['link-in:kick-grow']).toBe('input:Leaf.GeometryNodes:Grow')
    expect(toward['input:Leaf.GeometryNodes:Grow']).toBe('node:Leaf.GeometryNodes:Gain'); expect(toward['node:Leaf.GeometryNodes:Gain']).toBe('node:Leaf.GeometryNodes:Base')
    expect(toward['node:Leaf.GeometryNodes:Scale']).toBe('modifier:Leaf.GeometryNodes'); expect(toward['modifier:Leaf.GeometryNodes']).toBe('measure:Leaf.area')
    expect(toward['measure:Leaf.area']).toBe('link-out:leaf-index'); expect(toward['link-out:leaf-index']).toBe('sound:bass.m.index'); expect(toward['sound:bass.m.index']).toBeNull()
    expect(c.boundaries).toBe(3) // 잇기 kick-grow · hat-ghost(추정) · leaf-index
    expect(c.hops.find((h) => h.id === 'link-in:kick-grow')!.crosses).toBe('renat→blender')
    expect(c.hops.find((h) => h.id === 'link-out:leaf-index')!.crosses).toBe('blender→renat')
  })
  it('길이 없는 입력(Ghost)은 그 잇기·트랙·칸까지 추정 — 원인이라고 하지 않음', () => {
    const c = crossChain({ target: { kind: 'mesh', object: 'Leaf', measure: 'area' }, music: music(), scene, links, beat: 0 })
    for (const id of ['input:Leaf.GeometryNodes:Ghost', 'link-in:hat-ghost', 'track:hat', 'step:hat:14']) expect(c.hops.find((h) => h.id === id)?.grade).toBe('estimated')
    expect(c.hops.find((h) => h.id === 'input:Leaf.GeometryNodes:Grow')!.grade).toBe('structure')
    expect(c.counts.estimated).toBe(4)
    expect(c.hops.some((h) => h.kind === 'link-out')).toBe(false) // 결과가 메시면 소리 쪽 잇기는 사슬 밖
  })
  it('뮤트 트랙: 친 칸이 없고 트랙 고리는 건너뜀(이미 뮤트)', () => {
    const c = crossChain({ target: { kind: 'mesh', object: 'Leaf', measure: 'area' }, music: music(true), scene, links, beat: 0 })
    expect(c.hops.some((h) => h.id.startsWith('step:kick'))).toBe(false)
    expect(c.hops.find((h) => h.id === 'track:kick')!.skipped).toBe('이미 뮤트')
  })
  it('그 박에 친 칸 · 잇기 값(BlendLink와 같은 계산)', () => {
    const m = music()
    expect(firedStep(m, 'hat', 0)).toBe(14); expect(firedStep(m, 'kick', MUSIC_PPQ)).toBe(4); expect(firedStep(music(true), 'kick', 0)).toBeNull()
    expect(inputValueAt(m, links.inputs[0]!, 0)).toBeCloseTo(2, 6) // 칸 0을 친 순간 봉우리 1 → 0.2 + 1.8
    expect(inputValueAt(m, { id: 'v', source: { kind: 'value', label: 'lfo' }, ref: LEAF, input: 'Grow', map: { inMin: 0, inMax: 1, outMin: 0, outMax: 10 } }, 0, new Map([['lfo', 0.3]]))).toBeCloseTo(3, 9)
    expect(pathFromInput(leaf, 'Grow')).toEqual(['Gain', 'Base', 'Scale']); expect(pathFromInput(leaf, 'Ghost')).toEqual([])
  })
  it('꺼 보기: 고리마다 측정 — 길 있는 고리는 바뀜, Ghost 쪽은 변화 없음, 작품 음악은 그대로', async () => {
    const m = music(), before = JSON.stringify(m)
    const c = crossChain({ target: { kind: 'sound', trackId: 'bass', moduleId: 'm', param: 'index' }, music: m, scene, links, beat: 0 })
    const p = fakeProbe()
    const r = await measureChain(c, { music: m, links, probe: p })
    const eff = Object.fromEntries(c.hops.filter((h) => h.effect).map((h) => [h.id, h.effect!.changed]))
    expect(eff).toEqual({ 'link-out:leaf-index': true, 'node:Leaf.GeometryNodes:Gain': true, 'node:Leaf.GeometryNodes:Base': true, 'node:Leaf.GeometryNodes:Scale': true, 'input:Leaf.GeometryNodes:Grow': true,
      'link-in:kick-grow': true, 'track:kick': true, 'step:kick:0': true, 'input:Leaf.GeometryNodes:Ghost': false, 'link-in:hat-ghost': false, 'track:hat': false, 'step:hat:14': false })
    expect(r).toMatchObject({ ablated: 12, changed: 8, unchanged: 4, skipped: 0 })
    expect(c.hops.filter((h) => h.effect).every((h) => h.grade === 'measured')).toBe(true)
    expect(JSON.stringify(m)).toBe(before)
    // 기준: Grow 2 → (4+0.5)²×4 = 81 → 지수 81/200×12
    expect(r.base.value).toBeCloseTo(81 / 200 * 12, 9)
    // 3D→소리 잇기를 끊으면 작품 값(2.5)
    expect(c.hops.find((h) => h.id === 'link-out:leaf-index')!.effect!.to).toBe(2.5)
  })
  it('소리 그리기는 원래 음악에 잇기 값만 바꿔서 — 꺼 본 칸·트랙이 소리를 직접 바꾸는 길은 세지 않음(첫 측정에서 찾은 잘못)', async () => {
    const m = music(), seen: string[] = []
    const lk: BlendLinks = { inputs: [links.inputs[0]!], outputs: [{ ...links.outputs[0]!, target: { trackId: 'kick', moduleId: 'm', param: 'index' } }] }
    const c = crossChain({ target: { kind: 'sound', trackId: 'kick', moduleId: 'm', param: 'index' }, music: m, scene, links: lk, beat: 0 })
    expect(c.notes.some((n) => n.includes('3D를 거치는 길만'))).toBe(true)
    const p = { ...fakeProbe(), renderSound: (mm: MusicSection) => { seen.push(JSON.stringify(mm.tracks.map((t) => [t.id, t.mute, t.steps.map((s) => s.state).join('')]))); return new Float32Array([mm.tracks[0]!.chain[0]!.params.index as number]) } }
    await measureChain(c, { music: m, links: lk, probe: p })
    const want = JSON.stringify(m.tracks.map((t) => [t.id, t.id !== 'kick', t.steps.map((s) => s.state).join('')]))
    expect(new Set(seen)).toEqual(new Set([want]))
  })
  it('평가 실패는 지어내지 않고 건너뜀으로', async () => {
    const m = music(), c = crossChain({ target: { kind: 'mesh', object: 'Leaf', measure: 'area' }, music: m, scene, links, beat: 0 })
    const p = fakeProbe(); let n = 0
    const r = await measureChain(c, { music: m, links, probe: { ...p, ablate: async () => (++n ? null : null) } })
    expect(r.skipped).toBeGreaterThan(0)
    for (const h of c.hops.filter((x) => x.ablate?.how === 'sidecar')) { expect(h.skipped).toBe('재지 못함'); expect(h.grade).not.toBe('measured') }
  })
  it('고를 수 있는 결과 · 작품 기록 모양이 model 검사를 통과', () => {
    const t = chainTargets(scene, links)
    expect(t).toEqual(expect.arrayContaining([{ kind: 'sound', trackId: 'bass', moduleId: 'm', param: 'index' }, { kind: 'mesh', object: 'Leaf', measure: 'area' }, { kind: 'mesh', object: 'Stone', measure: 'bbox-height' }]))
    const c = crossChain({ target: t[0]!, music: music(), scene, links, beat: 0 })
    const rec = chainRecord('chain-1', c)
    expect(tracesProblem([rec])).toBeNull()
    expect(rec.rows.find((r) => r.id === 'link-in:kick-grow')!.medium).toBe('경계 르→B')
  })
  it('그림 점: 그림(B→르) ← 그 점의 물체 메시 ← … — 다른 물체를 움직이는 잇기는 없음', () => {
    const c = crossChain({ target: { kind: 'pixel', camera: 'Cam', x: 0.8, y: 0.5, object: 'Stone' }, music: music(), scene, links, beat: 0 })
    const ids = c.hops.map((h) => h.id)
    expect(ids).toEqual(['picture:Cam@0.800,0.500', 'mesh:Stone', 'modifier:Stone.GeometryNodes', 'node:Stone.GeometryNodes:Raise', 'input:Stone.GeometryNodes:Lift', 'link-in:hat-lift', 'track:hat', 'step:hat:14'])
    expect(c.boundaries).toBe(2)
  })
})
