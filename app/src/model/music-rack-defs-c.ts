/** 음악 랙 모듈 정의 — 묶음 C(34개 대응표 순서로 넓힘). 모양·약속은 music-rack-defs.ts 머리말 그대로 */
import type { RackModuleDef, RackParamDef, RackPortDef } from './music-rack-defs.ts'

const range = (n: number) => Array.from({ length: n }, (_, i) => i + 1)
const per = <T>(n: number, f: (k: number) => T[]): T[] => range(n).flatMap(f)

export const VOLET_RES = ['1/4', '1/8', '1/8t', '1/16', '1/16t', '1/32'] as const
export const ATELIER_VERBS = ['and', 'or', 'xor', 'nnd', 'nor', 'xnr', 'sum', 'rng', 'cmp', 'xfd', 'cn%', 's+h', 'sft', 'r+f'] as const
export const ATELIER_RATIOS = ['×4', '×2', '×1', '÷2', '÷3', '÷4', '÷6', '÷8', '÷16'] as const
/** 우리 이름으로 고른 15 프리셋(매뉴얼: chromatic · 7 모드 · harmonic/melodic minor · 펜타토닉 2 · blues · whole tone · 8음 diminished) + custom */
export const GAMME_SCALES = ['chromatic', 'ionian', 'dorian', 'phrygian', 'lydian', 'mixolydian', 'aeolian', 'locrian', 'harmonic minor', 'melodic minor', 'major pent', 'minor pent', 'blues', 'whole tone', 'diminished', 'custom'] as const
export const QMODP_MODES = ['smo', 'lfo', 's+h', 'trg', 'gat', 'tsh'] as const
export const QMODP_WAVES = ['sine', 'tri', 'square', 'saw up', 'saw down', 'peaks', 'valleys'] as const

/** volet 채널 기본 패턴(32비트 마스크 — 우리가 만든 것, 추정) */
const VOLET_PAT = [0x11111111, 0x24924924, 0x55555555, 0x80808080, 0x0f0f0f0f, 0x33333333, 0x01010101, 0xaaaaaaaa]

/** quatre 기본 곡선(매크로마다 레인 4 × 점 8 — 매뉴얼 기본 지도 설명을 우리 수로 옮긴 추정) */
const QUATRE_DEF = (m: number, l: number, j: number): number => {
  const x = j / 7
  if (m === 1) return Math.max(0, 1 - Math.abs(x - l / 3) * 3) // 네 방향 훑기(봉우리가 차례로)
  if (m === 2) return l === 1 ? x : l === 2 ? 1 - x : l === 3 ? (x > 0.4 ? 1 : x / 0.4) : (x < 0.6 ? 0.5 : 1) // 겹치는 경사·선반
  if (m === 3) return x >= l / 4 - 0.25 && x < l / 4 ? 1 : 0 // 딱딱한 게이트 4
  return l === 1 ? 1 - x : l === 2 ? (Math.abs(x - 0.3) < 0.15 || Math.abs(x - 0.75) < 0.12 ? 1 : 0) : l === 3 ? x : 0.6 // 내림 · 섬 둘 · 오름 · 평평한 선반
}

const p = (id: string, label: string, def: number, min: number, max: number, extra: Partial<RackParamDef> = {}): RackParamDef => ({ id, label, def, min, max, ...extra })
const port = (id: string, label: string, kind: RackPortDef['kind'], extra: Partial<RackPortDef> = {}): RackPortDef => ({ id, label, kind, ...extra })

export const DEFS_C: RackModuleDef[] = [
  {
    type: 'volet', ref: 'volet', label: '여덟 게이트 링', group: '시퀀싱·입력', row: 1, hp: 12, status: 'partial',
    does: '채널 8개가 같은 시간(트랜스포트 박)에서 각자 길이(4..32)·분할(1/4..1/32)·이동(shift)·패턴으로 돎. 켠 스텝마다 엔벨로프(att·dec·sus·rel = 스텝 길이의 몫)를 레인 출력(0..10V)과 게이트(0/10V)로 내고, 채널 입력 오디오에 그 엔벨로프를 곱해 채널 출력으로(audio gate). mix(깊이)·inv(뒤집기)·slew(초)·곡선(지수/직선). master amount 입력이 mix에 곱해짐.',
    src: '매뉴얼 volet: 채널 8 · steps 4..32(32 저장) · res 6값(1/4·1/8·1/8t·1/16·1/16t·1/32, 기본 1/32) · att 0 · dec 67% · sus 100% · rel 0(스텝의 몫, att+dec>100%면 줄임) · slew(초) · shift(제 길이에서 감음) · mix · inv(기본 끔) · 지수 곡선 기본/직선 · 채널별 입출력·레인·게이트·master amount 단자. 길이 기본 16·패턴·slew 범위 0..1s는 추정 · smoothing·rotation·depth·output mode·poly audio는 미구현(rotation은 shift로)',
    params: per(8, (k) => [
      p(`pt${k}`, `pattern ${k}`, VOLET_PAT[k - 1]!, 0, 4294967295, { int: true }), p(`ln${k}`, `steps ${k}`, 16, 4, 32, { int: true }), p(`rs${k}`, `res ${k}`, 5, 0, 5, { int: true, choices: VOLET_RES }),
      p(`sh${k}`, `shift ${k}`, 0, 0, 31, { int: true }), p(`at${k}`, `att ${k}`, 0, 0, 1), p(`dc${k}`, `dec ${k}`, 0.67, 0, 1), p(`su${k}`, `sus ${k}`, 1, 0, 1), p(`rl${k}`, `rel ${k}`, 0, 0, 1),
      p(`sw${k}`, `slew ${k}`, 0, 0, 1, { unit: 's' }), p(`mx${k}`, `mix ${k}`, 1, 0, 1), p(`iv${k}`, `inv ${k}`, 0, 0, 1, { int: true, choices: ['off', 'on'] }), p(`cu${k}`, `curve ${k}`, 0, 0, 1, { int: true, choices: ['exp', 'lin'] }),
    ]),
    ins: [...per(8, (k) => [port(`in${k}`, `in ${k}`, 'audio', { stereo: true })]), port('amt', 'amount', 'cv')],
    outs: [...per(8, (k) => [port(`ln${k}`, `lane ${k}`, 'cv'), port(`gt${k}`, `gate ${k}`, 'gate'), port(`o${k}`, `out ${k}`, 'audio', { stereo: true })])],
  },
  {
    type: 'grille', ref: 'grille', label: 'XY 드럼 지도', group: '시퀀싱·입력', row: 2, hp: 10, status: 'partial',
    does: '레인 넷(킥·스네어·햇·보조)이 XY 지도 위 네 모서리 패턴(우리가 만든 16스텝 세기 표) 사이를 섞은 패턴을 읽음. density(문턱) · length · break(마디마다 지도를 벗어나 일부를 다시 씀) · ratchet(낮으면 뒤 빈 칸 채움, 높으면 반 스텝 두 번째 타) · chaos(뒤집기) · fill(게이트 또는 4마디마다) · turing(같은 씨앗 다시 쓸 확률). 클록 입력이 없으면 트랜스포트 16분을 따름. 레인마다 트리거·세기 출력(fracas 트리거에 바로).',
    src: '매뉴얼 grille: 레인 4(kick·snare·hat·aux) · x/y 지도 · density = 레인 문턱(최대 = 세기 있는 칸 전부 · 0 = 최대 세기만) · length 기본 32 · brk 0 시작(마디마다 확률, 벗어난 동안 약 3/10 다시 씀) · ratchet(낮음: 타 뒤 빈 칸을 낮은 세기로 · 높음: 반 스텝 3/4 세기 두 번째 타) · chaos(최대 약 1/5 뒤집음) · fill(evry 4마디 · chc · dur · amt) · turing(같은 씨앗 재사용 확률, 창 1마디) · clk 단자 · 씨앗 하나가 창 안 모든 결정. 상용 뱅크(7개 × 5×5 패턴)는 복제 금지 → 우리 표 4모서리 16스텝(추정) · humanise·뱅크·dur·chc 미구현',
    params: [
      p('x', 'x', 0.5, 0, 1), p('y', 'y', 0.5, 0, 1),
      ...per(4, (k) => [p(`dn${k}`, `density ${k}`, [0.9, 0.6, 0.9, 0.35][k - 1]!, 0, 1), p(`ln${k}`, `length ${k}`, 16, 1, 32, { int: true }), p(`bk${k}`, `break ${k}`, 0, 0, 1), p(`rt${k}`, `ratchet ${k}`, 0, 0, 1)]),
      p('chaos', 'chaos', 0, 0, 1), p('fill', 'fill amt', 0, 0, 1), p('evry', 'fill every', 1, 0, 1, { int: true, choices: ['off', '4 bars'] }), p('turing', 'turing', 0, 0, 1),
    ],
    ins: [port('clk', 'clk', 'clock'), port('fill', 'fill', 'gate'), port('rst', 'reset', 'gate')],
    outs: per(4, (k) => [port(`tr${k}`, ['kick', 'snare', 'hat', 'aux'][k - 1]!, 'gate'), port(`vl${k}`, `vel ${k}`, 'cv')]),
  },
  {
    type: 'sillage', ref: 'sillage', label: '두 엔벨로프 팔로워', group: '오디오 효과', row: 1, hp: 6, status: 'implemented',
    does: '입력 둘(a·b)의 세기를 따라가는 엔벨로프(env, 0..10V)와 문턱을 넘으면 게이트(gate). 어택·릴리즈 따로, 문턱 dBFS(0dBFS = 10V)·히스테리시스, rms 검출, dc-coupled(켜면 게이트 입력으로 엔벨로프 생성기, 끄면 오래 잡은 게이트도 0으로 내려감).',
    src: '매뉴얼 sillage: atk 0.1..300ms 로그(기본 a 3 · b 20) · rel 1ms..2s · thr −60..0dBFS(기본 a −24 · b −30) · hysteresis(예 3) · rms detector · dB-linear · dc-coupled · 단자 in·env·gate. rel 기본 150ms·히스테리시스 범위 0..12dB·dc 끔일 때 5Hz 직류 막기는 추정 · dB-linear 미구현',
    params: ['a', 'b'].flatMap((c, i) => [p(`at${c}`, `atk ${c}`, [3, 20][i]!, 0.1, 300, { unit: 'ms', log: true }), p(`rl${c}`, `rel ${c}`, 150, 1, 2000, { unit: 'ms', log: true }), p(`th${c}`, `thr ${c}`, [-24, -30][i]!, -60, 0, { unit: 'dB' }), p(`hy${c}`, `hyst ${c}`, 3, 0, 12, { unit: 'dB' }), p(`rm${c}`, `rms ${c}`, 0, 0, 1, { int: true, choices: ['peak', 'rms'] }), p(`dc${c}`, `dc ${c}`, 0, 0, 1, { int: true, choices: ['off', 'on'] })]),
    ins: [port('ina', 'in a', 'audio'), port('inb', 'in b', 'audio')],
    outs: [port('ena', 'env a', 'cv'), port('gta', 'gate a', 'gate'), port('enb', 'env b', 'cv'), port('gtb', 'gate b', 'gate')],
  },
  {
    type: 'atelier', ref: 'atelier', label: '논리 작업대', group: '유틸리티·변조', row: 2, hp: 12, status: 'partial',
    does: '셀 8개 — a·b 입력에 동사(and·or·xor·nnd·nor·xnr·sum·rng·cmp·xfd·cn%·s+h·sft·r+f)와 숫자(cv 10V = 전체 폭)로 출력(−12..+12V로 자름). 버스 줄: 클록 입력(없으면 트랜스포트 박)의 배수·분주 출력 4개(기본 ÷8 ÷4 ÷2 ×2, ×4..÷16, 반 주기 게이트).',
    src: '매뉴얼 atelier: 셀 8 · a·b·verb 14·number(cmp·xfd·cn%·s+h·sft·r+f)·cv·out −12..+12V · and = 낮은 쪽 · or = 높은 쪽 · xor = 차 · nnd/nor/xnr = 10V − 그것 · s+h는 a가 없으면 −5..+5V 잡음 · cv는 숫자에 더함(10V = 전체) · 버스 줄 클록 4출력 ÷8·÷4·÷2·×2 · ×4..÷16 · 반 주기 게이트. 매뉴얼에 동작이 없는 것(추정): sum = a+b · rng = a(±5V)를 0..숫자×10V로 · cmp = a가 문턱(숫자 −10..+10V)을 넘으면 b 아니면 0 · xfd = a→b 섞기 · cn% = a 상승마다 숫자 확률로 b(없으면 10V)를 내보냄 · s+h = b 상승에 a를 잡음 · sft = b 상승마다 a를 1+숫자×7칸 밀기 레지스터로 · r+f = a의 오름·내림마다 숫자×100ms 게이트 · 박 기준 = 4분음표',
    params: [...per(8, (k) => [p(`vb${k}`, `verb ${k}`, k - 1, 0, 13, { int: true, choices: ATELIER_VERBS }), p(`nm${k}`, `num ${k}`, 0.5, 0, 1)]), ...per(4, (k) => [p(`dv${k}`, `clock ${k}`, [7, 5, 3, 1][k - 1]!, 0, 8, { int: true, choices: ATELIER_RATIOS })])],
    ins: [...per(8, (k) => [port(`a${k}`, `a ${k}`, 'cv'), port(`b${k}`, `b ${k}`, 'cv'), port(`cv${k}`, `cv ${k}`, 'cv')]), port('clk', 'clk', 'clock')],
    outs: [...per(8, (k) => [port(`o${k}`, `out ${k}`, 'cv')]), ...per(4, (k) => [port(`c${k}`, `clk ${k}`, 'clock')])],
  },
  {
    type: 'gamme', ref: 'gamme', label: '여덟 양자화', group: '유틸리티·변조', row: 2, hp: 8, status: 'partial',
    does: '피치(1V/옥) 레인 8개를 같은 조성(뿌리 12 · 스케일 15 + 사용자 12음)으로 가장 가까운 음에 맞춤. 레인마다 atn(−100..+100%) · off(양자화 전 반음) · oct(뒤에 ±4옥) · slw(미끄럼, 0.5ms 이하 끔) · 트리거 입력이 꽂히면 그때만 새로 잡음.',
    src: '매뉴얼 gamme: 8레인·8hp · root c..b · scale 15 프리셋 + custom · 바퀴로 음 켜고 끔 · atn −100..+100%(기본 +100%) · off 반음(양자화 전) · oct −4..+4(뒤) · slw 0..1초 미만(0.5ms 이하 끔) · 링크(조성 공유). 프리셋 이름·순서는 우리 것(매뉴얼이 일부만 이름) · 같은 거리면 아래 음 · 트리거 샘플 단자·custom 비트 표현은 추정 · 조성 버스 링크 미구현',
    params: [p('root', 'root', 0, 0, 11, { int: true, choices: ['c', 'c#', 'd', 'd#', 'e', 'f', 'f#', 'g', 'g#', 'a', 'a#', 'b'] }), p('sc', 'scale', 1, 0, 15, { int: true, choices: GAMME_SCALES }), p('mask', 'custom notes', 2741, 1, 4095, { int: true }),
      ...per(8, (k) => [p(`an${k}`, `atn ${k}`, 1, -1, 1), p(`of${k}`, `off ${k}`, 0, -12, 12, { unit: 'st' }), p(`oc${k}`, `oct ${k}`, 0, -4, 4, { int: true }), p(`sl${k}`, `slw ${k}`, 0, 0, 0.99, { unit: 's' })])],
    ins: per(8, (k) => [port(`in${k}`, `v/o ${k}`, 'pitch'), port(`tr${k}`, `trig ${k}`, 'gate')]),
    outs: per(8, (k) => [port(`o${k}`, `out ${k}`, 'pitch')]),
  },
  {
    type: 'qmodp', ref: 'qmod+', label: '열여섯 조절기+', group: '유틸리티·변조', row: 1, hp: 3, status: 'partial',
    does: 'qmod와 같은 6방식·파형·범위의 조절 신호 16개(2열 × 8). 혼자일 때: 전역 rate, stagger를 켜면 칸마다 앞 칸보다 느리게(spread만큼).',
    src: '매뉴얼 qmod+: 3hp 16출력 · 2열 × 8단자 · 열마다 방식 · qmod와 같은 6방식·범위 · stagger 켬/끔(메뉴) · spread(초기 0.100) · 각 칸이 앞 칸보다 느림 · 전역 rate 초기 4.5Hz · stagger 끄면 모두 전역 rate(배열 안 qmod가 있으면 그 행 배율 — 미구현). 느려지는 식 rate/(1+spread)^칸·칸 순서 a1..a8 b1..b8·범위는 열마다(칸마다 아님)는 추정',
    params: [p('rate', 'rate', 4.5, 0.0001, 1000, { unit: 'Hz', log: true }), p('stg', 'stagger', 1, 0, 1, { int: true, choices: ['off', 'on'] }), p('spr', 'spread', 0.1, 0, 1),
      p('ma', 'mode a', 0, 0, 5, { int: true, choices: QMODP_MODES }), p('mb', 'mode b', 0, 0, 5, { int: true, choices: QMODP_MODES }), p('wa', 'wave a', 0, 0, 6, { int: true, choices: QMODP_WAVES }), p('wb', 'wave b', 0, 0, 6, { int: true, choices: QMODP_WAVES }),
      p('alo', 'a lo', -5, -10, 10, { unit: 'V' }), p('ahi', 'a hi', 5, -10, 10, { unit: 'V' }), p('blo', 'b lo', -5, -10, 10, { unit: 'V' }), p('bhi', 'b hi', 5, -10, 10, { unit: 'V' })],
    ins: [port('trig', 'trig', 'gate')],
    outs: [...per(8, (k) => [port(`a${k}`, `a${k}`, 'cv')]), ...per(8, (k) => [port(`b${k}`, `b${k}`, 'cv')])],
  },
  {
    type: 'quatre', ref: 'quatre', label: '네 매크로 곡선', group: '유틸리티·변조', row: 2, hp: 10, status: 'partial',
    does: '매크로 4개(위치 0..1 + cv)마다 곡선 4개를 읽어 출력 16개(0..10V 또는 ±5V). 곡선은 50칸(칸 = 2%) — 칸 값은 점 8개를 이어 만듦. smooth = 1·3·5·7·9·11칸 평균.',
    src: '매뉴얼 quatre: 매크로 링 4(가운데 cv 단자) · 매크로마다 레인 4 × 50칸(2%) · 출력 16(매크로당 한 줄) · 0..10V 기본 / ±5V · smooth 6단(1·3·5·7·9·11칸) · 기본 지도(훑기·경사와 선반·게이트 4·내림/섬/오름/선반). 칸 50개 대신 곡선당 점 8개로 줄여 저장(추정 — 붓으로 칸 칠하기 미구현) · cv 10V = 전체 폭(추정)',
    params: [...per(4, (m) => [p(`m${m}`, `macro ${m}`, 0, 0, 1)]), p('sm', 'smooth', 0, 0, 5, { int: true, choices: ['1', '3', '5', '7', '9', '11'] }), p('rng', 'range', 0, 0, 1, { int: true, choices: ['0..10V', '±5V'] }),
      ...per(4, (m) => per(4, (l) => range(8).map((j) => p(`p${m}${l}_${j}`, `m${m} l${l} p${j}`, QUATRE_DEF(m, l, j - 1), 0, 1))).flat())],
    ins: per(4, (m) => [port(`cv${m}`, `cv ${m}`, 'cv')]),
    outs: per(4, (m) => per(4, (l) => [port(`o${m}${l}`, `${m}·${l}`, 'cv')]).flat()),
  },
  {
    type: 'envoi', ref: 'envoi', label: '공유 센드', group: '믹싱·출력', row: 2, hp: 5, status: 'partial',
    does: '채널 8개의 센드 양(0부터)으로 스테레오 센드 출력을 만들고, 리턴 입력을 리턴 레벨(가운데 = 1, 위 ≈ +6dB)로 채널 합에 더해 내보냄. chnl로 고른 채널의 센드를 cv가 움직임. 모든 변화 12ms 디클릭.',
    src: '매뉴얼 envoi: 8 send(모두 없음에서 시작, 12ms 디클릭) · tap post/pre · return level(가운데 1, 위 ≈ +6dB) · 단자 chnl·cv·send 출력 2·return 입력 2 · tresse 바로 오른쪽에서만 동작. 우리 랙: 독립 모듈(채널 입력 8 → send·out) — tresse 확장 연결 미구현이라 tap(pre/post)은 값만 저장(소리 차이 없음) · chnl은 값(1..8)으로 · out = 채널 합 + 리턴(추정)',
    params: [...per(8, (k) => [p(`s${k}`, `send ${k}`, 0, 0, 1)]), p('tap', 'tap', 0, 0, 1, { int: true, choices: ['post', 'pre'] }), p('ret', 'return', 0.5, 0, 1), p('ch', 'chnl', 1, 1, 8, { int: true })],
    ins: [...per(8, (k) => [port(`in${k}`, `ch ${k}`, 'audio', { stereo: true })]), port('ret', 'return', 'audio', { stereo: true }), port('cv', 'cv', 'cv')],
    outs: [port('send', 'send', 'audio', { stereo: true }), port('out', 'out', 'audio', { stereo: true })],
  },
]
