/**
 * PK-16 (EPL-01) 가져온 실제 작품(.blend · .toe)에서 찾은 **생성 원리**를 다른 작품에서 쓸 수 있는 능력으로 — 공통 부분.
 *
 * 새 엔진·새 저장소를 만들지 않는다(OPEN-CREATIVE, BUILD_SPEC §15.2 "데이터베이스를 새로 4개 만들지 않는다"):
 *  - 옮긴 원리는 우리 **식 노드**(CW-703 `exprNode`, 사람이 글로 고칠 수 있음)로 작품 B 그래프에 들어간다 — 같은 명령·실행 취소 길.
 *  - 그 들여오기 명령은 기존 **Skill**(skillFromOps, 역할·판·격리 시험·사람만 등록)로 다른 작품 C에 다시 쓸 수 있다.
 *  - 원본 구조 조각은 기존 **외부 조각**(ExternalItem · Closure, tearExternal)으로 라이브러리에 담는다.
 *  - 근거·반례·대안·출처는 `KnowledgeRecord`(§15.2 모양) — 저장 자리는 라이브러리 외부 조각의 칸(요청 PK-16-source-analysis.md (c)).
 *
 * 증거 등급(§15 5, EXTERNAL_PROJECT_PRINCIPLE_LEARNING 2절): SOURCE_VERIFIED(열린 파일 구조에서 읽음) · RUNTIME_OBSERVED(그 프로그램이
 * 계산해 보여 준 값) · EXPERIMENT_SUPPORTED(원본 사본에 개입한 실험 — **지금은 만들지 않음**, 아래 planSourceExperiment) ·
 * RECONSTRUCTED(우리가 다시 쓴 식) · HYPOTHESIS · UNAVAILABLE. 우리 재구성 안의 실험은 원본의 인과를 증명하지 않는다(등급을 올리지 않음).
 */
import type { GraphNode, EffectKind } from '../model/types.ts'
import type { Op, Transaction } from '../model/commands.ts'
import { parseExpr, runExpr } from '../model/expr.ts'
import { exprNode } from './templates.ts'
import { prepare, type Tx, type TxTarget } from './external-transaction.ts'

export type Evidence = 'SOURCE_VERIFIED' | 'RUNTIME_OBSERVED' | 'EXPERIMENT_SUPPORTED' | 'RECONSTRUCTED' | 'HYPOTHESIS' | 'UNAVAILABLE'
/** 'max' = PK-15 요청 6절(.maxpat 파일 분석 — 같은 원리 기록·같은 검사기·같은 식 노드) */
export type SourceApp = 'blender' | 'touchdesigner' | 'max'
export const SOURCE_APPS: readonly SourceApp[] = ['blender', 'touchdesigner', 'max']
const APP_LABEL: Record<SourceApp, { name: string; tag: string }> = { blender: { name: 'Blender', tag: 'from-blender' }, touchdesigner: { name: 'TD', tag: 'from-td' }, max: { name: 'Max', tag: 'from-max' } }

/** 구조에서 찾은 원리 후보 하나(아직 저장·적용 안 함). expr이 없으면 옮기지 못한 것 — 이유는 stops. */
export interface PrincipleCandidate {
  id: string
  app: SourceApp
  /** 'maxpat-chain' · 'gen' = PK-15(.maxpat 상자 사슬 · gen~ 코드) */
  kind: 'driver' | 'gn-chain' | 'feedback' | 'filter' | 'maxpat-chain' | 'gen' | 'keyframes'
  /** 무엇을 계산하나(사람 말) */
  claim: string
  where: { path?: string | null; tree?: string; node?: string; socket?: string; prop?: string; ops?: string[]; /** PK-15: 하위 패치 경로 · 상자 id */ patcher?: string; boxes?: string[] }
  /** 우리 식 언어로 옮긴 계산(없으면 못 옮김) */
  expr?: string
  stops?: string
  translation: 'exact' | 'approximate' | 'none'
  notes: string[]
  /** x·t·prev가 무엇을 뜻하나, 그때 값으로 고정한 것 */
  inputs: { name: string; meaning: string; valueNow?: number }[]
  /** 이 원리의 구조 근거(늘 원본 구조에서 — 인과 주장이 아님) */
  grade: Evidence
  /** 구조에서 같이 보이지만 원인이라 하지 않는 것(같이 움직임 ≠ 원인) */
  alternatives: string[]
}

export interface EvidenceEntry { operation: string; environment: string; grade: Evidence; before?: unknown; after?: unknown; errorMeasure?: number; detail?: string }
/** BUILD_SPEC §15.2 KnowledgeRecord(필드 이름 그대로) + 어디서 왔나 */
export interface KnowledgeRecord {
  principleId: string
  sourceArtifactHash: string | null
  sourceVersion: string | null
  adapterVersion: string
  claim: string
  mathOrAlgorithm: { lang: 'expr'; source: string } | null
  prerequisites: string[]
  applicability: string[]
  evidence: EvidenceEntry[]
  counterexamples: string[]
  alternativeExplanations: string[]
  linkedFragmentIds: string[]
  linkedSkillRevisions: string[]
  linkedGeneratorIds: string[]
  rightsAndLicenses: string
  lastRevalidatedAt: number
  origin: { app: SourceApp; file: string; where: PrincipleCandidate['where']; kind: PrincipleCandidate['kind'] }
}

export interface SourceMeta { app: SourceApp; appVersion: string | null; adapter: string; file: string; sha256: string | null }

export const RIGHTS_NOTE = '원본은 사람이 가져온 작품 — 사용·재배포 권리는 그 사람이 확인(분석 허락 ≠ 재배포 허락). 옮긴 것은 우리 식(원본 코드·바이너리 복제 아님).'

/** 후보 → 기록(아직 저장 아님). 측정이 있으면 함께. 실험 등급(EXPERIMENT_SUPPORTED)은 여기서 절대 만들지 않음. */
export function recordOf(c: PrincipleCandidate, src: SourceMeta, now: number, measured?: Fidelity | null): KnowledgeRecord {
  const env = `${src.app} ${src.appVersion ?? '판 모름'} · ${src.adapter}`
  const evidence: EvidenceEntry[] = [{ operation: 'read-structure', environment: env, grade: c.grade, detail: JSON.stringify(c.where).slice(0, 300) }]
  if (c.expr) evidence.push({ operation: `translate(${c.translation})`, environment: 'app expr', grade: 'RECONSTRUCTED', detail: c.expr })
  if (measured) evidence.push({ operation: 'compare-observed', environment: env, grade: 'RUNTIME_OBSERVED', errorMeasure: measured.rel, detail: `${measured.n}개 관찰 · 최대 오차 ${round(measured.maxAbs)} · 상대 ${round(measured.rel)} → ${measured.grade}` })
  const counter = measured && measured.grade === 'mismatch' ? [`관찰한 값과 맞지 않음(상대 오차 ${round(measured.rel)}) — 번역이나 가정(시간·변수)이 틀렸을 수 있음`] : []
  return {
    principleId: c.id, sourceArtifactHash: src.sha256, sourceVersion: src.appVersion, adapterVersion: src.adapter, claim: c.claim,
    mathOrAlgorithm: c.expr ? { lang: 'expr', source: c.expr } : null,
    prerequisites: c.inputs.map((i) => `${i.name}: ${i.meaning}`), applicability: applicability(c), evidence,
    counterexamples: counter, alternativeExplanations: [...c.alternatives], linkedFragmentIds: [], linkedSkillRevisions: [], linkedGeneratorIds: [],
    rightsAndLicenses: RIGHTS_NOTE, lastRevalidatedAt: now, origin: { app: c.app, file: src.file, where: c.where, kind: c.kind },
  }
}
const round = (v: number) => Math.round(v * 1e4) / 1e4

function applicability(c: PrincipleCandidate): string[] {
  const p = parseExpr(c.expr ?? '0')
  if (!p.ok) return []
  const out = ['값 하나(조절 신호)를 내는 곳 어디든 — 소리·그림·3D·빛 어느 매체의 값으로도(매체 순서 없음)']
  if (p.usesState) out.push('앞 바퀴 값을 기억함(상태) — 결과 바퀴 간격 dt에 따라 다르게 보일 수 있음')
  if (p.usesTime) out.push('결과 시계 t를 씀 — t=0이 원본의 시작 프레임이라고 가정')
  if (p.usesInput) out.push('들어오는 값 x가 필요 — 무엇을 x로 줄지는 사람이 정함')
  return out
}

/** 시험·저장된 기록을 다시 읽을 때(믿지 않는 입력): 모양이 틀리면 버림 */
export function cleanKnowledge(v: unknown): KnowledgeRecord | null {
  if (typeof v !== 'object' || v === null) return null
  const r = v as Record<string, unknown>
  const str = (x: unknown, n: number) => typeof x === 'string' && x.length <= n
  const strs = (x: unknown) => Array.isArray(x) && x.length <= 64 && x.every((s) => str(s, 600))
  if (!str(r.principleId, 200) || !str(r.claim, 400) || !str(r.adapterVersion, 40) || !str(r.rightsAndLicenses, 400) || typeof r.lastRevalidatedAt !== 'number') return null
  if (!(r.sourceArtifactHash === null || (typeof r.sourceArtifactHash === 'string' && /^[0-9a-f]{64}$/.test(r.sourceArtifactHash)))) return null
  if (!['prerequisites', 'applicability', 'counterexamples', 'alternativeExplanations', 'linkedFragmentIds', 'linkedSkillRevisions', 'linkedGeneratorIds'].every((k) => strs(r[k]))) return null
  const m = r.mathOrAlgorithm as { lang?: unknown; source?: unknown } | null
  if (!(m === null || (typeof m === 'object' && m.lang === 'expr' && typeof m.source === 'string' && parseExpr(m.source).ok))) return null
  if (!Array.isArray(r.evidence) || r.evidence.length > 32) return null
  const grades = new Set<Evidence>(['SOURCE_VERIFIED', 'RUNTIME_OBSERVED', 'EXPERIMENT_SUPPORTED', 'RECONSTRUCTED', 'HYPOTHESIS', 'UNAVAILABLE'])
  if (!r.evidence.every((e) => typeof e === 'object' && e !== null && str((e as EvidenceEntry).operation, 80) && grades.has((e as EvidenceEntry).grade))) return null
  // 실험 등급은 실험 기록(operation 'experiment:…')이 있을 때만 — 손으로 고친 파일이 등급을 올리지 못하게
  if (r.evidence.some((e) => (e as EvidenceEntry).grade === 'EXPERIMENT_SUPPORTED' && !(e as EvidenceEntry).operation.startsWith('experiment:'))) return null
  // 출처: 어느 프로그램·어느 파일·어느 종류 — 노드 이름표가 이것으로 정해지므로 모르는 값은 버림
  const o = r.origin as { app?: unknown; file?: unknown; kind?: unknown; where?: unknown } | undefined
  if (typeof o !== 'object' || o === null || !SOURCE_APPS.includes(o.app as SourceApp) || !str(o.file, 1024) || !str(o.kind, 40) || typeof o.where !== 'object' || o.where === null) return null
  return JSON.parse(JSON.stringify(r)) as KnowledgeRecord
}

// ---------------------------------------------------------------- 작품 B에 쓰기(우리 식 노드 — 사람이 고칠 수 있음)
export function principleNode(rec: KnowledgeRecord, id: string): GraphNode | { error: string } {
  if (!rec.mathOrAlgorithm) return { error: '옮긴 식이 없어요(이 원리는 구조 설명만 있음)' }
  const p = parseExpr(rec.mathOrAlgorithm.source)
  if (!p.ok) return { error: `식이 우리 식 언어에 맞지 않아요: ${p.error}` }
  const n = exprNode(id, rec.mathOrAlgorithm.source)
  const effects: EffectKind[] = [...(p.usesState ? ['stateful' as const] : []), ...(p.usesTime ? ['reads-time' as const] : [])]
  n.effects = effects.length ? effects : ['pure']
  const app = APP_LABEL[rec.origin.app]
  if (!app) return { error: '어느 프로그램에서 온 원리인지 모르는 기록이에요' }
  n.label = `${app.name} 원리: ${rec.claim}`.slice(0, 120)
  n.tags = [app.tag, 'principle', `principle:${rec.principleId}`.slice(0, 120)]
  return n
}

/** 작품에 원리를 넣는 한 트랜잭션(실행 취소 한 칸). 원본(Blender·TD)은 건드리지 않음. */
export function applyPrinciple(rec: KnowledgeRecord, opts: { nodeId: string; position?: { x: number; y: number }; connectTo?: { nodeId: string; portId: string } }): Transaction | { error: string } {
  const n = principleNode(rec, opts.nodeId)
  if ('error' in n) return n
  const ops: Op[] = [{ type: 'node.add', args: { node: n, position: opts.position ?? { x: 40, y: 1100 } } }]
  if (opts.connectTo) ops.push({ type: 'edge.connect', args: { edge: { id: `edge-${opts.nodeId}`, source: { nodeId: opts.nodeId, portId: 'out' }, target: opts.connectTo } } } as Op)
  return { id: `principle-${opts.nodeId}`, label: `원리 들여오기: ${rec.claim}`.slice(0, 120), origin: 'user', ops }
}

// ---------------------------------------------------------------- 관찰과 비교(충실도 — 같은지는 측정으로만, TRAJ-01)
export interface Fidelity { n: number; maxAbs: number; rel: number; grade: 'exact' | 'approximate' | 'mismatch' | 'unverified' }
/** 관찰 [{t, x?, value}]를 우리 식으로 다시 계산해 비교. 상태 식이면 시간 순서대로 이어서(dt = 관찰 간격). */
export function compareObserved(expr: string, obs: readonly { t: number; x?: number; value: number }[], tol = { exact: 1e-4, approx: 0.15 }): Fidelity {
  const p = parseExpr(expr)
  if (!p.ok || obs.length === 0) return { n: 0, maxAbs: 0, rel: 0, grade: 'unverified' }
  const vars = new Float64Array(p.names.length)
  let prev = 0, px = 0, last = obs[0]!.t, maxAbs = 0, lo = Infinity, hi = -Infinity
  for (const o of obs) {
    const dt = Math.max(0, o.t - last)
    const r = runExpr(expr, o.x ?? 0, o.t, prev, px, dt, vars)
    maxAbs = Math.max(maxAbs, Math.abs(r.value - o.value))
    lo = Math.min(lo, o.value); hi = Math.max(hi, o.value)
    prev = r.value; px = o.x ?? 0; last = o.t
  }
  const span = Math.max(hi - lo, Math.abs(hi), 1e-9)
  const rel = maxAbs / span
  return { n: obs.length, maxAbs, rel, grade: maxAbs <= tol.exact * Math.max(1, span) ? 'exact' : rel <= tol.approx ? 'approximate' : 'mismatch' }
}

/**
 * 우리 재구성 안의 개입(시간 멈추기·입력 0) — 출력이 그것에 기대는지 **우리 식 안에서** 보여 줄 뿐, 원본의 원인 증명이 아니다
 * (그래서 등급은 RECONSTRUCTED 그대로, operation 'reconstruction-experiment').
 */
export function reconstructionAblation(expr: string, cut: 'time' | 'input', at: readonly number[], x = 1): EvidenceEntry {
  const run = (t: number, xi: number) => runExpr(expr, xi, t).value
  const diffs = at.map((t) => Math.abs((cut === 'time' ? run(t, x) - run(at[0]!, x) : run(t, x) - run(t, 0))))
  const moved = Math.max(0, ...diffs)
  return { operation: 'reconstruction-experiment', environment: 'app expr', grade: 'RECONSTRUCTED', before: 'as translated', after: cut === 'time' ? 't 고정' : 'x = 0', errorMeasure: moved,
    detail: moved > 1e-9 ? `우리 식에서 ${cut === 'time' ? '시간' : '입력'}을 막으면 출력이 바뀜(최대 ${round(moved)}) — 원본 인과의 증명은 아님` : `우리 식은 ${cut === 'time' ? '시간' : '입력'}에 기대지 않음` }
}

// ---------------------------------------------------------------- 원본 보호: 분석 사본 확인(REAL-APP-INSTALL-01 "시험용 사본")
/** 데스크톱 desktop/source-intake.cjs가 만든 기록(원본 옆 사본, PK16-Q2). id·app·size·originalUnchanged는 데스크톱 기록에만 있음 */
export interface IntakeRecord { originalPath: string; originalSha256: string; copyPath: string; copySha256: string; copiedAt: number; id?: string; app?: SourceApp; size?: number; originalUnchanged?: boolean }
export type IntakeStatus = 'copy-verified' | 'original-open' | 'unknown-origin' | 'copy-mismatch' | 'original-changed' | 'copy-changed' | 'copy-unsaved-edits'
export interface IntakeVerdict { status: IntakeStatus; writesAllowed: false; notes: string[]; /** 열린 파일의 디스크 지문을 데스크톱이 다시 재서 사본 지문과 같았나(경로만 맞은 것과 구별) */ fingerprint: boolean }
const samePath = (a: string, b: string) => a.replace(/\\/g, '/').toLowerCase() === b.replace(/\\/g, '/').toLowerCase()
/**
 * 열린 파일이 사람이 가져온 원본의 사본인가. originalShaNow = 분석 뒤 데스크톱이 다시 잰 원본 해시, openSha = 열린 파일(디스크)의 지금 해시
 * (없으면 그 확인은 안 함 → fingerprint false). unsaved = 그 프로그램이 "저장 안 한 변경 있음"이라고 말함(Blender file.dirty — 디스크 지문이 같아도
 * 읽은 구조는 바뀐 장면). 'copy-verified' + fingerprint일 때만 원본 지문을 원리 기록에 붙인다(intakeSha).
 */
export function checkIntake(intake: IntakeRecord | null, openPath: string, originalShaNow?: string | null, openSha?: string | null, opts: { unsaved?: boolean } = {}): IntakeVerdict {
  const notes: string[] = ['이 분석은 읽기만 — 원본·사본 어느 것도 바꾸지 않음(쓰기는 PK-18 거래 + 사람 승인 뒤, 지금은 꺼 둠)']
  const no = (status: IntakeStatus, why: string): IntakeVerdict => ({ status, writesAllowed: false, notes: [...notes, why], fingerprint: false })
  if (!intake) return no('unknown-origin', '어느 원본의 사본인지 기록이 없음 — 원본 해시를 모름(sourceArtifactHash null)')
  if (intake.originalUnchanged === false) return no('original-changed', '복사하는 사이 원본이 바뀌었음 — 이 사본은 믿을 수 없어요(원본을 다시 골라 새 사본을)')
  if (originalShaNow && originalShaNow !== intake.originalSha256) return no('original-changed', '사본을 만든 뒤 원본 파일이 바뀜(누가 고침?) — 이 분석은 옛 원본 기준')
  if (intake.copySha256 !== intake.originalSha256) return no('copy-mismatch', '사본 해시가 원본과 다름 — 복사가 잘못됨')
  if (samePath(openPath, intake.originalPath)) return no('original-open', '원본 파일이 그대로 열려 있음 — 사본을 열어 주세요(읽기는 됐지만 실험은 사본에서만)')
  if (!samePath(openPath, intake.copyPath)) return no('unknown-origin', '열린 파일이 기록한 사본이 아님')
  if (openSha && openSha !== intake.copySha256) return no('copy-changed', '사본이 만든 뒤 바뀜(그 프로그램에서 저장했나?) — 이 분석은 원본 그대로가 아니라서 원본 지문을 붙이지 않음')
  if (opts.unsaved) return no('copy-unsaved-edits', '열린 사본에 저장 안 한 변경이 있음 — 디스크의 사본은 원본과 같지만 읽은 구조는 바뀐 장면이라 원본 지문을 붙이지 않음')
  if (!openSha) return { status: 'copy-verified', writesAllowed: false, notes: [...notes, '경로만 맞음 — 열린 파일의 지금 지문은 재지 않아 원본 지문을 붙이지 않음'], fingerprint: false }
  return { status: 'copy-verified', writesAllowed: false, notes: [...notes, '열린 파일 지문 = 사본 지문 = 원본 지문'], fingerprint: true }
}

/** 원리 기록에 붙일 원본 지문: 사본임이 **지문으로** 확인됐을 때만(아니면 null — 지어내지 않음) */
export function intakeSha(intake: IntakeRecord | null, verdict: IntakeVerdict): string | null {
  return intake && verdict.status === 'copy-verified' && verdict.fingerprint ? intake.originalSha256 : null
}

/** 데스크톱이 준 기록 목록 확인(믿지 않는 입력과 같게) — 모양이 맞는 것만, 최대 50 */
export function cleanIntakes(v: unknown): IntakeRecord[] {
  if (!Array.isArray(v)) return []
  const hex = (x: unknown): x is string => typeof x === 'string' && /^[0-9a-f]{64}$/.test(x)
  const str = (x: unknown): x is string => typeof x === 'string' && x.length > 0 && x.length <= 1024
  return v.filter((r): r is IntakeRecord => typeof r === 'object' && r !== null && str((r as IntakeRecord).originalPath) && str((r as IntakeRecord).copyPath)
    && hex((r as IntakeRecord).originalSha256) && hex((r as IntakeRecord).copySha256) && Number.isFinite((r as IntakeRecord).copiedAt)
    && ((r as IntakeRecord).app === undefined || SOURCE_APPS.includes((r as IntakeRecord).app!))
    && ((r as IntakeRecord).id === undefined || (typeof (r as IntakeRecord).id === 'string' && (r as IntakeRecord).id!.length <= 64))).slice(-50)
}

/** 열린 파일 경로로 데스크톱 기록 중 그 사본(없으면 그 원본)을 찾음 — 같은 프로그램 것만, 최근 것 먼저. 없으면 null(짐작하지 않음) */
export function findIntake(intakes: readonly IntakeRecord[], openPath: string | null, app: SourceApp): IntakeRecord | null {
  if (!openPath) return null
  const mine = intakes.filter((r) => !r.app || r.app === app).slice().sort((a, b) => b.copiedAt - a.copiedAt)
  return mine.find((r) => samePath(openPath, r.copyPath)) ?? mine.find((r) => samePath(openPath, r.originalPath)) ?? null
}

// ---------------------------------------------------------------- 원본 사본에 개입하는 실험: 설계만, 지금은 꺼 둠
/** PK-18 거래 + 사람 승인 뒤에만(사용자 결정 거리). 이 값을 바꾸는 것은 총괄·사용자 몫. */
export const EPL_SOURCE_EXPERIMENTS = false
export interface ExperimentPlan { tx: Tx; enabled: false; why: string[] }
/** 사본의 값 하나를 바꿔 출력 차이를 보는 실험의 거래 계획(보내지 않음). 대상은 늘 사본(kind 'copy') — 원본 파일이 아님. */
export function planSourceExperiment(engine: 'blender' | 'td', copyRef: string, change: { path: string; par: string; before: unknown; after: unknown }, id: string, at: number): ExperimentPlan {
  const target: TxTarget = { engine, kind: 'copy', ref: copyRef }
  const tx = prepare(id, target, [{ path: change.path, par: change.par, expect: change.before }], [{ path: change.path, par: change.par, before: change.before, after: change.after }], at)
  return { tx, enabled: false, why: ['원본 사본에 쓰는 실험은 PK-18 외부 쓰기 거래가 실기기에서 검증되고 사용자가 켜기로 정한 뒤에만(EPL_SOURCE_EXPERIMENTS = false)', '되돌리기: 같은 거래의 CAS 되돌리기(우리 값 그대로일 때만)'] }
}
