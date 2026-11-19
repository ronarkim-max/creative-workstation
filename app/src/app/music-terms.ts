/**
 * UI-REDESIGN-01 용어 규칙(사용자 11-19 22:15 "번역이 너무 직역을 하니까 어색해져. 차라리 영어로 하던가 고유명사 같은 거는 그냥 냅두면서"):
 * 화면에 보이는 짧은 이름만 바꾼다 — 업계에서 쓰는 영어 낱말 그대로. 작품 데이터·모듈 정의의 이름(접근 이름·시험·AI 문맥이 쓰는 이름)은 그대로 두고,
 * 원래 한국어 이름은 툴팁으로 남긴다(ASSUMPTION UI-TERMS-01: 낱말 고르기는 사용자 확인 대상).
 */
const PARAM: Record<string, string> = {
  '섞기': 'Mix', '부드럽게': 'Smooth', '방식': 'Mode', '피드백': 'Feedback', '펄스 폭': 'PW', '출력': 'Out', '지수 감쇠': 'Idx Decay', '어택': 'Attack',
  '앨리어싱 보정': 'Anti-alias', '변조 지수': 'FM Index', '변조 비': 'Ratio', '릴리즈': 'Release', '게이트': 'Gate', '횟수': 'Count', '핑퐁': 'Ping-pong',
  '필터': 'Filter', '피치': 'Pitch', '피치 드롭': 'Pitch Drop', '프리딜레이': 'Pre-delay', '폭': 'Width', '팬': 'Pan', '파형': 'Wave',
  '클록 나누기·곱하기': 'Clock ÷×', '코드 배치': 'Voicing', '초크 묶음': 'Choke', '진폭 감쇠': 'Amp Decay', '지수 남김': 'Idx Sustain', '주파수': 'Freq',
  '재생 방식': 'Play', '잔향 시간': 'Decay', '입력 키움': 'Input', '음정': 'Pitch', '음정 위': 'Pitch Hi', '음정 아래': 'Pitch Lo', '음마다 다시': 'Retrig',
  '음량': 'Level', '으뜸음': 'Root', '위상': 'Phase', '옥타브': 'Octave', '옥타브 범위': 'Oct Range', '오버샘플링': 'Oversample', '역재생': 'Reverse',
  '시작': 'Start', '시간(ms)': 'Time ms', '시간 단위': 'Time Unit', '슬라이스': 'Slice', '슬라이스 수': 'Slices', '스케일': 'Scale', '속도': 'Rate',
  '세기 줄임': 'Vel Drop', '세기 위': 'Vel Hi', '세기 아래': 'Vel Lo', '세기 감도': 'Vel Sens', '서스테인': 'Sustain', '빠르기': 'Rate', '보이스 수': 'Voices',
  '변조 주파수 더하기': 'Mod Hz', '방향': 'Direction', '발진 수': 'Oscs', '반음': 'Semi', '반복 확률': 'Repeat %', '반복 필터': 'Repeat Filter', '박 동기': 'Sync',
  '미세 음정': 'Fine', '문턱': 'Threshold', '모양': 'Shape', '모드': 'Mode', '맞추는 방향': 'Snap', '레벨': 'Level', '디튠': 'Detune', '디케이': 'Decay',
  '드롭 시간': 'Drop Time', '드라이브': 'Drive', '더한 음 세기': 'Added Vel', '높은 음 지수 줄임': 'Key Scale', '노트 길이': 'Length', '노이즈': 'Noise',
  '노이즈 감쇠': 'Noise Decay', '나누기': 'Divide', '끝': 'End', '길이': 'Length', '극성': 'Polarity', '공진': 'Reso', '곱하기': 'Multiply',
  '고역 감쇠': 'HF Damp', '경계 페이드': 'Edge Fade', '게이트 릴리즈': 'Gate Release', '거꾸로': 'Reverse', '간격(ms)': 'Gap ms', '간격 단위': 'Gap Unit',
  '박 분할': 'Division', '음 2': 'Note 2', '음 3': 'Note 3', '음 4': 'Note 4', '위': 'Up', '아래': 'Down', 'ADAA': 'ADAA',
}
const MODULE: Record<string, string> = {
  'FM 음원(2-오퍼레이터)': 'FM 2-op', '디튠드 소우': 'Supersaw', 'AD / ADSR': 'ADSR', 'LFO': 'LFO', 'VCA·레벨': 'VCA', '드라이브·클리퍼': 'Drive', '리버브': 'Reverb',
  '딜레이': 'Delay', '필터': 'Filter', '엔벨로프 팔로워': 'Env Follower', '샘플 앤 홀드·랜덤': 'S&H', '아르페지에이터': 'Arp', '샘플러(원샷·슬라이스)': 'Sampler',
  'FM 퍼커션': 'FM Perc', '기본 신스': 'Synth', '노트 필터': 'Note Filter', '노트 전조': 'Transpose', '노트 반복': 'Note Repeat', '노트 길이': 'Note Length', '스케일 맞춤': 'Scale',
}
export const ROLE_SHORT: Record<string, string> = { note: 'Note', inst: 'Inst', fx: 'FX', mod: 'Mod' }
export const paramShort = (label: string) => PARAM[label] ?? label
export const moduleShort = (label: string) => MODULE[label] ?? label
