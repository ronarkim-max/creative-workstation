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
import { decodePdEv, type PdEvPack, type PdEvent } from '../worklets/pd-ev.ts'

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

/** RUE P1-msg: Pd → 앱 사건(처리기 보고 trackOut[트랙]['@ev'] = pd-ev.ts 묶음 — 칸은 다 읽고 처리기에 돌려줌). 연속 값(values)과 따로 쌓음.
 *  gen = 메인이 매기는 엔진 세대(트랙마다 1부터 오름): 처리기의 엔진 세대가 바뀌거나 순번이 앞으로 돌아가면(엔진 새로 만듦 · 처리기 다시 켬) +1 — 커서는 (gen, seq). */
export type PdOutEvent = PdEvent
/** 트랙마다 메인이 쥐는 최근 사건 수(그보다 오래된 것은 밀려남 — evicted로 셈). 소리 스레드 쪽 손실(drop 사건 칸 · fdrop 수 칸)과 따로 셈 */
export const PD_OUT_EV_KEEP = 512
type EvLog = { list: PdOutEvent[]; drop: number; fdrop: number; evicted: number; symOver: number; gen: number; rawGen: number; lastSeq: number; names: Map<number, string> }
const evLog = new Map<string, EvLog>()
const isPack = (v: unknown): v is PdEvPack => !!v && typeof v === 'object' && typeof (v as PdEvPack).gen === 'number' && typeof (v as PdEvPack).n === 'number' && Array.isArray((v as PdEvPack).syms)
/** (gen, seq) 커서보다 뒤인가 */
export const pdEvAfter = (e: { gen: number; seq: number }, c?: { gen: number; seq: number } | null) => !c || e.gen > c.gen || (e.gen === c.gen && e.seq > c.seq)
const key = (path: string, chan: string) => `${path}\u0000${chan}`
const values = new Map<string, { value: number; at: number }>()
const observed = new Map<string, ObservedRange>()
const subs = new Set<() => void>()
let version = 0
const bump = () => { version++; subs.forEach((f) => f()) }

/** 메인 스레드의 Pd 값 장부(보고마다 갱신) */
export const pdOut = {
  /** 처리기 보고의 trackOut — 숫자는 연속 값(바뀐 것만 알림) · '@ev'는 사건(RUE P1-msg) */
  receive(trackOut: unknown, at = Date.now()): { track: string; buf: Float64Array }[] {
    const back: { track: string; buf: Float64Array }[] = []
    if (!trackOut || typeof trackOut !== 'object') return back
    let changed = false
    for (const [tid, names] of Object.entries(trackOut as Record<string, unknown>)) {
      if (!names || typeof names !== 'object') continue
      for (const [chan, v] of Object.entries(names as Record<string, unknown>)) {
        if (chan === '@ev') { // RUE P1-msg 사건: 잃지 않고 차례대로(메인에서는 최근 PD_OUT_EV_KEEP개)
          if (!isPack(v)) continue
          const path = pdSourcePath(tid)
          let log = evLog.get(path)
          if (!log) { log = { list: [], drop: 0, fdrop: 0, evicted: 0, symOver: 0, gen: 0, rawGen: -1, lastSeq: 0, names: new Map() }; evLog.set(path, log) }
          const b = v.b, first = b && v.n > 0 ? b[0]! : Infinity
          if (v.gen !== log.rawGen || first <= log.lastSeq) { log.gen++; log.rawGen = v.gen; log.names = new Map() } // 새 엔진(또는 처리기 다시 켬)
          const evs = decodePdEv(v, log.names, log.gen)
          for (const e of evs) { log.lastSeq = e.seq; if (e.name.startsWith(PD_OUT_PREFIX)) log.list.push(e) }
          log.drop += v.drop; log.fdrop += v.fdrop; log.symOver += v.symOver
          if (evs.length || v.drop || v.fdrop) changed = true
          if (log.list.length > PD_OUT_EV_KEEP) { const k = log.list.length - PD_OUT_EV_KEEP; log.list.splice(0, k); log.evicted += k }
          if (b) back.push({ track: tid, buf: b })
          delete (names as Record<string, unknown>)['@ev'] // 보고의 trackOut은 예전 꼴(이름 → 수)로 남김 — 다른 읽는 곳·화면이 사건 묶음(돌려줘서 비어 있는 칸)을 보지 않게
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
    return back
  },
  get(path: string, chan: string) { return values.get(key(path, chan)) ?? null },
  /** RUE P1-msg: 그 트랙(경로)의 사건 중 커서 (gen, seq)보다 뒤인 것(차례대로) · chan을 주면 그 [s 이름]만 */
  events(path: string, since?: { gen: number; seq: number } | null, chan?: string): PdOutEvent[] { return (evLog.get(path)?.list ?? []).filter((e) => pdEvAfter(e, since) && (!chan || e.name === chan)) },
  /** 소리 스레드 사건 칸이 넘쳐 버린 수(drop 사건 · fdrop 수) · 메인이 오래돼 밀어낸 수(evicted) · 글 없이 온 기호 수(symOver) */
  eventLoss(path: string) { const l = evLog.get(path); return { drop: l?.drop ?? 0, fdrop: l?.fdrop ?? 0, evicted: l?.evicted ?? 0, symOver: l?.symOver ?? 0 } },
  observed(path: string, chan: string) { return observed.get(key(path, chan))?.get() ?? null },
  /** 재생이 멈춤: 값을 지움(관찰 범위는 남김 — 새 잇기의 기본 범위 · 사건 기록도 남김 — 이미 일어난 일) */
  clear() { if (values.size) { values.clear(); bump() } },
  version: () => version,
  subscribe(f: () => void) { subs.add(f); return () => { subs.delete(f) } },
}
