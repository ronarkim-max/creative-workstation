/**
 * PERF-WORKER-01(사용자 결정 11-25 13:42 '코드로 해결' · 요청표 103): 큰 작품에서 Inspector가 작품이 바뀔 때마다(끌기 한 걸음·값 한 번) 화면 줄에서
 * 상태 노드를 처음부터 다시 돌렸다(8.1초 × 60바퀴 × 두 번 ≈ 970바퀴) — 200노드 끌기 한 걸음 1.8초의 대부분(브라우저 프로파일).
 * 이 계산은 순수 함수(작품 → 숫자 둘)라 다른 줄(Worker)로 옮긴다. 이 파일 = 메인·스레드가 같이 쓰는 부분(같은 함수 → 같은 답).
 */
import { replayedSoundEffect } from '../loop/sim-live.ts'
import type { NodeId, Project } from '../model/types.ts'

export interface ReplayRequest { seq: number; project: Project; nodeId: NodeId; voices: NodeId[]; /** RUST-ON-01 화면의 Rust 계산 설정(스레드에 없는 localStorage 대신 — 없으면 스레드 기본) */ rust?: boolean }
export type ReplayResult = ReturnType<typeof replayedSoundEffect>
export interface ReplayReply { seq: number; ok: boolean; result?: ReplayResult; error?: string }

/** 구조화 복제로 온 작품은 얼지 않은 새 객체 — 얼려야 얼린 구성 색인·기억(PERF-GRAPH-01)이 들어 메인과 같은 빠르기. 답은 얼림과 무관(같은 계산) */
export function deepFreeze<T>(v: T): T {
  if (v === null || typeof v !== 'object' || Object.isFrozen(v)) return v
  for (const k of Object.keys(v)) deepFreeze((v as Record<string, unknown>)[k])
  return Object.freeze(v)
}
export const replayJob = (m: Omit<ReplayRequest, 'seq'>): ReplayResult => replayedSoundEffect(deepFreeze(m.project), m.nodeId, m.voices)

/** 스레드 손잡이(시험은 가짜를 꽂음) */
export interface ReplayPort { post(m: ReplayRequest): void; onReply(f: (r: ReplayReply) => void): void; onFail(f: (why: string) => void): void }
export type ReplayState = { status: 'done'; result: ReplayResult; key: string } | { status: 'pending'; key: string }

/**
 * 마지막 요청만 돈다: 한 번에 하나만 보내고, 도는 사이 들어온 요청은 가장 새 것 하나만 남김(끌기 20걸음 → 첫 걸음과 마지막 걸음만 계산).
 * 스레드가 없거나 죽으면 메인에서 그 자리에서 계산(정직한 대체 — 전과 같음). 답 = replayJob 그대로(값 손대지 않음).
 */
export class ReplayOffload {
  private seq = 0
  private busy: { seq: number; key: string } | null = null
  private next: { req: Omit<ReplayRequest, 'seq'>; key: string } | null = null
  private last: { key: string; result: ReplayResult } | null = null
  private readonly listeners = new Set<() => void>()
  failed: string | null = null
  /** 몇 번 스레드에서 · 몇 번 메인에서 계산했나(시험·측정용) */
  readonly counts = { worker: 0, main: 0, skipped: 0 }
  private port: ReplayPort | null
  private pendingReq: { req: Omit<ReplayRequest, 'seq'>; key: string } | null = null
  constructor(port: ReplayPort | null) {
    this.port = port
    port?.onReply((r) => this.reply(r))
    // 스레드가 죽으면: 그 뒤로는 메인에서(전과 같음) — 맡겨 둔 가장 새 요청은 메인에서 바로 계산
    port?.onFail((why) => { this.failed = why; this.port = null; const req = this.next ?? this.pendingReq; this.busy = null; this.next = null; this.pendingReq = null; if (req) this.runMain(req.req, req.key); this.emit() })
  }
  get usingWorker() { return !!this.port }
  /** 지금 답(같은 key면 기억한 답). 새 key면 계산을 맡기고 pending — 스레드가 없으면 바로 계산해 done */
  request(req: Omit<ReplayRequest, 'seq'>, key: string): ReplayState {
    if (this.last?.key === key) return { status: 'done', result: this.last.result, key }
    if (!this.port) return { status: 'done', result: this.runMain(req, key), key }
    if (this.busy?.key === key || this.next?.key === key) return { status: 'pending', key }
    if (this.busy) { if (this.next) this.counts.skipped++; this.next = { req, key } }
    else this.send(req, key)
    return { status: 'pending', key }
  }
  private send(req: Omit<ReplayRequest, 'seq'>, key: string) { const seq = ++this.seq; this.busy = { seq, key }; this.pendingReq = { req, key }; this.port!.post({ ...req, seq }) }
  private runMain(req: Omit<ReplayRequest, 'seq'>, key: string): ReplayResult { const result = replayJob(req); this.counts.main++; this.last = { key, result }; return result }
  private reply(r: ReplayReply) {
    if (!this.busy || r.seq !== this.busy.seq) return
    const key = this.busy.key, req = this.pendingReq; this.busy = null; this.pendingReq = null
    if (r.ok) { this.counts.worker++; this.last = { key, result: r.result ?? null } }
    else if (req) this.runMain(req.req, key) // 스레드 안 오류: 메인에서 같은 계산(오류면 메인에서도 같은 오류가 화면 오류로 보임)
    const n = this.next; this.next = null
    if (n) this.send(n.req, n.key)
    this.emit()
  }
  subscribe(f: () => void): () => void { this.listeners.add(f); return () => { this.listeners.delete(f) } }
  private emit() { for (const f of this.listeners) f() }
}
