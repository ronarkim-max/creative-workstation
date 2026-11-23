/**
 * TEAR-SEPARATE-01(사용자 2026-11-12 "2안으로 하자") — "움직임 따로": Blender 다리가 물체 옆에 따로 내보내는 움직임 단계(ANIM · 키프레임 곡선 표본)를
 * 우리 식 언어의 계산으로 옮긴다. 그러면 그 움직임을 물체 없이 작품에 넣어 다른 물체·다른 매체(소리)에 이을 수 있다.
 *
 * 옮기는 법(정직하게): 표본 사이는 **직선**으로 잇는다(원래 곡선의 베지어 모양은 표본 프레임에서만 정확) · 길이 = 마지막 표본까지 · 끝나면 처음부터 되풀이(t를 길이로 나눈 나머지).
 * 식 = 첫 값 + Σ (다음 값 − 이 값) × clamp(((t % 길이) − 이 시각) / 간격, 0, 1). 식 크기 상한(MAX_SOURCE)을 넘으면 표본을 줄이고 그렇다고 말한다.
 */
import { MAX_SOURCE, parseExpr } from '../model/expr.ts'
import type { PrincipleCandidate } from './blend-toe-knowledge.ts'
import type { TdStructure } from './td-structure.ts'

const num = (v: number) => String(Number(v.toPrecision(6)))

/** 표본 [프레임, 값][] + fps → 식. 표본이 2개 미만·fps가 이상하면 null */
export function motionExpr(keys: readonly (readonly [number, number])[], fps: number): { expr: string; seconds: number; used: number; thinned: boolean } | null {
  if (!(fps > 0) || keys.length < 2) return null
  let ks = keys.map(([f, v]) => [(f - keys[0]![0]) / fps, v] as const)
  const build = (pts: readonly (readonly [number, number])[]) => {
    const dur = pts.at(-1)![0]
    const u = `(t % ${num(dur)})` // 상태 이름을 쓰지 않는다(상태 없는 식 — 미리 보기·되감기에서도 같은 값)
    const terms = pts.slice(1).map(([t1, v1], i) => { const [t0, v0] = pts[i]!; const d = v1 - v0; return d === 0 ? '' : ` + ${num(d)} * clamp((${u} - ${num(t0)}) / ${num(t1 - t0)}, 0, 1)` }).join('')
    return { expr: `${num(pts[0]![1])}${terms}`, seconds: dur }
  }
  let out = build(ks), thinned = false
  const fits = (e: string) => e.length <= MAX_SOURCE && parseExpr(e).ok // 글 길이 + 식 크기(노드 수) 상한 둘 다
  while (!fits(out.expr) && ks.length > 3) { ks = ks.filter((_, i) => i % 2 === 0 || i === ks.length - 1); out = build(ks); thinned = true }
  return !fits(out.expr) || !(out.seconds > 0) ? null : { ...out, used: ks.length, thinned }
}

/** 받은 Blender 구조의 움직임 단계들 → 원리 후보(기존 "이 파일의 원리" 목록·작품에 넣기·도구 길을 그대로 탄다) */
export function motionCandidates(structure: TdStructure | null | undefined): PrincipleCandidate[] {
  const out: PrincipleCandidate[] = []
  for (const op of structure?.ops ?? []) {
    if (op.family !== 'ANIM') continue
    const fps = Number(op.pars.find((p) => p.name === 'fps')?.value)
    for (const p of op.pars) {
      if (!p.keys) continue
      const m = motionExpr(p.keys, fps)
      const base = { id: `motion:${op.path}:${p.name}`, app: 'blender' as const, kind: 'keyframes' as const, claim: `${op.name} — ${p.label}`, where: { path: op.path, prop: p.name }, grade: 'SOURCE_VERIFIED' as const, alternatives: [] as string[], inputs: [{ name: 't', meaning: `결과 시계(초) — 원래는 Blender 프레임 ÷ ${fps}` }] }
      if (!m) { out.push({ ...base, translation: 'none', stops: 'fps를 모르거나 곡선이 너무 길어 식 크기 상한 안에 못 넣음', notes: [] }); continue }
      out.push({ ...base, expr: m.expr, translation: 'approximate', notes: [`키프레임 곡선을 표본 ${m.used}개로 — 표본 사이는 직선(원래 곡선 모양은 표본 프레임에서만 같음)`, `길이 ${num(m.seconds)}초 · 끝나면 처음부터 되풀이`, ...(m.thinned ? ['식 크기 상한 때문에 표본을 줄임'] : []), '물체는 함께 오지 않음 — 움직임만'] })
    }
  }
  return out
}
