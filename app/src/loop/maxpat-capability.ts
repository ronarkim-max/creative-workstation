/**
 * PK-15 (BUILD_SPEC §15 6~8단계 · §12.1 Fragment · §15.2 KnowledgeRecord · §16 거래) — 읽은 `.maxpat`을 **다른 작품에 쓸 수 있는 능력**으로.
 * 새 엔진·새 저장소를 만들지 않는다(OPEN-CREATIVE · §15.2 "데이터베이스를 새로 4개 만들지 않는다"):
 *  - 조각(MaxpatFragment): 고른 상자들의 실제 구조 그대로(글·인자·@속성·자리·하위 패치·gen 코드·저장된 상태) + 경계(밖에서 들어오던 입구·
 *    밖으로 나가던 출구·이름 길·상태·고리·필요 파일) + 출처(파일 SHA-256·Max 판·상자 id) + 담은 것/못 담은 것. §12.1 CreativeFragment 모양을 따름.
 *    라이브러리에 담는 일은 기존 라이브러리(외부 조각 자리)로 — 요청 PK-15-library(총괄·D2 승인 전에는 메모리에만).
 *  - 원리(KnowledgeRecord §15.2): 옮긴 식 · 근거(등급) · 반례 · 다른 설명 · 이어진 조각. 저장은 같은 요청.
 *  - 다른 작품 B에 쓰기: ① 옮긴 식을 우리 식 노드로(기존 exprNode — 소리·그림·3D 어느 입력에든 이음) ② gen 코드를 우리 식 소리로(expr-voice)
 *    ③ Max에 다시: 조각을 **새** .maxpat 글로(입구·출구 상자를 달아 다른 Max 작품에 추상화로 넣을 수 있게 — 원본은 안 건드림).
 *    ①②는 Op[]만 만들어 돌려준다 — 넣기는 부르는 쪽이 한 거래(실행 취소 한 칸)로.
 *  - 원본 .maxpat 고치기: PK-18 거래 계약(user-file = 사람 승인 + 사본 먼저)으로만 계획할 수 있고 **지금은 켜지 않음**(MAXPAT_WRITE_ENABLED=false).
 */
import type { Op } from '../model/commands.ts'
import type { Project } from '../model/types.ts'
import { prepare, type Tx } from './external-transaction.ts'
import { exprVoiceNode } from './expr-voice.ts'
import { exprNode } from './templates.ts'
import { analyzeMaxpat, locate, type CodeAsset, type Dependency, type Fact, type Grade, type Loop, type MaxpatAnalysis, type StateNeed, type StoredState } from './maxpat-analyze.ts'
import type { GenTranslation, MaxpatRule, RuleComparison } from './maxpat-rule.ts'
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
  captureState: { slots: StoredState[]; fidelity: string }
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
    captureState: { slots, fidelity: slots.length ? '파일에 저장된 상태(preset·처음 값)만 — 실행 중 상태 아님' : '저장된 상태 없음' },
    boundary: { inputs, outputs, buses, resources, state, loops, cutPolicy: 'explicit-selection' },
    provenance: [{ file: a.source.name, sha256: a.source.sha256, patcher: patcherPath, boxIds: boxes.map((b) => b.id), tornAt: opts.now }],
    fidelity: { captured, missing, unknown },
  }
}

/** §15.2 KnowledgeRecord — 검증된 것과 짐작을 나눠 담는다(이 PK에서는 메모리 값 — 저장은 요청 PK-15-library) */
export interface KnowledgeEvidence { operation: string; before: string | null; after: string | null; environment: string; grade: Grade }
export interface KnowledgeRecord {
  principleId: string; sourceArtifactHash: string; sourceVersion: string | null; adapterVersion: string
  claim: string; mathOrAlgorithm: string; prerequisites: string[]; applicability: string
  evidence: KnowledgeEvidence[]; counterexamples: { input: number; max: number; ours: number }[]; alternativeExplanations: string[]
  linkedFragmentIds: string[]; linkedSkillRevisions: string[]; linkedGeneratorIds: string[]
  rightsAndLicenses: string; lastRevalidatedAt: number
}
export function maxpatKnowledge(a: MaxpatAnalysis, f: MaxpatFragment, rule: MaxpatRule, cmp: RuleComparison | null, now: number, alt: { rule: MaxpatRule; cmp: RuleComparison } | null = null): KnowledgeRecord {
  const evidence: KnowledgeEvidence[] = [
    { operation: `파일 읽기 — 사슬 ${rule.steps.map((s) => s.text).join(' → ')}`, before: null, after: rule.source, environment: `${MAXPAT_ADAPTER} · ${a.source.name} sha256 ${a.source.sha256.slice(0, 12)}`, grade: 'SOURCE_VERIFIED' },
    { operation: '우리 식으로 옮김(입구 번호·정수 계산 규칙 적용)', before: rule.steps.map((s) => s.text).join(' → '), after: rule.source, environment: 'model/expr.ts', grade: 'RECONSTRUCTED' },
  ]
  if (cmp) evidence.push({ operation: `입력 ${cmp.n}개 비교(Max 뜻 모형 대 옮긴 식)`, before: null, after: cmp.says, environment: 'maxpat-rule.ts 모형 — 실제 Max 아님', grade: cmp.grade })
  evidence.push({ operation: '실제 Max에서 같은 입력으로 재기', before: null, after: null, environment: '실기기(R2) 대기', grade: 'UNKNOWN' })
  return {
    principleId: `max-${a.source.sha256.slice(0, 8)}-${rule.steps.at(-1)?.path.replace(/\W+/g, '_') ?? 'x'}`,
    sourceArtifactHash: a.source.sha256, sourceVersion: f.sourceVersion, adapterVersion: MAXPAT_ADAPTER,
    claim: `${rule.input.label}(${rule.input.int ? '정수' : '실수'}) → ${rule.steps.map((s) => s.text).join(' → ')} 의 출력 = ${rule.source}`,
    mathOrAlgorithm: rule.source,
    prerequisites: f.boundary.resources.filter((d) => d.status !== 'embedded' && d.status !== 'provided').map((d) => `${d.name}(${d.status})`),
    applicability: '값 하나 → 값 하나(조절 속도, 상태 없음). 소리 신호 상자가 있으면 샘플마다가 아니라 조절 속도로 — 노트에 적힘',
    evidence,
    counterexamples: cmp?.counterexamples ?? [],
    alternativeExplanations: alt ? [`${alt.rule.mode === 'float' ? '실수로 계산하는 변형' : '다른 옮기기'}: ${alt.rule.source} — ${alt.cmp.says}`] : [],
    linkedFragmentIds: [f.id], linkedSkillRevisions: [], linkedGeneratorIds: [],
    rightsAndLicenses: '사용자 패치 — 권리·라이선스는 사람이 정함(앱은 확인하지 않음)', lastRevalidatedAt: now,
  }
}

/** 옮긴 식 → 다른 작품 B의 노드(기존 exprNode). from/to를 주면 연결까지. 넣기(거래)는 부르는 쪽. */
export function transplantRuleOps(rule: MaxpatRule, o: { id: string; from?: { nodeId: string; portId: string }; to?: { nodeId: string; portId: string }; at?: { x: number; y: number } }): Op[] {
  const n = exprNode(o.id, rule.source)
  n.label = `Max 계산: ${rule.steps.map((s) => s.text).join(' → ')}`.slice(0, 120); n.tags = ['from-maxpat', 'structure']
  const ops: Op[] = [{ type: 'node.add', args: { node: n, position: o.at ?? { x: 40, y: 1000 } } }]
  if (o.from) ops.push({ type: 'edge.connect', args: { edge: { id: `edge-${o.id}-in`, source: o.from, target: { nodeId: o.id, portId: 'in' } } } })
  if (o.to) ops.push({ type: 'edge.connect', args: { edge: { id: `edge-${o.id}-out`, source: { nodeId: o.id, portId: 'out' }, target: o.to } } })
  return ops
}
/** gen 코드 → B의 우리 식 소리(샘플마다)를 결과 소리 입력에 */
export function transplantGenOps(p: Project, gen: GenTranslation, o: { id: string; label: string }): Op[] {
  const out = Object.values(p.composition.nodes).find((n) => n.kind === 'output' && n.ports.some((q) => q.domain === 'audio' && q.direction === 'in'))
  if (!out) throw new Error('이 작품에 소리를 받는 결과(Result)가 없어요')
  const port = out.ports.find((q) => q.domain === 'audio' && q.direction === 'in')!
  const n = exprVoiceNode(o.id, gen.source)
  n.label = `gen~에서: ${o.label}`.slice(0, 120); n.tags = ['from-maxpat', 'gen']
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
export function fragmentToMaxpat(f: MaxpatFragment, appversion: { major: number; minor: number; revision: number } | null = null): string {
  const boxes: Record<string, unknown>[] = f.executableGraph.boxes.map(rawBox), lines: Record<string, unknown>[] = f.executableGraph.lines.map(rawLine)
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
  boxes.push({ box: { id: 'cw-provenance', maxclass: 'comment', numinlets: 1, numoutlets: 0, patching_rect: [10, 4, 600, 20], text: `Creative Workstation 조각 — ${f.originProject} (sha256 ${f.originHash.slice(0, 12)}) ${f.selection.patcher} 상자 ${f.provenance[0]?.boxIds.length ?? 0}개 · 원본은 그대로` } })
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
  return { tx, diff, enabled: MAXPAT_WRITE_ENABLED, why: '.maxpat 원본 쓰기는 아직 켜지 않음 — PK-18 실기기(T1~T6) 통과와 사용자 결정 뒤. 그 전에는 조각을 새 패치로 내보내기(fragmentToMaxpat)만' }
}

/**
 * 라이브러리 항목 모양(요청 PK-15-library — library.ts는 D2 소유라 여기서는 모양과 읽기만): 조각을 **새 .maxpat 글**로 담는다.
 * 다시 읽을 때는 그 글을 parseMaxpat로 다시 검사(깨진·조작된 항목은 버림) — 별도 형식·별도 검사기를 만들지 않음.
 */
export interface MaxpatLibraryEntry { kind: 'maxpat'; id: string; name: string; createdAt: number; text: string; origin: { file: string; sha256: string; patcher: string; boxIds: string[] }; fidelity: MaxpatFragment['fidelity']; knowledge?: KnowledgeRecord }
export const MAXPAT_ENTRY_MAX_CHARS = 512 * 1024
export function maxpatLibraryEntry(f: MaxpatFragment, name: string, knowledge?: KnowledgeRecord): MaxpatLibraryEntry {
  const text = fragmentToMaxpat(f)
  if (text.length > MAXPAT_ENTRY_MAX_CHARS) throw new Error(`조각이 ${MAXPAT_ENTRY_MAX_CHARS / 1024} KiB보다 커요 — 라이브러리에는 더 작게 골라 주세요`)
  const pv = f.provenance[0]!
  return { kind: 'maxpat', id: f.id, name: name.slice(0, 120), createdAt: pv.tornAt, text, origin: { file: pv.file, sha256: pv.sha256, patcher: pv.patcher, boxIds: [...pv.boxIds] }, fidelity: structuredClone(f.fidelity), ...(knowledge ? { knowledge: structuredClone(knowledge) } : {}) }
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
  const k = o.knowledge as KnowledgeRecord | undefined
  const knowledge = k && typeof k === 'object' && typeof k.principleId === 'string' && typeof k.mathOrAlgorithm === 'string' && Array.isArray(k.evidence) ? { knowledge: structuredClone(k) } : {}
  return { entry: { kind: 'maxpat', id: o.id, name: o.name, createdAt: o.createdAt, text: o.text, origin: { file: g.file, sha256: g.sha256, patcher: g.patcher, boxIds: g.boxIds as string[] }, fidelity: { captured, missing, unknown }, ...knowledge }, analysis: r.analysis }
}

/** 화면·보고용: 분석에서 사람에게 보일 사실(등급별) */
export function factsByGrade(a: MaxpatAnalysis): Record<Grade, Fact[]> {
  const out = { SOURCE_VERIFIED: [], RUNTIME_OBSERVED: [], EXPERIMENT_SUPPORTED: [], RECONSTRUCTED: [], HYPOTHESIS: [], UNKNOWN: [] } as Record<Grade, Fact[]>
  for (const f of a.facts) out[f.grade].push(f)
  return out
}
