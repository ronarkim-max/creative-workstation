/**
 * ROUTE-UNDO-VALUE-01 (사용자 2026-11-09 14:3x, 권장안 "켜기 전 값으로"):
 * 잇기(TD → Blender)를 실행 취소·지우면 받는 자리를 **잇기를 켜기 전 값으로 한 번** 되돌린다.
 *  - CAS: 잇기가 마지막에 넣은 값 그대로일 때만(Blender가 적용하는 순간 expect로 비교 — Q-01). 사람이 그 뒤 바꾼 값은 덮지 않고 이유를 보인다.
 *  - 그 프로그램이 적용했다고 답해야 되돌린 것으로 센다(PK-18 계약: 답 없으면 committed 아님 → "확인 안 됨", 다음 구조 관찰로 정리).
 *  - 다시 실행(redo)하면 잇기가 돌아와 다시 보낸다(켜기 전 값은 그대로 기억).
 *  - "끄기"만 하면 값은 그대로(끈 자리에서 멈춤 — 사람이 그 값을 쓰고 싶을 수 있으니).
 *
 * 자동 쓰기가 아니다: 사람이 지금 열린 작품에서 잇기를 없앤 행동(실행 취소·다시 실행·지우기·잇는 노드/연결 지우기·받는 자리 바꾸기)에
 * 붙는 한 번의 보상 쓰기. 작품을 바꿔 열기(파일 열기·버전 오가기)·앱 닫기·잇기 끄기·Blender 다시 연결로는 아무것도 보내지 않는다.
 * 그물(MESH_AUTO_RESTORE=false)·LIVE_WRITE_SAFE=false는 건드리지 않는다. 새 다리 명령 없음 — 기존 blenderSet(confirm·expect) 길 그대로.
 *
 * ASSUMPTION(Claude 2026-11-09, 사용자 승인 아님 — 보고서 ROUTE-UNDO-VALUE):
 *  ① 켜기 전 값 = 그 잇기가 그 자리에 **처음 보내기 직전**에 앱이 받은 Blender 구조의 값(구조는 1초에 한 번·바뀔 때 → 그보다 짧은 사이의 사람 변경은 못 봄).
 *  ② 받는 자리를 다른 값으로 바꾸면(잇기 고치기) 옛 자리는 "잇기가 없어진 것"으로 보고 한 번 되돌린다(CAS 그대로).
 *  ③ 같은 자리에 다른 켜진 잇기가 남아 있으면 되돌리지 않는다(남은 잇기가 곧 다시 덮으므로) — 그렇다고 알림.
 *  ④ Blender가 연결돼 있지 않으면 보내지 않고 켜기 전 값을 알려 준다(다시 연결될 때 나중에 몰래 보내지 않음 — 그건 자동 쓰기).
 *  ⑤ 되돌리기를 보내기 전에 앱이 받은 구조가 잇기의 마지막 값을 반영할 때까지 잠깐(최대 2.5초) 기다린다 — PK-18 앱 쪽 비교가
 *     흐르는 잇기 값(빠른 길, 거래 밖) 때문에 "그새 바뀜"으로 잘못 막지 않게. 요청: requests/ROUTE-UNDO-VALUE.md(externalTx에 빠른 쓰기 시각 알리기).
 */
import type { LinkRoute } from '../model/types.ts'
import type { ExternalChange } from '../loop/external-history.ts'
import type { ExternalResult } from './connections.ts'
import { structureStores } from '../loop/td-structure.ts'
import { externalTx, PROGRAM_CAS, type ExternalTxStore, type TxResult } from './external-tx.ts'
import { externalHistory } from './external-edits.ts'
import { appNotice } from './app-notice.ts'

type Value = number | boolean
type Target = LinkRoute['to']
interface Snapshot { at: number; ops: readonly { path: string; pars: readonly { name: string; value: unknown }[] }[] }
export interface BlenderEdit { path: string; par: string; value: Value; confirm: true; expect: Value }

/** 받는 자리 하나(같은 Blender 값에 잇기가 여럿이어도 하나) */
interface Spot {
  target: Target
  /** 잇기를 켜기 전 값(모르면 undefined — 되돌리지 않고 그렇다고 말함) */
  before: Value | undefined
  /** 지금 이 자리에 보낸 적 있는 잇기 id */
  drivers: Set<string>
  /** 잇기가 마지막에 넣은 값·시각(CAS 기대값) */
  lastSent?: number
  lastSentAt?: number
  /** 잇기가 이 자리에 최근 보낸 값들(최대 64) — 마지막 값을 Blender가 거절했거나(범위·정수) 순서가 섞였을 때도 "잇기가 넣은 값"을 알아보려고 */
  recent: number[]
  /** 되돌리기를 끝낸(또는 못 한) 뒤: 그때 기대한 값·시각 — 다시 실행 때 켜기 전 값을 다시 쓸지 판단 */
  idle?: { expect: number; at: number }
  pending?: Promise<RestoreOutcome>
}
export type RestoreOutcome =
  | { kind: 'restored'; value: Value }
  | { kind: 'kept'; why: 'human-changed' | 'still-driven' | 'resumed' | 'never-sent' | 'not-seen'; now?: string }
  | { kind: 'unconfirmed'; txId?: string }
  | { kind: 'failed'; why: string }
  | { kind: 'not-connected' }
  | { kind: 'no-before' }

export interface RouteUndoDeps {
  snapshot(): Snapshot | null
  subscribeSnapshot(f: () => void): () => void
  /** 받는 자리에 한 번 보내기(사람 한 번 쓰기와 같은 길: confirm + expect) */
  send(edit: BlenderEdit): Promise<ExternalResult>
  tx: Pick<ExternalTxStore, 'run' | 'get' | 'subscribe'>
  notice(text: string): void
  /** TIMELINE-HAND: 앱이 Blender를 건드린 시각 */
  touch(at: number): void
  now(): number
  /** 받은 구조가 마지막 잇기 값을 반영했다고 볼 여유(ms)와 기다릴 최대 시간 */
  settleMs?: number
  readyTimeoutMs?: number
  /** 답이 없던 되돌리기를 관찰로 정리할 때까지 따라가는 시간 */
  followMs?: number
}

export const spotKey = (t: Pick<Target, 'path' | 'par'>) => `${t.path}\u0000${t.par}`
const near = (a: unknown, b: unknown) => (typeof a === 'number' && typeof b === 'number' ? Math.abs(a - b) <= 1e-4 * Math.max(1, Math.abs(b)) : a === b)
const say = (v: unknown) => (typeof v === 'number' ? String(Math.round(v * 1000) / 1000) : typeof v === 'boolean' ? (v ? '켬' : '끔') : String(v))
const MAX_SPOTS = 64

export class RouteUndo {
  private spots = new Map<string, Spot>()
  private owner: unknown = undefined
  private prev: readonly LinkRoute[] = []
  private listeners = new Set<() => void>()
  private version = 0
  private readonly d: Required<RouteUndoDeps>

  constructor(deps: RouteUndoDeps) {
    this.d = { settleMs: 150, readyTimeoutMs: 2500, followMs: 60000, ...deps }
  }

  subscribe = (f: () => void) => { this.listeners.add(f); return () => { this.listeners.delete(f) } }
  getVersion = () => this.version
  private changed() { this.version++; this.listeners.forEach((f) => f()) }

  private read(t: Target): { value: Value | undefined; at: number } | null {
    const snap = this.d.snapshot()
    if (!snap) return null
    const v = snap.ops.find((o) => o.path === t.path)?.pars.find((p) => p.name === t.par)?.value
    return { value: typeof v === 'number' || typeof v === 'boolean' ? v : undefined, at: snap.at }
  }

  /** 잇기가 그 자리에 보내기 직전(처음이든 아니든 — 같은 잇기면 한 번만 기억) */
  driving(route: Pick<LinkRoute, 'id' | 'to'>): void {
    const k = spotKey(route.to)
    let spot = this.spots.get(k)
    if (!spot) {
      spot = { target: { ...route.to }, before: this.read(route.to)?.value, drivers: new Set(), recent: [] }
      this.spots.set(k, spot)
      this.trim()
    } else if (spot.drivers.size === 0 && spot.idle) {
      // 다시 실행·다시 켬: 되돌린(또는 못 한) 뒤 받은 구조가 켜기 전 값도, 잇기가 남긴 값도 아니면 그 사이 사람이 바꾼 것 → 그것이 새 "켜기 전 값"
      const seen = this.read(route.to)
      if (seen && seen.at > spot.idle.at + this.d.settleMs && seen.value !== undefined && !near(seen.value, spot.before) && !near(seen.value, spot.idle.expect)) spot.before = seen.value
      if (spot.before === undefined && seen?.value !== undefined) spot.before = seen.value
      delete spot.idle
    }
    if (!spot.drivers.has(route.id)) { spot.drivers.add(route.id); this.changed() }
  }

  /** 잇기가 그 자리에 값을 보냄 */
  sent(route: Pick<LinkRoute, 'to'>, value: number, at = this.d.now()): void {
    const spot = this.spots.get(spotKey(route.to))
    if (!spot) return
    spot.lastSent = value; spot.lastSentAt = at
    if (!spot.recent.some((v) => near(v, value))) spot.recent = [...spot.recent, value].slice(-64)
  }

  /** 화면 표시용: 이 잇기의 받는 자리에 기억한 켜기 전 값 */
  remembered(route: Pick<LinkRoute, 'id' | 'to'>): { before: Value | undefined } | null {
    const spot = this.spots.get(spotKey(route.to))
    return spot?.drivers.has(route.id) ? { before: spot.before } : null
  }

  /**
   * 지금 열린 작품의 잇기 목록이 바뀜. owner = 그 작품(DocumentStore) — 작품이 바뀌면(파일 열기·버전 오가기) 아무것도 보내지 않는다.
   * 같은 작품 안에서 없어졌거나 받는 자리가 바뀐 잇기의 옛 자리를 되돌린다. 돌려줌: 되돌리기 결과들(시험·화면용).
   */
  routesChanged(owner: unknown, routes: readonly LinkRoute[]): Promise<RestoreOutcome>[] {
    if (owner !== this.owner) { this.owner = owner; this.prev = routes; return [] }
    const out: Promise<RestoreOutcome>[] = []
    for (const p of this.prev) {
      const k = spotKey(p.to), spot = this.spots.get(k)
      if (!spot?.drivers.has(p.id)) continue // 이 잇기는 이 자리에 보낸 적이 없음
      const n = routes.find((r) => r.id === p.id)
      if (n && spotKey(n.to) === k) continue // 그대로(켜짐·꺼짐·범위만 바뀜 — 끄기는 값 그대로)
      spot.drivers.delete(p.id)
      out.push(this.end(k, spot, p, routes))
    }
    this.prev = routes
    if (out.length) this.changed()
    return out
  }

  private end(k: string, spot: Spot, route: LinkRoute, routes: readonly LinkRoute[]): Promise<RestoreOutcome> {
    const name = `Blender ${spot.target.label}`
    if (routes.some((r) => r.on && spotKey(r.to) === k)) {
      this.d.notice(`잇기를 없앴지만 다른 켜진 잇기가 아직 ${name}에 보내고 있어 켜기 전 값으로 되돌리지 않았어요`)
      return Promise.resolve({ kind: 'kept', why: 'still-driven' })
    }
    spot.drivers.clear()
    if (spot.lastSent === undefined) return Promise.resolve({ kind: 'kept', why: 'never-sent' })
    if (spot.before === undefined) {
      this.spots.delete(k)
      this.d.notice(`잇기를 없앴어요 · ${name}의 켜기 전 값을 몰라(잇기를 켤 때 Blender 구조에 그 값이 없었어요) 되돌리지 않았어요 — 값은 잇기가 마지막에 넣은 ${say(spot.lastSent)} 그대로예요`)
      return Promise.resolve({ kind: 'no-before' })
    }
    const p = this.restore(k, spot, route).finally(() => { if (spot.pending === p) delete spot.pending; this.changed() })
    spot.pending = p
    return p
  }

  /** 받은 구조가 잇기의 마지막 값을 반영할 때까지(이미 그 값이 보이면 바로) — 최대 readyTimeoutMs */
  private ready(spot: Spot): Promise<void> {
    const ok = () => {
      const seen = this.read(spot.target)
      return !seen || seen.at > (spot.lastSentAt ?? 0) + this.d.settleMs || near(seen.value, spot.lastSent)
    }
    if (ok()) return Promise.resolve()
    return new Promise((resolve) => {
      const done = () => { off(); clearTimeout(timer); resolve() }
      const off = this.d.subscribeSnapshot(() => { if (ok()) done() })
      const timer = setTimeout(done, this.d.readyTimeoutMs)
    })
  }

  private async restore(k: string, spot: Spot, route: LinkRoute): Promise<RestoreOutcome> {
    await this.ready(spot)
    const name = `Blender ${spot.target.label}`
    const before = spot.before!
    // 기다리는 사이 다시 실행·다시 켬으로 잇기가 돌아왔으면 보내지 않는다(다시 잇기가 이김)
    if (spot.drivers.size) return { kind: 'kept', why: 'resumed' }
    // CAS 기대값 = 잇기가 마지막에 넣은 값. 다만 잇기 마지막 값보다 나중에 받은 구조가 이 잇기가 보낸 다른 값을 보이면(마지막 값을 Blender가
    // 거절함 — 범위 밖·정수 자리 등) 그 값이 "잇기가 넣은 값"이다. 잇기가 보낸 적 없는 값이면 사람·다른 쪽이 바꾼 것 → 그대로 비교해 덮지 않음.
    const seen = this.read(spot.target)
    const fresh = !!seen && seen.at > (spot.lastSentAt ?? 0) + this.d.settleMs
    let expect = spot.lastSent!
    if (fresh && typeof seen!.value === 'number' && !near(seen!.value, expect) && spot.recent.some((v) => near(v, seen!.value))) expect = seen!.value
    // 기다려도 받은 구조가 잇기 마지막 값을 보이지 않음(구조가 늦음) — 앱 쪽 비교가 옛 값으로 막을 수 있다(아래에서 이유를 정직하게)
    const stale = !!seen && !fresh && !near(seen.value, expect)
    const at = this.d.now()
    spot.idle = { expect, at }
    const c: ExternalChange = { kind: 'set', source: 'blender', path: spot.target.path, par: spot.target.par, before, after: expect, label: `잇기 ${route.from.chan} → ${spot.target.label}: 켜기 전 값으로`, at }
    this.d.touch(at)
    const r: TxResult = await this.d.tx.run(c, 'undo', () => this.d.send({ path: spot.target.path, par: spot.target.par, value: before, confirm: true, expect }), { of: `route:${route.id}:${k}:${at}` })
    const back = '다시 실행하면 다시 이어요'
    if (r.status === 'applied') {
      this.d.notice(`잇기를 없애 ${name}을(를) 켜기 전 값 ${say(before)}(으)로 되돌렸어요 · Blender가 적용했다고 답했어요 · ${back}`)
      return { kind: 'restored', value: before }
    }
    if (r.tx?.phase === 'conflict' && stale) {
      this.d.notice(`잇기를 없앴지만 Blender 구조가 아직 잇기의 마지막 값 ${say(expect)}을(를) 보여 주지 않아(구조가 늦게 옴) 지금 값을 확인할 수 없어 ${name}을(를) 되돌리지 않았어요 · 켜기 전 값은 ${say(before)}였어요 — 값 칸에서 직접 넣을 수 있어요`)
      return { kind: 'kept', why: 'not-seen' }
    }
    const cas = r.tx?.phase === 'conflict' || (r.status === 'rejected' && PROGRAM_CAS.test(r.detail ?? ''))
    if (cas) {
      const now = /\(now ([^)]*)\)/.exec(r.detail ?? '')?.[1] ?? /→ 지금 ([^,]+)/.exec(r.detail ?? '')?.[1]
      this.d.notice(`잇기를 없앴지만 ${name}이(가) 잇기가 마지막에 넣은 ${say(expect)}이(가) 아니라${now ? ` 지금 ${now}` : ''}(그 뒤 사람이나 다른 쪽이 바꿈)라 덮지 않았어요 · 켜기 전 값은 ${say(before)}였어요`)
      return { kind: 'kept', why: 'human-changed', ...(now ? { now } : {}) }
    }
    if (r.status === 'unknown') {
      this.d.notice(`잇기를 없애 ${name}을(를) 켜기 전 값 ${say(before)}(으)로 되돌리기를 보냈지만 Blender의 답을 못 받았어요 — 되돌린 것으로 치지 않고 "확인 안 됨"으로 남겼어요(구조를 다시 받으면 정리)`)
      if (r.tx?.id) this.follow(r.tx.id, name, before)
      return { kind: 'unconfirmed', ...(r.tx?.id ? { txId: r.tx.id } : {}) }
    }
    if (r.status === 'not-connected') {
      this.d.notice(`잇기를 없앴지만 Blender가 연결돼 있지 않아 ${name}을(를) 켜기 전 값 ${say(before)}(으)로 되돌리지 못했어요 · 값은 그대로예요(나중에 몰래 보내지 않아요)`)
      return { kind: 'not-connected' }
    }
    const why = (r.detail ?? '거절').slice(0, 200)
    this.d.notice(`잇기를 없앴지만 Blender가 ${name} 되돌리기를 거절했어요: ${why} · 켜기 전 값은 ${say(before)}였어요`)
    return { kind: 'failed', why }
  }

  /** 답 없던 되돌리기: 다음 구조 관찰(externalTx.observe)로 정리되면 한 번 알린다 */
  private follow(txId: string, name: string, before: Value): void {
    let off = () => undefined as void
    const timer = setTimeout(() => off(), this.d.followMs)
    off = this.d.tx.subscribe(() => {
      const phase = this.d.tx.get(txId)?.phase
      if (!phase || phase === 'unconfirmed' || phase === 'applying') return
      off(); clearTimeout(timer)
      this.d.notice(phase === 'committed' ? `확인: ${name}이(가) 켜기 전 값 ${say(before)}(으)로 되돌려져 있어요` : `확인: ${name}은(는) 되돌려지지 않았어요(${phase === 'failed' ? '잇기가 넣은 값 그대로' : '다른 값'})`)
    })
  }

  private trim(): void {
    if (this.spots.size <= MAX_SPOTS) return
    for (const [k, s] of this.spots) { if (this.spots.size <= MAX_SPOTS) break; if (!s.drivers.size && !s.pending) this.spots.delete(k) }
  }
}

/** 앱 하나에 하나(이 실행 동안 기억 — 켜기 전 값은 작품 파일에 넣지 않음) */
export const routeUndo = new RouteUndo({
  snapshot: () => { const s = structureStores.blender.get(); return s ? { at: s.at, ops: s.structure.ops } : null },
  subscribeSnapshot: (f) => structureStores.blender.subscribe(f),
  send: (edit) => window.creativeConnections?.blenderSet?.(edit) ?? Promise.resolve({ status: 'not-connected' }),
  tx: externalTx,
  notice: (text) => appNotice(text),
  touch: (at) => externalHistory.touch('blender', at),
  now: () => Date.now(),
})
