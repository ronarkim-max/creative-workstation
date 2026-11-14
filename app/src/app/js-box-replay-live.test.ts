/**
 * JS-BOX-REPLAY-02 (사용자 2026-11-14 12:06: "조각 작업대에서 수정한 JS로 같은 입력과 시간 조건에서 다시 계산해 원래 기록과 비교 · 기존 실행 승인 규칙을 적용").
 * 등급: unit(진짜 QuickJS 상자 · 진짜 JsBoxOffline · 진짜 SimLive·궤적·다시 돌리기 — 스레드만 같은 스레드에서 흉내, 화면은 e2e).
 * 확인하는 뜻:
 *  ① 고치지 않은 결정적 글을 다시 계산하면 첫 바퀴(앞 바퀴 입력이 기록에 없음)만 빼고 기록과 **값 하나하나 같다** — 같은 입력·같은 시간으로 돌았다는 증거.
 *  ② 고친 글은 그 글의 값이 나오고(기록과 다름) 조각의 출력이 달라진다 — 기록 재현(check)과 섞이지 않게 mode는 'drive'.
 *  ③ 승인 규칙 그대로: 읽지 않은 글은 다시 계산해도 0(상자가 막음) · 무엇이 막혔는지 보고됨.
 *  ④ 기록 재현(JS-BOX-REPLAY-01)은 그대로 — 같은 궤적을 기록으로 돌리면 여전히 전 구간 EXACT.
 */
import { beforeAll, describe, expect, it } from 'vitest'
import { newQuickJSWASMModuleFromVariant, type QuickJSWASMModule } from 'quickjs-emscripten-core'
import variant from '@jitl/quickjs-singlefile-browser-release-sync'
import { createBox, handleBoxMessage } from './js-box-core.ts'
import { JsBoxOffline } from './js-box-client.ts'
import type { Project } from '../model/types.ts'
import { executeTransaction, type Op } from '../model/commands.ts'
import { firstArtworkProject } from '../loop/artwork.ts'
import { FORM_NODE_TEMPLATE_ID as FORM } from '../loop/form3d.ts'
import { SimLive } from '../loop/sim-live.ts'
import { rulesFor } from '../loop/object.ts'
import { cutFragment } from '../loop/cut.ts'
import { jsBoxNode } from '../loop/js-box.ts'
import { TrajectoryRecorder, replayTrajectory, replayTrajectoryLive, tearTrajectory } from '../loop/trajectory.ts'

let Q: QuickJSWASMModule
beforeAll(async () => { Q = await newQuickJSWASMModuleFromVariant(variant) })
function fakeWorker() {
  const box = createBox(Q)
  const w = { onmessage: null as ((e: { data: unknown }) => void) | null, onerror: null as ((e: unknown) => void) | null, terminated: false,
    postMessage(m: unknown) { if (w.terminated) return; queueMicrotask(() => handleBoxMessage(box, structuredClone(m), (o) => { if (!w.terminated) w.onmessage?.({ data: structuredClone(o) }) })) },
    terminate() { w.terminated = true; box.dispose() } }
  return w
}
const JS = 'node-js-live'
const SRC = 'function step(x, t, dt) { return 0.2 + x * 0.5 + 0.1 * Math.sin(t * 3) }' // 속 상태·난수 없음(결정적)
const SRC2 = 'function step(x, t, dt) { return 0.9 - x * 0.5 }' // 사람이 고친 글
const apply = (p: Project, ops: Op[]) => { const r = executeTransaction({ document: p, revision: 0 }, { id: 'x', label: 'x', origin: 'user', ops }); if (!r.ok) throw new Error(r.error.message); return r.state.document }
const project = () => apply(firstArtworkProject(), [
  { type: 'node.add', args: { node: jsBoxNode(JS, SRC), position: { x: 0, y: 700 } } },
  { type: 'edge.connect', args: { edge: { id: 'e-m-js', source: { nodeId: 'node-mapper', portId: 'out' }, target: { nodeId: JS, portId: 'in' } } } },
  { type: 'edge.connect', args: { edge: { id: 'e-js-push', source: { nodeId: JS, portId: 'out' }, target: { nodeId: FORM, portId: 'push' } }, replace: true } },
])
const jitter = (k: number) => 1 / 60 + (((k * 7919) % 13) - 6) * 0.0007
/** 작품을 실제 상자로 4초 돌리고(승인된 글) 형태의 원인 전부를 뜯는다 */
async function runAndTear() {
  const p = project(), book = new SimLive(), rec = new TrajectoryRecorder(); book.recorder = rec
  const off = new JsBoxOffline(() => fakeWorker(), () => true, 2000); book.jsBox = off
  let t = 0
  for (let k = 0; k < 240; k++) { const dt = jitter(k); t += dt; book.step(p, t, dt); book.lastT = t; await off.settle() }
  off.dispose()
  const r = rulesFor(p, { particles: [], shapes: [], form: [{ nodeId: FORM, key: '4|5', vertex: 0 }] }), frag = cutFragment(p, r.producers, r.ruleNodes, [], { cutOut: [], carry: [] }, 0)
  const got = tearTrajectory(book, p, frag, { seconds: 3 }); if (!got) throw new Error('궤적 없음')
  return { frag, ...got }
}
const maxDiff = (o: { segments: { maxAbs: number | null }[] }) => o.segments.reduce((m, s) => Math.max(m, s.maxAbs ?? 0), 0)

describe('JS-BOX-REPLAY-02 고친 자유 코드로 다시 계산', () => {
  it('고치지 않은 결정적 글: 다시 계산한 값이 첫 바퀴만 빼고 기록과 값 하나하나 같다 · 기록 재현은 그대로 EXACT', async () => {
    const a = await runAndTear(), track = a.trajectory.externals.find((e) => e.nodeId === JS)!
    expect(track.values.filter((v) => v !== 0).length).toBeGreaterThan(150)
    const check = replayTrajectory(a.trajectory, a.frag.ruleJson, a.closure)
    expect(check.mode).toBe('check'); for (const o of check.outputs) expect(o.worst, o.key).toBe('EXACT')
    expect(check.js![0]).toMatchObject({ nodeId: JS, recomputed: false }); expect(check.js![0]!.used).toEqual(track.values.map((v) => v ?? 0)) // 기록 재현은 기록 값을 그대로 씀
    const off = new JsBoxOffline(() => fakeWorker(), () => true, 2000)
    const live = await replayTrajectoryLive(a.trajectory, a.frag.ruleJson, a.closure, { jsLive: off }, () => off.settle())
    expect(off.report()).toMatchObject({ used: [JS], blocked: [], failed: [] }); off.dispose()
    expect(live.mode).toBe('drive') // 다시 계산은 재현 검사가 아님
    const js = live.js![0]!
    expect(js.recomputed).toBe(true); expect(js.used).toHaveLength(track.values.length)
    expect(js.used[0]).toBe(0) // 첫 바퀴: 앞 바퀴의 입력이 기록에 없음
    for (let k = 1; k < js.used.length; k++) expect(js.used[k], `바퀴 ${k}`).toBe(track.values[k])
    expect(live.warnings.some((w) => w.includes('격리 상자에서 다시 계산함'))).toBe(true)
  })
  it('고친 글: 그 글의 값이 나오고 조각의 출력이 원래와 달라진다(고쳐서 생긴 차이)', async () => {
    const a = await runAndTear(), track = a.trajectory.externals.find((e) => e.nodeId === JS)!
    const off = new JsBoxOffline(() => fakeWorker(), (s) => s === SRC2, 2000)
    const live = await replayTrajectoryLive(a.trajectory, a.frag.ruleJson, a.closure, { edits: { js: { [JS]: SRC2 } }, jsLive: off }, () => off.settle())
    expect(off.report().used).toEqual([JS]); off.dispose()
    const js = live.js![0]!
    expect(js.used.slice(1).every((v) => v > 0.35 && v <= 0.9)).toBe(true) // 0.9 − x·0.5 (x는 0..1)
    expect(js.used.slice(1).some((v, i) => v !== track.values[i + 1])).toBe(true)
    expect(live.outputs.some((o) => maxDiff(o) > 1e-6), '고친 글이 출력에 닿아야 함').toBe(true)
    // 같은 고친 글로 한 번 더 → 같은 값(같은 입력·같은 시간 조건)
    const off2 = new JsBoxOffline(() => fakeWorker(), (s) => s === SRC2, 2000)
    const again = await replayTrajectoryLive(a.trajectory, a.frag.ruleJson, a.closure, { edits: { js: { [JS]: SRC2 } }, jsLive: off2 }, () => off2.settle()); off2.dispose()
    expect(again.js![0]!.used).toEqual(js.used); expect(again.series).toEqual(live.series)
  })
  it('승인 규칙 그대로: 읽지 않은 고친 글은 다시 계산해도 0이고 막혔다고 보고된다 · 기록 재현 길은 jsLive를 받지 않는다', async () => {
    const a = await runAndTear()
    const off = new JsBoxOffline(() => fakeWorker(), (s) => s === SRC /* 옛 글만 읽음 */, 2000)
    const live = await replayTrajectoryLive(a.trajectory, a.frag.ruleJson, a.closure, { edits: { js: { [JS]: SRC2 } }, jsLive: off }, () => off.settle())
    expect(off.report()).toMatchObject({ used: [], blocked: [JS] }); off.dispose()
    expect(live.js![0]!.used.every((v) => v === 0)).toBe(true)
    expect(() => replayTrajectory(a.trajectory, a.frag.ruleJson, a.closure, { jsLive: off })).toThrow(/replayTrajectoryLive/)
  })
})
