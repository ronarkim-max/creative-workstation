/**
 * TIMELINE-EDIT-01(사용자 2026-11-09 14:3x "새 분기로"): 시간 막대에서 고른 순간·구간을 "편집"하면 그 순간 값으로 새 분기(TD·Blender 복사본)를 만들고
 * 거기서 바꾼다 — 기록(시간 막대의 순간)과 원래 작품은 그대로. 새 시스템이 아니라 "이 순간부터 다시"(branchFrom)를 그대로 쓴다:
 * 바꾼 값은 그 순간 값 위에 얹어 복사본 요청의 ops로만 간다(기록된 순간 객체는 고치지 않음 — 사본).
 *
 * 여기는 복사본마다 붙는 **버전 메모**와 복사본이 실제로 받은 값(ops)만 기억한다. 메모 내용은 사람이 바꾼 값과 기록에 실제로 있는 것(순간 시각·
 * 구간 끝·그 구간에 기록된 바뀜)만 — 지어내지 않는다. 이번 실행 동안만(복사본 목록 tdVersionsStore와 같은 수명).
 */
import { momentChanges, type StructureMoment, type TdOp, type TdPar, type TdStructure } from '../loop/td-structure.ts'

export interface BranchNote { id: string; text: string; /** 복사본이 실제로 받은 구조(그 순간 값 + 바꾼 값) — 버전 나무의 "지금 원래와 다른 값"·"원래로 가져오기"가 이것과 비교 */ structure: TdStructure }
let notes: readonly BranchNote[] = []
const listeners = new Set<() => void>()
export const branchNotes = {
  get: () => notes,
  of: (id: string) => notes.find((n) => n.id === id),
  add(n: BranchNote) { notes = [...notes.filter((x) => x.id !== n.id), n]; listeners.forEach((f) => f()) },
  subscribe(f: () => void) { listeners.add(f); return () => { listeners.delete(f) } },
}

/** 사람이 고친 값 하나(그 순간 값 → 새 값). 고정 값만(식·드라이버는 복사본에서도 그대로 — 잠금). */
export interface MomentEdit { path: string; par: string; value: TdPar['value'] }
const key = (path: string, par: string) => `${path}\u0000${par}`

/** 고칠 수 있는 값: 고정 값(숫자·켜기/끄기·글). 식·export·bind는 잠금. */
export const editablePar = (p: TdPar) => p.mode === 'constant' && (typeof p.value === 'number' || typeof p.value === 'boolean' || typeof p.value === 'string')

/** 그 순간 구조의 사본에 바꾼 값만 얹는다(원래 순간은 그대로). 바뀐 것이 없는 값·없는 자리·잠긴 값은 넣지 않음(무엇을 뺐는지 돌려줌). */
export function editedMoment(m: StructureMoment, edits: readonly MomentEdit[]): { moment: StructureMoment; changed: { op: string; label: string; before: TdPar['value']; after: TdPar['value'] }[]; skipped: string[] } {
  const want = new Map(edits.map((e) => [key(e.path, e.par), e]))
  const changed: { op: string; label: string; before: TdPar['value']; after: TdPar['value'] }[] = [], used = new Set<string>()
  const ops: TdOp[] = m.structure.ops.map((o) => ({ ...o, inputs: [...o.inputs], refs: [...o.refs], pars: o.pars.map((p) => {
    const e = want.get(key(o.path, p.name))
    if (!e) return { ...p }
    used.add(key(o.path, p.name))
    if (!editablePar(p) || typeof e.value !== typeof p.value || Object.is(e.value, p.value) || (typeof e.value === 'number' && !Number.isFinite(e.value))) return { ...p }
    changed.push({ op: o.name, label: p.label, before: p.value, after: e.value })
    return { ...p, value: e.value }
  }) }))
  const skipped = edits.filter((e) => !used.has(key(e.path, e.par))).map((e) => `${e.path}.${e.par}`)
  return { moment: { at: m.at, structure: { ...m.structure, ops } }, changed, skipped }
}

const clock = (at: number) => new Date(at).toLocaleTimeString()
const show = (v: TdPar['value']) => (typeof v === 'boolean' ? (v ? '켜짐' : '꺼짐') : typeof v === 'number' ? String(Math.round(v * 1000) / 1000) : `"${v}"`)

/**
 * 버전 메모: 어느 순간(또는 구간 시작)에서 갈라졌는지 · 구간이면 끝·기록 수·그 구간에서 기록된 바뀜(앞뒤 순간 비교 — momentChanges) · 바꾼 값.
 * range = 고른 구간의 순간들(시간 순, 첫째가 시작). 하나면 구간 아님.
 */
export function branchNoteText(range: readonly StructureMoment[], changed: ReturnType<typeof editedMoment>['changed']): string {
  const start = range[0]!, end = range.at(-1)!
  const parts = [range.length > 1 ? `구간 ${clock(start.at)}–${clock(end.at)}(${Math.round((end.at - start.at) / 1000)}초 · 기록 ${range.length}개)의 시작 순간에서 갈라짐` : `${clock(start.at)} 순간에서 갈라짐`]
  if (range.length > 1) {
    const seen: string[] = []
    for (let k = 1; k < range.length; k++) for (const w of momentChanges(range[k - 1]!.structure, range[k]!.structure)) if (!seen.includes(w)) seen.push(w)
    parts.push(seen.length ? `이 구간에 기록된 바뀜: ${seen.slice(0, 8).join(', ')}${seen.length > 8 ? ` 외 ${seen.length - 8}` : ''}` : '이 구간에 기록된 바뀜 없음')
  }
  parts.push(changed.length ? `바꾼 값: ${changed.map((c) => `${c.op}.${c.label} ${show(c.before)} → ${show(c.after)}`).join(', ')}` : '바꾼 값 없음(그 순간 값 그대로)')
  return parts.join(' · ')
}
