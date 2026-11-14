/**
 * JS-BOX-01 메인 쪽: 자유 코드 노드의 값을 상자 스레드에서 받아 온다(한 바퀴 늦게). 두 단계 —
 *  검증 전: 상자 안에서 돌고 값·오류를 Inspector에 보여 주지만, 그래프로는 0만 나간다(소리·그림·바깥 프로그램에 닿지 않음).
 *  검증됨: 사람이 그 글을 보고 "이 코드 쓰기"를 누르거나 Inspector에서 직접 적용한 뒤에만 값이 나간다. 글이 한 글자라도 바뀌면 다시 검증 전.
 *          확인은 이 앱 세션에만 있다(작품 파일에 안 들어감 — 받은 파일이 스스로 "검증됨"이라 할 수 없게). 본 글과 글자까지 같은 글은 어느 노드에 있든 본 글이다.
 * 값의 주인: 올릴 때마다 번호(gen)를 새로 붙이고, 그 번호의 답만 받는다 — 앞 글의 늦은 답이 새 글의 값이 되지 않는다. 내보내는 값은 읽는 그 순간의 확인 여부로 정한다(미리 정해 두지 않음).
 * 상자가 답이 없으면(끊을 수 없는 긴 일) 스레드째 갈아 끼우고 그 코드는 세운다 — 결과가 멈춰 있어도 시계(타이머)가 따로 본다.
 */
import { JS_BOX, JS_BOX_START } from '../model/js-box.ts'

export interface JsBoxState { status: 'loading' | 'running' | 'error' | 'halted' | 'unavailable'; value: number; raw: number; error?: string; ms: number; bad: number; approved: boolean }
interface Slot { source: string; gen: number; loaded: boolean; status: JsBoxState['status']; raw: number; error?: string; ms: number; bad: number }
export type WorkerLike = { postMessage(m: unknown): void; terminate(): void; onmessage: ((e: { data: unknown }) => void) | null; onerror: ((e: unknown) => void) | null }
export const JS_BOX_STALL_MS = 1500
const int = (v: unknown): v is number => typeof v === 'number' && Number.isSafeInteger(v) && v >= 0

export class JsBoxClient {
  private worker: WorkerLike | null = null
  private slots = new Map<string, Slot>()
  private approved = new Set<string>([JS_BOX_START]) // 본 글 전체를 그대로 기억(지문으로 줄이지 않음 — 지문이 같은 다른 글을 만들어 넣을 수 없게). 새 노드의 처음 글은 앱 자신의 글
  private loading = new Map<string, { gen: number; at: number }>()
  private pending = new Map<string, { x: number; t: number; dt: number }>()
  private gen = 0; private seq = 0; private waiting: { seq: number; at: number; asked: Map<string, number> } | null = null
  private listeners = new Set<() => void>(); private failed: string | null = null
  private seen = new Set<string>(); private scheduled = false; private watching = false
  private make: () => WorkerLike
  private now: () => number
  private later: (f: () => void, ms: number) => void
  constructor(make: () => WorkerLike, now: () => number = () => performance.now(), later: (f: () => void, ms: number) => void = (f, ms) => { setTimeout(f, ms) }) { this.make = make; this.now = now; this.later = later }
  subscribe = (f: () => void) => { this.listeners.add(f); return () => { this.listeners.delete(f) } }
  private rev = 0
  /** 바뀔 때마다 느는 숫자(화면이 다시 그릴 때를 앎) */
  version = () => this.rev
  private emit() { this.rev++; for (const f of this.listeners) f() }
  private out(s: Slot): number { return s.status === 'running' && s.loaded && this.approved.has(s.source) ? s.raw : 0 }
  state(id: string): JsBoxState | undefined { const s = this.slots.get(id); return s ? { status: s.status, raw: s.raw, value: this.out(s), ms: s.ms, bad: s.bad, approved: this.approved.has(s.source), ...(s.error ? { error: s.error } : {}) } : undefined }
  isApproved(source: string) { return this.approved.has(source) }
  /** 사람이 그 글을 보고 누름(화면에서만 부른다) */
  approve(source: string) { if (source.length > JS_BOX.maxSource) return; this.approved.add(source); this.emit() }
  revoke(source: string) { if (source === JS_BOX_START) return; this.approved.delete(source); this.emit() }
  /** 세워진·틀린 코드를 같은 글로 다시 올려 봄(사람이 누름) */
  retry(id: string) { if (this.slots.delete(id)) { this.pending.delete(id); this.loading.delete(id); this.tell({ type: 'drop', id }); this.emit() } }
  private fail(why: string) { // 상자를 더 못 씀: 스레드를 끝내고 장부를 비움
    this.failed = why; const w = this.worker; this.worker = null; try { w?.terminate() } catch { /* 이미 죽음 */ }
    this.waiting = null; this.loading.clear(); this.pending.clear()
    for (const s of this.slots.values()) { s.loaded = false; s.status = 'unavailable'; s.raw = 0; s.error = why }
    this.emit()
  }
  /** 스레드에 말 보내기 — 보내다 던지면 상자를 못 쓰는 것으로 정리(장부가 어중간하게 남지 않게) */
  private tell(m: unknown): boolean { try { this.worker?.postMessage(m); return !!this.worker } catch { this.fail('상자 스레드에 말을 보내지 못했어요'); return false } }
  // 답 없는 올리기의 나이는 가장 오래된 것부터 센다(글을 계속 바꿔도 시계가 새로 시작하지 않게)
  private post(id: string, s: Slot) { if (!this.worker) return; this.loading.set(id, { gen: s.gen, at: this.loading.get(id)?.at ?? this.now() }); if (this.tell({ type: 'load', id, gen: s.gen, source: s.source })) this.watch() }
  private start() {
    if (this.worker || this.failed) return
    let w: WorkerLike
    try { w = this.make() } catch (e) { this.failed = String(e).slice(0, 200); return }
    this.worker = w
    w.onmessage = (e) => { if (this.worker === w) this.receive(e.data) } // 갈아 끼운 뒤 옛 스레드의 늦은 말은 버림
    w.onerror = () => { if (this.worker === w) this.fail('상자 스레드를 띄우지 못했어요') }
    for (const [id, s] of this.slots) { s.loaded = false; if (s.status !== 'halted') { s.gen = ++this.gen; s.status = 'loading'; this.post(id, s) } } // 세운 코드는 다시 올리지 않는다
  }
  private receive(m: unknown) {
    if (!m || typeof m !== 'object') return
    const d = m as { type?: unknown; id?: unknown; gen?: unknown; ok?: unknown; error?: unknown; seq?: unknown; items?: unknown }
    if (d.type === 'failed') { this.fail(typeof d.error === 'string' ? d.error.slice(0, 200) : '상자를 올리지 못했어요'); return }
    if (d.type === 'loaded' && typeof d.id === 'string' && int(d.gen)) {
      const s = this.slots.get(d.id), wait = this.loading.get(d.id)
      if (wait?.gen === d.gen) this.loading.delete(d.id)
      if (!s || s.gen !== d.gen) return // 앞 글의 답 — 지금 글과 상관없음
      s.loaded = d.ok === true; s.status = s.loaded ? 'running' : 'error'; s.raw = 0
      s.error = s.loaded ? undefined : typeof d.error === 'string' ? d.error.slice(0, 200) : '읽을 수 없어요'
      this.emit(); return
    }
    if (d.type === 'values' && int(d.seq) && Array.isArray(d.items)) {
      if (this.waiting?.seq !== d.seq) return // 기다리던 걸음의 답이 아님(늦었거나 꾸민 답)
      const asked = this.waiting.asked; this.waiting = null
      let changed = false
      for (const it of (d.items as { id?: unknown; gen?: unknown; value?: unknown; bad?: unknown; error?: unknown; halted?: unknown; ms?: unknown }[]).slice(0, JS_BOX.maxNodes)) {
        const s = it && typeof it.id === 'string' && asked.get(it.id) === it.gen ? this.slots.get(it.id) : undefined // 물은 그 노드·그 글 번호의 답만
        if (!s || !s.loaded || s.gen !== it.gen) continue
        asked.delete(it.id as string) // 같은 답을 두 번 받지 않음
        s.ms = typeof it.ms === 'number' && Number.isFinite(it.ms) ? it.ms : 0
        if (typeof it.value === 'number' && Number.isFinite(it.value)) {
          if (s.status !== 'running' || s.error) changed = true
          s.status = 'running'; s.error = undefined; s.raw = Math.max(-JS_BOX.limit, Math.min(JS_BOX.limit, it.value)); if (it.bad === true) s.bad++
        } else {
          const error = typeof it.error === 'string' ? it.error.slice(0, 200) : '오류'
          if (s.error !== error) changed = true
          s.status = it.halted === true ? 'halted' : 'error'; s.raw = 0; s.error = error
        }
      }
      if (changed) this.emit()
    }
  }
  private slot(id: string, source: string): Slot | undefined {
    let s = this.slots.get(id)
    if (s && s.source === source) return s
    if (!s && this.slots.size >= JS_BOX.maxNodes) return undefined // 상자가 받는 수만큼만 맡는다(그 밖의 노드는 0)
    this.start()
    s = { source, gen: ++this.gen, loaded: false, status: this.failed ? 'unavailable' : 'loading', raw: 0, ms: 0, bad: 0, ...(this.failed ? { error: this.failed } : {}) }
    this.slots.set(id, s); this.pending.delete(id); this.post(id, s); this.emit()
    return s
  }
  /** 바퀴 처음(sim-live가 부름): 지금 내보낼 값 — 그 글이 지금 확인돼 있고 그 글의 답일 때만, 아니면 0 */
  read(id: string, source: string): number { const s = this.slots.get(id); return s && s.source === source ? this.out(s) : 0 }
  /** 바퀴 끝(sim-live가 부름): 이번 입력을 적어 둔다 — 한 바퀴에 부른 노드를 모아 바퀴 끝(마이크로태스크)에 한 번에 보냄. 이번 바퀴에 안 불린 노드는 그래프에서 빠진 것 */
  send(id: string, source: string, x: number, t: number, dt: number): void {
    const s = this.slot(id, source)
    if (s && s.loaded && s.status !== 'halted') this.pending.set(id, { x, t, dt })
    this.seen.add(id); if (!this.scheduled) { this.scheduled = true; queueMicrotask(() => { this.scheduled = false; const alive = this.seen; this.seen = new Set(); this.flush(alive) }) }
  }
  /** 답이 너무 늦은 것(걸음의 답 또는 올리기의 답): 스레드를 갈아 끼우고 그 코드는 세운다 */
  private checkStall(): boolean {
    const now = this.now(), lateStep = !!this.waiting && now - this.waiting.at >= JS_BOX_STALL_MS
    const lateLoads = [...this.loading].filter(([, w]) => now - w.at >= JS_BOX_STALL_MS).map(([id]) => id)
    if (!lateStep && !lateLoads.length) return false
    // 멈춘 것 = 가장 먼저 보낸, 아직 답 없는 말 하나(상자는 온 순서대로 하나씩 처리하므로 그 뒤의 말들은 줄 서 있었을 뿐) — 그때 물었던 그 글(번호까지 같은 것)만 세우고,
    // 줄 서 있던 글·그 사이 고친 글은 새 상자에 다시 올린다
    const firstLoad = [...this.loading].sort((a, b) => a[1].at - b[1].at)[0]
    const stuck: (readonly [string, number])[] = this.waiting && (!firstLoad || this.waiting.at <= firstLoad[1].at) ? [...this.waiting.asked] : firstLoad ? [[firstLoad[0], firstLoad[1].gen]] : []
    this.waiting = null; this.loading.clear(); this.pending.clear()
    const w = this.worker; this.worker = null; try { w?.terminate() } catch { /* 이미 죽음 */ }
    for (const [id, gen] of stuck) { const s = this.slots.get(id); if (s && s.gen === gen) { s.loaded = false; s.status = 'halted'; s.raw = 0; s.error = '답이 없어서 상자를 다시 띄우고 이 코드는 세웠어요("다시 돌리기"나 글을 고치면 다시 돎)' } }
    this.start(); this.emit()
    return true
  }
  /** 결과 화면이 멈춰 있어도(바퀴가 안 돌아도) 답 없는 상자를 치우도록 따로 본다 */
  private watch() { if (this.watching) return; this.watching = true; this.later(() => { this.watching = false; this.checkStall(); if (this.waiting || this.loading.size) this.watch() }, JS_BOX_STALL_MS + 50) }
  flush(alive: ReadonlySet<string>) {
    for (const id of [...this.slots.keys()]) if (!alive.has(id)) { this.slots.delete(id); this.pending.delete(id); this.loading.delete(id); this.tell({ type: 'drop', id }) }
    if (this.checkStall()) return
    if (this.waiting) return // 앞 걸음의 답을 기다리는 중 — 쌓지 않는다(가장 최근 입력만 남김)
    if (!this.worker || !this.pending.size) return
    const items: { id: string; gen: number; x: number; t: number; dt: number }[] = []
    for (const [id, v] of this.pending) { const s = this.slots.get(id); if (s && s.loaded && items.length < JS_BOX.maxNodes) items.push({ id, gen: s.gen, ...v }) }
    this.pending.clear()
    if (!items.length) return
    this.waiting = { seq: ++this.seq, at: this.now(), asked: new Map(items.map((i) => [i.id, i.gen])) }
    if (this.tell({ type: 'step', seq: this.seq, items })) this.watch()
  }
  dispose() { try { this.worker?.terminate() } catch { /* 이미 죽음 */ } this.worker = null; this.slots.clear(); this.pending.clear(); this.loading.clear(); this.waiting = null }
}

/**
 * JS-BOX-WAV-01(사용자 2026-11-13 "자유 JS가 WAV 내보내기에서 0으로 처리되는 문제를 우선 개선 · 실시간 결과와 내보낸 결과의 일치성"):
 * 내보내기(파일로 굳히기)용 상자 — 화면의 상자와 **같은 약속**으로 돈다: 바퀴 처음에 읽는 값 = 앞 바퀴에 보낸 입력의 답(한 바퀴 늦음), 확인된 글만(안 본 글은 0 — 격리·확인 절차 그대로).
 * 다른 점은 둘: 답을 **기다렸다가** 다음 바퀴로 간다(화면은 답이 늦으면 앞 값을 한 번 더 씀) · 자기 스레드를 새로 띄워 글을 처음부터 돌린다(내보내기의 다른 상태 노드도 처음부터 시작).
 * 그래서 Date·Math.random을 안 쓰는 글이면 같은 입력 줄에 같은 값 줄이 나온다(시험이 화면용 손잡이와 값 하나하나 견줌).
 */
export interface JsOfflineReport { used: string[]; blocked: string[]; failed: { id: string; why: string }[] }
export class JsBoxOffline {
  private worker: WorkerLike | null = null; private dead: string | null = null
  private gen = 0; private seq = 0
  private slots = new Map<string, { source: string; gen: number; ok: boolean; halted: boolean }>()
  private last = new Map<string, number>(); private inputs = new Map<string, { source: string; x: number; t: number; dt: number }>()
  private blocked = new Set<string>(); private failed = new Map<string, string>(); private used = new Set<string>()
  private wait: { match: (d: { type?: unknown; id?: unknown; gen?: unknown; seq?: unknown }) => boolean; done: (d: unknown) => void } | null = null
  private make: () => WorkerLike; private isApproved: (source: string) => boolean; private stallMs: number
  constructor(make: () => WorkerLike, isApproved: (source: string) => boolean, stallMs = JS_BOX_STALL_MS) { this.make = make; this.isApproved = isApproved; this.stallMs = stallMs }
  private closed = false; private chain: Promise<void> = Promise.resolve()
  /** 그 글이 **지금도** 확인돼 있을 때만 값을 준다(내보내는 도중에 사람이 다시 막으면 그 바퀴부터 0 — 이미 그려진 앞부분은 되돌리지 못함) */
  read(id: string, source: string): number { const s = this.slots.get(id); return s && s.source === source && s.ok && !s.halted && this.isApproved(source) ? this.last.get(id) ?? 0 : 0 }
  send(id: string, source: string, x: number, t: number, dt: number): void { this.inputs.set(id, { source, x, t, dt }) }
  private ask(m: unknown, match: (d: { type?: unknown; id?: unknown; gen?: unknown; seq?: unknown }) => boolean): Promise<unknown> {
    return new Promise((resolve) => {
      if (!this.worker || this.closed) { resolve(null); return }
      const timer = setTimeout(() => { if (this.wait?.done === done) this.wait = null; resolve(null) }, this.stallMs) // 어떤 경우에도 stallMs 뒤에는 끝난다(닫힘·덮어씀과 무관)
      const done = (d: unknown) => { clearTimeout(timer); resolve(d) }
      this.wait = { match, done }
      try { this.worker.postMessage(m) } catch { this.wait = null; clearTimeout(timer); resolve(null) }
    })
  }
  private kill(why: string, loading?: string) { this.dead = why; try { this.worker?.terminate() } catch { /* 이미 죽음 */ } this.worker = null; if (loading) this.failed.set(loading, why); for (const [id, s] of this.slots) if (s.ok && !s.halted) { s.halted = true; this.failed.set(id, why) } this.last.clear() }
  /** 한 바퀴의 끝: 이번 바퀴에 보낸 입력을 상자에 넘기고 답을 기다린다(다음 바퀴의 read가 그 답). 겹쳐 불려도 차례로 하나씩 */
  settle(): Promise<void> { const next = this.chain.then(() => this.settleOnce()).catch(() => { this.kill('상자 안에서 문제가 생겼어요') }); this.chain = next; return next }
  private async settleOnce(): Promise<void> {
    const inputs = this.inputs; this.inputs = new Map()
    if (this.dead || this.closed) return
    // 다시 막힌 글: 값을 지우고 더는 걸음을 보내지 않는다
    for (const [id, s] of this.slots) if (s.ok && !this.isApproved(s.source)) { s.ok = false; this.last.delete(id); this.used.delete(id); this.blocked.add(id) }
    const fresh = new Set<string>() // 이번 바퀴에 올린 글 — 화면과 같이 올린 바퀴에는 걸음을 보내지 않는다(첫 걸음은 다음 바퀴의 입력으로)
    for (const [id, v] of inputs) {
      const s = this.slots.get(id)
      if (s && s.source === v.source) continue
      fresh.add(id)
      this.last.delete(id); this.failed.delete(id)
      if (!this.isApproved(v.source)) { this.blocked.add(id); this.used.delete(id); this.slots.set(id, { source: v.source, gen: 0, ok: false, halted: false }); continue }
      this.blocked.delete(id)
      if (!s && [...this.slots.values()].filter((x) => x.ok).length >= JS_BOX.maxNodes) { this.failed.set(id, `자유 코드 노드는 한 번에 ${JS_BOX.maxNodes}개까지`); this.slots.set(id, { source: v.source, gen: 0, ok: false, halted: false }); continue }
      if (!this.worker) {
        try { const w = this.make(); this.worker = w; w.onmessage = (e) => { const d = e.data as { type?: unknown } | null; if (this.worker !== w || !d || typeof d !== 'object') return; if (d.type === 'failed') { this.wait?.done(null); this.wait = null; this.kill('상자를 올리지 못했어요', id); return } if (this.wait?.match(d)) { const w2 = this.wait; this.wait = null; w2.done(d) } }; w.onerror = () => { if (this.worker === w) { this.wait?.done(null); this.wait = null; this.kill('상자 스레드를 띄우지 못했어요', id) } } } catch { this.kill('상자 스레드를 띄우지 못했어요', id); return }
      }
      const gen = ++this.gen, slot = { source: v.source, gen, ok: false, halted: false }; this.slots.set(id, slot)
      const r = await this.ask({ type: 'load', id, gen, source: v.source }, (d) => d.type === 'loaded' && d.id === id && d.gen === gen) as { ok?: unknown; error?: unknown } | null
      if (this.dead || this.closed) return
      if (!r) { this.kill('상자가 답이 없어요', id); return }
      slot.ok = r.ok === true && this.isApproved(v.source) /* 기다리는 사이 다시 막혔으면 안 씀 */; if (r.ok === true && !slot.ok) { this.blocked.add(id); continue }
      if (!slot.ok) this.failed.set(id, typeof r.error === 'string' ? r.error.slice(0, 200) : '읽을 수 없어요'); else this.used.add(id)
    }
    const items: { id: string; gen: number; x: number; t: number; dt: number }[] = []
    for (const [id, v] of inputs) { const s = this.slots.get(id); if (s && s.ok && !s.halted && !fresh.has(id) && s.source === v.source && this.isApproved(s.source) && items.length < JS_BOX.maxNodes) items.push({ id, gen: s.gen, x: v.x, t: v.t, dt: v.dt }) }
    if (!items.length || !this.worker) return
    const seq = ++this.seq
    const r = await this.ask({ type: 'step', seq, items }, (d) => d.type === 'values' && d.seq === seq) as { items?: unknown } | null
    if (this.dead || this.closed) return
    if (!r || !Array.isArray(r.items)) { for (const it of items) this.failed.set(it.id, '답이 없어서 세웠어요'); this.kill('상자가 답이 없어요'); return }
    const asked = new Map(items.map((i) => [i.id, i.gen]))
    for (const it of (r.items as { id?: unknown; gen?: unknown; value?: unknown; error?: unknown; halted?: unknown }[]).slice(0, JS_BOX.maxNodes)) {
      if (!it || typeof it.id !== 'string' || asked.get(it.id) !== it.gen) continue
      asked.delete(it.id)
      const s = this.slots.get(it.id)
      if (!s || s.gen !== it.gen || !s.ok || !this.isApproved(s.source)) { this.last.delete(it.id); continue } // 기다리는 사이 글이 바뀌었거나 다시 막힘
      if (typeof it.value === 'number' && Number.isFinite(it.value)) this.last.set(it.id, Math.max(-JS_BOX.limit, Math.min(JS_BOX.limit, it.value)))
      else { // 던진 걸음은 그 걸음만 0이고 다음 걸음은 다시 돈다(화면과 같음) — 그 사실은 결과에 적는다. 세워진 것은 끝까지 0
        const why = typeof it.error === 'string' ? it.error.slice(0, 200) : '오류'
        this.last.set(it.id, 0); if (it.halted === true) { s.halted = true; this.failed.set(it.id, why) } else this.failed.set(it.id, `오류가 난 걸음은 0으로 — ${why}`)
      }
    }
    for (const id of asked.keys()) { this.last.set(id, 0); this.failed.set(id, '상자가 이 노드의 답을 주지 않아 0으로') } // 물었는데 답에 없는 것: 앞 값을 남기지 않는다
  }
  /** 끝난 때의 상태: used = 값이 들어간 노드(문제 없이) · blocked = 안 본(또는 도중에 다시 막힌) 글이라 0 · failed = 세워졌거나 오류가 난 걸음이 있음 */
  report(): JsOfflineReport { return { used: [...this.used].filter((id) => !this.failed.has(id) && !this.blocked.has(id)), blocked: [...this.blocked], failed: [...this.failed].map(([id, why]) => ({ id, why })) } }
  /** 닫기: 기다리던 답이 있으면 "답 없음"으로 풀어 주고(기다리던 쪽이 영영 멈추지 않게) 스레드를 끝낸다 */
  dispose() { this.closed = true; const w = this.wait; this.wait = null; w?.done(null); try { this.worker?.terminate() } catch { /* 이미 죽음 */ } this.worker = null; this.last.clear() }
}
