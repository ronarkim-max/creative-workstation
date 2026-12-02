/**
 * VIEW3D-05(FINAL 3절 '직접 3D 편집 기본기' — 사용자 승인): Blender식 정밀 조작.
 *  ① 숫자 입력: G/R/S 뒤 숫자 → 그 값 그대로(마우스 무시) · Backspace · '-' 부호 · 축 글쇠와 함께 · Enter 확정 · Esc 취소.
 *  ② 눈금 맞춤: Ctrl을 누른 동안 옮기기 1 · 돌리기 5° · 크기 0.1 단위.
 * 확정 = 작품 명령 한 칸(edit + inverse = 지금 값) — 실행 취소 한 칸.
 */
import { act, fireEvent, render } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { EvaluatedMesh } from '../loop/blend-sidecar.ts'
import type { DocumentStore } from '../model/history.ts'
import type { NodeId } from '../model/types.ts'

const sent: { pairs: { edit: { what: string; value: number[] }; inverse: { what: string; value: number[] } }[]; label: string }[] = []
vi.mock('./blend-client.ts', () => ({ dispatchBlendEdits: (_s: unknown, _n: unknown, pairs: never, label: string) => { sent.push({ pairs, label }); return { ok: true } },
  blendSync: { range: () => ({ start: 1, end: 250, fps: 24 }), frame: async () => null,
    invertEach: async (_n: unknown, es: { keys: unknown }[]) => ({ ok: true, inverses: es.map((e) => ({ ...e, keys: null })), errors: es.map(() => null) }) } }))
vi.mock('./blend-gl.ts', () => ({ createRenderer: () => null }))
vi.mock('./blend-gl-remote.ts', () => ({ createRemoteRenderer: () => null }))
vi.mock('./blend-rt-clock.ts', async () => { const { useRef } = await import('react'); return { useRtTimeLayer: (o: { base: unknown }) => useRef({ frame: null, geoFrame: null, meshes: o.base, preview: new Map(), sample: null }) } })
const { BlendViewport3D } = await import('./blend-viewport.tsx')

const I = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]
const tree: EvaluatedMesh = { object: 'Tree', positions: [-0.5, -0.5, 0, 0.5, -0.5, 0, 0, 0.5, 0], indices: [0, 1, 2],
  xform: { location: [1, 2, 3], rotation: [0, 0, 0], scale: [1, 1, 1], mode: 'XYZ', matrix: [1, 0, 0, 1, 0, 1, 0, 2, 0, 0, 1, 3, 0, 0, 0, 1], basis: [1, 0, 0, 0, 1, 0, 0, 0, 1] } } as EvaluatedMesh
void I

function mount() {
  const view = { target: [1, 2, 3] as [number, number, number], dist: 6, yaw: 0.6, pitch: 0.4 }
  const r = render(<BlendViewport3D nodeId={'n' as NodeId} store={{} as DocumentStore} meshes={[tree]} evalSeq={1} fit={{ c: [1, 2, 3], r: 1 }} W={400} H={300} big={false}
    view={view} onView={() => undefined} onLeaveCamera={() => undefined} onCameraKey={() => undefined} chosen="Tree" onPick={() => undefined} onStatus={() => undefined} />)
  const c = r.getByTestId('blend-viewport') as HTMLCanvasElement
  c.getBoundingClientRect = () => ({ left: 0, top: 0, width: 400, height: 300, right: 400, bottom: 300, x: 0, y: 0, toJSON: () => ({}) })
  return { r, c }
}
type Step = ['move', number, number, boolean?] | ['key', string, boolean?] | ['up', string]
function run(steps: Step[]) {
  sent.length = 0
  const { r, c } = mount()
  act(() => { fireEvent.pointerMove(c, { clientX: 200, clientY: 150 }) })
  let typed = ''
  for (const s of steps) act(() => {
    if (s[0] === 'move') fireEvent.pointerMove(c, { clientX: s[1], clientY: s[2], ctrlKey: !!s[3] })
    else if (s[0] === 'key') fireEvent.keyDown(c, { key: s[1], ctrlKey: !!s[2] })
    else fireEvent.keyUp(c, { key: s[1] })
  })
  typed = c.getAttribute('data-blend-typed') ?? ''
  const transform = c.getAttribute('data-blend-transform') ?? ''
  r.unmount()
  return { typed, transform, sent: sent.map((x) => x.pairs.map((p) => ({ what: p.edit.what, value: p.edit.value.map((v) => +v.toFixed(6)), before: p.inverse.value }))) }
}
const keys = (s: string): Step[] => [...s].map((k) => ['key', k])

describe('VIEW3D-05 ① 숫자 입력', () => {
  beforeEach(() => { sent.length = 0 })
  it('G Z 2 Enter = 위치 z +2 그대로(마우스를 움직여도) · 되돌리는 값 = 지금 값', () => {
    const r = run([['key', 'g'], ['key', 'z'], ['move', 260, 40], ...keys('2'), ['move', 300, 20], ['key', 'Enter']])
    expect(r.sent).toEqual([[{ what: 'location', value: [1, 2, 5], before: [1, 2, 3] }]])
  })
  it('축 없이 G 1.5 = X로 1.5(Blender) · Backspace로 고침 · "-"로 부호', () => {
    expect(run([['key', 'g'], ...keys('1.55'), ['key', 'Backspace'], ['key', 'Enter']]).sent).toEqual([[{ what: 'location', value: [2.5, 2, 3], before: [1, 2, 3] }]])
    expect(run([['key', 'g'], ['key', 'y'], ...keys('3'), ['key', '-'], ['key', 'Enter']]).sent).toEqual([[{ what: 'location', value: [1, -1, 3], before: [1, 2, 3] }]])
  })
  it('입력 중 표시 · Backspace로 다 지우면 다시 마우스', () => {
    const mid = run([['key', 'g'], ['key', 'x'], ...keys('4')])
    expect(mid.typed).toBe('4'); expect(mid.transform).toMatch(/^G X · 4\.000, 0\.000, 0\.000/)
    const back = run([['key', 'g'], ['key', 'x'], ...keys('4'), ['key', 'Backspace'], ['move', 200, 150], ['key', 'Enter']])
    expect(back.sent).toEqual([]) // 숫자를 지우면 마우스 값(움직임 없음 = 안 보냄)
  })
  it('R Z 90 = z축 90° · S 2 = 두 배 · S Y 0.5', () => {
    const r = run([['key', 'r'], ['key', 'z'], ...keys('90'), ['key', 'Enter']])
    expect(r.sent[0]![0]!.what).toBe('rotation'); expect(r.sent[0]![0]!.value[2]).toBeCloseTo(Math.PI / 2, 5)
    expect(run([['key', 's'], ...keys('2'), ['key', 'Enter']]).sent[0]).toContainEqual({ what: 'scale', value: [2, 2, 2], before: [1, 1, 1] })
    expect(run([['key', 's'], ['key', 'y'], ...keys('0.5'), ['key', 'Enter']]).sent[0]).toContainEqual({ what: 'scale', value: [1, 0.5, 1], before: [1, 1, 1] })
  })
  it('입력 뒤 Esc = 아무것도 안 보냄 · 숫자 글쇠는 입력 중에만(보기 바꾸기와 안 섞임)', () => {
    expect(run([['key', 'g'], ...keys('3'), ['key', 'Escape']]).sent).toEqual([])
  })
})

describe('VIEW3D-05 ② 눈금 맞춤(Ctrl)', () => {
  it('Ctrl을 누른 채 옮기면 1 단위로 · 놓으면 다시 자유', () => {
    const snapped = run([['key', 'g'], ['key', 'z'], ['key', 'Control', true], ['move', 200, 60, true], ['key', 'Enter']])
    const z = snapped.sent[0]![0]!.value[2]! - 3
    expect(z).not.toBe(0); expect(Math.abs(z - Math.round(z))).toBeLessThan(1e-9)
    const free = run([['key', 'g'], ['key', 'z'], ['move', 200, 60], ['key', 'Enter']])
    const zf = free.sent[0]![0]!.value[2]! - 3
    expect(Math.abs(zf - Math.round(zf))).toBeGreaterThan(1e-3) // 같은 움직임 — 맞추지 않으면 정수가 아님
    const off = run([['key', 'g'], ['key', 'z'], ['key', 'Control', true], ['move', 200, 70, true], ['up', 'Control'], ['move', 200, 60], ['key', 'Enter']])
    expect(off.sent).toEqual(free.sent)
  })
  it('돌리기는 5°, 크기는 0.1 단위', () => {
    const r = run([['key', 'r'], ['key', 'z'], ['move', 260, 210, true], ['key', 'Enter']])
    const deg = r.sent[0]![0]!.value[2]! * 180 / Math.PI
    expect(deg).not.toBe(0); expect(Math.abs(deg / 5 - Math.round(deg / 5))).toBeLessThan(1e-4)
    const s = run([['move', 250, 150], ['key', 's'], ['move', 333, 150, true], ['key', 'Enter']])
    const f = s.sent[0]!.find((e) => e.what === 'scale')!.value[0]!
    expect(Math.abs(f * 10 - Math.round(f * 10))).toBeLessThan(1e-6)
  })
})

describe('VIEW3D-05 ③ 상자 고르기(B → 끌기)', () => {
  // 서 있는 삼각형 둘(정면에서 보임): Tree x −0.5..0.5 · Rock x 2.5..3.5
  const treeV = { ...tree, positions: [-0.5, 0, 0, 0.5, 0, 0, 0, 0, 0.5] } as EvaluatedMesh
  const rock = { ...tree, object: 'Rock', positions: [2.5, 0, 0, 3.5, 0, 0, 3, 0, 0.5] } as EvaluatedMesh
  function box(steps: (c: HTMLElement) => void, chosen: string | null = null, also: string[] = []) {
    const picks: (string | null)[] = [], alsos: string[][] = [], views: unknown[] = []
    const view = { target: [1.5, 0, 0.25] as [number, number, number], dist: 8, yaw: 0, pitch: 0 }
    const r = render(<BlendViewport3D nodeId={'n' as NodeId} store={{} as DocumentStore} meshes={[treeV, rock]} evalSeq={1} fit={{ c: [1.5, 0, 0.25], r: 2 }} W={400} H={300} big={false}
      view={view} onView={(v) => views.push(v)} onLeaveCamera={() => undefined} onCameraKey={() => undefined} chosen={chosen} also={also}
      onPick={(o) => picks.push(o)} onAlso={(a) => alsos.push(a)} onStatus={() => undefined} />)
    const c = r.getByTestId('blend-viewport') as HTMLCanvasElement
    c.getBoundingClientRect = () => ({ left: 0, top: 0, width: 400, height: 300, right: 400, bottom: 300, x: 0, y: 0, toJSON: () => ({}) })
    act(() => steps(c))
    r.unmount()
    return { picks, alsos, views: views.length }
  }
  const drag = (c: HTMLElement, x0: number, y0: number, x1: number, y1: number, shift = false) => {
    fireEvent.pointerDown(c, { clientX: x0, clientY: y0, button: 0, shiftKey: shift, pointerId: 1 })
    fireEvent.pointerMove(c, { clientX: (x0 + x1) / 2, clientY: (y0 + y1) / 2, pointerId: 1 })
    fireEvent.pointerMove(c, { clientX: x1, clientY: y1, pointerId: 1 })
    fireEvent.pointerUp(c, { clientX: x1, clientY: y1, button: 0, pointerId: 1 })
  }
  it('B 뒤 화면 전체를 끌면 둘 다 고름(시점은 그대로)', () => {
    const r = box((c) => { fireEvent.keyDown(c, { key: 'b' }); drag(c, 5, 5, 395, 295) })
    expect(r.picks.at(-1)).toBe('Tree'); expect(r.alsos.at(-1)).toEqual(['Rock']); expect(r.views, '상자 고르기 중에 시점이 돌면 안 됨').toBe(0)
  })
  it('이미 고른 것에 더함 · Shift+끌기 = 빼기 · B 없이 끌기 = 그대로 둘러보기(고르기 안 함)', () => {
    const add = box((c) => { fireEvent.keyDown(c, { key: 'b' }); drag(c, 210, 5, 395, 295) }, 'Tree')
    expect(add.picks).toEqual([]); expect(add.alsos.at(-1)).toEqual(['Rock'])
    const sub = box((c) => { fireEvent.keyDown(c, { key: 'b' }); drag(c, 5, 5, 395, 295, true) }, 'Tree', ['Rock'])
    expect(sub.picks.at(-1)).toBe(null); expect(sub.alsos.at(-1)).toEqual([])
    const orbit = box((c) => drag(c, 5, 5, 395, 295)); expect(orbit.views).toBeGreaterThan(0); expect(orbit.alsos).toEqual([])
  })
  it('B 뒤 Esc = 상자 고르기 취소(다음 끌기는 둘러보기)', () => {
    const r = box((c) => { fireEvent.keyDown(c, { key: 'b' }); fireEvent.keyDown(c, { key: 'Escape' }); drag(c, 5, 5, 395, 295) })
    expect(r.views).toBeGreaterThan(0); expect(r.alsos).toEqual([])
  })
})

describe('VIEW3D-05 ④ I = 키프레임(월드 타임라인 지금 시각)', () => {
  it('고른 물체의 위치·회전·크기 9곡선이 작품 명령 하나 · 되돌리기 = 그 전 곡선(없음)', async () => {
    sent.length = 0
    const { r, c } = mount()
    act(() => { fireEvent.pointerMove(c, { clientX: 200, clientY: 150 }); fireEvent.keyDown(c, { key: 'i' }) })
    await act(async () => { await new Promise((res) => setTimeout(res, 0)) })
    r.unmount()
    expect(sent).toHaveLength(1)
    expect(sent[0]!.label).toContain('프레임 1')
    const pairs = sent[0]!.pairs as unknown as { edit: { op: string; path: string; index: number; keys: number[][] }; inverse: { keys: unknown } }[]
    expect(pairs.map((x) => `${x.edit.path}[${x.edit.index}]=${x.edit.keys[0]![1]}@${x.edit.keys[0]![0]}`)).toEqual(['location[0]=1@1', 'location[1]=2@1', 'location[2]=3@1', 'rotation_euler[0]=0@1', 'rotation_euler[1]=0@1', 'rotation_euler[2]=0@1', 'scale[0]=1@1', 'scale[1]=1@1', 'scale[2]=1@1'])
    expect(pairs.every((x) => x.edit.op === 'fcurve-set' && x.inverse.keys === null)).toBe(true)
  })
})
