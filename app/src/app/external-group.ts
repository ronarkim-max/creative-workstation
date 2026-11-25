/**
 * TXN-GROUP-01 앱 쪽: 묶음(`loop/external-group.ts`)의 걸음을 기존 길로 보낸다 — 새 CAS·거래 체계를 만들지 않는다.
 *  - TD·Blender(외부 다리)·Max·Live 값: 걸음 하나 = 기존 PK-18 거래 하나(`externalTx.run` — 읽기·CAS·unknown·멱등·작업 기록 그대로).
 *    되돌리기는 그 거래의 'undo'(우리가 넣은 값 그대로일 때만). 관찰 = 우리 보낸 뒤에 받은 구조(structureStores)만.
 *  - 우리 작품 값(param.set): DocumentStore에 보내기 전 지금 값이 before인지 본다(아니면 conflict — 덮지 않음).
 *    ASSUMPTION TXN-DOC-UNDO: 묶음 되돌리기의 작품 쪽은 그 값을 before로 바꾸는 **새 작품 변경**으로 남는다(작품 실행 취소 목록을
 *    꺼내 지우지 않음 — 다른 변경이 끼어 있어도 안전). 작품 실행 취소(Ctrl+Z) 하나로 묶음 전체를 되돌리는 연결은 아직 아님.
 *  - 내장 Blender(사이드카)는 앱 안에서는 작품의 blend 편집 기록을 따라가므로(작품이 원본, `blend-client.ts`) 작품 값 걸음과 같다.
 *    사이드카에 직접 보내는 길(edit의 expect CAS)은 측정 도구(`tools/txn-measure.ts`)가 쓴다.
 * 기록: 작품 파일이 아니라 이 컴퓨터의 작업 기록(localStorage `cw.externalTx.v1`의 `groups` 칸 — external-tx 거래 기록과 한 자리, CW-006). 다시 켜면 `recover`.
 */
import { GroupJournal, makeGroup, recover, redoAny, redoGroup, runGroup, undoGroup, type Answer, type Group, type GroupStep, type Ports, type StepPort } from '../loop/external-group.ts'
import { externalTx, PROGRAM_CAS, STORE_KEY as TX_STORE_KEY, type TxResult } from './external-tx.ts'
import { structureStores } from '../loop/td-structure.ts'
import type { ExternalChange } from '../loop/external-history.ts'
import type { DocumentStore } from '../model/history.ts'
import type { ExternalResult } from './connections.ts'

type Src = 'td' | 'blender' | 'max' | 'ableton'
const SRC = { td: 'td', blender: 'blender', max: 'max', live: 'ableton' } as const
type Value = number | boolean
type Setter = (input: { path: string; par: string; value: Value; confirm: true; expect: Value }) => Promise<ExternalResult> | undefined

export function answerOf(r: TxResult): Answer {
  if (r.status === 'applied') return 'applied'
  if (r.status === 'unknown') return 'unknown'
  if (r.tx?.phase === 'conflict' || PROGRAM_CAS.test(r.detail ?? '')) return 'conflict'
  return 'refused'
}

/** 다리가 CAS로 거절하며 적는 지금 값: "since the app saw it (now 0.6)" · Python repr(True·1280·0.75) · JSON */
export function nowOf(detail: string | undefined): number | boolean | undefined {
  const m = /since the app saw it \(now ([^),]+)/.exec(detail ?? '')
  if (!m) return undefined
  const t = m[1]!.trim()
  if (t === 'True' || t === 'true') return true
  if (t === 'False' || t === 'false') return false
  const n = Number(t)
  return Number.isFinite(n) && t !== '' ? n : undefined
}

/** 외부 값 걸음 하나의 길(where = { path, par }) */
/** waitMs: 관찰할 때 보낸 뒤의 새 구조를 이만큼 기다림(그 전 구조는 믿지 않음 — 못 받으면 "볼 수 없음") */
export function externalPort(engine: 'td' | 'blender' | 'max' | 'live', setter: () => Setter | undefined, waitMs = 2000): StepPort {
  const source: Src = SRC[engine]
  // 보낸 시각을 모르는 걸음(다시 켠 앱이 지난 실행의 걸음을 볼 때)은 이 길이 생긴 뒤 받은 구조만 믿는다
  const sentAt = new Map<string, number>(), doneTx = new Map<string, string>(), born = Date.now()
  const change = (s: GroupStep): Extract<ExternalChange, { kind: 'set' }> => ({ kind: 'set', path: String(s.where.path), par: String(s.where.par), before: s.before as Value, after: s.after as Value, source, label: s.label, at: Date.now() })
  return {
    async send(step, forward) {
      const c = change(step), set = setter()
      sentAt.set(step.id, Date.now())
      const r = await externalTx.run(c, forward ? 'do' : 'undo', async () => (set ? (await set({ path: c.path, par: c.par, value: (forward ? step.after : step.before) as Value, confirm: true, expect: (forward ? step.before : step.after) as Value })) ?? { status: 'not-connected' } : { status: 'not-connected' }), forward ? {} : { ...(doneTx.get(step.id) ? { of: doneTx.get(step.id)! } : {}) })
      if (forward && r.tx?.id) doneTx.set(step.id, r.tx.id)
      // 앱이 받은 구조로 보내기 전에 멈춘 것(PK-18 app CAS)은 그 구조의 값이 "지금 값"
      const seen = r.tx?.phase === 'conflict' ? structureStores[source].get()?.structure.ops.find((o) => o.path === c.path)?.pars.find((p) => p.name === step.where.par)?.value : undefined
      const now = nowOf(r.detail) ?? (typeof seen === 'number' || typeof seen === 'boolean' ? seen : undefined)
      return { status: answerOf(r), ...(r.detail ? { detail: r.detail.slice(0, 200) } : {}), ...(now !== undefined ? { now } : {}) }
    },
    async observe(step) {
      const since = sentAt.get(step.id) ?? born, end = Date.now() + waitMs
      let snap = structureStores[source].get()
      while ((!snap || snap.at <= since) && Date.now() < end) { await new Promise((r) => setTimeout(r, 50)); snap = structureStores[source].get() }
      if (!snap || snap.at <= since) return undefined // 보낸 뒤 받은 구조만 믿는다
      return snap.structure.ops.find((o) => o.path === step.where.path)?.pars.find((p) => p.name === step.where.par)?.value
    },
  }
}

/** 우리 작품 값 걸음(where = { nodeId, paramId }) */
export function documentPort(store: () => DocumentStore | null): StepPort {
  const now = (s: GroupStep): number | undefined => {
    const d = store()?.getSnapshot().document
    const n = d?.composition.nodes[String(s.where.nodeId) as never] as { params?: { id: string; base: number }[] } | undefined
    return n?.params?.find((p) => p.id === s.where.paramId)?.base
  }
  return {
    async send(step, forward) {
      const st = store(); if (!st) return { status: 'refused', detail: '작품이 열려 있지 않아요' }
      const cur = now(step), expect = forward ? step.before : step.after
      if (cur === undefined) return { status: 'refused', detail: '그 값이 작품에 없어요' }
      if (Math.abs(cur - Number(expect)) > 1e-9 * Math.max(1, Math.abs(Number(expect)))) return { status: 'conflict', detail: `작품 값이 그새 바뀜(지금 ${cur})`, now: cur }
      const r = st.dispatch({ id: `grp-${step.id}-${forward ? 'do' : 'undo'}-${Date.now().toString(36)}`, label: `${forward ? '' : '되돌리기: '}${step.label}`, origin: 'user', ops: [{ type: 'param.set', args: { nodeId: String(step.where.nodeId), paramId: String(step.where.paramId), base: Number(forward ? step.after : step.before) } as never }] })
      return r.ok ? { status: 'applied' } : { status: 'refused', detail: r.error.message }
    },
    async observe(step) { return now(step) },
  }
}

interface Saved { v: 1; groups: Group[] }
/** external-tx와 같은 자리(그 기록의 txs·meta는 건드리지 않고 groups 칸만 씀) */
const KEY = TX_STORE_KEY
const KEEP = 60

export class GroupStore {
  private journal = new GroupJournal()
  private listeners = new Set<() => void>()
  readonly runId: string
  private readonly storage: () => Storage | null
  constructor(storage: () => Storage | null = () => null, runId = `g${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`) {
    this.storage = storage; this.runId = runId
    try { const raw = storage()?.getItem(KEY); const s = raw ? JSON.parse(raw) as Partial<Saved> : null; if (s?.v === 1 && Array.isArray(s.groups)) this.journal = GroupJournal.from(s.groups) } catch { /* 기록을 못 읽으면 빈 기록 */ }
  }
  private save = (_g?: Group) => {
    let groups = this.journal.toJSON()
    if (groups.length > KEEP) { const open = groups.filter((g) => g.phase !== 'committed' && g.phase !== 'rolled-back' && g.phase !== 'undone'); const done = groups.filter((g) => !open.includes(g)); groups = [...done.slice(-Math.max(0, KEEP - open.length)), ...open] }
    try {
      const st = this.storage(); let rest: Record<string, unknown> = {}
      try { const raw = st?.getItem(KEY); const o = raw ? JSON.parse(raw) as Record<string, unknown> : null; if (o && o.v === 1) rest = o } catch { rest = {} }
      st?.setItem(KEY, JSON.stringify({ ...rest, v: 1, groups }))
    } catch { /* 저장 못 해도 이번 실행 기록은 그대로 */ }
    this.listeners.forEach((f) => f())
  }
  subscribe = (f: () => void) => { this.listeners.add(f); return () => { this.listeners.delete(f) } }
  get(id: string) { return this.journal.get(id) }
  all() { return this.journal.toJSON() }
  needsPerson() { return this.journal.needsPerson() }
  /** 묶음 하나를 앞으로(실패하면 자동으로 거꾸로) */
  run(label: string, steps: GroupStep[], ports: Ports, id = `grp-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`): Promise<Group> {
    const g = makeGroup(id, label, steps, this.runId); this.journal.add(g); this.save(g)
    return runGroup(g, ports, this.save)
  }
  undo(id: string, ports: Ports) { const g = this.journal.get(id); return g ? undoGroup(g, ports, this.save) : Promise.resolve(undefined) }
  redo(id: string, ports: Ports) { const g = this.journal.get(id); return g ? redoGroup(g, ports, this.save) : Promise.resolve(undefined) }
  /** UNDO-GROUP-01: 일부만 되돌린 묶음·다시 실행이 실패한 묶음도 다시 실행(사람이 바꾼 걸음은 빼고 — `redoAny`) */
  resume(id: string, ports: Ports) { const g = this.journal.get(id); return g ? redoAny(g, ports, this.save) : Promise.resolve(undefined) }
  /** 다시 켠 뒤: 지난 실행의 끝나지 않은 묶음을 되돌린다 */
  recover(ports: Ports) { return recover(this.journal.open(), ports, this.runId, this.save) }
}

/** 앱 하나에 하나 — 외부 값 다리는 데스크톱 연결로 */
export function appPorts(store: () => DocumentStore | null): Ports {
  const x = () => (globalThis as unknown as { creativeConnections?: Record<string, Setter | undefined> }).creativeConnections
  return {
    td: externalPort('td', () => x()?.tdSet), blender: externalPort('blender', () => x()?.blenderSet),
    max: externalPort('max', () => x()?.maxSet), live: externalPort('live', () => x()?.abletonSet),
    internal: documentPort(store),
  }
}
export const externalGroups = new GroupStore(() => { try { return (globalThis as { localStorage?: Storage }).localStorage ?? null } catch { return null } })
