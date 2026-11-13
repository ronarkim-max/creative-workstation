/**
 * JS-BOX-REPLAY-01 (사용자 2026-11-13 17:39: "자유 JS를 '다시 돌려 견주기'에도 반영 · 승인 여부를 지키고, 같은 입력과 시간 조건에서 비교 결과를 재현할 수 있는지 확인").
 * 등급: unit(계산 — 진짜 SimLive·궤적 기록·다시 돌리기. 상자 자체는 app/js-box.test, 화면은 e2e).
 * 방식: 자유 코드를 다시 실행하지 않는다 — 그 바퀴에 **실제로 나간 값**(안 본 글이면 0)을 기록해 두고, 다시 돌릴 때 그 값을 같은 바퀴에 넣는다(바깥 입력과 같은 방식).
 * 그래서 Date·Math.random을 쓰는 글이어도 같은 기록이면 같은 결과가 나오고, 안 본 글의 값은 다시 돌릴 때도 새어 나오지 않는다.
 */
import { describe, expect, it } from 'vitest'
import type { Project } from '../model/types.ts'
import { executeTransaction, type Op } from '../model/commands.ts'
import { firstArtworkProject } from './artwork.ts'
import { FORM_NODE_TEMPLATE_ID as FORM } from './form3d.ts'
import { SimLive } from './sim-live.ts'
import { rulesFor } from './object.ts'
import { cutFragment } from './cut.ts'
import { jsBoxNode } from './js-box.ts'
import { TrajectoryRecorder, parseTrajectory, replayTrajectory, serializeTrajectory, tearTrajectory } from './trajectory.ts'

const JS = 'node-js-r', SRC = 'let n = 0\nfunction step(x, t, dt) { n++; return x * 2 + Math.random() }' // 난수를 쓰는 글(다시 실행하면 값이 달라질 글)
const apply = (p: Project, ops: Op[]) => { const r = executeTransaction({ document: p, revision: 0 }, { id: 'x', label: 'x', origin: 'user', ops }); if (!r.ok) throw new Error(r.error.message); return r.state.document }
// 바람 → Mapper → [자유 코드] → 3D 형태의 push (원래 Mapper → push 연결을 바꿔 끼움)
const project = () => apply(firstArtworkProject(), [
  { type: 'node.add', args: { node: jsBoxNode(JS, SRC), position: { x: 0, y: 700 } } },
  { type: 'edge.connect', args: { edge: { id: 'e-m-js', source: { nodeId: 'node-mapper', portId: 'out' }, target: { nodeId: JS, portId: 'in' } } } },
  { type: 'edge.connect', args: { edge: { id: 'e-js-push', source: { nodeId: JS, portId: 'out' }, target: { nodeId: FORM, portId: 'push' } }, replace: true } },
])
const jitter = (k: number) => 1 / 60 + (((k * 7919) % 13) - 6) * 0.0007
/** 상자가 준 값(시험용 · 결정적): 처음 1초쯤(60바퀴)은 "안 본 글"이라 0, 그 뒤로는 움직이는 값 */
const boxValue = (k: number, scale = 1) => (k < 60 ? 0 : scale * (0.3 + 0.25 * Math.sin(k * 0.13)))
function runLive(seconds: number, value: (k: number) => number) {
  const p = project(), book = new SimLive(), rec = new TrajectoryRecorder(); book.recorder = rec
  let t = 0, k = 0; const sent: number[] = []
  book.jsBox = { read: () => value(k), send: (_id, _s, x) => { sent.push(x) } }
  for (k = 0; k < Math.round(seconds * 60); k++) { const dt = jitter(k); t += dt; book.step(p, t, dt); book.lastT = t }
  const r = rulesFor(p, { particles: [], shapes: [], form: [{ nodeId: FORM, key: '4|5', vertex: 0 }] }), frag = cutFragment(p, r.producers, r.ruleNodes, [], { cutOut: [], carry: [] }, 0)
  const got = tearTrajectory(book, p, frag, { seconds: 3 }); if (!got) throw new Error('궤적 없음')
  return { p, frag, sent, ...got }
}

describe('자유 코드가 든 조각을 다시 돌려 견주기(JS-BOX-REPLAY-01)', () => {
  const a = runLive(4, (k) => boxValue(k))
  const track = a.trajectory.externals.find((e) => e.nodeId === JS)!
  it('뜯을 때 자유 코드가 그 바퀴마다 실제로 낸 값이 기록된다(글의 지문과 함께) — 안 본 동안은 0, 그 뒤는 그 값 그대로', () => {
    expect(a.frag.ruleJson).toContain(JS) // 자유 코드는 형태의 원인(조각 안)
    expect(track.js).toBeTruthy(); expect(track.values.length).toBe(a.trajectory.ticks.t.length)
    const k0 = Math.round(4 * 60) - track.values.length // 궤적의 첫 바퀴가 실행의 몇 번째 바퀴인가
    expect(track.values.map((v, i) => [v, boxValue(k0 + i)]).every(([v, w]) => v === w)).toBe(true)
    expect(track.values.filter((v) => v === 0).length).toBeGreaterThan(5); expect(track.values.filter((v) => v !== 0).length).toBeGreaterThan(100)
  })
  it('같은 조각 · 같은 입력 · 같은 바퀴 시각으로 다시 돌리면 원래 출력과 전 구간 EXACT — 코드를 다시 실행하지 않으므로 난수를 쓰는 글이어도', () => {
    const r = replayTrajectory(a.trajectory, a.frag.ruleJson, a.closure)
    expect(r.mode).toBe('check'); expect(r.outputs.length).toBeGreaterThanOrEqual(3)
    for (const o of r.outputs) expect(o.segments.map((s) => s.grade), o.key).toEqual(['EXACT'])
    expect(r.warnings.some((w) => w.includes('자유 코드는 다시 실행하지 않고'))).toBe(true) // 어떻게 돌렸는지 말함
  })
  it('기록의 모습도 말한다: 값이 있으면 0이 아닌 바퀴 수 · 안 본 글이라 모두 0이면 그렇다고(재현됐다 = 값이 있었다로 읽히지 않게)', () => {
    const r = replayTrajectory(a.trajectory, a.frag.ruleJson, a.closure), line = r.warnings.find((w) => w.includes('자유 코드는 다시 실행하지 않고'))!
    const nonzero = track.values.filter((v) => v !== 0).length
    expect(line).toContain(`기록 ${track.values.length}바퀴 중 0이 아닌 값 ${nonzero}개`); expect(line).not.toContain('안 본 글이라 모두 0')
    const z = runLive(4, () => 0), zr = replayTrajectory(z.trajectory, z.frag.ruleJson, z.closure), zl = zr.warnings.find((w) => w.includes('자유 코드는 다시 실행하지 않고'))!
    expect(zl).toContain('0이 아닌 값 0개'); expect(zl).toContain('안 본 글이라 모두 0')
    for (const o of zr.outputs) expect(o.segments.map((s) => s.grade), o.key).toEqual(['EXACT']) // 0을 기록했고 0으로 돌려 같음
  })
  it('재현: 두 번 다시 돌려도, 파일로 저장했다 읽어 다시 돌려도 값 하나하나 같다', () => {
    const r1 = replayTrajectory(a.trajectory, a.frag.ruleJson, a.closure), r2 = replayTrajectory(a.trajectory, a.frag.ruleJson, a.closure)
    expect(r2.series).toEqual(r1.series); expect(r2.t).toEqual(r1.t)
    const back = parseTrajectory(serializeTrajectory(a.trajectory)); if (!back.ok) throw new Error('궤적을 못 읽음')
    expect(back.trajectory.externals.find((e) => e.nodeId === JS)!.js).toBe(track.js)
    expect(replayTrajectory(back.trajectory, a.frag.ruleJson, a.closure).series).toEqual(r1.series)
  })
  it('자유 코드의 값이 실제로 결과를 바꾼다(견줄 것이 있음): 값이 달랐던 실행의 궤적은 다시 돌린 결과도 다르다 · 기록을 0으로 지우면 원래와 달라짐', () => {
    const b = runLive(4, (k) => boxValue(k, 3))
    const ra = replayTrajectory(a.trajectory, a.frag.ruleJson, a.closure), rb = replayTrajectory(b.trajectory, b.frag.ruleJson, b.closure)
    const energy = (r: typeof ra) => r.series.find((s) => s.key.startsWith(FORM))!.replay
    expect(energy(rb)).not.toEqual(energy(ra))
    const wiped = { ...a.trajectory, externals: a.trajectory.externals.map((e) => (e.nodeId === JS ? { ...e, values: e.values.map(() => 0) } : e)) }
    expect(replayTrajectory(wiped, a.frag.ruleJson, a.closure).outputs.some((o) => o.segments.some((s) => s.grade !== 'EXACT'))).toBe(true)
  })
  it('승인을 지킨다: 안 본 동안 0이었던 구간은 다시 돌릴 때도 0(코드를 돌려 값을 만들어 내지 않음) · 글이 바뀐 조각에는 옛 글의 기록을 쓰지 않고 0 + 이유', () => {
    const blocked = runLive(4, () => 0) // 끝까지 안 본 글
    expect(blocked.trajectory.externals.find((e) => e.nodeId === JS)!.values.every((v) => v === 0)).toBe(true)
    for (const o of replayTrajectory(blocked.trajectory, blocked.frag.ruleJson, blocked.closure).outputs) expect(o.segments.map((s) => s.grade), o.key).toEqual(['EXACT'])
    const edited = a.frag.ruleJson.replace('x * 2 + Math.random()', 'x * 9')
    expect(edited).not.toBe(a.frag.ruleJson)
    const r = replayTrajectory(a.trajectory, edited, a.closure)
    expect(r.warnings.some((w) => w.includes('자유 코드 글이 바뀌어'))).toBe(true)
    const same = replayTrajectory(wipe(a.trajectory), a.frag.ruleJson, a.closure)
    expect(r.series.map((s) => s.replay)).toEqual(same.series.map((s) => s.replay)) // 바뀐 글 = 기록을 0으로 지운 것과 같은 결과(옛 값이 새지 않음)
  })
})
const wipe = <T extends { externals: { nodeId: string; values: (number | null)[] }[] }>(t: T): T => ({ ...t, externals: t.externals.map((e) => (e.nodeId === JS ? { ...e, values: e.values.map(() => 0) } : e)) })
