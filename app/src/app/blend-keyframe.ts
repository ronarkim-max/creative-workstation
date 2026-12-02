/**
 * VIEW3D-05 ④(FINAL 3절 '키프레임을 월드 레인으로' — 사용자 승인): 3D 화면에서 I = 고른 물체의 **지금** 위치·회전·크기를
 * 월드 타임라인 **지금 시각**의 장면 프레임에 키프레임으로(Blender의 I 'Location, Rotation & Scale').
 *  - 시간 연결은 기존 것: 월드 초 → 장면 프레임 = frameAtSeconds(RT3가 실시간 화면에 쓰는 같은 식 — 시작 프레임 + 초 × fps).
 *  - 쓰기는 기존 구조 편집 fcurve-set(EXT-EDIT-IN-01): 곡선 통째 · 되돌리는 짝 = 사이드카 invert가 읽은 그 전 곡선(없으면 null).
 *    고른 물체 모두의 9곡선이 작품 명령 **하나**(실행 취소 한 칸) — 하나라도 못 하면 아무것도 안 보냄. 묻기는 16개씩 나눔(FIX-TF-01).
 *  - 같은 프레임에 점이 있으면 값만 바꿈(보간·손잡이 종류 그대로 — Blender 'Replace'). 새 점은 Bezier · 자동 손잡이(Blender 기본 — 사이드카 fc.update()가 손잡이를 다시 셈).
 * ASSUMPTION VIEW3D-KEY-VALUE: '지금 값' = 사이드카가 준 물체 속성 값(평가 xform — 사이드카 장면 프레임은 월드 시계를 따라감: world-clock-run 'frame').
 *   사람이 G/R/S로 고친 직후 I를 누르는 Blender 순서와 같음. 재생 중·시간을 막 옮긴 직후에는 사이드카가 그 프레임을 아직 평가하기 전 값일 수 있음(정직하게 남김).
 */
import type { KeyRow, StructEdit } from '../model/blend-struct.ts'
import { frameAtSeconds } from './blend-rt-time.ts'
import type { Sel } from './blend-multi.ts'

const PATHS = [['location', 'location'], ['rotation', 'rotation_euler'], ['scale', 'scale']] as const
const EULER = new Set(['XYZ', 'XZY', 'YXZ', 'YZX', 'ZXY', 'ZYX'])
const r6 = (v: number) => { const r = Math.round(v * 1e6) / 1e6; return r === 0 ? 0 : r }

export const keyFrameNow = (seconds: number, range: { start: number; end: number; fps: number } | null): number | null => (range ? frameAtSeconds(seconds, range.fps, range.start) : null)

/** 그 전 곡선에 (frame, value) 점 하나 — 차례대로 · 같은 프레임이면 값만 */
export function withKey(keys: readonly KeyRow[] | null, frame: number, value: number): KeyRow[] {
  const v = r6(value), same = keys?.find((k) => Math.abs(k[0] - frame) < 1e-6)
  if (same) { const d = v - same[1]; return keys!.map((k) => (k === same ? [k[0], v, k[2], k[3], k[4], k[5], k[6], r6(k[7] + d), k[8], r6(k[9] + d)] as KeyRow : k)) }
  return [...(keys ?? []), [frame, v, 'BEZIER', 'AUTO', 'AUTO_CLAMPED', 'AUTO_CLAMPED', frame - 1, v, frame + 1, v] as KeyRow].sort((a, b) => a[0] - b[0])
}

/** 물체마다 9곡선의 '묻기' 편집(점 하나) — invert가 그 전 곡선을 돌려줌 */
export function keyProbes(sel: readonly Sel[], frame: number): StructEdit[] | { why: string } {
  const bad = sel.find((s) => !EULER.has(s.x.mode))
  if (bad) return { why: `${bad.object}: 회전 방식(${bad.x.mode})은 여기서 키프레임을 못 넣어요 — 오일러만` }
  return sel.flatMap((s) => PATHS.flatMap(([what, path]) => [0, 1, 2].map((index): StructEdit => ({ op: 'fcurve-set', owner: { object: s.object }, path, index, keys: withKey(null, frame, s.x[what][index] ?? (what === 'scale' ? 1 : 0)) }))))
}

/** integrations/blender_sidecar.py invert: partial이 아니면 16개까지 */
const INVERT_CAP = 16

type Invert = (nodeId: string, edits: StructEdit[], partial: boolean) => Promise<{ ok: true; inverses: (StructEdit | null)[]; errors: (string | null)[] } | { ok: false; why: string }>
type Dispatch = (pairs: { edit: StructEdit; inverse: StructEdit }[], label: string) => { ok: boolean; error?: { message: string } }

export async function insertKeys(o: { nodeId: string; sel: readonly Sel[]; frame: number; invert: Invert; dispatch: Dispatch }): Promise<{ ok: true; frame: number; curves: number } | { ok: false; why: string }> {
  if (!o.sel.length) return { ok: false, why: '먼저 물체를 눌러 고르세요' }
  const probes = keyProbes(o.sel, o.frame); if ('why' in probes) return { ok: false, why: probes.why }
  // FIX-TF-01: 사이드카 invert는 partial이 아니면 한 번에 16개까지 — 나눠 묻는다(곡선이 서로 달라 나눠도 답이 같음 · 묻기는 장면을 안 바꿈).
  // 하나라도 거절되면 아무것도 안 보냄. 보내는 것은 아래 dispatch 한 번(실행 취소 한 칸).
  const inverses: (StructEdit | null)[] = [], errors: (string | null)[] = []
  for (let i = 0; i < probes.length; i += INVERT_CAP) {
    const r = await o.invert(o.nodeId, probes.slice(i, i + INVERT_CAP), false); if (!r.ok) return r
    inverses.push(...r.inverses); errors.push(...r.errors)
  }
  const pairs: { edit: StructEdit; inverse: StructEdit }[] = []
  for (const [i, e] of probes.entries()) {
    const inv = inverses[i]
    if (!inv || inv.op !== 'fcurve-set' || e.op !== 'fcurve-set') return { ok: false, why: errors[i] ?? '되돌리기 답이 아니에요' }
    pairs.push({ edit: { ...e, keys: withKey(inv.keys, o.frame, e.keys![0]![1]) }, inverse: inv })
  }
  const names = [...new Set(o.sel.map((s) => s.object))]
  const d = o.dispatch(pairs, `3D에서 키프레임 · 프레임 ${o.frame} · ${names.length > 1 ? `물체 ${names.length}개` : names[0]}`)
  return d.ok ? { ok: true, frame: o.frame, curves: pairs.length } : { ok: false, why: d.error?.message ?? '못 넣었어요' }
}
