/**
 * 트랙의 음악 랙(MUSIC-RACK): 모듈 + 케이블. 순수 데이터 · 검사 · 편집 함수(모두 새 값을 돌려줌 — 명령 music.set 하나 = 실행 취소 한 칸).
 * 트랙에 rack이 있으면 소리는 체인 대신 랙이 낸다(체인은 지우지 않고 남김 — 랙을 빼면 그대로 돌아옴). ASSUMPTION(Claude 2026-11-15): 옛 체인을
 * 랙 패치로 자동 옮기지 않는다 — "랙 만들기"는 기본 소리 패치(노트 → 발진기 → VCA ← 엔벨로프 → 출력)로 시작.
 *
 * 연결 정책(패치 단위로 저장 · 편집기·엔진·검사가 같은 값을 읽음 — 섞지 않음):
 *  - chassis: 출력 하나 → 입력 여럿 · 여러 케이블이 한 입력에 들어오면 합산 · 같은 단자 쌍에는 케이블 하나 · 되먹임 허용(한 블록 늦게 읽음)
 *  - grid: 입력 하나에 케이블 하나(합치려면 믹서) · 지연 없는 되먹임은 거절
 * 케이블 조작(Chassis 매뉴얼 Patching): 감쇠 −2..2(1 = 그대로, 음수 = 뒤집음) · 오프셋 −10..10V(감쇠 뒤에 더함) · slew 0..1(1 = 약 1/3초) · slew 모양 −1..1(왼쪽 = 내림, 오른쪽 = 오름)
 */
import { rackDef, rackParam, rackPort, RACK_MODULES, type RackRow } from './music-rack-defs.ts'

export interface RackModule { id: string; type: string; row: RackRow; /** 줄 안 순서(작을수록 왼쪽) */ x: number; bypass: boolean; params: Record<string, number>; sample?: string; /** 버스를 따르지 않게 끊은 입력(체인 표시를 누름) */ unbus?: string[] }
export interface CableEnd { m: string; p: string }
export interface RackCable { id: string; from: CableEnd; to: CableEnd; atten?: number; offset?: number; slew?: number; shape?: number }
export interface MusicRack { policy: 'chassis' | 'grid'; modules: RackModule[]; cables: RackCable[] }

export const RACK_MAX_MODULES = 48
export const RACK_MAX_CABLES = 256

export function rackDefaults(type: string): Record<string, number> {
  const d = rackDef(type); const p: Record<string, number> = {}
  if (d) for (const x of d.params) p[x.id] = x.def
  return p
}

type Ids = (prefix: string) => string

/** 기본 소리 패치: 스텝 입력 → 네 파형(톱니) → 필터 → 밸브(vca) ← ADSR → 트랙 출력 */
export function defaultRack(newId: Ids, policy: MusicRack['policy'] = 'chassis'): MusicRack {
  const mk = (type: string, row: RackRow, x: number): RackModule => ({ id: newId('rm'), type, row, x, bypass: false, params: rackDefaults(type) })
  const keys = mk('keys', 0, 0), ton = mk('ton', 1, 0), env = mk('adsr', 1, 1), svf = mk('svf', 1, 2), van = mk('vanne', 2, 0), out = mk('out', 2, 1)
  const c = (fm: RackModule, fp: string, tm: RackModule, tp: string): RackCable => ({ id: newId('rc'), from: { m: fm.id, p: fp }, to: { m: tm.id, p: tp } })
  return {
    policy,
    modules: [keys, ton, env, svf, van, out],
    cables: [c(keys, 'vo', ton, 'p1'), c(keys, 'gate', env, 'gate'), c(ton, 'saw', svf, 'in'), c(svf, 'lp', van, 'in1'), c(env, 'env', van, 'cv1'), c(van, 'out1', out, 'in')],
  }
}

// ---------------------------------------------------------------- 검사
const isRec = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v)
const isNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v)
const ID_RE = /^[A-Za-z0-9_.:-]{1,80}$/
const isId = (v: unknown): v is string => typeof v === 'string' && ID_RE.test(v)

/** 지연 없는 되먹임 고리(모듈 순서로)가 있으면 그 모듈 ID 하나 */
export function rackCycle(r: Pick<MusicRack, 'modules' | 'cables'>): string | null {
  const adj = new Map<string, string[]>()
  for (const c of r.cables) { if (c.from.m === c.to.m) return c.from.m; (adj.get(c.from.m) ?? adj.set(c.from.m, []).get(c.from.m)!).push(c.to.m) }
  const state = new Map<string, number>()
  const visit = (m: string): string | null => {
    state.set(m, 1)
    for (const n of adj.get(m) ?? []) { const s = state.get(n); if (s === 1) return n; if (!s) { const r2 = visit(n); if (r2) return r2 } }
    state.set(m, 2); return null
  }
  for (const m of r.modules) if (!state.get(m.id)) { const x = visit(m.id); if (x) return x }
  return null
}

export function rackProblems(value: unknown, at: string, assetIds: Set<string>): string[] {
  const out: string[] = []
  if (!isRec(value)) return [`${at}: 객체가 아님`]
  for (const k of Object.keys(value)) if (!['policy', 'modules', 'cables'].includes(k)) out.push(`${at}: 모르는 칸 ${JSON.stringify(k).slice(0, 40)}`)
  if (value.policy !== 'chassis' && value.policy !== 'grid') out.push(`${at}.policy: chassis 또는 grid`)
  if (!Array.isArray(value.modules) || value.modules.length > RACK_MAX_MODULES) { out.push(`${at}.modules: 배열(${RACK_MAX_MODULES}개까지)`); return out }
  if (!Array.isArray(value.cables) || value.cables.length > RACK_MAX_CABLES) { out.push(`${at}.cables: 배열(${RACK_MAX_CABLES}개까지)`); return out }
  const mods = new Map<string, string>(), singles = new Set<string>()
  value.modules.forEach((m: unknown, i: number) => {
    const a = `${at}.modules[${i}]`
    if (!isRec(m)) { out.push(`${a}: 객체가 아님`); return }
    for (const k of Object.keys(m)) if (!['id', 'type', 'row', 'x', 'bypass', 'params', 'sample', 'unbus'].includes(k)) out.push(`${a}: 모르는 칸 ${JSON.stringify(k).slice(0, 40)}`)
    if (!isId(m.id) || mods.has(m.id as string)) { out.push(`${a}.id: 안정 ID(겹치지 않음)`); return }
    const d = typeof m.type === 'string' ? rackDef(m.type) : undefined
    if (!d) { out.push(`${a}.type: 모르는 랙 모듈`); return }
    mods.set(m.id as string, d.type)
    if (d.single) { if (singles.has(d.type)) out.push(`${a}: ${d.label}는 랙에 하나만`); singles.add(d.type) }
    if (m.row !== 0 && m.row !== 1 && m.row !== 2) out.push(`${a}.row: 0·1·2`)
    if (!isNum(m.x)) out.push(`${a}.x: 수`)
    if (typeof m.bypass !== 'boolean') out.push(`${a}.bypass: 참/거짓`)
    if (!isRec(m.params)) out.push(`${a}.params: 객체`)
    else for (const [k, v] of Object.entries(m.params)) { const p = rackParam(d, k); if (!p) out.push(`${a}.params: 모르는 값 ${k.slice(0, 40)}`); else if (!isNum(v) || v < p.min || v > p.max) out.push(`${a}.params.${k}: ${p.min}..${p.max}`) }
    if (m.sample !== undefined && (!d.sample || !isId(m.sample) || !assetIds.has(m.sample as string))) out.push(`${a}.sample: 이 작품의 자산 ID(샘플을 쓰는 모듈만)`)
    if (m.unbus !== undefined && (!Array.isArray(m.unbus) || m.unbus.some((p) => typeof p !== 'string' || !rackPort(d, 'in', p)?.bus))) out.push(`${a}.unbus: 버스를 따르는 입력 이름들`)
  })
  const pairs = new Set<string>(), inUse = new Map<string, number>(), cids = new Set<string>()
  value.cables.forEach((c: unknown, i: number) => {
    const a = `${at}.cables[${i}]`
    if (!isRec(c)) { out.push(`${a}: 객체가 아님`); return }
    for (const k of Object.keys(c)) if (!['id', 'from', 'to', 'atten', 'offset', 'slew', 'shape'].includes(k)) out.push(`${a}: 모르는 칸 ${JSON.stringify(k).slice(0, 40)}`)
    if (!isId(c.id) || cids.has(c.id as string)) out.push(`${a}.id: 안정 ID(겹치지 않음)`); else cids.add(c.id as string)
    const end = (e: unknown, side: 'in' | 'out'): string | null => {
      if (!isRec(e) || !isId(e.m) || typeof e.p !== 'string') return null
      const t = mods.get(e.m as string); const d = t ? rackDef(t) : undefined
      return d && rackPort(d, side, e.p) ? `${e.m}:${e.p}` : null
    }
    const f = end(c.from, 'out'), t = end(c.to, 'in')
    if (!f) out.push(`${a}.from: 있는 모듈의 출력 단자`)
    if (!t) out.push(`${a}.to: 있는 모듈의 입력 단자`)
    if (f && t) { const k = `${f}>${t}`; if (pairs.has(k)) out.push(`${a}: 같은 단자 쌍에는 케이블 하나`); pairs.add(k); inUse.set(t, (inUse.get(t) ?? 0) + 1) }
    const rng = (v: unknown, lo: number, hi: number, name: string) => { if (v !== undefined && (!isNum(v) || v < lo || v > hi)) out.push(`${a}.${name}: ${lo}..${hi}`) }
    rng(c.atten, -2, 2, 'atten'); rng(c.offset, -10, 10, 'offset'); rng(c.slew, 0, 1, 'slew'); rng(c.shape, -1, 1, 'shape')
  })
  if (value.policy === 'grid') {
    for (const [t, n] of inUse) if (n > 1) out.push(`${at}: grid 패치는 입력 하나에 케이블 하나(${t}) — 합치려면 믹서`)
    if (out.length === 0) { const c = rackCycle(value as unknown as MusicRack); if (c) out.push(`${at}: grid 패치에서 지연 없는 되먹임(${c})`) }
  }
  return out
}

// ---------------------------------------------------------------- 편집(새 값)
const nextX = (r: MusicRack, row: RackRow) => r.modules.filter((m) => m.row === row).reduce((a, m) => Math.max(a, m.x + 1), 0)

export function addRackModule(r: MusicRack, type: string, newId: Ids, row?: RackRow): { rack: MusicRack; id: string } {
  const d = rackDef(type)
  if (!d) throw new Error(`모르는 랙 모듈 ${type}`)
  if (d.single && r.modules.some((m) => m.type === type)) throw new Error(`${d.label}는 랙에 하나만 둘 수 있어요`)
  if (r.modules.length >= RACK_MAX_MODULES) throw new Error(`랙 모듈은 ${RACK_MAX_MODULES}개까지`)
  const rr = row ?? d.row, id = newId('rm')
  return { rack: { ...r, modules: [...r.modules, { id, type, row: rr, x: nextX(r, rr), bypass: false, params: rackDefaults(type) }] }, id }
}
export function removeRackModule(r: MusicRack, id: string): MusicRack {
  return { ...r, modules: r.modules.filter((m) => m.id !== id), cables: r.cables.filter((c) => c.from.m !== id && c.to.m !== id) }
}
export function moveRackModule(r: MusicRack, id: string, row: RackRow, x: number): MusicRack {
  return { ...r, modules: r.modules.map((m) => (m.id === id ? { ...m, row, x } : m)) }
}
export function setRackParam(r: MusicRack, id: string, param: string, value: number): MusicRack {
  return { ...r, modules: r.modules.map((m) => { if (m.id !== id) return m; const d = rackDef(m.type), p = d && rackParam(d, param); if (!p) return m; let v = Math.min(p.max, Math.max(p.min, value)); if (p.int) v = Math.round(v); return { ...m, params: { ...m.params, [param]: v } } }) }
}
export function setRackBypass(r: MusicRack, id: string, bypass: boolean): MusicRack { return { ...r, modules: r.modules.map((m) => (m.id === id ? { ...m, bypass } : m)) } }
export function resetRackModule(r: MusicRack, id: string): MusicRack { return { ...r, modules: r.modules.map((m) => (m.id === id ? { ...m, params: rackDefaults(m.type) } : m)) } }
export function setRackSample(r: MusicRack, id: string, sample: string | undefined): MusicRack { return { ...r, modules: r.modules.map((m) => { if (m.id !== id) return m; const { sample: _s, ...rest } = m; return sample ? { ...rest, sample } : rest }) } }
export function setBusLink(r: MusicRack, id: string, port: string, linked: boolean): MusicRack {
  return { ...r, modules: r.modules.map((m) => { if (m.id !== id) return m; const set = new Set(m.unbus ?? []); if (linked) set.delete(port); else set.add(port); const { unbus: _u, ...rest } = m; return set.size ? { ...rest, unbus: [...set] } : rest }) }
}
/** 같은 종류 모듈로 값 붙여넣기(바이패스·연결은 그대로) */
export function pasteRackParams(r: MusicRack, id: string, params: Record<string, number>): MusicRack {
  return { ...r, modules: r.modules.map((m) => (m.id === id ? { ...m, params: { ...rackDefaults(m.type), ...Object.fromEntries(Object.entries(params).filter(([k]) => { const d = rackDef(m.type); return !!(d && rackParam(d, k)) })) } } : m)) }
}

export type ConnectResult = { ok: true; rack: MusicRack; id: string; replaced?: string } | { ok: false; why: string }
/** 출력 → 입력 케이블. chassis: 같은 쌍이면 거절, 아니면 더함(합산). grid: 그 입력의 옛 케이블을 바꿈(입력당 하나) · 지연 없는 되먹임 거절 */
export function connectRack(r: MusicRack, from: CableEnd, to: CableEnd, newId: Ids): ConnectResult {
  const fm = r.modules.find((m) => m.id === from.m), tm = r.modules.find((m) => m.id === to.m)
  const fd = fm && rackDef(fm.type), td = tm && rackDef(tm.type)
  if (!fd || !rackPort(fd, 'out', from.p)) return { ok: false, why: '출력 단자가 아님' }
  if (!td || !rackPort(td, 'in', to.p)) return { ok: false, why: '입력 단자가 아님' }
  if (r.cables.some((c) => c.from.m === from.m && c.from.p === from.p && c.to.m === to.m && c.to.p === to.p)) return { ok: false, why: '이미 같은 두 단자를 잇는 케이블이 있어요' }
  if (r.cables.length >= RACK_MAX_CABLES) return { ok: false, why: `케이블은 ${RACK_MAX_CABLES}개까지` }
  const id = newId('rc')
  let cables = [...r.cables, { id, from: { ...from }, to: { ...to } }], replaced: string | undefined
  if (r.policy === 'grid') {
    const old = r.cables.find((c) => c.to.m === to.m && c.to.p === to.p)
    if (old) { replaced = old.id; cables = cables.filter((c) => c.id !== old.id) }
    if (rackCycle({ modules: r.modules, cables })) return { ok: false, why: 'grid 패치는 지연 없는 되먹임을 받지 않아요' }
  }
  return { ok: true, rack: { ...r, cables }, id, ...(replaced ? { replaced } : {}) }
}
export function disconnectRack(r: MusicRack, cableId: string): MusicRack { return { ...r, cables: r.cables.filter((c) => c.id !== cableId) } }
/** 케이블 한쪽 끝을 다른 단자로(입력 끝 또는 출력 끝). 실패하면 원래 그대로 */
export function moveCableEnd(r: MusicRack, cableId: string, end: 'from' | 'to', to: CableEnd, newId: Ids): ConnectResult {
  const c = r.cables.find((x) => x.id === cableId)
  if (!c) return { ok: false, why: '케이블이 없어요' }
  const without = disconnectRack(r, cableId)
  const res = end === 'to' ? connectRack(without, c.from, to, newId) : connectRack(without, to, c.to, newId)
  if (!res.ok) return res
  // 케이블 조작(감쇠 등)은 옮긴 케이블에 그대로
  const { id: _i, from: _f, to: _t, ...mods } = c
  return { ...res, rack: { ...res.rack, cables: res.rack.cables.map((x) => (x.id === res.id ? { ...x, ...mods } : x)) } }
}
export function setCableMods(r: MusicRack, cableId: string, mods: { atten?: number; offset?: number; slew?: number; shape?: number } | 'reset'): MusicRack {
  return { ...r, cables: r.cables.map((c) => { if (c.id !== cableId) return c; if (mods === 'reset') return { id: c.id, from: c.from, to: c.to }; const n = { ...c, ...mods }; return n }) }
}
/** 입력 단자가 지금 무엇을 받는지: 케이블들 · 버스 · 아무것도(기본값) */
export function inputSource(r: MusicRack, m: RackModule, port: string): { kind: 'cables'; cables: RackCable[] } | { kind: 'bus'; bus: string } | { kind: 'none' } {
  const cs = r.cables.filter((c) => c.to.m === m.id && c.to.p === port)
  if (cs.length) return { kind: 'cables', cables: cs }
  const d = rackDef(m.type), p = d && rackPort(d, 'in', port)
  if (p?.bus && r.policy === 'chassis' && !(m.unbus ?? []).includes(port)) return { kind: 'bus', bus: p.bus }
  return { kind: 'none' }
}
export const rackTypes = (): string[] => RACK_MODULES.map((d) => d.type)
