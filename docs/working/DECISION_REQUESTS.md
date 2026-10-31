# GPT ↔ Claude 결정·작업 인계 큐

이 파일은 **ChatGPT 웹 대화가 Claude Code로 자동 전달되지 않는 문제**를 줄이기 위한 기록 공간이다. 승인 대기/사용자 승인/구현/검증을 반드시 분리한다.

## 템플릿

### CHANGE-YYYYMMDD-001
- 작성자: ChatGPT / 사용자 / Claude
- 현 상태: PROPOSED / USER_APPROVED / IMPLEMENTED / TESTED / DEFERRED
- 왜 필요한가:
- 변경 대상 UI/데이터:
- 바뀌면 안 되는 확정 제약:
- 수용 기준(실제 동작으로 검증 가능한 것):
- 구현 파일·커밋:
- 승인 증거(대화 원문 또는 명시적 사용자 승인):
- 미해결 질문:

## 현재 큐

### CHANGE-20261031-001
- 작성자: 사용자(ChatGPT와 결정) → Claude 기록
- 현 상태: USER_APPROVED (문서 반영 완료 2026-10-31)
- 왜 필요한가: 인수 점검에서 추출 경계 D안 승인 여부가 working 문서(승인)와 archive(보류)에서 충돌, UI 착수 승인의 근거 기록 부재.
- 변경 대상: `DECISIONS_CURRENT.md`(2026-10-31 확정 항목), 개발 절차 문서 신설(`DEV_PROCESS.md`, `ROADMAP_UI.md`).
- 바뀌면 안 되는 확정 제약: archive 원문 수정 금지. Extraction Cut Inspector 상세·의도 기반 검증형 추출은 미확정 유지. Laya 채택·설치 미승인.
- 수용 기준: DECISIONS_CURRENT에 날짜·근거와 함께 기록, UI-001에 복잡한 추출 기능 미포함.
- 구현 파일·커밋: 문서만. 커밋은 Git 사용자 정보 설정 후.
- 승인 증거: 2026-10-31 사용자 메시지 "아래 사항은 이미 사용자와 ChatGPT가 결정한 내용이므로 추가 승인 없이 반영해라."
- 미해결 질문: 없음.

### MODEL-20261031-001 (UI-001-T02 모델 의미)
- 작성자: Claude
- 현 상태: PROPOSED — Claude 권고안 rev 2(`ARCH_T03_MODEL_COMMAND.md` §6), GitHub Issue #1(사용자·ChatGPT 기술 검토, 승인 아님)의 제안을 항목별로 비교함
- 제안: 작품 = 노드(kind/mock/ports/params) + 방향 있는 포트 간 엣지. 파라미터는 base 값+범위/단위만 저장, 모듈레이션/최종값은 별도 계산(T07). 순환 연결과 한 입력 포트의 다중 엣지는 허용. 선택은 노드 ID 집합으로 시작. 노드 `position`을 모델에 저장.
- 확인이 필요한 이유: 노드 좌표를 작품 데이터로 볼지 UI 레이아웃 상태로 볼지가 Undo·저장·분기·Result/Structure 분할에 영향. 순환 허용은 창작 자유 보호 의도.
- 바뀌면 안 되는 제약: Result/Structure가 같은 상태를 보고, Mock은 모델 수준에서 표시.
- 수용 기준: 사용자가 의미를 승인하거나 수정 → 모델·테스트·문서 갱신.
- 승인 증거: 없음 (대기).
- 사용자 결정이 필요한 항목(권고안):
  1. 3계층: Composition Graph / Editor Layout / Workspace State. 노드 이동은 Undo 대상이지만 분기 비교·부분 채택에서는 기본 제외.
  2. 0-지연 순환은 그릴 수 있되 "실행 불가"로 표시(자동 수정·자동 삭제 없음).
  3. 피드백 경계: (a) 명시적 Delay 노드로만 [rev 1] / (b) 명시적·검증 가능한 시간/상태 경계 일반, v0는 Delay부터 [Issue #1, Claude 검토상 더 정확한 일반화].
  4. single 입력 포트에 두 번째 연결 = 실패, 명시적 "교체"만 허용.
  5. multi 입력 포트: 명시 결합 정책(mixer/reducer/merge/collection) 없으면 실행 불가·설정 필요 [Issue #1] — 남은 질문: 엣지 1개면 정책 불필요인지, v0 정책 종류 범위.

앞으로 ChatGPT에서 확정하는 변경은 이 형식으로 Claude Code에 전달한다.
