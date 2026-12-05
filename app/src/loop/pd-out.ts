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
import { pdEvReader, type PdEvPack, type PdEvent } from '../worklets/pd-ev.ts'

/** 패치 글의 [s cw_out_…] 이름(글 차례 · 같은 이름은 한 번). 처리기(pd-kernel hear)가 듣는 것과 같은 모양만 — [s 이름] 한 단어 */
export function pdSendNames(patch: string): string[] {
  const out: string[] = []
  for (const st of fudiStatements(patch)) {
    let w = st.split(/\s+/)
    if (w[0] === '#X') w = w.slice(1) // D1 실행 글 판 2(하위 패치 안 상자도 — Pd 이름은 패치 전체에 하나)
    else if (w[0] === '__send' && /^pd-/.test(w[1] ?? '')) w = w.slice(2) // 판 1 하위 패치 안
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

/** RUE P1-msg: Pd → 앱 사건(처리기 보고 trackEv[트랙] = pd-ev.ts 묶음). 연속 값(values)과 따로 쌓음.
 *  읽기는 pd-ev.ts pdEvReader(트랙마다): gen = 메인이 매기는 세대(처리기 시작 id·엔진 세대가 바뀌면 +1 — 처리기를 다시 띄워도 놓치지 않음) · 커서 (gen, seq) ·
 *  사건과 수를 따로 최근 PD_OUT_EV_KEEP개씩(수 폭주가 bang을 밀어내지 않게) · 이름을 모르는 사건도 '?'로 두고 셈. */
export type PdOutEvent = PdEvent
export const PD_OUT_EV_KEEP = 512
const evLog = new Map<string, ReturnType<typeof pdEvReader>>()
const isPack = (v: unknown): v is PdEvPack => !!v && typeof v === 'object' && typeof (v as PdEvPack).gen === 'number' && typeof (v as PdEvPack).n === 'number' && typeof (v as PdEvPack).no === 'number'
const key = (path: string, chan: string) => `${path}\u0000${chan}`
const values = new Map<string, { value: number; at: number }>()
const observed = new Map<string, ObservedRange>()
const subs = new Set<() => void>()
let version = 0
/** D4: 처리기 시계(마지막 보고의 엔진 프레임 · 표본율) — 사건 연산이 '지금'을 사건과 같은 시계로 읽음(앱 시계와 섞지 않음) */
let nowFrame = -1, nowSr = 48000
const bump = () => { version++; subs.forEach((f) => f()) }

/** 메인 스레드의 Pd 값 장부(보고마다 갱신) */
export const pdOut = {
  /** 처리기 보고의 trackOut — 숫자만, 바뀐 것만 알림(연속 값) */
  receive(trackOut: unknown, at = Date.now()) {
    if (!trackOut || typeof trackOut !== 'object') return
    let changed = false
    for (const [tid, names] of Object.entries(trackOut as Record<string, unknown>)) {
      if (!names || typeof names !== 'object') continue
      for (const [chan, v] of Object.entries(names as Record<string, unknown>)) {
        if (typeof v !== 'number' || !Number.isFinite(v) || !chan.startsWith(PD_OUT_PREFIX)) continue
        const k = key(pdSourcePath(tid), chan), prev = values.get(k)
        values.set(k, { value: v, at })
        const o = observed.get(k) ?? new ObservedRange(); o.add(v); observed.set(k, o)
        if (!prev || prev.value !== v) changed = true
      }
    }
    if (changed) bump()
  },
  /** RUE P1-msg: 처리기 보고의 trackEv(트랙 → 사건 묶음)를 읽음(칸은 돌려주지 않음) */
  receiveEv(trackEv: unknown): void {
    if (!trackEv || typeof trackEv !== 'object') return
    let changed = false
    for (const [tid, v] of Object.entries(trackEv as Record<string, unknown>)) {
      if (!isPack(v)) continue
      const path = pdSourcePath(tid)
      let log = evLog.get(path); if (!log) { log = pdEvReader(PD_OUT_EV_KEEP); evLog.set(path, log) }
      const got = log.read(v, (e) => e.name.startsWith(PD_OUT_PREFIX))
      if (got.length || v.drop || v.fdrop || v.symOver || v.fcut) changed = true
    }
    if (changed) bump()
  },
  get(path: string, chan: string) { return values.get(key(path, chan)) ?? null },
  /** CW-BUS-01: 지금 쥔 값 모두(이름 → 마지막 값 — 같은 이름이 여러 트랙에 있으면 나중 것) */
  byName(): Map<string, number> { const m = new Map<string, number>(); for (const [k, v] of values) m.set(k.slice(k.indexOf('\u0000') + 1), v.value); return m },
  /** RUE P1-msg: 그 트랙(경로)의 사건 중 커서 (gen, seq)보다 뒤인 것(사건·수를 차례대로 합침) · chan을 주면 그 [s 이름]만 */
  events(path: string, since?: { gen: number; seq: number } | null, chan?: string): PdOutEvent[] { const l = evLog.get(path); return l ? l.since(since).filter((e) => !chan || e.name === chan) : [] },
  /** 소리 스레드 칸이 넘쳐 버린 수(drop 사건 · fdrop 수) · 메인이 오래돼 밀어낸 수(evicted 사건 · fevicted 수) · 이름을 몰라 '?'로 둔 사건(unnamed) · 이름 없이 온 기호(symOver) · 1000자 넘어 잘린 기호(symCut) · 보고 상한으로 줄인 수 사건(fcut 합 · cut 이름별) */
  eventLoss(path: string) { const l = evLog.get(path)?.st; return { drop: l?.drop ?? 0, fdrop: l?.fdrop ?? 0, evicted: l?.evicted ?? 0, fevicted: l?.fevicted ?? 0, unnamed: l?.unnamed ?? 0, symOver: l?.symOver ?? 0, symCut: l?.symCut ?? 0, fcut: l?.fcut ?? 0, cut: l?.cut ?? new Map<string, number>() } },
  observed(path: string, chan: string) { return observed.get(key(path, chan))?.get() ?? null },
  /** 재생이 멈춤: 값을 지움(관찰 범위는 남김 — 새 잇기의 기본 범위 · 사건 기록도 남김 — 이미 일어난 일) */
  clear() { if (values.size) { values.clear(); bump() } },
  /** D4: 처리기 보고마다(music-transport) — 엔진 프레임 · 표본율 */
  clock(frame: number, sr: number) { if (Number.isFinite(frame)) { nowFrame = frame; if (sr > 0) nowSr = sr } },
  now(): { frame: number; sr: number } | null { return nowFrame >= 0 ? { frame: nowFrame, sr: nowSr } : null },
  version: () => version,
  subscribe(f: () => void) { subs.add(f); return () => { subs.delete(f) } },
}
