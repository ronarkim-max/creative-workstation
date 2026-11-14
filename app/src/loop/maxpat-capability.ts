/**
 * PK-15 (BUILD_SPEC §15 6~8단계 · §12.1 Fragment · §15.2 KnowledgeRecord · §16 거래) — 읽은 `.maxpat`을 **다른 작품에 쓸 수 있는 능력**으로.
 * 새 엔진·새 저장소를 만들지 않는다(OPEN-CREATIVE · §15.2 "데이터베이스를 새로 4개 만들지 않는다"):
 *  - 조각(MaxpatFragment): 고른 상자들의 실제 구조 그대로(글·인자·@속성·자리·하위 패치·gen 코드·저장된 상태) + 경계(밖에서 들어오던 입구·
 *    밖으로 나가던 출구·이름 길·상태·고리·필요 파일) + 출처(파일 SHA-256·Max 판·상자 id) + 담은 것/못 담은 것. §12.1 CreativeFragment 모양을 따름.
 *    라이브러리에 담는 일은 기존 라이브러리(외부 조각 자리)로 — 요청 PK-15-library(총괄·D2 승인 전에는 메모리에만).
 *  - 원리(KnowledgeRecord §15.2): PK-16과 **같은 기록 모양**(`blend-toe-knowledge.ts` KnowledgeRecord · cleanKnowledge · RIGHTS_NOTE)을 쓴다 —
 *    다른 점은 출처 칸 하나(origin.app 'max', 요청 PK-15-maxpat 6절: SourceApp에 'max'를 더하면 이 별칭이 그 모양 그대로가 됨).
 *  - 붙일 때 상태(STATE-DEFAULT-01, PK-10 `PORT_STATE_DEFAULT` = 'captured'): .maxpat의 "뜯은 순간"은 저장된 파일 상태다 —
 *    gen~ 상자의 @Param 값 · preset 칸(조각 밖 preset 상자에 있던 그 상자들의 값) · parameter 처음 값. 기본은 그것을 담아 붙이고, 'fresh'면 코드 기본값·처음부터.
 *  - 분석 사본(PK16-Q1·Q2·Q3, 2026-11-09 13:59): 사본은 원본과 같은 폴더(데스크톱 source-intake, 요청 1절) · 앱이 Max에서 사본을 열지 않음(사람이 엶 —
 *    열린 패치가 그 사본인지는 PK-16 checkIntake로) · 사본에 개입하는 실험은 PK-18 실기기 T1~T6 전까지 꺼 둠(`EPL_SOURCE_EXPERIMENTS` 공용 값).
 *  - 다른 작품 B에 쓰기: ① 옮긴 식을 우리 식 노드로(기존 exprNode — 소리·그림·3D 어느 입력에든 이음) ② gen 코드를 우리 식 소리로(expr-voice)
 *    ③ Max에 다시: 조각을 **새** .maxpat 글로(입구·출구 상자를 달아 다른 Max 작품에 추상화로 넣을 수 있게 — 원본은 안 건드림).
 *    ①②는 Op[]만 만들어 돌려준다 — 넣기는 부르는 쪽이 한 거래(실행 취소 한 칸)로.
 *  - 원본 .maxpat 고치기: PK-18 거래 계약(user-file = 사람 승인 + 사본 먼저)으로만 계획할 수 있고 **지금은 켜지 않음**(MAXPAT_WRITE_ENABLED=false).
 */
import type { Op } from '../model/commands.ts'
import type { Project } from '../model/types.ts'
import { prepare, type Tx } from './external-transaction.ts'
import { EPL_SOURCE_EXPERIMENTS, RIGHTS_NOTE, checkIntake, cleanKnowledge, type EvidenceEntry, type IntakeRecord, type IntakeStatus, type KnowledgeRecord } from './blend-toe-knowledge.ts'
import { MAX_KNOWLEDGE } from './external-fragment.ts'
import { PORT_STATE_DEFAULT } from './port-state.ts'
import { exprVoiceNode } from './expr-voice.ts'
import { exprNode } from './templates.ts'
import { analyzeMaxpat, compareRuntime, locate, type CodeAsset, type Dependency, type Fact, type Grade, type Loop, type MaxpatAnalysis, type RuntimeCompare, type StateNeed, type StoredState } from './maxpat-analyze.ts'
import { genCapturedParams, genToExpr, type GenTranslation, type MaxpatRule, type RuleComparison } from './maxpat-rule.ts'
import type { TdStructure } from './td-structure.ts'
import { MAXPAT_ADAPTER, allBoxes, parseMaxpat, type MaxBox, type MaxLine, type MaxPatcher } from './maxpat-source.ts'

/** 원본 .maxpat 쓰기(패치 고치기·저장) — PK-18 real-app + 사용자 결정 전에는 false 그대로. 이 값을 바꾸는 것은 사용자 승인 대상. */
export const MAXPAT_WRITE_ENABLED = false

/** 읽기 한 번: 글 → 구조 → 분석. 원본 글은 바꾸지 않는다(시험이 SHA-256로 확인). */
export function intakeMaxpat(text: string, name: string, bundle: Record<string, string> = {}): { ok: true; analysis: MaxpatAnalysis } | { ok: false; error: string } {
  const r = parseMaxpat(text, name)
  return r.ok ? { ok: true, analysis: analyzeMaxpat(r.source, bundle) } : r
}

export interface FragmentPort { box: string; port: number; other: string; otherText: string }
export interface MaxpatFragment {
  id: string
  kind: 'maxpat-fragment'
  originProject: string
  originHash: string
  sourceVersion: string | null
  adapterVersion: string
  selection: { patcher: string; boxes: string[]; output: string }
  /** 실제 구조 그대로(상자 = 하위 패치까지 통째로, 연결 = 둘 다 고른 상자 안인 것) */
  executableGraph: { boxes: MaxBox[]; lines: MaxLine[] }
  codeAssets: CodeAsset[]
  /**
   * slots: 담은 저장 상태 · carriers: 조각 밖에 있던 preset 상자를 **그 상자 그대로**(preset_data는 조각 안 상자의 묶음만 남김) — 새 패치로 낼 때
   * 담은 상태를 함께 옮기려고(STATE-DEFAULT-01). 지어낸 값 없음(파일의 묶음 그대로).
   */
  captureState: { slots: StoredState[]; carriers: MaxBox[]; fidelity: string }
  boundary: {
    inputs: FragmentPort[]
    outputs: FragmentPort[]
    buses: { name: string; domain: string; side: 'send' | 'receive'; outside: string[] }[]
    resources: Dependency[]
    state: StateNeed[]
    loops: Loop[]
    cutPolicy: 'explicit-selection'
  }
  provenance: { file: string; sha256: string; patcher: string; boxIds: string[]; tornAt: number }[]
  fidelity: { captured: string[]; missing: string[]; unknown: string[] }
}

/** preset_data 한 칸의 data([n, id, …]가 이어짐)에서 keepIds 상자의 묶음만 그대로 남김. 모양이 다르면 [](읽은 척하지 않음). */
function presetChunks(data: unknown, keepIds: ReadonlySet<string>): unknown[] {
  if (!Array.isArray(data)) return []
  const out: unknown[] = []
  for (let i = 0; i < data.length;) {
    const n = data[i]
    if (typeof n !== 'number' || !Number.isInteger(n) || n < 4 || i + n > data.length) return []
    if (keepIds.has(String(data[i + 1]))) out.push(...structuredClone(data.slice(i, i + n)))
    i += n
  }
  return out
}

const inside = (path: string, keep: ReadonlySet<string>) => [...keep].some((k) => path === k || path.startsWith(`${k}/`))

/** 한 패치 안에서 고른 상자들을 조각으로(고른 하위 패치 상자는 안쪽까지 통째로). 원본 분석은 바꾸지 않는다(복사본). */
export function tearMaxpat(a: MaxpatAnalysis, patcherPath: string, include: readonly string[], output: string, opts: { id: string; now: number }): MaxpatFragment {
  const p: MaxPatcher | null | undefined = patcherPath === '/' ? a.source.root : locate(a.source.root, patcherPath)?.box.sub
  if (!p) throw new Error(`${patcherPath}: 그런 패치가 없어요`)
  const keep = new Set(include)
  if (!keep.has(output)) keep.add(output)
  const byPath = new Map(p.boxes.map((b) => [b.path, b])), byId = new Map(p.boxes.map((b) => [b.id, b]))
  for (const k of keep) if (!byPath.has(k)) throw new Error(`${k}: 이 패치(${patcherPath})의 상자가 아니에요 — 조각은 한 패치 안에서 고름(하위 패치는 그 상자를 고르면 통째로)`)
  const boxes = p.boxes.filter((b) => keep.has(b.path)).map((b) => structuredClone(b))
  const lines: MaxLine[] = [], inputs: FragmentPort[] = [], outputs: FragmentPort[] = []
  for (const l of p.lines) {
    const s = byId.get(l.from.box)!, d = byId.get(l.to.box)!, si = keep.has(s.path), di = keep.has(d.path)
    if (si && di) lines.push(structuredClone(l))
    else if (di) inputs.push({ box: d.path, port: l.to.port, other: s.path, otherText: s.text ?? s.maxclass })
    else if (si) outputs.push({ box: s.path, port: l.from.port, other: d.path, otherText: d.text ?? d.maxclass })
  }
  const buses = a.buses.flatMap((u) => {
    const sIn = u.senders.filter((x) => inside(x, keep)), rIn = u.receivers.filter((x) => inside(x, keep))
    const out: MaxpatFragment['boundary']['buses'] = []
    if (rIn.length) { const o = u.senders.filter((x) => !inside(x, keep)); if (o.length || !u.senders.length) out.push({ name: u.name, domain: u.domain, side: 'receive', outside: o }) }
    if (sIn.length) { const o = u.receivers.filter((x) => !inside(x, keep)); if (o.length || !u.receivers.length) out.push({ name: u.name, domain: u.domain, side: 'send', outside: o }) }
    return out
  })
  const resources = a.deps.filter((d) => inside(d.at, keep))
  const state = a.state.filter((s) => inside(s.at, keep))
  const loops = a.loops.filter((l) => l.boxes.some((b) => inside(b, keep)))
  const codeAssets = a.code.filter((c) => inside(c.at, keep)).map((c) => ({ ...c }))
  const slots = a.stored.map((s) => ({ ...s, values: s.values.filter((v) => inside(v.box, keep)) })).filter((s) => s.values.length || inside(s.at, keep))
  const keepIds = new Set(p.boxes.filter((b) => keep.has(b.path)).map((b) => b.id))
  const carriers = [...new Set(slots.filter((s) => s.kind === 'preset' && !inside(s.at, keep) && s.values.length).map((s) => s.at))].flatMap((at) => {
    const pb = byPath.get(at)
    if (!pb || !Array.isArray(pb.extra.preset_data)) return []
    const data = (pb.extra.preset_data as unknown[]).map((slot) => {
      const o = slot as { number?: unknown; data?: unknown }
      return { ...structuredClone(o), data: presetChunks(o.data, keepIds) }
    }).filter((o) => Array.isArray(o.data) && o.data.length)
    if (!data.length) return []
    const c = structuredClone(pb); c.extra = { ...c.extra, preset_data: data }
    return [c]
  })
  const subs = boxes.filter((b) => b.sub).length
  const deep = allBoxes({ path: patcherPath, classnamespace: 'box', boxes, lines, extra: {} }).length
  const captured = [`상자 ${boxes.length}개(글·인자·@속성·자리 그대로)${deep > boxes.length ? ` + 하위 패치 안 ${deep - boxes.length}개` : ''}`, `안쪽 연결 ${lines.length}개(몇 번째 출구 → 몇 번째 입구까지)`,
    ...(subs ? [`하위 패치 ${subs}개 통째로`] : []), ...(codeAssets.length ? [`코드 ${codeAssets.length}개(${codeAssets.map((c) => c.lang).join('·')} 글 그대로)`] : []), ...(slots.length ? [`저장된 상태 ${slots.length}개(preset·처음 값)`] : [])]
  const missing = ['실행 중 값(UI 상자의 지금 값 · counter의 지금 수 · 버퍼 내용 · gen History의 지금 값) — 파일에는 없음, 꽂으면 처음부터',
    ...resources.filter((d) => d.status === 'missing').map((d) => `${d.name} — 같이 받지 않음(꽂는 곳에 있어야 함)`)]
  const unknown = [...resources.filter((d) => d.status === 'unknown').map((d) => `${d.name}: ${d.detail}`),
    ...buses.map((u) => `${u.side === 'receive' ? '받는' : '보내는'} 이름 길 ${u.name} — ${u.outside.length ? `조각 밖 ${u.outside.length}곳과 이어짐` : '이 파일 밖과 이어질 수 있음'}`)]
  const av = a.source.appversion
  return {
    id: opts.id, kind: 'maxpat-fragment', originProject: a.source.name, originHash: a.source.sha256, sourceVersion: av ? `Max ${av.major}.${av.minor}.${av.revision}` : null, adapterVersion: MAXPAT_ADAPTER,
    selection: { patcher: patcherPath, boxes: [...keep], output },
    executableGraph: { boxes, lines }, codeAssets,
    captureState: { slots, carriers, fidelity: slots.length ? `파일에 저장된 상태(preset·처음 값·gen~ @Param)만 — 실행 중 상태 아님${carriers.length ? ` · 조각 밖 preset 상자 ${carriers.length}개는 그 상자들의 칸만 남겨 함께 담음` : ''}` : '저장된 상태 없음' },
    boundary: { inputs, outputs, buses, resources, state, loops, cutPolicy: 'explicit-selection' },
    provenance: [{ file: a.source.name, sha256: a.source.sha256, patcher: patcherPath, boxIds: boxes.map((b) => b.id), tornAt: opts.now }],
    fidelity: { captured, missing, unknown },
  }
}

/**
 * §15.2 KnowledgeRecord — PK-16과 같은 모양(blend-toe-knowledge KnowledgeRecord). 출처 칸만 Max(요청 6절이 들어가면 이 별칭은 KnowledgeRecord 그 자체).
 * 등급 규칙도 같음: 우리 Max 뜻 모형 위 비교·빼 보기는 RECONSTRUCTED(operation 'reconstruction-…') — 원본 인과의 증명이 아님.
 * EXPERIMENT_SUPPORTED는 여기서 절대 만들지 않음(사본 실험 꺼 둠, PK16-Q3). 실제 Max 값 비교는 실기기 전이라 UNAVAILABLE.
 */
export interface MaxpatOrigin { app: 'max'; file: string; where: { path: string; patcher: string; boxes: string[] }; kind: 'maxpat-chain' | 'gen' }
export type MaxpatKnowledge = Omit<KnowledgeRecord, 'origin'> & { origin: MaxpatOrigin }
const cut = (v: string, n: number) => (v.length > n ? `${v.slice(0, n - 1)}…` : v)
const chainText = (rule: MaxpatRule) => rule.steps.map((s) => s.text).join(' → ')
const ce = (c: { input: number; max: number; ours: number }) => cut(`입력 ${c.input}: Max 뜻 모형 ${c.max} · 옮긴 식 ${c.ours}`, 600)
const needs = (f: MaxpatFragment) => f.boundary.resources.filter((d) => d.status !== 'embedded' && d.status !== 'provided').map((d) => cut(`${d.name}(${d.status})`, 600)).slice(0, 64)
const realMaxPending = (what: string): EvidenceEntry => ({ operation: 'compare-observed', environment: '실제 Max(실기기 R2·R5 대기)', grade: 'UNAVAILABLE', detail: what })

export function maxpatKnowledge(a: MaxpatAnalysis, f: MaxpatFragment, rule: MaxpatRule, cmp: RuleComparison | null, now: number, alt: { rule: MaxpatRule; cmp: RuleComparison } | null = null): MaxpatKnowledge {
  const env = `${MAXPAT_ADAPTER} · ${a.source.name} sha256 ${a.source.sha256.slice(0, 12)}`
  const evidence: EvidenceEntry[] = [
    { operation: 'read-structure', environment: env, grade: 'SOURCE_VERIFIED', detail: cut(`사슬 ${chainText(rule)} (입구 번호까지 파일의 선)`, 300) },
    { operation: `translate(${rule.mode})`, environment: 'app expr', grade: 'RECONSTRUCTED', before: cut(chainText(rule), 300), after: rule.source, detail: '입구 번호·Max 정수 계산 규칙 적용' },
  ]
  if (cmp) evidence.push({ operation: 'reconstruction-compare', environment: 'maxpat-rule.ts Max 뜻 모형 — 실제 Max 아님', grade: cmp.grade, errorMeasure: cmp.maxAbsDiff, detail: cut(cmp.says, 300) })
  evidence.push(realMaxPending('같은 입력 100개를 실제 Max에서 재기 — 아직 안 함'))
  const last = rule.steps.at(-1)
  return {
    principleId: `max-${a.source.sha256.slice(0, 8)}-${last?.path.replace(/\W+/g, '_') ?? 'x'}`,
    sourceArtifactHash: a.source.sha256, sourceVersion: f.sourceVersion, adapterVersion: MAXPAT_ADAPTER,
    claim: cut(`${rule.input.label}(${rule.input.int ? '정수' : '실수'}) → ${chainText(rule)} 의 출력 = ${rule.source}`, 400),
    mathOrAlgorithm: { lang: 'expr', source: rule.source },
    prerequisites: [cut(`x: ${rule.input.label}에서 오던 값(${rule.input.int ? '정수' : '실수'})`, 600), ...needs(f)].slice(0, 64),
    applicability: ['값 하나 → 값 하나(조절 속도, 상태 없음) — 소리·그림·3D·빛 어느 매체의 값으로도(매체 순서 없음)', ...(rule.notes ?? []).map((n) => cut(n, 600))].slice(0, 64),
    evidence,
    counterexamples: (cmp?.counterexamples ?? []).map(ce),
    alternativeExplanations: alt ? [cut(`${alt.rule.mode === 'float' ? '실수로 계산하는 변형' : '다른 옮기기'}: ${alt.rule.source} — ${alt.cmp.says}`, 600)] : [],
    linkedFragmentIds: [f.id], linkedSkillRevisions: [], linkedGeneratorIds: [],
    rightsAndLicenses: RIGHTS_NOTE, lastRevalidatedAt: now,
    origin: { app: 'max', file: a.source.name, where: { path: last?.path ?? f.selection.output, patcher: f.selection.patcher, boxes: rule.steps.map((s) => s.path).slice(0, 64) }, kind: 'maxpat-chain' },
  }
}

/** gen~ 목소리 원리(샘플마다 우리 식 소리). 같은 기록 모양 · 렌더 비교가 있으면 그 측정(우리 렌더 대 손으로 쓴 gen 뜻 — RECONSTRUCTED). */
export function genKnowledge(a: MaxpatAnalysis, f: MaxpatFragment, genPath: string, gen: GenTranslation, now: number): MaxpatKnowledge {
  const code = a.code.find((c) => c.lang === 'genexpr' && (c.at === genPath || c.at.startsWith(`${genPath}/`)))
  return {
    principleId: `max-${a.source.sha256.slice(0, 8)}-${genPath.replace(/\W+/g, '_')}-gen`,
    sourceArtifactHash: a.source.sha256, sourceVersion: f.sourceVersion, adapterVersion: MAXPAT_ADAPTER,
    claim: cut(`gen~(${genPath}) 샘플마다: ${gen.histories.length ? `기억 ${gen.histories.join('·')} · ` : ''}${gen.params.map((q) => `${q.name}=${q.value}`).join(' ')}`, 400),
    mathOrAlgorithm: { lang: 'expr', source: gen.source },
    prerequisites: ['x: in1이던 값(우리 쪽은 조절 입력 — 소리 신호가 아님)', ...needs(f)].slice(0, 64),
    applicability: ['샘플마다 도는 소리(우리 식 소리) — 다른 작품의 결과 소리에, 또는 그 출력을 다른 매체의 값으로', ...gen.notes.map((n) => cut(n, 600))].slice(0, 64),
    evidence: [
      { operation: 'read-structure', environment: `${MAXPAT_ADAPTER} · ${a.source.name}`, grade: 'SOURCE_VERIFIED', detail: cut(`gen~ codebox 글 ${code?.code?.split('\n').length ?? '?'}줄 그대로`, 300) },
      { operation: 'translate(gen-subset)', environment: 'app expr-voice', grade: gen.grade, after: gen.source },
      realMaxPending('Max에서 녹음한 그 목소리와 샘플 비교 — 아직 안 함'),
    ],
    counterexamples: [], alternativeExplanations: [],
    linkedFragmentIds: [f.id], linkedSkillRevisions: [], linkedGeneratorIds: [],
    rightsAndLicenses: RIGHTS_NOTE, lastRevalidatedAt: now,
    origin: { app: 'max', file: a.source.name, where: { path: genPath, patcher: f.selection.patcher, boxes: [genPath] }, kind: 'gen' },
  }
}

/** 저장된 원리 기록을 다시 읽음(믿지 않는 입력): PK-16 cleanKnowledge 그대로 + 출처가 Max 모양인지. 틀리면 버림. */
export function readMaxpatKnowledge(v: unknown): MaxpatKnowledge | null {
  const k = cleanKnowledge(v) as unknown as MaxpatKnowledge | null
  const o = k?.origin as Partial<MaxpatOrigin> | undefined
  if (!k || !o || o.app !== 'max' || typeof o.file !== 'string' || (o.kind !== 'maxpat-chain' && o.kind !== 'gen') || !o.where || typeof o.where.path !== 'string') return null
  return k
}

/**
 * gen~ 상자 → 우리 식 소리. state(STATE-DEFAULT-01 · PK-10 PORT_STATE_DEFAULT): 'captured'(기본) = gen~ 상자에 저장된 @Param 값에서 시작 ·
 * 'fresh' = 코드의 기본값. 사람이 고르는 값(숨기지 않음 — 노트에 둘 다).
 */
export function genFromBox(a: MaxpatAnalysis, genPath: string, state: 'fresh' | 'captured' = PORT_STATE_DEFAULT): GenTranslation | { error: string } {
  const b = locate(a.source.root, genPath)?.box
  if (!b || b.cls !== 'gen~') return { error: `${genPath}: gen~ 상자가 아니에요` }
  const code = a.code.find((c) => c.lang === 'genexpr' && c.at.startsWith(`${genPath}/`))
  if (!code?.code) return { error: `${genPath}: 이 gen~ 안에 codebox 글이 없어요(@gen 파일이면 같이 받아야 함)` }
  return genToExpr(code.code, state === 'captured' ? genCapturedParams(b) : {})
}

/** PK-17 요청 (5): 원리 기록(maxpatKnowledge/genKnowledge의 principleId)을 넘기면 도구가 그 기록의 등급을 그대로 옮길 수 있게 표시 — 없으면 예전과 같음 */
const principleTag = (id?: string): string[] => (id ? [`principle:${id}`.slice(0, 120)] : [])
/** 옮긴 식 → 다른 작품 B의 노드(기존 exprNode). from/to를 주면 연결까지. 넣기(거래)는 부르는 쪽. */
export function transplantRuleOps(rule: MaxpatRule, o: { id: string; from?: { nodeId: string; portId: string }; to?: { nodeId: string; portId: string }; at?: { x: number; y: number }; principleId?: string }): Op[] {
  const n = exprNode(o.id, rule.source)
  n.label = `Max 계산: ${rule.steps.map((s) => s.text).join(' → ')}`.slice(0, 120); n.tags = ['from-maxpat', 'structure', ...principleTag(o.principleId)]
  const ops: Op[] = [{ type: 'node.add', args: { node: n, position: o.at ?? { x: 40, y: 1000 } } }]
  if (o.from) ops.push({ type: 'edge.connect', args: { edge: { id: `edge-${o.id}-in`, source: o.from, target: { nodeId: o.id, portId: 'in' } } } })
  if (o.to) ops.push({ type: 'edge.connect', args: { edge: { id: `edge-${o.id}-out`, source: { nodeId: o.id, portId: 'out' }, target: o.to } } })
  return ops
}
/** gen 코드 → B의 우리 식 소리(샘플마다)를 결과 소리 입력에 */
export function transplantGenOps(p: Project, gen: GenTranslation, o: { id: string; label: string; principleId?: string }): Op[] {
  const out = Object.values(p.composition.nodes).find((n) => n.kind === 'output' && n.ports.some((q) => q.domain === 'audio' && q.direction === 'in'))
  if (!out) throw new Error('이 작품에 소리를 받는 결과(Result)가 없어요')
  const port = out.ports.find((q) => q.domain === 'audio' && q.direction === 'in')!
  const n = exprVoiceNode(o.id, gen.source)
  n.label = `gen~에서: ${o.label}`.slice(0, 120); n.tags = ['from-maxpat', 'gen', ...principleTag(o.principleId)]
  return [{ type: 'node.add', args: { node: n, position: { x: 40, y: 1100 } } }, { type: 'edge.connect', args: { edge: { id: `edge-${o.id}-result`, source: { nodeId: o.id, portId: 'out' }, target: { nodeId: out.id, portId: port.id } } } }]
}

// ---- 조각 → 새 .maxpat(Max 쪽 이식) ----
function rawBox(b: MaxBox): Record<string, unknown> {
  const r: Record<string, unknown> = { id: b.id, maxclass: b.maxclass, numinlets: b.inlets, numoutlets: b.outlets }
  if (b.outlettype.length) r.outlettype = b.outlettype
  if (b.rect) r.patching_rect = b.rect
  if (b.text !== null) r.text = b.text
  if (b.varname !== null) r.varname = b.varname
  Object.assign(r, structuredClone(b.extra))
  if (b.sub) r.patcher = rawPatcher(b.sub)
  return { box: r }
}
const rawLine = (l: MaxLine) => ({ patchline: { destination: [l.to.box, l.to.port], disabled: l.disabled ? 1 : 0, hidden: l.hidden ? 1 : 0, source: [l.from.box, l.from.port] } })
function rawPatcher(p: MaxPatcher): Record<string, unknown> { return { ...structuredClone(p.extra), classnamespace: p.classnamespace, boxes: p.boxes.map(rawBox), lines: p.lines.map(rawLine) } }

/**
 * 조각을 **새** Max 패치 글로: 상자·안쪽 연결 그대로 + 밖에서 들어오던 입구마다 inlet, 밖으로 나가던 출구마다 outlet(다른 Max 작품에 추상화로 넣을 수 있게)
 * + 출처 글(comment). 원본 파일에 쓰지 않는다 — 이 글을 새 파일로 쓰는 일은 데스크톱(요청 PK-15-intake ②, 덮어쓰기 금지 wx).
 */
export function fragmentToMaxpat(f: MaxpatFragment, appversion: { major: number; minor: number; revision: number } | null = null, state: 'fresh' | 'captured' = PORT_STATE_DEFAULT): string {
  const boxes: Record<string, unknown>[] = f.executableGraph.boxes.map(rawBox), lines: Record<string, unknown>[] = f.executableGraph.lines.map(rawLine)
  // 담은 상태(STATE-DEFAULT-01): 조각 밖 preset 상자를 그 상자들의 칸만 남겨 함께 — 'fresh'면 넣지 않음(preset 기억 없이 처음부터)
  if (state === 'captured') for (const c of f.captureState.carriers ?? []) boxes.push(rawBox(c))
  const rectOf = (path: string) => f.executableGraph.boxes.find((b) => b.path === path)?.rect ?? [0, 0, 0, 0]
  const idOf = (path: string) => f.executableGraph.boxes.find((b) => b.path === path)!.id
  const ins = [...new Map(f.boundary.inputs.map((i) => [`${i.box}|${i.port}`, i])).values()].sort((a, b) => rectOf(a.box)[0] - rectOf(b.box)[0] || a.port - b.port)
  const outs = [...new Map(f.boundary.outputs.map((o) => [`${o.box}|${o.port}`, o])).values()].sort((a, b) => rectOf(a.box)[0] - rectOf(b.box)[0] || a.port - b.port)
  ins.forEach((i, k) => {
    const r = rectOf(i.box), id = `cw-in-${k + 1}`
    boxes.push({ box: { id, maxclass: 'inlet', numinlets: 0, numoutlets: 1, outlettype: [''], patching_rect: [r[0] + i.port * 20, r[1] - 40, 30, 30], comment: `${i.otherText}에서 오던 값` } })
    lines.push({ patchline: { destination: [idOf(i.box), i.port], disabled: 0, hidden: 0, source: [id, 0] } })
  })
  outs.forEach((o, k) => {
    const r = rectOf(o.box), id = `cw-out-${k + 1}`
    boxes.push({ box: { id, maxclass: 'outlet', numinlets: 1, numoutlets: 0, patching_rect: [r[0] + o.port * 20, r[1] + r[3] + 30, 30, 30], comment: `${o.otherText}로 가던 값` } })
    lines.push({ patchline: { destination: [id, 0], disabled: 0, hidden: 0, source: [idOf(o.box), o.port] } })
  })
  boxes.push({ box: { id: 'cw-provenance', maxclass: 'comment', numinlets: 1, numoutlets: 0, patching_rect: [10, 4, 600, 20], text: `Creative Workstation 조각 — ${f.originProject} (sha256 ${f.originHash.slice(0, 12)}) ${f.selection.patcher} 상자 ${f.provenance[0]?.boxIds.length ?? 0}개 · 원본은 그대로 · 상태: ${state === 'captured' ? '담은 상태(저장된 값)에서' : '처음부터'}` } })
  const av = appversion ?? { major: 9, minor: 0, revision: 0 }
  return JSON.stringify({ patcher: { fileversion: 1, appversion: { ...av, architecture: 'x64', modernui: 1 }, classnamespace: 'box', rect: [80, 80, 800, 600], boxes, lines } }, null, '\t') + '\n'
}

// ---- 원본 고치기: 거래로만, 지금은 꺼짐 ----
export interface MaxpatWritePlan { tx: Tx; diff: { path: string; before: string; after: string }[]; enabled: false; why: string }
/**
 * 상자 글 바꾸기 계획(예: `* 0.5` → `* 0.7`). PK-18 계약 v0.1로 거래를 **준비만** 한다: 대상이 사용자 원본(user-file)이면 사람 승인 + 사본이 먼저,
 * 읽기 집합 = 지금 파일의 그 상자 글(CAS — 그새 바뀌면 쓰지 않음). MAXPAT_WRITE_ENABLED가 false라 enabled는 늘 false — 적용할 길이 없다.
 */
export function planMaxpatWrite(a: MaxpatAnalysis, edits: { path: string; text: string }[], o: { id: string; fileRef: string; now: number; target: 'user-file' | 'copy' }): MaxpatWritePlan {
  const diff = edits.map((e) => { const b = locate(a.source.root, e.path)?.box; if (!b) throw new Error(`${e.path}: 그런 상자가 없어요`); return { path: e.path, before: b.text ?? '', after: e.text } })
  const tx = prepare(o.id, { engine: 'max', kind: o.target, ref: o.fileRef }, [{ path: o.fileRef, par: 'sha256', expect: a.source.sha256 }, ...diff.map((d) => ({ path: d.path, par: 'text', expect: d.before }))], diff.map((d) => ({ path: d.path, par: 'text', before: d.before, after: d.after })), o.now)
  const enabled = (o.target === 'copy' ? MAXPAT_WRITE_ENABLED && EPL_SOURCE_EXPERIMENTS : MAXPAT_WRITE_ENABLED) as false
  return { tx, diff, enabled, why: o.target === 'copy'
    ? '분석 사본에 개입하는 실험은 PK-18 실기기 T1~T6 뒤에 켬(PK16-Q3, 2026-11-09 13:59) — 공용 EPL_SOURCE_EXPERIMENTS = false. 사본도 사람이 Max에서 엶(PK16-Q1)'
    : '.maxpat 원본 쓰기는 아직 켜지 않음 — PK-18 실기기(T1~T6) 통과와 사용자 결정 뒤. 그 전에는 조각을 새 패치로 내보내기(fragmentToMaxpat)만' }
}

/**
 * 라이브러리 항목 모양(요청 PK-15-library — library.ts는 D2 소유라 여기서는 모양과 읽기만): 조각을 **새 .maxpat 글**로 담는다.
 * 다시 읽을 때는 그 글을 parseMaxpat로 다시 검사(깨진·조작된 항목은 버림) — 별도 형식·별도 검사기를 만들지 않음.
 */
export interface MaxpatLibraryEntry { kind: 'maxpat'; id: string; name: string; createdAt: number; text: string; origin: { file: string; sha256: string; patcher: string; boxIds: string[] }; fidelity: MaxpatFragment['fidelity']; knowledge?: MaxpatKnowledge[] }
export const MAXPAT_ENTRY_MAX_CHARS = 512 * 1024
export function maxpatLibraryEntry(f: MaxpatFragment, name: string, knowledge: readonly MaxpatKnowledge[] = []): MaxpatLibraryEntry {
  const text = fragmentToMaxpat(f)
  if (text.length > MAXPAT_ENTRY_MAX_CHARS) throw new Error(`조각이 ${MAXPAT_ENTRY_MAX_CHARS / 1024} KiB보다 커요 — 라이브러리에는 더 작게 골라 주세요`)
  const pv = f.provenance[0]!
  return { kind: 'maxpat', id: f.id, name: name.slice(0, 120), createdAt: pv.tornAt, text, origin: { file: pv.file, sha256: pv.sha256, patcher: pv.patcher, boxIds: [...pv.boxIds] }, fidelity: structuredClone(f.fidelity), ...(knowledge.length ? { knowledge: structuredClone(knowledge.slice(0, MAX_KNOWLEDGE)) } : {}) }
}
const str = (v: unknown, max: number): v is string => typeof v === 'string' && v.length >= 1 && v.length <= max
export function readMaxpatLibraryEntry(v: unknown): { entry: MaxpatLibraryEntry; analysis: MaxpatAnalysis } | null {
  if (typeof v !== 'object' || v === null) return null
  const o = v as Record<string, unknown>, g = o.origin as Record<string, unknown> | undefined, fi = o.fidelity as Record<string, unknown> | undefined
  if (o.kind !== 'maxpat' || !str(o.id, 128) || !str(o.name, 120) || typeof o.createdAt !== 'number' || !Number.isFinite(o.createdAt) || !str(o.text, MAXPAT_ENTRY_MAX_CHARS)) return null
  if (!g || !str(g.file, 260) || typeof g.sha256 !== 'string' || !/^[0-9a-f]{64}$/.test(g.sha256) || !str(g.patcher, 512) || !Array.isArray(g.boxIds) || !g.boxIds.every((x) => str(x, 64))) return null
  const list = (x: unknown) => (Array.isArray(x) && x.every((s) => typeof s === 'string' && s.length <= 500) ? (x as string[]) : null)
  const captured = list(fi?.captured), missing = list(fi?.missing), unknown = list(fi?.unknown)
  if (!captured || !missing || !unknown) return null
  const r = intakeMaxpat(o.text, `${o.name}.maxpat`)
  if (!r.ok) return null
  // 원리 기록: ExternalItem.knowledge와 같은 규칙(하나씩 cleanKnowledge — 실험 기록 없는 EXPERIMENT_SUPPORTED 등은 버림, 최대 MAX_KNOWLEDGE)
  const ks = Array.isArray(o.knowledge) ? o.knowledge.slice(0, MAX_KNOWLEDGE).map(readMaxpatKnowledge).filter((k): k is MaxpatKnowledge => !!k) : []
  const knowledge = ks.length ? { knowledge: ks } : {}
  return { entry: { kind: 'maxpat', id: o.id, name: o.name, createdAt: o.createdAt, text: o.text, origin: { file: g.file, sha256: g.sha256, patcher: g.patcher, boxIds: g.boxIds as string[] }, fidelity: { captured, missing, unknown }, ...knowledge }, analysis: r.analysis }
}

/** 화면·보고용: 분석에서 사람에게 보일 사실(등급별) */
export function factsByGrade(a: MaxpatAnalysis): Record<Grade, Fact[]> {
  const out = { SOURCE_VERIFIED: [], RUNTIME_OBSERVED: [], EXPERIMENT_SUPPORTED: [], RECONSTRUCTED: [], HYPOTHESIS: [], UNAVAILABLE: [] } as Record<Grade, Fact[]>
  for (const f of a.facts) out[f.grade].push(f)
  return out
}

/**
 * 실행 중 Max(다리 스냅숏)와 이 파일을 비교할 때, 열린 패치가 **어느 파일인지**도 함께(PK-16 checkIntake 그대로 — 새 검사기 없음).
 * openPath = 다리가 알려 준 patcher.filepath. 사본을 여는 것은 사람(PK16-Q1) — 앱은 열지 않고, 원본이 열려 있으면 그렇다고 말함(읽기는 그대로 됨).
 */
export function compareRuntimeOnIntake(a: MaxpatAnalysis, runtime: TdStructure, intake: IntakeRecord | null, openPath: string, originalShaNow?: string | null): RuntimeCompare & { intake: { status: IntakeStatus; writesAllowed: false; notes: string[] } } {
  const i = checkIntake(intake, openPath, originalShaNow)
  if (intake && a.source.sha256 !== intake.copySha256) i.notes.push('이 분석의 글 지문이 사본 기록의 디스크 지문과 다름(줄바꿈·BOM 차이일 수 있음 — 데스크톱이 읽은 바이트 지문으로 다시 확인)')
  return { ...compareRuntime(a, runtime), intake: i }
}
