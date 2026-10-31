# UI ROADMAP — Milestone → Task → 검증 항목

Updated: 2026-10-31. 상태: `TODO` / `IN_PROGRESS` / `PARTIAL` / `DONE`(DEV_PROCESS §2 충족) / `BLOCKED`.
절차는 `DEV_PROCESS.md`. 범위 근거는 `UX_V0_SPEC.md`, `DECISIONS_CURRENT.md`.

## Milestone 개요

| ID | 목표 | 상태 | 승인 |
|---|---|---|---|
| **UI-001** | v0 핵심 조작 루프: 공통 작품 상태 + Structure/Result View + Inspector + 선택 연동 + Mock AI + Undo/분기 + 저장 | IN_PROGRESS | 착수 승인 (2026-10-30/31) |
| UI-002 | 포착·추출 경계 1차: 관찰 선택 ↔ 의존성 컷 분리, Extraction Cut Inspector 시안 | TODO | D 방향 승인 / 상세 UX 미확정 → 착수 전 연구·사용자 확인 |
| UI-003 | 패널 레이아웃 고도화: 도킹·분리·레이아웃 기억, 듀얼 모니터 | TODO | 방향 승인 / 상세 미정 |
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

### UI-001-T03 명령(Command) 계층 + Undo/Redo 기반 — TODO
- 모든 작품 변경(노드 이동, 연결, 파라미터 변경, AI 변경)을 순수 명령으로 표현, 히스토리 스택.
- 연구: 재사용 — archive 05 §8(Houdini Takes, VS Code Review/Revert), Blender `bpy.ops` undo. 신규: 연속 조작(드래그·슬라이더) 병합 단위의 선례(Blender/Ableton)만.
- 완료 조건: [ ] 각 명령 적용→Undo→원상태 동일(속성 기반 테스트) [ ] 드래그 1회 = Undo 1단계 [ ] Undo 후 새 명령 시 Redo 폐기 규칙 테스트 [ ] 실패 명령은 상태를 바꾸지 않음

### UI-001-T04 Structure View: 모델 렌더 + 노드 이동·연결 — TODO
- React Flow는 뷰일 뿐, 진실 원천은 ProjectState. 이동/연결은 T03 명령으로.
- 완료 조건: [ ] seed 그래프 렌더 [ ] 드래그 이동이 모델에 반영되고 Undo 가능(E2E) [ ] 포트 간 연결 생성·삭제, 잘못된 연결 거부 [ ] zoom/pan, fit [ ] 키보드로 노드 선택·삭제

### UI-001-T05 작업 공간 레이아웃: Result/Structure Tab 전환 + 분할 — TODO
- 연구: 재사용 — archive 05 §1(Blender Area/Editor 전환, TD Pane), 02의 View 설계. 신규: 분할 비율·전환 단축키 선례만.
- 완료 조건: [ ] Result 기본 표시 [ ] Tab 키/버튼 전환 [ ] 좌우 분할 및 비율 조절 [ ] 전환·분할 후 선택·뷰포트 유지 [ ] 레이아웃 상태 local 저장(ASSUMPTION)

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
