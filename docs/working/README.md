# 문서 지도 — 무엇을 어디에 적나 (단일 정본과 문서별 역할)

2026-11-05 정리(사용자 지시: "먼저 단일 정본과 문서별 역할을 정의한 후 중복을 제거하고 기존 기록은 완전히 보존").
**한 가지 사실은 한 곳에만 적고, 다른 문서는 그곳을 가리킨다.**

문서가 서로 다를 때 순서(이 문서가 단일 원본 — `README_START_HERE.md`·`DECISIONS_CURRENT.md`의 옛 순서 대신): ① 최신 사용자 명시 말 ② `AGENTS.md` ③ 아래 표에서 **그 정보 종류의 정본**(결정이면 `DECISIONS_CURRENT.md`, 상태면 `STATUS_REGISTRY.md` …) ④ 참고 문서 ⑤ 기록(동결)·`../archive/`.

## 1. 정보 종류별 정본 (여기만 고친다)
| 정보 | 정본 | 다른 문서에서는 |
|---|---|---|
| 일하는 규칙·철학·금지 | `AGENTS.md`(루트, PHILOSOPHY-OPS-01 — 새 세션은 철학·결정 **전문**을 읽는 목록 포함) · `PROJECT_VISION.md` · `CREATIVE_TECHNOLOGY_RESEARCH_PHILOSOPHY.md` · `OPEN_CREATIVE_SIMPLE_INTERACTION_PRINCIPLE.md` · `CONTINUOUS_CREATIVE_DESIGN_CHARTER_20261105.md`(2026-11-06 main 병합) · Issue #40 1절(2026-11-02 철학 문서 요지) | 인용만 — 요약은 원문을 대신하지 않음 |
| 사용자 결정의 **내용** | `DECISIONS_CURRENT.md` | ID로 가리킴 |
| 결정 질문의 **원문**(무엇을 묻고 무엇을 답했나) | `DECISION_REQUESTS.md` | ID로 가리킴 |
| 항목별 **상태**(승인·구현·시험 등급) | `STATUS_REGISTRY.md` | 상태를 다시 적지 않음 |
| 시험 등급의 뜻 | `STATUS_REGISTRY.md` "시험 등급" | 가리킴 |
| 검사 방법·시간·기록 규칙 | `DEV_CHECKS.md` | 가리킴 |
| 개발 절차·완료 기준 | `DEV_PROCESS.md` | 가리킴 |
| 커밋 번호 | **git** (`node app/tools/where.ts <ID>`) | 새로 손으로 적지 않음 |
| 남은 일(할 것 목록) | `TASKS.md` | 가리킴 |
| 무엇을 했나(이야기) | `CURRENT_STATE.md` — 최근 것만. 옛 것은 `history/` | 짧은 요약 + 정본 링크 |
| 사람 인계(다른 대화·사람이 읽는 것) | GitHub Issue #7 | — |
| 실제 프로그램 확인 | `REAL_APP_CHECKLIST.md` | 가리킴 |
| real-app에서 나온 버그와 고칠 순서 | `BUGFIX_PLAN_20261106.md`(계획 v2 트랙 A에 끼움) | 가리킴 |

## 2. 문서별 역할
**살아 있는 문서**(일할 때마다 사실에 맞게 고침): `CURRENT_STATE.md` · `TASKS.md` · `STATUS_REGISTRY.md` · `DECISIONS_CURRENT.md` · `DECISION_REQUESTS.md` · `DEV_CHECKS.md` · `REAL_APP_CHECKLIST.md`

**참고 문서**(설계·규칙 — 그 내용이 바뀔 때만 고침)
| 문서 | 무엇 |
|---|---|
| `PROJECT_VISION.md` | 프로그램 목적과 창작 방식 |
| `DEV_PROCESS.md` | 개발 절차 |
| `UX_V0_SPEC.md` | 첫 UI 시제품 사양(2026-10-31~11-01 범위) |
| `ARCH_T03_MODEL_COMMAND.md` | 작품 모델·Command/Undo 설계(승인됨) |
| `UCR_DESIGN_01.md` | 작품 하나에 "무엇이 무엇을 움직이나" — 저장 형식 v3 |
| `VISUAL01_A_DESIGN.md` | 외부 프로그램 실제 구조 위에서 창작하기(A안) |
| `DESIGN_SYSTEM_V1.md` | 시각 디자인 v1(최종 아님) |
| `CONCEPT_MAP.md` | 새 기능이 어느 개념을 넓히나 |
| `LIMITS.md` | 크기·개수 상한과 이유 |
| `BORROWING_LEDGER.md` | 차용·라이선스 |
| `CREATIVE_TECHNOLOGY_RESEARCH_PHILOSOPHY.md` · `OPEN_CREATIVE_SIMPLE_INTERACTION_PRINCIPLE.md` | 철학 확장(2026-11-04 승인) — 정본 |
| `source-gate/` (`packets.json`·`rejected.json`·`READ_LEDGER.jsonl`) + `app/tools/source-gate.ts` | PK-00 원문 진실성 검사 — 패킷의 원문이 열리는지·읽은 뒤 바뀌었는지·기준 SHA 표류·옛 현황 문장·사용자 기각안 확인. 설정·기록 파일(코드 아님) |
| `pk-reports/PK-NN.md` | BUILD_SPEC 패킷별 완료 보고(스펙 §31 형식). 상태는 `STATUS_REGISTRY.md`가 정본 |
| `CREATIVE_EXPLORATION_ENGINE_20261124.md` | 발견 중심·진화적 창작, 구조 변형·분기·포착·재조합 및 실제 창작 검증 설계(세부 구현 제안) |
| `CONTINUOUS_CREATIVE_DESIGN_CHARTER_20261105.md` · `CONTINUOUS_CREATIVE_DESIGN_INDEX_20261105.md` · `DOMINO_00*.md` | 연속 창작 기획 헌장(승인된 작업 방식)과 그 설계안(AI 제안, PROVISIONAL) |

**기록(동결)** — 그날의 사실을 남긴 것. **고치지 않는다**(지금 상태와 다를 수 있음 → 지금 상태는 위 정본에서).
| 문서 | 언제·무엇 |
|---|---|
| `history/CURRENT_STATE_2026-10-31_to_2026-11-04.md` | 작업 이야기 옛 부분(2026-11-05 CURRENT_STATE에서 그대로 옮김) |
| `history/TASKS_2026-10-31_to_2026-11-05.md` | 할 것 목록 옛 부분(2026-11-05 TASKS에서 그대로 옮김) |
| `PLAN_20261103.md` · `ROADMAP_UI.md` | 11-03 계획 v2와 UI Task 순서(이후 순서는 품질 감사 PR #50 → `TASKS.md`) |
| `DESIGN_CLAUDE_20261103.md` · `USER_REQUIREMENTS_INTERVIEW.md` | 11-02~03 공동 설계·사용자 요구 인터뷰(결정 내용의 정본은 `DECISIONS_CURRENT.md`) |
| `GAP_UI28_20261103.md` · `MORNING_20261104.md` | 그날의 대조표·아침 요약 |
| `CONNECT001.md` · `CONNECTION_STATUS.md` · `DESKTOP001.md` · `INFRA_PREP_001.md` | 11-01 연결·패키징·인프라 검증 기록 |
| `OPERATING_HANDOFF.md` · `OPUS_DEMO_HANDOFF.md` · `PR8_REVIEW_FOLLOWUP.md` · `PROTOTYPE_REVIEW.md` · `T03_1_IMPLEMENTATION.md` | 11-01 인계·검토·구현 기록 |
| `UI003_*.md` (5개) | 11-01 UI-003 Issue #33~#38 요구·구현 기록 |
| `../archive/` | 연구·옛 의사결정 원문(매 세션 읽지 않음, `../ARCHIVE_INDEX.md`) |

## 3. 일할 때 읽는 순서
0. 철학·최신 결정(`AGENTS.md` PHILOSOPHY-OPS-01 — 같은 세션이면 바뀐 것만) → 1. `CURRENT_STATE.md` 맨 위 "지금" (짧음) → 2. `STATUS_REGISTRY.md`(무엇이 승인·구현됐나) → 3. `TASKS.md`(남은 일) → 4. 필요할 때만 참고 문서·기록.

## 4. 고칠 때 규칙
- 상태가 바뀌면 `STATUS_REGISTRY.md` 한 줄만 고친다. `CURRENT_STATE.md`에는 묶음마다 짧은 이야기 한 번(숫자·상태를 되풀이하지 않고 정본을 가리킴).
- `CURRENT_STATE.md`가 길어지면(대략 200줄) 오래된 항목을 `history/`의 날짜 파일로 **그대로** 옮긴다(글자 하나 바꾸지 않음, 옮긴 뒤 줄 수·내용 대조).
- 기록(동결) 문서는 고치지 않는다. 틀린 것을 알게 되면 정본을 고치고, 필요하면 이 지도에 한 줄 적는다.
- 새 문서를 만들면 이 지도에 역할을 적는다.
