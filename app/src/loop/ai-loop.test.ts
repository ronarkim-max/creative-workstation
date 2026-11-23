/**
 * PK-12 2단계 — AI 관찰·계획·수정·검증 루프. 등급: unit + e2e-fake(가짜 모델 답으로 루프 전체: 증거 묶음 → 부르기 → 검사 → 돌려 봄 → 고치기 → 구조화된 멈춤).
 * 스펙 시험 목록: hallucinated port · disconnected output · all-zero · silent clip · app video stale · unauthorized output · model unavailable · erroneous high-level instruction.
 * **이 파일의 어떤 통과도 real-ai가 아니다**(답은 정해 둔 JSON). 실제 Claude CLI·Ollama 비교는 tools/ai-loop-compare.ts + fixtures/ai-loop/(사용자 PC, UNVERIFIED).
 * 취향 판단 없음: 잘림(clip)·출력 그대로는 문제로 세지 않는다(사실로만) — Issue #40.
 */
import { describe, expect, it } from 'vitest'
import type { CommandState } from '../model/commands.ts'
import { executeTransaction } from '../model/commands.ts'
import type { Project } from '../model/types.ts'
import { firstArtworkProject } from './artwork.ts'
import { FEEDBACK_MAX, classifyModelError, describeGraph, planFromAI, planWithRepair, repairFeedback, repairSummary, type Failure } from './ai-plan.ts'
import { observerFor } from './ai-observe.ts'
import { EVIDENCE_MAX_CHARS, boundEvidence, evidenceBundle, evidenceLines, measurePcm, pictureEvidence, recentAudioSelection, selectionReachFacts, withContract, withEvidence } from './evidence-observer.ts'
import { AudioTapStore, TAP_HEARD, selectAudio, voiceRule } from './audio-selection.ts'
import { nodeHints, reachFix, resultTargets } from './port-hints.ts'
import { writeNode } from './mesh.ts'
import { replyForPick, throughFrameFrom } from './result-selection.ts'
import { emptySelection } from './object.ts'

const SR = 48000, CLOCK = 'app-audio:pk12'
const base = (): CommandState => ({ document: firstArtworkProject(), revision: 0 }) as CommandState
let n = 0
const ids = () => `pk12-${++n}`
const sine = (hz: number, amp: number, len: number) => Float32Array.from({ length: len }, (_, i) => amp * Math.sin(2 * Math.PI * hz * (i / SR)))
function storeWith(voices: Record<string, Float32Array>, start = 48000, heard?: Float32Array) {
  const st = new AudioTapStore(); st.context(CLOCK, SR); st.device('running')
  const feed = (id: string, pcm: Float32Array) => { for (let at = 0; at < pcm.length; at += 2048) { const m = Math.min(2048, pcm.length - at); st.chunk(id, start + at, pcm.subarray(at, at + m), m, {}) } }
  for (const [id, pcm] of Object.entries(voices)) feed(id, pcm)
  if (heard) feed(TAP_HEARD, heard)
  return st
}
const codes = (fs: readonly Failure[] | undefined) => (fs ?? []).map((f) => f.code)
const withWrite = (): CommandState => {
  const p = firstArtworkProject(), w = writeNode('node-send-blender', { program: 'blender', path: '/Tree', par: 'scale', label: 'scale' }, 'scale')
  p.composition.nodes[w.id] = w; p.composition.nodeOrder.push(w.id); p.layout.nodes[w.id] = { x: 900, y: 400 }
  p.composition.edges['edge-send'] = { id: 'edge-send', source: { nodeId: 'node-mapper', portId: 'out' }, target: { nodeId: w.id, portId: w.ports.find((x) => x.direction === 'in')!.id } }; p.composition.edgeOrder.push('edge-send')
  return { document: p, revision: 0 } as CommandState
}

describe('hallucinated port / 포트 방향 — 구조화된 실패 + 함수·포트 단위 고칠 힌트', () => {
  it('없는 포트는 hallucinated-port, 힌트에 그 방향의 실제 포트(도메인)', () => {
    const r = planFromAI(JSON.stringify({ steps: [{ connect: { from: 'node-mapper.out', to: 'node-audio-fm.pitchbend' } }] }), base(), ids)
    expect(r.ok).toBe(false); if (r.ok) return
    expect(codes(r.failures)).toEqual(['hallucinated-port'])
    expect(r.failures![0]!.fix).toMatch(/입력 포트\(도메인\): .*mod\(/)
    expect(r.failures![0]!.at).toMatchObject({ step: 1, node: 'node-audio-fm', port: 'pitchbend' })
  })
  it('출력 포트를 to에 쓰면 wrong-port-direction(from = 출력, to = 입력 힌트)', () => {
    const r = planFromAI(JSON.stringify({ steps: [{ connect: { from: 'node-mapper.out', to: 'node-audio-fm.out' } }] }), base(), ids)
    expect(r.ok).toBe(false); if (r.ok) return
    expect(codes(r.failures)).toEqual(['wrong-port-direction'])
    expect(r.failures![0]!.fix).toMatch(/from = 출력\(out\), to = 입력\(in\)/)
  })
  it('지어낸 노드 = hallucinated-node + 비슷한 있는 노드 이름', () => {
    const r = planFromAI(JSON.stringify({ steps: [{ set: { node: 'node-audio-fn', param: 'index', value: 2 } }] }), base(), ids)
    expect(r.ok).toBe(false); if (r.ok) return
    expect(codes(r.failures)).toEqual(['hallucinated-node'])
    expect(r.failures![0]!.fix).toMatch(/node-audio-fm/)
  })
  it('고치기 반복: 힌트가 다음 요청에 실리고(코드 표시) 고친 답이 통과', async () => {
    const answers = [JSON.stringify({ steps: [{ connect: { from: 'node-mapper.out', to: 'node-audio-fm.pitchbend' } }] }), JSON.stringify({ steps: [{ connect: { from: 'node-mapper.out', to: 'node-audio-fm.mod', replace: true } }] })]
    const fb: (string | null)[] = []
    const r = await planWithRepair(async (f) => { fb.push(f); return answers[fb.length - 1]! }, base(), 3, ids)
    expect(r.stop).toBe('accepted'); expect(r.calls).toBe(2)
    expect(fb[1]).toMatch(/\[hallucinated-port\].*힌트: 입력 포트/)
  })
})

describe('disconnected output — 결과에 안 닿는 출력은 문제 + 실제로 이으면 닿는 입력을 힌트로', () => {
  it('관찰 실패 코드 disconnected-output · 힌트의 입력에 실제로 이으면 결과에 닿음(지어낸 힌트 아님)', () => {
    const b = base()
    const r = planFromAI(JSON.stringify({ steps: [{ add: 'expr', as: 'law', code: 'sin(t) * x' }, { connect: { from: 'node-mapper.out', to: '$law.in' } }] }), b, ids)
    expect(r.ok).toBe(true); if (!r.ok) return
    const seen = withContract(b, observerFor(b, 2))(r)
    const f = seen.failures!.find((x) => x.code === 'disconnected-output')!
    expect(f).toBeTruthy()
    const law = f.at!.node!, target = f.fix!.split('→ ')[1]!.split(' | ')[0]!.trim()
    const after = executeTransaction(b, r.proposal.transaction)
    if (!after.ok) throw new Error('apply')
    const [tn, tp] = [target.slice(0, target.lastIndexOf('.')), target.slice(target.lastIndexOf('.') + 1)]
    const fixed = planFromAI(JSON.stringify({ steps: [{ connect: { from: `${law}.out`, to: `${tn}.${tp}`, replace: true } }] }), after.state, ids)
    expect(fixed.ok).toBe(true); if (!fixed.ok) return
    const again = observerFor(after.state, 2)(fixed)
    expect(codes(again.failures)).not.toContain('disconnected-output')
    expect(resultTargets(after.state.document, law, 'out').length).toBeGreaterThan(0)
  })
  it('포트 힌트: 방향·이어진 곳·식의 함수/변수·x가 이어졌나', () => {
    const p = firstArtworkProject()
    const h = nodeHints(p)
    const fm = h.find((x) => x.id === 'node-audio-fm')!
    expect(fm.in.some((x) => x.port === 'mod' && x.from?.includes('node-particles-sim.coherence'))).toBe(true)
    expect(fm.in.find((x) => x.port === 'motion')!.from).toEqual([])
    expect(fm.out.some((x) => x.to?.includes('node-result.audio'))).toBe(true)
    expect(fm.reachesResult).toBe(true)
    const r = planFromAI(JSON.stringify({ steps: [{ add: 'expr', as: 'law', code: 'clamp(prev + x * dt, 0, 1)' }] }), base(), ids)
    if (!r.ok) throw new Error('plan')
    const after = executeTransaction(base(), r.proposal.transaction); if (!after.ok) throw new Error('apply')
    const law = nodeHints(after.state.document).find((x) => x.law)!
    expect(law.law).toMatchObject({ functions: ['clamp'], xConnected: false, stateful: true })
    expect(law.reachesResult).toBe(false)
    expect(reachFix(after.state.document, law.id)).toMatch(/→/)
  })
})

describe('all-zero — 전엔 움직이던 출력이 0으로 굳음 · 식 소리가 늘 0', () => {
  it('변조 입력을 늘 0 내는 법칙으로 바꾸면 all-zero', () => {
    const b = base()
    const r = planFromAI(JSON.stringify({ steps: [{ add: 'expr', as: 'z', code: 'x * 0' }, { connect: { from: 'node-mapper.out', to: '$z.in' } }, { connect: { from: '$z.out', to: 'node-audio-fm.mod', replace: true } }] }), b, ids)
    if (!r.ok) throw new Error(JSON.stringify(r))
    expect(codes(observerFor(b, 2)(r).failures)).toContain('all-zero')
  })
  it('결과에 이은 식 소리가 0만 내면 all-zero(소리를 지어내지 않음)', () => {
    const b = base()
    const r = planFromAI(JSON.stringify({ steps: [{ add: 'expr-voice', as: 'v', code: '0 * sin(2 * pi * 220 * t)' }, { connect: { from: '$v.out', to: 'node-result.audio' } }] }), b, ids)
    if (!r.ok) throw new Error(JSON.stringify(r))
    const f = observerFor(b, 1)(r).failures!
    expect(f.some((x) => x.code === 'all-zero' && /소리를 안 내요/.test(x.text))).toBe(true)
  })
})

describe('silent clip · 실제 PCM 증거 묶음(PK-08 탭) → AI 관찰', () => {
  const fmId = 'node-audio-fm'
  it('실제 탭 PCM에서 잰 특성(440Hz 봉우리·RMS·샘플 시계)이 묶음에 들어가고, 사람의 뜻과 구분한다고 적힘', () => {
    const p = firstArtworkProject(), st = storeWith({ [fmId]: sine(440, 0.5, SR) }, 48000, sine(440, 0.45, SR))
    const sel = selectAudio(st, { clockId: CLOCK, sampleRate: SR, startSample: 60000, endSample: 84000 }, (id) => voiceRule(p, id))
    const b = evidenceBundle(p, { audio: { store: st, selection: sel }, stateSeconds: 1 })
    const v = b.audio!.voices.find((x) => x.nodeId === fmId)!
    expect(b.audio!.source).toBe('selection')
    expect(b.audio!.clock).toMatchObject({ clockId: CLOCK, sampleRate: SR, startSample: 60000, endSample: 84000, seconds: 0.5 })
    expect(Math.abs(v.measured!.peaksHz[0]!.hz - 440)).toBeLessThan(SR / 4096 + 1)
    expect(v.measured!.rms).toBeCloseTo(0.5 / Math.SQRT2, 2)
    expect(v.evidence).toBe('RUNTIME_OBSERVED'); expect(v.silent).toBe(false)
    expect(b.audio!.grade).toMatch(/분석기가 뽑은 특성.*instruction에만/)
    expect(b.audio!.heard!.peak).toBeCloseTo(0.45, 2)
    expect(b.premises).toEqual([])
  })
  it('고른 구간이 무음이면 전제 경고(막지 않음) · 잘림은 사실일 뿐(문제 아님)', () => {
    const p = firstArtworkProject(), st = storeWith({ [fmId]: new Float32Array(SR) })
    const sel = selectAudio(st, { clockId: CLOCK, sampleRate: SR, startSample: 50000, endSample: 70000 }, (id) => voiceRule(p, id))
    const b = evidenceBundle(p, { audio: { store: st, selection: sel }, stateSeconds: 0 })
    expect(b.premises.join()).toMatch(/무음/)
    const loud = storeWith({ [fmId]: Float32Array.from({ length: SR }, (_, i) => (i % 100 < 50 ? 1 : -1)) })
    const b2 = evidenceBundle(p, { audio: { store: loud, selection: selectAudio(loud, { clockId: CLOCK, sampleRate: SR, startSample: 50000, endSample: 70000 }, (id) => voiceRule(p, id)) }, stateSeconds: 0 })
    expect(b2.premises.join()).toMatch(/잘림.*사실일 뿐/)
  })
  it('고르지 않아도 탭이 있으면 최근 2초 = "지금 나는 소리"', () => {
    const p = firstArtworkProject(), st = storeWith({ [fmId]: sine(220, 0.3, SR * 3) })
    const r = recentAudioSelection(p, st)!
    expect(r.window.endSample - r.window.startSample).toBe(2 * SR)
    const b = evidenceBundle(p, { audio: { store: st }, stateSeconds: 0 })
    expect(b.audio!.source).toBe('recent')
  })
  it('e2e-fake: 증거가 실제로 AI 부르기의 graph에 실리고, 무음을 근거로 "못 함"이라 답하면 작품 그대로 멈춤(declined, 다시 묻지 않음)', async () => {
    const b0 = base(), st = storeWith({ [fmId]: new Float32Array(SR) })
    const sel = selectAudio(st, { clockId: CLOCK, sampleRate: SR, startSample: 50000, endSample: 70000 }, (id) => voiceRule(b0.document, id))
    const ev = evidenceBundle(b0.document, { audio: { store: st, selection: sel }, stateSeconds: 0 })
    const graph = { ...describeGraph(b0.document), evidence: ev }
    const sent: unknown[] = []
    const r = await planWithRepair(async () => { sent.push(JSON.parse(JSON.stringify(graph))); return JSON.stringify({ steps: [{ unable: '고른 구간이 무음이라 "이 금속성 소리"가 없어요 — 먼저 소리가 나는 구간을 골라 주세요' }, { capability: { need: '무음 구간에 새 소리를 채우는 생성기', why: 'premises: 고른 구간은 무음', engine: 'app' } }] }) }, b0, 3, ids)
    expect(r.stop).toBe('declined'); expect(r.calls).toBe(1)
    expect(r.outcome.ok).toBe(false)
    expect((sent[0] as { evidence: { premises: string[] } }).evidence.premises.join()).toMatch(/무음/)
    const s = repairSummary(r).join('\n')
    expect(s).toMatch(/AI가 못 한다고 한 이유: 고른 구간이 무음/)
    expect(s).toMatch(/AI가 제안한 도구 능력\(실행 안 함\): 무음 구간에 새 소리를 채우는 생성기 \[app\]/)
  })
})

describe('app video stale — 오래된 그림 장은 근거로 쓰지 말라는 전제 경고', () => {
  it('받은 지 오래된 장의 고르기 답 → frame.stale · premises', () => {
    const p = firstArtworkProject()
    const t = throughFrameFrom('td', { frameSize: '640x360', frameId: '42', frameAt: '1000' }, 800, 450, 400, 225, 1100)!
    const fresh = replyForPick(p, emptySelection(), t)
    const e = pictureEvidence(fresh, 5000)
    expect(e.frame).toMatchObject({ source: 'td', frameId: 42, stale: true, ageMs: 4000 })
    const b = evidenceBundle(p, { pick: { reply: fresh, now: 5000 }, stateSeconds: 0 })
    expect(b.premises.join()).toMatch(/4\.0초 전 것이에요/)
    expect(evidenceLines(b).join()).toMatch(/td 장 42 · 4\.0초 전\(오래됨\)/)
  })
  it('고르기 자체가 오래된 장이라 거절된 답(unknown)도 전제로 실림', () => {
    const p = firstArtworkProject()
    const t = { ...throughFrameFrom('td', { frameSize: '640x360', frameId: '7', frameAt: '0' }, 800, 450, 400, 225, 9000)!, now: 9000 }
    const r = replyForPick(p, emptySelection(), t)
    expect(r.unknown).toMatch(/전 장이라/)
    expect(evidenceBundle(p, { pick: { reply: r, now: 9000 }, stateSeconds: 0 }).premises.join()).toMatch(/근거 없음 — .*전 장이라/)
  })
})

describe('unauthorized output — AI는 바깥 프로그램으로 보내는 길을 만들거나 바꾸지 않음(PK-18 전)', () => {
  it('AI에게 보이지 않고(describeGraph) · 거기로 잇기/값/끊기는 unauthorized-output · 능력 제안으로 안내', () => {
    const b = withWrite()
    expect(describeGraph(b.document).nodes.some((x) => x.id === 'node-send-blender')).toBe(false)
    const port = b.document.composition.nodes['node-send-blender']!.ports.find((x) => x.direction === 'in')!.id
    for (const step of [{ connect: { from: 'node-audio-fm.out', to: `node-send-blender.${port}` } }, { disconnect: 'edge-send' }]) {
      const r = planFromAI(JSON.stringify({ steps: [step] }), b, ids)
      expect(r.ok).toBe(false); if (r.ok) continue
      expect(codes(r.failures)).toEqual(['unauthorized-output'])
    }
    const conn = planFromAI(JSON.stringify({ steps: [{ connect: { from: 'node-audio-fm.out', to: `node-send-blender.${port}` } }] }), b, ids)
    if (!conn.ok) expect(conn.failures![0]!.fix).toMatch(/capability/)
  })
  it('바꾸는 단계 + 능력 제안: 바꾸는 것만 제안으로, 능력은 실행 없이 함께 보임', () => {
    const r = planFromAI(JSON.stringify({ steps: [{ set: { node: 'node-mapper', param: 'amount', value: 0.7 } }, { capability: { need: 'Blender scale에 직접 쓰기', why: '외부 쓰기는 사람만', engine: 'blender' } }] }), withWrite(), ids)
    if (!r.ok) throw new Error(JSON.stringify(r.failures))
    expect(r.ops.map((o) => o.type)).toEqual(['param.set'])
    expect(r.capabilities).toEqual([{ need: 'Blender scale에 직접 쓰기', why: '외부 쓰기는 사람만', engine: 'blender' }])
    expect(r.summary).toMatch(/AI가 제안한 도구 능력 1개\(실행 안 함\)/)
  })
  it('증거 묶음의 능력 표: 앱 노드만 AI가 바꿀 수 있음, 바깥 프로그램은 사람만', () => {
    const caps = evidenceBundle(withWrite().document, { stateSeconds: 0 }).capabilities
    expect(caps.find((c) => c.engine === 'Blender')).toMatchObject({ aiMayChange: false })
    expect(caps.find((c) => c.engine === '앱 계산')).toMatchObject({ aiMayChange: true })
  })
})

describe('model unavailable — 자동으로 다시 부르지 않고 이유를 구조화', () => {
  it.each([
    ['Local AI unavailable: connect ECONNREFUSED 127.0.0.1:11434', 'model-unavailable'],
    ['Claude (구독 · Claude Code CLI)를 실행할 수 없어요: spawn claude ENOENT', 'model-unavailable'],
    ['Local AI timed out after 240 s', 'model-timeout'],
    ['A local AI request is already running', 'model-busy'],
    ['Local AI responded with HTTP 500', 'model-error'],
  ])('%s → %s · 한 번만 부름', async (msg, code) => {
    let calls = 0
    const r = await planWithRepair(async () => { calls++; throw new Error(msg) }, base(), 5, ids)
    expect(calls).toBe(1); expect(r.stop).toBe(code); expect(classifyModelError(new Error(msg))).toBe(code)
    expect(codes(r.outcome.ok ? [] : r.outcome.failures)).toEqual([code])
    expect(repairSummary(r)[0]).toMatch(/다시|진행 중/)
  })
})

describe('erroneous high-level instruction — 잘못된 전제를 억지로 맞추지 않음', () => {
  it('없는 물체를 가리키는 지시에 AI가 노드를 지어내면 hallucinated-node(거짓 성공 없음), 같은 답 반복이면 no-progress로 멈춤', async () => {
    let calls = 0
    const wrong = JSON.stringify({ steps: [{ set: { node: 'node-reverb', param: 'wet', value: 0.5 } }] })
    const r = await planWithRepair(async () => { calls++; return wrong }, base(), 5, ids)
    expect(r.stop).toBe('no-progress'); expect(calls).toBe(2)
    expect(r.outcome.ok).toBe(false)
  })
  it('고른 소리와 상관없는 곳만 바꾸면 "닿지 않음"이 사실로(문제로 세지 않음 — 다른 곳을 바꾸는 것도 정당)', () => {
    const b0 = base(), st = storeWith({ 'node-audio-fm': sine(330, 0.4, SR) })
    const ev = evidenceBundle(b0.document, { audio: { store: st, selection: selectAudio(st, { clockId: CLOCK, sampleRate: SR, startSample: 50000, endSample: 70000 }, (id) => voiceRule(b0.document, id)) }, stateSeconds: 0 })
    const r = planFromAI(JSON.stringify({ steps: [{ set: { node: 'node-form3d', param: Object.values(b0.document.composition.nodes['node-form3d']!.params)[0]!.id, value: Object.values(b0.document.composition.nodes['node-form3d']!.params)[0]!.min } }] }), b0, ids)
    if (!r.ok) throw new Error(JSON.stringify(r))
    const seen = withEvidence(b0, () => ({ facts: [], problems: [] }), ev)(r)
    expect(seen.facts.join()).toMatch(/고른 것 .*\(node-audio-fm\): 이 제안이 닿지 않음/)
    expect(seen.problems).toEqual([])
    const r2 = planFromAI(JSON.stringify({ steps: [{ set: { node: 'node-mapper', param: 'amount', value: 0.9 } }] }), b0, ids)
    if (!r2.ok) throw new Error('r2')
    expect(withEvidence(b0, () => ({ facts: [], problems: [] }), ev)(r2).facts.join()).toMatch(/node-audio-fm\): 이 제안이 닿음/)
  })
})

describe('제한된 재시도·고치기 글 상한', () => {
  it('실패가 아무리 많아도 고치기 글은 FEEDBACK_MAX(데스크톱 4000자 상한) 이하 — 넘쳐 요청이 거절되던 결함', () => {
    const many: Failure[] = Array.from({ length: 80 }, (_, i) => ({ code: 'hallucinated-port', text: `노드 n${i}에 포트 p${i}가 없어요 `.repeat(4), fix: '입력 포트(도메인): a(control), b(control)' }))
    const f = repairFeedback('plan', many, Array.from({ length: 20 }, (_, i) => `사실 ${i} `.repeat(30)))
    expect(f.length).toBeLessThanOrEqual(FEEDBACK_MAX)
    expect(f).toMatch(/…외 \d+개/)
    expect(f.endsWith('같은 모양으로 고쳐 주세요')).toBe(true)
  })
  it('tries는 1..5로 묶임(소수·0·큰 수)', async () => {
    for (const [t, want] of [[0, 1], [2.7, 2], [99, 5]] as const) {
      let c = 0
      await planWithRepair(async () => JSON.stringify({ steps: [{ set: { node: `node-ghost-${c++}`, param: 'x', value: 1 } }] }), base(), t, ids) // 매번 다른 실패(같으면 no-progress로 일찍 멈춤)
      expect(c).toBe(want)
    }
  })
  it('묶음 크기 상한: 큰 작품 + 많은 목소리도 EVIDENCE_MAX_CHARS 이하, 줄인 것을 적음 · describeGraph와 합쳐 60000자 안', () => {
    const p: Project = firstArtworkProject()
    const voices: Record<string, Float32Array> = {}
    for (let i = 0; i < 8; i++) voices[`node-audio-fm${i ? `-${i}` : ''}`] = sine(200 + 50 * i, 0.1, SR)
    const st = storeWith(voices)
    const b = evidenceBundle(p, { audio: { store: st }, stateSeconds: 2 })
    expect(JSON.stringify(b).length).toBeLessThanOrEqual(EVIDENCE_MAX_CHARS)
    expect(JSON.stringify({ ...describeGraph(p), evidence: b }).length).toBeLessThan(60000)
    const tight = boundEvidence(b, 1500)
    expect(JSON.stringify(tight).length).toBeLessThan(JSON.stringify(b).length)
    expect(JSON.stringify(tight)).toMatch(/묶음이 커서 줄임/)
  })
  it('measurePcm: 늘 같은 사실(봉우리·DC·0 지나기) — 평가 낱말 없음', () => {
    const m = measurePcm(Float32Array.from({ length: 8192 }, (_, i) => 0.25 + 0.5 * Math.sin(2 * Math.PI * 1000 * i / SR)), SR)
    expect(m.dc).toBeCloseTo(0.25, 2)
    expect(Math.abs(m.peaksHz[0]!.hz - 1000)).toBeLessThan(15)
    expect(JSON.stringify(m)).not.toMatch(/좋|나쁨|예쁜|score|quality/i)
  })
  it('selectionReachFacts: 묶음 없으면 빈 것', () => { expect(selectionReachFacts(firstArtworkProject(), firstArtworkProject(), null)).toEqual([]) })
})
