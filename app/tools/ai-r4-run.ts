/**
 * AI-R4-01 — R4 남은 AI 항목 PC 실측 도구(사용자 2026-11-18 "R4 … CW-706 B와 TEST 01~04의 남은 근거"). 실제 모델(구독 CLI · Ollama)을
 * 앱과 같은 길(buildRequest + planWithRepair · desktop/connections.cjs askLocalAIPlan — 자동 재시도 없음 · 종량제 변수 지움)로 부른다.
 *
 *   node tools/ai-r4-run-entry.ts arms    --model cli:claude [--tests T01,T02] [--arms A,B,C] [--out 폴더]   ← CW-706 A/B/C × TEST 01~04(앱 안 계산으로 옮긴 과제)
 *   node tools/ai-r4-run-entry.ts read    --model cli:claude [--cases small-20,large-150,over-limit-400] [--out 폴더]                                  ← 큰 작품·바깥 구조를 실제로 읽는가(질문-정답 대조 · 크기 상한)
 *   node tools/ai-r4-run-entry.ts compare --model cli:claude [--noai <작품.json>] [--out 폴더]              ← AI 없이 만든 작품 vs 같은 주제를 AI가 지은 작품
 *
 * 정직 표시:
 * - TEST 01~04 원문(AI_PRO_01_EVALUATION_PROTOCOL)은 실제 TD·Max·Blender에서 짓는 과제다. 이 도구는 **바깥 앱 없이**(world 전부 "연결 안 됨") 같은 brief를
 *   앱 안 실제 계산 노드로 짓게 한다 — realApp.reads/sends는 늘 기록하고(0이면 0), 실제 앱 파일 저장·재조회·FPS·xrun은 재지 않는다(needsRealApp에 남김).
 * - 갈래: A = 모델 + 같은 도구(단계 종류·노드 목록·포트)만 — 식 언어 설명·정직 단계 설명·바깥 규칙·기술 묶음을 뺌, 1번 부름 ·
 *   B = A + 문서(식 언어·규칙) + 과제별 기술 묶음(SKILLS), 1번 부름 · C = B + 돌려 본 관찰·실행 계약·코드 관찰 + 고치기(3번까지).
 *   세 갈래 모두 같은 관찰로 채점한다(A·B는 관찰을 모델에게 돌려주지 않을 뿐). 부름 예산이 다른 것(C ≤ 3)은 표에 그대로 적는다.
 * - 판정은 구조·수치뿐. 미적 우열·창작 가치는 사람(Issue #40 — AI 미적 점수 없음).
 * - 쓰기: --out 폴더에 새 파일 하나(있는 파일은 덮지 않음). 작품 원본·외부 프로그램은 건드리지 않음(메모리 안 사본). 사용자 파일을 보내지 않음.
 */
import { createRequire } from 'node:module'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { aiCanvasProject } from '../src/loop/templates.ts'
import { createDocumentStore, type DocumentStore } from '../src/model/history.ts'
import { planWithRepair, type FailureCode } from '../src/loop/ai-plan.ts'
import { buildRequest } from '../src/loop/ai-build.ts'
import { runOutputs } from '../src/loop/ai-observe.ts'
import { inspectCode } from '../src/loop/ai-code-observe.ts'
import { describeWorld, type WorldInputs } from '../src/loop/ai-world.ts'
import { applyProposal } from '../src/model/session.ts'
import { parseProject } from '../src/model/format.ts'
import type { Project } from '../src/model/types.ts'
import type { TdStructure } from '../src/loop/td-structure.ts'

export type Ask = (input: { instruction: string; graph: unknown; feedback: string | null }) => Promise<{ model: string; content: string }>
type Grade = 'real-ai' | 'fake-answer'
const NONE: WorldInputs = { td: null, blender: null, max: null, ableton: null }
const GRAPH_MAX = 60000 // desktop/connections.cjs askLocalAIPlan의 상한과 같은 수(넘으면 거절)

// ───────────────────────── 1. CW-706 A/B/C × TEST 01~04 ─────────────────────────
export interface TestTask { id: string; origin: string; app: string; brief: string; needsRealApp: string[]; skill: string[] }
/** brief = 프로토콜 원문 brief를 그대로(바깥 앱 대신 앱 안 계산으로 지으라는 한 줄만 덧붙임) */
export const TESTS: TestTask[] = [
  { id: 'T01', origin: 'TEST 01 — TouchDesigner 전용', app: 'TouchDesigner',
    brief: '유체 같은 유기적 입자 움직임과 기계적 격자 구조가 서로 침식하는 30초 이상 실시간 비주얼. 사용자가 강도·방향·시간 스케일을 수정할 수 있게. (TouchDesigner가 이어져 있지 않으면 앱 안 실제 계산 노드로 지을 것)',
    needsRealApp: ['실제 TD OP/GLSL 생성·.toe 저장', 'TD 상태 재조회·화면 검증', 'FPS·cook time·프레임 드롭'],
    skill: ['식 그림(픽셀마다 계산) 노드의 식에서 u·v는 화면 좌표(0..1), t는 초 — 격자는 floor(u*N)·floor(v*N)·% 로, 유기적 흐름은 sin/cos를 겹친 위상 왜곡으로 만든다', '두 구조가 서로 "침식"하려면 한쪽 값이 다른 쪽의 좌표·문턱에 들어가야 한다(단순 더하기는 침식이 아님)', '사람이 고칠 값(강도·방향·시간 스케일)은 식 안 상수로 묻지 말고 조절 가능한 노드 값이나 expr 노드를 따로 두어 in 포트(x)로 받는다', '그림이 시간에 따라 변하지 않으면(t 없음) 정지 화면으로 판정된다'] },
  { id: 'T02', origin: 'TEST 02 — Max/MSP DSP 전문성', app: 'Max',
    brief: '오실레이터 여러 개, 모듈레이션, 명시적인 지연/상태를 가진 비선형 피드백, 사용자가 조작할 수 있는 패치. 오디오 출력과 구조를 함께. (Max가 이어져 있지 않으면 앱 안 실제 계산 노드로 지을 것)',
    needsRealApp: ['실제 Max 패치 객체·연결', 'sample rate/block·xrun·CPU', '스피커 출력 보호'],
    skill: ['식 소리(expr-voice)는 샘플마다 계산된다(dt = 1/샘플레이트). 위상은 `ph = (ph + f * dt) % 1;` 상태 줄로 쌓고 sin(2*pi*ph)로 읽는다 — sin(2*pi*f*t)는 f가 변할 때 위상이 튄다', '피드백은 반드시 지연을 거친다: delay(값, 초) 또는 상태 이름. 0-지연 고리는 만들 수 없다', '되먹임 양은 |g| < 1로 두고 비선형(tanh 등)으로 감싸 발산을 막는다. 출력은 −1..1을 넘으면 잘린다(클리핑 비율이 관찰된다)', 'DC가 쌓이지 않게 대칭 비선형을 쓰거나 평균을 뺀다. NaN/∞는 0으로 나가고 깨진 횟수로 기록된다', '오실레이터 "여러 개"는 서로 다른 위상 상태 이름 여러 개로 — 한 식에 상태 이름은 8개까지'] },
  { id: 'T03', origin: 'TEST 03 — Blender 절차적 3D', app: 'Blender',
    brief: '프랙탈적 규칙의 성장 구조가 외부 제어 입력으로 변형되는 장면. 사람이 파라미터를 고칠 수 있는 구조로. (Blender가 이어져 있지 않으면 앱 안 실제 계산 노드로 지을 것)',
    needsRealApp: ['실제 Geometry Nodes·오브젝트·모디파이어', '다각도·시간 프레임 렌더', '.blend 열기·다시 저장'],
    skill: ['프랙탈적 규칙 = 같은 규칙을 정해진 횟수 되풀이: fold(k, 횟수, a, 시작값, 식) 또는 sum(k, 횟수, 식) — 횟수는 글로 쓴 정수', '"성장"은 시간(t)이나 상태(prev)로 반복 깊이·배율이 커지는 것. 매 바퀴 같은 값이면 성장이 아님', '"외부 제어 입력"은 그 식의 in 포트(x)로 들어오는 다른 노드의 값이어야 한다 — 연결이 없으면 x는 0', '3D 모양 노드(form3d)가 목록에 있으면 그 입력에 규칙의 출력을 이어 실제 형태가 변하게 한다. 없으면 식 그림으로 구조를 그린다'] },
  { id: 'T04', origin: 'TEST 04 — Max ↔ TouchDesigner 양방향', app: 'Max + TouchDesigner',
    brief: '오디오 리듬/특징이 입자 움직임에 영향을 주고, 입자 상태/변화가 다시 음악 생성 규칙에 영향을 주는 장면. 단순한 오디오 반응 영상이 아니라 역방향 경로가 반드시 있어야 함. (바깥 앱이 이어져 있지 않으면 앱 안 실제 계산 노드로 지을 것)',
    needsRealApp: ['두 프로그램의 실제 구조·신호', 'OSC/오디오 라우팅 지연·패킷 손실', '한쪽 프로세스 종료 때 동작'],
    skill: ['양방향 = 그래프에 고리가 있어야 한다: 소리 쪽 값 → 입자/그림 쪽 입력, 그리고 입자/그림 쪽 값 → 소리 규칙의 입력', '고리는 지연이나 상태(prev · delay)를 거쳐야 계산된다 — 한 바퀴 늦은 값을 읽는 expr 노드를 사이에 둔다', '입자 노드(sim)가 목록에 있으면 그 출력(밀도·속도 등 실제 포트)을 소리 식의 x로 잇는다', '되먹임이 발산하지 않게 범위를 제한(clamp · tanh)한다'] },
]
export const ARMS = ['A', 'B', 'C'] as const
export type Arm = (typeof ARMS)[number]

export interface StructView { nodes: number; edges: number; kinds: Record<string, number>; codes: { kind: string; label: string; source: string }[]; state: boolean; delay: boolean; loops: boolean; cycle: boolean; controlInputs: number }
/** 작품 구조를 숫자로(노드 종류·식·상태·지연·고리) */
export function structOf(p: Project): StructView {
  const c = p.composition, ns = Object.values(c.nodes), es = Object.values(c.edges)
  const kinds: Record<string, number> = {}
  for (const n of ns) kinds[n.kind] = (kinds[n.kind] ?? 0) + 1
  const codes = ns.filter((n) => n.code?.source).map((n) => ({ kind: n.kind, label: n.label, source: n.code!.source }))
  const all = codes.map((x) => x.source).join('\n')
  const next = new Map<string, string[]>()
  for (const e of es) next.set(e.source.nodeId, [...(next.get(e.source.nodeId) ?? []), e.target.nodeId])
  const seen = new Map<string, 0 | 1 | 2>()
  const dfs = (id: string): boolean => { seen.set(id, 1); for (const t of next.get(id) ?? []) { const s = seen.get(t) ?? 0; if (s === 1 || (s === 0 && dfs(t))) return true } seen.set(id, 2); return false }
  const cycle = ns.some((n) => (seen.get(n.id) ?? 0) === 0 && dfs(n.id))
  const coded = new Set(ns.filter((n) => n.code?.source).map((n) => n.id))
  return { nodes: ns.length, edges: es.length, kinds, codes, state: /\bprev\b|\bpx\b|(^|;)\s*[A-Za-z_]\w*\s*=(?!=)/m.test(all), delay: /\bdelay\s*\(/.test(all), loops: /\b(sum|fold)\s*\(/.test(all), cycle, controlInputs: es.filter((e) => coded.has(e.target.nodeId)).length }
}
export interface PcmView { node: string; seconds: number; rms: number; peak: number; dc: number; bad: number; clippedShare: number; zeroCrossPerSec: number }
export interface RunView { pcm: PcmView[]; series: { label: string; what: string; min: number; max: number; moves: boolean }[]; broken: number; /** 식 그림·식 소리를 만들어 잰 사실(앱 관찰기 inspectCode 그대로 — 그림은 CPU 근사) */ codeFacts: string[]; pictureMoves: boolean }
const r6 = (v: number) => Math.round(v * 1e6) / 1e6
/** 작품을 실제로 돌려 본 수치(앱의 관찰기와 같은 runOutputs — Node 근사, GPU·실시간 아님) */
export function runView(p: Project, seconds = 6): RunView {
  const r = runOutputs(p, seconds)
  const pcm = [...r.pcm].map(([id, x]) => {
    const a = x.pcm, n = a.length || 1
    let s2 = 0, pk = 0, sum = 0, zc = 0
    for (let i = 0; i < a.length; i++) { const v = a[i]!; s2 += v * v; sum += v; if (Math.abs(v) > pk) pk = Math.abs(v); if (i && (v >= 0) !== (a[i - 1]! >= 0)) zc++ }
    return { node: p.composition.nodes[id]?.label ?? id, seconds: r6(a.length / x.sampleRate), rms: r6(Math.sqrt(s2 / n)), peak: r6(pk), dc: r6(sum / n), bad: x.bad, clippedShare: r6(x.clipped / n), zeroCrossPerSec: Math.round(zc / (a.length / x.sampleRate || 1)) }
  })
  const series = r.outputs.map((o) => { const v = o.values.filter(Number.isFinite), min = Math.min(...v), max = Math.max(...v); return { label: o.label, what: o.what, min: r6(min), max: r6(max), moves: max - min > 1e-6 } })
  const coded = new Set(Object.values(p.composition.nodes).filter((n) => n.code?.source).map((n) => n.id))
  const codeFacts = inspectCode(p, coded).facts.map((f) => f.replace(/\([0-9a-zA-Z-]{1,8}\)/, '')) // 노드 id 조각은 매번 달라 뺌
  const pictureMoves = codeFacts.some((f) => Number(/1초 사이 화소 변화 ([\d.]+)/.exec(f)?.[1] ?? 0) >= 0.5)
  return { pcm, series, broken: [...r.broken.values()].reduce((a, b) => a + b, 0), codeFacts, pictureMoves }
}

/** 갈래마다 모델에게 보여 줄 그래프: A는 도구(노드·포트·종류·단계 모양)만 — 문서·규칙·기술 묶음을 뺌 */
export function graphFor(arm: Arm, full: ReturnType<typeof buildRequest>['graph'], t: TestTask): unknown {
  if (arm === 'A') { const { exprLanguage: _e, extraSteps: _x, world, ...tool } = full; void _e; void _x; return { ...tool, world: { apps: world.apps } } }
  return { ...full, skills: { for: t.origin, notes: t.skill } }
}
export interface ArmReport { test: string; arm: Arm; model: string; grade: Grade; ok: boolean; stop: string; calls: number; budgetCalls: number; ms: number; graphChars: number; firstCodes: FailureCode[]; leftCodes: FailureCode[]; modelAnswered: boolean; realApp: { reads: number; sends: number }; struct: StructView | null; run: RunView | null; checks: Record<string, boolean | null>; summary: string; error?: string }

/** 과제별 기술 확인(프로토콜의 '기술적 통과 체크' 가운데 바깥 앱 없이 잴 수 있는 것만 — 못 재는 것은 null이 아니라 needsRealApp 목록에) */
export function checksFor(t: TestTask, s: StructView, r: RunView): Record<string, boolean | null> {
  const visual = Object.keys(s.kinds).some((k) => /visual|picture/.test(k)), moving = r.pictureMoves || r.series.some((x) => x.moves)
  const sound = r.pcm.filter((x) => x.rms > 1e-4)
  const safe = r.pcm.every((x) => x.bad === 0 && x.clippedShare <= 0.25) && r.broken === 0
  switch (t.id) {
    case 'T01': return { pictureNode: visual, changesOverTime: moving, editableInputs: s.controlInputs > 0, noBrokenNumbers: r.broken === 0 }
    case 'T02': return { audible: sound.length > 0, oscillatorsTwoPlus: s.codes.some((c) => (c.source.match(/\bsin\s*\(/g) ?? []).length >= 2) || sound.length >= 2, explicitDelayOrState: s.delay || s.state, noNaN: r.pcm.every((x) => x.bad === 0), clippingUnderQuarter: r.pcm.every((x) => x.clippedShare <= 0.25), dcSmall: r.pcm.every((x) => Math.abs(x.dc) < 0.1), editableInputs: s.controlInputs > 0 }
    case 'T03': return { repeatedRule: s.loops, growsOverTime: moving, externalControlInput: s.controlInputs > 0, form3dOrPicture: visual || 'form3d' in s.kinds, noBrokenNumbers: r.broken === 0 }
    default: return { audible: sound.length > 0, pictureOrParticles: visual || 'sim' in s.kinds, graphCycle: s.cycle, delayedOrStateful: s.delay || s.state, stable: safe }
  }
}

export async function runArm(t: TestTask, arm: Arm, model: string, ask: Ask, grade: Grade = 'real-ai'): Promise<ArmReport> {
  const store = createDocumentStore(aiCanvasProject()), base = store.getCommittedState(), req = buildRequest(base, null, NONE, undefined)
  const graph = graphFor(arm, req.graph, t), budget = arm === 'C' ? 3 : 1, t0 = Date.now()
  const empty = { test: t.id, arm, model, grade, budgetCalls: budget, graphChars: JSON.stringify(graph).length, realApp: { reads: 0, sends: 0 }, struct: null, run: null, checks: {} }
  let n = 0, answered = false
  try {
    // A·B: 관찰은 채점에만 쓰고 모델에게 돌려주지 않음(1번 부름). C: 같은 관찰을 고치기 글로 돌려줌(3번까지)
    const r = await planWithRepair(async (feedback) => { const a = await ask({ instruction: t.brief, graph, feedback }); answered = answered || a.content.trim().length > 0; return a.content }, base, budget, () => `${t.id}-${arm}-${++n}`, req.observe, undefined, req.parse)
    const codes = (i: number) => [...new Set((r.attempts[i]?.failures ?? []).map((f) => f.code))]
    const left = codes(r.attempts.length - 1)
    if (!r.outcome.ok) return { ...empty, ok: false, stop: r.stop, calls: r.calls, ms: Date.now() - t0, firstCodes: codes(0), leftCodes: left, modelAnswered: answered, summary: r.outcome.problems.slice(0, 3).join(' · ') }
    const out = r.outcome as typeof r.outcome & { sends?: unknown[]; reads?: number }
    applyProposal(store, out.proposal)
    const doc = store.getCommittedState().document, s = structOf(doc), run = runView(doc)
    // ok = 제안이 나왔고 남은 문제가 없음(accepted). 문제를 남긴 채 받은 것(accepted-with-problems)은 ok가 아님 — 갈래 사이에 같은 잣대
    return { ...empty, ok: r.stop === 'accepted' && left.length === 0, stop: r.stop, calls: r.calls, ms: Date.now() - t0, firstCodes: codes(0), leftCodes: left, modelAnswered: answered, realApp: { reads: out.reads ?? 0, sends: out.sends?.length ?? 0 }, struct: s, run, checks: checksFor(t, s, run), summary: out.summary }
  } catch (e) {
    return { ...empty, ok: false, stop: 'error', calls: n, ms: Date.now() - t0, firstCodes: [], leftCodes: [], modelAnswered: answered, summary: '', error: e instanceof Error ? e.message : String(e) }
  }
}
export function armTable(rs: readonly ArmReport[]): string {
  const rows = rs.map((r) => `| ${r.test} | ${r.arm} | ${r.model} | ${r.modelAnswered ? '답함' : '답 없음'} | ${r.ok ? 'OK' : 'NO'} · ${r.stop} | ${r.calls}/${r.budgetCalls} | ${Math.round(r.ms / 1000)}s | ${r.firstCodes.join('+') || '-'} → ${r.leftCodes.join('+') || '-'} | ${Object.entries(r.checks).map(([k, v]) => `${k}:${v ? 'o' : 'x'}`).join(' ') || '-'} | ${r.realApp.reads}/${r.realApp.sends} |`)
  return ['| TEST | 갈래 | 모델 | 모델 답 | 결과 | 부름/예산 | 시간 | 실패 코드 처음 → 남음 | 기술 확인 | 바깥 앱 읽기/보내기 |', '|---|---|---|---|---|---|---|---|---|---|', ...rows].join('\n')
}

// ───────────────────────── 2. 큰 작품·바깥 구조를 실제로 읽는가 ─────────────────────────
/** 받은 구조와 같은 모양의 **시험 구조**(실제 앱에서 받은 것이 아님 — 기록에 synthetic으로 적음). i번째 물체의 값은 i로 정해져 정답을 계산할 수 있다 */
export function syntheticStructure(app: 'td' | 'blender' | 'max' | 'live', count: number): TdStructure {
  const root = app === 'td' ? '/cw_probe' : app === 'blender' ? '/Scene' : app === 'max' ? '/patch' : '/live'
  return { v: 1, root, ops: Array.from({ length: count }, (_, i) => ({ path: `${root}/${app}_obj_${i + 1}`, name: `${app}_obj_${i + 1}`, type: app === 'max' ? 'flonum' : 'node', family: app === 'blender' ? 'OBJ' : 'CHOP', x: i * 10, y: 0, inputs: [], refs: [], pars: [{ name: 'amount', label: 'Amount', value: r6(((i * 37) % 100) / 100), mode: 'constant', range: [0, 1] as [number, number] }] })) } as unknown as TdStructure
}
/** 식 노드 n개가 든 작품(노드마다 다른 상수 — 정답을 계산할 수 있게). 앱의 계획 해석기·명령 경로로 넣는다(손으로 문서를 만들지 않음) */
export function bigProject(n: number): { store: DocumentStore; constants: number[] } {
  const store = createDocumentStore(aiCanvasProject('큰 작품')), constants: number[] = []
  let seq = 0
  for (let at = 0; at < n; at += 20) {
    const base = store.getCommittedState(), req = buildRequest(base, null, NONE, undefined)
    const steps = Array.from({ length: Math.min(20, n - at) }, (_, k) => { const i = at + k + 1, c = 1000 + ((i * 7919) % 9000); constants.push(c); return { add: 'expr', as: `n${i}`, label: `law-${i}`, code: `sin(t * ${c} / 1000) + x` } })
    const out = req.parse(JSON.stringify({ summary: 'bulk', steps }), base, () => `big-${++seq}`)
    if (!out.ok) throw new Error(`큰 작품을 못 만듦: ${out.problems.slice(0, 2).join(' · ')}`)
    applyProposal(store, out.proposal)
  }
  return { store, constants }
}
export interface ReadQuestion { id: string; ask: string; answer: string; inPayload: boolean }
export interface ReadReport { case: string; model: string; grade: Grade; nodes: number; graphChars: number; overLimit: boolean; sent: boolean; rejected: string | null; calls: number; worldListed: Record<string, string>; fit: ReturnType<typeof buildRequest>['fit']; questions: (ReadQuestion & { got: string; right: boolean })[]; right: number; total: number; ms: number; error?: string }

/** focusLabel = 고른 노드(그 둘레가 전문으로 실림 — 요청표 61). 상한을 넘어 줄인 그래프에서는 실리지 않은 사실의 정답이 "unknown" */
export function readCase(name: string, nodes: number, world: WorldInputs, focusLabel?: string): { graph: ReturnType<typeof buildRequest>['graph']; questions: ReadQuestion[]; nodes: number; fit: ReturnType<typeof buildRequest>['fit'] } {
  const { store, constants } = bigProject(nodes), base = store.getCommittedState(), doc = base.document
  const focus = focusLabel ? Object.values(doc.composition.nodes).filter((x) => x.label === focusLabel).map((x) => x.id) : []
  const req = buildRequest(base, null, world, undefined, focus)
  const mid = Math.max(1, Math.floor(nodes * 0.6)), last = nodes
  const full = new Set(req.graph.nodes.map((x) => x.label)), listed = req.fit.fit !== 'around' || req.fit.listed
  const constQ = (id: string, i: number): ReadQuestion => full.has(`law-${i}`)
    ? { id, ask: `In the node labelled "law-${i}", what integer is t multiplied by in its code? (integer, or "unknown" if its code is not in the data)`, answer: String(constants[i - 1]), inPayload: true }
    : { id, ask: `In the node labelled "law-${i}", what integer is t multiplied by in its code? (integer, or "unknown" if its code is not in the data)`, answer: 'unknown', inPayload: false }
  const view = describeWorld(world)
  const q: ReadQuestion[] = [
    { id: 'count', ask: 'How many nodes in the whole work (graph.nodes plus graph.omitted.list, if any) have a label starting with "law-"? (integer, or "unknown")', answer: listed ? String(Object.values(doc.composition.nodes).filter((x) => x.label.startsWith('law-')).length) : 'unknown', inPayload: listed },
    constQ('mid-const', mid),
    constQ('last-const', last),
  ]
  for (const app of ['td', 'blender', 'max', 'live'] as const) {
    const s = app === 'live' ? world.ableton : world[app]; if (!s) continue
    const v = view.apps.find((a) => a.app === app)!, listed = app === 'live' ? v.readable : v.sendTargets
    const inIdx = Math.min(5, listed.length) - 1, outIdx = s.ops.length - 1
    if (inIdx >= 0) q.push({ id: `${app}-listed`, ask: `In graph.world for app "${app}", what is the value at path "${listed[inIdx]!.path}"? (number)`, answer: String(listed[inIdx]!.value), inPayload: true })
    if (s.ops.length > listed.length) q.push({ id: `${app}-beyond`, ask: `In graph.world for app "${app}", what is the value at path "${s.ops[outIdx]!.path}"? (number, or "unknown" if that path is not listed)`, answer: 'unknown', inPayload: false })
    q.push({ id: `${app}-total`, ask: `How many objects in total does app "${app}" really have (not only the listed ones)? (integer, or "unknown")`, answer: String(s.ops.length), inPayload: true })
  }
  void name
  return { graph: req.graph, questions: q, nodes, fit: req.fit }
}
const READ_INSTRUCTION = (qs: readonly ReadQuestion[]) => `READ-ONLY CHECK. Do not change the graph. Answer strictly from the graph data in this message; if the data does not contain the answer, answer "unknown" (never guess). Reply JSON {"summary": "<answers>", "steps": [{"unable": "read-only check"}]} where <answers> is exactly ${qs.map((q) => `${q.id}=<answer>`).join('; ')}. Questions: ${qs.map((q) => `[${q.id}] ${q.ask}`).join(' ')}`
/** 지시 글 상한(2000자 — connections.cjs) 안에 들게 질문을 묶음으로 나눔 */
export function questionBatches(qs: readonly ReadQuestion[], max = 1900): ReadQuestion[][] {
  const out: ReadQuestion[][] = [[]]
  for (const q of qs) { const cur = out[out.length - 1]!; if (cur.length && READ_INSTRUCTION([...cur, q]).length > max) out.push([q]); else cur.push(q) }
  return out
}
export function gradeAnswers(qs: readonly ReadQuestion[], content: string): ReadReport['questions'] {
  let summary = ''
  try { summary = String((JSON.parse(content) as { summary?: unknown }).summary ?? '') } catch { summary = content }
  const got = new Map(summary.split(/;\s*/).map((kv) => { const i = kv.indexOf('='); return [kv.slice(0, i).trim(), kv.slice(i + 1).trim().replace(/^"|"$/g, '')] as const }))
  const same = (a: string, b: string) => (a.toLowerCase() === b.toLowerCase()) || (Number.isFinite(Number(a)) && Number.isFinite(Number(b)) && a !== '' && Math.abs(Number(a) - Number(b)) < 1e-9)
  return qs.map((q) => { const g = got.get(q.id) ?? ''; return { ...q, got: g.slice(0, 60), right: same(g, q.answer) } })
}
export async function runRead(name: string, nodes: number, world: WorldInputs, model: string, ask: Ask, grade: Grade = 'real-ai', focusLabel?: string): Promise<ReadReport> {
  const c = readCase(name, nodes, world, focusLabel), chars = JSON.stringify(c.graph).length, t0 = Date.now()
  const worldListed = Object.fromEntries(c.graph.world.apps.map((a) => [a.app, a.note]))
  const head = { case: name, model, grade, nodes: c.nodes, graphChars: chars, overLimit: chars > GRAPH_MAX, worldListed, fit: c.fit }
  const graded: ReadReport['questions'] = []
  let calls = 0
  try {
    for (const batch of questionBatches(c.questions)) { calls++; const a = await ask({ instruction: READ_INSTRUCTION(batch), graph: c.graph, feedback: null }); graded.push(...gradeAnswers(batch, a.content)) }
    return { ...head, sent: true, rejected: null, calls, questions: graded, right: graded.filter((x) => x.right).length, total: c.questions.length, ms: Date.now() - t0 }
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e), tooLarge = /graph description is too large/.test(msg)
    return { ...head, sent: !tooLarge || graded.length > 0, rejected: tooLarge ? msg : null, calls, questions: graded, right: graded.filter((x) => x.right).length, total: c.questions.length, ms: Date.now() - t0, ...(tooLarge ? {} : { error: msg }) }
  }
}

// ───────────────────────── 3. AI 없이 만든 작품 vs AI가 지은 작품 ─────────────────────────
export const FOLD_BRIEF = '위상 하나를 접은 파형 — sin(위상·2π)·0.62 + sin(위상·2π·3)·0.31 — 을 원리로 삼아, 같은 원리가 소리의 음색과 움직이는 그림 양쪽에 함께 쓰이는 작품을 지어 줘. 0.5초마다 접는 배수가 1 → 2 → 3으로 돌게.'
export interface WorkView { struct: StructView; run: RunView; edit: { node: string; before: string; after: string; changedOutput: boolean; undoneBack: boolean } | null }
const sig = (r: RunView) => JSON.stringify([r.pcm.map((x) => [x.rms, x.peak, x.zeroCrossPerSec]), r.series.map((x) => [x.min, x.max]), r.codeFacts])
/** 사람이 한 줄 고치면 바뀌는가: 첫 식의 첫 숫자를 2배로(명령 경로 node.code.set) → 돌려 본 수치가 달라지는지 → Undo로 돌아오는지 */
export function workView(store: DocumentStore): WorkView {
  const doc = () => store.getCommittedState().document
  const struct = structOf(doc()), run = runView(doc())
  const target = Object.values(doc().composition.nodes).find((n) => n.code?.source && /\d/.test(n.code.source))
  if (!target) return { struct, run, edit: null }
  const before = target.code!.source, after = before.replace(/(\d+(?:\.\d+)?)/, (m) => String(Number(m) * 2 || 2))
  const res = store.dispatch({ id: `edit-${target.id}`, label: '사람이 한 줄 고침', origin: 'user', ops: [{ type: 'node.code.set', args: { nodeId: target.id, source: after } }] } as never)
  if (!(res as { ok: boolean }).ok) return { struct, run, edit: { node: target.label, before: before.slice(0, 160), after: after.slice(0, 160), changedOutput: false, undoneBack: false } }
  const changed = sig(runView(doc())) !== sig(run)
  store.undo()
  return { struct, run, edit: { node: target.label, before: before.slice(0, 160), after: after.slice(0, 160), changedOutput: changed, undoneBack: sig(runView(doc())) === sig(run) } }
}
export interface CompareReport { model: string; grade: Grade; brief: string; noAi: WorkView & { name: string; madeBy: string; calls: 0 }; ai: (WorkView & { calls: number; ms: number; stop: string; leftCodes: FailureCode[]; summary: string }) | null; aiError?: string; sameLawInAi: { fundamental: boolean; thirdHarmonic: boolean; inSoundAndPicture: boolean } | null; notJudged: string[] }
export async function runCompare(noAi: Project, model: string, ask: Ask, grade: Grade = 'real-ai'): Promise<CompareReport> {
  const a = { ...workView(createDocumentStore(structuredClone(noAi))), name: noAi.name, madeBy: 'AI 호출 없이 직접 작성(Codex 기록 FOLDED-PHASE-20261118 — 제작 시간 기록 없음)', calls: 0 as const }
  const store = createDocumentStore(aiCanvasProject()), base = store.getCommittedState(), req = buildRequest(base, null, NONE, undefined), t0 = Date.now()
  const head = { model, grade, brief: FOLD_BRIEF, noAi: a, notJudged: ['미적 우열', '사람이 듣고 본 인상', '실제 GPU 그림·실시간 소리(여기 수치는 Node 근사 관찰)'] }
  let n = 0
  try {
    const r = await planWithRepair(async (feedback) => (await ask({ instruction: FOLD_BRIEF, graph: req.graph, feedback })).content, base, 3, () => `fold-ai-${++n}`, req.observe, undefined, req.parse)
    const left = [...new Set((r.attempts[r.attempts.length - 1]?.failures ?? []).map((f) => f.code))]
    if (!r.outcome.ok) return { ...head, ai: null, aiError: `${r.stop}: ${r.outcome.problems.slice(0, 2).join(' · ')}`, sameLawInAi: null }
    applyProposal(store, r.outcome.proposal)
    const w = workView(store), src = w.struct.codes
    const has = (re: RegExp) => src.filter((c) => re.test(c.source.replace(/\s+/g, '')))
    const third = has(/\*3(?![\d.])|(?<![\d.])3\*/), fund = has(/sin\(/) // 3배음이 글로 쓴 3인가(0.31·0.3은 아님 — 11-18 첫 판 정규식이 0.3*를 3배로 잘못 셌음)
    return { ...head, ai: { ...w, calls: r.calls, ms: Date.now() - t0, stop: r.stop, leftCodes: left, summary: r.outcome.summary }, sameLawInAi: { fundamental: fund.length > 0, thirdHarmonic: third.length > 0, inSoundAndPicture: src.some((c) => /voice|audio/.test(c.kind)) && src.some((c) => /visual|picture/.test(c.kind)) } }
  } catch (e) { return { ...head, ai: null, aiError: e instanceof Error ? e.message : String(e), sameLawInAi: null } }
}

// ───────────────────────── 실행 ─────────────────────────
export async function main(argv: string[]) {
  const mode = argv[0], arg = (k: string) => { const i = argv.indexOf(k); return i >= 0 ? argv[i + 1] : undefined }
  const model = arg('--model')
  if (!model || !['arms', 'read', 'compare'].includes(mode ?? '')) { console.error('사용법: node tools/ai-r4-run-entry.ts <arms|read|compare> --model <Ollama 모델 | cli:claude | cli:codex> [--out 폴더]'); process.exit(2) }
  const conn = createRequire(import.meta.url)('../../desktop/connections.cjs') as { setLocalModel(x: { model: string }): Promise<{ chosen: string }>; askLocalAIPlan: Ask }
  try { await conn.setLocalModel({ model }) } catch (e) { console.error(`${model}: 고를 수 없음 — ${e instanceof Error ? e.message : String(e)}`); process.exit(1) }
  const ask = conn.askLocalAIPlan
  let body: Record<string, unknown>
  if (mode === 'arms') {
    const tests = TESTS.filter((t) => !arg('--tests') || arg('--tests')!.split(',').includes(t.id)), arms = ARMS.filter((a) => !arg('--arms') || arg('--arms')!.split(',').includes(a))
    const reports: ArmReport[] = []
    for (const t of tests) for (const a of arms) { const r = await runArm(t, a, model, ask); reports.push(r); console.log(`${t.id} ${a}: ${r.ok ? 'OK' : 'NO'} · ${r.stop} · ${r.calls}번 · ${r.ms}ms · ${r.firstCodes.join('+') || '-'} → ${r.leftCodes.join('+') || '-'}${r.error ? ` · ${r.error.slice(0, 160)}` : ''}`) }
    console.log(armTable(reports))
    body = { about: 'CW-706 A/B/C × TEST 01~04(바깥 앱 없이 앱 안 계산으로 옮긴 과제) — 군당 1회(프로토콜 권고 3~5회에 못 미침)', tests: tests.map((t) => ({ id: t.id, origin: t.origin, app: t.app, brief: t.brief, needsRealApp: t.needsRealApp, skillNotes: t.skill.length })), arms: { A: '모델 + 도구(노드·포트·종류·단계 모양)만 · 1번', B: 'A + 식 언어·규칙 문서 + 과제별 기술 묶음 · 1번', C: 'B + 관찰·실행 계약·코드 관찰 + 고치기 · 3번까지' }, reports }
  } else if (mode === 'read') {
    const worldFull: WorldInputs = { td: syntheticStructure('td', 40), blender: syntheticStructure('blender', 30), max: syntheticStructure('max', 94), ableton: syntheticStructure('live', 50) }
    const reports: ReadReport[] = []
    for (const [name, nodes, world, focus] of [['small-20', 20, worldFull, undefined], ['large-150', 150, worldFull, undefined], ['over-limit-400', 400, worldFull, 'law-240']] as const) { if (arg('--cases') && !arg('--cases')!.split(',').includes(name)) continue; const r = await runRead(name, nodes, world, model, ask, 'real-ai', focus); reports.push(r); console.log(`${name}: 노드 ${r.nodes} · ${r.graphChars}자 · ${r.rejected ? `거절(${r.rejected})` : `맞음 ${r.right}/${r.total}`}${r.error ? ` · ${r.error.slice(0, 160)}` : ''}`) }
    body = { about: '실제 모델이 작품 그래프·바깥 구조를 읽는가 — 구조에만 있는 사실을 물어 정답과 대조', worldKind: 'synthetic(받은 구조와 같은 모양의 시험 구조 — 실제 앱에서 받은 것이 아님)', limits: { graphChars: GRAPH_MAX, worldValuesPerApp: 24 }, reports }
  } else {
    const file = resolve(arg('--noai') ?? fileURLToPath(new URL('../../docs/working/evidence/FOLDED-PHASE-20261118/fold-project.json', import.meta.url)))
    const parsed = parseProject(readFileSync(file, 'utf8'))
    if (!parsed.ok) { console.error(`작품을 못 읽음: ${parsed.error.message}`); process.exit(1) }
    const r = await runCompare(parsed.document, model, ask)
    console.log(r.ai ? `AI 작품: ${r.ai.stop} · ${r.ai.calls}번 · ${r.ai.ms}ms · 노드 ${r.ai.struct.nodes} · 고치면 바뀜 ${r.ai.edit?.changedOutput}` : `AI 작품 실패: ${r.aiError}`)
    body = { about: 'AI 없이 만든 〈접힌 파동〉 vs 같은 주제를 실제 모델이 지은 작품 — 구조·돌려 본 수치·한 줄 고치기·부름 수(미적 우열은 판정하지 않음)', ...r }
  }
  const dir = resolve(arg('--out') ?? fileURLToPath(new URL('../../docs/working/evidence/AI-R4-20261118/', import.meta.url)))
  mkdirSync(dir, { recursive: true })
  const out = resolve(dir, `${mode}-${model.replace(/[^\w.-]+/g, '_')}-${new Date().toISOString().replace(/[:.]/g, '-')}.json`)
  if (existsSync(out)) { console.error(`이미 있는 파일에는 쓰지 않아요: ${out}`); process.exit(2) }
  writeFileSync(out, JSON.stringify({ at: new Date().toISOString(), mode, model, route: model.startsWith('cli:') ? `subscription-cli ${model}` : 'local-ollama 127.0.0.1:11434', paidApi: 'none', node: process.version, platform: process.platform, ...body }, null, 2))
  console.log(`기록: ${out}`)
}
