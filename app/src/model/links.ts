import type { ExternalLinks, LinkRoute, PictureBlend, PictureMixSpec, Project } from './types.ts'

/** COMBINE-01 작품 안 잇기·합성의 규칙과 기본값(모델·검증·명령·앱이 함께 쓴다). */
export const MAX_LINK_ROUTES = 8
export const PICTURE_BLENDS: readonly PictureBlend[] = ['normal', 'plus-lighter', 'screen', 'multiply', 'difference']
export const defaultMixSpec = (): PictureMixSpec => ({ mode: 'front', front: 'td', top: 'blender', blend: 'screen', opacity: 1 })
export const defaultLinks = (): ExternalLinks => ({ routes: [], mix: defaultMixSpec(), blenderToTd: true })
/** 작품의 잇기·합성(없으면 기본값). */
export const linksOf = (project: Project): ExternalLinks => project.links ?? defaultLinks()

const PATH = /^\/[\w./-]*$/
const PAR = /^\w{1,64}$/
const fin = (n: unknown): n is number => typeof n === 'number' && Number.isFinite(n)
const hasControl = (v: string): boolean => [...v].some((c) => c.charCodeAt(0) < 32)
const text = (v: unknown, max: number): v is string => typeof v === 'string' && v.length >= 1 && v.length <= max

/** 잇기 하나가 규칙에 맞는지(맞지 않는 까닭을 돌려줌). */
export function routeProblem(r: LinkRoute): string | null {
  if (!text(r.id, 64)) return 'id'
  if (!text(r.from?.path, 256) || !PATH.test(r.from.path) || !text(r.from?.chan, 64) || hasControl(r.from.chan)) return 'from'
  if (!text(r.to?.path, 256) || !PATH.test(r.to.path) || typeof r.to?.par !== 'string' || !PAR.test(r.to.par) || !text(r.to?.label, 128)) return 'to'
  if (![r.inMin, r.inMax, r.outMin, r.outMax].every(fin)) return 'range-not-finite'
  if (r.inMin === r.inMax) return 'range-empty'
  if (typeof r.round !== 'boolean' || typeof r.on !== 'boolean') return 'flags'
  if (r.curve !== undefined && curveProblem(r.curve)) return `curve-${curveProblem(r.curve)}`
  if (r.smooth !== undefined && (!fin(r.smooth) || r.smooth < 0 || r.smooth > MAX_SMOOTH)) return 'smooth'
  if (r.novelty !== undefined && (!fin(r.novelty) || r.novelty < 0 || r.novelty > 1)) return 'novelty'
  if (r.group !== undefined && (!text(r.group, 64) || hasControl(r.group))) return 'group'
  return null
}
export const MAX_CURVE_POINTS = 8
export const MAX_SMOOTH = 5
/** 곡선 점: 2~8개, 0~1 안, x는 처음 0·끝 1, 엄격히 증가. */
export function curveProblem(c: unknown): string | null {
  if (!Array.isArray(c) || c.length < 2 || c.length > MAX_CURVE_POINTS) return 'count'
  for (const p of c) if (!Array.isArray(p) || p.length !== 2 || !p.every((v) => fin(v) && v >= 0 && v <= 1)) return 'point'
  const pts = c as [number, number][]
  if (pts[0]![0] !== 0 || pts[pts.length - 1]![0] !== 1) return 'ends'
  for (let i = 1; i < pts.length; i++) if (!(pts[i]![0] > pts[i - 1]![0])) return 'order'
  return null
}
/** 곡선 따라 0~1 → 0~1. 범위 밖은 양 끝 구간의 기울기로 늘린다(자르지 않음). 곡선이 없으면 그대로. */
export function applyCurve(curve: readonly (readonly [number, number])[] | undefined, t: number): number {
  if (!curve || curve.length < 2) return t
  let i = 1
  while (i < curve.length - 1 && t > curve[i]![0]) i++
  const [x0, y0] = curve[i - 1]!, [x1, y1] = curve[i]!
  return y0 + ((t - x0) / (x1 - x0)) * (y1 - y0)
}
export function mixProblem(m: PictureMixSpec): string | null {
  if (m.mode !== 'front' && m.mode !== 'layer') return 'mode'
  if ((m.front !== 'td' && m.front !== 'blender') || (m.top !== 'td' && m.top !== 'blender')) return 'picture'
  if (!PICTURE_BLENDS.includes(m.blend)) return 'blend'
  if (!fin(m.opacity) || m.opacity < 0 || m.opacity > 1) return 'opacity'
  return null
}
/** 작품 안 잇기·합성 전체 검사(문제 목록). */
export function linksProblems(l: ExternalLinks): string[] {
  const out: string[] = []
  if (!Array.isArray(l.routes)) return ['routes must be a list']
  if (l.routes.length > MAX_LINK_ROUTES) out.push(`at most ${MAX_LINK_ROUTES} routes`)
  const ids = new Set<string>()
  for (const r of l.routes) {
    const p = routeProblem(r)
    if (p) out.push(`route ${String(r?.id)}: ${p}`)
    if (ids.has(r?.id)) out.push(`route ${String(r?.id)}: duplicate id`)
    ids.add(r?.id)
  }
  const groups = new Map<string, string>()
  for (const r of l.routes) {
    if (r?.group === undefined) continue
    const src = `${r.from?.path}\u0000${r.from?.chan}`
    if (groups.has(r.group) && groups.get(r.group) !== src) out.push(`group ${r.group}: members must share one TD channel`)
    groups.set(r.group, src)
  }
  const m = mixProblem(l.mix)
  if (m) out.push(`mix: ${m}`)
  if (typeof l.blenderToTd !== 'boolean') out.push('blenderToTd must be true or false')
  return out
}
