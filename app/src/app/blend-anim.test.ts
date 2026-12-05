// TIDE-ANIM-01 애니메이션 렌더 캐시·시간 맞춤 규칙 + 작업(가짜 사이드카 손잡이 — 진짜 Blender 렌더는 e2e/tide-anim-real.spec.ts · integrations/tests/test_blender_anim_frames.py)
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { Project } from '../model/types.ts'
import { blendSceneNode } from '../model/blend.ts'

const calls: { kind: string; frame?: number; out?: string; values?: Record<string, number> }[] = []
const state = { busy: false, failAt: -1, onRender: null as null | ((f: number) => void) }
vi.mock('./blend-client.ts', () => ({
  blendSync: {
    busy: () => state.busy,
    render: async (_n: string, _w: number, _h: number, o: { frame: number; out: string }) => {
      calls.push({ kind: 'render', frame: o.frame, out: o.out }); state.onRender?.(o.frame)
      return o.frame === state.failAt ? null : { url: `data:image/png;base64,F${o.frame}`, ms: 5, engine: 'CYCLES', view: 'Cam', width: 32, height: 18, gpu: null, fallback: null }
    },
    driveEval: async (_p: Project, _n: string, v: Map<string, number>) => { calls.push({ kind: 'drive', values: Object.fromEntries(v) }); return { measures: [], meshes: [], ms: 1 } },
    release: () => { calls.push({ kind: 'release' }) },
  },
}))
vi.mock('./blend-bridge.ts', () => ({ blendBridge: () => ({ blendRenderImage: async (n: string) => `data:reloaded:${n}` }) }))
const { animKey, blendAnim, defaultSpan, frameAt, frameName, frameOrder, laneValues, nearestFrame } = await import('./blend-anim.ts')

const asset = { copy: 'abc.blend', source: { name: 'tw.blend', sha256: 'abc' }, blenderVersion: '5.3.0' }
function project(): Project {
  const n = blendSceneNode('scene1', asset as never, [{ ref: { object: 'Crystal', modifier: 'GeometryNodes', group: 'TW' }, iface: [{ name: 'Growth', dir: 'in', type: 'FLOAT', value: 0.6, min: 0, max: 1 } as never] }], ['Crystal'])
  return { schemaVersion: 1, id: 'p', name: 'p', composition: { nodes: { scene1: n }, nodeOrder: ['scene1'], edges: [] }, timeline: { tempo: [{ atBeat: 0, bpm: 60 }], beatsPerBar: 4, loop: null } } as unknown as Project
}
const S = { engine: 'CYCLES' as const, samples: 2, width: 32, height: 18, start: 1, end: 9, step: 1 }
const R = { start: 1, end: 9, fps: 24 }

describe('TIDE-ANIM-01 규칙', () => {
  it('차례: 거친 것부터 — 첫 장들이 구간 전체에 퍼지고, 끝나면 모든 프레임이 꼭 한 번', () => {
    const o = frameOrder(1, 200)
    expect(o.slice(0, 4)).toEqual([1, 65, 129, 193])
    expect(o.length).toBe(200); expect(new Set(o).size).toBe(200); expect([...o].sort((a, b) => a - b)).toEqual(Array.from({ length: 200 }, (_, i) => i + 1))
    expect(frameOrder(10, 20, 5)).toEqual([10, 20, 15])
  })
  it('시간 ↔ 프레임: 사이드카 frame과 같은 반올림 · 가장 가까운 그린 프레임(아래 먼저 · 없으면 위)', () => {
    expect(frameAt(0, R)).toBe(1); expect(frameAt(1, R)).toBe(25); expect(frameAt(0.02, R)).toBe(1); expect(frameAt(0.03, R)).toBe(2)
    expect(nearestFrame([], 5)).toBeNull()
    expect(nearestFrame([1, 65, 129], 100)).toBe(65); expect(nearestFrame([1, 65, 129], 129)).toBe(129); expect(nearestFrame([10, 20], 3)).toBe(10); expect(nearestFrame([10, 20], 999)).toBe(20)
  })
  it('기본 구간: 반복 구간이 있으면 그 프레임만 · 없으면 장면 범위', () => {
    const tempo = [{ atBeat: 0, bpm: 60 }], b2s = (_t: unknown, b: number) => b // 60 BPM = 박 = 초
    expect(defaultSpan({ start: 1, end: 5120, fps: 24 }, null, tempo, b2s)).toEqual({ start: 1, end: 5120 })
    expect(defaultSpan({ start: 1, end: 5120, fps: 24 }, { startBeat: 2, lengthBeats: 1 }, tempo, b2s)).toEqual({ start: 49, end: 72 })
  })
  it('열쇠: 편집·노출 값·이 장면 레인·설정이 바뀌면 다른 열쇠(= 캐시 무효) · 같은 것은 같은 열쇠', () => {
    const p = project(), k = animKey(p, 'scene1', S)!
    expect(k).toMatch(/^[0-9a-f]{16}$/); expect(animKey(project(), 'scene1', S)).toBe(k)
    const edited = project(); (edited.composition.nodes.scene1 as { blend: { edits: unknown[] } }).blend.edits.push({ id: 'e1', edit: { op: 'set-node-input' } })
    const base = project(); base.composition.nodes.scene1!.params[0]!.base = 0.7
    const lane = project(); (lane.timeline as { lanes?: unknown[] }).lanes = [{ id: 'l1', node: 'scene1', param: 'gn:Crystal:Growth', min: 0, max: 1, points: [{ beat: 0, value: 0, curve: 'linear' }, { beat: 1, value: 1, curve: 'linear' }] }]
    const other = project(); (other.timeline as { lanes?: unknown[] }).lanes = [{ id: 'l2', node: 'pd:x', param: 'cw_growth', min: 0, max: 1, points: [{ beat: 0, value: 0, curve: 'linear' }] }]
    for (const k2 of [animKey(edited, 'scene1', S), animKey(base, 'scene1', S), animKey(lane, 'scene1', S), animKey(p, 'scene1', { ...S, samples: 3 }), animKey(p, 'scene1', { ...S, end: 10 })]) expect(k2).not.toBe(k)
    expect(animKey(other, 'scene1', S)).toBe(k) // 다른 노드를 겨눈 레인은 이 장면 그림과 무관
    expect(animKey(p, 'nope', S)).toBeNull()
  })
  it('레인 값: 그 프레임 시각의 박으로(60 BPM · 24 fps → 프레임 13 = 0.5초 = 0.5박)', () => {
    const v = laneValues([{ id: 'l', node: 'scene1', param: 'g', min: 0, max: 2, points: [{ beat: 0, value: 0, curve: 'linear' }, { beat: 1, value: 1, curve: 'linear' }] }], 13, R, [{ atBeat: 0, bpm: 60 }])
    expect(v.get('g')).toBeCloseTo(1, 5)
  })
})

describe('TIDE-ANIM-01 작업', () => {
  beforeEach(() => { calls.length = 0; state.busy = false; state.failAt = -1; state.onRender = null; blendAnim.caches.clear(); blendAnim.job = null })
  it('모든 프레임을 거친 차례로 진짜 렌더 요청(그 프레임 · 관리 폴더 이름) · 끝나면 다시 눌러도 다시 안 그림', async () => {
    let p = project()
    await blendAnim.start('scene1', () => p, S, R)
    const k = animKey(p, 'scene1', S)!, c = blendAnim.cache(k)!
    expect(calls.map((x) => x.frame)).toEqual(frameOrder(1, 9))
    expect(calls[0]!.out).toBe(frameName(k, c.run, 1)); expect(c.sorted).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9])
    expect(blendAnim.job).toMatchObject({ state: 'done', done: 9, total: 9 })
    expect(await blendAnim.urls.get(c.frames.get(5)!)).toBe('data:image/png;base64,F5')
    calls.length = 0; await blendAnim.start('scene1', () => p, S, R); expect(calls).toEqual([])
    p = project(); p.composition.nodes.scene1!.params[0]!.base = 0.1 // 편집 → 새 열쇠 → 그 캐시는 비어 있음
    expect(blendAnim.cache(animKey(p, 'scene1', S))).toBeNull()
  })
  it('그리는 도중 장면이 바뀌면 그 장은 버리고 멈춤(다른 상태의 그림을 섞지 않음) · 바쁜 동안은 기다림 · 멈추기 뒤 남은 것부터', async () => {
    let p = project(); const k = animKey(p, 'scene1', S)!
    state.onRender = (f) => { if (f === 9) { p = project(); p.composition.nodes.scene1!.params[0]!.base = 0.2 } }
    await blendAnim.start('scene1', () => p, S, R)
    const c = blendAnim.cache(k)!
    expect(c.frames.has(9)).toBe(false); expect([...c.frames.keys()]).toEqual([1]) // 차례 1, 9, 5, … → 9를 그리는 사이 바뀜 → 1만 남음
    expect(blendAnim.job!.state).toBe('stopped')
    // 되돌린 작품(같은 열쇠) — 남은 것부터 · 바쁜 동안은 안 그림
    p = project(); state.onRender = null; state.busy = true; calls.length = 0
    const run = blendAnim.start('scene1', () => p, S, R)
    await new Promise((r) => setTimeout(r, 400)); expect(calls).toEqual([]); expect(blendAnim.job!.state).toBe('waiting')
    state.busy = false; await run
    expect(calls.map((x) => x.frame)).not.toContain(1); expect(blendAnim.cache(k)!.frames.size).toBe(9)
  })
  it('이 장면을 겨눈 월드 레인은 프레임마다 그 값으로 평가한 뒤 그리고, 끝나면 떼어 냄', async () => {
    const p = project(); (p.timeline as { lanes?: unknown[] }).lanes = [{ id: 'l1', node: 'scene1', param: 'gn:Crystal:Growth', min: 0, max: 1, points: [{ beat: 0, value: 0, curve: 'linear' }, { beat: 1, value: 1, curve: 'linear' }] }]
    await blendAnim.start('scene1', () => p, { ...S, end: 25, step: 24 }, { start: 1, end: 25, fps: 24 })
    expect(calls.map((x) => x.kind)).toEqual(['drive', 'render', 'drive', 'render', 'release'])
    expect(calls[0]!.values!['gn:Crystal:Growth']).toBeCloseTo(0, 5); expect(calls[2]!.values!['gn:Crystal:Growth']).toBeCloseTo(1, 5)
  })
  it('못 그리면 지어내지 않고 멈춤(오류 글)', async () => {
    const p = project(); state.failAt = 9
    await blendAnim.start('scene1', () => p, S, R)
    expect(blendAnim.job).toMatchObject({ state: 'error' }); expect(blendAnim.job!.why).toContain('프레임 9')
    expect(blendAnim.cache(animKey(p, 'scene1', S))!.frames.has(9)).toBe(false)
  })
})
