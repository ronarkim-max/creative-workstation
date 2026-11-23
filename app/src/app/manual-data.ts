// Single source for manual excerpts (contextual help) and the full manual view.
// Describes only features that are implemented today.

export interface ManualEntry {
  id: string;
  title: string;
  body: string;
}

type ManualId =
  | 'overview'
  | 'result'
  | 'structure'
  | 'split'
  | 'time'
  | 'undo'
  | 'save'
  | 'nodes'
  | 'ai'
  | 'experiment'
  | 'inspector'
  | 'layout'
  | 'external'
  | 'real'
  | 'library'
  | 'code'
  | 'bench'
  | 'tools'
  | 'maxfile';

const ENTRIES: Readonly<Record<ManualId, Readonly<ManualEntry>>> = Object.freeze({
  overview: Object.freeze({
    id: 'overview',
    title: '개요',
    body: '이 편집기는 노드 구조, 매개변수, 글로 쓴 규칙(식·자유 코드), AI 제안, 실험, 레이아웃을 한 화면에서 다루고, TouchDesigner·Blender·Max·Ableton Live의 실제 생성 구조를 읽고 고치는 창작 도구입니다. 결과 화면은 TouchDesigner·Blender가 실제로 그린 화면이 들어오면 그것을 보여 주고(둘 다 오면 앞에 둘 것을 고름), 없으면 앱 안에서 계산한 그림(내장 Blender 장면·실제 입자·3D 형태·식 그림)을 보여 주고, 그것도 없으면 비워 둡니다(가짜 그림 없음). 조정할 매개변수는 사람이 먼저 고르고, AI 제안은 검토한 뒤에만 문서에 적용됩니다.',
  }),
  result: Object.freeze({
    id: 'result',
    title: '결과 보기',
    body: '결과 보기는 TouchDesigner·Blender의 실제 화면을, 없으면 앱 안에서 계산한 그림(실제 입자 시뮬레이션·3D 형태·식 그림)을, 그런 노드도 없으면 비워 둡니다(가짜 그림 없음 · 어느 것인지 그림 아래 글로 표시). "소리 켜기"를 누르면 결과에 이어진 소리 노드(FM·식 소리)가 실제 소리(Web Audio)로 나고, 처음에는 꺼져 있습니다. 옆 도구 아이콘으로 편집 패널을 켜고 끄거나, 구조에서 분리한 패널을 결과 위에 띄워 사용할 수 있습니다.',
  }),
  structure: Object.freeze({
    id: 'structure',
    title: '구조 보기',
    body: '구조 보기는 시각·오디오 미리보기 없이 노드, 매개변수, AI 제안, 실험, 컨트롤을 보여 주는 편집 화면입니다. 여기서 노드와 매개변수를 바꾸면 문서에 반영됩니다.',
  }),
  split: Object.freeze({
    id: 'split',
    title: '나란히 보기',
    body: '나란히 보기는 결과와 구조를 50:50으로 배치합니다. 오른쪽은 구조를 크게 보여 주고 하단에서 작품 목록·속성·AI·실험·검토·외부 연결을 탭으로 전환합니다. 미리보기를 보면서 구조와 매개변수를 고칠 수 있습니다.',
  }),
  time: Object.freeze({
    id: 'time',
    title: '연속 미리보기',
    body: '결과는 시간 제한 없이 자연스럽게 계속 움직입니다. 현재는 시간 선택이나 재생·정지 조작을 제공하지 않습니다.',
  }),
  undo: Object.freeze({
    id: 'undo',
    title: '실행 취소와 다시 실행',
    body: '실행 취소와 다시 실행은 문서 변경과, 앱에서 TouchDesigner·Blender에 한 값 바꾸기·꽂기·복사본 만들기·지우기를 일어난 순서대로 함께 되돌립니다. 외부 프로그램에 한 것은 그 프로그램이 적용했다고 답한 뒤에만 기록이 옮겨집니다. 그 프로그램에서 손으로 바꾼 것과 레이아웃 변경은 되돌리지 않고, 파일을 열면 문서 실행 취소 기록이 초기화됩니다.',
  }),
  save: Object.freeze({
    id: 'save',
    title: '저장과 열기',
    body: '저장은 현재 문서를 JSON 파일로 내보냅니다. 저장된 JSON에는 실행 취소 기록이 포함되지 않습니다. 열기로 JSON을 불러오면 문서가 교체되고 실행 취소 기록이 초기화됩니다.',
  }),
  nodes: Object.freeze({
    id: 'nodes',
    title: '노드 편집',
    body: '노드 추가, 복제, 삭제, 연결 편집으로 문서의 노드 구조를 바꿉니다(복제는 연결을 복사하지 않음). 결과에 닿는 길 위에 있으면 실제로 계산되는 것: FM 소리와 그 조절 연결(Mapper·Delay), 실제 입자 시뮬레이션, 3D 형태, 결합 발진기, 식(글로 쓴 규칙)·식 소리·식 그림, 자유 코드. 잡음(Sensor/Noise)은 seed·rate로 정해진 식(장치 입력 아님)이고, FM 소리 노드는 실제 소리(Web Audio)를 냅니다. 어느 노드가 실제로 쓰이는지는 구조 화면의 "결과에 반영 안 됨" 표시와 Inspector에서 봅니다.',
  }),
  ai: Object.freeze({
    id: 'ai',
    title: 'AI 제안',
    body: 'AI 요청 칸 맨 위는 연결해 둔 Claude(Claude Code CLI) 또는 로컬 모델(Ollama)과의 대화예요 — 결과 화면 오른쪽 아래 "대화"로도 같은 대화를 띄워 말로 묻고 고칠 수 있어요(실행본에서만, "모의 제안 시험"은 실제 AI가 아닙니다). 바꿔 달라고 하면 앱이 검사한 뒤 작은 변경은 바로 적용하고 큰 변경은 먼저 보여 주며, 모두 실행 취소 한 번으로 되돌려요. 그 아래 "다른 요청 방식"에서는 조정할 매개변수를 골라 제안받거나 구조·잇기 제안을 받아 검토해 적용하거나 거부합니다. 검토한 변경은 박자를 켜면 다음 박·다음 마디에 맞춰 적용할 수 있어요.',
  }),
  experiment: Object.freeze({
    id: 'experiment',
    title: '실험',
    body: '실험은 원본 문서를 그대로 보존한 채 A/B로 비교합니다. 비교한 뒤 원하는 매개변수만 골라 채택할 수 있습니다. 채택하지 않은 값은 원본에 반영되지 않습니다.',
  }),
  inspector: Object.freeze({
    id: 'inspector',
    title: 'Inspector',
    body: 'Inspector는 선택한 항목의 속성, 값, 좌표를 보여 줍니다. 여기서 바꾼 값은 문서에 반영됩니다.',
  }),
  layout: Object.freeze({
    id: 'layout',
    title: '패널 레이아웃',
    body: '패널은 끌어서 배치하고 8방향 가장자리 핸들로 크기를 조절하며, 인접 패널이 함께 맞춰집니다. 패널을 분리해 떠 있는 창으로 쓰거나 복귀, 최대화, 접기, 펼치기를 할 수 있고 기본 배치로 초기화할 수 있습니다. 레이아웃 변경은 문서의 실행 취소 기록을 바꾸지 않습니다.',
  }),
  real: Object.freeze({
    id: 'real',
    title: '실제 구조(TouchDesigner·Blender)',
    body: 'TouchDesigner·Blender·Max는 뒤에서 실행·연결이 유지되고(외부 연결 패널 "뒤에서 켜기"), 편집 탭은 결과 요소나 구조 보기의 "세부 수정"을 누를 때만 열리고(닫아도 실행·연결은 그대로), "TouchDesigner 실제 구조"·"Blender 실제 구조" 탭은 결과를 만드는 실제 OP·물체·모디파이어와 값·식을 보여 주고, 고정 값은 바로 바꿀 수 있습니다(식·드라이버는 잠금). 단계를 골라 라이브러리로 뜯고(Ctrl·Shift+클릭으로 위쪽 단계를 함께), 아래 시간 막대(확대·옮기기 · 앱이 한 일과 그 프로그램에서 직접 바뀐 순간을 따로 표시)에서 지난 순간을 골라 "이 순간부터 다시"로 복사본을 만들 수 있습니다. "이 파일의 원리"는 열어 둔 장면·네트워크의 생성 관계를 읽기만 해서 원리 후보로 보여 주고 작품에 식 노드로 넣습니다. Max·Ableton Live는 전용 다리 패치·장치를 열어 두면 "Max 실제 구조"·"Ableton 실제 구조" 탭이 생깁니다.',
  }),
  library: Object.freeze({
    id: 'library',
    title: '라이브러리',
    body: '결과에서 고른 움직임이나 실제 구조에서 뜯은 조각이 라이브러리에 모이고(200개까지 — 가득 차면 넣지 않고 알림), 다른 물체나 TouchDesigner·Blender에 꽂을 수 있습니다(꽂기는 실행 취소로 빠짐). 클릭·Shift·Ctrl·Ctrl+A로 여러 개를 골라 함께 지우거나 폴더에 넣을 수 있습니다. 파일로 내보내고 다시 가져올 수 있으며, 이미 있는 항목은 건너뜁니다.',
  }),
  code: Object.freeze({
    id: 'code',
    title: '글로 쓴 규칙(식·자유 코드)',
    body: '식 노드는 글로 쓴 계산으로 조절 값을 만들고(x = 들어온 값, t = 초, prev·delay로 기억, sum(k, 횟수, 식)·fold(k, 횟수, a, 시작, 식)로 정해진 횟수 반복 — 횟수는 글로 쓴 정수라 끝없이 돌지 않음), 식 소리는 샘플마다, 식 그림은 픽셀마다 계산합니다. 식 그림에서만 u(가로)·v(세로)를 0~1로 쓸 수 있고(왼쪽 위가 원점, v는 아래로 커짐), GPU로 그리다 안 되면 낮은 해상도 CPU로 그리며(그렇다고 표시), prev·delay처럼 그림으로 못 그리는 식은 이유를 보여 주고 비웁니다 — 식 그림은 레이어처럼 여러 장을 결과에 이을 수 있고(맨 아래 첫 장 위로 쌓임), 위 레이어마다 합치는 방식(더하기·덮기·곱하기·스크린·차이)과 불투명도를 고릅니다(결과 노드 속성에서 순서도 바꿈). 자유 코드(JS)는 인터넷·파일에 못 닿는 격리 상자에서만 돌고, 사람이 직접 적용했거나 읽고 누른 글만 값이 작품으로 나갑니다. 안 본 글의 값은 0이고, 앱을 다시 열면 다시 묻습니다.',
  }),
  bench: Object.freeze({
    id: 'bench',
    title: '조각 작업대',
    body: '라이브러리의 조각을 "조각 펼쳐서 고치기"로 열면 그 안의 값·식·자유 코드를 고쳐 조각만 따로 돌려 볼 수 있습니다(원래 조각은 그대로). "원래와 같은가"는 뜯을 때 기록한 시각·입력·상태로 다시 돌려 구간마다 정확 재현/근사/달라짐/미검증을 보여 주며, 자유 코드는 여기서 다시 실행하지 않고 그때 실제로 나간 값을 씁니다. "자유 코드로 다시 계산"은 읽고 승인한 글을 같은 입력·같은 시간으로 상자에서 다시 돌려 기록과 견줍니다 — 글 안의 상태·난수는 기록에 없어 처음부터이고, 안 본 글은 0입니다. 고친 대로 작품에 붙이거나 다른 작품의 입력·출력에 이을 수 있습니다(실행 취소 한 번).',
  }),
  tools: Object.freeze({
    id: 'tools',
    title: '도구',
    body: '방금 한 일(마지막 1~5개)을 "도구로 저장"하면 다른 작품에서 다시 쓸 수 있습니다(시험을 통과해 등록한 도구만 · "미리 보기"는 작품을 바꾸지 않음). 도구는 노드 이름이 아니라 역할(종류·포트·값)로 대상을 찾습니다. 이 작품에 맞는 노드가 없으면 무엇이 필요한지 말하고 쓰지 않습니다 — 그런 노드를 더하거나 역할 칸에서 직접 고르면 됩니다. 쓰기는 실행 취소 한 번으로 빠집니다.',
  }),
  maxfile: Object.freeze({
    id: 'maxfile',
    title: 'Max 파일',
    body: '명령 검색의 "Max 파일에서 원리 읽기"나 외부 연결 패널의 같은 단추로 구조 화면에 "Max 파일" 탭을 엽니다. .maxpat 파일을 읽기만 해서(실행본은 원본 옆에 사본을 만들어 그 사본을 읽고, Max에는 아무것도 보내지 않음) 값 사슬과 gen~ 목소리를 원리 후보로 보여 주고, 작품에 식 노드나 식 소리로 넣습니다(실행 취소 한 번). 후보의 "같음"은 앱이 만든 Max 계산 모형과 입력 100개를 견준 것이며 실제 Max에서 잰 값이 아닙니다 — 상태를 쌓는 물체(counter·metro 등)는 식으로 옮기지 않고 이유를 보여 줍니다. 조각으로 담기·새 Max 패치로 내보내기·원본 고치기는 아직 없습니다.',
  }),
  external: Object.freeze({
    id: 'external',
    title: '외부 연동',
    body: 'TouchDesigner·Blender는 앱을 켜 두면 스스로 붙어(설치 스크립트) 실제 화면과 생성 구조를 보내고, 앱에서 바꾼 값은 그 프로그램이 적용했다고 답해야 기록됩니다. Max로는 OSC 메시지를 보내지만 수신 여부는 확인하지 않습니다. "실시간으로 잇기"를 켜면 고른 값이 TouchDesigner(받기 7411)·Blender(받기 7412)·Max(받기 7413)와 서로 따라가며, 상대에서 받은 값은 되돌려 보내지 않고 실행 취소 목록에 따로 남습니다. "Max 파일에서 원리 읽기"는 연결 없이 .maxpat 파일만으로 됩니다(Max 파일 항목).',
  }),
});

const ORDER: readonly ManualId[] = [
  'overview',
  'result',
  'structure',
  'split',
  'time',
  'undo',
  'save',
  'nodes',
  'ai',
  'experiment',
  'inspector',
  'layout',
  'code',
  'real',
  'maxfile',
  'library',
  'bench',
  'tools',
  'external',
];

export const MANUAL: readonly ManualEntry[] = Object.freeze(ORDER.map((id) => ENTRIES[id]));

// Checked in order: specific action labels first, general view labels ('결과', '구조') last.
const LABEL_RULES: ReadonlyArray<readonly [ManualId, readonly string[]]> = [
  ['maxfile', ['Max 파일']],
  ['bench', ['조각 작업대', '조각 펼치기', '돌려 보기', '원래와 같은가']],
  ['tools', ['도구로 저장', '도구 고르기', '미리 보기', '이 작품에 쓰기']],
  ['code', ['자유 코드', '식 적용', '코드 적용', '식 그림', '식 소리']],
  ['real', ['실제 구조', '뜯기', '시간 막대', '이 순간부터 다시']],
  ['library', ['라이브러리', '꽂기']],
  ['time', ['재생', '일시정지', '시간', '처음']],
  ['undo', ['실행 취소', '다시 실행']],
  ['save', ['저장', '열기']],
  ['nodes', ['노드 추가', '복제', '삭제', '연결 편집']],
  ['experiment', ['실험', '채택', '원본']],
  ['ai', ['AI', '적용', '거부', '제안']],
  ['layout', ['패널', '배치', '크기', '분리', '복귀', '최대화', '접기', '펼치기']],
  ['inspector', ['Inspector', '값', '좌표', '속성']],
  ['split', ['나란히']],
  ['structure', ['구조']],
  ['result', ['결과']],
];

// Map, not a plain object, so keys like __proto__ or constructor cannot hit the prototype.
const PANEL_FALLBACK: ReadonlyMap<string, ManualId> = new Map<string, ManualId>([
  ['particles', 'result'],
  ['audio', 'result'],
  ['outline', 'nodes'],
  ['structure', 'structure'],
  ['inspector', 'inspector'],
  ['ai', 'ai'],
  ['review', 'ai'],
  ['experiment', 'experiment'],
  ['external', 'external'],
]);

export function lookupManual(label: string, panel?: string): ManualEntry {
  const text = typeof label === 'string' ? label.trim() : '';
  if (text) {
    for (const [id, keywords] of LABEL_RULES) {
      if (keywords.some((k) => text.includes(k))) return ENTRIES[id];
    }
  }
  if (typeof panel === 'string') {
    const id = PANEL_FALLBACK.get(panel);
    if (id !== undefined) return ENTRIES[id];
  }
  return ENTRIES.overview;
}
