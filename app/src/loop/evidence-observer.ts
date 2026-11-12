/**
 * PK-12 1단계(총괄): AI 고치기 반복(planWithRepair)에 주는 관찰에 **실행 계약 근거**를 더한다 — 실제로 돌려 본 출력(ai-observe)은 그대로 두고,
 * 제안이 새로 만든 계약 문제(같은 계산 두 번 · 들어오는 값 없는 보내기 · 앱 안 0-지연 고리)와 "누가 계산하나"를 사실로 붙인다.
 * 원래 있던 문제는 AI 탓으로 돌리지 않는다(앞뒤 비교로 새로 생긴 것만 문제). 취향·점수 없음(Issue #40).
 * 외부 값이 지금 없는 것(external-missing)은 AI가 고칠 수 없는 연결 상태라 문제로 세지 않고 사실로만.
 */
import type { Project } from '../model/types.ts'
import { executeTransaction, type CommandState } from '../model/commands.ts'
import type { Failure as PlanFailure, Observe } from './ai-plan.ts'
import { executionContract, ownerSummary, type ContractIssue, type Observed } from './executor-contract.ts'

const PROBLEM_CODES = new Set<ContractIssue['code']>(['duplicate-compute', 'ownerless-write', 'zero-delay-cycle'])
const sig = (i: ContractIssue) => `${i.code}|${[...i.nodeIds].sort().join(',')}`

/** 제안 전후 계약을 비교: 새로 생긴 문제 · 사실 */
export function contractDelta(before: Project, after: Project, observed?: Observed): { facts: string[]; problems: string[]; failures: PlanFailure[] } {
  const a = executionContract(before, observed), b = executionContract(after, observed)
  const had = new Set(a.issues.map(sig))
  const fresh = b.issues.filter((i) => !had.has(sig(i)))
  const bad = fresh.filter((i) => PROBLEM_CODES.has(i.code))
  const problems = bad.map((i) => `실행 계약: ${i.text}`)
  const failures: PlanFailure[] = bad.map((i, k) => ({ code: 'contract', text: problems[k]!, at: { node: i.nodeIds[0] }, fix: i.code === 'duplicate-compute' ? '같은 식·같은 입력을 하나만 두고 나머지는 그 출력을 이어 쓰세요(DEDUP)' : i.code === 'zero-delay-cycle' ? '고리 안에 Delay를 넣거나 연결 하나를 빼세요' : '보내기 앞에 값을 만드는 노드를 이으세요' }))
  const facts = [`계산 주인: ${ownerSummary(b)}`, ...fresh.filter((i) => !PROBLEM_CODES.has(i.code)).slice(0, 4).map((i) => `실행 계약(참고): ${i.text}`)]
  return { facts, problems, failures }
}

/** 기존 관찰(실제로 돌려 본 출력)에 계약 근거를 더한 관찰 */
export function withContract(base: CommandState, inner: Observe, observed?: Observed): Observe {
  return (o) => {
    const seen = inner(o)
    const r = executeTransaction(base, o.proposal.transaction)
    if (!r.ok) return seen
    const d = contractDelta(base.document, r.state.document, observed)
    const had: PlanFailure[] = seen.failures ?? seen.problems.map((text: string) => ({ code: 'observation' as const, text }))
    return { facts: [...seen.facts, ...d.facts], problems: [...seen.problems, ...d.problems], failures: [...had, ...d.failures] }
  }
}

// ═══════════════════════════ PK-12 2단계: 실제 증거 묶음(AI 관찰에 넘김) ═══════════════════════════
/*
 * 스펙 §13.1 "AI 관찰에 추가해야 할 것": PCM(실제 audio executor 샘플·시계·envelope/peak/RMS/FFT·clip/xrun — 분석기 특성과 사람의 뜻 구분) ·
 * Video(실제 장·장 번호·근거·선택 출처) · Time/State(구간·결과 시계 대응) · Control/Relations(실제 의존·포트 방향) · Failure(오래된 입력·권한·없는 결과).
 * 여기서 만드는 것은 **잰 값·근거 등급이 붙은 사실**뿐이다. "좋은 소리/예쁜 그림" 같은 평가는 넣지 않는다(Issue #40 — AI 미적 평가를 절대 기준으로 삼지 않음).
 * 사람의 뜻(왜 그 구간을 골랐나)은 지시(instruction)에만 있고, 여기 수치는 그 뜻을 대신하지 않는다고 묶음에 적어 보낸다.
 * 전제 경고(premises)는 막지 않는다 — 무음 구간을 소리 나게 하는 것도 정당한 창작이라 문제로 세지 않고 AI·사람 모두에게 사실로 보인다.
 */
import type { NodeId } from '../model/types.ts'
import type { AudioSelection, AudioTapStore } from './audio-selection.ts'
import { TAP_HEARD, fft, selectAudio, voiceRule } from './audio-selection.ts'
import type { SelectionReply } from './selection-contract.ts'
import { ENGINE_NAMES, type EngineId } from './executor-contract.ts'
import { runOutputs } from './ai-observe.ts'
import { nodeHints, resultTargets, type NodeHint } from './port-hints.ts'

export const EVIDENCE_MAX_CHARS = 16000
export const PICTURE_STALE_MS = 1500
export const RECENT_AUDIO_SECONDS = 2

export interface MeasuredPcm { peak: number; rms: number; dc: number; clipShare: number; zeroCrossHz: number; peaksHz: { hz: number; db: number }[]; envelope: number[] }
export interface AudioEvidence {
  source: 'selection' | 'recent'
  grade: string
  clock: { clockId: string; sampleRate: number; startSample: number; endSample: number; seconds: number; device: string }
  band?: { fMin: number; fMax: number; resolutionHz: number }
  voices: { nodeId: string; label: string; rule: string; evidence: string; share: number | null; silent: boolean; disconnected: boolean; coverage: number; ruleValues: string | null; measured: MeasuredPcm | null }[]
  heard: (MeasuredPcm & { lagSamples: number | null; correlation: number | null; limiterDb: number | null }) | null
  events: { sample: number; voice: string; jumpDb: number }[]
  gaps: { from: number; to: number; why: string }[]
  resultTime: { from: number; to: number; uncertainty: number } | null
  ambiguous?: string
  unknown?: string
  notes: string[]
}
export interface PictureEvidence {
  frame: { source: string; frameId: number; session?: number; width: number; height: number; ageMs: number; stale: boolean } | null
  candidates: { engine: string; objectPath?: string; nodeId?: string; evidence: string; weight?: number; why: string }[]
  ambiguous?: string
  unknown?: string
}
export interface EvidenceBundle {
  about: string
  audio?: AudioEvidence
  picture?: PictureEvidence
  state: { resultT: number | null; revision: number | null; outputs: { label: string; what: string; min: number; max: number; last: number }[]; grade: 'replayed-approx' }
  ports: NodeHint[]
  /** 결과에 안 닿는 출력마다 이으면 결과까지 가는 입력(같은 도메인) */
  targets: Record<string, string[]>
  capabilities: { engine: string; nodes: number; aiMayChange: boolean; why: string }[]
  premises: string[]
}
export interface EvidenceInputs {
  /** PK-08: 사람이 고른 소리 구간(있으면) 또는 탭 저장만(최근 몇 초를 자동으로) */
  audio?: { store: AudioTapStore; selection?: AudioSelection | null; recentSeconds?: number }
  /** PK-05·06·07: 고른 그림의 답(장 근거 포함 가능) */
  pick?: { reply: SelectionReply; now: number; staleMs?: number }
  resultT?: number
  revision?: number
  /** 지금 작품을 돌려 보는 시간(초, 0이면 안 돌림) — 상태 근거 */
  stateSeconds?: number
}

const r3 = (v: number) => Math.round(v * 1000) / 1000
const db = (v: number) => (v > 0 ? Math.round(20 * Math.log10(v) * 10) / 10 : -Infinity)
/** 잰 PCM 특성(분석기가 뽑은 것 — 사람의 뜻 아님). 스펙트럼 봉우리는 마지막 ≤4096샘플 Hann FFT */
export function measurePcm(pcm: Float32Array, sampleRate: number, points = 16): MeasuredPcm {
  const n = pcm.length || 1
  let sum = 0, sq = 0, peak = 0, zc = 0, clip = 0
  for (let i = 0; i < pcm.length; i++) { const v = pcm[i]!; sum += v; sq += v * v; const a = Math.abs(v); if (a > peak) peak = a; if (a >= 0.999) clip++; if (i && (pcm[i - 1]! < 0) !== (v < 0)) zc++ }
  const env: number[] = [], step = Math.max(1, Math.floor(pcm.length / points))
  for (let k = 0; k + step <= pcm.length && env.length < points; k += step) { let q = 0; for (let j = k; j < k + step; j++) q += pcm[j]! ** 2; env.push(r3(Math.sqrt(q / step))) }
  let size = 1; while (size * 2 <= Math.min(4096, pcm.length)) size *= 2
  const peaksHz: MeasuredPcm['peaksHz'] = []
  if (size >= 64 && peak > 1e-6) {
    const re = new Float64Array(size), im = new Float64Array(size), off = pcm.length - size
    for (let i = 0; i < size; i++) re[i] = pcm[off + i]! * (0.5 - 0.5 * Math.cos((2 * Math.PI * i) / (size - 1)))
    fft(re, im)
    const mag = Array.from({ length: size / 2 }, (_, k) => Math.hypot(re[k]!, im[k]!) / (size / 4))
    const local = mag.map((m, k) => ({ k, m })).filter(({ k, m }) => k > 0 && k < mag.length - 1 && m >= mag[k - 1]! && m > mag[k + 1]!).sort((a, b) => b.m - a.m).slice(0, 3)
    for (const { k, m } of local) peaksHz.push({ hz: Math.round((k * sampleRate) / size), db: db(m) })
  }
  return { peak: r3(peak), rms: r3(Math.sqrt(sq / n)), dc: r3(sum / n), clipShare: r3(clip / n), zeroCrossHz: Math.round(zc / 2 / (pcm.length / sampleRate || 1)), peaksHz, envelope: env }
}

/** 탭 저장의 최근 몇 초를 고른 구간처럼(사람이 고르지 않았을 때 "지금 나는 소리") */
export function recentAudioSelection(p: Project, store: AudioTapStore, seconds = RECENT_AUDIO_SECONDS): AudioSelection | null {
  const end = store.latestFrame(), earliest = store.earliestFrame()
  if (end === null || earliest === null || !store.sampleRate) return null
  const start = Math.max(earliest, end - Math.round(seconds * store.sampleRate))
  if (start >= end) return null
  return selectAudio(store, { clockId: store.clockId, sampleRate: store.sampleRate, startSample: start, endSample: end }, (id) => voiceRule(p, id))
}

export function audioEvidence(sel: AudioSelection, store: AudioTapStore, source: AudioEvidence['source']): AudioEvidence {
  const w = sel.window, sr = w.sampleRate || store.sampleRate || 1
  const byNode = new Map(sel.reply.candidates.map((c) => [c.nodeId ?? '', c]))
  const read = (id: string) => { const ring = store.rings.get(id); if (!ring) return null; const r = ring.read(w.startSample, w.endSample); return r.covered ? measurePcm(r.pcm, sr) : null }
  const heardPcm = read(TAP_HEARD)
  return {
    source,
    grade: 'RUNTIME_OBSERVED — 앱 소리 엔진이 실제로 낸 샘플(목소리마다 섞기 전 탭 · 들린 소리는 리미터 뒤). 수치는 분석기가 뽑은 특성이고, 사람이 그 소리에서 느낀 뜻은 instruction에만 있음',
    clock: { clockId: w.clockId, sampleRate: sr, startSample: w.startSample, endSample: w.endSample, seconds: r3((w.endSample - w.startSample) / sr), device: store.deviceState },
    ...(w.fMin !== undefined || w.fMax !== undefined ? { band: { fMin: sel.band.fMin, fMax: sel.band.fMax, resolutionHz: r3(sel.band.resolutionHz) } } : {}),
    voices: sel.voices.slice(0, 8).map((v) => ({ nodeId: v.id, label: v.label, rule: v.rule?.kind ?? 'unknown', evidence: byNode.get(v.id)?.evidence ?? 'UNAVAILABLE', share: Number.isFinite(v.share) ? r3(v.share) : null, silent: v.silent, disconnected: v.disconnected, coverage: r3(v.coverage), ruleValues: v.params, measured: read(v.id) })),
    heard: heardPcm || sel.heard ? { ...(heardPcm ?? { peak: 0, rms: 0, dc: 0, clipShare: 0, zeroCrossHz: 0, peaksHz: [], envelope: [] }), lagSamples: sel.heard?.lagSamples ?? null, correlation: sel.heard?.correlation ?? null, limiterDb: sel.heard?.limiterDb ?? null } : null,
    events: sel.events.slice(0, 8).map((e) => ({ sample: e.frame, voice: e.voiceId, jumpDb: r3(e.jumpDb) })),
    gaps: sel.gaps.slice(0, 8),
    resultTime: sel.resultTime ? { from: r3(sel.resultTime.from), to: r3(sel.resultTime.to), uncertainty: r3(sel.resultTime.uncertainty) } : null,
    ...(sel.reply.ambiguous ? { ambiguous: sel.reply.ambiguous } : {}), ...(sel.reply.unknown ? { unknown: sel.reply.unknown } : {}),
    notes: sel.notes.slice(0, 6),
  }
}

export function pictureEvidence(reply: SelectionReply, now: number, staleMs = PICTURE_STALE_MS): PictureEvidence {
  const q = reply.query, f = q.kind === 'pixel' && q.frame.width > 0 ? q.frame : null
  const age = f ? Math.max(0, now - f.receivedAt) : 0
  return {
    frame: f ? { source: f.source, frameId: f.frameId, ...(f.session !== undefined ? { session: f.session } : {}), width: f.width, height: f.height, ageMs: Math.round(age), stale: age > staleMs } : null,
    candidates: reply.candidates.slice(0, 8).map((c) => ({ engine: ENGINE_NAMES[c.owner.engineId] ?? c.owner.engineId, ...(c.owner.objectPath ? { objectPath: c.owner.objectPath } : {}), ...(c.nodeId ? { nodeId: c.nodeId } : {}), evidence: c.evidence, ...(c.weight !== undefined ? { weight: r3(c.weight) } : {}), why: c.why })),
    ...(reply.ambiguous ? { ambiguous: reply.ambiguous } : {}), ...(reply.unknown ? { unknown: reply.unknown } : {}),
  }
}

/** 엔진마다 AI가 바꿀 수 있나(지금 규칙): 앱 노드는 제안으로(검토·실행 취소), 외부 프로그램 쓰기는 사람만(PK-18 전) */
function capabilityTable(p: Project): EvidenceBundle['capabilities'] {
  const k = executionContract(p)
  return (Object.entries(k.owners) as [EngineId, NodeId[]][]).map(([e, ids]) => {
    const external = e === 'td' || e === 'blender' || e === 'max' || e === 'live' || e === 'midi' || e === 'mic'
    return { engine: ENGINE_NAMES[e], nodes: ids.length, aiMayChange: !external && e !== 'mock', why: external ? '바깥 프로그램 — AI는 읽은 값을 쓸 수 있지만 그쪽으로 보내는 길을 만들거나 바꾸지 않음(외부 쓰기는 사람이, PK-18 거래 뒤). 필요하면 capability 단계로 제안' : e === 'mock' ? '가짜(Mock) 계산 — 바꿀 수는 있지만 실제 생성 구조가 아님' : '앱 노드 — 제안(검토·실행 취소 한 칸)으로 바꿈' }
  })
}

function premisesOf(b: Pick<EvidenceBundle, 'audio' | 'picture'>): string[] {
  const out: string[] = [], a = b.audio, pi = b.picture
  if (a) {
    const label = a.source === 'selection' ? '고른 소리 구간' : `최근 ${a.clock.seconds}초 소리`
    if (a.unknown) out.push(`${label}: 근거 없음 — ${a.unknown}`)
    else if (!a.voices.length || a.voices.every((v) => v.silent)) out.push(`${label}은 무음이에요(모든 목소리가 −80dBFS 아래) — "이 소리"를 바꾸라는 요청이면 지금은 소리가 없다는 사실에서 시작하세요`)
    if (a.voices.some((v) => v.disconnected)) out.push(`${label}: 소리 원천이 끊긴 목소리가 있어요(${a.voices.filter((v) => v.disconnected).map((v) => v.label).join(', ')})`)
    if (a.gaps.length) out.push(`${label}: 기록이 빈 곳 ${a.gaps.length}군데(그 부분의 소리는 모름 — 0이라고 하지 않음)`)
    if (a.clock.device !== 'running') out.push(`소리 장치 상태 ${a.clock.device} — 지금은 소리가 나지 않을 수 있어요`)
    if (a.voices.some((v) => v.measured && v.measured.clipShare > 0)) out.push(`${label}: 잘림(|샘플| ≥ 0.999)이 있는 목소리가 있어요 — 사실일 뿐 고쳐야 한다는 뜻 아님`)
  }
  if (pi) {
    if (pi.frame?.stale) out.push(`고른 그림(${pi.frame.source} 장 ${pi.frame.frameId})이 ${(pi.frame.ageMs / 1000).toFixed(1)}초 전 것이에요(새 장이 안 옴) — 그 그림으로 지금 화면을 판단하지 마세요`)
    if (pi.unknown) out.push(`고른 그림: 근거 없음 — ${pi.unknown}`)
    else if (pi.candidates.length && pi.candidates.every((c) => c.evidence === 'HYPOTHESIS' || c.evidence === 'UNAVAILABLE')) out.push('고른 그림의 원인은 추정뿐이에요(실제로 확인한 주인 없음)')
  }
  return out
}

/** 묶음이 너무 크면(데스크톱 graph 상한 60000자 안에서 describeGraph와 함께) 덜 중요한 것부터 줄인다 — 잘라낸 사실을 notes에 적음 */
export function boundEvidence(b: EvidenceBundle, max = EVIDENCE_MAX_CHARS): EvidenceBundle {
  const size = (x: unknown) => JSON.stringify(x).length
  if (size(b) <= max) return b
  const out: EvidenceBundle = structuredClone(b), cut: string[] = []
  const steps: [string, () => void][] = [
    ['envelope', () => { for (const v of out.audio?.voices ?? []) if (v.measured) v.measured.envelope = v.measured.envelope.filter((_, i) => i % 2 === 0); if (out.audio?.heard) out.audio.heard.envelope = [] }],
    ['ports.reading-only', () => { out.ports = out.ports.map((h) => ({ ...h, in: h.in.map(({ port, domain, from }) => ({ port, domain, ...(from?.length ? { from } : {}) })), out: h.out.map(({ port, domain, to }) => ({ port, domain, ...(to?.length ? { to } : {}) })) })) }],
    ['state.outputs', () => { out.state.outputs = out.state.outputs.slice(0, 6) }],
    ['audio.voices>4', () => { if (out.audio) out.audio.voices = out.audio.voices.slice(0, 4) }],
    ['targets', () => { out.targets = Object.fromEntries(Object.entries(out.targets).slice(0, 6)) }],
    ['ports', () => { out.ports = out.ports.filter((h) => !h.reachesResult || h.law) }],
  ]
  for (const [name, f] of steps) { if (size(out) <= max) break; f(); cut.push(name) }
  if (out.audio) out.audio.notes = [...out.audio.notes, `묶음이 커서 줄임: ${cut.join(', ')}`]
  else out.premises = [...out.premises, `(묶음이 커서 줄임: ${cut.join(', ')})`]
  return out
}

/** 지금 작품 + 고른 것 → AI가 볼 증거 묶음(사람에게도 같은 것을 보임) */
export function evidenceBundle(p: Project, inp: EvidenceInputs = {}): EvidenceBundle {
  const b: EvidenceBundle = {
    about: '앱이 잰 사실과 근거 등급(SOURCE_VERIFIED 코드 확인 · RUNTIME_OBSERVED 실행 중 관찰 · HYPOTHESIS 추정 · UNAVAILABLE 근거 없음). 취향·점수는 없음. premises가 지시와 어긋나면 억지로 맞추지 말고 {"unable": 이유} 또는 {"capability": ...}로 답할 수 있음. ports의 from/to·targets는 실제 연결·결과까지 가는 입력(지어낸 포트 금지)',
    state: { resultT: inp.resultT ?? null, revision: inp.revision ?? null, outputs: [], grade: 'replayed-approx' },
    ports: [], targets: {}, capabilities: capabilityTable(p), premises: [],
  }
  if (inp.audio) {
    const sel = inp.audio.selection ?? recentAudioSelection(p, inp.audio.store, inp.audio.recentSeconds)
    if (sel) b.audio = audioEvidence(sel, inp.audio.store, inp.audio.selection ? 'selection' : 'recent')
  }
  if (inp.pick) b.picture = pictureEvidence(inp.pick.reply, inp.pick.now, inp.pick.staleMs)
  const secs = inp.stateSeconds ?? 2
  if (secs > 0) for (const o of runOutputs(p, secs).outputs.slice(0, 12)) if (o.values.length) b.state.outputs.push({ label: o.label, what: o.what, min: r3(Math.min(...o.values)), max: r3(Math.max(...o.values)), last: r3(o.values[o.values.length - 1]!) })
  b.ports = nodeHints(p)
  for (const h of b.ports) if (!h.reachesResult) for (const o of h.out) { const t = resultTargets(p, h.id, o.port, 4); if (t.length) b.targets[`${h.id}.${o.port}`] = t }
  b.premises = premisesOf(b)
  return boundEvidence(b)
}

/** 사람이 보는 한 줄씩(패널 "AI가 볼 증거") */
export function evidenceLines(b: EvidenceBundle): string[] {
  const out: string[] = []
  if (b.audio) { const a = b.audio, loud = a.voices.filter((v) => !v.silent); out.push(`소리 ${a.source === 'selection' ? '고른 구간' : `최근 ${a.clock.seconds}초`} · 샘플 ${a.clock.startSample}–${a.clock.endSample} @${a.clock.sampleRate}Hz · 목소리 ${a.voices.length}(소리 남 ${loud.length})${a.heard ? ` · 들린 소리 최대 ${a.heard.peak}` : ''}${a.unknown ? ` · 모름: ${a.unknown}` : ''}`) }
  if (b.picture) { const f = b.picture.frame; out.push(`그림 ${f ? `${f.source} 장 ${f.frameId} · ${(f.ageMs / 1000).toFixed(1)}초 전${f.stale ? '(오래됨)' : ''}` : '앱 그림'} · 후보 ${b.picture.candidates.length}${b.picture.unknown ? ` · 모름: ${b.picture.unknown}` : ''}`) }
  out.push(`상태(돌려 본 근사) 출력 ${b.state.outputs.length}개 · 포트 힌트 노드 ${b.ports.length}개 · 결과에 안 닿는 출력 ${Object.keys(b.targets).length}개`)
  for (const pr of b.premises) out.push(`전제 주의 · ${pr}`)
  return out
}

/** 제안이 고른 것(소리 목소리·그림 후보 노드)에 닿는가 — 사실만(문제로 세지 않음: 고른 것과 다른 곳을 바꾸는 것도 정당한 요청일 수 있음) */
export function selectionReachFacts(before: Project, after: Project, b: EvidenceBundle | null | undefined): string[] {
  if (!b) return []
  const targets = [...new Set([...(b.audio?.voices.filter((v) => !v.silent).map((v) => v.nodeId) ?? []), ...(b.picture?.candidates.map((c) => c.nodeId).filter((x): x is string => !!x) ?? [])])].filter((id) => after.composition.nodes[id])
  if (!targets.length) return []
  const c = after.composition
  const changed = c.nodeOrder.filter((id) => { const x = before.composition.nodes[id], y = c.nodes[id]!; return !x || JSON.stringify(x) !== JSON.stringify(y) })
  const newEdges = c.edgeOrder.filter((e) => !before.composition.edges[e]).map((e) => c.edges[e]!.target.nodeId)
  const starts = new Set([...changed, ...newEdges])
  const reach = new Set(starts), q = [...starts]
  while (q.length) { const cur = q.shift()!; for (const e of c.edgeOrder) { const x = c.edges[e]!; if (x.source.nodeId === cur && !reach.has(x.target.nodeId)) { reach.add(x.target.nodeId); q.push(x.target.nodeId) } } }
  return targets.map((id) => `고른 것 ${c.nodes[id]!.label}(${id}): 이 제안이 ${reach.has(id) ? '닿음(그 노드이거나 그 위쪽을 바꿈)' : '닿지 않음 — 고른 것은 그대로'}`)
}

/** 관찰에 증거를 더함: 고른 것에 닿는가(사실) · 묶음의 전제 경고(사실). 문제는 안쪽 관찰·계약에서만 */
export function withEvidence(base: CommandState, inner: Observe, bundle: EvidenceBundle | null | undefined): Observe {
  return (o) => {
    const seen = inner(o)
    if (!bundle) return seen
    const r = executeTransaction(base, o.proposal.transaction)
    const reach = r.ok ? selectionReachFacts(base.document, r.state.document, bundle) : []
    return { ...seen, facts: [...seen.facts, ...reach, ...bundle.premises.map((x) => `전제 주의: ${x}`)] }
  }
}
