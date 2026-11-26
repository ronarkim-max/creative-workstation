/**
 * PD-OUT-01 (사용자 11-25 15:05 FIX-OR-FEATURE-01 "코드로 해결"): 앱 안 Pd 패치의 [s cw_out_<이름>] 값을 TD·Blender·Max로 보내는 길.
 * 새 엔진·새 화면 없음 — 기존 잇기(routes · Pd → Blender)와 그물(mesh · Pd 받기 → TD 값·Max 상자·Blender 값)의 **원천**으로 낀다.
 *
 *  - 값이 오는 길: 음악 처리기(소리 스레드)가 이미 보고(report)마다 내놓는 trackOut(트랙 id → 'cw_out_이름' → 값 — pd-kernel outputs).
 *    여기는 그 보고를 **메인 스레드에서만** 받아 마지막 값을 쥔다(소리 스레드는 바꾸지 않음). Pd는 값이 바뀔 때만 보내므로 오래된 값도 그대로 지금 값.
 *  - 정직: 재생이 멈추면(보고가 끊김) 값을 지운다 — 남은 값으로 움직이는 척하지 않음. 트랙이 지워졌거나 패치에 그 [s]가 없으면 '원천 없음'.
 *  - 경로: '/pd/<트랙 id>'(잇기·외부 값의 경로 규칙 '/…' 그대로) · 이름은 패치 글의 cw_out_<이름> 그대로.
 */
import type { Project } from '../model/types.ts'
import { PD_OUT_PREFIX, pdSourcePath, pdTrackOfPath } from '../model/links.ts'
import { ObservedRange } from './routes.ts'
import { fudiStatements } from '../model/music-pd.ts'

/** 패치 글의 [s cw_out_…] 이름(글 차례 · 같은 이름은 한 번). 처리기(pd-kernel hear)가 듣는 것과 같은 모양만 — [s 이름] 한 단어 */
export function pdSendNames(patch: string): string[] {
  const out: string[] = []
  for (const st of fudiStatements(patch)) {
    const w = st.split(/\s+/)
    if (w[0] === 'obj' && w.length === 5 && (w[3] === 's' || w[3] === 'send') && /^cw_out_[A-Za-z0-9_]+$/.test(w[4]!) && !out.includes(w[4]!)) out.push(w[4]!)
  }
  return out
}

export interface PdSource { trackId: string; trackName: string; path: string; chans: string[] }
/** 작품의 Pd 트랙마다 [s cw_out_…] 원천(없는 트랙은 뺌) */
export function pdSources(p: Project): PdSource[] {
  return (p.music?.tracks ?? []).flatMap((t) => { const chans = t.pd ? pdSendNames(t.pd.patch) : []; return chans.length ? [{ trackId: t.id, trackName: t.name, path: pdSourcePath(t.id), chans }] : [] })
}
export type PdSourceState = 'ok' | 'no-track' | 'no-send'
/** 원천이 지금 작품에 있나(트랙 · 그 트랙 패치의 [s 이름]) */
export function pdSourceState(p: Project | undefined, path: string, chan: string): PdSourceState {
  const id = pdTrackOfPath(path), t = id ? p?.music?.tracks.find((x) => x.id === id) : undefined
  if (!t?.pd) return 'no-track'
  return pdSendNames(t.pd.patch).includes(chan) ? 'ok' : 'no-send'
}
export const pdSourceWhy = (s: PdSourceState, chan: string) => s === 'no-track' ? '원천 없음 — 그 Pd 트랙이 작품에 없어요' : s === 'no-send' ? `원천 없음 — Pd 패치에 [s ${chan}]가 없어요` : ''
export const pdLabel = (chan: string) => (chan.startsWith(PD_OUT_PREFIX) ? chan.slice(PD_OUT_PREFIX.length) : chan)

/** RUE P1-msg: Pd → 앱 사건(처리기 보고 trackOut[트랙]['@ev'] — pd-msg.ts PdEvent 꼴). 연속 값(values)과 따로: 시각(엔진 프레임)·순번 차례로 쌓음 */
export interface PdOutEvent { seq: number; frame: number; name: string; sel: string; atoms: (number | string)[]; more?: number }
/** 트랙마다 메인이 쥐는 최근 사건 수(그보다 오래된 것은 밀려남 — evicted로 셈). 소리 스레드 쪽 손실(drop)과 따로 셈 */
export const PD_OUT_EV_KEEP = 512
const evLog = new Map<string, { list: PdOutEvent[]; drop: number; evicted: number }>()
const okEv = (e: unknown): e is PdOutEvent => !!e && typeof e === 'object' && typeof (e as PdOutEvent).seq === 'number' && typeof (e as PdOutEvent).frame === 'number' && typeof (e as PdOutEvent).name === 'string' && typeof (e as PdOutEvent).sel === 'string' && Array.isArray((e as PdOutEvent).atoms)
const key = (path: string, chan: string) => `${path}\u0000${chan}`
const values = new Map<string, { value: number; at: number }>()
const observed = new Map<string, ObservedRange>()
const subs = new Set<() => void>()
let version = 0
const bump = () => { version++; subs.forEach((f) => f()) }

/** 메인 스레드의 Pd 값 장부(보고마다 갱신) */
export const pdOut = {
  /** 처리기 보고의 trackOut — 숫자는 연속 값(바뀐 것만 알림) · '@ev'는 사건(RUE P1-msg) */
  receive(trackOut: unknown, at = Date.now()) {
    if (!trackOut || typeof trackOut !== 'object') return
    let changed = false
    for (const [tid, names] of Object.entries(trackOut as Record<string, unknown>)) {
      if (!names || typeof names !== 'object') continue
      for (const [chan, v] of Object.entries(names as Record<string, unknown>)) {
        if (chan === '@ev' && v && typeof v === 'object') { // RUE P1-msg 사건: 잃지 않고 차례대로(메인에서는 최근 PD_OUT_EV_KEEP개)
          const path = pdSourcePath(tid), log = evLog.get(path) ?? { list: [], drop: 0, evicted: 0 }; evLog.set(path, log)
          const E = v as { ev?: unknown; drop?: unknown }
          if (typeof E.drop === 'number' && E.drop > 0) { log.drop += E.drop; changed = true }
          if (Array.isArray(E.ev)) for (const e of E.ev) if (okEv(e) && e.name.startsWith(PD_OUT_PREFIX)) { log.list.push(e); changed = true }
          if (log.list.length > PD_OUT_EV_KEEP) { const k = log.list.length - PD_OUT_EV_KEEP; log.list.splice(0, k); log.evicted += k }
          continue
        }
        if (typeof v !== 'number' || !Number.isFinite(v) || !chan.startsWith(PD_OUT_PREFIX)) continue
        const k = key(pdSourcePath(tid), chan), prev = values.get(k)
        values.set(k, { value: v, at })
        const o = observed.get(k) ?? new ObservedRange(); o.add(v); observed.set(k, o)
        if (!prev || prev.value !== v) changed = true
      }
    }
    if (changed) bump()
  },
  get(path: string, chan: string) { return values.get(key(path, chan)) ?? null },
  /** RUE P1-msg: 그 트랙(경로)의 사건 중 seq가 since보다 큰 것(차례대로) · chan을 주면 그 [s 이름]만 */
  events(path: string, since = 0, chan?: string): PdOutEvent[] { return (evLog.get(path)?.list ?? []).filter((e) => e.seq > since && (!chan || e.name === chan)) },
  /** 소리 스레드 사건 큐가 넘쳐 버린 수(drop) · 메인이 오래돼 밀어낸 수(evicted) */
  eventLoss(path: string) { const l = evLog.get(path); return { drop: l?.drop ?? 0, evicted: l?.evicted ?? 0 } },
  observed(path: string, chan: string) { return observed.get(key(path, chan))?.get() ?? null },
  /** 재생이 멈춤: 값을 지움(관찰 범위는 남김 — 새 잇기의 기본 범위 · 사건 기록도 남김 — 이미 일어난 일) */
  clear() { if (values.size) { values.clear(); bump() } },
  version: () => version,
  subscribe(f: () => void) { subs.add(f); return () => { subs.delete(f) } },
}
