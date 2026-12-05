import type { WekSpec } from './wek.ts'
import type { BlendSpec } from './blend.ts'
/**
 * 작품 상태 모델 (UI-001-T03-1, T03-2). React·DOM에 의존하지 않는 순수 TypeScript.
 * 작품 데이터(Composition) / 배치(EditorLayout) / 작업공간(WorkspaceState)을 분리한다.
 * 선택(Selection)은 작품(Project)에 저장되지 않는다.
 *
 * 도메인 불일치·0-지연 순환·결합 정책·지연 경계의 실행 의미 분석은 execution.ts(T03-2)가 담당한다.
 */

import type { MusicSection } from './music.ts'

export type NodeId = string
export type PortId = string
export type EdgeId = string
export type ParamId = string

export type NodeKind = 'source' | 'mapper' | 'audio' | 'visual' | 'output' | 'delay' | 'external' | 'mapping'

/** PD-08 'state' = 상태 관계(값 하나가 아니라 노드 안 상태의 구조 — 예: 입자 이웃 그래프·발진기 위상들). 한 바퀴 단위 */
export type PortDomain = 'control' | 'audio' | 'image' | 'event' | 'state'

/** 입력 포트 정책: single은 엣지 1개만, multi는 구조상 여러 개 허용(엣지 2개 이상의 실행에는 결합 정책 필요, T03-2). */
export type InputPolicy = 'single' | 'multi'

/**
 * multi 입력의 명시적 결합 정책(T03-2). 암묵적 기본값(sum, last-wins)은 없다.
 * - 'control-sum': control 값을 입력 엣지 순서대로 더한다.
 * - 'event-merge': event를 timestamp 기준 안정 정렬로 병합한다(같은 시각은 입력 엣지 순서 유지).
 * - 'audio-sum': 소리를 같은 세기 합으로 섞는다(목소리 n개를 각각 1/√n로 줄여 더함 — 합쳐도 갑자기 커지지 않게).
 *   사용자 승인 AUDIO-MIX-Q(2026-11-05).
 * - 'image-layers': 그림을 연결 순서대로 레이어처럼 쌓는다(맨 아래 = 첫 연결, 위 레이어마다 Edge.layer의 방식·불투명도). 사용자 결정 IMAGE-LAYERS-01(2026-11-16).
 * - 'control-max' · 'control-priority'(#119-C 이슈 원문 "합류에는 sum/max/priority 등 의도한 정책을 직접 정하게 한다"): control 값의 가장 큰 것 · 연결 순서가 앞인 것
 *   (그물에서는 값이 안 왔거나 게이트가 닫힌 연결을 건너뛰고 다음 연결 — loop/mesh-eval.ts).
 */
export type CombinePolicy = 'control-sum' | 'control-max' | 'control-priority' | 'event-merge' | 'audio-sum' | 'image-layers'

/**
 * 지연 단위.
 * ASSUMPTION(v0): 도메인별 단위 대응은 audio=samples, image=frames, control=control-ticks,
 * event=event-ticks이다. 단위 간 숨은 변환은 하지 않는다.
 */
export type DelayUnit = 'samples' | 'frames' | 'control-ticks' | 'event-ticks'

/** 명시적 지연 메타데이터. amount는 유한 정수 ≥ 1이고 unit이 포트 도메인 단위와 같아야 시간 경계로 인정된다. */
export interface DelaySpec {
  amount: number
  unit: DelayUnit
}

/**
 * CW-300 · TYPE-01(사용자 승인 "ㄱㄱ"): 층위형 타입 — 값 형태·실행 도메인·물리 단위는 **강제**(맞지 않으면 실행 막힘, 저장은 막지 않음),
 * 의미 태그는 **열림**(참고 정보, 의미 증명 아님). 모두 선택 칸: 없으면 "모름"이고 몰래 채우지 않는다(옛 v3 파일 그대로 열림).
 */
export type ValueShape = 'scalar' | 'vec2' | 'vec3' | 'color' | 'buffer' | 'event'

interface PortBase {
  /** 노드 내부에서 유일한 ID */
  id: PortId
  label: string
  domain: PortDomain
  /** TYPE-01 물리 단위(model/units.ts의 이름). 같은 차원은 자동 변환, 다른 차원은 Mapping이 필요(실행 막힘). */
  unit?: string
  /** TYPE-01 값 형태. 다르면 실행 막힘. */
  shape?: ValueShape
  /** TYPE-01 의미 태그(열림 — 누구나 새 태그를 붙임, 검사하지 않음) */
  tags?: string[]
}

export interface InputPort extends PortBase {
  direction: 'in'
  accepts: InputPolicy
  /** 선택: 결합 정책. 없으면 multi 입력에 엣지가 2개 이상일 때 실행 불가(combine-policy-required)로 판정된다. */
  combine?: CombinePolicy
}

export interface OutputPort extends PortBase {
  direction: 'out'
  accepts?: never
  combine?: never
}

export type Port = InputPort | OutputPort

export interface Param {
  /** 노드 내부에서 유일한 ID */
  id: ParamId
  label: string
  /** 기본(base) 값. 모듈레이션/최종값 계산은 이후 Task에서 추가한다. */
  base: number
  min: number
  max: number
  unit?: string
}

/**
 * 라이브러리에서 뜯어 온 재료(FRAG-01). 지금은 "움직이는 방식"(속도 곡선)만 있다.
 * 잡은 결과를 관찰해 얻은 것이므로 근거 등급은 '관찰 기반'이다(원본 구조의 직접 추출 아님).
 */
export interface MotionMaterial {
  kind: 'motion'
  /** 평균 1로 정규화된 속도 곡선 */
  samples: number[]
  /** 초당 샘플 수 */
  rate: number
  /** 출처: 라이브러리 항목 ID와 그때 이름 (Lineage) */
  sourceId: string
  sourceName: string
}

/**
 * PD-08A S1: Ableton Live MIDI 클립에서 **읽어 온 원래 노트**(Live가 가진 값 그대로 — 박 단위). 고치지 않고 남긴다(원본).
 * 이것에서 계산한 리듬 성질(박자 칸과의 어긋남·멈춤·세기)은 groove.ts가 따로 만든다 — 계산 규칙(박자 칸)은 사람이 고르는 해석.
 */
export interface LiveNoteRaw { pitch: number; start: number; duration: number; velocity: number; probability: number; mute: boolean }
export interface NoteMaterial {
  kind: 'notes'
  notes: LiveNoteRaw[]
  /** 클립 길이(박) — 되풀이 길이 */
  lengthBeats: number
  /** 읽을 때 Live 템포(BPM) */
  tempo: number
  /** 출처: Live 경로(/live/t0/c2)와 그때 클립 이름 (Lineage) */
  sourceId: string
  sourceName: string
}

/**
 * PD-12 GAP-007(raw timestamp 원본 보전) · PD-08A A3: 바깥 입력(Live 값 등)을 **받은 그대로**(값 · 받은 시각 · 끊김) 기록한 것.
 * 모양은 loop/sensor-input.ts의 SensorRecording과 같다(같은 기록 → 같은 재생). 고치지 않고 남김.
 */
export interface RecordingMaterial {
  kind: 'recording'
  rec: { spec: { id: string; label: string; unit?: string; min: number; max: number; gapAfter: number }; samples: { device: { clock: 'monotonic'; value: number; epoch: number }; receivedMs: number; value: number }[]; gaps: [number, number][]; dropped: number }
  sourceId: string
  sourceName: string
}

/**
 * CW-300 · STATE-01(사용자 승인 "ㄱㄱ해"): 노드가 가진 상태를 **타입 붙은 슬롯**으로 선언. 'opaque' = 안을 모름("통째로만").
 * version: 알고리즘을 바꿀 때 호환되는 슬롯을 이어받는 기준(같은 id·같은 shape·같은 version이면 이어받음).
 */
export interface StateSlot { id: string; label: string; shape: ValueShape | 'opaque'; unit?: string; version: number }

/**
 * CW-300 · effect 선언(CUT-01 정밀화·TRAJ-02): 노드 작성자가 쓰는 **유일한** 계약. 다시 돌리기 보증(Replay Contract)은
 * 작성하지 않고 플래너가 이 선언에서 계산한다(작성형 Replay Contract는 REJECTED). 선언이 없으면 "비결정일 수 있음".
 * ASSUMPTION(Claude, 2026-11-07 — 항목·형식은 Issue #40에서 "구현 때 정함"으로 미뤄 둔 것):
 *  - pure: 같은 입력이면 같은 출력 · stateful: 상태 슬롯을 쓴다 · reads-time: 시각에 따라 달라짐(결정적)
 *  - random: 시드 없는 난수 · external-read: 바깥(센서·다른 프로그램)을 읽음 · external-write: 바깥 프로그램을 바꿈 · device-output: 장치로 내보냄(소리·화면)
 */
export type EffectKind = 'pure' | 'stateful' | 'reads-time' | 'random' | 'external-read' | 'external-write' | 'device-output'
export const EFFECT_KINDS: readonly EffectKind[] = ['pure', 'stateful', 'reads-time', 'random', 'external-read', 'external-write', 'device-output']
export const VALUE_SHAPES: readonly ValueShape[] = ['scalar', 'vec2', 'vec3', 'color', 'buffer', 'event']

export interface GraphNode {
  /** 프로젝트 전체에서 유일하고 안정적인 ID (렌더 순서·인덱스에 의존하지 않음) */
  id: NodeId
  kind: NodeKind
  label: string
  /** true면 실제 엔진/장치가 아니라 시뮬레이션. UI는 반드시 Mock으로 표시해야 한다. */
  mock: boolean
  ports: Port[]
  params: Param[]
  /** 선택: [입력 포트, 출력 포트] 즉시 통과 후보 쌍. 없으면 의미를 가정하지 않는다. */
  feedthrough?: [PortId, PortId][]
  /** 선택: 명시적 지연. kind 'delay'에서만 시간 경계로 쓰이며 다른 종류에서는 무시된다(보수적). */
  delay?: DelaySpec
  /** 선택: 뜯어 온 재료. kind 'source' 조각 노드에서만 쓰인다. */
  material?: MotionMaterial | NoteMaterial | RecordingMaterial
  /** UCR-FORMAT-Q(v3): kind 'external'에서만 — 외부 프로그램의 어느 값인가(TD CHOP 채널 / Blender 물체·모디파이어 값) */
  external?: ExternalBinding
  /** UCR-FORMAT-Q(v3): kind 'mapping'에서만 — 외부 잇기 하나의 설정(노드 id = 잇기 id, 들어오는 연결 = TD 채널, 나가는 연결 = Blender 값) */
  mapping?: MappingSpec
  /** CW-300 · STATE-01 상태 슬롯(선택) */
  state?: StateSlot[]
  /** CW-300 effect 선언(선택). 없으면 플래너가 "비결정일 수 있음"으로 본다. */
  effects?: EffectKind[]
  /** 의미 태그(열림) */
  tags?: string[]
  /** CW-703: 글로 쓴 계산 규칙(식 언어 — 자바스크립트 아님, model/expr.ts). 있으면 Mapper 대신 이 식으로 계산 */
  code?: { lang: 'expr'; source: string }
  /** JS-BOX-01: 자유 자바스크립트(격리 상자 QuickJS 안에서만 · 조절값용 · model/js-box.ts). kind 'mapper'에서만. 사람이 본 뒤에야 값이 그래프로 나감(그 확인은 작품 파일이 아니라 이 앱 세션에 있음) */
  js?: { source: string }
  /** WEK-01: 배운 대응(Wekinator식) — 예·학습 방식·학습 결과(가중치)를 작품 안 숫자로(model/wek.ts). kind 'mapper'에서만 */
  wek?: WekSpec
  /** BLEND-EMBED-01(#112): 내장 Blender 장면 — 사본 칸 + 편집 기록(model/blend.ts). kind 'visual'에서만 */
  blend?: BlendSpec
}

/**
 * I119-B(#119 B절 "저장·재열기나 세션 변경 때 같은 대상을 다시 연결한다. 안정 ID가 있으면 우선하고, 이름/경로로 찾는 경우에도 객체와 자료형을 확인한다"):
 * 잇기를 만들 때 본 대상의 모습. 다시 열 때 지금 구조와 대조한다(loop/target-resolve.ts) — 다르거나 후보가 여럿이면 '미해결'로 쉬고 고르지 않는다.
 * 없으면(옛 작품) 경로·값 이름만 본다(그대로 열림).
 */
export interface TargetExpect { /** 그 프로그램이 준 안정 ID(있을 때만) */ uid?: string; /** 연산자·물체 종류(TdOp.type) */ type?: string; family?: string; valueType?: 'number' | 'boolean' }
export type ExternalBinding = (
  | { program: 'td'; path: string; chan: string }
  | { program: 'blender'; path: string; par: string; label: string }
  /** PD-08A A3: Live 세트의 값 하나를 작품 **입력**으로(kind 'source' · effect external-read에서만) */
  | { program: 'ableton'; path: string; par: string; label: string }
  /** MESH-01(2026-11-08): Max 패치 UI 상자의 값(읽기 = 받는 값, 쓰기 = 그 숫자 상자를 바꿈 → Max가 그 아래를 직접 계산) */
  | { program: 'max'; path: string; par: string; label: string }
  /** MESH-01: TD 연산자의 일반 값 하나(쓰기 — /cw_probe 같은 우리 COMP 안만. TD 쪽 _apply_set 규칙 그대로) */
  | { program: 'td-par'; path: string; par: string; label: string }
  /** PD-12 GAP-025: MIDI 노브(CC) 하나를 작품 **입력**으로(kind 'source' · effect external-read) — path = 장치 이름, par = 'cc:<채널>:<번호>' */
  | { program: 'midi'; path: string; par: string; label: string }
  /** MIC-INPUT-01(사용자 2026-11-12): 마이크에서 뽑은 숫자 하나를 작품 **입력**으로 — path = 'mic', par = 'level'(세기) | 'pitch'(음높이). 소리 자체는 문서에 없다 */
  | { program: 'mic'; path: string; par: string; label: string }
  /** PD-OUT-01(사용자 11-25 '코드로'): 앱 안 Pd 트랙의 [s cw_out_<이름>] 값 하나를 **받기**로 — path = '/pd/<트랙 id>', chan = 'cw_out_<이름>'(패치 글 그대로). 쓰는 길은 [r 이름](따로) */
  | { program: 'pd'; path: string; chan: string
    /** D4(FC-12): 사건 연산 글 한 줄(loop/event-ops.ts — 예 'route go | counter'). 있으면 받기 값 = 그 연산의 값(사건을 잃지 않고 셈·잡기), 없으면 마지막 수 값(예전) */ events?: string }
) & { expect?: TargetExpect }
/** 잇기 설정(LinkRoute에서 id·from·to를 뺀 것 — from·to는 연결된 외부 노드가 말한다) */
export type MappingSpec = Omit<LinkRoute, 'id' | 'from' | 'to'>

export interface Endpoint {
  nodeId: NodeId
  portId: PortId
}

export interface Edge {
  id: EdgeId
  /** direction이 'out'인 포트 */
  source: Endpoint
  /** direction이 'in'인 포트 */
  target: Endpoint
  /** IMAGE-LAYERS-01: 결과 그림 입력(image-layers)에 쌓인 그림 레이어의 합치는 방식 · 불투명도. 없으면 기본(위 레이어 = 더하기 · 100%) — model/image-layers.ts */
  layer?: LayerBlend
}

/** IMAGE-LAYERS-01 합치는 방식(사용자 결정 2026-11-16 14:5x — 연결마다 고름, 기본 더하기) */
export type BlendMode = 'add' | 'over' | 'multiply' | 'screen' | 'difference'
export interface LayerBlend { mode: BlendMode; /** 0..1 */ opacity: number }

export interface Composition {
  nodes: Record<NodeId, GraphNode>
  nodeOrder: NodeId[]
  edges: Record<EdgeId, Edge>
  edgeOrder: EdgeId[]
}

export interface EditorLayout {
  nodes: Record<NodeId, { x: number; y: number }>
}

/**
 * 외부 프로그램 사이 잇기·합성 설정(COMBINE-01, 2026-11-04 작품 안으로). 계속 흐르는 값은 들어가지 않고
 * "무엇을 어떻게 이었나"만: 저장·열기·실행 취소·AI 제안의 대상. 없으면 기본(잇기 없음, 하나만 앞에, Blender → TD 켜짐).
 */
export interface LinkRoute {
  id: string
  /** TD CHOP 채널 · PD-OUT-01: program 'pd'면 앱 안 Pd 트랙(path '/pd/<트랙 id>')의 [s chan] 값. program이 없으면 TD(옛 작품 그대로) */
  from: { path: string; chan: string; program?: 'pd' }
  /** Blender 물체·모디파이어 값 */
  to: { path: string; par: string; label: string }
  inMin: number
  inMax: number
  outMin: number
  outMax: number
  round: boolean
  on: boolean
  /** 선택(MAP-01 펼침): 0~1 → 0~1 곡선 점(x 증가, 2~8개). 없으면 직선. */
  curve?: [number, number][]
  /** 선택(MAP-02 부드러운 보간): 따라가는 시간(초, 0~5). 없거나 0이면 바로. */
  smooth?: number
  /** 선택(똑같이 ↔ 새롭게, 0~1): 0이면 TD 값을 그대로. 올릴수록 이 잇기가 최근 실제로 낸 값들을 새 순서로 다시 엮어 섞는다(같은 성격, 새 움직임, 결정적). 없으면 0. */
  novelty?: number
  /** 선택(MAP 묶기): 같은 값이면 한 TD 채널로 함께 움직이는 묶음(입력 범위·곡선·부드럽게를 함께 고침). */
  group?: string
}
export type PictureBlend = 'normal' | 'plus-lighter' | 'screen' | 'multiply' | 'difference'
export interface PictureMixSpec {
  mode: 'front' | 'layer'
  front: 'td' | 'blender'
  top: 'td' | 'blender'
  blend: PictureBlend
  opacity: number
}
export interface ExternalLinks {
  routes: LinkRoute[]
  mix: PictureMixSpec
  blenderToTd: boolean
}

/** v3: 그림 쪽 설정(인과 그래프가 아닌 것 — 우리 화면에서 겹쳐 보기, Blender 화면 → TD 하나의 고정 통로 켜기/끄기) */
export interface PictureSettings {
  mix: PictureMixSpec
  blenderToTd: boolean
}

export interface Project {
  /** 3 = UCR-FORMAT-Q(사용자 승인 2026-11-05): 외부 잇기가 그래프의 노드·연결. 2(옛 파일)는 열 때 3으로 옮긴다. */
  schemaVersion: 3
  id: string
  name: string
  composition: Composition
  layout: EditorLayout
  /** 선택: 그림 쪽 설정. 없으면 기본(하나만 앞에, Blender → TD 켜짐). */
  pictures?: PictureSettings
  /** 선택: 이 작품의 박자(PD-12 GAP-023 "박자·템포: 그때그때 선택(작품마다 켜고 끔)"). 없으면 꺼짐 */
  timing?: Timing
  /** 선택: 작품 안의 음악(MUSIC-V1 — 트랙 추가형 스텝 시퀀서와 모듈, model/music.ts). 없으면 음악 없음(옛 파일 그대로) */
  music?: MusicSection
  /** 선택: 작품 시간축(CW-302 S2 — 사용자 결정 CW302-C-S1: 템포 지도·반복·leader 저장). 없으면 옛 작품 그대로(timing·music 각자) */
  timeline?: CompTimeline
  /** 선택: EXT-STATE-01 작품 파일 안의 바깥 앱(TD·Max·Live) 상태 — 앱이 보낸·지은 것 + 구조 사본(model/ext-state.ts). 없으면 옛 파일 그대로 */
  external?: import('./ext-state.ts').ExternalState
}

/** 작품의 템포: on일 때만 장면 전환을 다음 박·마디에 맞출 수 있다(앱 안 시계 — Ableton Link·MIDI clock은 아직) */
export interface Timing { on: boolean; bpm: number; beatsPerBar: number }

/** 박자를 이끄는 쪽(CW-302) — 작품마다 고름. 외부(td·blender·live·max)가 끊기면 작품 시간 멈춤 */
export type LeaderKind = 'app-result' | 'app-audio' | 'td' | 'blender' | 'live' | 'max' | 'free'
/** 템포 지도 한 점: atBeat 박부터 bpm(다음 점 전까지 고정 — 직선 가속은 아직) */
export interface TempoPoint { atBeat: number; bpm: number }
/**
 * 작품 시간축(CW-302 S2): 템포 지도(첫 점은 0박) · 마디당 박 · 반복(없으면 null) · leader · 템포 주인.
 * 있으면 이것이 작품 템포의 하나뿐인 원본 — timing.bpm·music.bpm은 0박 템포를 따라감(같은 거래에서 맞춤).
 * tempoOwner 'live' = Live 템포를 따라가고 Live 템포에 쓰지 않음(설계안 11.6 Live 템포 주인 규칙).
 */
export interface CompTimeline {
  tempo: TempoPoint[]
  beatsPerBar: number
  loop: { startBeat: number; lengthBeats: number } | null
  leader: LeaderKind
  tempoOwner: 'app' | 'live'
  /** WORLD-TIME-01: 월드 타임라인 값 레인(선택) — 노드 값 하나를 박에 따라 움직임(model/world-lanes.ts) */
  lanes?: import('./world-lanes.ts').WorldLane[]
}

/** ASSUMPTION: v0 선택은 노드 ID 집합. 결과 요소 선택은 T06/T08에서 확장한다. */
export interface Selection {
  nodeIds: readonly NodeId[]
}

/** 작업공간 상태: 작품과 별개로 보관한다. */
export interface WorkspaceState {
  selection: Selection
}
