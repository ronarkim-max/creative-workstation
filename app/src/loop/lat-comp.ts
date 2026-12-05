/**
 * LAT-COMP-01(사용자 가이드 CORE_REMAINING_DEV_GUIDE_20261125 P0-02 "프로그램별 지연 자동 측정 및 보정") — 앱별 지연을 재고, 잰 값(또는 사람이 정한 ms)만큼
 * 시퀀서 출력·월드 시간을 **미리** 보낸다. 이 파일은 계산만(시각을 만들지 않음 — 표본은 실제로 잰 곳이 넣음).
 *  - 측정: 확인 왕복(보냄 → 그 앱이 답함) 시간 RTT의 표본 → p50/p95/지터(latency-events.ts stats 그대로). 한쪽 지연 = RTT/2 로 **추정**(가는 길·오는 길이
 *    같다고 봄 — NTP와 같은 가정 · 오차 한계 ±RTT/2). 실제 받는 길(UDP 7401·7405·FUDI)과 재는 길(다리 TCP·IPC)이 다를 수 있음 — 글에 그대로 적음.
 *  - 보정 방식(앱마다 따로): 끔(기본 — 지금까지와 같음) · 잰 값(p50 한쪽 지연) · 직접(사람이 정한 ms — 음수 = 일부러 늦게).
 *    '잰 값'인데 표본이 없거나 낡았으면 앞당기지 않고 "정확도 모름" — 지어낸 값으로 앞당기지 않음.
 */
import { stats, type Stats } from './latency-events.ts'
import { beatsToSeconds, secondsToBeats, type WorldState } from './world-clock.ts'
import type { TempoPoint } from '../model/types.ts'
import { bpmAt } from '../model/timeline.ts'

export type LatApp = 'touchdesigner' | 'max' | 'blender' | 'pd'
export const LAT_APPS: readonly LatApp[] = ['touchdesigner', 'max', 'blender', 'pd']
export const LAT_LABEL: Record<LatApp, string> = { touchdesigner: 'TouchDesigner', max: 'Max', blender: '앱 안 Blender', pd: 'Pure Data(밖)' }
/** 무엇으로 재는가(글에 그대로 — 받는 길과 다름을 숨기지 않음) */
export const LAT_VIA: Record<LatApp, string> = {
  touchdesigner: 'TD 그림 다리(TCP)로 쓰지 않는 확인 요청 → TD 답 — 받는 길 UDP 7401과 다름',
  max: 'Max 다리(7424)로 쓰기 기록 읽기 → Max 답 — 받는 길 UDP 7405와 다름',
  blender: '월드 시간 보냄 → 사이드카가 장면 프레임을 맞추고 답(평가 포함)',
  pd: '확인 왕복 길이 없음(FUDI는 답이 없음) — 직접 ms만',
}
export type LatMode = 'off' | 'measured' | 'manual'
export interface LatSetting { mode: LatMode; manualMs: number }
export type LatSettings = Record<LatApp, LatSetting>
export const LEAD_MIN_MS = -1000, LEAD_MAX_MS = 1000
/** 표본이 이보다 오래되면 낡음(다시 재야 함) */
export const LAT_VALID_MS = 120_000
export const LAT_MIN_SAMPLES = 5
export const LAT_KEEP = 128

export const defaultLatSettings = (): LatSettings => ({ touchdesigner: { mode: 'off', manualMs: 0 }, max: { mode: 'off', manualMs: 0 }, blender: { mode: 'off', manualMs: 0 }, pd: { mode: 'off', manualMs: 0 } })
const clampLead = (ms: number) => Math.min(LEAD_MAX_MS, Math.max(LEAD_MIN_MS, Number.isFinite(ms) ? ms : 0))

/** 저장된 글(JSON) → 설정. 모르는 값·범위 밖은 기본/끝값으로(깨진 저장이 보정을 몰래 켜지 않게) */
export function parseLatSettings(text: string | null | undefined): LatSettings {
  const out = defaultLatSettings()
  if (!text) return out
  let j: unknown
  try { j = JSON.parse(text) } catch { return out }
  if (!j || typeof j !== 'object') return out
  for (const app of LAT_APPS) {
    const s = (j as Record<string, unknown>)[app] as Partial<LatSetting> | undefined
    if (!s || typeof s !== 'object') continue
    const mode: LatMode = s.mode === 'measured' || s.mode === 'manual' ? s.mode : 'off'
    out[app] = { mode: app === 'pd' && mode === 'measured' ? 'off' : mode, manualMs: typeof s.manualMs === 'number' ? Math.round(clampLead(s.manualMs) * 10) / 10 : 0 }
  }
  return out
}

export interface LatEstimate { app: LatApp; n: number; rtt: Stats; oneWayP50: number; oneWayP95: number; errMs: number; ageMs: number }
interface Sample { ms: number; at: number }

/** 앱별 왕복 표본 — 최근 LAT_KEEP개 */
export class LatSampler {
  private xs = new Map<LatApp, Sample[]>()
  record(app: LatApp, rttMs: number, at: number): boolean {
    if (!Number.isFinite(rttMs) || rttMs < 0 || rttMs > 30_000) return false
    const l = this.xs.get(app) ?? []
    l.push({ ms: rttMs, at }); if (l.length > LAT_KEEP) l.shift()
    this.xs.set(app, l); return true
  }
  clear(app?: LatApp) { if (app) this.xs.delete(app); else this.xs.clear() }
  count(app: LatApp) { return this.xs.get(app)?.length ?? 0 }
  /** 새 표본(LAT_VALID_MS 안)이 LAT_MIN_SAMPLES개 이상일 때만 — 아니면 null(모름) */
  estimate(app: LatApp, now: number): LatEstimate | null {
    const fresh = (this.xs.get(app) ?? []).filter((s) => now - s.at <= LAT_VALID_MS)
    if (fresh.length < LAT_MIN_SAMPLES) return null
    const rtt = stats(fresh.map((s) => s.ms))
    return { app, n: fresh.length, rtt, oneWayP50: rtt.p50! / 2, oneWayP95: rtt.p95! / 2, errMs: rtt.p95! / 2, ageMs: now - fresh[fresh.length - 1]!.at }
  }
}

export type LeadBasis = 'off' | 'manual' | 'measured' | 'unknown'
export interface Lead { ms: number; basis: LeadBasis; text: string }

/** 지금 이 앱에 몇 ms 미리 보낼지(+ = 앞당김 · − = 일부러 늦게) */
export function leadFor(app: LatApp, s: LatSetting, est: LatEstimate | null): Lead {
  if (s.mode === 'off') return { ms: 0, basis: 'off', text: '보정 끔(제때 보냄)' }
  if (s.mode === 'manual') { const ms = clampLead(s.manualMs); return { ms, basis: 'manual', text: ms === 0 ? '직접 0 ms' : `직접 ${ms > 0 ? `${ms} ms 앞당김` : `${-ms} ms 늦춤`}` } }
  if (app === 'pd' || !est) return { ms: 0, basis: 'unknown', text: app === 'pd' ? '잴 길 없음 — 앞당기지 않음(정확도 모름)' : '잰 값 없음·낡음 — 앞당기지 않음(정확도 모름)' }
  const ms = Math.round(clampLead(est.oneWayP50) * 10) / 10
  return { ms, basis: 'measured', text: `잰 값 ${ms} ms 앞당김(추정 ±${est.errMs.toFixed(1)} ms · 표본 ${est.n})` }
}

/** 사람이 읽는 잰 값 한 줄 */
export function estimateText(e: LatEstimate | null): string {
  if (!e) return '잰 값 없음(정확도 모름)'
  const f = (x: number | null) => (x === null ? '?' : x.toFixed(1))
  return `왕복 p50 ${f(e.rtt.p50)} · p95 ${f(e.rtt.p95)} · 지터 ${f(e.rtt.jitter)} ms(표본 ${e.n}) → 한쪽 추정 ${e.oneWayP50.toFixed(1)} ms`
}

/** 시퀀서 틱으로: ms → 틱(템포 하나 · 3840/박) */
export const leadTicks = (ms: number, bpm: number, ppq = 3840): number => (ms / 60000) * bpm * ppq

/**
 * 월드 시간을 ms만큼 앞(또는 뒤)으로: 재생 중일 때만(멈춰 있으면 그대로 — 시간이 안 감). 템포 지도대로 박을 다시 셈 · 반복 구간을 넘으면 처음 쪽으로 감음.
 */
export function aheadWorld(w: WorldState, tempo: readonly TempoPoint[], ms: number): WorldState {
  if (!w.playing || !ms) return w
  const sec = Math.max(0, w.positionSeconds + ms / 1000)
  const beat = secondsToBeats(tempo, sec), lp = w.loop
  if (lp && lp.lengthBeats > 0 && ms > 0 && w.positionBeats < lp.startBeat + lp.lengthBeats && beat >= lp.startBeat + lp.lengthBeats) {
    const b = lp.startBeat + ((beat - lp.startBeat) % lp.lengthBeats)
    return { ...w, positionBeats: b, positionSeconds: beatsToSeconds(tempo, b), bpm: bpmAt(tempo, b) }
  }
  return { ...w, positionBeats: beat, positionSeconds: sec, bpm: bpmAt(tempo, beat) }
}
