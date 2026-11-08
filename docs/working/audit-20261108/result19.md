# 조각 19 검증 결과 (읽기 전용 감사)

코드 기준: `/home/claude/cw-dev` 브랜치 claude/pd-00-02-first-artwork, HEAD `1677c27`. 수정·커밋·체크아웃 없음. 실행한 시험: `npx vitest run src/loop/benchmarks.test.ts` 하나(7/7 통과).
줄 번호는 각 원본 파일의 줄 번호. 파일 이름은 짧게 씀(corpus/NN = Issue/PR #NN, head/ = corpus-head, docs/ = corpus-docs).

## 1. 읽은 파일 (71개, 2,022줄 — 전부 끝까지 읽음)

| # | 파일 | 줄 |
|---|---|---|
| 1 | head/docs_working_UI003_CLEAN_VIEWS.md | 27 |
| 2 | head/docs_working_CONCEPT_MAP.md | 39 |
| 3 | docs/dm9__DOMINO_009_SUMMARY.md | 38 |
| 4 | corpus/38.md | 32 |
| 5 | corpus/57.md | 38 |
| 6 | head/docs_guides_SETUP_WINDOWS_WSL2.md | 69 |
| 7 | docs/dm9__DOMINO_008_SUMMARY.md | 31 |
| 8 | corpus/29.md | 27 |
| 9 | head/docs_working_BENCHMARK_WORKS_CW007.md | 38 |
| 10 | head/docs_working_UI003_CONTEXT_AI.md | 29 |
| 11 | docs/docs_master-execution-plan-20261106__GITHUB_PR_CODE_REVIEW_INDEX_20261107.md | 74 |
| 12 | corpus/56.md | 40 |
| 13 | docs/dm9__DOMINO_006_SUMMARY.md | 36 |
| 14 | head/docs_working_PR8_REVIEW_FOLLOWUP.md | 35 |
| 15 | head/docs_working_PROJECT_VISION.md | 32 |
| 16 | corpus/30.md | 21 |
| 17 | head/docs_working_P6_BRANCH_SKILL_CW600.md | 26 |
| 18 | corpus/06.md | 46 |
| 19 | head/CLAUDE.md | 19 |
| 20 | corpus/51.md | 31 |
| 21 | docs/docs_session-start-prompt-20261107__CLAUDE_MASTERPLAN_SESSION.md | 43 |
| 22 | corpus/35.md | 23 |
| 23 | corpus/12.md | 35 |
| 24 | docs/docs_creative-capabilities-six-20261106__OPEN_ENDED_CREATIVE_CAPABILITIES_SUMMARY_20261106.md | 36 |
| 25 | head/docs_working_PD06_ONE_LOOP.md | 33 |
| 26 | head/docs_working_OPUS_DEMO_HANDOFF.md | 30 |
| 27 | head/docs_working_PD04_TEAR_DEPENDENCY_CUT.md | 24 |
| 28 | head/docs_working_PD03_RESULT_PICK.md | 29 |
| 29 | head/docs_working_UI003_DOCK_SLOTS.md | 23 |
| 30 | corpus/55.md | 34 |
| 31 | head/docs_working_PD05_REASSEMBLE.md | 23 |
| 32 | corpus/31.md | 28 |
| 33 | head/docs_working_UI003_FIT_RESIZE.md | 24 |
| 34 | corpus/37.md | 22 |
| 35 | head/docs_working_T03_1_IMPLEMENTATION.md | 36 |
| 36 | corpus/36.md | 22 |
| 37 | corpus/49.md | 31 |
| 38 | head/docs_working_UI003_MANUAL_VIEWS.md | 22 |
| 39 | head/docs_working_UX_V0_SPEC.md | 30 |
| 40 | head/docs_working_PD10_PERSONAL_TOOLS.md | 23 |
| 41 | head/docs_working_TRUST_BOUNDARY_CW207.md | 18 |
| 42 | docs/dm9__CORE_CREATIVE_EXECUTION_ARCHITECTURE_SUMMARY_20261106.md | 27 |
| 43 | corpus/15.md | 21 |
| 44 | corpus/18.md | 19 |
| 45 | head/docs_working_evidence_CW-007-008.json | 68 |
| 46 | head/docs_working_PROTOTYPE_REVIEW.md | 21 |
| 47 | corpus/16.md | 20 |
| 48 | corpus/27.md | 19 |
| 49 | corpus/34.md | 22 |
| 50 | head/docs_working_OPERATING_HANDOFF.md | 30 |
| 51 | corpus/48.md | 28 |
| 52 | docs/dm9__DOMINO_010_SUMMARY.md | 23 |
| 53 | corpus/53.md | 30 |
| 54 | docs/dm9__DOMINO_005_SUMMARY.md | 25 |
| 55 | docs/dm9__DOMINO_001_SUMMARY.md | 25 |
| 56 | corpus/63.md | 24 |
| 57 | corpus/32.md | 20 |
| 58 | corpus/11.md | 24 |
| 59 | head/docs_working_PD12_RECORDED_INPUT.md | 23 |
| 60 | corpus/66.md | 24 |
| 61 | head/prompts_CLAUDE_FIRST_SESSION.md | 13 |
| 62 | docs/dm9__DOMINO_003_SUMMARY.md | 25 |
| 63 | docs/dm9__DOMINO_002_SUMMARY.md | 25 |
| 64 | docs/docs_ai-pro-01-complete-record-20261104__AI_PRO_01_INDEX_20261104.md | 20 |
| 65 | corpus/62.md | 25 |
| 66 | docs/dm9__DOMINO_004_SUMMARY.md | 25 |
| 67 | head/docs_working_EVIDENCE_PACKET.md | 20 |
| 68 | corpus/14.md | 18 |
| 69 | corpus/50.md | 26 |
| 70 | head/docs_working_evidence_PD-07_observe-2.txt | 10 |
| 71 | head/docs_working_evidence_PD-07_answer-1.json | 5 |

## 2. 항목 표

출처 종류: 사용자 원문 / 승인된 결정 / AI 제안·설계 / 운영 규칙.

### A. 철학·최상위 원칙

| 번호 | 출처 파일:줄 | 출처 종류 | 요구 | 상태 | 증거/이유 |
|---|---|---|---|---|---|
| 1 | PROJECT_VISION:9-14, :26; UX_V0:30 | 승인된 결정 | "추출 = 생성 구조까지" · "어정쩡한 타협은 금지" · 결과만이 아니라 노드·상태·연결까지 해체·재조합 | 부분 | 노드·연결·상태 단위 뜯기·재조합 있음(`loop/cut.ts`, `closure.ts`, `pd04-cut.test.ts`, `pd05-assemble.test.ts`, e2e `artwork.spec.ts` PD-04/05). 외부 Max/TD/Blender 작품 임의 구조 해체는 문서에 남은 일로 적혀 있음(UI003_CONTEXT_AI:29) |
| 2 | PROJECT_VISION:16-18; #49:4-15 | 승인된 결정 | 기존 전문 기술 조사·차용·재설계 원칙(특정 도구 채택 승인 아님) | 구현됨(운영) | 코드 주석에 차용 출처가 적혀 있음: `model/expr.ts` 1-11행(Pratt 파싱, Max [expr], gen~ History). 원칙이라 코드 하나로 완료를 판정할 수는 없음 |
| 3 | PROJECT_VISION:20-22; #49:29-30 | 승인된 결정 | 열린 창작·단순한 기본 조작, 이름마다 새 엔진·패널을 만들지 않음 | 부분 | CONCEPT_MAP에 정본 한 곳 규칙이 있고 중복을 정리함(`plan`, `mapperGain`). TD 전용 저장소 4개(`tdThumbStore`·`tdViewStore`·`tdQualityStore`·`tdVersionsStore`)는 아직 남아 있음(`app/external-picture.tsx` 5행, CONCEPT_MAP:32 "남음") |
| 4 | PROJECT_VISION:14 | 승인된 결정 | 노브 같은 실시간 경로가 AI에 기대지 않음 | 구현됨(짐작 포함) | 소리는 `loop/fm.ts` fmVoices → `audio-engine.ts`, 식은 AudioWorklet 해석기(`loop/expr-voice.ts` 130행)로 돌고 AI를 부르지 않음 |
| 5 | PROJECT_VISION:28-30 | 승인된 결정 | 성공 판정은 기능 개수가 아니라 착상→발견→원리 조사→해체→이식→직접 수정이 되는지 | 부분 | 기준 작품 A/B 시험(`benchmarks.test.ts` 7/7 실행 확인). "원리 조사"와 "개인 도구화" 단계는 시험에 없음(BENCHMARK:29) |
| 6 | #57:5; DOMINO_008_SUMMARY:5 | 사용자 원문 | "자율성은 높이되 너무 복잡하게는 만들지마. 선택적으로 복잡할수 있게" | 부분 | AI 적용이 상황에 따라 다름(`loop/ai-apply-policy.ts` 1-14행: 작은 값은 바로, 구조는 검토, 설정 바꿀 수 있음). DOMINO-008 시간 설계는 구현 안 됨 |
| 7 | DOMINO_009_SUMMARY:5 | 사용자 원문(요약 인용) | 각 설계 응답·문서 끝에 쉬운 설명 추가 | 보류·범위 밖 | 문서 작성 규칙이라 코드와 관계없음. DOMINO 009/010/CORE 요약에는 지켜짐 |
| 8 | UX_V0:30; AGENTS | 승인된 결정 | 소리→영상 고정 경로 금지, 매체 동등 | 구현됨 | PD-05에서 3D 법칙이 소리의 원인이 됨(e2e `artwork.spec.ts` 169행 PD-05), 기준 B에서 입자 움직임을 소리로 이식(`benchmarks.test.ts`) |

### B. UI 보기·패널 (Issue #31~#38, UX_V0)

| 번호 | 출처 파일:줄 | 출처 종류 | 요구 | 상태 | 증거/이유 |
|---|---|---|---|---|---|
| 9 | #38:4; UI003_CLEAN_VIEWS:6 | 승인된 결정(사용자 정정) | 결과에서 시간·재생 조절을 없애고 계속 흐름, 60초 리셋 없음 | 구현됨 | e2e `views.spec.ts` 7행: `slider '미리보기 시간'` 개수 0. `result-stage.tsx`에 시간 슬라이더 없음 |
| 10 | #38:4; UI003_CLEAN_VIEWS:7 | 승인된 결정 | 구조 화면에서 파티클·오디오 미리보기 패널을 없애고 노드·속성·AI만 남김 | 구현됨 | `views.spec.ts` 17-18행: 편집 영역 canvas 0, `[data-slot=particles],[data-slot=audio]` 0 |
| 11 | #38:4; UI003_CLEAN_VIEWS:8 | 승인된 결정 | 나란히 보기는 50:50 고정, 저장된 옛 비율과 관계없음 | 구현됨 | `App.tsx` 111행 `const splitRatio = 50`; e2e `smoke.spec.ts` 105행 "나란히는 저장된 과거 비율과 무관하게 반반" |
| 12 | UI003_CLEAN_VIEWS:8; #38:19 | AI 제안·설계(구현 선택) | 나란히 보기 아래쪽 도구를 한 번에 하나씩 탭으로 | 구현됨 | `App.tsx` 652행 `editor-tool-tabs`(작품 목록·속성·AI 요청·…) |
| 13 | #38:9; UI003_CLEAN_VIEWS:9 | 사용자 원문(요청) | 결과 화면 옆에서 작품 목록·속성·외부 연결·변경 검토 도구를 켜고 끔 | 구현됨 | `result-tools.tsx` 14-15행: 아이콘 레일 + 서랍 + × 닫기. e2e `views.spec.ts` 63행 |
| 14 | #38:9; UI003_CLEAN_VIEWS:10,14 | 사용자 원문 + 구현 선택 | 구조에서 떼어 낸 패널을 결과 위 팝업으로 씀. 같은 인스턴스를 옮겨 초안·Undo 보존 | 구현됨 | `views.spec.ts` 23-29행: 속성 패널을 분리한 뒤 결과에서도 보이고 초안·값·Undo가 유지됨 |
| 15 | UI003_CLEAN_VIEWS:15; #38:21 | AI 제안·설계 | 옛 9칸 배치 저장값을 7칸으로 옮기며 패널을 잃지 않음 | 구현됨 | `dock-model.ts` 11·36·84행 migrateLegacy, `dock-model.test.ts` 옛 배치 이행 시험 8개 |
| 16 | #35:4; UI003_DOCK_SLOTS:3-9 | 사용자 원문(확정) | 정해진 칸에 원하는 패널을 넣고 칸마다 크기 조절. 창 조작은 아이콘 중심 | 구현됨 | `dock-workspace.tsx` 7행 `cw.dock.v1`, e2e `dock.spec.ts` 3·40행 |
| 17 | #36:4; UI003_FIT_RESIZE:4-8 | 승인된 결정 | 드래그 중 포인터 따라가기, 8방향 크기 조절, 이웃 칸 자동 조절, 앱 전체 스크롤 없음 | 구현됨 | `fit-workspace.tsx` 8행 `cw.fit.v1`, `resize-math.ts`(+시험), e2e `fit.spec.ts` 3·28행, `workspace.css` 107행 `.workstation{overflow:hidden}` |
| 18 | #36:4; UI003_FIT_RESIZE:8 | 승인된 결정 | 고정 라벨은 선택 불가, 입력칸은 선택 가능 | 구현됨 | `workspace.css` 107-108행(user-select none / input·textarea text), `fit.spec.ts` 28행 |
| 19 | #37:4; UI003_MANUAL_VIEWS:9 | 승인된 결정(사용자 정정) | 아래쪽 매뉴얼 패널이 선택한 버튼·패널의 실제 설명을 보여 줌. 미구현은 완료라 하지 않음 | 구현됨 | `manual-panel.tsx`, `manual-data.ts`(항목 16개), e2e `views.spec.ts` 35행, `manual-truth.test.ts` |
| 20 | #37:4 → #38:31 | 승인된 결정(대체 기록) | #37의 "결과에 0~60초 시간 선택"과 "결과에서 분리창 숨김"은 #38이 대체 | 구현됨 | 9·14번과 같음(최신 결정을 따름) |
| 21 | #31:6 | 승인된 결정 | 보기와 분할 비율 기억, 저장소가 손상되면 기본값. Alt+1/2/3, Tab은 캔버스 포커스에서만, 입력·IME 보호 | 구현됨 | `view-preferences.ts` 26·32-43·87행, `App.tsx` 583·609행, e2e `smoke.spec.ts` 118행 |
| 22 | #32:6 | 승인된 결정 | 숫자 ↑↓은 범위의 1/200, Shift는 1/2000, Enter로 확정, Esc로 취소, Undo | 구현됨 | `parameter-step.ts` 12행 `span/(fine?2000:200)`, e2e `smoke.spec.ts` 133행 |
| 23 | #34:6 | 승인된 결정 | 노드 추가·복제(연결은 복제 안 함)·삭제, Undo, 저장 | 구현됨 | `node-tools.tsx`(+`node-tools.test.ts`), e2e `node-tools.spec.ts` |
| 24 | UX_V0:11 | 승인된 결정(사용자 승인 방향) | Inspector 선택 따라가기(Follow) 또는 고정(Pinned) | 구현됨 | `inspector.tsx` 93-102행, e2e `smoke.spec.ts` 49행 |
| 25 | UX_V0:10 | 승인된 결정 | Inspector를 펼치면 수치·Amount·Curve·Offset·Smoothing, 기본값/자동화/모듈레이션과 최종값 구분 | 부분 | `inspector.tsx` 109행 "Curve: 선형 · 모의 고정값 / 곡선 편집은 아직 미구현". 58행: Mapping 노드의 곡선·부드럽게는 외부 연결 쪽에만 있음 |
| 26 | UX_V0:12; prompts_CLAUDE_FIRST_SESSION:7 | 승인된 결정(옛) → #30이 갱신 | 초기에는 Mock AI만, 실제 네트워크 AI 금지 | 구현됨(최신 결정 반영) | #30:4에서 실제 로컬 AI로 갱신됨. `local-ai-error.ts`, 데스크톱 local-models 시험. 최신 결정과 어긋나지 않음 |
| 27 | UX_V0:21-25 | 승인된 결정 | 첫 완성 판정: 실행 명령, Result↔Structure, 노드 편집, 선택→구조 강조, 저장·열기, Undo, Mock 표시 | 구현됨 | e2e `smoke.spec.ts` 3·25·49·89행. Mock 표시는 `plan.ts` 42행 `MOCK_FIXED_NODES`, `inspector.tsx` 102행 "Mock 노드" |
| 28 | UX_V0:19 | 승인된 결정 | 고른 파티클 결과와 그것을 만든 노드를 안정된 ID로 연결 | 구현됨 | `pd03-pick.test.ts` "앞쪽 껍질 입자… 실제 시뮬레이션 번호", `object.ts` |
| 29 | UI003_CONTEXT_AI:5,9 | 사용자 원문(정정) | AI 기본 단위는 의미 있는 기능 묶음(노드·파라미터마다 두지 않음). 범위 밖이면 거절 | 구현됨 | `ai-groups.ts` 7-8행(파티클 count/speed, FM carrier/index), `ai-groups.test.ts` "fails closed…", e2e `smoke.spec.ts` 176행 |
| 30 | UI003_CONTEXT_AI:10 | AI 제안·설계(#33 당시) | 적용 전에는 문서를 바꾸지 않음, 명시적으로 적용·거부 | 어긋남(문서가 낡음) | 지금 코드는 작은 값 변경을 바로 적용함(`ai-apply-policy.ts` 1-14행, e2e `smoke.spec.ts` 150행 "작은 값 변경이라 바로 적용"). 근거는 그 뒤의 사용자 결정(인터뷰 7라운드)이라 코드는 최신 결정에 맞음. UI003_CONTEXT_AI.md는 고쳐지지 않아 옛 내용을 사실처럼 적고 있음 |
| 31 | #35:21; UI003_DOCK_SLOTS:10 | AI 제안·설계(한계 기록) | AI 입력 초안을 앱 종료 뒤에도 보관 | 안 됨(문서에 한계로 적힘) | 문서가 미구현이라고 밝힘. 요구로 승인된 것은 아님 |
| 32 | PROTOTYPE_REVIEW:7,12 | AI 제안·설계(결함 수정) | 늦게 고른 파일이 이김. 오래된 비동기 완료가 덮어쓰지 않음 | 구현됨 | `App.tsx` 311행 `const request = ++loadRequest.current, revision = …` |

### C. 작품 모델·명령·개념 지도

| 번호 | 출처 파일:줄 | 출처 종류 | 요구 | 상태 | 증거/이유 |
|---|---|---|---|---|---|
| 33 | CONCEPT_MAP:4,36 | 운영 규칙(AI 작성) | 문서를 바꾸는 길은 `executeTransaction` 하나뿐(GUI·AI·CLI 공통) | 구현됨(짐작 포함) | `model/commands.ts` 171행. CLI는 `app/tools/cw.ts`. "다른 길이 없다"는 것을 전부 증명하지는 않았음 |
| 34 | CONCEPT_MAP:9-22 | 운영 규칙 | 개념마다 정본이 한 곳(plan, controlAt/traceControl/mapperGain, fmVoices, analyzeExecution, makeUnifiedUndo, structureStores, recovery) | 구현됨 | `loop/plan.ts` 47행, `control-graph.ts` 49·103·134행, `fm.ts` 76행, `execution.ts` 394행, `external-edits.ts` 135행, `td-structure.ts`, `recovery.ts` 13행 |
| 35 | CONCEPT_MAP:29 | AI 제안·설계 | 옛 함수 `fmSettings`·`fmReachesResult`·`resultProducer` 지움 | 구현됨 | 이 이름은 코드에 없음. `fmSettingsFor`만 있음 |
| 36 | CONCEPT_MAP:30,32 | AI 제안·설계 | 바람 MOCK 그림의 고정 이름 센서, TD 전용 저장소 여러 개 — 남음 | 부분(문서와 맞음) | `plan.ts` 42행 MOCK_FIXED_NODES, TD 저장소 4개가 그대로 있음 |
| 37 | T03_1:9-13; #18:6 | 승인된 결정 | schemaVersion2: composition·layout·workspace 나눔, 포트 domain·feedthrough, 순환은 저장 가능 | 구현됨(v3로 발전) | `model/types.ts`, `session.ts`(v3, v2는 열 때 옮김 — CONCEPT_MAP:9), `validate.ts`, e2e `smoke.spec.ts` 301행 v2→v3 |
| 38 | #27:6 | 승인된 결정 | 제안 dryRun·baseRevision·충돌 검사, 검증된 JSON 저장·열기(손상·위험 키 거절), 원본 보호 분기와 값 단위 부분 채택 | 구현됨 | `commands.ts`, `format.ts`, e2e `smoke.spec.ts` 62·74·89행 |
| 39 | #62:7 | AI 제안·설계(결함 수정) | 명령과 파일이 같은 검사(크기·한글 바이트) | 구현됨 | `model/format.ts`, `format.test.ts` |
| 40 | #62:10 | AI 제안·설계 | 답이 없는 외부 실행 취소도 "확인 안 됨"으로 처리 | 구현됨 | `app/external-undo-unknown.test.ts` |
| 41 | #62:11 | AI 제안·설계 | 구조 화면 노드 머리줄은 plan에서(실제 소리 Mapper가 Mock으로 보이던 결함) | 구현됨 | `structure.tsx` 16·77행 |

### D. 창작 루프 PD-03~PD-12 · P6 · 기준 작품

| 번호 | 출처 파일:줄 | 출처 종류 | 요구 | 상태 | 증거/이유 |
|---|---|---|---|---|---|
| 42 | BENCHMARK:18-29; evidence CW-007-008 | AI 제안·설계(마스터 플랜 P0) | 기준 작품 A(바람→Mapper→실제 FM), B(포착→이식) 같은 seed로 회귀 | 구현됨 | `app/fixtures/benchmarks/A-…,B-…,A.baseline.json`, `benchmarks.test.ts` 7/7(이번에 실행), `app/tools/bench-baseline.ts` |
| 43 | BENCHMARK:16 | AI 제안·설계(마스터 플랜) | 마스터 플랜의 "기록된 바람 → 실제 입자 → 실제 FM" | 부분 | 기준 작품의 바람은 아직 MOCK `signal.ts` windAt. 기록 입력 노드는 따로 생김(`loop/recording.ts`, PD-12) — 기준 작품에는 연결 안 됨 |
| 44 | PD03:11-17 | 승인된 결정(CAP-01 정정, 인터뷰 14라운드) | 결과에서 3D 표면·입자를 직접 고르고 원인으로 감. "지금 한 번만"(상태)과 "앞으로의 규칙"(구조)을 나눔 | 구현됨(3D·입자) | `pd03-pick.test.ts` 7개, e2e `artwork.spec.ts` 105행 |
| 45 | PD03:17 | 승인된 결정(마스터 플랜 PD-03) | 소리도 결과에서 직접 고르기 | 안 됨 | 문서에 "없음 — 다음 조각"이라고 적힘 |
| 46 | PD04:11-15 | 승인된 결정(CUT-01/BIND-01) | 고르기 경계와 의존성 자르기를 나눔. 그 순간 상태 담기, 펼쳐 고친 뒤 다시 돌리기 | 구현됨(첫 조각) | `pd04-cut.test.ts` 7개, e2e `artwork.spec.ts` 134행 |
| 47 | PD04:15 | AI 제안·설계 | 잘린 입력을 원래 값의 기록(경계 궤적)으로 구동 | 안 됨 | 문서에 "없음 — 고정 값 또는 0" |
| 48 | PD05:6,11-14 | 승인된 결정(마스터 플랜 PD-05, MAP-01/02) | 조각을 다른 대상·매체에 다시 잇고, 전체 작품을 미리 돌려 본 뒤 채택. Undo 한 번 | 부분 | 같은 작품 안에서 매체를 건너 잇기는 됨(`pd05-assemble.test.ts`, e2e `artwork.spec.ts` 169행). 다른 작품에 잇기, 그림 입력 잇기, 여러 매핑 곡선 나란히 보기는 없음(PD05:16) |
| 49 | PD05:17; PD06:25 | AI 제안·설계(정직 기록) | 담은 상태를 문서에 저장 | 안 됨 | 다시 열면 처음부터 시작한다고 문서가 밝힘 |
| 50 | PD06:5-18 | 승인된 결정(마스터 플랜 PD-06, EXP-01) | 한 작품에서 한 바퀴: 열기 → 원본 보호 B → 고르기 → 뜯기 → 고치기 → 다시 잇기 → A/B 실제 소리 → 저장·다시 열기 | 부분 | e2e `artwork.spec.ts` 208행 PD-06은 있음(헤드리스). 사용자 PC 실기 없음, 로컬 AI가 만든 작품이 아님(PD06:26-27) → 실제 PC 필요: 사용자 GPU에서 W2를 열어 같은 흐름을 따라가며 "결과 계산이 느려요"가 뜨지 않는지, B에서 소리가 바뀌는지 보면 됨 |
| 51 | P6:16-23 | 승인된 결정(DL-058~061) | 분기·병합 상태 경계, 실제 입자만 가져오기, 이을 곳 후보, 매크로와 도구, 사람만 등록, 판 고정 V-C | 구현됨(unit) / 일부 부분 | `p6.test.ts` 7개, `loop/skill.ts` 9·119행 registerSkill(by 'ai' 거절), `bindings.ts`. CW-602 나란히 보기 문구는 시험 없음(P6:18) |
| 52 | PD10:11-17 | 승인된 결정(DL-060/061) | 다른 작품 노드에 모양으로 재바인딩, 고치면 새 판 + 다시 시험, 휴지통·되살리기, AI는 스스로 등록 못 함 | 구현됨 | `pd10-tool.test.ts` 5개, `skill.ts` 34·160-161행, `library.ts` 91행(판 지문이 다르면 초안으로), e2e `node-tools.spec.ts` 210행 |
| 53 | PD10:20 | 승인된 결정(DL-060 Studio D안) | Skill Studio 통합 화면, AI 지침형·코드형 스킬, 판 고정 표시와 업데이트 비교 | 안 됨 | 문서가 "아직 없음"으로 밝힘 |
| 54 | PD12:11-15 | AI 제안·설계(GAP-007) | 받은 값·받은 시각을 그대로 기록하고, 끊긴 곳은 지어내지 않음(등급 표시), 결정적 기록 노드 | 구현됨 | `loop/recording.ts`, `recording.test.ts` 2개, e2e `bridges.spec.ts` 170행 |
| 55 | PD12:19 | 승인된 결정(G4 게이트) | 실제 센서 장치(Web MIDI·Serial·카메라)는 사용자 승인 뒤 | 보류·범위 밖 | 입력원은 Live 값뿐 |
| 56 | #63:11; PD-07 answer/observe | AI 제안·설계 | 식 노드는 자체 식 언어(자바스크립트 실행 아님), AI가 쓴 법칙이 실제 소리로 | 구현됨 | `model/expr.ts` 1-11행(eval·new Function 없음 — 전체 grep으로 확인), `loop/expr-voice.ts` 130행, fixture `W3-ai-chaos-voice.v3.json`. 임의 코드 노드는 CODE-NODE-Q 승인 대기 |

### E. 외부 연결·데스크톱·안전

| 번호 | 출처 파일:줄 | 출처 종류 | 요구 | 상태 | 증거/이유 |
|---|---|---|---|---|---|
| 57 | #29:6,20-22 | 승인된 결정 | Windows 독립 실행: 공식 Electron 45.2.1, SHA256 확인, sandbox·contextIsolation·Node 차단, 외부 창·이동·권한 막기 | 구현됨 / 실제 PC 필요 | `desktop/main.cjs` 45·62·66·68·222-224행, `tools/package-windows.sh` 15·54행. 실제 EXE는 Windows에서 확인해야 함 |
| 58 | TRUST_BOUNDARY:7 | AI 제안·설계(사실 표) | CSP connect-src 'none' | 구현됨 | `tools/package-windows.sh` 41행 |
| 59 | TRUST_BOUNDARY:8 | AI 제안·설계 | IPC는 신뢰된 프레임에서 온 것만, 모양 검사 | 구현됨 | `main.cjs` 74행 assertTrustedFrame, `desktop/trust.test.cjs`. 이름 개수(문서는 20개)는 지금 다를 수 있음 — 세지 않음 |
| 60 | #30:8; TRUST_BOUNDARY:11 | 승인된 결정 | Max/TD/Blender는 127.0.0.1에만 붙음 | 구현됨 | `connections.cjs` 917행 loopback이 아니면 끊음, `blender_bridge.py` 49행, `touchdesigner_setup.py` 57행 |
| 61 | TRUST_BOUNDARY:15-18; #62:20-21 | 승인된 결정("전부 허용할게" 2026-11-07) | PORT-TOKEN-Q: 켤 때마다 비밀 값을 만들고, 틀린 연결은 받지 않으며 기존 연결도 끊지 않음 | 구현됨 / 실제 PC 필요 | `desktop/link-token.cjs`, `connections.cjs` 833-856·938-945행(인사를 기다리는 동안 지금 연결에 손대지 않음), TD·Blender 스크립트에서 읽음(`blender_bridge.py`, `touchdesigner_setup.py`). TRUST_BOUNDARY_CW207.md는 아직 "열린 위험"이라고 적힌 옛 상태(문서가 낡음). 실제 TD·Blender에서 인사가 맞는지 확인 필요 |
| 62 | #62:20-21 | 승인된 결정 | LIB-STORE-Q: 라이브러리를 사용자 폴더의 파일로, 원자적 쓰기 | 구현됨 | `desktop/library-store.cjs` 1-5행, `library-store.test.cjs` |
| 63 | #30:8 | 승인된 결정 | UDP 전송 성공을 상대 수신 확인으로 보고하지 않음. 외부 효과가 앱 Undo만으로 복구된다고 하지 않음 | 구현됨(짐작 포함) | 외부 실행 취소는 프로그램이 적용했다고 답한 것만 기록함(CONCEPT_MAP:12, `external-history.ts`, `external-undo-unknown.test.ts`) |
| 64 | #30:8 | 승인된 결정 | 외부 프로그램은 사용자 작품이 아니라 전용 시험 파일을 씀 | 구현됨 | `integrations/creative_workstation.toe`, `creative_workstation.maxpat` |
| 65 | CLAUDE.md:14-18 | 사용자 원문(2026-11-08) | PC 앱 조작은 Vercel Labs agent-desktop을 먼저 쓰고, 화면 클릭식은 그다음 | 운영 규칙 — 보류·범위 밖 | 운영 규칙이라 제품 코드와 관계없음. 이번 감사는 PC 도구를 쓰지 않음 |
| 66 | CLAUDE.md:5 | 사용자 원문(READ-STAGE-01) | 작업 전에 철학·결정 전문을 먼저 읽고, 단계마다 원문 전문을 읽음 | 운영 규칙 | PD 문서마다 "읽은 원문" 절이 있음(PD03:5, PD04:5 등). 실제로 전문을 읽었는지는 코드로 판정할 수 없음 |

### F. 개발 운영·러너·비용

| 번호 | 출처 파일:줄 | 출처 종류 | 요구 | 상태 | 증거/이유 |
|---|---|---|---|---|---|
| 67 | #06:16-21,41-43 | 운영 규칙(검토 권고, 사용자 승인 아님) | 러너 bwrap: 실패하면 닫힘, 비격리 fallback 금지, `claude -p` 실호출·폴링·서비스 금지 | 구현됨(check 단계만) | `tools/claude-runner/runner.mjs` 2·8행 "--once disabled pending Claude isolation approval", `isolation.mjs` |
| 68 | PR8_REVIEW:13-17 | AI 제안·설계(결함 수정) | 끊어진 PAUSE 심볼릭 링크, 빈 PAUSE 문자열, chmod 000 정리 | 구현됨 | `isolation.mjs` 3·15·64·113행(lstat, INVALID_PAUSE_PATH) |
| 69 | OPERATING_HANDOFF:25-29; #15:4 | 사용자 원문 | "Sonnet 기본으로 Issue #13 제한적 운영 승인": 작업당 3회 × 5분, 자동 재시도 없음, codex/* 브랜치에만 push | 구현됨 | `pro-provider.mjs` 6행 `MODEL='claude-sonnet-5-5'`, 86·93행 safe-mode·도구 없음·MODEL_MISMATCH |
| 70 | OPUS_DEMO_HANDOFF:5,10; AGENTS "Opus 최소 Medium" | 사용자 원문 | "모델은 오퍼스 사용해서 만들어". pro-provider는 Sonnet이니 그대로 돌리고 Opus라고 보고하지 말 것 | 부분(주의) | 러너 상수는 여전히 Sonnet(`pro-provider.mjs` 6행). 문서 경고와는 맞지만, 러너 경로로는 Opus 요구를 만족할 수 없음 |
| 71 | OPUS_DEMO_HANDOFF:14 | 승인된 결정("프로젝트 한정 설치 승인") | Immer 11.2.9, fast-check 4.10.2, pure-rand 8.4.2만 추가 | 실제 확인 안 함(짐작) | package.json 버전은 이번에 확인하지 않음 |
| 72 | session-start-prompt:36-40; OPERATING_HANDOFF:16 | 운영 규칙(사용자 요청 작성) | 비용·설치·sudo·인증정보 복사·상시 서비스·main 병합은 명시 승인. 실제와 Mock을 항상 구분 | 운영 규칙 | 코드로 판정하지 않음. 실제/MOCK 구분은 `plan.ts` executors('mock-visual' 등)로 표시됨 |
| 73 | EVIDENCE_PACKET:6-16; #62:14 | AI 제안·설계(마스터 플랜 §3) | 증거 패킷 기계 검사(SHA·후손·file_diff 일치·등급 이름·비밀 경로) | 구현됨 | `app/tools/evidence.ts`, `evidence.test.ts` |
| 74 | GITHUB_PR_CODE_REVIEW_INDEX:73-75 | 운영 규칙 | PR inline 리뷰 댓글은 0건. 병합 안 된 코드와 main 구현을 혼동하지 않음 | 운영 규칙 | 기록 사실. 이번 코드는 병합 안 된 브랜치(claude/pd-00-02-first-artwork) |
| 75 | SETUP_WINDOWS_WSL2:45,69 | 운영 규칙 | .env·인증정보·사용자 작품 커밋 금지, API 환경변수 과금 주의 | 운영 규칙 | 판정 안 함 |

### G. 설계만 있음 (DOMINO-001~010, CORE, 열린 창작 6가지, AI-PRO-01, EPL)

| 번호 | 출처 파일:줄 | 출처 종류 | 요구 | 상태 | 증거/이유 |
|---|---|---|---|---|---|
| 76 | DOMINO_001~010 요약 각 상태 줄(예: 001:7, 009:4, 010:4); #55·#56·#57 | AI 제안·설계(PROVISIONAL, 운영 방식만 #51:17에서 승인) | Intent Anchor, 시연→도구, 매체 간 의미 이식, 반사실, 역발명, 가능성 공간, 변형 연주, 시간 다중성, 시간 엮기, 정체성 렌즈 | 보류·범위 밖 | 모두 문서에 NOT IMPLEMENTED로 적힘. 일부 조각(역발명 후보 `loop/inverse.ts`, 도구화 `skill.ts`, 반사실 A/B `branch-compare.ts`)이 코드에 있지만 DOMINO 설계 전체는 아님 |
| 77 | CORE_SUMMARY:21 | AI 제안·설계 | 첫 검증 순서: 실제 바람/기록 → 실제 입자 → 실제 소리 → 직접 조작 → Undo → AI가 작은 DSP 관계 구현 → Skill 재사용 | 부분 | 각 단계의 부품은 있음(recording.ts, particles.ts, fm/expr-voice, W3 AI 식 소리, skill.ts). 한 흐름으로 이어진 시험은 PD-06이 가장 가깝고, 기록 입력과 Skill 재사용 단계는 그 흐름에 없음 |
| 78 | OPEN_ENDED_SUMMARY:24 | AI 제안·설계(미승인) | 첫 실험: AI가 새 상태 규칙을 실제 오디오로 → 편집 → 분기 → 실제 TD/Blender 장면에 이식(MOCK 아님) → 스킬화 | 부분 / 실제 PC 필요 | 앞의 반(W3 AI 식 소리, 편집, 분기)은 있음. 실제 TD/Blender에 관계를 이식했는지는 이 조각만으로 확인 못 함 |
| 79 | #66:9-21 | AI 제안·설계(PR 닫힘, #61로 옮김) | 외부 프로젝트 원리 분석(EPL) | 보류·범위 밖 | 미구현으로 적힘. `loop/max-to-expr.ts`가 Max→식 변환 조각으로 보임(짐작) |
| 80 | #53:5 | 사용자 원문(2026-11-06 원칙) | 구체 조작·성능 결정은 실제로 적용·측정할 수 있는 단계에서. 이미 확정된 것은 다시 묻지 않음 | 운영 규칙 | 코드와 관계없음 |
| 81 | #51:17 | 승인된 결정 | 자율 도미노 기획 방식은 승인, 창작 의미·원본·안전·비용·main 병합은 계속 사람 승인 | 운영 규칙 | 코드와 관계없음 |
| 82 | AI_PRO_01_INDEX:20; #48:16-18 | 운영 규칙 | USER-APPROVED/PROPOSED/IMPLEMENTED/STUB-TESTED/REAL-APP-VERIFIED를 섞지 않음. TDMCP는 재배포 제한이라 무단 제품화 금지 | 구현됨(짐작) | `mcp-hub.cjs`, `integrations/mcp_hub.py`가 있음. TDMCP 소스를 포함했는지는 확인하지 않음 |

## 3. 상태별 개수 (82개)

- 구현됨(일부 "짐작 포함"·"실제 PC 필요" 겸함): 50
- 부분: 14
- 안 됨: 6
- 어긋남: 1(문서가 낡은 경우. 코드는 최신 결정에 맞음)
- 보류·범위 밖: 6
- 운영 규칙(코드로 판정 안 함): 5
- 실제 확인 안 함: 1(Immer 버전)
- "실제 PC 필요"를 겸하는 항목: 57, 61, 50, 78

## 4. 가장 중요한 문제 (사용자 원문·승인된 결정 중 어긋남/안 됨/부분, 심각한 순)

1. **PD-06 한 바퀴가 실제 PC에서 확인되지 않음, 로컬 AI 작품도 아님** — PD06:26-27. 앞 단계를 이은 유일한 통합 증거가 헤드리스 e2e뿐임(부분, 실제 PC 필요).
2. **PD-05: 다른 작품에 다시 잇기, 여러 매핑 방식 비교가 없음. 담은 상태를 문서에 저장하지 않음** — PD05:16-17, PD06:25. 마스터 플랜 PD-05의 "전체 작품·Undo·저장·다시 열기"에서 상태 보존이 빠짐(부분/안 됨).
3. **소리를 결과에서 직접 고르기가 없음(PD-03), 잘린 입력의 경계 궤적이 없음(PD-04)** — PD03:17, PD04:15. 매체 동등 원칙에서 소리만 결과 직접 조작이 빠짐(안 됨).
4. **Inspector의 Curve/Offset/Smoothing·모듈레이션 구분이 미구현** — UX_V0:10 대비 `inspector.tsx` 109행 "곡선 편집은 아직 미구현"(부분).
5. **문서가 코드와 다름**: (a) UI003_CONTEXT_AI.md:10 "적용 전 문서 불변"인데 코드는 최신 사용자 결정대로 작은 값을 바로 적용함(`ai-apply-policy.ts`). (b) TRUST_BOUNDARY_CW207.md:11은 포트 가로채기를 "열린 위험"이라 적었지만 PORT-TOKEN이 이미 구현됨(`link-token.cjs`, `connections.cjs` 938행). 정본 문서를 갱신해야 함. 그 밖에 Skill Studio 화면이 없음(PD10:20, 안 됨), 러너 모델 상수가 Sonnet이라 Opus 요구와 다름(`pro-provider.mjs` 6행, 주의).
