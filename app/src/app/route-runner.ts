import { useEffect } from 'react'
import { NoveltyEcho, ObservedRange, mapValue, smoothStep, watchList } from '../loop/routes.ts'
import { currentLinks, subscribeLinks } from './links-doc.ts'
import './connections.ts'

/** 잇기마다 지금 값(화면 표시용): TD에서 온 값, Blender로 보낸 값, 상태. */
export interface RouteLive { input: number | null; output: number | null; status: 'waiting' | 'sending' | 'not-connected' | 'refused'; observed: { min: number; max: number } | null }
let live = new Map<string, RouteLive>()
let version = 0
const listeners = new Set<() => void>()
export const routeLiveStore = {
  get: (id: string) => live.get(id),
  version: () => version,
  subscribe(f: () => void) { listeners.add(f); return () => { listeners.delete(f) } },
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
    const smoothed = new Map<string, { value: number; at: number }>() // MAP-02 부드럽게(반올림 전 값)
    const observed = new Map<string, ObservedRange>() // "관찰한 범위로 맞추기"
    const echoes = new Map<string, NoveltyEcho>() // 똑같이 ↔ 새롭게: 이 잇기가 최근 낸 값
    let lastWatch = '', lastIds = ''
    const sendWatch = (force = false) => {
      const routes = currentLinks().routes
      // 지켜볼 채널이 바뀔 때만 TD에 다시 요청. 곡선·범위·부드럽게 같은 설정만 바뀌면 따라가던 상태(부드럽게·마지막 보낸 값)를 이어 간다.
      const nextWatch = watchList(routes), watchKey = JSON.stringify(nextWatch)
      if (force || watchKey !== lastWatch) { lastWatch = watchKey; watched = nextWatch; void b.tdWatch!({ channels: watched }).catch(() => undefined) }
      const ids = routes.map((r) => `${r.id}:${r.on}`).join(',')
      if (!force && ids === lastIds) { lastSent.clear(); return } // 설정만 바뀜: 새 설정으로 다음 값부터 다시 보냄
      lastIds = ids
      const next = new Map<string, RouteLive>()
      for (const r of routes) next.set(r.id, live.get(r.id) ?? { input: null, output: null, status: 'waiting', observed: observed.get(r.id)?.get() ?? null })
      for (const id of [...smoothed.keys()]) if (!routes.some((r) => r.id === id && r.on)) smoothed.delete(id) // 지운·끈 잇기만 상태를 버림
      for (const id of [...echoes.keys()]) if (!routes.some((r) => r.id === id && r.on)) echoes.delete(id)
      lastSent.clear(); publish(next)
    }
    sendWatch(true)
    const offRoutes = subscribeLinks(() => sendWatch())
    const offState = b.onTdPictureState?.((state) => { if (state === 'connected') sendWatch(true) })
    const offValues = b.onTdValues((values) => {
      const next = new Map(live)
      for (const r of currentLinks().routes) {
        if (!r.on) continue
        const i = watched.findIndex((c) => c.path === r.from.path && c.chan === r.from.chan)
        const input = i >= 0 ? values[i] ?? null : null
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
        if (output === null || lastSent.get(r.id) === output) continue
        lastSent.set(r.id, output)
        void b.blenderSet!({ path: r.to.path, par: r.to.par, value: output })
          .then((res) => { const cur = live.get(r.id); if (cur) publish(new Map(live).set(r.id, { ...cur, status: res.status === 'sent' ? 'sending' : 'not-connected' })) })
          .catch(() => { const cur = live.get(r.id); if (cur) publish(new Map(live).set(r.id, { ...cur, status: 'refused' })) })
      }
      publish(next)
    })
    return () => { offRoutes(); offState?.(); offValues(); void b.tdWatch!({ channels: [] }).catch(() => undefined) }
  }, [])
}
