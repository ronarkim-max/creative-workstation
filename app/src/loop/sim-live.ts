/**
 * P5(CW-500·501·502·503) — 지금 돌고 있는 실제 입자 시뮬레이션들의 장부와, 그 위에서 하는 일.
 *
 * 1) 고르기(CW-500): 결과 화면의 실제 입자 = (시뮬레이션 노드 ID, 입자 번호, 시뮬레이션 열쇠 count|seed). 열쇠가 바뀌면(입자 수·seed 변경 → 처음부터 다시)
 *    입자 번호는 같은 입자가 아니므로 고른 것을 버린다(낡은 번호로 엉뚱한 입자를 가리키지 않음). 만든 곳(producer)은 그 노드 하나 — 추정 없음.
 * 2) 한 번의 힘 vs 규칙 바꾸기(CW-501, CORE 아키텍처 §2-B "입자 위치만 끌어당기는 조작과 결합 법칙을 바꾸는 조작은 다른 것"):
 *    - nudge(): 고른 입자의 **지금 상태**(방향)만 바꾼다. 작품 문서는 안 바뀜 → 실행 취소 기록이 아니라 **상태 사건 기록**(언제·누구·무엇)에 남는다.
 *      같은 작품을 처음부터 다시 돌리면 이 사건은 없다(재생 때 사건을 다시 넣으면 생김 — replayCoherence(events)).
 *    - 규칙 바꾸기는 문서의 값(Coupling·Noise) 또는 연결 — 기존 명령·실행 취소. 이 파일은 그쪽을 몰래 대신하지 않는다.
 * 3) 다시 계산(CW-503): 같은 seed·같은 그래프·고정 간격으로 처음부터 다시 돌려 "그 노드를 껐다면" 비교. 화면에서 돈 것과 간격(dt)이 달라
 *    **근사**다(grade 'replayed-approx'). 화면의 상태 사건(nudge)은 넣을 수 있다.
 */
import type { NodeId, Project } from '../model/types.ts'
import { ParticleSim, isSimNode, resultSimIds, simSettings } from './particles.ts'
import { makeParticleSim } from './particles-rs.ts' // RUST-PART-01 스위치(기본 JS 판 — 그대로)
import { isFormNode as isForm } from './form3d.ts'
import { EFFECT_TIMES, controlAt, isExternalInput, isStatefulExpr, traceControl } from './control-graph.ts'
import { exprParsed, runExpr } from '../model/expr.ts'
import { isJsBox } from './js-box.ts'
import { Oscillators, isOscNode, oscIds, oscSettings } from './oscillators.ts'
import { SurfaceForm, fieldSource, formKey, formSettings, resultFormIds, vertexRing, type FormSceneView, type FormSelection } from './form3d.ts'
import { PUSH_CPU_MAX, initPushState, insideRatio, pushBackendLabel, pushConstants, pushKey, type PushFieldSettings, type PushState } from './push-field.ts'
import { isPushNode, pushNodeSettings } from './push-node.ts'
import { edgesInto, reachSet, withGraphScope } from '../model/graph-index.ts'
import { stepPushCpuSel } from './push-rs.ts' // RUST-PUSH-01 스위치(기본 JS 판 — 그대로)

/**
 * PD-05: 결과까지 연결이 닿는 노드(아래쪽으로 따라가 결과 출력에 닿음). 그림으로 바로 이어지지 않아도 — 예: 뜯은 3D 표면 법칙을 소리 변조에만
 * 다시 이었을 때 — 그 상태 노드는 돌아야 한다(안 돌면 0을 내 거짓이 됨). 그리기는 여전히 결과 그림에 이어진 것만.
 */
export function reachesResult(p: Project, id: NodeId): boolean {
  // PERF-GRAPH-01: 얼린 구성이면 결과에서 거꾸로 한 번 훑은 집합(같은 답) — 결과 노드 자신만 아래 훑기로
  const r = p.composition.nodes[id]?.kind === 'output' ? null : reachSet(p.composition)
  if (r) return r.has(id)
  const { nodes, edges, edgeOrder } = p.composition, seen = new Set([id]), queue = [id]
  while (queue.length) {
    const cur = queue.shift()!
    for (const eid of edgeOrder) { const e = edges[eid]; if (!e || e.source.nodeId !== cur || seen.has(e.target.nodeId)) continue; if (nodes[e.target.nodeId]?.kind === 'output') return true; seen.add(e.target.nodeId); queue.push(e.target.nodeId) }
  }
  return false
}
/** PD-08 상태 관계 입력(domain 'state')에 이어진 곳: 그 노드의 그 포트로 들어오는 연결의 출발 노드(없으면 undefined) */
export function stateSource(p: Project, nodeId: NodeId, portId: string): NodeId | undefined {
  // PERF-WORKER-01: 들어오는 연결은 색인(얼린 구성 — 같은 순서·같은 첫 연결), 포트 종류 확인은 연결과 무관해 먼저
  if (!p.composition.nodes[nodeId]?.ports.some((q) => q.id === portId && q.domain === 'state')) return undefined
  return edgesInto(p.composition, nodeId, portId)[0]?.source.nodeId
}
/** PD-08 관계 잇기가 지금 실제로 한 일(결과 바퀴마다): 발진기 결합 그래프의 출처·평균 이웃 수·이웃 없는 발진기 수 · 입자 끌림의 출처 */
export interface RelationNow { topologyFrom?: NodeId; meanDegree?: number; isolated?: number; steerFrom?: NodeId; strength?: number }
export const liveFormIds = (p: Project): NodeId[] => p.composition.nodeOrder.filter((id) => isForm(p.composition.nodes[id]) && reachesResult(p, id))
export const liveSimIds = (p: Project): NodeId[] => { const base = new Set(resultSimIds(p)); return p.composition.nodeOrder.filter((id) => base.has(id) || (isSimNode(p.composition.nodes[id]) && reachesResult(p, id))) }
/** #118: 결과에 닿는 입자 밀어내기 장(그림에 이었거나 inside가 소리 등으로 닿음) — 닿지 않으면 돌리지 않음(지어내지 않음) */
export const livePushIds = (p: Project): NodeId[] => p.composition.nodeOrder.filter((id) => isPushNode(p.composition.nodes[id]) && reachesResult(p, id))
/**
 * #118 GPU 실행기(app/push-field-host.ts가 구현 — loop는 app을 읽지 않으므로 모양만 여기). 없으면(다시 돌리기·시험·내보내기) CPU 기준으로 돈다.
 * step: 이번 바퀴 값으로 한 단계(dt 0 = 멈춤). backend 'pending' = 장치 준비 중(아무것도 안 돎) · 'cpu' = GPU를 못 씀(이유 = label) → 이 장부가 CPU로 돌림.
 * value = GPU가 센 요약(반경 안 비율)의 **마지막으로 받은 유효 값**(이 세대 것만 — 지난 세대의 늦은 답은 실행기가 버림). 없으면 undefined → 문서화한 기본값 0.
 */
export interface PushGpuStep { backend: 'webgpu' | 'pending' | 'cpu'; label: string; value?: number; valueTick?: number; /** GPU 상태를 처음부터 다시 만듦(같은 세대) — 받아 둔 요약 값을 버림 */ restarted?: boolean }
export interface PushGpuHost { step(id: NodeId, gen: number, s: PushFieldSettings, dt: number): PushGpuStep; release(id: NodeId): void }
/** 밀어내기 장 하나의 장부: 세대(gen)는 count·seed가 바뀌면 새로(처음 상태부터) · cpu = CPU 길의 상태(GPU 길이면 null — GPU 상태를 CPU 배열인 척 하지 않음) */
export interface PushEntry { key: string; gen: number; settings: PushFieldSettings; backend: PushGpuStep['backend']; label: string; value: number; valueTick: number; cpu: PushState | null; ran: number; tick: number
  /**
   * PK-09(#118 남은 일): 이 상태가 처음 상태(seed)에서 실제로 걸은 단계마다의 상수(pushConstants 8개) — 'seed + 단계'로 되살리기 위해. 상태가 처음부터 다시 생기면
   * (세대·GPU 다시 만듦·CPU로 떨어짐) 비움. PUSH_LOG_MAX단계를 넘으면 null(다 담지 못함 — 그렇다고 기록에 적음). life = 그 상태의 수명 표시(바뀌면 기록기가 무효 경계로)
   */
  log: { data: Float32Array; n: number } | null; life: object
  /** 다시 돌리기에서 '실제로 전달된 단계'의 값을 내기 위한 최근 값(단계 → 반경 안 비율) — pushAt이 있을 때만 채움 */
  hist?: Map<number, number> }
/** 'seed + 단계' 기록의 상한(ASSUMPTION I118-TRAJ-LOG: 7,200단계 ≈ 60 fps로 2분 · 8 × 4바이트 × 7,200 ≈ 230 KB/노드) */
export const PUSH_LOG_MAX = 7200
const freshLog = (e: PushEntry) => { e.log = { data: new Float32Array(8 * 256), n: 0 }; e.life = {} }
const logStep = (e: PushEntry, c: Float32Array) => {
  const g = e.log; if (!g) return
  if (g.n >= PUSH_LOG_MAX) { e.log = null; return }
  if (8 * (g.n + 1) > g.data.length) { const d = new Float32Array(Math.min(8 * PUSH_LOG_MAX, g.data.length * 2)); d.set(g.data); g.data = d }
  g.data.set(c, 8 * g.n); g.n++
}
export const simKey = (p: Project, id: NodeId): string => { const n = p.composition.nodes[id]; if (!n) return ''; const s = simSettings(n); return `${s.count}|${s.seed}` }

/** draws = 그 시뮬레이션의 난수 생성기가 지금까지 뽑은 수(생성 3n + 단계마다 n) — 숨은 상태(난수 위치)를 다시 만들 때 씀(PK-09, trajectory.ts) */
export interface SimEntry { sim: ParticleSim; key: string; draws: number }

/**
 * PK-09 경계 궤적 기록기(trajectory.ts의 TrajectoryRecorder가 구현 — 순환 import를 피해 모양만 여기).
 * 결과 바퀴가 **실제로 계산하면서** 알려 준다(같은 값을 다시 계산하지 않음): 바퀴 시작 · 상태 노드가 받은 조절 입력 · 바깥 입력의 받은 그대로 값(없으면 undefined) · 바퀴 끝.
 */
export interface StepRecorder {
  begin(p: Project, t: number, dt: number): void
  input(nodeId: NodeId, portId: string, value: number): void
  external(nodeId: NodeId, raw: number | undefined): void
  end(book: SimLive, live: ReadonlyMap<NodeId, number>): void
}
/** 상태에 한 번 가한 조작(문서 밖). t = 결과 시계, revision = 그때 작품 판 */
/** op: 입자 — reverse(방향 뒤집기)·turn(돌리기) · 3D 형태(PD-03) — poke(그 자리 표면을 밀기, amount = 속도 충격, 바깥 + / 안 −)·spin(보는 각도 돌리기, 라디안). 모두 문서 밖 상태 */
export interface StateEvent { t: number; revision: number; nodeId: NodeId; key: string; indices: number[]; op: 'reverse' | 'turn' | 'poke' | 'spin'; amount: number; origin: 'user' | 'ai' }

/** 결과 화면이 쓰는 장부(한 앱에 하나). 결과 바퀴가 만들고·지우고, 패널이 읽고 상태 조작을 건다. */
export class SimLive {
  readonly entries = new Map<NodeId, SimEntry>()
  readonly events: StateEvent[] = []
  /** 결과 바퀴가 마지막으로 돈 결과 시각·작품 판(상태 조작을 언제 했는지 적는 데 씀) */
  lastT = 0
  lastRevision = 0
  private readonly listeners = new Set<() => void>()
  static readonly MAX_EVENTS = 500

  /** 결과 바퀴: 그 작품의 결과 시뮬레이션을 맞춰 둔다(없으면 만들고, 열쇠가 바뀌면 새로, 빠진 것은 지움). */
  /** CW-309 자원 계수기: 만든·지운 시뮬레이션 수(새는지 시험용) */
  readonly counters = { created: 0, released: 0 }
  sync(p: Project): NodeId[] {
    const ids = liveSimIds(p)
    for (const id of ids) {
      const st = simSettings(p.composition.nodes[id]!), key = `${st.count}|${st.seed}`
      const e = this.entries.get(id)
      if (!e || e.key !== key) { if (e) this.counters.released++; this.entries.set(id, { sim: makeParticleSim(st.count, st.seed), key, draws: 3 * st.count }); this.counters.created++ }
    }
    for (const id of [...this.entries.keys()]) if (!ids.includes(id)) { this.entries.delete(id); this.counters.released++ }
    return ids
  }

  /** CW-800 상태 식 노드의 이어지는 값(prev·px). 노드가 없어지면 지움 */
  /** 상태 식: 앞 출력·앞 입력 + PD-07 이름 붙인 상태(vars — 식 글이 바뀌면 새로) */
  readonly exprs = new Map<NodeId, { prev: number; px: number; finite: boolean; vars?: Float64Array; src?: string }>()
  readonly oscs = new Map<NodeId, { osc: Oscillators; key: string; draws: number }>()
  /** PD-08 관계 잇기 상태(노드 id → 지금 한 일) */
  readonly relations = new Map<NodeId, RelationNow>()
  /**
   * PD-04/05: 붙인 조각에 담아 온 그 순간 상태 — 그 노드의 장부가 만들어진 다음 바퀴 끝에 한 번 넣는다(열쇠·크기가 같을 때만, 다르면 버리고 알림 목록에).
   * 넣는 함수(apply)는 cut.ts의 applyState(순환 import를 피해 바깥에서 넘김).
   */
  readonly pendingState = new Map<NodeId, { snap: unknown; apply: (book: SimLive, id: NodeId, snap: never) => boolean }>()
  readonly stateResults: { nodeId: NodeId; ok: boolean }[] = []
  /** PD-01 실제 3D 형태(표면 상태). 결과에 이어진 것만, detail·seed가 바뀌면 처음부터(나머지 값은 상태 이어받음) */
  readonly forms = new Map<NodeId, { form: SurfaceForm; key: string }>()
  /** #118 입자 밀어내기 장(노드 id → 장부) · GPU 실행기(화면이 꽂음 — 없으면 CPU) */
  readonly pushes = new Map<NodeId, PushEntry>()
  pushGpu?: PushGpuHost
  private pushGen = 0
  /** 그 노드의 장부(없거나 열쇠 count|seed가 바뀌면 새 세대) — step과 prepare가 같은 것을 씀 */
  private ensurePush(id: NodeId, s: PushFieldSettings): PushEntry {
    const key = pushKey(s)
    let e = this.pushes.get(id)
    if (!e || e.key !== key) {
      if (e) { this.pushGpu?.release(id); this.counters.released++ }
      e = { key, gen: ++this.pushGen, settings: s, backend: 'pending', label: '', value: 0, valueTick: -1, cpu: null, ran: 0, tick: 0, log: null, life: {} }
      freshLog(e); this.pushes.set(id, e); this.counters.created++
    }
    return e
  }
  /**
   * PK-09 다시 돌리기 손잡이(trajectory.ts가 꽂음): 이 바퀴에 원래 **실제로 전달된** 요약 값의 단계 번호. GPU 길은 요약이 비동기로 늦게 와서
   * 화면이 쓴 값이 지금 단계 것이 아니다 — 다시 돌릴 때 같은 단계의 값을 내야 원래와 비교가 된다(−1 = 그때 아직 값 없음 → 0). 없으면 지금 단계 값.
   */
  pushAt?: (id: NodeId) => number | undefined
  private stepPush(p: Project, id: NodeId, dt: number, ctl: (id: NodeId, port: string) => number, zero: boolean, live: Map<NodeId, number>) {
    const s = pushNodeSettings(p.composition.nodes[id]!, (port) => (zero ? 0 : ctl(id, port))), stepped = dt > 0 && Number.isFinite(dt)
    const e = this.ensurePush(id, s)
    e.settings = s
    const g = this.pushGpu?.step(id, e.gen, s, stepped ? dt : 0)
    if (g?.restarted) { e.value = 0; e.valueTick = -1; freshLog(e) }
    if (g && g.backend !== 'cpu') {
      if (g.backend === 'webgpu' && e.backend !== 'webgpu') freshLog(e) // GPU 상태가 이제 걷기 시작(준비 중에는 안 걸었음) — 기록기에는 새 상태의 시작
      e.backend = g.backend; e.label = g.label; e.cpu = null; e.ran = g.backend === 'webgpu' ? s.count : 0
      if (g.value !== undefined) { e.value = g.value; e.valueTick = g.valueTick ?? -1 }
      if (g.backend === 'webgpu' && stepped) logStep(e, pushConstants(s, dt)) // GPU가 이 상수로 한 단계 걸음(실행기와 같은 함수)
    } else {
      // CPU 길(GPU를 못 씀 · 실행기 없음): 처음이면 seed에서 · 상한 PUSH_CPU_MAX까지만 돌고 그렇다고 말함(저장값 그대로)
      if (!e.cpu || e.backend !== 'cpu') { e.cpu = initPushState(s.count, s.seed, s.bound); e.value = 0; e.valueTick = -1; freshLog(e) }
      e.backend = 'cpu'
      e.ran = Math.min(s.count, PUSH_CPU_MAX)
      if (stepped) { const c = pushConstants(s, dt); stepPushCpuSel(e.cpu, c, PUSH_CPU_MAX); logStep(e, c); e.value = insideRatio(e.cpu, e.ran); e.valueTick = e.cpu.tick }
      e.label = g?.label ?? pushBackendLabel({ kind: 'cpu', probe: { reason: '이 실행 길에는 WebGPU 실행기가 없음 — CPU 기준 그대로' }, count: s.count, ran: e.ran })
      if (this.pushAt) {
        const h = e.hist ??= new Map()
        if (stepped) { h.set(e.cpu.tick, e.value); h.delete(e.cpu.tick - 1200) }
        const want = this.pushAt(id)
        if (want !== undefined) { e.valueTick = want; e.value = want < 0 ? 0 : h.get(want) ?? 0 }
      }
    }
    if (stepped) e.tick++
    const v = zero ? 0 : e.value
    // 실제로 전달된 값의 단계 번호도 그래프 값 옆에(기록기가 원래 출력과 함께 담음 — 이 이름의 포트는 없어 아무도 읽지 않음)
    live.set(id, v); live.set(`${id}:inside`, v); live.set(`${id}:tick`, e.valueTick)
  }
  /**
   * 결과 바퀴 한 번(화면과 다시 돌리기가 같은 함수): 입자 단계 → 상태 식 단계. 돌려준 값 = 그래프가 읽는 지금 값(live).
   * 순서: 입자는 상태 식의 **앞 바퀴** 값을 읽고, 상태 식은 이번 바퀴 입자 값을 읽는다(같은 순간 둘 다 기다리는 고리를 만들지 않음 — 한 바퀴 늦음).
   * off = 잠깐 꺼 보기(0을 냄, 작품은 그대로).
   */
  /**
   * PD-08A A3 바깥 입력(Live 값 등)의 **지금** 값을 주는 곳(화면의 결과 바퀴만 연결 — 시험·다시 돌리기에는 없음 = 0, 지어내지 않음).
   * 값이 없으면(끊김·아직 안 옴) undefined → 0.
   */
  externalInput?: (id: NodeId) => number | undefined
  /** JS-BOX-01: 자유 코드 노드의 값(격리 상자가 다른 스레드에서 계산). read = 지금 내보낼 값(확인 안 된 글이면 0), send = 이번 입력 보내기. 화면이 꽂는다 */
  jsBox?: { read(id: NodeId, source: string): number; send(id: NodeId, source: string, x: number, t: number, dt: number): void }
  /** PK-09: 붙어 있으면 바퀴마다 경계 궤적을 기록(trajectory.ts). 없으면 아무 일도 안 함(다시 돌리기·시험 장부는 기록 안 함) */
  recorder?: StepRecorder
  /** 그 형태·발진기 장부를 만든다(없거나 열쇠가 바뀌었으면) — step과 prepare가 같은 것을 씀 */
  private ensureForm(id: NodeId, st: ReturnType<typeof formSettings>) {
    const key = formKey(st)
    let e = this.forms.get(id)
    if (!e || e.key !== key) { if (e) this.counters.released++; e = { form: new SurfaceForm(st.detail, st.seed), key }; this.forms.set(id, e); this.counters.created++ }
    return e
  }
  private ensureOsc(id: NodeId, st: ReturnType<typeof oscSettings>) {
    const key = `${st.count}|${st.seed}|${st.spread}|${st.center}`
    let e = this.oscs.get(id)
    if (!e || e.key !== key) { e = { osc: new Oscillators(st.count, st.seed, st.spread, st.center), key, draws: 2 * st.count }; this.oscs.set(id, e); this.counters.created++ }
    return e
  }
  /**
   * PK-09: 한 바퀴도 돌리지 않고 상태 장부(입자·3D 형태·발진기)만 만든다 — 담은 상태를 **시간을 흘리지 않고** 넣기 위해
   * (전에는 1e-6초 한 바퀴를 돌려 장부를 만들어 상태가 조금 흘렀다).
   */
  prepare(p: Project): void {
    this.sync(p)
    for (const id of liveFormIds(p)) this.ensureForm(id, formSettings(p.composition.nodes[id]!))
    for (const id of oscIds(p)) this.ensureOsc(id, oscSettings(p.composition.nodes[id]!))
    for (const id of livePushIds(p)) this.ensurePush(id, pushNodeSettings(p.composition.nodes[id]!, () => 0)) // 열쇠(count|seed)는 조절 입력과 무관
  }
  /** 결과 한 바퀴. 작품(p)은 읽기만 — 그래서 바퀴 동안 구성 색인·0-지연 판정을 한 번만 만든다(Q-PERF-1 withGraphScope, 얼지 않은 객체도) */
  step(p: Project, t: number, dt: number, off?: ReadonlySet<NodeId>): Map<NodeId, number> { return withGraphScope(() => this.lap(p, t, dt, off)) }
  private lap(p: Project, t: number, dt: number, off?: ReadonlySet<NodeId>): Map<NodeId, number> {
    const live = new Map<NodeId, number>(), o = off && off.size ? off : undefined, rec = this.recorder
    rec?.begin(p, t, dt)
    // 상태 노드가 받은 조절 입력: 계산한 그 값을 그대로 기록(다시 계산하지 않음)
    const ctl = (id: NodeId, port: string) => { const v = controlAt(p, id, port, t, o, live); rec?.input(id, port, v); return v }
    const stepped = dt > 0 && Number.isFinite(dt)
    // JS-BOX-01: 자유 코드의 값은 한 바퀴 늦게 온다 — 바퀴 처음에 상자에게 "지금 내보낼 값"을 물어 깔아 둔다(이번 바퀴의 다른 노드가 읽음). 여기에 따로 기억해 두지 않는다:
    // 글이 바뀌었거나 사람이 다시 막았으면 상자가 바로 0을 준다. 상자가 없으면(시험·내보내기·다시 돌리기) 0
    if (this.jsBox || rec) for (const id of p.composition.nodeOrder) { const n = p.composition.nodes[id]; if (!isJsBox(n)) continue; const v = off?.has(id) ? 0 : this.jsBox?.read(id, n.js.source), out = typeof v === 'number' && Number.isFinite(v) ? v : 0; live.set(id, out); rec?.external(id, out) /* JS-BOX-REPLAY-01: 그 바퀴에 실제로 나간 값(안 본 글이면 0)을 기록 — 다시 돌릴 때 이 값을 씀 */ }
    if (this.externalInput || rec) for (const id of p.composition.nodeOrder) if (isExternalInput(p.composition.nodes[id])) {
      const v = off?.has(id) ? 0 : this.externalInput?.(id)
      rec?.external(id, typeof v === 'number' && Number.isFinite(v) ? v : undefined)
      if (this.externalInput) live.set(id, typeof v === 'number' && Number.isFinite(v) ? v : 0)
    }
    for (const [id, e] of this.exprs) live.set(id, off?.has(id) ? 0 : e.prev)
    // 발진기의 앞 바퀴 값(3D 형태가 발진기 박동을 읽을 때 — 같은 순간 서로 기다리는 고리를 만들지 않음, 한 바퀴 늦음. 발진기는 이번 바퀴에 다시 덮어씀)
    for (const [id, e] of this.oscs) { const { r, psi } = e.osc.order(), z = off?.has(id); live.set(`${id}:order`, z ? 0 : r); live.set(`${id}:beat`, z ? 0 : Math.sin(psi)); live.set(id, z ? 0 : r) }
    for (const id of this.sync(p)) {
      const st = simSettings(p.composition.nodes[id]!), e = this.entries.get(id)!
      e.sim.step(dt, st, off?.has(id) ? 0 : ctl(id, 'force'))
      if (stepped) e.draws += e.sim.count
      // PD-08 끌림: 이어진 발진기의 **앞 바퀴** 위상들 쪽으로(같은 순간 서로 기다리지 않음 — 한 바퀴 늦음, 그렇다고 표시)
      const steer = stateSource(p, id, 'steer'), osc = steer ? this.oscs.get(steer) : undefined
      if (steer) { const k = osc && !off?.has(steer) && !off?.has(id) ? Math.min(1, st.entrain * dt * 4) : 0; if (k) e.sim.entrain(osc!.osc.phase, k); this.relations.set(id, { steerFrom: steer, strength: k }) } else this.relations.delete(id)
      live.set(id, off?.has(id) ? 0 : e.sim.coherence())
    }
    const { nodes, nodeOrder } = p.composition
    // #118 입자 밀어내기 장: 입자 다음(조절 입력은 그래프대로 — 이번 바퀴 입자 정렬도도 읽음)
    const pushIds = livePushIds(p)
    for (const id of pushIds) this.stepPush(p, id, dt, ctl, !!off?.has(id), live)
    for (const id of [...this.pushes.keys()]) if (!pushIds.includes(id)) { this.pushes.delete(id); this.pushGpu?.release(id); this.counters.released++ }
    // PD-01 실제 3D 형태: 입자 다음(이어진 입자의 이번 바퀴 자리를 읽음), 발진기 앞. 출력 = energy·ripple(live "id:port", 기본 "id" = energy)
    const formIds = liveFormIds(p)
    for (const id of formIds) {
      const st = formSettings(nodes[id]!), e = this.ensureForm(id, st)
      const src = fieldSource(p, id), sim = src && !off?.has(src) ? this.entries.get(src)?.sim : undefined
      const zero = off?.has(id)
      e.form.step(dt, st, { push: zero ? 0 : ctl(id, 'push'), pulse: zero ? 0 : ctl(id, 'pulse'), twist: zero ? 0 : ctl(id, 'twist'), field: sim ? { x: sim.x, y: sim.y, count: sim.count } : null })
      const en = zero ? 0 : e.form.energy(), rp = zero ? 0 : e.form.ripple()
      live.set(id, en); live.set(`${id}:energy`, en); live.set(`${id}:ripple`, rp)
    }
    for (const id of [...this.forms.keys()]) if (!formIds.includes(id)) { this.forms.delete(id); this.counters.released++ }
    // CW-804 결합 발진기(정렬 법칙 이식): 입자 다음, 상태 식 앞
    for (const id of oscIds(p)) {
      const st = oscSettings(nodes[id]!), e = this.ensureOsc(id, st)
      const K = Math.max(0, st.coupling + (off?.has(id) ? 0 : ctl(id, 'coupling')))
      // PD-08 결합 그래프를 다른 노드의 실제 상태에서(이번 바퀴 입자 자리 — 입자가 먼저 돎). 이어졌는데 그 상태가 없거나 꺼 보면 이웃 없음(제 빠르기로만)
      const topo = stateSource(p, id, 'topology')
      if (topo) {
        const src = off?.has(topo) ? undefined : this.entries.get(topo)?.sim, n = e.osc.count
        const g = src ? src.neighbourGraph(Array.from({ length: n }, (_, i) => Math.floor((i * src.count) / n)), simSettings(nodes[topo]!).radius) : { start: new Int32Array(n + 1), list: new Int32Array(0) }
        const r = e.osc.stepGraph(dt, K, st.noise, g)
        this.relations.set(id, { topologyFrom: topo, meanDegree: r.meanDegree, isolated: r.isolated })
      } else { e.osc.step(dt, K, st.noise); this.relations.delete(id) }
      if (stepped) e.draws += e.osc.count
      const { r, psi } = e.osc.order()
      live.set(`${id}:order`, off?.has(id) ? 0 : r); live.set(`${id}:beat`, off?.has(id) ? 0 : Math.sin(psi)); live.set(id, off?.has(id) ? 0 : r)
    }
    for (const id of [...this.oscs.keys()]) if (!isOscNode(nodes[id])) { this.oscs.delete(id); this.counters.released++ }
    for (const id of nodeOrder) {
      const n = nodes[id]
      if (!isStatefulExpr(n)) continue
      const src = n!.code!.source, pr = exprParsed(src), s = this.exprs.get(id) ?? { prev: 0, px: 0, finite: true }
      const vars = s.src === src && s.vars ? s.vars : new Float64Array(pr.ok ? pr.names.length : 0)
      const x = off?.has(id) ? 0 : ctl(id, 'in')
      const r = runExpr(src, x, t, s.prev, s.px, dt, vars)
      this.exprs.set(id, { prev: r.value, px: x, finite: r.finite, vars, src })
      live.set(id, off?.has(id) ? 0 : r.value)
    }
    for (const id of [...this.exprs.keys()]) if (!isStatefulExpr(nodes[id])) this.exprs.delete(id)
    // JS-BOX-01: 바퀴 끝 — 입력은 그래프대로(다른 상태 노드가 다 계산된 지금) 상자에 보냄. 답은 다음 바퀴에 읽힌다
    if (this.jsBox && stepped) for (const id of nodeOrder) { const n = nodes[id]; if (isJsBox(n)) this.jsBox.send(id, n.js.source, off?.has(id) ? 0 : ctl(id, 'in'), t, dt) }
    for (const [id, x] of this.pendingState) if (this.entries.has(id) || this.forms.has(id) || this.oscs.has(id)) { const ok = x.apply(this, id, x.snap as never); this.stateResults.push({ nodeId: id, ok }); this.pendingState.delete(id); this.emit() }
    rec?.end(this, live)
    return live
  }

  /** 한 번의 힘(상태 조작). 작품 문서는 안 바뀜. 고른 열쇠가 지금과 다르면 하지 않음(엉뚱한 입자). 돌려준 값 = 실제로 바뀐 입자 수 */
  nudge(sel: SimSelection, op: StateEvent['op'], amount: number, t: number, revision: number, origin: StateEvent['origin'] = 'user'): number {
    const e = this.entries.get(sel.nodeId)
    if (!e || e.key !== sel.key || !Number.isFinite(amount)) return 0
    const idx = sel.indices.filter((i) => Number.isInteger(i) && i >= 0 && i < e.sim.count)
    applyEvent(e.sim, op, idx, amount)
    this.events.push({ t, revision, nodeId: sel.nodeId, key: sel.key, indices: idx, op, amount, origin })
    if (this.events.length > SimLive.MAX_EVENTS) this.events.splice(0, this.events.length - SimLive.MAX_EVENTS)
    this.emit()
    return idx.length
  }
  /**
   * PD-03 3D 형태에 한 번의 힘(상태): 고른 자리와 둘레(2단계 이웃)의 표면을 밀거나(poke) 형태를 돌린다(spin). 작품 문서는 안 바뀜.
   * 고른 열쇠가 지금과 다르면 하지 않음(다른 메시). 돌려준 값 = 바뀐 꼭짓점 수(spin은 1)
   */
  /** alreadyApplied: 끄는 동안 화면이 이미 돌렸고 끝날 때 기록만(사건 하나) */
  pokeForm(sel: FormSelection, op: 'poke' | 'spin', amount: number, t: number, revision: number, origin: StateEvent['origin'] = 'user', alreadyApplied = false): number {
    const e = this.forms.get(sel.nodeId)
    if (!e || e.key !== sel.key || !Number.isFinite(amount)) return 0
    const idx = op === 'poke' ? vertexRing(e.form.mesh, sel.vertex, 2) : [sel.vertex]
    if (!alreadyApplied) applyFormEvent(e.form, op, idx, amount)
    this.events.push({ t, revision, nodeId: sel.nodeId, key: sel.key, indices: idx, op, amount, origin })
    if (this.events.length > SimLive.MAX_EVENTS) this.events.splice(0, this.events.length - SimLive.MAX_EVENTS)
    this.emit()
    return idx.length
  }
  /** 그리기·고르기가 같이 쓰는 3D 장면(결과에 이어진 형태 + 그 field의 실제 입자) */
  formScenes(p: Project): FormSceneView[] {
    const out: FormSceneView[] = []
    for (const id of resultFormIds(p)) {
      const e = this.forms.get(id); if (!e) continue
      const src = fieldSource(p, id), sim = src ? this.entries.get(src) : undefined
      out.push({ id, form: e.form, key: e.key, radius: formSettings(p.composition.nodes[id]!).radius, fieldId: sim ? src : null, field: sim ? { x: sim.sim.x, y: sim.sim.y, count: sim.sim.count, key: sim.key } : null })
    }
    return out
  }
  eventsBetween(a: number, b: number): StateEvent[] { return this.events.filter((x) => x.t >= a && x.t <= b) }
  subscribe(f: () => void): () => void { this.listeners.add(f); return () => this.listeners.delete(f) }
  private emit() { for (const f of this.listeners) f() }
}

/** PK-09: 기록된 상태 사건 하나를 이 장부에 다시 넣는다(열쇠가 같을 때만 — 다르면 false). 다시 돌리기(궤적)용 — 사건 기록에 새로 더하지 않음 */
export function applyStateEvent(book: SimLive, e: StateEvent): boolean {
  const en = book.entries.get(e.nodeId), fo = book.forms.get(e.nodeId)
  if (en && en.key === e.key) { applyEvent(en.sim, e.op, e.indices, e.amount); return true }
  if (fo && fo.key === e.key) { applyFormEvent(fo.form, e.op, e.indices, e.amount); return true }
  return false
}
function applyEvent(sim: ParticleSim, op: StateEvent['op'], idx: readonly number[], amount: number) {
  if (op !== 'reverse' && op !== 'turn') return
  for (const i of idx) sim.a[i] = sim.a[i]! + (op === 'reverse' ? Math.PI : amount)
}
function applyFormEvent(form: SurfaceForm, op: StateEvent['op'], idx: readonly number[], amount: number) {
  if (op === 'spin') { form.angle += amount; return }
  if (op !== 'poke') return
  for (const i of idx) if (i >= 0 && i < form.vertexCount) form.v[i] = Math.max(-20, Math.min(20, form.v[i]! + amount))
}

/** 결과 화면에서 고른 실제 입자(CW-500) */
export interface SimSelection { nodeId: NodeId; key: string; indices: number[] }

export function pickSimParticle(live: SimLive, x: number, y: number, width: number, height: number, radiusPx = 8): SimSelection | null {
  let best: { id: NodeId; key: string; i: number } | null = null, bestD = radiusPx * radiusPx
  for (const [id, { sim, key }] of live.entries) for (let i = 0; i < sim.count; i++) {
    const dx = sim.x[i]! * width - x, dy = sim.y[i]! * height - y, d = dx * dx + dy * dy
    if (d <= bestD) { bestD = d; best = { id, key, i } }
  }
  return best ? { nodeId: best.id, key: best.key, indices: [best.i] } : null
}
export function simParticlesInRect(live: SimLive, x0: number, y0: number, x1: number, y1: number, width: number, height: number): SimSelection[] {
  const lx = Math.min(x0, x1), hx = Math.max(x0, x1), ly = Math.min(y0, y1), hy = Math.max(y0, y1), out: SimSelection[] = []
  for (const [id, { sim, key }] of live.entries) {
    const indices: number[] = []
    for (let i = 0; i < sim.count; i++) { const px = sim.x[i]! * width, py = sim.y[i]! * height; if (px >= lx && px <= hx && py >= ly && py <= hy) indices.push(i) }
    if (indices.length) out.push({ nodeId: id, key, indices })
  }
  return out
}
/** 작품이 바뀐 뒤에도 고른 입자가 같은 입자인가(노드가 있고, 결과에 이어져 있고, 열쇠 같음) */
export const simSelectionValid = (p: Project, s: SimSelection) => isSimNode(p.composition.nodes[s.nodeId]) && simKey(p, s.nodeId) === s.key

export interface ReplayOptions { seconds: number; dt?: number; off?: ReadonlySet<NodeId>; events?: readonly StateEvent[] }
/**
 * 처음부터 다시 돌린 정렬도 시계열(CW-503). 같은 seed·같은 그래프·고정 간격 dt. off = 0을 낸다고 칠 노드(작품은 안 바뀜).
 * grade는 늘 'replayed-approx' — 화면은 바퀴마다 dt가 달라 같은 상태가 아니다(정확 재현이라고 하지 않음).
 */
/** 상태 노드 전부(입자·상태 식)를 처음부터 함께 다시 돌린 시계열(CW-503·CW-800). 화면과 같은 step 함수 — 바퀴 간격만 고정이라 근사 */
export function replayLive(p: Project, o: ReplayOptions): { t: number[]; series: Map<NodeId, number[]>; grade: 'replayed-approx' } {
  const book = new SimLive(), dt = o.dt ?? 1 / 60, t: number[] = [], series = new Map<NodeId, number[]>()
  const ev = [...(o.events ?? [])].sort((a, b) => a.t - b.t)
  let k = 0, now = 0
  const steps = Math.min(36000, Math.ceil(o.seconds / dt))
  for (let s = 0; s < steps; s++) {
    now += dt
    book.sync(p)
    while (k < ev.length && ev[k]!.t <= now) { const e = ev[k]!, en = book.entries.get(e.nodeId), fo = book.forms.get(e.nodeId); if (en && en.key === e.key) applyEvent(en.sim, e.op, e.indices, e.amount); else if (fo && fo.key === e.key) applyFormEvent(fo.form, e.op, e.indices, e.amount); k++ }
    const live = book.step(p, now, dt, o.off)
    t.push(now)
    for (const [id, v] of live) { let a = series.get(id); if (!a) { a = new Array(s).fill(0); series.set(id, a) } a.push(v) }
    for (const a of series.values()) if (a.length < s + 1) a.push(0)
  }
  return { t, series, grade: 'replayed-approx' }
}
export function replayCoherence(p: Project, simId: NodeId, o: ReplayOptions): { t: number[]; coherence: number[]; grade: 'replayed-approx' } {
  if (!isSimNode(p.composition.nodes[simId])) return { t: [], coherence: [], grade: 'replayed-approx' }
  const r = replayLive(p, o)
  return { t: r.t, coherence: r.series.get(simId) ?? r.t.map(() => 0), grade: 'replayed-approx' }
}

/**
 * 상태(입자·상태 식)를 거쳐 소리에 닿는 노드를 "뺐다면"(CW-503 remove-one): 처음부터 다시 돌려 비교. 바깥 입력(장치 값)이 길에 있으면 다시 돌릴 수 없어 null(지어내지 않음).
 * 비교 시각 = EFFECT_TIMES(0.5~8초), 실제 소리 엔진과 같은 controlAt.
 */
export function replayedSoundEffect(p: Project, nodeId: NodeId, voices: readonly NodeId[], events?: readonly StateEvent[]): { change: number; silentWithout: boolean; grade: 'replayed-approx' } | null {
  const reaching = voices.filter((v) => traceControl(p, v, 'mod', true).nodes.includes(nodeId))
  if (!reaching.length) return null
  const upstream = new Set(reaching.flatMap((v) => traceControl(p, v, 'mod', true).nodes))
  if ([...upstream].some((id) => isExternalInput(p.composition.nodes[id]))) return null
  const seconds = EFFECT_TIMES[EFFECT_TIMES.length - 1]! + 0.1, dt = 1 / 60, off = new Set([nodeId])
  const a = replayLive(p, { seconds, dt, ...(events ? { events } : {}) }), b = replayLive(p, { seconds, dt, off, ...(events ? { events } : {}) })
  const at = (r: ReturnType<typeof replayLive>, t: number) => { const i = Math.min(r.t.length - 1, Math.max(0, Math.round(t / dt) - 1)); return new Map([...r.series].map(([id, v]) => [id, v[i] ?? 0])) }
  let base = 0, diff = 0, without = 0
  for (const v of reaching) for (const t of EFFECT_TIMES) {
    const x = controlAt(p, v, 'mod', t, undefined, at(a, t)), y = controlAt(p, v, 'mod', t, off, at(b, t))
    base += Math.abs(x); diff += Math.abs(x - y); without += Math.abs(y)
  }
  return { change: base > 1e-12 ? diff / base : diff, silentWithout: without < 1e-12 && base > 1e-12, grade: 'replayed-approx' }
}
