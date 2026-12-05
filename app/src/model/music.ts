/**
 * 작품 안의 음악(MUSIC-V1 · docs/working/MUSIC_STEP_SEQUENCER_V1_20261115.md). 순수 데이터 + 검사.
 * 작품 형식(Project.music, 선택 칸): 없으면 음악 없음 — 옛 파일은 그대로 열리고 그래프는 바뀌지 않는다.
 * 시간: 사분음표 3,840틱(MUSIC_PPQ). 스텝 위치·연타·오프셋은 틱(정수)으로 계산하고, 소리 프레임은 절대식으로만 바꾼다(loop/music-plan.ts).
 * ID: 트랙·스텝·모듈은 안정 ID(배열 순번은 화면 배치에만). 확률 시드 = (작품 시드, 트랙 ID, 스텝 ID, 회차, 목적).
 * 실행 상태(재생 위치·Fill 켬·예약 큐)는 여기 없다 — 작품 데이터와 따로.
 */
import { bandsProblems, type BandsOut } from './music-bands.ts'
import { MODULES, moduleDef, clampParam, type ModuleDef } from './music-modules.ts'
import { micProblems, type MicSetting } from './music-mic.ts'
import { rackProblems, type MusicRack } from './music-rack.ts'
import { cardinalProblems, type MusicCardinal } from './music-cardinal.ts'
import { outsProblems, trackSeqProblems, type CvLane, type MidiClip, type SeqKind, type SeqOut } from './music-seqtypes.ts'
import { pdProblems, type MusicPd } from './music-pd.ts'
import { arrProblems, loopProblems } from './music-arr-check.ts'

export const MUSIC_PPQ = 3840
export const MUSIC_MAX_TRACKS = 64
export const MUSIC_MAX_STEPS = 64
export const MUSIC_MAX_MODULES = 24
export const MUSIC_MAX_ASSETS = 128

/** 트랙 분할(초도: 4·8·16·32분음표, 8분·16분 셋잇단) → 스텝 하나의 틱 */
export const TRACK_DIVS = ['1/4', '1/8', '1/16', '1/32', '1/8t', '1/16t'] as const
export type TrackDiv = (typeof TRACK_DIVS)[number]
export const DIV_TICKS: Record<TrackDiv, number> = { '1/4': 3840, '1/8': 1920, '1/16': 960, '1/32': 480, '1/8t': 1280, '1/16t': 640 }

export type StepState = 'off' | 'on' | 'accent'
/** 조건(벤치마크 2-B): 항상 · 첫 회차 · N회차 마스크(of 회차마다 at번째, 1부터) · Fill 켬/끔 */
export type StepCond = { kind: 'first' } | { kind: 'nth'; at: number; of: number } | { kind: 'fill' } | { kind: 'notfill' }
export interface StepLock { module: string; param: string; value: number }
export interface Step {
  id: string
  state: StepState
  /** 음정 목록(화음). 없으면 트랙 기본 음정 하나 */
  pitches?: number[]
  /** 1..127. 없으면 트랙 기본 */
  velocity?: number
  /** 게이트 비율(스텝 길이 대비, 0.01..1). 없으면 트랙 기본 */
  gate?: number
  /** 다음 스텝까지 같은 음을 이어감(재발음 없음) */
  tie?: boolean
  /** 미세 타이밍(스텝 길이 대비 -0.49..0.49) */
  offset?: number
  /** 발음 확률 0..1(셀 단위 — 셀이 울리면 연타 모두 유지). 없으면 1 */
  prob?: number
  /** 연타: n = 2..8, at = 셀 폭 대비 상대 위치(첫 0, 정렬, < 1). 곡선 프리셋은 at을 미리 계산해 넣음 */
  ratchet?: { n: number; at: number[]; vel?: number[] }
  cond?: StepCond
  locks?: StepLock[]
  /** 음 없이 락만 내보내는 스텝(state가 off일 때만 뜻이 있음) */
  lockOnly?: boolean
}
export interface ModTarget { module: string; param: string; amount: number }
export interface MusicModule {
  id: string
  type: string
  bypass: boolean
  params: Record<string, number>
  /** sampler: 쓰는 자산 ID */
  sample?: string
  /** mod: 값을 보낼 곳 */
  targets?: ModTarget[]
  /** follower: 읽을 트랙 ID */
  source?: string
}
export interface MusicTrack {
  id: string
  name: string
  /** 색 번호(구별 보조 — 상태는 글자로도 보임) */
  color: number
  length: number
  div: TrackDiv
  /** 트랙 전체 미세 타이밍(스텝 길이 대비 -0.49..0.49) */
  offset: number
  pitch: number
  velocity: number
  /** 기본 게이트 비율 0.01..1 */
  gate: number
  mode: 'pulse' | 'gate'
  mute: boolean
  solo: boolean
  /** 64칸까지 보관(길이를 줄여도 뒤 스텝은 남음 — 다시 늘리면 복원) */
  steps: Step[]
  chain: MusicModule[]
  /** 믹서: dB · 팬 -1..1 · 센드 0..1(포스트 페이더) */
  mix: { gain: number; pan: number; send: number }
  /** 음악 랙(MUSIC-RACK): 있으면 이 트랙 소리는 체인 대신 랙의 케이블 패치가 낸다(체인은 그대로 남음) */
  rack?: MusicRack
  /** CARDINAL-WASM-01: 있으면 이 트랙 소리는 카디널 엔진(wasm)이 낸다 — 랙·체인보다 먼저(둘은 그대로 남음) */
  cardinal?: MusicCardinal
  /** SEQ-TYPES-01: 시퀀스 종류(없음 = step). clip이면 음은 steps 대신 clip에서(steps는 그대로 남음) */
  seq?: SeqKind
  clip?: MidiClip
  /** CV 레인(곡선) — 앱 안 모듈 값(param)이나 music.outs로 바깥 앱에 */
  lanes?: CvLane[]
  /** PD-LITE-01: 이 트랙 소리를 앱 안 Pure Data(libpd wasm)가 냄 — 카디널과 둘 다 있으면 Pd가 먼저(ASSUMPTION PD-TRACK) */
  pd?: MusicPd
  /** ARRANGE-01: 시간줄 위 클립들. 없음 = 옛 방식(기본 패턴이 0틱부터 끝없이 되풀이) · 있으면 클립 안에서만 소리 */
  arr?: ArrClip[]
}
// ARRANGE-01 편곡(뜻·편집 함수: model/music-arrange.ts)
export interface ArrSteps { length: number; div: TrackDiv; steps: Step[] }
export interface ArrClip {
  id: string
  /** 시간줄 위 시작 틱(≥ 0) · 길이 틱 */
  start: number
  length: number
  /** 클립 안에서 내용을 되풀이(끄면 내용 길이 뒤는 조용함) */
  loop: boolean
  /** 내용의 이 틱부터 시작(자른 뒤쪽 조각). 없음 = 0 */
  from?: number
  name?: string
  /** 내용 — 둘 다 없으면 트랙의 기본 패턴을 같이 씀(연결 클립) */
  steps?: ArrSteps
  midi?: MidiClip
}
export interface ArrLoop { from: number; to: number }
export interface MusicAsset {
  id: string
  name: string
  /**
   * builtin = 앱이 만든 생성음(파일 없음, 이름으로 다시 만듦) · file = 사람이 가져온 WAV.
   * FX-05(사용자 11-26 "앱 관리 사본"): 소리 자체는 작품 파일에 넣지 않고 앱 데이터의 지문 이름 사본(데스크톱 userData/samples/<sha256>.wav · 브라우저는 그 브라우저 저장소)에 둔다.
   * 작품에는 이름·크기·지문 + path(가져올 때의 원래 경로 — 데스크톱만, 사본이 없을 때 지문을 맞춰 보고 다시 들임) · seconds(길이). 둘 다 없는 옛 작품도 그대로 열림.
   */
  kind: 'builtin' | 'file'
  builtin?: string
  file?: { name: string; bytes: number; sha256: string; path?: string; seconds?: number }
}
export interface MusicSection {
  v: 1
  /** RUE P3 · 사용자 12-03 21:52: 이 작품의 Pd 섬 자동 나누기 허용 기본값(트랙·하위 패치가 덮어씀 · 없으면 끔 = 제안+수동) */
  pdIslandAuto?: boolean
  bpm: number
  seed: number
  /** 루프·내보내기 길이(마디 — FX-10: 작품 박자의 마디. 박자가 없으면 4/4) */
  bars: number
  tracks: MusicTrack[]
  /** 공유 센드 리턴(딜레이·리버브 등 fx 모듈 체인) */
  ret: { chain: MusicModule[]; level: number }
  /**
   * 마스터(MUSIC-PRO 5). clip·limiter가 **없으면 옛 작품**: 예전 엔진 소리 그대로(클립 0.8 켬 · 리미터 끔) — 연 작품의 소리가 바뀌지 않게.
   * clip: 부드러운 클리퍼(문턱 at 0.5..0.99, 그 위를 1.0으로 접음 — 파형을 바꾸는 질감, 리미터 아님).
   * limiter: 룩어헤드 트루피크 리미터(천장 ceiling dBTP −12..0 · 놓기 release 0.01..1초 · 지연 약 1.5 ms, 4배 보간 피크 기준).
   */
  master: MusicMaster
  assets: MusicAsset[]
  /** SEQ-OUT-01: 시퀀서 출력(앱 안 Blender·TD·Max·Pd). 없음 = 출력 없음 */
  outs?: SeqOut[]
  /** ARRANGE-01: 되풀이 구간(틱). 없음 = 끝없이 앞으로 */
  loop?: ArrLoop
  /** D3: 마이크 입력 설정(모드·채널·Capture 녹음) — 권한·켜짐은 작품에 없음(music-mic.ts) */
  mic?: MicSetting
  /** BAND-LINK-01: 앱 소리의 크기·대역 값(level·low·mid·high)을 보낼 프로그램(loop/sound-bands.ts). 없음 = 안 보냄 */
  bands?: BandsOut
}

export interface MusicMaster { gain: number; clip?: { on: boolean; at: number }; limiter?: { on: boolean; ceiling: number; release: number } }
/** 새 작품 기본: 리미터 켬(−1 dBTP · 0.1초) · 클립 끔 */
export const MASTER_DEFAULT_LIMITER = { on: true, ceiling: -1, release: 0.1 } as const
export const MASTER_DEFAULT_CLIP = { on: false, at: 0.8 } as const
/** 엔진이 쓰는 마스터 설정(옛 작품 규칙 포함) */
export function masterSettings(m: MusicMaster): { clipOn: boolean; clipAt: number; limOn: boolean; ceiling: number; release: number } {
  const clip = m.clip ?? { on: true, at: 0.8 }, lim = m.limiter ?? { on: false, ceiling: -1, release: 0.1 }
  return { clipOn: clip.on, clipAt: clip.at, limOn: lim.on, ceiling: lim.ceiling, release: lim.release }
}

export const TICKS_PER_BAR = MUSIC_PPQ * 4
/** FX-10: 작품 박자(마디당 박 1..32 — 월드 타임라인 beatsPerBar)의 한 마디 틱. 엔진 틱은 그대로(1박 = MUSIC_PPQ) — 마디 번호·마디 수만 이것을 따름. 박자를 모르면 4/4 */
export const ticksPerBar = (beatsPerBar = 4): number => MUSIC_PPQ * Math.max(1, Math.min(32, Math.round(Number.isFinite(beatsPerBar) ? beatsPerBar : 4)))
export const ACCENT_ADD = 24

export function emptyMusic(seed = 1): MusicSection {
  return { v: 1, bpm: 120, seed, bars: 1, tracks: [], ret: { chain: [], level: 1 }, master: { gain: -6, clip: { ...MASTER_DEFAULT_CLIP }, limiter: { ...MASTER_DEFAULT_LIMITER } }, assets: [] }
}
export function newStep(id: string): Step { return { id, state: 'off' } }
export function defaultParams(def: ModuleDef): Record<string, number> {
  const p: Record<string, number> = {}
  for (const x of def.params) p[x.id] = x.def
  return p
}

// ---------------------------------------------------------------- 검사
const isRec = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v)
const isNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v)
const isInt = (v: unknown): v is number => Number.isInteger(v)
const ID_RE = /^[A-Za-z0-9_.:-]{1,80}$/
const isId = (v: unknown): v is string => typeof v === 'string' && ID_RE.test(v)
const between = (v: unknown, lo: number, hi: number): boolean => isNum(v) && v >= lo && v <= hi
const KEYS = {
  root: ['v', 'bpm', 'seed', 'bars', 'tracks', 'ret', 'master', 'assets', 'outs', 'loop', 'mic', 'pdIslandAuto', 'bands'],
  track: ['id', 'name', 'color', 'length', 'div', 'offset', 'pitch', 'velocity', 'gate', 'mode', 'mute', 'solo', 'steps', 'chain', 'mix', 'rack', 'cardinal', 'seq', 'clip', 'lanes', 'pd', 'arr'],
  step: ['id', 'state', 'pitches', 'velocity', 'gate', 'tie', 'offset', 'prob', 'ratchet', 'cond', 'locks', 'lockOnly'],
  module: ['id', 'type', 'bypass', 'params', 'sample', 'targets', 'source'],
  asset: ['id', 'name', 'kind', 'builtin', 'file'],
}
function unknownKeys(o: Record<string, unknown>, allowed: readonly string[], at: string, out: string[]): void {
  for (const k of Object.keys(o)) if (!allowed.includes(k)) out.push(`${at}: 모르는 칸 ${JSON.stringify(k).slice(0, 40)}`)
}

/** 음악 칸 검사 — 문제 목록(없으면 []). 형식 검사(format.ts)와 명령(commands.ts)이 같은 함수를 쓴다 */
export function musicProblems(value: unknown): string[] {
  const out: string[] = []
  if (!isRec(value)) return ['music: 객체가 아님']
  unknownKeys(value, KEYS.root, 'music', out)
  if (value.v !== 1) out.push('music.v: 1이어야 함')
  if (!between(value.bpm, 20, 400)) out.push('music.bpm: 20..400')
  if (!isInt(value.seed) || (value.seed as number) < 0 || (value.seed as number) > 0xffffffff) out.push('music.seed: 0..2^32-1 정수')
  if (!isInt(value.bars) || !between(value.bars, 1, 64)) out.push('music.bars: 1..64 정수')
  if (!isRec(value.master) || !between(value.master.gain, -60, 12)) out.push('music.master.gain: -60..12 dB')
  if (isRec(value.master)) {
    const ms = value.master
    unknownKeys(ms, ['gain', 'clip', 'limiter'], 'music.master', out)
    if (ms.clip !== undefined) {
      if (!isRec(ms.clip)) out.push('music.master.clip: 객체가 아님')
      else { unknownKeys(ms.clip, ['on', 'at'], 'music.master.clip', out); if (typeof ms.clip.on !== 'boolean') out.push('music.master.clip.on: 참/거짓'); if (!between(ms.clip.at, 0.5, 0.99)) out.push('music.master.clip.at: 0.5..0.99') }
    }
    if (ms.limiter !== undefined) {
      if (!isRec(ms.limiter)) out.push('music.master.limiter: 객체가 아님')
      else { unknownKeys(ms.limiter, ['on', 'ceiling', 'release'], 'music.master.limiter', out); if (typeof ms.limiter.on !== 'boolean') out.push('music.master.limiter.on: 참/거짓'); if (!between(ms.limiter.ceiling, -12, 0)) out.push('music.master.limiter.ceiling: -12..0 dBTP'); if (!between(ms.limiter.release, 0.01, 1)) out.push('music.master.limiter.release: 0.01..1초') }
    }
  }
  const ids = new Set<string>()
  const claim = (id: unknown, at: string) => { if (!isId(id)) out.push(`${at}.id: 글자·숫자·_.:- 1~80자`); else if (ids.has(id)) out.push(`${at}.id: 겹침 ${id}`); else ids.add(id) }
  const assets = Array.isArray(value.assets) ? value.assets : (out.push('music.assets: 목록이 아님'), [])
  if (assets.length > MUSIC_MAX_ASSETS) out.push(`music.assets: 최대 ${MUSIC_MAX_ASSETS}개`)
  const assetIds = new Set<string>()
  assets.forEach((a, i) => {
    const at = `music.assets[${i}]`
    if (!isRec(a)) { out.push(`${at}: 객체가 아님`); return }
    unknownKeys(a, KEYS.asset, at, out); claim(a.id, at); if (isId(a.id)) assetIds.add(a.id)
    if (typeof a.name !== 'string' || a.name.length > 200) out.push(`${at}.name: 글자 200자까지`)
    if (a.kind === 'builtin') { if (typeof a.builtin !== 'string' || a.builtin.length > 40) out.push(`${at}.builtin: 생성음 이름`) }
    else if (a.kind === 'file') {
      const f = a.file
      if (!isRec(f) || typeof f.name !== 'string' || f.name.length > 260 || !isInt(f.bytes) || typeof f.sha256 !== 'string' || !/^[0-9a-f]{64}$/.test(f.sha256)) out.push(`${at}.file: 이름·바이트·sha256`)
      else {
        unknownKeys(f, ['name', 'bytes', 'sha256', 'path', 'seconds'], `${at}.file`, out)
        if (f.path !== undefined && (typeof f.path !== 'string' || f.path.length > 4096)) out.push(`${at}.file.path: 글자 4096자까지`)
        if (f.seconds !== undefined && !between(f.seconds, 0, 86400)) out.push(`${at}.file.seconds: 0..86400`)
      }
    }
    else out.push(`${at}.kind: builtin | file`)
  })
  const tracks = Array.isArray(value.tracks) ? value.tracks : (out.push('music.tracks: 목록이 아님'), [])
  if (tracks.length > MUSIC_MAX_TRACKS) out.push(`music.tracks: 최대 ${MUSIC_MAX_TRACKS}개`)
  const trackIds = new Set<string>(), moduleParams = new Map<string, ModuleDef>(), lockChecks: [string, StepLock][] = [], targetChecks: [string, ModTarget][] = [], sourceChecks: [string, string][] = []
  const checkModules = (list: unknown, at: string, retChain: boolean) => {
    if (!Array.isArray(list)) { out.push(`${at}: 목록이 아님`); return }
    if (list.length > MUSIC_MAX_MODULES) out.push(`${at}: 최대 ${MUSIC_MAX_MODULES}개`)
    let lastRole = -1, insts = 0
    list.forEach((m, j) => {
      const mat = `${at}[${j}]`
      if (!isRec(m)) { out.push(`${mat}: 객체가 아님`); return }
      unknownKeys(m, KEYS.module, mat, out); claim(m.id, mat)
      const def = typeof m.type === 'string' ? moduleDef(m.type) : undefined
      if (!def) { out.push(`${mat}.type: 모르는 모듈 ${JSON.stringify(m.type).slice(0, 40)}`); return }
      if (isId(m.id)) moduleParams.set(m.id, def)
      if (retChain && def.role !== 'fx') out.push(`${mat}: 리턴에는 소리 효과만`)
      if (def.role === 'inst' && ++insts > 1) out.push(`${mat}: 음원은 트랙마다 하나`)
      const order = def.role === 'note' ? 0 : def.role === 'inst' ? 1 : def.role === 'fx' ? 2 : -1
      if (order >= 0) { if (order < lastRole) out.push(`${mat}: 순서는 음표 → 음원 → 소리 효과`); lastRole = Math.max(lastRole, order) }
      if (typeof m.bypass !== 'boolean') out.push(`${mat}.bypass: true/false`)
      if (!isRec(m.params)) out.push(`${mat}.params: 객체가 아님`)
      else {
        for (const k of Object.keys(m.params)) if (!def.params.some((p) => p.id === k)) out.push(`${mat}.params: 모르는 값 ${k.slice(0, 40)}`)
        for (const p of def.params) { const v = m.params[p.id]; if (!isNum(v) || v < p.min || v > p.max || ((p.int || p.choices) && !isInt(v))) out.push(`${mat}.params.${p.id}: ${p.min}..${p.max}${p.int || p.choices ? ' 정수' : ''}`) }
      }
      if (m.sample !== undefined && (!def.sample || !isId(m.sample) || !assetIds.has(m.sample))) out.push(`${mat}.sample: 있는 자산 ID`)
      if (m.targets !== undefined) {
        if (!def.targets || !Array.isArray(m.targets) || m.targets.length > 8) out.push(`${mat}.targets: 조절 모듈만, 8개까지`)
        else m.targets.forEach((t, k) => { if (!isRec(t) || !isId(t.module) || typeof t.param !== 'string' || !between(t.amount, -1, 1)) out.push(`${mat}.targets[${k}]: module·param·amount(-1..1)`); else targetChecks.push([`${mat}.targets[${k}]`, t as unknown as ModTarget]) })
      }
      if (m.source !== undefined) { if (!def.source || !isId(m.source)) out.push(`${mat}.source: 트랙 ID`); else sourceChecks.push([`${mat}.source`, m.source]) }
    })
  }
  const checkStep = (s: unknown, sat: string) => {
      if (!isRec(s)) { out.push(`${sat}: 객체가 아님`); return }
      unknownKeys(s, KEYS.step, sat, out); claim(s.id, sat)
      if (s.state !== 'off' && s.state !== 'on' && s.state !== 'accent') out.push(`${sat}.state: off | on | accent`)
      if (s.pitches !== undefined && (!Array.isArray(s.pitches) || s.pitches.length < 1 || s.pitches.length > 8 || !s.pitches.every((p) => isInt(p) && between(p, 0, 127)))) out.push(`${sat}.pitches: 0..127 정수 1~8개`)
      if (s.velocity !== undefined && (!isInt(s.velocity) || !between(s.velocity, 1, 127))) out.push(`${sat}.velocity: 1..127`)
      if (s.gate !== undefined && !between(s.gate, 0.01, 1)) out.push(`${sat}.gate: 0.01..1`)
      if (s.tie !== undefined && typeof s.tie !== 'boolean') out.push(`${sat}.tie: true/false`)
      if (s.offset !== undefined && !between(s.offset, -0.49, 0.49)) out.push(`${sat}.offset: -0.49..0.49`)
      if (s.prob !== undefined && !between(s.prob, 0, 1)) out.push(`${sat}.prob: 0..1`)
      if (s.lockOnly !== undefined && typeof s.lockOnly !== 'boolean') out.push(`${sat}.lockOnly: true/false`)
      if (s.ratchet !== undefined) {
        const r = s.ratchet
        const ok = isRec(r) && isInt(r.n) && between(r.n, 2, 8) && Array.isArray(r.at) && r.at.length === r.n && r.at[0] === 0 && r.at.every((x, k) => between(x, 0, 0.999) && (k === 0 || x > (r.at as number[])[k - 1]!)) && (r.vel === undefined || (Array.isArray(r.vel) && r.vel.length === r.n && r.vel.every((x) => between(x, 0, 1))))
        if (!ok) out.push(`${sat}.ratchet: n 2..8, at[0]=0, 커지는 순서 < 1, vel 0..1`)
      }
      if (s.cond !== undefined) {
        const c = s.cond
        const ok = isRec(c) && (c.kind === 'first' || c.kind === 'fill' || c.kind === 'notfill' || (c.kind === 'nth' && isInt(c.of) && between(c.of, 2, 16) && isInt(c.at) && between(c.at, 1, c.of as number)))
        if (!ok) out.push(`${sat}.cond: first | fill | notfill | nth(at 1..of, of 2..16)`)
      }
      if (s.locks !== undefined) {
        if (!Array.isArray(s.locks) || s.locks.length > 16) out.push(`${sat}.locks: 16개까지`)
        else s.locks.forEach((l, k) => { if (!isRec(l) || !isId(l.module) || typeof l.param !== 'string' || !isNum(l.value)) out.push(`${sat}.locks[${k}]: module·param·value`); else lockChecks.push([`${sat}.locks[${k}]`, l as unknown as StepLock]) })
      }
    }
  tracks.forEach((t, i) => {
    const at = `music.tracks[${i}]`
    if (!isRec(t)) { out.push(`${at}: 객체가 아님`); return }
    unknownKeys(t, KEYS.track, at, out); claim(t.id, at); if (isId(t.id)) trackIds.add(t.id)
    if (typeof t.name !== 'string' || t.name.length > 80) out.push(`${at}.name: 80자까지`)
    if (!isInt(t.color) || !between(t.color, 0, 15)) out.push(`${at}.color: 0..15`)
    if (!isInt(t.length) || !between(t.length, 1, MUSIC_MAX_STEPS)) out.push(`${at}.length: 1..${MUSIC_MAX_STEPS}`)
    if (!(TRACK_DIVS as readonly unknown[]).includes(t.div)) out.push(`${at}.div: ${TRACK_DIVS.join(' ')}`)
    if (!between(t.offset, -0.49, 0.49)) out.push(`${at}.offset: -0.49..0.49`)
    if (!isInt(t.pitch) || !between(t.pitch, 0, 127)) out.push(`${at}.pitch: 0..127`)
    if (!isInt(t.velocity) || !between(t.velocity, 1, 127)) out.push(`${at}.velocity: 1..127`)
    if (!between(t.gate, 0.01, 1)) out.push(`${at}.gate: 0.01..1`)
    if (t.mode !== 'pulse' && t.mode !== 'gate') out.push(`${at}.mode: pulse | gate`)
    if (typeof t.mute !== 'boolean' || typeof t.solo !== 'boolean') out.push(`${at}: mute·solo true/false`)
    if (!isRec(t.mix) || !between(t.mix.gain, -60, 12) || !between(t.mix.pan, -1, 1) || !between(t.mix.send, 0, 1)) out.push(`${at}.mix: gain -60..12 · pan -1..1 · send 0..1`)
    const steps = Array.isArray(t.steps) ? t.steps : (out.push(`${at}.steps: 목록이 아님`), [])
    if (steps.length > MUSIC_MAX_STEPS) out.push(`${at}.steps: 최대 ${MUSIC_MAX_STEPS}칸`)
    if (isInt(t.length) && steps.length < (t.length as number)) out.push(`${at}.steps: 길이(${t.length as number})보다 짧음`)
    steps.forEach((s, j) => checkStep(s, `${at}.steps[${j}]`))
    checkModules(t.chain, `${at}.chain`, false)
    if (t.rack !== undefined) out.push(...rackProblems(t.rack, `${at}.rack`, assetIds))
    if (t.cardinal !== undefined) out.push(...cardinalProblems(t.cardinal, `${at}.cardinal`))
    out.push(...trackSeqProblems(t, at, claim))
    if (t.pd !== undefined) out.push(...pdProblems(t.pd, `${at}.pd`))
    out.push(...arrProblems({ maxSteps: MUSIC_MAX_STEPS, divs: TRACK_DIVS }, t, at, claim, checkStep, (c, cat) => trackSeqProblems({ clip: c }, cat.replace(/\.midi$/, '.midi!'), claim).map((x) => x.replace('.midi!.clip', '.midi'))))
  })
  if (!isRec(value.ret) || !between(value.ret.level, 0, 2)) out.push('music.ret.level: 0..2')
  else checkModules(value.ret.chain, 'music.ret.chain', true)
  for (const [at, l] of lockChecks) {
    const def = moduleParams.get(l.module), p = def?.params.find((x) => x.id === l.param)
    if (!def || !p) out.push(`${at}: 없는 모듈·값 ${l.module}.${l.param}`)
    else if (l.value < p.min || l.value > p.max) out.push(`${at}.value: ${p.min}..${p.max}`)
  }
  for (const [at, t] of targetChecks) {
    const def = moduleParams.get(t.module), p = def?.params.find((x) => x.id === t.param)
    if (!def || !p) out.push(`${at}: 없는 모듈·값 ${t.module}.${t.param}`)
    else if (p.choices) out.push(`${at}: 고르는 값(${p.id})에는 조절을 더하지 않음`)
  }
  for (const [at, s] of sourceChecks) if (!trackIds.has(s)) out.push(`${at}: 없는 트랙 ${s}`)
  out.push(...loopProblems(value.loop))
  out.push(...micProblems(value.mic, new Set(assets.filter(isRec).map((a) => String(a.id)))))
  if (value.pdIslandAuto !== undefined && typeof value.pdIslandAuto !== 'boolean') out.push('music.pdIslandAuto: 참/거짓')
  out.push(...bandsProblems(value.bands)) // BAND-LINK-01
  if (value.outs !== undefined) out.push(...outsProblems(value.outs, tracks.filter(isRec).map((t) => ({ id: String(t.id), lanes: Array.isArray(t.lanes) ? t.lanes.filter(isRec).map((l) => ({ id: String(l.id) })) : undefined })), claim))
  // 레인이 움직이는 앱 안 모듈 값: 있는 모듈·값인지
  tracks.forEach((t, i) => { if (!isRec(t) || !Array.isArray(t.lanes)) return; t.lanes.forEach((l, k) => { if (!isRec(l) || !isRec(l.param)) return; const def = moduleParams.get(String(l.param.module)); if (!def || !def.params.some((p) => p.id === (l.param as Record<string, unknown>).param)) out.push(`music.tracks[${i}].lanes[${k}].param: 없는 모듈·값`) }) })
  return out
}

/** 같은 뜻의 값으로 고쳐 넣기(범위 밖은 자름) — 편집 함수가 씀 */
export function clampModuleParams(m: MusicModule): MusicModule {
  const def = moduleDef(m.type)
  if (!def) return m
  const params: Record<string, number> = {}
  for (const p of def.params) params[p.id] = clampParam(p, m.params[p.id] ?? p.def)
  return { ...m, params }
}

/** 충돌 표시용: 바뀐 트랙 ID(`track:<id>`)와 그 밖(`meta`) — 같은 트랙을 두 사람·AI가 함께 고치면 겹침으로 보이게 */
export function musicChangedKeys(a: MusicSection | undefined, b: MusicSection | undefined): string[] {
  const keys = new Set<string>()
  const ta = new Map((a?.tracks ?? []).map((t) => [t.id, JSON.stringify(t)])), tb = new Map((b?.tracks ?? []).map((t) => [t.id, JSON.stringify(t)]))
  for (const [id, j] of ta) if (tb.get(id) !== j) keys.add(`track:${id}`)
  for (const id of tb.keys()) if (!ta.has(id)) keys.add(`track:${id}`)
  const meta = (m: MusicSection | undefined) => (m ? JSON.stringify({ ...m, tracks: m.tracks.map((t) => t.id) }) : '')
  if (meta(a) !== meta(b)) keys.add('meta')
  return [...keys].sort()
}

export const MODULE_COUNT = MODULES.length
