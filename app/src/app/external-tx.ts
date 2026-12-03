/**
 * PK-18 외부 쓰기 거래(작업자 C2, BUILD_SPEC PK-18·§16 "prepare → check → apply → ack → journal/undo", ADR-05 "사본 기본").
 *
 * 앱이 외부 프로그램(TD·Blender·Max·Live)에 하는 **쓰기 한 번**(값 바꾸기·꽂기·복사본·복사본 지우기·MCP 짓기 — 하기·되돌리기·다시 하기
 * 모두)을 계약 `loop/external-transaction.ts`(총괄 v0)의 거래 하나로 남긴다. 새 Undo 체계가 아니다: 실행 취소 순서·기록은 그대로
 * `loop/external-history.ts`(EXT-UNDO-01)가 맡고, 이 층은 "그 한 번이 어떤 단계를 거쳐 정말 됐나"를 말한다.
 *
 * 설계(ASSUMPTION, Claude 2026-11-09 — 보고서 PK-18):
 *  - **되돌리기·다시 하기도 각자 거래 하나**(보상 거래, Saga — Garcia-Molina & Salem 1987). 되돌리기 거래 = 쓰기를 뒤집은 것
 *    (읽기 기대값 = 우리가 넣은 값, 쓰기 = after → before). 그래서 CAS·답 없음(unconfirmed)·나중 관찰 정리가 하기와 똑같이 맞다.
 *    계약 v0의 `compensate` 사건은 쓰지 않는다 — 되돌리기를 거절당하면 'failed'로 끝나 다시 시도할 수 없고, 답 없는 되돌리기 뒤의
 *    관찰이 뜻을 거꾸로 읽는다(요청 `docs/working/parallel/requests/PK-18-transactions.md` 1·2번).
 *  - **쓰기 전 읽기(read set)**: 앱이 받은 구조(structureStores)가 **우리 마지막 쓰기보다 나중에 받은 것**일 때만 앱이 직접 비교한다.
 *    그보다 오래됐거나 그 값이 구조에 없으면 그 프로그램이 적용하는 순간 `expect`로 비교한다(Q-01 — 네 프로그램 모두 "changed …
 *    since the app saw it"으로 거절). 누가 비교했는지 거래 기록에 남긴다(`cas`).
 *  - **멱등**: 같은 행동(같은 열쇠)이 답을 기다리는 동안 또 오면 보내지 않고 같은 답을 돌려준다(두 번 누르기). 끝난 뒤 같은 값
 *    바꾸기를 또 하면 새 거래지만 CAS가 막는다(값이 이미 after라 before 기대가 틀림).
 *  - **지속**: 작품 파일이 아니라 이 컴퓨터의 작업 기록(localStorage `cw.externalTx.v1`, 앱의 기존 저장 방식 — 자동 저장·라이브러리와
 *    같은 곳). 다시 켜면 열린 거래(답 기다리다 꺼짐 = 확인 안 됨, 보내기 전에 꺼짐 = 보내지 않음)가 보이고, 값 바꾸기는 다음
 *    구조 관찰로 저절로 정리된다. 지난 실행의 쓰기를 실행 취소로 되돌리는 것은 열지 않았다(사용자 결정 거리 — 보고서).
 */
import { advance, key, TxJournal, type Tx, type TxPhase, type TxRead, type TxTarget, type TxWrite } from '../loop/external-transaction.ts'
import type { ExternalChange } from '../loop/external-history.ts'
import { structureStores, type StructureSource } from '../loop/td-structure.ts'
import type { ExternalResult } from './connections.ts'

export type TxRole = 'do' | 'undo' | 'redo'
export type TxSource = ExternalChange['source']
/** 거래에 붙는 사람 쪽 설명(계약 Tx 모양은 그대로 — 이 층이 따로 둔다) */
export interface TxMeta {
  label: string
  source: TxSource
  kind: ExternalChange['kind']
  role: TxRole
  /** 이 거래를 만든 앱 실행(켤 때마다 새로) */
  run: string
  /** 멱등 열쇠(같은 행동) */
  idem: string
  /** 쓰기 전 읽은 구조의 뿌리 — 다른 프로젝트로 바뀌었는지 */
  root?: string
  /** 쓰기 전 값을 누가 비교했나: 앱(받은 구조) · 그 프로그램(expect, 적용하는 순간) · 없음(구조 쓰기 — 우리 공간 안에 새로 만들기·지우기) */
  cas: 'app' | 'program' | 'none'
  /** 그 프로그램이 "그새 바뀜"으로 거절(CAS) — 계약 v0에서는 'failed'로 남음(요청 3번) */
  conflict?: true
  /** 이 쓰기를 되돌리는 방법(엔진·종류마다 다름) */
  undoBy: string
  notes: { at: number; text: string }[]
  /** 지난 실행 알림을 이미 했음 */
  noticed?: true
}
export type TxResult = ExternalResult & { tx?: { id: string; phase: TxPhase; duplicate?: true } }

const NAME = { td: 'TouchDesigner', blender: 'Blender', ableton: 'Ableton', max: 'Max' } as const
/** 답을 기다리거나 아직 정리되지 않은 단계 */
export const OPEN_PHASES: ReadonlySet<TxPhase> = new Set(['prepared', 'copied', 'checked', 'applying', 'unconfirmed', 'compensating'])
/** 그 프로그램이 CAS(Q-01 expect)로 거절한 답 — 네 프로그램 다리의 같은 문구 */
export const PROGRAM_CAS = /since the app saw it/
/**
 * MCP 짓기가 보낸 뒤 끊김·시간 초과(어디까지 됐는지 모름). 데스크톱 mcpBuild가 아직 'rejected'로 넘기는 동안(요청 4번) 이 문구로 알아본다.
 * mcp-hub.cjs·mcp_hub.py가 이 문구를 넣는다(그 둘을 고치면 여기도).
 */
export const BUILD_UNKNOWN = /어디까지 됐는지 몰라요|MCP 허브가 멈췄어요/

/** 이 쓰기를 앱 실행 취소가 어떻게 되돌리나 — 프로그램마다 다르고, 그 프로그램 자체의 실행 취소(Ctrl+Z)와는 별개다. */
export function undoHow(c: Pick<ExternalChange, 'kind' | 'source'>): string {
  const native = '그 프로그램 자체의 실행 취소 목록에 남는지는 실기기로 확인 전'
  switch (c.kind) {
    case 'set': return `우리가 넣은 값이 그대로일 때만 바꾸기 전 값으로(CAS — 사람이 그새 바꿨으면 덮지 않음) · ${native}`
    case 'plug': return c.source === 'blender' ? '우리 CW_Plugged 컬렉션에 만든 물체만 지움' : '우리 /cw_plugged 안에 만든 것만 지움'
    case 'branch': return c.source === 'blender' ? '우리 CW_Versions의 그 복사본만 지움' : '우리 /cw_versions의 그 복사본만 지움'
    case 'remove-copy': return '같은 id·같은 순간의 값으로 복사본을 다시 만듦'
    case 'build': return c.source === 'max'
      ? '짓기 파일에 이름이 적힌 물체만 지움(Max MCP에는 실행 취소가 없음 — 이름 없는 것은 못 지움)'
      : '그 짓기의 되돌리기 파일(그 짓기가 만든 것만 지움)을 MCP로 실행'
    case 'max-build': return 'Renat이 Max에 지은 ai_ 이름 물체만 지움(Max MCP에는 실행 취소가 없음 · 사람 물체는 안 건드림)'
    case 'group': return `묶음의 걸음마다 거꾸로 — 외부 값은 우리가 넣은 값 그대로일 때만(CAS), 작품은 실행 취소 한 칸 · ${native}`
  }
}

/** 이 행동의 읽기·쓰기 집합과 대상. forward = 하기·다시 하기, 아니면 되돌리기(쓰기를 뒤집음). */
export function planOf(c: ExternalChange, forward: boolean): { target: TxTarget; reads: TxRead[]; writes: TxWrite[] } {
  const engine = c.source === 'ableton' ? 'live' : c.source
  if (c.kind === 'set') {
    const [from, to] = forward ? [c.before, c.after] : [c.after, c.before]
    // ASSUMPTION: 열린 프로그램의 살아 있는 값(파일 아님, 사람이 확인한 쓰기 — TD-WRITE·EXT-ADOPT-Q)을 계약 v0의 'own-scope'로 적는다.
    // 계약에 'live-value' 종류가 생기면 바꾼다(요청 5번). 'user-file'(파일 원본)은 아님 — 저장은 사람이 그 프로그램에서.
    return { target: { engine, kind: 'own-scope', ref: `value:${c.path}.${c.par}` }, reads: [{ path: c.path, par: c.par, expect: from }], writes: [{ path: c.path, par: c.par, before: from, after: to }] }
  }
  if (c.kind === 'group') return { target: { engine, kind: 'own-scope', ref: `group:${c.group}` }, reads: [], writes: [] } // UNDO-GROUP-01: 걸음마다 따로 거래(이 묶음 자체는 보내지 않음)
  if (c.kind === 'max-build') return { target: { engine, kind: 'own-scope', ref: `max-build:${c.tag}` }, reads: [], writes: [{ path: `max-build:${c.tag}`, par: 'exists', before: !forward, after: forward }] }
  const obj = c.kind === 'build' ? `build:${c.build}` : c.kind === 'plug' ? `plug:${c.id}` : `copy:${c.id}`
  const makes = c.kind === 'remove-copy' ? !forward : forward
  return { target: { engine, kind: 'own-scope', ref: c.kind === 'build' ? `build:${c.build}` : c.root }, reads: [], writes: [{ path: obj, par: 'exists', before: !makes, after: makes }] }
}

/** 멱등 열쇠: 같은 사람 행동이면 같은 글(만들 때마다 새로 붙는 꽂기·복사본 id는 빼고 내용으로) */
export function idemOf(c: ExternalChange, role: TxRole, of?: string): string {
  if (role === 'undo' || role === 'redo') return `${role}|${of ?? c.tx ?? `${c.source}|${c.at}`}`
  switch (c.kind) {
    case 'set': return `do|set|${c.source}|${c.path}|${c.par}|${String(c.before)}>${String(c.after)}`
    case 'plug': return `do|plug|${c.source}|${c.root}|${c.target ?? ''}|${JSON.stringify(c.bind ?? {})}|${c.ops.map((o) => o.path).join(',')}`
    case 'branch': return `do|branch|${c.source}|${c.root}|${c.momentAt}`
    case 'remove-copy': return `do|remove-copy|${c.source}|${c.id}`
    case 'build': return `do|build|${c.build}`
    case 'max-build': return `do|max-build|${c.tag}`
    case 'group': return `do|group|${c.group}`
  }
}

/** 받은 구조가 그 경로를 다루나(뿌리 아래) — 다루지 않는 경로가 없다고 해서 지워진 것은 아니다 */
const covers = (root: string, path: string) => !root || root === '/' || path === root || path.startsWith(`${root}/`)
const valueKey = (source: TxSource, path: string, par: string) => `${source}|${key(path, par)}`
const say = (v: unknown) => (typeof v === 'number' ? String(Math.round(v * 1e4) / 1e4) : JSON.stringify(v))

interface Saved { v: 1; txs: Tx[]; meta: Record<string, TxMeta>; /** 묶음 기록(external-group.ts)이 같은 자리에 둠 — 여기서는 건드리지 않고 그대로 둔다 */ groups?: unknown }
/** 외부 쓰기 거래 기록 한 자리(묶음 기록 `groups`도 이 안에 — 기능마다 따로 작품 데이터 자리를 만들지 않음, CW-006) */
export const STORE_KEY = 'cw.externalTx.v1'
const KEEP = 100

export class ExternalTxStore {
  private journal = new TxJournal()
  private meta = new Map<string, TxMeta>()
  private inflight = new Map<string, Promise<TxResult>>()
  private attempts = new Map<string, number>()
  /** 값마다 우리 마지막 쓰기의 답을 받은 시각 — 그보다 나중에 받은 구조만 "쓰기 전 값"으로 믿는다 */
  private lastWrite = new Map<string, number>()
  private listeners = new Set<() => void>()
  private version = 0
  /** 이 앱 실행의 id(켤 때마다 새로) */
  readonly runId: string
  private readonly storage: () => Storage | null

  constructor(storage: () => Storage | null = () => null, runId = `r${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`) {
    this.storage = storage
    this.runId = runId
    this.load()
  }

  // ---- 지속(작업 기록) ----
  private load(): void {
    let saved: Saved | null = null
    try { const raw = this.storage()?.getItem(STORE_KEY); saved = raw ? JSON.parse(raw) as Saved : null } catch { saved = null }
    if (!saved || saved.v !== 1 || !Array.isArray(saved.txs)) return
    this.journal = TxJournal.from(saved.txs.filter((t) => t && typeof t.id === 'string' && Array.isArray(t.log)))
    for (const [id, m] of Object.entries(saved.meta ?? {})) if (this.journal.get(id)) this.meta.set(id, m)
    const at = Date.now()
    for (const t of this.journal.open()) {
      const m = this.meta.get(t.id)
      if (!m || m.run === this.runId) continue
      // 지난 실행이 답을 기다리다 꺼짐 → 됐는지 모름(계약: 답 없으면 committed 아님)
      if (t.phase === 'applying') { this.journal.step(t.id, { type: 'ack', status: 'unknown', at }); this.note(t.id, '지난 실행: 답을 받기 전에 앱이 꺼졌어요 — 됐는지 몰라요', at, false) }
      else if (t.phase === 'prepared' || t.phase === 'copied' || t.phase === 'checked') this.note(t.id, '지난 실행: 보내기 전에 앱이 꺼졌어요 — 보내지 않았어요', at, false)
    }
    this.save()
  }
  private save(): void {
    let txs = this.journal.toJSON()
    if (txs.length > KEEP) {
      // 오래된 것부터 버리되, 확인 안 된 것(보낸 뒤 답이 없던 것)은 남긴다
      const keep = new Set(txs.filter((t) => t.phase === 'unconfirmed' || t.phase === 'applying').map((t) => t.id))
      const rest = txs.filter((t) => !keep.has(t.id))
      const drop = new Set(rest.slice(0, Math.max(0, txs.length - KEEP)).map((t) => t.id))
      txs = txs.filter((t) => !drop.has(t.id))
      this.journal = TxJournal.from(txs)
      for (const id of drop) this.meta.delete(id)
    }
    const meta: Record<string, TxMeta> = {}
    for (const t of txs) { const m = this.meta.get(t.id); if (m) meta[t.id] = m }
    try {
      const st = this.storage(); let groups: unknown
      try { const raw = st?.getItem(STORE_KEY); groups = raw ? (JSON.parse(raw) as Partial<Saved>).groups : undefined } catch { groups = undefined }
      st?.setItem(STORE_KEY, JSON.stringify({ v: 1, txs, meta, ...(groups === undefined ? {} : { groups }) } satisfies Saved))
    } catch { /* 저장 못 해도 이번 실행 기록은 그대로 — 다시 켜면 안 보일 뿐 */ }
  }
  private changed(): void { this.version++; this.save(); this.listeners.forEach((f) => f()) }
  private note(id: string, text: string, at = Date.now(), notify = true): void {
    const m = this.meta.get(id); if (!m) return
    m.notes = [...m.notes, { at, text }].slice(-12)
    if (notify) this.changed()
  }

  subscribe = (f: () => void) => { this.listeners.add(f); return () => { this.listeners.delete(f) } }
  getVersion = () => this.version
  get(id: string): Tx | undefined { return this.journal.get(id) }
  info(id: string): TxMeta | undefined { return this.meta.get(id) }
  /** 열린 거래(보내기 전·답 기다림·확인 안 됨) */
  open(): Tx[] { return this.journal.open() }
  all(): Tx[] { return this.journal.toJSON() }

  /**
   * 쓰기 한 번을 거래로: 읽기 → 비교(CAS) → 보냄 → 답 → committed / unconfirmed(답 없음) / failed(거절·연결 안 됨) / conflict(그새 바뀜).
   * send = 실제로 보내는 일(데스크톱 IPC, 거래 id를 받음 — 요청 4번 뒤 MCP 짓기의 opId로 넘김). 비교에서 걸리면 보내지 않는다.
   */
  async run(c: ExternalChange, role: TxRole, send: (txId: string) => Promise<ExternalResult>, opts: { of?: string; classify?: (r: ExternalResult) => ExternalResult } = {}): Promise<TxResult> {
    const forward = role !== 'undo'
    const idem = idemOf(c, role, opts.of)
    const plan = planOf(c, forward)
    const n = this.attempts.get(idem) ?? 0
    const cur = `${idem}#${this.runId}#${n}`
    const live = this.inflight.get(cur)
    if (live) {
      const { duplicate } = this.journal.begin(cur, plan.target, plan.reads, plan.writes, Date.now())
      if (duplicate) { this.note(cur, '같은 행동이 답을 기다리는 동안 또 왔어요 — 한 번만 보냈어요(멱등)'); return live.then((r) => ({ ...r, tx: { ...r.tx!, duplicate: true } })) }
    }
    const id = this.journal.get(cur) ? `${idem}#${this.runId}#${n + 1}` : cur
    if (id !== cur) this.attempts.set(idem, n + 1)
    const p = this.execute(id, c, role, plan, send, opts)
    this.inflight.set(id, p)
    try { return await p } finally { this.inflight.delete(id) }
  }

  private async execute(id: string, c: ExternalChange, role: TxRole, plan: ReturnType<typeof planOf>, send: (txId: string) => Promise<ExternalResult>, opts: { of?: string; classify?: (r: ExternalResult) => ExternalResult }): Promise<TxResult> {
    const at = Date.now()
    const snap = structureStores[c.source as StructureSource]?.get() ?? null
    const ofRoot = opts.of ? this.meta.get(opts.of)?.root : undefined
    this.journal.begin(id, plan.target, plan.reads, plan.writes, at)
    this.meta.set(id, { label: c.label, source: c.source, kind: c.kind, role, run: this.runId, idem: idemOf(c, role, opts.of), cas: plan.reads.length ? 'program' : 'none', undoBy: undoHow(c), notes: [], ...(snap ? { root: ofRoot ?? snap.structure.root } : {}) })
    // ---- 읽기·비교(CAS) ----
    const now: Record<string, unknown> = {}
    const byApp: string[] = [], byProgram: string[] = []
    const rootMoved = !!(snap && ofRoot && snap.structure.root !== ofRoot && this.fresh(c.source, plan.reads, snap.at))
    for (const r of plan.reads) {
      const k = key(r.path, r.par)
      if (!snap || !this.freshFor(c.source, r, snap.at)) { now[k] = r.expect; byProgram.push(`${r.path}.${r.par}`); continue }
      if (rootMoved) continue // 다른 프로젝트 — 비교할 값이 없음(계약: 없는 값 = 그새 바뀜)
      const op = snap.structure.ops.find((o) => o.path === r.path)
      if (!op && !covers(snap.structure.root, r.path)) { now[k] = r.expect; byProgram.push(`${r.path}.${r.par}`); continue } // 받은 구조 밖의 경로 — 앱은 판단 못 함
      if (!op) continue // 받은 구조 안인데 그 OP·물체가 없음(지워졌거나 프로젝트가 바뀜) → 쓰지 않음
      const p = op.pars.find((x) => x.name === r.par)
      if (!p || typeof p.value !== typeof r.expect) { now[k] = r.expect; byProgram.push(`${r.path}.${r.par}`); continue }
      now[k] = p.value; byApp.push(`${r.path}.${r.par}`)
    }
    const m = this.meta.get(id)!
    m.cas = !plan.reads.length ? 'none' : byApp.length && !byProgram.length ? 'app' : 'program'
    if (rootMoved) this.note(id, `구조 뿌리가 바뀌었어요(${ofRoot} → ${snap!.structure.root}) — 다른 프로젝트일 수 있어 쓰지 않아요`, at, false)
    if (byProgram.length) this.note(id, `쓰기 전 값은 ${NAME[c.source]}가 적용하는 순간 비교(expect) — 앱이 받은 구조가 우리 쓰기보다 오래됐거나 그 값이 없어요: ${byProgram.join(', ')}`, at, false)
    let tx = this.journal.step(id, { type: 'check', now, at })!
    if (tx.phase === 'conflict') {
      const what = plan.reads.map((r) => `${r.path}.${r.par}: 앱이 본 ${say(r.expect)} → 지금 ${key(r.path, r.par) in now ? say(now[key(r.path, r.par)]) : '없음'}`).join(', ')
      this.changed()
      return { status: 'rejected', detail: `그새 바뀌어 보내지 않았어요(앱이 받은 ${NAME[c.source]} 구조 기준 · 덮지 않음): ${what}`, tx: { id, phase: tx.phase } }
    }
    // ---- 보냄 → 답 ----
    tx = this.journal.step(id, { type: 'apply', at: Date.now() })!
    this.changed()
    let r: ExternalResult
    try { r = await send(id) } catch (e) { r = { status: 'rejected', detail: e instanceof Error ? e.message : String(e) } }
    if (r.status === 'sent') r = { status: 'unknown', detail: '이 데스크톱은 적용 확인을 받지 않아요' }
    if (opts.classify) r = opts.classify(r)
    const done = Date.now()
    if (r.status === 'applied') tx = this.journal.step(id, { type: 'ack', status: 'applied', at: done, ...(r.detail ? { detail: r.detail.slice(0, 300) } : {}) })!
    else if (r.status === 'unknown') tx = this.journal.step(id, { type: 'ack', status: 'unknown', at: done })!
    else {
      const why = r.status === 'not-connected' ? `${NAME[c.source]}가 연결돼 있지 않아 보내지 못했어요` : (r.detail ?? '거절').slice(0, 300)
      tx = this.journal.step(id, { type: 'ack', status: 'rejected', detail: why, at: done })!
      if (r.status === 'rejected' && PROGRAM_CAS.test(r.detail ?? '')) { m.conflict = true; this.note(id, `${NAME[c.source]}가 그새 바뀐 값을 덮지 않았어요(CAS)`, done, false) }
    }
    if (r.status === 'unknown' && r.detail) this.note(id, r.detail.slice(0, 300), done, false)
    if (r.status === 'applied' || r.status === 'unknown') for (const w of plan.writes) this.lastWrite.set(valueKey(c.source, w.path, w.par), done)
    this.changed()
    return { ...r, tx: { id, phase: tx.phase } }
  }

  private freshFor(source: TxSource, r: TxRead, snapAt: number): boolean { return snapAt > (this.lastWrite.get(valueKey(source, r.path, r.par)) ?? -Infinity) }
  private fresh(source: TxSource, reads: TxRead[], snapAt: number): boolean { return reads.every((r) => this.freshFor(source, r, snapAt)) }

  /**
   * 새로 받은 구조로 "확인 안 됨" 값 거래를 정리한다(EXT-ACK-01·CW-206과 같은 규칙):
   * 쓴 값이 보임 → committed · 쓰기 전 값 그대로 → failed(안 됨) · 그 밖의 값 → 그대로 두고 메모(나중 관찰이 다시 정리할 수 있게).
   * 구조 쓰기(꽂기·복사본·짓기)는 구조만으로 판단하지 않는다(확인 안 됨으로 남김). 돌려줌: 이번에 정리된 거래 id → 단계.
   */
  observe(source: TxSource, ops: readonly { path: string; pars: readonly { name: string; value: unknown }[] }[], at = Date.now()): Map<string, TxPhase> {
    const out = new Map<string, TxPhase>()
    let touched = false
    for (const t of this.journal.open()) {
      const m = this.meta.get(t.id)
      if (t.phase !== 'unconfirmed' || m?.source !== source || m.kind !== 'set') continue
      const now: Record<string, unknown> = {}
      for (const w of t.writes) { const v = ops.find((o) => o.path === w.path)?.pars.find((p) => p.name === w.par)?.value; if (v !== undefined) now[key(w.path, w.par)] = v }
      if (Object.keys(now).length < t.writes.length) continue
      const next = advance(t, { type: 'observe', now, at })
      if (next.phase === 'committed' || next.phase === 'failed') { this.journal.step(t.id, { type: 'observe', now, at }); out.set(t.id, next.phase); touched = true }
      else if (next.phase === 'conflict' && !m.notes.some((x) => x.text.startsWith('나중 관찰: 다른 값'))) { this.note(t.id, `나중 관찰: 다른 값(${t.writes.map((w) => say(now[key(w.path, w.par)])).join(', ')}) — 사람이나 다른 쪽이 바꿨을 수 있어 확인 안 됨으로 둬요`, at, false); touched = true }
    }
    if (touched) this.changed()
    return out
  }

  /** 거래 하나를 사람 말로: 이름 · 단계 · 이유 */
  describe(id: string): string {
    const t = this.journal.get(id), m = this.meta.get(id)
    if (!t || !m) return ''
    const role = m.role === 'undo' ? '실행 취소: ' : m.role === 'redo' ? '다시 실행: ' : ''
    const last = m.notes.at(-1)?.text
    return `${NAME[m.source]} ${role}${m.label} — ${phaseWord(t.phase, m)}${last ? ` · ${last}` : ''}`
  }

  /**
   * 지난 실행에서 정리되지 않은 거래 알림(앱을 다시 켰을 때 한 번). 없으면 ''.
   * 작품 파일이 아니라 이 컴퓨터의 작업 기록이다.
   */
  previousRunNotice(): string {
    const list = this.journal.open().filter((t) => { const m = this.meta.get(t.id); return m && m.run !== this.runId && !m.noticed })
    if (!list.length) return ''
    for (const t of list) this.meta.get(t.id)!.noticed = true
    this.changed()
    const shown = list.slice(0, 4).map((t) => this.describe(t.id)).join(' / ')
    return `지난 실행에서 정리되지 않은 외부 쓰기 ${list.length}개: ${shown}${list.length > 4 ? ' …' : ''} · 값 바꾸기는 그 프로그램 구조를 다시 받으면 저절로 정리돼요 · 이 기록은 작품 파일이 아니라 이 컴퓨터의 작업 기록이에요`
  }
}

export function phaseWord(phase: TxPhase, m?: Pick<TxMeta, 'kind' | 'conflict'>): string {
  switch (phase) {
    case 'committed': return '적용 확인'
    case 'unconfirmed': return m?.kind === 'build' ? '확인 안 됨 — 어디까지 지었는지 몰라요' : '확인 안 됨(답을 못 받음)'
    case 'conflict': return '그새 바뀌어 덮지 않음'
    case 'failed': return m?.conflict ? '그새 바뀌어 그 프로그램이 덮지 않음' : '안 됨'
    case 'prepared': case 'copied': case 'checked': return '보내지 않음'
    case 'applying': return '답 기다리는 중'
    case 'compensating': return '되돌리기 답 기다리는 중'
    case 'compensated': return '되돌림 확인'
    case 'compensation-conflict': return '우리가 쓴 뒤 바뀌어 되돌리지 않음'
    case 'compensation-unconfirmed': return '되돌리기 확인 안 됨(답을 못 받음)' // 계약 v0.1
  }
}

/** 데스크톱 mcpBuild 답 정리: 보낸 뒤 끊김·시간 초과는 '거절'이 아니라 '됐는지 모름'(요청 4번이 들어가면 데스크톱이 바로 'unknown'을 준다) */
/** D9-1 Max 짓기 되돌리기: 허브 답 "removed n of m"에서 n < m이면 다 지운 것이 아님 → 성공으로 치지 않음(T09). n = m도 허브가 물체마다 결과를 확인하지 않아 확실하지는 않음(USER_ACTION_QUEUE FC-15) */
export function classifyMaxBuild(r: ExternalResult): ExternalResult {
  const b = classifyBuild(r), m = /removed (\d+) of (\d+)/.exec(b.detail ?? '')
  return b.status === 'applied' && m && Number(m[1]) < Number(m[2]) ? { ...b, status: 'unknown', detail: `일부만 지워졌어요(${m[1]}/${m[2]}) — 남은 ai_ 물체가 있을 수 있어요 · ${b.detail}` } : b
}
export function classifyBuild(r: ExternalResult): ExternalResult {
  return r.status === 'rejected' && BUILD_UNKNOWN.test(r.detail ?? '') ? { ...r, status: 'unknown' } : r
}

/** 앱 하나에 하나(이 실행의 외부 쓰기 작업 기록) */
// 측정 도구(tools/txn-measure.ts, DOM 없는 Node)도 이 모듈을 쓰므로 window 대신 globalThis(브라우저에서는 같은 것)
export const externalTx = new ExternalTxStore(() => { try { return (globalThis as { localStorage?: Storage }).localStorage ?? null } catch { return null } })
