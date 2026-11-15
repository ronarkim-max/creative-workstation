/**
 * 음악 랙 모듈 정의(MUSIC-RACK · docs/working/MUSIC_CHASSIS_RACK_DESIGN_20261115.md · MUSIC_GRID_CHASSIS_PARITY_20261115.md).
 * 순수 데이터: 화면(전면 패널·단자), 검사(model/music-rack.ts), 소리 엔진(worklets/rack-*.ts — 값·단자 순서 = 이 표의 순서)이 함께 읽는다.
 *
 * 전압 약속(Chassis 매뉴얼 "Voltage Conventions"을 우리 엔진에 그대로): 오디오 0V 중심 ±5V가 보통 · 피치 1V/옥타브, C4(MIDI 60) = 0V ·
 * 게이트 0V 끔 · 10V 켬, 1V 위면 켬 · 0.1V 아래면 끔(그 사이는 직전 상태 유지) · 트리거 = 곧바로 꺼지는 게이트.
 * 단자 종류(audio·cv·pitch·gate·clock)는 **표시와 케이블 색 약속**일 뿐 연결을 막지 않는다(매뉴얼 "Any jack connects to any other").
 * 이름: 레퍼런스 이름(ref)과 우리 화면 이름(label)을 구별 — 화면에는 우리 이름·그래픽만.
 * ASSUMPTION(Claude 2026-11-15): 매뉴얼에 범위·기본값이 없는 값은 아래 구현 기본안. 각 줄 `src`에 근거(매뉴얼/추정)를 남긴다.
 */
import { DEFS_B } from './music-rack-defs-b.ts'
import { DEFS_C } from './music-rack-defs-c.ts'
import { DEFS_D } from './music-rack-defs-d.ts'
import { DEFS_E } from './music-rack-defs-e.ts'

export type PortKind = 'audio' | 'cv' | 'pitch' | 'gate' | 'clock'
/** 단자가 케이블이 없을 때 받는 버스(Chassis "The Buses" — 케이블이 꽂히면 언제나 케이블이 이김) */
export type BusFeed = 'pitch' | 'gate' | 'vel' | 'trig' | 'clock'
export interface RackPortDef { id: string; label: string; kind: PortKind; bus?: BusFeed; stereo?: boolean }
export interface RackParamDef { id: string; label: string; def: number; min: number; max: number; unit?: string; log?: boolean; int?: boolean; choices?: readonly string[] }
export type RackRow = 0 | 1 | 2 // 0 아래(연주·클록) · 1 가운데(음원·변조) · 2 위(효과·믹스·출력)
export type RackStatus = 'implemented' | 'partial' | 'planned'
export interface RackModuleDef {
  type: string
  /** 레퍼런스 이름(대응표) — 없으면 우리 자체 보조 모듈 */
  ref?: string
  label: string
  group: '음원·샘플' | '시퀀싱·입력' | '오디오 효과' | '믹싱·출력' | '유틸리티·변조' | '보조'
  row: RackRow
  /** 전면 폭(hp) — 좁은/넓은 전면 */
  hp: number
  does: string
  /** 근거: 매뉴얼 절 · 추정한 것 */
  src: string
  status: RackStatus
  params: readonly RackParamDef[]
  ins: readonly RackPortDef[]
  outs: readonly RackPortDef[]
  /** 샘플 버퍼를 쓰는지 */
  sample?: boolean
  /** 트랙에 하나만(입출력 경계) */
  single?: boolean
}

const range = (n: number) => Array.from({ length: n }, (_, i) => i + 1)
const per = <T>(n: number, f: (k: number) => T[]): T[] => range(n).flatMap(f)

export const QMOD_MODES = ['smo', 'lfo', 's+h', 'trg', 'gat', 'tsh'] as const
export const QMOD_WAVES = ['sine', 'tri', 'square', 'saw up', 'saw down', 'peaks', 'valleys'] as const
export const VANNE_MODES = ['vca', 'atn', 'ofs', 'slw', 'rct', 's+h', 'off'] as const

const CORE_DEFS: readonly RackModuleDef[] = [
  // ---------------------------------------------------------------- 경계·보조(우리 것)
  {
    type: 'keys', ref: 'xtrack(출력 단자)', label: '스텝 입력', group: '시퀀싱·입력', row: 0, hp: 6, single: true, status: 'partial',
    does: '이 트랙의 스텝 노트를 랙으로 — 보이스(최대 8)마다 게이트·피치(1V/옥)·세기·트리거, 그리고 16분 클록·박 위상. 같은 신호가 버스로도 흐른다(케이블이 없으면 버스를 따르는 단자).',
    src: '매뉴얼 xtrack: 트랙마다 gate·v/o·trig 단자 · Notes 버스(피치·세기·게이트) · Transport 버스. 클록 16분·위상 0..10V는 우리 기본안',
    params: [], ins: [],
    outs: [{ id: 'gate', label: 'gate', kind: 'gate' }, { id: 'vo', label: 'v/o', kind: 'pitch' }, { id: 'vel', label: 'vel', kind: 'cv' }, { id: 'trig', label: 'trig', kind: 'gate' }, { id: 'clk', label: 'clk', kind: 'clock' }, { id: 'phase', label: 'phase', kind: 'cv' }],
  },
  {
    type: 'out', label: '트랙 출력', group: '믹싱·출력', row: 2, hp: 3, single: true, status: 'implemented',
    does: '랙의 소리를 트랙 믹서로(5V = 최대). 여러 케이블은 합산.',
    src: '우리 경계(Chassis sortie는 전체 마스터 — 여기선 트랙 단위). 5V 최대 = 매뉴얼 미터 5V full scale',
    params: [{ id: 'level', label: 'level', def: 1, min: 0, max: 2 }],
    ins: [{ id: 'in', label: 'in', kind: 'audio', stereo: true }], outs: [],
  },
  {
    type: 'adsr', label: 'ADSR', group: '보조', row: 1, hp: 3, status: 'implemented',
    does: '게이트로 0..10V 엔벨로프(어택·디케이·서스테인·릴리즈). 보이스마다 따로.',
    src: '명세 4절 3항 "기본 운용에 필요한 ADSR" — 우리 보조 모듈(The Grid AD/ADSR 동작 참고). 게이트 입력은 Notes 버스를 따름',
    params: [{ id: 'a', label: 'atk', def: 0.005, min: 0.0005, max: 5, unit: 's', log: true }, { id: 'd', label: 'dec', def: 0.25, min: 0.001, max: 10, unit: 's', log: true }, { id: 's', label: 'sus', def: 0.6, min: 0, max: 1 }, { id: 'r', label: 'rel', def: 0.3, min: 0.001, max: 10, unit: 's', log: true }],
    ins: [{ id: 'gate', label: 'gate', kind: 'gate', bus: 'gate' }], outs: [{ id: 'env', label: 'env', kind: 'cv' }],
  },
  {
    type: 'svf', label: '필터', group: '보조', row: 1, hp: 4, status: 'implemented',
    does: '상태변수 필터(TPT SVF) — 저역·대역·고역 출력을 동시에. 컷오프는 1V/옥 입력을 더함.',
    src: '명세 4절 3항 "filter" — 우리 보조(The Grid Filter/SVF 참고)',
    params: [{ id: 'cut', label: 'cutoff', def: 1200, min: 20, max: 18000, unit: 'Hz', log: true }, { id: 'res', label: 'res', def: 0.2, min: 0, max: 0.98 }, { id: 'fm', label: 'fm amt', def: 1, min: -2, max: 2 }],
    ins: [{ id: 'in', label: 'in', kind: 'audio', stereo: true }, { id: 'fm', label: 'fm', kind: 'pitch' }],
    outs: [{ id: 'lp', label: 'lp', kind: 'audio', stereo: true }, { id: 'bp', label: 'bp', kind: 'audio', stereo: true }, { id: 'hp', label: 'hp', kind: 'audio', stereo: true }],
  },
  {
    type: 'mixer', label: '믹서', group: '보조', row: 2, hp: 4, status: 'implemented',
    does: '입력 4개를 각자 레벨로 더함 — The Grid 규칙(입력당 케이블 하나)의 패치에서 여러 소리를 합칠 때.',
    src: 'Bitwig The Grid 매뉴얼: 입력 포트당 케이블 하나, 합치려면 Mixer/Add',
    params: per(4, (k) => [{ id: `g${k}`, label: `lvl ${k}`, def: 1, min: 0, max: 2 }]),
    ins: per(4, (k) => [{ id: `in${k}`, label: `in ${k}`, kind: 'audio', stereo: true }]), outs: [{ id: 'out', label: 'out', kind: 'audio', stereo: true }],
  },
  // ---------------------------------------------------------------- 대표 6
  {
    type: 'ton', ref: 'ton', label: '네 파형', group: '음원·샘플', row: 1, hp: 3, status: 'implemented',
    does: '발진기 넷(사인·삼각·톱니·펄스) — 부분마다 따로 튜닝, 파형마다 단자. 피치 입력 넷은 아래로 이어짐(마지막에 꽂힌 단자가 그 아래 전부를). 합계 = 고정 비율 섞음 ÷4 후 부드럽게 자름. 보이스 수 = 피치 케이블의 채널 수.',
    src: '매뉴얼 ton: tune −120..+24반음(0 = 한 음 · 아래 약 0.25Hz · 위 1046Hz → 0반음 = C4 261.6Hz), 피치 단자 4개 아래로 노멀, 출력 sine·tri·saw·pulse·sum, 펄스만 폭 슬라이더. 합계 비율 수치는 추정(사인 > 삼각 > 톱니 > 펄스)',
    params: [...per(4, (k) => [{ id: `t${k}`, label: ['sine', 'tri', 'saw', 'pulse'][k - 1]! + ' tune', def: 0, min: -120, max: 24, unit: 'st' }]), { id: 'pw', label: 'width', def: 0.5, min: 0.02, max: 0.98 }, { id: 'aa', label: 'anti-alias', def: 1, min: 0, max: 1, int: true, choices: ['2nd (old)', '4th B-spline'] }],
    ins: per(4, (k) => [{ id: `p${k}`, label: `v/o ${k}`, kind: 'pitch' as const, ...(k === 1 ? { bus: 'pitch' as const } : {}) }]),
    outs: [{ id: 'sine', label: 'sine', kind: 'audio' }, { id: 'tri', label: 'tri', kind: 'audio' }, { id: 'saw', label: 'saw', kind: 'audio' }, { id: 'pulse', label: 'pulse', kind: 'audio' }, { id: 'sum', label: 'sum', kind: 'audio' }],
  },
  {
    type: 'fracas', ref: 'fracas', label: '네 FM 북', group: '음원·샘플', row: 2, hp: 15, status: 'implemented',
    does: '2-오퍼레이터 FM 타악 보이스 넷 — 보이스마다 파형·벤드·시간·배율·피드백·음높이·진폭/FM 엔벨로프, 트리거 입출력·피치 입력·개별 출력. 라우터 4칸(cv 단자 + 양 + 대상 조작).',
    src: '매뉴얼 fracas: 보이스당 10 조작(wave sine→tri→square→saw · bend 양쪽 · time · mult 기하 · feedback 양쪽 · pitch 1V/oct 링에 더함 · amp/FM 슬라이더 어택 위·디케이 아래 · trig 입출력), 시작 킷 50·180·600·260Hz, 라우터 4칸·5V = 최대·두 칸 합산. 시간·배율 범위 수치는 추정',
    params: [
      ...per(4, (k) => [
        { id: `w${k}`, label: 'wave', def: [0, 1, 2, 0][k - 1]!, min: 0, max: 3 },
        { id: `b${k}`, label: 'bend', def: [0.5, 0.15, 0, 0.3][k - 1]!, min: -1, max: 1 },
        { id: `tm${k}`, label: 'time', def: [0.04, 0.02, 0.01, 0.05][k - 1]!, min: 0.001, max: 2, unit: 's', log: true },
        { id: `m${k}`, label: 'mult', def: [1, 2.3, 3.7, 1.5][k - 1]!, min: 0.125, max: 16, log: true },
        { id: `fb${k}`, label: 'feedback', def: [0, 0.6, 0.85, 0.1][k - 1]!, min: -1, max: 1 },
        { id: `hz${k}`, label: 'pitch', def: [50, 180, 600, 260][k - 1]!, min: 20, max: 4000, unit: 'Hz', log: true },
        { id: `aa${k}`, label: 'amp atk', def: 0.001, min: 0.0005, max: 0.5, unit: 's', log: true },
        { id: `ad${k}`, label: 'amp dec', def: [0.45, 0.18, 0.06, 0.3][k - 1]!, min: 0.005, max: 4, unit: 's', log: true },
        { id: `fa${k}`, label: 'fm atk', def: 0.0005, min: 0.0005, max: 0.5, unit: 's', log: true },
        { id: `fd${k}`, label: 'fm dec', def: [0.05, 0.08, 0.04, 0.12][k - 1]!, min: 0.002, max: 4, unit: 's', log: true },
        { id: `ix${k}`, label: 'fm index', def: [2, 4, 6, 3][k - 1]!, min: 0, max: 12 },
        { id: `lv${k}`, label: 'level', def: 1, min: 0, max: 2 },
      ]),
      ...per(4, (k) => [{ id: `ra${k}`, label: `route ${k} amt`, def: 0, min: -1, max: 1 }, { id: `rt${k}`, label: `route ${k} 대상`, def: 0, min: 0, max: 48, int: true }]),
    ],
    ins: [...per(4, (k) => [{ id: `tr${k}`, label: `trig ${k}`, kind: 'gate' as const }, { id: `vo${k}`, label: `v/o ${k}`, kind: 'pitch' as const }]), ...per(4, (k) => [{ id: `cv${k}`, label: `cv ${k}`, kind: 'cv' as const }])],
    outs: [...per(4, (k) => [{ id: `o${k}`, label: `out ${k}`, kind: 'audio' as const }, { id: `to${k}`, label: `trig ${k}`, kind: 'gate' as const }]), { id: 'mix', label: 'mix', kind: 'audio' }],
  },
  {
    type: 'coupe', ref: 'coupe', label: '여덟 헤드 샘플러', group: '음원·샘플', row: 1, hp: 12, sample: true, status: 'partial',
    does: '스테레오 버퍼 하나에 재생 헤드 8개 — 헤드마다 시작·끝·속도·방향·톤·레벨·팬·반복. 체인(아홉째 목소리)은 켜진 헤드를 차례로: 지금 헤드가 반복을 다 하면 다음으로. 헤드마다 트리거·출력, 체인 게이트·클록·출력.',
    src: '매뉴얼 coupe: 헤드당 start·end·speed(0% = 멈춤)·direction·tone·level·pan·repeats(∞는 체인을 붙듦) · 전역 pitch·tone·res·lvl·pan·crossfade(4ms 시작 ~1s, 바닥 = 끔)·choke(기본 끔) · tone 가운데 아래 LP ~40Hz까지 · 위 HP ~8kHz까지 · 폴리 게이트가 체인을 시작 · 입력 clk·gate·pitch. 체인 7모드 중 앞으로(forward)만 구현 · 헤드별 트리거·출력 단자는 매뉴얼에 없음(추정) · 모듈레이터 6·녹음·트랜지언트 슬라이스는 미구현',
    params: [
      ...per(8, (k) => [
        { id: `on${k}`, label: 'on', def: 1, min: 0, max: 1, int: true },
        { id: `s${k}`, label: 'start', def: (k - 1) / 8, min: 0, max: 1 },
        { id: `e${k}`, label: 'end', def: k / 8, min: 0, max: 1 },
        { id: `sp${k}`, label: 'speed', def: 1, min: 0, max: 4 },
        { id: `dr${k}`, label: 'dir', def: 0, min: 0, max: 1, int: true, choices: ['fwd', 'rev'] },
        { id: `tn${k}`, label: 'tone', def: 0, min: -1, max: 1 },
        { id: `lv${k}`, label: 'level', def: 1, min: 0, max: 2 },
        { id: `pn${k}`, label: 'pan', def: 0, min: -1, max: 1 },
        { id: `rp${k}`, label: 'repeats', def: 1, min: 1, max: 17, int: true },
      ]),
      { id: 'pitch', label: 'pitch', def: 0, min: -24, max: 24, unit: 'st' }, { id: 'tone', label: 'tone', def: 0, min: -1, max: 1 }, { id: 'res', label: 'res', def: 0.1, min: 0, max: 0.95 },
      { id: 'lvl', label: 'lvl', def: 1, min: 0, max: 2 }, { id: 'pan', label: 'pan', def: 0, min: -1, max: 1 }, { id: 'xf', label: 'crossfade', def: 4, min: 0, max: 1000, unit: 'ms' },
      { id: 'choke', label: 'choke', def: 0, min: 0, max: 1, int: true, choices: ['off', 'on'] },
    ],
    ins: [{ id: 'gate', label: 'gate', kind: 'gate', bus: 'gate' }, { id: 'clk', label: 'clk', kind: 'clock' }, { id: 'pitch', label: 'pitch', kind: 'pitch' }, ...per(8, (k) => [{ id: `tr${k}`, label: `trig ${k}`, kind: 'gate' as const }])],
    outs: [{ id: 'chain', label: 'chain', kind: 'audio', stereo: true }, ...per(8, (k) => [{ id: `h${k}`, label: `head ${k}`, kind: 'audio' as const, stereo: true }]), { id: 'mix', label: 'mix', kind: 'audio', stereo: true }],
  },
  {
    type: 'qmod', ref: 'qmod', label: '열여섯 조절기', group: '유틸리티·변조', row: 1, hp: 5, status: 'partial',
    does: '2열 × 8행 = 조절 신호 16개. 행마다 속도 배율(0.01×..100×), 열마다 방식(smo 부드러운 랜덤 · lfo · s+h · trg 트리거 · gat 게이트 · tsh 트리거 S&H)과 파형 7개, 칸마다 범위. 트리거 단자의 모서리마다 모든 칸을 다시 시작.',
    src: '매뉴얼 qmod: 5hp 16출력 · 행 rate 0.01×..100× 로그 가운데 1× · 전역 0.0001..1000Hz · 위 trigger 단자 · 모드 smo·lfo·s+h·trg(0..5V)·gat(0..5V)·tsh · 파형 sine(기본)·tri·square·saw up·saw down·peaks·valleys · 초기값: 두 열 smo, 범위 −5..+5V, 전역 4.5Hz, 사인. 칸별 감쇠·오프셋·slew는 케이블 조작으로 대신(칸 메뉴는 미구현) · 같은 행 두 칸의 위상 관계는 추정(b = a + 1/4주기)',
    params: [
      { id: 'rate', label: 'rate', def: 4.5, min: 0.0001, max: 1000, unit: 'Hz', log: true },
      { id: 'ma', label: 'mode a', def: 0, min: 0, max: 5, int: true, choices: QMOD_MODES }, { id: 'mb', label: 'mode b', def: 0, min: 0, max: 5, int: true, choices: QMOD_MODES },
      { id: 'wa', label: 'wave a', def: 0, min: 0, max: 6, int: true, choices: QMOD_WAVES }, { id: 'wb', label: 'wave b', def: 0, min: 0, max: 6, int: true, choices: QMOD_WAVES },
      ...per(8, (k) => [{ id: `r${k}`, label: `rate ${k}`, def: 1, min: 0.01, max: 100, unit: '×', log: true }]),
      ...per(8, (k) => [{ id: `alo${k}`, label: `a${k} lo`, def: -5, min: -10, max: 10, unit: 'V' }, { id: `ahi${k}`, label: `a${k} hi`, def: 5, min: -10, max: 10, unit: 'V' }, { id: `blo${k}`, label: `b${k} lo`, def: -5, min: -10, max: 10, unit: 'V' }, { id: `bhi${k}`, label: `b${k} hi`, def: 5, min: -10, max: 10, unit: 'V' }]),
    ],
    ins: [{ id: 'trig', label: 'trig', kind: 'gate' }],
    outs: [...per(8, (k) => [{ id: `a${k}`, label: `a${k}`, kind: 'cv' as const }]), ...per(8, (k) => [{ id: `b${k}`, label: `b${k}`, kind: 'cv' as const }])],
  },
  {
    type: 'vanne', ref: 'vanne', label: '여덟 밸브', group: '유틸리티·변조', row: 2, hp: 6, status: 'implemented',
    does: '스테레오 행 8개(in·mode·cv·out) + 합계. vca(0..2, 가운데 = 1) · atn(−1..+1) · ofs(−5..+5V) · slw(0..500ms) · rct(전파 정류) · s+h(cv가 1V를 넘어 오를 때) · off. 자기 out이 꽂힌 행과 off 행은 합계에서 빠짐.',
    src: '매뉴얼 vanne: 위 그대로. cv: "the cv scales it" → 꽂혔으면 cv/10V를 곱함(10V = 그대로, 추정) · cv 노멀링 메뉴(꽂지 않은 cv가 위 행 cv를 받음, 기본 끔 — 기본값은 추정)',
    params: [...per(8, (k) => [{ id: `md${k}`, label: `mode ${k}`, def: 0, min: 0, max: 6, int: true, choices: VANNE_MODES }, { id: `am${k}`, label: `amt ${k}`, def: 0.5, min: 0, max: 1 }]), { id: 'cvn', label: 'cv normalling', def: 0, min: 0, max: 1, int: true, choices: ['off', 'on'] }],
    ins: per(8, (k) => [{ id: `in${k}`, label: `in ${k}`, kind: 'audio' as const, stereo: true }, { id: `cv${k}`, label: `cv ${k}`, kind: 'cv' as const }]),
    outs: [...per(8, (k) => [{ id: `out${k}`, label: `out ${k}`, kind: 'audio' as const, stereo: true }]), { id: 'sum', label: 'sum', kind: 'audio', stereo: true }],
  },
  {
    type: 'tresse', ref: 'tresse', label: '방 믹서', group: '믹싱·출력', row: 2, hp: 14, status: 'partial',
    does: '스테레오 8채널 — 채널 점과 듣는 사람(십자)의 거리로 레벨(35px에서 반), 좌우 위치로 팬. 채널마다 페이더·솔로·뮤트, 모든 레벨 변화는 12ms에 걸쳐. 한계기(천장 4.83V, 놓기 100ms). 듣는 사람 위치 CV 입력 둘.',
    src: '매뉴얼 tresse: 8 점·십자 · 35px = 반 레벨 · 페이더·솔로·뮤트 16 · 12ms 페이드 · 미터 포스트 페이더 5V · 한계기 −0.3dBFS(4.83V) 순간/100ms · 앞뒤·좌우 위치 CV. 마당 크기 200×200px · 거리 곡선 1/(1+(d/35)²) · 좌우 팬 계산은 추정 · walk·brin/envoi 확장은 미구현',
    params: [
      ...per(8, (k) => [{ id: `x${k}`, label: `x ${k}`, def: 100 + 70 * Math.cos(((k - 1) / 8) * Math.PI * 2 - Math.PI / 2), min: 0, max: 200, unit: 'px' }, { id: `y${k}`, label: `y ${k}`, def: 100 + 70 * Math.sin(((k - 1) / 8) * Math.PI * 2 - Math.PI / 2), min: 0, max: 200, unit: 'px' }, { id: `f${k}`, label: `fader ${k}`, def: 0.8, min: 0, max: 1.25 }, { id: `mu${k}`, label: `mute ${k}`, def: 0, min: 0, max: 1, int: true }, { id: `so${k}`, label: `solo ${k}`, def: 0, min: 0, max: 1, int: true }]),
      { id: 'lx', label: 'listener x', def: 100, min: 0, max: 200, unit: 'px' }, { id: 'ly', label: 'listener y', def: 100, min: 0, max: 200, unit: 'px' },
      { id: 'lim', label: 'limiter', def: 1, min: 0, max: 1, int: true, choices: ['off', 'on'] },
    ],
    ins: [...per(8, (k) => [{ id: `in${k}`, label: `ch ${k}`, kind: 'audio' as const, stereo: true }]), { id: 'lxcv', label: 'l-r', kind: 'cv' }, { id: 'lycv', label: 'f-b', kind: 'cv' }],
    outs: [{ id: 'out', label: 'out', kind: 'audio', stereo: true }],
  },
]

export const RACK_MODULES: readonly RackModuleDef[] = [...CORE_DEFS, ...DEFS_B, ...DEFS_C, ...DEFS_D, ...DEFS_E]

/** 34개 공식 모듈 대응표의 이름(구현 전 행 포함 — 상태는 RACK_PARITY) */
export const CHASSIS_34 = ['corde', 'fracas', 'frappe', 'scie', 'ton', 'coupe', 'bac', 'clavier', 'grille', 'volet', 'xtrack', 'xarrange', 'biais', 'crible', 'essaim', 'foudre', 'nef', 'pli', 'presse', 'ruban', 'trame', 'brin', 'envoi', 'sortie', 'tresse', 'atelier', 'gamme', 'liasse', 'qmap', 'qmod', 'qmod+', 'quatre', 'sillage', 'vanne'] as const

const BY = new Map(RACK_MODULES.map((d) => [d.type, d]))
export const rackDef = (type: string): RackModuleDef | undefined => BY.get(type)
export const rackPort = (d: RackModuleDef, side: 'in' | 'out', id: string): RackPortDef | undefined => (side === 'in' ? d.ins : d.outs).find((p) => p.id === id)
export const rackParam = (d: RackModuleDef, id: string): RackParamDef | undefined => d.params.find((p) => p.id === id)
