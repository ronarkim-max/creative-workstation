/**
 * SOAK-01 장시간 구동 기록기(화면 없음 · 새 UX 없음 — 시험·진단 손잡이). 가이드 P0-04 "장시간 구동하며 병목 측정 · 메모리 누수·오디오 끊김·UI 멈춤".
 * 일정 간격마다 JS 힙 · DOM 노드 수 · 긴 일(long task) · 프레임 시간 · 오디오 엔진 놓침(처리기 보고) · 오디오 시계 비율 · 월드 시계(재생·박)를 표본으로 → loop/soak-analyze.ts가 판정.
 * 켜는 길 둘:
 *  - 시험(VM e2e): `globalThis.__cwSoak.start({ minutes, intervalS })` → `await __cwSoak.done()` → 결과 JSON.
 *  - 데스크톱 설치본(PC 긴 판): 앱을 켤 때 환경 변수 CW_SOAK(JSON) → desktop/soak-log.cjs가 설정을 넘김 → 여기서 delayS 뒤 시작(play면 월드 시계 재생),
 *    표본·결과를 데스크톱이 문서\Creative-Workstation\logs\soak-*.jsonl/.json에 씀. CW_SOAK가 없으면 아무 일도 안 함.
 * 강제 GC: `gc()`가 열려 있으면(시험 브라우저 --js-flags=--expose-gc · 데스크톱은 CW_SOAK일 때만 main이 켬) 표본 직전에 불러 GC 뒤 힙을 잼 — 그 시간의 긴 일은 셈에서 뺌.
 */
import { analyzeSoak, frameStats, longOutside, soakTable, type SoakConfig, type SoakResult, type SoakSample } from '../loop/soak-analyze.ts'
import { worldClock } from '../loop/world-clock.ts'
import { musicTransport } from './music-shared.ts'

export type { SoakConfig }

type Status = 'idle' | 'waiting' | 'running' | 'done'
interface SoakSink { soakWrite?(x: object): Promise<{ appMem?: number | null } | unknown>; soakConfig?(): Promise<SoakConfig | null> }

const G = globalThis as unknown as { gc?: () => void; document?: Document; performance: Performance & { memory?: { usedJSHeapSize: number } }; requestAnimationFrame?: (f: (t: number) => void) => number; cancelAnimationFrame?: (h: number) => void; PerformanceObserver?: typeof PerformanceObserver; creativeConnections?: SoakSink }

class SoakRun {
  status: Status = 'idle'
  cfg: SoakConfig | null = null
  samples: SoakSample[] = []
  result: (SoakResult & { label: string; table: string; startedAt: string; userAgent: string }) | null = null
  private t0 = 0; private timer: ReturnType<typeof setInterval> | null = null; private endTimer: ReturnType<typeof setTimeout> | null = null
  private raf: number | null = null; private lastFrame = 0; private deltas: number[] = []
  private tasks: { s: number; d: number }[] = []; private gcWin: [number, number][] = []; private obs: PerformanceObserver | null = null
  private lastAudio: { frame: number; at: number } | null = null
  private wraps = 0; private lastBeat: number | null = null; private unsubWorld: (() => void) | null = null
  private startedPlay = false; private sink: SoakSink | null = null
  private waiters: ((r: SoakRun['result']) => void)[] = []

  start(cfg: SoakConfig, sink: SoakSink | null = null): void {
    if (this.status === 'running' || this.status === 'waiting') return
    const minutes = Math.min(240, Math.max(0.05, Number(cfg.minutes) || 1)), intervalS = Math.min(60, Math.max(0.5, Number(cfg.intervalS) || 5))
    this.cfg = { ...cfg, minutes, intervalS }; this.sink = sink; this.samples = []; this.result = null; this.status = 'running'
    this.t0 = G.performance.now(); this.tasks = []; this.gcWin = []; this.deltas = []; this.lastAudio = null; this.startedPlay = false
    this.wraps = 0; this.lastBeat = null
    // 되풀이 셈: 월드 시계가 바뀔 때마다(재생 중 약 33 ms) — 재생 중 박이 뒤로 가면 한 번(표본 간격과 무관)
    this.unsubWorld = worldClock.subscribe(() => { const w = worldClock.get(); if (w.playing && this.lastBeat !== null && w.positionBeats < this.lastBeat - 1e-6) this.wraps++; this.lastBeat = w.playing ? w.positionBeats : null })
    if (cfg.play && !worldClock.get().playing) { worldClock.play(); this.startedPlay = true }
    try { this.obs = G.PerformanceObserver ? new G.PerformanceObserver((l) => { for (const e of l.getEntries()) this.tasks.push({ s: e.startTime, d: e.duration }) }) : null; this.obs?.observe({ type: 'longtask', buffered: false } as PerformanceObserverInit) } catch { this.obs = null }
    const frame = (t: number) => { if (this.lastFrame) this.deltas.push(t - this.lastFrame); this.lastFrame = t; this.raf = G.requestAnimationFrame?.(frame) ?? null }
    this.lastFrame = 0; this.raf = G.requestAnimationFrame?.(frame) ?? null
    void this.sink?.soakWrite?.({ kind: 'start', cfg: this.cfg, gc: !!G.gc, precise: this.precise(), userAgent: navigator.userAgent }).catch(() => undefined)
    this.sample()
    this.timer = setInterval(() => this.sample(), intervalS * 1000)
    this.endTimer = setTimeout(() => this.stop('time'), minutes * 60000 + 50)
  }
  /** 정밀한 힙 값인가(크롬 기본은 큰 단위로 뭉갬) — 1 MB 단위로 딱 떨어지면 아님으로 봄 */
  private precise(): boolean { const h = G.performance.memory?.usedJSHeapSize; return typeof h === 'number' && h % (1 << 20) !== 0 }
  private sample(): void {
    const now = G.performance.now()
    if (G.gc) { const a = G.performance.now(); try { G.gc() } catch { /* 없음 */ } this.gcWin.push([a, G.performance.now() + 5]) }
    const heap = G.performance.memory?.usedJSHeapSize ?? null
    const dom = G.document ? G.document.getElementsByTagName('*').length : 0
    const tasks = this.tasks; this.tasks = []
    const long = longOutside(tasks, this.gcWin); this.gcWin = this.gcWin.slice(-1)
    const fr = frameStats(this.deltas); this.deltas = []
    const h = musicTransport.health().load, rep = musicTransport.report, sr = musicTransport.ctx?.sampleRate ?? 48000
    let audioRate: number | null = null
    if (rep && musicTransport.state === 'playing') {
      // 처리기 보고는 띄엄띄엄 옴 — 간격 절반보다 짧은 창(끝 표본 등)은 비율이 흔들려서 안 셈
      if (this.lastAudio && now - this.lastAudio.at >= (this.cfg?.intervalS ?? 5) * 500) audioRate = Math.round(((rep.frame - this.lastAudio.frame) / sr) / ((now - this.lastAudio.at) / 1000) * 1000) / 1000
      if (!this.lastAudio || audioRate !== null) this.lastAudio = { frame: rep.frame, at: now }
    } else this.lastAudio = null
    const w = worldClock.get()
    const s: SoakSample = { t: Math.round((now - this.t0)) / 1000, heap, dom, ...long, ...fr, audio: { missed: h.missed, late: h.late, overflow: h.overflow, jumps: h.jumps }, audioRate, playing: w.playing, beat: Math.round(w.positionBeats * 1000) / 1000, wraps: this.wraps, visible: G.document ? G.document.visibilityState === 'visible' : true }
    this.samples.push(s)
    // 데스크톱은 답에 앱 프로세스 전체 작업 메모리를 실어 줌 → 같은 표본에 넣어 판정(JS 힙 밖 — GPU·오디오·일꾼 — 누수도 봄)
    void this.sink?.soakWrite?.({ kind: 'sample', sample: s }).then((r) => { const m = (r as { appMem?: unknown } | null)?.appMem; if (typeof m === 'number') s.appMem = m }).catch(() => undefined)
  }
  stop(why = 'stop'): SoakRun['result'] {
    if (this.status !== 'running') return this.result
    this.sample()
    if (this.timer) clearInterval(this.timer); if (this.endTimer) clearTimeout(this.endTimer); this.timer = this.endTimer = null
    if (this.raf !== null) G.cancelAnimationFrame?.(this.raf); this.raf = null
    this.obs?.disconnect(); this.obs = null; this.unsubWorld?.(); this.unsubWorld = null
    if (this.startedPlay && worldClock.get().playing) worldClock.stop()
    const cfg = this.cfg!
    const r = analyzeSoak(this.samples, { limits: cfg.limits, gc: !!G.gc, precise: this.precise(), intervalS: cfg.intervalS })
    this.result = { ...r, label: cfg.label ?? 'soak', table: soakTable(r), startedAt: new Date(Date.now() - r.minutes * 60000).toISOString(), userAgent: navigator.userAgent }
    this.status = 'done'
    void this.sink?.soakWrite?.({ kind: 'end', why, result: this.result }).catch(() => undefined)
    this.waiters.splice(0).forEach((f) => f(this.result))
    return this.result
  }
  done(): Promise<SoakRun['result']> { return this.status === 'done' || this.status === 'idle' ? Promise.resolve(this.result) : new Promise((f) => this.waiters.push(f)) }
  /** 데스크톱: CW_SOAK가 있으면 delayS 뒤 시작(그 사이 사람·에이전트가 작품을 열고 결과 화면으로) */
  boot(w: unknown = globalThis): void {
    const c = (w as { creativeConnections?: SoakSink }).creativeConnections
    void c?.soakConfig?.().then((cfg) => {
      if (!cfg) return
      this.status = 'waiting'
      setTimeout(() => { this.status = 'idle'; this.start(cfg, c) }, Math.max(0, (cfg.delayS ?? 30) * 1000))
    }).catch(() => undefined)
  }
}

export const soakRun = new SoakRun()
;(globalThis as unknown as { __cwSoak?: unknown }).__cwSoak = soakRun
if (typeof window !== 'undefined') soakRun.boot(window)
