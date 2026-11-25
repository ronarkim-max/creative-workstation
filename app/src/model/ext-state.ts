/**
 * EXT-STATE-01(가이드 P0-03 "하나의 프로젝트로 모든 프로그램의 작업 상태 저장·복원"): 작품 파일 안의 바깥 앱 상태.
 *
 * 담는 것 = **우리가 그 앱에 보낸·지은 것**(되돌리지 않은 것) + 저장 때 다리가 읽은 그 앱 구조의 **사본**(비교용).
 *  - sets: 앱이 그 앱 값 하나에 보낸 마지막 값(TD 매개변수 · Max UI 상자 값 · Live 장치 값)
 *  - plugs: 앱이 TD에 꽂은 조각(우리 /cw_plugged 안에만 다시 만듦)
 *  - builds: 앱이 MCP로 그 앱 안에 지은 것(이름 붙은 짓기 — 다시 지을 때 이미 있으면 그 앱 쪽이 덮지 않고 거절)
 *  - structure: 저장 때 그 앱 구조(읽기 전용 사본 — 사람의 .toe/.maxpat/.als 파일이 아니며 그 파일에 쓰지 않음)
 * 다시 열 때는 비교해 보여 주기만 하고, 사람이 '복원'을 누를 때 **우리 몫만**(sets·plugs·builds) 기존 다리 명령으로 보낸다.
 * 모양 검사는 여기(작품 파일 형식 format.ts가 부름). 비교·담기 계산은 loop/ext-state.ts, 실행은 app/ext-state-run.ts.
 */

export type ExtApp = 'td' | 'max' | 'ableton'
export const EXT_APPS: readonly ExtApp[] = ['td', 'max', 'ableton']

export interface ExtPar { name: string; label: string; value: string | number | boolean; mode: 'constant' | 'expression' | 'export' | 'bind'; expr?: string; keys?: [number, number][]; range?: [number, number] }
export interface ExtOp { path: string; name: string; type: string; family: string; x: number; y: number; inputs: string[]; refs: string[]; pars: ExtPar[]; chans?: string[]; uid?: string }
export interface ExtStructure { v: 1; root: string; ops: ExtOp[] }

/** 앱이 보낸 값 하나(같은 자리 마지막 값). uid = 보낼 때 본 그 대상의 안정 ID(I119-B — 이름이 바뀌어도 찾음) */
export interface ExtSavedSet { path: string; par: string; value: number | boolean; label: string; uid?: string }
export interface ExtSavedPlug { id: string; root: string; ops: ExtOp[]; label: string; bind?: Record<string, string> }
export interface ExtAppState {
  /** 이 앱 몫을 마지막으로 담은 시각(ms) */
  savedAt: number
  sets: ExtSavedSet[]
  plugs: ExtSavedPlug[]
  builds: string[]
  /** 저장 때 다리가 읽은 구조 사본(없으면 그때 연결 안 됨 또는 너무 커서 뺌 — structureOmitted) */
  structure?: ExtStructure
  structureAt?: number
  structureOmitted?: 'too-large'
}
export interface ExternalState { v: 1; apps: Partial<Record<ExtApp, ExtAppState>> }

export const EXT_LIMITS = { sets: 2000, plugs: 64, builds: 64, ops: 2000, pars: 600, text: 4096, keys: 4096 } as const

const isRec = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v)
const str = (v: unknown, max: number = EXT_LIMITS.text) => typeof v === 'string' && v.length <= max
const fin = (v: unknown) => typeof v === 'number' && Number.isFinite(v)
const only = (o: Record<string, unknown>, keys: readonly string[]) => Object.keys(o).find((k) => !keys.includes(k))
const PATH = /^\/[^\u0000-\u001f]{0,255}$/ // eslint-disable-line no-control-regex

function opProblem(o: unknown, at: string): string | null {
  if (!isRec(o)) return `${at}: 물체가 아님`
  const extra = only(o, ['path', 'name', 'type', 'family', 'x', 'y', 'inputs', 'refs', 'pars', 'chans', 'uid']); if (extra) return `${at}: 모르는 칸 ${extra}`
  if (!str(o.path, 256) || !str(o.name, 256) || !str(o.type, 128) || !str(o.family, 32)) return `${at}: path·name·type·family 글`
  if (!fin(o.x) || !fin(o.y)) return `${at}: x·y 수`
  for (const k of ['inputs', 'refs'] as const) { const l = o[k]; if (!Array.isArray(l) || l.length > 256 || l.some((s) => !str(s, 256))) return `${at}.${k}: 글 목록` }
  if (o.chans !== undefined && (!Array.isArray(o.chans) || o.chans.length > 256 || o.chans.some((s) => !str(s, 128)))) return `${at}.chans: 글 목록`
  if (o.uid !== undefined && !str(o.uid, 128)) return `${at}.uid: 짧은 글`
  if (!Array.isArray(o.pars) || o.pars.length > EXT_LIMITS.pars) return `${at}.pars: 목록(${EXT_LIMITS.pars}개까지)`
  for (const [i, p] of o.pars.entries()) {
    const pa = `${at}.pars[${i}]`
    if (!isRec(p)) return `${pa}: 물체가 아님`
    const x = only(p, ['name', 'label', 'value', 'mode', 'expr', 'keys', 'range']); if (x) return `${pa}: 모르는 칸 ${x}`
    if (!str(p.name, 128) || !str(p.label, 256)) return `${pa}: name·label 글`
    if (!(str(p.value) || fin(p.value) || typeof p.value === 'boolean')) return `${pa}.value: 글·수·참거짓`
    if (!['constant', 'expression', 'export', 'bind'].includes(p.mode as string)) return `${pa}.mode`
    if (p.expr !== undefined && !str(p.expr)) return `${pa}.expr: 글`
    if (p.keys !== undefined && (!Array.isArray(p.keys) || p.keys.length > EXT_LIMITS.keys || p.keys.some((k) => !Array.isArray(k) || k.length !== 2 || !fin(k[0]) || !fin(k[1])))) return `${pa}.keys: [수, 수] 목록`
    if (p.range !== undefined && (!Array.isArray(p.range) || p.range.length !== 2 || !fin(p.range[0]) || !fin(p.range[1]))) return `${pa}.range: [수, 수]`
  }
  return null
}

function structureProblem(s: unknown, at: string): string | null {
  if (!isRec(s)) return `${at}: 물체가 아님`
  const extra = only(s, ['v', 'root', 'ops']); if (extra) return `${at}: 모르는 칸 ${extra}`
  if (s.v !== 1 || !str(s.root, 256)) return `${at}: v 1 · root 글`
  if (!Array.isArray(s.ops) || s.ops.length > EXT_LIMITS.ops) return `${at}.ops: 목록(${EXT_LIMITS.ops}개까지)`
  for (const [i, o] of s.ops.entries()) { const bad = opProblem(o, `${at}.ops[${i}]`); if (bad) return bad }
  return null
}

function appProblem(a: unknown, at: string): string | null {
  if (!isRec(a)) return `${at}: 물체가 아님`
  const extra = only(a, ['savedAt', 'sets', 'plugs', 'builds', 'structure', 'structureAt', 'structureOmitted']); if (extra) return `${at}: 모르는 칸 ${extra}`
  if (!fin(a.savedAt) || (a.savedAt as number) < 0) return `${at}.savedAt: 시각(ms)`
  if (!Array.isArray(a.sets) || a.sets.length > EXT_LIMITS.sets) return `${at}.sets: 목록`
  const seen = new Set<string>()
  for (const [i, s] of a.sets.entries()) {
    const sa = `${at}.sets[${i}]`
    if (!isRec(s)) return `${sa}: 물체가 아님`
    const x = only(s, ['path', 'par', 'value', 'label', 'uid']); if (x) return `${sa}: 모르는 칸 ${x}`
    if (!str(s.path, 256) || !PATH.test(s.path as string) || !str(s.par, 128) || !/^[\w.:-]{1,128}$/.test(s.par as string)) return `${sa}: path(/로 시작)·par 이름`
    if (!(fin(s.value) || typeof s.value === 'boolean')) return `${sa}.value: 수·참거짓`
    if (!str(s.label, 256)) return `${sa}.label: 글`
    if (s.uid !== undefined && !str(s.uid, 128)) return `${sa}.uid: 짧은 글`
    const k = `${s.path as string}\u0000${s.par as string}`; if (seen.has(k)) return `${sa}: 같은 자리가 두 번`; seen.add(k)
  }
  if (!Array.isArray(a.plugs) || a.plugs.length > EXT_LIMITS.plugs) return `${at}.plugs: 목록`
  const plugIds = new Set<string>()
  for (const [i, p] of a.plugs.entries()) {
    const pa = `${at}.plugs[${i}]`
    if (!isRec(p)) return `${pa}: 물체가 아님`
    const x = only(p, ['id', 'root', 'ops', 'label', 'bind']); if (x) return `${pa}: 모르는 칸 ${x}`
    if (!str(p.id, 64) || !/^[\w-]{1,64}$/.test(p.id as string) || plugIds.has(p.id as string)) return `${pa}.id: 짧은 이름(겹치지 않게)`
    plugIds.add(p.id as string)
    if (!str(p.root, 256) || !str(p.label, 256)) return `${pa}: root·label 글`
    if (!Array.isArray(p.ops) || p.ops.length < 1 || p.ops.length > 120) return `${pa}.ops: 1~120개`
    for (const [j, o] of p.ops.entries()) { const bad = opProblem(o, `${pa}.ops[${j}]`); if (bad) return bad }
    if (p.bind !== undefined && (!isRec(p.bind) || Object.keys(p.bind).length > 240 || Object.values(p.bind).some((v) => !str(v, 256)))) return `${pa}.bind: 글 짝`
  }
  if (!Array.isArray(a.builds) || a.builds.length > EXT_LIMITS.builds || a.builds.some((b) => !str(b, 128) || !/^[\w.-]{1,128}$/.test(b as string)) || new Set(a.builds).size !== a.builds.length) return `${at}.builds: 짓기 이름 목록(겹치지 않게)`
  if (a.structure !== undefined) { const bad = structureProblem(a.structure, `${at}.structure`); if (bad) return bad }
  if (a.structureAt !== undefined && !fin(a.structureAt)) return `${at}.structureAt: 시각(ms)`
  if (a.structureOmitted !== undefined && a.structureOmitted !== 'too-large') return `${at}.structureOmitted: too-large만`
  return null
}

/** 작품 파일의 `external` 칸 검사(정확한 모양 — 모르는 칸 거절). null = 괜찮음 */
export function extStateProblem(value: unknown): string | null {
  if (!isRec(value)) return 'external: 물체가 아님'
  const extra = only(value, ['v', 'apps']); if (extra) return `external: 모르는 칸 ${extra}`
  if (value.v !== 1) return 'external.v: 1만'
  if (!isRec(value.apps)) return 'external.apps: 물체가 아님'
  for (const [k, a] of Object.entries(value.apps)) {
    if (!(EXT_APPS as readonly string[]).includes(k)) return `external.apps: 모르는 앱 ${k.slice(0, 40)} (td·max·ableton만 — 내장 Blender·Pd는 작품 안에 이미 있음)`
    const bad = appProblem(a, `external.apps.${k}`); if (bad) return bad
  }
  return null
}
