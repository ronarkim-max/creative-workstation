/**
 * COMBINE-01 ② TD 값 → Blender(앱이 중계): TD CHOP 채널 하나의 실시간 값을 범위를 바꿔 Blender 값 하나에 계속 넣는다.
 * 계속 흐르는 값이라 실행 취소 기록에 쌓지 않고, 잇기 자체를 켜고·끄고·지운다.
 * 잇기 목록은 작품 안(Project.links.routes, 저장·실행 취소 대상). 여기는 순수 규칙(범위 바꾸기·지켜볼 채널).
 */
import type { LinkRoute } from '../model/types.ts'
import { applyCurve } from '../model/links.ts'
export type Route = LinkRoute
export const MAX_ROUTES = 8
export const newRouteId = () => `route-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`

/** 범위 바꾸기: in 범위 밖도 그대로 늘려서(자르지 않음 — 받는 쪽이 범위 밖이면 Blender가 거절하고 알 수 있게). */
export function mapValue(r: Pick<Route, 'inMin' | 'inMax' | 'outMin' | 'outMax' | 'round' | 'curve'>, value: number): number | null {
  if (!Number.isFinite(value) || r.inMax === r.inMin) return null
  const t = applyCurve(r.curve, (value - r.inMin) / (r.inMax - r.inMin)) // MAP-01: 펼쳐서 고친 곡선(없으면 직선)
  const v = r.outMin + t * (r.outMax - r.outMin)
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

/** 곡선 빠른 시작 모양(사람이 점을 끌어 더 고친다). */
export const CURVE_PRESETS: Record<string, { name: string; points: [number, number][] }> = {
  linear: { name: '직선', points: [[0, 0], [1, 1]] },
  easeIn: { name: '천천히 시작', points: [[0, 0], [0.5, 0.15], [0.8, 0.5], [1, 1]] },
  easeOut: { name: '빠르게 시작', points: [[0, 0], [0.2, 0.5], [0.5, 0.85], [1, 1]] },
  s: { name: 'S자', points: [[0, 0], [0.3, 0.08], [0.5, 0.5], [0.7, 0.92], [1, 1]] },
  steps: { name: '계단', points: [[0, 0], [0.33, 0], [0.34, 0.5], [0.66, 0.5], [0.67, 1], [1, 1]] },
}

/**
 * MAP-02 부드러운 보간: 따라가는 시간 s초의 1차 지연(지수). dt초 지나면 목표에 1-exp(-dt/s)만큼 다가간다. s=0이면 바로.
 */
export function smoothStep(current: number | null, target: number, dtSeconds: number, smooth: number | undefined): number {
  if (current === null || !smooth || smooth <= 0 || !Number.isFinite(current)) return target
  const a = 1 - Math.exp(-Math.max(0, dtSeconds) / smooth)
  return current + (target - current) * a
}

/** "관찰한 범위로 맞추기": 지금까지 들어온 값의 최소~최대(둘이 같거나 없으면 null). */
export class ObservedRange {
  private lo = Infinity
  private hi = -Infinity
  add(v: number | null) { if (v !== null && Number.isFinite(v)) { if (v < this.lo) this.lo = v; if (v > this.hi) this.hi = v } }
  get(): { min: number; max: number } | null { return this.hi > this.lo ? { min: this.lo, max: this.hi } : null }
}

/** 잇기 목록을 묶음 단위로: 묶음 표시가 같은 것은 한 덩어리, 아니면 하나씩. */
export function bundles(routes: readonly Route[]): Route[][] {
  const out: Route[][] = [], byGroup = new Map<string, Route[]>()
  for (const r of routes) {
    if (r.group === undefined) { out.push([r]); continue }
    const g = byGroup.get(r.group)
    if (g) g.push(r); else { const list = [r]; byGroup.set(r.group, list); out.push(list) }
  }
  return out
}
