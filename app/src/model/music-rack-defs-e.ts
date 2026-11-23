/** 음악 랙 모듈 정의 — 묶음 E(brin · sortie · qmap · liasse · xarrange · bac). 모양·약속은 music-rack-defs.ts 머리말 그대로 */
import type { RackModuleDef, RackParamDef, RackPortDef } from './music-rack-defs.ts'

const range = (n: number) => Array.from({ length: n }, (_, i) => i + 1)
const per = <T>(n: number, f: (k: number) => T[]): T[] => range(n).flatMap(f)
const p = (id: string, label: string, def: number, min: number, max: number, extra: Partial<RackParamDef> = {}): RackParamDef => ({ id, label, def, min, max, ...extra })
const port = (id: string, label: string, kind: RackPortDef['kind'], extra: Partial<RackPortDef> = {}): RackPortDef => ({ id, label, kind, ...extra })

export const QMAP_SLOTS = 16
export const LIASSE_MEMBERS = 8
export const LIASSE_DIRS = ['up', 'down', 'pingpong', 'shuffle'] as const

export const DEFS_E: RackModuleDef[] = [
  {
    type: 'brin', ref: 'brin', label: '여덟 채널 스트립', group: '믹싱·출력', row: 2, hp: 10, status: 'partial',
    does: '채널 8개가 동시에: 고역 통과(처음엔 끔) → 로우 셸프 → 벨 → 하이 셸프 → 저역 통과(처음엔 끔) → 컴프레서(문턱·비율·어택·릴리즈, −12dB보다 낮은 문턱부터 메이크업) → 팬(±45°, 에너지 보존) → trim(±12dB, 마지막). 고른 채널은 편집 대상일 뿐(8채널이 다 동작).',
    src: '매뉴얼 brin: 8줄 사다리(GR 1px/dB 14dB까지 · 응답 45점) · EQ = 고역 통과(처음 끔, 40Hz 아래) · 로우 셸프 · 벨 · 하이 셸프(500Hz 위는 기울기) · 톤 3대역 · 저역 통과(처음 끔, 16kHz 위) · 컴프 문턱·비율·어택·릴리즈 · 메이크업은 문턱 −12dB 아래부터 · 팬 ±45° 에너지 보존 · trim ±12dB 마지막 · 지연 2샘플. 추정: 각 범위·기본 주파수·Q, 메이크업 식 = (−12 − 문턱)·(1 − 1/비율)/2, 톤 3대역은 벨 하나로 · 하이 셸프 기울기 동작·사다리 그림·지연 2샘플 재현은 미구현. tresse 왼쪽 확장 연결은 미구현(독립 모듈: 채널 입력 8 → 채널 출력 8)',
    params: per(8, (k) => [
      p(`hpo${k}`, `hp on ${k}`, 0, 0, 1, { int: true, choices: ['off', 'on'] }), p(`hp${k}`, `hp ${k}`, 40, 10, 2000, { unit: 'Hz', log: true }),
      p(`lsf${k}`, `low ${k} Hz`, 120, 20, 1000, { unit: 'Hz', log: true }), p(`lsg${k}`, `low ${k} dB`, 0, -18, 18, { unit: 'dB' }),
      p(`bf${k}`, `bell ${k} Hz`, 1000, 40, 16000, { unit: 'Hz', log: true }), p(`bg${k}`, `bell ${k} dB`, 0, -18, 18, { unit: 'dB' }), p(`bq${k}`, `bell ${k} Q`, 0.9, 0.2, 10, { log: true }),
      p(`hsf${k}`, `high ${k} Hz`, 6000, 500, 18000, { unit: 'Hz', log: true }), p(`hsg${k}`, `high ${k} dB`, 0, -18, 18, { unit: 'dB' }),
      p(`lpo${k}`, `lp on ${k}`, 0, 0, 1, { int: true, choices: ['off', 'on'] }), p(`lp${k}`, `lp ${k}`, 16000, 200, 20000, { unit: 'Hz', log: true }),
      p(`ct${k}`, `thr ${k}`, 0, -60, 0, { unit: 'dB' }), p(`cr${k}`, `ratio ${k}`, 2, 1, 20, { log: true }), p(`ca${k}`, `atk ${k}`, 10, 0.1, 200, { unit: 'ms', log: true }), p(`cl${k}`, `rel ${k}`, 120, 5, 2000, { unit: 'ms', log: true }),
      p(`pn${k}`, `pan ${k}`, 0, -45, 45, { unit: '°' }), p(`tr${k}`, `trim ${k}`, 0, -12, 12, { unit: 'dB' }),
    ]),
    ins: per(8, (k) => [port(`in${k}`, `ch ${k}`, 'audio', { stereo: true })]),
    outs: [...per(8, (k) => [port(`out${k}`, `ch ${k}`, 'audio', { stereo: true })]), ...per(8, (k) => [port(`gr${k}`, `gr ${k}`, 'cv')])],
  },
  {
    type: 'sortie', ref: 'sortie', label: '마스터 출력', group: '믹싱·출력', row: 2, hp: 4, status: 'partial',
    does: '들어온 스테레오 믹스의 볼륨 · 미터(10칸 −54..0dB, 최고값 1/4초) · 테이프 속도(재생 속도가 바뀌면 음높이도 바뀜 — 두 헤드 교차 페이드 테이프 버퍼). 출력을 트랙 출력으로 이어 씀. 녹음(grab·take·snip)과 파일 저장은 미구현 — 이 앱에서는 음악 편집의 "WAV 내보내기"가 그 몫.',
    src: '매뉴얼 sortie: 4hp · 입력 2 · 램프 off/grab/take/snip · 큰 단추 · 미터 10칸 −54..0dB(초록 −9까지·노랑 −6·−3·빨강 0) · 최고값 1/4초 · tape speed 슬라이더(1로 돌아옴, 아래 줄에 속도). 추정: 속도 범위 0.25..2 · 볼륨 범위 −60..+6dB · 테이프 버퍼 = 50ms 창 두 헤드 · peak 출력(0..10V = 0..5V 피크) · 녹음·파일은 미구현',
    params: [p('vol', 'volume', 0, -60, 6, { unit: 'dB' }), p('speed', 'tape speed', 1, 0.25, 2, { log: true })],
    ins: [port('l', 'in L', 'audio'), port('r', 'in R', 'audio')],
    outs: [port('out', 'out', 'audio', { stereo: true }), port('peak', 'peak', 'cv')],
  },
  {
    type: 'qmap', ref: 'qmap', label: '열여섯 매핑', group: '유틸리티·변조', row: 1, hp: 3, status: 'partial',
    does: 'cv 슬롯 16개 → 랙 안 다른 모듈의 값 하나씩(모듈 안정 ID·값 이름으로 저장). 슬롯마다 감쇠·오프셋·극성(단극 0..10V → 값 막대 0..100%를 더함 · 양극 −5..+5V → −50..+50%). 대상 모듈이 먼저 계산되지 않게 실행 순서를 qmap 뒤로. 학습 = 슬롯을 고르고 값을 누름.',
    src: '매뉴얼 qmap: 3hp · 8행 × 2단자 · 단추(armed·mapped·empty·arriving-unmapped) · 슬롯마다 attenuator(기본 1)·offset(기본 0)·polarity(기본 단극, 양극 −5..+5V) · 학습 = 단추 누르고 조작 · 오른쪽 클릭 지우기 · 메뉴 arm all·clear all·initialise · qmod와 위치로 짝지음(번호 1..16, 다음 qmap 17부터). 추정: cv → 값 이동 = 막대 위치에 더함(단극 cv/10V, 양극 cv/10V), 오프셋도 막대 몫(−1..1), 구간마다 한 번(블록 rate) · qmod 짝짓기·번호 17부터·arm all은 미구현',
    params: per(QMAP_SLOTS, (k) => [p(`at${k}`, `atn ${k}`, 1, -2, 2), p(`of${k}`, `ofs ${k}`, 0, -1, 1), p(`pl${k}`, `pol ${k}`, 0, 0, 1, { int: true, choices: ['uni', 'bi'] })]),
    ins: per(QMAP_SLOTS, (k) => [port(`cv${k}`, `cv ${k}`, 'cv')]),
    outs: [],
  },
  {
    type: 'liasse', ref: 'liasse', label: '묶음 조종', group: '유틸리티·변조', row: 2, hp: 3, status: 'partial',
    does: '고른 모듈 8개까지를 한 묶음으로: fire = 묶인 모듈의 연속 값들을 무작위로(멤버마다 양 0..100% — 지금 값에서 그만큼 무작위 쪽으로, hold면 건드리지 않음) · walk = 방향(up·down·pingpong·shuffle) 순서로 다음 멤버만 · 바이패스 = 멤버 전부. 값 바꾸기는 실시간 밖에서 편집 명령(실행 취소 한 칸). rnd·step 입력의 상승 모서리 = pas 출력에 멤버마다 트리거.',
    src: '매뉴얼 liasse: 3hp · 멤버 8까지(고르개) · per 1..8(기본 1) · dir 걷기 순서 4(shuffle 포함) · skew·slew·quantise · 노드 양 0..100%(약 90px 끌기, 두 번 누름 = 100%) · fire·bypass·hold 단추 · 입력 rnd·step(+ 이름 없는 하나) · 출력 pas(발사한 멤버마다 트리거 하나). 추정: 무작위 = 지금 값 + 양 × (무작위 − 지금, 값 막대 위치로) · 고르는 값(choices·int)은 건드리지 않음 · skew·slew·quantise·per는 값만 저장(소리 차이 없음) · rnd/step 입력은 실시간에 값을 바꾸지 않고 pas만 냄(값 바꾸기는 편집 명령 — 명세 "실시간 처리 밖에서")',
    params: [
      ...per(LIASSE_MEMBERS, (k) => [p(`am${k}`, `amount ${k}`, 1, 0, 1), p(`ho${k}`, `hold ${k}`, 0, 0, 1, { int: true, choices: ['off', 'on'] }), p(`pe${k}`, `per ${k}`, 1, 1, 8, { int: true })]),
      p('dir', 'dir', 0, 0, 3, { int: true, choices: LIASSE_DIRS }), p('skew', 'skew', 0, 0, 1), p('slew', 'slew', 0, 0, 2, { unit: 's' }), p('quant', 'quantise', 0, 0, 24, { int: true }), p('pos', 'walk pos', 0, 0, 15, { int: true }),
    ],
    ins: [port('rnd', 'rnd', 'gate'), port('step', 'step', 'gate')],
    outs: [port('pas', 'pas', 'gate')],
  },
  {
    type: 'xarrange', ref: 'xarrange', label: '씬 배열', group: '시퀀싱·입력', row: 0, hp: 4, status: 'planned',
    does: '씬 16개 · 정량화 전환 · 체인 — 아직 없음(정의만).',
    src: '매뉴얼 xarrange: 4hp · 씬 16 · quant 1마디 기본(1/8·1/16·끔) · scene 노브(+CV) · chain 끔/5모드 · loop scene·reset playhead · CV 단자. 명세 3절: "별도 씬 UI는 후속이며 첫 랙에서는 구현 완료로 세지 않는다" — planned(넣기 팔레트에 없음)',
    params: [p('scene', 'scene', 1, 1, 16, { int: true })],
    ins: [port('cv', 'cv', 'cv')], outs: [],
  },
  {
    type: 'bac', ref: 'bac', label: '샘플 고르개', group: '음원·샘플', row: 2, hp: 8, status: 'planned',
    does: '파형 목록·미리듣기·검색, 파형을 여덟 헤드 샘플러로 끌기 — 아직 없음(정의만).',
    src: '명세 3절 bac: 파일 검색·미리듣기, 파일·파형을 coupe로 드래그, 캐시·분석 분류. DSP가 아니라 화면 몫 — 화면 묶음에서(지금은 coupe의 샘플 고르기·WAV 가져오기로 대신). planned',
    params: [], ins: [], outs: [],
  },
]
