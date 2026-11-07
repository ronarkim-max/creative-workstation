# 각 PD 16개·CW 101개에 대한 원문 필독 위치 정본 — 2026-11-07

**사용자 목표:** GitHub에 보존된 구상 전체를 실제 개발에 반영. 각 개발 과정마다 읽어야 할 문서, 그 안의 어느 섹션/승인·정정, 해당 작업의 확인 질문을 직접 연결한다. 원문이 많아서 중요한 정정을 요약하다 누락시키지 않는다.

**선행 조건:** MASTER_GITHUB_SOURCE_INVENTORY_20261107.md에 GitHub main archive 29개, 사용자 이미지 PNG 22개, Issues 32개, PR 31개 및 댓글 168개의 **원문 주소 전체**가 있다. 이 CROSSWALK는 그 전체 목록에서 단계별 필독 진입점을 추린 것이며, 현재 나온 101개 작업 외 새 구상이 있다고 판정하면 REQUIREMENT-GAP에 추가하고 개발 범위/담당 CW를 업데이트한다. 원문 인덱스나 기술 제안은 자동 사용자 승인 아님.

**필수 규칙:** 각 CW는 아래 지정된 출처의 해당 섹션을 직접 읽고 관련 Issue 댓글·PR head FULL_DESIGN·과거 기각안까지 검색한다. DONE이 목적이 아니라 실제 Result에서 완성된 작품을 AI와 만들고 뜯고 재조립해 새 결과를 얻는 것이다. 요약만 읽고 작업하지 않는다. 속도 때문에 읽기를 간소화하더라도 전문을 한 번은 읽으며 동일 SHA 재사용만 기록으로 인정. 원문/구현 상태/실제 미디어 동작을 구분한다.

## 0. 공통 원문·전문독서 책임

- 새 세션마다 AGENTS.md, CLAUDE.md, PROJECT_VISION, archive/03 Decision Log 전체, 사용자 요구 인터뷰 #40 원문과 현재 DECISIONS_CURRENT의 **최근 정정**을 확인한다.
- 본부 개발 전에 현재 실제 PR #62·#63·main·loop-d·사용자 PC 앱과 마스터/청사진 diff를 확인한다. 테스트·코드 증거가 없으면 구현 완료 판정 불가.
- 자료 위치/문서 형태/반례·폐기된 안까지는 MASTER_GITHUB_SOURCE_INVENTORY_20261107.md. GitHub에 없는 대화/사진/미push 원본은 NOT_CAPTURED로 기록하고 절대 실제로 확인한 척하지 않는다.

## 1. PD 16개 — 각 단계의 원문/섹션

### PD-00

**작업명:** 실제 코드 기준선과 첫 작품 시나리오 확정

**추가 필독 — 실행 브랜치에만 존재하는 사용자 구상·설계·검증 원문:**
- [BENCHMARK_WORKS_CW007.md](https://github.com/ronarkim-max/creative-workstation/blob/cw/p3-p7/docs/working/BENCHMARK_WORKS_CW007.md) — 실제 기준 작품·Mock 신호와 real output 구별 (BRANCH-ONLY-25-MAP-V1)
- [OPEN_ISSUES.md](https://github.com/ronarkim-max/creative-workstation/blob/cw/p3-p7/docs/working/OPEN_ISSUES.md) — 현재 미해결 사용자 선택/장치·보안 제약 (BRANCH-ONLY-25-MAP-V1)
- [README.md](https://github.com/ronarkim-max/creative-workstation/blob/cw/p3-p7/docs/working/README.md) — 문서 정본/원문·요약 우선순위와 읽는 과정 (BRANCH-ONLY-25-MAP-V1)
- [STATUS_REGISTRY.md](https://github.com/ronarkim-max/creative-workstation/blob/cw/p3-p7/docs/working/STATUS_REGISTRY.md) — 승인/구현/테스트/실앱 증거 등급 (BRANCH-ONLY-25-MAP-V1)
- [history/CURRENT_STATE_2026-10-31_to_2026-11-04.md](https://github.com/ronarkim-max/creative-workstation/blob/cw/p3-p7/docs/working/history/CURRENT_STATE_2026-10-31_to_2026-11-04.md) — 과거 구현·시점 기록(최신 아님) (BRANCH-ONLY-25-MAP-V1)
- [history/TASKS_2026-10-31_to_2026-11-05.md](https://github.com/ronarkim-max/creative-workstation/blob/cw/p3-p7/docs/working/history/TASKS_2026-10-31_to_2026-11-05.md) — 과거 작업 목록(현재 TODO 아님) (BRANCH-ONLY-25-MAP-V1)


**해당 작업의 추가 원문·미해결·정정:** GAP-017, GAP-031 — [44개 세부 조건 원문 연결](MASTER_FOUND_REQUIREMENT_GAPS_20261107.md).

**확인할 구현·구상 세부:** 첫 작품 정의·현재 소리/화면/AI 진실 대조.

**반드시 읽을 원문/정정 (순서대로, 실제 문서 섹션):**

- [AGENTS](https://github.com/ronarkim-max/creative-workstation/blob/main/AGENTS.md) — **읽을 부분:** PHILOSOPHY-OPS-01 / READ-STAGE-01 / 권한
- [Archive 03](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/archive/03_%EC%9D%98%EC%82%AC%EA%B2%B0%EC%A0%95%EA%B8%B0%EB%A1%9D_%EC%97%B0%EB%8C%80%EA%B8%B0_%EC%B1%84%ED%83%9D%EB%B3%B4%EB%A5%98%ED%8F%90%EA%B8%B0.md) — **읽을 부분:** 원문 전체, 특히 결정/예외·후속 정정
- [Issue #40](https://github.com/ronarkim-max/creative-workstation/issues/40) — **읽을 부분:** 전체 설계/22라운드/17댓글
- [VISION](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/working/PROJECT_VISION.md) — **읽을 부분:** 전반·철학
- [REQ](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/working/USER_REQUIREMENTS_INTERVIEW.md) — **읽을 부분:** 1~22라운드
- [Archive 22](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/archive/22_%ED%94%84%EB%A1%9C%EC%A0%9D%ED%8A%B8_%EB%AA%A9%EC%A0%81_%EC%98%88%EC%88%A0%EC%A0%81%EB%B0%A9%ED%96%A5_%EA%B0%9C%EB%B0%9C%ED%8C%90%EB%8B%A8%EA%B8%B0%EC%A4%80_%EB%A6%AC%EB%A7%88%EC%9D%B8%EB%93%9C.md) — **읽을 부분:** 원문 전체, 특히 결정/예외·후속 정정
- [Archive 23](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/archive/23_%EC%83%88%EB%A1%9C%EC%9A%B4_%EC%B0%BD%EC%9E%91%EB%B0%A9%EC%8B%9D_%ED%95%B5%EC%8B%AC%EC%9B%90%EB%A6%AC%EC%99%80_%EC%9E%91%EC%97%85%EA%B2%BD%ED%97%98_%EC%84%A0%EC%96%B8%EC%84%9C.md) — **읽을 부분:** 원문 전체, 특히 결정/예외·후속 정정
- [P3](https://github.com/ronarkim-max/creative-workstation/blob/cw/p3-p7/docs/working/P3_UCR_SLICE_CW300.md) — **읽을 부분:** 실제 audio/visual 실행 증거·남은 부분
- [P7](https://github.com/ronarkim-max/creative-workstation/blob/cw/p3-p7/docs/working/P7_AI_MAKING_CW700.md) — **읽을 부분:** 기본 AI 계약·실모델 미검증

**착수·종료 작업:** 위 자료에서 기능/제약/반례/미정 세부를 추출→아래 담당 CW와 code/real output 연결→아직 없는 실제 창작 동작을 구현. 이미지/기기/AI 실환경 항목은 실제로 실행한 것만 검증 처리.

### PD-01

**작업명:** Result에 하나의 실제 완성된 생성 작품 구현

**추가 최신 사용자 요구:** GAP-042 — [GAP-041~044 원문/결정](MASTER_FOUND_REQUIREMENT_GAPS_20261107.md).

**추가 필독 — 실행 브랜치에만 존재하는 사용자 구상·설계·검증 원문:**
- [CONCEPT_MAP.md](https://github.com/ronarkim-max/creative-workstation/blob/cw/p3-p7/docs/working/CONCEPT_MAP.md) — 단일 graph·runtime/신호/코드 책임 (BRANCH-ONLY-25-MAP-V1)
- [DESIGN_SYSTEM_V1.md](https://github.com/ronarkim-max/creative-workstation/blob/cw/p3-p7/docs/working/DESIGN_SYSTEM_V1.md) — §E1 USER_STATED 스타일/매체별 색/작품 중심·§E2·E3 Claude 임시 시안 (BRANCH-ONLY-25-MAP-V1)
- [P3_UCR_SLICE_CW300.md](https://github.com/ronarkim-max/creative-workstation/blob/cw/p3-p7/docs/working/P3_UCR_SLICE_CW300.md) — P3 실제 오디오/입자/그래프 현재 구현과 결손 (BRANCH-ONLY-25-MAP-V1)
- [UCR_DESIGN_01.md](https://github.com/ronarkim-max/creative-workstation/blob/cw/p3-p7/docs/working/UCR_DESIGN_01.md) — v3 UCR 저장·외부 node·typed 실행·실제 인과 (BRANCH-ONLY-25-MAP-V1)


**인터뷰 원문 단위:** UIR-001, UIR-002, UIR-003, UIR-004, UIR-056, UIR-057, UIR-058, UIR-059 — [90개 정확한 원문 줄/변경 이력](MASTER_INTERVIEW_90_ITEMS_TRACE_20261107.md).

**해당 작업의 추가 원문·미해결·정정:** GAP-006, GAP-009, GAP-013, GAP-024 — [44개 세부 조건 원문 연결](MASTER_FOUND_REQUIREMENT_GAPS_20261107.md).

**확인할 구현·구상 세부:** 한 작품 Result·실제 출력·구조↔소리/3D.

**반드시 읽을 원문/정정 (순서대로, 실제 문서 섹션):**

- [AGENTS](https://github.com/ronarkim-max/creative-workstation/blob/main/AGENTS.md) — **읽을 부분:** PHILOSOPHY-OPS-01 / READ-STAGE-01 / 권한
- [Archive 03](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/archive/03_%EC%9D%98%EC%82%AC%EA%B2%B0%EC%A0%95%EA%B8%B0%EB%A1%9D_%EC%97%B0%EB%8C%80%EA%B8%B0_%EC%B1%84%ED%83%9D%EB%B3%B4%EB%A5%98%ED%8F%90%EA%B8%B0.md) — **읽을 부분:** 원문 전체, 특히 결정/예외·후속 정정
- [Issue #40](https://github.com/ronarkim-max/creative-workstation/issues/40) — **읽을 부분:** 전체 설계/22라운드/17댓글
- [Archive 14](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/archive/14_%EC%98%A4%EB%94%94%EC%98%A4_GPU_%EC%9D%B4%EB%B2%A4%ED%8A%B8_%ED%86%B5%ED%95%A9%EA%B7%B8%EB%9E%98%ED%94%84_%EC%8B%A4%ED%96%89%EB%AA%A8%EB%8D%B8_%EA%B3%B5%EC%8B%9D%EB%B9%84%EA%B5%90%EC%97%B0%EA%B5%AC.md) — **읽을 부분:** 원문 전체, 특히 결정/예외·후속 정정
- [Archive 15](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/archive/15_%EB%8B%A8%EC%9D%BC%EC%9E%91%ED%92%88_%ED%86%B5%ED%95%A9%EC%8B%A4%ED%96%89_%EC%A0%80%EC%A7%80%EC%97%B0_%EC%95%84%ED%82%A4%ED%85%8D%EC%B2%98_%EC%9E%AC%EA%B2%80%ED%86%A0.md) — **읽을 부분:** 원문 전체, 특히 결정/예외·후속 정정
- [Archive 21](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/archive/21_%ED%86%B5%ED%95%A9%EA%B7%B8%EB%9E%98%ED%94%84_%EC%BB%B4%ED%8C%8C%EC%9D%BC%EB%9F%AC_%EB%A9%94%EB%AA%A8%EB%A6%AC_GPU_CPU_%EC%A0%80%EC%A7%80%EC%97%B0_%EC%B5%9C%EC%A0%81%ED%99%94_%EA%B3%B5%EC%8B%9D%EC%97%B0%EA%B5%AC.md) — **읽을 부분:** 원문 전체, 특히 결정/예외·후속 정정
- [UCR](https://github.com/ronarkim-max/creative-workstation/blob/cw/p3-p7/docs/working/UCR_DESIGN_01.md) — **읽을 부분:** 저장 v3·공통 작품 실제 연결
- [P3](https://github.com/ronarkim-max/creative-workstation/blob/cw/p3-p7/docs/working/P3_UCR_SLICE_CW300.md) — **읽을 부분:** 실제 audio/visual 실행 증거·남은 부분
- [Issue #38](https://github.com/ronarkim-max/creative-workstation/issues/38) — **읽을 부분:** Result 시간선 없음·50:50

**착수·종료 작업:** 위 자료에서 기능/제약/반례/미정 세부를 추출→아래 담당 CW와 code/real output 연결→아직 없는 실제 창작 동작을 구현. 이미지/기기/AI 실환경 항목은 실제로 실행한 것만 검증 처리.

### PD-02

**작업명:** 실제 AI가 작품 생성·수정

**추가 필독 — 실행 브랜치에만 존재하는 사용자 구상·설계·검증 원문:**
- [OPEN_ISSUES.md](https://github.com/ronarkim-max/creative-workstation/blob/cw/p3-p7/docs/working/OPEN_ISSUES.md) — 현재 미해결 사용자 선택/장치·보안 제약 (BRANCH-ONLY-25-MAP-V1)
- [P7_AI_MAKING_CW700.md](https://github.com/ronarkim-max/creative-workstation/blob/cw/p3-p7/docs/working/P7_AI_MAKING_CW700.md) — 실제 AI 모델·새 알고리즘 제작 미완성 (BRANCH-ONLY-25-MAP-V1)


**인터뷰 원문 단위:** UIR-027, UIR-028, UIR-029, UIR-030, UIR-052, UIR-053, UIR-054, UIR-055, UIR-065, UIR-066, UIR-067, UIR-068 — [90개 정확한 원문 줄/변경 이력](MASTER_INTERVIEW_90_ITEMS_TRACE_20261107.md).

**해당 작업의 추가 원문·미해결·정정:** GAP-001, GAP-007, GAP-016, GAP-021, GAP-022, GAP-035, GAP-040 — [44개 세부 조건 원문 연결](MASTER_FOUND_REQUIREMENT_GAPS_20261107.md).

**확인할 구현·구상 세부:** 실제 모델→graph/code→관찰·수정.

**반드시 읽을 원문/정정 (순서대로, 실제 문서 섹션):**

- [AGENTS](https://github.com/ronarkim-max/creative-workstation/blob/main/AGENTS.md) — **읽을 부분:** PHILOSOPHY-OPS-01 / READ-STAGE-01 / 권한
- [Archive 03](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/archive/03_%EC%9D%98%EC%82%AC%EA%B2%B0%EC%A0%95%EA%B8%B0%EB%A1%9D_%EC%97%B0%EB%8C%80%EA%B8%B0_%EC%B1%84%ED%83%9D%EB%B3%B4%EB%A5%98%ED%8F%90%EA%B8%B0.md) — **읽을 부분:** 원문 전체, 특히 결정/예외·후속 정정
- [Issue #40](https://github.com/ronarkim-max/creative-workstation/issues/40) — **읽을 부분:** 전체 설계/22라운드/17댓글
- [Archive 08](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/archive/08_AI_%EC%8A%A4%ED%82%AC_%EB%9D%BC%EC%9D%B4%EB%B8%8C%EB%9F%AC%EB%A6%AC_%EB%B0%8F_AI%EC%B9%9C%ED%99%94_%EC%BD%94%EB%93%9C_%EC%95%84%ED%82%A4%ED%85%8D%EC%B2%98_%EC%97%B0%EA%B5%AC.md) — **읽을 부분:** 원문 전체, 특히 결정/예외·후속 정정
- [AIHIST](https://github.com/ronarkim-max/creative-workstation/blob/docs/ai-pro-01-complete-record-20261104/docs/working/AI_PRO_01_DISCUSSION_HISTORY_20261104.md) — **읽을 부분:** 전문 AI 요청/사용자 실제 경험
- [AIPLAN](https://github.com/ronarkim-max/creative-workstation/blob/docs/ai-pro-01-complete-record-20261104/docs/working/AI_PRO_01_ARCHITECTURE_DRAFT_20261104.md) — **읽을 부분:** AI 전문 창작 도구/Agent 계약
- [AICAP](https://github.com/ronarkim-max/creative-workstation/blob/docs/ai-pro-01-complete-record-20261104/docs/working/AI_PRO_01_TOOL_CAPABILITY_MATRIX_20261104.md) — **읽을 부분:** 외부 프로그램 능력 표
- [AIGAP](https://github.com/ronarkim-max/creative-workstation/blob/docs/ai-pro-01-complete-record-20261104/docs/working/AI_PRO_01_REPO_GAP_HANDOFF_20261104.md) — **읽을 부분:** 현재 구현과 전문 AI 사이
- [P7](https://github.com/ronarkim-max/creative-workstation/blob/cw/p3-p7/docs/working/P7_AI_MAKING_CW700.md) — **읽을 부분:** 기본 AI 계약·실모델 미검증
- [Issue #46](https://github.com/ronarkim-max/creative-workstation/issues/46) — **읽을 부분:** 전문가급 AI 설계
- [Issue #33 댓글 6557927113](https://github.com/ronarkim-max/creative-workstation/issues/33#issuecomment-6557927113) — **읽을 부분:** 최소 노브/파라미터도 아닌 의미 있는 기능 묶음 최종 정정 (해당 댓글 전체)

**착수·종료 작업:** 위 자료에서 기능/제약/반례/미정 세부를 추출→아래 담당 CW와 code/real output 연결→아직 없는 실제 창작 동작을 구현. 이미지/기기/AI 실환경 항목은 실제로 실행한 것만 검증 처리.

### PD-03

**작업명:** Result에서 구성요소·관계 직접 선택 및 제어

**추가 필독 — 실행 브랜치에만 존재하는 사용자 구상·설계·검증 원문:**
- [P5_CAPTURE_CLOSURE_CW500.md](https://github.com/ronarkim-max/creative-workstation/blob/cw/p3-p7/docs/working/P5_CAPTURE_CLOSURE_CW500.md) — 선택·원인·Closure 구현 범위 (BRANCH-ONLY-25-MAP-V1)
- [VISUAL01_A_DESIGN.md](https://github.com/ronarkim-max/creative-workstation/blob/cw/p3-p7/docs/working/VISUAL01_A_DESIGN.md) — TD/Blender 실제 구조를 Result 선택/해체/Mock 교체 (BRANCH-ONLY-25-MAP-V1)


**인터뷰 원문 단위:** UIR-013, UIR-014, UIR-015, UIR-016, UIR-017, UIR-056, UIR-057, UIR-058, UIR-059 — [90개 정확한 원문 줄/변경 이력](MASTER_INTERVIEW_90_ITEMS_TRACE_20261107.md).

**해당 작업의 추가 원문·미해결·정정:** GAP-005, GAP-038 — [44개 세부 조건 원문 연결](MASTER_FOUND_REQUIREMENT_GAPS_20261107.md).

**확인할 구현·구상 세부:** 결과 객체/소리/관계 선택과 직접 제어.

**반드시 읽을 원문/정정 (순서대로, 실제 문서 섹션):**

- [AGENTS](https://github.com/ronarkim-max/creative-workstation/blob/main/AGENTS.md) — **읽을 부분:** PHILOSOPHY-OPS-01 / READ-STAGE-01 / 권한
- [Archive 03](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/archive/03_%EC%9D%98%EC%82%AC%EA%B2%B0%EC%A0%95%EA%B8%B0%EB%A1%9D_%EC%97%B0%EB%8C%80%EA%B8%B0_%EC%B1%84%ED%83%9D%EB%B3%B4%EB%A5%98%ED%8F%90%EA%B8%B0.md) — **읽을 부분:** 원문 전체, 특히 결정/예외·후속 정정
- [Issue #40](https://github.com/ronarkim-max/creative-workstation/issues/40) — **읽을 부분:** 전체 설계/22라운드/17댓글
- [Archive 24](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/archive/24_%ED%98%84%EC%83%81%ED%8F%AC%EC%B0%A9_%EC%9B%90%EB%A6%AC%ED%83%90%EA%B5%AC_%EC%83%88%ED%91%9C%ED%98%84%EB%8F%84%EA%B5%AC%ED%99%94_%EC%B0%BD%EC%9E%91UX_%EC%97%B0%EA%B5%AC.md) — **읽을 부분:** 원문 전체, 특히 결정/예외·후속 정정
- [Archive 26](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/archive/26_%EC%9E%90%EC%9C%A0%ED%8F%AC%EC%B0%A9%EA%B2%BD%EA%B3%84_%EC%84%A0%ED%83%9D%EC%8B%9D_%EC%9D%98%EC%A1%B4%EC%84%B1%EC%BB%B7_%EB%8B%A4%EB%A7%A4%EC%B2%B4_UX_%EC%97%B0%EA%B5%AC.md) — **읽을 부분:** 원문 전체, 특히 결정/예외·후속 정정
- [Issue #40 댓글 6600051884](https://github.com/ronarkim-max/creative-workstation/issues/40#issuecomment-6600051884) — **읽을 부분:** 기본 포착: 물체·실제 움직임·생성 원리 (해당 댓글 전체)
- [Visual Master](https://github.com/ronarkim-max/creative-workstation/blob/codex/ui-detail-references-2026-11-03/docs/references/ui-detail/2026-11-03/VISUAL_REDESIGN_MASTER_RECORD_20261104.md) — **읽을 부분:** §2 사용자 거절/정정 §4 UI 동작 §6 컴포넌트

**착수·종료 작업:** 위 자료에서 기능/제약/반례/미정 세부를 추출→아래 담당 CW와 code/real output 연결→아직 없는 실제 창작 동작을 구현. 이미지/기기/AI 실환경 항목은 실제로 실행한 것만 검증 처리.

### PD-04

**작업명:** 완성품의 실제 생성 부분 뜯기/해체

**추가 필독 — 실행 브랜치에만 존재하는 사용자 구상·설계·검증 원문:**
- [P5_CAPTURE_CLOSURE_CW500.md](https://github.com/ronarkim-max/creative-workstation/blob/cw/p3-p7/docs/working/P5_CAPTURE_CLOSURE_CW500.md) — 선택·원인·Closure 구현 범위 (BRANCH-ONLY-25-MAP-V1)
- [VISUAL01_A_DESIGN.md](https://github.com/ronarkim-max/creative-workstation/blob/cw/p3-p7/docs/working/VISUAL01_A_DESIGN.md) — TD/Blender 실제 구조를 Result 선택/해체/Mock 교체 (BRANCH-ONLY-25-MAP-V1)


**인터뷰 원문 단위:** UIR-009, UIR-010, UIR-011, UIR-012, UIR-077, UIR-078, UIR-079, UIR-080 — [90개 정확한 원문 줄/변경 이력](MASTER_INTERVIEW_90_ITEMS_TRACE_20261107.md).

**해당 작업의 추가 원문·미해결·정정:** GAP-038 — [44개 세부 조건 원문 연결](MASTER_FOUND_REQUIREMENT_GAPS_20261107.md).

**확인할 구현·구상 세부:** 실제 생성 법칙/Closure 해체·검증.

**반드시 읽을 원문/정정 (순서대로, 실제 문서 섹션):**

- [AGENTS](https://github.com/ronarkim-max/creative-workstation/blob/main/AGENTS.md) — **읽을 부분:** PHILOSOPHY-OPS-01 / READ-STAGE-01 / 권한
- [Archive 03](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/archive/03_%EC%9D%98%EC%82%AC%EA%B2%B0%EC%A0%95%EA%B8%B0%EB%A1%9D_%EC%97%B0%EB%8C%80%EA%B8%B0_%EC%B1%84%ED%83%9D%EB%B3%B4%EB%A5%98%ED%8F%90%EA%B8%B0.md) — **읽을 부분:** 원문 전체, 특히 결정/예외·후속 정정
- [Issue #40](https://github.com/ronarkim-max/creative-workstation/issues/40) — **읽을 부분:** 전체 설계/22라운드/17댓글
- [Archive 25](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/archive/25_%ED%8F%AC%EC%B0%A9%EB%B6%80%EB%B6%84_%EC%9E%90%EC%9C%A0%ED%95%B4%EC%B2%B4_%EB%B3%80%ED%98%95_%EC%9E%AC%EC%A1%B0%ED%95%A9_%EC%9D%B4%EC%8B%9D_%EC%B0%BD%EC%9E%91%EC%8B%9C%EC%8A%A4%ED%85%9C_%EC%97%B0%EA%B5%AC.md) — **읽을 부분:** 원문 전체, 특히 결정/예외·후속 정정
- [Archive 26](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/archive/26_%EC%9E%90%EC%9C%A0%ED%8F%AC%EC%B0%A9%EA%B2%BD%EA%B3%84_%EC%84%A0%ED%83%9D%EC%8B%9D_%EC%9D%98%EC%A1%B4%EC%84%B1%EC%BB%B7_%EB%8B%A4%EB%A7%A4%EC%B2%B4_UX_%EC%97%B0%EA%B5%AC.md) — **읽을 부분:** 원문 전체, 특히 결정/예외·후속 정정
- [HANDOFF](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/working/DESIGN_CLAUDE_20261103.md) — **읽을 부분:** CUT/TRAJ/FRAG/MAP/BIND 승인
- [DM4](https://github.com/ronarkim-max/creative-workstation/blob/docs/domino-009-temporal-branch-weaving-20261106/docs/working/DOMINO_004_COUNTERFACTUAL_CREATIVE_INTERACTION_20261106.md) — **읽을 부분:** FULL_DESIGN 전체
- [DM5](https://github.com/ronarkim-max/creative-workstation/blob/docs/domino-009-temporal-branch-weaving-20261106/docs/working/DOMINO_005_INVERSE_CREATIVE_DESIGN_20261106.md) — **읽을 부분:** FULL_DESIGN 전체
- [P5](https://github.com/ronarkim-max/creative-workstation/blob/cw/p3-p7/docs/working/P5_CAPTURE_CLOSURE_CW500.md) — **읽을 부분:** 실제 포착·Closure 제한

**착수·종료 작업:** 위 자료에서 기능/제약/반례/미정 세부를 추출→아래 담당 CW와 code/real output 연결→아직 없는 실제 창작 동작을 구현. 이미지/기기/AI 실환경 항목은 실제로 실행한 것만 검증 처리.

### PD-05

**작업명:** 뜯은 조각을 다른 부분과 실제 재조립

**추가 필독 — 실행 브랜치에만 존재하는 사용자 구상·설계·검증 원문:**
- [LIBRARY_STORE_CW204.md](https://github.com/ronarkim-max/creative-workstation/blob/cw/p3-p7/docs/working/LIBRARY_STORE_CW204.md) — 사용자 승인 저장소의 실측/권한/복원 (BRANCH-ONLY-25-MAP-V1)
- [P5_CAPTURE_CLOSURE_CW500.md](https://github.com/ronarkim-max/creative-workstation/blob/cw/p3-p7/docs/working/P5_CAPTURE_CLOSURE_CW500.md) — 선택·원인·Closure 구현 범위 (BRANCH-ONLY-25-MAP-V1)
- [P6_BRANCH_SKILL_CW600.md](https://github.com/ronarkim-max/creative-workstation/blob/cw/p3-p7/docs/working/P6_BRANCH_SKILL_CW600.md) — 분기/부분 채택/Skill 실제 구현 범위 (BRANCH-ONLY-25-MAP-V1)


**인터뷰 원문 단위:** UIR-005, UIR-006, UIR-007, UIR-008, UIR-018, UIR-019, UIR-020, UIR-021, UIR-043, UIR-044, UIR-045, UIR-046, UIR-047, UIR-077, UIR-078, UIR-079, UIR-080, UIR-084, UIR-085, UIR-086 — [90개 정확한 원문 줄/변경 이력](MASTER_INTERVIEW_90_ITEMS_TRACE_20261107.md).

**확인할 구현·구상 세부:** 조각·관계·state 편집/재조립·매체간 이식.

**반드시 읽을 원문/정정 (순서대로, 실제 문서 섹션):**

- [AGENTS](https://github.com/ronarkim-max/creative-workstation/blob/main/AGENTS.md) — **읽을 부분:** PHILOSOPHY-OPS-01 / READ-STAGE-01 / 권한
- [Archive 03](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/archive/03_%EC%9D%98%EC%82%AC%EA%B2%B0%EC%A0%95%EA%B8%B0%EB%A1%9D_%EC%97%B0%EB%8C%80%EA%B8%B0_%EC%B1%84%ED%83%9D%EB%B3%B4%EB%A5%98%ED%8F%90%EA%B8%B0.md) — **읽을 부분:** 원문 전체, 특히 결정/예외·후속 정정
- [Issue #40](https://github.com/ronarkim-max/creative-workstation/issues/40) — **읽을 부분:** 전체 설계/22라운드/17댓글
- [Archive 25](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/archive/25_%ED%8F%AC%EC%B0%A9%EB%B6%80%EB%B6%84_%EC%9E%90%EC%9C%A0%ED%95%B4%EC%B2%B4_%EB%B3%80%ED%98%95_%EC%9E%AC%EC%A1%B0%ED%95%A9_%EC%9D%B4%EC%8B%9D_%EC%B0%BD%EC%9E%91%EC%8B%9C%EC%8A%A4%ED%85%9C_%EC%97%B0%EA%B5%AC.md) — **읽을 부분:** 원문 전체, 특히 결정/예외·후속 정정
- [Archive 16](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/archive/16_%EC%8A%A4%EB%A7%88%ED%8A%B8_%EB%A7%A4%EC%B2%B4%EA%B0%84_%EC%97%B0%EA%B2%B0_%EB%8B%A8%EC%9C%84_%EC%8B%9C%EA%B0%84_%EB%B3%80%ED%99%98_UX_%EC%97%B0%EA%B5%AC.md) — **읽을 부분:** 원문 전체, 특히 결정/예외·후속 정정
- [DM3](https://github.com/ronarkim-max/creative-workstation/blob/docs/domino-009-temporal-branch-weaving-20261106/docs/working/DOMINO_003_CROSS_MEDIA_SEMANTIC_TRANSFER_20261105.md) — **읽을 부분:** FULL_DESIGN 전체
- [DM9](https://github.com/ronarkim-max/creative-workstation/blob/docs/domino-009-temporal-branch-weaving-20261106/docs/working/DOMINO_009_TEMPORAL_BRANCH_WEAVING_20261106.md) — **읽을 부분:** FULL_DESIGN 전체
- [P6](https://github.com/ronarkim-max/creative-workstation/blob/cw/p3-p7/docs/working/P6_BRANCH_SKILL_CW600.md) — **읽을 부분:** 분기/조각/Skill 일부

**착수·종료 작업:** 위 자료에서 기능/제약/반례/미정 세부를 추출→아래 담당 CW와 code/real output 연결→아직 없는 실제 창작 동작을 구현. 이미지/기기/AI 실환경 항목은 실제로 실행한 것만 검증 처리.

### PD-06

**작업명:** 실제 제품 핵심 한 바퀴 사용자 통합 시연

**추가 필독 — 실행 브랜치에만 존재하는 사용자 구상·설계·검증 원문:**
- [BENCHMARK_WORKS_CW007.md](https://github.com/ronarkim-max/creative-workstation/blob/cw/p3-p7/docs/working/BENCHMARK_WORKS_CW007.md) — 실제 기준 작품·Mock 신호와 real output 구별 (BRANCH-ONLY-25-MAP-V1)


**확인할 구현·구상 세부:** 한 작품에서 창작 전 과정 E2E.

**반드시 읽을 원문/정정 (순서대로, 실제 문서 섹션):**

- [AGENTS](https://github.com/ronarkim-max/creative-workstation/blob/main/AGENTS.md) — **읽을 부분:** PHILOSOPHY-OPS-01 / READ-STAGE-01 / 권한
- [Archive 03](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/archive/03_%EC%9D%98%EC%82%AC%EA%B2%B0%EC%A0%95%EA%B8%B0%EB%A1%9D_%EC%97%B0%EB%8C%80%EA%B8%B0_%EC%B1%84%ED%83%9D%EB%B3%B4%EB%A5%98%ED%8F%90%EA%B8%B0.md) — **읽을 부분:** 원문 전체, 특히 결정/예외·후속 정정
- [Issue #40](https://github.com/ronarkim-max/creative-workstation/issues/40) — **읽을 부분:** 전체 설계/22라운드/17댓글
- [Archive 23](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/archive/23_%EC%83%88%EB%A1%9C%EC%9A%B4_%EC%B0%BD%EC%9E%91%EB%B0%A9%EC%8B%9D_%ED%95%B5%EC%8B%AC%EC%9B%90%EB%A6%AC%EC%99%80_%EC%9E%91%EC%97%85%EA%B2%BD%ED%97%98_%EC%84%A0%EC%96%B8%EC%84%9C.md) — **읽을 부분:** 원문 전체, 특히 결정/예외·후속 정정
- [Archive 25](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/archive/25_%ED%8F%AC%EC%B0%A9%EB%B6%80%EB%B6%84_%EC%9E%90%EC%9C%A0%ED%95%B4%EC%B2%B4_%EB%B3%80%ED%98%95_%EC%9E%AC%EC%A1%B0%ED%95%A9_%EC%9D%B4%EC%8B%9D_%EC%B0%BD%EC%9E%91%EC%8B%9C%EC%8A%A4%ED%85%9C_%EC%97%B0%EA%B5%AC.md) — **읽을 부분:** 원문 전체, 특히 결정/예외·후속 정정
- [DOMARCH](https://github.com/ronarkim-max/creative-workstation/blob/docs/domino-009-temporal-branch-weaving-20261106/docs/working/CORE_CREATIVE_EXECUTION_ARCHITECTURE_20261106.md) — **읽을 부분:** CORE 실행 구조
- [P3](https://github.com/ronarkim-max/creative-workstation/blob/cw/p3-p7/docs/working/P3_UCR_SLICE_CW300.md) — **읽을 부분:** 실제 audio/visual 실행 증거·남은 부분
- [P5](https://github.com/ronarkim-max/creative-workstation/blob/cw/p3-p7/docs/working/P5_CAPTURE_CLOSURE_CW500.md) — **읽을 부분:** 실제 포착·Closure 제한
- [P6](https://github.com/ronarkim-max/creative-workstation/blob/cw/p3-p7/docs/working/P6_BRANCH_SKILL_CW600.md) — **읽을 부분:** 분기/조각/Skill 일부

**착수·종료 작업:** 위 자료에서 기능/제약/반례/미정 세부를 추출→아래 담당 CW와 code/real output 연결→아직 없는 실제 창작 동작을 구현. 이미지/기기/AI 실환경 항목은 실제로 실행한 것만 검증 처리.

### PD-07

**작업명:** 새 계산 원리·코드·도구를 AI가 실제 발명/실행

**추가 최신 사용자 요구:** GAP-043 — [GAP-041~044 원문/결정](MASTER_FOUND_REQUIREMENT_GAPS_20261107.md).

**추가 필독 — 실행 브랜치에만 존재하는 사용자 구상·설계·검증 원문:**
- [LIMITS.md](https://github.com/ronarkim-max/creative-workstation/blob/cw/p3-p7/docs/working/LIMITS.md) — 현재 한도는 임시 안전/성능 가정, 영구 예술적 제약 아님 (BRANCH-ONLY-25-MAP-V1)
- [P7_AI_MAKING_CW700.md](https://github.com/ronarkim-max/creative-workstation/blob/cw/p3-p7/docs/working/P7_AI_MAKING_CW700.md) — 실제 AI 모델·새 알고리즘 제작 미완성 (BRANCH-ONLY-25-MAP-V1)
- [P8_OPEN_RULES_CW800.md](https://github.com/ronarkim-max/creative-workstation/blob/cw/p3-p7/docs/working/P8_OPEN_RULES_CW800.md) — 열린 창작/새 생성 법칙 데모와 실제 한 작품 통합 결손 (BRANCH-ONLY-25-MAP-V1)


**해당 작업의 추가 원문·미해결·정정:** GAP-007, GAP-022, GAP-031, GAP-035, GAP-036, GAP-040 — [44개 세부 조건 원문 연결](MASTER_FOUND_REQUIREMENT_GAPS_20261107.md).

**확인할 구현·구상 세부:** 새 DSP/GPU/계산법 AI 연구·직접 코드.

**반드시 읽을 원문/정정 (순서대로, 실제 문서 섹션):**

- [AGENTS](https://github.com/ronarkim-max/creative-workstation/blob/main/AGENTS.md) — **읽을 부분:** PHILOSOPHY-OPS-01 / READ-STAGE-01 / 권한
- [Archive 03](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/archive/03_%EC%9D%98%EC%82%AC%EA%B2%B0%EC%A0%95%EA%B8%B0%EB%A1%9D_%EC%97%B0%EB%8C%80%EA%B8%B0_%EC%B1%84%ED%83%9D%EB%B3%B4%EB%A5%98%ED%8F%90%EA%B8%B0.md) — **읽을 부분:** 원문 전체, 특히 결정/예외·후속 정정
- [Issue #40](https://github.com/ronarkim-max/creative-workstation/issues/40) — **읽을 부분:** 전체 설계/22라운드/17댓글
- [Archive 08](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/archive/08_AI_%EC%8A%A4%ED%82%AC_%EB%9D%BC%EC%9D%B4%EB%B8%8C%EB%9F%AC%EB%A6%AC_%EB%B0%8F_AI%EC%B9%9C%ED%99%94_%EC%BD%94%EB%93%9C_%EC%95%84%ED%82%A4%ED%85%8D%EC%B2%98_%EC%97%B0%EA%B5%AC.md) — **읽을 부분:** 원문 전체, 특히 결정/예외·후속 정정
- [Archive 13](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/archive/13_ArtCraft%EC%8B%9D_AI%EA%B8%B0%EB%B0%98_%EB%8F%85%EB%A6%BD%EC%9E%AC%EA%B5%AC%ED%98%84_%EC%A3%BC%EC%A0%84%EB%9E%B5.md) — **읽을 부분:** 원문 전체, 특히 결정/예외·후속 정정
- [TECH](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/working/CREATIVE_TECHNOLOGY_RESEARCH_PHILOSOPHY.md) — **읽을 부분:** 공식기술 조사·차용·재발명
- [AIHIST](https://github.com/ronarkim-max/creative-workstation/blob/docs/ai-pro-01-complete-record-20261104/docs/working/AI_PRO_01_DISCUSSION_HISTORY_20261104.md) — **읽을 부분:** 전문 AI 요청/사용자 실제 경험
- [AIPLAN](https://github.com/ronarkim-max/creative-workstation/blob/docs/ai-pro-01-complete-record-20261104/docs/working/AI_PRO_01_ARCHITECTURE_DRAFT_20261104.md) — **읽을 부분:** AI 전문 창작 도구/Agent 계약
- [AIEVAL](https://github.com/ronarkim-max/creative-workstation/blob/docs/ai-pro-01-complete-record-20261104/docs/working/AI_PRO_01_EVALUATION_PROTOCOL_20261104.md) — **읽을 부분:** 실제 실험/모델 비교
- [P7](https://github.com/ronarkim-max/creative-workstation/blob/cw/p3-p7/docs/working/P7_AI_MAKING_CW700.md) — **읽을 부분:** 기본 AI 계약·실모델 미검증

**착수·종료 작업:** 위 자료에서 기능/제약/반례/미정 세부를 추출→아래 담당 CW와 code/real output 연결→아직 없는 실제 창작 동작을 구현. 이미지/기기/AI 실환경 항목은 실제로 실행한 것만 검증 처리.

### PD-08

**작업명:** 진짜 생성 관계의 매체 간 변환

**추가 최신 사용자 요구:** GAP-041 — [GAP-041~044 원문/결정](MASTER_FOUND_REQUIREMENT_GAPS_20261107.md).

**추가 필독 — 실행 브랜치에만 존재하는 사용자 구상·설계·검증 원문:**
- [BORROWING_LEDGER.md](https://github.com/ronarkim-max/creative-workstation/blob/cw/p3-p7/docs/working/BORROWING_LEDGER.md) — §4b EDGE-VCV 케이블 UX; §1·3·4 기술 차용·배포 고지 (BRANCH-ONLY-25-MAP-V1)
- [P8_OPEN_RULES_CW800.md](https://github.com/ronarkim-max/creative-workstation/blob/cw/p3-p7/docs/working/P8_OPEN_RULES_CW800.md) — 열린 창작/새 생성 법칙 데모와 실제 한 작품 통합 결손 (BRANCH-ONLY-25-MAP-V1)


**확인할 구현·구상 세부:** 값 복사 아닌 생성 원리 변환·다매체.

**반드시 읽을 원문/정정 (순서대로, 실제 문서 섹션):**

- [AGENTS](https://github.com/ronarkim-max/creative-workstation/blob/main/AGENTS.md) — **읽을 부분:** PHILOSOPHY-OPS-01 / READ-STAGE-01 / 권한
- [Archive 03](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/archive/03_%EC%9D%98%EC%82%AC%EA%B2%B0%EC%A0%95%EA%B8%B0%EB%A1%9D_%EC%97%B0%EB%8C%80%EA%B8%B0_%EC%B1%84%ED%83%9D%EB%B3%B4%EB%A5%98%ED%8F%90%EA%B8%B0.md) — **읽을 부분:** 원문 전체, 특히 결정/예외·후속 정정
- [Issue #40](https://github.com/ronarkim-max/creative-workstation/issues/40) — **읽을 부분:** 전체 설계/22라운드/17댓글
- [DM3](https://github.com/ronarkim-max/creative-workstation/blob/docs/domino-009-temporal-branch-weaving-20261106/docs/working/DOMINO_003_CROSS_MEDIA_SEMANTIC_TRANSFER_20261105.md) — **읽을 부분:** FULL_DESIGN 전체
- [SIX](https://github.com/ronarkim-max/creative-workstation/blob/docs/creative-capabilities-six-20261106/docs/working/OPEN_ENDED_CREATIVE_CAPABILITIES_FULL_20261106.md) — **읽을 부분:** 6가지 열린 창작 기능
- [Archive 16](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/archive/16_%EC%8A%A4%EB%A7%88%ED%8A%B8_%EB%A7%A4%EC%B2%B4%EA%B0%84_%EC%97%B0%EA%B2%B0_%EB%8B%A8%EC%9C%84_%EC%8B%9C%EA%B0%84_%EB%B3%80%ED%99%98_UX_%EC%97%B0%EA%B5%AC.md) — **읽을 부분:** 원문 전체, 특히 결정/예외·후속 정정
- [Archive 17](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/archive/17_%EB%8B%A4%EC%A4%91_%ED%8C%8C%EB%9D%BC%EB%AF%B8%ED%84%B0_%EB%AA%A8%EB%93%88%EB%A0%88%EC%9D%B4%EC%85%98_%EC%9E%90%EB%8F%99%ED%99%94_AI%EC%88%98%EC%A0%95_%ED%95%A9%EC%84%B1%EC%A0%95%EC%B1%85_%EC%97%B0%EA%B5%AC.md) — **읽을 부분:** 원문 전체, 특히 결정/예외·후속 정정
- [UCR](https://github.com/ronarkim-max/creative-workstation/blob/cw/p3-p7/docs/working/UCR_DESIGN_01.md) — **읽을 부분:** 저장 v3·공통 작품 실제 연결

**착수·종료 작업:** 위 자료에서 기능/제약/반례/미정 세부를 추출→아래 담당 CW와 code/real output 연결→아직 없는 실제 창작 동작을 구현. 이미지/기기/AI 실환경 항목은 실제로 실행한 것만 검증 처리.

### PD-09

**작업명:** 급진 실험·분기·A/B·부분 채택

**추가 필독 — 실행 브랜치에만 존재하는 사용자 구상·설계·검증 원문:**
- [P6_BRANCH_SKILL_CW600.md](https://github.com/ronarkim-max/creative-workstation/blob/cw/p3-p7/docs/working/P6_BRANCH_SKILL_CW600.md) — 분기/부분 채택/Skill 실제 구현 범위 (BRANCH-ONLY-25-MAP-V1)


**인터뷰 원문 단위:** UIR-005, UIR-006, UIR-007, UIR-008, UIR-031, UIR-032, UIR-033, UIR-034, UIR-065, UIR-066, UIR-067, UIR-068, UIR-069, UIR-070, UIR-071, UIR-072, UIR-081, UIR-082, UIR-083, UIR-084, UIR-085, UIR-086 — [90개 정확한 원문 줄/변경 이력](MASTER_INTERVIEW_90_ITEMS_TRACE_20261107.md).

**해당 작업의 추가 원문·미해결·정정:** GAP-004, GAP-010, GAP-016, GAP-018, GAP-019, GAP-020, GAP-023 — [44개 세부 조건 원문 연결](MASTER_FOUND_REQUIREMENT_GAPS_20261107.md).

**확인할 구현·구상 세부:** 실험 자유/branch/검증·일부만 채택.

**반드시 읽을 원문/정정 (순서대로, 실제 문서 섹션):**

- [AGENTS](https://github.com/ronarkim-max/creative-workstation/blob/main/AGENTS.md) — **읽을 부분:** PHILOSOPHY-OPS-01 / READ-STAGE-01 / 권한
- [Archive 03](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/archive/03_%EC%9D%98%EC%82%AC%EA%B2%B0%EC%A0%95%EA%B8%B0%EB%A1%9D_%EC%97%B0%EB%8C%80%EA%B8%B0_%EC%B1%84%ED%83%9D%EB%B3%B4%EB%A5%98%ED%8F%90%EA%B8%B0.md) — **읽을 부분:** 원문 전체, 특히 결정/예외·후속 정정
- [Issue #40](https://github.com/ronarkim-max/creative-workstation/issues/40) — **읽을 부분:** 전체 설계/22라운드/17댓글
- [Archive 10](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/archive/10_%EC%8B%A4%ED%97%98%EA%B2%B0%EA%B3%BC_%EB%B6%80%EB%B6%84%EC%B1%84%ED%83%9D_%EC%B6%A9%EB%8F%8C%ED%95%B4%EA%B2%B0_UX_%EC%97%B0%EA%B5%AC.md) — **읽을 부분:** 원문 전체, 특히 결정/예외·후속 정정
- [DM4](https://github.com/ronarkim-max/creative-workstation/blob/docs/domino-009-temporal-branch-weaving-20261106/docs/working/DOMINO_004_COUNTERFACTUAL_CREATIVE_INTERACTION_20261106.md) — **읽을 부분:** FULL_DESIGN 전체
- [DM6](https://github.com/ronarkim-max/creative-workstation/blob/docs/domino-009-temporal-branch-weaving-20261106/docs/working/DOMINO_006_GENERATIVE_POSSIBILITY_SPACE_NAVIGATION_20261106.md) — **읽을 부분:** FULL_DESIGN 전체
- [DM8](https://github.com/ronarkim-max/creative-workstation/blob/docs/domino-009-temporal-branch-weaving-20261106/docs/working/DOMINO_008_CREATIVE_TEMPORAL_MULTIPLICITY_20261106.md) — **읽을 부분:** FULL_DESIGN 전체
- [DM9](https://github.com/ronarkim-max/creative-workstation/blob/docs/domino-009-temporal-branch-weaving-20261106/docs/working/DOMINO_009_TEMPORAL_BRANCH_WEAVING_20261106.md) — **읽을 부분:** FULL_DESIGN 전체
- [P6](https://github.com/ronarkim-max/creative-workstation/blob/cw/p3-p7/docs/working/P6_BRANCH_SKILL_CW600.md) — **읽을 부분:** 분기/조각/Skill 일부

**착수·종료 작업:** 위 자료에서 기능/제약/반례/미정 세부를 추출→아래 담당 CW와 code/real output 연결→아직 없는 실제 창작 동작을 구현. 이미지/기기/AI 실환경 항목은 실제로 실행한 것만 검증 처리.

### PD-10

**작업명:** 개인 창작 도구·Skill Studio·AI UI 생성

**추가 필독 — 실행 브랜치에만 존재하는 사용자 구상·설계·검증 원문:**
- [P6_BRANCH_SKILL_CW600.md](https://github.com/ronarkim-max/creative-workstation/blob/cw/p3-p7/docs/working/P6_BRANCH_SKILL_CW600.md) — 분기/부분 채택/Skill 실제 구현 범위 (BRANCH-ONLY-25-MAP-V1)


**인터뷰 원문 단위:** UIR-009, UIR-010, UIR-011, UIR-012, UIR-018, UIR-019, UIR-020, UIR-021, UIR-077, UIR-078, UIR-079, UIR-080 — [90개 정확한 원문 줄/변경 이력](MASTER_INTERVIEW_90_ITEMS_TRACE_20261107.md).

**해당 작업의 추가 원문·미해결·정정:** GAP-022, GAP-028, GAP-038 — [44개 세부 조건 원문 연결](MASTER_FOUND_REQUIREMENT_GAPS_20261107.md).

**확인할 구현·구상 세부:** Skill Studio·AI 도구·사용자 UI 제작.

**반드시 읽을 원문/정정 (순서대로, 실제 문서 섹션):**

- [AGENTS](https://github.com/ronarkim-max/creative-workstation/blob/main/AGENTS.md) — **읽을 부분:** PHILOSOPHY-OPS-01 / READ-STAGE-01 / 권한
- [Archive 03](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/archive/03_%EC%9D%98%EC%82%AC%EA%B2%B0%EC%A0%95%EA%B8%B0%EB%A1%9D_%EC%97%B0%EB%8C%80%EA%B8%B0_%EC%B1%84%ED%83%9D%EB%B3%B4%EB%A5%98%ED%8F%90%EA%B8%B0.md) — **읽을 부분:** 원문 전체, 특히 결정/예외·후속 정정
- [Issue #40](https://github.com/ronarkim-max/creative-workstation/issues/40) — **읽을 부분:** 전체 설계/22라운드/17댓글
- [Archive 08](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/archive/08_AI_%EC%8A%A4%ED%82%AC_%EB%9D%BC%EC%9D%B4%EB%B8%8C%EB%9F%AC%EB%A6%AC_%EB%B0%8F_AI%EC%B9%9C%ED%99%94_%EC%BD%94%EB%93%9C_%EC%95%84%ED%82%A4%ED%85%8D%EC%B2%98_%EC%97%B0%EA%B5%AC.md) — **읽을 부분:** 원문 전체, 특히 결정/예외·후속 정정
- [Archive 09](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/archive/09_%EC%8A%A4%ED%82%AC_%EC%A0%9C%EC%9E%91_%ED%85%8C%EC%8A%A4%ED%8A%B8_%EA%B4%80%EB%A6%AC_UX_%EB%B9%84%EA%B5%90%EC%97%B0%EA%B5%AC.md) — **읽을 부분:** 원문 전체, 특히 결정/예외·후속 정정
- [DM2](https://github.com/ronarkim-max/creative-workstation/blob/docs/domino-009-temporal-branch-weaving-20261106/docs/working/DOMINO_002_DEMONSTRATION_TO_TOOL_20261105.md) — **읽을 부분:** FULL_DESIGN 전체
- [Archive 07](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/archive/07_%EC%84%B8%EB%B6%80_%ED%8C%8C%EB%9D%BC%EB%AF%B8%ED%84%B0_%EC%BB%A8%ED%8A%B8%EB%A1%A4_%ED%8C%A8%ED%84%B4_%EC%B9%B4%ED%83%88%EB%A1%9C%EA%B7%B8.md) — **읽을 부분:** 원문 전체, 특히 결정/예외·후속 정정
- [Visual Master](https://github.com/ronarkim-max/creative-workstation/blob/codex/ui-detail-references-2026-11-03/docs/references/ui-detail/2026-11-03/VISUAL_REDESIGN_MASTER_RECORD_20261104.md) — **읽을 부분:** §2 사용자 거절/정정 §4 UI 동작 §6 컴포넌트

**착수·종료 작업:** 위 자료에서 기능/제약/반례/미정 세부를 추출→아래 담당 CW와 code/real output 연결→아직 없는 실제 창작 동작을 구현. 이미지/기기/AI 실환경 항목은 실제로 실행한 것만 검증 처리.

### PD-11

**작업명:** 전면 시각 디자인과 실제 창작 UX

**추가 최신 사용자 요구:** GAP-041, GAP-042 — [GAP-041~044 원문/결정](MASTER_FOUND_REQUIREMENT_GAPS_20261107.md).

**추가 필독 — 실행 브랜치에만 존재하는 사용자 구상·설계·검증 원문:**
- [BORROWING_LEDGER.md](https://github.com/ronarkim-max/creative-workstation/blob/cw/p3-p7/docs/working/BORROWING_LEDGER.md) — §4b EDGE-VCV 케이블 UX; §1·3·4 기술 차용·배포 고지 (BRANCH-ONLY-25-MAP-V1)
- [DESIGN_SYSTEM_V1.md](https://github.com/ronarkim-max/creative-workstation/blob/cw/p3-p7/docs/working/DESIGN_SYSTEM_V1.md) — §E1 USER_STATED 스타일/매체별 색/작품 중심·§E2·E3 Claude 임시 시안 (BRANCH-ONLY-25-MAP-V1)


**인터뷰 원문 단위:** UIR-009, UIR-010, UIR-011, UIR-012, UIR-013, UIR-014, UIR-015, UIR-016, UIR-017, UIR-018, UIR-019, UIR-020, UIR-021, UIR-022, UIR-023, UIR-024, UIR-025, UIR-026, UIR-027, UIR-028, UIR-029, UIR-030, UIR-048, UIR-049, UIR-050, UIR-051, UIR-060, UIR-061, UIR-062, UIR-063, UIR-064, UIR-073, UIR-074, UIR-075, UIR-076, UIR-087, UIR-088, UIR-089, UIR-090 — [90개 정확한 원문 줄/변경 이력](MASTER_INTERVIEW_90_ITEMS_TRACE_20261107.md).

**해당 작업의 추가 원문·미해결·정정:** GAP-001, GAP-014, GAP-015, GAP-017, GAP-018, GAP-021, GAP-028, GAP-032, GAP-039 — [44개 세부 조건 원문 연결](MASTER_FOUND_REQUIREMENT_GAPS_20261107.md).

**확인할 구현·구상 세부:** 전체 사진 22장 기반 Result/Structure/AI/조각 전면 디자인.

**반드시 읽을 원문/정정 (순서대로, 실제 문서 섹션):**

- [AGENTS](https://github.com/ronarkim-max/creative-workstation/blob/main/AGENTS.md) — **읽을 부분:** PHILOSOPHY-OPS-01 / READ-STAGE-01 / 권한
- [Archive 03](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/archive/03_%EC%9D%98%EC%82%AC%EA%B2%B0%EC%A0%95%EA%B8%B0%EB%A1%9D_%EC%97%B0%EB%8C%80%EA%B8%B0_%EC%B1%84%ED%83%9D%EB%B3%B4%EB%A5%98%ED%8F%90%EA%B8%B0.md) — **읽을 부분:** 원문 전체, 특히 결정/예외·후속 정정
- [Issue #40](https://github.com/ronarkim-max/creative-workstation/issues/40) — **읽을 부분:** 전체 설계/22라운드/17댓글
- [Visual Master](https://github.com/ronarkim-max/creative-workstation/blob/codex/ui-detail-references-2026-11-03/docs/references/ui-detail/2026-11-03/VISUAL_REDESIGN_MASTER_RECORD_20261104.md) — **읽을 부분:** §2 사용자 거절/정정 §4 UI 동작 §6 컴포넌트
- [Visual Atlas 22](https://github.com/ronarkim-max/creative-workstation/blob/codex/ui-detail-references-2026-11-03/docs/references/ui-detail/2026-11-03/REFERENCE_ATLAS_22_20261104.md) — **읽을 부분:** 22개 PNG 각각의 분석
- [Visual Brief](https://github.com/ronarkim-max/creative-workstation/blob/codex/ui-detail-references-2026-11-03/docs/references/ui-detail/2026-11-03/CLAUDE_VISUAL_REDESIGN_BRIEF.md) — **읽을 부분:** §1 이미지·§2 보존·§4 실제 UI 적용
- [Images manifest](https://github.com/ronarkim-max/creative-workstation/blob/codex/ui-detail-references-2026-11-03/docs/references/ui-detail/2026-11-03/MANIFEST.md) — **읽을 부분:** 사진 22개 파일별 SHA
- [UI Research](https://github.com/ronarkim-max/creative-workstation/blob/codex/ui-detail-references-2026-11-03/docs/references/ui-detail/2026-11-03/README.md) — **읽을 부분:** 전문 UX 연구
- [Issue #44](https://github.com/ronarkim-max/creative-workstation/issues/44) — **읽을 부분:** 디자인 22장 보존·시각 전면 교체 승인
- [Issue #45](https://github.com/ronarkim-max/creative-workstation/issues/45) — **읽을 부분:** 독립 view pan/zoom·얇은 상단/브라우저
- [Issue #33 댓글 6557927113](https://github.com/ronarkim-max/creative-workstation/issues/33#issuecomment-6557927113) — **읽을 부분:** 최소 노브/파라미터도 아닌 의미 있는 기능 묶음 최종 정정 (해당 댓글 전체)

**착수·종료 작업:** 위 자료에서 기능/제약/반례/미정 세부를 추출→아래 담당 CW와 code/real output 연결→아직 없는 실제 창작 동작을 구현. 이미지/기기/AI 실환경 항목은 실제로 실행한 것만 검증 처리.

### PD-12

**작업명:** UCR·실행기·실시간·센서/자연 데이터 확장

**추가 최신 사용자 요구:** GAP-043 — [GAP-041~044 원문/결정](MASTER_FOUND_REQUIREMENT_GAPS_20261107.md).

**추가 필독 — 실행 브랜치에만 존재하는 사용자 구상·설계·검증 원문:**
- [CONCEPT_MAP.md](https://github.com/ronarkim-max/creative-workstation/blob/cw/p3-p7/docs/working/CONCEPT_MAP.md) — 단일 graph·runtime/신호/코드 책임 (BRANCH-ONLY-25-MAP-V1)
- [LIMITS.md](https://github.com/ronarkim-max/creative-workstation/blob/cw/p3-p7/docs/working/LIMITS.md) — 현재 한도는 임시 안전/성능 가정, 영구 예술적 제약 아님 (BRANCH-ONLY-25-MAP-V1)
- [OPEN_ISSUES.md](https://github.com/ronarkim-max/creative-workstation/blob/cw/p3-p7/docs/working/OPEN_ISSUES.md) — 현재 미해결 사용자 선택/장치·보안 제약 (BRANCH-ONLY-25-MAP-V1)
- [P3_UCR_SLICE_CW300.md](https://github.com/ronarkim-max/creative-workstation/blob/cw/p3-p7/docs/working/P3_UCR_SLICE_CW300.md) — P3 실제 오디오/입자/그래프 현재 구현과 결손 (BRANCH-ONLY-25-MAP-V1)
- [P4_TIME_LATENCY_CW400.md](https://github.com/ronarkim-max/creative-workstation/blob/cw/p3-p7/docs/working/P4_TIME_LATENCY_CW400.md) — Fast/Shadow/시간·계측 구현 범위 (BRANCH-ONLY-25-MAP-V1)
- [UCR_DESIGN_01.md](https://github.com/ronarkim-max/creative-workstation/blob/cw/p3-p7/docs/working/UCR_DESIGN_01.md) — v3 UCR 저장·외부 node·typed 실행·실제 인과 (BRANCH-ONLY-25-MAP-V1)


**인터뷰 원문 단위:** UIR-001, UIR-002, UIR-003, UIR-004, UIR-035, UIR-036, UIR-037, UIR-038, UIR-052, UIR-053, UIR-054, UIR-055, UIR-060, UIR-061, UIR-062, UIR-063, UIR-064, UIR-069, UIR-070, UIR-071, UIR-072, UIR-073, UIR-074, UIR-075, UIR-076 — [90개 정확한 원문 줄/변경 이력](MASTER_INTERVIEW_90_ITEMS_TRACE_20261107.md).

**해당 작업의 추가 원문·미해결·정정:** GAP-004, GAP-008, GAP-009, GAP-010, GAP-023, GAP-024, GAP-025, GAP-030, GAP-039 — [44개 세부 조건 원문 연결](MASTER_FOUND_REQUIREMENT_GAPS_20261107.md).

**확인할 구현·구상 세부:** UCR 전문 실행/동기/센서/시간/성능.

**반드시 읽을 원문/정정 (순서대로, 실제 문서 섹션):**

- [AGENTS](https://github.com/ronarkim-max/creative-workstation/blob/main/AGENTS.md) — **읽을 부분:** PHILOSOPHY-OPS-01 / READ-STAGE-01 / 권한
- [Archive 03](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/archive/03_%EC%9D%98%EC%82%AC%EA%B2%B0%EC%A0%95%EA%B8%B0%EB%A1%9D_%EC%97%B0%EB%8C%80%EA%B8%B0_%EC%B1%84%ED%83%9D%EB%B3%B4%EB%A5%98%ED%8F%90%EA%B8%B0.md) — **읽을 부분:** 원문 전체, 특히 결정/예외·후속 정정
- [Issue #40](https://github.com/ronarkim-max/creative-workstation/issues/40) — **읽을 부분:** 전체 설계/22라운드/17댓글
- [Archive 13](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/archive/13_ArtCraft%EC%8B%9D_AI%EA%B8%B0%EB%B0%98_%EB%8F%85%EB%A6%BD%EC%9E%AC%EA%B5%AC%ED%98%84_%EC%A3%BC%EC%A0%84%EB%9E%B5.md) — **읽을 부분:** 원문 전체, 특히 결정/예외·후속 정정
- [Archive 14](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/archive/14_%EC%98%A4%EB%94%94%EC%98%A4_GPU_%EC%9D%B4%EB%B2%A4%ED%8A%B8_%ED%86%B5%ED%95%A9%EA%B7%B8%EB%9E%98%ED%94%84_%EC%8B%A4%ED%96%89%EB%AA%A8%EB%8D%B8_%EA%B3%B5%EC%8B%9D%EB%B9%84%EA%B5%90%EC%97%B0%EA%B5%AC.md) — **읽을 부분:** 원문 전체, 특히 결정/예외·후속 정정
- [Archive 15](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/archive/15_%EB%8B%A8%EC%9D%BC%EC%9E%91%ED%92%88_%ED%86%B5%ED%95%A9%EC%8B%A4%ED%96%89_%EC%A0%80%EC%A7%80%EC%97%B0_%EC%95%84%ED%82%A4%ED%85%8D%EC%B2%98_%EC%9E%AC%EA%B2%80%ED%86%A0.md) — **읽을 부분:** 원문 전체, 특히 결정/예외·후속 정정
- [Archive 18](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/archive/18_%EC%8B%A4%EC%8B%9C%EA%B0%84_AI_%EC%9D%B8%EA%B0%84_%EB%8F%99%EC%8B%9C%ED%8E%B8%EC%A7%91_%EB%AC%B4%EC%A4%91%EB%8B%A8_%EC%A0%81%EC%9A%A9_%EC%95%84%ED%82%A4%ED%85%8D%EC%B2%98_%EC%97%B0%EA%B5%AC.md) — **읽을 부분:** 원문 전체, 특히 결정/예외·후속 정정
- [Archive 19](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/archive/19_%EB%B3%80%EA%B2%BD%EC%A0%81%EC%9A%A9%EC%8B%9C%EC%A0%90_%EA%B3%B5%ED%86%B5%EC%8B%9C%EA%B0%84%EC%B6%95_%EA%B5%90%EC%B0%A8%EB%A7%A4%EC%B2%B4_%EB%8F%99%EA%B8%B0%ED%99%94_UX_%EC%97%B0%EA%B5%AC.md) — **읽을 부분:** 원문 전체, 특히 결정/예외·후속 정정
- [Archive 20](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/archive/20_%EC%A0%80%EC%A7%80%EC%97%B0_%EC%B6%9C%EB%A0%A5_%EC%8B%A4%EC%B8%A1%EB%8F%99%EA%B8%B0%ED%99%94_%EC%BA%98%EB%A6%AC%EB%B8%8C%EB%A0%88%EC%9D%B4%EC%85%98_%EC%97%B0%EA%B5%AC.md) — **읽을 부분:** 원문 전체, 특히 결정/예외·후속 정정
- [Archive 21](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/archive/21_%ED%86%B5%ED%95%A9%EA%B7%B8%EB%9E%98%ED%94%84_%EC%BB%B4%ED%8C%8C%EC%9D%BC%EB%9F%AC_%EB%A9%94%EB%AA%A8%EB%A6%AC_GPU_CPU_%EC%A0%80%EC%A7%80%EC%97%B0_%EC%B5%9C%EC%A0%81%ED%99%94_%EA%B3%B5%EC%8B%9D%EC%97%B0%EA%B5%AC.md) — **읽을 부분:** 원문 전체, 특히 결정/예외·후속 정정
- [UCR](https://github.com/ronarkim-max/creative-workstation/blob/cw/p3-p7/docs/working/UCR_DESIGN_01.md) — **읽을 부분:** 저장 v3·공통 작품 실제 연결
- [P3](https://github.com/ronarkim-max/creative-workstation/blob/cw/p3-p7/docs/working/P3_UCR_SLICE_CW300.md) — **읽을 부분:** 실제 audio/visual 실행 증거·남은 부분
- [P4](https://github.com/ronarkim-max/creative-workstation/blob/cw/p3-p7/docs/working/P4_TIME_LATENCY_CW400.md) — **읽을 부분:** Fast/Shadow/실측 제한

**착수·종료 작업:** 위 자료에서 기능/제약/반례/미정 세부를 추출→아래 담당 CW와 code/real output 연결→아직 없는 실제 창작 동작을 구현. 이미지/기기/AI 실환경 항목은 실제로 실행한 것만 검증 처리.

### PD-13

**작업명:** 외부 전문 프로그램·호환성·AI 기술자

**추가 최신 사용자 요구:** GAP-044 — [GAP-041~044 원문/결정](MASTER_FOUND_REQUIREMENT_GAPS_20261107.md).

**추가 필독 — 실행 브랜치에만 존재하는 사용자 구상·설계·검증 원문:**
- [BUGFIX_PLAN_20261106.md](https://github.com/ronarkim-max/creative-workstation/blob/cw/p3-p7/docs/working/BUGFIX_PLAN_20261106.md) — 실제 Windows 테스트·사용자 정정·미확인 버그 (BRANCH-ONLY-25-MAP-V1)
- [MORNING_20261104.md](https://github.com/ronarkim-max/creative-workstation/blob/cw/p3-p7/docs/working/MORNING_20261104.md) — 당시 외부 TD/Blender/Max 단계의 구현/미검증 이력 (BRANCH-ONLY-25-MAP-V1)
- [OPEN_ISSUES.md](https://github.com/ronarkim-max/creative-workstation/blob/cw/p3-p7/docs/working/OPEN_ISSUES.md) — 현재 미해결 사용자 선택/장치·보안 제약 (BRANCH-ONLY-25-MAP-V1)
- [REAL_APP_CHECKLIST.md](https://github.com/ronarkim-max/creative-workstation/blob/cw/p3-p7/docs/working/REAL_APP_CHECKLIST.md) — 실제 Windows·TD·Blender·Max 검증 항목 (BRANCH-ONLY-25-MAP-V1)
- [TRUST_BOUNDARY_CW207.md](https://github.com/ronarkim-max/creative-workstation/blob/cw/p3-p7/docs/working/TRUST_BOUNDARY_CW207.md) — 외부 데이터/브리지 비밀·권한 신뢰 경계 (BRANCH-ONLY-25-MAP-V1)
- [VISUAL01_A_DESIGN.md](https://github.com/ronarkim-max/creative-workstation/blob/cw/p3-p7/docs/working/VISUAL01_A_DESIGN.md) — TD/Blender 실제 구조를 Result 선택/해체/Mock 교체 (BRANCH-ONLY-25-MAP-V1)


**인터뷰 원문 단위:** UIR-022, UIR-023, UIR-024, UIR-025, UIR-026, UIR-031, UIR-032, UIR-033, UIR-034 — [90개 정확한 원문 줄/변경 이력](MASTER_INTERVIEW_90_ITEMS_TRACE_20261107.md).

**해당 작업의 추가 원문·미해결·정정:** GAP-002, GAP-003, GAP-005, GAP-006, GAP-011, GAP-012, GAP-013, GAP-027, GAP-040 — [44개 세부 조건 원문 연결](MASTER_FOUND_REQUIREMENT_GAPS_20261107.md).

**확인할 구현·구상 세부:** 전문 앱 실제 연동·AI 기술자/안전.

**반드시 읽을 원문/정정 (순서대로, 실제 문서 섹션):**

- [AGENTS](https://github.com/ronarkim-max/creative-workstation/blob/main/AGENTS.md) — **읽을 부분:** PHILOSOPHY-OPS-01 / READ-STAGE-01 / 권한
- [Archive 03](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/archive/03_%EC%9D%98%EC%82%AC%EA%B2%B0%EC%A0%95%EA%B8%B0%EB%A1%9D_%EC%97%B0%EB%8C%80%EA%B8%B0_%EC%B1%84%ED%83%9D%EB%B3%B4%EB%A5%98%ED%8F%90%EA%B8%B0.md) — **읽을 부분:** 원문 전체, 특히 결정/예외·후속 정정
- [Issue #40](https://github.com/ronarkim-max/creative-workstation/issues/40) — **읽을 부분:** 전체 설계/22라운드/17댓글
- [Archive 11](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/archive/11_%ED%98%B8%ED%99%98%EC%84%B1_%EC%9E%90%EC%9C%A8%EC%84%B1_%EB%B3%B4%EC%9E%A5%EB%B2%94%EC%9C%84_%EC%95%84%ED%82%A4%ED%85%8D%EC%B2%98_%EA%B2%80%EC%A6%9D%EC%97%B0%EA%B5%AC.md) — **읽을 부분:** 원문 전체, 특히 결정/예외·후속 정정
- [Archive 12](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/archive/12_%EC%99%B8%EB%B6%80%EB%8F%84%EA%B5%AC_%EB%8C%80%EC%B2%B4_AI%EC%9A%B0%EC%84%A0_%EC%9E%90%EC%B2%B4%EC%97%94%EC%A7%84_%EB%B9%84%EC%83%81%EA%B3%84%ED%9A%8D.md) — **읽을 부분:** 원문 전체, 특히 결정/예외·후속 정정
- [Archive 13](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/archive/13_ArtCraft%EC%8B%9D_AI%EA%B8%B0%EB%B0%98_%EB%8F%85%EB%A6%BD%EC%9E%AC%EA%B5%AC%ED%98%84_%EC%A3%BC%EC%A0%84%EB%9E%B5.md) — **읽을 부분:** 원문 전체, 특히 결정/예외·후속 정정
- [Issue #30](https://github.com/ronarkim-max/creative-workstation/issues/30) — **읽을 부분:** 실제 로컬 AI·TD/Max/Blender 연동
- [Issue #46](https://github.com/ronarkim-max/creative-workstation/issues/46) — **읽을 부분:** 전문가급 AI 설계
- [AICAP](https://github.com/ronarkim-max/creative-workstation/blob/docs/ai-pro-01-complete-record-20261104/docs/working/AI_PRO_01_TOOL_CAPABILITY_MATRIX_20261104.md) — **읽을 부분:** 외부 프로그램 능력 표
- [EXT](https://github.com/ronarkim-max/creative-workstation/blob/cw/p3-p7/docs/working/VISUAL01_A_DESIGN.md) — **읽을 부분:** TD/Blender 실제 구조
- [CONNSTAT](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/working/CONNECTION_STATUS.md) — **읽을 부분:** TD/Blender/Max 검증

**착수·종료 작업:** 위 자료에서 기능/제약/반례/미정 세부를 추출→아래 담당 CW와 code/real output 연결→아직 없는 실제 창작 동작을 구현. 이미지/기기/AI 실환경 항목은 실제로 실행한 것만 검증 처리.

### PD-14

**작업명:** 제품화·저장·복구·성능·배포·비교

**초기 자동개발 브랜치에만 있는 기록(역사/현재 사용자 개발 원칙 대조):**
- [`docs/research/runner-e2e-test.md`](https://github.com/ronarkim-max/creative-workstation/blob/claude/issue-3-20261031-144148/docs/research/runner-e2e-test.md) — 초기 자동개발 E2E 단일 줄 시험 기록; 창작 설계 원문 아님
- [`docs/research/runner-check-only-e2e.md`](https://github.com/ronarkim-max/creative-workstation/blob/codex/one-shot-e2e-issue-11/docs/research/runner-check-only-e2e.md) — 제한형 runner check-only 스모크 시험 기록; 제품 동작 승인 아님
- [`tools/claude-runner/STREAMED_OPUS.md`](https://github.com/ronarkim-max/creative-workstation/blob/codex/streamed-opus/tools/claude-runner/STREAMED_OPUS.md) — 사용자 명시 속도·품질·구독/인증·토큰 보호, 자동 재시도/성공 보장 경계


**추가 최신 사용자 요구:** GAP-043, GAP-044 — [GAP-041~044 원문/결정](MASTER_FOUND_REQUIREMENT_GAPS_20261107.md).

**추가 필독 — 실행 브랜치에만 존재하는 사용자 구상·설계·검증 원문:**
- [BORROWING_LEDGER.md](https://github.com/ronarkim-max/creative-workstation/blob/cw/p3-p7/docs/working/BORROWING_LEDGER.md) — §4b EDGE-VCV 케이블 UX; §1·3·4 기술 차용·배포 고지 (BRANCH-ONLY-25-MAP-V1)
- [BUGFIX_PLAN_20261106.md](https://github.com/ronarkim-max/creative-workstation/blob/cw/p3-p7/docs/working/BUGFIX_PLAN_20261106.md) — 실제 Windows 테스트·사용자 정정·미확인 버그 (BRANCH-ONLY-25-MAP-V1)
- [DEV_CHECKS.md](https://github.com/ronarkim-max/creative-workstation/blob/cw/p3-p7/docs/working/DEV_CHECKS.md) — 회귀 보전·CI·실제 결과·빠른 검사 원칙 (BRANCH-ONLY-25-MAP-V1)
- [EVIDENCE_PACKET.md](https://github.com/ronarkim-max/creative-workstation/blob/cw/p3-p7/docs/working/EVIDENCE_PACKET.md) — 실제 코드·테스트/Windows 등급 인계 포맷 (BRANCH-ONLY-25-MAP-V1)
- [LIBRARY_STORE_CW204.md](https://github.com/ronarkim-max/creative-workstation/blob/cw/p3-p7/docs/working/LIBRARY_STORE_CW204.md) — 사용자 승인 저장소의 실측/권한/복원 (BRANCH-ONLY-25-MAP-V1)
- [LIMITS.md](https://github.com/ronarkim-max/creative-workstation/blob/cw/p3-p7/docs/working/LIMITS.md) — 현재 한도는 임시 안전/성능 가정, 영구 예술적 제약 아님 (BRANCH-ONLY-25-MAP-V1)
- [OPEN_ISSUES.md](https://github.com/ronarkim-max/creative-workstation/blob/cw/p3-p7/docs/working/OPEN_ISSUES.md) — 현재 미해결 사용자 선택/장치·보안 제약 (BRANCH-ONLY-25-MAP-V1)
- [README.md](https://github.com/ronarkim-max/creative-workstation/blob/cw/p3-p7/docs/working/README.md) — 문서 정본/원문·요약 우선순위와 읽는 과정 (BRANCH-ONLY-25-MAP-V1)
- [REAL_APP_CHECKLIST.md](https://github.com/ronarkim-max/creative-workstation/blob/cw/p3-p7/docs/working/REAL_APP_CHECKLIST.md) — 실제 Windows·TD·Blender·Max 검증 항목 (BRANCH-ONLY-25-MAP-V1)
- [STATUS_REGISTRY.md](https://github.com/ronarkim-max/creative-workstation/blob/cw/p3-p7/docs/working/STATUS_REGISTRY.md) — 승인/구현/테스트/실앱 증거 등급 (BRANCH-ONLY-25-MAP-V1)
- [TRUST_BOUNDARY_CW207.md](https://github.com/ronarkim-max/creative-workstation/blob/cw/p3-p7/docs/working/TRUST_BOUNDARY_CW207.md) — 외부 데이터/브리지 비밀·권한 신뢰 경계 (BRANCH-ONLY-25-MAP-V1)


**인터뷰 원문 단위:** UIR-001, UIR-002, UIR-003, UIR-004, UIR-031, UIR-032, UIR-033, UIR-034, UIR-043, UIR-044, UIR-045, UIR-046, UIR-047, UIR-048, UIR-049, UIR-050, UIR-051, UIR-052, UIR-053, UIR-054, UIR-055, UIR-087, UIR-088, UIR-089, UIR-090 — [90개 정확한 원문 줄/변경 이력](MASTER_INTERVIEW_90_ITEMS_TRACE_20261107.md).

**해당 작업의 추가 원문·미해결·정정:** GAP-020, GAP-021, GAP-026, GAP-027, GAP-029, GAP-032, GAP-033, GAP-034, GAP-037 — [44개 세부 조건 원문 연결](MASTER_FOUND_REQUIREMENT_GAPS_20261107.md).

**확인할 구현·구상 세부:** 작품 저장/배포·창작 과제 비교·실앱 품질.

**반드시 읽을 원문/정정 (순서대로, 실제 문서 섹션):**

- [AGENTS](https://github.com/ronarkim-max/creative-workstation/blob/main/AGENTS.md) — **읽을 부분:** PHILOSOPHY-OPS-01 / READ-STAGE-01 / 권한
- [Archive 03](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/archive/03_%EC%9D%98%EC%82%AC%EA%B2%B0%EC%A0%95%EA%B8%B0%EB%A1%9D_%EC%97%B0%EB%8C%80%EA%B8%B0_%EC%B1%84%ED%83%9D%EB%B3%B4%EB%A5%98%ED%8F%90%EA%B8%B0.md) — **읽을 부분:** 원문 전체, 특히 결정/예외·후속 정정
- [Issue #40](https://github.com/ronarkim-max/creative-workstation/issues/40) — **읽을 부분:** 전체 설계/22라운드/17댓글
- [Archive 22](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/archive/22_%ED%94%84%EB%A1%9C%EC%A0%9D%ED%8A%B8_%EB%AA%A9%EC%A0%81_%EC%98%88%EC%88%A0%EC%A0%81%EB%B0%A9%ED%96%A5_%EA%B0%9C%EB%B0%9C%ED%8C%90%EB%8B%A8%EA%B8%B0%EC%A4%80_%EB%A6%AC%EB%A7%88%EC%9D%B8%EB%93%9C.md) — **읽을 부분:** 원문 전체, 특히 결정/예외·후속 정정
- [Archive 23](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/archive/23_%EC%83%88%EB%A1%9C%EC%9A%B4_%EC%B0%BD%EC%9E%91%EB%B0%A9%EC%8B%9D_%ED%95%B5%EC%8B%AC%EC%9B%90%EB%A6%AC%EC%99%80_%EC%9E%91%EC%97%85%EA%B2%BD%ED%97%98_%EC%84%A0%EC%96%B8%EC%84%9C.md) — **읽을 부분:** 원문 전체, 특히 결정/예외·후속 정정
- [Archive 05](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/archive/05_%EA%B3%B5%EC%8B%9D%EB%A7%A4%EB%89%B4%EC%96%BC_%EB%B9%84%EA%B5%90%EC%A1%B0%EC%82%AC_%EB%A0%88%EC%A7%80%EC%8A%A4%ED%84%B0.md) — **읽을 부분:** 원문 전체, 특히 결정/예외·후속 정정
- [Archive 08](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/archive/08_AI_%EC%8A%A4%ED%82%AC_%EB%9D%BC%EC%9D%B4%EB%B8%8C%EB%9F%AC%EB%A6%AC_%EB%B0%8F_AI%EC%B9%9C%ED%99%94_%EC%BD%94%EB%93%9C_%EC%95%84%ED%82%A4%ED%85%8D%EC%B2%98_%EC%97%B0%EA%B5%AC.md) — **읽을 부분:** 원문 전체, 특히 결정/예외·후속 정정
- [REQ](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/working/USER_REQUIREMENTS_INTERVIEW.md) — **읽을 부분:** 1~22라운드
- [OPEN](https://github.com/ronarkim-max/creative-workstation/blob/cw/p3-p7/docs/working/OPEN_ISSUES.md) — **읽을 부분:** 현재 남은 구상/결정/실앱
- [AUDIT](https://github.com/ronarkim-max/creative-workstation/blob/docs/comprehensive-audit-20261105/docs/working/COMPREHENSIVE_QUALITY_AND_PHILOSOPHY_AUDIT_20261105.md) — **읽을 부분:** Q-1~25·미완/철학 감

**착수·종료 작업:** 위 자료에서 기능/제약/반례/미정 세부를 추출→아래 담당 CW와 code/real output 연결→아직 없는 실제 창작 동작을 구현. 이미지/기기/AI 실환경 항목은 실제로 실행한 것만 검증 처리.

### PD-15

**작업명:** 선택적 확장 — 당장 본체 완료 요건 아님

**인터뷰 원문 단위:** UIR-005, UIR-006, UIR-007, UIR-008, UIR-035, UIR-036, UIR-037, UIR-038, UIR-039, UIR-040, UIR-041, UIR-042, UIR-073, UIR-074, UIR-075, UIR-076, UIR-081, UIR-082, UIR-083 — [90개 정확한 원문 줄/변경 이력](MASTER_INTERVIEW_90_ITEMS_TRACE_20261107.md).

**해당 작업의 추가 원문·미해결·정정:** GAP-026, GAP-036 — [44개 세부 조건 원문 연결](MASTER_FOUND_REQUIREMENT_GAPS_20261107.md).

**확인할 구현·구상 세부:** 선택적 확장/후순위 의도와 실사용 게이트.

**반드시 읽을 원문/정정 (순서대로, 실제 문서 섹션):**

- [AGENTS](https://github.com/ronarkim-max/creative-workstation/blob/main/AGENTS.md) — **읽을 부분:** PHILOSOPHY-OPS-01 / READ-STAGE-01 / 권한
- [Archive 03](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/archive/03_%EC%9D%98%EC%82%AC%EA%B2%B0%EC%A0%95%EA%B8%B0%EB%A1%9D_%EC%97%B0%EB%8C%80%EA%B8%B0_%EC%B1%84%ED%83%9D%EB%B3%B4%EB%A5%98%ED%8F%90%EA%B8%B0.md) — **읽을 부분:** 원문 전체, 특히 결정/예외·후속 정정
- [Issue #40](https://github.com/ronarkim-max/creative-workstation/issues/40) — **읽을 부분:** 전체 설계/22라운드/17댓글
- [DM7](https://github.com/ronarkim-max/creative-workstation/blob/docs/domino-009-temporal-branch-weaving-20261106/docs/working/DOMINO_007_TRANSFORMATION_AS_INSTRUMENT_20261106.md) — **읽을 부분:** FULL_DESIGN 전체
- [DM8](https://github.com/ronarkim-max/creative-workstation/blob/docs/domino-009-temporal-branch-weaving-20261106/docs/working/DOMINO_008_CREATIVE_TEMPORAL_MULTIPLICITY_20261106.md) — **읽을 부분:** FULL_DESIGN 전체
- [DM9](https://github.com/ronarkim-max/creative-workstation/blob/docs/domino-009-temporal-branch-weaving-20261106/docs/working/DOMINO_009_TEMPORAL_BRANCH_WEAVING_20261106.md) — **읽을 부분:** FULL_DESIGN 전체
- [DM10](https://github.com/ronarkim-max/creative-workstation/blob/docs/domino-009-temporal-branch-weaving-20261106/docs/working/DOMINO_010_PHENOMENON_IDENTITY_CONTINUITY_20261106.md) — **읽을 부분:** FULL_DESIGN 전체
- [TIMING](https://github.com/ronarkim-max/creative-workstation/blob/docs/decision-timing-evidence-20261106/docs/working/DECISION_TIMING_PLAN_20261106.md) — **읽을 부분:** G0~G5 유예

**착수·종료 작업:** 위 자료에서 기능/제약/반례/미정 세부를 추출→아래 담당 CW와 code/real output 연결→아직 없는 실제 창작 동작을 구현. 이미지/기기/AI 실환경 항목은 실제로 실행한 것만 검증 처리.


## 2. CW 101개 — 각각 읽을 원문과 반드시 확인할 내용

아래 표의 각 링크는 실제 원본 저장 위치다. 공통 자료(AGENTS, 최신 사용자 결정, 소스 인벤토리, 현재 실행 코드)는 항상 적용하되 이 표에서는 해당 CW와 직접 연결되는 자료를 나열한다.

### CW-000

**작업명:** 현재 저장소 기준선 재획득

**추가 필독 — 실행 브랜치에만 존재하는 사용자 구상·설계·검증 원문:**
- [STATUS_REGISTRY.md](https://github.com/ronarkim-max/creative-workstation/blob/cw/p3-p7/docs/working/STATUS_REGISTRY.md) — 승인/구현/테스트/실앱 증거 등급 (BRANCH-ONLY-25-MAP-V1)
- [history/CURRENT_STATE_2026-10-31_to_2026-11-04.md](https://github.com/ronarkim-max/creative-workstation/blob/cw/p3-p7/docs/working/history/CURRENT_STATE_2026-10-31_to_2026-11-04.md) — 과거 구현·시점 기록(최신 아님) (BRANCH-ONLY-25-MAP-V1)


**이 CW에서 원문과 실제 코드를 대조할 주제:** 저장소 HEAD·미병합 브랜치·실제 실행 상태 / CW-000 정본 대조.

**필독 정확한 원문 위치:**
- [AGENTS](https://github.com/ronarkim-max/creative-workstation/blob/main/AGENTS.md) — PHILOSOPHY-OPS-01 / READ-STAGE-01 / 권한
- [VISION](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/working/PROJECT_VISION.md) — 전반·철학
- [Archive 03](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/archive/03_%EC%9D%98%EC%82%AC%EA%B2%B0%EC%A0%95%EA%B8%B0%EB%A1%9D_%EC%97%B0%EB%8C%80%EA%B8%B0_%EC%B1%84%ED%83%9D%EB%B3%B4%EB%A5%98%ED%8F%90%EA%B8%B0.md) — 원문 전체, 특히 결정/예외·후속 정정
- [Issue #7](https://github.com/ronarkim-max/creative-workstation/issues/7) — 누적 사용자 결정 및 작업 보고 68댓글
- [DOCSTATE](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/working/CURRENT_STATE.md) — 현재 상태·역사적 구현
- [TASKS](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/working/TASKS.md) — 상태·검증 보고(과거 snapshot)
- [OPEN](https://github.com/ronarkim-max/creative-workstation/blob/cw/p3-p7/docs/working/OPEN_ISSUES.md) — 현재 남은 구상/결정/실앱

**완료 전 확인:** 관련 원문·최근 승인·기각안 → 실제 코드의 호출 경로 → 사용자가 보는 결과/편집 가능성 → 테스트/실앱 등급 → 미구현/유예/다른 담당 CW 기록. 사용자 작품에 실질적으로 연결되지 않는 코드만으로 전체 완료 판정 금지.

### CW-001

**작업명:** 모든 파일 유형과 소스 근거 인덱싱

**추가 필독 — 실행 브랜치에만 존재하는 사용자 구상·설계·검증 원문:**
- [README.md](https://github.com/ronarkim-max/creative-workstation/blob/cw/p3-p7/docs/working/README.md) — 문서 정본/원문·요약 우선순위와 읽는 과정 (BRANCH-ONLY-25-MAP-V1)
- [history/TASKS_2026-10-31_to_2026-11-05.md](https://github.com/ronarkim-max/creative-workstation/blob/cw/p3-p7/docs/working/history/TASKS_2026-10-31_to_2026-11-05.md) — 과거 작업 목록(현재 TODO 아님) (BRANCH-ONLY-25-MAP-V1)


**해당 작업의 추가 원문·미해결·정정:** GAP-029 — [44개 세부 조건 원문 연결](MASTER_FOUND_REQUIREMENT_GAPS_20261107.md).

**이 CW에서 원문과 실제 코드를 대조할 주제:** 원문·요약·Issue/PR·PNG를 한 출처 목록으로 검색; 누락 인덱스.

**필독 정확한 원문 위치:**
- [AGENTS](https://github.com/ronarkim-max/creative-workstation/blob/main/AGENTS.md) — PHILOSOPHY-OPS-01 / READ-STAGE-01 / 권한
- [VISION](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/working/PROJECT_VISION.md) — 전반·철학
- [Archive 03](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/archive/03_%EC%9D%98%EC%82%AC%EA%B2%B0%EC%A0%95%EA%B8%B0%EB%A1%9D_%EC%97%B0%EB%8C%80%EA%B8%B0_%EC%B1%84%ED%83%9D%EB%B3%B4%EB%A5%98%ED%8F%90%EA%B8%B0.md) — 원문 전체, 특히 결정/예외·후속 정정
- [Issue #7](https://github.com/ronarkim-max/creative-workstation/issues/7) — 누적 사용자 결정 및 작업 보고 68댓글
- [DOCSTATE](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/working/CURRENT_STATE.md) — 현재 상태·역사적 구현
- [Archive 00](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/archive/00_%EC%83%88%EB%8C%80%ED%99%94_%EC%9D%B8%EA%B3%84%EC%95%88%EB%82%B4.md) — 원문 전체, 특히 결정/예외·후속 정정

**완료 전 확인:** 관련 원문·최근 승인·기각안 → 실제 코드의 호출 경로 → 사용자가 보는 결과/편집 가능성 → 테스트/실앱 등급 → 미구현/유예/다른 담당 CW 기록. 사용자 작품에 실질적으로 연결되지 않는 코드만으로 전체 완료 판정 금지.

### CW-002

**작업명:** READ-STAGE-01 실제 준수 검증

**추가 필독 — 실행 브랜치에만 존재하는 사용자 구상·설계·검증 원문:**
- [README.md](https://github.com/ronarkim-max/creative-workstation/blob/cw/p3-p7/docs/working/README.md) — 문서 정본/원문·요약 우선순위와 읽는 과정 (BRANCH-ONLY-25-MAP-V1)


**이 CW에서 원문과 실제 코드를 대조할 주제:** 철학 전문 우선, 작업별 원문 전문 재독.

**필독 정확한 원문 위치:**
- [AGENTS](https://github.com/ronarkim-max/creative-workstation/blob/main/AGENTS.md) — PHILOSOPHY-OPS-01 / READ-STAGE-01 / 권한
- [VISION](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/working/PROJECT_VISION.md) — 전반·철학
- [Archive 03](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/archive/03_%EC%9D%98%EC%82%AC%EA%B2%B0%EC%A0%95%EA%B8%B0%EB%A1%9D_%EC%97%B0%EB%8C%80%EA%B8%B0_%EC%B1%84%ED%83%9D%EB%B3%B4%EB%A5%98%ED%8F%90%EA%B8%B0.md) — 원문 전체, 특히 결정/예외·후속 정정
- [Issue #7](https://github.com/ronarkim-max/creative-workstation/issues/7) — 누적 사용자 결정 및 작업 보고 68댓글
- [DOCSTATE](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/working/CURRENT_STATE.md) — 현재 상태·역사적 구현
- [TECH](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/working/CREATIVE_TECHNOLOGY_RESEARCH_PHILOSOPHY.md) — 공식기술 조사·차용·재발명
- [TIMINGSRC](https://github.com/ronarkim-max/creative-workstation/blob/docs/decision-timing-evidence-20261106/docs/working/DECISION_TIMING_SOURCE_RECORD_20261106.md) — 사용자 구상 원문/AI 호출 범위 정정

**완료 전 확인:** 관련 원문·최근 승인·기각안 → 실제 코드의 호출 경로 → 사용자가 보는 결과/편집 가능성 → 테스트/실앱 등급 → 미구현/유예/다른 담당 CW 기록. 사용자 작품에 실질적으로 연결되지 않는 코드만으로 전체 완료 판정 금지.

### CW-003

**작업명:** 설계 상태와 구현 상태 재분류

**추가 필독 — 실행 브랜치에만 존재하는 사용자 구상·설계·검증 원문:**
- [OPEN_ISSUES.md](https://github.com/ronarkim-max/creative-workstation/blob/cw/p3-p7/docs/working/OPEN_ISSUES.md) — 현재 미해결 사용자 선택/장치·보안 제약 (BRANCH-ONLY-25-MAP-V1)
- [STATUS_REGISTRY.md](https://github.com/ronarkim-max/creative-workstation/blob/cw/p3-p7/docs/working/STATUS_REGISTRY.md) — 승인/구현/테스트/실앱 증거 등급 (BRANCH-ONLY-25-MAP-V1)


**해당 작업의 추가 원문·미해결·정정:** GAP-031 — [44개 세부 조건 원문 연결](MASTER_FOUND_REQUIREMENT_GAPS_20261107.md).

**이 CW에서 원문과 실제 코드를 대조할 주제:** 승인/제안/구현/실앱을 나누고 과거 기각/수정 검산.

**필독 정확한 원문 위치:**
- [AGENTS](https://github.com/ronarkim-max/creative-workstation/blob/main/AGENTS.md) — PHILOSOPHY-OPS-01 / READ-STAGE-01 / 권한
- [VISION](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/working/PROJECT_VISION.md) — 전반·철학
- [Archive 03](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/archive/03_%EC%9D%98%EC%82%AC%EA%B2%B0%EC%A0%95%EA%B8%B0%EB%A1%9D_%EC%97%B0%EB%8C%80%EA%B8%B0_%EC%B1%84%ED%83%9D%EB%B3%B4%EB%A5%98%ED%8F%90%EA%B8%B0.md) — 원문 전체, 특히 결정/예외·후속 정정
- [Issue #7](https://github.com/ronarkim-max/creative-workstation/issues/7) — 누적 사용자 결정 및 작업 보고 68댓글
- [DOCSTATE](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/working/CURRENT_STATE.md) — 현재 상태·역사적 구현
- [DEC](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/working/DECISIONS_CURRENT.md) — 최신 사용자 정정·결정
- [AUDIT](https://github.com/ronarkim-max/creative-workstation/blob/docs/comprehensive-audit-20261105/docs/working/COMPREHENSIVE_QUALITY_AND_PHILOSOPHY_AUDIT_20261105.md) — Q-1~25·미완/철학 감
- [Issue #40](https://github.com/ronarkim-max/creative-workstation/issues/40) — 전체 설계/22라운드/17댓글

**완료 전 확인:** 관련 원문·최근 승인·기각안 → 실제 코드의 호출 경로 → 사용자가 보는 결과/편집 가능성 → 테스트/실앱 등급 → 미구현/유예/다른 담당 CW 기록. 사용자 작품에 실질적으로 연결되지 않는 코드만으로 전체 완료 판정 금지.

### CW-004

**작업명:** 자동·수동 검사 기준선 실제 실행

**초기 자동개발 브랜치에만 있는 기록(역사/현재 사용자 개발 원칙 대조):**
- [`docs/research/runner-check-only-e2e.md`](https://github.com/ronarkim-max/creative-workstation/blob/codex/one-shot-e2e-issue-11/docs/research/runner-check-only-e2e.md) — 제한형 runner check-only 스모크 시험 기록; 제품 동작 승인 아님
- [`tools/claude-runner/STREAMED_OPUS.md`](https://github.com/ronarkim-max/creative-workstation/blob/codex/streamed-opus/tools/claude-runner/STREAMED_OPUS.md) — 사용자 명시 속도·품질·구독/인증·토큰 보호, 자동 재시도/성공 보장 경계


**추가 필독 — 실행 브랜치에만 존재하는 사용자 구상·설계·검증 원문:**
- [DEV_CHECKS.md](https://github.com/ronarkim-max/creative-workstation/blob/cw/p3-p7/docs/working/DEV_CHECKS.md) — 회귀 보전·CI·실제 결과·빠른 검사 원칙 (BRANCH-ONLY-25-MAP-V1)


**해당 작업의 추가 원문·미해결·정정:** GAP-033, GAP-037 — [44개 세부 조건 원문 연결](MASTER_FOUND_REQUIREMENT_GAPS_20261107.md).

**이 CW에서 원문과 실제 코드를 대조할 주제:** 실제 테스트·CI·프로그램·모델·장치 경계.

**필독 정확한 원문 위치:**
- [AGENTS](https://github.com/ronarkim-max/creative-workstation/blob/main/AGENTS.md) — PHILOSOPHY-OPS-01 / READ-STAGE-01 / 권한
- [VISION](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/working/PROJECT_VISION.md) — 전반·철학
- [Archive 03](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/archive/03_%EC%9D%98%EC%82%AC%EA%B2%B0%EC%A0%95%EA%B8%B0%EB%A1%9D_%EC%97%B0%EB%8C%80%EA%B8%B0_%EC%B1%84%ED%83%9D%EB%B3%B4%EB%A5%98%ED%8F%90%EA%B8%B0.md) — 원문 전체, 특히 결정/예외·후속 정정
- [Issue #7](https://github.com/ronarkim-max/creative-workstation/issues/7) — 누적 사용자 결정 및 작업 보고 68댓글
- [DOCSTATE](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/working/CURRENT_STATE.md) — 현재 상태·역사적 구현
- [PROCESS](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/working/DEV_PROCESS.md) — 개발 프로세스·개발 패킷
- [OPEN](https://github.com/ronarkim-max/creative-workstation/blob/cw/p3-p7/docs/working/OPEN_ISSUES.md) — 현재 남은 구상/결정/실앱

**완료 전 확인:** 관련 원문·최근 승인·기각안 → 실제 코드의 호출 경로 → 사용자가 보는 결과/편집 가능성 → 테스트/실앱 등급 → 미구현/유예/다른 담당 CW 기록. 사용자 작품에 실질적으로 연결되지 않는 코드만으로 전체 완료 판정 금지.

### CW-005

**작업명:** TEST-INVENTORY와 CI 커버리지 무결성

**추가 필독 — 실행 브랜치에만 존재하는 사용자 구상·설계·검증 원문:**
- [DEV_CHECKS.md](https://github.com/ronarkim-max/creative-workstation/blob/cw/p3-p7/docs/working/DEV_CHECKS.md) — 회귀 보전·CI·실제 결과·빠른 검사 원칙 (BRANCH-ONLY-25-MAP-V1)


**해당 작업의 추가 원문·미해결·정정:** GAP-033 — [44개 세부 조건 원문 연결](MASTER_FOUND_REQUIREMENT_GAPS_20261107.md).

**이 CW에서 원문과 실제 코드를 대조할 주제:** 테스트 목록/실앱·Mock 분리·CI coverage.

**필독 정확한 원문 위치:**
- [AGENTS](https://github.com/ronarkim-max/creative-workstation/blob/main/AGENTS.md) — PHILOSOPHY-OPS-01 / READ-STAGE-01 / 권한
- [VISION](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/working/PROJECT_VISION.md) — 전반·철학
- [Archive 03](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/archive/03_%EC%9D%98%EC%82%AC%EA%B2%B0%EC%A0%95%EA%B8%B0%EB%A1%9D_%EC%97%B0%EB%8C%80%EA%B8%B0_%EC%B1%84%ED%83%9D%EB%B3%B4%EB%A5%98%ED%8F%90%EA%B8%B0.md) — 원문 전체, 특히 결정/예외·후속 정정
- [Issue #7](https://github.com/ronarkim-max/creative-workstation/issues/7) — 누적 사용자 결정 및 작업 보고 68댓글
- [DOCSTATE](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/working/CURRENT_STATE.md) — 현재 상태·역사적 구현
- [AUDIT](https://github.com/ronarkim-max/creative-workstation/blob/docs/comprehensive-audit-20261105/docs/working/COMPREHENSIVE_QUALITY_AND_PHILOSOPHY_AUDIT_20261105.md) — Q-1~25·미완/철학 감
- [P3](https://github.com/ronarkim-max/creative-workstation/blob/cw/p3-p7/docs/working/P3_UCR_SLICE_CW300.md) — 실제 audio/visual 실행 증거·남은 부분

**완료 전 확인:** 관련 원문·최근 승인·기각안 → 실제 코드의 호출 경로 → 사용자가 보는 결과/편집 가능성 → 테스트/실앱 등급 → 미구현/유예/다른 담당 CW 기록. 사용자 작품에 실질적으로 연결되지 않는 코드만으로 전체 완료 판정 금지.

### CW-006

**작업명:** 중복 구현·상태 저장소 책임 지도

**이 CW에서 원문과 실제 코드를 대조할 주제:** 실제 graph/state/command 단일화와 중복 구현.

**필독 정확한 원문 위치:**
- [AGENTS](https://github.com/ronarkim-max/creative-workstation/blob/main/AGENTS.md) — PHILOSOPHY-OPS-01 / READ-STAGE-01 / 권한
- [VISION](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/working/PROJECT_VISION.md) — 전반·철학
- [Archive 03](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/archive/03_%EC%9D%98%EC%82%AC%EA%B2%B0%EC%A0%95%EA%B8%B0%EB%A1%9D_%EC%97%B0%EB%8C%80%EA%B8%B0_%EC%B1%84%ED%83%9D%EB%B3%B4%EB%A5%98%ED%8F%90%EA%B8%B0.md) — 원문 전체, 특히 결정/예외·후속 정정
- [Issue #7](https://github.com/ronarkim-max/creative-workstation/issues/7) — 누적 사용자 결정 및 작업 보고 68댓글
- [DOCSTATE](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/working/CURRENT_STATE.md) — 현재 상태·역사적 구현
- [Archive 15](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/archive/15_%EB%8B%A8%EC%9D%BC%EC%9E%91%ED%92%88_%ED%86%B5%ED%95%A9%EC%8B%A4%ED%96%89_%EC%A0%80%EC%A7%80%EC%97%B0_%EC%95%84%ED%82%A4%ED%85%8D%EC%B2%98_%EC%9E%AC%EA%B2%80%ED%86%A0.md) — 원문 전체, 특히 결정/예외·후속 정정
- [UCR](https://github.com/ronarkim-max/creative-workstation/blob/cw/p3-p7/docs/working/UCR_DESIGN_01.md) — 저장 v3·공통 작품 실제 연결
- [Command research](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/research/R-UI001-T03-command-undo.md) — 작품 Command/Undo 기술 근거
- [P3](https://github.com/ronarkim-max/creative-workstation/blob/cw/p3-p7/docs/working/P3_UCR_SLICE_CW300.md) — 실제 audio/visual 실행 증거·남은 부분

**완료 전 확인:** 관련 원문·최근 승인·기각안 → 실제 코드의 호출 경로 → 사용자가 보는 결과/편집 가능성 → 테스트/실앱 등급 → 미구현/유예/다른 담당 CW 기록. 사용자 작품에 실질적으로 연결되지 않는 코드만으로 전체 완료 판정 금지.

### CW-007

**작업명:** 두 가지 종단간 창작 기준 작품 고정

**추가 필독 — 실행 브랜치에만 존재하는 사용자 구상·설계·검증 원문:**
- [BENCHMARK_WORKS_CW007.md](https://github.com/ronarkim-max/creative-workstation/blob/cw/p3-p7/docs/working/BENCHMARK_WORKS_CW007.md) — 실제 기준 작품·Mock 신호와 real output 구별 (BRANCH-ONLY-25-MAP-V1)


**해당 작업의 추가 원문·미해결·정정:** GAP-017 — [44개 세부 조건 원문 연결](MASTER_FOUND_REQUIREMENT_GAPS_20261107.md).

**이 CW에서 원문과 실제 코드를 대조할 주제:** AI 제작→완성 작품→추출→재조립 두 사용자 시나리오.

**필독 정확한 원문 위치:**
- [AGENTS](https://github.com/ronarkim-max/creative-workstation/blob/main/AGENTS.md) — PHILOSOPHY-OPS-01 / READ-STAGE-01 / 권한
- [VISION](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/working/PROJECT_VISION.md) — 전반·철학
- [Archive 03](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/archive/03_%EC%9D%98%EC%82%AC%EA%B2%B0%EC%A0%95%EA%B8%B0%EB%A1%9D_%EC%97%B0%EB%8C%80%EA%B8%B0_%EC%B1%84%ED%83%9D%EB%B3%B4%EB%A5%98%ED%8F%90%EA%B8%B0.md) — 원문 전체, 특히 결정/예외·후속 정정
- [Issue #7](https://github.com/ronarkim-max/creative-workstation/issues/7) — 누적 사용자 결정 및 작업 보고 68댓글
- [DOCSTATE](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/working/CURRENT_STATE.md) — 현재 상태·역사적 구현
- [Archive 22](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/archive/22_%ED%94%84%EB%A1%9C%EC%A0%9D%ED%8A%B8_%EB%AA%A9%EC%A0%81_%EC%98%88%EC%88%A0%EC%A0%81%EB%B0%A9%ED%96%A5_%EA%B0%9C%EB%B0%9C%ED%8C%90%EB%8B%A8%EA%B8%B0%EC%A4%80_%EB%A6%AC%EB%A7%88%EC%9D%B8%EB%93%9C.md) — 원문 전체, 특히 결정/예외·후속 정정
- [Archive 23](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/archive/23_%EC%83%88%EB%A1%9C%EC%9A%B4_%EC%B0%BD%EC%9E%91%EB%B0%A9%EC%8B%9D_%ED%95%B5%EC%8B%AC%EC%9B%90%EB%A6%AC%EC%99%80_%EC%9E%91%EC%97%85%EA%B2%BD%ED%97%98_%EC%84%A0%EC%96%B8%EC%84%9C.md) — 원문 전체, 특히 결정/예외·후속 정정
- [Issue #40](https://github.com/ronarkim-max/creative-workstation/issues/40) — 전체 설계/22라운드/17댓글
- [Archive 25](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/archive/25_%ED%8F%AC%EC%B0%A9%EB%B6%80%EB%B6%84_%EC%9E%90%EC%9C%A0%ED%95%B4%EC%B2%B4_%EB%B3%80%ED%98%95_%EC%9E%AC%EC%A1%B0%ED%95%A9_%EC%9D%B4%EC%8B%9D_%EC%B0%BD%EC%9E%91%EC%8B%9C%EC%8A%A4%ED%85%9C_%EC%97%B0%EA%B5%AC.md) — 원문 전체, 특히 결정/예외·후속 정정

**완료 전 확인:** 관련 원문·최근 승인·기각안 → 실제 코드의 호출 경로 → 사용자가 보는 결과/편집 가능성 → 테스트/실앱 등급 → 미구현/유예/다른 담당 CW 기록. 사용자 작품에 실질적으로 연결되지 않는 코드만으로 전체 완료 판정 금지.

### CW-008

**작업명:** 문서 진실성 및 오래된 안내 정리

**추가 필독 — 실행 브랜치에만 존재하는 사용자 구상·설계·검증 원문:**
- [README.md](https://github.com/ronarkim-max/creative-workstation/blob/cw/p3-p7/docs/working/README.md) — 문서 정본/원문·요약 우선순위와 읽는 과정 (BRANCH-ONLY-25-MAP-V1)
- [STATUS_REGISTRY.md](https://github.com/ronarkim-max/creative-workstation/blob/cw/p3-p7/docs/working/STATUS_REGISTRY.md) — 승인/구현/테스트/실앱 증거 등급 (BRANCH-ONLY-25-MAP-V1)
- [history/CURRENT_STATE_2026-10-31_to_2026-11-04.md](https://github.com/ronarkim-max/creative-workstation/blob/cw/p3-p7/docs/working/history/CURRENT_STATE_2026-10-31_to_2026-11-04.md) — 과거 구현·시점 기록(최신 아님) (BRANCH-ONLY-25-MAP-V1)
- [history/TASKS_2026-10-31_to_2026-11-05.md](https://github.com/ronarkim-max/creative-workstation/blob/cw/p3-p7/docs/working/history/TASKS_2026-10-31_to_2026-11-05.md) — 과거 작업 목록(현재 TODO 아님) (BRANCH-ONLY-25-MAP-V1)


**해당 작업의 추가 원문·미해결·정정:** GAP-029 — [44개 세부 조건 원문 연결](MASTER_FOUND_REQUIREMENT_GAPS_20261107.md).

**이 CW에서 원문과 실제 코드를 대조할 주제:** 문서 오류 수정·정본/시점/원문 이력 보존.

**필독 정확한 원문 위치:**
- [AGENTS](https://github.com/ronarkim-max/creative-workstation/blob/main/AGENTS.md) — PHILOSOPHY-OPS-01 / READ-STAGE-01 / 권한
- [VISION](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/working/PROJECT_VISION.md) — 전반·철학
- [Archive 03](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/archive/03_%EC%9D%98%EC%82%AC%EA%B2%B0%EC%A0%95%EA%B8%B0%EB%A1%9D_%EC%97%B0%EB%8C%80%EA%B8%B0_%EC%B1%84%ED%83%9D%EB%B3%B4%EB%A5%98%ED%8F%90%EA%B8%B0.md) — 원문 전체, 특히 결정/예외·후속 정정
- [Issue #7](https://github.com/ronarkim-max/creative-workstation/issues/7) — 누적 사용자 결정 및 작업 보고 68댓글
- [DOCSTATE](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/working/CURRENT_STATE.md) — 현재 상태·역사적 구현
- [DEC](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/working/DECISIONS_CURRENT.md) — 최신 사용자 정정·결정
- [AUDIT](https://github.com/ronarkim-max/creative-workstation/blob/docs/comprehensive-audit-20261105/docs/working/COMPREHENSIVE_QUALITY_AND_PHILOSOPHY_AUDIT_20261105.md) — Q-1~25·미완/철학 감

**완료 전 확인:** 관련 원문·최근 승인·기각안 → 실제 코드의 호출 경로 → 사용자가 보는 결과/편집 가능성 → 테스트/실앱 등급 → 미구현/유예/다른 담당 CW 기록. 사용자 작품에 실질적으로 연결되지 않는 코드만으로 전체 완료 판정 금지.

### CW-009

**작업명:** Claude→ChatGPT 검증 인계 자동 형식 확립

**초기 자동개발 브랜치에만 있는 기록(역사/현재 사용자 개발 원칙 대조):**
- [`docs/research/runner-e2e-test.md`](https://github.com/ronarkim-max/creative-workstation/blob/claude/issue-3-20261031-144148/docs/research/runner-e2e-test.md) — 초기 자동개발 E2E 단일 줄 시험 기록; 창작 설계 원문 아님
- [`docs/research/runner-check-only-e2e.md`](https://github.com/ronarkim-max/creative-workstation/blob/codex/one-shot-e2e-issue-11/docs/research/runner-check-only-e2e.md) — 제한형 runner check-only 스모크 시험 기록; 제품 동작 승인 아님
- [`tools/claude-runner/STREAMED_OPUS.md`](https://github.com/ronarkim-max/creative-workstation/blob/codex/streamed-opus/tools/claude-runner/STREAMED_OPUS.md) — 사용자 명시 속도·품질·구독/인증·토큰 보호, 자동 재시도/성공 보장 경계


**추가 필독 — 실행 브랜치에만 존재하는 사용자 구상·설계·검증 원문:**
- [DEV_CHECKS.md](https://github.com/ronarkim-max/creative-workstation/blob/cw/p3-p7/docs/working/DEV_CHECKS.md) — 회귀 보전·CI·실제 결과·빠른 검사 원칙 (BRANCH-ONLY-25-MAP-V1)
- [EVIDENCE_PACKET.md](https://github.com/ronarkim-max/creative-workstation/blob/cw/p3-p7/docs/working/EVIDENCE_PACKET.md) — 실제 코드·테스트/Windows 등급 인계 포맷 (BRANCH-ONLY-25-MAP-V1)
- [README.md](https://github.com/ronarkim-max/creative-workstation/blob/cw/p3-p7/docs/working/README.md) — 문서 정본/원문·요약 우선순위와 읽는 과정 (BRANCH-ONLY-25-MAP-V1)


**해당 작업의 추가 원문·미해결·정정:** GAP-029, GAP-033 — [44개 세부 조건 원문 연결](MASTER_FOUND_REQUIREMENT_GAPS_20261107.md).

**이 CW에서 원문과 실제 코드를 대조할 주제:** Claude 구현→ChatGPT 원문·코드 독립검증 증거.

**필독 정확한 원문 위치:**
- [AGENTS](https://github.com/ronarkim-max/creative-workstation/blob/main/AGENTS.md) — PHILOSOPHY-OPS-01 / READ-STAGE-01 / 권한
- [VISION](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/working/PROJECT_VISION.md) — 전반·철학
- [Archive 03](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/archive/03_%EC%9D%98%EC%82%AC%EA%B2%B0%EC%A0%95%EA%B8%B0%EB%A1%9D_%EC%97%B0%EB%8C%80%EA%B8%B0_%EC%B1%84%ED%83%9D%EB%B3%B4%EB%A5%98%ED%8F%90%EA%B8%B0.md) — 원문 전체, 특히 결정/예외·후속 정정
- [Issue #7](https://github.com/ronarkim-max/creative-workstation/issues/7) — 누적 사용자 결정 및 작업 보고 68댓글
- [DOCSTATE](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/working/CURRENT_STATE.md) — 현재 상태·역사적 구현
- [PROCESS](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/working/DEV_PROCESS.md) — 개발 프로세스·개발 패킷

**완료 전 확인:** 관련 원문·최근 승인·기각안 → 실제 코드의 호출 경로 → 사용자가 보는 결과/편집 가능성 → 테스트/실앱 등급 → 미구현/유예/다른 담당 CW 기록. 사용자 작품에 실질적으로 연결되지 않는 코드만으로 전체 완료 판정 금지.

### CW-100

**작업명:** Windows 빌드 경로와 승인 게이트 판단

**이 CW에서 원문과 실제 코드를 대조할 주제:** 빌드/설치/실행 성공과 승인·원본 보호.

**필독 정확한 원문 위치:**
- [AGENTS](https://github.com/ronarkim-max/creative-workstation/blob/main/AGENTS.md) — PHILOSOPHY-OPS-01 / READ-STAGE-01 / 권한
- [DEC](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/working/DECISIONS_CURRENT.md) — 최신 사용자 정정·결정
- [OPEN](https://github.com/ronarkim-max/creative-workstation/blob/cw/p3-p7/docs/working/OPEN_ISSUES.md) — 현재 남은 구상/결정/실앱
- [CONNSTAT](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/working/CONNECTION_STATUS.md) — TD/Blender/Max 검증
- [Issue #30](https://github.com/ronarkim-max/creative-workstation/issues/30) — 실제 로컬 AI·TD/Max/Blender 연동

**완료 전 확인:** 관련 원문·최근 승인·기각안 → 실제 코드의 호출 경로 → 사용자가 보는 결과/편집 가능성 → 테스트/실앱 등급 → 미구현/유예/다른 담당 CW 기록. 사용자 작품에 실질적으로 연결되지 않는 코드만으로 전체 완료 판정 금지.

### CW-101

**작업명:** 깨끗한 Windows 시제품 실행

**추가 필독 — 실행 브랜치에만 존재하는 사용자 구상·설계·검증 원문:**
- [REAL_APP_CHECKLIST.md](https://github.com/ronarkim-max/creative-workstation/blob/cw/p3-p7/docs/working/REAL_APP_CHECKLIST.md) — 실제 Windows·TD·Blender·Max 검증 항목 (BRANCH-ONLY-25-MAP-V1)


**해당 작업의 추가 원문·미해결·정정:** GAP-013, GAP-037 — [44개 세부 조건 원문 연결](MASTER_FOUND_REQUIREMENT_GAPS_20261107.md).

**이 CW에서 원문과 실제 코드를 대조할 주제:** Windows 실제 실행·장치/모델·버전/증거.

**필독 정확한 원문 위치:**
- [AGENTS](https://github.com/ronarkim-max/creative-workstation/blob/main/AGENTS.md) — PHILOSOPHY-OPS-01 / READ-STAGE-01 / 권한
- [DEC](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/working/DECISIONS_CURRENT.md) — 최신 사용자 정정·결정
- [OPEN](https://github.com/ronarkim-max/creative-workstation/blob/cw/p3-p7/docs/working/OPEN_ISSUES.md) — 현재 남은 구상/결정/실앱
- [CONNSTAT](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/working/CONNECTION_STATUS.md) — TD/Blender/Max 검증
- [Issue #7](https://github.com/ronarkim-max/creative-workstation/issues/7) — 누적 사용자 결정 및 작업 보고 68댓글
- [Issue #7 댓글 6691849274](https://github.com/ronarkim-max/creative-workstation/issues/7#issuecomment-6691849274) — 실제 Windows/TD/Blender 확인
- [Issue #7 댓글 6695033247](https://github.com/ronarkim-max/creative-workstation/issues/7#issuecomment-6695033247) — 실앱 미해결 질문

**완료 전 확인:** 관련 원문·최근 승인·기각안 → 실제 코드의 호출 경로 → 사용자가 보는 결과/편집 가능성 → 테스트/실앱 등급 → 미구현/유예/다른 담당 CW 기록. 사용자 작품에 실질적으로 연결되지 않는 코드만으로 전체 완료 판정 금지.

### CW-102

**작업명:** TouchDesigner 설치 및 영상 수신

**추가 필독 — 실행 브랜치에만 존재하는 사용자 구상·설계·검증 원문:**
- [MORNING_20261104.md](https://github.com/ronarkim-max/creative-workstation/blob/cw/p3-p7/docs/working/MORNING_20261104.md) — 당시 외부 TD/Blender/Max 단계의 구현/미검증 이력 (BRANCH-ONLY-25-MAP-V1)
- [REAL_APP_CHECKLIST.md](https://github.com/ronarkim-max/creative-workstation/blob/cw/p3-p7/docs/working/REAL_APP_CHECKLIST.md) — 실제 Windows·TD·Blender·Max 검증 항목 (BRANCH-ONLY-25-MAP-V1)


**해당 작업의 추가 원문·미해결·정정:** GAP-013 — [44개 세부 조건 원문 연결](MASTER_FOUND_REQUIREMENT_GAPS_20261107.md).

**이 CW에서 원문과 실제 코드를 대조할 주제:** TD 화면 실시간 수신과 실제 출력.

**필독 정확한 원문 위치:**
- [AGENTS](https://github.com/ronarkim-max/creative-workstation/blob/main/AGENTS.md) — PHILOSOPHY-OPS-01 / READ-STAGE-01 / 권한
- [DEC](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/working/DECISIONS_CURRENT.md) — 최신 사용자 정정·결정
- [OPEN](https://github.com/ronarkim-max/creative-workstation/blob/cw/p3-p7/docs/working/OPEN_ISSUES.md) — 현재 남은 구상/결정/실앱
- [CONNSTAT](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/working/CONNECTION_STATUS.md) — TD/Blender/Max 검증
- [Issue #30](https://github.com/ronarkim-max/creative-workstation/issues/30) — 실제 로컬 AI·TD/Max/Blender 연동
- [EXT](https://github.com/ronarkim-max/creative-workstation/blob/cw/p3-p7/docs/working/VISUAL01_A_DESIGN.md) — TD/Blender 실제 구조
- [Issue #7](https://github.com/ronarkim-max/creative-workstation/issues/7) — 누적 사용자 결정 및 작업 보고 68댓글

**완료 전 확인:** 관련 원문·최근 승인·기각안 → 실제 코드의 호출 경로 → 사용자가 보는 결과/편집 가능성 → 테스트/실앱 등급 → 미구현/유예/다른 담당 CW 기록. 사용자 작품에 실질적으로 연결되지 않는 코드만으로 전체 완료 판정 금지.

### CW-103

**작업명:** TouchDesigner 쓰기·Undo·신호 왕복·식 안전

**추가 필독 — 실행 브랜치에만 존재하는 사용자 구상·설계·검증 원문:**
- [BUGFIX_PLAN_20261106.md](https://github.com/ronarkim-max/creative-workstation/blob/cw/p3-p7/docs/working/BUGFIX_PLAN_20261106.md) — 실제 Windows 테스트·사용자 정정·미확인 버그 (BRANCH-ONLY-25-MAP-V1)
- [MORNING_20261104.md](https://github.com/ronarkim-max/creative-workstation/blob/cw/p3-p7/docs/working/MORNING_20261104.md) — 당시 외부 TD/Blender/Max 단계의 구현/미검증 이력 (BRANCH-ONLY-25-MAP-V1)
- [REAL_APP_CHECKLIST.md](https://github.com/ronarkim-max/creative-workstation/blob/cw/p3-p7/docs/working/REAL_APP_CHECKLIST.md) — 실제 Windows·TD·Blender·Max 검증 항목 (BRANCH-ONLY-25-MAP-V1)


**해당 작업의 추가 원문·미해결·정정:** GAP-002, GAP-011, GAP-012 — [44개 세부 조건 원문 연결](MASTER_FOUND_REQUIREMENT_GAPS_20261107.md).

**이 CW에서 원문과 실제 코드를 대조할 주제:** TD 쓰기/외부 Undo·표현식 잠금·원본 보호.

**필독 정확한 원문 위치:**
- [AGENTS](https://github.com/ronarkim-max/creative-workstation/blob/main/AGENTS.md) — PHILOSOPHY-OPS-01 / READ-STAGE-01 / 권한
- [DEC](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/working/DECISIONS_CURRENT.md) — 최신 사용자 정정·결정
- [OPEN](https://github.com/ronarkim-max/creative-workstation/blob/cw/p3-p7/docs/working/OPEN_ISSUES.md) — 현재 남은 구상/결정/실앱
- [CONNSTAT](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/working/CONNECTION_STATUS.md) — TD/Blender/Max 검증
- [EXT](https://github.com/ronarkim-max/creative-workstation/blob/cw/p3-p7/docs/working/VISUAL01_A_DESIGN.md) — TD/Blender 실제 구조
- [Issue #7](https://github.com/ronarkim-max/creative-workstation/issues/7) — 누적 사용자 결정 및 작업 보고 68댓글

**완료 전 확인:** 관련 원문·최근 승인·기각안 → 실제 코드의 호출 경로 → 사용자가 보는 결과/편집 가능성 → 테스트/실앱 등급 → 미구현/유예/다른 담당 CW 기록. 사용자 작품에 실질적으로 연결되지 않는 코드만으로 전체 완료 판정 금지.

### CW-104

**작업명:** Blender 실제 구조·값·실시간 화면

**추가 필독 — 실행 브랜치에만 존재하는 사용자 구상·설계·검증 원문:**
- [BUGFIX_PLAN_20261106.md](https://github.com/ronarkim-max/creative-workstation/blob/cw/p3-p7/docs/working/BUGFIX_PLAN_20261106.md) — 실제 Windows 테스트·사용자 정정·미확인 버그 (BRANCH-ONLY-25-MAP-V1)
- [MORNING_20261104.md](https://github.com/ronarkim-max/creative-workstation/blob/cw/p3-p7/docs/working/MORNING_20261104.md) — 당시 외부 TD/Blender/Max 단계의 구현/미검증 이력 (BRANCH-ONLY-25-MAP-V1)
- [REAL_APP_CHECKLIST.md](https://github.com/ronarkim-max/creative-workstation/blob/cw/p3-p7/docs/working/REAL_APP_CHECKLIST.md) — 실제 Windows·TD·Blender·Max 검증 항목 (BRANCH-ONLY-25-MAP-V1)
- [VISUAL01_A_DESIGN.md](https://github.com/ronarkim-max/creative-workstation/blob/cw/p3-p7/docs/working/VISUAL01_A_DESIGN.md) — TD/Blender 실제 구조를 Result 선택/해체/Mock 교체 (BRANCH-ONLY-25-MAP-V1)


**해당 작업의 추가 원문·미해결·정정:** GAP-003, GAP-005, GAP-012 — [44개 세부 조건 원문 연결](MASTER_FOUND_REQUIREMENT_GAPS_20261107.md).

**이 CW에서 원문과 실제 코드를 대조할 주제:** Blender object/modifier·현재 실제 앱 증거.

**필독 정확한 원문 위치:**
- [AGENTS](https://github.com/ronarkim-max/creative-workstation/blob/main/AGENTS.md) — PHILOSOPHY-OPS-01 / READ-STAGE-01 / 권한
- [DEC](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/working/DECISIONS_CURRENT.md) — 최신 사용자 정정·결정
- [OPEN](https://github.com/ronarkim-max/creative-workstation/blob/cw/p3-p7/docs/working/OPEN_ISSUES.md) — 현재 남은 구상/결정/실앱
- [CONNSTAT](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/working/CONNECTION_STATUS.md) — TD/Blender/Max 검증
- [EXT](https://github.com/ronarkim-max/creative-workstation/blob/cw/p3-p7/docs/working/VISUAL01_A_DESIGN.md) — TD/Blender 실제 구조
- [Issue #30](https://github.com/ronarkim-max/creative-workstation/issues/30) — 실제 로컬 AI·TD/Max/Blender 연동
- [Issue #7](https://github.com/ronarkim-max/creative-workstation/issues/7) — 누적 사용자 결정 및 작업 보고 68댓글

**완료 전 확인:** 관련 원문·최근 승인·기각안 → 실제 코드의 호출 경로 → 사용자가 보는 결과/편집 가능성 → 테스트/실앱 등급 → 미구현/유예/다른 담당 CW 기록. 사용자 작품에 실질적으로 연결되지 않는 코드만으로 전체 완료 판정 금지.

### CW-105

**작업명:** Blender 영상→TD 합성과 이미지 계약

**추가 필독 — 실행 브랜치에만 존재하는 사용자 구상·설계·검증 원문:**
- [BUGFIX_PLAN_20261106.md](https://github.com/ronarkim-max/creative-workstation/blob/cw/p3-p7/docs/working/BUGFIX_PLAN_20261106.md) — 실제 Windows 테스트·사용자 정정·미확인 버그 (BRANCH-ONLY-25-MAP-V1)
- [MORNING_20261104.md](https://github.com/ronarkim-max/creative-workstation/blob/cw/p3-p7/docs/working/MORNING_20261104.md) — 당시 외부 TD/Blender/Max 단계의 구현/미검증 이력 (BRANCH-ONLY-25-MAP-V1)
- [REAL_APP_CHECKLIST.md](https://github.com/ronarkim-max/creative-workstation/blob/cw/p3-p7/docs/working/REAL_APP_CHECKLIST.md) — 실제 Windows·TD·Blender·Max 검증 항목 (BRANCH-ONLY-25-MAP-V1)
- [VISUAL01_A_DESIGN.md](https://github.com/ronarkim-max/creative-workstation/blob/cw/p3-p7/docs/working/VISUAL01_A_DESIGN.md) — TD/Blender 실제 구조를 Result 선택/해체/Mock 교체 (BRANCH-ONLY-25-MAP-V1)


**해당 작업의 추가 원문·미해결·정정:** GAP-006, GAP-013 — [44개 세부 조건 원문 연결](MASTER_FOUND_REQUIREMENT_GAPS_20261107.md).

**이 CW에서 원문과 실제 코드를 대조할 주제:** Blender 이미지→TD 실제 합성·COMBINE-01.

**필독 정확한 원문 위치:**
- [AGENTS](https://github.com/ronarkim-max/creative-workstation/blob/main/AGENTS.md) — PHILOSOPHY-OPS-01 / READ-STAGE-01 / 권한
- [DEC](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/working/DECISIONS_CURRENT.md) — 최신 사용자 정정·결정
- [OPEN](https://github.com/ronarkim-max/creative-workstation/blob/cw/p3-p7/docs/working/OPEN_ISSUES.md) — 현재 남은 구상/결정/실앱
- [CONNSTAT](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/working/CONNECTION_STATUS.md) — TD/Blender/Max 검증
- [EXT](https://github.com/ronarkim-max/creative-workstation/blob/cw/p3-p7/docs/working/VISUAL01_A_DESIGN.md) — TD/Blender 실제 구조
- [Issue #7](https://github.com/ronarkim-max/creative-workstation/issues/7) — 누적 사용자 결정 및 작업 보고 68댓글

**완료 전 확인:** 관련 원문·최근 승인·기각안 → 실제 코드의 호출 경로 → 사용자가 보는 결과/편집 가능성 → 테스트/실앱 등급 → 미구현/유예/다른 담당 CW 기록. 사용자 작품에 실질적으로 연결되지 않는 코드만으로 전체 완료 판정 금지.

### CW-106

**작업명:** Max 9 양방향 연동

**추가 필독 — 실행 브랜치에만 존재하는 사용자 구상·설계·검증 원문:**
- [BUGFIX_PLAN_20261106.md](https://github.com/ronarkim-max/creative-workstation/blob/cw/p3-p7/docs/working/BUGFIX_PLAN_20261106.md) — 실제 Windows 테스트·사용자 정정·미확인 버그 (BRANCH-ONLY-25-MAP-V1)
- [MORNING_20261104.md](https://github.com/ronarkim-max/creative-workstation/blob/cw/p3-p7/docs/working/MORNING_20261104.md) — 당시 외부 TD/Blender/Max 단계의 구현/미검증 이력 (BRANCH-ONLY-25-MAP-V1)
- [REAL_APP_CHECKLIST.md](https://github.com/ronarkim-max/creative-workstation/blob/cw/p3-p7/docs/working/REAL_APP_CHECKLIST.md) — 실제 Windows·TD·Blender·Max 검증 항목 (BRANCH-ONLY-25-MAP-V1)


**이 CW에서 원문과 실제 코드를 대조할 주제:** Max9 패치 읽기/수신/송신·실기기 확인.

**필독 정확한 원문 위치:**
- [AGENTS](https://github.com/ronarkim-max/creative-workstation/blob/main/AGENTS.md) — PHILOSOPHY-OPS-01 / READ-STAGE-01 / 권한
- [DEC](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/working/DECISIONS_CURRENT.md) — 최신 사용자 정정·결정
- [OPEN](https://github.com/ronarkim-max/creative-workstation/blob/cw/p3-p7/docs/working/OPEN_ISSUES.md) — 현재 남은 구상/결정/실앱
- [CONNSTAT](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/working/CONNECTION_STATUS.md) — TD/Blender/Max 검증
- [Issue #30](https://github.com/ronarkim-max/creative-workstation/issues/30) — 실제 로컬 AI·TD/Max/Blender 연동
- [CONN](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/working/CONNECT001.md) — 실제 프로그램 연결

**완료 전 확인:** 관련 원문·최근 승인·기각안 → 실제 코드의 호출 경로 → 사용자가 보는 결과/편집 가능성 → 테스트/실앱 등급 → 미구현/유예/다른 담당 CW 기록. 사용자 작품에 실질적으로 연결되지 않는 코드만으로 전체 완료 판정 금지.

### CW-107

**작업명:** 작품 저장·라이브러리·버전 Windows 복구

**추가 필독 — 실행 브랜치에만 존재하는 사용자 구상·설계·검증 원문:**
- [LIBRARY_STORE_CW204.md](https://github.com/ronarkim-max/creative-workstation/blob/cw/p3-p7/docs/working/LIBRARY_STORE_CW204.md) — 사용자 승인 저장소의 실측/권한/복원 (BRANCH-ONLY-25-MAP-V1)
- [REAL_APP_CHECKLIST.md](https://github.com/ronarkim-max/creative-workstation/blob/cw/p3-p7/docs/working/REAL_APP_CHECKLIST.md) — 실제 Windows·TD·Blender·Max 검증 항목 (BRANCH-ONLY-25-MAP-V1)


**해당 작업의 추가 원문·미해결·정정:** GAP-020 — [44개 세부 조건 원문 연결](MASTER_FOUND_REQUIREMENT_GAPS_20261107.md).

**이 CW에서 원문과 실제 코드를 대조할 주제:** Windows 저장/라이브러리/버전/복구.

**필독 정확한 원문 위치:**
- [AGENTS](https://github.com/ronarkim-max/creative-workstation/blob/main/AGENTS.md) — PHILOSOPHY-OPS-01 / READ-STAGE-01 / 권한
- [DEC](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/working/DECISIONS_CURRENT.md) — 최신 사용자 정정·결정
- [OPEN](https://github.com/ronarkim-max/creative-workstation/blob/cw/p3-p7/docs/working/OPEN_ISSUES.md) — 현재 남은 구상/결정/실앱
- [CONNSTAT](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/working/CONNECTION_STATUS.md) — TD/Blender/Max 검증
- [Archive 08](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/archive/08_AI_%EC%8A%A4%ED%82%AC_%EB%9D%BC%EC%9D%B4%EB%B8%8C%EB%9F%AC%EB%A6%AC_%EB%B0%8F_AI%EC%B9%9C%ED%99%94_%EC%BD%94%EB%93%9C_%EC%95%84%ED%82%A4%ED%85%8D%EC%B2%98_%EC%97%B0%EA%B5%AC.md) — 원문 전체, 특히 결정/예외·후속 정정
- [Archive 09](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/archive/09_%EC%8A%A4%ED%82%AC_%EC%A0%9C%EC%9E%91_%ED%85%8C%EC%8A%A4%ED%8A%B8_%EA%B4%80%EB%A6%AC_UX_%EB%B9%84%EA%B5%90%EC%97%B0%EA%B5%AC.md) — 원문 전체, 특히 결정/예외·후속 정정
- [REQ](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/working/USER_REQUIREMENTS_INTERVIEW.md) — 1~22라운드

**완료 전 확인:** 관련 원문·최근 승인·기각안 → 실제 코드의 호출 경로 → 사용자가 보는 결과/편집 가능성 → 테스트/실앱 등급 → 미구현/유예/다른 담당 CW 기록. 사용자 작품에 실질적으로 연결되지 않는 코드만으로 전체 완료 판정 금지.

### CW-108

**작업명:** Windows 장치 기반 오디오·부하 확인

**추가 필독 — 실행 브랜치에만 존재하는 사용자 구상·설계·검증 원문:**
- [REAL_APP_CHECKLIST.md](https://github.com/ronarkim-max/creative-workstation/blob/cw/p3-p7/docs/working/REAL_APP_CHECKLIST.md) — 실제 Windows·TD·Blender·Max 검증 항목 (BRANCH-ONLY-25-MAP-V1)


**이 CW에서 원문과 실제 코드를 대조할 주제:** 실제 오디오 장치 부하/레이턴시·xrun 계측.

**필독 정확한 원문 위치:**
- [AGENTS](https://github.com/ronarkim-max/creative-workstation/blob/main/AGENTS.md) — PHILOSOPHY-OPS-01 / READ-STAGE-01 / 권한
- [DEC](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/working/DECISIONS_CURRENT.md) — 최신 사용자 정정·결정
- [OPEN](https://github.com/ronarkim-max/creative-workstation/blob/cw/p3-p7/docs/working/OPEN_ISSUES.md) — 현재 남은 구상/결정/실앱
- [CONNSTAT](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/working/CONNECTION_STATUS.md) — TD/Blender/Max 검증
- [Archive 19](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/archive/19_%EB%B3%80%EA%B2%BD%EC%A0%81%EC%9A%A9%EC%8B%9C%EC%A0%90_%EA%B3%B5%ED%86%B5%EC%8B%9C%EA%B0%84%EC%B6%95_%EA%B5%90%EC%B0%A8%EB%A7%A4%EC%B2%B4_%EB%8F%99%EA%B8%B0%ED%99%94_UX_%EC%97%B0%EA%B5%AC.md) — 원문 전체, 특히 결정/예외·후속 정정
- [Archive 20](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/archive/20_%EC%A0%80%EC%A7%80%EC%97%B0_%EC%B6%9C%EB%A0%A5_%EC%8B%A4%EC%B8%A1%EB%8F%99%EA%B8%B0%ED%99%94_%EC%BA%98%EB%A6%AC%EB%B8%8C%EB%A0%88%EC%9D%B4%EC%85%98_%EC%97%B0%EA%B5%AC.md) — 원문 전체, 특히 결정/예외·후속 정정
- [Issue #7 댓글 6691849274](https://github.com/ronarkim-max/creative-workstation/issues/7#issuecomment-6691849274) — 실제 Windows/TD/Blender 확인

**완료 전 확인:** 관련 원문·최근 승인·기각안 → 실제 코드의 호출 경로 → 사용자가 보는 결과/편집 가능성 → 테스트/실앱 등급 → 미구현/유예/다른 담당 CW 기록. 사용자 작품에 실질적으로 연결되지 않는 코드만으로 전체 완료 판정 금지.

### CW-109

**작업명:** 실앱 결함 수정 패킷과 본류 병합 후보

**추가 필독 — 실행 브랜치에만 존재하는 사용자 구상·설계·검증 원문:**
- [BUGFIX_PLAN_20261106.md](https://github.com/ronarkim-max/creative-workstation/blob/cw/p3-p7/docs/working/BUGFIX_PLAN_20261106.md) — 실제 Windows 테스트·사용자 정정·미확인 버그 (BRANCH-ONLY-25-MAP-V1)
- [DEV_CHECKS.md](https://github.com/ronarkim-max/creative-workstation/blob/cw/p3-p7/docs/working/DEV_CHECKS.md) — 회귀 보전·CI·실제 결과·빠른 검사 원칙 (BRANCH-ONLY-25-MAP-V1)
- [REAL_APP_CHECKLIST.md](https://github.com/ronarkim-max/creative-workstation/blob/cw/p3-p7/docs/working/REAL_APP_CHECKLIST.md) — 실제 Windows·TD·Blender·Max 검증 항목 (BRANCH-ONLY-25-MAP-V1)


**이 CW에서 원문과 실제 코드를 대조할 주제:** 실앱 발견 오류를 수정하고 PR 증거.

**필독 정확한 원문 위치:**
- [AGENTS](https://github.com/ronarkim-max/creative-workstation/blob/main/AGENTS.md) — PHILOSOPHY-OPS-01 / READ-STAGE-01 / 권한
- [DEC](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/working/DECISIONS_CURRENT.md) — 최신 사용자 정정·결정
- [OPEN](https://github.com/ronarkim-max/creative-workstation/blob/cw/p3-p7/docs/working/OPEN_ISSUES.md) — 현재 남은 구상/결정/실앱
- [CONNSTAT](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/working/CONNECTION_STATUS.md) — TD/Blender/Max 검증
- [AUDIT](https://github.com/ronarkim-max/creative-workstation/blob/docs/comprehensive-audit-20261105/docs/working/COMPREHENSIVE_QUALITY_AND_PHILOSOPHY_AUDIT_20261105.md) — Q-1~25·미완/철학 감
- [Issue #7 댓글 6695033247](https://github.com/ronarkim-max/creative-workstation/issues/7#issuecomment-6695033247) — 실앱 미해결 질문
- [Issue #7](https://github.com/ronarkim-max/creative-workstation/issues/7) — 누적 사용자 결정 및 작업 보고 68댓글

**완료 전 확인:** 관련 원문·최근 승인·기각안 → 실제 코드의 호출 경로 → 사용자가 보는 결과/편집 가능성 → 테스트/실앱 등급 → 미구현/유예/다른 담당 CW 기록. 사용자 작품에 실질적으로 연결되지 않는 코드만으로 전체 완료 판정 금지.

### CW-110

**작업명:** 시각 MOCK 제거의 기능 보존 게이트

**추가 필독 — 실행 브랜치에만 존재하는 사용자 구상·설계·검증 원문:**
- [BUGFIX_PLAN_20261106.md](https://github.com/ronarkim-max/creative-workstation/blob/cw/p3-p7/docs/working/BUGFIX_PLAN_20261106.md) — 실제 Windows 테스트·사용자 정정·미확인 버그 (BRANCH-ONLY-25-MAP-V1)
- [MORNING_20261104.md](https://github.com/ronarkim-max/creative-workstation/blob/cw/p3-p7/docs/working/MORNING_20261104.md) — 당시 외부 TD/Blender/Max 단계의 구현/미검증 이력 (BRANCH-ONLY-25-MAP-V1)
- [REAL_APP_CHECKLIST.md](https://github.com/ronarkim-max/creative-workstation/blob/cw/p3-p7/docs/working/REAL_APP_CHECKLIST.md) — 실제 Windows·TD·Blender·Max 검증 항목 (BRANCH-ONLY-25-MAP-V1)
- [VISUAL01_A_DESIGN.md](https://github.com/ronarkim-max/creative-workstation/blob/cw/p3-p7/docs/working/VISUAL01_A_DESIGN.md) — TD/Blender 실제 구조를 Result 선택/해체/Mock 교체 (BRANCH-ONLY-25-MAP-V1)


**이 CW에서 원문과 실제 코드를 대조할 주제:** Mock 제거 시 실제 TD/Blender 구조 기반 선택·해체 유지.

**필독 정확한 원문 위치:**
- [AGENTS](https://github.com/ronarkim-max/creative-workstation/blob/main/AGENTS.md) — PHILOSOPHY-OPS-01 / READ-STAGE-01 / 권한
- [DEC](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/working/DECISIONS_CURRENT.md) — 최신 사용자 정정·결정
- [OPEN](https://github.com/ronarkim-max/creative-workstation/blob/cw/p3-p7/docs/working/OPEN_ISSUES.md) — 현재 남은 구상/결정/실앱
- [CONNSTAT](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/working/CONNECTION_STATUS.md) — TD/Blender/Max 검증
- [EXT](https://github.com/ronarkim-max/creative-workstation/blob/cw/p3-p7/docs/working/VISUAL01_A_DESIGN.md) — TD/Blender 실제 구조
- [Issue #38](https://github.com/ronarkim-max/creative-workstation/issues/38) — Result 시간선 없음·50:50
- [Issue #40 댓글 6600051884](https://github.com/ronarkim-max/creative-workstation/issues/40#issuecomment-6600051884) — 기본 포착: 물체·실제 움직임·생성 원리

**완료 전 확인:** 관련 원문·최근 승인·기각안 → 실제 코드의 호출 경로 → 사용자가 보는 결과/편집 가능성 → 테스트/실앱 등급 → 미구현/유예/다른 담당 CW 기록. 사용자 작품에 실질적으로 연결되지 않는 코드만으로 전체 완료 판정 금지.

### CW-200

**작업명:** 통합 명령 계약과 타입 보호

**추가 최신 사용자 요구:** GAP-041 — [GAP-041~044 원문/결정](MASTER_FOUND_REQUIREMENT_GAPS_20261107.md).

**추가 필독 — 실행 브랜치에만 존재하는 사용자 구상·설계·검증 원문:**
- [CONCEPT_MAP.md](https://github.com/ronarkim-max/creative-workstation/blob/cw/p3-p7/docs/working/CONCEPT_MAP.md) — 단일 graph·runtime/신호/코드 책임 (BRANCH-ONLY-25-MAP-V1)
- [UCR_DESIGN_01.md](https://github.com/ronarkim-max/creative-workstation/blob/cw/p3-p7/docs/working/UCR_DESIGN_01.md) — v3 UCR 저장·외부 node·typed 실행·실제 인과 (BRANCH-ONLY-25-MAP-V1)


**이 CW에서 원문과 실제 코드를 대조할 주제:** typed 단일 Command/원본 보호.

**필독 정확한 원문 위치:**
- [AGENTS](https://github.com/ronarkim-max/creative-workstation/blob/main/AGENTS.md) — PHILOSOPHY-OPS-01 / READ-STAGE-01 / 권한
- [HANDOFF](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/working/DESIGN_CLAUDE_20261103.md) — CUT/TRAJ/FRAG/MAP/BIND 승인
- [UCR](https://github.com/ronarkim-max/creative-workstation/blob/cw/p3-p7/docs/working/UCR_DESIGN_01.md) — 저장 v3·공통 작품 실제 연결
- [OPEN](https://github.com/ronarkim-max/creative-workstation/blob/cw/p3-p7/docs/working/OPEN_ISSUES.md) — 현재 남은 구상/결정/실앱
- [Archive 25](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/archive/25_%ED%8F%AC%EC%B0%A9%EB%B6%80%EB%B6%84_%EC%9E%90%EC%9C%A0%ED%95%B4%EC%B2%B4_%EB%B3%80%ED%98%95_%EC%9E%AC%EC%A1%B0%ED%95%A9_%EC%9D%B4%EC%8B%9D_%EC%B0%BD%EC%9E%91%EC%8B%9C%EC%8A%A4%ED%85%9C_%EC%97%B0%EA%B5%AC.md) — 원문 전체, 특히 결정/예외·후속 정정
- [Command research](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/research/R-UI001-T03-command-undo.md) — 작품 Command/Undo 기술 근거
- [Archive 03](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/archive/03_%EC%9D%98%EC%82%AC%EA%B2%B0%EC%A0%95%EA%B8%B0%EB%A1%9D_%EC%97%B0%EB%8C%80%EA%B8%B0_%EC%B1%84%ED%83%9D%EB%B3%B4%EB%A5%98%ED%8F%90%EA%B8%B0.md) — 원문 전체, 특히 결정/예외·후속 정정

**완료 전 확인:** 관련 원문·최근 승인·기각안 → 실제 코드의 호출 경로 → 사용자가 보는 결과/편집 가능성 → 테스트/실앱 등급 → 미구현/유예/다른 담당 CW 기록. 사용자 작품에 실질적으로 연결되지 않는 코드만으로 전체 완료 판정 금지.

### CW-201

**작업명:** GUI·CLI·AI 변경 의미 동등성 확장

**추가 필독 — 실행 브랜치에만 존재하는 사용자 구상·설계·검증 원문:**
- [CONCEPT_MAP.md](https://github.com/ronarkim-max/creative-workstation/blob/cw/p3-p7/docs/working/CONCEPT_MAP.md) — 단일 graph·runtime/신호/코드 책임 (BRANCH-ONLY-25-MAP-V1)


**이 CW에서 원문과 실제 코드를 대조할 주제:** GUI·CLI·AI 동일 작업 명령, 컨텍스트 범위.

**필독 정확한 원문 위치:**
- [AGENTS](https://github.com/ronarkim-max/creative-workstation/blob/main/AGENTS.md) — PHILOSOPHY-OPS-01 / READ-STAGE-01 / 권한
- [HANDOFF](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/working/DESIGN_CLAUDE_20261103.md) — CUT/TRAJ/FRAG/MAP/BIND 승인
- [UCR](https://github.com/ronarkim-max/creative-workstation/blob/cw/p3-p7/docs/working/UCR_DESIGN_01.md) — 저장 v3·공통 작품 실제 연결
- [OPEN](https://github.com/ronarkim-max/creative-workstation/blob/cw/p3-p7/docs/working/OPEN_ISSUES.md) — 현재 남은 구상/결정/실앱
- [Archive 08](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/archive/08_AI_%EC%8A%A4%ED%82%AC_%EB%9D%BC%EC%9D%B4%EB%B8%8C%EB%9F%AC%EB%A6%AC_%EB%B0%8F_AI%EC%B9%9C%ED%99%94_%EC%BD%94%EB%93%9C_%EC%95%84%ED%82%A4%ED%85%8D%EC%B2%98_%EC%97%B0%EA%B5%AC.md) — 원문 전체, 특히 결정/예외·후속 정정
- [Issue #33](https://github.com/ronarkim-max/creative-workstation/issues/33) — AI 진입점 여러 사용자 정정
- [Issue #33 댓글 6557927113](https://github.com/ronarkim-max/creative-workstation/issues/33#issuecomment-6557927113) — 최소 노브/파라미터도 아닌 의미 있는 기능 묶음 최종 정정

**완료 전 확인:** 관련 원문·최근 승인·기각안 → 실제 코드의 호출 경로 → 사용자가 보는 결과/편집 가능성 → 테스트/실앱 등급 → 미구현/유예/다른 담당 CW 기록. 사용자 작품에 실질적으로 연결되지 않는 코드만으로 전체 완료 판정 금지.

### CW-202

**작업명:** 데이터 형식·v2→v3 호환성

**이 CW에서 원문과 실제 코드를 대조할 주제:** v2→v3/외부 노드 migration·손상 방지.

**필독 정확한 원문 위치:**
- [AGENTS](https://github.com/ronarkim-max/creative-workstation/blob/main/AGENTS.md) — PHILOSOPHY-OPS-01 / READ-STAGE-01 / 권한
- [HANDOFF](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/working/DESIGN_CLAUDE_20261103.md) — CUT/TRAJ/FRAG/MAP/BIND 승인
- [UCR](https://github.com/ronarkim-max/creative-workstation/blob/cw/p3-p7/docs/working/UCR_DESIGN_01.md) — 저장 v3·공통 작품 실제 연결
- [OPEN](https://github.com/ronarkim-max/creative-workstation/blob/cw/p3-p7/docs/working/OPEN_ISSUES.md) — 현재 남은 구상/결정/실앱
- [DEC](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/working/DECISIONS_CURRENT.md) — 최신 사용자 정정·결정
- [REQQUEUE](https://github.com/ronarkim-max/creative-workstation/blob/cw/p3-p7/docs/working/DECISION_REQUESTS.md) — 질문 원문·최신 승인

**완료 전 확인:** 관련 원문·최근 승인·기각안 → 실제 코드의 호출 경로 → 사용자가 보는 결과/편집 가능성 → 테스트/실앱 등급 → 미구현/유예/다른 담당 CW 기록. 사용자 작품에 실질적으로 연결되지 않는 코드만으로 전체 완료 판정 금지.

### CW-203

**작업명:** 안전한 작업 복구의 범위 확장

**인터뷰 원문 단위:** UIR-031, UIR-032, UIR-033, UIR-034, UIR-087, UIR-088, UIR-089, UIR-090 — [90개 정확한 원문 줄/변경 이력](MASTER_INTERVIEW_90_ITEMS_TRACE_20261107.md).

**해당 작업의 추가 원문·미해결·정정:** GAP-020 — [44개 세부 조건 원문 연결](MASTER_FOUND_REQUIREMENT_GAPS_20261107.md).

**이 CW에서 원문과 실제 코드를 대조할 주제:** Undo 세션/버전/백업/원본 유지.

**필독 정확한 원문 위치:**
- [AGENTS](https://github.com/ronarkim-max/creative-workstation/blob/main/AGENTS.md) — PHILOSOPHY-OPS-01 / READ-STAGE-01 / 권한
- [HANDOFF](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/working/DESIGN_CLAUDE_20261103.md) — CUT/TRAJ/FRAG/MAP/BIND 승인
- [UCR](https://github.com/ronarkim-max/creative-workstation/blob/cw/p3-p7/docs/working/UCR_DESIGN_01.md) — 저장 v3·공통 작품 실제 연결
- [OPEN](https://github.com/ronarkim-max/creative-workstation/blob/cw/p3-p7/docs/working/OPEN_ISSUES.md) — 현재 남은 구상/결정/실앱
- [Archive 10](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/archive/10_%EC%8B%A4%ED%97%98%EA%B2%B0%EA%B3%BC_%EB%B6%80%EB%B6%84%EC%B1%84%ED%83%9D_%EC%B6%A9%EB%8F%8C%ED%95%B4%EA%B2%B0_UX_%EC%97%B0%EA%B5%AC.md) — 원문 전체, 특히 결정/예외·후속 정정
- [Command research](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/research/R-UI001-T03-command-undo.md) — 작품 Command/Undo 기술 근거
- [REQ](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/working/USER_REQUIREMENTS_INTERVIEW.md) — 1~22라운드

**완료 전 확인:** 관련 원문·최근 승인·기각안 → 실제 코드의 호출 경로 → 사용자가 보는 결과/편집 가능성 → 테스트/실앱 등급 → 미구현/유예/다른 담당 CW 기록. 사용자 작품에 실질적으로 연결되지 않는 코드만으로 전체 완료 판정 금지.

### CW-204

**작업명:** 라이브러리 자산 저장 기반

**추가 필독 — 실행 브랜치에만 존재하는 사용자 구상·설계·검증 원문:**
- [LIBRARY_STORE_CW204.md](https://github.com/ronarkim-max/creative-workstation/blob/cw/p3-p7/docs/working/LIBRARY_STORE_CW204.md) — 사용자 승인 저장소의 실측/권한/복원 (BRANCH-ONLY-25-MAP-V1)


**인터뷰 원문 단위:** UIR-018, UIR-019, UIR-020, UIR-021, UIR-043, UIR-044, UIR-045, UIR-046, UIR-047, UIR-084, UIR-085, UIR-086 — [90개 정확한 원문 줄/변경 이력](MASTER_INTERVIEW_90_ITEMS_TRACE_20261107.md).

**이 CW에서 원문과 실제 코드를 대조할 주제:** Fragment/asset 영속 저장, Windows/IndexedDB.

**필독 정확한 원문 위치:**
- [AGENTS](https://github.com/ronarkim-max/creative-workstation/blob/main/AGENTS.md) — PHILOSOPHY-OPS-01 / READ-STAGE-01 / 권한
- [HANDOFF](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/working/DESIGN_CLAUDE_20261103.md) — CUT/TRAJ/FRAG/MAP/BIND 승인
- [UCR](https://github.com/ronarkim-max/creative-workstation/blob/cw/p3-p7/docs/working/UCR_DESIGN_01.md) — 저장 v3·공통 작품 실제 연결
- [OPEN](https://github.com/ronarkim-max/creative-workstation/blob/cw/p3-p7/docs/working/OPEN_ISSUES.md) — 현재 남은 구상/결정/실앱
- [Archive 08](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/archive/08_AI_%EC%8A%A4%ED%82%AC_%EB%9D%BC%EC%9D%B4%EB%B8%8C%EB%9F%AC%EB%A6%AC_%EB%B0%8F_AI%EC%B9%9C%ED%99%94_%EC%BD%94%EB%93%9C_%EC%95%84%ED%82%A4%ED%85%8D%EC%B2%98_%EC%97%B0%EA%B5%AC.md) — 원문 전체, 특히 결정/예외·후속 정정
- [Archive 09](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/archive/09_%EC%8A%A4%ED%82%AC_%EC%A0%9C%EC%9E%91_%ED%85%8C%EC%8A%A4%ED%8A%B8_%EA%B4%80%EB%A6%AC_UX_%EB%B9%84%EA%B5%90%EC%97%B0%EA%B5%AC.md) — 원문 전체, 특히 결정/예외·후속 정정
- [REQ](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/working/USER_REQUIREMENTS_INTERVIEW.md) — 1~22라운드

**완료 전 확인:** 관련 원문·최근 승인·기각안 → 실제 코드의 호출 경로 → 사용자가 보는 결과/편집 가능성 → 테스트/실앱 등급 → 미구현/유예/다른 담당 CW 기록. 사용자 작품에 실질적으로 연결되지 않는 코드만으로 전체 완료 판정 금지.

### CW-205

**작업명:** 라이브러리 파일 import/export와 전송

**추가 필독 — 실행 브랜치에만 존재하는 사용자 구상·설계·검증 원문:**
- [LIBRARY_STORE_CW204.md](https://github.com/ronarkim-max/creative-workstation/blob/cw/p3-p7/docs/working/LIBRARY_STORE_CW204.md) — 사용자 승인 저장소의 실측/권한/복원 (BRANCH-ONLY-25-MAP-V1)


**인터뷰 원문 단위:** UIR-043, UIR-044, UIR-045, UIR-046, UIR-047 — [90개 정확한 원문 줄/변경 이력](MASTER_INTERVIEW_90_ITEMS_TRACE_20261107.md).

**해당 작업의 추가 원문·미해결·정정:** GAP-034 — [44개 세부 조건 원문 연결](MASTER_FOUND_REQUIREMENT_GAPS_20261107.md).

**이 CW에서 원문과 실제 코드를 대조할 주제:** Library 자산 파일 전달/다른 작품 재사용.

**필독 정확한 원문 위치:**
- [AGENTS](https://github.com/ronarkim-max/creative-workstation/blob/main/AGENTS.md) — PHILOSOPHY-OPS-01 / READ-STAGE-01 / 권한
- [HANDOFF](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/working/DESIGN_CLAUDE_20261103.md) — CUT/TRAJ/FRAG/MAP/BIND 승인
- [UCR](https://github.com/ronarkim-max/creative-workstation/blob/cw/p3-p7/docs/working/UCR_DESIGN_01.md) — 저장 v3·공통 작품 실제 연결
- [OPEN](https://github.com/ronarkim-max/creative-workstation/blob/cw/p3-p7/docs/working/OPEN_ISSUES.md) — 현재 남은 구상/결정/실앱
- [Archive 08](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/archive/08_AI_%EC%8A%A4%ED%82%AC_%EB%9D%BC%EC%9D%B4%EB%B8%8C%EB%9F%AC%EB%A6%AC_%EB%B0%8F_AI%EC%B9%9C%ED%99%94_%EC%BD%94%EB%93%9C_%EC%95%84%ED%82%A4%ED%85%8D%EC%B2%98_%EC%97%B0%EA%B5%AC.md) — 원문 전체, 특히 결정/예외·후속 정정
- [REQ](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/working/USER_REQUIREMENTS_INTERVIEW.md) — 1~22라운드
- [Issue #40](https://github.com/ronarkim-max/creative-workstation/issues/40) — 전체 설계/22라운드/17댓글

**완료 전 확인:** 관련 원문·최근 승인·기각안 → 실제 코드의 호출 경로 → 사용자가 보는 결과/편집 가능성 → 테스트/실앱 등급 → 미구현/유예/다른 담당 CW 기록. 사용자 작품에 실질적으로 연결되지 않는 코드만으로 전체 완료 판정 금지.

### CW-206

**작업명:** 외부 ACK·Undo와 작품 트랜잭션 일관성

**해당 작업의 추가 원문·미해결·정정:** GAP-002, GAP-003, GAP-012 — [44개 세부 조건 원문 연결](MASTER_FOUND_REQUIREMENT_GAPS_20261107.md).

**이 CW에서 원문과 실제 코드를 대조할 주제:** 외부 ACK/Undo, TD 수동조작 및 ROUTE-UNDO-VALUE.

**필독 정확한 원문 위치:**
- [AGENTS](https://github.com/ronarkim-max/creative-workstation/blob/main/AGENTS.md) — PHILOSOPHY-OPS-01 / READ-STAGE-01 / 권한
- [HANDOFF](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/working/DESIGN_CLAUDE_20261103.md) — CUT/TRAJ/FRAG/MAP/BIND 승인
- [UCR](https://github.com/ronarkim-max/creative-workstation/blob/cw/p3-p7/docs/working/UCR_DESIGN_01.md) — 저장 v3·공통 작품 실제 연결
- [OPEN](https://github.com/ronarkim-max/creative-workstation/blob/cw/p3-p7/docs/working/OPEN_ISSUES.md) — 현재 남은 구상/결정/실앱
- [EXT](https://github.com/ronarkim-max/creative-workstation/blob/cw/p3-p7/docs/working/VISUAL01_A_DESIGN.md) — TD/Blender 실제 구조
- [DEC](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/working/DECISIONS_CURRENT.md) — 최신 사용자 정정·결정
- [Issue #7 댓글 6695033247](https://github.com/ronarkim-max/creative-workstation/issues/7#issuecomment-6695033247) — 실앱 미해결 질문

**완료 전 확인:** 관련 원문·최근 승인·기각안 → 실제 코드의 호출 경로 → 사용자가 보는 결과/편집 가능성 → 테스트/실앱 등급 → 미구현/유예/다른 담당 CW 기록. 사용자 작품에 실질적으로 연결되지 않는 코드만으로 전체 완료 판정 금지.

### CW-207

**작업명:** 외부 코드와 파일 접근 신뢰 경계

**추가 최신 사용자 요구:** GAP-044 — [GAP-041~044 원문/결정](MASTER_FOUND_REQUIREMENT_GAPS_20261107.md).

**추가 필독 — 실행 브랜치에만 존재하는 사용자 구상·설계·검증 원문:**
- [TRUST_BOUNDARY_CW207.md](https://github.com/ronarkim-max/creative-workstation/blob/cw/p3-p7/docs/working/TRUST_BOUNDARY_CW207.md) — 외부 데이터/브리지 비밀·권한 신뢰 경계 (BRANCH-ONLY-25-MAP-V1)


**해당 작업의 추가 원문·미해결·정정:** GAP-011, GAP-027, GAP-037 — [44개 세부 조건 원문 연결](MASTER_FOUND_REQUIREMENT_GAPS_20261107.md).

**이 CW에서 원문과 실제 코드를 대조할 주제:** port token·스크립트·파일 접근 보안·승인.

**필독 정확한 원문 위치:**
- [AGENTS](https://github.com/ronarkim-max/creative-workstation/blob/main/AGENTS.md) — PHILOSOPHY-OPS-01 / READ-STAGE-01 / 권한
- [HANDOFF](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/working/DESIGN_CLAUDE_20261103.md) — CUT/TRAJ/FRAG/MAP/BIND 승인
- [UCR](https://github.com/ronarkim-max/creative-workstation/blob/cw/p3-p7/docs/working/UCR_DESIGN_01.md) — 저장 v3·공통 작품 실제 연결
- [OPEN](https://github.com/ronarkim-max/creative-workstation/blob/cw/p3-p7/docs/working/OPEN_ISSUES.md) — 현재 남은 구상/결정/실앱
- [Archive 11](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/archive/11_%ED%98%B8%ED%99%98%EC%84%B1_%EC%9E%90%EC%9C%A8%EC%84%B1_%EB%B3%B4%EC%9E%A5%EB%B2%94%EC%9C%84_%EC%95%84%ED%82%A4%ED%85%8D%EC%B2%98_%EA%B2%80%EC%A6%9D%EC%97%B0%EA%B5%AC.md) — 원문 전체, 특히 결정/예외·후속 정정
- [Issue #2](https://github.com/ronarkim-max/creative-workstation/issues/2) — 자동 협업·비용 제한

**완료 전 확인:** 관련 원문·최근 승인·기각안 → 실제 코드의 호출 경로 → 사용자가 보는 결과/편집 가능성 → 테스트/실앱 등급 → 미구현/유예/다른 담당 CW 기록. 사용자 작품에 실질적으로 연결되지 않는 코드만으로 전체 완료 판정 금지.

### CW-208

**작업명:** 실행 지원 여부의 정확한 표시

**추가 최신 사용자 요구:** GAP-043 — [GAP-041~044 원문/결정](MASTER_FOUND_REQUIREMENT_GAPS_20261107.md).

**추가 필독 — 실행 브랜치에만 존재하는 사용자 구상·설계·검증 원문:**
- [LIMITS.md](https://github.com/ronarkim-max/creative-workstation/blob/cw/p3-p7/docs/working/LIMITS.md) — 현재 한도는 임시 안전/성능 가정, 영구 예술적 제약 아님 (BRANCH-ONLY-25-MAP-V1)


**이 CW에서 원문과 실제 코드를 대조할 주제:** 원본/외부·Mock·실제로 실행/편집 가능한 범위 표시.

**필독 정확한 원문 위치:**
- [AGENTS](https://github.com/ronarkim-max/creative-workstation/blob/main/AGENTS.md) — PHILOSOPHY-OPS-01 / READ-STAGE-01 / 권한
- [HANDOFF](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/working/DESIGN_CLAUDE_20261103.md) — CUT/TRAJ/FRAG/MAP/BIND 승인
- [UCR](https://github.com/ronarkim-max/creative-workstation/blob/cw/p3-p7/docs/working/UCR_DESIGN_01.md) — 저장 v3·공통 작품 실제 연결
- [OPEN](https://github.com/ronarkim-max/creative-workstation/blob/cw/p3-p7/docs/working/OPEN_ISSUES.md) — 현재 남은 구상/결정/실앱
- [Archive 11](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/archive/11_%ED%98%B8%ED%99%98%EC%84%B1_%EC%9E%90%EC%9C%A8%EC%84%B1_%EB%B3%B4%EC%9E%A5%EB%B2%94%EC%9C%84_%EC%95%84%ED%82%A4%ED%85%8D%EC%B2%98_%EA%B2%80%EC%A6%9D%EC%97%B0%EA%B5%AC.md) — 원문 전체, 특히 결정/예외·후속 정정
- [Archive 23](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/archive/23_%EC%83%88%EB%A1%9C%EC%9A%B4_%EC%B0%BD%EC%9E%91%EB%B0%A9%EC%8B%9D_%ED%95%B5%EC%8B%AC%EC%9B%90%EB%A6%AC%EC%99%80_%EC%9E%91%EC%97%85%EA%B2%BD%ED%97%98_%EC%84%A0%EC%96%B8%EC%84%9C.md) — 원문 전체, 특히 결정/예외·후속 정정
- [AUDIT](https://github.com/ronarkim-max/creative-workstation/blob/docs/comprehensive-audit-20261105/docs/working/COMPREHENSIVE_QUALITY_AND_PHILOSOPHY_AUDIT_20261105.md) — Q-1~25·미완/철학 감

**완료 전 확인:** 관련 원문·최근 승인·기각안 → 실제 코드의 호출 경로 → 사용자가 보는 결과/편집 가능성 → 테스트/실앱 등급 → 미구현/유예/다른 담당 CW 기록. 사용자 작품에 실질적으로 연결되지 않는 코드만으로 전체 완료 판정 금지.

### CW-209

**작업명:** 기본 품질·안전 회귀 세트 강화

**이 CW에서 원문과 실제 코드를 대조할 주제:** 안전/외부 원본 보호·회귀.

**필독 정확한 원문 위치:**
- [AGENTS](https://github.com/ronarkim-max/creative-workstation/blob/main/AGENTS.md) — PHILOSOPHY-OPS-01 / READ-STAGE-01 / 권한
- [HANDOFF](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/working/DESIGN_CLAUDE_20261103.md) — CUT/TRAJ/FRAG/MAP/BIND 승인
- [UCR](https://github.com/ronarkim-max/creative-workstation/blob/cw/p3-p7/docs/working/UCR_DESIGN_01.md) — 저장 v3·공통 작품 실제 연결
- [OPEN](https://github.com/ronarkim-max/creative-workstation/blob/cw/p3-p7/docs/working/OPEN_ISSUES.md) — 현재 남은 구상/결정/실앱
- [Archive 11](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/archive/11_%ED%98%B8%ED%99%98%EC%84%B1_%EC%9E%90%EC%9C%A8%EC%84%B1_%EB%B3%B4%EC%9E%A5%EB%B2%94%EC%9C%84_%EC%95%84%ED%82%A4%ED%85%8D%EC%B2%98_%EA%B2%80%EC%A6%9D%EC%97%B0%EA%B5%AC.md) — 원문 전체, 특히 결정/예외·후속 정정
- [Issue #2](https://github.com/ronarkim-max/creative-workstation/issues/2) — 자동 협업·비용 제한
- [AUDIT](https://github.com/ronarkim-max/creative-workstation/blob/docs/comprehensive-audit-20261105/docs/working/COMPREHENSIVE_QUALITY_AND_PHILOSOPHY_AUDIT_20261105.md) — Q-1~25·미완/철학 감

**완료 전 확인:** 관련 원문·최근 승인·기각안 → 실제 코드의 호출 경로 → 사용자가 보는 결과/편집 가능성 → 테스트/실앱 등급 → 미구현/유예/다른 담당 CW 기록. 사용자 작품에 실질적으로 연결되지 않는 코드만으로 전체 완료 판정 금지.

### CW-300

**작업명:** UCR typed 작품/상태/effect 계약 보완

**추가 필독 — 실행 브랜치에만 존재하는 사용자 구상·설계·검증 원문:**
- [CONCEPT_MAP.md](https://github.com/ronarkim-max/creative-workstation/blob/cw/p3-p7/docs/working/CONCEPT_MAP.md) — 단일 graph·runtime/신호/코드 책임 (BRANCH-ONLY-25-MAP-V1)
- [P3_UCR_SLICE_CW300.md](https://github.com/ronarkim-max/creative-workstation/blob/cw/p3-p7/docs/working/P3_UCR_SLICE_CW300.md) — P3 실제 오디오/입자/그래프 현재 구현과 결손 (BRANCH-ONLY-25-MAP-V1)
- [UCR_DESIGN_01.md](https://github.com/ronarkim-max/creative-workstation/blob/cw/p3-p7/docs/working/UCR_DESIGN_01.md) — v3 UCR 저장·외부 node·typed 실행·실제 인과 (BRANCH-ONLY-25-MAP-V1)


**인터뷰 원문 단위:** UIR-001, UIR-002, UIR-003, UIR-004 — [90개 정확한 원문 줄/변경 이력](MASTER_INTERVIEW_90_ITEMS_TRACE_20261107.md).

**이 CW에서 원문과 실제 코드를 대조할 주제:** UCR 작품·상태·effect·타입 계약.

**필독 정확한 원문 위치:**
- [AGENTS](https://github.com/ronarkim-max/creative-workstation/blob/main/AGENTS.md) — PHILOSOPHY-OPS-01 / READ-STAGE-01 / 권한
- [UCR](https://github.com/ronarkim-max/creative-workstation/blob/cw/p3-p7/docs/working/UCR_DESIGN_01.md) — 저장 v3·공통 작품 실제 연결
- [Archive 15](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/archive/15_%EB%8B%A8%EC%9D%BC%EC%9E%91%ED%92%88_%ED%86%B5%ED%95%A9%EC%8B%A4%ED%96%89_%EC%A0%80%EC%A7%80%EC%97%B0_%EC%95%84%ED%82%A4%ED%85%8D%EC%B2%98_%EC%9E%AC%EA%B2%80%ED%86%A0.md) — 원문 전체, 특히 결정/예외·후속 정정
- [P3](https://github.com/ronarkim-max/creative-workstation/blob/cw/p3-p7/docs/working/P3_UCR_SLICE_CW300.md) — 실제 audio/visual 실행 증거·남은 부분
- [Archive 13](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/archive/13_ArtCraft%EC%8B%9D_AI%EA%B8%B0%EB%B0%98_%EB%8F%85%EB%A6%BD%EC%9E%AC%EA%B5%AC%ED%98%84_%EC%A3%BC%EC%A0%84%EB%9E%B5.md) — 원문 전체, 특히 결정/예외·후속 정정
- [Archive 14](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/archive/14_%EC%98%A4%EB%94%94%EC%98%A4_GPU_%EC%9D%B4%EB%B2%A4%ED%8A%B8_%ED%86%B5%ED%95%A9%EA%B7%B8%EB%9E%98%ED%94%84_%EC%8B%A4%ED%96%89%EB%AA%A8%EB%8D%B8_%EA%B3%B5%EC%8B%9D%EB%B9%84%EA%B5%90%EC%97%B0%EA%B5%AC.md) — 원문 전체, 특히 결정/예외·후속 정정
- [Issue #39](https://github.com/ronarkim-max/creative-workstation/issues/39) — UCR 확정/관찰→증거→추출
- [Issue #7 댓글 6565324159](https://github.com/ronarkim-max/creative-workstation/issues/7#issuecomment-6565324159) — UCR+B 사용자 승인

**완료 전 확인:** 관련 원문·최근 승인·기각안 → 실제 코드의 호출 경로 → 사용자가 보는 결과/편집 가능성 → 테스트/실앱 등급 → 미구현/유예/다른 담당 CW 기록. 사용자 작품에 실질적으로 연결되지 않는 코드만으로 전체 완료 판정 금지.

### CW-301

**작업명:** 편집 그래프→실행 계획 수직 일치

**추가 필독 — 실행 브랜치에만 존재하는 사용자 구상·설계·검증 원문:**
- [CONCEPT_MAP.md](https://github.com/ronarkim-max/creative-workstation/blob/cw/p3-p7/docs/working/CONCEPT_MAP.md) — 단일 graph·runtime/신호/코드 책임 (BRANCH-ONLY-25-MAP-V1)
- [P3_UCR_SLICE_CW300.md](https://github.com/ronarkim-max/creative-workstation/blob/cw/p3-p7/docs/working/P3_UCR_SLICE_CW300.md) — P3 실제 오디오/입자/그래프 현재 구현과 결손 (BRANCH-ONLY-25-MAP-V1)
- [UCR_DESIGN_01.md](https://github.com/ronarkim-max/creative-workstation/blob/cw/p3-p7/docs/working/UCR_DESIGN_01.md) — v3 UCR 저장·외부 node·typed 실행·실제 인과 (BRANCH-ONLY-25-MAP-V1)


**해당 작업의 추가 원문·미해결·정정:** GAP-010 — [44개 세부 조건 원문 연결](MASTER_FOUND_REQUIREMENT_GAPS_20261107.md).

**이 CW에서 원문과 실제 코드를 대조할 주제:** 그래프→실행 계획 단일 인과.

**필독 정확한 원문 위치:**
- [AGENTS](https://github.com/ronarkim-max/creative-workstation/blob/main/AGENTS.md) — PHILOSOPHY-OPS-01 / READ-STAGE-01 / 권한
- [UCR](https://github.com/ronarkim-max/creative-workstation/blob/cw/p3-p7/docs/working/UCR_DESIGN_01.md) — 저장 v3·공통 작품 실제 연결
- [Archive 15](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/archive/15_%EB%8B%A8%EC%9D%BC%EC%9E%91%ED%92%88_%ED%86%B5%ED%95%A9%EC%8B%A4%ED%96%89_%EC%A0%80%EC%A7%80%EC%97%B0_%EC%95%84%ED%82%A4%ED%85%8D%EC%B2%98_%EC%9E%AC%EA%B2%80%ED%86%A0.md) — 원문 전체, 특히 결정/예외·후속 정정
- [P3](https://github.com/ronarkim-max/creative-workstation/blob/cw/p3-p7/docs/working/P3_UCR_SLICE_CW300.md) — 실제 audio/visual 실행 증거·남은 부분
- [Archive 14](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/archive/14_%EC%98%A4%EB%94%94%EC%98%A4_GPU_%EC%9D%B4%EB%B2%A4%ED%8A%B8_%ED%86%B5%ED%95%A9%EA%B7%B8%EB%9E%98%ED%94%84_%EC%8B%A4%ED%96%89%EB%AA%A8%EB%8D%B8_%EA%B3%B5%EC%8B%9D%EB%B9%84%EA%B5%90%EC%97%B0%EA%B5%AC.md) — 원문 전체, 특히 결정/예외·후속 정정

**완료 전 확인:** 관련 원문·최근 승인·기각안 → 실제 코드의 호출 경로 → 사용자가 보는 결과/편집 가능성 → 테스트/실앱 등급 → 미구현/유예/다른 담당 CW 기록. 사용자 작품에 실질적으로 연결되지 않는 코드만으로 전체 완료 판정 금지.

### CW-302

**작업명:** 분야별 실행기의 공통 계약

**추가 필독 — 실행 브랜치에만 존재하는 사용자 구상·설계·검증 원문:**
- [P3_UCR_SLICE_CW300.md](https://github.com/ronarkim-max/creative-workstation/blob/cw/p3-p7/docs/working/P3_UCR_SLICE_CW300.md) — P3 실제 오디오/입자/그래프 현재 구현과 결손 (BRANCH-ONLY-25-MAP-V1)
- [UCR_DESIGN_01.md](https://github.com/ronarkim-max/creative-workstation/blob/cw/p3-p7/docs/working/UCR_DESIGN_01.md) — v3 UCR 저장·외부 node·typed 실행·실제 인과 (BRANCH-ONLY-25-MAP-V1)


**이 CW에서 원문과 실제 코드를 대조할 주제:** 분야별 실행기 공통 스키마/비용·레이트.

**필독 정확한 원문 위치:**
- [AGENTS](https://github.com/ronarkim-max/creative-workstation/blob/main/AGENTS.md) — PHILOSOPHY-OPS-01 / READ-STAGE-01 / 권한
- [UCR](https://github.com/ronarkim-max/creative-workstation/blob/cw/p3-p7/docs/working/UCR_DESIGN_01.md) — 저장 v3·공통 작품 실제 연결
- [Archive 15](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/archive/15_%EB%8B%A8%EC%9D%BC%EC%9E%91%ED%92%88_%ED%86%B5%ED%95%A9%EC%8B%A4%ED%96%89_%EC%A0%80%EC%A7%80%EC%97%B0_%EC%95%84%ED%82%A4%ED%85%8D%EC%B2%98_%EC%9E%AC%EA%B2%80%ED%86%A0.md) — 원문 전체, 특히 결정/예외·후속 정정
- [P3](https://github.com/ronarkim-max/creative-workstation/blob/cw/p3-p7/docs/working/P3_UCR_SLICE_CW300.md) — 실제 audio/visual 실행 증거·남은 부분
- [Archive 14](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/archive/14_%EC%98%A4%EB%94%94%EC%98%A4_GPU_%EC%9D%B4%EB%B2%A4%ED%8A%B8_%ED%86%B5%ED%95%A9%EA%B7%B8%EB%9E%98%ED%94%84_%EC%8B%A4%ED%96%89%EB%AA%A8%EB%8D%B8_%EA%B3%B5%EC%8B%9D%EB%B9%84%EA%B5%90%EC%97%B0%EA%B5%AC.md) — 원문 전체, 특히 결정/예외·후속 정정
- [Archive 21](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/archive/21_%ED%86%B5%ED%95%A9%EA%B7%B8%EB%9E%98%ED%94%84_%EC%BB%B4%ED%8C%8C%EC%9D%BC%EB%9F%AC_%EB%A9%94%EB%AA%A8%EB%A6%AC_GPU_CPU_%EC%A0%80%EC%A7%80%EC%97%B0_%EC%B5%9C%EC%A0%81%ED%99%94_%EA%B3%B5%EC%8B%9D%EC%97%B0%EA%B5%AC.md) — 원문 전체, 특히 결정/예외·후속 정정
- [DOMARCH](https://github.com/ronarkim-max/creative-workstation/blob/docs/domino-009-temporal-branch-weaving-20261106/docs/working/CORE_CREATIVE_EXECUTION_ARCHITECTURE_20261106.md) — CORE 실행 구조

**완료 전 확인:** 관련 원문·최근 승인·기각안 → 실제 코드의 호출 경로 → 사용자가 보는 결과/편집 가능성 → 테스트/실앱 등급 → 미구현/유예/다른 담당 CW 기록. 사용자 작품에 실질적으로 연결되지 않는 코드만으로 전체 완료 판정 금지.

### CW-303

**작업명:** 실제 제어 실행기와 데이터 원천

**추가 필독 — 실행 브랜치에만 존재하는 사용자 구상·설계·검증 원문:**
- [P3_UCR_SLICE_CW300.md](https://github.com/ronarkim-max/creative-workstation/blob/cw/p3-p7/docs/working/P3_UCR_SLICE_CW300.md) — P3 실제 오디오/입자/그래프 현재 구현과 결손 (BRANCH-ONLY-25-MAP-V1)
- [UCR_DESIGN_01.md](https://github.com/ronarkim-max/creative-workstation/blob/cw/p3-p7/docs/working/UCR_DESIGN_01.md) — v3 UCR 저장·외부 node·typed 실행·실제 인과 (BRANCH-ONLY-25-MAP-V1)


**인터뷰 원문 단위:** UIR-001, UIR-002, UIR-003, UIR-004, UIR-052, UIR-053, UIR-054, UIR-055 — [90개 정확한 원문 줄/변경 이력](MASTER_INTERVIEW_90_ITEMS_TRACE_20261107.md).

**해당 작업의 추가 원문·미해결·정정:** GAP-025, GAP-030 — [44개 세부 조건 원문 연결](MASTER_FOUND_REQUIREMENT_GAPS_20261107.md).

**이 CW에서 원문과 실제 코드를 대조할 주제:** 센서/자연 원본 신호·제어.

**필독 정확한 원문 위치:**
- [AGENTS](https://github.com/ronarkim-max/creative-workstation/blob/main/AGENTS.md) — PHILOSOPHY-OPS-01 / READ-STAGE-01 / 권한
- [UCR](https://github.com/ronarkim-max/creative-workstation/blob/cw/p3-p7/docs/working/UCR_DESIGN_01.md) — 저장 v3·공통 작품 실제 연결
- [Archive 15](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/archive/15_%EB%8B%A8%EC%9D%BC%EC%9E%91%ED%92%88_%ED%86%B5%ED%95%A9%EC%8B%A4%ED%96%89_%EC%A0%80%EC%A7%80%EC%97%B0_%EC%95%84%ED%82%A4%ED%85%8D%EC%B2%98_%EC%9E%AC%EA%B2%80%ED%86%A0.md) — 원문 전체, 특히 결정/예외·후속 정정
- [P3](https://github.com/ronarkim-max/creative-workstation/blob/cw/p3-p7/docs/working/P3_UCR_SLICE_CW300.md) — 실제 audio/visual 실행 증거·남은 부분
- [Archive 16](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/archive/16_%EC%8A%A4%EB%A7%88%ED%8A%B8_%EB%A7%A4%EC%B2%B4%EA%B0%84_%EC%97%B0%EA%B2%B0_%EB%8B%A8%EC%9C%84_%EC%8B%9C%EA%B0%84_%EB%B3%80%ED%99%98_UX_%EC%97%B0%EA%B5%AC.md) — 원문 전체, 특히 결정/예외·후속 정정
- [Archive 17](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/archive/17_%EB%8B%A4%EC%A4%91_%ED%8C%8C%EB%9D%BC%EB%AF%B8%ED%84%B0_%EB%AA%A8%EB%93%88%EB%A0%88%EC%9D%B4%EC%85%98_%EC%9E%90%EB%8F%99%ED%99%94_AI%EC%88%98%EC%A0%95_%ED%95%A9%EC%84%B1%EC%A0%95%EC%B1%85_%EC%97%B0%EA%B5%AC.md) — 원문 전체, 특히 결정/예외·후속 정정
- [REQ](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/working/USER_REQUIREMENTS_INTERVIEW.md) — 1~22라운드

**완료 전 확인:** 관련 원문·최근 승인·기각안 → 실제 코드의 호출 경로 → 사용자가 보는 결과/편집 가능성 → 테스트/실앱 등급 → 미구현/유예/다른 담당 CW 기록. 사용자 작품에 실질적으로 연결되지 않는 코드만으로 전체 완료 판정 금지.

### CW-304

**작업명:** FM 이후 확장 가능한 실제 오디오 그래프

**추가 필독 — 실행 브랜치에만 존재하는 사용자 구상·설계·검증 원문:**
- [LIMITS.md](https://github.com/ronarkim-max/creative-workstation/blob/cw/p3-p7/docs/working/LIMITS.md) — 현재 한도는 임시 안전/성능 가정, 영구 예술적 제약 아님 (BRANCH-ONLY-25-MAP-V1)
- [P3_UCR_SLICE_CW300.md](https://github.com/ronarkim-max/creative-workstation/blob/cw/p3-p7/docs/working/P3_UCR_SLICE_CW300.md) — P3 실제 오디오/입자/그래프 현재 구현과 결손 (BRANCH-ONLY-25-MAP-V1)


**해당 작업의 추가 원문·미해결·정정:** GAP-009 — [44개 세부 조건 원문 연결](MASTER_FOUND_REQUIREMENT_GAPS_20261107.md).

**이 CW에서 원문과 실제 코드를 대조할 주제:** 진짜 DSP/FM PCM·계산 코드/실측.

**필독 정확한 원문 위치:**
- [AGENTS](https://github.com/ronarkim-max/creative-workstation/blob/main/AGENTS.md) — PHILOSOPHY-OPS-01 / READ-STAGE-01 / 권한
- [UCR](https://github.com/ronarkim-max/creative-workstation/blob/cw/p3-p7/docs/working/UCR_DESIGN_01.md) — 저장 v3·공통 작품 실제 연결
- [Archive 15](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/archive/15_%EB%8B%A8%EC%9D%BC%EC%9E%91%ED%92%88_%ED%86%B5%ED%95%A9%EC%8B%A4%ED%96%89_%EC%A0%80%EC%A7%80%EC%97%B0_%EC%95%84%ED%82%A4%ED%85%8D%EC%B2%98_%EC%9E%AC%EA%B2%80%ED%86%A0.md) — 원문 전체, 특히 결정/예외·후속 정정
- [P3](https://github.com/ronarkim-max/creative-workstation/blob/cw/p3-p7/docs/working/P3_UCR_SLICE_CW300.md) — 실제 audio/visual 실행 증거·남은 부분
- [Archive 14](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/archive/14_%EC%98%A4%EB%94%94%EC%98%A4_GPU_%EC%9D%B4%EB%B2%A4%ED%8A%B8_%ED%86%B5%ED%95%A9%EA%B7%B8%EB%9E%98%ED%94%84_%EC%8B%A4%ED%96%89%EB%AA%A8%EB%8D%B8_%EA%B3%B5%EC%8B%9D%EB%B9%84%EA%B5%90%EC%97%B0%EA%B5%AC.md) — 원문 전체, 특히 결정/예외·후속 정정
- [Archive 21](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/archive/21_%ED%86%B5%ED%95%A9%EA%B7%B8%EB%9E%98%ED%94%84_%EC%BB%B4%ED%8C%8C%EC%9D%BC%EB%9F%AC_%EB%A9%94%EB%AA%A8%EB%A6%AC_GPU_CPU_%EC%A0%80%EC%A7%80%EC%97%B0_%EC%B5%9C%EC%A0%81%ED%99%94_%EA%B3%B5%EC%8B%9D%EC%97%B0%EA%B5%AC.md) — 원문 전체, 특히 결정/예외·후속 정정

**완료 전 확인:** 관련 원문·최근 승인·기각안 → 실제 코드의 호출 경로 → 사용자가 보는 결과/편집 가능성 → 테스트/실앱 등급 → 미구현/유예/다른 담당 CW 기록. 사용자 작품에 실질적으로 연결되지 않는 코드만으로 전체 완료 판정 금지.

### CW-305

**작업명:** 실제 GPU 입자/비주얼 첫 조각

**추가 최신 사용자 요구:** GAP-042 — [GAP-041~044 원문/결정](MASTER_FOUND_REQUIREMENT_GAPS_20261107.md).

**추가 필독 — 실행 브랜치에만 존재하는 사용자 구상·설계·검증 원문:**
- [P3_UCR_SLICE_CW300.md](https://github.com/ronarkim-max/creative-workstation/blob/cw/p3-p7/docs/working/P3_UCR_SLICE_CW300.md) — P3 실제 오디오/입자/그래프 현재 구현과 결손 (BRANCH-ONLY-25-MAP-V1)


**인터뷰 원문 단위:** UIR-056, UIR-057, UIR-058, UIR-059 — [90개 정확한 원문 줄/변경 이력](MASTER_INTERVIEW_90_ITEMS_TRACE_20261107.md).

**해당 작업의 추가 원문·미해결·정정:** GAP-024 — [44개 세부 조건 원문 연결](MASTER_FOUND_REQUIREMENT_GAPS_20261107.md).

**이 CW에서 원문과 실제 코드를 대조할 주제:** GPU/3D 생성·정직한 CPU Canvas fallback.

**필독 정확한 원문 위치:**
- [AGENTS](https://github.com/ronarkim-max/creative-workstation/blob/main/AGENTS.md) — PHILOSOPHY-OPS-01 / READ-STAGE-01 / 권한
- [UCR](https://github.com/ronarkim-max/creative-workstation/blob/cw/p3-p7/docs/working/UCR_DESIGN_01.md) — 저장 v3·공통 작품 실제 연결
- [Archive 15](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/archive/15_%EB%8B%A8%EC%9D%BC%EC%9E%91%ED%92%88_%ED%86%B5%ED%95%A9%EC%8B%A4%ED%96%89_%EC%A0%80%EC%A7%80%EC%97%B0_%EC%95%84%ED%82%A4%ED%85%8D%EC%B2%98_%EC%9E%AC%EA%B2%80%ED%86%A0.md) — 원문 전체, 특히 결정/예외·후속 정정
- [P3](https://github.com/ronarkim-max/creative-workstation/blob/cw/p3-p7/docs/working/P3_UCR_SLICE_CW300.md) — 실제 audio/visual 실행 증거·남은 부분
- [Archive 14](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/archive/14_%EC%98%A4%EB%94%94%EC%98%A4_GPU_%EC%9D%B4%EB%B2%A4%ED%8A%B8_%ED%86%B5%ED%95%A9%EA%B7%B8%EB%9E%98%ED%94%84_%EC%8B%A4%ED%96%89%EB%AA%A8%EB%8D%B8_%EA%B3%B5%EC%8B%9D%EB%B9%84%EA%B5%90%EC%97%B0%EA%B5%AC.md) — 원문 전체, 특히 결정/예외·후속 정정
- [Archive 21](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/archive/21_%ED%86%B5%ED%95%A9%EA%B7%B8%EB%9E%98%ED%94%84_%EC%BB%B4%ED%8C%8C%EC%9D%BC%EB%9F%AC_%EB%A9%94%EB%AA%A8%EB%A6%AC_GPU_CPU_%EC%A0%80%EC%A7%80%EC%97%B0_%EC%B5%9C%EC%A0%81%ED%99%94_%EA%B3%B5%EC%8B%9D%EC%97%B0%EA%B5%AC.md) — 원문 전체, 특히 결정/예외·후속 정정
- [Visual Master](https://github.com/ronarkim-max/creative-workstation/blob/codex/ui-detail-references-2026-11-03/docs/references/ui-detail/2026-11-03/VISUAL_REDESIGN_MASTER_RECORD_20261104.md) — §2 사용자 거절/정정 §4 UI 동작 §6 컴포넌트

**완료 전 확인:** 관련 원문·최근 승인·기각안 → 실제 코드의 호출 경로 → 사용자가 보는 결과/편집 가능성 → 테스트/실앱 등급 → 미구현/유예/다른 담당 CW 기록. 사용자 작품에 실질적으로 연결되지 않는 코드만으로 전체 완료 판정 금지.

### CW-306

**작업명:** 하나의 바람→입자→FM 실제 상호작용

**추가 필독 — 실행 브랜치에만 존재하는 사용자 구상·설계·검증 원문:**
- [BENCHMARK_WORKS_CW007.md](https://github.com/ronarkim-max/creative-workstation/blob/cw/p3-p7/docs/working/BENCHMARK_WORKS_CW007.md) — 실제 기준 작품·Mock 신호와 real output 구별 (BRANCH-ONLY-25-MAP-V1)
- [CONCEPT_MAP.md](https://github.com/ronarkim-max/creative-workstation/blob/cw/p3-p7/docs/working/CONCEPT_MAP.md) — 단일 graph·runtime/신호/코드 책임 (BRANCH-ONLY-25-MAP-V1)
- [P3_UCR_SLICE_CW300.md](https://github.com/ronarkim-max/creative-workstation/blob/cw/p3-p7/docs/working/P3_UCR_SLICE_CW300.md) — P3 실제 오디오/입자/그래프 현재 구현과 결손 (BRANCH-ONLY-25-MAP-V1)
- [UCR_DESIGN_01.md](https://github.com/ronarkim-max/creative-workstation/blob/cw/p3-p7/docs/working/UCR_DESIGN_01.md) — v3 UCR 저장·외부 node·typed 실행·실제 인과 (BRANCH-ONLY-25-MAP-V1)


**인터뷰 원문 단위:** UIR-001, UIR-002, UIR-003, UIR-004, UIR-056, UIR-057, UIR-058, UIR-059 — [90개 정확한 원문 줄/변경 이력](MASTER_INTERVIEW_90_ITEMS_TRACE_20261107.md).

**해당 작업의 추가 원문·미해결·정정:** GAP-006, GAP-009 — [44개 세부 조건 원문 연결](MASTER_FOUND_REQUIREMENT_GAPS_20261107.md).

**이 CW에서 원문과 실제 코드를 대조할 주제:** 바람↔입자↔FM 실제 상호작용 한 작품.

**필독 정확한 원문 위치:**
- [AGENTS](https://github.com/ronarkim-max/creative-workstation/blob/main/AGENTS.md) — PHILOSOPHY-OPS-01 / READ-STAGE-01 / 권한
- [UCR](https://github.com/ronarkim-max/creative-workstation/blob/cw/p3-p7/docs/working/UCR_DESIGN_01.md) — 저장 v3·공통 작품 실제 연결
- [Archive 15](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/archive/15_%EB%8B%A8%EC%9D%BC%EC%9E%91%ED%92%88_%ED%86%B5%ED%95%A9%EC%8B%A4%ED%96%89_%EC%A0%80%EC%A7%80%EC%97%B0_%EC%95%84%ED%82%A4%ED%85%8D%EC%B2%98_%EC%9E%AC%EA%B2%80%ED%86%A0.md) — 원문 전체, 특히 결정/예외·후속 정정
- [P3](https://github.com/ronarkim-max/creative-workstation/blob/cw/p3-p7/docs/working/P3_UCR_SLICE_CW300.md) — 실제 audio/visual 실행 증거·남은 부분
- [Archive 23](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/archive/23_%EC%83%88%EB%A1%9C%EC%9A%B4_%EC%B0%BD%EC%9E%91%EB%B0%A9%EC%8B%9D_%ED%95%B5%EC%8B%AC%EC%9B%90%EB%A6%AC%EC%99%80_%EC%9E%91%EC%97%85%EA%B2%BD%ED%97%98_%EC%84%A0%EC%96%B8%EC%84%9C.md) — 원문 전체, 특히 결정/예외·후속 정정
- [DM3](https://github.com/ronarkim-max/creative-workstation/blob/docs/domino-009-temporal-branch-weaving-20261106/docs/working/DOMINO_003_CROSS_MEDIA_SEMANTIC_TRANSFER_20261105.md) — FULL_DESIGN 전체
- [Issue #40](https://github.com/ronarkim-max/creative-workstation/issues/40) — 전체 설계/22라운드/17댓글

**완료 전 확인:** 관련 원문·최근 승인·기각안 → 실제 코드의 호출 경로 → 사용자가 보는 결과/편집 가능성 → 테스트/실앱 등급 → 미구현/유예/다른 담당 CW 기록. 사용자 작품에 실질적으로 연결되지 않는 코드만으로 전체 완료 판정 금지.

### CW-307

**작업명:** 타입·단위·레이트 변환/명시적 피드백

**추가 최신 사용자 요구:** GAP-041 — [GAP-041~044 원문/결정](MASTER_FOUND_REQUIREMENT_GAPS_20261107.md).

**추가 필독 — 실행 브랜치에만 존재하는 사용자 구상·설계·검증 원문:**
- [BORROWING_LEDGER.md](https://github.com/ronarkim-max/creative-workstation/blob/cw/p3-p7/docs/working/BORROWING_LEDGER.md) — §4b EDGE-VCV 케이블 UX; §1·3·4 기술 차용·배포 고지 (BRANCH-ONLY-25-MAP-V1)
- [P3_UCR_SLICE_CW300.md](https://github.com/ronarkim-max/creative-workstation/blob/cw/p3-p7/docs/working/P3_UCR_SLICE_CW300.md) — P3 실제 오디오/입자/그래프 현재 구현과 결손 (BRANCH-ONLY-25-MAP-V1)
- [UCR_DESIGN_01.md](https://github.com/ronarkim-max/creative-workstation/blob/cw/p3-p7/docs/working/UCR_DESIGN_01.md) — v3 UCR 저장·외부 node·typed 실행·실제 인과 (BRANCH-ONLY-25-MAP-V1)


**해당 작업의 추가 원문·미해결·정정:** GAP-009, GAP-010, GAP-030 — [44개 세부 조건 원문 연결](MASTER_FOUND_REQUIREMENT_GAPS_20261107.md).

**이 CW에서 원문과 실제 코드를 대조할 주제:** domain·unit·rate bridge와 실제 의미 관계 이식.

**필독 정확한 원문 위치:**
- [AGENTS](https://github.com/ronarkim-max/creative-workstation/blob/main/AGENTS.md) — PHILOSOPHY-OPS-01 / READ-STAGE-01 / 권한
- [UCR](https://github.com/ronarkim-max/creative-workstation/blob/cw/p3-p7/docs/working/UCR_DESIGN_01.md) — 저장 v3·공통 작품 실제 연결
- [Archive 15](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/archive/15_%EB%8B%A8%EC%9D%BC%EC%9E%91%ED%92%88_%ED%86%B5%ED%95%A9%EC%8B%A4%ED%96%89_%EC%A0%80%EC%A7%80%EC%97%B0_%EC%95%84%ED%82%A4%ED%85%8D%EC%B2%98_%EC%9E%AC%EA%B2%80%ED%86%A0.md) — 원문 전체, 특히 결정/예외·후속 정정
- [P3](https://github.com/ronarkim-max/creative-workstation/blob/cw/p3-p7/docs/working/P3_UCR_SLICE_CW300.md) — 실제 audio/visual 실행 증거·남은 부분
- [Archive 16](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/archive/16_%EC%8A%A4%EB%A7%88%ED%8A%B8_%EB%A7%A4%EC%B2%B4%EA%B0%84_%EC%97%B0%EA%B2%B0_%EB%8B%A8%EC%9C%84_%EC%8B%9C%EA%B0%84_%EB%B3%80%ED%99%98_UX_%EC%97%B0%EA%B5%AC.md) — 원문 전체, 특히 결정/예외·후속 정정
- [Archive 17](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/archive/17_%EB%8B%A4%EC%A4%91_%ED%8C%8C%EB%9D%BC%EB%AF%B8%ED%84%B0_%EB%AA%A8%EB%93%88%EB%A0%88%EC%9D%B4%EC%85%98_%EC%9E%90%EB%8F%99%ED%99%94_AI%EC%88%98%EC%A0%95_%ED%95%A9%EC%84%B1%EC%A0%95%EC%B1%85_%EC%97%B0%EA%B5%AC.md) — 원문 전체, 특히 결정/예외·후속 정정
- [DM3](https://github.com/ronarkim-max/creative-workstation/blob/docs/domino-009-temporal-branch-weaving-20261106/docs/working/DOMINO_003_CROSS_MEDIA_SEMANTIC_TRANSFER_20261105.md) — FULL_DESIGN 전체
- [DOMARCH](https://github.com/ronarkim-max/creative-workstation/blob/docs/domino-009-temporal-branch-weaving-20261106/docs/working/CORE_CREATIVE_EXECUTION_ARCHITECTURE_20261106.md) — CORE 실행 구조

**완료 전 확인:** 관련 원문·최근 승인·기각안 → 실제 코드의 호출 경로 → 사용자가 보는 결과/편집 가능성 → 테스트/실앱 등급 → 미구현/유예/다른 담당 CW 기록. 사용자 작품에 실질적으로 연결되지 않는 코드만으로 전체 완료 판정 금지.

### CW-308

**작업명:** 구조 수정→실제 출력 일치 회귀

**추가 필독 — 실행 브랜치에만 존재하는 사용자 구상·설계·검증 원문:**
- [CONCEPT_MAP.md](https://github.com/ronarkim-max/creative-workstation/blob/cw/p3-p7/docs/working/CONCEPT_MAP.md) — 단일 graph·runtime/신호/코드 책임 (BRANCH-ONLY-25-MAP-V1)
- [P3_UCR_SLICE_CW300.md](https://github.com/ronarkim-max/creative-workstation/blob/cw/p3-p7/docs/working/P3_UCR_SLICE_CW300.md) — P3 실제 오디오/입자/그래프 현재 구현과 결손 (BRANCH-ONLY-25-MAP-V1)
- [UCR_DESIGN_01.md](https://github.com/ronarkim-max/creative-workstation/blob/cw/p3-p7/docs/working/UCR_DESIGN_01.md) — v3 UCR 저장·외부 node·typed 실행·실제 인과 (BRANCH-ONLY-25-MAP-V1)


**해당 작업의 추가 원문·미해결·정정:** GAP-006 — [44개 세부 조건 원문 연결](MASTER_FOUND_REQUIREMENT_GAPS_20261107.md).

**이 CW에서 원문과 실제 코드를 대조할 주제:** graph/AI/GUI 수정이 실제 소리·영상에 적용.

**필독 정확한 원문 위치:**
- [AGENTS](https://github.com/ronarkim-max/creative-workstation/blob/main/AGENTS.md) — PHILOSOPHY-OPS-01 / READ-STAGE-01 / 권한
- [UCR](https://github.com/ronarkim-max/creative-workstation/blob/cw/p3-p7/docs/working/UCR_DESIGN_01.md) — 저장 v3·공통 작품 실제 연결
- [Archive 15](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/archive/15_%EB%8B%A8%EC%9D%BC%EC%9E%91%ED%92%88_%ED%86%B5%ED%95%A9%EC%8B%A4%ED%96%89_%EC%A0%80%EC%A7%80%EC%97%B0_%EC%95%84%ED%82%A4%ED%85%8D%EC%B2%98_%EC%9E%AC%EA%B2%80%ED%86%A0.md) — 원문 전체, 특히 결정/예외·후속 정정
- [P3](https://github.com/ronarkim-max/creative-workstation/blob/cw/p3-p7/docs/working/P3_UCR_SLICE_CW300.md) — 실제 audio/visual 실행 증거·남은 부분
- [Archive 25](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/archive/25_%ED%8F%AC%EC%B0%A9%EB%B6%80%EB%B6%84_%EC%9E%90%EC%9C%A0%ED%95%B4%EC%B2%B4_%EB%B3%80%ED%98%95_%EC%9E%AC%EC%A1%B0%ED%95%A9_%EC%9D%B4%EC%8B%9D_%EC%B0%BD%EC%9E%91%EC%8B%9C%EC%8A%A4%ED%85%9C_%EC%97%B0%EA%B5%AC.md) — 원문 전체, 특히 결정/예외·후속 정정

**완료 전 확인:** 관련 원문·최근 승인·기각안 → 실제 코드의 호출 경로 → 사용자가 보는 결과/편집 가능성 → 테스트/실앱 등급 → 미구현/유예/다른 담당 CW 기록. 사용자 작품에 실질적으로 연결되지 않는 코드만으로 전체 완료 판정 금지.

### CW-309

**작업명:** RT·GPU 실행 자원 수명 안전

**추가 최신 사용자 요구:** GAP-043 — [GAP-041~044 원문/결정](MASTER_FOUND_REQUIREMENT_GAPS_20261107.md).

**추가 필독 — 실행 브랜치에만 존재하는 사용자 구상·설계·검증 원문:**
- [LIMITS.md](https://github.com/ronarkim-max/creative-workstation/blob/cw/p3-p7/docs/working/LIMITS.md) — 현재 한도는 임시 안전/성능 가정, 영구 예술적 제약 아님 (BRANCH-ONLY-25-MAP-V1)
- [P3_UCR_SLICE_CW300.md](https://github.com/ronarkim-max/creative-workstation/blob/cw/p3-p7/docs/working/P3_UCR_SLICE_CW300.md) — P3 실제 오디오/입자/그래프 현재 구현과 결손 (BRANCH-ONLY-25-MAP-V1)


**이 CW에서 원문과 실제 코드를 대조할 주제:** RT/GPU 자원·수명·실행 안전.

**필독 정확한 원문 위치:**
- [AGENTS](https://github.com/ronarkim-max/creative-workstation/blob/main/AGENTS.md) — PHILOSOPHY-OPS-01 / READ-STAGE-01 / 권한
- [UCR](https://github.com/ronarkim-max/creative-workstation/blob/cw/p3-p7/docs/working/UCR_DESIGN_01.md) — 저장 v3·공통 작품 실제 연결
- [Archive 15](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/archive/15_%EB%8B%A8%EC%9D%BC%EC%9E%91%ED%92%88_%ED%86%B5%ED%95%A9%EC%8B%A4%ED%96%89_%EC%A0%80%EC%A7%80%EC%97%B0_%EC%95%84%ED%82%A4%ED%85%8D%EC%B2%98_%EC%9E%AC%EA%B2%80%ED%86%A0.md) — 원문 전체, 특히 결정/예외·후속 정정
- [P3](https://github.com/ronarkim-max/creative-workstation/blob/cw/p3-p7/docs/working/P3_UCR_SLICE_CW300.md) — 실제 audio/visual 실행 증거·남은 부분
- [Archive 18](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/archive/18_%EC%8B%A4%EC%8B%9C%EA%B0%84_AI_%EC%9D%B8%EA%B0%84_%EB%8F%99%EC%8B%9C%ED%8E%B8%EC%A7%91_%EB%AC%B4%EC%A4%91%EB%8B%A8_%EC%A0%81%EC%9A%A9_%EC%95%84%ED%82%A4%ED%85%8D%EC%B2%98_%EC%97%B0%EA%B5%AC.md) — 원문 전체, 특히 결정/예외·후속 정정
- [Archive 21](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/archive/21_%ED%86%B5%ED%95%A9%EA%B7%B8%EB%9E%98%ED%94%84_%EC%BB%B4%ED%8C%8C%EC%9D%BC%EB%9F%AC_%EB%A9%94%EB%AA%A8%EB%A6%AC_GPU_CPU_%EC%A0%80%EC%A7%80%EC%97%B0_%EC%B5%9C%EC%A0%81%ED%99%94_%EA%B3%B5%EC%8B%9D%EC%97%B0%EA%B5%AC.md) — 원문 전체, 특히 결정/예외·후속 정정
- [Archive 20](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/archive/20_%EC%A0%80%EC%A7%80%EC%97%B0_%EC%B6%9C%EB%A0%A5_%EC%8B%A4%EC%B8%A1%EB%8F%99%EA%B8%B0%ED%99%94_%EC%BA%98%EB%A6%AC%EB%B8%8C%EB%A0%88%EC%9D%B4%EC%85%98_%EC%97%B0%EA%B5%AC.md) — 원문 전체, 특히 결정/예외·후속 정정

**완료 전 확인:** 관련 원문·최근 승인·기각안 → 실제 코드의 호출 경로 → 사용자가 보는 결과/편집 가능성 → 테스트/실앱 등급 → 미구현/유예/다른 담당 CW 기록. 사용자 작품에 실질적으로 연결되지 않는 코드만으로 전체 완료 판정 금지.

### CW-400

**작업명:** 공통 시간·타임스탬프 계약

**추가 필독 — 실행 브랜치에만 존재하는 사용자 구상·설계·검증 원문:**
- [P4_TIME_LATENCY_CW400.md](https://github.com/ronarkim-max/creative-workstation/blob/cw/p3-p7/docs/working/P4_TIME_LATENCY_CW400.md) — Fast/Shadow/시간·계측 구현 범위 (BRANCH-ONLY-25-MAP-V1)


**인터뷰 원문 단위:** UIR-035, UIR-036, UIR-037, UIR-038, UIR-069, UIR-070, UIR-071, UIR-072 — [90개 정확한 원문 줄/변경 이력](MASTER_INTERVIEW_90_ITEMS_TRACE_20261107.md).

**해당 작업의 추가 원문·미해결·정정:** GAP-004, GAP-008, GAP-023 — [44개 세부 조건 원문 연결](MASTER_FOUND_REQUIREMENT_GAPS_20261107.md).

**이 CW에서 원문과 실제 코드를 대조할 주제:** 시간계약 edit/ready/comp/presentation/actual.

**필독 정확한 원문 위치:**
- [AGENTS](https://github.com/ronarkim-max/creative-workstation/blob/main/AGENTS.md) — PHILOSOPHY-OPS-01 / READ-STAGE-01 / 권한
- [Archive 18](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/archive/18_%EC%8B%A4%EC%8B%9C%EA%B0%84_AI_%EC%9D%B8%EA%B0%84_%EB%8F%99%EC%8B%9C%ED%8E%B8%EC%A7%91_%EB%AC%B4%EC%A4%91%EB%8B%A8_%EC%A0%81%EC%9A%A9_%EC%95%84%ED%82%A4%ED%85%8D%EC%B2%98_%EC%97%B0%EA%B5%AC.md) — 원문 전체, 특히 결정/예외·후속 정정
- [P4](https://github.com/ronarkim-max/creative-workstation/blob/cw/p3-p7/docs/working/P4_TIME_LATENCY_CW400.md) — Fast/Shadow/실측 제한
- [DEC](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/working/DECISIONS_CURRENT.md) — 최신 사용자 정정·결정
- [Archive 19](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/archive/19_%EB%B3%80%EA%B2%BD%EC%A0%81%EC%9A%A9%EC%8B%9C%EC%A0%90_%EA%B3%B5%ED%86%B5%EC%8B%9C%EA%B0%84%EC%B6%95_%EA%B5%90%EC%B0%A8%EB%A7%A4%EC%B2%B4_%EB%8F%99%EA%B8%B0%ED%99%94_UX_%EC%97%B0%EA%B5%AC.md) — 원문 전체, 특히 결정/예외·후속 정정
- [Archive 20](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/archive/20_%EC%A0%80%EC%A7%80%EC%97%B0_%EC%B6%9C%EB%A0%A5_%EC%8B%A4%EC%B8%A1%EB%8F%99%EA%B8%B0%ED%99%94_%EC%BA%98%EB%A6%AC%EB%B8%8C%EB%A0%88%EC%9D%B4%EC%85%98_%EC%97%B0%EA%B5%AC.md) — 원문 전체, 특히 결정/예외·후속 정정
- [Archive 21](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/archive/21_%ED%86%B5%ED%95%A9%EA%B7%B8%EB%9E%98%ED%94%84_%EC%BB%B4%ED%8C%8C%EC%9D%BC%EB%9F%AC_%EB%A9%94%EB%AA%A8%EB%A6%AC_GPU_CPU_%EC%A0%80%EC%A7%80%EC%97%B0_%EC%B5%9C%EC%A0%81%ED%99%94_%EA%B3%B5%EC%8B%9D%EC%97%B0%EA%B5%AC.md) — 원문 전체, 특히 결정/예외·후속 정정

**완료 전 확인:** 관련 원문·최근 승인·기각안 → 실제 코드의 호출 경로 → 사용자가 보는 결과/편집 가능성 → 테스트/실앱 등급 → 미구현/유예/다른 담당 CW 기록. 사용자 작품에 실질적으로 연결되지 않는 코드만으로 전체 완료 판정 금지.

### CW-401

**작업명:** Fast Path 사용자 조작 및 RT 안전

**추가 필독 — 실행 브랜치에만 존재하는 사용자 구상·설계·검증 원문:**
- [P4_TIME_LATENCY_CW400.md](https://github.com/ronarkim-max/creative-workstation/blob/cw/p3-p7/docs/working/P4_TIME_LATENCY_CW400.md) — Fast/Shadow/시간·계측 구현 범위 (BRANCH-ONLY-25-MAP-V1)


**해당 작업의 추가 원문·미해결·정정:** GAP-038 — [44개 세부 조건 원문 연결](MASTER_FOUND_REQUIREMENT_GAPS_20261107.md).

**이 CW에서 원문과 실제 코드를 대조할 주제:** Fast Path·사용자 조작 스트림.

**필독 정확한 원문 위치:**
- [AGENTS](https://github.com/ronarkim-max/creative-workstation/blob/main/AGENTS.md) — PHILOSOPHY-OPS-01 / READ-STAGE-01 / 권한
- [Archive 18](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/archive/18_%EC%8B%A4%EC%8B%9C%EA%B0%84_AI_%EC%9D%B8%EA%B0%84_%EB%8F%99%EC%8B%9C%ED%8E%B8%EC%A7%91_%EB%AC%B4%EC%A4%91%EB%8B%A8_%EC%A0%81%EC%9A%A9_%EC%95%84%ED%82%A4%ED%85%8D%EC%B2%98_%EC%97%B0%EA%B5%AC.md) — 원문 전체, 특히 결정/예외·후속 정정
- [P4](https://github.com/ronarkim-max/creative-workstation/blob/cw/p3-p7/docs/working/P4_TIME_LATENCY_CW400.md) — Fast/Shadow/실측 제한
- [DEC](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/working/DECISIONS_CURRENT.md) — 최신 사용자 정정·결정
- [Archive 17](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/archive/17_%EB%8B%A4%EC%A4%91_%ED%8C%8C%EB%9D%BC%EB%AF%B8%ED%84%B0_%EB%AA%A8%EB%93%88%EB%A0%88%EC%9D%B4%EC%85%98_%EC%9E%90%EB%8F%99%ED%99%94_AI%EC%88%98%EC%A0%95_%ED%95%A9%EC%84%B1%EC%A0%95%EC%B1%85_%EC%97%B0%EA%B5%AC.md) — 원문 전체, 특히 결정/예외·후속 정정
- [Archive 19](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/archive/19_%EB%B3%80%EA%B2%BD%EC%A0%81%EC%9A%A9%EC%8B%9C%EC%A0%90_%EA%B3%B5%ED%86%B5%EC%8B%9C%EA%B0%84%EC%B6%95_%EA%B5%90%EC%B0%A8%EB%A7%A4%EC%B2%B4_%EB%8F%99%EA%B8%B0%ED%99%94_UX_%EC%97%B0%EA%B5%AC.md) — 원문 전체, 특히 결정/예외·후속 정정

**완료 전 확인:** 관련 원문·최근 승인·기각안 → 실제 코드의 호출 경로 → 사용자가 보는 결과/편집 가능성 → 테스트/실앱 등급 → 미구현/유예/다른 담당 CW 기록. 사용자 작품에 실질적으로 연결되지 않는 코드만으로 전체 완료 판정 금지.

### CW-402

**작업명:** Shadow Runtime 준비·arm·commit

**추가 필독 — 실행 브랜치에만 존재하는 사용자 구상·설계·검증 원문:**
- [OPEN_ISSUES.md](https://github.com/ronarkim-max/creative-workstation/blob/cw/p3-p7/docs/working/OPEN_ISSUES.md) — 현재 미해결 사용자 선택/장치·보안 제약 (BRANCH-ONLY-25-MAP-V1)
- [P4_TIME_LATENCY_CW400.md](https://github.com/ronarkim-max/creative-workstation/blob/cw/p3-p7/docs/working/P4_TIME_LATENCY_CW400.md) — Fast/Shadow/시간·계측 구현 범위 (BRANCH-ONLY-25-MAP-V1)


**해당 작업의 추가 원문·미해결·정정:** GAP-008, GAP-023, GAP-039 — [44개 세부 조건 원문 연결](MASTER_FOUND_REQUIREMENT_GAPS_20261107.md).

**이 CW에서 원문과 실제 코드를 대조할 주제:** Shadow prepare/arm/commit 및 late 정책 미확정.

**필독 정확한 원문 위치:**
- [AGENTS](https://github.com/ronarkim-max/creative-workstation/blob/main/AGENTS.md) — PHILOSOPHY-OPS-01 / READ-STAGE-01 / 권한
- [Archive 18](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/archive/18_%EC%8B%A4%EC%8B%9C%EA%B0%84_AI_%EC%9D%B8%EA%B0%84_%EB%8F%99%EC%8B%9C%ED%8E%B8%EC%A7%91_%EB%AC%B4%EC%A4%91%EB%8B%A8_%EC%A0%81%EC%9A%A9_%EC%95%84%ED%82%A4%ED%85%8D%EC%B2%98_%EC%97%B0%EA%B5%AC.md) — 원문 전체, 특히 결정/예외·후속 정정
- [P4](https://github.com/ronarkim-max/creative-workstation/blob/cw/p3-p7/docs/working/P4_TIME_LATENCY_CW400.md) — Fast/Shadow/실측 제한
- [DEC](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/working/DECISIONS_CURRENT.md) — 최신 사용자 정정·결정
- [Archive 19](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/archive/19_%EB%B3%80%EA%B2%BD%EC%A0%81%EC%9A%A9%EC%8B%9C%EC%A0%90_%EA%B3%B5%ED%86%B5%EC%8B%9C%EA%B0%84%EC%B6%95_%EA%B5%90%EC%B0%A8%EB%A7%A4%EC%B2%B4_%EB%8F%99%EA%B8%B0%ED%99%94_UX_%EC%97%B0%EA%B5%AC.md) — 원문 전체, 특히 결정/예외·후속 정정
- [OPEN](https://github.com/ronarkim-max/creative-workstation/blob/cw/p3-p7/docs/working/OPEN_ISSUES.md) — 현재 남은 구상/결정/실앱
- [REQQUEUE](https://github.com/ronarkim-max/creative-workstation/blob/cw/p3-p7/docs/working/DECISION_REQUESTS.md) — 질문 원문·최신 승인

**완료 전 확인:** 관련 원문·최근 승인·기각안 → 실제 코드의 호출 경로 → 사용자가 보는 결과/편집 가능성 → 테스트/실앱 등급 → 미구현/유예/다른 담당 CW 기록. 사용자 작품에 실질적으로 연결되지 않는 코드만으로 전체 완료 판정 금지.

### CW-403

**작업명:** 외부 영상·오디오 레이턴시 계측

**추가 필독 — 실행 브랜치에만 존재하는 사용자 구상·설계·검증 원문:**
- [P4_TIME_LATENCY_CW400.md](https://github.com/ronarkim-max/creative-workstation/blob/cw/p3-p7/docs/working/P4_TIME_LATENCY_CW400.md) — Fast/Shadow/시간·계측 구현 범위 (BRANCH-ONLY-25-MAP-V1)


**해당 작업의 추가 원문·미해결·정정:** GAP-039 — [44개 세부 조건 원문 연결](MASTER_FOUND_REQUIREMENT_GAPS_20261107.md).

**이 CW에서 원문과 실제 코드를 대조할 주제:** 실제 DAC/화면/장치 지연 측정.

**필독 정확한 원문 위치:**
- [AGENTS](https://github.com/ronarkim-max/creative-workstation/blob/main/AGENTS.md) — PHILOSOPHY-OPS-01 / READ-STAGE-01 / 권한
- [Archive 18](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/archive/18_%EC%8B%A4%EC%8B%9C%EA%B0%84_AI_%EC%9D%B8%EA%B0%84_%EB%8F%99%EC%8B%9C%ED%8E%B8%EC%A7%91_%EB%AC%B4%EC%A4%91%EB%8B%A8_%EC%A0%81%EC%9A%A9_%EC%95%84%ED%82%A4%ED%85%8D%EC%B2%98_%EC%97%B0%EA%B5%AC.md) — 원문 전체, 특히 결정/예외·후속 정정
- [P4](https://github.com/ronarkim-max/creative-workstation/blob/cw/p3-p7/docs/working/P4_TIME_LATENCY_CW400.md) — Fast/Shadow/실측 제한
- [DEC](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/working/DECISIONS_CURRENT.md) — 최신 사용자 정정·결정
- [Archive 19](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/archive/19_%EB%B3%80%EA%B2%BD%EC%A0%81%EC%9A%A9%EC%8B%9C%EC%A0%90_%EA%B3%B5%ED%86%B5%EC%8B%9C%EA%B0%84%EC%B6%95_%EA%B5%90%EC%B0%A8%EB%A7%A4%EC%B2%B4_%EB%8F%99%EA%B8%B0%ED%99%94_UX_%EC%97%B0%EA%B5%AC.md) — 원문 전체, 특히 결정/예외·후속 정정
- [Archive 20](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/archive/20_%EC%A0%80%EC%A7%80%EC%97%B0_%EC%B6%9C%EB%A0%A5_%EC%8B%A4%EC%B8%A1%EB%8F%99%EA%B8%B0%ED%99%94_%EC%BA%98%EB%A6%AC%EB%B8%8C%EB%A0%88%EC%9D%B4%EC%85%98_%EC%97%B0%EA%B5%AC.md) — 원문 전체, 특히 결정/예외·후속 정정
- [OPEN](https://github.com/ronarkim-max/creative-workstation/blob/cw/p3-p7/docs/working/OPEN_ISSUES.md) — 현재 남은 구상/결정/실앱

**완료 전 확인:** 관련 원문·최근 승인·기각안 → 실제 코드의 호출 경로 → 사용자가 보는 결과/편집 가능성 → 테스트/실앱 등급 → 미구현/유예/다른 담당 CW 기록. 사용자 작품에 실질적으로 연결되지 않는 코드만으로 전체 완료 판정 금지.

### CW-404

**작업명:** 오디오 전문성의 검증 경계

**추가 필독 — 실행 브랜치에만 존재하는 사용자 구상·설계·검증 원문:**
- [P4_TIME_LATENCY_CW400.md](https://github.com/ronarkim-max/creative-workstation/blob/cw/p3-p7/docs/working/P4_TIME_LATENCY_CW400.md) — Fast/Shadow/시간·계측 구현 범위 (BRANCH-ONLY-25-MAP-V1)


**이 CW에서 원문과 실제 코드를 대조할 주제:** 음향 장치·RT/xrun 검증.

**필독 정확한 원문 위치:**
- [AGENTS](https://github.com/ronarkim-max/creative-workstation/blob/main/AGENTS.md) — PHILOSOPHY-OPS-01 / READ-STAGE-01 / 권한
- [Archive 18](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/archive/18_%EC%8B%A4%EC%8B%9C%EA%B0%84_AI_%EC%9D%B8%EA%B0%84_%EB%8F%99%EC%8B%9C%ED%8E%B8%EC%A7%91_%EB%AC%B4%EC%A4%91%EB%8B%A8_%EC%A0%81%EC%9A%A9_%EC%95%84%ED%82%A4%ED%85%8D%EC%B2%98_%EC%97%B0%EA%B5%AC.md) — 원문 전체, 특히 결정/예외·후속 정정
- [P4](https://github.com/ronarkim-max/creative-workstation/blob/cw/p3-p7/docs/working/P4_TIME_LATENCY_CW400.md) — Fast/Shadow/실측 제한
- [DEC](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/working/DECISIONS_CURRENT.md) — 최신 사용자 정정·결정
- [Archive 14](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/archive/14_%EC%98%A4%EB%94%94%EC%98%A4_GPU_%EC%9D%B4%EB%B2%A4%ED%8A%B8_%ED%86%B5%ED%95%A9%EA%B7%B8%EB%9E%98%ED%94%84_%EC%8B%A4%ED%96%89%EB%AA%A8%EB%8D%B8_%EA%B3%B5%EC%8B%9D%EB%B9%84%EA%B5%90%EC%97%B0%EA%B5%AC.md) — 원문 전체, 특히 결정/예외·후속 정정
- [Archive 20](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/archive/20_%EC%A0%80%EC%A7%80%EC%97%B0_%EC%B6%9C%EB%A0%A5_%EC%8B%A4%EC%B8%A1%EB%8F%99%EA%B8%B0%ED%99%94_%EC%BA%98%EB%A6%AC%EB%B8%8C%EB%A0%88%EC%9D%B4%EC%85%98_%EC%97%B0%EA%B5%AC.md) — 원문 전체, 특히 결정/예외·후속 정정

**완료 전 확인:** 관련 원문·최근 승인·기각안 → 실제 코드의 호출 경로 → 사용자가 보는 결과/편집 가능성 → 테스트/실앱 등급 → 미구현/유예/다른 담당 CW 기록. 사용자 작품에 실질적으로 연결되지 않는 코드만으로 전체 완료 판정 금지.

### CW-405

**작업명:** 실제 시각 실행 자원/퍼포먼스 모델

**추가 필독 — 실행 브랜치에만 존재하는 사용자 구상·설계·검증 원문:**
- [P4_TIME_LATENCY_CW400.md](https://github.com/ronarkim-max/creative-workstation/blob/cw/p3-p7/docs/working/P4_TIME_LATENCY_CW400.md) — Fast/Shadow/시간·계측 구현 범위 (BRANCH-ONLY-25-MAP-V1)


**해당 작업의 추가 원문·미해결·정정:** GAP-024 — [44개 세부 조건 원문 연결](MASTER_FOUND_REQUIREMENT_GAPS_20261107.md).

**이 CW에서 원문과 실제 코드를 대조할 주제:** GPU/CPU 실제 cost·리소스 경계.

**필독 정확한 원문 위치:**
- [AGENTS](https://github.com/ronarkim-max/creative-workstation/blob/main/AGENTS.md) — PHILOSOPHY-OPS-01 / READ-STAGE-01 / 권한
- [Archive 18](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/archive/18_%EC%8B%A4%EC%8B%9C%EA%B0%84_AI_%EC%9D%B8%EA%B0%84_%EB%8F%99%EC%8B%9C%ED%8E%B8%EC%A7%91_%EB%AC%B4%EC%A4%91%EB%8B%A8_%EC%A0%81%EC%9A%A9_%EC%95%84%ED%82%A4%ED%85%8D%EC%B2%98_%EC%97%B0%EA%B5%AC.md) — 원문 전체, 특히 결정/예외·후속 정정
- [P4](https://github.com/ronarkim-max/creative-workstation/blob/cw/p3-p7/docs/working/P4_TIME_LATENCY_CW400.md) — Fast/Shadow/실측 제한
- [DEC](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/working/DECISIONS_CURRENT.md) — 최신 사용자 정정·결정
- [Archive 21](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/archive/21_%ED%86%B5%ED%95%A9%EA%B7%B8%EB%9E%98%ED%94%84_%EC%BB%B4%ED%8C%8C%EC%9D%BC%EB%9F%AC_%EB%A9%94%EB%AA%A8%EB%A6%AC_GPU_CPU_%EC%A0%80%EC%A7%80%EC%97%B0_%EC%B5%9C%EC%A0%81%ED%99%94_%EA%B3%B5%EC%8B%9D%EC%97%B0%EA%B5%AC.md) — 원문 전체, 특히 결정/예외·후속 정정
- [Archive 14](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/archive/14_%EC%98%A4%EB%94%94%EC%98%A4_GPU_%EC%9D%B4%EB%B2%A4%ED%8A%B8_%ED%86%B5%ED%95%A9%EA%B7%B8%EB%9E%98%ED%94%84_%EC%8B%A4%ED%96%89%EB%AA%A8%EB%8D%B8_%EA%B3%B5%EC%8B%9D%EB%B9%84%EA%B5%90%EC%97%B0%EA%B5%AC.md) — 원문 전체, 특히 결정/예외·후속 정정
- [P3](https://github.com/ronarkim-max/creative-workstation/blob/cw/p3-p7/docs/working/P3_UCR_SLICE_CW300.md) — 실제 audio/visual 실행 증거·남은 부분

**완료 전 확인:** 관련 원문·최근 승인·기각안 → 실제 코드의 호출 경로 → 사용자가 보는 결과/편집 가능성 → 테스트/실앱 등급 → 미구현/유예/다른 담당 CW 기록. 사용자 작품에 실질적으로 연결되지 않는 코드만으로 전체 완료 판정 금지.

### CW-406

**작업명:** 센서·MIDI·외부 IO 첫 실제 입력

**추가 필독 — 실행 브랜치에만 존재하는 사용자 구상·설계·검증 원문:**
- [P4_TIME_LATENCY_CW400.md](https://github.com/ronarkim-max/creative-workstation/blob/cw/p3-p7/docs/working/P4_TIME_LATENCY_CW400.md) — Fast/Shadow/시간·계측 구현 범위 (BRANCH-ONLY-25-MAP-V1)


**인터뷰 원문 단위:** UIR-035, UIR-036, UIR-037, UIR-038, UIR-073, UIR-074, UIR-075, UIR-076 — [90개 정확한 원문 줄/변경 이력](MASTER_INTERVIEW_90_ITEMS_TRACE_20261107.md).

**해당 작업의 추가 원문·미해결·정정:** GAP-025, GAP-030 — [44개 세부 조건 원문 연결](MASTER_FOUND_REQUIREMENT_GAPS_20261107.md).

**이 CW에서 원문과 실제 코드를 대조할 주제:** MIDI·센서·외부 입력 장치.

**필독 정확한 원문 위치:**
- [AGENTS](https://github.com/ronarkim-max/creative-workstation/blob/main/AGENTS.md) — PHILOSOPHY-OPS-01 / READ-STAGE-01 / 권한
- [Archive 18](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/archive/18_%EC%8B%A4%EC%8B%9C%EA%B0%84_AI_%EC%9D%B8%EA%B0%84_%EB%8F%99%EC%8B%9C%ED%8E%B8%EC%A7%91_%EB%AC%B4%EC%A4%91%EB%8B%A8_%EC%A0%81%EC%9A%A9_%EC%95%84%ED%82%A4%ED%85%8D%EC%B2%98_%EC%97%B0%EA%B5%AC.md) — 원문 전체, 특히 결정/예외·후속 정정
- [P4](https://github.com/ronarkim-max/creative-workstation/blob/cw/p3-p7/docs/working/P4_TIME_LATENCY_CW400.md) — Fast/Shadow/실측 제한
- [DEC](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/working/DECISIONS_CURRENT.md) — 최신 사용자 정정·결정
- [Archive 16](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/archive/16_%EC%8A%A4%EB%A7%88%ED%8A%B8_%EB%A7%A4%EC%B2%B4%EA%B0%84_%EC%97%B0%EA%B2%B0_%EB%8B%A8%EC%9C%84_%EC%8B%9C%EA%B0%84_%EB%B3%80%ED%99%98_UX_%EC%97%B0%EA%B5%AC.md) — 원문 전체, 특히 결정/예외·후속 정정
- [Archive 19](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/archive/19_%EB%B3%80%EA%B2%BD%EC%A0%81%EC%9A%A9%EC%8B%9C%EC%A0%90_%EA%B3%B5%ED%86%B5%EC%8B%9C%EA%B0%84%EC%B6%95_%EA%B5%90%EC%B0%A8%EB%A7%A4%EC%B2%B4_%EB%8F%99%EA%B8%B0%ED%99%94_UX_%EC%97%B0%EA%B5%AC.md) — 원문 전체, 특히 결정/예외·후속 정정
- [REQ](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/working/USER_REQUIREMENTS_INTERVIEW.md) — 1~22라운드

**완료 전 확인:** 관련 원문·최근 승인·기각안 → 실제 코드의 호출 경로 → 사용자가 보는 결과/편집 가능성 → 테스트/실앱 등급 → 미구현/유예/다른 담당 CW 기록. 사용자 작품에 실질적으로 연결되지 않는 코드만으로 전체 완료 판정 금지.

### CW-407

**작업명:** 샘플·프레임·이벤트 기록 계약(TRAJ)

**추가 필독 — 실행 브랜치에만 존재하는 사용자 구상·설계·검증 원문:**
- [P4_TIME_LATENCY_CW400.md](https://github.com/ronarkim-max/creative-workstation/blob/cw/p3-p7/docs/working/P4_TIME_LATENCY_CW400.md) — Fast/Shadow/시간·계측 구현 범위 (BRANCH-ONLY-25-MAP-V1)


**해당 작업의 추가 원문·미해결·정정:** GAP-025, GAP-030 — [44개 세부 조건 원문 연결](MASTER_FOUND_REQUIREMENT_GAPS_20261107.md).

**이 CW에서 원문과 실제 코드를 대조할 주제:** TRAJ raw input/seed/event/order/checkpoint/replay.

**필독 정확한 원문 위치:**
- [AGENTS](https://github.com/ronarkim-max/creative-workstation/blob/main/AGENTS.md) — PHILOSOPHY-OPS-01 / READ-STAGE-01 / 권한
- [Archive 18](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/archive/18_%EC%8B%A4%EC%8B%9C%EA%B0%84_AI_%EC%9D%B8%EA%B0%84_%EB%8F%99%EC%8B%9C%ED%8E%B8%EC%A7%91_%EB%AC%B4%EC%A4%91%EB%8B%A8_%EC%A0%81%EC%9A%A9_%EC%95%84%ED%82%A4%ED%85%8D%EC%B2%98_%EC%97%B0%EA%B5%AC.md) — 원문 전체, 특히 결정/예외·후속 정정
- [P4](https://github.com/ronarkim-max/creative-workstation/blob/cw/p3-p7/docs/working/P4_TIME_LATENCY_CW400.md) — Fast/Shadow/실측 제한
- [DEC](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/working/DECISIONS_CURRENT.md) — 최신 사용자 정정·결정
- [Archive 24](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/archive/24_%ED%98%84%EC%83%81%ED%8F%AC%EC%B0%A9_%EC%9B%90%EB%A6%AC%ED%83%90%EA%B5%AC_%EC%83%88%ED%91%9C%ED%98%84%EB%8F%84%EA%B5%AC%ED%99%94_%EC%B0%BD%EC%9E%91UX_%EC%97%B0%EA%B5%AC.md) — 원문 전체, 특히 결정/예외·후속 정정
- [Archive 25](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/archive/25_%ED%8F%AC%EC%B0%A9%EB%B6%80%EB%B6%84_%EC%9E%90%EC%9C%A0%ED%95%B4%EC%B2%B4_%EB%B3%80%ED%98%95_%EC%9E%AC%EC%A1%B0%ED%95%A9_%EC%9D%B4%EC%8B%9D_%EC%B0%BD%EC%9E%91%EC%8B%9C%EC%8A%A4%ED%85%9C_%EC%97%B0%EA%B5%AC.md) — 원문 전체, 특히 결정/예외·후속 정정
- [Issue #39](https://github.com/ronarkim-max/creative-workstation/issues/39) — UCR 확정/관찰→증거→추출

**완료 전 확인:** 관련 원문·최근 승인·기각안 → 실제 코드의 호출 경로 → 사용자가 보는 결과/편집 가능성 → 테스트/실앱 등급 → 미구현/유예/다른 담당 CW 기록. 사용자 작품에 실질적으로 연결되지 않는 코드만으로 전체 완료 판정 금지.

### CW-408

**작업명:** 실행 계획 성능 최적화의 선택적 적용

**추가 최신 사용자 요구:** GAP-043 — [GAP-041~044 원문/결정](MASTER_FOUND_REQUIREMENT_GAPS_20261107.md).

**추가 필독 — 실행 브랜치에만 존재하는 사용자 구상·설계·검증 원문:**
- [LIMITS.md](https://github.com/ronarkim-max/creative-workstation/blob/cw/p3-p7/docs/working/LIMITS.md) — 현재 한도는 임시 안전/성능 가정, 영구 예술적 제약 아님 (BRANCH-ONLY-25-MAP-V1)
- [P4_TIME_LATENCY_CW400.md](https://github.com/ronarkim-max/creative-workstation/blob/cw/p3-p7/docs/working/P4_TIME_LATENCY_CW400.md) — Fast/Shadow/시간·계측 구현 범위 (BRANCH-ONLY-25-MAP-V1)


**인터뷰 원문 단위:** UIR-060, UIR-061, UIR-062, UIR-063, UIR-064 — [90개 정확한 원문 줄/변경 이력](MASTER_INTERVIEW_90_ITEMS_TRACE_20261107.md).

**해당 작업의 추가 원문·미해결·정정:** GAP-024 — [44개 세부 조건 원문 연결](MASTER_FOUND_REQUIREMENT_GAPS_20261107.md).

**이 CW에서 원문과 실제 코드를 대조할 주제:** 실행 계획 최적화·직접 편집 자유 유지.

**필독 정확한 원문 위치:**
- [AGENTS](https://github.com/ronarkim-max/creative-workstation/blob/main/AGENTS.md) — PHILOSOPHY-OPS-01 / READ-STAGE-01 / 권한
- [Archive 18](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/archive/18_%EC%8B%A4%EC%8B%9C%EA%B0%84_AI_%EC%9D%B8%EA%B0%84_%EB%8F%99%EC%8B%9C%ED%8E%B8%EC%A7%91_%EB%AC%B4%EC%A4%91%EB%8B%A8_%EC%A0%81%EC%9A%A9_%EC%95%84%ED%82%A4%ED%85%8D%EC%B2%98_%EC%97%B0%EA%B5%AC.md) — 원문 전체, 특히 결정/예외·후속 정정
- [P4](https://github.com/ronarkim-max/creative-workstation/blob/cw/p3-p7/docs/working/P4_TIME_LATENCY_CW400.md) — Fast/Shadow/실측 제한
- [DEC](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/working/DECISIONS_CURRENT.md) — 최신 사용자 정정·결정
- [Archive 21](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/archive/21_%ED%86%B5%ED%95%A9%EA%B7%B8%EB%9E%98%ED%94%84_%EC%BB%B4%ED%8C%8C%EC%9D%BC%EB%9F%AC_%EB%A9%94%EB%AA%A8%EB%A6%AC_GPU_CPU_%EC%A0%80%EC%A7%80%EC%97%B0_%EC%B5%9C%EC%A0%81%ED%99%94_%EA%B3%B5%EC%8B%9D%EC%97%B0%EA%B5%AC.md) — 원문 전체, 특히 결정/예외·후속 정정
- [DOMAUD](https://github.com/ronarkim-max/creative-workstation/blob/docs/domino-009-temporal-branch-weaving-20261106/docs/working/CORE_PURPOSE_DRIFT_AUDIT_20261106.md) — 기능 과다·철학 검토

**완료 전 확인:** 관련 원문·최근 승인·기각안 → 실제 코드의 호출 경로 → 사용자가 보는 결과/편집 가능성 → 테스트/실앱 등급 → 미구현/유예/다른 담당 CW 기록. 사용자 작품에 실질적으로 연결되지 않는 코드만으로 전체 완료 판정 금지.

### CW-500

**작업명:** 결과 화면의 실제 대상 선택/참조

**추가 필독 — 실행 브랜치에만 존재하는 사용자 구상·설계·검증 원문:**
- [P5_CAPTURE_CLOSURE_CW500.md](https://github.com/ronarkim-max/creative-workstation/blob/cw/p3-p7/docs/working/P5_CAPTURE_CLOSURE_CW500.md) — 선택·원인·Closure 구현 범위 (BRANCH-ONLY-25-MAP-V1)
- [VISUAL01_A_DESIGN.md](https://github.com/ronarkim-max/creative-workstation/blob/cw/p3-p7/docs/working/VISUAL01_A_DESIGN.md) — TD/Blender 실제 구조를 Result 선택/해체/Mock 교체 (BRANCH-ONLY-25-MAP-V1)


**인터뷰 원문 단위:** UIR-013, UIR-014, UIR-015, UIR-016, UIR-017, UIR-056, UIR-057, UIR-058, UIR-059 — [90개 정확한 원문 줄/변경 이력](MASTER_INTERVIEW_90_ITEMS_TRACE_20261107.md).

**해당 작업의 추가 원문·미해결·정정:** GAP-005 — [44개 세부 조건 원문 연결](MASTER_FOUND_REQUIREMENT_GAPS_20261107.md).

**이 CW에서 원문과 실제 코드를 대조할 주제:** Result 대상→실제 source/producer.

**필독 정확한 원문 위치:**
- [AGENTS](https://github.com/ronarkim-max/creative-workstation/blob/main/AGENTS.md) — PHILOSOPHY-OPS-01 / READ-STAGE-01 / 권한
- [Archive 25](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/archive/25_%ED%8F%AC%EC%B0%A9%EB%B6%80%EB%B6%84_%EC%9E%90%EC%9C%A0%ED%95%B4%EC%B2%B4_%EB%B3%80%ED%98%95_%EC%9E%AC%EC%A1%B0%ED%95%A9_%EC%9D%B4%EC%8B%9D_%EC%B0%BD%EC%9E%91%EC%8B%9C%EC%8A%A4%ED%85%9C_%EC%97%B0%EA%B5%AC.md) — 원문 전체, 특히 결정/예외·후속 정정
- [P5](https://github.com/ronarkim-max/creative-workstation/blob/cw/p3-p7/docs/working/P5_CAPTURE_CLOSURE_CW500.md) — 실제 포착·Closure 제한
- [Issue #40](https://github.com/ronarkim-max/creative-workstation/issues/40) — 전체 설계/22라운드/17댓글
- [Archive 23](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/archive/23_%EC%83%88%EB%A1%9C%EC%9A%B4_%EC%B0%BD%EC%9E%91%EB%B0%A9%EC%8B%9D_%ED%95%B5%EC%8B%AC%EC%9B%90%EB%A6%AC%EC%99%80_%EC%9E%91%EC%97%85%EA%B2%BD%ED%97%98_%EC%84%A0%EC%96%B8%EC%84%9C.md) — 원문 전체, 특히 결정/예외·후속 정정
- [Archive 24](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/archive/24_%ED%98%84%EC%83%81%ED%8F%AC%EC%B0%A9_%EC%9B%90%EB%A6%AC%ED%83%90%EA%B5%AC_%EC%83%88%ED%91%9C%ED%98%84%EB%8F%84%EA%B5%AC%ED%99%94_%EC%B0%BD%EC%9E%91UX_%EC%97%B0%EA%B5%AC.md) — 원문 전체, 특히 결정/예외·후속 정정
- [Archive 26](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/archive/26_%EC%9E%90%EC%9C%A0%ED%8F%AC%EC%B0%A9%EA%B2%BD%EA%B3%84_%EC%84%A0%ED%83%9D%EC%8B%9D_%EC%9D%98%EC%A1%B4%EC%84%B1%EC%BB%B7_%EB%8B%A4%EB%A7%A4%EC%B2%B4_UX_%EC%97%B0%EA%B5%AC.md) — 원문 전체, 특히 결정/예외·후속 정정
- [Issue #40 댓글 6600051884](https://github.com/ronarkim-max/creative-workstation/issues/40#issuecomment-6600051884) — 기본 포착: 물체·실제 움직임·생성 원리

**완료 전 확인:** 관련 원문·최근 승인·기각안 → 실제 코드의 호출 경로 → 사용자가 보는 결과/편집 가능성 → 테스트/실앱 등급 → 미구현/유예/다른 담당 CW 기록. 사용자 작품에 실질적으로 연결되지 않는 코드만으로 전체 완료 판정 금지.

### CW-501

**작업명:** 다중 입구와 Selection Expression

**추가 필독 — 실행 브랜치에만 존재하는 사용자 구상·설계·검증 원문:**
- [P5_CAPTURE_CLOSURE_CW500.md](https://github.com/ronarkim-max/creative-workstation/blob/cw/p3-p7/docs/working/P5_CAPTURE_CLOSURE_CW500.md) — 선택·원인·Closure 구현 범위 (BRANCH-ONLY-25-MAP-V1)
- [VISUAL01_A_DESIGN.md](https://github.com/ronarkim-max/creative-workstation/blob/cw/p3-p7/docs/working/VISUAL01_A_DESIGN.md) — TD/Blender 실제 구조를 Result 선택/해체/Mock 교체 (BRANCH-ONLY-25-MAP-V1)


**인터뷰 원문 단위:** UIR-013, UIR-014, UIR-015, UIR-016, UIR-017 — [90개 정확한 원문 줄/변경 이력](MASTER_INTERVIEW_90_ITEMS_TRACE_20261107.md).

**이 CW에서 원문과 실제 코드를 대조할 주제:** selection expression·목록/AI/사건 경로.

**필독 정확한 원문 위치:**
- [AGENTS](https://github.com/ronarkim-max/creative-workstation/blob/main/AGENTS.md) — PHILOSOPHY-OPS-01 / READ-STAGE-01 / 권한
- [Archive 25](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/archive/25_%ED%8F%AC%EC%B0%A9%EB%B6%80%EB%B6%84_%EC%9E%90%EC%9C%A0%ED%95%B4%EC%B2%B4_%EB%B3%80%ED%98%95_%EC%9E%AC%EC%A1%B0%ED%95%A9_%EC%9D%B4%EC%8B%9D_%EC%B0%BD%EC%9E%91%EC%8B%9C%EC%8A%A4%ED%85%9C_%EC%97%B0%EA%B5%AC.md) — 원문 전체, 특히 결정/예외·후속 정정
- [P5](https://github.com/ronarkim-max/creative-workstation/blob/cw/p3-p7/docs/working/P5_CAPTURE_CLOSURE_CW500.md) — 실제 포착·Closure 제한
- [Issue #40](https://github.com/ronarkim-max/creative-workstation/issues/40) — 전체 설계/22라운드/17댓글
- [Archive 26](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/archive/26_%EC%9E%90%EC%9C%A0%ED%8F%AC%EC%B0%A9%EA%B2%BD%EA%B3%84_%EC%84%A0%ED%83%9D%EC%8B%9D_%EC%9D%98%EC%A1%B4%EC%84%B1%EC%BB%B7_%EB%8B%A4%EB%A7%A4%EC%B2%B4_UX_%EC%97%B0%EA%B5%AC.md) — 원문 전체, 특히 결정/예외·후속 정정
- [Issue #7 댓글 6565352059](https://github.com/ronarkim-max/creative-workstation/issues/7#issuecomment-6565352059) — 관찰→증거→편집 가능한 추출 승인

**완료 전 확인:** 관련 원문·최근 승인·기각안 → 실제 코드의 호출 경로 → 사용자가 보는 결과/편집 가능성 → 테스트/실앱 등급 → 미구현/유예/다른 담당 CW 기록. 사용자 작품에 실질적으로 연결되지 않는 코드만으로 전체 완료 판정 금지.

### CW-502

**작업명:** Capture와 실시간 타임 윈도우 연결

**추가 필독 — 실행 브랜치에만 존재하는 사용자 구상·설계·검증 원문:**
- [P5_CAPTURE_CLOSURE_CW500.md](https://github.com/ronarkim-max/creative-workstation/blob/cw/p3-p7/docs/working/P5_CAPTURE_CLOSURE_CW500.md) — 선택·원인·Closure 구현 범위 (BRANCH-ONLY-25-MAP-V1)


**해당 작업의 추가 원문·미해결·정정:** GAP-004, GAP-038 — [44개 세부 조건 원문 연결](MASTER_FOUND_REQUIREMENT_GAPS_20261107.md).

**이 CW에서 원문과 실제 코드를 대조할 주제:** 객체 기본 CAP와 선택적 retroactive time.

**필독 정확한 원문 위치:**
- [AGENTS](https://github.com/ronarkim-max/creative-workstation/blob/main/AGENTS.md) — PHILOSOPHY-OPS-01 / READ-STAGE-01 / 권한
- [Archive 25](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/archive/25_%ED%8F%AC%EC%B0%A9%EB%B6%80%EB%B6%84_%EC%9E%90%EC%9C%A0%ED%95%B4%EC%B2%B4_%EB%B3%80%ED%98%95_%EC%9E%AC%EC%A1%B0%ED%95%A9_%EC%9D%B4%EC%8B%9D_%EC%B0%BD%EC%9E%91%EC%8B%9C%EC%8A%A4%ED%85%9C_%EC%97%B0%EA%B5%AC.md) — 원문 전체, 특히 결정/예외·후속 정정
- [P5](https://github.com/ronarkim-max/creative-workstation/blob/cw/p3-p7/docs/working/P5_CAPTURE_CLOSURE_CW500.md) — 실제 포착·Closure 제한
- [Issue #40](https://github.com/ronarkim-max/creative-workstation/issues/40) — 전체 설계/22라운드/17댓글
- [Archive 24](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/archive/24_%ED%98%84%EC%83%81%ED%8F%AC%EC%B0%A9_%EC%9B%90%EB%A6%AC%ED%83%90%EA%B5%AC_%EC%83%88%ED%91%9C%ED%98%84%EB%8F%84%EA%B5%AC%ED%99%94_%EC%B0%BD%EC%9E%91UX_%EC%97%B0%EA%B5%AC.md) — 원문 전체, 특히 결정/예외·후속 정정
- [Archive 26](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/archive/26_%EC%9E%90%EC%9C%A0%ED%8F%AC%EC%B0%A9%EA%B2%BD%EA%B3%84_%EC%84%A0%ED%83%9D%EC%8B%9D_%EC%9D%98%EC%A1%B4%EC%84%B1%EC%BB%B7_%EB%8B%A4%EB%A7%A4%EC%B2%B4_UX_%EC%97%B0%EA%B5%AC.md) — 원문 전체, 특히 결정/예외·후속 정정
- [Issue #40 댓글 6600051884](https://github.com/ronarkim-max/creative-workstation/issues/40#issuecomment-6600051884) — 기본 포착: 물체·실제 움직임·생성 원리

**완료 전 확인:** 관련 원문·최근 승인·기각안 → 실제 코드의 호출 경로 → 사용자가 보는 결과/편집 가능성 → 테스트/실앱 등급 → 미구현/유예/다른 담당 CW 기록. 사용자 작품에 실질적으로 연결되지 않는 코드만으로 전체 완료 판정 금지.

### CW-503

**작업명:** 원인 Trace: 실제 구조와 AI 추정 분리

**추가 필독 — 실행 브랜치에만 존재하는 사용자 구상·설계·검증 원문:**
- [P5_CAPTURE_CLOSURE_CW500.md](https://github.com/ronarkim-max/creative-workstation/blob/cw/p3-p7/docs/working/P5_CAPTURE_CLOSURE_CW500.md) — 선택·원인·Closure 구현 범위 (BRANCH-ONLY-25-MAP-V1)
- [VISUAL01_A_DESIGN.md](https://github.com/ronarkim-max/creative-workstation/blob/cw/p3-p7/docs/working/VISUAL01_A_DESIGN.md) — TD/Blender 실제 구조를 Result 선택/해체/Mock 교체 (BRANCH-ONLY-25-MAP-V1)


**인터뷰 원문 단위:** UIR-009, UIR-010, UIR-011, UIR-012 — [90개 정확한 원문 줄/변경 이력](MASTER_INTERVIEW_90_ITEMS_TRACE_20261107.md).

**해당 작업의 추가 원문·미해결·정정:** GAP-005 — [44개 세부 조건 원문 연결](MASTER_FOUND_REQUIREMENT_GAPS_20261107.md).

**이 CW에서 원문과 실제 코드를 대조할 주제:** 확정 원인/기여/AI 추정/반사실 관찰.

**필독 정확한 원문 위치:**
- [AGENTS](https://github.com/ronarkim-max/creative-workstation/blob/main/AGENTS.md) — PHILOSOPHY-OPS-01 / READ-STAGE-01 / 권한
- [Archive 25](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/archive/25_%ED%8F%AC%EC%B0%A9%EB%B6%80%EB%B6%84_%EC%9E%90%EC%9C%A0%ED%95%B4%EC%B2%B4_%EB%B3%80%ED%98%95_%EC%9E%AC%EC%A1%B0%ED%95%A9_%EC%9D%B4%EC%8B%9D_%EC%B0%BD%EC%9E%91%EC%8B%9C%EC%8A%A4%ED%85%9C_%EC%97%B0%EA%B5%AC.md) — 원문 전체, 특히 결정/예외·후속 정정
- [P5](https://github.com/ronarkim-max/creative-workstation/blob/cw/p3-p7/docs/working/P5_CAPTURE_CLOSURE_CW500.md) — 실제 포착·Closure 제한
- [Issue #40](https://github.com/ronarkim-max/creative-workstation/issues/40) — 전체 설계/22라운드/17댓글
- [Archive 24](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/archive/24_%ED%98%84%EC%83%81%ED%8F%AC%EC%B0%A9_%EC%9B%90%EB%A6%AC%ED%83%90%EA%B5%AC_%EC%83%88%ED%91%9C%ED%98%84%EB%8F%84%EA%B5%AC%ED%99%94_%EC%B0%BD%EC%9E%91UX_%EC%97%B0%EA%B5%AC.md) — 원문 전체, 특히 결정/예외·후속 정정
- [DM4](https://github.com/ronarkim-max/creative-workstation/blob/docs/domino-009-temporal-branch-weaving-20261106/docs/working/DOMINO_004_COUNTERFACTUAL_CREATIVE_INTERACTION_20261106.md) — FULL_DESIGN 전체

**완료 전 확인:** 관련 원문·최근 승인·기각안 → 실제 코드의 호출 경로 → 사용자가 보는 결과/편집 가능성 → 테스트/실앱 등급 → 미구현/유예/다른 담당 CW 기록. 사용자 작품에 실질적으로 연결되지 않는 코드만으로 전체 완료 판정 금지.

### CW-504

**작업명:** Fragment의 열린 편집 단위

**추가 필독 — 실행 브랜치에만 존재하는 사용자 구상·설계·검증 원문:**
- [P5_CAPTURE_CLOSURE_CW500.md](https://github.com/ronarkim-max/creative-workstation/blob/cw/p3-p7/docs/working/P5_CAPTURE_CLOSURE_CW500.md) — 선택·원인·Closure 구현 범위 (BRANCH-ONLY-25-MAP-V1)
- [VISUAL01_A_DESIGN.md](https://github.com/ronarkim-max/creative-workstation/blob/cw/p3-p7/docs/working/VISUAL01_A_DESIGN.md) — TD/Blender 실제 구조를 Result 선택/해체/Mock 교체 (BRANCH-ONLY-25-MAP-V1)


**인터뷰 원문 단위:** UIR-077, UIR-078, UIR-079, UIR-080 — [90개 정확한 원문 줄/변경 이력](MASTER_INTERVIEW_90_ITEMS_TRACE_20261107.md).

**이 CW에서 원문과 실제 코드를 대조할 주제:** 관계·상태·임의 새 원리까지 Fragment 허용.

**필독 정확한 원문 위치:**
- [AGENTS](https://github.com/ronarkim-max/creative-workstation/blob/main/AGENTS.md) — PHILOSOPHY-OPS-01 / READ-STAGE-01 / 권한
- [Archive 25](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/archive/25_%ED%8F%AC%EC%B0%A9%EB%B6%80%EB%B6%84_%EC%9E%90%EC%9C%A0%ED%95%B4%EC%B2%B4_%EB%B3%80%ED%98%95_%EC%9E%AC%EC%A1%B0%ED%95%A9_%EC%9D%B4%EC%8B%9D_%EC%B0%BD%EC%9E%91%EC%8B%9C%EC%8A%A4%ED%85%9C_%EC%97%B0%EA%B5%AC.md) — 원문 전체, 특히 결정/예외·후속 정정
- [P5](https://github.com/ronarkim-max/creative-workstation/blob/cw/p3-p7/docs/working/P5_CAPTURE_CLOSURE_CW500.md) — 실제 포착·Closure 제한
- [Issue #40](https://github.com/ronarkim-max/creative-workstation/issues/40) — 전체 설계/22라운드/17댓글
- [Archive 26](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/archive/26_%EC%9E%90%EC%9C%A0%ED%8F%AC%EC%B0%A9%EA%B2%BD%EA%B3%84_%EC%84%A0%ED%83%9D%EC%8B%9D_%EC%9D%98%EC%A1%B4%EC%84%B1%EC%BB%B7_%EB%8B%A4%EB%A7%A4%EC%B2%B4_UX_%EC%97%B0%EA%B5%AC.md) — 원문 전체, 특히 결정/예외·후속 정정
- [DM3](https://github.com/ronarkim-max/creative-workstation/blob/docs/domino-009-temporal-branch-weaving-20261106/docs/working/DOMINO_003_CROSS_MEDIA_SEMANTIC_TRANSFER_20261105.md) — FULL_DESIGN 전체

**완료 전 확인:** 관련 원문·최근 승인·기각안 → 실제 코드의 호출 경로 → 사용자가 보는 결과/편집 가능성 → 테스트/실앱 등급 → 미구현/유예/다른 담당 CW 기록. 사용자 작품에 실질적으로 연결되지 않는 코드만으로 전체 완료 판정 금지.

### CW-505

**작업명:** Closure: Interface/Bindings/Lineage/state/effect

**추가 필독 — 실행 브랜치에만 존재하는 사용자 구상·설계·검증 원문:**
- [P5_CAPTURE_CLOSURE_CW500.md](https://github.com/ronarkim-max/creative-workstation/blob/cw/p3-p7/docs/working/P5_CAPTURE_CLOSURE_CW500.md) — 선택·원인·Closure 구현 범위 (BRANCH-ONLY-25-MAP-V1)
- [VISUAL01_A_DESIGN.md](https://github.com/ronarkim-max/creative-workstation/blob/cw/p3-p7/docs/working/VISUAL01_A_DESIGN.md) — TD/Blender 실제 구조를 Result 선택/해체/Mock 교체 (BRANCH-ONLY-25-MAP-V1)


**해당 작업의 추가 원문·미해결·정정:** GAP-011 — [44개 세부 조건 원문 연결](MASTER_FOUND_REQUIREMENT_GAPS_20261107.md).

**이 CW에서 원문과 실제 코드를 대조할 주제:** Closure/Interface/Bindings/Lineage/Trace 참조.

**필독 정확한 원문 위치:**
- [AGENTS](https://github.com/ronarkim-max/creative-workstation/blob/main/AGENTS.md) — PHILOSOPHY-OPS-01 / READ-STAGE-01 / 권한
- [Archive 25](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/archive/25_%ED%8F%AC%EC%B0%A9%EB%B6%80%EB%B6%84_%EC%9E%90%EC%9C%A0%ED%95%B4%EC%B2%B4_%EB%B3%80%ED%98%95_%EC%9E%AC%EC%A1%B0%ED%95%A9_%EC%9D%B4%EC%8B%9D_%EC%B0%BD%EC%9E%91%EC%8B%9C%EC%8A%A4%ED%85%9C_%EC%97%B0%EA%B5%AC.md) — 원문 전체, 특히 결정/예외·후속 정정
- [P5](https://github.com/ronarkim-max/creative-workstation/blob/cw/p3-p7/docs/working/P5_CAPTURE_CLOSURE_CW500.md) — 실제 포착·Closure 제한
- [Issue #40](https://github.com/ronarkim-max/creative-workstation/issues/40) — 전체 설계/22라운드/17댓글
- [HANDOFF](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/working/DESIGN_CLAUDE_20261103.md) — CUT/TRAJ/FRAG/MAP/BIND 승인
- [Archive 26](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/archive/26_%EC%9E%90%EC%9C%A0%ED%8F%AC%EC%B0%A9%EA%B2%BD%EA%B3%84_%EC%84%A0%ED%83%9D%EC%8B%9D_%EC%9D%98%EC%A1%B4%EC%84%B1%EC%BB%B7_%EB%8B%A4%EB%A7%A4%EC%B2%B4_UX_%EC%97%B0%EA%B5%AC.md) — 원문 전체, 특히 결정/예외·후속 정정

**완료 전 확인:** 관련 원문·최근 승인·기각안 → 실제 코드의 호출 경로 → 사용자가 보는 결과/편집 가능성 → 테스트/실앱 등급 → 미구현/유예/다른 담당 CW 기록. 사용자 작품에 실질적으로 연결되지 않는 코드만으로 전체 완료 판정 금지.

### CW-506

**작업명:** Extraction Cut Inspector의 최소 상호작용

**추가 필독 — 실행 브랜치에만 존재하는 사용자 구상·설계·검증 원문:**
- [P5_CAPTURE_CLOSURE_CW500.md](https://github.com/ronarkim-max/creative-workstation/blob/cw/p3-p7/docs/working/P5_CAPTURE_CLOSURE_CW500.md) — 선택·원인·Closure 구현 범위 (BRANCH-ONLY-25-MAP-V1)
- [VISUAL01_A_DESIGN.md](https://github.com/ronarkim-max/creative-workstation/blob/cw/p3-p7/docs/working/VISUAL01_A_DESIGN.md) — TD/Blender 실제 구조를 Result 선택/해체/Mock 교체 (BRANCH-ONLY-25-MAP-V1)


**해당 작업의 추가 원문·미해결·정정:** GAP-039 — [44개 세부 조건 원문 연결](MASTER_FOUND_REQUIREMENT_GAPS_20261107.md).

**이 CW에서 원문과 실제 코드를 대조할 주제:** 의존성 Cut inspector UX, 선택식과 분리.

**필독 정확한 원문 위치:**
- [AGENTS](https://github.com/ronarkim-max/creative-workstation/blob/main/AGENTS.md) — PHILOSOPHY-OPS-01 / READ-STAGE-01 / 권한
- [Archive 25](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/archive/25_%ED%8F%AC%EC%B0%A9%EB%B6%80%EB%B6%84_%EC%9E%90%EC%9C%A0%ED%95%B4%EC%B2%B4_%EB%B3%80%ED%98%95_%EC%9E%AC%EC%A1%B0%ED%95%A9_%EC%9D%B4%EC%8B%9D_%EC%B0%BD%EC%9E%91%EC%8B%9C%EC%8A%A4%ED%85%9C_%EC%97%B0%EA%B5%AC.md) — 원문 전체, 특히 결정/예외·후속 정정
- [P5](https://github.com/ronarkim-max/creative-workstation/blob/cw/p3-p7/docs/working/P5_CAPTURE_CLOSURE_CW500.md) — 실제 포착·Closure 제한
- [Issue #40](https://github.com/ronarkim-max/creative-workstation/issues/40) — 전체 설계/22라운드/17댓글
- [Archive 26](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/archive/26_%EC%9E%90%EC%9C%A0%ED%8F%AC%EC%B0%A9%EA%B2%BD%EA%B3%84_%EC%84%A0%ED%83%9D%EC%8B%9D_%EC%9D%98%EC%A1%B4%EC%84%B1%EC%BB%B7_%EB%8B%A4%EB%A7%A4%EC%B2%B4_UX_%EC%97%B0%EA%B5%AC.md) — 원문 전체, 특히 결정/예외·후속 정정
- [Visual Master](https://github.com/ronarkim-max/creative-workstation/blob/codex/ui-detail-references-2026-11-03/docs/references/ui-detail/2026-11-03/VISUAL_REDESIGN_MASTER_RECORD_20261104.md) — §2 사용자 거절/정정 §4 UI 동작 §6 컴포넌트

**완료 전 확인:** 관련 원문·최근 승인·기각안 → 실제 코드의 호출 경로 → 사용자가 보는 결과/편집 가능성 → 테스트/실앱 등급 → 미구현/유예/다른 담당 CW 기록. 사용자 작품에 실질적으로 연결되지 않는 코드만으로 전체 완료 판정 금지.

### CW-507

**작업명:** 실제 원리 추출의 충실도 검증

**추가 필독 — 실행 브랜치에만 존재하는 사용자 구상·설계·검증 원문:**
- [P5_CAPTURE_CLOSURE_CW500.md](https://github.com/ronarkim-max/creative-workstation/blob/cw/p3-p7/docs/working/P5_CAPTURE_CLOSURE_CW500.md) — 선택·원인·Closure 구현 범위 (BRANCH-ONLY-25-MAP-V1)


**이 CW에서 원문과 실제 코드를 대조할 주제:** 재현 exact/equivalent/diverged/unknown per output/time.

**필독 정확한 원문 위치:**
- [AGENTS](https://github.com/ronarkim-max/creative-workstation/blob/main/AGENTS.md) — PHILOSOPHY-OPS-01 / READ-STAGE-01 / 권한
- [Archive 25](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/archive/25_%ED%8F%AC%EC%B0%A9%EB%B6%80%EB%B6%84_%EC%9E%90%EC%9C%A0%ED%95%B4%EC%B2%B4_%EB%B3%80%ED%98%95_%EC%9E%AC%EC%A1%B0%ED%95%A9_%EC%9D%B4%EC%8B%9D_%EC%B0%BD%EC%9E%91%EC%8B%9C%EC%8A%A4%ED%85%9C_%EC%97%B0%EA%B5%AC.md) — 원문 전체, 특히 결정/예외·후속 정정
- [P5](https://github.com/ronarkim-max/creative-workstation/blob/cw/p3-p7/docs/working/P5_CAPTURE_CLOSURE_CW500.md) — 실제 포착·Closure 제한
- [Issue #40](https://github.com/ronarkim-max/creative-workstation/issues/40) — 전체 설계/22라운드/17댓글
- [HANDOFF](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/working/DESIGN_CLAUDE_20261103.md) — CUT/TRAJ/FRAG/MAP/BIND 승인
- [OPEN](https://github.com/ronarkim-max/creative-workstation/blob/cw/p3-p7/docs/working/OPEN_ISSUES.md) — 현재 남은 구상/결정/실앱

**완료 전 확인:** 관련 원문·최근 승인·기각안 → 실제 코드의 호출 경로 → 사용자가 보는 결과/편집 가능성 → 테스트/실앱 등급 → 미구현/유예/다른 담당 CW 기록. 사용자 작품에 실질적으로 연결되지 않는 코드만으로 전체 완료 판정 금지.

### CW-508

**작업명:** 재구성·역발명 후보의 정직한 출발점

**추가 필독 — 실행 브랜치에만 존재하는 사용자 구상·설계·검증 원문:**
- [P5_CAPTURE_CLOSURE_CW500.md](https://github.com/ronarkim-max/creative-workstation/blob/cw/p3-p7/docs/working/P5_CAPTURE_CLOSURE_CW500.md) — 선택·원인·Closure 구현 범위 (BRANCH-ONLY-25-MAP-V1)


**이 CW에서 원문과 실제 코드를 대조할 주제:** 원리 알 수 없을 때 AI로 생성 알고리즘 새 발명.

**필독 정확한 원문 위치:**
- [AGENTS](https://github.com/ronarkim-max/creative-workstation/blob/main/AGENTS.md) — PHILOSOPHY-OPS-01 / READ-STAGE-01 / 권한
- [Archive 25](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/archive/25_%ED%8F%AC%EC%B0%A9%EB%B6%80%EB%B6%84_%EC%9E%90%EC%9C%A0%ED%95%B4%EC%B2%B4_%EB%B3%80%ED%98%95_%EC%9E%AC%EC%A1%B0%ED%95%A9_%EC%9D%B4%EC%8B%9D_%EC%B0%BD%EC%9E%91%EC%8B%9C%EC%8A%A4%ED%85%9C_%EC%97%B0%EA%B5%AC.md) — 원문 전체, 특히 결정/예외·후속 정정
- [P5](https://github.com/ronarkim-max/creative-workstation/blob/cw/p3-p7/docs/working/P5_CAPTURE_CLOSURE_CW500.md) — 실제 포착·Closure 제한
- [Issue #40](https://github.com/ronarkim-max/creative-workstation/issues/40) — 전체 설계/22라운드/17댓글
- [DM5](https://github.com/ronarkim-max/creative-workstation/blob/docs/domino-009-temporal-branch-weaving-20261106/docs/working/DOMINO_005_INVERSE_CREATIVE_DESIGN_20261106.md) — FULL_DESIGN 전체
- [SIX](https://github.com/ronarkim-max/creative-workstation/blob/docs/creative-capabilities-six-20261106/docs/working/OPEN_ENDED_CREATIVE_CAPABILITIES_FULL_20261106.md) — 6가지 열린 창작 기능
- [Archive 24](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/archive/24_%ED%98%84%EC%83%81%ED%8F%AC%EC%B0%A9_%EC%9B%90%EB%A6%AC%ED%83%90%EA%B5%AC_%EC%83%88%ED%91%9C%ED%98%84%EB%8F%84%EA%B5%AC%ED%99%94_%EC%B0%BD%EC%9E%91UX_%EC%97%B0%EA%B5%AC.md) — 원문 전체, 특히 결정/예외·후속 정정

**완료 전 확인:** 관련 원문·최근 승인·기각안 → 실제 코드의 호출 경로 → 사용자가 보는 결과/편집 가능성 → 테스트/실앱 등급 → 미구현/유예/다른 담당 CW 기록. 사용자 작품에 실질적으로 연결되지 않는 코드만으로 전체 완료 판정 금지.

### CW-600

**작업명:** 분기 스냅샷과 버전 트리

**추가 필독 — 실행 브랜치에만 존재하는 사용자 구상·설계·검증 원문:**
- [P6_BRANCH_SKILL_CW600.md](https://github.com/ronarkim-max/creative-workstation/blob/cw/p3-p7/docs/working/P6_BRANCH_SKILL_CW600.md) — 분기/부분 채택/Skill 실제 구현 범위 (BRANCH-ONLY-25-MAP-V1)


**인터뷰 원문 단위:** UIR-031, UIR-032, UIR-033, UIR-034, UIR-069, UIR-070, UIR-071, UIR-072, UIR-081, UIR-082, UIR-083, UIR-084, UIR-085, UIR-086 — [90개 정확한 원문 줄/변경 이력](MASTER_INTERVIEW_90_ITEMS_TRACE_20261107.md).

**해당 작업의 추가 원문·미해결·정정:** GAP-004, GAP-019, GAP-020, GAP-023 — [44개 세부 조건 원문 연결](MASTER_FOUND_REQUIREMENT_GAPS_20261107.md).

**이 CW에서 원문과 실제 코드를 대조할 주제:** 분기/트리/원본 보호·세션 수명.

**필독 정확한 원문 위치:**
- [AGENTS](https://github.com/ronarkim-max/creative-workstation/blob/main/AGENTS.md) — PHILOSOPHY-OPS-01 / READ-STAGE-01 / 권한
- [Archive 10](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/archive/10_%EC%8B%A4%ED%97%98%EA%B2%B0%EA%B3%BC_%EB%B6%80%EB%B6%84%EC%B1%84%ED%83%9D_%EC%B6%A9%EB%8F%8C%ED%95%B4%EA%B2%B0_UX_%EC%97%B0%EA%B5%AC.md) — 원문 전체, 특히 결정/예외·후속 정정
- [P6](https://github.com/ronarkim-max/creative-workstation/blob/cw/p3-p7/docs/working/P6_BRANCH_SKILL_CW600.md) — 분기/조각/Skill 일부
- [Issue #40](https://github.com/ronarkim-max/creative-workstation/issues/40) — 전체 설계/22라운드/17댓글
- [DM9](https://github.com/ronarkim-max/creative-workstation/blob/docs/domino-009-temporal-branch-weaving-20261106/docs/working/DOMINO_009_TEMPORAL_BRANCH_WEAVING_20261106.md) — FULL_DESIGN 전체
- [REQ](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/working/USER_REQUIREMENTS_INTERVIEW.md) — 1~22라운드

**완료 전 확인:** 관련 원문·최근 승인·기각안 → 실제 코드의 호출 경로 → 사용자가 보는 결과/편집 가능성 → 테스트/실앱 등급 → 미구현/유예/다른 담당 CW 기록. 사용자 작품에 실질적으로 연결되지 않는 코드만으로 전체 완료 판정 금지.

### CW-601

**작업명:** 3-way 병합의 의존성·효과 경계

**추가 필독 — 실행 브랜치에만 존재하는 사용자 구상·설계·검증 원문:**
- [P6_BRANCH_SKILL_CW600.md](https://github.com/ronarkim-max/creative-workstation/blob/cw/p3-p7/docs/working/P6_BRANCH_SKILL_CW600.md) — 분기/부분 채택/Skill 실제 구현 범위 (BRANCH-ONLY-25-MAP-V1)


**이 CW에서 원문과 실제 코드를 대조할 주제:** 부분 병합/코드·state/effect conflict.

**필독 정확한 원문 위치:**
- [AGENTS](https://github.com/ronarkim-max/creative-workstation/blob/main/AGENTS.md) — PHILOSOPHY-OPS-01 / READ-STAGE-01 / 권한
- [Archive 10](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/archive/10_%EC%8B%A4%ED%97%98%EA%B2%B0%EA%B3%BC_%EB%B6%80%EB%B6%84%EC%B1%84%ED%83%9D_%EC%B6%A9%EB%8F%8C%ED%95%B4%EA%B2%B0_UX_%EC%97%B0%EA%B5%AC.md) — 원문 전체, 특히 결정/예외·후속 정정
- [P6](https://github.com/ronarkim-max/creative-workstation/blob/cw/p3-p7/docs/working/P6_BRANCH_SKILL_CW600.md) — 분기/조각/Skill 일부
- [Issue #40](https://github.com/ronarkim-max/creative-workstation/issues/40) — 전체 설계/22라운드/17댓글
- [Archive 08](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/archive/08_AI_%EC%8A%A4%ED%82%AC_%EB%9D%BC%EC%9D%B4%EB%B8%8C%EB%9F%AC%EB%A6%AC_%EB%B0%8F_AI%EC%B9%9C%ED%99%94_%EC%BD%94%EB%93%9C_%EC%95%84%ED%82%A4%ED%85%8D%EC%B2%98_%EC%97%B0%EA%B5%AC.md) — 원문 전체, 특히 결정/예외·후속 정정
- [Archive 25](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/archive/25_%ED%8F%AC%EC%B0%A9%EB%B6%80%EB%B6%84_%EC%9E%90%EC%9C%A0%ED%95%B4%EC%B2%B4_%EB%B3%80%ED%98%95_%EC%9E%AC%EC%A1%B0%ED%95%A9_%EC%9D%B4%EC%8B%9D_%EC%B0%BD%EC%9E%91%EC%8B%9C%EC%8A%A4%ED%85%9C_%EC%97%B0%EA%B5%AC.md) — 원문 전체, 특히 결정/예외·후속 정정

**완료 전 확인:** 관련 원문·최근 승인·기각안 → 실제 코드의 호출 경로 → 사용자가 보는 결과/편집 가능성 → 테스트/실앱 등급 → 미구현/유예/다른 담당 CW 기록. 사용자 작품에 실질적으로 연결되지 않는 코드만으로 전체 완료 판정 금지.

### CW-602

**작업명:** 원본과 실험의 A/B 결과 동기 비교

**추가 필독 — 실행 브랜치에만 존재하는 사용자 구상·설계·검증 원문:**
- [P6_BRANCH_SKILL_CW600.md](https://github.com/ronarkim-max/creative-workstation/blob/cw/p3-p7/docs/working/P6_BRANCH_SKILL_CW600.md) — 분기/부분 채택/Skill 실제 구현 범위 (BRANCH-ONLY-25-MAP-V1)


**인터뷰 원문 단위:** UIR-005, UIR-006, UIR-007, UIR-008 — [90개 정확한 원문 줄/변경 이력](MASTER_INTERVIEW_90_ITEMS_TRACE_20261107.md).

**해당 작업의 추가 원문·미해결·정정:** GAP-018, GAP-019 — [44개 세부 조건 원문 연결](MASTER_FOUND_REQUIREMENT_GAPS_20261107.md).

**이 CW에서 원문과 실제 코드를 대조할 주제:** A/B/원본 대안 비교의 출력·시간 동기.

**필독 정확한 원문 위치:**
- [AGENTS](https://github.com/ronarkim-max/creative-workstation/blob/main/AGENTS.md) — PHILOSOPHY-OPS-01 / READ-STAGE-01 / 권한
- [Archive 10](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/archive/10_%EC%8B%A4%ED%97%98%EA%B2%B0%EA%B3%BC_%EB%B6%80%EB%B6%84%EC%B1%84%ED%83%9D_%EC%B6%A9%EB%8F%8C%ED%95%B4%EA%B2%B0_UX_%EC%97%B0%EA%B5%AC.md) — 원문 전체, 특히 결정/예외·후속 정정
- [P6](https://github.com/ronarkim-max/creative-workstation/blob/cw/p3-p7/docs/working/P6_BRANCH_SKILL_CW600.md) — 분기/조각/Skill 일부
- [Issue #40](https://github.com/ronarkim-max/creative-workstation/issues/40) — 전체 설계/22라운드/17댓글
- [DM4](https://github.com/ronarkim-max/creative-workstation/blob/docs/domino-009-temporal-branch-weaving-20261106/docs/working/DOMINO_004_COUNTERFACTUAL_CREATIVE_INTERACTION_20261106.md) — FULL_DESIGN 전체
- [DM8](https://github.com/ronarkim-max/creative-workstation/blob/docs/domino-009-temporal-branch-weaving-20261106/docs/working/DOMINO_008_CREATIVE_TEMPORAL_MULTIPLICITY_20261106.md) — FULL_DESIGN 전체

**완료 전 확인:** 관련 원문·최근 승인·기각안 → 실제 코드의 호출 경로 → 사용자가 보는 결과/편집 가능성 → 테스트/실앱 등급 → 미구현/유예/다른 담당 CW 기록. 사용자 작품에 실질적으로 연결되지 않는 코드만으로 전체 완료 판정 금지.

### CW-603

**작업명:** 결과 일부 선택→구조까지 가져오기

**추가 필독 — 실행 브랜치에만 존재하는 사용자 구상·설계·검증 원문:**
- [P6_BRANCH_SKILL_CW600.md](https://github.com/ronarkim-max/creative-workstation/blob/cw/p3-p7/docs/working/P6_BRANCH_SKILL_CW600.md) — 분기/부분 채택/Skill 실제 구현 범위 (BRANCH-ONLY-25-MAP-V1)


**해당 작업의 추가 원문·미해결·정정:** GAP-019 — [44개 세부 조건 원문 연결](MASTER_FOUND_REQUIREMENT_GAPS_20261107.md).

**이 CW에서 원문과 실제 코드를 대조할 주제:** 작은 조각/부분 상태만 선택 채택.

**필독 정확한 원문 위치:**
- [AGENTS](https://github.com/ronarkim-max/creative-workstation/blob/main/AGENTS.md) — PHILOSOPHY-OPS-01 / READ-STAGE-01 / 권한
- [Archive 10](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/archive/10_%EC%8B%A4%ED%97%98%EA%B2%B0%EA%B3%BC_%EB%B6%80%EB%B6%84%EC%B1%84%ED%83%9D_%EC%B6%A9%EB%8F%8C%ED%95%B4%EA%B2%B0_UX_%EC%97%B0%EA%B5%AC.md) — 원문 전체, 특히 결정/예외·후속 정정
- [P6](https://github.com/ronarkim-max/creative-workstation/blob/cw/p3-p7/docs/working/P6_BRANCH_SKILL_CW600.md) — 분기/조각/Skill 일부
- [Issue #40](https://github.com/ronarkim-max/creative-workstation/issues/40) — 전체 설계/22라운드/17댓글
- [DM9](https://github.com/ronarkim-max/creative-workstation/blob/docs/domino-009-temporal-branch-weaving-20261106/docs/working/DOMINO_009_TEMPORAL_BRANCH_WEAVING_20261106.md) — FULL_DESIGN 전체
- [Archive 25](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/archive/25_%ED%8F%AC%EC%B0%A9%EB%B6%80%EB%B6%84_%EC%9E%90%EC%9C%A0%ED%95%B4%EC%B2%B4_%EB%B3%80%ED%98%95_%EC%9E%AC%EC%A1%B0%ED%95%A9_%EC%9D%B4%EC%8B%9D_%EC%B0%BD%EC%9E%91%EC%8B%9C%EC%8A%A4%ED%85%9C_%EC%97%B0%EA%B5%AC.md) — 원문 전체, 특히 결정/예외·후속 정정

**완료 전 확인:** 관련 원문·최근 승인·기각안 → 실제 코드의 호출 경로 → 사용자가 보는 결과/편집 가능성 → 테스트/실앱 등급 → 미구현/유예/다른 담당 CW 기록. 사용자 작품에 실질적으로 연결되지 않는 코드만으로 전체 완료 판정 금지.

### CW-604

**작업명:** 조각 재사용의 외부 독립성

**추가 필독 — 실행 브랜치에만 존재하는 사용자 구상·설계·검증 원문:**
- [P6_BRANCH_SKILL_CW600.md](https://github.com/ronarkim-max/creative-workstation/blob/cw/p3-p7/docs/working/P6_BRANCH_SKILL_CW600.md) — 분기/부분 채택/Skill 실제 구현 범위 (BRANCH-ONLY-25-MAP-V1)


**인터뷰 원문 단위:** UIR-005, UIR-006, UIR-007, UIR-008, UIR-018, UIR-019, UIR-020, UIR-021, UIR-077, UIR-078, UIR-079, UIR-080, UIR-084, UIR-085, UIR-086 — [90개 정확한 원문 줄/변경 이력](MASTER_INTERVIEW_90_ITEMS_TRACE_20261107.md).

**이 CW에서 원문과 실제 코드를 대조할 주제:** 독립 조각·live binding·다매체 이식.

**필독 정확한 원문 위치:**
- [AGENTS](https://github.com/ronarkim-max/creative-workstation/blob/main/AGENTS.md) — PHILOSOPHY-OPS-01 / READ-STAGE-01 / 권한
- [Archive 10](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/archive/10_%EC%8B%A4%ED%97%98%EA%B2%B0%EA%B3%BC_%EB%B6%80%EB%B6%84%EC%B1%84%ED%83%9D_%EC%B6%A9%EB%8F%8C%ED%95%B4%EA%B2%B0_UX_%EC%97%B0%EA%B5%AC.md) — 원문 전체, 특히 결정/예외·후속 정정
- [P6](https://github.com/ronarkim-max/creative-workstation/blob/cw/p3-p7/docs/working/P6_BRANCH_SKILL_CW600.md) — 분기/조각/Skill 일부
- [Issue #40](https://github.com/ronarkim-max/creative-workstation/issues/40) — 전체 설계/22라운드/17댓글
- [Archive 25](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/archive/25_%ED%8F%AC%EC%B0%A9%EB%B6%80%EB%B6%84_%EC%9E%90%EC%9C%A0%ED%95%B4%EC%B2%B4_%EB%B3%80%ED%98%95_%EC%9E%AC%EC%A1%B0%ED%95%A9_%EC%9D%B4%EC%8B%9D_%EC%B0%BD%EC%9E%91%EC%8B%9C%EC%8A%A4%ED%85%9C_%EC%97%B0%EA%B5%AC.md) — 원문 전체, 특히 결정/예외·후속 정정
- [DM3](https://github.com/ronarkim-max/creative-workstation/blob/docs/domino-009-temporal-branch-weaving-20261106/docs/working/DOMINO_003_CROSS_MEDIA_SEMANTIC_TRANSFER_20261105.md) — FULL_DESIGN 전체
- [Archive 16](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/archive/16_%EC%8A%A4%EB%A7%88%ED%8A%B8_%EB%A7%A4%EC%B2%B4%EA%B0%84_%EC%97%B0%EA%B2%B0_%EB%8B%A8%EC%9C%84_%EC%8B%9C%EA%B0%84_%EB%B3%80%ED%99%98_UX_%EC%97%B0%EA%B5%AC.md) — 원문 전체, 특히 결정/예외·후속 정정

**완료 전 확인:** 관련 원문·최근 승인·기각안 → 실제 코드의 호출 경로 → 사용자가 보는 결과/편집 가능성 → 테스트/실앱 등급 → 미구현/유예/다른 담당 CW 기록. 사용자 작품에 실질적으로 연결되지 않는 코드만으로 전체 완료 판정 금지.

### CW-605

**작업명:** 시연 행동의 Skill 후보 도출

**추가 필독 — 실행 브랜치에만 존재하는 사용자 구상·설계·검증 원문:**
- [P6_BRANCH_SKILL_CW600.md](https://github.com/ronarkim-max/creative-workstation/blob/cw/p3-p7/docs/working/P6_BRANCH_SKILL_CW600.md) — 분기/부분 채택/Skill 실제 구현 범위 (BRANCH-ONLY-25-MAP-V1)


**인터뷰 원문 단위:** UIR-009, UIR-010, UIR-011, UIR-012, UIR-077, UIR-078, UIR-079, UIR-080 — [90개 정확한 원문 줄/변경 이력](MASTER_INTERVIEW_90_ITEMS_TRACE_20261107.md).

**해당 작업의 추가 원문·미해결·정정:** GAP-022, GAP-038 — [44개 세부 조건 원문 연결](MASTER_FOUND_REQUIREMENT_GAPS_20261107.md).

**이 CW에서 원문과 실제 코드를 대조할 주제:** 사용자 시연→Skill 일반화.

**필독 정확한 원문 위치:**
- [AGENTS](https://github.com/ronarkim-max/creative-workstation/blob/main/AGENTS.md) — PHILOSOPHY-OPS-01 / READ-STAGE-01 / 권한
- [Archive 10](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/archive/10_%EC%8B%A4%ED%97%98%EA%B2%B0%EA%B3%BC_%EB%B6%80%EB%B6%84%EC%B1%84%ED%83%9D_%EC%B6%A9%EB%8F%8C%ED%95%B4%EA%B2%B0_UX_%EC%97%B0%EA%B5%AC.md) — 원문 전체, 특히 결정/예외·후속 정정
- [P6](https://github.com/ronarkim-max/creative-workstation/blob/cw/p3-p7/docs/working/P6_BRANCH_SKILL_CW600.md) — 분기/조각/Skill 일부
- [Issue #40](https://github.com/ronarkim-max/creative-workstation/issues/40) — 전체 설계/22라운드/17댓글
- [Archive 08](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/archive/08_AI_%EC%8A%A4%ED%82%AC_%EB%9D%BC%EC%9D%B4%EB%B8%8C%EB%9F%AC%EB%A6%AC_%EB%B0%8F_AI%EC%B9%9C%ED%99%94_%EC%BD%94%EB%93%9C_%EC%95%84%ED%82%A4%ED%85%8D%EC%B2%98_%EC%97%B0%EA%B5%AC.md) — 원문 전체, 특히 결정/예외·후속 정정
- [DM2](https://github.com/ronarkim-max/creative-workstation/blob/docs/domino-009-temporal-branch-weaving-20261106/docs/working/DOMINO_002_DEMONSTRATION_TO_TOOL_20261105.md) — FULL_DESIGN 전체

**완료 전 확인:** 관련 원문·최근 승인·기각안 → 실제 코드의 호출 경로 → 사용자가 보는 결과/편집 가능성 → 테스트/실앱 등급 → 미구현/유예/다른 담당 CW 기록. 사용자 작품에 실질적으로 연결되지 않는 코드만으로 전체 완료 판정 금지.

### CW-606

**작업명:** Skill Studio 버전/테스트/권한

**추가 필독 — 실행 브랜치에만 존재하는 사용자 구상·설계·검증 원문:**
- [P6_BRANCH_SKILL_CW600.md](https://github.com/ronarkim-max/creative-workstation/blob/cw/p3-p7/docs/working/P6_BRANCH_SKILL_CW600.md) — 분기/부분 채택/Skill 실제 구현 범위 (BRANCH-ONLY-25-MAP-V1)


**인터뷰 원문 단위:** UIR-009, UIR-010, UIR-011, UIR-012 — [90개 정확한 원문 줄/변경 이력](MASTER_INTERVIEW_90_ITEMS_TRACE_20261107.md).

**이 CW에서 원문과 실제 코드를 대조할 주제:** Skill Studio 등록·테스트·버전 고정.

**필독 정확한 원문 위치:**
- [AGENTS](https://github.com/ronarkim-max/creative-workstation/blob/main/AGENTS.md) — PHILOSOPHY-OPS-01 / READ-STAGE-01 / 권한
- [Archive 10](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/archive/10_%EC%8B%A4%ED%97%98%EA%B2%B0%EA%B3%BC_%EB%B6%80%EB%B6%84%EC%B1%84%ED%83%9D_%EC%B6%A9%EB%8F%8C%ED%95%B4%EA%B2%B0_UX_%EC%97%B0%EA%B5%AC.md) — 원문 전체, 특히 결정/예외·후속 정정
- [P6](https://github.com/ronarkim-max/creative-workstation/blob/cw/p3-p7/docs/working/P6_BRANCH_SKILL_CW600.md) — 분기/조각/Skill 일부
- [Issue #40](https://github.com/ronarkim-max/creative-workstation/issues/40) — 전체 설계/22라운드/17댓글
- [Archive 09](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/archive/09_%EC%8A%A4%ED%82%AC_%EC%A0%9C%EC%9E%91_%ED%85%8C%EC%8A%A4%ED%8A%B8_%EA%B4%80%EB%A6%AC_UX_%EB%B9%84%EA%B5%90%EC%97%B0%EA%B5%AC.md) — 원문 전체, 특히 결정/예외·후속 정정
- [Archive 08](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/archive/08_AI_%EC%8A%A4%ED%82%AC_%EB%9D%BC%EC%9D%B4%EB%B8%8C%EB%9F%AC%EB%A6%AC_%EB%B0%8F_AI%EC%B9%9C%ED%99%94_%EC%BD%94%EB%93%9C_%EC%95%84%ED%82%A4%ED%85%8D%EC%B2%98_%EC%97%B0%EA%B5%AC.md) — 원문 전체, 특히 결정/예외·후속 정정
- [Visual Master](https://github.com/ronarkim-max/creative-workstation/blob/codex/ui-detail-references-2026-11-03/docs/references/ui-detail/2026-11-03/VISUAL_REDESIGN_MASTER_RECORD_20261104.md) — §2 사용자 거절/정정 §4 UI 동작 §6 컴포넌트

**완료 전 확인:** 관련 원문·최근 승인·기각안 → 실제 코드의 호출 경로 → 사용자가 보는 결과/편집 가능성 → 테스트/실앱 등급 → 미구현/유예/다른 담당 CW 기록. 사용자 작품에 실질적으로 연결되지 않는 코드만으로 전체 완료 판정 금지.

### CW-607

**작업명:** 시험 B 전체 포착→이식→도구화 검증

**추가 필독 — 실행 브랜치에만 존재하는 사용자 구상·설계·검증 원문:**
- [BENCHMARK_WORKS_CW007.md](https://github.com/ronarkim-max/creative-workstation/blob/cw/p3-p7/docs/working/BENCHMARK_WORKS_CW007.md) — 실제 기준 작품·Mock 신호와 real output 구별 (BRANCH-ONLY-25-MAP-V1)
- [P6_BRANCH_SKILL_CW600.md](https://github.com/ronarkim-max/creative-workstation/blob/cw/p3-p7/docs/working/P6_BRANCH_SKILL_CW600.md) — 분기/부분 채택/Skill 실제 구현 범위 (BRANCH-ONLY-25-MAP-V1)


**이 CW에서 원문과 실제 코드를 대조할 주제:** 한 작품의 capture→transfer→custom tool 실제 종단간.

**필독 정확한 원문 위치:**
- [AGENTS](https://github.com/ronarkim-max/creative-workstation/blob/main/AGENTS.md) — PHILOSOPHY-OPS-01 / READ-STAGE-01 / 권한
- [Archive 10](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/archive/10_%EC%8B%A4%ED%97%98%EA%B2%B0%EA%B3%BC_%EB%B6%80%EB%B6%84%EC%B1%84%ED%83%9D_%EC%B6%A9%EB%8F%8C%ED%95%B4%EA%B2%B0_UX_%EC%97%B0%EA%B5%AC.md) — 원문 전체, 특히 결정/예외·후속 정정
- [P6](https://github.com/ronarkim-max/creative-workstation/blob/cw/p3-p7/docs/working/P6_BRANCH_SKILL_CW600.md) — 분기/조각/Skill 일부
- [Issue #40](https://github.com/ronarkim-max/creative-workstation/issues/40) — 전체 설계/22라운드/17댓글
- [Archive 23](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/archive/23_%EC%83%88%EB%A1%9C%EC%9A%B4_%EC%B0%BD%EC%9E%91%EB%B0%A9%EC%8B%9D_%ED%95%B5%EC%8B%AC%EC%9B%90%EB%A6%AC%EC%99%80_%EC%9E%91%EC%97%85%EA%B2%BD%ED%97%98_%EC%84%A0%EC%96%B8%EC%84%9C.md) — 원문 전체, 특히 결정/예외·후속 정정
- [Archive 25](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/archive/25_%ED%8F%AC%EC%B0%A9%EB%B6%80%EB%B6%84_%EC%9E%90%EC%9C%A0%ED%95%B4%EC%B2%B4_%EB%B3%80%ED%98%95_%EC%9E%AC%EC%A1%B0%ED%95%A9_%EC%9D%B4%EC%8B%9D_%EC%B0%BD%EC%9E%91%EC%8B%9C%EC%8A%A4%ED%85%9C_%EC%97%B0%EA%B5%AC.md) — 원문 전체, 특히 결정/예외·후속 정정
- [DM2](https://github.com/ronarkim-max/creative-workstation/blob/docs/domino-009-temporal-branch-weaving-20261106/docs/working/DOMINO_002_DEMONSTRATION_TO_TOOL_20261105.md) — FULL_DESIGN 전체
- [DM3](https://github.com/ronarkim-max/creative-workstation/blob/docs/domino-009-temporal-branch-weaving-20261106/docs/working/DOMINO_003_CROSS_MEDIA_SEMANTIC_TRANSFER_20261105.md) — FULL_DESIGN 전체

**완료 전 확인:** 관련 원문·최근 승인·기각안 → 실제 코드의 호출 경로 → 사용자가 보는 결과/편집 가능성 → 테스트/실앱 등급 → 미구현/유예/다른 담당 CW 기록. 사용자 작품에 실질적으로 연결되지 않는 코드만으로 전체 완료 판정 금지.

### CW-700

**작업명:** 전문 창작 도구 capability discovery

**추가 필독 — 실행 브랜치에만 존재하는 사용자 구상·설계·검증 원문:**
- [P7_AI_MAKING_CW700.md](https://github.com/ronarkim-max/creative-workstation/blob/cw/p3-p7/docs/working/P7_AI_MAKING_CW700.md) — 실제 AI 모델·새 알고리즘 제작 미완성 (BRANCH-ONLY-25-MAP-V1)


**인터뷰 원문 단위:** UIR-052, UIR-053, UIR-054, UIR-055 — [90개 정확한 원문 줄/변경 이력](MASTER_INTERVIEW_90_ITEMS_TRACE_20261107.md).

**해당 작업의 추가 원문·미해결·정정:** GAP-021, GAP-040 — [44개 세부 조건 원문 연결](MASTER_FOUND_REQUIREMENT_GAPS_20261107.md).

**이 CW에서 원문과 실제 코드를 대조할 주제:** 전문 앱/엔진 capability 탐색.

**필독 정확한 원문 위치:**
- [AGENTS](https://github.com/ronarkim-max/creative-workstation/blob/main/AGENTS.md) — PHILOSOPHY-OPS-01 / READ-STAGE-01 / 권한
- [AIHIST](https://github.com/ronarkim-max/creative-workstation/blob/docs/ai-pro-01-complete-record-20261104/docs/working/AI_PRO_01_DISCUSSION_HISTORY_20261104.md) — 전문 AI 요청/사용자 실제 경험
- [P7](https://github.com/ronarkim-max/creative-workstation/blob/cw/p3-p7/docs/working/P7_AI_MAKING_CW700.md) — 기본 AI 계약·실모델 미검증
- [Issue #46](https://github.com/ronarkim-max/creative-workstation/issues/46) — 전문가급 AI 설계
- [Archive 08](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/archive/08_AI_%EC%8A%A4%ED%82%AC_%EB%9D%BC%EC%9D%B4%EB%B8%8C%EB%9F%AC%EB%A6%AC_%EB%B0%8F_AI%EC%B9%9C%ED%99%94_%EC%BD%94%EB%93%9C_%EC%95%84%ED%82%A4%ED%85%8D%EC%B2%98_%EC%97%B0%EA%B5%AC.md) — 원문 전체, 특히 결정/예외·후속 정정
- [Archive 27](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/archive/27_Laya_Jev_%EB%B9%84LLM_%EC%A0%84%EB%AC%B8AI_%ED%98%91%EC%97%85_%EC%B0%BD%EC%9E%91_%EC%95%84%ED%82%A4%ED%85%8D%EC%B2%98_%EC%97%B0%EA%B5%AC.md) — 원문 전체, 특히 결정/예외·후속 정정
- [AICAP](https://github.com/ronarkim-max/creative-workstation/blob/docs/ai-pro-01-complete-record-20261104/docs/working/AI_PRO_01_TOOL_CAPABILITY_MATRIX_20261104.md) — 외부 프로그램 능력 표

**완료 전 확인:** 관련 원문·최근 승인·기각안 → 실제 코드의 호출 경로 → 사용자가 보는 결과/편집 가능성 → 테스트/실앱 등급 → 미구현/유예/다른 담당 CW 기록. 사용자 작품에 실질적으로 연결되지 않는 코드만으로 전체 완료 판정 금지.

### CW-701

**작업명:** 단일 AI 작업 계약과 안전한 계획 제안

**추가 필독 — 실행 브랜치에만 존재하는 사용자 구상·설계·검증 원문:**
- [P7_AI_MAKING_CW700.md](https://github.com/ronarkim-max/creative-workstation/blob/cw/p3-p7/docs/working/P7_AI_MAKING_CW700.md) — 실제 AI 모델·새 알고리즘 제작 미완성 (BRANCH-ONLY-25-MAP-V1)


**인터뷰 원문 단위:** UIR-027, UIR-028, UIR-029, UIR-030, UIR-065, UIR-066, UIR-067, UIR-068 — [90개 정확한 원문 줄/변경 이력](MASTER_INTERVIEW_90_ITEMS_TRACE_20261107.md).

**해당 작업의 추가 원문·미해결·정정:** GAP-001, GAP-016, GAP-021, GAP-022, GAP-035, GAP-040 — [44개 세부 조건 원문 연결](MASTER_FOUND_REQUIREMENT_GAPS_20261107.md).

**이 CW에서 원문과 실제 코드를 대조할 주제:** 실제 모델과 안전 plan/execute/observe.

**필독 정확한 원문 위치:**
- [AGENTS](https://github.com/ronarkim-max/creative-workstation/blob/main/AGENTS.md) — PHILOSOPHY-OPS-01 / READ-STAGE-01 / 권한
- [AIHIST](https://github.com/ronarkim-max/creative-workstation/blob/docs/ai-pro-01-complete-record-20261104/docs/working/AI_PRO_01_DISCUSSION_HISTORY_20261104.md) — 전문 AI 요청/사용자 실제 경험
- [P7](https://github.com/ronarkim-max/creative-workstation/blob/cw/p3-p7/docs/working/P7_AI_MAKING_CW700.md) — 기본 AI 계약·실모델 미검증
- [Issue #46](https://github.com/ronarkim-max/creative-workstation/issues/46) — 전문가급 AI 설계
- [Archive 08](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/archive/08_AI_%EC%8A%A4%ED%82%AC_%EB%9D%BC%EC%9D%B4%EB%B8%8C%EB%9F%AC%EB%A6%AC_%EB%B0%8F_AI%EC%B9%9C%ED%99%94_%EC%BD%94%EB%93%9C_%EC%95%84%ED%82%A4%ED%85%8D%EC%B2%98_%EC%97%B0%EA%B5%AC.md) — 원문 전체, 특히 결정/예외·후속 정정
- [AIPLAN](https://github.com/ronarkim-max/creative-workstation/blob/docs/ai-pro-01-complete-record-20261104/docs/working/AI_PRO_01_ARCHITECTURE_DRAFT_20261104.md) — AI 전문 창작 도구/Agent 계약

**완료 전 확인:** 관련 원문·최근 승인·기각안 → 실제 코드의 호출 경로 → 사용자가 보는 결과/편집 가능성 → 테스트/실앱 등급 → 미구현/유예/다른 담당 CW 기록. 사용자 작품에 실질적으로 연결되지 않는 코드만으로 전체 완료 판정 금지.

### CW-702

**작업명:** AI가 실제 구조를 만들 수 있는 명령 확장

**추가 필독 — 실행 브랜치에만 존재하는 사용자 구상·설계·검증 원문:**
- [P7_AI_MAKING_CW700.md](https://github.com/ronarkim-max/creative-workstation/blob/cw/p3-p7/docs/working/P7_AI_MAKING_CW700.md) — 실제 AI 모델·새 알고리즘 제작 미완성 (BRANCH-ONLY-25-MAP-V1)


**인터뷰 원문 단위:** UIR-027, UIR-028, UIR-029, UIR-030 — [90개 정확한 원문 줄/변경 이력](MASTER_INTERVIEW_90_ITEMS_TRACE_20261107.md).

**해당 작업의 추가 원문·미해결·정정:** GAP-001, GAP-021, GAP-022, GAP-035, GAP-040 — [44개 세부 조건 원문 연결](MASTER_FOUND_REQUIREMENT_GAPS_20261107.md).

**이 CW에서 원문과 실제 코드를 대조할 주제:** AI read-scope/write-scope/의미 묶음 UI.

**필독 정확한 원문 위치:**
- [AGENTS](https://github.com/ronarkim-max/creative-workstation/blob/main/AGENTS.md) — PHILOSOPHY-OPS-01 / READ-STAGE-01 / 권한
- [AIHIST](https://github.com/ronarkim-max/creative-workstation/blob/docs/ai-pro-01-complete-record-20261104/docs/working/AI_PRO_01_DISCUSSION_HISTORY_20261104.md) — 전문 AI 요청/사용자 실제 경험
- [P7](https://github.com/ronarkim-max/creative-workstation/blob/cw/p3-p7/docs/working/P7_AI_MAKING_CW700.md) — 기본 AI 계약·실모델 미검증
- [Issue #46](https://github.com/ronarkim-max/creative-workstation/issues/46) — 전문가급 AI 설계
- [HANDOFF](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/working/DESIGN_CLAUDE_20261103.md) — CUT/TRAJ/FRAG/MAP/BIND 승인
- [AIPLAN](https://github.com/ronarkim-max/creative-workstation/blob/docs/ai-pro-01-complete-record-20261104/docs/working/AI_PRO_01_ARCHITECTURE_DRAFT_20261104.md) — AI 전문 창작 도구/Agent 계약
- [Issue #33 댓글 6557927113](https://github.com/ronarkim-max/creative-workstation/issues/33#issuecomment-6557927113) — 최소 노브/파라미터도 아닌 의미 있는 기능 묶음 최종 정정

**완료 전 확인:** 관련 원문·최근 승인·기각안 → 실제 코드의 호출 경로 → 사용자가 보는 결과/편집 가능성 → 테스트/실앱 등급 → 미구현/유예/다른 담당 CW 기록. 사용자 작품에 실질적으로 연결되지 않는 코드만으로 전체 완료 판정 금지.

### CW-703

**작업명:** 안전한 사용자 정의 코드 노드 첫 수직 슬라이스

**추가 필독 — 실행 브랜치에만 존재하는 사용자 구상·설계·검증 원문:**
- [OPEN_ISSUES.md](https://github.com/ronarkim-max/creative-workstation/blob/cw/p3-p7/docs/working/OPEN_ISSUES.md) — 현재 미해결 사용자 선택/장치·보안 제약 (BRANCH-ONLY-25-MAP-V1)
- [P7_AI_MAKING_CW700.md](https://github.com/ronarkim-max/creative-workstation/blob/cw/p3-p7/docs/working/P7_AI_MAKING_CW700.md) — 실제 AI 모델·새 알고리즘 제작 미완성 (BRANCH-ONLY-25-MAP-V1)


**인터뷰 원문 단위:** UIR-022, UIR-023, UIR-024, UIR-025, UIR-026 — [90개 정확한 원문 줄/변경 이력](MASTER_INTERVIEW_90_ITEMS_TRACE_20261107.md).

**해당 작업의 추가 원문·미해결·정정:** GAP-007, GAP-022, GAP-040 — [44개 세부 조건 원문 연결](MASTER_FOUND_REQUIREMENT_GAPS_20261107.md).

**이 CW에서 원문과 실제 코드를 대조할 주제:** 새 사용자 코드 계산 노드/격리/실시간.

**필독 정확한 원문 위치:**
- [AGENTS](https://github.com/ronarkim-max/creative-workstation/blob/main/AGENTS.md) — PHILOSOPHY-OPS-01 / READ-STAGE-01 / 권한
- [AIHIST](https://github.com/ronarkim-max/creative-workstation/blob/docs/ai-pro-01-complete-record-20261104/docs/working/AI_PRO_01_DISCUSSION_HISTORY_20261104.md) — 전문 AI 요청/사용자 실제 경험
- [P7](https://github.com/ronarkim-max/creative-workstation/blob/cw/p3-p7/docs/working/P7_AI_MAKING_CW700.md) — 기본 AI 계약·실모델 미검증
- [Issue #46](https://github.com/ronarkim-max/creative-workstation/issues/46) — 전문가급 AI 설계
- [Archive 08](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/archive/08_AI_%EC%8A%A4%ED%82%AC_%EB%9D%BC%EC%9D%B4%EB%B8%8C%EB%9F%AC%EB%A6%AC_%EB%B0%8F_AI%EC%B9%9C%ED%99%94_%EC%BD%94%EB%93%9C_%EC%95%84%ED%82%A4%ED%85%8D%EC%B2%98_%EC%97%B0%EA%B5%AC.md) — 원문 전체, 특히 결정/예외·후속 정정
- [Archive 13](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/archive/13_ArtCraft%EC%8B%9D_AI%EA%B8%B0%EB%B0%98_%EB%8F%85%EB%A6%BD%EC%9E%AC%EA%B5%AC%ED%98%84_%EC%A3%BC%EC%A0%84%EB%9E%B5.md) — 원문 전체, 특히 결정/예외·후속 정정
- [OPEN](https://github.com/ronarkim-max/creative-workstation/blob/cw/p3-p7/docs/working/OPEN_ISSUES.md) — 현재 남은 구상/결정/실앱
- [AIPLAN](https://github.com/ronarkim-max/creative-workstation/blob/docs/ai-pro-01-complete-record-20261104/docs/working/AI_PRO_01_ARCHITECTURE_DRAFT_20261104.md) — AI 전문 창작 도구/Agent 계약

**완료 전 확인:** 관련 원문·최근 승인·기각안 → 실제 코드의 호출 경로 → 사용자가 보는 결과/편집 가능성 → 테스트/실앱 등급 → 미구현/유예/다른 담당 CW 기록. 사용자 작품에 실질적으로 연결되지 않는 코드만으로 전체 완료 판정 금지.

### CW-704

**작업명:** 새 알고리즘 제안→검증→수정 반복

**추가 필독 — 실행 브랜치에만 존재하는 사용자 구상·설계·검증 원문:**
- [P7_AI_MAKING_CW700.md](https://github.com/ronarkim-max/creative-workstation/blob/cw/p3-p7/docs/working/P7_AI_MAKING_CW700.md) — 실제 AI 모델·새 알고리즘 제작 미완성 (BRANCH-ONLY-25-MAP-V1)


**해당 작업의 추가 원문·미해결·정정:** GAP-007, GAP-035, GAP-040 — [44개 세부 조건 원문 연결](MASTER_FOUND_REQUIREMENT_GAPS_20261107.md).

**이 CW에서 원문과 실제 코드를 대조할 주제:** AI가 도구 결과 관찰/실패 수정/새 규칙.

**필독 정확한 원문 위치:**
- [AGENTS](https://github.com/ronarkim-max/creative-workstation/blob/main/AGENTS.md) — PHILOSOPHY-OPS-01 / READ-STAGE-01 / 권한
- [AIHIST](https://github.com/ronarkim-max/creative-workstation/blob/docs/ai-pro-01-complete-record-20261104/docs/working/AI_PRO_01_DISCUSSION_HISTORY_20261104.md) — 전문 AI 요청/사용자 실제 경험
- [P7](https://github.com/ronarkim-max/creative-workstation/blob/cw/p3-p7/docs/working/P7_AI_MAKING_CW700.md) — 기본 AI 계약·실모델 미검증
- [Issue #46](https://github.com/ronarkim-max/creative-workstation/issues/46) — 전문가급 AI 설계
- [AIPLAN](https://github.com/ronarkim-max/creative-workstation/blob/docs/ai-pro-01-complete-record-20261104/docs/working/AI_PRO_01_ARCHITECTURE_DRAFT_20261104.md) — AI 전문 창작 도구/Agent 계약
- [AIEVAL](https://github.com/ronarkim-max/creative-workstation/blob/docs/ai-pro-01-complete-record-20261104/docs/working/AI_PRO_01_EVALUATION_PROTOCOL_20261104.md) — 실제 실험/모델 비교
- [DM5](https://github.com/ronarkim-max/creative-workstation/blob/docs/domino-009-temporal-branch-weaving-20261106/docs/working/DOMINO_005_INVERSE_CREATIVE_DESIGN_20261106.md) — FULL_DESIGN 전체

**완료 전 확인:** 관련 원문·최근 승인·기각안 → 실제 코드의 호출 경로 → 사용자가 보는 결과/편집 가능성 → 테스트/실앱 등급 → 미구현/유예/다른 담당 CW 기록. 사용자 작품에 실질적으로 연결되지 않는 코드만으로 전체 완료 판정 금지.

### CW-705

**작업명:** 기술 선례 조사·차용·변형 체계

**추가 필독 — 실행 브랜치에만 존재하는 사용자 구상·설계·검증 원문:**
- [BORROWING_LEDGER.md](https://github.com/ronarkim-max/creative-workstation/blob/cw/p3-p7/docs/working/BORROWING_LEDGER.md) — §4b EDGE-VCV 케이블 UX; §1·3·4 기술 차용·배포 고지 (BRANCH-ONLY-25-MAP-V1)
- [P7_AI_MAKING_CW700.md](https://github.com/ronarkim-max/creative-workstation/blob/cw/p3-p7/docs/working/P7_AI_MAKING_CW700.md) — 실제 AI 모델·새 알고리즘 제작 미완성 (BRANCH-ONLY-25-MAP-V1)


**해당 작업의 추가 원문·미해결·정정:** GAP-032, GAP-040 — [44개 세부 조건 원문 연결](MASTER_FOUND_REQUIREMENT_GAPS_20261107.md).

**이 CW에서 원문과 실제 코드를 대조할 주제:** 외부 공식 기술 조사·차용·변형/이유.

**필독 정확한 원문 위치:**
- [AGENTS](https://github.com/ronarkim-max/creative-workstation/blob/main/AGENTS.md) — PHILOSOPHY-OPS-01 / READ-STAGE-01 / 권한
- [AIHIST](https://github.com/ronarkim-max/creative-workstation/blob/docs/ai-pro-01-complete-record-20261104/docs/working/AI_PRO_01_DISCUSSION_HISTORY_20261104.md) — 전문 AI 요청/사용자 실제 경험
- [P7](https://github.com/ronarkim-max/creative-workstation/blob/cw/p3-p7/docs/working/P7_AI_MAKING_CW700.md) — 기본 AI 계약·실모델 미검증
- [Issue #46](https://github.com/ronarkim-max/creative-workstation/issues/46) — 전문가급 AI 설계
- [TECH](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/working/CREATIVE_TECHNOLOGY_RESEARCH_PHILOSOPHY.md) — 공식기술 조사·차용·재발명
- [Archive 05](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/archive/05_%EA%B3%B5%EC%8B%9D%EB%A7%A4%EB%89%B4%EC%96%BC_%EB%B9%84%EA%B5%90%EC%A1%B0%EC%82%AC_%EB%A0%88%EC%A7%80%EC%8A%A4%ED%84%B0.md) — 원문 전체, 특히 결정/예외·후속 정정
- [Archive 13](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/archive/13_ArtCraft%EC%8B%9D_AI%EA%B8%B0%EB%B0%98_%EB%8F%85%EB%A6%BD%EC%9E%AC%EA%B5%AC%ED%98%84_%EC%A3%BC%EC%A0%84%EB%9E%B5.md) — 원문 전체, 특히 결정/예외·후속 정정

**완료 전 확인:** 관련 원문·최근 승인·기각안 → 실제 코드의 호출 경로 → 사용자가 보는 결과/편집 가능성 → 테스트/실앱 등급 → 미구현/유예/다른 담당 CW 기록. 사용자 작품에 실질적으로 연결되지 않는 코드만으로 전체 완료 판정 금지.

### CW-706

**작업명:** AI 전문 과제 A/B/C 정당 비교

**추가 필독 — 실행 브랜치에만 존재하는 사용자 구상·설계·검증 원문:**
- [P7_AI_MAKING_CW700.md](https://github.com/ronarkim-max/creative-workstation/blob/cw/p3-p7/docs/working/P7_AI_MAKING_CW700.md) — 실제 AI 모델·새 알고리즘 제작 미완성 (BRANCH-ONLY-25-MAP-V1)


**해당 작업의 추가 원문·미해결·정정:** GAP-037, GAP-040 — [44개 세부 조건 원문 연결](MASTER_FOUND_REQUIREMENT_GAPS_20261107.md).

**이 CW에서 원문과 실제 코드를 대조할 주제:** 실제 모델 비교+전문 앱 benchmark.

**필독 정확한 원문 위치:**
- [AGENTS](https://github.com/ronarkim-max/creative-workstation/blob/main/AGENTS.md) — PHILOSOPHY-OPS-01 / READ-STAGE-01 / 권한
- [AIHIST](https://github.com/ronarkim-max/creative-workstation/blob/docs/ai-pro-01-complete-record-20261104/docs/working/AI_PRO_01_DISCUSSION_HISTORY_20261104.md) — 전문 AI 요청/사용자 실제 경험
- [P7](https://github.com/ronarkim-max/creative-workstation/blob/cw/p3-p7/docs/working/P7_AI_MAKING_CW700.md) — 기본 AI 계약·실모델 미검증
- [Issue #46](https://github.com/ronarkim-max/creative-workstation/issues/46) — 전문가급 AI 설계
- [AIEVAL](https://github.com/ronarkim-max/creative-workstation/blob/docs/ai-pro-01-complete-record-20261104/docs/working/AI_PRO_01_EVALUATION_PROTOCOL_20261104.md) — 실제 실험/모델 비교
- [AIGAP](https://github.com/ronarkim-max/creative-workstation/blob/docs/ai-pro-01-complete-record-20261104/docs/working/AI_PRO_01_REPO_GAP_HANDOFF_20261104.md) — 현재 구현과 전문 AI 사이
- [Archive 27](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/archive/27_Laya_Jev_%EB%B9%84LLM_%EC%A0%84%EB%AC%B8AI_%ED%98%91%EC%97%85_%EC%B0%BD%EC%9E%91_%EC%95%84%ED%82%A4%ED%85%8D%EC%B2%98_%EC%97%B0%EA%B5%AC.md) — 원문 전체, 특히 결정/예외·후속 정정

**완료 전 확인:** 관련 원문·최근 승인·기각안 → 실제 코드의 호출 경로 → 사용자가 보는 결과/편집 가능성 → 테스트/실앱 등급 → 미구현/유예/다른 담당 CW 기록. 사용자 작품에 실질적으로 연결되지 않는 코드만으로 전체 완료 판정 금지.

### CW-707

**작업명:** 필요할 때만 전문 모델 협업

**추가 필독 — 실행 브랜치에만 존재하는 사용자 구상·설계·검증 원문:**
- [P7_AI_MAKING_CW700.md](https://github.com/ronarkim-max/creative-workstation/blob/cw/p3-p7/docs/working/P7_AI_MAKING_CW700.md) — 실제 AI 모델·새 알고리즘 제작 미완성 (BRANCH-ONLY-25-MAP-V1)


**해당 작업의 추가 원문·미해결·정정:** GAP-040 — [44개 세부 조건 원문 연결](MASTER_FOUND_REQUIREMENT_GAPS_20261107.md).

**이 CW에서 원문과 실제 코드를 대조할 주제:** 특화 AI/로컬·클라우드 다중 모델 실익.

**필독 정확한 원문 위치:**
- [AGENTS](https://github.com/ronarkim-max/creative-workstation/blob/main/AGENTS.md) — PHILOSOPHY-OPS-01 / READ-STAGE-01 / 권한
- [AIHIST](https://github.com/ronarkim-max/creative-workstation/blob/docs/ai-pro-01-complete-record-20261104/docs/working/AI_PRO_01_DISCUSSION_HISTORY_20261104.md) — 전문 AI 요청/사용자 실제 경험
- [P7](https://github.com/ronarkim-max/creative-workstation/blob/cw/p3-p7/docs/working/P7_AI_MAKING_CW700.md) — 기본 AI 계약·실모델 미검증
- [Issue #46](https://github.com/ronarkim-max/creative-workstation/issues/46) — 전문가급 AI 설계
- [Archive 27](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/archive/27_Laya_Jev_%EB%B9%84LLM_%EC%A0%84%EB%AC%B8AI_%ED%98%91%EC%97%85_%EC%B0%BD%EC%9E%91_%EC%95%84%ED%82%A4%ED%85%8D%EC%B2%98_%EC%97%B0%EA%B5%AC.md) — 원문 전체, 특히 결정/예외·후속 정정
- [Archive 28](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/archive/28_Laya_%EC%9A%B0%EC%84%A0_%EC%A0%84%EB%AC%B8AI_%ED%9B%84%EB%B3%B4_%EC%B0%BD%EC%9E%91%EB%AA%A8%EB%8D%B8_%ED%8F%AC%ED%8A%B8%ED%8F%B4%EB%A6%AC%EC%98%A4.md) — 원문 전체, 특히 결정/예외·후속 정정
- [AIEVAL](https://github.com/ronarkim-max/creative-workstation/blob/docs/ai-pro-01-complete-record-20261104/docs/working/AI_PRO_01_EVALUATION_PROTOCOL_20261104.md) — 실제 실험/모델 비교

**완료 전 확인:** 관련 원문·최근 승인·기각안 → 실제 코드의 호출 경로 → 사용자가 보는 결과/편집 가능성 → 테스트/실앱 등급 → 미구현/유예/다른 담당 CW 기록. 사용자 작품에 실질적으로 연결되지 않는 코드만으로 전체 완료 판정 금지.

### CW-800

**작업명:** 미지원 생성 법칙 요구를 실제 코드로

**추가 최신 사용자 요구:** GAP-043 — [GAP-041~044 원문/결정](MASTER_FOUND_REQUIREMENT_GAPS_20261107.md).

**추가 필독 — 실행 브랜치에만 존재하는 사용자 구상·설계·검증 원문:**
- [LIMITS.md](https://github.com/ronarkim-max/creative-workstation/blob/cw/p3-p7/docs/working/LIMITS.md) — 현재 한도는 임시 안전/성능 가정, 영구 예술적 제약 아님 (BRANCH-ONLY-25-MAP-V1)
- [P8_OPEN_RULES_CW800.md](https://github.com/ronarkim-max/creative-workstation/blob/cw/p3-p7/docs/working/P8_OPEN_RULES_CW800.md) — 열린 창작/새 생성 법칙 데모와 실제 한 작품 통합 결손 (BRANCH-ONLY-25-MAP-V1)


**해당 작업의 추가 원문·미해결·정정:** GAP-007, GAP-031, GAP-036 — [44개 세부 조건 원문 연결](MASTER_FOUND_REQUIREMENT_GAPS_20261107.md).

**이 CW에서 원문과 실제 코드를 대조할 주제:** 원래 지원되지 않는 새 생성법을 AI 코드로.

**필독 정확한 원문 위치:**
- [AGENTS](https://github.com/ronarkim-max/creative-workstation/blob/main/AGENTS.md) — PHILOSOPHY-OPS-01 / READ-STAGE-01 / 권한
- [DOMCORE](https://github.com/ronarkim-max/creative-workstation/blob/docs/domino-009-temporal-branch-weaving-20261106/docs/working/DOMINO_CORE_PRUNING_DECISION_20261106.md) — 3 핵심+선택·폐기
- [SIX](https://github.com/ronarkim-max/creative-workstation/blob/docs/creative-capabilities-six-20261106/docs/working/OPEN_ENDED_CREATIVE_CAPABILITIES_FULL_20261106.md) — 6가지 열린 창작 기능
- [P8](https://github.com/ronarkim-max/creative-workstation/blob/cw/p3-p7/docs/working/P8_OPEN_RULES_CW800.md) — 여섯 창작 능력 데모·한계
- [Archive 23](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/archive/23_%EC%83%88%EB%A1%9C%EC%9A%B4_%EC%B0%BD%EC%9E%91%EB%B0%A9%EC%8B%9D_%ED%95%B5%EC%8B%AC%EC%9B%90%EB%A6%AC%EC%99%80_%EC%9E%91%EC%97%85%EA%B2%BD%ED%97%98_%EC%84%A0%EC%96%B8%EC%84%9C.md) — 원문 전체, 특히 결정/예외·후속 정정
- [AIPLAN](https://github.com/ronarkim-max/creative-workstation/blob/docs/ai-pro-01-complete-record-20261104/docs/working/AI_PRO_01_ARCHITECTURE_DRAFT_20261104.md) — AI 전문 창작 도구/Agent 계약

**완료 전 확인:** 관련 원문·최근 승인·기각안 → 실제 코드의 호출 경로 → 사용자가 보는 결과/편집 가능성 → 테스트/실앱 등급 → 미구현/유예/다른 담당 CW 기록. 사용자 작품에 실질적으로 연결되지 않는 코드만으로 전체 완료 판정 금지.

### CW-801

**작업명:** 개체 간 생성 관계 직접 수정

**추가 최신 사용자 요구:** GAP-041 — [GAP-041~044 원문/결정](MASTER_FOUND_REQUIREMENT_GAPS_20261107.md).

**추가 필독 — 실행 브랜치에만 존재하는 사용자 구상·설계·검증 원문:**
- [P8_OPEN_RULES_CW800.md](https://github.com/ronarkim-max/creative-workstation/blob/cw/p3-p7/docs/working/P8_OPEN_RULES_CW800.md) — 열린 창작/새 생성 법칙 데모와 실제 한 작품 통합 결손 (BRANCH-ONLY-25-MAP-V1)


**해당 작업의 추가 원문·미해결·정정:** GAP-031, GAP-036 — [44개 세부 조건 원문 연결](MASTER_FOUND_REQUIREMENT_GAPS_20261107.md).

**이 CW에서 원문과 실제 코드를 대조할 주제:** 개체 간 생성 관계 자체 직접 편집.

**필독 정확한 원문 위치:**
- [AGENTS](https://github.com/ronarkim-max/creative-workstation/blob/main/AGENTS.md) — PHILOSOPHY-OPS-01 / READ-STAGE-01 / 권한
- [DOMCORE](https://github.com/ronarkim-max/creative-workstation/blob/docs/domino-009-temporal-branch-weaving-20261106/docs/working/DOMINO_CORE_PRUNING_DECISION_20261106.md) — 3 핵심+선택·폐기
- [SIX](https://github.com/ronarkim-max/creative-workstation/blob/docs/creative-capabilities-six-20261106/docs/working/OPEN_ENDED_CREATIVE_CAPABILITIES_FULL_20261106.md) — 6가지 열린 창작 기능
- [P8](https://github.com/ronarkim-max/creative-workstation/blob/cw/p3-p7/docs/working/P8_OPEN_RULES_CW800.md) — 여섯 창작 능력 데모·한계
- [DM3](https://github.com/ronarkim-max/creative-workstation/blob/docs/domino-009-temporal-branch-weaving-20261106/docs/working/DOMINO_003_CROSS_MEDIA_SEMANTIC_TRANSFER_20261105.md) — FULL_DESIGN 전체
- [DOMARCH](https://github.com/ronarkim-max/creative-workstation/blob/docs/domino-009-temporal-branch-weaving-20261106/docs/working/CORE_CREATIVE_EXECUTION_ARCHITECTURE_20261106.md) — CORE 실행 구조
- [Archive 25](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/archive/25_%ED%8F%AC%EC%B0%A9%EB%B6%80%EB%B6%84_%EC%9E%90%EC%9C%A0%ED%95%B4%EC%B2%B4_%EB%B3%80%ED%98%95_%EC%9E%AC%EC%A1%B0%ED%95%A9_%EC%9D%B4%EC%8B%9D_%EC%B0%BD%EC%9E%91%EC%8B%9C%EC%8A%A4%ED%85%9C_%EC%97%B0%EA%B5%AC.md) — 원문 전체, 특히 결정/예외·후속 정정

**완료 전 확인:** 관련 원문·최근 승인·기각안 → 실제 코드의 호출 경로 → 사용자가 보는 결과/편집 가능성 → 테스트/실앱 등급 → 미구현/유예/다른 담당 CW 기록. 사용자 작품에 실질적으로 연결되지 않는 코드만으로 전체 완료 판정 금지.

### CW-802

**작업명:** 원리 수준의 자유 실험

**추가 필독 — 실행 브랜치에만 존재하는 사용자 구상·설계·검증 원문:**
- [P8_OPEN_RULES_CW800.md](https://github.com/ronarkim-max/creative-workstation/blob/cw/p3-p7/docs/working/P8_OPEN_RULES_CW800.md) — 열린 창작/새 생성 법칙 데모와 실제 한 작품 통합 결손 (BRANCH-ONLY-25-MAP-V1)


**인터뷰 원문 단위:** UIR-065, UIR-066, UIR-067, UIR-068 — [90개 정확한 원문 줄/변경 이력](MASTER_INTERVIEW_90_ITEMS_TRACE_20261107.md).

**해당 작업의 추가 원문·미해결·정정:** GAP-010, GAP-016, GAP-018, GAP-036 — [44개 세부 조건 원문 연결](MASTER_FOUND_REQUIREMENT_GAPS_20261107.md).

**이 CW에서 원문과 실제 코드를 대조할 주제:** 급진 탐색/생성 원리 변형과 취향 중립.

**필독 정확한 원문 위치:**
- [AGENTS](https://github.com/ronarkim-max/creative-workstation/blob/main/AGENTS.md) — PHILOSOPHY-OPS-01 / READ-STAGE-01 / 권한
- [DOMCORE](https://github.com/ronarkim-max/creative-workstation/blob/docs/domino-009-temporal-branch-weaving-20261106/docs/working/DOMINO_CORE_PRUNING_DECISION_20261106.md) — 3 핵심+선택·폐기
- [SIX](https://github.com/ronarkim-max/creative-workstation/blob/docs/creative-capabilities-six-20261106/docs/working/OPEN_ENDED_CREATIVE_CAPABILITIES_FULL_20261106.md) — 6가지 열린 창작 기능
- [P8](https://github.com/ronarkim-max/creative-workstation/blob/cw/p3-p7/docs/working/P8_OPEN_RULES_CW800.md) — 여섯 창작 능력 데모·한계
- [DM6](https://github.com/ronarkim-max/creative-workstation/blob/docs/domino-009-temporal-branch-weaving-20261106/docs/working/DOMINO_006_GENERATIVE_POSSIBILITY_SPACE_NAVIGATION_20261106.md) — FULL_DESIGN 전체
- [Archive 23](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/archive/23_%EC%83%88%EB%A1%9C%EC%9A%B4_%EC%B0%BD%EC%9E%91%EB%B0%A9%EC%8B%9D_%ED%95%B5%EC%8B%AC%EC%9B%90%EB%A6%AC%EC%99%80_%EC%9E%91%EC%97%85%EA%B2%BD%ED%97%98_%EC%84%A0%EC%96%B8%EC%84%9C.md) — 원문 전체, 특히 결정/예외·후속 정정

**완료 전 확인:** 관련 원문·최근 승인·기각안 → 실제 코드의 호출 경로 → 사용자가 보는 결과/편집 가능성 → 테스트/실앱 등급 → 미구현/유예/다른 담당 CW 기록. 사용자 작품에 실질적으로 연결되지 않는 코드만으로 전체 완료 판정 금지.

### CW-803

**작업명:** 결과에서 원리 재발명

**추가 필독 — 실행 브랜치에만 존재하는 사용자 구상·설계·검증 원문:**
- [P8_OPEN_RULES_CW800.md](https://github.com/ronarkim-max/creative-workstation/blob/cw/p3-p7/docs/working/P8_OPEN_RULES_CW800.md) — 열린 창작/새 생성 법칙 데모와 실제 한 작품 통합 결손 (BRANCH-ONLY-25-MAP-V1)


**해당 작업의 추가 원문·미해결·정정:** GAP-036 — [44개 세부 조건 원문 연결](MASTER_FOUND_REQUIREMENT_GAPS_20261107.md).

**이 CW에서 원문과 실제 코드를 대조할 주제:** 관찰 출력에서 새 알고리즘 역발명.

**필독 정확한 원문 위치:**
- [AGENTS](https://github.com/ronarkim-max/creative-workstation/blob/main/AGENTS.md) — PHILOSOPHY-OPS-01 / READ-STAGE-01 / 권한
- [DOMCORE](https://github.com/ronarkim-max/creative-workstation/blob/docs/domino-009-temporal-branch-weaving-20261106/docs/working/DOMINO_CORE_PRUNING_DECISION_20261106.md) — 3 핵심+선택·폐기
- [SIX](https://github.com/ronarkim-max/creative-workstation/blob/docs/creative-capabilities-six-20261106/docs/working/OPEN_ENDED_CREATIVE_CAPABILITIES_FULL_20261106.md) — 6가지 열린 창작 기능
- [P8](https://github.com/ronarkim-max/creative-workstation/blob/cw/p3-p7/docs/working/P8_OPEN_RULES_CW800.md) — 여섯 창작 능력 데모·한계
- [DM5](https://github.com/ronarkim-max/creative-workstation/blob/docs/domino-009-temporal-branch-weaving-20261106/docs/working/DOMINO_005_INVERSE_CREATIVE_DESIGN_20261106.md) — FULL_DESIGN 전체
- [Archive 24](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/archive/24_%ED%98%84%EC%83%81%ED%8F%AC%EC%B0%A9_%EC%9B%90%EB%A6%AC%ED%83%90%EA%B5%AC_%EC%83%88%ED%91%9C%ED%98%84%EB%8F%84%EA%B5%AC%ED%99%94_%EC%B0%BD%EC%9E%91UX_%EC%97%B0%EA%B5%AC.md) — 원문 전체, 특히 결정/예외·후속 정정

**완료 전 확인:** 관련 원문·최근 승인·기각안 → 실제 코드의 호출 경로 → 사용자가 보는 결과/편집 가능성 → 테스트/실앱 등급 → 미구현/유예/다른 담당 CW 기록. 사용자 작품에 실질적으로 연결되지 않는 코드만으로 전체 완료 판정 금지.

### CW-804

**작업명:** 매체 사이 값 복사 아닌 관계 이전

**추가 필독 — 실행 브랜치에만 존재하는 사용자 구상·설계·검증 원문:**
- [P8_OPEN_RULES_CW800.md](https://github.com/ronarkim-max/creative-workstation/blob/cw/p3-p7/docs/working/P8_OPEN_RULES_CW800.md) — 열린 창작/새 생성 법칙 데모와 실제 한 작품 통합 결손 (BRANCH-ONLY-25-MAP-V1)


**해당 작업의 추가 원문·미해결·정정:** GAP-036 — [44개 세부 조건 원문 연결](MASTER_FOUND_REQUIREMENT_GAPS_20261107.md).

**이 CW에서 원문과 실제 코드를 대조할 주제:** 모듈 신호값 아닌 생성법/관계 매체간 이전.

**필독 정확한 원문 위치:**
- [AGENTS](https://github.com/ronarkim-max/creative-workstation/blob/main/AGENTS.md) — PHILOSOPHY-OPS-01 / READ-STAGE-01 / 권한
- [DOMCORE](https://github.com/ronarkim-max/creative-workstation/blob/docs/domino-009-temporal-branch-weaving-20261106/docs/working/DOMINO_CORE_PRUNING_DECISION_20261106.md) — 3 핵심+선택·폐기
- [SIX](https://github.com/ronarkim-max/creative-workstation/blob/docs/creative-capabilities-six-20261106/docs/working/OPEN_ENDED_CREATIVE_CAPABILITIES_FULL_20261106.md) — 6가지 열린 창작 기능
- [P8](https://github.com/ronarkim-max/creative-workstation/blob/cw/p3-p7/docs/working/P8_OPEN_RULES_CW800.md) — 여섯 창작 능력 데모·한계
- [DM3](https://github.com/ronarkim-max/creative-workstation/blob/docs/domino-009-temporal-branch-weaving-20261106/docs/working/DOMINO_003_CROSS_MEDIA_SEMANTIC_TRANSFER_20261105.md) — FULL_DESIGN 전체
- [Archive 16](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/archive/16_%EC%8A%A4%EB%A7%88%ED%8A%B8_%EB%A7%A4%EC%B2%B4%EA%B0%84_%EC%97%B0%EA%B2%B0_%EB%8B%A8%EC%9C%84_%EC%8B%9C%EA%B0%84_%EB%B3%80%ED%99%98_UX_%EC%97%B0%EA%B5%AC.md) — 원문 전체, 특히 결정/예외·후속 정정

**완료 전 확인:** 관련 원문·최근 승인·기각안 → 실제 코드의 호출 경로 → 사용자가 보는 결과/편집 가능성 → 테스트/실앱 등급 → 미구현/유예/다른 담당 CW 기록. 사용자 작품에 실질적으로 연결되지 않는 코드만으로 전체 완료 판정 금지.

### CW-805

**작업명:** 사용자 조작 행동에서 컨트롤 생성

**추가 필독 — 실행 브랜치에만 존재하는 사용자 구상·설계·검증 원문:**
- [P8_OPEN_RULES_CW800.md](https://github.com/ronarkim-max/creative-workstation/blob/cw/p3-p7/docs/working/P8_OPEN_RULES_CW800.md) — 열린 창작/새 생성 법칙 데모와 실제 한 작품 통합 결손 (BRANCH-ONLY-25-MAP-V1)


**해당 작업의 추가 원문·미해결·정정:** GAP-028, GAP-036, GAP-038 — [44개 세부 조건 원문 연결](MASTER_FOUND_REQUIREMENT_GAPS_20261107.md).

**이 CW에서 원문과 실제 코드를 대조할 주제:** 사용자 gesture/가설에서 제어 UI 생성.

**필독 정확한 원문 위치:**
- [AGENTS](https://github.com/ronarkim-max/creative-workstation/blob/main/AGENTS.md) — PHILOSOPHY-OPS-01 / READ-STAGE-01 / 권한
- [DOMCORE](https://github.com/ronarkim-max/creative-workstation/blob/docs/domino-009-temporal-branch-weaving-20261106/docs/working/DOMINO_CORE_PRUNING_DECISION_20261106.md) — 3 핵심+선택·폐기
- [SIX](https://github.com/ronarkim-max/creative-workstation/blob/docs/creative-capabilities-six-20261106/docs/working/OPEN_ENDED_CREATIVE_CAPABILITIES_FULL_20261106.md) — 6가지 열린 창작 기능
- [P8](https://github.com/ronarkim-max/creative-workstation/blob/cw/p3-p7/docs/working/P8_OPEN_RULES_CW800.md) — 여섯 창작 능력 데모·한계
- [DM2](https://github.com/ronarkim-max/creative-workstation/blob/docs/domino-009-temporal-branch-weaving-20261106/docs/working/DOMINO_002_DEMONSTRATION_TO_TOOL_20261105.md) — FULL_DESIGN 전체
- [Archive 06](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/archive/06_%EB%B9%84%EC%A0%95%ED%98%95_%EC%B0%BD%EC%9E%91%EC%A1%B0%EC%9E%91_%EA%B3%B5%EC%8B%9D%EC%84%A0%EB%A1%80_%ED%83%90%EC%83%89.md) — 원문 전체, 특히 결정/예외·후속 정정
- [Archive 07](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/archive/07_%EC%84%B8%EB%B6%80_%ED%8C%8C%EB%9D%BC%EB%AF%B8%ED%84%B0_%EC%BB%A8%ED%8A%B8%EB%A1%A4_%ED%8C%A8%ED%84%B4_%EC%B9%B4%ED%83%88%EB%A1%9C%EA%B7%B8.md) — 원문 전체, 특히 결정/예외·후속 정정

**완료 전 확인:** 관련 원문·최근 승인·기각안 → 실제 코드의 호출 경로 → 사용자가 보는 결과/편집 가능성 → 테스트/실앱 등급 → 미구현/유예/다른 담당 CW 기록. 사용자 작품에 실질적으로 연결되지 않는 코드만으로 전체 완료 판정 금지.

### CW-806

**작업명:** 단일 작품에서 여섯 능력 결합 시험

**추가 필독 — 실행 브랜치에만 존재하는 사용자 구상·설계·검증 원문:**
- [P8_OPEN_RULES_CW800.md](https://github.com/ronarkim-max/creative-workstation/blob/cw/p3-p7/docs/working/P8_OPEN_RULES_CW800.md) — 열린 창작/새 생성 법칙 데모와 실제 한 작품 통합 결손 (BRANCH-ONLY-25-MAP-V1)


**해당 작업의 추가 원문·미해결·정정:** GAP-016, GAP-036 — [44개 세부 조건 원문 연결](MASTER_FOUND_REQUIREMENT_GAPS_20261107.md).

**이 CW에서 원문과 실제 코드를 대조할 주제:** 6개 열린 능력 하나의 실제 사용자 작품.

**필독 정확한 원문 위치:**
- [AGENTS](https://github.com/ronarkim-max/creative-workstation/blob/main/AGENTS.md) — PHILOSOPHY-OPS-01 / READ-STAGE-01 / 권한
- [DOMCORE](https://github.com/ronarkim-max/creative-workstation/blob/docs/domino-009-temporal-branch-weaving-20261106/docs/working/DOMINO_CORE_PRUNING_DECISION_20261106.md) — 3 핵심+선택·폐기
- [SIX](https://github.com/ronarkim-max/creative-workstation/blob/docs/creative-capabilities-six-20261106/docs/working/OPEN_ENDED_CREATIVE_CAPABILITIES_FULL_20261106.md) — 6가지 열린 창작 기능
- [P8](https://github.com/ronarkim-max/creative-workstation/blob/cw/p3-p7/docs/working/P8_OPEN_RULES_CW800.md) — 여섯 창작 능력 데모·한계
- [Archive 23](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/archive/23_%EC%83%88%EB%A1%9C%EC%9A%B4_%EC%B0%BD%EC%9E%91%EB%B0%A9%EC%8B%9D_%ED%95%B5%EC%8B%AC%EC%9B%90%EB%A6%AC%EC%99%80_%EC%9E%91%EC%97%85%EA%B2%BD%ED%97%98_%EC%84%A0%EC%96%B8%EC%84%9C.md) — 원문 전체, 특히 결정/예외·후속 정정
- [Archive 25](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/archive/25_%ED%8F%AC%EC%B0%A9%EB%B6%80%EB%B6%84_%EC%9E%90%EC%9C%A0%ED%95%B4%EC%B2%B4_%EB%B3%80%ED%98%95_%EC%9E%AC%EC%A1%B0%ED%95%A9_%EC%9D%B4%EC%8B%9D_%EC%B0%BD%EC%9E%91%EC%8B%9C%EC%8A%A4%ED%85%9C_%EC%97%B0%EA%B5%AC.md) — 원문 전체, 특히 결정/예외·후속 정정

**완료 전 확인:** 관련 원문·최근 승인·기각안 → 실제 코드의 호출 경로 → 사용자가 보는 결과/편집 가능성 → 테스트/실앱 등급 → 미구현/유예/다른 담당 CW 기록. 사용자 작품에 실질적으로 연결되지 않는 코드만으로 전체 완료 판정 금지.

### CW-900

**작업명:** 사용자 원본 22장 직접 관찰과 기록 대조

**추가 최신 사용자 요구:** GAP-042 — [GAP-041~044 원문/결정](MASTER_FOUND_REQUIREMENT_GAPS_20261107.md).

**추가 필독 — 실행 브랜치에만 존재하는 사용자 구상·설계·검증 원문:**
- [DESIGN_SYSTEM_V1.md](https://github.com/ronarkim-max/creative-workstation/blob/cw/p3-p7/docs/working/DESIGN_SYSTEM_V1.md) — §E1 USER_STATED 스타일/매체별 색/작품 중심·§E2·E3 Claude 임시 시안 (BRANCH-ONLY-25-MAP-V1)


**해당 작업의 추가 원문·미해결·정정:** GAP-032 — [44개 세부 조건 원문 연결](MASTER_FOUND_REQUIREMENT_GAPS_20261107.md).

**이 CW에서 원문과 실제 코드를 대조할 주제:** 22장 PNG 각 픽셀 직접 보고 컴포넌트 연결.

**필독 정확한 원문 위치:**
- [AGENTS](https://github.com/ronarkim-max/creative-workstation/blob/main/AGENTS.md) — PHILOSOPHY-OPS-01 / READ-STAGE-01 / 권한
- [Visual Master](https://github.com/ronarkim-max/creative-workstation/blob/codex/ui-detail-references-2026-11-03/docs/references/ui-detail/2026-11-03/VISUAL_REDESIGN_MASTER_RECORD_20261104.md) — §2 사용자 거절/정정 §4 UI 동작 §6 컴포넌트
- [Visual Atlas 22](https://github.com/ronarkim-max/creative-workstation/blob/codex/ui-detail-references-2026-11-03/docs/references/ui-detail/2026-11-03/REFERENCE_ATLAS_22_20261104.md) — 22개 PNG 각각의 분석
- [Visual Brief](https://github.com/ronarkim-max/creative-workstation/blob/codex/ui-detail-references-2026-11-03/docs/references/ui-detail/2026-11-03/CLAUDE_VISUAL_REDESIGN_BRIEF.md) — §1 이미지·§2 보존·§4 실제 UI 적용
- [Issue #44](https://github.com/ronarkim-max/creative-workstation/issues/44) — 디자인 22장 보존·시각 전면 교체 승인
- [Images manifest](https://github.com/ronarkim-max/creative-workstation/blob/codex/ui-detail-references-2026-11-03/docs/references/ui-detail/2026-11-03/MANIFEST.md) — 사진 22개 파일별 SHA
- [Issue #47](https://github.com/ronarkim-max/creative-workstation/issues/47) — 디자인 Claude 구현 인계
- [Issue #44 댓글 6600378614](https://github.com/ronarkim-max/creative-workstation/issues/44#issuecomment-6600378614) — 배치 유지/시각 전면 교체 확정

**완료 전 확인:** 관련 원문·최근 승인·기각안 → 실제 코드의 호출 경로 → 사용자가 보는 결과/편집 가능성 → 테스트/실앱 등급 → 미구현/유예/다른 담당 CW 기록. 사용자 작품에 실질적으로 연결되지 않는 코드만으로 전체 완료 판정 금지.

### CW-901

**작업명:** 결과·구조·Inspector 시각 기반 교체

**추가 최신 사용자 요구:** GAP-042 — [GAP-041~044 원문/결정](MASTER_FOUND_REQUIREMENT_GAPS_20261107.md).

**추가 필독 — 실행 브랜치에만 존재하는 사용자 구상·설계·검증 원문:**
- [DESIGN_SYSTEM_V1.md](https://github.com/ronarkim-max/creative-workstation/blob/cw/p3-p7/docs/working/DESIGN_SYSTEM_V1.md) — §E1 USER_STATED 스타일/매체별 색/작품 중심·§E2·E3 Claude 임시 시안 (BRANCH-ONLY-25-MAP-V1)


**인터뷰 원문 단위:** UIR-022, UIR-023, UIR-024, UIR-025, UIR-026, UIR-060, UIR-061, UIR-062, UIR-063, UIR-064 — [90개 정확한 원문 줄/변경 이력](MASTER_INTERVIEW_90_ITEMS_TRACE_20261107.md).

**해당 작업의 추가 원문·미해결·정정:** GAP-014, GAP-015, GAP-032 — [44개 세부 조건 원문 연결](MASTER_FOUND_REQUIREMENT_GAPS_20261107.md).

**이 CW에서 원문과 실제 코드를 대조할 주제:** 배치/행동 유지, 외관 전면 교체.

**필독 정확한 원문 위치:**
- [AGENTS](https://github.com/ronarkim-max/creative-workstation/blob/main/AGENTS.md) — PHILOSOPHY-OPS-01 / READ-STAGE-01 / 권한
- [Visual Master](https://github.com/ronarkim-max/creative-workstation/blob/codex/ui-detail-references-2026-11-03/docs/references/ui-detail/2026-11-03/VISUAL_REDESIGN_MASTER_RECORD_20261104.md) — §2 사용자 거절/정정 §4 UI 동작 §6 컴포넌트
- [Visual Atlas 22](https://github.com/ronarkim-max/creative-workstation/blob/codex/ui-detail-references-2026-11-03/docs/references/ui-detail/2026-11-03/REFERENCE_ATLAS_22_20261104.md) — 22개 PNG 각각의 분석
- [Visual Brief](https://github.com/ronarkim-max/creative-workstation/blob/codex/ui-detail-references-2026-11-03/docs/references/ui-detail/2026-11-03/CLAUDE_VISUAL_REDESIGN_BRIEF.md) — §1 이미지·§2 보존·§4 실제 UI 적용
- [Issue #44](https://github.com/ronarkim-max/creative-workstation/issues/44) — 디자인 22장 보존·시각 전면 교체 승인
- [Issue #38](https://github.com/ronarkim-max/creative-workstation/issues/38) — Result 시간선 없음·50:50
- [Issue #45](https://github.com/ronarkim-max/creative-workstation/issues/45) — 독립 view pan/zoom·얇은 상단/브라우저

**완료 전 확인:** 관련 원문·최근 승인·기각안 → 실제 코드의 호출 경로 → 사용자가 보는 결과/편집 가능성 → 테스트/실앱 등급 → 미구현/유예/다른 담당 CW 기록. 사용자 작품에 실질적으로 연결되지 않는 코드만으로 전체 완료 판정 금지.

### CW-902

**작업명:** 새 디자인의 한 화면 파일럿

**추가 최신 사용자 요구:** GAP-042 — [GAP-041~044 원문/결정](MASTER_FOUND_REQUIREMENT_GAPS_20261107.md).

**추가 필독 — 실행 브랜치에만 존재하는 사용자 구상·설계·검증 원문:**
- [DESIGN_SYSTEM_V1.md](https://github.com/ronarkim-max/creative-workstation/blob/cw/p3-p7/docs/working/DESIGN_SYSTEM_V1.md) — §E1 USER_STATED 스타일/매체별 색/작품 중심·§E2·E3 Claude 임시 시안 (BRANCH-ONLY-25-MAP-V1)


**해당 작업의 추가 원문·미해결·정정:** GAP-014, GAP-017 — [44개 세부 조건 원문 연결](MASTER_FOUND_REQUIREMENT_GAPS_20261107.md).

**이 CW에서 원문과 실제 코드를 대조할 주제:** 실제 Result/Structure 파일럿/사용자 거절 시안 배제.

**필독 정확한 원문 위치:**
- [AGENTS](https://github.com/ronarkim-max/creative-workstation/blob/main/AGENTS.md) — PHILOSOPHY-OPS-01 / READ-STAGE-01 / 권한
- [Visual Master](https://github.com/ronarkim-max/creative-workstation/blob/codex/ui-detail-references-2026-11-03/docs/references/ui-detail/2026-11-03/VISUAL_REDESIGN_MASTER_RECORD_20261104.md) — §2 사용자 거절/정정 §4 UI 동작 §6 컴포넌트
- [Visual Atlas 22](https://github.com/ronarkim-max/creative-workstation/blob/codex/ui-detail-references-2026-11-03/docs/references/ui-detail/2026-11-03/REFERENCE_ATLAS_22_20261104.md) — 22개 PNG 각각의 분석
- [Visual Brief](https://github.com/ronarkim-max/creative-workstation/blob/codex/ui-detail-references-2026-11-03/docs/references/ui-detail/2026-11-03/CLAUDE_VISUAL_REDESIGN_BRIEF.md) — §1 이미지·§2 보존·§4 실제 UI 적용
- [Issue #44](https://github.com/ronarkim-max/creative-workstation/issues/44) — 디자인 22장 보존·시각 전면 교체 승인
- [UI Research](https://github.com/ronarkim-max/creative-workstation/blob/codex/ui-detail-references-2026-11-03/docs/references/ui-detail/2026-11-03/README.md) — 전문 UX 연구
- [Issue #47](https://github.com/ronarkim-max/creative-workstation/issues/47) — 디자인 Claude 구현 인계

**완료 전 확인:** 관련 원문·최근 승인·기각안 → 실제 코드의 호출 경로 → 사용자가 보는 결과/편집 가능성 → 테스트/실앱 등급 → 미구현/유예/다른 담당 CW 기록. 사용자 작품에 실질적으로 연결되지 않는 코드만으로 전체 완료 판정 금지.

### CW-903

**작업명:** 전체 공통 컴포넌트 정밀화

**추가 최신 사용자 요구:** GAP-041, GAP-042 — [GAP-041~044 원문/결정](MASTER_FOUND_REQUIREMENT_GAPS_20261107.md).

**추가 필독 — 실행 브랜치에만 존재하는 사용자 구상·설계·검증 원문:**
- [BORROWING_LEDGER.md](https://github.com/ronarkim-max/creative-workstation/blob/cw/p3-p7/docs/working/BORROWING_LEDGER.md) — §4b EDGE-VCV 케이블 UX; §1·3·4 기술 차용·배포 고지 (BRANCH-ONLY-25-MAP-V1)
- [DESIGN_SYSTEM_V1.md](https://github.com/ronarkim-max/creative-workstation/blob/cw/p3-p7/docs/working/DESIGN_SYSTEM_V1.md) — §E1 USER_STATED 스타일/매체별 색/작품 중심·§E2·E3 Claude 임시 시안 (BRANCH-ONLY-25-MAP-V1)


**인터뷰 원문 단위:** UIR-013, UIR-014, UIR-015, UIR-016, UIR-017, UIR-018, UIR-019, UIR-020, UIR-021, UIR-022, UIR-023, UIR-024, UIR-025, UIR-026, UIR-027, UIR-028, UIR-029, UIR-030, UIR-087, UIR-088, UIR-089, UIR-090 — [90개 정확한 원문 줄/변경 이력](MASTER_INTERVIEW_90_ITEMS_TRACE_20261107.md).

**해당 작업의 추가 원문·미해결·정정:** GAP-001, GAP-014, GAP-015, GAP-018 — [44개 세부 조건 원문 연결](MASTER_FOUND_REQUIREMENT_GAPS_20261107.md).

**이 CW에서 원문과 실제 코드를 대조할 주제:** 노브/포트/파라미터/인스펙터/라이브러리/AI 총체.

**필독 정확한 원문 위치:**
- [AGENTS](https://github.com/ronarkim-max/creative-workstation/blob/main/AGENTS.md) — PHILOSOPHY-OPS-01 / READ-STAGE-01 / 권한
- [Visual Master](https://github.com/ronarkim-max/creative-workstation/blob/codex/ui-detail-references-2026-11-03/docs/references/ui-detail/2026-11-03/VISUAL_REDESIGN_MASTER_RECORD_20261104.md) — §2 사용자 거절/정정 §4 UI 동작 §6 컴포넌트
- [Visual Atlas 22](https://github.com/ronarkim-max/creative-workstation/blob/codex/ui-detail-references-2026-11-03/docs/references/ui-detail/2026-11-03/REFERENCE_ATLAS_22_20261104.md) — 22개 PNG 각각의 분석
- [Visual Brief](https://github.com/ronarkim-max/creative-workstation/blob/codex/ui-detail-references-2026-11-03/docs/references/ui-detail/2026-11-03/CLAUDE_VISUAL_REDESIGN_BRIEF.md) — §1 이미지·§2 보존·§4 실제 UI 적용
- [Issue #44](https://github.com/ronarkim-max/creative-workstation/issues/44) — 디자인 22장 보존·시각 전면 교체 승인
- [UI Research](https://github.com/ronarkim-max/creative-workstation/blob/codex/ui-detail-references-2026-11-03/docs/references/ui-detail/2026-11-03/README.md) — 전문 UX 연구
- [Archive 07](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/archive/07_%EC%84%B8%EB%B6%80_%ED%8C%8C%EB%9D%BC%EB%AF%B8%ED%84%B0_%EC%BB%A8%ED%8A%B8%EB%A1%A4_%ED%8C%A8%ED%84%B4_%EC%B9%B4%ED%83%88%EB%A1%9C%EA%B7%B8.md) — 원문 전체, 특히 결정/예외·후속 정정

**완료 전 확인:** 관련 원문·최근 승인·기각안 → 실제 코드의 호출 경로 → 사용자가 보는 결과/편집 가능성 → 테스트/실앱 등급 → 미구현/유예/다른 담당 CW 기록. 사용자 작품에 실질적으로 연결되지 않는 코드만으로 전체 완료 판정 금지.

### CW-904

**작업명:** 보기별 독립 시점·확대 위치

**추가 필독 — 실행 브랜치에만 존재하는 사용자 구상·설계·검증 원문:**
- [DESIGN_SYSTEM_V1.md](https://github.com/ronarkim-max/creative-workstation/blob/cw/p3-p7/docs/working/DESIGN_SYSTEM_V1.md) — §E1 USER_STATED 스타일/매체별 색/작품 중심·§E2·E3 Claude 임시 시안 (BRANCH-ONLY-25-MAP-V1)


**해당 작업의 추가 원문·미해결·정정:** GAP-015 — [44개 세부 조건 원문 연결](MASTER_FOUND_REQUIREMENT_GAPS_20261107.md).

**이 CW에서 원문과 실제 코드를 대조할 주제:** 보기별 독립 pan/zoom, 작품 정본 공유.

**필독 정확한 원문 위치:**
- [AGENTS](https://github.com/ronarkim-max/creative-workstation/blob/main/AGENTS.md) — PHILOSOPHY-OPS-01 / READ-STAGE-01 / 권한
- [Visual Master](https://github.com/ronarkim-max/creative-workstation/blob/codex/ui-detail-references-2026-11-03/docs/references/ui-detail/2026-11-03/VISUAL_REDESIGN_MASTER_RECORD_20261104.md) — §2 사용자 거절/정정 §4 UI 동작 §6 컴포넌트
- [Visual Atlas 22](https://github.com/ronarkim-max/creative-workstation/blob/codex/ui-detail-references-2026-11-03/docs/references/ui-detail/2026-11-03/REFERENCE_ATLAS_22_20261104.md) — 22개 PNG 각각의 분석
- [Visual Brief](https://github.com/ronarkim-max/creative-workstation/blob/codex/ui-detail-references-2026-11-03/docs/references/ui-detail/2026-11-03/CLAUDE_VISUAL_REDESIGN_BRIEF.md) — §1 이미지·§2 보존·§4 실제 UI 적용
- [Issue #44](https://github.com/ronarkim-max/creative-workstation/issues/44) — 디자인 22장 보존·시각 전면 교체 승인
- [Issue #45](https://github.com/ronarkim-max/creative-workstation/issues/45) — 독립 view pan/zoom·얇은 상단/브라우저
- [Issue #38](https://github.com/ronarkim-max/creative-workstation/issues/38) — Result 시간선 없음·50:50
- [DOCUI2](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/working/UI003_DOCK_SLOTS.md) — 도킹·패널
- [DOCUI4](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/working/UI003_FIT_RESIZE.md) — 패널 Fit/Resize

**완료 전 확인:** 관련 원문·최근 승인·기각안 → 실제 코드의 호출 경로 → 사용자가 보는 결과/편집 가능성 → 테스트/실앱 등급 → 미구현/유예/다른 담당 CW 기록. 사용자 작품에 실질적으로 연결되지 않는 코드만으로 전체 완료 판정 금지.

### CW-905

**작업명:** 특수 컨트롤·모듈 관계 조작 UX 실험

**추가 최신 사용자 요구:** GAP-041, GAP-042 — [GAP-041~044 원문/결정](MASTER_FOUND_REQUIREMENT_GAPS_20261107.md).

**추가 필독 — 실행 브랜치에만 존재하는 사용자 구상·설계·검증 원문:**
- [BORROWING_LEDGER.md](https://github.com/ronarkim-max/creative-workstation/blob/cw/p3-p7/docs/working/BORROWING_LEDGER.md) — §4b EDGE-VCV 케이블 UX; §1·3·4 기술 차용·배포 고지 (BRANCH-ONLY-25-MAP-V1)
- [DESIGN_SYSTEM_V1.md](https://github.com/ronarkim-max/creative-workstation/blob/cw/p3-p7/docs/working/DESIGN_SYSTEM_V1.md) — §E1 USER_STATED 스타일/매체별 색/작품 중심·§E2·E3 Claude 임시 시안 (BRANCH-ONLY-25-MAP-V1)


**해당 작업의 추가 원문·미해결·정정:** GAP-028, GAP-032, GAP-039 — [44개 세부 조건 원문 연결](MASTER_FOUND_REQUIREMENT_GAPS_20261107.md).

**이 CW에서 원문과 실제 코드를 대조할 주제:** 특이한 노브/슬라이더·XY/제스처: 실제 적용 시 결정.

**필독 정확한 원문 위치:**
- [AGENTS](https://github.com/ronarkim-max/creative-workstation/blob/main/AGENTS.md) — PHILOSOPHY-OPS-01 / READ-STAGE-01 / 권한
- [Visual Master](https://github.com/ronarkim-max/creative-workstation/blob/codex/ui-detail-references-2026-11-03/docs/references/ui-detail/2026-11-03/VISUAL_REDESIGN_MASTER_RECORD_20261104.md) — §2 사용자 거절/정정 §4 UI 동작 §6 컴포넌트
- [Visual Atlas 22](https://github.com/ronarkim-max/creative-workstation/blob/codex/ui-detail-references-2026-11-03/docs/references/ui-detail/2026-11-03/REFERENCE_ATLAS_22_20261104.md) — 22개 PNG 각각의 분석
- [Visual Brief](https://github.com/ronarkim-max/creative-workstation/blob/codex/ui-detail-references-2026-11-03/docs/references/ui-detail/2026-11-03/CLAUDE_VISUAL_REDESIGN_BRIEF.md) — §1 이미지·§2 보존·§4 실제 UI 적용
- [Issue #44](https://github.com/ronarkim-max/creative-workstation/issues/44) — 디자인 22장 보존·시각 전면 교체 승인
- [Archive 06](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/archive/06_%EB%B9%84%EC%A0%95%ED%98%95_%EC%B0%BD%EC%9E%91%EC%A1%B0%EC%9E%91_%EA%B3%B5%EC%8B%9D%EC%84%A0%EB%A1%80_%ED%83%90%EC%83%89.md) — 원문 전체, 특히 결정/예외·후속 정정
- [Archive 07](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/archive/07_%EC%84%B8%EB%B6%80_%ED%8C%8C%EB%9D%BC%EB%AF%B8%ED%84%B0_%EC%BB%A8%ED%8A%B8%EB%A1%A4_%ED%8C%A8%ED%84%B4_%EC%B9%B4%ED%83%88%EB%A1%9C%EA%B7%B8.md) — 원문 전체, 특히 결정/예외·후속 정정
- [TIMINGSRC](https://github.com/ronarkim-max/creative-workstation/blob/docs/decision-timing-evidence-20261106/docs/working/DECISION_TIMING_SOURCE_RECORD_20261106.md) — 사용자 구상 원문/AI 호출 범위 정정

**완료 전 확인:** 관련 원문·최근 승인·기각안 → 실제 코드의 호출 경로 → 사용자가 보는 결과/편집 가능성 → 테스트/실앱 등급 → 미구현/유예/다른 담당 CW 기록. 사용자 작품에 실질적으로 연결되지 않는 코드만으로 전체 완료 판정 금지.

### CW-906

**작업명:** 접근성·키보드·국제화·고DPI

**추가 최신 사용자 요구:** GAP-042 — [GAP-041~044 원문/결정](MASTER_FOUND_REQUIREMENT_GAPS_20261107.md).

**추가 필독 — 실행 브랜치에만 존재하는 사용자 구상·설계·검증 원문:**
- [DESIGN_SYSTEM_V1.md](https://github.com/ronarkim-max/creative-workstation/blob/cw/p3-p7/docs/working/DESIGN_SYSTEM_V1.md) — §E1 USER_STATED 스타일/매체별 색/작품 중심·§E2·E3 Claude 임시 시안 (BRANCH-ONLY-25-MAP-V1)


**인터뷰 원문 단위:** UIR-048, UIR-049, UIR-050, UIR-051, UIR-073, UIR-074, UIR-075, UIR-076, UIR-087, UIR-088, UIR-089, UIR-090 — [90개 정확한 원문 줄/변경 이력](MASTER_INTERVIEW_90_ITEMS_TRACE_20261107.md).

**해당 작업의 추가 원문·미해결·정정:** GAP-021 — [44개 세부 조건 원문 연결](MASTER_FOUND_REQUIREMENT_GAPS_20261107.md).

**이 CW에서 원문과 실제 코드를 대조할 주제:** 한영/고DPI/키보드/dual-monitor 사용성.

**필독 정확한 원문 위치:**
- [AGENTS](https://github.com/ronarkim-max/creative-workstation/blob/main/AGENTS.md) — PHILOSOPHY-OPS-01 / READ-STAGE-01 / 권한
- [Visual Master](https://github.com/ronarkim-max/creative-workstation/blob/codex/ui-detail-references-2026-11-03/docs/references/ui-detail/2026-11-03/VISUAL_REDESIGN_MASTER_RECORD_20261104.md) — §2 사용자 거절/정정 §4 UI 동작 §6 컴포넌트
- [Visual Atlas 22](https://github.com/ronarkim-max/creative-workstation/blob/codex/ui-detail-references-2026-11-03/docs/references/ui-detail/2026-11-03/REFERENCE_ATLAS_22_20261104.md) — 22개 PNG 각각의 분석
- [Visual Brief](https://github.com/ronarkim-max/creative-workstation/blob/codex/ui-detail-references-2026-11-03/docs/references/ui-detail/2026-11-03/CLAUDE_VISUAL_REDESIGN_BRIEF.md) — §1 이미지·§2 보존·§4 실제 UI 적용
- [Issue #44](https://github.com/ronarkim-max/creative-workstation/issues/44) — 디자인 22장 보존·시각 전면 교체 승인
- [REQ](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/working/USER_REQUIREMENTS_INTERVIEW.md) — 1~22라운드

**완료 전 확인:** 관련 원문·최근 승인·기각안 → 실제 코드의 호출 경로 → 사용자가 보는 결과/편집 가능성 → 테스트/실앱 등급 → 미구현/유예/다른 담당 CW 기록. 사용자 작품에 실질적으로 연결되지 않는 코드만으로 전체 완료 판정 금지.

### CW-1000

**작업명:** 기존 도구와 같은 예술 과제 비교 프로토콜

**이 CW에서 원문과 실제 코드를 대조할 주제:** Max/TD/Blender/ossia 대비 실제 예술 과제.

**필독 정확한 원문 위치:**
- [AGENTS](https://github.com/ronarkim-max/creative-workstation/blob/main/AGENTS.md) — PHILOSOPHY-OPS-01 / READ-STAGE-01 / 권한
- [VISION](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/working/PROJECT_VISION.md) — 전반·철학
- [OPEN](https://github.com/ronarkim-max/creative-workstation/blob/cw/p3-p7/docs/working/OPEN_ISSUES.md) — 현재 남은 구상/결정/실앱
- [AUDIT](https://github.com/ronarkim-max/creative-workstation/blob/docs/comprehensive-audit-20261105/docs/working/COMPREHENSIVE_QUALITY_AND_PHILOSOPHY_AUDIT_20261105.md) — Q-1~25·미완/철학 감
- [Archive 01](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/archive/01_%ED%94%84%EB%A1%9C%EC%A0%9D%ED%8A%B8_%EC%97%B0%EA%B5%AC%EB%B3%B4%EA%B3%A0%EC%84%9C_%EC%A0%84%EC%B2%B4%EB%A7%A5%EB%9D%BD.md) — 원문 전체, 특히 결정/예외·후속 정정
- [Archive 22](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/archive/22_%ED%94%84%EB%A1%9C%EC%A0%9D%ED%8A%B8_%EB%AA%A9%EC%A0%81_%EC%98%88%EC%88%A0%EC%A0%81%EB%B0%A9%ED%96%A5_%EA%B0%9C%EB%B0%9C%ED%8C%90%EB%8B%A8%EA%B8%B0%EC%A4%80_%EB%A6%AC%EB%A7%88%EC%9D%B8%EB%93%9C.md) — 원문 전체, 특히 결정/예외·후속 정정
- [Archive 05](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/archive/05_%EA%B3%B5%EC%8B%9D%EB%A7%A4%EB%89%B4%EC%96%BC_%EB%B9%84%EA%B5%90%EC%A1%B0%EC%82%AC_%EB%A0%88%EC%A7%80%EC%8A%A4%ED%84%B0.md) — 원문 전체, 특히 결정/예외·후속 정정

**완료 전 확인:** 관련 원문·최근 승인·기각안 → 실제 코드의 호출 경로 → 사용자가 보는 결과/편집 가능성 → 테스트/실앱 등급 → 미구현/유예/다른 담당 CW 기록. 사용자 작품에 실질적으로 연결되지 않는 코드만으로 전체 완료 판정 금지.

### CW-1001

**작업명:** 세 분야 창작 수용 시나리오

**인터뷰 원문 단위:** UIR-001, UIR-002, UIR-003, UIR-004 — [90개 정확한 원문 줄/변경 이력](MASTER_INTERVIEW_90_ITEMS_TRACE_20261107.md).

**이 CW에서 원문과 실제 코드를 대조할 주제:** AI 작품/급진 실험/해체 재구성 실제 시나리오.

**필독 정확한 원문 위치:**
- [AGENTS](https://github.com/ronarkim-max/creative-workstation/blob/main/AGENTS.md) — PHILOSOPHY-OPS-01 / READ-STAGE-01 / 권한
- [VISION](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/working/PROJECT_VISION.md) — 전반·철학
- [OPEN](https://github.com/ronarkim-max/creative-workstation/blob/cw/p3-p7/docs/working/OPEN_ISSUES.md) — 현재 남은 구상/결정/실앱
- [AUDIT](https://github.com/ronarkim-max/creative-workstation/blob/docs/comprehensive-audit-20261105/docs/working/COMPREHENSIVE_QUALITY_AND_PHILOSOPHY_AUDIT_20261105.md) — Q-1~25·미완/철학 감
- [Archive 23](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/archive/23_%EC%83%88%EB%A1%9C%EC%9A%B4_%EC%B0%BD%EC%9E%91%EB%B0%A9%EC%8B%9D_%ED%95%B5%EC%8B%AC%EC%9B%90%EB%A6%AC%EC%99%80_%EC%9E%91%EC%97%85%EA%B2%BD%ED%97%98_%EC%84%A0%EC%96%B8%EC%84%9C.md) — 원문 전체, 특히 결정/예외·후속 정정
- [Archive 25](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/archive/25_%ED%8F%AC%EC%B0%A9%EB%B6%80%EB%B6%84_%EC%9E%90%EC%9C%A0%ED%95%B4%EC%B2%B4_%EB%B3%80%ED%98%95_%EC%9E%AC%EC%A1%B0%ED%95%A9_%EC%9D%B4%EC%8B%9D_%EC%B0%BD%EC%9E%91%EC%8B%9C%EC%8A%A4%ED%85%9C_%EC%97%B0%EA%B5%AC.md) — 원문 전체, 특히 결정/예외·후속 정정
- [REQ](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/working/USER_REQUIREMENTS_INTERVIEW.md) — 1~22라운드

**완료 전 확인:** 관련 원문·최근 승인·기각안 → 실제 코드의 호출 경로 → 사용자가 보는 결과/편집 가능성 → 테스트/실앱 등급 → 미구현/유예/다른 담당 CW 기록. 사용자 작품에 실질적으로 연결되지 않는 코드만으로 전체 완료 판정 금지.

### CW-1002

**작업명:** 지속 실행·복구·자원 스트레스

**추가 최신 사용자 요구:** GAP-043 — [GAP-041~044 원문/결정](MASTER_FOUND_REQUIREMENT_GAPS_20261107.md).

**추가 필독 — 실행 브랜치에만 존재하는 사용자 구상·설계·검증 원문:**
- [BUGFIX_PLAN_20261106.md](https://github.com/ronarkim-max/creative-workstation/blob/cw/p3-p7/docs/working/BUGFIX_PLAN_20261106.md) — 실제 Windows 테스트·사용자 정정·미확인 버그 (BRANCH-ONLY-25-MAP-V1)
- [DEV_CHECKS.md](https://github.com/ronarkim-max/creative-workstation/blob/cw/p3-p7/docs/working/DEV_CHECKS.md) — 회귀 보전·CI·실제 결과·빠른 검사 원칙 (BRANCH-ONLY-25-MAP-V1)
- [LIMITS.md](https://github.com/ronarkim-max/creative-workstation/blob/cw/p3-p7/docs/working/LIMITS.md) — 현재 한도는 임시 안전/성능 가정, 영구 예술적 제약 아님 (BRANCH-ONLY-25-MAP-V1)
- [REAL_APP_CHECKLIST.md](https://github.com/ronarkim-max/creative-workstation/blob/cw/p3-p7/docs/working/REAL_APP_CHECKLIST.md) — 실제 Windows·TD·Blender·Max 검증 항목 (BRANCH-ONLY-25-MAP-V1)


**해당 작업의 추가 원문·미해결·정정:** GAP-026 — [44개 세부 조건 원문 연결](MASTER_FOUND_REQUIREMENT_GAPS_20261107.md).

**이 CW에서 원문과 실제 코드를 대조할 주제:** 장시간 실행/복구/리소스/공연 안전.

**필독 정확한 원문 위치:**
- [AGENTS](https://github.com/ronarkim-max/creative-workstation/blob/main/AGENTS.md) — PHILOSOPHY-OPS-01 / READ-STAGE-01 / 권한
- [VISION](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/working/PROJECT_VISION.md) — 전반·철학
- [OPEN](https://github.com/ronarkim-max/creative-workstation/blob/cw/p3-p7/docs/working/OPEN_ISSUES.md) — 현재 남은 구상/결정/실앱
- [AUDIT](https://github.com/ronarkim-max/creative-workstation/blob/docs/comprehensive-audit-20261105/docs/working/COMPREHENSIVE_QUALITY_AND_PHILOSOPHY_AUDIT_20261105.md) — Q-1~25·미완/철학 감
- [Archive 18](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/archive/18_%EC%8B%A4%EC%8B%9C%EA%B0%84_AI_%EC%9D%B8%EA%B0%84_%EB%8F%99%EC%8B%9C%ED%8E%B8%EC%A7%91_%EB%AC%B4%EC%A4%91%EB%8B%A8_%EC%A0%81%EC%9A%A9_%EC%95%84%ED%82%A4%ED%85%8D%EC%B2%98_%EC%97%B0%EA%B5%AC.md) — 원문 전체, 특히 결정/예외·후속 정정
- [Archive 20](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/archive/20_%EC%A0%80%EC%A7%80%EC%97%B0_%EC%B6%9C%EB%A0%A5_%EC%8B%A4%EC%B8%A1%EB%8F%99%EA%B8%B0%ED%99%94_%EC%BA%98%EB%A6%AC%EB%B8%8C%EB%A0%88%EC%9D%B4%EC%85%98_%EC%97%B0%EA%B5%AC.md) — 원문 전체, 특히 결정/예외·후속 정정

**완료 전 확인:** 관련 원문·최근 승인·기각안 → 실제 코드의 호출 경로 → 사용자가 보는 결과/편집 가능성 → 테스트/실앱 등급 → 미구현/유예/다른 담당 CW 기록. 사용자 작품에 실질적으로 연결되지 않는 코드만으로 전체 완료 판정 금지.

### CW-1003

**작업명:** 실제 릴리스 파일과 서드파티 고지

**추가 최신 사용자 요구:** GAP-044 — [GAP-041~044 원문/결정](MASTER_FOUND_REQUIREMENT_GAPS_20261107.md).

**추가 필독 — 실행 브랜치에만 존재하는 사용자 구상·설계·검증 원문:**
- [BORROWING_LEDGER.md](https://github.com/ronarkim-max/creative-workstation/blob/cw/p3-p7/docs/working/BORROWING_LEDGER.md) — §4b EDGE-VCV 케이블 UX; §1·3·4 기술 차용·배포 고지 (BRANCH-ONLY-25-MAP-V1)
- [TRUST_BOUNDARY_CW207.md](https://github.com/ronarkim-max/creative-workstation/blob/cw/p3-p7/docs/working/TRUST_BOUNDARY_CW207.md) — 외부 데이터/브리지 비밀·권한 신뢰 경계 (BRANCH-ONLY-25-MAP-V1)


**인터뷰 원문 단위:** UIR-031, UIR-032, UIR-033, UIR-034, UIR-043, UIR-044, UIR-045, UIR-046, UIR-047, UIR-048, UIR-049, UIR-050, UIR-051, UIR-052, UIR-053, UIR-054, UIR-055 — [90개 정확한 원문 줄/변경 이력](MASTER_INTERVIEW_90_ITEMS_TRACE_20261107.md).

**해당 작업의 추가 원문·미해결·정정:** GAP-027, GAP-034 — [44개 세부 조건 원문 연결](MASTER_FOUND_REQUIREMENT_GAPS_20261107.md).

**이 CW에서 원문과 실제 코드를 대조할 주제:** 라이선스·GPL 범위/멀티 플랫폼/배포.

**필독 정확한 원문 위치:**
- [AGENTS](https://github.com/ronarkim-max/creative-workstation/blob/main/AGENTS.md) — PHILOSOPHY-OPS-01 / READ-STAGE-01 / 권한
- [VISION](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/working/PROJECT_VISION.md) — 전반·철학
- [OPEN](https://github.com/ronarkim-max/creative-workstation/blob/cw/p3-p7/docs/working/OPEN_ISSUES.md) — 현재 남은 구상/결정/실앱
- [AUDIT](https://github.com/ronarkim-max/creative-workstation/blob/docs/comprehensive-audit-20261105/docs/working/COMPREHENSIVE_QUALITY_AND_PHILOSOPHY_AUDIT_20261105.md) — Q-1~25·미완/철학 감
- [Archive 11](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/archive/11_%ED%98%B8%ED%99%98%EC%84%B1_%EC%9E%90%EC%9C%A8%EC%84%B1_%EB%B3%B4%EC%9E%A5%EB%B2%94%EC%9C%84_%EC%95%84%ED%82%A4%ED%85%8D%EC%B2%98_%EA%B2%80%EC%A6%9D%EC%97%B0%EA%B5%AC.md) — 원문 전체, 특히 결정/예외·후속 정정
- [Archive 12](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/archive/12_%EC%99%B8%EB%B6%80%EB%8F%84%EA%B5%AC_%EB%8C%80%EC%B2%B4_AI%EC%9A%B0%EC%84%A0_%EC%9E%90%EC%B2%B4%EC%97%94%EC%A7%84_%EB%B9%84%EC%83%81%EA%B3%84%ED%9A%8D.md) — 원문 전체, 특히 결정/예외·후속 정정
- [REQ](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/working/USER_REQUIREMENTS_INTERVIEW.md) — 1~22라운드

**완료 전 확인:** 관련 원문·최근 승인·기각안 → 실제 코드의 호출 경로 → 사용자가 보는 결과/편집 가능성 → 테스트/실앱 등급 → 미구현/유예/다른 담당 CW 기록. 사용자 작품에 실질적으로 연결되지 않는 코드만으로 전체 완료 판정 금지.

### CW-1004

**작업명:** 문서·매뉴얼·샘플 작품 제품 진실성

**추가 최신 사용자 요구:** GAP-044 — [GAP-041~044 원문/결정](MASTER_FOUND_REQUIREMENT_GAPS_20261107.md).

**추가 필독 — 실행 브랜치에만 존재하는 사용자 구상·설계·검증 원문:**
- [EVIDENCE_PACKET.md](https://github.com/ronarkim-max/creative-workstation/blob/cw/p3-p7/docs/working/EVIDENCE_PACKET.md) — 실제 코드·테스트/Windows 등급 인계 포맷 (BRANCH-ONLY-25-MAP-V1)


**해당 작업의 추가 원문·미해결·정정:** GAP-034 — [44개 세부 조건 원문 연결](MASTER_FOUND_REQUIREMENT_GAPS_20261107.md).

**이 CW에서 원문과 실제 코드를 대조할 주제:** 사용자 매뉴얼/샘플 작품·정직한 feature label.

**필독 정확한 원문 위치:**
- [AGENTS](https://github.com/ronarkim-max/creative-workstation/blob/main/AGENTS.md) — PHILOSOPHY-OPS-01 / READ-STAGE-01 / 권한
- [VISION](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/working/PROJECT_VISION.md) — 전반·철학
- [OPEN](https://github.com/ronarkim-max/creative-workstation/blob/cw/p3-p7/docs/working/OPEN_ISSUES.md) — 현재 남은 구상/결정/실앱
- [AUDIT](https://github.com/ronarkim-max/creative-workstation/blob/docs/comprehensive-audit-20261105/docs/working/COMPREHENSIVE_QUALITY_AND_PHILOSOPHY_AUDIT_20261105.md) — Q-1~25·미완/철학 감
- [Archive 08](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/archive/08_AI_%EC%8A%A4%ED%82%AC_%EB%9D%BC%EC%9D%B4%EB%B8%8C%EB%9F%AC%EB%A6%AC_%EB%B0%8F_AI%EC%B9%9C%ED%99%94_%EC%BD%94%EB%93%9C_%EC%95%84%ED%82%A4%ED%85%8D%EC%B2%98_%EC%97%B0%EA%B5%AC.md) — 원문 전체, 특히 결정/예외·후속 정정
- [Archive 23](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/archive/23_%EC%83%88%EB%A1%9C%EC%9A%B4_%EC%B0%BD%EC%9E%91%EB%B0%A9%EC%8B%9D_%ED%95%B5%EC%8B%AC%EC%9B%90%EB%A6%AC%EC%99%80_%EC%9E%91%EC%97%85%EA%B2%BD%ED%97%98_%EC%84%A0%EC%96%B8%EC%84%9C.md) — 원문 전체, 특히 결정/예외·후속 정정
- [Issue #40](https://github.com/ronarkim-max/creative-workstation/issues/40) — 전체 설계/22라운드/17댓글

**완료 전 확인:** 관련 원문·최근 승인·기각안 → 실제 코드의 호출 경로 → 사용자가 보는 결과/편집 가능성 → 테스트/실앱 등급 → 미구현/유예/다른 담당 CW 기록. 사용자 작품에 실질적으로 연결되지 않는 코드만으로 전체 완료 판정 금지.

### CW-1005

**작업명:** 결과로 다음 마일스톤 다시 선택

**추가 필독 — 실행 브랜치에만 존재하는 사용자 구상·설계·검증 원문:**
- [DEV_CHECKS.md](https://github.com/ronarkim-max/creative-workstation/blob/cw/p3-p7/docs/working/DEV_CHECKS.md) — 회귀 보전·CI·실제 결과·빠른 검사 원칙 (BRANCH-ONLY-25-MAP-V1)
- [OPEN_ISSUES.md](https://github.com/ronarkim-max/creative-workstation/blob/cw/p3-p7/docs/working/OPEN_ISSUES.md) — 현재 미해결 사용자 선택/장치·보안 제약 (BRANCH-ONLY-25-MAP-V1)
- [STATUS_REGISTRY.md](https://github.com/ronarkim-max/creative-workstation/blob/cw/p3-p7/docs/working/STATUS_REGISTRY.md) — 승인/구현/테스트/실앱 증거 등급 (BRANCH-ONLY-25-MAP-V1)


**해당 작업의 추가 원문·미해결·정정:** GAP-033 — [44개 세부 조건 원문 연결](MASTER_FOUND_REQUIREMENT_GAPS_20261107.md).

**이 CW에서 원문과 실제 코드를 대조할 주제:** 기능 추가보다 실제 작품 기준 개선 우선.

**필독 정확한 원문 위치:**
- [AGENTS](https://github.com/ronarkim-max/creative-workstation/blob/main/AGENTS.md) — PHILOSOPHY-OPS-01 / READ-STAGE-01 / 권한
- [VISION](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/working/PROJECT_VISION.md) — 전반·철학
- [OPEN](https://github.com/ronarkim-max/creative-workstation/blob/cw/p3-p7/docs/working/OPEN_ISSUES.md) — 현재 남은 구상/결정/실앱
- [AUDIT](https://github.com/ronarkim-max/creative-workstation/blob/docs/comprehensive-audit-20261105/docs/working/COMPREHENSIVE_QUALITY_AND_PHILOSOPHY_AUDIT_20261105.md) — Q-1~25·미완/철학 감
- [DOMCORE](https://github.com/ronarkim-max/creative-workstation/blob/docs/domino-009-temporal-branch-weaving-20261106/docs/working/DOMINO_CORE_PRUNING_DECISION_20261106.md) — 3 핵심+선택·폐기
- [DOMAUD](https://github.com/ronarkim-max/creative-workstation/blob/docs/domino-009-temporal-branch-weaving-20261106/docs/working/CORE_PURPOSE_DRIFT_AUDIT_20261106.md) — 기능 과다·철학 검토
- [TIMING](https://github.com/ronarkim-max/creative-workstation/blob/docs/decision-timing-evidence-20261106/docs/working/DECISION_TIMING_PLAN_20261106.md) — G0~G5 유예

**완료 전 확인:** 관련 원문·최근 승인·기각안 → 실제 코드의 호출 경로 → 사용자가 보는 결과/편집 가능성 → 테스트/실앱 등급 → 미구현/유예/다른 담당 CW 기록. 사용자 작품에 실질적으로 연결되지 않는 코드만으로 전체 완료 판정 금지.

### CW-1100

**작업명:** 구조 변형을 연주하는 공연 실험

**인터뷰 원문 단위:** UIR-005, UIR-006, UIR-007, UIR-008, UIR-035, UIR-036, UIR-037, UIR-038 — [90개 정확한 원문 줄/변경 이력](MASTER_INTERVIEW_90_ITEMS_TRACE_20261107.md).

**해당 작업의 추가 원문·미해결·정정:** GAP-026 — [44개 세부 조건 원문 연결](MASTER_FOUND_REQUIREMENT_GAPS_20261107.md).

**이 CW에서 원문과 실제 코드를 대조할 주제:** 구조 변형을 공연 제스처로 변환.

**필독 정확한 원문 위치:**
- [AGENTS](https://github.com/ronarkim-max/creative-workstation/blob/main/AGENTS.md) — PHILOSOPHY-OPS-01 / READ-STAGE-01 / 권한
- [REQ](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/working/USER_REQUIREMENTS_INTERVIEW.md) — 1~22라운드
- [DOMCORE](https://github.com/ronarkim-max/creative-workstation/blob/docs/domino-009-temporal-branch-weaving-20261106/docs/working/DOMINO_CORE_PRUNING_DECISION_20261106.md) — 3 핵심+선택·폐기
- [TIMING](https://github.com/ronarkim-max/creative-workstation/blob/docs/decision-timing-evidence-20261106/docs/working/DECISION_TIMING_PLAN_20261106.md) — G0~G5 유예
- [DM7](https://github.com/ronarkim-max/creative-workstation/blob/docs/domino-009-temporal-branch-weaving-20261106/docs/working/DOMINO_007_TRANSFORMATION_AS_INSTRUMENT_20261106.md) — FULL_DESIGN 전체
- [Archive 19](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/archive/19_%EB%B3%80%EA%B2%BD%EC%A0%81%EC%9A%A9%EC%8B%9C%EC%A0%90_%EA%B3%B5%ED%86%B5%EC%8B%9C%EA%B0%84%EC%B6%95_%EA%B5%90%EC%B0%A8%EB%A7%A4%EC%B2%B4_%EB%8F%99%EA%B8%B0%ED%99%94_UX_%EC%97%B0%EA%B5%AC.md) — 원문 전체, 특히 결정/예외·후속 정정

**완료 전 확인:** 관련 원문·최근 승인·기각안 → 실제 코드의 호출 경로 → 사용자가 보는 결과/편집 가능성 → 테스트/실앱 등급 → 미구현/유예/다른 담당 CW 기록. 사용자 작품에 실질적으로 연결되지 않는 코드만으로 전체 완료 판정 금지.

### CW-1101

**작업명:** 전시 무인 운영·센서·원격 복구

**인터뷰 원문 단위:** UIR-039, UIR-040, UIR-041, UIR-042, UIR-081, UIR-082, UIR-083 — [90개 정확한 원문 줄/변경 이력](MASTER_INTERVIEW_90_ITEMS_TRACE_20261107.md).

**해당 작업의 추가 원문·미해결·정정:** GAP-026 — [44개 세부 조건 원문 연결](MASTER_FOUND_REQUIREMENT_GAPS_20261107.md).

**이 CW에서 원문과 실제 코드를 대조할 주제:** 전시·무인 센서/비상/원격 기록·복구.

**필독 정확한 원문 위치:**
- [AGENTS](https://github.com/ronarkim-max/creative-workstation/blob/main/AGENTS.md) — PHILOSOPHY-OPS-01 / READ-STAGE-01 / 권한
- [REQ](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/working/USER_REQUIREMENTS_INTERVIEW.md) — 1~22라운드
- [DOMCORE](https://github.com/ronarkim-max/creative-workstation/blob/docs/domino-009-temporal-branch-weaving-20261106/docs/working/DOMINO_CORE_PRUNING_DECISION_20261106.md) — 3 핵심+선택·폐기
- [TIMING](https://github.com/ronarkim-max/creative-workstation/blob/docs/decision-timing-evidence-20261106/docs/working/DECISION_TIMING_PLAN_20261106.md) — G0~G5 유예
- [Archive 20](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/archive/20_%EC%A0%80%EC%A7%80%EC%97%B0_%EC%B6%9C%EB%A0%A5_%EC%8B%A4%EC%B8%A1%EB%8F%99%EA%B8%B0%ED%99%94_%EC%BA%98%EB%A6%AC%EB%B8%8C%EB%A0%88%EC%9D%B4%EC%85%98_%EC%97%B0%EA%B5%AC.md) — 원문 전체, 특히 결정/예외·후속 정정
- [Issue #40](https://github.com/ronarkim-max/creative-workstation/issues/40) — 전체 설계/22라운드/17댓글

**완료 전 확인:** 관련 원문·최근 승인·기각안 → 실제 코드의 호출 경로 → 사용자가 보는 결과/편집 가능성 → 테스트/실앱 등급 → 미구현/유예/다른 담당 CW 기록. 사용자 작품에 실질적으로 연결되지 않는 코드만으로 전체 완료 판정 금지.

### CW-1102

**작업명:** 동시 공동 편집과 퍼블리싱

**인터뷰 원문 단위:** UIR-073, UIR-074, UIR-075, UIR-076 — [90개 정확한 원문 줄/변경 이력](MASTER_INTERVIEW_90_ITEMS_TRACE_20261107.md).

**이 CW에서 원문과 실제 코드를 대조할 주제:** 공동 편집 및 권한/공유: 현재 후순위.

**필독 정확한 원문 위치:**
- [AGENTS](https://github.com/ronarkim-max/creative-workstation/blob/main/AGENTS.md) — PHILOSOPHY-OPS-01 / READ-STAGE-01 / 권한
- [REQ](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/working/USER_REQUIREMENTS_INTERVIEW.md) — 1~22라운드
- [DOMCORE](https://github.com/ronarkim-max/creative-workstation/blob/docs/domino-009-temporal-branch-weaving-20261106/docs/working/DOMINO_CORE_PRUNING_DECISION_20261106.md) — 3 핵심+선택·폐기
- [TIMING](https://github.com/ronarkim-max/creative-workstation/blob/docs/decision-timing-evidence-20261106/docs/working/DECISION_TIMING_PLAN_20261106.md) — G0~G5 유예
- [Archive 08](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/archive/08_AI_%EC%8A%A4%ED%82%AC_%EB%9D%BC%EC%9D%B4%EB%B8%8C%EB%9F%AC%EB%A6%AC_%EB%B0%8F_AI%EC%B9%9C%ED%99%94_%EC%BD%94%EB%93%9C_%EC%95%84%ED%82%A4%ED%85%8D%EC%B2%98_%EC%97%B0%EA%B5%AC.md) — 원문 전체, 특히 결정/예외·후속 정정
- [Issue #40](https://github.com/ronarkim-max/creative-workstation/issues/40) — 전체 설계/22라운드/17댓글

**완료 전 확인:** 관련 원문·최근 승인·기각안 → 실제 코드의 호출 경로 → 사용자가 보는 결과/편집 가능성 → 테스트/실앱 등급 → 미구현/유예/다른 담당 CW 기록. 사용자 작품에 실질적으로 연결되지 않는 코드만으로 전체 완료 판정 금지.

### CW-1103

**작업명:** 플러그인·전문 엔진 확장성

**이 CW에서 원문과 실제 코드를 대조할 주제:** 서드파티 확장·플러그인·전문 실행기.

**필독 정확한 원문 위치:**
- [AGENTS](https://github.com/ronarkim-max/creative-workstation/blob/main/AGENTS.md) — PHILOSOPHY-OPS-01 / READ-STAGE-01 / 권한
- [REQ](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/working/USER_REQUIREMENTS_INTERVIEW.md) — 1~22라운드
- [DOMCORE](https://github.com/ronarkim-max/creative-workstation/blob/docs/domino-009-temporal-branch-weaving-20261106/docs/working/DOMINO_CORE_PRUNING_DECISION_20261106.md) — 3 핵심+선택·폐기
- [TIMING](https://github.com/ronarkim-max/creative-workstation/blob/docs/decision-timing-evidence-20261106/docs/working/DECISION_TIMING_PLAN_20261106.md) — G0~G5 유예
- [Archive 11](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/archive/11_%ED%98%B8%ED%99%98%EC%84%B1_%EC%9E%90%EC%9C%A8%EC%84%B1_%EB%B3%B4%EC%9E%A5%EB%B2%94%EC%9C%84_%EC%95%84%ED%82%A4%ED%85%8D%EC%B2%98_%EA%B2%80%EC%A6%9D%EC%97%B0%EA%B5%AC.md) — 원문 전체, 특히 결정/예외·후속 정정
- [Archive 12](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/archive/12_%EC%99%B8%EB%B6%80%EB%8F%84%EA%B5%AC_%EB%8C%80%EC%B2%B4_AI%EC%9A%B0%EC%84%A0_%EC%9E%90%EC%B2%B4%EC%97%94%EC%A7%84_%EB%B9%84%EC%83%81%EA%B3%84%ED%9A%8D.md) — 원문 전체, 특히 결정/예외·후속 정정
- [Archive 13](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/archive/13_ArtCraft%EC%8B%9D_AI%EA%B8%B0%EB%B0%98_%EB%8F%85%EB%A6%BD%EC%9E%AC%EA%B5%AC%ED%98%84_%EC%A3%BC%EC%A0%84%EB%9E%B5.md) — 원문 전체, 특히 결정/예외·후속 정정

**완료 전 확인:** 관련 원문·최근 승인·기각안 → 실제 코드의 호출 경로 → 사용자가 보는 결과/편집 가능성 → 테스트/실앱 등급 → 미구현/유예/다른 담당 CW 기록. 사용자 작품에 실질적으로 연결되지 않는 코드만으로 전체 완료 판정 금지.

### CW-1104

**작업명:** 제품이 만든 개인 기술의 장기 보존

**이 CW에서 원문과 실제 코드를 대조할 주제:** 개인 창작 기술·Skill 버전 장기 보존.

**필독 정확한 원문 위치:**
- [AGENTS](https://github.com/ronarkim-max/creative-workstation/blob/main/AGENTS.md) — PHILOSOPHY-OPS-01 / READ-STAGE-01 / 권한
- [REQ](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/working/USER_REQUIREMENTS_INTERVIEW.md) — 1~22라운드
- [DOMCORE](https://github.com/ronarkim-max/creative-workstation/blob/docs/domino-009-temporal-branch-weaving-20261106/docs/working/DOMINO_CORE_PRUNING_DECISION_20261106.md) — 3 핵심+선택·폐기
- [TIMING](https://github.com/ronarkim-max/creative-workstation/blob/docs/decision-timing-evidence-20261106/docs/working/DECISION_TIMING_PLAN_20261106.md) — G0~G5 유예
- [Archive 08](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/archive/08_AI_%EC%8A%A4%ED%82%AC_%EB%9D%BC%EC%9D%B4%EB%B8%8C%EB%9F%AC%EB%A6%AC_%EB%B0%8F_AI%EC%B9%9C%ED%99%94_%EC%BD%94%EB%93%9C_%EC%95%84%ED%82%A4%ED%85%8D%EC%B2%98_%EC%97%B0%EA%B5%AC.md) — 원문 전체, 특히 결정/예외·후속 정정
- [Archive 09](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/archive/09_%EC%8A%A4%ED%82%AC_%EC%A0%9C%EC%9E%91_%ED%85%8C%EC%8A%A4%ED%8A%B8_%EA%B4%80%EB%A6%AC_UX_%EB%B9%84%EA%B5%90%EC%97%B0%EA%B5%AC.md) — 원문 전체, 특히 결정/예외·후속 정정
- [DM2](https://github.com/ronarkim-max/creative-workstation/blob/docs/domino-009-temporal-branch-weaving-20261106/docs/working/DOMINO_002_DEMONSTRATION_TO_TOOL_20261105.md) — FULL_DESIGN 전체

**완료 전 확인:** 관련 원문·최근 승인·기각안 → 실제 코드의 호출 경로 → 사용자가 보는 결과/편집 가능성 → 테스트/실앱 등급 → 미구현/유예/다른 담당 CW 기록. 사용자 작품에 실질적으로 연결되지 않는 코드만으로 전체 완료 판정 금지.

### CW-1105

**작업명:** 후속 연구 주제의 진입 기준

**해당 작업의 추가 원문·미해결·정정:** GAP-036 — [44개 세부 조건 원문 연결](MASTER_FOUND_REQUIREMENT_GAPS_20261107.md).

**이 CW에서 원문과 실제 코드를 대조할 주제:** 후속 가설 채택 조건과 과한 기능 증식 방지.

**필독 정확한 원문 위치:**
- [AGENTS](https://github.com/ronarkim-max/creative-workstation/blob/main/AGENTS.md) — PHILOSOPHY-OPS-01 / READ-STAGE-01 / 권한
- [REQ](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/working/USER_REQUIREMENTS_INTERVIEW.md) — 1~22라운드
- [DOMCORE](https://github.com/ronarkim-max/creative-workstation/blob/docs/domino-009-temporal-branch-weaving-20261106/docs/working/DOMINO_CORE_PRUNING_DECISION_20261106.md) — 3 핵심+선택·폐기
- [TIMING](https://github.com/ronarkim-max/creative-workstation/blob/docs/decision-timing-evidence-20261106/docs/working/DECISION_TIMING_PLAN_20261106.md) — G0~G5 유예
- [DOMINDEX](https://github.com/ronarkim-max/creative-workstation/blob/docs/domino-009-temporal-branch-weaving-20261106/docs/working/CONTINUOUS_CREATIVE_DESIGN_INDEX_20261105.md) — DOMINO-001~010 원문 색인

**완료 전 확인:** 관련 원문·최근 승인·기각안 → 실제 코드의 호출 경로 → 사용자가 보는 결과/편집 가능성 → 테스트/실앱 등급 → 미구현/유예/다른 담당 CW 기록. 사용자 작품에 실질적으로 연결되지 않는 코드만으로 전체 완료 판정 금지.


## 3. 완전성 감사·갱신 규칙

1. 16개 PD와 101개 CW의 출처 맵이 모두 있는지 자동 검사(이 문서 생성 검증 완료). 각 Task 시작에 추가 검색: 주제명·한국어/영어 동의어·DL·Issue·Draft PR·DOMINO FULL_DESIGN·댓글.
2. 이 문서에 없는 실제 사용자 승인/정정/조건 발견 시 원문 그대로 인용하지 않고, 정확한 SHA/댓글 링크+결정 상태+담당 CW/PD를 추가. 아카이브 03 DL-001~073의 각 항목을 **적용·폐기·추가 보류** 중 하나로 연결할 것.
3. 선행 설계 조사에서 특정 기술이나 UX가 미승인이라면 최종 고정을 피하고 실사용 단계에서 시안을 검증한다. 그러나 AI/완성품/분해·조립 기술 구현 자체를 검토만 하다 미루는 것 금지.
4. 모든 CW는 source_register에 FULL_READ/REUSED/INDEXED_ONLY/UNAVAILABLE을 기록하고 원문에 없거나 판단할 수 없는 구현 선택은 PROPOSED로 표기. 새로운 댓글·PR·파일이 생기면 인벤토리 자동 업데이트.
5. PD/CW 문서가 정합하더라도 이미 기각한 ontology/현상·관계 별도 엔진/시각 네온 대시보드/숨은 AI 미학 점수/원본 무단 변경·기술적 과도 단순화는 금지.
6. 원문이 GitHub에 **수록되지 않은 과거 ChatGPT/Claude 대화**까지 이 문서로 100% 확보됐다고 말하지 말 것. 실제 미보존 확인 시 복구 Task를 열고 원문 복구 이후 계획을 보완한다.
