/** 음악 랙 모듈 정의 — 묶음 D(corde · crible · essaim · trame · clavier). 모양·약속은 music-rack-defs.ts 머리말 그대로 */
import type { RackModuleDef, RackParamDef, RackPortDef } from './music-rack-defs.ts'

const range = (n: number) => Array.from({ length: n }, (_, i) => i + 1)
const per = <T>(n: number, f: (k: number) => T[]): T[] => range(n).flatMap(f)
const p = (id: string, label: string, def: number, min: number, max: number, extra: Partial<RackParamDef> = {}): RackParamDef => ({ id, label, def, min, max, ...extra })
const port = (id: string, label: string, kind: RackPortDef['kind'], extra: Partial<RackPortDef> = {}): RackPortDef => ({ id, label, kind, ...extra })

export const CORDE_LANDS = ['double well', 'single well', 'ramp', 'comb', 'cliff', 'twin peaks'] as const
export const CORDE_ENERGY = ['packet', 'pair', 'noise'] as const
export const CORDE_MOTION = ['breathe', 'sway', 'tilt', 'wobble', 'pulse', 'still'] as const
export const CORDE_READ = ['rectified', 'real', 'imag'] as const
export const CORDE_FILTER = ['off', 'lp', 'bp', 'hp'] as const
export const CRIBLE_SCALES = ['chromatic', 'minor', 'major', 'pentatonic', 'harmonic', 'fifths'] as const
export const CRIBLE_CARRIER = ['self', 'ext', 'tone'] as const
/** 우리가 만든 프리셋 10개(매뉴얼 이름: flat·lowpass·highpass·bandpass·notch·comb·ring·scoop·vowel·swarm — 마디 값은 추정) */
export const ESSAIM_PRESETS = ['flat', 'lowpass', 'highpass', 'bandpass', 'notch', 'comb', 'ring', 'scoop', 'vowel', 'swarm'] as const
export const TRAME_MODES = ['thru', 'shift', 'rotate', 'twist', 'mirror', 'bandpass', 'spread', 'compress', 'corrupt', 'lofi', 'stretch', 'scatter', 'cascade', 'smear', 'reverb', 'freeze'] as const
export const TRAME_SIZES = ['snap', 'edge', 'near', 'even', 'wide', 'bloom', 'wash'] as const
export const CLAVIER_CHORDS = ['maj', 'min', '7th', 'maj7', 'min7', 'sus4', 'power'] as const
export const CLAVIER_ARP = ['up', 'down', 'up-dn', 'dn-up', 'random', 'order', 'converge', 'diverge', 'chord'] as const
export const CLAVIER_RATES = ['1/1', '1/2', '1/2t', '1/4', '1/4t', '1/8', '1/8t', '1/16', '1/16t', '1/32', '1/32t', '1/64', '3/16', '3/8', '1/1t'] as const

export const DEFS_D: RackModuleDef[] = [
  {
    type: 'corde', ref: 'corde', label: '파동 마당 신스', group: '음원·샘플', row: 1, hp: 16, status: 'partial',
    does: '두 파동 마당(64칸 복소 장 — 지형 위 파동 묶음을 슈뢰딩거식으로 1초에 240번 진화)의 모양을 그대로 파형으로 읽는 신스. 지형·깊이·뒤틀림·모션(XY = 빠르기·깊이)·짝짓기가 마당을 바꾸고, 그 바뀐 모양이 다음 파형이 됨(고정 표 아님). 왼쪽 출력 = 마당 1, 오른쪽 = 마당 2. 보이스마다 위상·엔벨로프(attack·release)·필터·clip.',
    src: '매뉴얼 corde: 지형 6(기본 double well) · relief 기본 반 조금 넘음(0이면 평평) · warp 양쪽(가운데) · energy 3모드(다음 re-seed 때) · size 약 1/5 · throw 가운데 조금 오른쪽(가운데면 멈춘 채 시작) · motion 6(기본 breathe) · XY 가로 = 빠르기(제곱)·세로 = 깊이(가운데) · re-seed 끔(바닥) 위로 30초..1/60초 주기 · dir 앞/뒤(뒤 = 진화를 되돌림) · couple 약 1/4 · spread 약 1/5 · 읽기 3(기본 rectified) · smooth·pinch 0 · 음높이 기본 C2 · 필터 끔/lp/bp/hp · clip 0..200%(기본 100%) · 게이트 메뉴(켜면 게이트가 re-seed) · sidechain이 지형을 누름 · 두 마당 240스텝/초 · 출력 왼·오 = 마당 하나씩. 추정: 지형 6개의 모양·이름(double well 말고는 우리 것), 진화식(Visscher 엇갈림 적분 · 칸 64 · 스텝당 4회 × 빠르기), energy 3모드 모양, 모션 6개 식, binaural 5모드는 spread(두 마당 throw 차이)로만, 읽기 smooth/pinch 식, attack 기본 5ms · release 0.4s',
    params: [
      p('land', 'landscape', 0, 0, 5, { int: true, choices: CORDE_LANDS }), p('relief', 'relief', 0.55, 0, 1), p('warp', 'warp', 0, -1, 1),
      p('energy', 'energy', 0, 0, 2, { int: true, choices: CORDE_ENERGY }), p('size', 'size', 0.2, 0.02, 1), p('throw', 'throw', 0.12, -1, 1),
      p('motion', 'motion', 0, 0, 5, { int: true, choices: CORDE_MOTION }), p('mx', 'speed', 0.5, 0, 1), p('my', 'depth', 0.5, 0, 1),
      p('reseed', 're-seed', 0, 0, 1), p('dir', 'dir', 0, 0, 1, { int: true, choices: ['fwd', 'rev'] }),
      p('couple', 'couple', 0.25, 0, 1), p('spread', 'spread', 0.2, 0, 1),
      p('read', 'readout', 0, 0, 2, { int: true, choices: CORDE_READ }), p('smooth', 'smooth', 0, 0, 1), p('pinch', 'pinch', 0, 0, 1),
      p('pitch', 'pitch', 65.406, 16, 2000, { unit: 'Hz', log: true }),
      p('ftype', 'filter', 0, 0, 3, { int: true, choices: CORDE_FILTER }), p('cut', 'cutoff', 2000, 20, 18000, { unit: 'Hz', log: true }), p('res', 'res', 0.2, 0, 0.95),
      p('clip', 'clip', 1, 0, 2), p('atk', 'attack', 0.005, 0.0005, 5, { unit: 's', log: true }), p('rel', 'release', 0.4, 0.001, 10, { unit: 's', log: true }),
      p('gseed', 'gate re-seed', 0, 0, 1, { int: true, choices: ['off', 'on'] }),
    ],
    ins: [port('vo', 'v/o', 'pitch', { bus: 'pitch' }), port('gate', 'gate', 'gate', { bus: 'gate' }), port('side', 'side', 'audio'), port('mxcv', 'speed', 'cv'), port('mycv', 'depth', 'cv')],
    outs: [port('l', 'L', 'audio'), port('r', 'R', 'audio'), port('out', 'out', 'audio', { stereo: true })],
  },
  {
    type: 'crible', ref: 'crible', label: '체 보코더', group: '오디오 효과', row: 1, hp: 12, status: 'partial',
    does: '필터뱅크 보코더 · 조성 체. 분석 신호(입력)의 대역마다 세기를 읽어(depth = 그 세기에 거는 거듭제곱 — 0이면 평평한 필터뱅크, 100% 보코더, 200% 제곱) 캐리어의 같은 대역에 곱함. 대역은 log(옥타브에 고르게) 또는 scale(조성 음 위에). 캐리어 self(입력 그대로)·ext(캐리어 단자)·tone(조성 뿌리 톱니, 가운데 C 두 옥타브 아래). formant가 캐리어 대역을 위아래로.',
    src: '매뉴얼 crible: bands 1..64 · placement log/scale(scale이면 범위 안 조성 음 수까지) · span 낮/높 한계 · width 0.25..4반음(기본 1, cv 10V = 전체) · ring 0..100%(기본 0, 대역을 4배까지 좁힘) · depth 0 = 평평한 필터뱅크 · 100% 보코더 · 200% 제곱 · attack/release 공통(긴 release 600ms) · sens −12..+12dB(0) · gate 끔 또는 −48..0dB(문턱 12dB 아래면 닫힘) · mix 0..100%(cv 10V = 전체) · formant ±2옥 · key 크로매틱 또는 12뿌리 × 5(minor·major·pentatonic·harmonic·fifths), 기본 C minor, key 입력 1V/oct · carrier self(기본)·ext·tone · unvoiced(캐리어에 잡음, 0). 추정: span 기본 80Hz..8kHz, 대역 수 기본 16, attack 기본 5ms · release 120ms, gate 값 −60 = 끔으로 표현, 대역 필터 = 2차 SVF 대역통과, fifths 스케일 = 뿌리·5도',
    params: [
      p('bands', 'bands', 16, 1, 64, { int: true }), p('place', 'placement', 0, 0, 1, { int: true, choices: ['log', 'scale'] }), p('lo', 'span lo', 80, 20, 2000, { unit: 'Hz', log: true }), p('hi', 'span hi', 8000, 200, 18000, { unit: 'Hz', log: true }),
      p('width', 'width', 1, 0.25, 4, { unit: 'st' }), p('ring', 'ring', 0, 0, 1), p('depth', 'depth', 1, 0, 2),
      p('atk', 'attack', 5, 0.1, 200, { unit: 'ms', log: true }), p('rel', 'release', 120, 1, 600, { unit: 'ms', log: true }), p('sens', 'sens', 0, -12, 12, { unit: 'dB' }), p('gate', 'gate', -60, -60, 0, { unit: 'dB' }),
      p('mix', 'mix', 1, 0, 1), p('formant', 'formant', 0, -2, 2, { unit: 'oct' }), p('root', 'root', 0, 0, 11, { int: true }), p('scale', 'scale', 1, 0, 5, { int: true, choices: CRIBLE_SCALES }),
      p('car', 'carrier', 0, 0, 2, { int: true, choices: CRIBLE_CARRIER }), p('unv', 'unvoiced', 0, 0, 1),
    ],
    ins: [port('in', 'in', 'audio', { stereo: true }), port('car', 'carrier', 'audio', { stereo: true }), port('key', 'key', 'pitch'), port('wcv', 'width', 'cv'), port('mixcv', 'mix', 'cv'), port('fcv', 'formant', 'cv')],
    outs: [port('out', 'out', 'audio', { stereo: true })],
  },
  {
    type: 'essaim', ref: 'essaim', label: '공진 무리', group: '오디오 효과', row: 1, hp: 12, status: 'partial',
    does: '봉우리 필터 마디 7개(+ rake가 더하는 25개, 직렬 최대 32)를 한 무리로 움직임. 상태 a·b(프리셋 10개 중 둘)를 morph로 섞고, shift(±2옥)·pinch(공진)·spread(간격)·scale(7마디 이득 배율)·rake(배음 쪽으로 간격을 굽히고 마디 추가)·tilt(한쪽 20dB)·bite(이득 약 2.5배)로 무리 전체를 바꿈.',
    src: '매뉴얼 essaim: 마디 7 + rake 25(직렬 봉우리 32) · morph 0..100%(a↔b, cv 10V = 전체, 프리셋을 넣으면 100%) · 프리셋 이름 10 · shift ±2옥(가운데) · pinch 위로 더 멂 · spread 아래로 더 멂 · scale 쉼 1 · rake(배음열 쪽 + 마디 25까지) · tilt 20dB까지 한쪽 · bite 약 2.5배(바깥 종이 선반으로) · tooth 0..100 · stretch ±15% · teeth 18dB까지 · 매크로 cv 단자. 추정: 프리셋 10개의 마디 값(우리가 정함), a/b를 프리셋 고르기로 표현, pinch −1..1 → Q × 4^pinch, spread −1..1 → 간격 × 2^spread, rake 기본 음 = 첫 마디 주파수, bite의 선반 바꿈·tooth·stretch·teeth·여덟째 매크로는 미구현',
    params: [
      p('pa', 'state a', 3, 0, 9, { int: true, choices: ESSAIM_PRESETS }), p('pb', 'state b', 8, 0, 9, { int: true, choices: ESSAIM_PRESETS }), p('morph', 'morph', 1, 0, 1),
      p('shift', 'shift', 0, -2, 2, { unit: 'oct' }), p('pinch', 'pinch', 0, -1, 1), p('spread', 'spread', 0, -1, 1), p('scale', 'scale', 1, 0, 2),
      p('rake', 'rake', 0, 0, 1), p('tilt', 'tilt', 0, 0, 20, { unit: 'dB' }), p('bite', 'bite', 0, 0, 1), p('mix', 'mix', 1, 0, 1),
    ],
    ins: [port('in', 'in', 'audio', { stereo: true }), port('mcv', 'morph', 'cv'), port('scv', 'shift', 'pitch'), port('rcv', 'rake', 'cv')],
    outs: [port('out', 'out', 'audio', { stereo: true })],
  },
  {
    type: 'trame', ref: 'trame', label: '스펙트럼 베틀', group: '오디오 효과', row: 2, hp: 10, status: 'partial',
    does: '한 STFT 위에서 스펙트럼 효과 16개 중 하나. 고리 셋(0..1)의 뜻은 효과마다 바뀜(이름·단위가 화면에 바뀌어 보임). 구현: thru · shift · rotate · mirror · bandpass · corrupt · lofi · smear · freeze — 나머지 7(twist·spread·compress·stretch·scatter·cascade·reverb)은 지금 thru처럼 지나감(partial). 지연 = FFT 크기 프레임.',
    src: '매뉴얼 trame: 효과 16(thru · movers shift·rotate · band twist·mirror·bandpass · frame spread·compress·corrupt·lofi · memory stretch·scatter·cascade·smear·reverb·freeze) · 고리 3개 0..1(효과가 단위를 고름 — Hz·옥타브·초·ms·배율·부호·%), 고리마다 cv 단자 · 대역 효과 freq 40Hz..8kHz 지수, width 1/4옥..6옥 · FFT 크기 7단(snap·edge·near·even(기본)·wide·bloom·wash), wash가 가장 커서 8192점 약 170ms · overlap 2/4/8. 추정: 다른 크기의 점 수(128·256·512·1024·2048·4096·8192), overlap 기본 4, 효과마다 고리 뜻(아래 주석 표), 9개만 구현',
    params: [
      p('mode', 'effect', 0, 0, 15, { int: true, choices: TRAME_MODES }), p('r1', 'ring 1', 0.5, 0, 1), p('r2', 'ring 2', 0.5, 0, 1), p('r3', 'ring 3', 0.5, 0, 1),
      p('size', 'fft', 3, 0, 6, { int: true, choices: TRAME_SIZES }), p('ovl', 'overlap', 1, 0, 2, { int: true, choices: ['2', '4', '8'] }), p('mix', 'mix', 1, 0, 1),
    ],
    ins: [port('in', 'in', 'audio', { stereo: true }), port('c1', 'ring 1', 'cv'), port('c2', 'ring 2', 'cv'), port('c3', 'ring 3', 'cv'), port('frz', 'freeze', 'gate')],
    outs: [port('out', 'out', 'audio', { stereo: true })],
  },
  {
    type: 'clavier', ref: 'clavier', label: '화음·아르페지오 건반', group: '시퀀싱·입력', row: 0, hp: 10, status: 'partial',
    does: '들어온 노트(게이트·피치 — 비어 있으면 노트 버스)를 화음(형·spread·strum·세기 차)으로 넓히거나 아르페지오(9모드·속도 15·옥타브·게이트·스윙·hold)로 굴려 다성 gate·v/o·vel로 냄. 보이스 배정 = 가장 오래 쉰 보이스(rotate).',
    src: '매뉴얼 clavier: arp on/off · hold · mode up-dn · rate 16분 · octaves 2 · gate 반 조금 넘음 · swing 약 60%(반을 넘으면 둘째 스텝마다 늦춤) · 화음(arp 끔) 형 7th · spread 1옥(더한 음을 위아래 2옥까지) · strum 약 30ms · velocity 높음 · out poly · poly 4(1..16, 줄이면 넘친 게이트는 바로 닫힘) · 화음 음 5개까지 · arp 9모드 · rate 15단 · out 모양 중 rotate = 가장 오래 쉰 보이스. 추정: 화음 형 목록 7개, spread 식(12 = 붙은 배치, 24면 둘째·넷째 음을 한 옥 위, 0이면 한 옥 아래), arp 모드 중 up·down·up-dn·dn-up·random·order·converge·diverge·chord 순서 식, rate 15단 목록, poly 상한 8(우리 엔진 채널 상한), 건반·페이지·phrase·quant·마이크 경로는 미구현',
    params: [
      p('arp', 'arp', 0, 0, 1, { int: true, choices: ['off', 'on'] }), p('hold', 'hold', 0, 0, 1, { int: true, choices: ['off', 'on'] }),
      p('amode', 'arp mode', 2, 0, 8, { int: true, choices: CLAVIER_ARP }), p('rate', 'rate', 7, 0, 14, { int: true, choices: CLAVIER_RATES }), p('oct', 'octaves', 2, 1, 4, { int: true }),
      p('agate', 'gate', 0.55, 0.05, 1), p('swing', 'swing', 0.6, 0.5, 0.75),
      p('chord', 'chord', 2, 0, 6, { int: true, choices: CLAVIER_CHORDS }), p('spread', 'spread', 12, -24, 24, { unit: 'st', int: true }), p('strum', 'strum', 30, 0, 500, { unit: 'ms' }), p('cvel', 'chord vel', 0, -1, 1),
      p('poly', 'poly', 4, 1, 8, { int: true }),
    ],
    ins: [port('vo', 'v/o', 'pitch', { bus: 'pitch' }), port('gate', 'gate', 'gate', { bus: 'gate' }), port('vel', 'vel', 'cv', { bus: 'vel' })],
    outs: [port('gate', 'gate', 'gate'), port('vo', 'v/o', 'pitch'), port('vel', 'vel', 'cv')],
  },
]
void per
