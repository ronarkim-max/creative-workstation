/**
 * BLEND-EMBED-01(#112) 앱 ↔ 내장 Blender 사이드카. 사용자 원문(2026-11-17 08:52): "사용자가 Blender를 따로 설치하거나 창을 열지 않아도
 * 우리 앱 안에서 3D 장면을 열고 편집 … 3D 계산이 늦어져도 오디오가 계속 도는지 확인".
 *
 * 다리 이름(blendStatus·blendImport·blendRequest·blendAnalyze·blendRenderImage)과 형식의 정본은 blend-bridge.ts의 BlendBridge(IPC cw:blend-*).
 * 화면 형식(connections.ts CreativeConnections)에 넣지 않는다 — blend-bridge.ts가 제 형식으로 부름(ipc-parity의 'elsewhere' 규칙: `\bname\?:`).
 *
 * 동기화 원칙: 작품 기록(model/blend.ts) = 진실. 사이드카는 사본 열기 + 기록 다시 적용으로 늘 맞춘다(syncPlan).
 * 모든 답에 세대(gen)를 실어 보내고, 지금 세대보다 오래된 답(늦은 평가)은 버린다 — 최신 장면을 덮지 않음.
 * 소리 처리와 무관: 이 모든 일은 메인 스레드의 비동기 약속(await)일 뿐, 소리 처리기(AudioWorklet)는 기다리지 않는다.
 */
import { keepViewLut, type KeptLut } from './blend-rt-tone.ts'
import type { BlendAsset, BlendCamera, BlendScene, EvaluatedMesh, Gen, GnGroupInterface, GnRef, Measure, RenderEngine, SceneState, SidecarEdit, SidecarReply, SidecarRequest, TraceBody, TraceReply, TraceRequest } from '../loop/blend-sidecar.ts'
import { isCurrent } from '../loop/blend-sidecar.ts'
import { blendBridge, mergeMeshes, type BlendBridge } from './blend-bridge.ts'
// 예전 이름 그대로(이 파일에서 가져가던 곳들)
export { blendAvailability, blendBridge, blendReadAttachment, mergeMeshes, type BlendBridge, type BlendImportReply, type BlendStatusReply } from './blend-bridge.ts'
import { BLEND_MEASURES, blendSceneNode, interfaceEdits, isBlendNode, syncPlan, type BlendJournalEntry, type BlendSpec } from '../model/blend.ts'
import type { GraphNode, NodeId, Project } from '../model/types.ts'
import type { DocumentStore } from '../model/history.ts'
import type { Op } from '../model/commands.ts'
import type { BlendLinks, RangeMap } from '../loop/blend-link.ts'
import type { StructEdit } from '../model/blend-struct.ts'

/** 노드마다 사이드카와 맞춘 상태(화면이 읽음) */
export interface BlendLive {
  nodeId: NodeId
  state: 'idle' | 'opening' | 'busy' | 'ready' | 'error'
  scene: BlendScene | null
  meshes: EvaluatedMesh[]
  measures: Measure[]
  /** TRACE-01: 장면 카메라(평가 답에 실려 옴 — 뷰포트 시점 고르기) */
  cameras: BlendCamera[]
  /** 지난 평가에 걸린 시간(사이드카가 잰 ms) */
  evalMs: number | null
  /** 원본 지문과 연 사본이 같은가(다시 열 때 보여 줌) */
  shaMatches: boolean | null
  error: string | null
  /** 버린 늦은 답 수(시험·화면) */
  stale: number
  /** 화면이 그린 메시 세대(평가 몇 번째인가) */
  evalSeq: number
  render: RenderShot | null
  /** PERF-LINK-01: scene(읽은 장면)이 지금 실시간 값·재생 중 프레임보다 앞선 것(읽기를 미룸 — 잇기·재생이 멈추면 읽음) */
  sceneBehind?: boolean
  rt?: unknown // RT-VIEW-01 장면 빛
}

/** BLEND-QUALITY-01: 내장 Blender가 실제로 그린 그림 한 장 */
export interface RenderShot { url: string; ms: number; engine: string; view: string | null; width: number; height: number; gpu: string | null; fallback: string | null; /** VIEW3D-01: 미리보기 조명(임시 스튜디오 세계)으로 그렸음 */ studio?: boolean }

/** 요청 몸(번호·세대는 여기서 붙임) */
type ReqBody = SidecarRequest extends infer R ? R extends unknown ? Omit<R, 'id' | 'gen'> : never : never
type OkReply = Extract<SidecarReply, { ok: true }>
const MEASURE_SET: Measure['name'][] = [...BLEND_MEASURES]
let reqId = 0

/** 지금 사이드카에 열려 있는 장면의 노드(한 번에 하나) */
let openOwner: NodeId | null = null

class NodeSync {
  live: BlendLive
  sentCopy: string | null = null
  sent: BlendJournalEntry[] = []
  sentIface = new Map<string, number>()
  driven = new Map<string, number>()
  /** 세대 번호 — 사이드카는 같은 작업(work)의 더 낮은 번호를 '늦음'으로 거절한다. 화면을 새로 고쳐도(사이드카는 그대로) 낮아지지 않게 시각에서 시작 */
  seq = Date.now()
  running: Promise<void> | null = null
  dirty = false
  /** 늦은 답 뒤 다시 맞추기(연달아 최대 2번 — 끝없이 돌지 않음) */
  renderTicket = 0
  /** WORLD-TIME-01: 마지막으로 맞춘 장면 프레임 */
  lastFrame: number | null = null
  /** 사이드카에 가 있는 렌더 수(BLEND-QUALITY-01: 저절로 보기는 다른 렌더가 있을 때 쉼 — 사람이 누른 렌더를 끊지 않게) */
  rendersOut = 0
  retries = 0
  want: { node: GraphNode & { blend: BlendSpec } } | null = null
  emit: () => void
  constructor(nodeId: NodeId, emit: () => void) {
    this.emit = emit
    this.live = { nodeId, state: 'idle', scene: null, meshes: [], measures: [], cameras: [], evalMs: null, shaMatches: null, error: null, stale: 0, evalSeq: 0, render: null }
  }
  set(p: Partial<BlendLive>) { this.live = { ...this.live, ...p }; this.emit() }
  gen(): Gen { return { work: this.live.nodeId, seq: this.seq } }
  async ask(b: BlendBridge, body: ReqBody, gen = this.gen()): Promise<OkReply | null> {
    const req = { ...body, id: ++reqId, gen } as SidecarRequest
    let r: SidecarReply
    try { r = await b.blendRequest!(req) } catch (e) { this.sentCopy = null; this.set({ state: 'error', error: e instanceof Error ? e.message : String(e) }); return null }
    // 늦은 답 — 최신 장면을 덮지 않음. 사이드카가 그 일을 했는지 모르므로 다음 차례는 사본을 다시 열고 기록을 처음부터(어긋남 없음)
    if (!isCurrent(r, this.gen())) { this.sentCopy = null; if (this.retries++ < 2) this.dirty = true; this.set({ stale: this.live.stale + 1 }); return null }
    if (!r.ok) { this.sentCopy = null; this.set({ state: 'error', error: `${r.code}: ${r.error}` }); return null }
    return r
  }
  schedule(node: GraphNode & { blend: BlendSpec }, b: BlendBridge) {
    const previous = this.want?.node
    if (previous && previous !== node && (previous.blend.asset.copy !== node.blend.asset.copy ||
      syncPlan(previous.blend.edits, node.blend.edits).kind !== 'none' ||
      previous.params.some((p) => node.params.find((next) => next.id === p.id)?.base !== p.base))) {
      this.renderTicket++
    }
    this.want = { node }; this.dirty = true
    if (!this.running) this.running = this.loop(b).finally(() => {
      this.running = null
      // A caller awaiting driveEval can queue the next beat before this finalizer runs.
      if (this.dirty && this.want) this.schedule(this.want.node, b)
    })
  }
  /** 시작한 맞춤 바퀴 수 · 그 바퀴가 끝나길 기다리는 쪽(매체 잇기) */
  rounds = 0
  waiters: { need: number; done: (ok: boolean) => void }[] = []
  private async loop(b: BlendBridge) {
    while (this.dirty && this.want) {
      this.dirty = false
      const n = ++this.rounds, before = this.live.evalSeq
      await this.round(b, this.want.node)
      const ok = this.live.evalSeq > before
      const due = this.waiters.filter((w) => w.need <= n); this.waiters = this.waiters.filter((w) => w.need > n)
      for (const w of due) w.done(ok)
    }
  }
  private async round(b: BlendBridge, node: GraphNode & { blend: BlendSpec }) {
    this.seq++
    const spec = node.blend
    let plan = syncPlan(this.sent, spec.edits)
    // 사이드카는 한 번에 장면 하나만 열어 둔다 — 다른 노드가 그사이 제 사본을 열었으면 이 노드는 다시 열고 기록을 처음부터(남의 장면에 편집을 보내지 않음)
    if (this.sentCopy !== spec.asset.copy || openOwner !== this.live.nodeId) plan = { kind: 'reopen', edits: spec.edits.map((e) => e.edit) }
    if (plan.kind === 'reopen') {
      this.set({ state: 'opening', error: null })
      openOwner = null
      if (!await this.ask(b, { type: 'open', path: spec.asset.copy })) return
      openOwner = this.live.nodeId; this.sentCopy = spec.asset.copy; this.sent = []; this.sentIface.clear()
    } else this.set({ state: 'busy', error: null })
    // PERF-LINK-01: 잇기가 바퀴를 쉬지 않고 돌리는 동안 들어온 월드 프레임은 이 바퀴 안에서(예전엔 쉴 때만 받아 재생 중 장면 프레임이 거의 안 따라감)
    // 잇기가 모는 중이면 프레임은 FRAME_BUSY_MS에 한 번(프레임마다 키프레임 물체 메시가 다시 와 바퀴가 무거워짐 — 소리 ↔ 형태 왕복을 먼저 지킴)
    const fw = this.frameWant
    if (fw && (this.driven.size === 0 || performance.now() - this.frameAt >= FRAME_BUSY_MS)) {
      this.frameWant = null; this.frameAt = performance.now()
      const fr = await this.ask(b, { type: 'frame', seconds: fw.seconds })
      const ok = fr && fr.type === 'framed' ? { frame: fr.frame, fps: fr.fps } : null
      if (fr && fr.type === 'framed') this.range = { start: fr.start, end: fr.end, fps: fr.fps }
      if (ok && this.lastFrame !== ok.frame) { this.lastFrame = ok.frame; this.needRead = true }
      for (const d of fw.done) d(ok)
      if (!fr) return
    }
    const edits: SidecarEdit[] = plan.kind === 'none' ? [] : plan.edits
    // BLEND-ALL-01: 수정자를 더하거나 되살리면 그 수정자의 노출 입력은 새로 생긴 칸 — 작품 값(또는 실시간 값)을 다시 보낸다
    if (edits.some((e) => e.op === 'mod-add' || e.op === 'mod-remove')) this.sentIface.clear()
    const iface = interfaceEdits(node, (pid) => this.driven.get(pid) ?? node.params.find((p) => p.id === pid)?.base ?? 0)
      .filter((e) => e.op === 'set-interface' && this.sentIface.get(e.input + '\u0000' + e.ref.object) !== e.value)
    if (edits.length || iface.length) {
      if (!await this.ask(b, { type: 'edit', edits: [...edits, ...iface] })) return
      this.sent = structuredClone(spec.edits)
      for (const e of iface) if (e.op === 'set-interface') this.sentIface.set(e.input + '\u0000' + e.ref.object, e.value as number)
    }
    // PERF-LINK-01: 장면 읽기(구조 · 390 KB 남짓)는 구조가 바뀌었을 수 있을 때만 — 다시 엶 · 작품 편집 · AI가 고침(refresh) · 처음.
    // 잇기가 노출 입력을 실시간으로 모는 동안(재생 중)에는 값·프레임만 바뀐 바퀴의 읽기를 미룬다(실시간 값은 잇기 줄이, 모양은 뷰포트·재기가 보임) — 잇기가 멈추면(실시간 값을 떼면) 그 바퀴에 읽음.
    if (plan.kind === 'reopen' || edits.length) this.mustRead = true
    if (iface.length) this.needRead = true
    let scene = this.live.scene
    const defer = !this.mustRead && !!scene && this.driven.size > 0
    if (!scene || this.mustRead || (this.needRead && !defer)) {
      const known = scene && this.sceneHash && plan.kind !== 'reopen' ? { known: this.sceneHash } : {}
      const sc = await this.ask(b, { type: 'read', ...known })
      if (!sc || sc.type !== 'scene') return
      if (sc.scene) scene = sc.scene
      else if (!scene) return
      this.sceneHash = sc.hash ?? null; this.mustRead = false; this.needRead = false; this.reads++
    }
    // PERF-LINK-01: 메시는 바뀐 물체만 — 가진 메시의 지문을 보내면 사이드카가 같은 물체는 '같음'만 보냄(재기는 그래도 진짜 평가값)
    const prev = new Map(this.live.meshes.map((m) => [m.object, m] as const))
    const known: Record<string, string> = {}
    if (plan.kind !== 'reopen') for (const m of this.live.meshes) if (m.fp) known[m.object] = m.fp
    let ev = await this.ask(b, { type: 'evaluate', measures: MEASURE_SET, known, knownLut: this.lutKept?.key })
    if (!ev || ev.type !== 'evaluated') return
    let meshes = mergeMeshes(ev.meshes, prev)
    if (!meshes) { // '같음'인데 그 메시가 없음 — 지어내지 않고 전부 다시 받음
      ev = await this.ask(b, { type: 'evaluate', measures: MEASURE_SET, known: {} })
      if (!ev || ev.type !== 'evaluated') return
      meshes = mergeMeshes(ev.meshes, new Map())
      if (!meshes) return
    }
    this.meshSent += ev.sent ?? ev.meshes.length
    this.lutKept = keepViewLut(this.lutKept, ev)
    this.retries = 0
    this.set({ state: 'ready', scene, shaMatches: scene.file.sha256 === (spec.asset.kept?.sha256 ?? spec.asset.source.sha256), meshes, measures: ev.measures, cameras: ev.cameras ?? [], rt: ev.world ? { materials: ev.materials, lights: ev.lights, world: ev.world, view: ev.view, bounce: ev.bounce, render: ev.render } : null, evalMs: ev.ms, evalSeq: this.live.evalSeq + 1, sceneBehind: this.needRead })
  }
  /** PERF-LINK-01: 장면 지문 · 읽기를 미룬 것이 있나 · 구조가 바뀌었을 수 있어 꼭 읽어야 하나 · 센 것(시험·화면) */
  /** PERF-LINK-01: 도는 중에 들어온 월드 프레임(마지막 것 하나) — 다음 바퀴 첫머리에 보냄 */
  frameWant: { seconds: number; done: ((r: { frame: number; fps: number } | null) => void)[] } | null = null
  frameAt = -Infinity
  /** TIDE-ANIM-01: 장면의 프레임 범위·fps(프레임 답) */
  range: { start: number; end: number; fps: number } | null = null
  sceneHash: string | null = null
  lutKept: KeptLut = null
  needRead = true
  mustRead = true
  reads = 0
  meshSent = 0
}

const nodes = new Map<NodeId, NodeSync>()
/** PERF-LINK-01: 잇기가 모는 동안 월드 프레임을 장면에 넣는 가장 짧은 간격(ms) — ASSUMPTION PERF-FRAME-BUSY(2.5 s — 이 VM에서 프레임이 든 바퀴 ≈ 1.8 s · 키프레임 수면 메시 ≈ 5 MB, 들지 않은 바퀴 ≈ 0.5 s: 소리 ↔ 형태 왕복을 먼저 지키고 장면 시간은 2.5 s마다 따라감) */
const FRAME_BUSY_MS = 2500
/** 쉬고 있는 노드의 맞춤을 한 바퀴 더(사본을 다시 열지 않음 — 그사이 고친 장면을 지우지 않음) */
function again(s: NodeSync): boolean {
  const b = blendBridge()
  if (!b || !s.want || s.running || openOwner !== s.live.nodeId || s.sentCopy !== s.want.node.blend.asset.copy) return false
  s.schedule(s.want.node, b); return true
}
const listeners = new Set<() => void>()
let version = 0
const emit = () => { version++; listeners.forEach((f) => f()) }
let heardBridge: BlendBridge | null = null
/** 사이드카가 다시 켜지면(restarted) 그쪽 장면은 사본 그대로다 → 모든 노드가 사본을 다시 열고 작품 기록을 처음부터 다시 보낸다 */
function listenRestart(b: BlendBridge) {
  if (heardBridge === b || !b.onBlendState) return
  heardBridge = b
  b.onBlendState((st) => {
    if (st.state !== 'restarted') return
    restarts++
    for (const s of nodes.values()) { s.sentCopy = null; s.sent = []; s.sentIface.clear(); s.retries = 0; if (s.want) s.schedule(s.want.node, b) }
  })
}
let restarts = 0
const sync = (id: NodeId) => { let s = nodes.get(id); if (!s) { s = new NodeSync(id, emit); nodes.set(id, s) } return s }

export const blendSync = {
  subscribe(f: () => void) { listeners.add(f); return () => { listeners.delete(f) } },
  version: () => version,
  live: (id: NodeId): BlendLive | null => nodes.get(id)?.live ?? null,
  /** 작품이 바뀔 때마다 부름 — 바뀐 내장 장면만 사이드카와 맞춤(기록이 같으면 아무것도 안 보냄) */
  /** 다시 켜져 기록을 다시 보낸 횟수(시험·화면) */
  restarts: () => restarts,
  update(p: Project) {
    const b = blendBridge(); if (!b) return
    listenRestart(b)
    for (const [id, s] of nodes) {
      if (!isBlendNode(p.composition.nodes[id])) {
        nodes.delete(id); s.dirty = false
        // AI-FIRST-SCENE-01: 사이드카에 열린 장면의 주인 노드가 작품에서 빠짐(실행 취소 등) — 남은 장면 노드가 없으면 그 사본을 닫는다(빈 작품 = 빈 Blender)
        if (openOwner === id) {
          openOwner = null
          const shown = [...p.composition.nodeOrder].reverse().find((x) => isBlendNode(p.composition.nodes[x]))
          if (!shown) void b.blendRequest!({ id: ++reqId, gen: { work: id, seq: Date.now() }, type: 'close' }).catch(() => undefined)
          // PK-02: 남은 장면 노드가 있으면(새 장면 가져오기를 실행 취소 등) 사이드카에는 빠진 노드의 사본이 아직 열려 있음 — 그림이 보이는 장면(마지막 노드)이
          // 그 노드의 낡은 읽기로 '준비됨'에 머물러, 렌더·원인 추적·AI MCP가 빠진 장면을 보던 결함. 그 노드가 제 사본을 다시 열게 한다(작품 기록을 처음부터 — 어긋남 없음)
          else { const rs = nodes.get(shown); if (rs) rs.sentCopy = null }
        }
      }
    }
    for (const id of p.composition.nodeOrder) {
      const n = p.composition.nodes[id]
      if (!isBlendNode(n)) continue
      const s = sync(id)
      const same = s.sentCopy === n.blend.asset.copy && syncPlan(s.sent, n.blend.edits).kind === 'none' && n.blend.exposed.every((x) => s.sentIface.get(x.input + '\u0000' + x.ref.object) === (s.driven.get(x.param) ?? n.params.find((q) => q.id === x.param)?.base))
      if (same && s.live.state === 'ready') continue
      if (same && (s.live.state === 'busy' || s.live.state === 'opening')) continue
      s.schedule(n, b)
    }
  },
  /** 매체 잇기 갈래가 부름: 노출 입력을 작품 값과 따로 실시간으로 움직임(박 → GN 입력). 작품 기록은 바꾸지 않음 */
  drive(p: Project, nodeId: NodeId, paramId: string, value: number) {
    const n = p.composition.nodes[nodeId], b = blendBridge(); if (!b || !isBlendNode(n)) return
    const s = sync(nodeId); s.driven.set(paramId, value); s.schedule(n, b)
  },
  /**
   * 매체 잇기: 노출 입력 여러 개를 실시간 값으로 넣고, **그 값이 들어간 평가**가 끝나면 그 대표 값·메시를 돌려줌(실패·늦은 답이면 null).
   * 사이드카와 이야기하는 곳은 여전히 이 파일 하나 — 뷰포트도 같은 평가로 갱신된다. 작품 기록은 바꾸지 않음.
   */
  driveEval(p: Project, nodeId: NodeId, values: ReadonlyMap<string, number>): Promise<{ measures: Measure[]; meshes: EvaluatedMesh[]; ms: number } | null> {
    const n = p.composition.nodes[nodeId], b = blendBridge(); if (!b || !isBlendNode(n)) return Promise.resolve(null)
    listenRestart(b)
    const s = sync(nodeId); for (const [k, v] of values) s.driven.set(k, v)
    return new Promise((done) => {
      s.waiters.push({ need: s.rounds + 1, done: (ok) => done(ok ? { measures: s.live.measures, meshes: s.live.meshes, ms: s.live.evalMs ?? 0 } : null) })
      s.schedule(n, b)
    })
  },
  /** 잇기가 멈추면: 실시간 값을 떼고 작품 값으로 되돌림 */
  release(p: Project, nodeId: NodeId) {
    const n = p.composition.nodes[nodeId], b = blendBridge(), s = nodes.get(nodeId); if (!b || !s || !isBlendNode(n) || !s.driven.size) return
    s.driven.clear(); s.schedule(n, b)
  },
  /**
   * 렌더 한 장 — 지금 작품 상태 그대로(사이드카가 앱 관리 폴더에 씀). BLEND-QUALITY-01: engine = WORKBENCH(Blender Solid 보기)·EEVEE(재질 보기)·CYCLES(최종 · 노이즈 제거).
   * 그사이 장면이 바뀌면(편집·다시 켜짐) 답을 버린다.
   */
  async render(nodeId: NodeId, width = 960, height = 540, opt: { engine?: RenderEngine; samples?: number; fit?: { c: number[]; r: number } | null; /** VIEW3D-01: 앱 자유 시점 · 미리보기 조명 */ view?: { matrix: number[]; fov: number; near?: number; far?: number } | null; studio?: boolean; /** false = 결과 화면의 저절로 보기(구조 보기의 '최종 렌더' 칸에 싣지 않음) */ keep?: boolean; /** TIDE-ANIM-01: 이 프레임으로 · 그림 이름(anim-…) */ frame?: number; out?: string } = {}): Promise<RenderShot | null> {
    const b = blendBridge(), s = nodes.get(nodeId); if (!b || !s) return null
    if (openOwner !== nodeId || !s.sentCopy || !s.live.scene) return null
    const ticket = ++s.renderTicket, epoch = restarts, copy = s.sentCopy
    const current = () => nodes.get(nodeId) === s && ticket === s.renderTicket && restarts === epoch && copy === s.sentCopy && openOwner === nodeId
    const id = ++reqId, gen = s.gen()
    s.rendersOut++
    try {
      const r = await b.blendRequest!({ id, gen, type: 'render', out: opt.out ?? `${opt.keep === false ? 'view' : 'render'}-${nodeId}-${id}-${Date.now()}.png`, width, height, samples: opt.samples ?? 16, ...(opt.engine ? { engine: opt.engine } : {}), ...(opt.frame !== undefined ? { frame: opt.frame } : {}), ...(opt.fit ? { fit: opt.fit } : {}), ...(opt.view ? { view: opt.view } : {}), ...(opt.studio ? { studio: true } : {}) })
      if (!current() || r.id !== id || r.gen.work !== gen.work || r.gen.seq !== gen.seq || !r.ok || r.type !== 'rendered') return null
      const url = await b.blendRenderImage?.(r.out)
      if (!current() || !url) return null
      const shot: RenderShot = { url, ms: r.ms, engine: r.engine ?? opt.engine ?? 'CYCLES', view: r.view ?? null, width, height, gpu: r.gpu?.device ?? null, fallback: r.fallback ?? null, studio: !!r.studio }
      if (opt.keep !== false) s.set({ render: shot })
      return shot
    } catch { return null } finally { s.rendersOut-- }
  },
  /**
   * WORLD-TIME-01: 월드 타임라인의 초 → 이 노드가 연 장면의 프레임. 맞춤이 쉬고 있을 때만(편집이 줄 서지 않게) — 프레임이 바뀌면 다시 읽고 평가해 결과 화면이 따라옴.
   * 돌려줌: 사이드카의 답(프레임·fps) 또는 null(지금은 못 함 — 주인이 아님·바쁨·실패)
   */
  async frame(nodeId: NodeId, seconds: number): Promise<{ frame: number; fps: number } | null> {
    const b = blendBridge(), s = nodes.get(nodeId)
    if (!b || !s || openOwner !== nodeId || !s.sentCopy) return null
    if (s.running || s.dirty) { // 맞춤이 도는 중(재생 중 잇기 등): 다음 바퀴 첫머리에 이 프레임을 넣음(마지막 것만 — 앞 것은 같은 답을 받음)
      return new Promise((done) => {
        let settled = false
        const once = (r: { frame: number; fps: number } | null) => { if (!settled) { settled = true; clearTimeout(t); done(r) } }
        const t = setTimeout(() => once(null), 15_000) // 바퀴가 끝내 안 돌면(장면이 빠짐 등) 기다리는 쪽(월드 시계)을 풀어 줌
        const w = s.frameWant ?? { seconds: 0, done: [] }; w.seconds = Math.max(0, seconds); w.done.push(once); s.frameWant = w
        // 도는 루프가 한 바퀴 더 돌아 이 프레임을 넣음(잇기가 모는 중이면 때가 되었을 때 — 그사이 잇기가 바퀴를 더 돌리면 그 바퀴에)
        const wait = s.driven.size ? Math.max(0, FRAME_BUSY_MS - (performance.now() - s.frameAt)) : 0
        setTimeout(() => { if (s.frameWant && nodes.get(nodeId) === s) { if (s.running) s.dirty = true; else again(s) } }, wait)
      })
    }
    const id = ++reqId, gen = s.gen()
    try {
      const r = await b.blendRequest!({ id, gen, type: 'frame', seconds: Math.max(0, seconds) })
      if (r.id !== id || !r.ok || r.type !== 'framed') return null
      if (s.lastFrame !== r.frame) { s.lastFrame = r.frame; s.needRead = true; again(s) }
      s.range = { start: r.start, end: r.end, fps: r.fps }
      return { frame: r.frame, fps: r.fps }
    } catch { return null }
  },
  /** 사이드카가 이 노드의 맞춤(편집·평가)을 하는 중이거나 기다리는 일이 있나 · 매체가 계속 몰고 있나 — 저절로 렌더는 이때 쉰다(편집이 렌더 뒤에 줄 서지 않게) */
  busy(nodeId: NodeId): boolean { const s = nodes.get(nodeId); return !!s && (!!s.running || s.dirty || s.driven.size > 0 || s.rendersOut > 0) },
  /**
   * TRACE-01: 원인 추적 요청(물체 구조 · 카메라 고르기 · 꺼 보기). 지금 이 노드의 장면이 사이드카에 열려 있고 맞춤이 끝났을 때만 —
   * 아니면 null(지어내지 않음). 꺼 보기는 사이드카가 **한 요청 안에서** 끄고 재고 되돌린다(작품·편집 기록·Undo 그대로). 장면이 그사이 바뀌면 답을 버린다.
   */
  async trace(nodeId: NodeId, body: TraceBody): Promise<TraceReply | null> {
    const b = blendBridge(), s = nodes.get(nodeId); if (!b || !s) return null
    const steady = body.what === 'ablate' // 꺼 보기는 맞춤이 도는 중(재생 잇기 등)에는 안 함 — 기준이 움직이면 차이가 뜻이 없음
    if (openOwner !== nodeId || !s.sentCopy || !s.live.scene || (steady && s.running)) return null
    const epoch = restarts, copy = s.sentCopy, rounds = s.rounds
    const id = ++reqId, gen = s.gen()
    try {
      const r = await (b.blendRequest as unknown as (req: TraceRequest) => Promise<TraceReply | Extract<SidecarReply, { ok: false }>>)({ ...body, id, gen })
      if (nodes.get(nodeId) !== s || restarts !== epoch || copy !== s.sentCopy || openOwner !== nodeId || (steady && s.rounds !== rounds)) return null
      if (r.id !== id || !r.ok || r.type !== 'traced') return null
      return r
    } catch { return null }
  },
  /**
   * MOMENT-01: 장면 상태 전체(사이드카 `state`). path 없음 = 지금 연 장면(고친 기록 + 지금 실시간 입력이 들어간 상태) · path = 사람이 Blender 창에서 고친
   * 넘김 사본(읽기만 — 연 장면은 그대로). 이 노드의 장면이 열려 있지 않으면 null(지어내지 않음). 그사이 맞춤이 한 바퀴 돌았으면 rounds가 달라 알 수 있게 같이 돌려줌.
   */
  async state(nodeId: NodeId, path?: string): Promise<{ state: SceneState; hash: string; roundsBefore: number; roundsAfter: number } | null> {
    const b = blendBridge(), s = nodes.get(nodeId); if (!b || !s) return null
    if (openOwner !== nodeId || !s.sentCopy || !s.live.scene) return null
    const epoch = restarts, copy = s.sentCopy, roundsBefore = s.rounds
    const id = ++reqId, gen = s.gen()
    try {
      const r = await b.blendRequest!({ type: 'state', id, gen, ...(path ? { path } : {}) })
      if (nodes.get(nodeId) !== s || restarts !== epoch || copy !== s.sentCopy || openOwner !== nodeId) return null
      if (r.id !== id || !r.ok || r.type !== 'state') return null
      return { state: r.state, hash: r.hash, roundsBefore, roundsAfter: s.rounds }
    } catch { return null }
  },
  /** MOMENT-01: 지금 노출 입력에 실제로 들어간 값(실시간 값이 있으면 그것 · 없으면 작품 값) · 마지막 평가 대표 값 */
  inputsNow(p: Project, nodeId: NodeId): { inputs: Map<string, number>; measures: Measure[]; rounds: number } | null {
    const n = p.composition.nodes[nodeId], s = nodes.get(nodeId); if (!s || !isBlendNode(n)) return null
    const inputs = new Map<string, number>()
    for (const x of n.blend.exposed) { const v = s.driven.get(x.param) ?? n.params.find((q) => q.id === x.param)?.base; if (typeof v === 'number') inputs.set(x.param, v) }
    return { inputs, measures: [...s.live.measures], rounds: s.rounds }
  },
  /**
   * BLEND-ALL-01: 구조 편집의 정확한 되돌리기 — 지금 이 노드의 장면이 열려 있고 맞춤이 끝났을 때만(아니면 이유). 장면은 바뀌지 않음.
   * 작품 기록 = 진실이라, 되돌리기는 작품 기록이 사이드카에 다 들어간 뒤의 장면에서 만들어야 맞다(도는 중이면 거절).
   */
  async invert(nodeId: NodeId, edit: StructEdit): Promise<{ ok: true; inverse: StructEdit } | { ok: false; why: string }> {
    const r = await blendSync.invertEach(nodeId, [edit], false); if (!r.ok) return r
    return r.inverses[0] ? { ok: true, inverse: r.inverses[0] } : { ok: false, why: r.errors[0] ?? '되돌리기 답이 아니에요' }
  },
  /** EXT-EDIT-IN-01: 여러 편집을 차례로 · partial = 편집마다 따로 답(거절된 것은 errors에 Blender의 이유, 나머지는 이어감) */
  async invertEach(nodeId: NodeId, edits: StructEdit[], partial = true): Promise<{ ok: true; inverses: (StructEdit | null)[]; errors: (string | null)[] } | { ok: false; why: string }> {
    const a = await blendSync.steady(nodeId, { type: 'invert', edits, ...(partial ? { partial } : {}) }); if (!a.ok) return a
    const r = a.r
    if (r.type !== 'inverted' || r.inverses.length !== edits.length) return { ok: false, why: '되돌리기 답이 아니에요' }
    return { ok: true, inverses: r.inverses, errors: r.errors ?? edits.map(() => null) }
  },
  /** 기록이 다 들어간 장면에서 요청 하나(그사이 바뀌면 이유) · idle = 맞춤이 쉴 때만(D8) */
  async steady(nodeId: NodeId, body: ReqBody, idle = false): Promise<{ ok: true; r: OkReply } | { ok: false; why: string }> {
    const b = blendBridge(), s = nodes.get(nodeId); if (!b || !s) return { ok: false, why: '내장 Blender 장면이 없어요' }
    const settled = () => openOwner === nodeId && !!s.sentCopy && !!s.live.scene && !!s.want && (!idle || (!s.running && !s.dirty)) && syncPlan(s.sent, s.want.node.blend.edits).kind === 'none'
    for (let i = 0; i < 60 && !settled(); i++) await new Promise((r) => setTimeout(r, 50))
    if (!settled()) return { ok: false, why: '장면을 맞추는 중이에요 — 끝나면 다시 눌러요' }
    const epoch = restarts, copy = s.sentCopy, sent = s.sent
    const id = ++reqId, gen = s.gen()
    try {
      const r = await b.blendRequest!({ ...body, id, gen } as SidecarRequest)
      if (nodes.get(nodeId) !== s || restarts !== epoch || copy !== s.sentCopy || openOwner !== nodeId || sent !== s.sent) return { ok: false, why: '그사이 장면이 바뀌었어요 — 다시 눌러요' }
      if (r.id !== id) return { ok: false, why: '다른 답이 왔어요' }
      return r.ok ? { ok: true, r } : { ok: false, why: r.error }
    } catch (e) { return { ok: false, why: e instanceof Error ? e.message : String(e) } }
  },
  /** 시험용 */
  /**
   * LIVE-BUILD-01: 사이드카의 장면을 다시 읽고 평가(작품은 그대로) — AI가 Blender MCP로 장면을 고치는 동안 결과 화면이 따라오게.
   * 이 노드가 지금 연 장면의 주인이고 맞춤이 쉬고 있을 때만(돌고 있으면 건너뜀 · 사본을 다시 열지 않음 = 그사이 고친 장면을 지우지 않음). 돌려줌: 시작했나
   */
  refresh(nodeId: NodeId): boolean {
    const s = nodes.get(nodeId)
    if (!s) return false
    s.mustRead = true // AI가 Blender MCP로 장면 구조를 고쳤을 수 있음 — 다음 바퀴에 꼭 다시 읽음(지금 못 돌려도)
    return again(s)
  },
  /** PERF-LINK-01 시험용: 장면 읽기 수 · 다시 보낸 메시 수 · 읽기를 미뤘나 */
  counts(nodeId: NodeId): { reads: number; meshSent: number; rounds: number; needRead: boolean } | null { const s = nodes.get(nodeId); return s ? { reads: s.reads, meshSent: s.meshSent, rounds: s.rounds, needRead: s.needRead } : null },
  /** 맞춤이 쉴 때까지(LIVE-BUILD-01: 짓기가 장면에 구조 편집 되돌리기를 물을 때 — 도는 바퀴의 세대를 앞지르지 않게) */
  async idle(nodeId: NodeId): Promise<void> { for (let i = 0; i < 50; i++) { const r = nodes.get(nodeId)?.running; if (!r) return; await r.catch(() => undefined) } },
  /** 이 노드의 다음 세대(사이드카가 '늦음'으로 거절하지 않는 번호) — 쉴 때만 부름 */
  nextGen(nodeId: NodeId): Gen | null { const s = nodes.get(nodeId); if (!s) return null; s.seq++; return s.gen() },
  /** TIDE-ANIM-01: 장면의 프레임 범위·fps(프레임 답을 받은 적 없으면 null) */
  range: (nodeId: NodeId) => nodes.get(nodeId)?.range ?? null,
  /** 지금 사이드카에 열린 장면의 주인 노드(없으면 null) */
  owner: (): NodeId | null => openOwner,
  /**
   * AI-BLEND-KEEP-01(R4 남은 일 5번): AI가 Blender MCP로 고친 것이 작품 기록에 없이 메모리 장면에만 있으면, 지금 장면을 새 앱 관리 사본으로 떠 둠.
   * 이 노드의 장면이 열려 있고 작품 기록이 다 들어간(맞춤이 쉼) 때만 — 그래야 그 사본 = 작품 기록 전부 + MCP 고침. 돌려줌: 떠 둔 사본 · 고칠 것 없음(null) · 이유.
   * at = 확인한 때의 사본·기록(작품에 넣기 전에 그사이 기록이 바뀌었는지 맞대 봄).
   */
  async snapshot(nodeId: NodeId): Promise<{ ok: true; copy: string; sha256: string; at: string } | { ok: false; why: string } | null> {
    const b = blendBridge(), s = nodes.get(nodeId); if (!b || !s) return { ok: false, why: '내장 Blender 장면이 없어요' }
    await blendSync.idle(nodeId)
    const want = s.want?.node
    if (openOwner !== nodeId || !want || s.running || s.sentCopy !== want.blend.asset.copy || syncPlan(s.sent, want.blend.edits).kind !== 'none') return { ok: false, why: '장면을 맞추는 중이었어요' }
    const at = JSON.stringify([want.blend.asset.copy, want.blend.edits]), gen = s.gen()
    try {
      const log = await b.blendRequest!({ id: ++reqId, gen, type: 'mcp', action: 'log' })
      if (!log.ok) return { ok: false, why: log.error }
      if (log.type !== 'mcp' || !log.dirty) return null
      const r = await b.blendRequest!({ id: ++reqId, gen, type: 'save', snapshot: true })
      if (!r.ok) return { ok: false, why: r.error }
      if (r.type !== 'kept') return { ok: false, why: '떠 두기 답이 아니에요' }
      return { ok: true, copy: r.copy, sha256: r.sha256, at }
    } catch (e) { return { ok: false, why: e instanceof Error ? e.message : String(e) } }
  },
  reset() { nodes.clear(); openOwner = null; emit() },
}

/** 사본 만들기 → 사이드카로 열고 읽기 → '내장 Blender 장면' 노드(작품에는 아직 안 넣음) — 가져오기와 AI 짓기(AI-XBUILD-01)가 같이 씀 */
export async function openBlendNode(opt: { example?: string; attachment?: string } = {}): Promise<{ ok: true; node: GraphNode & { blend: BlendSpec }; scene: BlendScene; gen: Gen } | { ok: false; why: string } | { ok: 'cancel' }> {
  const b = blendBridge()
  if (!b?.blendImport) return { ok: false, why: '이 실행본에는 내장 Blender가 없어요(데스크톱 앱에서만)' }
  const imp = await b.blendImport(opt.example ? { example: opt.example } : opt.attachment ? { attachment: opt.attachment } : undefined)
  if (imp.status === 'cancel') return { ok: 'cancel' }
  if (imp.status === 'error') return { ok: false, why: imp.why }
  const asset: BlendAsset = { copy: imp.copy, source: imp.source, blenderVersion: imp.blenderVersion }
  const id = `node-blend-${imp.source.sha256.slice(0, 8)}-${Date.now().toString(36)}`
  const gen = { work: id, seq: 0 }
  openOwner = null // 가져오기가 사이드카의 장면을 바꿈 → 기존 노드는 다음 맞춤 때 제 사본을 다시 엶
  const open = await b.blendRequest!({ id: ++reqId, gen, type: 'open', path: asset.copy })
  if (!open.ok) return { ok: false, why: `사본을 못 열었어요 · ${open.error}` }
  const read = await b.blendRequest!({ id: ++reqId, gen, type: 'read' })
  if (!read.ok || read.type !== 'scene' || !read.scene) return { ok: false, why: read.ok ? '장면을 못 읽었어요' : read.error }
  const sc = read.scene
  const groups = sc.objects.flatMap((o) => o.modifiers.filter((m) => m.group).map((m) => ({ ref: { object: o.name, modifier: m.name, group: m.group! }, iface: sc.groups.find((g) => g.name === m.group)?.interface ?? [] })))
  const meshObjects = sc.objects.filter((o) => o.type === 'MESH').map((o) => o.name).slice(0, 8)
  const node = blendSceneNode(id, asset, groups, meshObjects)
  if (!isBlendNode(node)) return { ok: false, why: '장면 노드를 못 만들었어요' }
  return { ok: true, node, scene: sc, gen }
}
/** AI-FIRST-SCENE-01: openBlendNode로 이미 연 사본을 그 노드가 맡음 — 작품에 넣은 뒤 같은 사본을 다시 열지 않음(그사이 MCP로 고친 장면을 지우지 않게) */
export function adoptOpened(nodeId: NodeId, copy: string) {
  openOwner = nodeId
  const s = sync(nodeId); s.sentCopy = copy; s.sent = []; s.sentIface.clear()
}
/** 지금 사이드카에 사본이 열려 있나(데스크톱 관리자 상태) — 모르면 null */
export async function blendOpenedNow(): Promise<string | null | undefined> {
  const b = blendBridge(); if (!b?.blendStatus) return undefined
  try { const st = await b.blendStatus(); return st.opened ?? null } catch { return undefined }
}
/** AI-FIRST-SCENE-01: 작품에 넣지 않은 채 연 사본을 닫음 */
export async function closeOpenedScene(): Promise<boolean> {
  const b = blendBridge(); if (!b?.blendRequest) return false
  openOwner = null
  try { const r = await b.blendRequest({ id: ++reqId, gen: { work: 'ai-first-scene', seq: Date.now() }, type: 'close' }); return r.ok } catch { return false }
}
/** AI-XBUILD-01: 방금 연(아직 작품에 없는) 장면에서 구조 편집 여러 개의 되돌리기를 차례로(앞 편집이 들어간 장면 기준 · 장면은 그대로) */
export async function invertOnOpened(gen: Gen, edits: StructEdit[]): Promise<{ ok: true; inverses: StructEdit[] } | { ok: false; why: string }> {
  const b = blendBridge(); if (!b?.blendRequest) return { ok: false, why: '내장 Blender가 없어요' }
  if (!edits.length) return { ok: true, inverses: [] }
  const r = await b.blendRequest({ type: 'invert', id: ++reqId, gen, edits })
  if (!r.ok) return { ok: false, why: r.error }
  if (r.type !== 'inverted' || r.inverses.length !== edits.length) return { ok: false, why: '되돌리기 답이 아니에요' }
  return { ok: true, inverses: r.inverses as StructEdit[] }
}

/** 가져오기: 사람이 고른 .blend → 앱 관리 사본 → 사이드카로 읽기 → 작품에 '내장 Blender 장면' 노드 하나(한 번의 실행 취소) */
export async function importBlendScene(storeOr: DocumentStore | (() => Promise<DocumentStore | null>), position = { x: 80, y: 1200 }, opt: { example?: string; label?: string; prepare?: (node: GraphNode & { blend: BlendSpec }, scene: BlendScene) => Op[] } = {}): Promise<{ ok: true; nodeId: NodeId; missing: string[]; unsupported: string[] } | { ok: false; why: string } | { ok: 'cancel' }> {
  const o = await openBlendNode(opt.example ? { example: opt.example } : {})
  if (o.ok !== true) return o
  const { node, scene: sc } = o, id = node.id
  // prepare: 같은 실행 취소 한 칸에 함께 넣을 것(예제의 음악·잇기) — 진짜로 읽힌 장면을 보고 정함
  let more: Op[] = []
  try { more = opt.prepare ? opt.prepare(node, sc) : [] } catch (e) { return { ok: false, why: e instanceof Error ? e.message : String(e) } }
  // 작품을 나중에 정하는 길(예제): 장면이 진짜로 읽힌 **뒤에** 새 작품을 만든다 — 실패하면 지금 작품은 그대로
  const store = typeof storeOr === 'function' ? await storeOr() : storeOr
  if (!store) return { ok: 'cancel' }
  const res = store.dispatch({ id: `blend-import-${id}`, label: opt.label ?? `Blender 장면 가져오기: ${sc.file.name}`, origin: 'user', ops: [{ type: 'node.add', args: { node, position } }, ...more] })
  if (!res.ok) return { ok: false, why: res.error.message }
  return { ok: true, nodeId: id, missing: sc.missing, unsupported: sc.unsupported }
}

/** 편집 하나를 작품 명령으로(되돌리는 짝은 지금 장면에서 만든다) */
export function dispatchBlendEdit(store: DocumentStore, nodeId: NodeId, edit: SidecarEdit, inverse: SidecarEdit, label: string) {
  return store.dispatch({ id: `blend-edit-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`, label, origin: 'user', ops: [{ type: 'blend.edit', args: { nodeId, edit, inverse } }] })
}

/** VIEW3D-04: 편집 여럿 = 작품 명령 하나(실행 취소 한 번) — 여러 물체를 함께 옮기기·돌리기·크기 */
export function dispatchBlendEdits(store: DocumentStore, nodeId: NodeId, pairs: readonly { edit: SidecarEdit; inverse: SidecarEdit }[], label: string) {
  return store.dispatch({ id: `blend-edit-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`, label, origin: 'user', ops: pairs.map((x) => ({ type: 'blend.edit' as const, args: { nodeId, edit: x.edit, inverse: x.inverse } })) })
}

/** BLEND-ALL-01: 구조 편집 하나 = 되돌리기를 먼저 물어 작품 명령 한 칸(실행 취소 한 번) */
export async function dispatchStructEdit(store: DocumentStore, nodeId: NodeId, edit: StructEdit, label: string): Promise<{ ok: true } | { ok: false; why: string }> {
  const inv = await blendSync.invert(nodeId, edit)
  if (!inv.ok) return inv
  const r = dispatchBlendEdit(store, nodeId, edit, inv.inverse, label)
  return r.ok ? { ok: true } : { ok: false, why: r.error.message }
}

/** 계약 맞춤 검사(컴파일 때만): model/blend.ts가 다시 적은 형식 ⇄ loop/blend-sidecar.ts 정본. 한쪽이 바뀌면 여기서 빌드가 깨진다. */
type Same<A, B> = [A] extends [B] ? ([B] extends [A] ? true : false) : false
export type BlendContractCheck = [
  Same<SidecarEdit, import('../model/blend.ts').SidecarEdit>,
  Same<BlendAsset, import('../model/blend.ts').BlendAsset>,
  Same<GnRef, import('../model/blend.ts').GnRef>,
  Same<GnGroupInterface, import('../model/blend.ts').GnGroupInterface>,
  Same<Measure['name'], import('../model/blend.ts').MeasureName>,
  Same<BlendLinks, import('../model/blend.ts').BlendLinkSpec>,
  Same<RangeMap, import('../model/blend.ts').BlendRangeMap>,
] extends true[] ? true : never
export const BLEND_CONTRACT_OK: BlendContractCheck = true
