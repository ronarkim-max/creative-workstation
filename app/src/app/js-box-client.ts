/**
 * JS-BOX-01 메인 쪽: 자유 코드 노드의 값을 상자 스레드에서 받아 온다(한 바퀴 늦게). 두 단계 —
 *  검증 전: 상자 안에서 돌고 값·오류를 Inspector에 보여 주지만, 그래프로는 0만 나간다(소리·그림·바깥 프로그램에 닿지 않음).
 *  검증됨: 사람이 그 글을 보고 "이 코드 쓰기"를 누른 뒤에만 값이 나간다. 글이 한 글자라도 바뀌면 다시 검증 전. 확인은 이 앱 세션에만 있다(작품 파일에 안 들어감 — 받은 파일이 스스로 "검증됨"이라 할 수 없게).
 * 상자가 답이 없으면(끊을 수 없는 긴 일) 스레드째 갈아 끼우고 그 코드는 세운다.
 */
import { JS_BOX, JS_BOX_START, jsSourceKey } from '../model/js-box.ts'

export interface JsBoxState { status: 'loading' | 'running' | 'error' | 'halted' | 'unavailable'; value: number; raw: number; error?: string; ms: number; bad: number; approved: boolean }
interface Slot { source: string; key: string; state: JsBoxState; loaded: boolean }
type WorkerLike = { postMessage(m: unknown): void; terminate(): void; onmessage: ((e: { data: unknown }) => void) | null; onerror: ((e: unknown) => void) | null }
const STALL_MS = 1500

export class JsBoxClient {
  private worker: WorkerLike | null = null
  private slots = new Map<string, Slot>()
  private approvedKeys = new Set<string>([jsSourceKey(JS_BOX_START)]) // 새 노드의 처음 글은 앱 자신의 글
  private pending = new Map<string, { x: number; t: number; dt: number }>()
  private seq = 0; private waiting: { seq: number; at: number; ids: string[] } | null = null
  private listeners = new Set<() => void>(); private failed: string | null = null
  private seen = new Set<string>(); private scheduled = false
  private make: () => WorkerLike
  private now: () => number
  constructor(make: () => WorkerLike, now: () => number = () => performance.now()) { this.make = make; this.now = now }
  subscribe = (f: () => void) => { this.listeners.add(f); return () => { this.listeners.delete(f) } }
  private emit() { for (const f of this.listeners) f() }
  state(id: string): JsBoxState | undefined { return this.slots.get(id)?.state }
  isApproved(source: string) { return this.approvedKeys.has(jsSourceKey(source)) }
  /** 사람이 그 글을 보고 누름(화면에서만 부른다) */
  approve(source: string) { this.approvedKeys.add(jsSourceKey(source)); for (const s of this.slots.values()) if (s.source === source) s.state = { ...s.state, approved: true }; this.emit() }
  revoke(source: string) { this.approvedKeys.delete(jsSourceKey(source)); for (const s of this.slots.values()) if (s.source === source) s.state = { ...s.state, approved: false, value: 0 }; this.emit() }
  private start() {
    if (this.worker || this.failed) return
    try { this.worker = this.make() } catch (e) { this.failed = String(e).slice(0, 200); return }
    this.worker.onmessage = (e) => this.receive(e.data)
    this.worker.onerror = () => { this.failed = '상자 스레드를 띄우지 못했어요'; this.worker = null; for (const s of this.slots.values()) s.state = { ...s.state, status: 'unavailable', value: 0, error: this.failed }; this.emit() }
    for (const [id, s] of this.slots) { s.loaded = false; if (s.state.status !== 'halted') this.worker.postMessage({ type: 'load', id, source: s.source }) } // 세운 코드는 다시 올리지 않는다
  }
  private receive(m: unknown) {
    if (!m || typeof m !== 'object') return
    const d = m as { type?: unknown; id?: unknown; ok?: unknown; error?: unknown; seq?: unknown; items?: unknown }
    if (d.type === 'failed') { this.failed = typeof d.error === 'string' ? d.error.slice(0, 200) : '상자를 올리지 못했어요'; for (const s of this.slots.values()) s.state = { ...s.state, status: 'unavailable', value: 0, error: this.failed }; this.emit(); return }
    if (d.type === 'loaded' && typeof d.id === 'string') {
      const s = this.slots.get(d.id); if (!s) return
      s.loaded = d.ok === true
      s.state = { ...s.state, status: s.loaded ? 'running' : 'error', value: 0, raw: 0, ...(s.loaded ? { error: undefined } : { error: typeof d.error === 'string' ? d.error.slice(0, 200) : '읽을 수 없어요' }) }
      this.emit(); return
    }
    if (d.type === 'values' && typeof d.seq === 'number' && Array.isArray(d.items)) {
      if (this.waiting?.seq === d.seq) this.waiting = null
      let changed = false
      for (const it of d.items as { id?: unknown; value?: unknown; bad?: unknown; error?: unknown; halted?: unknown; ms?: unknown }[]) {
        const s = it && typeof it.id === 'string' ? this.slots.get(it.id) : undefined
        if (!s || !s.loaded) continue
        const ms = typeof it.ms === 'number' && Number.isFinite(it.ms) ? it.ms : 0
        if (typeof it.value === 'number' && Number.isFinite(it.value)) {
          const raw = Math.max(-JS_BOX.limit, Math.min(JS_BOX.limit, it.value))
          if (s.state.status !== 'running' || s.state.error) changed = true
          s.state = { ...s.state, status: 'running', raw, value: s.state.approved ? raw : 0, error: undefined, ms, bad: s.state.bad + (it.bad === true ? 1 : 0) }
        } else {
          const error = typeof it.error === 'string' ? it.error.slice(0, 200) : '오류'
          if (s.state.error !== error) changed = true
          s.state = { ...s.state, status: it.halted === true ? 'halted' : 'error', raw: 0, value: 0, error, ms }
        }
      }
      if (changed) this.emit()
    }
  }
  /** 바퀴마다(sim-live가 부름): 이번 입력을 적어 두고, 가장 최근에 받은 값을 돌려준다. 검증 전이면 0 */
  value(id: string, source: string, x: number, t: number, dt: number): number {
    let s = this.slots.get(id)
    if (!s || s.source !== source) {
      const approved = this.isApproved(source); this.start()
      s = { source, key: jsSourceKey(source), loaded: false, state: { status: this.failed ? 'unavailable' : 'loading', value: 0, raw: 0, ms: 0, bad: 0, approved, ...(this.failed ? { error: this.failed } : {}) } }
      this.slots.set(id, s); this.worker?.postMessage({ type: 'load', id, source }); this.emit()
    }
    if (s.loaded && s.state.status !== 'halted') this.pending.set(id, { x, t, dt })
    // 한 바퀴에 부른 노드를 모아 바퀴 끝(마이크로태스크)에 한 번에 보냄 — 이번 바퀴에 안 불린 노드는 그래프에서 빠진 것
    this.seen.add(id); if (!this.scheduled) { this.scheduled = true; queueMicrotask(() => { this.scheduled = false; const alive = this.seen; this.seen = new Set(); this.flush(alive) }) }
    return s.state.approved && s.state.status === 'running' ? s.state.value : 0
  }
  /** 한 바퀴의 끝(화면이 부름): 모은 입력을 한 번에 보내고, 지금 그래프에 없는 노드는 내린다. 답이 너무 늦으면 스레드를 갈아 끼움 */
  flush(alive: ReadonlySet<string>) {
    for (const id of [...this.slots.keys()]) if (!alive.has(id)) { this.slots.delete(id); this.pending.delete(id); this.worker?.postMessage({ type: 'drop', id }) }
    const now = this.now()
    if (this.waiting) {
      if (now - this.waiting.at < STALL_MS) return // 앞 걸음의 답을 기다리는 중 — 쌓지 않는다(가장 최근 입력만 남김)
      const stuck = this.waiting.ids; this.waiting = null
      this.worker?.terminate(); this.worker = null
      for (const id of stuck) { const s = this.slots.get(id); if (s) { s.loaded = false; s.state = { ...s.state, status: 'halted', value: 0, raw: 0, error: '답이 없어서 상자를 다시 띄우고 이 코드는 세웠어요(글을 고치면 다시 돎)' } } }
      this.start()
      this.emit(); this.pending.clear(); return
    }
    if (!this.worker || !this.pending.size) return
    const items = [...this.pending].slice(0, JS_BOX.maxNodes).map(([id, v]) => ({ id, ...v }))
    this.pending.clear()
    this.waiting = { seq: ++this.seq, at: now, ids: items.map((i) => i.id) }
    this.worker.postMessage({ type: 'step', seq: this.seq, items })
  }
  dispose() { this.worker?.terminate(); this.worker = null; this.slots.clear(); this.pending.clear(); this.waiting = null }
}
