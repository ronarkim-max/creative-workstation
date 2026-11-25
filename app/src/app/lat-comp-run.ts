/**
 * LAT-COMP-01 실행기: 앱별 지연 보정 설정(사람이 직접 보고 고침) + 잰 표본 + 확인 왕복 재기.
 *  - 설정은 **이 컴퓨터의 것**(localStorage 'cw.latComp.v1') — ASSUMPTION LAT-COMP-STORE: 지연은 PC·장치·연결마다 달라 작품 파일에 넣지 않음(작품을 다른 PC에서 열면 그 PC 값).
 *    기본은 모두 끔(지금까지와 같이 제때 보냄).
 *  - 재기(사람이 단추로): TD = 그림 다리로 **아무것도 바꾸지 않는** 확인 요청(없는 자리 /cw_latency_probe 의 없는 값 — TD가 거절 답을 줌) 왕복 ·
 *    Max = 다리(7424) 쓰기 기록 읽기(stats) 왕복. 앱 안 Blender = 월드 시간 프레임 맞춤의 답(world-clock-run이 재생 중 넣음 — 따로 안 보냄).
 *    Pd(밖, FUDI) = 답이 없어 못 잼 → 직접 ms만.
 *  - 쓰는 곳: seq-out-run(시퀀서 출력)·world-clock-run(월드 시간 보내기)이 lead(app)를 물어 그만큼 미리 보냄.
 */
import { LAT_APPS, LatSampler, defaultLatSettings, leadFor, parseLatSettings, type LatApp, type LatMode, type LatSettings, type Lead } from '../loop/lat-comp.ts'

const KEY = 'cw.latComp.v1'
type Answer = { status: string; detail?: string }
type Conn = { tdSet?: (i: { path: string; par: string; value: number; confirm: true }) => Promise<Answer>; maxBridgeWrites?: (i: { action: 'stats' }) => Promise<Answer> }
const conn = (): Conn | undefined => (globalThis as unknown as { creativeConnections?: Conn }).creativeConnections
const ls = (): Storage | null => { try { return typeof localStorage === 'undefined' ? null : localStorage } catch { return null } }

/** 답이 왔다 = 왕복 하나(거절도 답 — 아무것도 안 바꾸는 요청이라 거절이 정상) */
const answered = (r: Answer) => r.status === 'applied' || r.status === 'rejected' || r.status === 'ok'

export interface ProbeResult { app: LatApp; ok: number; tried: number; note: string }

class LatCompRun {
  readonly sampler = new LatSampler()
  private settings: LatSettings = parseLatSettings(ls()?.getItem(KEY))
  private subs = new Set<() => void>()
  private ver = 0
  probing: LatApp | null = null
  lastProbe: Partial<Record<LatApp, string>> = {}
  now: () => number = () => performance.now()
  subscribe = (f: () => void) => { this.subs.add(f); return () => { this.subs.delete(f) } }
  version = () => this.ver
  private bump() { this.ver++; this.subs.forEach((f) => f()) }
  getSettings(): LatSettings { return this.settings }
  private save() { try { ls()?.setItem(KEY, JSON.stringify(this.settings)) } catch { /* 저장 못 해도 이번 실행에는 씀 */ } this.bump() }
  setMode(app: LatApp, mode: LatMode) { this.settings = { ...this.settings, [app]: { ...this.settings[app], mode: app === 'pd' && mode === 'measured' ? 'off' : mode } }; this.save() }
  setManual(app: LatApp, ms: number) { this.settings = parseLatSettings(JSON.stringify({ ...this.settings, [app]: { ...this.settings[app], manualMs: ms } })); this.save() }
  /** 시험·처음으로 */
  reset() { this.settings = defaultLatSettings(); this.sampler.clear(); this.lastProbe = {}; this.save() }
  record(app: LatApp, rttMs: number) { if (this.sampler.record(app, rttMs, this.now())) this.bump() }
  estimate(app: LatApp) { return this.sampler.estimate(app, this.now()) }
  lead(app: LatApp): Lead { return leadFor(app, this.settings[app], this.estimate(app)) }
  leads(): Record<LatApp, Lead> { return Object.fromEntries(LAT_APPS.map((a) => [a, this.lead(a)])) as Record<LatApp, Lead> }

  /** 확인 왕복 n번(앞뒤로 쉬며 — 길을 붐비게 하지 않음). 답이 안 오면 그만두고 그 이유를 그대로 */
  async probe(app: LatApp, n = 20, gapMs = 25): Promise<ProbeResult> {
    const c = conn()
    const one: (() => Promise<Answer>) | null = app === 'touchdesigner' && c?.tdSet ? () => c.tdSet!({ path: '/cw_latency_probe', par: 'cwLatencyProbe', value: 0, confirm: true })
      : app === 'max' && c?.maxBridgeWrites ? () => c.maxBridgeWrites!({ action: 'stats' }) : null
    if (!one) { const note = app === 'blender' ? '앱 안 Blender는 재생 중 월드 시간 프레임 답으로 저절로 잼' : app === 'pd' ? 'Pd(FUDI)는 답이 없어 잴 수 없음 — 직접 ms만' : '데스크톱 앱에서만 잴 수 있어요'; this.lastProbe = { ...this.lastProbe, [app]: note }; this.bump(); return { app, ok: 0, tried: 0, note } }
    this.probing = app; this.bump()
    let ok = 0, tried = 0, note = ''
    try {
      for (let i = 0; i < n; i++) {
        tried++
        const t0 = this.now()
        let r: Answer
        try { r = await one() } catch (e) { note = e instanceof Error ? e.message : String(e); break }
        const t1 = this.now()
        if (!answered(r)) { note = r.detail || r.status; break }
        this.sampler.record(app, t1 - t0, t1); ok++
        if (gapMs > 0) await new Promise((d) => setTimeout(d, gapMs))
      }
    } finally { this.probing = null }
    note = ok ? `${ok}/${tried}번 답 받음${note ? ` · 멈춘 까닭: ${note}` : ''}` : `답 없음(정확도 모름)${note ? ` — ${note}` : ''}`
    this.lastProbe = { ...this.lastProbe, [app]: note }; this.bump()
    return { app, ok, tried, note }
  }
}

export const latCompRun = new LatCompRun()
;(globalThis as unknown as { __cwLatComp?: unknown }).__cwLatComp = latCompRun
