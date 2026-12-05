# Codex 독립 검토 6차 — W1 시각(5차 FAIL 고침)

- consultation_id: dedd36ec-de27-4655-b9c6-62f36a580d28(1~5차 이어감) · conversation_label "Renat W1-visual 독립 검토" · 2026-11-27
- 중계: Claude 서브에이전트(REVIEW_RELAY.md — 코드 안 고침, 판정 바꾸지 않음) · orchestrator_consult capability=review · target=codex(model gpt-6-astra, model_verified true) · source_mode=document
- 대상(고유 변경만): claude/w1-visual2 33954430(Codex 5차 뒤 고침). 뺀 것: ui-r5 병합 6d857445(REVIEW_CODEX_RUE_P1MSG_1.md 한 파일만 들어옴).
- 자료: ① REVIEW_CODEX_W1_VISUAL_5.md(머리말 일부·가정·확신 못 함 목록을 줄임 — 판정·지적 문장은 원문 그대로라고 적음) ② RT_VIEW_CONTRACT_20261122.md(6d857445) 'Codex 5차 고침' 절 전문 ③ `git show -U1 33954430 -- app/`(둘레 줄 1줄). 보내지 않음: 바뀐 파일 전체 본문 · 시험 도우미(fakeGl·layer) · e2e 본문 · 실행 로그.
- 꼭 물은 것: 5차 지적 셋(그림판 면적 · GnGraph dims 수명 · 작은 것) 해소 · 새 시험이 뜻을 확인하는가 · 새 결함(boxShape 열쇠 누락·반복 resize·렌더 중 setDims·lay.boxes 클로저) · 종합 PASS/FAIL.
- 사용량: prompt 535,623 · completion 16,410 토큰 · 약 63초

## answer (원문)

FAIL

5차의 그림판 반올림 문제와 작은 시험 문제는 해결됐습니다. 그러나 GnGraph의 삭제된 dimensions 정리는 실제 컴포넌트에서 측정 이벤트가 발생할 때만 실행돼, 삭제만 하는 경로는 아직 해결되지 않았습니다. 새 P1은 확인하지 못했습니다.

1. 그림판 면적 제한 — PASS(5차 재현 범위)

근거: `expr-picture-render.ts` 약 205행. 64 단위 반올림 결과가 제한을 넘으면 실제 w×h로 되돌립니다. 따라서 5차에서 지적한 얇은 칸의 반올림 팽창과, 그 팽창 때문에 동일 크기에서도 반복 resize하던 경로는 해결됩니다.

새 시험은 가로·세로로 얇은 칸과 일반 칸을 교대로 넣고 실제 캔버스 면적 및 그리기 영역 포함 관계를 검사하므로 의미가 있습니다. 다만 같은 얇은 크기를 연속해서 그려 resizes가 증가하지 않는지는 직접 검사하지 않습니다. 서로 다른 크기가 번갈아 와서 버퍼에 들어가지 않으면 resize가 다시 발생하는 것은 이 정책상 정상입니다.

문서의 'w×h는 항상 상한 이하'는 기존 크기 계산 전체의 보장에 의존합니다. 이번 변경은 반올림 팽창을 해결한 것으로 한정해 평가합니다. fakeGl 시험은 실제 GPU의 개별 가로·세로 크기 지원 여부나 픽셀 출력을 검증하지 않습니다.

2. GnGraph dimensions 수명 — FAIL, 잔여 P2

해결된 부분:
- `blend-node-graph.tsx` 약 98~103행: group.name이 바뀌면 dims를 초기화합니다.
- `gn-measured.ts` 18~20행: 같은 id라도 boxShape가 다르면 옛 measured를 전달하지 않습니다.
- 같은 파일 23~29행: recordMeasured가 호출되면 현재 boxes에 없는 id와 형태가 달라진 항목을 제거합니다.

남은 문제는 호출 조건입니다.
- 근거: `blend-node-graph.tsx` 약 110행의 `if (dm.length) setDims(...)`.
- 재현: 노드 A·B의 치수를 저장한 뒤 B를 삭제합니다. 남은 A의 크기가 변하지 않아 dimensions 이벤트가 오지 않으면 recordMeasured가 호출되지 않아 B의 기록이 남습니다. 모든 노드를 삭제하면 새 측정 이벤트 없이 기존 기록이 계속 남을 수 있습니다.
- 삭제한 id를 같은 형태로 다시 만들면 남아 있던 기록을 다시 전달할 수도 있습니다. 그것이 항상 잘못된 크기라는 뜻은 아니지만, 삭제 시 수명을 끝낸다는 요구는 충족하지 못합니다.
- `gn-measured.test.ts`의 삭제 시험은 마지막에 `recordMeasured(m, [box(keep)], [])`를 직접 호출합니다. 실제 컴포넌트는 dm이 비었을 때 이 호출을 하지 않으므로, 순수 함수 시험이 통과해도 컴포넌트 삭제 경로는 검증되지 않습니다.
- 수정 방향: 현재 노드 집합·형태 변경에도 정리를 실행하고, 측정 이벤트가 없는 삭제를 컴포넌트 시험으로 확인해야 합니다.

graph.name이 같은 별도 그래프를 구별하는지, 이름이 실제 그래프 식별자로 충분한지는 제공되지 않았습니다. 따라서 '모든 그래프 전환 해결' 대신 '이름 변경 경로 해결'이라고 보고해야 합니다.

3. boxShape·갱신 방식 검토

boxShape는 종류·라벨·그룹·mute·소켓 정보 일부·설정 키·속성 키·램프와 곡선 점 수를 비교합니다. 숫자·색 값 변경에서 측정값을 보존하는 시험은 의도와 맞고, 종류·연결·소켓 변경 시험도 유효합니다.

다만 설정과 props는 값이나 속성 정의가 아니라 키 목록만 포함하고, 소켓의 editable 같은 필드는 포함하지 않습니다. 이것들이 실제 상자 크기나 손잡이 배치에 영향을 주는지는 렌더러 본문 없이 확정할 수 없습니다. '모든 모양 변경을 감지한다'는 보장은 할 수 없습니다.

렌더 중 setDims는 group.name이 달라진 경우에만 실행되고 seen도 함께 갱신되므로, 제시된 코드에서 무조건적인 갱신 루프는 보이지 않습니다. recordMeasured는 이벤트를 받은 콜백의 lay.boxes를 사용합니다. 이전 노드의 측정 응답이 형태 변경 후 도착할 경우 현재 형태의 측정값으로 기록할 가능성은 있으나, 실제 이벤트 순서가 없어 확정 결함으로 분류하지 않습니다.

4. canOffscreen 및 작은 항목 — PASS(명시된 범위)

- `blend-gl-remote.ts` 약 18~25행: 탐지 중 예외는 null로 반환하고 캐시하지 않습니다. 첫 예외 후 성공을 기억하는 새 시험의 tries=2 단언은 해당 경로를 직접 검사합니다.
- getContext가 예외 없이 null을 반환하면 false를 계속 기억합니다. 따라서 모든 일시 실패가 복구된다는 주장은 할 수 없지만, 이번 기록은 예외 재시도로 범위를 명시합니다.
- `blend-gl-remote-probe.test.ts` 약 9~19행: beforeEach에서 모듈 캐시를 초기화하고 descriptor를 보존하며, afterEach에서 복원하므로 이전의 첫 import·실패 시 원복 문제를 해결합니다.
- e2e 제목은 MutationObserver가 관찰한 inline style 변화라는 실제 검사 범위로 좁혀졌습니다. 기존의 과도한 '한순간도' 표현을 제거한 것은 적절합니다.

5. 시험·보고·철학

새 시험들은 반올림 면적, 순수 측정 캐시 규칙, 예외 재시도 각각에 의미 있는 검증을 제공합니다. 다만 삭제 시험은 실제 호출 조건의 차이를 놓치며, 같은 참조를 반환한다는 시험만으로 React 통합의 모든 갱신 루프가 없다고 보장하지는 못합니다. 실행 성공은 구현 보고이고 독립 확인하지 않았습니다.

원본 쓰기·Undo·직접 편집 기능을 축소하는 변경은 이번 diff에서 발견하지 못했습니다. e2e 제목과 예외 재시도 범위를 정확히 밝힌 점은 정직한 보고에 부합합니다. 남은 지적은 P2인 dimensions 정리 호출 누락이며, 이 때문에 이번 수정 전체에는 FAIL입니다.

## assumptions (원문)
- 검토 대상은 33954430의 제공된 변경과 기존 제공 문맥이며 제외된 병합 변경은 검토하지 않았다.
- 줄 번호는 제공된 diff의 hunk 및 새 파일 기준 근사 위치다.
- dimensions 삭제 재현은 동일 GnGraph 인스턴스가 유지되고 삭제 후 새 dimensions 이벤트가 발생하지 않는 경우를 대상으로 한다.
- 시험 결과는 구현 보고로 취급했으며 도구나 독립 실행을 사용하지 않았다.

## uncertainties (원문)
- 기존 w·h 계산이 모든 입력과 정수 반올림에서 면적 제한을 보장하는지는 이번 좁은 diff만으로 확인할 수 없다.
- 극단적인 가로·세로 크기를 실제 GPU가 지원하는지와 실제 픽셀 동일성은 fakeGl 시험으로 확인되지 않는다.
- group.name의 전역 유일성 및 상위 컴포넌트의 key·언마운트 정책은 제공되지 않았다.
- boxShape가 제외한 설정 값·속성 정의·소켓 필드가 실제 DOM 크기나 손잡이 배치를 바꾸는지는 전체 노드 렌더러가 없어 확정할 수 없다.
- React Flow의 지연 dimensions 이벤트가 변경된 lay.boxes와 결합하는 실제 순서는 확인할 수 없다.
- 예외 없이 null을 반환하는 Offscreen 탐지 실패가 일시적인 경우의 복구는 이번 수정에서 보장되지 않는다.
- 새 단위·e2e·형식 검사 실행 로그와 최신 진짜 종단 실행 결과는 이번 자료에 없다.

## follow_up_questions
(없음)

## 중계자 메모(판정 바꾸지 않음)
- 실제 줄(33954430, 중계자 확인): blend-node-graph.tsx `if (dm.length) setDims(... recordMeasured ...)` :111 · group 전환 setDims({}) :101 / gn-measured.ts recordMeasured :23 / expr-picture-render.ts 딱 맞게 줄 :206.
- 남은 P2 하나: 측정 이벤트 없이 노드만 지우면 recordMeasured가 불리지 않아 지운 노드 기록이 남음(순수 함수 시험은 직접 호출이라 이 경로를 못 봄). 그림판 면적·canOffscreen·probe 원복·e2e 제목은 PASS.
