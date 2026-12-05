/**
 * RUE P3 · 자동 섬 나누기(사용자 2026-12-03 21:52 승인 — DECISIONS P3-AUTO). 기본은 지금처럼 제안 + 사람이 적용.
 * 작품(music.pdIslandAuto)·트랙(MusicPd.islandAuto)·하위 패치(MusicPd.islandAutoSub) 단위로 '자동 적용 허용'(위를 물려받고 아래가 덮어씀)이면:
 *  - 같은 제안기(pd-island.ts — 고정 경계·자동 허용 안 된 영역은 묶음)와 같은 검증기(pd-island-verify.ts)를 **워커에서** 돌림(메인 스레드를 막지 않음).
 *  - 트랙마다 최신 판 하나만: 새 편집이 오면 앞 요청은 취소(워커가 아직 안 시작했으면 안 돌림 · 돌린 결과는 버림). 결과가 왔을 때 지금 글과 다르면 버림(오래된 판).
 *  - 검증은 섬마다 그린 것을 기억(워커 안 캐시)해 바뀐 섬과 트랙만 다시 그림(증분).
 *  - 검증하는 동안 지금 실행(원래 track 또는 지금 섬)은 그대로. 통과만 작품 명령 한 칸(실행 취소 가능 — 원인·바뀐 경계·검증 결과를 plan.auto·plan.check에 기록)으로 넣음.
 *    실제 섬 실행으로 바꾸는 것은 처리기가 **정지 중에만**(worklets/pd-islands.ts — 사용자 '정지 중에만').
 *  - 실패·판정 불가(출력 표본·메시지 순서·상태가 달라짐 포함)면 넣지 않고 이유만(화면 상태 — 작품에는 안 둠).
 *  - 한 번 판단한 글(내용 지문)은 다시 판단하지 않음 → 사람이 자동 적용을 실행 취소해도 같은 글로 다시 넣지 않음.
 * 이 파일은 포트(워커 또는 시험의 가짜)만 알고, 작품 명령은 apply 손잡이로 넣는다.
 */
import type { MusicSection } from '../model/music.ts'
import type { MusicPd } from '../model/music-pd.ts'
import { applicableIslands } from '../model/pd-island-split.ts'
import { fastFp, fixHeld, samePartition, type PdIslandPlan } from '../model/pd-island-plan.ts'

export interface AutoReq { kind: 'verify'; id: number; trackId: string; pd: MusicPd; islands: string[][] }
export interface AutoCancel { kind: 'cancel'; ids: number[] }
export type AutoReply = { id: number; ok: true; plan: PdIslandPlan; measured?: unknown } | { id: number; ok: false; why: string }
export interface AutoPort { post(m: AutoReq | AutoCancel): void; onReply(f: (r: AutoReply) => void): void }
export type AutoState = { state: 'off' | 'idle' | 'checking' | 'applied' | 'refused'; why: string; at: number }

/** 이 트랙의 자동 허용(작품 기본을 물려받음 · 하위 패치 덮어쓰기 중 하나라도 켜짐이면 그 영역만 자동) */
export function autoOf(music: Pick<MusicSection, 'pdIslandAuto'>, pd: MusicPd): { track: boolean; any: boolean } {
  const track = pd.islandAuto ?? music.pdIslandAuto ?? false
  return { track, any: track || Object.values(pd.islandAutoSub ?? {}).some((v) => v) }
}
/** 판단할 내용의 지문(계획 칸은 뺌 — 계획만 바뀐 것은 새 판이 아님) */
export const contentToken = (pd: MusicPd) => { const { plan: _p, ...rest } = pd; return fastFp(JSON.stringify(rest)) }

/** 기억하지 않는 실패(다시 판단할 것): 판정 불가 · 엔진 준비 전 */
const RETRY = /판정 불가|준비 안 됨/

export class IslandAuto {
  private next = 0
  private pending = new Map<string, { id: number; token: string; prev: string[][] | null }>()
  private handled = new Map<string, Set<string>>()
  readonly status = new Map<string, AutoState>()
  private subs = new Set<() => void>()
  /** 버린 결과 수(오래된 판·취소) — 시험·화면 */
  dropped = 0
  private port: AutoPort; private now: () => MusicSection | null; private apply: (trackId: string, plan: PdIslandPlan, label: string) => boolean; private clock: () => number; private later: (f: () => void, ms: number) => void
  private retries = new Map<string, number>()
  private gaveUp = new Map<string, string>()
  constructor(port: AutoPort, now: () => MusicSection | null, apply: (trackId: string, plan: PdIslandPlan, label: string) => boolean, clock: () => number = () => Date.now(), later: (f: () => void, ms: number) => void = (f, ms) => { setTimeout(f, ms) }) {
    this.port = port; this.now = now; this.apply = apply; this.clock = clock; this.later = later
    port.onReply((r) => this.reply(r))
  }
  /** 검증 엔진이 준비됨(워커가 Pd 모듈을 받음) — 판정 불가로 미룬 것을 다시 */
  ready() { for (const [track, tok] of this.gaveUp) this.handled.get(track)?.delete(tok); for (const [, tok] of this.gaveUp) this.retries.delete(tok); this.gaveUp.clear(); this.consider(this.now()) } // 다시 해 보기를 다 쓴 판정 불가도 엔진이 오면 다시(검토 4차 b)
  subscribe(f: () => void) { this.subs.add(f); return () => { this.subs.delete(f) } }
  private set(id: string, s: Omit<AutoState, 'at'>) { this.status.set(id, { ...s, at: this.clock() }); for (const f of this.subs) f() }
  /** 작품이 바뀔 때마다(메인 — 가벼움: 제안기는 글 읽기만 · 검증은 워커) */
  consider(music: MusicSection | null) {
    const seen = new Set<string>()
    for (const t of music?.tracks ?? []) {
      if (!t.pd) continue
      seen.add(t.id)
      const a = autoOf(music!, t.pd)
      if (!a.any) { this.cancel(t.id); if (this.status.get(t.id)?.state !== 'off') this.set(t.id, { state: 'off', why: '' }); continue }
      const tok = contentToken(t.pd), done = this.handled.get(t.id) ?? new Set<string>()
      if (done.has(tok) || this.pending.get(t.id)?.token === tok) continue
      const cand = applicableIslands({ id: t.id, pd: t.pd }, { auto: a.track })
      const p = t.pd.plan
      const same = !!p && !p.stale && cand.islands.length > 1 && samePartition(p.islands, cand.islands) && fixHeld(p.islands, t.pd.islandFix)
      if (cand.islands.length < 2 || same) { // 나눌 것 없음 · 이미 같은 나눔이 적용됨(편집 뒤 같은 나눔은 작품 명령 안에서 다시 검증 — pd-island-plan refreshPdPlans)
        this.cancel(t.id); done.add(tok); this.handled.set(t.id, done)
        this.set(t.id, { state: 'idle', why: cand.islands.length < 2 ? `자동으로 나눌 것 없음 — ${cand.blocked.join(' · ')}` : '지금 계획이 이미 제안과 같음' })
        continue
      }
      this.cancel(t.id)
      const id = ++this.next
      this.pending.set(t.id, { id, token: tok, prev: p && !p.stale ? p.islands : null })
      this.set(t.id, { state: 'checking', why: `섬 ${cand.islands.length}개 검증 중(워커 · 지금 실행 그대로)` })
      this.port.post({ kind: 'verify', id, trackId: t.id, pd: t.pd, islands: cand.islands })
    }
    for (const id of [...this.pending.keys()]) if (!seen.has(id)) this.cancel(id)
  }
  private cancel(trackId: string) { const p = this.pending.get(trackId); if (!p) return; this.pending.delete(trackId); this.port.post({ kind: 'cancel', ids: [p.id] }) }
  private reply(r: AutoReply) {
    const e = [...this.pending.entries()].find(([, p]) => p.id === r.id)
    if (!e) { this.dropped++; return } // 취소된 요청(새 판이 옴)
    const [trackId, job] = e
    this.pending.delete(trackId)
    const done = this.handled.get(trackId) ?? new Set<string>(); done.add(job.token); this.handled.set(trackId, done)
    const music = this.now(), t = music?.tracks.find((x) => x.id === trackId)
    if (!t?.pd || contentToken(t.pd) !== job.token || !autoOf(music!, t.pd).any) { this.dropped++; return } // 오래된 판 — 버림(그 사이 바뀐 글은 consider가 다시 봄)
    if (!r.ok) {
      if (RETRY.test(r.why)) { // 판정 불가(엔진 준비 전 · 렌더가 던짐)는 기억하지 않음 — 준비되면(ready) 또는 조금 뒤 다시(같은 글 3번까지 · 검토 3차 2)
        done.delete(job.token)
        const n = (this.retries.get(job.token) ?? 0) + 1; this.retries.set(job.token, n)
        if (n <= 3) { this.set(trackId, { state: 'checking', why: `판정 불가라 다시 판단 대기(${n}/3) — ${r.why}` }); this.later(() => this.consider(this.now()), 1500); return }
        done.add(job.token); this.gaveUp.set(trackId, job.token)
      }
      this.set(trackId, { state: 'refused', why: `자동 적용 안 함 — ${r.why}` }); return
    }
    const cause = job.prev ? `자동 허용 · 편집으로 나눔이 바뀜(섬 ${job.prev.length}개 → ${r.plan.islands.length}개)` : `자동 허용 · 나눌 수 있는 덩어리 ${r.plan.islands.length}개`
    const plan: PdIslandPlan = { ...r.plan, auto: { cause, prev: job.prev, at: this.clock() } }
    const ok = this.apply(trackId, plan, `자동 섬 나누기(검증 통과 · 섬 ${plan.islands.length}개)`)
    this.set(trackId, ok ? { state: 'applied', why: `${cause} — 검증 통과로 적용(실행 취소 한 칸 · 실제 바꿈은 정지 중에)` } : { state: 'refused', why: '작품에 넣지 못함(그 사이 바뀜)' })
  }
}
