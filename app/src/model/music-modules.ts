/**
 * 음악 모듈 목록(MUSIC-V1 · docs/working/MUSIC_MODULE_CATALOG_V1_20261115.md). React·DOM·실행기에 의존하지 않는 순수 데이터.
 * 화면(값 막대·이름), 검사(model/music.ts), 계획기(loop/music-plan.ts), 소리 엔진(worklets/music-dsp*.ts — 값 순서 = 이 표의 순서)이 모두 이 표를 읽는다.
 * 역할: note = 음표를 바꾸는 것(계획기 안에서 — 소리 스레드 밖) · inst = 음원 · fx = 소리 효과 · mod = 조절 신호(소리 스레드에서 블록마다 계산해 다른 모듈 값에 더함).
 * 값 하나: 기본값·범위·단위·곡선(log = 주파수처럼 로그 눈금 — 화면 막대와 조절 신호 매핑이 같은 식을 씀)·choices(고르는 값 — 연속 조절을 더하지 않음).
 * ASSUMPTION(Claude 2026-11-15, 카탈로그 "수치·초기 옵션은 구현 기본안"): 아래 범위·기본값은 v1 구현 기본안이다.
 */

export type ModuleRole = 'note' | 'inst' | 'fx' | 'mod'
export interface ModuleParamDef {
  id: string
  label: string
  def: number
  min: number
  max: number
  unit?: string
  /** 로그 눈금(min > 0) */
  log?: boolean
  /** 정수만 */
  int?: boolean
  /** 고르는 값의 이름(값 = 순번). 있으면 int이고 조절 신호를 더하지 않는다 */
  choices?: readonly string[]
}
export interface ModuleDef {
  type: string
  label: string
  role: ModuleRole
  /** 한 줄 설명(무엇을 하는지 · 바이패스하면 어떻게 되는지) */
  does: string
  /** 참고한 레퍼런스(차용 기록 — 우리 코드로 일반 기법을 구현, 자산·문장 복제 없음) */
  ref: string
  params: readonly ModuleParamDef[]
  /** 샘플을 쓰는지(sampler) */
  sample?: boolean
  /** 조절 신호(mod)가 값을 보낼 곳 목록을 가지는지 */
  targets?: boolean
  /** 다른 트랙의 소리를 읽는지(follower) */
  source?: boolean
  /** 묶음: v1A(첫 통합) · v1B(넓히기) */
  tier: 'v1A' | 'v1B'
}

const DIVS = ['1/1', '1/2', '1/4', '1/8', '1/16', '1/32', '1/4t', '1/8t', '1/16t', '1/4.', '1/8.'] as const
/** 박자 분할 이름 → 사분음표 단위 길이(박) */
export const DIV_BEATS: Record<(typeof DIVS)[number], number> = { '1/1': 4, '1/2': 2, '1/4': 1, '1/8': 0.5, '1/16': 0.25, '1/32': 0.125, '1/4t': 2 / 3, '1/8t': 1 / 3, '1/16t': 1 / 6, '1/4.': 1.5, '1/8.': 0.75 }
export const RATE_DIVS = DIVS

const adsr = (a = 0.003, d = 0.25, s = 0.7, r = 0.15): ModuleParamDef[] => [
  { id: 'attack', label: '어택', def: a, min: 0.0005, max: 4, unit: 's', log: true },
  { id: 'decay', label: '디케이', def: d, min: 0.001, max: 8, unit: 's', log: true },
  { id: 'sustain', label: '서스테인', def: s, min: 0, max: 1 },
  { id: 'release', label: '릴리즈', def: r, min: 0.001, max: 8, unit: 's', log: true },
]
const gainVoices = (g = 0.7, voices = 8): ModuleParamDef[] => [
  { id: 'gain', label: '음량', def: g, min: 0, max: 2 },
  { id: 'velSens', label: '세기 감도', def: 0.8, min: 0, max: 1 },
  { id: 'voices', label: '보이스 수', def: voices, min: 1, max: 16, int: true },
]

export const MODULES: readonly ModuleDef[] = [
  // ---------------- 음원 v1A
  { type: 'fm', label: 'FM 음원(2-오퍼레이터)', role: 'inst', tier: 'v1A', ref: '앱 FM(audio-engine) · Bitwig FM-4 · Chassis fracas',
    does: '주파수 변조(앱 FM과 같은 식: 운반파 주파수 = f0 + sin(변조 위상)·지수·변조 주파수). 변조기 자기 피드백은 위상 변조로 직전 두 출력 평균을 씀(DX7식 떨림 방지). 높은 음 지수 줄임(kscale)은 C4 위에서 지수를 (C4/f0)^값 배로 줄임(추론 식). 화음은 서로 독립 보이스. 바이패스하면 소리를 멈추고 걸린 음을 놓음',
    params: [
      { id: 'ratio', label: '변조 비', def: 2, min: 0.25, max: 16 },
      { id: 'offsetHz', label: '변조 주파수 더하기', def: 0, min: -1000, max: 1000, unit: 'Hz' },
      { id: 'index', label: '변조 지수', def: 3, min: 0, max: 20 },
      { id: 'idxDecay', label: '지수 감쇠', def: 0.4, min: 0.001, max: 8, unit: 's', log: true },
      { id: 'idxSustain', label: '지수 남김', def: 0.3, min: 0, max: 1 },
      { id: 'feedback', label: '피드백', def: 0, min: 0, max: 1 },
      { id: 'kscale', label: '높은 음 지수 줄임', def: 0, min: 0, max: 1 },
      ...adsr(), ...gainVoices(0.6),
    ] },
  { type: 'sampler', label: '샘플러(원샷·슬라이스)', role: 'inst', tier: 'v1A', ref: 'Bitwig Sampler · Chassis coupe', sample: true,
    does: '샘플 하나를 재생. 시작/끝(0~1)·역재생·피치(Repitch)·원샷/게이트·초크. 슬라이스 수가 1보다 크면 같은 파일을 같은 길이로 나누어 슬라이스 번호로 고름(v1B 멀티슬라이스). 바이패스하면 소리를 멈춤',
    params: [
      { id: 'start', label: '시작', def: 0, min: 0, max: 1 },
      { id: 'end', label: '끝', def: 1, min: 0, max: 1 },
      { id: 'pitch', label: '피치', def: 0, min: -24, max: 24, unit: 'st' },
      { id: 'speed', label: '속도', def: 1, min: 0.25, max: 4, log: true },
      { id: 'reverse', label: '역재생', def: 0, min: 0, max: 1, choices: ['정방향', '역재생'] },
      { id: 'mode', label: '재생 방식', def: 0, min: 0, max: 1, choices: ['원샷', '게이트'] },
      { id: 'slices', label: '슬라이스 수', def: 1, min: 1, max: 16, int: true },
      { id: 'slice', label: '슬라이스', def: 0, min: 0, max: 15, int: true },
      { id: 'fade', label: '경계 페이드', def: 2, min: 0, max: 20, unit: 'ms' },
      { id: 'release', label: '게이트 릴리즈', def: 0.05, min: 0.001, max: 4, unit: 's', log: true },
      { id: 'choke', label: '초크 묶음', def: 0, min: 0, max: 8, int: true },
      { id: 'pan', label: '팬', def: 0, min: -1, max: 1 },
      ...gainVoices(0.9),
    ] },
  { type: 'osc', label: '기본 신스', role: 'inst', tier: 'v1A', ref: 'Chassis ton · Bitwig Polymer',
    does: '사인·삼각·톱니·펄스. 앨리어싱 보정 기본 = 4차 B-spline PolyBLEP(톱니·펄스 모서리) + BLAMP(삼각 꼭짓점) — Välimäki 2012·Esqueda 2016. 예전 2차 PolyBLEP(삼각 보정 없음)로 되돌릴 수 있음. 바이패스하면 소리를 멈춤',
    params: [
      { id: 'wave', label: '파형', def: 2, min: 0, max: 3, choices: ['사인', '삼각', '톱니', '펄스'] },
      { id: 'pw', label: '펄스 폭', def: 0.5, min: 0.05, max: 0.95 },
      { id: 'tune', label: '음정', def: 0, min: -24, max: 24, unit: 'st' },
      { id: 'fine', label: '미세 음정', def: 0, min: -100, max: 100, unit: 'cent' },
      { id: 'aa', label: '앨리어싱 보정', def: 1, min: 0, max: 1, choices: ['2차 PolyBLEP(예전)', '4차 B-spline + BLAMP'] },
      ...adsr(0.005, 0.3, 0.6, 0.2), ...gainVoices(0.5),
    ] },
  // ---------------- 음원 v1B
  { type: 'fmperc', label: 'FM 퍼커션', role: 'inst', tier: 'v1B', ref: 'Chassis fracas',
    does: 'FM 음원 식을 다시 써서 타격마다 진폭·지수 감쇠와 피치 드롭, 시드 노이즈. 노이즈는 피드백 모델을 흉내 낸 것이 아님. 바이패스하면 소리를 멈춤',
    params: [
      { id: 'ratio', label: '변조 비', def: 1.4, min: 0.25, max: 16 },
      { id: 'index', label: '변조 지수', def: 4, min: 0, max: 20 },
      { id: 'ampDecay', label: '진폭 감쇠', def: 0.3, min: 0.005, max: 4, unit: 's', log: true },
      { id: 'idxDecay', label: '지수 감쇠', def: 0.05, min: 0.001, max: 4, unit: 's', log: true },
      { id: 'drop', label: '피치 드롭', def: 24, min: 0, max: 48, unit: 'st' },
      { id: 'dropTime', label: '드롭 시간', def: 0.04, min: 0.001, max: 1, unit: 's', log: true },
      { id: 'noise', label: '노이즈', def: 0, min: 0, max: 1 },
      { id: 'noiseDecay', label: '노이즈 감쇠', def: 0.05, min: 0.001, max: 2, unit: 's', log: true },
      ...gainVoices(0.8, 4),
    ] },
  { type: 'supersaw', label: '디튠드 소우', role: 'inst', tier: 'v1B', ref: 'Chassis scie · Bitwig Swarm',
    does: '대역 제한 톱니 여러 개를 cents만큼 벌림. 개수에 따라 1/√n로 줄여 합(레벨 급증 방지). 폭 = 좌우 배치. 바이패스하면 소리를 멈춤',
    params: [
      { id: 'count', label: '발진 수', def: 5, min: 1, max: 8, int: true },
      { id: 'detune', label: '디튠', def: 18, min: 0, max: 100, unit: 'cent' },
      { id: 'width', label: '폭', def: 0.7, min: 0, max: 1 },
      { id: 'aa', label: '앨리어싱 보정', def: 1, min: 0, max: 1, choices: ['2차 PolyBLEP(예전)', '4차 B-spline + BLAMP'] },
      ...adsr(0.01, 0.4, 0.7, 0.3), ...gainVoices(0.45, 6),
    ] },
  // ---------------- 음표 v1A
  { type: 'transpose', label: '노트 전조', role: 'note', tier: 'v1A', ref: 'Bitwig Note Transpose',
    does: '음정을 반음·옥타브만큼 옮김(음 끄기도 같은 음을 따라감). 바이패스하면 그대로 통과',
    params: [{ id: 'semis', label: '반음', def: 0, min: -48, max: 48, int: true }, { id: 'octave', label: '옥타브', def: 0, min: -4, max: 4, int: true }] },
  { type: 'notelen', label: '노트 길이', role: 'note', tier: 'v1A', ref: 'Bitwig Note Length',
    does: '음 길이를 박 단위 고정값으로 바꿈. 바이패스하면 그대로 통과',
    params: [{ id: 'beats', label: '길이', def: 0.25, min: 0.01, max: 8, unit: '박', log: true }] },
  { type: 'notefilter', label: '노트 필터', role: 'note', tier: 'v1A', ref: 'Bitwig Note Filter',
    does: '음정·세기 범위 안(또는 밖)만 통과. 바이패스하면 그대로 통과',
    params: [
      { id: 'pitchLo', label: '음정 아래', def: 0, min: 0, max: 127, int: true }, { id: 'pitchHi', label: '음정 위', def: 127, min: 0, max: 127, int: true },
      { id: 'velLo', label: '세기 아래', def: 1, min: 1, max: 127, int: true }, { id: 'velHi', label: '세기 위', def: 127, min: 1, max: 127, int: true },
      { id: 'invert', label: '거꾸로', def: 0, min: 0, max: 1, choices: ['범위 안 통과', '범위 밖 통과'] },
    ] },
  // ---------------- 음표 v1B
  { type: 'repeat', label: '노트 반복', role: 'note', tier: 'v1B', ref: 'Bitwig Note Repeats',
    does: '들어온 음마다 정한 간격으로 정한 횟수만 다시 침(유한). 반복마다 확률은 이 모듈의 시드 영역(스텝 확률과 따로). 정지하면 미래 반복은 버려짐. 바이패스하면 그대로 통과',
    params: [
      { id: 'useMs', label: '간격 단위', def: 0, min: 0, max: 1, choices: ['박 분할', 'ms'] },
      { id: 'rate', label: '박 분할', def: 5, min: 0, max: DIVS.length - 1, choices: DIVS },
      { id: 'ms', label: '간격(ms)', def: 60, min: 5, max: 1000, unit: 'ms', log: true },
      { id: 'count', label: '횟수', def: 3, min: 1, max: 16, int: true },
      { id: 'gate', label: '게이트', def: 0.5, min: 0.05, max: 1 },
      { id: 'velDecay', label: '세기 줄임', def: 0.15, min: 0, max: 1 },
      { id: 'prob', label: '반복 확률', def: 1, min: 0, max: 1 },
    ] },
  { type: 'arp', label: '아르페지에이터', role: 'note', tier: 'v1B', ref: 'Bitwig Arpeggiator',
    does: '한 스텝에 동시에 들어온 음(화음)을 그 음이 눌린 동안 차례로 침. 정렬 = 음정 순, 같은 음정은 들어온 순. 바이패스하면 그대로 통과',
    params: [
      { id: 'mode', label: '방향', def: 0, min: 0, max: 2, choices: ['위로', '아래로', '위아래'] },
      { id: 'rate', label: '박 분할', def: 5, min: 0, max: DIVS.length - 1, choices: DIVS },
      { id: 'gate', label: '게이트', def: 0.6, min: 0.05, max: 1 },
      { id: 'octaves', label: '옥타브 범위', def: 1, min: 1, max: 3, int: true },
    ] },
  { type: 'chord', label: '코드 배치', role: 'note', tier: 'v1B', ref: 'Bitwig Multi-note',
    does: '들어온 음마다 상대 음정(반음)을 더해 화음으로. 0이 아닌 칸만 더함. 바이패스하면 그대로 통과',
    params: [
      { id: 'i1', label: '음 2', def: 4, min: -24, max: 24, int: true }, { id: 'i2', label: '음 3', def: 7, min: -24, max: 24, int: true },
      { id: 'i3', label: '음 4', def: 0, min: -24, max: 24, int: true }, { id: 'velScale', label: '더한 음 세기', def: 0.85, min: 0, max: 1 },
    ] },
  { type: 'scale', label: '스케일 맞춤', role: 'note', tier: 'v1B', ref: 'Chassis gamme · Bitwig 음정 도구',
    does: '12음 기준. 음을 고른 스케일 음으로 옮김(가장 가까움 — 같은 거리면 아래 · 위로 · 아래로). 화음의 음마다 따로. 바이패스하면 그대로 통과',
    params: [
      { id: 'root', label: '으뜸음', def: 0, min: 0, max: 11, choices: ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'] },
      { id: 'scale', label: '스케일', def: 0, min: 0, max: 7, choices: ['장조', '자연단조', '도리안', '프리지안', '리디안', '믹솔리디안', '장5음', '단5음'] },
      { id: 'dir', label: '맞추는 방향', def: 0, min: 0, max: 2, choices: ['가장 가까운', '위로', '아래로'] },
    ] },
  { type: 'clock', label: '클록 나누기·곱하기', role: 'note', tier: 'v1B', ref: 'Bitwig Grid Clock Divide·Gate Repeat',
    does: '나누기 N = 마스터 박 0에 맞춘 트랙 스텝 번호가 N의 배수인 타격만 통과. 곱하기 M = 한 타격을 그 스텝 안에서 M번 고르게(게이트 반복). 바이패스하면 그대로 통과',
    params: [
      { id: 'div', label: '나누기', def: 1, min: 1, max: 16, int: true }, { id: 'mult', label: '곱하기', def: 1, min: 1, max: 8, int: true },
      { id: 'width', label: '펄스 폭', def: 0.5, min: 0.05, max: 1 },
    ] },
  // ---------------- 조절 신호 v1A
  { type: 'lfo', label: 'LFO', role: 'mod', tier: 'v1A', ref: 'Bitwig LFO · Chassis qmod', targets: true,
    does: '사인·삼각·사각·톱니. 박 동기(곡 위치에 맞춘 위상) 또는 Hz(오디오 시간). 단극 0~1/양극 -1~1. 음마다 위상 다시 시작은 선택. 바이패스하면 0',
    params: [
      { id: 'shape', label: '모양', def: 0, min: 0, max: 3, choices: ['사인', '삼각', '사각', '톱니'] },
      { id: 'sync', label: '박 동기', def: 1, min: 0, max: 1, choices: ['Hz', '박 동기'] },
      { id: 'rate', label: '박 분할', def: 2, min: 0, max: DIVS.length - 1, choices: DIVS },
      { id: 'hz', label: '빠르기', def: 2, min: 0.01, max: 40, unit: 'Hz', log: true },
      { id: 'phase', label: '위상', def: 0, min: 0, max: 1 },
      { id: 'polar', label: '극성', def: 1, min: 0, max: 1, choices: ['단극 0~1', '양극 -1~1'] },
      { id: 'reset', label: '음마다 다시', def: 0, min: 0, max: 1, choices: ['안 함', '음마다'] },
      { id: 'slew', label: '부드럽게', def: 0, min: 0, max: 1, unit: 's' },
    ] },
  { type: 'env', label: 'AD / ADSR', role: 'mod', tier: 'v1A', ref: 'Bitwig Grid AD·ADSR', targets: true,
    does: 'AD는 음 시작(트리거)으로, ADSR은 음이 눌린 동안(게이트). 출력 0~1. 다시 칠 때는 지금 값에서 다시 오름(0으로 튀지 않음). 바이패스하면 0',
    params: [{ id: 'mode', label: '방식', def: 0, min: 0, max: 1, choices: ['AD(트리거)', 'ADSR(게이트)'] }, ...adsr(0.002, 0.3, 0.5, 0.3)] },
  // ---------------- 조절 신호 v1B
  { type: 'sh', label: '샘플 앤 홀드·랜덤', role: 'mod', tier: 'v1B', ref: 'Chassis atelier · Bitwig Random', targets: true,
    does: '음 시작마다 시드 난수(작품 시드·트랙·스텝·회차) 또는 같은 트랙 첫 LFO의 그 순간 값을 붙잡음. 시크·다시 열기에서 같은 값. 바이패스하면 0',
    params: [
      { id: 'mode', label: '방식', def: 0, min: 0, max: 1, choices: ['시드 난수', 'LFO 붙잡기'] },
      { id: 'lo', label: '아래', def: 0, min: -1, max: 1 }, { id: 'hi', label: '위', def: 1, min: -1, max: 1 },
      { id: 'slew', label: '부드럽게', def: 0, min: 0, max: 1, unit: 's' },
    ] },
  { type: 'follower', label: '엔벨로프 팔로워', role: 'mod', tier: 'v1B', ref: 'Chassis sillage · Bitwig Audio Sidechain', targets: true, source: true,
    does: '고른 트랙 소리의 세기(피크, 한 블록 늦음)를 0~1 조절값으로 — 사이드체인 덕킹. 문턱 넘으면 게이트 1. 바이패스하면 0',
    params: [
      { id: 'attack', label: '어택', def: 0.005, min: 0.0005, max: 1, unit: 's', log: true },
      { id: 'release', label: '릴리즈', def: 0.15, min: 0.001, max: 4, unit: 's', log: true },
      { id: 'threshold', label: '문턱', def: 0.1, min: 0, max: 1 },
      { id: 'mode', label: '출력', def: 0, min: 0, max: 1, choices: ['엔벨로프', '게이트'] },
      { id: 'gain', label: '입력 키움', def: 2, min: 0, max: 8 },
    ] },
  // ---------------- 소리 효과
  { type: 'filter', label: '필터', role: 'fx', tier: 'v1A', ref: 'Bitwig Grid SVF 계열(TPT 상태 변수 필터 — 일반 기법)',
    does: '저역·고역·대역 통과. 주파수는 로그 눈금, 샘플레이트·상한에서 안정(TPT SVF). 바이패스하면 입력 통과',
    params: [
      { id: 'mode', label: '모드', def: 0, min: 0, max: 2, choices: ['저역 통과', '고역 통과', '대역 통과'] },
      { id: 'cutoff', label: '주파수', def: 2000, min: 20, max: 20000, unit: 'Hz', log: true },
      { id: 'q', label: '공진', def: 0.707, min: 0.5, max: 20, log: true },
    ] },
  { type: 'vca', label: 'VCA·레벨', role: 'fx', tier: 'v1B', ref: 'Chassis vanne · Bitwig Grid',
    does: '레벨 곱하기(조절 신호를 받아 덕킹·트레몰로). 바이패스하면 입력 통과',
    params: [{ id: 'level', label: '레벨', def: 1, min: 0, max: 2 }, { id: 'slew', label: '부드럽게', def: 0.005, min: 0, max: 0.5, unit: 's' }] },
  { type: 'drive', label: '드라이브·클리퍼', role: 'fx', tier: 'v1B', ref: 'Chassis pli · Bitwig distortion 계열',
    does: 'tanh 부드러운 포화 또는 단단한 클립. 앨리어싱 줄이기: 1차 ADAA(원시함수 방식, 약 0.5샘플 지연) + 오버샘플링 1×·2×·4×(다상 반대역 IIR — 룩어헤드 0, 낮은 주파수 군지연 ADAA 포함 1×0.5·2×≈3.3·4×≈4.4샘플; 섞기의 건조 신호도 같은 필터 사슬을 지나 위상이 맞음). 알려진 한계: ADAA는 작은 신호의 높은 음을 조금 줄임(2× 15kHz −1.1dB). "예전 방식" = ADAA 끔·1×(바뀌기 전 소리 비트 그대로). 바이패스하면 입력 통과',
    params: [
      { id: 'drive', label: '드라이브', def: 12, min: 0, max: 48, unit: 'dB' }, { id: 'mode', label: '방식', def: 0, min: 0, max: 1, choices: ['부드럽게', '단단하게'] },
      { id: 'mix', label: '섞기', def: 1, min: 0, max: 1 }, { id: 'out', label: '출력', def: -6, min: -24, max: 6, unit: 'dB' },
      { id: 'aa', label: 'ADAA', def: 1, min: 0, max: 1, choices: ['끔(예전)', '켬'] }, { id: 'os', label: '오버샘플링', def: 1, min: 0, max: 2, choices: ['1×', '2×', '4×'] },
    ] },
  { type: 'delay', label: '딜레이', role: 'fx', tier: 'v1B', ref: 'Bitwig Delay+ · Chassis ruban(타이밍·톤 역할)',
    does: '박 분할 또는 ms. 피드백(0.95 상한)·반복 필터·핑퐁. 시간을 바꾸면 크로스페이드. 바이패스하면 입력 통과(꼬리는 그대로 끝까지 — 뮤트와 다름)',
    params: [
      { id: 'useMs', label: '시간 단위', def: 0, min: 0, max: 1, choices: ['박 분할', 'ms'] },
      { id: 'rate', label: '박 분할', def: 7, min: 0, max: DIVS.length - 1, choices: DIVS },
      { id: 'ms', label: '시간(ms)', def: 250, min: 1, max: 2000, unit: 'ms', log: true },
      { id: 'feedback', label: '피드백', def: 0.4, min: 0, max: 0.95 },
      { id: 'tone', label: '반복 필터', def: 6000, min: 200, max: 20000, unit: 'Hz', log: true },
      { id: 'pingpong', label: '핑퐁', def: 0, min: 0, max: 1, choices: ['끔', '켬'] },
      { id: 'mix', label: '섞기', def: 0.35, min: 0, max: 1 },
    ] },
  { type: 'reverb', label: '리버브', role: 'fx', tier: 'v1B', ref: 'Chassis nef(초기 반사/잔향 분리) · FDN(일반 기법)',
    does: '초기 반사 탭 + 8선 피드백 지연망(하우스홀더 행렬, 이득 < 1이라 수렴). 바이패스하면 입력 통과(이미 들어간 꼬리는 끝까지 — 뮤트와 다름)',
    params: [
      { id: 'predelay', label: '프리딜레이', def: 0.02, min: 0, max: 0.2, unit: 's' }, { id: 'decay', label: '잔향 시간', def: 1.8, min: 0.1, max: 20, unit: 's', log: true },
      { id: 'damping', label: '고역 감쇠', def: 0.4, min: 0, max: 1 }, { id: 'mix', label: '섞기', def: 0.3, min: 0, max: 1 },
    ] },
]

const BY_TYPE = new Map(MODULES.map((m) => [m.type, m]))
export function moduleDef(type: string): ModuleDef | undefined { return BY_TYPE.get(type) }
export const MODULE_TYPES: readonly string[] = MODULES.map((m) => m.type)

/** 체인 순서 규칙: note → inst(0~1개) → fx. mod는 순서와 상관없이 체인 어디에나(신호 흐름이 아니라 값 보내기) */
export const ROLE_ORDER: Record<ModuleRole, number> = { note: 0, inst: 1, fx: 2, mod: 3 }

/** 값을 0~1 막대 위치로(화면·조절 매핑이 같은 식 — 엔진은 같은 식을 music-dsp.ts에 따로 가짐, 시험이 같은지 봄) */
export function toUnit(p: ModuleParamDef, v: number): number {
  if (p.max === p.min) return 0
  if (p.log && p.min > 0) return Math.log(v / p.min) / Math.log(p.max / p.min)
  return (v - p.min) / (p.max - p.min)
}
export function fromUnit(p: ModuleParamDef, u: number): number {
  const x = Math.min(1, Math.max(0, u))
  let v = p.log && p.min > 0 ? p.min * Math.pow(p.max / p.min, x) : p.min + x * (p.max - p.min)
  if (p.int || p.choices) v = Math.round(v)
  return Math.min(p.max, Math.max(p.min, v))
}
export function clampParam(p: ModuleParamDef, v: number): number {
  let x = Math.min(p.max, Math.max(p.min, v))
  if (p.int || p.choices) x = Math.round(x)
  return x
}
