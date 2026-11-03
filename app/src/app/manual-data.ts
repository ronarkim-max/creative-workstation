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
  | 'external';

const ENTRIES: Readonly<Record<ManualId, Readonly<ManualEntry>>> = Object.freeze({
  overview: Object.freeze({
    id: 'overview',
    title: '개요',
    body: '이 편집기는 노드 구조, 매개변수, AI 제안, 실험, 레이아웃을 한 화면에서 다루는 문서 편집 도구입니다. 결과 화면은 TouchDesigner·Blender가 실제로 그린 화면이 들어오면 그것을 보여 주고(둘 다 오면 앞에 둘 것을 고름), 아직 없을 때만 임시 Mock 미리보기를 보여 줍니다(자체 오디오·엔진은 아직 없음). 조정할 매개변수는 사람이 먼저 고르고, AI 제안은 검토한 뒤에만 문서에 적용됩니다.',
  }),
  result: Object.freeze({
    id: 'result',
    title: '결과 보기',
    body: '결과 보기는 현재 문서 상태를 Mock 미리보기로 시각화합니다. 실제 오디오는 생성되거나 재생되지 않습니다. 옆 도구 아이콘으로 편집 패널을 켜고 끄거나, 구조에서 분리한 패널을 결과 위에 띄워 사용할 수 있습니다. 화면의 움직임은 문서 매개변수를 보여 주는 시각적 예시이며 최종 출력을 보장하지 않습니다.',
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
    body: '실행 취소와 다시 실행은 문서 변경에만 적용됩니다. 레이아웃 변경은 문서 실행 취소 대상이 아니며 배치 초기화로 되돌릴 수 있습니다. 파일을 열면 문서 실행 취소 기록이 초기화됩니다.',
  }),
  save: Object.freeze({
    id: 'save',
    title: '저장과 열기',
    body: '저장은 현재 문서를 JSON 파일로 내보냅니다. 저장된 JSON에는 실행 취소 기록이 포함되지 않습니다. 열기로 JSON을 불러오면 문서가 교체되고 실행 취소 기록이 초기화됩니다.',
  }),
  nodes: Object.freeze({
    id: 'nodes',
    title: '노드 편집',
    body: '노드 추가, 복제, 삭제, 연결 편집으로 문서의 노드 구조를 바꿉니다. 복제는 선택한 노드를 복사하지만 연결은 복사하지 않습니다. 노드 구조는 문서 데이터이며 실제 엔진 런타임을 만들거나 실행하지 않습니다.',
  }),
  ai: Object.freeze({
    id: 'ai',
    title: 'AI 제안',
    body: 'AI 제안은 로컬 Qwen 모델이 만든 변경 제안입니다. 사람이 먼저 조정할 매개변수를 고른 뒤 제안을 받고, 각 제안을 검토해 적용하거나 거부합니다. 적용하기 전까지 문서는 바뀌지 않습니다.',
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
  external: Object.freeze({
    id: 'external',
    title: '외부 연동',
    body: 'Max와 TouchDesigner로는 OSC 메시지를 보내지만 수신 여부는 확인하지 않습니다. Blender 연동은 요청을 보내고 응답으로 처리 결과를 확인합니다. 외부 프로그램의 프로젝트를 일반적으로 편집하는 기능은 아닙니다. "실시간으로 잇기"를 켜면 Mapper Amount가 TouchDesigner(받기 7411)·Blender(받기 7412)와 서로 따라가며, 상대에서 받은 값은 되돌려 보내지 않고 실행 취소 목록에 따로 남습니다.',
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
  'external',
];

export const MANUAL: readonly ManualEntry[] = Object.freeze(ORDER.map((id) => ENTRIES[id]));

// Checked in order: specific action labels first, general view labels ('결과', '구조') last.
const LABEL_RULES: ReadonlyArray<readonly [ManualId, readonly string[]]> = [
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
