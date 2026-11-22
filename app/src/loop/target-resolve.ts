/**
 * I119-B(#119 B절) — 저장·재열기·세션 변경 뒤 **같은 대상**에 다시 잇는다. 이슈 원문:
 * "안정 ID가 있으면 우선하고, 이름/경로로 찾는 경우에도 객체와 자료형을 확인한다. 대상이 바뀌거나 후보가 여럿이면 기존 연결을 미해결 상태로 드러내고
 *  사용자가 다시 고르게 한다. 예전 작품의 링크를 열 수 있고, 다른 객체에 조용히 적용하지 않는 것이 합격이다."
 *
 * 판정(ASSUMPTION I119-RESOLVE — DECISIONS_CURRENT):
 *  - 안정 ID(expect.uid)가 있고 구조의 연산자도 uid를 주면 ID가 이긴다: 같은 ID가 다른 경로에 있으면 그 경로로 잇는다('moved' — 이름이 바뀐 것),
 *    그 경로에 다른 ID가 있으면 미해결(같은 이름의 다른 대상).
 *  - ID가 없으면 경로 + 종류(type·family) + 값 종류(number/boolean)를 확인한다. 하나라도 다르면 미해결.
 *  - 경로에 없으면 **고르지 않는다**: 같은 이름·같은 종류 후보를 모아 보여 주기만 한다(후보가 하나여도 이름만으로는 같은 대상이라는 증거가 아님).
 *  - expect가 없는 옛 작품: 경로가 있으면 그대로(예전처럼), 없으면 미해결.
 *  - 구조를 아직 못 받았으면 'unchecked' — expect가 있는 잇기는 보내지 않고 기다림, 옛 잇기는 예전 동작 그대로(다리가 경로를 다시 확인).
 *
 * ID의 두 갈래(I119-B 남은 몫 · ASSUMPTION I119-UID-SCOPE): 다리가 주는 uid가
 *  - `s:<자리>:<값>`이면 **그 프로그램 세션 안에서만** 같은 ID(TD OP.id · Blender 물체 session_uid — 다시 열면 바뀜). 자리가 같을 때만 비교하고,
 *    자리가 다르면(그 프로그램을 다시 켬) ID로는 말하지 않고 경로+종류로 확인한다.
 *  - 그 밖(예: `p:max:<패치>#obj-3` · `p:bmod:<persistent_uid>`)은 **파일에 저장되는 ID** — 다시 열어도 같아서 언제나 비교한다.
 *  같은 ID가 여럿이어도 그중 하나가 원래 경로에 있으면 그것(복제본이 생긴 것 — 원래 대상은 그대로).
 */
import type { ExternalBinding, TargetExpect } from '../model/types.ts'
import type { TdOp, TdStructure } from './td-structure.ts'
import type { BlendScene } from './blend-sidecar.ts'

export type Resolution =
  | { state: 'same'; path: string }
  | { state: 'moved'; path: string; from: string; why: string }
  | { state: 'unchecked'; why: string }
  | { state: 'unresolved'; why: string; candidates: string[] }

/** 세션 ID의 자리(`s:<자리>:`) — 파일에 저장되는 ID는 'file'. 자리가 같은 ID끼리만 비교함 */
export const uidScope = (uid: string): string => uid.startsWith('s:') ? uid.slice(0, uid.indexOf(':', 2) + 1 || uid.length) : 'file'
const valueTypeOf = (v: unknown): TargetExpect['valueType'] | undefined => typeof v === 'boolean' ? 'boolean' : typeof v === 'number' ? 'number' : undefined
const nameOf = (path: string) => path.slice(path.lastIndexOf('/') + 1)

/** 잇기를 만들 때 구조에서 본 것을 적어 둠(그 프로그램이 준 것만 — 지어 넣지 않음) */
export function expectFrom(op: TdOp, par?: string): TargetExpect {
  const p = par ? op.pars.find((x) => x.name === par) : undefined, vt = valueTypeOf(p?.value)
  return { ...(op.uid ? { uid: op.uid } : {}), type: op.type, family: op.family, ...(vt ? { valueType: vt } : {}) }
}

/** 그 구조에서 이 잇기가 가리키는 대상(TD 채널은 path·chan, 나머지는 path·par) */
export function resolveTarget(b: ExternalBinding, s: TdStructure | null | undefined): Resolution {
  if (b.program === 'midi' || b.program === 'mic') return { state: 'same', path: b.path }
  if (!s) return { state: 'unchecked', why: '그 프로그램의 구조를 아직 못 받았어요' }
  const x = b.expect, par = 'par' in b ? b.par : null
  const check = (o: TdOp): string | null => {
    if (x?.type && o.type !== x.type) return `${o.path}의 종류가 ${x.type}에서 ${o.type}(으)로 바뀌었어요`
    if (x?.family && o.family !== x.family) return `${o.path}의 갈래가 ${x.family}에서 ${o.family}(으)로 바뀌었어요`
    if (b.program === 'td') return o.chans && !o.chans.includes(b.chan) ? `${o.path}에 채널 ${b.chan}이 없어요` : null
    const p = par ? o.pars.find((q) => q.name === par) : undefined
    if (p && x?.valueType && valueTypeOf(p.value) && valueTypeOf(p.value) !== x.valueType) return `${o.path}.${par}의 값 종류가 ${x.valueType}에서 ${valueTypeOf(p.value)}(으)로 바뀌었어요`
    return null
  }
  const at = s.ops.find((o) => o.path === b.path)
  if (x?.uid) {
    const scope = uidScope(x.uid), comparable = (o: TdOp) => !!o.uid && uidScope(o.uid) === scope
    const byId = s.ops.filter((o) => comparable(o) && o.uid === x.uid)
    const one = byId.length === 1 ? byId[0]! : byId.find((o) => o.path === b.path)
    if (one) {
      const bad = check(one)
      if (bad) return { state: 'unresolved', why: bad, candidates: [] }
      return one.path === b.path ? { state: 'same', path: one.path } : { state: 'moved', path: one.path, from: b.path, why: `같은 ID의 대상이 ${one.path}(으)로 옮겨졌어요(이름·자리 바뀜)` }
    }
    if (byId.length > 1) return { state: 'unresolved', why: `같은 ID가 ${byId.length}곳에 있어요(복제된 것 — 어느 것이 원래 대상인지 몰라요)`, candidates: byId.map((o) => o.path) }
    if (at && comparable(at)) return { state: 'unresolved', why: `${b.path}에 다른 대상이 있어요(ID가 다름 — 지우고 같은 이름으로 다시 만든 것일 수 있음)`, candidates: [] }
  }
  if (at) {
    const bad = check(at)
    return bad ? { state: 'unresolved', why: bad, candidates: [] } : { state: 'same', path: at.path }
  }
  const want = nameOf(b.path)
  const cands = s.ops.filter((o) => (o.name === want || nameOf(o.path) === want) && (!x?.type || o.type === x.type) && !check(o)).map((o) => o.path)
  return { state: 'unresolved', why: cands.length ? `${b.path}가 없어요 — 같은 이름 후보 ${cands.length}곳(이름만으로는 같은 대상인지 몰라 고르지 않아요)` : `${b.path}가 없어요(지워졌거나 이름이 바뀜)`, candidates: cands }
}
/**
 * 미해결 잇기를 사람이 **바로 다시 고를** 후보(I119-B 남은 몫): 그 구조에서 잇기와 같은 종류·갈래이고 그 값(채널·파라미터)과 값 종류가 맞는 대상.
 * 이름이 같은 것 · 원래 경로에 있는 것 먼저, 최대 limit개. 고르지 않는다 — 사람이 누른 것만 잇는다(repickBinding).
 */
export function repickCandidates(b: ExternalBinding, s: TdStructure | null | undefined, limit = 8): string[] {
  if (!s || b.program === 'midi' || b.program === 'mic') return []
  const x = b.expect, par = 'par' in b ? b.par : null, want = nameOf(b.path)
  const fits = (o: TdOp) => (!x?.type || o.type === x.type) && (!x?.family || o.family === x.family)
    && (b.program === 'td' ? !!o.chans?.includes(b.chan) : !!par && o.pars.some((p) => p.name === par && (!x?.valueType || valueTypeOf(p.value) === x.valueType)))
  const rank = (o: TdOp) => (o.path === b.path ? 0 : nameOf(o.path) === want || o.name === want ? 1 : 2)
  return s.ops.filter(fits).sort((a, c) => rank(a) - rank(c)).slice(0, limit).map((o) => o.path)
}
/** 사람이 고른 후보로 잇기를 다시 씀: 경로와 그 대상의 지금 모습(expect — 안정 ID 포함)만 바뀌고 나머지(채널·파라미터·이름표)는 그대로 */
export function repickBinding(b: ExternalBinding, s: TdStructure, path: string): ExternalBinding | null {
  const o = s.ops.find((q) => q.path === path)
  if (!o || !repickCandidates(b, s, Infinity).includes(path)) return null
  return { ...b, path, expect: expectFrom(o, 'par' in b ? b.par : undefined) }
}
/** 지금 그 대상에 써도 되나(보내기 판정): moved는 새 경로로 · unchecked는 expect가 있으면 기다림 */
export function writePath(b: ExternalBinding, r: Resolution): { path: string } | { wait: string } {
  if (r.state === 'same' || r.state === 'moved') return { path: r.path }
  if (r.state === 'unchecked') return b.expect ? { wait: r.why } : { path: b.path }
  return { wait: r.why }
}

// ---- 내장 Blender GN 입력(BlendInputLink: ref + input 이름 + 선택 inputId = Blender 소켓 identifier)
export interface GnTarget { ref: { object: string; modifier: string; group: string }; input: string; inputId?: string }
export type GnResolution = { state: 'same' | 'moved'; input: string; why?: string } | { state: 'unchecked'; why: string } | { state: 'unresolved'; why: string; candidates: string[] }
export function resolveGnInput(l: GnTarget, scene: BlendScene | null | undefined): GnResolution {
  if (!scene) return { state: 'unchecked', why: '장면을 아직 안 읽었어요' }
  const g = scene.groups.find((x) => x.name === l.ref.group)
  if (!g) return { state: 'unresolved', why: `그룹 ${l.ref.group}이 없어요`, candidates: [] }
  const ins = g.interface.filter((i) => i.dir === 'in')
  if (l.inputId) {
    const byId = ins.filter((i) => i.id === l.inputId)
    if (byId.length === 1) return byId[0]!.name === l.input ? { state: 'same', input: l.input } : { state: 'moved', input: byId[0]!.name, why: `입력 이름이 '${l.input}'에서 '${byId[0]!.name}'(으)로 바뀌었어요(같은 소켓 ID)` }
    const named = ins.find((i) => i.name === l.input)
    if (named?.id) return { state: 'unresolved', why: `'${l.input}' 이름의 입력이 다른 소켓이에요(ID가 다름)`, candidates: [] }
  }
  const same = ins.filter((i) => i.name === l.input)
  if (same.length === 1) return { state: 'same', input: l.input }
  if (same.length > 1) return { state: 'unresolved', why: `'${l.input}' 이름의 입력이 ${same.length}개예요`, candidates: same.map((i) => i.id ?? `#${i.index}`) }
  return { state: 'unresolved', why: `입력 '${l.input}'이 없어요`, candidates: [] }
}
