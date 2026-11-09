/**
 * PK-13 1단계 — Expression IR v1: 지금 식 언어(AST·시험 그대로)만으로 **노드 종류 목록에 없는** 새 법칙·상태·관계를 만들어
 * **이미 있는 실행 경로**(control-graph · SimLive 결과 바퀴 · 식 소리 renderExprVoice = AudioWorklet과 샘플 단위로 같은 계산)에서
 * 구조 → 실제 계산 결과 → Undo를 확인한다. 새 실행기·eval 없음. 등급 unit(E1) — 진짜 소리 장치·화면은 아님.
 */
import { describe, expect, it } from 'vitest'
import { type Op } from '../model/commands.ts'
import { createDocumentStore, jsonEqual } from '../model/history.ts'
import { analyzeExecution } from '../model/execution.ts'
import { parseProject, serializeProject } from '../model/session.ts'
import type { Project } from '../model/types.ts'
import { firstArtworkProject } from '../loop/artwork.ts'
import { exprNode } from '../loop/templates.ts'
import { exprVoiceNode, exprVoices, pcmStats, renderExprVoice, repetition } from '../loop/expr-voice.ts'
import { SimLive } from '../loop/sim-live.ts'
import { controlAt, isStatefulExpr } from '../loop/control-graph.ts'
import { FORM_NODE_TEMPLATE_ID as FORM } from '../loop/form3d.ts'
import { plan } from '../loop/plan.ts'
import { liftExprV1, previewKernel } from './kernel-ir.ts'

/** 히스테리시스(두 문턱 사이에서는 앞 상태를 기억) + 시드 난수 걸음(LCG — 결정적). 노드 목록에 없는 "기억하는 문턱" 법칙 */
const K1 = 'g = (g * 7919 + 13) % 999983; h = h ? (x < 0.25 ? 0 : 1) : (x > 0.45 ? 1 : 0); w = clamp(w + (h ? 1 : -1) * dt * 0.8 + (g / 999983 - 0.5) * 0.01, 0, 1); w'
/** 결정적 잡음 → 2극 상태변수 공진 필터(Chamberlin) — 노드 목록에 없는 DSP. x가 공진 높이(300..1500Hz), q = 감쇠 */
const K2 = (q: number) => `g = (g * 7919 + 13) % 999983; f = 2 * sin(pi * (300 + 1200 * x) * dt); lo = lo + f * bp; hi = (g / 999983 * 2 - 1) - lo - ${q} * bp; bp = bp + f * hi; bp * 0.5`

const tx = (ops: Op[], label = 'k') => ({ id: label, label, origin: 'user' as const, ops })
/** 작품 1(바람 → 무리 → 표면 → 박동 → 소리)에 새 법칙 K1을 끼움: 바람(Mapper) → K1 → FM 변조 + 3D 표면 숨쉬기(pulse — 박동과 더해짐) — 한 법칙이 소리와 3D를 함께 */
const k1Ops = (withTwist = true): Op[] => [
  { type: 'node.add', args: { node: exprNode('k1', 'x'), position: { x: 300, y: 700 } } },
  { type: 'edge.connect', args: { edge: { id: 'e-m-k1', source: { nodeId: 'node-mapper', portId: 'out' }, target: { nodeId: 'k1', portId: 'in' } } } },
  { type: 'edge.disconnect', args: { edgeId: 'edge-sim-fm' } }, // 작품 1의 FM은 무리 정렬도를 받음 → 새 법칙으로 바꿔 끼움
  { type: 'edge.connect', args: { edge: { id: 'e-k1-fm', source: { nodeId: 'k1', portId: 'out' }, target: { nodeId: 'node-audio-fm', portId: 'mod' } } } },
  ...(withTwist ? [{ type: 'edge.connect' as const, args: { edge: { id: 'e-k1-pulse', source: { nodeId: 'k1', portId: 'out' }, target: { nodeId: FORM, portId: 'pulse' } } } }] : []),
  { type: 'node.code.set', args: { nodeId: 'k1', source: K1 } },
]
function run(p: Project, seconds: number) {
  const book = new SimLive(), k1: number[] = [], energy: number[] = [], mod: number[] = [], x: number[] = []
  for (let i = 1; i <= seconds * 60; i++) {
    const t = i / 60, live = book.step(p, t, 1 / 60)
    k1.push(live.get('k1') ?? NaN); energy.push(live.get(`${FORM}:energy`) ?? NaN)
    mod.push(controlAt(p, 'node-audio-fm', 'mod', t, undefined, live)); x.push(controlAt(p, 'k1', 'in', t, undefined, live))
  }
  return { k1, energy, mod, x, book }
}

describe('Expression IR v1 — 기억하는 문턱 + 시드 난수(결과 바퀴 SimLive): 한 새 법칙이 소리와 3D를 함께 바꿈', () => {
  const before = firstArtworkProject(), store = createDocumentStore(before)
  const r = store.dispatch(tx(k1Ops(), 'k1 더하기'))
  const p = store.getSnapshot().document
  it('구조: 명령 하나(한 칸 Undo) · effect는 식에서 stateful · 구조 판정 실행 가능 · 계획 = 결과 바퀴(state) · IR 미리 검사 runnable', () => {
    expect(r.ok).toBe(true)
    expect(p.composition.nodes.k1!.effects).toEqual(['stateful'])
    expect(isStatefulExpr(p.composition.nodes.k1)).toBe(true)
    const ex = analyzeExecution(p.composition)
    expect(ex.ok && ex.edges.filter((e) => ['e-m-k1', 'e-k1-fm', 'e-k1-pulse'].includes(e.edgeId)).every((e) => e.status === 'executable')).toBe(true)
    expect(plan(p).nodes.find((n) => n.id === 'k1')!.executors).toContain('state')
    const lifted = liftExprV1(K1, { id: 'k1', timeDomain: 'control' })
    expect(lifted.ok && previewKernel(lifted.kernel)).toMatchObject({ runnableNow: true, realtimeOk: true })
  })
  it('실제 계산: 값은 0..1 · 같은 바람 값에서도 지나온 길에 따라 다른 값(기억 = 상태) · 같은 작품이면 늘 같은 곡선(시드 결정적)', () => {
    const a = run(p, 14), b = run(p, 14)
    expect(a.k1.every((v) => v >= 0 && v <= 1)).toBe(true)
    expect(a.k1).toEqual(b.k1)
    // 기억: 바람 x가 거의 같은(±0.02) 두 순간에 K1 값이 0.3 넘게 다름 — x만의 함수(Mapper·식 x)로는 불가능
    let memory = false
    for (let i = 0; i < a.x.length && !memory; i += 3) for (let j = i + 60; j < a.x.length; j += 3) if (Math.abs(a.x[i]! - a.x[j]!) < 0.02 && Math.abs(a.k1[i]! - a.k1[j]!) > 0.3) { memory = true; break }
    expect(memory).toBe(true)
  })
  it('소리: FM이 받는 변조 = K1의 지금 값(연결대로) · 3D: pulse로 이으면 표면 에너지 곡선이 달라짐(안 이은 같은 작품과 비교)', () => {
    const a = run(p, 12)
    for (let i = 0; i < a.k1.length; i += 30) expect(a.mod[i]).toBeCloseTo(a.k1[i]!, 12)
    const without = createDocumentStore(firstArtworkProject()); without.dispatch(tx(k1Ops(false)))
    const c = run(without.getSnapshot().document, 12)
    expect(c.k1).toEqual(a.k1) // 같은 법칙·같은 바람 — 다른 것은 3D 연결 하나
    let diff = 0; for (let i = 0; i < a.energy.length; i++) diff = Math.max(diff, Math.abs(a.energy[i]! - c.energy[i]!))
    expect(diff).toBeGreaterThan(1e-3)
  })
  it('사람이 식 숫자 하나(위 문턱 0.45 → 0.65)를 고치면 곡선이 바뀌고, 실행 취소하면 정확히 원래 곡선 · 한 번 더 취소하면 원래 작품 그대로', () => {
    const s = createDocumentStore(firstArtworkProject()); s.dispatch(tx(k1Ops()))
    const orig = run(s.getSnapshot().document, 8).k1
    expect(s.dispatch(tx([{ type: 'node.code.set', args: { nodeId: 'k1', source: K1.replace('x > 0.45', 'x > 0.65') } }], '문턱')).ok).toBe(true)
    expect(run(s.getSnapshot().document, 8).k1).not.toEqual(orig)
    s.undo()
    expect(run(s.getSnapshot().document, 8).k1).toEqual(orig)
    s.undo()
    expect(jsonEqual(s.getSnapshot().document, firstArtworkProject())).toBe(true)
  })
  it('저장 → 다시 열기: 식 원문 그대로 · 같은 곡선', () => {
    const again = parseProject(serializeProject(p))
    expect(again.ok).toBe(true); if (!again.ok) return
    expect(again.document.composition.nodes.k1!.code).toEqual({ lang: 'expr', source: K1 })
    expect(run(again.document, 6).k1).toEqual(run(p, 6).k1)
  })
})

describe('Expression IR v1 — 잡음 → 2극 공진 필터(식 소리, 샘플마다): 노드 목록에 없는 DSP', () => {
  const sr = 48000
  it('구조: 결과 소리 입력에 이으면 실제 소리 목록에 오름(식 트리 = AudioWorklet로 가는 것) · 계획 web-audio · 실시간 예산 안(45칸)', () => {
    const s = createDocumentStore(firstArtworkProject())
    expect(s.dispatch(tx([
      { type: 'node.add', args: { node: exprVoiceNode('v1', K2(0.3)), position: { x: 600, y: 700 } } },
      { type: 'edge.connect', args: { edge: { id: 'e-m-v1', source: { nodeId: 'node-mapper', portId: 'out' }, target: { nodeId: 'v1', portId: 'in' } } } },
      { type: 'edge.connect', args: { edge: { id: 'e-v1-res', source: { nodeId: 'v1', portId: 'out' }, target: { nodeId: 'node-result', portId: 'audio' } } } },
    ])).ok).toBe(true)
    const p = s.getSnapshot().document
    const v = exprVoices(p, 1).voices.get('v1')
    expect(v?.prog).not.toBeNull(); expect(v?.error).toBeNull()
    expect(plan(p).nodes.find((n) => n.id === 'v1')!.executors).toContain('web-audio')
    const lifted = liftExprV1(K2(0.3), { id: 'v1', timeDomain: 'sample' }); if (!lifted.ok) throw new Error(lifted.error)
    const pv = previewKernel(lifted.kernel)
    expect(pv).toMatchObject({ runnableNow: true, realtimeOk: true })
    expect(pv.inferred.estimate.opsPerStep).toBe(45)
    s.undo(); expect(jsonEqual(s.getSnapshot().document, firstArtworkProject())).toBe(true)
  })
  it('실제 파형: x가 공진 높이를 옮김(되풀이 주기 ≈ 300 → 900 → 1500Hz대) · 같은 법칙이면 같은 PCM(결정적)', () => {
    const hz = (x: number) => repetition(renderExprVoice(K2(0.3), 1, sr, () => x).pcm, sr).periodHz
    const [a, b, c] = [hz(0), hz(0.5), hz(1)]
    expect(a).toBeGreaterThan(250); expect(a).toBeLessThan(380)
    expect(b).toBeGreaterThan(800); expect(b).toBeLessThan(1100)
    expect(c).toBeGreaterThan(1350); expect(c).toBeLessThan(1800)
    expect(renderExprVoice(K2(0.3), 0.5, sr, () => 0.5).pcm).toEqual(renderExprVoice(K2(0.3), 0.5, sr, () => 0.5).pcm)
  })
  it('다른 샘플률(44.1·48·96k): dt로 쓴 공진 높이는 같음(±10%) — 그러나 샘플마다 잡음이라 세기(RMS)는 샘플률에 따라 달라짐(결정성 conditional의 실제 예)', () => {
    const at = (rate: number) => { const r = renderExprVoice(K2(0.3), 1, rate, () => 0.5); return { hz: repetition(r.pcm, rate).periodHz, rms: pcmStats(r).rms } }
    const [s1, s2, s3] = [at(44100), at(48000), at(96000)]
    for (const s of [s1, s3]) expect(Math.abs(s.hz - s2.hz) / s2.hz).toBeLessThan(0.1)
    expect(s3.rms / s2.rms).toBeLessThan(0.85)
  })
  it('사람이 감쇠 숫자 하나(0.3 → 0.05)를 고치면 음높이가 또렷해짐(반복성↑·세기↑) — 실행 취소로 정확히 원래 PCM', () => {
    const s = createDocumentStore(firstArtworkProject())
    s.dispatch(tx([{ type: 'node.add', args: { node: exprVoiceNode('v1', K2(0.3)), position: { x: 0, y: 0 } } }]))
    const pcmOf = () => renderExprVoice(s.getSnapshot().document.composition.nodes.v1!.code!.source, 1, sr, () => 0.5)
    const orig = pcmOf()
    expect(s.dispatch(tx([{ type: 'node.code.set', args: { nodeId: 'v1', source: K2(0.05) } }], 'Q')).ok).toBe(true)
    const sharp = pcmOf()
    expect(repetition(sharp.pcm, sr).periodicity).toBeGreaterThan(repetition(orig.pcm, sr).periodicity + 0.2)
    expect(pcmStats(sharp).rms).toBeGreaterThan(pcmStats(orig).rms * 1.5)
    s.undo()
    expect(pcmOf().pcm).toEqual(orig.pcm)
  })
})

describe('Expression IR v1 — 적대 입력을 지금 실행기가 정직하게 다루는가(조용히 고치지 않고 셈)', () => {
  const sr = 16000
  it('NaN(log 음수): 그 샘플은 0, 전부 셈 · 출력에 NaN 없음', () => {
    const r = renderExprVoice('log(x - 2)', 0.25, sr, () => 0)
    expect(r.bad).toBe(r.pcm.length); expect(r.pcm.every((v) => v === 0)).toBe(true)
  })
  it('자라는 상태(a = a·2 + 1): ±100만에서 자르고 셈 · 출력은 −1..1 · 결과 바퀴도 "숫자가 터짐" 표시', () => {
    const r = renderExprVoice('a = a * 2 + 1; a', 0.25, sr)
    expect(r.bad).toBeGreaterThan(r.pcm.length - 40); expect(r.pcm.every((v) => v >= -1 && v <= 1)).toBe(true)
    const s = createDocumentStore(firstArtworkProject()); s.dispatch(tx([...k1Ops().slice(0, -1), { type: 'node.code.set', args: { nodeId: 'k1', source: 'a = a * 2 + 1; a' } }]))
    const { book } = run(s.getSnapshot().document, 1)
    expect(book.exprs.get('k1')).toMatchObject({ finite: false })
  })
  it('갑자기 튀는 매우 큰 고주파 입력(샘플마다 ±10억): 출력은 유한·−1..1(필터 계수는 sin으로 묶임)', () => {
    const r = renderExprVoice(K2(0.3), 0.5, 48000, (t) => (Math.round(t * 48000) % 2 ? 1e9 : -1e9))
    expect(r.pcm.every((v) => Number.isFinite(v) && Math.abs(v) <= 1)).toBe(true)
  })
  it('v1 한계(정직하게 남김): 샘플 수를 세는 상태는 100만(48kHz에서 약 20.8초)에서 멈추고 그때부터 "깨짐"으로 셈 — 상한 STATE_LIMIT은 ASSUMPTION, IR v2는 슬롯마다 범위 선언', () => {
    const r = renderExprVoice('n = n + 1; n >= 1000000 ? 1 : 0', 21, 48000)
    const first = r.pcm.indexOf(1)
    expect(first).toBe(1_000_000 - 1)
    expect(r.bad).toBeGreaterThan(0)
  })
})
