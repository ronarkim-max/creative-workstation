/**
 * COMBINE-01 ② TD 값 → Blender(앱이 중계): TD CHOP 채널 하나의 실시간 값을 범위를 바꿔 Blender 값 하나에 계속 넣는다.
 * 계속 흐르는 값이라 실행 취소 기록에 쌓지 않고, 잇기 자체를 켜고·끄고·지운다.
 * ASSUMPTION: 잇기 목록은 이 컴퓨터에 기억(작품 안 Mapping 객체로 옮기는 것은 트랙 C4 MAP-01/02).
 */
export interface Route {
  id: string
  from: { path: string; chan: string }
  to: { path: string; par: string; label: string }
  inMin: number; inMax: number; outMin: number; outMax: number
  /** 받는 쪽이 정수 값(예: 단계 수)이면 반올림해서 보낸다(Blender는 정수 속성에 소수를 거절). */
  round: boolean
  on: boolean
}
export const MAX_ROUTES = 8
export const newRouteId = () => `route-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`

/** 범위 바꾸기: in 범위 밖도 그대로 늘려서(자르지 않음 — 받는 쪽이 범위 밖이면 Blender가 거절하고 알 수 있게). */
export function mapValue(r: Pick<Route, 'inMin' | 'inMax' | 'outMin' | 'outMax' | 'round'>, value: number): number | null {
  if (!Number.isFinite(value) || r.inMax === r.inMin) return null
  const v = r.outMin + ((value - r.inMin) / (r.inMax - r.inMin)) * (r.outMax - r.outMin)
  if (!Number.isFinite(v)) return null
  return r.round ? Math.round(v) : v
}

/** 지켜볼 TD 채널 목록(켜진 잇기만, 같은 채널은 한 번만, 최대 8). */
export function watchList(routes: readonly Route[]): { path: string; chan: string }[] {
  const seen = new Set<string>(), out: { path: string; chan: string }[] = []
  for (const r of routes) {
    const k = `${r.from.path}\u0000${r.from.chan}`
    if (!r.on || seen.has(k) || out.length >= 8) continue
    seen.add(k); out.push({ path: r.from.path, chan: r.from.chan })
  }
  return out
}

const isPath = (v: unknown): v is string => typeof v === 'string' && v.length <= 256 && /^\/[\w./-]*$/.test(v)
const isNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v)
const isText = (v: unknown, max: number): v is string => typeof v === 'string' && v.length >= 1 && v.length <= max
export function cleanRoutes(v: unknown): Route[] {
  if (!Array.isArray(v)) return []
  const out: Route[] = []
  for (const x of v.slice(0, MAX_ROUTES)) {
    if (typeof x !== 'object' || x === null) continue
    const o = x as Record<string, unknown>, f = o.from as Record<string, unknown> | undefined, t = o.to as Record<string, unknown> | undefined
    if (!isText(o.id, 64) || !f || !t || !isPath(f.path) || !isText(f.chan, 64) || !isPath(t.path) || typeof t.par !== 'string' || !/^\w{1,64}$/.test(t.par) || !isText(t.label, 128)) continue
    if (![o.inMin, o.inMax, o.outMin, o.outMax].every(isNum) || o.inMin === o.inMax) continue
    out.push({ id: o.id, from: { path: f.path, chan: f.chan }, to: { path: t.path, par: t.par, label: t.label }, inMin: o.inMin as number, inMax: o.inMax as number, outMin: o.outMin as number, outMax: o.outMax as number, round: o.round === true, on: o.on !== false })
  }
  return out
}

const KEY = 'cw.routes.v1'
let routes: readonly Route[] = (() => { try { return cleanRoutes(JSON.parse(globalThis.localStorage?.getItem(KEY) ?? '[]')) } catch { return [] } })()
const listeners = new Set<() => void>()
const save = (next: readonly Route[]) => {
  routes = next
  try { globalThis.localStorage?.setItem(KEY, JSON.stringify(next)) } catch { /* 이번 실행 동안만 */ }
  listeners.forEach((f) => f())
}
export const routeStore = {
  get: () => routes,
  add(r: Route): string | null { if (routes.length >= MAX_ROUTES) return `잇기는 ${MAX_ROUTES}개까지예요.`; save([...routes, r]); return null },
  toggle(id: string) { save(routes.map((r) => (r.id === id ? { ...r, on: !r.on } : r))) },
  remove(id: string) { save(routes.filter((r) => r.id !== id)) },
  subscribe(f: () => void) { listeners.add(f); return () => { listeners.delete(f) } },
}
