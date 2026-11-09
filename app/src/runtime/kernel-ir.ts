/**
 * PK-13 [P/GATED] — Typed Program IR v2(생성법·계산법의 **순수 데이터**) + **실행하지 않는** 미리 검사(preview).
 *
 * 무엇: 스펙 §14·§14.1 GeneratedKernel을 그대로 옮긴 모양 — 타입·단위·시간 도메인, 상태 슬롯, 결정성, effect 선언, 자원 예산,
 * 시험·증거, 출처(provenance), 채택 상태(experimental → tested-on-fixture → real-app-verified → user-registered).
 * 이 파일은 어떤 코드도 **실행하지 않는다**(eval·new Function·Worker·WebAssembly·셰이더 없음). 식(expr-v1)은 parseExpr로 **읽기만** 한다.
 * 새 실행기(A WASM · B 격리 JS · C 전문 DSP · D GPU)는 사용자 결정 ADR-02/CODE-NODE-Q 전에는 만들지 않는다 — 여기서는 "gated"로만 표시.
 *
 * 열린 범위(OPEN-CREATIVE): 예술적 종류·용도 목록이 없다. language·tags·단위 이름은 열린 글이고, 모르는 언어도 **저장**은 된다(실행만 막힘).
 * 상한(ENV_BUDGETS)은 **환경 자원 예산의 임시 정책(ASSUMPTION)** 이지 표현의 상한이 아니다 — 넘으면 "실시간에서는 못 돎(오프라인은 됨)"처럼
 * 어디서 막히는지만 말하고 지우거나 몰래 자르지 않는다.
 *
 * 차용: SSA/데이터흐름 IR(LLVM·Faust의 신호 그래프), 되먹임은 상태 슬롯을 거쳐서만(Max gen~ History · Faust `~` · LOOP-01 "숨은 지연 없음"),
 * 효과 선언(effect system — Koka/Eff 계열의 "선언한 효과만"), 정적 반복 상한(GLSL ES 루프 규칙). 그대로 복제가 아니라 우리 그래프 계약
 * (model/types.ts EffectKind·StateSlot·TYPE-01 단위)과 맞물리게 줄이고 바꿈.
 */
import { FUNCS, MAX_NAMES, MAX_NODES, STATE_LIMIT, parseExpr, type Expr } from '../model/expr.ts'
import type { EffectKind } from '../model/types.ts'
import { fnv1a } from '../loop/closure.ts'

export const KERNEL_IR_VERSION = 2 as const

// ─────────────────────────────────────────────── 타입·시간 도메인

/** 계산이 한 걸음 도는 시계. 'offline' = 실시간이 아닌 미리 그리기(예산이 큼). */
export type TimeDomain = 'sample' | 'block' | 'frame' | 'control' | 'event' | 'offline'
export const TIME_DOMAINS: readonly TimeDomain[] = ['sample', 'block', 'frame', 'control', 'event', 'offline']
/** 빠르기 순서(클수록 빠름). event·offline은 따로 다룬다. */
const RATE: Record<'sample' | 'block' | 'frame' | 'control', number> = { sample: 4, block: 3, frame: 2, control: 1 }
const isRealtime = (d: TimeDomain) => d !== 'offline'

export type ScalarT = { t: 'f64' } | { t: 'i32' } | { t: 'bool' }
export type IrType =
  | ScalarT
  | { t: 'vec'; n: 2 | 3 | 4 }
  | { t: 'mat'; rows: 2 | 3 | 4; cols: 2 | 3 | 4 }
  /** 고정 길이 f64 버퍼(자라지 않음 — 길이는 선언 때 정함) */
  | { t: 'buffer'; len: number }
  /** 사건 흐름 — 한 걸음에 받을 수 있는 최대 수(capacity) 고정 */
  | { t: 'event'; capacity: number }
  /** 관계(이웃 그래프 — PD-08 state 도메인): 최대 정점·간선 수 고정 */
  | { t: 'graph'; maxNodes: number; maxEdges: number }

export interface KernelPort {
  id: string
  label?: string
  type: IrType
  /** TYPE-01 단위 이름(열림 — 모르는 이름은 "모름", 막지 않음) */
  unit?: string
  rate: TimeDomain
  range?: [number, number]
  /** 커널보다 빠른 입력을 받을 때 **명시** 줄이기(숨은 변환 없음) */
  reduce?: 'last' | 'mean' | 'max' | 'rms'
  tags?: string[]
}
export interface KernelParam { id: string; label: string; base: number; min: number; max: number; unit?: string }

export interface KernelStateSlot {
  id: string
  type: IrType
  init: number | number[]
  /** 이 슬롯 값의 범위. 없으면 ±STATE_LIMIT(지금 식 언어와 같음) */
  range?: [number, number]
  /** 넘으면 무엇을 하나 — 조용한 선택지는 없다(모두 세어서 알림) */
  onOverflow: 'clamp-and-report' | 'wrap-and-report' | 'reset-and-report'
  serialize: 'exact' | 'lossy' | 'opaque'
  restore: 'exact' | 'reinit'
  /** STATE-01: 알고리즘을 바꿀 때 이어받는 기준 */
  version: number
}

export interface Determinism { level: 'yes' | 'conditional' | 'no'; conditions?: string[]; seeds?: string[] }

/**
 * 커널 effect(스펙 §14.1 [read-file, network, device, gpu, audio] + 그래프 계약 EffectKind와 맞물림).
 * random-seeded = 상태 슬롯을 시드로 쓰는 결정적 난수 · random-unseeded = 재현 불가.
 */
export type KernelEffect = 'pure' | 'stateful' | 'reads-time' | 'random-seeded' | 'random-unseeded' | 'read-file' | 'network' | 'device-input' | 'device-output' | 'gpu' | 'audio-output' | 'external-write'
export const KERNEL_EFFECTS: readonly KernelEffect[] = ['pure', 'stateful', 'reads-time', 'random-seeded', 'random-unseeded', 'read-file', 'network', 'device-input', 'device-output', 'gpu', 'audio-output', 'external-write']
/** 권한이 있어야 하는 effect(바깥에 닿음) */
export const PERMISSION_EFFECTS: readonly KernelEffect[] = ['read-file', 'network', 'device-input', 'external-write']

export interface KernelBudgets {
  /** 한 걸음(샘플·바퀴·프레임) 계산 수 상한 — 정적 추정과 비교 */
  opsPerStep: number
  memoryMiB: number
  allocationsPerCallback: number
  maxIterations: number
  /** 시계 1초 분량을 계산하는 데 쓰는 벽시계 ms(측정값 — 정적 검사 안 함, 증거로만) */
  cpuMs?: number
}
export interface NumericPolicy { nonFinite: 'zero-and-report'; overflow: 'clamp-and-report' | 'wrap-and-report' }

export type AdverseCase = 'nan' | 'inf' | 'huge' | 'denormal' | 'step-jump' | 'silence' | 'high-frequency' | 'growing-state'
export const ADVERSE_CASES: readonly AdverseCase[] = ['nan', 'inf', 'huge', 'denormal', 'step-jump', 'silence', 'high-frequency', 'growing-state']
export type EvidenceGrade = 'E1' | 'E2' | 'E3' | 'E4' | 'E5'
export interface KernelEvidence {
  kind: 'fixture' | 'adverse' | 'fuzz' | 'long-run' | 'audio-realtime' | 'real-app' | 'human'
  pass: boolean
  grade: EvidenceGrade
  /** 이 증거가 붙은 원문 — 원문이 바뀌면 증거는 낡음(채택 상태가 experimental로 돌아감) */
  sourceHash: string
  sha?: string
  env?: string
  at: string
}
export interface KernelTests {
  fixtures: { name: string; inputs: Record<string, number | number[]>; steps: number; expect?: { port: string; value: number; tol: number }[] }[]
  adverseInput: AdverseCase[]
  fuzz?: { runs: number; seed: number }
  longRun?: { seconds: number }
  audioRealtime?: { sampleRates: number[]; blockSizes: number[] }
  results: KernelEvidence[]
}
export interface KernelProvenance { author: 'human' | 'ai' | 'mixed'; prompt?: string; model?: string; revision: number | string; sourceRefs: string[]; parent?: string }
export type AdoptionStatus = 'experimental' | 'tested-on-fixture' | 'real-app-verified' | 'user-registered'
export const ADOPTION_ORDER: readonly AdoptionStatus[] = ['experimental', 'tested-on-fixture', 'real-app-verified', 'user-registered']

// ─────────────────────────────────────────────── 본문(body)

type Ref = string
/** IR v2 본문의 한 칸. 앞에서 만든 id만 참조(같은 걸음 안 고리 없음 — 되먹임은 state.read/write로만, 한 걸음 지연). */
export type IrNode =
  | { id: Ref; op: 'const'; type: IrType; value: number | number[] }
  | { id: Ref; op: 'input'; port: string }
  | { id: Ref; op: 'param'; param: string }
  | { id: Ref; op: 'arg'; arg: string }
  | { id: Ref; op: 'time'; which: 't' | 'dt' | 'rate' | 'index' }
  | { id: Ref; op: 'state.read'; slot: string }
  | { id: Ref; op: 'state.write'; slot: string; value: Ref }
  | { id: Ref; op: 'math'; fn: string; args: Ref[] }
  | { id: Ref; op: 'select'; cond: Ref; a: Ref; b: Ref }
  | { id: Ref; op: 'pack'; args: Ref[] }
  | { id: Ref; op: 'part'; of: Ref; index: number }
  /** 결정적 난수 — 시드 = i32 상태 슬롯(부를 때마다 그 슬롯을 다음 값으로) */
  | { id: Ref; op: 'rng'; slot: string; dist: 'uniform' | 'normal' }
  /** slot(상태 버퍼) 또는 of(버퍼 값 — 입력 등) 하나에서 읽음. 번호는 길이로 감아 돎 */
  | { id: Ref; op: 'buffer.read'; slot?: string; of?: Ref; index: Ref; interp: 'none' | 'linear' }
  | { id: Ref; op: 'buffer.write'; slot: string; index: Ref; value: Ref }
  | { id: Ref; op: 'graph.degree'; graph: Ref; index: Ref }
  | { id: Ref; op: 'graph.reduce'; graph: Ref; index: Ref; field: Ref; how: 'sum' | 'mean' | 'max' | 'min' }
  | { id: Ref; op: 'event.latest'; port: string }
  | { id: Ref; op: 'event.count'; port: string }
  | { id: Ref; op: 'event.emit'; port: string; when: Ref; value: Ref }
  /** 정적 횟수 반복 — carry는 반복마다 넘기는 값, next는 body 안 id(carry 순서대로) */
  | { id: Ref; op: 'loop'; count: number; carry: { id: string; init: Ref }[]; body: IrNode[]; next: Ref[] }
  | { id: Ref; op: 'loop.index' }
  | { id: Ref; op: 'loop.carry'; carry: string }
  | { id: Ref; op: 'loop.result'; loop: Ref; carry: string }
  | { id: Ref; op: 'call'; fn: string; args: Ref[] }
  | { id: Ref; op: 'output'; port: string; value: Ref }
export interface IrFunction { id: string; params: { id: string; type: IrType }[]; body: IrNode[]; returns: Ref }
export interface IrProgram { functions?: IrFunction[]; steps: IrNode[] }

/** expr-v1 = 지금 식 언어(model/expr.ts) · ir-v2 = 위 데이터 · 그 밖의 언어(js·wasm·glsl·gen~·faust·python… 열림)는 **저장만**, 실행기 없음(ADR-02) */
export type KernelBody = { lang: 'expr-v1'; source: string } | { lang: 'ir-v2'; program: IrProgram } | { lang: string; source: string }

export interface GeneratedKernel {
  ir: typeof KERNEL_IR_VERSION
  id: string
  label: string
  tags?: string[]
  body: KernelBody
  /** body + signature + 상태 슬롯의 지문(kernelHash) — 증거가 이 값에 묶인다 */
  sourceHash: string
  signature: { inputs: KernelPort[]; outputs: KernelPort[]; params?: KernelParam[] }
  timeDomain: TimeDomain
  stateSlots: KernelStateSlot[]
  deterministic: Determinism
  effects: KernelEffect[]
  numeric: NumericPolicy
  budgets: KernelBudgets
  tests: KernelTests
  provenance: KernelProvenance
  adoptionStatus: AdoptionStatus
}

// ─────────────────────────────────────────────── 환경 예산(임시 정책)

/**
 * ASSUMPTION(PK-13, 2026-11-09): 시간 도메인별 **환경** 예산. 예술적 상한이 아님 — 실행 환경(소리 스레드·화면 바퀴…)이 견디는 양의 임시 추정.
 * sample 64 계산/샘플: 이 클라우드(2 vCPU Xeon 2.1GHz, Node 22)에서 지금 AudioWorklet 해석기(cw-expr-voice)를 잰 값 —
 * 계산 하나 ≈ 30~56ns/샘플, 128프레임 블록 2.667ms 안에 목소리 4개가 절반 이하를 쓰려면 목소리당 ≈ 50~90 계산(보고서 PK-13 측정).
 * 사용자 PC·Chromium 소리 스레드에서 다시 재야 한다(UNVERIFIED). 넘는 커널은 저장·오프라인 렌더는 된다.
 */
export const ENV_BUDGETS: Readonly<Record<TimeDomain, KernelBudgets>> = {
  sample: { opsPerStep: 64, memoryMiB: 4, allocationsPerCallback: 0, maxIterations: 64 },
  block: { opsPerStep: 64 * 128, memoryMiB: 8, allocationsPerCallback: 0, maxIterations: 4096 },
  frame: { opsPerStep: 200_000, memoryMiB: 64, allocationsPerCallback: 64, maxIterations: 100_000 },
  control: { opsPerStep: 4000, memoryMiB: 16, allocationsPerCallback: 1000, maxIterations: 1024 },
  event: { opsPerStep: 4000, memoryMiB: 16, allocationsPerCallback: 1000, maxIterations: 1024 },
  offline: { opsPerStep: 10_000_000, memoryMiB: 512, allocationsPerCallback: Number.MAX_SAFE_INTEGER, maxIterations: 1_000_000 },
}

// ─────────────────────────────────────────────── 실행기 후보(스펙 §14 3번)

export type ExecutorId = 'expr-interpreter' | 'A-wasm' | 'B-isolated-js' | 'C-external-dsp' | 'D-gpu-shader'
export interface ExecutorCandidate { id: ExecutorId; state: 'available' | 'gated' | 'unsuitable'; why: string }
const GATED = 'ADR-02 / CODE-NODE-Q 사용자 결정 전 — 실행기 없음(설계·IR까지만)'
const LANG_EXECUTOR: Record<string, ExecutorId> = { js: 'B-isolated-js', javascript: 'B-isolated-js', wasm: 'A-wasm', wat: 'A-wasm', glsl: 'D-gpu-shader', wgsl: 'D-gpu-shader', gen: 'C-external-dsp', 'gen~': 'C-external-dsp', faust: 'C-external-dsp' }

// ─────────────────────────────────────────────── 검사 결과

export type PreviewStage = 'document' | 'parse' | 'type' | 'resource' | 'effect' | 'permission' | 'promotion'
/**
 * blocks: 무엇을 막는가 — 'document' IR 문서 자체가 성립 안 함(원문 글은 따로 남길 수 있음) · 'run' 어디서도 못 돎 ·
 * 'realtime' 실시간 도메인에서만 못 돎(오프라인 가능) · 'promotion' 채택 상태를 올리지 못함 · null 알림만.
 */
export interface PreviewIssue { stage: PreviewStage; code: string; blocks: 'document' | 'run' | 'realtime' | 'promotion' | null; message: string; at?: string }
export interface StaticEstimate { opsPerStep: number; stateBytes: number; maxIterations: number; allocationsPerCallback: number; allocationNote?: string }
export interface PreviewReport {
  /** IR 문서로 성립(blocks 'document' 없음) */
  documentOk: boolean
  /** 지금 있는 실행기로 돌릴 수 있음(실행은 하지 않음 — 할 수 있는지만) */
  runnableNow: boolean
  realtimeOk: boolean
  issues: PreviewIssue[]
  inferred: { effects: KernelEffect[]; determinism: Determinism['level']; estimate: StaticEstimate }
  executors: ExecutorCandidate[]
  /** 이 검사는 코드를 실행하지 않았다 — 늘 true(시험이 지킴) */
  executed: false
}
export interface PreviewEnv { grants?: readonly KernelEffect[]; budgets?: Partial<Record<TimeDomain, Partial<KernelBudgets>>> }

// ─────────────────────────────────────────────── 지문

const canonical = (v: unknown): string => {
  if (Array.isArray(v)) return `[${v.map(canonical).join(',')}]`
  if (v && typeof v === 'object') return `{${Object.keys(v).sort().filter((k) => (v as Record<string, unknown>)[k] !== undefined).map((k) => `${JSON.stringify(k)}:${canonical((v as Record<string, unknown>)[k])}`).join(',')}}`
  return JSON.stringify(v) ?? 'null'
}
/** 커널 지문: 계산을 바꾸는 것(본문·입출력·매개변수·상태 슬롯·시간 도메인)만. 64비트(FNV-1a 두 번) — 암호 해시 아님(위조 방지 아님, ASSUMPTION). */
export function kernelHash(k: Pick<GeneratedKernel, 'body' | 'signature' | 'stateSlots' | 'timeDomain'>): string {
  const s = canonical({ body: k.body, signature: k.signature, stateSlots: k.stateSlots, timeDomain: k.timeDomain })
  return fnv1a(s) + fnv1a(`${s.length}:${s}`)
}

// ─────────────────────────────────────────────── 작은 도구

const fin = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v)
const posInt = (v: unknown, max = Number.MAX_SAFE_INTEGER): v is number => typeof v === 'number' && Number.isInteger(v) && v >= 1 && v <= max
const isStr = (v: unknown): v is string => typeof v === 'string' && v.length > 0
const typeName = (t: IrType): string => t.t === 'vec' ? `vec${t.n}` : t.t === 'mat' ? `mat${t.rows}x${t.cols}` : t.t === 'buffer' ? `buffer[${t.len}]` : t.t === 'event' ? `event(${t.capacity})` : t.t === 'graph' ? `graph(${t.maxNodes},${t.maxEdges})` : t.t
const isScalar = (t: IrType): t is ScalarT => t.t === 'f64' || t.t === 'i32' || t.t === 'bool'
const F64: IrType = { t: 'f64' }
const BOOL: IrType = { t: 'bool' }
const sameType = (a: IrType, b: IrType) => canonical(a) === canonical(b)
/** 값 칸 수(상태 바이트·비용 계산) */
const width = (t: IrType): number => t.t === 'vec' ? t.n : t.t === 'mat' ? t.rows * t.cols : t.t === 'buffer' ? t.len : t.t === 'event' ? t.capacity : t.t === 'graph' ? t.maxNodes + t.maxEdges : 1
const bytesOf = (t: IrType): number => t.t === 'i32' || t.t === 'bool' ? 4 : t.t === 'graph' ? 4 * (t.maxNodes + 1 + t.maxEdges) : 8 * width(t)

/** IrType 모양 검사(문서 단계) — 크기는 유한 양의 정수 */
function typeProblem(t: unknown): string | null {
  if (!t || typeof t !== 'object') return '타입이 없어요'
  const x = t as Record<string, unknown>
  switch (x.t) {
    case 'f64': case 'i32': case 'bool': return null
    case 'vec': return x.n === 2 || x.n === 3 || x.n === 4 ? null : 'vec 크기는 2·3·4'
    case 'mat': return [2, 3, 4].includes(x.rows as number) && [2, 3, 4].includes(x.cols as number) ? null : 'mat 크기는 2~4'
    case 'buffer': return posInt(x.len) ? null : '버퍼 길이는 1 이상의 정수(자라지 않는 고정 길이)'
    case 'event': return posInt(x.capacity) ? null : '사건 capacity는 1 이상의 정수(한 걸음에 받는 최대 수)'
    case 'graph': return posInt(x.maxNodes) && posInt(x.maxEdges) ? null : '그래프 maxNodes·maxEdges는 1 이상의 정수'
    default: return `모르는 타입 "${String(x.t)}"`
  }
}

// ─────────────────────────────────────────────── expr-v1 (지금 식 언어) 구조 검사·비용

const EXPR_VARS = new Set(['x', 't', 'pi', 'prev', 'px', 'dt'])
const EXPR_UN = new Set(['-', '!'])
const EXPR_BIN = new Set(['+', '-', '*', '/', '%', '^', '<', '>', '<=', '>=', '==', '!=', '&&', '||'])
/**
 * 바깥(JSON·포트 메시지·AI 답)에서 온 식 **트리**를 원문 없이 받을 때의 구조 검사. parseExpr를 거친 트리는 늘 통과한다.
 * 왜: 소리 스레드 처리기는 `F[e.fn]`을 hasOwn 없이 찾아서, 손으로 만든 트리(fn "constructor"·"__proto__")가 처리기를 멈추게 할 수 있다
 * (지금은 트리가 늘 parseExpr에서 오므로 실제 길은 없음 — 요청 PK-13-kernel R-3). 실행하지 않고 모양만 본다.
 */
export function validateExprAst(e: unknown, names: number): { ok: true; nodes: number; calls: number } | { ok: false; error: string } {
  let nodes = 0, calls = 0
  const bad = (m: string): never => { throw new Error(m) }
  const walk = (v: unknown): void => {
    if (++nodes > MAX_NODES) bad(`식 트리가 ${MAX_NODES}칸을 넘어요`)
    if (!v || typeof v !== 'object') bad('트리 칸이 객체가 아니에요')
    const x = v as Record<string, unknown>
    switch (x.k) {
      case 'num': if (!fin(x.v)) bad('숫자가 유한하지 않아요(NaN·∞)'); return
      case 'var': if (typeof x.name !== 'string' || !EXPR_VARS.has(x.name)) bad(`모르는 변수 ${String(x.name)}`); return
      case 'name': if (typeof x.i !== 'number' || !Number.isInteger(x.i) || x.i < 0 || x.i >= names) bad(`상태 번호 ${String(x.i)}가 범위 밖`); return
      case 'un': if (!EXPR_UN.has(x.op as string)) bad(`모르는 단항 ${String(x.op)}`); walk(x.a); return
      case 'bin': if (!EXPR_BIN.has(x.op as string)) bad(`모르는 연산 ${String(x.op)}`); walk(x.a); walk(x.b); return
      case 'if': walk(x.c); walk(x.a); walk(x.b); return
      case 'call': {
        if (typeof x.fn !== 'string' || !Object.hasOwn(FUNCS, x.fn)) bad(`모르는 함수 ${String(x.fn)}`)
        const arity = FUNCS[x.fn as keyof typeof FUNCS][0]
        if (!Array.isArray(x.args) || x.args.length !== arity) bad(`${String(x.fn)}는 값 ${arity}개`)
        calls++; (x.args as unknown[]).forEach(walk); return
      }
      default: bad(`모르는 칸 ${String(x.k)}`)
    }
  }
  try { walk(e); return { ok: true, nodes, calls } } catch (err) { return { ok: false, error: (err as Error).message } }
}
function exprCost(ast: Expr, sets: { e: Expr }[]): { nodes: number; calls: number } {
  let nodes = 0, calls = 0
  const walk = (e: Expr): void => { nodes++; if (e.k === 'call') { calls++; e.args.forEach(walk) } else if (e.k === 'un') walk(e.a); else if (e.k === 'bin') { walk(e.a); walk(e.b) } else if (e.k === 'if') { walk(e.c); walk(e.a); walk(e.b) } }
  walk(ast); for (const s of sets) walk(s.e)
  return { nodes, calls }
}

// ─────────────────────────────────────────────── expr-v1 → IR v2 겉옷(lift)

export interface LiftOptions { id: string; label?: string; timeDomain: 'sample' | 'control'; provenance?: KernelProvenance; tags?: string[] }
/**
 * Expression IR v1(지금 식 한 줄)을 GeneratedKernel 겉옷으로 — 본문은 **식 원문 그대로**(AST·시험·실행 경로 불변).
 * 이름 붙인 상태·prev·px → 상태 슬롯(PK-09가 담는 것과 같은 것), effect는 식에서 추론(node.code.set 규칙과 같음).
 */
export function liftExprV1(source: string, o: LiftOptions): { ok: true; kernel: GeneratedKernel } | { ok: false; error: string; at: number } {
  const p = parseExpr(source)
  if (!p.ok) return { ok: false, error: p.error, at: p.at }
  const usesPrev = /\bprev\b/.test(source), usesPx = /\bpx\b/.test(source), usesDt = /\bdt\b/.test(source)
  const slot = (id: string): KernelStateSlot => ({ id, type: F64, init: 0, range: [-STATE_LIMIT, STATE_LIMIT], onOverflow: 'clamp-and-report', serialize: 'exact', restore: 'exact', version: 1 })
  const stateSlots = [...p.names.map(slot), ...(usesPrev ? [slot('prev')] : []), ...(usesPx ? [slot('px')] : [])]
  const effects: KernelEffect[] = [...(p.usesState ? ['stateful' as const] : []), ...(p.usesTime ? ['reads-time' as const] : [])]
  const cost = exprCost(p.ast, p.sets)
  const conditions = [...(usesDt ? [o.timeDomain === 'sample' ? '같은 샘플률(dt = 1/샘플률)' : '같은 바퀴 간격(dt)'] : []), ...(o.timeDomain === 'sample' ? ['소리 쪽 x는 32비트 AudioParam(메인 계산과 혼돈 지도는 시간이 지나면 갈라짐)'] : [])]
  const body: KernelBody = { lang: 'expr-v1', source }
  const signature = {
    inputs: [{ id: 'x', type: F64, rate: 'control' as const }],
    outputs: [{ id: 'out', type: F64, rate: o.timeDomain, ...(o.timeDomain === 'sample' ? { range: [-1, 1] as [number, number] } : {}) }],
  }
  const k: GeneratedKernel = {
    ir: KERNEL_IR_VERSION, id: o.id, label: o.label ?? o.id, ...(o.tags ? { tags: o.tags } : {}), body, sourceHash: '', signature, timeDomain: o.timeDomain, stateSlots,
    deterministic: conditions.length ? { level: 'conditional', conditions } : { level: 'yes' },
    effects: effects.length ? effects : ['pure'],
    numeric: { nonFinite: 'zero-and-report', overflow: 'clamp-and-report' },
    budgets: { opsPerStep: cost.nodes, memoryMiB: 1, allocationsPerCallback: exprAllocations(cost.calls, o.timeDomain), maxIterations: 0 },
    tests: { fixtures: [], adverseInput: [], results: [] },
    provenance: o.provenance ?? { author: 'human', revision: 0, sourceRefs: [] },
    adoptionStatus: 'experimental',
  }
  k.sourceHash = kernelHash(k)
  return { ok: true, kernel: k }
}
/** 지금 해석기의 할당(코드를 읽어 센 사실): 소리 스레드 처리기는 call마다 `e.args.map`(배열 1개) — 128샘플 블록이면 ×128 */
const exprAllocations = (calls: number, d: TimeDomain) => calls * (d === 'sample' ? 128 : 1)

// ─────────────────────────────────────────────── IR v2 본문 검사

const MATH_UNARY = new Set(['sin', 'cos', 'tan', 'abs', 'floor', 'ceil', 'round', 'sqrt', 'exp', 'log', 'tanh', 'sign', 'neg', 'fract'])
const MATH_BINARY = new Set(['add', 'sub', 'mul', 'div', 'mod', 'pow', 'min', 'max', 'atan2', 'step'])
const MATH_COMPARE = new Set(['lt', 'gt', 'le', 'ge', 'eq', 'ne'])
const MATH_LOGIC = new Set(['and', 'or', 'not'])
const MATH_TERNARY = new Set(['clamp', 'mix'])
const MATH_VECTOR = new Set(['dot', 'length', 'normalize', 'cross', 'matmul'])
const IMPURE_OPS = new Set(['input', 'param', 'time', 'state.read', 'state.write', 'rng', 'buffer.read', 'buffer.write', 'event.latest', 'event.count', 'event.emit', 'output'])
const KNOWN_OPS = new Set(['const', 'input', 'param', 'arg', 'time', 'state.read', 'state.write', 'math', 'select', 'pack', 'part', 'rng', 'buffer.read', 'buffer.write', 'graph.degree', 'graph.reduce', 'event.latest', 'event.count', 'event.emit', 'loop', 'loop.index', 'loop.carry', 'loop.result', 'call', 'output'])

interface Scope { types: Map<Ref, IrType>; loop?: { carry: Map<string, IrType> }; fnParams?: Map<string, IrType>; loops?: Map<string, Map<string, IrType>> }
interface BodyCtx {
  k: GeneratedKernel
  issues: PreviewIssue[]
  inputs: Map<string, KernelPort>
  outputs: Map<string, KernelPort>
  params: Set<string>
  slots: Map<string, KernelStateSlot>
  fns: Map<string, { fn: IrFunction; ret: IrType | null; cost: number }>
  used: Set<KernelEffect>
  writtenSlots: Set<string>
  writtenOutputs: Set<string>
  maxIter: number
  ids: Set<string>
}

function checkProgram(ctx: BodyCtx, prog: IrProgram): number {
  const add = (code: string, message: string, at?: string, blocks: PreviewIssue['blocks'] = 'run', stage: PreviewStage = 'type') => ctx.issues.push({ stage, code, blocks, message, ...(at ? { at } : {}) })
  if (!prog || !Array.isArray(prog.steps)) { add('no-steps', 'ir-v2 본문에 steps가 없어요', undefined, 'document', 'document'); return 0 }
  // 함수: 앞에서 정의한 함수만 부를 수 있음(재귀·서로 부르기 없음 → 끝남이 보장)
  for (const fn of prog.functions ?? []) {
    if (!isStr(fn.id) || ctx.fns.has(fn.id)) { add('bad-function', `함수 id가 비었거나 겹쳐요: ${String(fn.id)}`, fn.id, 'document', 'document'); continue }
    const params = new Map<string, IrType>()
    for (const pa of fn.params ?? []) { const tp = typeProblem(pa.type); if (tp) add('bad-type', `함수 ${fn.id} 인자 ${pa.id}: ${tp}`, fn.id, 'document', 'document'); else params.set(pa.id, pa.type) }
    const scope: Scope = { types: new Map(), fnParams: params }
    const cost = checkNodes(ctx, fn.body ?? [], scope, `fn:${fn.id}`)
    const ret = scope.types.get(fn.returns) ?? null
    if (!ret) add('bad-ref', `함수 ${fn.id}가 돌려주는 ${String(fn.returns)}가 본문에 없어요`, fn.id)
    ctx.fns.set(fn.id, { fn, ret, cost })
  }
  const cost = checkNodes(ctx, prog.steps, { types: new Map() }, 'steps')
  for (const o of ctx.outputs.keys()) if (!ctx.writtenOutputs.has(o)) add('output-unwritten', `출력 ${o}을 내보내는 output 칸이 없어요`, o)
  return cost
}

/** 칸들을 차례로 검사하고 이 칸들의 비용(계산 수)을 돌려준다. 참조는 앞에서 만든 id만(고리·앞질러 쓰기 = 무효 그래프). */
function checkNodes(ctx: BodyCtx, nodes: IrNode[], scope: Scope, where: string): number {
  let cost = 0
  const add = (code: string, message: string, at?: string, blocks: PreviewIssue['blocks'] = 'run', stage: PreviewStage = 'type') => ctx.issues.push({ stage, code, blocks, message, ...(at ? { at } : {}) })
  const ref = (n: IrNode, r: unknown): IrType | null => {
    if (typeof r !== 'string') { add('bad-ref', `${n.id}: 참조가 글이 아니에요`, n.id); return null }
    const t = scope.types.get(r)
    if (!t) { add('bad-ref', `${n.id}: ${r}는 앞에서 만든 칸이 아니에요(없음·뒤에 있음·고리 — 되먹임은 state.read/write로)`, n.id); return null }
    return t
  }
  for (const n of nodes) {
    if (!n || typeof n !== 'object' || !isStr((n as { id?: unknown }).id)) { add('bad-node', `${where}: id 없는 칸`, undefined, 'document', 'document'); continue }
    if (!KNOWN_OPS.has(n.op)) { add('unknown-op', `${n.id}: 모르는 연산 "${String(n.op)}" — 자라는 자료(push·append)·입출력 연산은 IR에 없음`, n.id, 'document', 'document'); continue }
    if (ctx.ids.has(n.id)) { add('duplicate-id', `칸 id ${n.id}가 겹쳐요`, n.id, 'document', 'document'); continue }
    ctx.ids.add(n.id)
    if (scope.fnParams && IMPURE_OPS.has(n.op) && !(n.op === 'buffer.read' && n.of !== undefined)) { add('impure-function', `${n.id}: 함수 안에서는 ${n.op}를 못 써요(함수는 인자만 받는 순수 계산 — 상태·입력·시간·사건은 걸음에서)`, n.id); continue }
    let out: IrType | null = null
    cost += 1
    switch (n.op) {
      case 'const': {
        const tp = typeProblem(n.type)
        if (tp) { add('bad-type', `${n.id}: ${tp}`, n.id, 'document', 'document'); break }
        const vals = Array.isArray(n.value) ? n.value : [n.value]
        if (!vals.every(fin)) { add('non-finite-const', `${n.id}: 상수가 유한한 수가 아니에요(NaN·∞)`, n.id, 'document', 'document'); break }
        if (vals.length !== (isScalar(n.type) ? 1 : width(n.type)) || n.type.t === 'graph' || n.type.t === 'event') { add('bad-const', `${n.id}: ${typeName(n.type)} 상수의 값 수가 맞지 않아요`, n.id); break }
        out = n.type; break
      }
      case 'input': {
        const p = ctx.inputs.get(n.port)
        if (!p) { add('unknown-port', `${n.id}: 입력 ${n.port}가 signature에 없어요`, n.id); break }
        if (p.type.t === 'event') { add('event-as-value', `${n.id}: 사건 입력 ${n.port}는 event.latest·event.count로 읽어요`, n.id); break }
        out = p.type; break
      }
      case 'param': if (!ctx.params.has(n.param)) add('unknown-param', `${n.id}: 매개변수 ${n.param}가 없어요`, n.id); else out = F64; break
      case 'arg': { const t = scope.fnParams?.get(n.arg); if (!t) add('bad-arg', `${n.id}: 함수 밖이거나 없는 인자 ${n.arg}`, n.id); else out = t; break }
      case 'time': if (!['t', 'dt', 'rate', 'index'].includes(n.which)) add('bad-time', `${n.id}: time.which는 t·dt·rate·index`, n.id); else { if (n.which === 't' || n.which === 'index') ctx.used.add('reads-time'); out = F64 } break
      case 'state.read': { const s = ctx.slots.get(n.slot); if (!s) add('unknown-slot', `${n.id}: 상태 슬롯 ${n.slot}가 없어요`, n.id); else { ctx.used.add('stateful'); out = s.type } break }
      case 'state.write': {
        const s = ctx.slots.get(n.slot), v = ref(n, n.value)
        if (!s) { add('unknown-slot', `${n.id}: 상태 슬롯 ${n.slot}가 없어요`, n.id); break }
        if (scope.loop) { add('write-in-scope', `${n.id}: 상태 쓰기는 반복 밖 맨 위 걸음에서만(한 걸음에 한 번 — 결정적 순서)`, n.id); break }
        if (ctx.writtenSlots.has(n.slot)) { add('double-write', `${n.id}: 슬롯 ${n.slot}를 한 걸음에 두 번 써요`, n.id); break }
        ctx.writtenSlots.add(n.slot); ctx.used.add('stateful')
        if (v && !sameType(v, s.type) && !(isScalar(v) && isScalar(s.type))) add('type-mismatch', `${n.id}: ${typeName(v)}를 ${typeName(s.type)} 슬롯에`, n.id)
        cost += s.type.t === 'buffer' ? 0 : width(s.type) - 1
        break
      }
      case 'math': {
        const args = (Array.isArray(n.args) ? n.args : []).map((a) => ref(n, a))
        if (args.some((a) => !a)) break
        const ts = args as IrType[]
        const arity = MATH_UNARY.has(n.fn) || n.fn === 'not' || n.fn === 'length' || n.fn === 'normalize' ? 1 : MATH_TERNARY.has(n.fn) ? 3 : MATH_BINARY.has(n.fn) || MATH_COMPARE.has(n.fn) || n.fn === 'and' || n.fn === 'or' || n.fn === 'dot' || n.fn === 'cross' || n.fn === 'matmul' ? 2 : -1
        if (arity < 0) { add('unknown-fn', `${n.id}: 모르는 수학 함수 ${n.fn}`, n.id); break }
        if (ts.length !== arity) { add('arity', `${n.id}: ${n.fn}는 값 ${arity}개`, n.id); break }
        if (MATH_VECTOR.has(n.fn)) {
          const [a, b] = ts as [IrType, IrType | undefined]
          if (n.fn === 'matmul') {
            if (a.t !== 'mat' || !b || (b.t !== 'vec' && b.t !== 'mat')) { add('type-mismatch', `${n.id}: matmul(mat, vec|mat)`, n.id); break }
            const inner = b.t === 'vec' ? b.n : b.rows
            if (a.cols !== inner) { add('type-mismatch', `${n.id}: matmul 크기가 맞지 않아요(${typeName(a)} × ${typeName(b)})`, n.id); break }
            out = b.t === 'vec' ? { t: 'vec', n: a.rows } : { t: 'mat', rows: a.rows, cols: b.cols }; cost += a.rows * a.cols * (b.t === 'mat' ? b.cols : 1)
          } else if (a.t !== 'vec' || (b && !sameType(a, b))) add('type-mismatch', `${n.id}: ${n.fn}는 같은 vec끼리`, n.id)
          else if (n.fn === 'cross' && a.n !== 3) add('type-mismatch', `${n.id}: cross는 vec3`, n.id)
          else { out = n.fn === 'dot' || n.fn === 'length' ? F64 : a; cost += a.n * 2 }
          break
        }
        // 성분별: 스칼라끼리, 또는 같은 vec + 스칼라 넓히기
        const vecs = ts.filter((t) => t.t === 'vec')
        if (ts.some((t) => !isScalar(t) && t.t !== 'vec') || vecs.some((v) => !sameType(v, vecs[0]!))) { add('type-mismatch', `${n.id}: ${n.fn}(${ts.map(typeName).join(', ')}) — 성분별 함수는 스칼라·같은 vec만`, n.id); break }
        if (vecs.length && (MATH_COMPARE.has(n.fn) || MATH_LOGIC.has(n.fn))) { add('type-mismatch', `${n.id}: vec 비교·논리는 없음(성분을 part로 꺼내서)`, n.id); break }
        out = vecs[0] ?? (MATH_COMPARE.has(n.fn) || MATH_LOGIC.has(n.fn) ? BOOL : F64)
        cost += width(out) - 1
        break
      }
      case 'select': {
        const c = ref(n, n.cond), a = ref(n, n.a), b = ref(n, n.b)
        if (!c || !a || !b) break
        if (!isScalar(c)) add('type-mismatch', `${n.id}: select 조건은 스칼라`, n.id)
        else if (!sameType(a, b) && !(isScalar(a) && isScalar(b))) add('type-mismatch', `${n.id}: select 두 갈래 타입이 달라요(${typeName(a)} / ${typeName(b)})`, n.id)
        else out = isScalar(a) ? F64 : a
        break
      }
      case 'pack': {
        const ts = (Array.isArray(n.args) ? n.args : []).map((a) => ref(n, a))
        if (ts.some((t) => !t)) break
        if (ts.length < 2 || ts.length > 4 || !ts.every((t) => isScalar(t!))) add('type-mismatch', `${n.id}: pack은 스칼라 2~4개 → vec`, n.id)
        else out = { t: 'vec', n: ts.length as 2 | 3 | 4 }
        break
      }
      case 'part': {
        const t = ref(n, n.of)
        if (!t) break
        if (!Number.isInteger(n.index) || n.index < 0 || n.index >= width(t) || (t.t !== 'vec' && t.t !== 'mat')) add('bad-index', `${n.id}: ${typeName(t)}의 ${String(n.index)}번 성분은 없어요`, n.id)
        else out = F64
        break
      }
      case 'rng': {
        const s = ctx.slots.get(n.slot)
        if (!s || s.type.t !== 'i32') { add('rng-seed', `${n.id}: rng 시드는 i32 상태 슬롯이어야 해요(재현 가능한 난수 — 시드 없는 난수는 IR에 없음)`, n.id); break }
        if (n.dist !== 'uniform' && n.dist !== 'normal') { add('bad-dist', `${n.id}: dist는 uniform·normal`, n.id); break }
        ctx.used.add('random-seeded'); ctx.used.add('stateful'); out = F64; cost += 4
        break
      }
      case 'buffer.read': case 'buffer.write': {
        const fromValue = n.op === 'buffer.read' && n.of !== undefined
        const s = fromValue ? undefined : ctx.slots.get(n.slot ?? ''), src = fromValue ? ref(n, (n as { of: Ref }).of) : s?.type
        const i = ref(n, n.index), v = n.op === 'buffer.write' ? ref(n, n.value) : F64
        if (!src || src.t !== 'buffer') { add('unknown-slot', `${n.id}: 버퍼 ${fromValue ? '값' : `슬롯 ${String(n.slot)}`}가 없어요`, n.id); break }
        if (!i || !v) break
        if (!isScalar(i) || !isScalar(v)) { add('type-mismatch', `${n.id}: 버퍼 번호·값은 스칼라(번호는 길이로 감아 돎 — 자라지 않음)`, n.id); break }
        if (!fromValue) ctx.used.add('stateful')
        if (n.op === 'buffer.read') { out = F64; cost += n.interp === 'linear' ? 3 : 0 }
        break
      }
      case 'graph.degree': case 'graph.reduce': {
        const g = ref(n, n.graph), i = ref(n, n.index)
        if (!g || !i) break
        if (g.t !== 'graph' || !isScalar(i)) { add('type-mismatch', `${n.id}: ${n.op}(graph, 번호)`, n.id); break }
        if (n.op === 'graph.reduce') {
          const f = ref(n, n.field)
          if (!f) break
          if (f.t !== 'buffer') { add('type-mismatch', `${n.id}: graph.reduce field는 버퍼(정점마다 값)`, n.id); break }
          if (!['sum', 'mean', 'max', 'min'].includes(n.how)) { add('bad-reduce', `${n.id}: how는 sum·mean·max·min`, n.id); break }
          cost += g.maxEdges // 최악: 이웃 전부
        }
        out = F64
        break
      }
      case 'event.latest': case 'event.count': case 'event.emit': {
        const p = n.op === 'event.emit' ? ctx.outputs.get(n.port) : ctx.inputs.get(n.port)
        if (!p || p.type.t !== 'event') { add('unknown-port', `${n.id}: 사건 ${n.op === 'event.emit' ? '출력' : '입력'} ${n.port}가 없어요`, n.id); break }
        if (n.op === 'event.emit') { const w = ref(n, n.when), v = ref(n, n.value); if (w && v && (!isScalar(w) || !isScalar(v))) add('type-mismatch', `${n.id}: event.emit(when, value)는 스칼라`, n.id); ctx.writtenOutputs.add(n.port) } else { out = F64; cost += n.op === 'event.count' ? 0 : 1 }
        break
      }
      case 'loop': {
        if (!posInt(n.count)) { add('dynamic-loop', `${n.id}: 반복 횟수는 고정된 1 이상의 정수(실행 중에 정하는 반복·무한 반복 없음)`, n.id); break }
        ctx.maxIter = Math.max(ctx.maxIter, n.count)
        const carry = new Map<string, IrType>()
        for (const c of n.carry ?? []) { const t = ref(n, c.init); if (t) carry.set(c.id, t) }
        const inner: Scope = { types: new Map(scope.types), loop: { carry }, ...(scope.fnParams ? { fnParams: scope.fnParams } : {}) }
        const bodyCost = checkNodes(ctx, n.body ?? [], inner, `loop:${n.id}`)
        if ((n.next ?? []).length !== carry.size) add('loop-next', `${n.id}: next 수가 carry 수와 달라요`, n.id)
        ;(n.next ?? []).forEach((r, i) => { const t = inner.types.get(r), c = [...carry.values()][i]; if (!t) add('bad-ref', `${n.id}: next ${r}가 반복 본문에 없어요`, n.id); else if (c && !sameType(t, c) && !(isScalar(t) && isScalar(c))) add('type-mismatch', `${n.id}: carry ${i} 타입이 바뀌어요`, n.id) })
        scope.loops ??= new Map()
        scope.loops.set(n.id, carry)
        cost += n.count * bodyCost
        break
      }
      case 'loop.index': if (!scope.loop) add('outside-loop', `${n.id}: loop.index는 반복 안에서만`, n.id); else out = F64; break
      case 'loop.carry': { const t = scope.loop?.carry.get(n.carry); if (!t) add('outside-loop', `${n.id}: carry ${n.carry}가 없어요(반복 밖이거나 이름 틀림)`, n.id); else out = t; break }
      case 'loop.result': { const t = scope.loops?.get(n.loop)?.get(n.carry); if (!t) add('bad-ref', `${n.id}: 앞의 반복 ${n.loop}의 carry ${n.carry}가 없어요`, n.id); else out = t; break }
      case 'call': {
        const f = ctx.fns.get(n.fn)
        if (!f) { add('unknown-fn', `${n.id}: 함수 ${n.fn}가 없거나 아직 정의 전(재귀·앞으로 부르기 없음)`, n.id); break }
        const ts = (Array.isArray(n.args) ? n.args : []).map((a) => ref(n, a))
        if (ts.length !== f.fn.params.length) { add('arity', `${n.id}: ${n.fn}는 값 ${f.fn.params.length}개`, n.id); break }
        ts.forEach((t, i) => { const want = f.fn.params[i]!.type; if (t && !sameType(t, want) && !(isScalar(t) && isScalar(want))) add('type-mismatch', `${n.id}: ${n.fn} 인자 ${i}`, n.id) })
        out = f.ret; cost += f.cost
        break
      }
      case 'output': {
        const p = ctx.outputs.get(n.port), v = ref(n, n.value)
        if (!p) { add('unknown-port', `${n.id}: 출력 ${n.port}가 signature에 없어요`, n.id); break }
        if (scope.loop) { add('write-in-scope', `${n.id}: output은 맨 위 걸음에서만`, n.id); break }
        if (ctx.writtenOutputs.has(n.port)) { add('double-write', `${n.id}: 출력 ${n.port}를 두 번 내보내요`, n.id); break }
        ctx.writtenOutputs.add(n.port)
        if (v && !sameType(v, p.type) && !(isScalar(v) && isScalar(p.type))) add('type-mismatch', `${n.id}: ${typeName(v)}를 ${typeName(p.type)} 출력 ${n.port}로`, n.id)
        break
      }
    }
    if (out) scope.types.set(n.id, out)
  }
  return cost
}

// ─────────────────────────────────────────────── 미리 검사(실행 없음)

const severityRank = { document: 0, run: 1, realtime: 2, promotion: 3 } as const

/**
 * 커널을 **실행하지 않고** 검사한다: document(모양) → parse(본문 읽기) → type(타입·그래프) → resource(정적 비용 vs 선언 예산 vs 환경 예산)
 * → effect(쓰는 효과 ⊆ 선언, 결정성 주장) → permission(바깥에 닿는 효과는 허락 + 실시간 도메인 금지) → 실행기 후보.
 * 같은 입력이면 같은 보고(결정적). 원문 글(js 등)에 무엇이 쓰여 있어도 그것을 돌리지 않는다.
 */
export function previewKernel(k: GeneratedKernel, env: PreviewEnv = {}): PreviewReport {
  const issues: PreviewIssue[] = []
  const add = (stage: PreviewStage, code: string, blocks: PreviewIssue['blocks'], message: string, at?: string) => issues.push({ stage, code, blocks, message, ...(at ? { at } : {}) })
  const used = new Set<KernelEffect>()
  let estimate: StaticEstimate = { opsPerStep: 0, stateBytes: 0, maxIterations: 0, allocationsPerCallback: 0 }
  const domain: TimeDomain = TIME_DOMAINS.includes(k?.timeDomain) ? k.timeDomain : 'offline'

  // ── document
  if (!k || typeof k !== 'object') return { documentOk: false, runnableNow: false, realtimeOk: false, issues: [{ stage: 'document', code: 'not-object', blocks: 'document', message: '커널이 객체가 아니에요' }], inferred: { effects: [], determinism: 'no', estimate }, executors: [], executed: false }
  if (k.ir !== KERNEL_IR_VERSION) add('document', 'ir-version', 'document', `IR 판 ${String(k.ir)} — 이 검사기는 ${KERNEL_IR_VERSION}판`)
  if (!isStr(k.id)) add('document', 'no-id', 'document', '커널 id가 없어요')
  if (!TIME_DOMAINS.includes(k.timeDomain)) add('document', 'bad-domain', 'document', `시간 도메인 ${String(k.timeDomain)}`)
  if (!k.body || typeof k.body !== 'object' || !isStr((k.body as { lang?: unknown }).lang)) add('document', 'no-body', 'document', '본문(body.lang)이 없어요')
  const sig = k.signature ?? { inputs: [], outputs: [] }
  const ports = new Map<string, KernelPort>(), inputs = new Map<string, KernelPort>(), outputs = new Map<string, KernelPort>()
  for (const [dir, list] of [['in', sig.inputs ?? []], ['out', sig.outputs ?? []]] as const) for (const p of list) {
    if (!isStr(p?.id) || ports.has(`${dir}:${p.id}`)) { add('document', 'bad-port', 'document', `포트 id가 비었거나 겹쳐요: ${String(p?.id)}`); continue }
    const tp = typeProblem(p.type); if (tp) { add('document', 'bad-type', 'document', `포트 ${p.id}: ${tp}`, p.id); continue }
    if (!TIME_DOMAINS.includes(p.rate)) { add('document', 'bad-rate', 'document', `포트 ${p.id}: rate ${String(p.rate)}`, p.id); continue }
    if (p.range && (!fin(p.range[0]) || !fin(p.range[1]) || p.range[0] >= p.range[1])) { add('document', 'bad-range', 'document', `포트 ${p.id}: 범위는 유한한 [작은 값, 큰 값]`, p.id); continue }
    ports.set(`${dir}:${p.id}`, p); (dir === 'in' ? inputs : outputs).set(p.id, p)
  }
  if (!outputs.size) add('document', 'no-output', 'document', '출력 포트가 하나도 없어요')
  const params = new Set<string>()
  for (const q of sig.params ?? []) {
    if (!isStr(q.id) || params.has(q.id)) { add('document', 'bad-param', 'document', `매개변수 id: ${String(q.id)}`); continue }
    if (![q.base, q.min, q.max].every(fin) || q.min > q.max || q.base < q.min || q.base > q.max) { add('document', 'bad-param', 'document', `매개변수 ${q.id}: 유한한 min ≤ base ≤ max`, q.id); continue }
    params.add(q.id)
  }
  const slots = new Map<string, KernelStateSlot>()
  for (const s of k.stateSlots ?? []) {
    if (!isStr(s?.id) || slots.has(s.id)) { add('document', 'bad-slot', 'document', `상태 슬롯 id: ${String(s?.id)}`); continue }
    const tp = typeProblem(s.type); if (tp) { add('document', 'bad-type', 'document', `슬롯 ${s.id}: ${tp}`, s.id); continue }
    if (s.type.t === 'event' || s.type.t === 'graph') { add('document', 'bad-slot', 'document', `슬롯 ${s.id}: 사건·그래프는 입력으로 받아요(상태 슬롯에 쌓지 않음)`, s.id); continue }
    const init = Array.isArray(s.init) ? s.init : [s.init]
    if (!init.every(fin)) { add('document', 'non-finite-init', 'document', `슬롯 ${s.id}: 처음 값이 유한한 수가 아니에요(NaN·∞)`, s.id); continue }
    if (init.length !== 1 && init.length !== width(s.type)) { add('document', 'bad-init', 'document', `슬롯 ${s.id}: 처음 값 수(1 또는 ${width(s.type)})`, s.id); continue }
    if (s.range && (!fin(s.range[0]) || !fin(s.range[1]) || s.range[0] >= s.range[1])) { add('document', 'bad-range', 'document', `슬롯 ${s.id}: 범위는 유한한 [작은 값, 큰 값](끝없이 자라는 상태 금지)`, s.id); continue }
    if (!['clamp-and-report', 'wrap-and-report', 'reset-and-report'].includes(s.onOverflow)) { add('document', 'silent-overflow', 'document', `슬롯 ${s.id}: 넘칠 때 정책 "${String(s.onOverflow)}" — 조용히 넘기는 선택지는 없어요(자르기·감기·되돌리기 + 알림)`, s.id); continue }
    if (!['exact', 'lossy', 'opaque'].includes(s.serialize) || !['exact', 'reinit'].includes(s.restore) || !Number.isInteger(s.version)) { add('document', 'bad-slot', 'document', `슬롯 ${s.id}: serialize·restore·version`, s.id); continue }
    slots.set(s.id, s)
  }
  const nm = k.numeric
  if (!nm || nm.nonFinite !== 'zero-and-report' || !['clamp-and-report', 'wrap-and-report'].includes(nm.overflow)) add('document', 'numeric-policy', 'document', '숫자 정책: NaN·∞는 0으로 + 알림, 넘침은 자르기/감기 + 알림만(조용한 처리 없음)')
  const b = k.budgets
  if (!b || ![b.opsPerStep, b.memoryMiB, b.allocationsPerCallback, b.maxIterations].every((v) => fin(v) && v >= 0) || (b.cpuMs !== undefined && !(fin(b.cpuMs) && b.cpuMs >= 0))) add('document', 'bad-budget', 'document', '예산은 0 이상의 유한한 수(opsPerStep·memoryMiB·allocationsPerCallback·maxIterations)')
  const effects = Array.isArray(k.effects) ? k.effects : []
  for (const e of effects) if (!KERNEL_EFFECTS.includes(e)) add('document', 'unknown-effect', 'document', `모르는 effect "${String(e)}"`)
  if (!k.deterministic || !['yes', 'conditional', 'no'].includes(k.deterministic.level)) add('document', 'bad-determinism', 'document', 'deterministic.level은 yes·conditional·no')
  if (!ADOPTION_ORDER.includes(k.adoptionStatus)) add('document', 'bad-status', 'document', `채택 상태 ${String(k.adoptionStatus)}`)
  if (!k.provenance || !['human', 'ai', 'mixed'].includes(k.provenance.author) || !Array.isArray(k.provenance.sourceRefs)) add('document', 'bad-provenance', 'document', 'provenance(author·revision·sourceRefs)가 필요해요')
  if (!k.tests || !Array.isArray(k.tests.fixtures) || !Array.isArray(k.tests.adverseInput) || !Array.isArray(k.tests.results)) add('document', 'bad-tests', 'document', 'tests(fixtures·adverseInput·results)가 필요해요')
  else {
    for (const c of k.tests.adverseInput) if (!ADVERSE_CASES.includes(c)) add('document', 'bad-adverse', 'document', `모르는 적대 입력 "${String(c)}"`)
    for (const f of k.tests.fixtures) for (const v of Object.values(f.inputs ?? {})) if (!(Array.isArray(v) ? v : [v]).every(fin)) add('document', 'non-finite-fixture', 'document', `고정 시험 ${f.name}: 입력은 유한한 수(NaN·∞는 adverseInput으로 선언)`)
  }
  // 시간 도메인: 커널보다 빠른 입력은 명시 줄이기(reduce)가 있어야(숨은 변환 없음)
  for (const p of inputs.values()) {
    if (domain === 'offline' || p.rate === 'offline' || p.rate === 'event' || domain === 'event') { if ((p.rate === 'event') !== (p.type.t === 'event') && p.rate === 'event') add('type', 'rate-mismatch', 'run', `입력 ${p.id}: event rate는 event 타입`, p.id); continue }
    if (RATE[p.rate] > RATE[domain] && !p.reduce) add('type', 'rate-mismatch', 'run', `입력 ${p.id}(${p.rate})이 커널(${domain})보다 빨라요 — reduce(last·mean·max·rms)를 명시해야 해요`, p.id)
  }
  for (const p of outputs.values()) if (p.rate !== domain && p.type.t !== 'event' && domain !== 'offline') add('type', 'rate-mismatch', 'run', `출력 ${p.id}(${p.rate})은 커널 도메인 ${domain}과 같아야 해요`, p.id)

  // ── parse + type (본문별)
  const lang = (k.body as { lang?: string } | undefined)?.lang ?? ''
  let executors: ExecutorCandidate[] = []
  if (lang === 'expr-v1') {
    const src = (k.body as { source?: unknown }).source
    const p = typeof src === 'string' ? parseExpr(src) : { ok: false as const, error: '원문이 글이 아니에요', at: 0 }
    if (!p.ok) add('parse', 'parse-error', 'run', `식을 읽을 수 없어요(${p.at}번째 글자 근처): ${p.error}`)
    else {
      const cost = exprCost(p.ast, p.sets)
      if (p.usesState) used.add('stateful')
      if (p.usesTime) used.add('reads-time')
      const need = [...p.names, ...(/\bprev\b/.test(src as string) ? ['prev'] : []), ...(/\bpx\b/.test(src as string) ? ['px'] : [])]
      for (const n of need) if (!slots.has(n)) add('type', 'undeclared-state', 'run', `식이 쓰는 상태 ${n}가 stateSlots에 없어요(PK-09가 담을 수 없음)`, n)
      if (p.names.length > MAX_NAMES) add('type', 'too-many-names', 'run', `상태 이름 ${p.names.length}개 > ${MAX_NAMES}`)
      if (inputs.size !== 1 || !inputs.has('x') || outputs.size !== 1 || !outputs.has('out')) add('type', 'expr-signature', 'run', 'expr-v1은 입력 x 하나·출력 out 하나(여러 입력은 IR v2에서)')
      for (const pt of [...inputs.values(), ...outputs.values()]) if (!isScalar(pt.type)) add('type', 'expr-signature', 'run', `expr-v1 포트 ${pt.id}는 스칼라`, pt.id)
      estimate = { opsPerStep: cost.nodes, stateBytes: need.length * 8, maxIterations: 0, allocationsPerCallback: exprAllocations(cost.calls, domain), allocationNote: '지금 해석기를 읽어 센 값: 소리 스레드는 함수 호출마다 인자 배열 1개(e.args.map) — 요청 R-2' }
      if (estimate.allocationsPerCallback > 0 && domain === 'sample') add('resource', 'interpreter-allocates', null, `지금 소리 스레드 해석기는 블록마다 배열 약 ${estimate.allocationsPerCallback}개를 만들어요(GC 멈춤 위험 — 요청 R-2). 식 자체 문제가 아님`)
    }
    const can = domain === 'sample' || domain === 'control'
    executors = [{ id: 'expr-interpreter', state: can ? 'available' : 'unsuitable', why: can ? (domain === 'sample' ? '식 소리(AudioWorklet 식 트리 해석기 — 이미 있음, eval 없음)' : '결과 바퀴(control-graph·SimLive — 이미 있음)') : `expr-v1 해석기는 sample·control 도메인만(이건 ${domain})` }]
  } else if (lang === 'ir-v2') {
    const ctx: BodyCtx = { k, issues, inputs, outputs, params, slots, fns: new Map(), used, writtenSlots: new Set(), writtenOutputs: new Set(), maxIter: 0, ids: new Set() }
    const cost = checkProgram(ctx, (k.body as { program: IrProgram }).program)
    let stateBytes = 0; for (const s of slots.values()) stateBytes += bytesOf(s.type)
    estimate = { opsPerStep: cost, stateBytes, maxIterations: ctx.maxIter, allocationsPerCallback: 0, allocationNote: 'IR v2는 모든 상태가 고정 크기 — 실행기는 미리 잡아 둬야 함(실행기 계약)' }
    executors = [
      { id: 'expr-interpreter', state: 'unsuitable', why: 'IR v2 → 식 언어 내리기(lowering)는 아직 없음(스칼라만 쓰는 부분집합은 다음 작은 PK 후보)' },
      ...(['A-wasm', 'B-isolated-js', 'C-external-dsp', 'D-gpu-shader'] as const).map((id) => ({ id, state: 'gated' as const, why: GATED })),
    ]
  } else if (isStr(lang)) {
    add('parse', 'executor-gated', 'run', `"${lang}" 본문은 읽지도 돌리지도 않아요 — ${GATED}. 실험 후보로 저장은 됩니다.`)
    const ex = LANG_EXECUTOR[lang.toLowerCase()]
    executors = ex ? [{ id: ex, state: 'gated', why: GATED }] : [{ id: 'B-isolated-js', state: 'unsuitable', why: `"${lang}"에 맞는 실행기 후보를 아직 정하지 않음(열린 언어 — 저장만)` }]
    for (const e of effects) if (e !== 'pure') used.add(e) // 검사할 수 없으니 선언을 그대로 믿고 아래 권한 검사에 넣음
    const declared = k.budgets
    if (declared) estimate = { opsPerStep: declared.opsPerStep, stateBytes: 0, maxIterations: declared.maxIterations, allocationsPerCallback: declared.allocationsPerCallback, allocationNote: '검사할 수 없는 본문 — 선언값' }
  }

  // ── resource: 정적 추정 ≤ 선언 예산(커널 자신의 계약) ≤ 환경 예산(임시 정책)
  const envB = { ...ENV_BUDGETS[domain], ...(env.budgets?.[domain] ?? {}) }
  if (b) {
    if (estimate.opsPerStep > b.opsPerStep) add('resource', 'over-declared-ops', 'run', `한 걸음 계산 ${estimate.opsPerStep} > 선언 ${b.opsPerStep}(커널이 자기 예산을 넘음)`)
    if (estimate.maxIterations > b.maxIterations) add('resource', 'over-declared-iterations', 'run', `반복 ${estimate.maxIterations} > 선언 ${b.maxIterations}`)
    if (estimate.stateBytes / (1024 * 1024) > b.memoryMiB) add('resource', 'over-declared-memory', 'run', `상태 ${(estimate.stateBytes / 1048576).toFixed(2)}MiB > 선언 ${b.memoryMiB}MiB`)
    const where = isRealtime(domain) ? 'realtime' : 'run'
    const overEnv = (code: string, what: string, v: number, lim: number) => { if (v > lim) add('resource', code, where, `${what} ${v} > 환경 예산 ${lim}(${domain}, 임시 정책 — 예술적 상한 아님${isRealtime(domain) ? ' · 오프라인 렌더는 가능' : ''})`) }
    overEnv('env-ops', '한 걸음 계산', Math.max(estimate.opsPerStep, b.opsPerStep), envB.opsPerStep)
    overEnv('env-iterations', '반복', Math.max(estimate.maxIterations, b.maxIterations), envB.maxIterations)
    overEnv('env-memory', '메모리(MiB)', Math.max(estimate.stateBytes / 1048576, b.memoryMiB), envB.memoryMiB)
    if (lang !== 'expr-v1') overEnv('env-alloc', '콜백당 할당', b.allocationsPerCallback, envB.allocationsPerCallback)
    for (const p of [...inputs.values(), ...outputs.values()]) if (p.type.t === 'event' && p.type.capacity * 8 > envB.memoryMiB * 1048576) add('resource', 'env-event-capacity', where, `사건 ${p.id} capacity ${p.type.capacity} — 환경 메모리 예산 넘음`, p.id)
  }

  // ── effect: 쓰는 효과 ⊆ 선언 · pure와 다른 효과 함께 선언 금지 · 결정성 주장 검사
  const declared = new Set(effects)
  for (const e of used) if (!declared.has(e)) add('effect', 'effect-undeclared', 'run', `본문이 ${e}를 쓰는데 effects에 없어요(정직한 선언)`)
  if (declared.has('pure') && [...declared].some((e) => e !== 'pure')) add('effect', 'pure-conflict', 'run', 'pure와 다른 효과를 함께 선언했어요')
  const checkable = lang === 'expr-v1' || lang === 'ir-v2'
  if (checkable) for (const e of declared) if (e !== 'pure' && !used.has(e) && !['device-output', 'audio-output', 'gpu'].includes(e)) add('effect', 'effect-unused', null, `${e}를 선언했지만 본문은 쓰지 않아요`)
  const inferredDet: Determinism['level'] = used.has('random-unseeded') || declared.has('random-unseeded') ? 'no' : !checkable ? (k.deterministic?.level ?? 'no') : (k.deterministic?.level === 'conditional' ? 'conditional' : 'yes')
  if (k.deterministic?.level === 'yes' && inferredDet === 'no') add('effect', 'determinism-claim', 'run', '결정적이라고 했지만 시드 없는 난수를 써요')
  if (checkable && k.deterministic?.level === 'no') add('effect', 'determinism-understated', null, '본문은 결정적인데 "no"로 선언 — 다시 돌리기 보증을 스스로 버림')
  if (used.has('random-seeded') && !(k.deterministic?.seeds?.length)) add('effect', 'seed-undeclared', null, '시드 슬롯을 deterministic.seeds에 적으면 다시 돌리기·Fragment가 그 시드를 담을 수 있어요')

  // ── permission: 바깥에 닿는 효과는 허락이 있어야 하고, 실시간 도메인에서는 허락이 있어도 금지(블로킹 I/O)
  for (const e of PERMISSION_EFFECTS) if (declared.has(e)) {
    if (domain === 'sample' || domain === 'block') add('permission', 'io-in-realtime', 'run', `${e}는 소리 콜백(${domain})에서 금지 — 허락이 있어도(블로킹·지연). 바깥 값은 입력 포트로 받아요`)
    else if (!env.grants?.includes(e)) add('permission', 'permission-denied', 'run', `${e} 권한이 없어요(사용자가 작품·세션마다 허락 — 모델 답으로 권한을 넓히지 않음, DL-073)`)
  }
  if (declared.has('gpu') && domain === 'sample') add('permission', 'gpu-in-audio', 'run', 'gpu는 소리 콜백에서 금지')

  // ── 실행기 판정
  const docOk = !issues.some((i) => i.blocks === 'document')
  const runBlocked = !docOk || issues.some((i) => i.blocks === 'run')
  const runnableNow = !runBlocked && executors.some((x) => x.state === 'available')
  const realtimeOk = runnableNow && !issues.some((i) => i.blocks === 'realtime')
  issues.sort((a, c) => (severityRank[a.blocks ?? 'promotion'] ?? 4) - (severityRank[c.blocks ?? 'promotion'] ?? 4))
  const inferredEffects = KERNEL_EFFECTS.filter((e) => used.has(e))
  return { documentOk: docOk, runnableNow, realtimeOk, issues, inferred: { effects: inferredEffects.length ? inferredEffects : ['pure'], determinism: inferredDet, estimate }, executors, executed: false }
}

// ─────────────────────────────────────────────── 채택 상태(Promotion)

/** 증거가 지금 원문에 묶여 있는지. 원문(지문)이 바뀌면 그 전 증거는 낡음 → 실제 상태는 experimental. */
export function effectiveStatus(k: GeneratedKernel): AdoptionStatus {
  const h = kernelHash(k)
  if (h !== k.sourceHash) return 'experimental'
  const pass = (pred: (e: KernelEvidence) => boolean) => k.tests.results.some((e) => e.pass && e.sourceHash === h && pred(e))
  let s: AdoptionStatus = 'experimental'
  if (k.adoptionStatus !== 'experimental' && pass((e) => e.kind === 'fixture')) s = 'tested-on-fixture'
  if (s === 'tested-on-fixture' && ADOPTION_ORDER.indexOf(k.adoptionStatus) >= 2 && pass((e) => e.kind === 'real-app' && (e.grade === 'E4' || e.grade === 'E5'))) s = 'real-app-verified'
  if (s === 'real-app-verified' && k.adoptionStatus === 'user-registered') s = 'user-registered'
  return s
}

const REQUIRED_ADVERSE: Record<TimeDomain, AdverseCase[]> = {
  sample: ['nan', 'inf', 'huge', 'step-jump', 'high-frequency', 'silence'],
  block: ['nan', 'inf', 'huge', 'step-jump', 'high-frequency', 'silence'],
  frame: ['nan', 'inf', 'huge', 'step-jump'], control: ['nan', 'inf', 'huge', 'step-jump'], event: ['nan', 'inf', 'huge'], offline: ['nan', 'inf'],
}
export interface PromotionContext { actor: 'human' | 'ai'; preview?: PreviewReport; env?: PreviewEnv }
/**
 * 한 칸 올리기만(건너뛰기 없음). 내리기(experimental로)는 언제나 됨.
 * tested-on-fixture: 미리 검사 통과 + 고정 시험 1개 이상 + 도메인별 적대 입력 선언 + 그 원문에 묶인 fixture 통과 증거(E1+).
 * real-app-verified: + 같은 원문에 묶인 E4/E5 실제 앱 통과 증거(SHA·환경 기록). user-registered: **사람만**(AI는 못 함).
 */
export function canPromote(k: GeneratedKernel, to: AdoptionStatus, c: PromotionContext): { ok: true } | { ok: false; reasons: string[] } {
  const reasons: string[] = []
  const from = effectiveStatus(k), fi = ADOPTION_ORDER.indexOf(from), ti = ADOPTION_ORDER.indexOf(to)
  if (ti < 0) return { ok: false, reasons: [`모르는 상태 ${String(to)}`] }
  if (to === 'experimental') return { ok: true }
  if (ti !== fi + 1) reasons.push(`${from} → ${to}: 한 칸씩만 올려요${k.adoptionStatus !== from ? `(기록된 ${k.adoptionStatus}는 원문이 바뀌었거나 증거가 없어 ${from}로 봄)` : ''}`)
  const h = kernelHash(k)
  const pv = c.preview ?? previewKernel(k, c.env)
  if (!pv.documentOk || pv.issues.some((i) => i.blocks === 'run')) reasons.push('미리 검사에서 막힘(document·run)')
  if (ti >= 1) {
    if (!k.tests.fixtures.length) reasons.push('고정 시험(fixtures)이 없어요')
    const miss = REQUIRED_ADVERSE[k.timeDomain].filter((a) => !k.tests.adverseInput.includes(a))
    if (miss.length) reasons.push(`적대 입력 선언이 모자라요: ${miss.join(', ')}`)
    if ((k.timeDomain === 'sample' || k.timeDomain === 'block') && (k.tests.audioRealtime?.sampleRates.length ?? 0) < 2) reasons.push('소리 커널은 샘플률 2개 이상 시험(audioRealtime.sampleRates)')
    if (!k.tests.results.some((e) => e.pass && e.kind === 'fixture' && e.sourceHash === h)) reasons.push('이 원문에 묶인 고정 시험 통과 증거가 없어요')
  }
  if (ti >= 2 && !k.tests.results.some((e) => e.pass && e.kind === 'real-app' && (e.grade === 'E4' || e.grade === 'E5') && e.sourceHash === h && isStr(e.sha) && isStr(e.env))) reasons.push('이 원문에 묶인 실제 앱(E4) 통과 증거(SHA·환경)가 없어요')
  if (ti >= 3 && c.actor !== 'human') reasons.push('개인 도구 등록은 사람만 해요(AI는 제안까지)')
  return reasons.length ? { ok: false, reasons } : { ok: true }
}

// ─────────────────────────────────────────────── 그래프 계약과의 다리

/** 커널 effect → 지금 그래프 노드 effect(model/types.ts EffectKind). 그래프 계약은 바꾸지 않고 옮기기만. */
export function toGraphEffects(es: readonly KernelEffect[]): EffectKind[] {
  const out = new Set<EffectKind>()
  for (const e of es) {
    if (e === 'pure' || e === 'stateful' || e === 'reads-time' || e === 'external-write' || e === 'device-output') out.add(e)
    else if (e === 'random-seeded') out.add('stateful')
    else if (e === 'random-unseeded') out.add('random')
    else if (e === 'read-file' || e === 'network' || e === 'device-input') out.add('external-read')
    else if (e === 'audio-output') out.add('device-output')
  }
  if (out.size > 1) out.delete('pure')
  return [...out]
}
