/**
 * PK-04 5차(Codex 11-14 4차 "외부 노드의 권한을 프로그램 종류가 아닌 실제 연결로"): 외부 값마다 **실제 어댑터가 하는 일**의 표 하나.
 * 실행 계약(executor-contract)의 접근·쓰기 권한과 그물 중계기(app/mesh-runner)의 보내는 길이 이 표 하나를 쓴다.
 * 표의 각 줄은 어댑터 원본에서 옮긴 것이고, `adapter-caps.test.ts`가 그 원본(desktop/*.cjs · integrations/*.py · live-max/*.js)을
 * 읽어 대조한다 — 어댑터 규칙이 바뀌면 시험이 실패해 표가 몰래 어긋나지 않는다.
 *
 * 두 층으로 판정한다:
 *  - 모양(shape): 묶음(binding) 모양만으로 그 프로그램 쪽 처리기가 받아 줄 수 있는 값인가(받은 구조가 없을 때).
 *  - 구조(structure): 그 프로그램이 보낸 마지막 구조에서 그 값이 처리기 규칙을 지금 만족하나(식·드라이버로 움직이는 값은 덮지 않음 등).
 * 실행 중에만 알 수 있는 거절(Live 자동화·매크로·범위 밖 값·사이에 바뀐 값)은 여기서 알 수 없다 — `runtimeRefusals`에 적어 둔다(지어내지 않음).
 */
import type { ExternalBinding } from '../model/types.ts'
import type { TdStructure } from './td-structure.ts'

export type BindingProgram = ExternalBinding['program']
/** 앱(렌더러)이 쓰는 연결 이름 — window.creativeConnections의 메서드(desktop/preload.cjs) */
export type WriteConnection = 'tdSet' | 'blenderSet' | 'maxSet' | 'abletonSet'

export interface WriteCap {
  connection: WriteConnection
  /** preload → main IPC 이름과 main 쪽 처리 함수(desktop/main.cjs 표) */
  channel: string
  handler: string
  /** 그 프로그램 안에서 실제로 값을 바꾸는 함수(파일 · 함수 이름) */
  programSide: { file: string; fn: string }
  /** 그물 trace id(PK-03)를 실어 보내는가 — Live·Max 다리만 받음 */
  traceId: boolean
  /** 실행 중에만 알 수 있는 거절(구조로 미리 모름) */
  runtimeRefusals: string[]
}
export interface AdapterCap {
  /** 앱이 그 값을 실제로 받는 길(사람이 읽을 말) */
  read: string
  /** 쓰는 길 — 없으면 null(그 값은 받기만) */
  write: WriteCap | null
  /** 모양 판정: null = 처리기가 받아 줄 수 있는 모양 · 글 = 받지 않는 이유 */
  shape: (b: ExternalBinding) => string | null
  /** 받은 구조로 판정: null = 지금 처리기 규칙을 만족 · 글 = 이유 · { unknown } = 구조로 판정이 안 됨(모양 판정에 머묾) */
  inStructure: (b: ExternalBinding, s: TdStructure) => string | null | { unknown: string }
}

// ---- 어댑터 원본에서 옮긴 상수(시험이 원본과 대조) ----
/** cw_max_patch.js `var UI = {…}`에서 값이 참인 것: 값 하나를 가진 UI 상자(rslider는 0 — 아님) */
export const MAX_UI_CLASSES = ['number', 'flonum', 'slider', 'dial', 'toggle', 'live.dial', 'live.numbox', 'live.slider', 'live.toggle', 'kslider'] as const
/** blender_bridge.py TRANSFORM_PAR — 물체의 위치·돌기·크기 한 축 */
export const BLENDER_TRANSFORM_PAR = /^(location|rotation_euler|scale)_([xyz])$/
/** blender_bridge.py 구조의 index에 들어가는 것(앱이 고칠 수 있는 자리): 물체('obj')와 모디파이어('mod') — 빛(LIGHT)·움직임(ANIM)·장면(COMP)은 아님 */
export const BLENDER_WRITABLE_FAMILIES = ['OBJ', 'MOD'] as const
/** cw_live.js target(): 곡(/live) 값 · 트랙 값 · 장치 값 */
export const LIVE_SONG_WRITABLE = ['tempo', 'is_playing', 'metronome'] as const
export const LIVE_TRACK_WRITABLE = ['volume', 'panning', 'mute'] as const
export const LIVE_DEVICE_PAR = /^p(\d+)$/
/** cw_live.js lom(): 받아 주는 경로 모양 */
export const LIVE_PATH = /^\/live(?:\/(t|r)(\d+)|\/(master))?(?:\/(d|c)(\d+))?$/

const opOf = (s: TdStructure, path: string) => s.ops.find((o) => o.path === path)
const numOrBool = (v: unknown) => typeof v === 'boolean' || (typeof v === 'number' && Number.isFinite(v))
/** 구조의 값 하나가 덮어도 되는 값인가(식·드라이버·export·bind는 덮지 않음 — TD _apply_set · Blender driven 규칙) */
function plainPar(s: TdStructure, path: string, par: string, what: string): string | null | { unknown: string } {
  const o = opOf(s, path)
  if (!o) return `${what} 구조에 ${path}가 없어요(처리기는 마지막 구조에 있는 것만 바꿈)`
  const p = o.pars.find((x) => x.name === par)
  // 구조에 값이 없다고 처리기가 거절하지는 않음: TD 다리는 기본값인 값을 싣지 않고(tree_ctrl const2value, real-app 11-08) Blender·Live 구조는 개수 상한으로 잘림 —
  // 처리기는 그 프로그램의 실제 값을 봄 → 구조로는 판정 못 함(지어내지 않고 모양 판정에 머묾)
  if (!p) return { unknown: `${path}.${par}는 받은 구조에 실려 있지 않아 모드(식인지)를 확인 못 했어요` }
  if (p.mode !== 'constant') return `${path}.${par}는 ${p.mode === 'expression' ? '식·드라이버로 움직이는' : p.mode} 값이라 덮지 않아요(읽기만)`
  if (!numOrBool(p.value)) return `${path}.${par}는 숫자·참거짓 값이 아니에요`
  return null
}
const parOf = (b: ExternalBinding) => ('par' in b ? b.par : null)

export const ADAPTER_CAPS: Record<BindingProgram, AdapterCap> = {
  // TD CHOP 채널: tdWatch로 채널 값을 받기만. tdSet은 연산자의 값 이름(par)을 받지 채널은 받지 않음 — 채널에 쓰는 길 없음
  td: {
    read: 'TD 채널 값(tdWatch → onTdValues) · TD-BACK-01: 경로 /cw/td는 TD가 보낸 이름 붙은 값(tdBackListen → onTdBack, 7414)', write: null,
    shape: () => 'TD CHOP 채널은 TD가 계산한 출력이라 받기만 해요(쓰는 길은 연산자 값 — td-par)',
    inStructure: () => 'TD CHOP 채널은 받기만 해요',
  },
  // TD 연산자 값: touchdesigner_setup.py _apply_set — 마지막 구조에 있는 연산자 · constant 모드 값 · 같은 종류 값만
  'td-par': {
    read: 'TD 구조의 값(마지막 구조)',
    write: { connection: 'tdSet', channel: 'cw:td-set', handler: 'tdSet', programSide: { file: 'integrations/touchdesigner_setup.py', fn: '_apply_set' }, traceId: false,
      runtimeRefusals: ['그 사이 TD에서 바뀜(expect)', 'TD가 범위로 다른 값을 둠(clamp)'] },
    shape: (b) => (/^\w{1,64}$/.test(parOf(b) ?? '') ? null : 'TD 값 이름 모양이 아니에요'),
    inStructure: (b, s) => plainPar(s, b.path, parOf(b) ?? '', 'TD'),
  },
  // Blender: blender_bridge.py apply_blender_set — 물체의 위치·돌기·크기 한 축 · 물체의 숫자/참거짓 사용자 값 · 모디파이어의 INT/FLOAT/BOOLEAN 값(드라이버로 움직이는 것 제외)
  blender: {
    read: 'Blender 구조의 값(마지막 구조)',
    write: { connection: 'blenderSet', channel: 'cw:blender-set', handler: 'blenderSet', programSide: { file: 'integrations/blender_bridge.py', fn: 'apply_blender_set' }, traceId: false,
      runtimeRefusals: ['그 사이 Blender에서 바뀜(expect)', '모디파이어 값의 hard 범위 밖', '정수 값에 소수'] },
    shape: (b) => (/^\w{1,64}$/.test(parOf(b) ?? '') && !(parOf(b) ?? '').startsWith('_') ? null : 'Blender 값 이름 모양이 아니에요'),
    inStructure: (b, s) => {
      const o = opOf(s, b.path)
      if (o && !(BLENDER_WRITABLE_FAMILIES as readonly string[]).includes(o.family)) return `${b.path}는 ${o.family} 단계라 Blender 처리기가 바꾸지 않아요(물체·모디파이어 값만)`
      return plainPar(s, b.path, parOf(b) ?? '', 'Blender')
    },
  },
  // Max: cw_max_patch.js apply/applyTo — par는 'value'만, 값 하나를 가진 UI 상자만(구조에서는 UI 상자만 value 값을 가짐)
  max: {
    read: 'Max 다리의 UI 값(앞 7개 빠른 길) · 그 밖은 구조의 값',
    write: { connection: 'maxSet', channel: 'cw:max-set', handler: 'maxBridgeSet', programSide: { file: 'integrations/live-max/cw_max_patch.js', fn: 'applyTo' }, traceId: true,
      runtimeRefusals: ['상자의 minimum..maximum 밖', '그 사이 Max에서 바뀜(expect)'] },
    shape: (b) => (parOf(b) === 'value' ? null : 'Max 다리는 UI 상자의 value만 바꿔요'),
    inStructure: (b, s) => {
      const o = opOf(s, b.path)
      if (!o) return `Max 구조에 ${b.path}가 없어요`
      return o.pars.some((p) => p.name === 'value') ? null : `${b.path}는 값 하나를 가진 UI 상자가 아니에요(Max 다리가 바꾸지 않음)`
    },
  },
  // Live: cw_live.js target()/applySet — 곡 tempo·재생·메트로놈 · 트랙 볼륨·팬·뮤트(마스터 뮤트 없음) · 장치 파라미터 pN. 클립 값은 받기만
  ableton: {
    read: 'Live 다리의 값(abletonWatch)',
    write: { connection: 'abletonSet', channel: 'cw:ableton-set', handler: 'abletonSet', programSide: { file: 'integrations/live-max/cw_live.js', fn: 'applySet' }, traceId: true,
      runtimeRefusals: ['자동화가 걸린 파라미터(그물 쓰기)', '꺼진 파라미터(매크로·live.remote~)', '범위 밖', '그 사이 Live에서 바뀜(expect)'] },
    shape: (b) => {
      const par = parOf(b) ?? '', m = LIVE_PATH.exec(b.path)
      if (!m) return `${b.path}는 Live 다리가 아는 경로가 아니에요`
      if (m[4] === 'c') return 'Live 클립 값은 받기만 해요(다리가 쓰지 않음)'
      if (m[4] === 'd') return LIVE_DEVICE_PAR.test(par) ? null : `장치 값은 p<번호>만 바꿔요(${par})`
      if (!m[1] && !m[3]) return (LIVE_SONG_WRITABLE as readonly string[]).includes(par) ? null : `곡 값 ${par}는 다리가 바꾸지 않아요`
      if (par === 'mute' && m[3]) return '마스터 트랙에는 뮤트가 없어요'
      return (LIVE_TRACK_WRITABLE as readonly string[]).includes(par) ? null : `트랙 값 ${par}는 다리가 바꾸지 않아요`
    },
    // Live 구조는 꺼진 파라미터(is_enabled 0)를 싣지 않지만 개수 상한(MAX_PARAMS)으로도 잘림 → 구조에 없는 값은 판정 못 함. 경로가 없으면 다리도 거절(lom·api id 0)
    inStructure: (b, s) => (!opOf(s, b.path) ? `Live 구조에 ${b.path}가 없어요` : opOf(s, b.path)!.pars.some((p) => p.name === parOf(b)) ? null : { unknown: `${b.path}.${parOf(b)}는 받은 구조에 없어요(꺼진 파라미터이거나 구조 상한 밖 — 다리가 실행 때 판정)` }),
  },
  // MIDI·마이크: 앱이 받기만(midi-input · mic-input). 쓰는 연결이 없다
  midi: { read: 'MIDI 노브(Web MIDI)', write: null, shape: () => 'MIDI 입력은 받기만 해요', inStructure: () => 'MIDI 입력은 받기만 해요' },
  mic: { read: '마이크에서 뽑은 숫자(세기·음높이)', write: null, shape: () => '마이크 입력은 받기만 해요', inStructure: () => '마이크 입력은 받기만 해요' },
  // PD-OUT-01: 앱 안 Pd [s cw_out_…] 값 — 음악 처리기 보고(trackOut)로 받기만. Pd에 쓰는 길은 [r 이름](embedded-pd)이라 이 묶음으로는 안 씀
  pd: { read: '앱 안 Pd 트랙의 [s cw_out_…] 값(음악 처리기 보고 trackOut — 재생 중)', write: null, shape: () => 'Pd [s cw_out_…] 값은 받기만 해요(Pd로 보내는 길은 [r 이름])', inStructure: () => 'Pd [s cw_out_…] 값은 받기만 해요' },
}

/** why: 쓸 수 없는 이유 — 또는 ok인데 basis 'shape'이면 구조로 확인 못 한 까닭 */
export interface WriteAccess { ok: boolean; basis: 'shape' | 'structure'; via: WriteConnection | null; why?: string }
/**
 * 이 외부 값에 앱이 지금 쓸 수 있나 — 표의 모양 판정, 받은 구조가 있으면 구조 판정까지.
 * 구조가 없으면(undefined·null) 모양까지만 말한다(basis 'shape' — 처리기 규칙의 구조 쪽은 아직 모름).
 */
export function writeAccess(b: ExternalBinding, s?: TdStructure | null): WriteAccess {
  const cap = ADAPTER_CAPS[b.program]
  if (!cap.write) return { ok: false, basis: 'shape', via: null, why: cap.shape(b) ?? '쓰는 길이 없어요' }
  const why = cap.shape(b)
  if (why) return { ok: false, basis: 'shape', via: cap.write.connection, why }
  if (!s) return { ok: true, basis: 'shape', via: cap.write.connection }
  const w = cap.inStructure(b, s)
  if (w && typeof w === 'object') return { ok: true, basis: 'shape', via: cap.write.connection, why: w.unknown }
  return w ? { ok: false, basis: 'structure', via: cap.write.connection, why: w } : { ok: true, basis: 'structure', via: cap.write.connection }
}
