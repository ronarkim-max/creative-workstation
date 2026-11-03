# UI ROADMAP — Milestone → Task → 검증 항목

## 2026-11-03 재정렬 — 계획 v2 (Issue #40)
- 이후 순서의 정본은 `PLAN_20261103.md`: A 진실 맞추기 → B 첫 한 바퀴(Mock) → C 구상 아키텍처 실제 구현(C1~C9) → D 추가 구상(D1 세부 결정 / D2 새 구상) → E 구체 시각 디자인. 아래 UI-001 Task 기록은 이력으로 유지한다.


## 인프라 선행 Task INFRA-CHECK-001 (2026-11-01)
- 등급 A, 승인 범위: 무자격증명 check 단계 격리 및 모의시험. 기존 격리 연구/검토 재사용.
- IMPLEMENTED + 로컬 TESTED: bwrap check-only, 승인 스냅샷 검증, 로컬 PAUSE/취소/타임아웃, 출력 비게시.
- 앱 check 통과. PR #8 제출·Claude 정적 검토·Work 재현·수정안 검증 완료(81/81). 전체 자동 러너는 PARTIAL; 실제 Claude 격리·egress·GitHub 라벨 중단은 남음.
- 범위/증거/한계: `tools/claude-runner/CHECK_STAGE.md`. UI 설계·T03 미승인 결정은 변경하지 않음.
- INFRA-PREP-001 / Issue #9: 준비 단계 async/checkpoint/전체 deadline 구현·시험 완료. 전체 112/112·앱 check 통과. syscall/cleanup 및 실제 Claude 인증/egress 경계는 별도.
- Issue #13 승인 후 활성 Work 일반 개발 연결 완료: PR #15, 181/181. #14의 실제 Sonnet source/test2개→격리check→Draft PR #16→Work검토 PASS. 상시 무인 운영 제외. CONNECTION_STATUS.md 참조.

Updated: 2026-10-31. 상태: `TODO` / `IN_PROGRESS` / `PARTIAL` / `DONE`(DEV_PROCESS §2 충족) / `BLOCKED`.
절차는 `DEV_PROCESS.md`. 범위 근거는 `UX_V0_SPEC.md`, `DECISIONS_CURRENT.md`.

## Milestone 개요

| ID | 목표 | 상태 | 승인 |
|---|---|---|---|
| **UI-001** | v0 핵심 조작 루프: 공통 작품 상태 + Structure/Result View + Inspector + 선택 연동 + Mock AI + Undo/분기 + 저장 | IN_PROGRESS | 착수 승인 (2026-10-30/31) |
| UI-002 | 포착·추출 경계 1차: 관찰 선택 ↔ 의존성 컷 분리, Extraction Cut Inspector 시안 | TODO | D 방향 승인 / 상세 UX 미확정 → 착수 전 연구·사용자 확인 |
| UI-003 | 패널 자유 크기·위치 조정, 도킹·분리·레이아웃 기억, 듀얼 모니터 | 부분 구현·검증 (#33, UI003_CONTEXT_AI.md) | 자유 크기·위치 및 여러 작업 위치 AI 진입점 요구 재확인(2026-11-01), 구체 배치/OS창 상세 미정 |
| UI-004 | 파라미터 정밀 조작·모듈레이션 표시(C+D), Smart Connection 단위/시간 변환 UI | TODO | 방향 승인(DL-066/067) / 상세 미정 |
| UI-005 | 실험 분기 고도화: 다중 비교·부분 채택·의존성 충돌 처리(DL-056/062/063) | TODO | 방향 승인 |

UI-002 이후는 UI-001 사용자 피드백 후 재정렬한다. 순서 자체는 ASSUMPTION.

---

## UI-001 세부 Task

의존 순서: T01 → T02 → T03 → T04 → (T05, T06) → T07 → T08 → T09 → T10 → T11 → T12 → T13

### UI-001-T01 개발 환경 + 최소 실행 앱 — **DONE (2026-10-31)**
- 연구: `docs/research/R-UI001-T01-stack.md`
- 완료 조건 / 검증:
  - [x] `app/`에 React + TS + Vite 앱, `npm run dev`로 브라우저 실행
  - [x] strict 타입 검사(`npm run typecheck`), 타입 오류를 실제로 잡는지 음성 테스트
  - [x] lint(oxlint), 단위 테스트(Vitest+Testing Library+jsdom), E2E(Playwright Chromium)
  - [x] `npm run check` 단일 명령으로 전체 검증
  - [x] React Flow 렌더·zoom 동작 E2E 확인, 콘솔 오류 0
  - [x] 화면에 MOCK 표시, 임시 캔버스가 작품 데이터가 아님을 표시
  - [x] 스크린샷 직접 확인(한글 렌더 포함)
- 마무리(2026-10-31): 시스템 라이브러리(libnspr4/libnss3/libasound2t64) 설치 후 **우회 없이** `npm run check` exit 0 확인, 커밋 완료.
- 한계: 화면 배치는 임시(ASSUMPTION). Windows 브라우저 접속은 미검증.

(T02 한계: 모듈레이션/최종값 계산 자리만 있고 미구현(T07). 순환·다중 입력 연결은 허용(ASSUMPTION). 노드 position은 모델에 포함 — 뷰 상태 분리 여부는 사용자 승인 대기.)

### UI-001-T02 작품 상태 모델(ProjectState) + 예제 작품 seed — **DONE (2026-10-31, 등급 S)**
- 연구: 재사용 우선 — archive 02(설계 명세의 노드/파라미터 개념), 05 §1(Houdini 파라미터 승격, TD OP, Max 패치), 17(파라미터 합성 C+D). 신규 조사: 안정 ID·파라미터 소유 구조(Houdini/TD/Blender 공식 문서)만.
- 설계 범위: `src/model/` React 비의존 순수 TS. `Project`, `Node`(id, kind, label, params, position), `Port`, `Edge`, `Param`(base 값, 범위, 단위, 표시용 final 값 계산 자리), `Selection`. 예제: Sensor/Noise → Mapper → Audio FM(Mock) + Particle Motion(Mock) → Result.
- 완료 조건 / 검증:
  - [x] 모델 타입과 seed가 React 없이 import 가능 (`src/model/`에 react/@xyflow/DOM import 없음을 grep으로 확인; vitest는 jsdom 환경이라 테스트만으로는 증명 못 함)
  - [x] ID 안정성: seed 재생성·직렬화 왕복 후 ID 동일
  - [x] 그래프 무결성 검사 함수: 존재하지 않는 노드/포트 참조 엣지를 거부(음성 테스트)
  - [x] Mock 노드는 모델 수준에서 `mock: true`로 표시
  - [x] 모델 의미 정의 중 사용자 승인 필요 항목을 DECISION_REQUESTS에 PROPOSED로 기록

### UI-001-T03 모델 분리 + 실행 분석 + Command/Undo — 5개 선택 승인, T03-1 구현/검증 완료(Draft PR #18)
- 등급 A. 설계: `ARCH_T03_MODEL_COMMAND.md`, 근거: `docs/research/R-UI001-T03-command-undo.md`.
- DECISION_REQUESTS `MODEL-20261031-001` (1)~(5)는 2026-11-01 승인. T03-1은 구현/검증(미병합), 후속 단계는 아래 순서로 조율. 설치/병합은 별도 승인.

| Sub | 내용 | 등급 | 완료 조건 |
|---|---|---|---|
| T03-1 (IMPLEMENTED/TESTED, Draft #18) | 모델 재구성: Composition/Layout 분리, `Record` 정규화(+순서 배열), `value→base`, 포트 `domain`·`accepts`, `delay` 노드 kind, Selection→Workspace 타입 이동, seed·검사·테스트 이전 | S(설계 확정 후) | 기존 15개 모델 테스트의 의미를 모두 새 구조로 이전해 통과 / 모든 노드에 layout 좌표 존재 / Composition에 좌표 없음(타입 수준) / single 포트 다중 연결이 구조 오류 / `src/model` React·DOM import 0 |
| T03-2 (IMPLEMENTED/TESTED, Draft #21) | `analyzeExecution`: 포트 단위 feedthrough 즉시 의존 그래프 G0 + SCC, domain 불일치, delay 단위 불일치, 결합 정책 필요, Result 미도달 | A-소 | `A→B→A + A→Delay→A`에서 A↔B blocked·Delay 경로 executable / 자기 루프·3노드 순환 blocked / delay만 거친 순환 executable / feedthrough 미선언 모듈 보수적 처리 / Delay 지연량 0 거부 / domain 불일치 blocked(자동 변환 없음) / seed 전부 executable / 결과에 "구조 판정(Mock)" 표시 |
| T03-3 | Command 코어 + 트랜잭션: Immer 패치, 명령 7종, 구조 검사 후 커밋, CommandError 코드, revision 증가 | A | 명령별 성공·실패 테스트 / 실패 시 문서·revision·히스토리 deep equal 불변 / node.remove가 연결 엣지를 ops에 포함 / 다중 op 트랜잭션 = entry 1개 |
| T03-4 | History: undo/redo, redo 폐기, 라벨, 한도, 선택 복원 meta | A | fast-check 무작위 명령열(≥1,000회): undo 전체 = 초기, redo 전체 = 최종, 매 단계 구조 검사 통과 / 새 커밋 시 redo 폐기 / undo 후 revision 증가 |
| T03-5 | 제스처·병합: begin/update/commit/cancel, coalesceKey 시간창(병합 시 패치 재계산) | A | 업데이트 100회 = entry 1 / cancel = base deep equal·entry 0 / 다른 대상·다른 명령 병합 안 됨 / 병합 entry undo 1회 = 첫 entry 이전 문서 / update마다 새 snapshot·committedRevision 불변 |
| T03-6 | Store 구독 + React 바인딩(`useSyncExternalStore`), Workspace store 분리 | S | 두 구독자가 같은 snapshot·같은 파생 값 / 변화 없을 때 getSnapshot 동일 객체 / 미리보기 중 파생 값 갱신 / selector는 document 참조로 memoize / Workspace 변경은 Document revision 불변 |
| T03-7 | AI Proposal 기반: `dryRun`, baseRevision, readKeys·writeKeys·scope, occupancy/incidence 키 | A | dryRun 상태·히스토리 불변 / stale read 거부 / 참조 노드 삭제 거부 / single 포트 occupancy 충돌 / 삭제 계획 후 새 엣지 incidence 충돌 / scope 밖 쓰기 전체 거부 / 무관 키 적용 / AI 적용 = Undo 1단계 / 열린 제스처와 겹치면 보류 |
| T03-8 | 독립 검증: Codex 리뷰(`prompts/CODEX_INDEPENDENT_REVIEW.md`) + 지적 사항 처리 | — | 근거 있는 지적만 수정·재테스트, 기각 사유 기록 |

### UI-001-T04 Structure View: 모델 렌더 + 노드 이동·연결 — TODO
- React Flow는 뷰일 뿐, 진실 원천은 ProjectState. 이동/연결은 T03 명령으로.
- 완료 조건: [ ] seed 그래프 렌더 [ ] 드래그 이동이 모델에 반영되고 Undo 가능(E2E) [ ] 포트 간 연결 생성·삭제, 잘못된 연결 거부 [ ] zoom/pan, fit [ ] 키보드로 노드 선택·삭제

### UI-001-T05 작업 공간 레이아웃: Result/Structure Tab 전환 + 분할 — 구현·시험 (Issue #31)
- 연구: 재사용 — archive 05 §1(Blender Area/Editor 전환, TD Pane), 02의 View 설계. 신규: 분할 비율·전환 단축키 선례만.
- 완료 조건: [x] Result 기본 표시 [x] Tab 키/버튼 전환 [x] 좌우 분할 및 비율 조절 [x] 전환·분할 후 선택·뷰포트 유지(실제 EXE에서 zoom/pan 조작 후 세 보기 전환, Undo 불변) [x] 보기/분할 비율 local 저장(ASSUMPTION). 재시작 후 zoom/pan 복원은 포함하지 않는다. Issue #31: 198 unit/10 E2E, 실제 EXE 재시작 검증.

### UI-001-T06 Result View Mock 렌더러 — TODO
- 2D Canvas 파티클 + 오디오 Mock 시각화(소리 없음 표기). ProjectState 파라미터로 구동. 결과 요소 → 생성 노드 ID 안정 매핑.
- 완료 조건: [ ] Mapper 값 변경이 파티클과 Audio Mock 표시 둘 다 바꿈 [ ] 결과 요소 클릭 → 해당 요소의 생성 노드 ID 반환(단위 테스트) [ ] MOCK 표시 [ ] 60fps 근처 유지 확인(성능 측정 기록)

### UI-001-T07 Inspector: 기본/펼침, 값 직접·정밀 조작 — TODO
- 연구: 재사용 — archive 07(파라미터 조작기 카탈로그), 17(base/modulation/final 구분), Bitwig Grid Inspector·Houdini 파라미터(05).
- 완료 조건: [ ] 선택 노드의 기본 컨트롤 최소 표시 [ ] 펼침 시 Amount/Curve/Offset/Smoothing [ ] 숫자 직접 입력·키보드 미세 조정 [ ] base/mod/final 시각 구분 [ ] 모든 변경 Undo 가능

### UI-001-T08 선택 연동: 결과 선택 → 구조 강조, Follow/Pinned — TODO
- 완료 조건: [ ] Result 요소 선택 시 관련 노드·엣지 강조(분할 화면 E2E) [ ] Structure 선택 시 Result 쪽 대응 표시 [ ] Inspector Follow/Pinned 전환 [ ] 관련성은 Mock 그래프의 실제 의존 경로로 계산(추정 아님)

### UI-001-T09 Mock AI 패널 — TODO
- 사전 정의된 Mock 명령 → 같은 명령 계층으로 ProjectState 변경, 변경분 표시, 실제 네트워크 호출 없음 표시.
- 완료 조건: [ ] 전역 + 선택 문맥 호출 [ ] 변경 diff 표시 후 적용/거부 [ ] 적용분 Undo 가능 [ ] "실제 AI 아님" 표시

### UI-001-T10 실험 분기 최소 기능 — TODO
- 완료 조건: [ ] 원본 보호 상태에서 branch 생성 [ ] A/B 전환 비교 [ ] 파라미터 단위 부분 채택 [ ] 원본 손상 없음(테스트)

### UI-001-T11 저장/불러오기(JSON, 스키마 버전) — TODO
- 완료 조건: [ ] 저장→불러오기 왕복 동일 [ ] 스키마 버전 필드 [ ] 손상 파일 거부·오류 표시

### UI-001-T12 접근성·키보드 기초 — TODO
- 완료 조건: [ ] 핵심 조작 키보드만으로 가능 [ ] 포커스 표시 [ ] 주요 컨트롤 aria 라벨

### UI-001-T13 통합 E2E + 사용자 리뷰 세션 — TODO
- 완료 조건: [ ] UX_V0_SPEC "첫 완성 판정" 1~4 모두 확인 [ ] 조작 데모 스크린샷/영상 [ ] 알려진 한계 목록 [ ] 사용자 피드백 수집 → 다음 Milestone 재정렬
