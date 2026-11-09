/**
 * PK-11 상태 단위 채택 — 결과 화면은 상태 장부(SimLive)가 **하나**라서, 버전을 보다가 원래로 돌아오면 원래 작품이 **버전에서 돈 상태**(입자 자리·표면·위상)에서
 * 말없이 이어진다(같은 열쇠의 노드). 상태를 고르지 않았는데 원래에 들어오는 셈이다(원본 보호와 부딪힘 — 이 PK에서 찾음).
 *
 * StateShelf: 보기(원래 / 버전 id)를 떠날 때 그 보기의 상태를 반올림 없이 적어 두고(PK-09 captureState), 돌아올 때 그 보기의 상태를 되살린다(PK-10 restoreStateRecord).
 * 사람이 "이 버전의 지금 상태도 가져가기"로 고른 노드(carry)만 떠나는 보기의 상태를 그대로 가져간다 = 상태 단위 부분 채택.
 * 상태는 작품 문서가 아니다 — 실행 취소가 아니라 "되돌리기(이 상태 전으로)"로 되돌린다(CW-501 "지금 한 번만"과 같은 종류). 되살린 결과를 숨기지 않음.
 * 화면 연결(App.tsx chooseVersion)은 총괄 요청 PK-11-state.
 */
import type { NodeId, Project } from '../model/types.ts'
import type { SimLive } from './sim-live.ts'
import { captureState, type StateRecord } from './trajectory.ts'
import { LIVE_RNG_BUDGET, restoreStateRecord, type RestoreResult } from './port-state.ts'

/**
 * 난수는 앞으로만 감을 수 있다(restoreStateRecord는 같은 seed로 더 뽑아 맞춤). 같은 열쇠의 장부 하나를 두 보기가 나눠 쓰니, 버전에서 더 돈 뒤 원래로 오면
 * 장부의 난수 위치가 적어 둔 것보다 **앞서** 있어 맞출 수 없었다(위치는 같아도 앞으로의 잡음이 원래와 달라짐 — STATE-SWITCH-01 시험이 찾음).
 * 그래서 앞서 있으면 그 노드 장부를 새로(같은 seed, 처음 난수 위치) 만든 뒤 되살린다 — 예산(LIVE_RNG_BUDGET) 안이면 난수 위치까지 같고, 넘으면 "일부만"으로 알림.
 */
function rewindIfAhead(book: SimLive, s: StateRecord): boolean {
  const want = s.scalars.draws
  if (typeof want !== 'number') return false
  if (s.kind === 'sim') { const e = book.entries.get(s.nodeId); if (e && e.key === s.key && want < e.draws) { book.entries.delete(s.nodeId); return true } }
  if (s.kind === 'osc') { const e = book.oscs.get(s.nodeId); if (e && e.key === s.key && want < e.draws) { book.oscs.delete(s.nodeId); return true } }
  return false
}
function restoreAll(book: SimLive, doc: Project | null, records: readonly StateRecord[]): void {
  let gone = false
  for (const s of records) gone = rewindIfAhead(book, s) || gone
  if (gone && doc) book.prepare(doc)
}

export interface ShelfResult { nodeId: NodeId; from: 'kept-here' | 'carried' | 'fresh' | 'copied'; result?: RestoreResult['result']; why: string }

/** 장부의 상태 칸 셋(입자·3D 형태·발진기) — 보기마다 **그 객체 자체**를 맡아 둔다(난수 생성기·지난 방향 고리처럼 기록에 안 담기는 숨은 상태까지 그대로). */
const MAPS = ['entries', 'forms', 'oscs'] as const
type Held = { [K in (typeof MAPS)[number]]: Map<NodeId, unknown> }
const slot = (book: SimLive, m: (typeof MAPS)[number]) => book[m] as Map<NodeId, unknown>
const holdAll = (book: SimLive): Held => ({ entries: new Map(book.entries), forms: new Map(book.forms), oscs: new Map(book.oscs) })

/**
 * STATE-SWITCH-01(사용자 2026-11-09 14:3x "떠날 때 상태"): 보기마다 상태.
 * - 떠날 때: 그 보기의 상태 기록(captureState — 지문·되살리기 대비)과 **장부 객체 자체**를 맡아 둔다.
 * - 돌아올 때: 맡아 둔 객체를 장부에 다시 꽂는다 = 떠날 때 그대로(난수 위치·지난 방향까지 · 되감기 예산 없음). 열쇠(입자 수·seed)가 바뀌었으면 처음부터(알림).
 * - 처음 들어가는 보기(버전): 떠난 보기의 지금 상태를 **따로 만든 사본**에 넣어 시작(같은 순간에서 다른 법칙 — 들어갈 때 동작은 그대로) — 떠난 보기의 객체는 맡아 둔 채로라
 *   버전이 돌아도 원래는 안 바뀐다. 사본의 난수 위치는 같은 seed로 뽑아 맞추므로 예산(LIVE_RNG_BUDGET)을 넘으면 "일부만"으로 알림.
 * - 가져가기(carry): 고른 노드만 떠나는 보기의 지금 객체를 그대로 가져온다(그 보기는 다음에 기록으로 되살림). 되돌리기 = 맡아 둔 원래 객체를 다시 꽂음.
 * 객체를 맡을 수 없을 때(이 shelf 밖에서 장부가 바뀐 경우 등)는 전처럼 기록으로 되살린다(restoreStateRecord + 되감기).
 */
export class StateShelf {
  private readonly saved = new Map<string, { t: number; state: StateRecord[] }>()
  private readonly held = new Map<string, Held>()
  private lastLeft: string | null = null
  /** 마지막으로 상태를 가져간 일(되돌리기용): 가져가기 전 그 보기의 상태(기록·맡아 둔 객체) */
  private undoRecord: { viewId: string; state: StateRecord[]; doc: Project; objs: Held } | null = null

  /** 보기를 떠날 때: 지금 장부의 상태를 그 보기 이름으로 적어 두고, 장부 객체를 맡아 둠 */
  leave(viewId: string, book: SimLive, doc: Project): void {
    this.saved.set(viewId, { t: book.lastT, state: captureState(book, doc) })
    this.held.set(viewId, holdAll(book))
    this.lastLeft = viewId
  }
  has(viewId: string): boolean { return this.saved.has(viewId) }

  /**
   * 보기에 들어올 때: 그 보기에 맡아 둔 객체(없으면 기록)로 되살림. carry에 든 노드는 지금 장부 객체(= 떠난 보기의 상태)를 그대로.
   * 적어 둔 것이 없으면(처음 들어옴) 떠난 보기의 지금 상태를 사본에 넣어 시작 — 그렇다고 돌려줌.
   */
  arrive(viewId: string, book: SimLive, doc: Project, carry: ReadonlySet<NodeId> = new Set()): ShelfResult[] {
    const from = this.lastLeft !== viewId ? this.lastLeft : null
    const fromHeld = from ? this.held.get(from) : undefined, fromRec = from ? this.saved.get(from) : undefined
    const mine = this.held.get(viewId), here = this.saved.get(viewId)
    const out: ShelfResult[] = [], budget = { left: LIVE_RNG_BUDGET }
    if (carry.size) {
      const objs: Held = { entries: new Map(), forms: new Map(), oscs: new Map() }
      for (const m of MAPS) for (const [id, o] of mine?.[m] ?? []) if (carry.has(id)) objs[m].set(id, o)
      this.undoRecord = here ? { viewId, state: here.state.filter((s) => carry.has(s.nodeId)), doc, objs } : null
    }
    // 1. 이 보기의 객체를 다시 꽂음(가져가기로 고른 노드는 빼고)
    const exact = new Map<NodeId, unknown>()
    for (const m of MAPS) for (const [id, o] of mine?.[m] ?? []) if (!carry.has(id)) { slot(book, m).set(id, o); exact.set(id, o) }
    // 2. 장부에 남은 떠난 보기의 객체는 떼어 냄(나눠 쓰면 이 보기가 돌 때 떠난 보기가 바뀜) — 이 보기는 따로 만든 사본을 씀
    const copied = new Set<NodeId>()
    for (const m of MAPS) for (const [id, o] of [...slot(book, m)]) {
      if (exact.get(id) === o) continue
      if (carry.has(id)) { if (fromHeld && fromHeld[m].get(id) === o) fromHeld[m].delete(id); continue } // 가져간 객체는 이제 이 보기 것(떠난 보기는 다음에 기록으로)
      if (fromHeld?.[m].get(id) === o) { slot(book, m).delete(id); copied.add(id) }
    }
    book.prepare(doc) // 뗀 자리·없는 자리는 새로, 열쇠가 바뀐 것도 새로
    // 3. 이 보기의 기록 — 객체를 그대로 다시 꽂은 노드는 이미 떠날 때 그대로
    const recIds = new Set<NodeId>()
    for (const s of here?.state ?? []) {
      recIds.add(s.nodeId)
      if (carry.has(s.nodeId)) { out.push({ nodeId: s.nodeId, from: 'carried', why: '가져가기로 고른 상태 — 떠난 보기의 지금 상태 그대로' }); continue }
      if (s.kind === 'expr') { out.push({ nodeId: s.nodeId, from: 'fresh', why: '식 상태는 다시 넣지 않음(첫 바퀴에 생김)' }); continue }
      const o = exact.get(s.nodeId)
      if (o !== undefined && MAPS.some((m) => slot(book, m).get(s.nodeId) === o)) { out.push({ nodeId: s.nodeId, from: 'kept-here', result: 'restored', why: '떠날 때 그 장부 그대로(난수 위치·지난 방향까지)' }); continue }
      restoreAll(book, doc, [s])
      const r = restoreStateRecord(book, s, budget)
      out.push({ nodeId: s.nodeId, from: r.result === 'failed' ? 'fresh' : 'kept-here', result: r.result, why: r.why })
    }
    // 4. 처음 들어온 보기: 떠난 보기의 지금 상태를 사본에(같은 순간에서 시작)
    for (const id of copied) {
      if (recIds.has(id)) continue
      const s = fromRec?.state.find((x) => x.nodeId === id && x.kind !== 'expr')
      if (!s) continue
      const r = restoreStateRecord(book, s, budget)
      out.push({ nodeId: id, from: 'copied', result: r.result, why: r.result === 'restored' ? '떠난 보기의 지금 상태에서 시작(사본)' : r.why })
    }
    if (!here) for (const id of carry) out.push({ nodeId: id, from: 'carried', why: '이 보기에 적어 둔 상태가 없어 지금 상태 그대로' })
    return out
  }
  /** 마지막 상태 가져가기 되돌리기: 가져가기 전 그 노드들의 상태로(같은 보기에 있을 때만) — 맡아 둔 객체가 있으면 그것을 다시 꽂음(그대로) */
  undoCarry(viewId: string, book: SimLive): ShelfResult[] | null {
    const u = this.undoRecord
    if (!u || u.viewId !== viewId) return null
    this.undoRecord = null
    const done = new Set<NodeId>(), out: ShelfResult[] = []
    for (const m of MAPS) for (const [id, o] of u.objs[m]) { slot(book, m).set(id, o); done.add(id) }
    book.prepare(u.doc)
    const budget = { left: LIVE_RNG_BUDGET }
    for (const s of u.state) {
      if (done.has(s.nodeId) && MAPS.some((m) => slot(book, m).get(s.nodeId) === u.objs[m].get(s.nodeId))) { out.push({ nodeId: s.nodeId, from: 'kept-here', result: 'restored', why: '가져오기 전 그 장부 그대로' }); continue }
      restoreAll(book, u.doc, [s])
      const r = restoreStateRecord(book, s, budget)
      out.push({ nodeId: s.nodeId, from: r.result === 'failed' ? 'fresh' : 'kept-here', result: r.result, why: r.why })
    }
    return out
  }
  forget(viewId: string): void { this.saved.delete(viewId); this.held.delete(viewId) }
}

/**
 * STATE-SWITCH-01 확인용 지문: 상태 노드마다 담은 배열(data)·스칼라를 비트 그대로 섞은 짧은 글(FNV-1a 32비트 × 2). 식 상태(expr)는 다시 넣지 않으므로 뺌.
 * 화면 시험이 "돌아온 상태 = 떠날 때 상태"를 반올림 없이 보려고 쓴다(값을 고치지 않음 — 읽기만).
 */
export function stateFingerprints(book: SimLive, doc: Project): Record<NodeId, string> {
  const out: Record<NodeId, string> = {}, f64 = new Float64Array(1), u32 = new Uint32Array(f64.buffer)
  for (const s of captureState(book, doc)) {
    if (s.kind === 'expr') continue
    let a = 0x811c9dc5, b = 0x01000193 ^ s.data.length
    const mix = (v: number) => { f64[0] = v; for (const w of u32) { a = Math.imul(a ^ w, 0x01000193) >>> 0; b = Math.imul(b ^ (w >>> 7 | w << 25), 0x85ebca6b) >>> 0 } }
    for (const row of s.data) { mix(row.length); for (const v of row) mix(v) }
    for (const k of Object.keys(s.scalars).sort()) mix(s.scalars[k]!)
    out[s.nodeId] = `${a.toString(16).padStart(8, '0')}${b.toString(16).padStart(8, '0')}`
  }
  return out
}
