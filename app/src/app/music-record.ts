/**
 * FX-12(D-C8 · C-24) 들은 그대로 남기기: 음악 처리기(cw-music)가 실제로 낸 **마스터 출력**을 조각으로 받아 WAV로.
 * 실시간 연결 값(3D 면적 → 소리 · TD → Pd · 시퀀서 → Pd · 손으로 보낸 Pd 값 · 재생 중 고친 값)이 들어간 그대로 — 오프라인 WAV 내보내기(같은 작품을 다시 계산)는
 * 그 값이 없어 다른 소리가 될 수 있다(그쪽은 그대로 두고 정직하게 표시).
 * 녹음 = 작품 출력(마이크·바깥 소리 아님 — 원본 오디오 저장 금지 결정 R3-Q1과 무관). 듣기 볼륨·듣기 보호 리미터(장치 앞) 앞의 소리.
 * 처리기는 소리 그리기 중 할당하지 않음: 조각 버퍼(16384프레임 × 16)를 시작 메시지에서 만들고, 메인이 받은 조각을 돌려줌. 돌려받기 전에 다 쓰면 버린 프레임을 세어 알림.
 */
import { musicTransport } from './music-shared.ts'

export interface Recording { L: Float32Array; R: Float32Array; sampleRate: number; dropped: number; startFrame: number }
const CHUNK = 16384, POOL = 16

class MusicRecorder {
  private id = 0
  private chunks: [Float32Array, Float32Array][] = []
  private frames = 0
  private done: ((r: Recording) => void) | null = null
  private unsub: (() => void) | null = null
  private listeners = new Set<() => void>()
  private view = { on: false, seconds: 0 }
  subscribe = (f: () => void) => { this.listeners.add(f); return () => { this.listeners.delete(f) } }
  getView = () => this.view
  private set(v: Partial<typeof this.view>) { this.view = { ...this.view, ...v }; for (const f of this.listeners) f() }
  /** 녹음 시작(재생 중일 때만). 재생이 멈추면 저절로 멈추고 onStopped로 넘김 */
  start(onStopped: (r: Promise<Recording>) => void): 'started' | 'not-playing' | 'busy' {
    if (this.view.on) return 'busy'
    if (!musicTransport.recordable) return 'not-playing'
    const id = ++this.id
    this.chunks = []; this.frames = 0
    musicTransport.recListener = (d) => this.onMsg(id, d)
    musicTransport.recPost({ kind: 'rec-start', id, size: CHUNK, pool: POOL })
    this.set({ on: true, seconds: 0 })
    this.unsub = musicTransport.subscribe(() => { if (musicTransport.state !== 'playing' && this.view.on) onStopped(this.stop()) })
    return 'started'
  }
  private onMsg(id: number, d: Record<string, unknown>) {
    if (d.id !== id) return
    if (d.kind === 'rec') {
      const L = d.L as Float32Array, R = d.R as Float32Array, n = d.n as number
      this.chunks.push([L.slice(0, n), R.slice(0, n)]); this.frames += n
      if (n === L.length) musicTransport.recPost({ kind: 'rec-buf', L, R }, [L.buffer, R.buffer]) // 다 쓴 조각은 돌려줌(처리기가 다시 씀)
      const s = Math.floor((this.frames / musicTransport.sampleRate) * 10) / 10
      if (s !== this.view.seconds) this.set({ seconds: s })
    } else if (d.kind === 'rec-end') {
      const L = new Float32Array(this.frames), R = new Float32Array(this.frames)
      let o = 0; for (const [a, b] of this.chunks) { L.set(a, o); R.set(b, o); o += a.length }
      this.chunks = []
      const r: Recording = { L, R, sampleRate: (d.sampleRate as number) || musicTransport.sampleRate, dropped: (d.dropped as number) || 0, startFrame: (d.start as number) || 0 }
      musicTransport.recListener = null
      this.done?.(r); this.done = null
    }
  }
  /** 멈추고 녹음한 것을 받음(처리기가 남은 조각과 끝 알림을 보낸 뒤) */
  stop(): Promise<Recording> {
    this.unsub?.(); this.unsub = null
    const p = new Promise<Recording>((resolve) => { this.done = resolve })
    if (this.view.on) { musicTransport.recPost({ kind: 'rec-stop' }); this.set({ on: false }) }
    // 처리기가 사라졌으면(장치 닫힘) 끝 알림이 안 옴 — 받은 데까지
    setTimeout(() => { if (this.done) this.onMsg(this.id, { kind: 'rec-end', id: this.id, dropped: -1, sampleRate: musicTransport.sampleRate }) }, 1500)
    return p
  }
}
export const musicRecorder = new MusicRecorder()
