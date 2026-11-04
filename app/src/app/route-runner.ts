import { useEffect } from 'react'
import { mapValue, watchList } from '../loop/routes.ts'
import { currentLinks, subscribeLinks } from './links-doc.ts'
import './connections.ts'

/** 잇기마다 지금 값(화면 표시용): TD에서 온 값, Blender로 보낸 값, 상태. */
export interface RouteLive { input: number | null; output: number | null; status: 'waiting' | 'sending' | 'not-connected' | 'refused' }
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
    let lastKey = ''
    const sendWatch = (force = false) => {
      const routes = currentLinks().routes
      const key = JSON.stringify(routes)
      if (!force && key === lastKey) return // 다른 작품 변경에는 다시 보내지 않음
      lastKey = key
      watched = watchList(routes)
      void b.tdWatch!({ channels: watched }).catch(() => undefined)
      const next = new Map<string, RouteLive>()
      for (const r of routes) next.set(r.id, { input: null, output: null, status: 'waiting' })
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
        const output = input === null ? null : mapValue(r, input)
        const prev = next.get(r.id)
        next.set(r.id, { input, output, status: prev?.status ?? 'waiting' })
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
