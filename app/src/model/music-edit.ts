/**
 * 음악 편집 함수(MUSIC-V1). 모두 순수: 옛 MusicSection을 받아 새 것을 돌려준다(옛 것은 그대로). 화면·AI·시험이 같은 함수를 쓰고,
 * 결과를 'music.set' 명령 하나로 넣으면 실행 취소 한 칸이다(드래그로 칠하기는 몸짓 하나 = 한 칸).
 * ID는 부르는 쪽이 준 newId()로만 만든다(시험에서 고정 가능). 복제·붙여넣기는 새 ID, 회전·이동은 ID를 같이 옮긴다(벤치마크 3절 1).
 */
import { moduleDef, clampParam } from './music-modules.ts'
import {
  ACCENT_ADD, DIV_TICKS, MUSIC_MAX_STEPS, MUSIC_MAX_TRACKS, defaultParams, emptyMusic, newStep,
  MASTER_DEFAULT_CLIP, MASTER_DEFAULT_LIMITER,
  type MusicAsset, type MusicMaster, type MusicModule, type MusicSection, type MusicTrack, type Step, type StepCond, type TrackDiv,
} from './music.ts'

export type NewId = (prefix: string) => string
export { ACCENT_ADD, DIV_TICKS }

/** 앱이 만드는 생성음 이름(파일 없음 — loop/music-samples.ts가 같은 이름에서 같은 소리를 만든다) */
export const BUILTIN_SAMPLES = ['kick', 'snare', 'hat', 'clap', 'break'] as const
export type BuiltinSample = (typeof BUILTIN_SAMPLES)[number]
export const BUILTIN_LABEL: Record<BuiltinSample, string> = { kick: '생성음 킥', snare: '생성음 스네어', hat: '생성음 햇', clap: '생성음 클랩', break: '생성음 브레이크(4박)' }

export type TrackPreset = 'kick' | 'hat' | 'snare' | 'bass' | 'chord' | 'perc' | 'lead' | 'slice' | 'empty'
export const TRACK_PRESETS: { id: TrackPreset; label: string }[] = [
  { id: 'kick', label: '킥(원샷)' }, { id: 'hat', label: '햇(원샷)' }, { id: 'snare', label: '스네어(원샷)' }, { id: 'bass', label: 'FM 베이스' },
  { id: 'chord', label: '화음(신스+필터)' }, { id: 'perc', label: 'FM 퍼커션' }, { id: 'lead', label: '디튠드 소우' }, { id: 'slice', label: '슬라이스(브레이크)' },
  { id: 'empty', label: '빈 트랙' },
]

export function makeModule(type: string, newId: NewId, extra: Partial<MusicModule> = {}): MusicModule {
  const def = moduleDef(type)
  if (!def) throw new Error(`모르는 모듈 ${type}`)
  const m: MusicModule = { id: newId('m'), type, bypass: false, params: defaultParams(def), ...extra }
  if (def.targets && !m.targets) m.targets = []
  return m
}

function ensureBuiltin(music: MusicSection, name: BuiltinSample, newId: NewId): [MusicSection, string] {
  const have = music.assets.find((a) => a.kind === 'builtin' && a.builtin === name)
  if (have) return [music, have.id]
  const a: MusicAsset = { id: newId('a'), name: BUILTIN_LABEL[name], kind: 'builtin', builtin: name }
  return [{ ...music, assets: [...music.assets, a] }, a.id]
}

const steps16 = (newId: NewId, n = 16): Step[] => Array.from({ length: n }, () => newStep(newId('s')))

/** 트랙 더하기(프리셋 = 시작 체인). 빈 프로젝트에서도 같은 조작으로 */
export function addTrack(music: MusicSection | undefined, preset: TrackPreset, newId: NewId, name?: string): { music: MusicSection; trackId: string } {
  let m = music ?? emptyMusic()
  if (m.tracks.length >= MUSIC_MAX_TRACKS) throw new Error(`트랙은 ${MUSIC_MAX_TRACKS}개까지`)
  const chain: MusicModule[] = []
  let pitch = 60, label = name
  const sampler = (s: BuiltinSample, params: Record<string, number> = {}) => { const [m2, id] = ensureBuiltin(m, s, newId); m = m2; const mod = makeModule('sampler', newId, { sample: id }); Object.assign(mod.params, params); chain.push(mod) }
  switch (preset) {
    case 'kick': sampler('kick'); label ??= '킥'; pitch = 36; break
    case 'hat': sampler('hat', { gain: 0.6 }); label ??= '햇'; pitch = 42; break
    case 'snare': sampler('snare', { gain: 0.8 }); label ??= '스네어'; pitch = 38; break
    case 'bass': { const fm = makeModule('fm', newId); Object.assign(fm.params, { ratio: 1, index: 2.5, idxDecay: 0.15, sustain: 0.8, release: 0.08 }); chain.push(fm); label ??= 'FM 베이스'; pitch = 36; break }
    case 'chord': chain.push(makeModule('osc', newId), makeModule('filter', newId)); label ??= '화음'; pitch = 60; break
    case 'perc': chain.push(makeModule('fmperc', newId)); label ??= 'FM 퍼커션'; pitch = 48; break
    case 'lead': chain.push(makeModule('supersaw', newId)); label ??= '소우'; pitch = 60; break
    case 'slice': sampler('break', { slices: 4 }); label ??= '슬라이스'; pitch = 60; break
    case 'empty': label ??= '트랙'; break
  }
  const t: MusicTrack = {
    id: newId('t'), name: label ?? '트랙', color: m.tracks.length % 16, length: 16, div: '1/16', offset: 0, pitch, velocity: 100, gate: 0.5,
    mode: 'pulse', mute: false, solo: false, steps: steps16(newId, 16), chain, mix: { gain: 0, pan: 0, send: 0 },
  }
  return { music: { ...m, tracks: [...m.tracks, t] }, trackId: t.id }
}

const mapTrack = (music: MusicSection, id: string, f: (t: MusicTrack) => MusicTrack): MusicSection => {
  if (!music.tracks.some((t) => t.id === id)) throw new Error(`없는 트랙 ${id}`)
  return { ...music, tracks: music.tracks.map((t) => (t.id === id ? f(t) : t)) }
}
export const updateTrack = (music: MusicSection, id: string, patch: Partial<Omit<MusicTrack, 'id' | 'steps' | 'chain'>>): MusicSection => mapTrack(music, id, (t) => ({ ...t, ...patch }))

/** 트랙 지우기 — 다른 트랙의 팔로워가 이 트랙을 읽고 있으면 그 연결을 뺌(소리 끊김이 아니라 0) */
export function removeTrack(music: MusicSection, id: string): MusicSection {
  if (!music.tracks.some((t) => t.id === id)) throw new Error(`없는 트랙 ${id}`)
  const tracks = music.tracks.filter((t) => t.id !== id).map((t) => ({ ...t, chain: t.chain.map((m) => (m.source === id ? (({ source: _s, ...rest }) => rest)(m) : m)) }))
  const outs = music.outs?.filter((o) => o.track !== id) // SEQ-OUT-01: 그 트랙의 출력도 함께(실행 취소로 복원)
  const { outs: _o, ...rest } = music
  return pruneAssets({ ...rest, tracks, ...(outs?.length ? { outs } : {}) })
}
export function moveTrack(music: MusicSection, id: string, delta: number): MusicSection {
  const i = music.tracks.findIndex((t) => t.id === id)
  if (i < 0) throw new Error(`없는 트랙 ${id}`)
  const j = Math.max(0, Math.min(music.tracks.length - 1, i + delta))
  if (i === j) return music
  const tracks = [...music.tracks]; const [t] = tracks.splice(i, 1); tracks.splice(j, 0, t!)
  return { ...music, tracks }
}
/** 복제: 새 트랙·스텝·모듈 ID, 안쪽 참조(락·조절 대상)는 새 모듈 ID로 다시 잇는다. 확률 시드 계열도 새 트랙 ID라서 달라짐 */
export function duplicateTrack(music: MusicSection, id: string, newId: NewId): { music: MusicSection; trackId: string } {
  const i = music.tracks.findIndex((t) => t.id === id)
  if (i < 0) throw new Error(`없는 트랙 ${id}`)
  if (music.tracks.length >= MUSIC_MAX_TRACKS) throw new Error(`트랙은 ${MUSIC_MAX_TRACKS}개까지`)
  const src = music.tracks[i]!, ids = new Map<string, string>()
  for (const m of src.chain) ids.set(m.id, newId('m'))
  const re = (mid: string) => ids.get(mid) ?? mid
  const t: MusicTrack = {
    ...structuredClone(src), id: newId('t'), name: `${src.name} 복제`,
    steps: src.steps.map((s) => ({ ...structuredClone(s), id: newId('s'), ...(s.locks ? { locks: s.locks.map((l) => ({ ...l, module: re(l.module) })) } : {}) })),
    chain: src.chain.map((m) => ({ ...structuredClone(m), id: re(m.id), ...(m.targets ? { targets: m.targets.map((x) => ({ ...x, module: re(x.module) })) } : {}) })),
    // SEQ-TYPES-01: 클립 음·레인도 새 ID(작품 안 ID는 겹치지 않음)
    ...(src.clip ? { clip: { ...src.clip, notes: src.clip.notes.map((n) => ({ ...n, id: newId('n') })) } } : {}),
    ...(src.lanes ? { lanes: src.lanes.map((l) => ({ ...structuredClone(l), id: newId('lane'), ...(l.param ? { param: { ...l.param, module: re(l.param.module) } } : {}) })) } : {}),
  }
  const tracks = [...music.tracks]; tracks.splice(i + 1, 0, t)
  return { music: { ...music, tracks }, trackId: t.id }
}

/** 길이: 줄여도 뒤 스텝은 남음(비활성) — 다시 늘리면 복원. 64칸 넘게 늘리면 새 스텝 */
export function setLength(music: MusicSection, id: string, length: number, newId: NewId): MusicSection {
  const n = Math.max(1, Math.min(MUSIC_MAX_STEPS, Math.round(length)))
  return mapTrack(music, id, (t) => ({ ...t, length: n, steps: t.steps.length >= n ? t.steps : [...t.steps, ...steps16(newId, n - t.steps.length)] }))
}
export const setDiv = (music: MusicSection, id: string, div: TrackDiv): MusicSection => mapTrack(music, id, (t) => ({ ...t, div }))

const mapSteps = (music: MusicSection, trackId: string, idx: readonly number[], f: (s: Step, i: number) => Step): MusicSection =>
  mapTrack(music, trackId, (t) => { const set = new Set(idx); return { ...t, steps: t.steps.map((s, i) => (set.has(i) ? f(s, i) : s)) } })

/** 셀 켜기/끄기 순환: off → on → off (accent는 따로) */
export const toggleStep = (music: MusicSection, trackId: string, i: number): MusicSection => mapSteps(music, trackId, [i], (s) => ({ ...s, state: s.state === 'off' ? 'on' : 'off' }))
export const cycleAccent = (music: MusicSection, trackId: string, i: number): MusicSection => mapSteps(music, trackId, [i], (s) => ({ ...s, state: s.state === 'accent' ? 'on' : 'accent' }))
export const paintSteps = (music: MusicSection, trackId: string, idx: readonly number[], state: Step['state']): MusicSection => mapSteps(music, trackId, idx, (s) => ({ ...s, state }))

/** 스텝 칸 고치기 — undefined를 주면 그 덮어쓰기를 지움(트랙 기본값으로) */
export type StepPatch = { [K in Exclude<keyof Step, 'id'>]?: Step[K] | undefined }
export function setStepFields(music: MusicSection, trackId: string, idx: readonly number[], patch: StepPatch): MusicSection {
  return mapSteps(music, trackId, idx, (s) => {
    const n: Record<string, unknown> = { ...s }
    for (const [k, v] of Object.entries(patch)) { if (v === undefined) delete n[k]; else n[k] = v }
    return n as unknown as Step
  })
}
/** 지우기(파괴적 — 이 명령만): 상태·덮어쓰기 모두 지우고 ID는 남김 */
export const clearSteps = (music: MusicSection, trackId: string, idx: readonly number[]): MusicSection => mapSteps(music, trackId, idx, (s) => ({ id: s.id, state: 'off' }))

/** 순환 밀기(길이 안에서, ID를 같이 옮김) */
export function rotateSteps(music: MusicSection, trackId: string, by: number): MusicSection {
  return mapTrack(music, trackId, (t) => {
    const n = t.length, k = ((Math.round(by) % n) + n) % n, head = t.steps.slice(0, n)
    return { ...t, steps: [...head.map((_, i) => head[(i - k + n) % n]!), ...t.steps.slice(n)] }
  })
}
/** 반전(켬↔끔, 길이 안) */
export const invertSteps = (music: MusicSection, trackId: string): MusicSection =>
  mapTrack(music, trackId, (t) => ({ ...t, steps: t.steps.map((s, i) => (i < t.length ? { ...s, state: s.state === 'off' ? 'on' : 'off' } : s)) }))

// ------------------------------------------------------------- 속성만 복사·붙여넣기(벤치마크 2-A)
export const STEP_ATTRS = ['state', 'pitches', 'velocity', 'gate', 'tie', 'offset', 'prob', 'ratchet', 'cond', 'locks', 'lockOnly'] as const
export type StepAttr = (typeof STEP_ATTRS)[number]
export const STEP_ATTR_LABEL: Record<StepAttr, string> = { state: '켬/강세', pitches: '음정', velocity: '세기', gate: '게이트', tie: '이음', offset: '미세 타이밍', prob: '확률', ratchet: '연타', cond: '조건', locks: '락', lockOnly: '락만' }
export interface StepClip { from: string; attrs: StepAttr[]; cells: Partial<Record<StepAttr, unknown>>[] }
export function copyAttrs(music: MusicSection, trackId: string, idx: readonly number[], attrs: readonly StepAttr[]): StepClip {
  const t = music.tracks.find((x) => x.id === trackId)
  if (!t) throw new Error(`없는 트랙 ${trackId}`)
  const sorted = [...idx].sort((a, b) => a - b)
  return { from: trackId, attrs: [...attrs], cells: sorted.map((i) => { const s = t.steps[i]!, c: Partial<Record<StepAttr, unknown>> = {}; for (const a of attrs) c[a] = s[a] === undefined ? undefined : structuredClone(s[a]); return c }) }
}
/**
 * 셀 기준 붙여넣기: 고른 속성만 바꾸고 나머지(타격 위치·음정·락·ID)는 그대로. 대상 트랙 길이를 넘는 셀은 버리고 그 수를 돌려줌(미리 보기에 표시).
 * 락은 같은 종류·같은 값 이름의 모듈이 대상 트랙에 있을 때만 그 모듈로 옮기고, 없으면 그 락은 빠짐(개수 돌려줌).
 */
export function pasteAttrs(music: MusicSection, clip: StepClip, trackId: string, at: number): { music: MusicSection; applied: number; dropped: number; locksDropped: number } {
  const src = music.tracks.find((x) => x.id === clip.from), dst = music.tracks.find((x) => x.id === trackId)
  if (!dst) throw new Error(`없는 트랙 ${trackId}`)
  let applied = 0, dropped = 0, locksDropped = 0
  const moduleMap = (mid: string): string | null => {
    const sm = src?.chain.find((m) => m.id === mid) ?? null
    if (!sm) return dst.chain.some((m) => m.id === mid) ? mid : null
    const same = dst.chain.filter((m) => m.type === sm.type)
    return same.length ? same[0]!.id : null
  }
  const steps = dst.steps.map((s, i) => {
    const k = i - at
    if (k < 0 || k >= clip.cells.length) return s
    if (i >= dst.length) { dropped++; return s }
    applied++
    const n: Record<string, unknown> = { ...s }
    for (const a of clip.attrs) {
      let v = clip.cells[k]![a]
      if (a === 'locks' && Array.isArray(v)) {
        const moved = (v as { module: string; param: string; value: number }[]).flatMap((l) => { const m = moduleMap(l.module); if (!m) { locksDropped++; return [] } return [{ ...l, module: m }] })
        v = moved.length ? moved : undefined
      }
      if (v === undefined) delete n[a]; else n[a] = structuredClone(v)
    }
    return n as unknown as Step
  })
  dropped += Math.max(0, at + clip.cells.length - dst.steps.length)
  return { music: mapTrack(music, trackId, (t) => ({ ...t, steps })), applied, dropped, locksDropped }
}

/** 범위 속성 편집(벤치마크 2-A): 절대값(set) 또는 상대 델타(add — 범위 끝에서만 잘림). 숫자 속성만 */
export type NumAttr = 'velocity' | 'gate' | 'offset' | 'prob'
export const NUM_ATTR_RANGE: Record<NumAttr, [number, number, number]> = { velocity: [1, 127, 1], gate: [0.01, 1, 0], offset: [-0.49, 0.49, 0], prob: [0, 1, 0] }
export function editRange(music: MusicSection, trackId: string, idx: readonly number[], attr: NumAttr, how: 'set' | 'add', value: number): MusicSection {
  const t = music.tracks.find((x) => x.id === trackId)
  if (!t) throw new Error(`없는 트랙 ${trackId}`)
  const [lo, hi, intStep] = NUM_ATTR_RANGE[attr]
  const base = (s: Step): number => (attr === 'velocity' ? (s.velocity ?? t.velocity) : attr === 'gate' ? (s.gate ?? t.gate) : attr === 'offset' ? (s.offset ?? 0) : (s.prob ?? 1))
  return mapSteps(music, trackId, idx, (s) => {
    let v = how === 'set' ? value : base(s) + value
    v = Math.min(hi, Math.max(lo, v)); if (intStep) v = Math.round(v)
    return { ...s, [attr]: v }
  })
}
/** 혼합값 표시: 모두 같으면 그 값, 아니면 'mixed' */
export function rangeValue(music: MusicSection, trackId: string, idx: readonly number[], attr: NumAttr): number | 'mixed' | null {
  const t = music.tracks.find((x) => x.id === trackId)
  if (!t || !idx.length) return null
  const vals = idx.map((i) => { const s = t.steps[i]!; return attr === 'velocity' ? (s.velocity ?? t.velocity) : attr === 'gate' ? (s.gate ?? t.gate) : attr === 'offset' ? (s.offset ?? 0) : (s.prob ?? 1) })
  return vals.every((v) => v === vals[0]) ? vals[0]! : 'mixed'
}

// ------------------------------------------------------------- 연타 위치(벤치마크 2-B)
/** 균등·가속·감속: u = i/n의 단조 곡선(가속 = u^1.6 · 감속 = u^(1/1.6)) → 틱 정수로 → 겹치면 null(그 설정을 표시) */
export function ratchetPositions(n: number, curve: 'even' | 'accel' | 'decel', stepTicks: number): number[] | null {
  const k = Math.max(2, Math.min(8, Math.round(n)))
  const f = (u: number) => (curve === 'accel' ? Math.pow(u, 1.6) : curve === 'decel' ? Math.pow(u, 1 / 1.6) : u)
  const ticks = Array.from({ length: k }, (_, i) => Math.round(f(i / k) * stepTicks))
  for (let i = 1; i < k; i++) if (ticks[i]! <= ticks[i - 1]!) return null
  return ticks.map((x) => Math.round((x / stepTicks) * 10000) / 10000)
}
export function setCond(music: MusicSection, trackId: string, idx: readonly number[], cond: StepCond | undefined): MusicSection { return setStepFields(music, trackId, idx, { cond }) }

// ------------------------------------------------------------- 모듈 체인
const ROLE_RANK: Record<string, number> = { note: 0, inst: 1, fx: 2, mod: 3 }
/** 모듈 넣기: 역할 순서(음표 → 음원 → 소리 효과, 조절은 끝)를 지키는 자리 중 요청한 자리에 가장 가까운 곳. 음원이 이미 있으면 바꿈(옛 음원의 락은 남지만 대상 없음으로 표시) */
export function insertModule(music: MusicSection, trackId: string | 'ret', type: string, newId: NewId, at?: number): { music: MusicSection; moduleId: string } {
  const def = moduleDef(type)
  if (!def) throw new Error(`모르는 모듈 ${type}`)
  let m = music
  const extra: Partial<MusicModule> = {}
  if (def.sample) { const [m2, aid] = ensureBuiltin(m, 'kick', newId); m = m2; extra.sample = aid }
  const mod = makeModule(type, newId, extra)
  const place = (chain: MusicModule[]): MusicModule[] => {
    const isMod = (x: MusicModule) => moduleDef(x.type)?.role === 'mod'
    const non = chain.filter((x) => !isMod(x) && !(def.role === 'inst' && moduleDef(x.type)?.role === 'inst')), mods = chain.filter(isMod)
    if (def.role === 'mod') return [...non, ...mods, mod]
    const r = ROLE_RANK[def.role]!, rank = (x: MusicModule) => ROLE_RANK[moduleDef(x.type)?.role ?? 'fx']!
    const lo = non.filter((x) => rank(x) < r).length, hi = lo + non.filter((x) => rank(x) === r).length
    const pos = Math.max(lo, Math.min(hi, at ?? hi))
    return [...non.slice(0, pos), mod, ...non.slice(pos), ...mods]
  }
  if (trackId === 'ret') {
    if (def.role !== 'fx') throw new Error('리턴에는 소리 효과만')
    return { music: { ...m, ret: { ...m.ret, chain: place(m.ret.chain) } }, moduleId: mod.id }
  }
  return { music: mapTrack(m, trackId, (t) => ({ ...t, chain: place(t.chain) })), moduleId: mod.id }
}
const mapChain = (music: MusicSection, trackId: string | 'ret', f: (c: MusicModule[]) => MusicModule[]): MusicSection =>
  trackId === 'ret' ? { ...music, ret: { ...music.ret, chain: f(music.ret.chain) } } : mapTrack(music, trackId, (t) => ({ ...t, chain: f(t.chain) }))
/** 모듈 빼기: 그 모듈을 가리키는 조절 대상은 빠지고, 락은 남김(대상 없음 — 화면에 표시, 같은 ID로 Undo하면 다시 이어짐) */
export function removeModule(music: MusicSection, trackId: string | 'ret', moduleId: string): MusicSection {
  const m = mapChain(music, trackId, (c) => c.filter((x) => x.id !== moduleId))
  const tracks = m.tracks.map((t) => ({ ...t, chain: t.chain.map((x) => (x.targets ? { ...x, targets: x.targets.filter((y) => y.module !== moduleId) } : x)) }))
  return pruneAssets({ ...m, tracks })
}
/** 같은 역할 안에서만 위·아래로(역할 순서 규칙 유지) */
export function moveModule(music: MusicSection, trackId: string | 'ret', moduleId: string, delta: number): MusicSection {
  return mapChain(music, trackId, (c) => {
    const i = c.findIndex((x) => x.id === moduleId), j = i + Math.sign(delta)
    if (i < 0 || j < 0 || j >= c.length) return c
    if (moduleDef(c[i]!.type)?.role !== moduleDef(c[j]!.type)?.role) return c
    const n = [...c]; [n[i], n[j]] = [n[j]!, n[i]!]; return n
  })
}
export const setBypass = (music: MusicSection, trackId: string | 'ret', moduleId: string, bypass: boolean): MusicSection => mapChain(music, trackId, (c) => c.map((x) => (x.id === moduleId ? { ...x, bypass } : x)))
export function setModuleParam(music: MusicSection, trackId: string | 'ret', moduleId: string, param: string, value: number): MusicSection {
  return mapChain(music, trackId, (c) => c.map((x) => {
    if (x.id !== moduleId) return x
    const p = moduleDef(x.type)?.params.find((q) => q.id === param)
    if (!p) throw new Error(`없는 값 ${param}`)
    return { ...x, params: { ...x.params, [param]: clampParam(p, value) } }
  }))
}
export function resetModule(music: MusicSection, trackId: string | 'ret', moduleId: string): MusicSection {
  return mapChain(music, trackId, (c) => c.map((x) => { const d = moduleDef(x.type); return x.id === moduleId && d ? { ...x, params: defaultParams(d) } : x }))
}
export const setModuleFields = (music: MusicSection, trackId: string | 'ret', moduleId: string, patch: Partial<Pick<MusicModule, 'sample' | 'targets' | 'source'>>): MusicSection =>
  mapChain(music, trackId, (c) => c.map((x) => (x.id === moduleId ? { ...x, ...patch } : x)))

/** 스텝 락 하나 넣기/바꾸기(같은 모듈·값이면 바꿈). value = null이면 그 락을 뺌 */
export function setLock(music: MusicSection, trackId: string, idx: readonly number[], module: string, param: string, value: number | null): MusicSection {
  return mapSteps(music, trackId, idx, (s) => {
    const rest = (s.locks ?? []).filter((l) => !(l.module === module && l.param === param))
    const locks = value === null ? rest : [...rest, { module, param, value }]
    const n: Step = { ...s }
    if (locks.length) n.locks = locks; else delete n.locks
    return n
  })
}

/** 쓰지 않는 생성음 자산은 뺌(파일 자산은 남김 — 사람이 가져온 것) */
export function pruneAssets(music: MusicSection): MusicSection {
  const used = new Set<string>()
  for (const t of music.tracks) for (const m of t.chain) if (m.sample) used.add(m.sample)
  for (const m of music.ret.chain) if (m.sample) used.add(m.sample)
  const assets = music.assets.filter((a) => a.kind === 'file' || used.has(a.id))
  return assets.length === music.assets.length ? music : { ...music, assets }
}
/** 샘플 자산 더하기(파일) */
export function addFileAsset(music: MusicSection, file: { name: string; bytes: number; sha256: string; path?: string; seconds?: number }, newId: NewId): { music: MusicSection; assetId: string } {
  // FX-05: 원래 경로·길이는 있을 때만(브라우저는 경로를 모름)
  const extra = { ...(file.path && file.path.length <= 4096 ? { path: file.path } : {}), ...(file.seconds !== undefined && file.seconds >= 0 && file.seconds <= 86400 ? { seconds: Math.round(file.seconds * 1000) / 1000 } : {}) }
  const have = music.assets.find((a) => a.kind === 'file' && a.file?.sha256 === file.sha256)
  if (have) { // 같은 지문 다시 연결: 새로 안 원래 경로·길이는 갱신(같은 편집 — 실행 취소 한 칸). 이름은 작품에 있던 것 그대로
    const f = have.file!, next = { ...f, ...extra }
    if ((next.path ?? null) === (f.path ?? null) && (next.seconds ?? null) === (f.seconds ?? null)) return { music, assetId: have.id }
    return { music: { ...music, assets: music.assets.map((a) => (a === have ? { ...a, file: next } : a)) }, assetId: have.id }
  }
  const a: MusicAsset = { id: newId('a'), name: file.name.slice(0, 200), kind: 'file', file: { name: file.name.slice(0, 260), bytes: file.bytes, sha256: file.sha256, ...extra } }
  return { music: { ...music, assets: [...music.assets, a] }, assetId: a.id }
}
export function takeBuiltin(music: MusicSection, name: BuiltinSample, newId: NewId): { music: MusicSection; assetId: string } { const [m, id] = ensureBuiltin(music, name, newId); return { music: m, assetId: id } }

/** 예시 템플릿: 킥·햇·FM 베이스(바로 소리 남). 템플릿 없이 시작해도 같은 조작(addTrack)으로 같은 것을 만들 수 있다 */
export function templateMusic(newId: NewId): MusicSection {
  let m = emptyMusic(1)
  const put = (preset: TrackPreset, on: number[], pitch?: number[]) => {
    const r = addTrack(m, preset, newId); m = r.music
    m = mapTrack(m, r.trackId, (t) => ({ ...t, steps: t.steps.map((s, i) => (on.includes(i) ? { ...s, state: 'on' as const, ...(pitch ? { pitches: [pitch[on.indexOf(i)]!] } : {}) } : s)) }))
  }
  put('kick', [0, 4, 8, 12]); put('hat', [2, 6, 10, 14]); put('bass', [0, 3, 6, 10, 13], [36, 36, 43, 41, 39])
  return m
}

/**
 * 마스터 바꾸기(MUSIC-PRO 5). 바꾸는 쪽 칸만 채움 — 옛 작품(칸 없음)에서 클립이나 리미터를 처음 만지면 그 칸을 **옛 소리 규칙**(클립 0.8 켬 · 리미터 끔)에서 출발해 만듦
 * → 만진 것만 바뀌고 나머지 소리는 그대로. 범위는 형식 검사와 같음(벗어나면 오류).
 */
export function setMaster(music: MusicSection, patch: { gain?: number; clip?: Partial<NonNullable<MusicMaster['clip']>>; limiter?: Partial<NonNullable<MusicMaster['limiter']>> }): MusicSection {
  const m: MusicMaster = { ...music.master }
  if (patch.gain !== undefined) { if (!(patch.gain >= -60 && patch.gain <= 12)) throw new Error('마스터 음량: -60..12 dB'); m.gain = patch.gain }
  if (patch.clip) {
    const c = { ...(m.clip ?? { on: true, at: MASTER_DEFAULT_CLIP.at }), ...patch.clip }
    if (!(c.at >= 0.5 && c.at <= 0.99)) throw new Error('클립 문턱: 0.5..0.99')
    m.clip = c
  }
  if (patch.limiter) {
    const l = { ...(m.limiter ?? { ...MASTER_DEFAULT_LIMITER, on: false }), ...patch.limiter }
    if (!(l.ceiling >= -12 && l.ceiling <= 0)) throw new Error('리미터 천장: -12..0 dBTP')
    if (!(l.release >= 0.01 && l.release <= 1)) throw new Error('리미터 놓기: 0.01..1초')
    m.limiter = l
  }
  return { ...music, master: m }
}
