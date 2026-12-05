import { useEffect } from 'react'
import { NoveltyEcho, ObservedRange, mapValue, smoothStep, watchList } from '../loop/routes.ts'
import { watchRequest } from './route-watch.ts'
import { activeDocument, currentLinks, subscribeLinks } from './links-doc.ts'
import { isMeshRead } from '../loop/mesh.ts'
import { TD_BACK_PATH } from '../loop/td-back.ts'
import { drivenKey, setDrivenPars, structureStores } from '../loop/td-structure.ts'
import './connections.ts'
import { externalHistory } from './external-edits.ts'
import { routeUndo } from './route-undo.ts'
import { pdOut, pdSourceState, pdSourceWhy } from '../loop/pd-out.ts'
import type { Route } from '../loop/routes.ts'

/** 잇기마다 지금 값(화면 표시용): TD에서 온 값, Blender로 보낸 값, 상태. */
/**
 * Q-22: 'sending' = 보냈음(Blender가 적용했는지는 모름 — 흐르는 값은 답을 기다리지 않는 빠른 길).
 * 'seen' = 마지막으로 보낸 값이 Blender가 보낸 실제 구조에 보임(구조는 1초에 한 번 → 확인은 늦게 옴). seenAt = 그때.
 */
/** PD-OUT-01: 'no-source' = 원천(Pd 트랙·그 [s cw_out_…])이 작품에 없음 — 보내지 않음(why에 까닭) */
export interface RouteLive { input: number | null; output: number | null; status: 'waiting' | 'sending' | 'seen' | 'not-connected' | 'refused' | 'no-source'; observed: { min: number; max: number } | null; seenAt?: number; why?: string }
let live = new Map<string, RouteLive>()
let version = 0
const listeners = new Set<() => void>()
export const routeLiveStore = {
  get: (id: string) => live.get(id),
  version: () => version,
  subscribe(f: () => void) { listeners.add(f); return () => { listeners.delete(f) } },
}
/** MESH-01: TD가 보낸 채널 값 — 정의는 loop/td-back.ts(결과 바퀴 장부도 읽음), 여기서 그대로 내보냄 */
export { tdChannelValues } from '../loop/td-back.ts'
import { tdChannelValues } from '../loop/td-back.ts'
/** MAP-02(#40:70 사용자 "ㄱㄱ", 2026-11-08 다시 "관찰한 범위에서 대상 범위로"): 채널마다 지켜본 동안의 실제 범위 — 새 잇기의 기본 입력 범위 */
export const tdChannelObserved = new Map<string, ObservedRange>()
/** 잇기 말고도 지켜볼 TD 채널(주인별): 잇기 패널이 연 CHOP(관찰 범위 모으기) · 결과 창 타임라인의 작품 시간 등 */
const extraWatch = new Map<string, { path: string; chan: string }[]>()
let previewChannels: { path: string; chan: string }[] = []
const previewListeners = new Set<() => void>()
export function setWatchExtra(owner: string, list: { path: string; chan: string }[]) {
  const next = list.slice(0, 4)
  if (JSON.stringify(next) === JSON.stringify(extraWatch.get(owner) ?? [])) return
  if (next.length) extraWatch.set(owner, next); else extraWatch.delete(owner)
  previewChannels = [...extraWatch.values()].flat(); previewListeners.forEach((f) => f())
}
/** 잇기를 만들려고 연 CHOP의 채널(아직 잇기가 없어도 지켜봐서 관찰 범위를 모음) */
export const setPreviewChannels = (list: { path: string; chan: string }[]) => setWatchExtra('route-preview', list)
export const observedRangeOf = (path: string, chan: string) => tdChannelObserved.get(`${path}\u0000${chan}`)?.get() ?? null
const meshTdChannels = (): { path: string; chan: string }[] => {
  const doc = activeDocument.get()?.getSnapshot().document; if (!doc) return []
  return doc.composition.nodeOrder.flatMap((id) => { const n = doc.composition.nodes[id]; return isMeshRead(n) && n.external.program === 'td' && n.external.path !== TD_BACK_PATH ? [{ path: n.external.path, chan: n.external.chan }] : [] }) // TD-BACK-01: /cw/td 값은 그림 다리 watch가 아니라 7414로 옴
}
const publish = (next: Map<string, RouteLive>) => { live = next; version++; listeners.forEach((f) => f()) }

/**
 * COMBINE-01 ② 중계: 켜진 잇기의 TD 채널을 지켜보게 하고(TD 재연결 때도), 값이 오면 범위를 바꿔 Blender로 보낸다.
 * 같은 값은 다시 보내지 않는다. Blender의 거절(드라이버·범위 밖·종류 다름)은 Blender 쪽 규칙 그대로.
 */
export function useRouteRunner() {
  useEffect(() => {
    const b = window.creativeConnections
    if (!b?.tdWatch || !b.onTdValues || !b.blenderSet) return
    let watched: { path: string; chan: string }[] = []
    const lastSent = new Map<string, number>()
    const sentAt = new Map<string, number>() // 마지막으로 보낸 시각(ms)
    const recentSent = new Map<string, { v: number; t: number }[]>() // 값이 계속 움직일 때를 위해 최근 3초에 보낸 값들
    const smoothed = new Map<string, { value: number; at: number }>() // MAP-02 부드럽게(반올림 전 값)
    const observed = new Map<string, ObservedRange>() // "관찰한 범위로 맞추기"
    const echoes = new Map<string, NoveltyEcho>() // 똑같이 ↔ 새롭게: 이 잇기가 최근 낸 값
    let lastWatch = '', lastIds = '', fresh = true
    // FX-19: 지켜보기 요청만(잇기 상태는 건드리지 않음) — TD 다리 규칙대로 받은 TD 구조 안의 경로만(route-watch.ts)
    const refreshWatch = (force = false) => {
      const nextWatch = watchRequest(watchList(currentLinks().routes), [...meshTdChannels(), ...previewChannels], structureStores.td.get()?.structure), watchKey = JSON.stringify(nextWatch)
      if (force || watchKey !== lastWatch) { lastWatch = watchKey; watched = nextWatch; void b.tdWatch!({ channels: watched }).catch(() => undefined) }
    }
    // FX-19 ①: (다시) 이어진 뒤 첫 구조를 받으면 다시 요청(구조 전에 보낸 요청은 다리가 버림) · 구조의 경로가 바뀌어 요청이 달라져도
    const offTdStructure = structureStores.td.subscribe(() => { if (!structureStores.td.get()) return; const f = fresh; fresh = false; refreshWatch(f) })
    const sendWatch = (force = false) => {
      const routes = currentLinks().routes
      // ROUTE-UNDO-VALUE-01: 같은 작품 안에서 없어진(실행 취소·지우기) 잇기의 받는 자리를 켜기 전 값으로 한 번(CAS) — 작품을 바꿔 열면 아무것도 안 보냄
      void routeUndo.routesChanged(activeDocument.get(), routes)
      // 지켜볼 채널이 바뀔 때만 TD에 다시 요청. 곡선·범위·부드럽게 같은 설정만 바뀌면 따라가던 상태(부드럽게·마지막 보낸 값)를 이어 간다.
      refreshWatch(force)
      const ids = routes.map((r) => `${r.id}:${r.on}`).join(',')
      if (!force && ids === lastIds) { lastSent.clear(); return } // 설정만 바뀜: 새 설정으로 다음 값부터 다시 보냄
      lastIds = ids
      const next = new Map<string, RouteLive>()
      for (const r of routes) next.set(r.id, live.get(r.id) ?? { input: null, output: null, status: 'waiting', observed: observed.get(r.id)?.get() ?? null })
      for (const id of [...smoothed.keys()]) if (!routes.some((r) => r.id === id && r.on)) smoothed.delete(id) // 지운·끈 잇기만 상태를 버림
      for (const id of [...echoes.keys()]) if (!routes.some((r) => r.id === id && r.on)) echoes.delete(id)
      lastSent.clear(); sentAt.clear(); recentSent.clear(); publish(next)
    }
    sendWatch(true)
    // TIMELINE-DRIVEN(잇기): 켜진 잇기가 값을 보내는 Blender 자리는 시간 기록에서 "식이 정하는 값"처럼(값만 바뀌면 새 순간 아님)
    setDrivenPars('blender', () => new Set(currentLinks().routes.filter((r) => r.on).map((r) => drivenKey(r.to.path, r.to.par))))
    const offRoutes = subscribeLinks(() => sendWatch())
    previewListeners.add(sendWatch as () => void)
    const offPreview = () => { previewListeners.delete(sendWatch as () => void) }
    const offState = b.onTdPictureState?.((state) => { if (state === 'connected') { fresh = true; sendWatch(true) } })
    // Q-22: Blender가 다시 이어지면(재시작 등) 같은 값이라도 다시 보낸다 — 마지막 값 건너뛰기 때문에 새 Blender가 값을 못 받는 일 방지
    const offBlender = b.onBlenderPictureState?.((state) => { if (state === 'connected') lastSent.clear() })
    // Q-22: Blender 실제 구조에 마지막으로 보낸 값이 보이면 '보임'으로(보낸 것 ≠ 적용된 것)
    const offSeen = structureStores.blender.subscribe(() => {
      const snap = structureStores.blender.get(); if (!snap) return
      let next: Map<string, RouteLive> | null = null
      for (const r of currentLinks().routes) {
        const cur = (next ?? live).get(r.id), sent = lastSent.get(r.id)
        if (!cur || sent === undefined) continue
        const v = snap.structure.ops.find((o) => o.path === r.to.path)?.pars.find((p) => p.name === r.to.par)?.value
        // 구조는 1초에 한 번이라 값이 계속 움직이면 "마지막으로 보낸 값"과는 거의 안 맞는다 → 최근 3초에 보낸 값 중 하나와 맞으면 보임.
        const t = Date.now(), candidates = [sent, ...(recentSent.get(r.id) ?? []).filter((h) => t - h.t < 3000).map((h) => h.v)]
        if (typeof v !== 'number' || !candidates.some((c) => Math.abs(v - c) <= 1e-4 * Math.max(1, Math.abs(c)))) continue
        next ??= new Map(live); next.set(r.id, { ...cur, status: 'seen', seenAt: snap.at })
      }
      if (next) publish(next)
    })
    /** 잇기 하나: 들어온 값 → 범위 바꾸기·부드럽게·새롭게 → 같은 값이 아니면 Blender로(TD·Pd 원천 공통) */
    const drive = (r: Route, input: number | null, next: Map<string, RouteLive>) => {
        const seen = observed.get(r.id) ?? new ObservedRange(); seen.add(input); observed.set(r.id, seen)
        const mapped = input === null ? null : mapValue({ ...r, round: false }, input)
        let output: number | null = null
        if (mapped !== null) {
          const now = performance.now(), prevS = smoothed.get(r.id)
          // 똑같이 ↔ 새롭게: 묶음은 같은 씨앗(같은 순서로 함께 새로워짐)
          const echo = echoes.get(r.id) ?? new NoveltyEcho(); echoes.set(r.id, echo)
          const target = echo.value(mapped, r.novelty ?? 0, now, r.group ?? r.id)
          echo.push(mapped, now)
          const v = smoothStep(prevS?.value ?? null, target, prevS ? (now - prevS.at) / 1000 : 0, r.smooth)
          smoothed.set(r.id, { value: v, at: now })
          output = r.round ? Math.round(v) : v
        }
        const prev = next.get(r.id)
        next.set(r.id, { input, output, status: prev?.status ?? 'waiting', observed: seen.get() })
        // 같은 값은 다시 안 보내되, Blender 구조에 아직 안 보였으면(보낸 것 ≠ 적용된 것) 2초마다 다시 보낸다.
        // 실제 확인(2026-11-06): 값이 변하지 않는 채널은 한 번 보낸 뒤 영영 다시 안 보내서, 첫 값이 못 닿으면 "보내는 중"에서 안 풀렸다.
        const now2 = Date.now(), unseen = prev?.status !== 'seen'
        if (output === null || (lastSent.get(r.id) === output && !(unseen && now2 - (sentAt.get(r.id) ?? 0) >= 2000))) return
        routeUndo.driving(r) // 처음 보내기 직전의 Blender 값 = 켜기 전 값(ROUTE-UNDO-VALUE-01)
        routeUndo.sent(r, output, now2)
        lastSent.set(r.id, output); sentAt.set(r.id, now2)
        const hist = (recentSent.get(r.id) ?? []).filter((h) => now2 - h.t < 3000); hist.push({ v: output, t: now2 }); recentSent.set(r.id, hist.slice(-200))
        externalHistory.touch('blender', Date.now()); void b.blenderSet!({ path: r.to.path, par: r.to.par, value: output })
          .then((res) => { const cur = live.get(r.id); if (cur) publish(new Map(live).set(r.id, { ...cur, status: res.status === 'sent' ? 'sending' : 'not-connected' })) })
          .catch(() => { const cur = live.get(r.id); if (cur) publish(new Map(live).set(r.id, { ...cur, status: 'refused' })) })
          }
    const offValues = b.onTdValues((values) => {
      const at = Date.now(); watched.forEach((c, i) => {
        const v = values[i]; if (typeof v !== 'number' || !Number.isFinite(v)) return
        const k = `${c.path}\u0000${c.chan}`; tdChannelValues.set(k, { value: v, at })
        const seen = tdChannelObserved.get(k) ?? new ObservedRange(); seen.add(v); tdChannelObserved.set(k, seen)
      })
      const next = new Map(live)
      for (const r of currentLinks().routes) {
        if (!r.on || r.from.program === 'pd') continue // PD-OUT-01: Pd 원천은 아래 pdOut 구독이 몲
        const i = watched.findIndex((c) => c.path === r.from.path && c.chan === r.from.chan)
        drive(r, i >= 0 ? values[i] ?? null : null, next)
      }
      publish(next)
    })
    // PD-OUT-01: Pd 원천 잇기 — 처리기 보고(메인 스레드)에서 값이 바뀔 때만 같은 drive로(같은 값은 안 보냄 · 2초 다시 보내기 규칙 그대로). 원천이 없으면 '원천 없음'
    const pdStates = (next: Map<string, RouteLive>) => {
      const doc = activeDocument.get()?.getSnapshot().document, ok: Route[] = []
      for (const r of currentLinks().routes) {
        if (!r.on || r.from.program !== 'pd') continue
        const st = pdSourceState(doc, r.from.path, r.from.chan)
        if (st === 'ok') { ok.push(r); continue }
        const cur = next.get(r.id)
        if (cur?.status !== 'no-source') next.set(r.id, { input: null, output: null, status: 'no-source', observed: observed.get(r.id)?.get() ?? null, why: pdSourceWhy(st, r.from.chan) })
        lastSent.delete(r.id)
      }
      return ok
    }
    const runPd = () => {
      const next = new Map(live), ok = pdStates(next)
      for (const r of ok) { const v = pdOut.get(r.from.path, r.from.chan); if (v) drive(r, v.value, next); else if (next.get(r.id)?.status === 'no-source') next.set(r.id, { input: null, output: null, status: 'waiting', observed: observed.get(r.id)?.get() ?? null }) }
      publish(next)
    }
    const offPd = pdOut.subscribe(runPd)
    const offPdRoutes = subscribeLinks(runPd)
    // real-app 2026-11-07: TD는 값이 바뀔 때만 보낸다(CHOP Execute). 위의 "2초마다 다시"가 TD 값이 올 때만 돌아서,
    // 값이 멈춘 채널(상수 1 등)의 첫 값이 못 닿으면 Blender가 0인 채 영영 "보내는 중"이었다 → TD 값과 상관없이 1초마다 살핀다.
    const resend = window.setInterval(() => {
      const t = Date.now()
      { const next = new Map(live), before = [...next.values()].filter((x) => x.status === 'no-source').length; pdStates(next); if ([...next.values()].filter((x) => x.status === 'no-source').length !== before) publish(next) } // 트랙·[s]를 지우면 1초 안에 '원천 없음'
      for (const r of currentLinks().routes) {
        if (!r.on) continue
        const value = lastSent.get(r.id), cur = live.get(r.id)
        if (value === undefined || !cur || cur.status === 'seen' || cur.status === 'no-source' || t - (sentAt.get(r.id) ?? 0) < 2000) continue
        sentAt.set(r.id, t); routeUndo.driving(r); routeUndo.sent(r, value, t)
        const hist = (recentSent.get(r.id) ?? []).filter((h) => t - h.t < 3000); hist.push({ v: value, t }); recentSent.set(r.id, hist.slice(-200))
        externalHistory.touch('blender', Date.now()); void b.blenderSet!({ path: r.to.path, par: r.to.par, value })
          .then((res) => { const c = live.get(r.id); if (c && c.status !== 'seen') publish(new Map(live).set(r.id, { ...c, status: res.status === 'sent' ? 'sending' : 'not-connected' })) })
          .catch(() => { const c = live.get(r.id); if (c) publish(new Map(live).set(r.id, { ...c, status: 'refused' })) })
      }
    }, 1000)
    return () => { setDrivenPars('blender', () => new Set()); window.clearInterval(resend); offRoutes(); offPreview(); offState?.(); offBlender?.(); offSeen(); offTdStructure(); offValues(); offPd(); offPdRoutes(); void b.tdWatch!({ channels: [] }).catch(() => undefined) }
  }, [])
}
