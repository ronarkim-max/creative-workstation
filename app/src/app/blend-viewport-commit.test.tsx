/**
 * GIZMO-COMMIT-01(사용자 2026-11-26 "코드로"): 3D G/R/S 확정(Enter)은 **마지막 이동 입력값**으로 — 마지막으로 **그려진** 상태가 아님.
 * 바쁜 화면 흉내: 마우스 이동과 글쇠를 한 act 안에서 보냄(그 사이 React가 다시 그리지 못함) = 화면 줄이 밀려 이동을 아직 안 그린 채 Enter가 옴.
 * 같은 입력을 하나씩(그릴 틈을 주며) 보낸 값과 같아야 한다 · 보낸 값(edit)과 되돌리는 값(inverse = 실행 취소 한 칸)이 확정 값·지금 값과 같아야 한다.
 */
import { act, fireEvent, render } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { EvaluatedMesh } from '../loop/blend-sidecar.ts'
import type { DocumentStore } from '../model/history.ts'
import type { NodeId } from '../model/types.ts'

const sent: { pairs: { edit: { what: string; value: number[] }; inverse: { what: string; value: number[] } }[]; label: string }[] = []
vi.mock('./blend-client.ts', () => ({ dispatchBlendEdits: (_s: unknown, _n: unknown, pairs: never, label: string) => { sent.push({ pairs, label }); return { ok: true } } }))
vi.mock('./blend-gl.ts', () => ({ createRenderer: () => null }))
vi.mock('./blend-gl-remote.ts', () => ({ createRemoteRenderer: () => null }))
// 월드 시간 층은 이 시험과 무관(작품 상태를 읽음) — 고정 층으로
vi.mock('./blend-rt-clock.ts', async () => { const { useRef } = await import('react'); return { useRtTimeLayer: (o: { base: unknown }) => useRef({ frame: null, geoFrame: null, meshes: o.base, preview: new Map(), sample: null }) } })
const { BlendViewport3D } = await import('./blend-viewport.tsx')

const I = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]
const tree: EvaluatedMesh = { object: 'Tree', positions: [-0.5, -0.5, 0, 0.5, -0.5, 0, 0, 0.5, 0], indices: [0, 1, 2],
  xform: { location: [0, 0, 0], rotation: [0, 0, 0], scale: [1, 1, 1], mode: 'XYZ', matrix: I, basis: I } } as EvaluatedMesh

function mount() {
  const view = { target: [0, 0, 0] as [number, number, number], dist: 6, yaw: 0.6, pitch: 0.4 }
  const r = render(<BlendViewport3D nodeId={'n' as NodeId} store={{} as DocumentStore} meshes={[tree]} evalSeq={1} fit={{ c: [0, 0, 0], r: 1 }} W={400} H={300} big={false}
    view={view} onView={() => undefined} onLeaveCamera={() => undefined} onCameraKey={() => undefined} chosen="Tree" onPick={() => undefined} onStatus={() => undefined} />)
  const c = r.getByTestId('blend-viewport') as HTMLCanvasElement
  c.getBoundingClientRect = () => ({ left: 0, top: 0, width: 400, height: 300, right: 400, bottom: 300, x: 0, y: 0, toJSON: () => ({}) })
  return { r, c }
}
const mv = (c: HTMLElement, x: number, y: number) => fireEvent.pointerMove(c, { clientX: x, clientY: y })
const kd = (c: HTMLElement, key: string) => fireEvent.keyDown(c, { key })
type Step = ['move', number, number] | ['key', string]
/** 하나씩(그릴 틈을 줌) — 사람이 천천히 할 때 = 바른 값 */
function slow(c: HTMLElement, steps: Step[]) { for (const s of steps) act(() => { if (s[0] === 'move') mv(c, s[1], s[2]); else kd(c, s[1]) }) }
/** 한 act 안에서 모두(그릴 틈 없음) — 화면 줄이 바쁠 때 */
function busy(c: HTMLElement, steps: Step[]) { act(() => { for (const s of steps) { if (s[0] === 'move') mv(c, s[1], s[2]); else kd(c, s[1]) } }) }
function run(how: typeof slow, steps: Step[]) {
  sent.length = 0
  const { r, c } = mount()
  act(() => { mv(c, 200, 150) }) // 시작 자리(마우스가 올라와 있음)
  how(c, steps)
  r.unmount()
  return sent.map((x) => ({ label: x.label, edit: x.pairs.map((p) => ({ what: p.edit.what, value: p.edit.value.map((v) => +v.toFixed(6)) })), inverse: x.pairs.map((p) => ({ what: p.inverse.what, value: p.inverse.value })) }))
}

describe('GIZMO-COMMIT-01 바쁠 때 움직이고 바로 Enter = 마지막 이동 입력값으로 확정', () => {
  beforeEach(() => { sent.length = 0 })
  const cases: [string, Step[]][] = [
    ['G Z → 위로 → Enter', [['key', 'g'], ['key', 'z'], ['move', 205, 120], ['move', 210, 60], ['key', 'Enter']]],
    ['R Z → 아래로 → Enter', [['key', 'r'], ['key', 'z'], ['move', 230, 180], ['move', 260, 230], ['key', 'Enter']]],
    ['S → 바깥으로 → Enter', [['move', 250, 150], ['key', 's'], ['move', 260, 150], ['move', 330, 150], ['key', 'Enter']]],
    // 글쇠가 섞임: G 뒤 이동 → X축 → 더 이동 → R로 바꿈 → Y축 → 이동 → Enter
    ['G·X → R·Y 섞어 바꾸며 이동 → Enter', [['key', 'g'], ['move', 240, 150], ['key', 'x'], ['move', 280, 140], ['key', 'r'], ['key', 'y'], ['move', 300, 90], ['key', 'Enter']]],
    // (S는 중심에서 떨어진 자리에서 시작 — 중심 거리 비로 크기)
    // 같은 축을 두 번 누르면 묶기 풂(토글) — 그 사이 이동
    ['S Z → Z(풂) → 이동 → Enter', [['move', 250, 150], ['key', 's'], ['key', 'z'], ['move', 250, 170], ['key', 'z'], ['move', 320, 200], ['key', 'Enter']]],
  ]
  for (const [name, steps] of cases) it(name, () => {
    const want = run(slow, steps)
    expect(want, '천천히 하면 한 번 확정').toHaveLength(1)
    expect(want[0]!.edit.some((e) => e.value.some((v) => Math.abs(v - (e.what === 'scale' ? 1 : 0)) > 1e-3)), '확정 값이 처음과 다름').toBe(true)
    const got = run(busy, steps)
    expect(got, '바쁠 때도 마지막 이동 입력값으로 — 천천히 한 것과 같은 확정').toEqual(want)
    // 실행 취소 한 칸(inverse) = 확정 전 지금 값 · 보낸 값 = 확정 값
    const before = { location: [0, 0, 0], rotation: [0, 0, 0], scale: [1, 1, 1] } as Record<string, number[]>
    expect(got[0]!.inverse).toEqual(got[0]!.edit.map((e) => ({ what: e.what, value: before[e.what] })))
  })
  it('바쁠 때 G 바로 뒤 Enter(이동 없음) = 아무것도 안 보냄 · Esc = 취소(안 보냄)', () => {
    expect(run(busy, [['key', 'g'], ['key', 'Enter']])).toEqual([])
    expect(run(busy, [['key', 'g'], ['move', 260, 100], ['key', 'Escape']])).toEqual([])
  })
})
