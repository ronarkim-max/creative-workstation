/**
 * FX-12(D-C8 · C-24) 들은 그대로 남기기: 음악 처리기(cw-music)가 실제로 낸 **마스터 출력**을 조각으로 받아 WAV로.
 * 실시간 연결 값(3D 면적 → 소리 · TD → Pd · 시퀀서 → Pd · 손으로 보낸 Pd 값 · 재생 중 고친 값)이 들어간 그대로 — 오프라인 WAV 내보내기(같은 작품을 다시 계산)는
 * 그 값이 없어 다른 소리가 될 수 있다(그쪽은 그대로 두고 정직하게 표시).
 * 녹음 = 작품 출력(마이크·바깥 소리 아님 — 원본 오디오 저장 금지 결정 R3-Q1과 무관). 듣기 볼륨·듣기 보호 리미터(장치 앞) 앞의 소리.
 * 처리기 쪽 할당: 조각 버퍼(16384프레임 × 16)는 시작 메시지에서 만들고 메인이 받은 조각을 돌려줌 — 블록마다는 할당 없음(복사도 색인 반복).
 *   조각이 찰 때(48k에서 약 0.34초마다)와 멈출 때 메시지 하나(객체·전송 목록)는 만든다(검토 11-26: '할당 없음' 주장을 이만큼으로 고침).
 *   돌려받기 전에 다 쓰면 버린 프레임을 세어 알림.
 * 녹음 세션(검토 11-26): 세션마다 id·조각·타이머·완료 약속이 따로 — A를 멈춘 직후(끝 알림 전) B를 시작해도 A의 조각·끝 알림은 A로, B는 B로.
 *   끝 알림이 1.5초 안에 안 오면(처리기가 사라짐) 받은 데까지 — 그때는 버린 수를 모름(ended: 'timeout', 숫자를 덮지 않음).
 */
import { musicTransport } from './music-shared.ts'

export interface Recording { L: Float32Array; R: Float32Array; sampleRate: number; dropped: number; startFrame: number; ended: 'processor' | 'timeout'
  /** D3 Capture: 녹음 시작 때 작품 위치(박 — 처리기 플레이어 시계) · 무엇을 녹음했나(master = 들은 그대로 · mic = 마이크 DSP 전 입력) */ beat0?: number; source?: 'master' | 'mic' }
export interface RecTransport {
  recListener: ((d: Record<string, unknown>) => void) | null
  recPost(msg: Record<string, unknown>, transfer?: Transferable[]): void
  /** D3: 지금 처리기 녹음 칸을 쓰는 녹음기(들은 그대로 · 마이크 Capture — 칸이 하나라 서로 막음) */
  recOwner?: unknown
  readonly recordable: boolean
  readonly sampleRate: number
  readonly state: string
  subscribe(f: () => void): () => void
}
const CHUNK = 16384, POOL = 16
export const REC_END_WAIT_MS = 1500

interface Session { id: number; rate: number; chunks: [Float32Array, Float32Array][]; frames: number; done: ((r: Recording) => void) | null; timer: ReturnType<typeof setTimeout> | null; finished: boolean }

export class MusicRecorder {
  private seq = 0
  private sessions = new Map<number, Session>()
  private active: Session | null = null
  private unsub: (() => void) | null = null
  private listeners = new Set<() => void>()
  private view = { on: false, seconds: 0 }
  private t: RecTransport
  /** D3: source 'mic' = 처리기 둘째 입력(마이크 · DSP 전 — Capture) · guard = 시작을 막는 이유(있으면 'blocked' · blockedWhy) */
  private source: 'master' | 'mic'
  constructor(t: RecTransport = musicTransport, source: 'master' | 'mic' = 'master') { this.t = t; this.source = source }
  guard: (() => string | null) | null = null
  blockedWhy = ''
  subscribe = (f: () => void) => { this.listeners.add(f); return () => { this.listeners.delete(f) } }
  getView = () => this.view
  private set(v: Partial<typeof this.view>) { this.view = { ...this.view, ...v }; for (const f of this.listeners) f() }
  /** 녹음 시작(재생 중일 때만). 재생이 멈추면 저절로 멈추고 onStopped로 넘김 */
  start(onStopped: (r: Promise<Recording>) => void): 'started' | 'not-playing' | 'busy' | 'blocked' {
    if (this.view.on) return 'busy'
    if (!this.t.recordable) return 'not-playing'
    if (this.t.recListener && this.t.recOwner !== undefined && this.t.recOwner !== this) return 'busy' // D3: 처리기 녹음 칸은 하나 — 다른 녹음기(들은 그대로 ↔ Capture)가 쓰는 중이면 덮지 않음
    const why = this.guard?.() ?? null; this.blockedWhy = why ?? ''
    if (why) return 'blocked'
    const s: Session = { id: ++this.seq, rate: this.t.sampleRate, chunks: [], frames: 0, done: null, timer: null, finished: false }
    this.sessions.set(s.id, s); this.active = s
    this.t.recOwner = this
    this.t.recListener = (d) => this.onMsg(d) // 하나의 받는 쪽이 id로 세션을 고름(끝나지 않은 앞 세션도 그대로 받음)
    this.t.recPost({ kind: 'rec-start', id: s.id, size: CHUNK, pool: POOL, source: this.source })
    this.set({ on: true, seconds: 0 })
    this.unsub = this.t.subscribe(() => { if (this.t.state !== 'playing' && this.view.on) onStopped(this.stop()) })
    return 'started'
  }
  private onMsg(d: Record<string, unknown>) {
    const s = typeof d.id === 'number' ? this.sessions.get(d.id) : undefined
    if (!s || s.finished) return
    if (d.kind === 'rec') {
      const L = d.L as Float32Array, R = d.R as Float32Array, n = d.n as number
      s.chunks.push([L.slice(0, n), R.slice(0, n)]); s.frames += n
      if (n === L.length && this.active === s) this.t.recPost({ kind: 'rec-buf', id: s.id, L, R }, [L.buffer, R.buffer]) // 다 쓴 조각은 그 세션에 돌려줌(처리기가 다시 씀)
      if (this.active === s) { const sec = Math.floor((s.frames / s.rate) * 10) / 10; if (sec !== this.view.seconds) this.set({ seconds: sec }) }
    } else if (d.kind === 'rec-end') this.finish(s, { sampleRate: (d.sampleRate as number) || s.rate, dropped: (d.dropped as number) || 0, startFrame: (d.start as number) || 0, ended: 'processor', ...(typeof d.beat0 === 'number' ? { beat0: d.beat0 } : {}), source: d.source === 'mic' ? 'mic' : 'master' })
  }
  private finish(s: Session, o: Omit<Recording, 'L' | 'R'>) {
    if (s.finished) return
    s.finished = true
    if (s.timer) clearTimeout(s.timer)
    const L = new Float32Array(s.frames), R = new Float32Array(s.frames)
    let k = 0; for (const [a, b] of s.chunks) { L.set(a, k); R.set(b, k); k += a.length }
    s.chunks = []
    this.sessions.delete(s.id)
    if (!this.sessions.size && this.t.recListener && this.t.recOwner === this) { this.t.recListener = null; this.t.recOwner = undefined }
    s.done?.({ L, R, ...o }); s.done = null
  }
  /** 멈추고 녹음한 것을 받음(처리기가 남은 조각과 끝 알림을 보낸 뒤) */
  stop(): Promise<Recording> {
    this.unsub?.(); this.unsub = null
    const s = this.active
    if (!s) return Promise.resolve({ L: new Float32Array(0), R: new Float32Array(0), sampleRate: this.t.sampleRate, dropped: 0, startFrame: 0, ended: 'processor' })
    this.active = null
    const p = new Promise<Recording>((resolve) => { s.done = resolve })
    this.t.recPost({ kind: 'rec-stop', id: s.id }); this.set({ on: false })
    // 처리기가 사라졌으면(장치 닫힘) 끝 알림이 안 옴 — 이 세션만, 받은 데까지(버린 수는 모름)
    s.timer = setTimeout(() => this.finish(s, { sampleRate: s.rate, /* 세션을 시작할 때의 장치(검토 2차) */ dropped: 0, startFrame: 0, ended: 'timeout' }), REC_END_WAIT_MS)
    return p
  }
}
export const musicRecorder = new MusicRecorder()
