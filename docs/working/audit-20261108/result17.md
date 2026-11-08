# 조각 17 — GitHub 전수 검증 결과 (읽기 전용 감사)

코드 기준: `/home/claude/cw-dev` 브랜치 `claude/pd-00-02-first-artwork`, HEAD `1677c27`. 저장소는 수정하지 않았음(`git status` 깨끗). 실행한 시험은 단일 파일 `app/src/loop/pd02-ai.test.ts` 하나(12개 통과).

## 읽은 파일 (25개, 전부 처음부터 끝까지)

| # | 파일 | 줄 수 |
|---|---|---|
| 1 | corpus-head/docs_archive_12_외부도구_대체_AI우선_자체엔진_비상계획.md | 82 |
| 2 | corpus-head/docs_archive_19_변경적용시점_공통시간축_교차매체_동기화_UX_연구.md | 76 |
| 3 | corpus-head/docs_archive_22_프로젝트_목적_예술적방향_개발판단기준_리마인드.md | 83 |
| 4 | corpus-head/docs_archive_13_ArtCraft식_AI기반_독립재구현_주전략.md | 80 |
| 5 | corpus/46.md (Issue #46 AI-PRO-01) | 83 |
| 6 | corpus-head/docs_working_PLAN_20261103.md | 100 |
| 7 | corpus-head/docs_archive_16_스마트_매체간_연결_단위_시간_변환_UX_연구.md | 80 |
| 8 | corpus-docs/docs_master-execution-plan-20261106__GITHUB_PR_COMMENT_INDEX_20261107.md | 97 |
| 9 | corpus-head/docs_research_R-UI001-T03-command-undo.md | 51 |
| 10 | corpus-head/docs_archive_17_다중_파라미터_모듈레이션_자동화_AI수정_합성정책_연구.md | 66 |
| 11 | corpus/65.md (PR #65 PD-00~05) | 103 |
| 12 | corpus-docs/docs_ai-pro-01-complete-record-20261104__AI_PRO_01_DISCUSSION_HISTORY_20261104.md | 66 |
| 13 | corpus-docs/dm9__DOCUMENT_STORAGE_TYPES_20261106.md | 84 |
| 14 | corpus-docs/docs_master-execution-plan-20261106__CLAUDE_FULL_PRODUCT_HANDOFF_20261107.md | 49 |
| 15 | corpus-docs/docs_ai-pro-01-complete-record-20261104__AI_PRO_01_REPO_GAP_HANDOFF_20261104.md | 76 |
| 16 | corpus/47.md (Issue #47 시각 디자인) | 56 |
| 17 | corpus-docs/dm9__DOMINO_004_COUNTERFACTUAL_CREATIVE_INTERACTION_20261106.md | 80 |
| 18 | corpus-head/docs_archive_27_Laya_Jev_비LLM_전문AI_협업_창작_아키텍처_연구.md | 72 |
| 19 | corpus-head/docs_working_PD02_REAL_AI_MAKING.md | 56 |
| 20 | corpus-head/docs_archive_10_실험결과_부분채택_충돌해결_UX_연구.md | 68 |
| 21 | corpus/13.md (Issue #13 운영 권한) | 49 |
| 22 | corpus-head/docs_working_UCR_DESIGN_01.md | 59 |
| 23 | corpus-head/docs_working_PD00_PD01_FIRST_ARTWORK.md | 58 |
| 24 | corpus-head/docs_archive_28_Laya_우선_전문AI_후보_창작모델_포트폴리오.md | 49 |
| 25 | corpus-head/docs_working_evidence_PD-02_repair-note-1.txt | 3 |
| | **합계** | **1726** |

파일 이름 줄임: A12/A13/A16/A17/A19/A22/A27/A28/A10 = archive 문서, T03 = R-UI001-T03, PLAN = PLAN_20261103, UCR = UCR_DESIGN_01, PD00 = PD00_PD01, PD02 = PD02_REAL_AI_MAKING, HO = CLAUDE_FULL_PRODUCT_HANDOFF, GAP = AI_PRO_01_REPO_GAP_HANDOFF, HIST = AI_PRO_01_DISCUSSION_HISTORY, DST = DOCUMENT_STORAGE_TYPES, D004 = DOMINO_004, PRIDX = GITHUB_PR_COMMENT_INDEX.

## 항목 표

| 번호 | 출처 파일:줄 | 출처 종류 | 요구(짧은 인용+요지) | 상태 | 증거/이유 |
|---|---|---|---|---|---|
| 1 | A13:4-13,66; A22:33; A12:78-82 | 승인된 결정(DL-065) | "아트크래프트처럼 아예 복제를 해버리자" — Max/TD형 핵심 기능을 AI로 자체 독립 재구현하는 것이 주 전략, 외부 연동은 보조 | 부분 | 자체 엔진 조각 있음: `loop/particles.ts`, `loop/form3d.ts`(3D 표면), `loop/fm.ts`+Web Audio, `loop/expr-voice.ts`(AudioWorklet 식 소리), `model/execution.ts`(그래프 실행 판정). 그러나 전부 브라우저 메인 스레드/Web Audio 수준이고 네이티브 RT 오디오·GPU 그래프 없음. 최근 커밋(`1677c27`,`c439f6e` BACKGROUND-BUILD-01)은 외부 Max/TD MCP로 "뒤에서 짓기"에 집중 — 주/보조 비중이 문서와 반대로 기울었는지는 사용자 판단 필요 |
| 2 | A12:9; A13:11,68 | 승인된 결정 | "소스/바이너리/브랜드…가져오거나…역공학한다는 의미가 아니다" — clean-room, 라이선스 준수 | 구현됨(확인 범위) | TDMCP는 저장소에 포함 안 됨(`git ls-files`에 .tox/TDMCP 파일 없음). `integrations/touchdesigner_setup.py:398-401` 사용자 Documents의 TDMCP.tox를 불러올 뿐. Max 규칙은 `loop/max-to-expr.ts`로 우리 식으로 변환. 기타 OSS 코드 복사 여부는 전수 확인 안 함 |
| 3 | A12:73-75 | 승인된 결정(ALT-01) | "API/CLI 깊은 조작과 보존성/성능을 우선 평가" ; 미승인: 즉시 전체 엔진·스택·포크 | 보류·범위 밖 | 계획 문서 성격. 스택 확정 없음은 PD00:44 ASSUMPTION(WebGL2는 실행기 하나)로 지켜짐 |
| 4 | A13:44; A12:42; A27:43,64; A28:40; D004:41 | AI 제안·설계(원칙 다수 반복) | "RT 오디오 콜백에서 임의 컴파일·블로킹 네트워크·메모리 할당 금지", AI 추론을 오디오 콜백에서 호출 금지 | 구현됨 | `loop/expr-voice.ts:130-131,158` AudioWorklet 안 식 트리 해석, eval·네트워크·파일 없음. AI 호출은 `desktop/connections.cjs`(메인 프로세스)에서만. 메모리 할당 여부는 미확인(짐작) |
| 5 | A13:40; A22:29; A16:63; HIST:45 | 승인된 원칙(A22 3절) | "GUI와 CLI/API/스킬이 동일한 원본에 접근" | 구현됨 | `app/tools/cw.ts:30` check/plan/describe/apply/propose/capabilities; `tools/cw.test.ts:20-22` "plan --json은 앱 안의 plan()과 똑같다"; `cw.ts:95` dry run |
| 6 | A22:22; HIST:60; AGENTS | 승인된 결정 | "음악이 먼저이고 영상이 반응하는 구조를 강제하지 않는다" — 매체 동등 | 구현됨 | `loop/artwork.ts:39` 작품 1에서 3D 출렁임 → 발진기 결합(3D가 원인), `loop/plan.ts:22` 실행자 기준 분류(매체 위계 없음). e2e `artwork.spec.ts:25` |
| 7 | A22:23; A27:34,61; A28:40; #46:27; D004:71 | 승인된 결정 | "사용자 취향/대중성/완성도 점수에 종속되지 않는 급진적 자유 실험" — AI 미적 점수·자동 수렴 금지 | 구현됨 | `loop/ai-observe.ts:5` "취향·점수 없음", `loop/branch-compare.ts:7,18` "점수·순위·추천 없음" |
| 8 | A22:9,25; HIST:62 | 승인된 결정 | "AI 없이도 디테일을 직접 편집할 수 있어야" | 구현됨 | 사람이 AI가 쓴 식 수정: `pd02-ai.test.ts:95` `node.code.set` origin 'user'(이번에 실행, 통과). Inspector 값 편집, 실행 취소. 사람의 실제 조작 확인은 PD02:28대로 unit 경로 |
| 9 | A22:28; PLAN:62 | 승인된 결정(인터뷰 7라운드) | "허용 범위 내 저위험 자동 실행, 필요 시 격리·승인" — 작은 건 바로·구조는 승인·실험 중 바로 | 구현됨 | `loop/ai-apply-policy.ts:1-20` situational/always-review/always-apply, SMALL_MAX_OPS=8, 구조는 review |
| 10 | A22:27; A12:45-52 | 승인된 결정(DL-070 계열) | "실제 센서→소리/빛 반응과 매체 간 출력 시각차를 측정·조절" | 부분 / 실제 PC 필요 | 단위 계측만: `fast-path.test.ts:16` p95 측정, `loop/frame-times.ts`. 물리 출력(loopback·photodiode) 측정 없음 — `shadow.ts` 주석도 "xrun 측정은 하지 않는다"라고 밝힘 |
| 11 | A22:53-70; A13:55 | AI 제안·설계 | 시연 A/B/C, 기존 도구+AI 조합과 같은 과제 비교, "코드량·스타는 지표 아님" | 안 됨(보류) | 비교 시험 코드·결과 없음. PLAN:87도 D2 미착수로 분류 |
| 12 | A19:75; A19:41-49 | 승인된 결정(DL-069 TIME-01 D+E) | "여러 매체의 교체/사건을 같은 목표 발표 시각에 조정" — 적용 시점 선택(즉시/경계/작품 시점/검토), late policy | 부분 | `loop/shadow.ts:1-17` prepare→arm→commit, defer/cancel/asap, 시각 기록 — 그러나 **앱 어디에서도 import 안 됨**(`grep` 결과 `shadow.test.ts`만). 사용자가 쓰는 화면에는 적용 시점 선택이 없음 |
| 13 | A19:7; A17:66; T03:7 | 승인된 결정(DL-068 RT-01 D) | "실시간 경량 parameter fast path + 구조·코드 변경 shadow graph compile/validate…안전 경계에서 반영" | 부분 | fast path(제스처 미리보기)는 앱에 연결: `model/history.ts` beginGesture/commitGesture/cancelGesture, `fast-path.test.ts`. shadow 경로는 위 12처럼 앱에 미연결. 샘플 정확 아님(shadow.ts:15-16 정직 표기) |
| 14 | A19:38 | AI 제안·설계 | "Actual time 없이 단순 schedule을 성공이라 선언하면 안 됨" | 부분 | `shadow.ts:12` "준비됨 ≠ 적용됨", 시계 이름과 시각 기록 — 단위 시험만 |
| 15 | A16:79; A16:25-29,60-62 | 승인된 결정(DL-066 AUTO-01 C+D+E) | "C 안전 자동 + D AI 후보 매핑 + E 재사용" — exact/safe/creative/incompatible 분류 | 부분 | C: `model/units.ts:1-15` 같은 차원은 자동 변환, 다른 차원·비선형은 Mapping 없이 안 이음. D(AI가 모호한 매핑 2~3안 제안)·E(변환 조합 저장·재사용)는 코드에서 찾지 못함(`grep` DL-066/AUTO-01 없음) |
| 16 | A17:65; A17:29,39,47 | 승인된 결정(DL-067) | "C의 의미별 간결한 파라미터 레이어 UI와 D의 고급 타입화 합성 그래프 편집 결합" — base/자동화/모듈레이션/현재값 표시 | 부분(레이어 UI는 안 됨) | `model/types.ts:82-83` "base 값. 모듈레이션/최종값 계산은 이후 Task에서 추가한다". 합성은 포트 결합 정책 3종뿐(`types.ts:29` control-sum/event-merge/audio-sum). 자동화(absolute) 레이어·`[base][현재][자동화·실시간 수]` 표시 없음(`grep automation` 결과 없음) |
| 17 | A17:29; T03:12 | AI 제안·설계(DL-067과 함께) | "AI는 값 소스가 아니라 변경의 provenance" | 구현됨 | 거래(transaction)에 `origin` 기록(`pd02-ai.test.ts:95` origin:'user'), 실행 취소 기록 라벨 |
| 18 | A10:66; A10:40-43 | 승인된 결정(DL-063 UX-07 E) | "선택한 변경의 필수 의존성·선택 영향 검토, 충돌 시 AI가 격리 분기에서 보정안" | 구현됨 | `loop/merge.ts:172-173` 필수 의존성 표시, 몰래 넣지 않음; `app/merge-ui.tsx:45-50,105` 원래 복사본에서 AI 보정안 → 새 버전(planWithRepair 최대 3번). 적용 직전 revision 재검사는 shadow/commit 경로에서만 확인(짐작) |
| 19 | A10:7 | 승인된 결정(DL-062) | "갤러리→매체별 집중 비교(음향 A/B·영상 동기 분할·시간 구간)→구조 Diff→선택 채택" | 부분 | 소리 A/B `app/version-tree.tsx:22`, 버전 나란히 재기 `branch-compare.ts`, 고른 것만 원래로(PD-09). 영상 동기 분할 비교·시간 구간 선택 비교는 찾지 못함 |
| 20 | A10:67 | 승인된 결정 | 외부 앱(VST3 내부, Live Set, TD 비노출 데이터) 자동 부분 병합 보장 불가 — 어댑터 노출 범위만 | 구현됨(경계 지킴) | UCR:57 합치기는 잇기 단위만, `app/external-undo-unknown.test.ts` 외부 결과 불명 시 "확인 안 됨" |
| 21 | T03:42,46; T03:26-28 | 승인된 결정(DL-057, T03 채택 C) | "의미 명령 + 자동 역패치(Immer) + 트랜잭션", 명시적 제스처 시작/갱신/확정/취소, 선택은 undo 대상 아님(메타) | 구현됨 | `model/commands.ts` produceWithPatches, `model/history.ts:45-46,67-68` selectionBefore/After 메타, `history.test.ts:254-302` 제스처 시험 |
| 22 | T03:11,33 | 승인된 결정(ARCHIVE 14 원칙) | "동일 시각 0-delay 순환은…명시적 상태·Delay" 필요, 포트 간 즉시 의존 루프 판정 | 구현됨 | `model/execution.ts:28-44` zero-delay-cycle, invalid-delay, delay-unit-mismatch, feedthrough 기반 판정 |
| 23 | UCR:26-31 | AI 제안·설계(1단계, 승인 불요로 분류) | `plan(project)`로 그래프+외부 잇기를 하나의 인과 그래프, CLI 같은 함수 | 구현됨 | `loop/plan.ts:22,87-90`, `tools/cw.test.ts:20-22` |
| 24 | UCR:4,42,51-59 | 승인된 결정(UCR-FORMAT-Q 2026-11-05) | "저장 형식 v3, 외부 잇기를 그래프 노드로" — 옛 v2는 열 때 옮기고 원본 파일은 덮지 않음 | 구현됨 | `model/format.ts:286-328` v2/v3 읽기·v3로 옮김, `model/links.ts:15-21,51` linksOf = mapping 노드에서 읽음, `format.test.ts:21` golden 글자까지 비교 |
| 25 | UCR:33 | 승인된 결정(VISUAL-01/A6) | "Windows 실제 TD 확인 뒤 MOCK 자체를 지움" | 부분 / 실제 PC 필요 | `plan.ts:22` 실행자 'mock-visual' 여전히 있음, PD00:55 "MOCK 큐브·입자 예제는 그대로". Windows TD 확인 완료 후 지우기로 했는데 지웠는지 판단하려면 실제 TD 확인 기록이 필요 |
| 26 | PD00:18-23; #65:8 | AI 제안·설계(마스터 플랜 PD-00) | 작품 1: 바람→입자→3D→발진기→소리 한 그래프, fixture와 코드 글자까지 같음, `?start=work1` | 구현됨 | `loop/artwork.ts:30-39` FIRST_ARTWORK_TARGETS·firstArtworkProject, `app/fixtures/benchmarks/W1-first-artwork.v3.json`, `App.tsx:94-95,355`, e2e `artwork.spec.ts:61`. 바람은 MOCK(정직 표기) |
| 27 | PD00:25-36; #65:15 | AI 제안·설계(PD-01) | Result에 실제 상태 있는 3D 형태, 구조 수정→픽셀 변화→Undo | 부분 | `loop/form3d.ts:26-110`, `app/form-render.ts:4-5,15,47` WebGL2(없으면 2D), e2e `artwork.spec.ts:25,44`. GPU 계산 없음(CPU), 3D 파일 내보내기 없음. #65:15 "작품 1 실제 GPU 렌더링" 사용자 PC 확인 기록 있음 |
| 28 | PD02:17-20,33-34; repair-note-1:1-3 | AI 제안·설계(PD-02 완료 조건) | AI가 노드 목록 밖 새 계산 법칙(식) 작성, 돌려 보고 고침(최대 3번), CLI describe/propose, 작품 W2 | 구현됨 | `loop/ai-plan.ts:81-82` code 단계, `loop/ai-observe.ts`, `merge-ui.tsx:50` planWithRepair(...,3), `tools/cw.ts:8-9,62-67`, `fixtures/benchmarks/W2-ai-fire-law.v3.json`, `docs/working/evidence/PD-02/` answer-1~3·observe-1~3·repair-note·png 실재. `pd02-ai.test.ts` 12/12 통과(이번 실행) |
| 29 | PD02:35,48-56; #65:16 | 사용자 결정 대기 기록 | 앱 안 AI 패널에서 실제 모델로 작품 만들기 | 부분 / 실제 PC 필요 | 코드 경로 있음(`App.tsx:630` onAINew, `desktop/connections.cjs` askLocalAIPlan). 문서상 실제 qwen3:4b 4판은 "새 법칙을 끝내 바르게 잇지 못함". e2e `artwork.spec.ts:69`는 "모델 답은 가짜"라고 정직 표기. 큰 모델 선택은 사용자 결정 대기 |
| 30 | PD02:56 | 사용자 원문(UIR-052 인용) | "내 컴퓨터 AI와 인터넷 AI 둘 다, 사용자가 선택" | 부분 | 로컬 Ollama + 구독 CLI(Claude Code·Codex) `desktop/connections.cjs:162`, 이름 따라감 `app/ai-name.ts:7-11`. PLAN:84의 "비싼 요청 확인·남은 사용량 표시"는 찾지 못함 |
| 31 | PD02:37; #65:42 | 사용자 결정 대기(CODE-NODE-Q) | 임의 코드(JS·GLSL)는 사용자 결정 전 넣지 않음 | 구현됨(지켜짐) | `model/expr.ts:2` eval·new Function 없음, `src/` 전체 grep에서 eval(/new Function 실행 코드 없음 |
| 32 | #65:42 | AI 제안·설계(PD-07) | 식 소리 노드 — 소리 스레드에서 샘플마다 계산, 식 숫자 고치면 실제 소리 변화·Undo | 구현됨 | `loop/expr-voice.ts:12,130-158` CwExprVoice AudioWorkletProcessor, `expr-voice.test.ts` |
| 33 | #65:52 | AI 제안·설계(PD-08) | 단자 종류 state — 입자 이웃 그래프→발진기 결합(Kuramoto) | 구현됨 | `model/types.ts:16-17` PortDomain 'state', `loop/oscillators.ts:2,26,55`, `pd08-relation.test.ts` |
| 34 | HO:16; #65:66-68,91 | 사용자 원문("긴급 추가…PD-08A…반드시 실행") | Live MIDI/Clip/Arrangement/Parameter 양방향을 조기 사용 가능 상태로, Max 연동 | 부분 / 실제 PC 필요 | 코드: `integrations/live-max/cw_live.js:190` Arrangement 겹치면 거절, `app/transport-follow.ts:2` Live 위치 따라가기(Link 아님), `loop/live-clip.ts`·`groove.ts`·`live-input.ts`, `loop/max-to-expr.ts`, `cw_max_patch.js`. #65:72,94 "실제 Live·Max에서는 아직 확인 안 됨" — 보면 될 것: Live에 새 CW Bridge 장치 넣고 클립 읽기/새 클립/값 받기, Max 새 패치 창 |
| 35 | #65:69,88 | AI 제안·설계(PD-09) | 세 생성법 비교, 같은 시계, 점수 없음, 고른 것만 원래로, 막힌 구조도 이유와 남김 | 구현됨 | `branch-compare.ts:7,18`, `pd09-branch.test.ts`, `merge.ts:172` |
| 36 | #65:22 | AI 기록(정직) | "결과에서 소리 직접 고르기 없음 · 경계 궤적 없음" | 안 됨 | 문서 스스로 없다고 기록. HO:3 사용자 지시(실제 요소 선택→뜯기)의 소리 매체 쪽 공백 |
| 37 | HO:3,35-37,44 | 사용자 원문 | "AI를 넣고, Result 탭에 하나의 완성된 작품…선택→뜯기→해체·변형→다른 매체/작품에 재조립→실제 결과 확인" | 부분 | e2e로 이어짐: `artwork.spec.ts:105`(PD-03 고르기), `:134`(PD-04 뜯기·조각 작업대), `:169`(PD-05 3D 법칙 → 소리 변조). 단, AI 생성은 앱 안 실제 모델로는 실패(29), 바람 MOCK, 소리 고르기 없음(36), Windows 사용자 확인은 일부만(#65:15) |
| 38 | HO:43-44 | 사용자 원문 | "Mock 시각 / 가짜 LLM 답 / JSON schema 테스트 / CI green = 제품 완료 아님" | 구현됨(정직 표기 지켜짐) | `artwork.spec.ts:69` 제목에 "모델 답은 가짜 — 실제 모델 아님", PD02:4 PARTIAL 판정, `ai-name`/`capture.ts:63` "실제 AI 아님" 표기 |
| 39 | HO:45; #47:24,51 | 승인된 결정 | "Result 상시 재생 타임라인 복원 금지", 재생 버튼 추가 금지 | 구현됨(지켜짐) | `result-stage.tsx`·`App.tsx`·`control-bar.tsx`에서 timeline/타임라인/재생 버튼 grep 결과 없음 |
| 40 | #47:7,49; HO:20 | 승인된 결정 | "UI 배치·정보 구조·동작 시스템은 유지, 시각 디자인은 전부 교체" — 22장 원본 기반, Windows before/after 제출 | 부분 / 실제 PC 필요 | `docs/working/DESIGN_SYSTEM_V1.md:1-25`(E1 사용자 답·22장 원리), `docs/working/design-e4/*.png` 시안 스크린샷. "확연히 달라진 전체 시각 언어 + 실제 Windows before/after"(#47:31) 완료 증거는 이 조각에서 확인 못함 |
| 41 | #47:50 | 승인된 결정(NOT APPROVED 기록) | 특정 폰트·네온 팔레트·노브 모양 미승인, 22장 = 디자인 승인 아님 | 보류·범위 밖 | 디자인 v1은 "첫 판, 최종 수치 확정 아님"(DESIGN_SYSTEM_V1:3) |
| 42 | HO:5 | 승인된 방향(EPL-01) | 외부 Max/TD/Blender 프로젝트의 생성 원리를 조사·통제 실험으로 확인해 Knowledge/Fragment/Skill로 축적, 역추론을 사실로 단정 금지 | 부분(짐작) | 관련 조각: `max-to-expr.ts`(Max 규칙 이식), `td-structure.ts`. 통제 실험·원리 축적 저장소는 찾지 못함 |
| 43 | HO:14 | 사용자 확정 변경(2026-11-07) | "Blender MCP는 계획에 반드시 포함", AI MCP 편집과 RT OSC/M4L/MIDI/PCM 구별 | 부분 | `desktop/mcp-hub.cjs:11-19` BUILDS에 Blender/TD/Max 대상 있음 — 단 "세계수(시험)" 고정 스크립트 3개뿐. MCP(편집)와 OSC 다리(실시간)는 별도 파일로 나뉨(`mcp_hub.py` vs `blender_bridge.py`·`max_receiver.js`) |
| 44 | HO:14; #65:74,96 | 운영 규칙(비용 게이트) | Tripo 과금 BLOCKED-COST, 설치·비용·main 병합 무승인 | 보류·범위 밖 | Tripo 코드 없음(확인 범위) |
| 45 | #46:21-28; GAP:4 | AI 제안·설계(PROPOSED) | 공통 실행 계약 discover→inspect→plan→preview→apply→observe→validate→revise→record/undo | 부분 | 우리 작품에 대해: `cw.ts capabilities/describe/propose/apply(dry run)`, `planWithRepair`, 실행 취소. 외부 TD/Blender/Max MCP 작업은 같은 계약(관찰·검증·revision 검사)으로 묶이지 않음(BUILDS는 고정 스크립트 실행) |
| 46 | #46:26,41; HIST:40 | AI 제안·설계 | 전문가 다중 에이전트를 기본 의무로 만들지 말 것, 이득 측정 후 도입 | 구현됨(지켜짐) | 단일 AI 경로(askLocalAIPlan/CLI)만 있음 |
| 47 | GAP:74; #46:40 | 운영 규칙/안전 | "되돌림 성공 표시는 외부 앱까지 복구 확인한 구간만" | 구현됨 | `app/external-undo-unknown.test.ts:1-7` TD 응답 없으면 "확인 안 됨", 다음 구조에서 값 보고 정리 |
| 48 | #46:20; GAP:48 | 운영 규칙(라이선스) | TDMCP 재배포 제한 무시하고 제품에 복사 금지 | 구현됨 | 2번과 같음. 또한 `touchdesigner_setup.py:389-411` Yolomode OFF(TD가 삭제 전 물음), OAuth 동의는 사람 |
| 49 | #46:29; GAP:58,72; PLAN:100; #13:22 | 운영 규칙 | 실앱 테스트·설치·유료 API·API 종량제·인증정보 복사·상시 서비스·main 병합은 별도 승인 | 보류·범위 밖(코드로 판정 불가) | 코드상 API 키 종량제 경로 없음(구독 CLI만, `connections.cjs:162`)은 확인. 나머지는 운영 기록으로만 판정 가능 |
| 50 | #13:11-22,43 | 승인된 결정(운영, 2026-11-01) | "Sonnet 기본으로 Issue #13 제한적 운영 승인" — Task당 3회·호출 5분·총 15분, codex/* 브랜치·Draft PR, 병합 불허 | 보류·범위 밖 | `tools/claude-runner/` 존재. 현재 작업은 claude/* 브랜치에서 Claude Code가 직접 구현 — 이 옛 운영 방식은 이후 AGENTS(2026-11-03 #40)로 대체된 것으로 보임(짐작). 제품 코드와 무관 |
| 51 | A27:5; A28:4-5,40 | 승인된 결정(DL-073 방향) / 사용자 원문("laya 쓰자. Llm 만 쓰지 말고…") | LLM 독점이 아닌 다중 전문 AI(Laya 우선 선호), 교체 가능 Provider | 보류·범위 밖 | 방향만 승인, 모델 배치·설치 미승인. 코드에 Laya/CLAP/SAM/RAVE 등 없음 |
| 52 | A27:61-66; A28:40 | AI 제안·설계 | Laya/Jev를 미학 판단·권한 승인자로 쓰지 않기, mask/embedding을 생성 알고리즘으로 혼동 금지 | 보류·범위 밖 | 해당 모델 미도입 |
| 53 | D004:5,49-51,78 | AI 제안·설계(PROVISIONAL) | 반사실적 분기: baseline 재현·개입·관찰·인과 해석 분리, 새 독립 엔진으로 만들지 않음 | 부분(기존 조각 재사용) | 잡은 순간에서 분기 + 충실도 표시 `App.tsx:478`, `loop/fidelity.ts:33,52`(결정적 재생(MOCK)/근사 재생). Exact/Equivalent/Diverged/Unreplayable/Unverified 5단계는 없음(2단계). 원인 자동 판정 없음(지켜짐) |
| 54 | D004:9,79 | AI 제안·설계 | 원인 조사를 창작의 선행 의무로 만들지 않음 | 구현됨(지켜짐) | 원인 찾기는 선택(inspector "하나씩 꺼 보기"), 강제 단계 없음 |
| 55 | PLAN:24 | AI 제안·설계(PROPOSED, 사용자 요구 반영) | 처음 켜면 AI 추천/구조부터 랜덤, 다시 굴리기 | 구현됨 | `App.tsx:630` StartCard onRandom/onRecommend/onReroll. (#43 사용자 정정 "처음 켜면 아무것도 돌지 않고 '무엇으로 시작할까요?'" — PRIDX:41 — 와도 맞음: `startOpen` 카드) |
| 56 | PLAN:25 | AI 제안·설계(사용자 요구 반영) | 잡기: 단축키·우클릭·말로 직전 N초 소급, AI 자동 이름(수정 가능) | 부분 | 단축키 C `App.tsx:584`, 길이 5/10/30/60초 `capture.ts:7-10`, 이름 고치기 `loop-ui.tsx:218`. "말로"는 글 입력 규칙 기반(`object-ui.tsx:158` "실제 AI·음성 인식 아님"), 자동 이름도 규칙 기반(`capture.ts:63`) — 정직 표기 |
| 57 | PLAN:26 | AI 제안·설계(사용자 요구 반영) | 라이브러리: 덩어리=조각 같은 곳, 폴더·태그·검색, 올리면 작은 미리보기 | 구현됨 | `loop/library.ts:29-30,221-253`, `loop-ui.tsx:211` onMouseEnter 미리보기, `capture.ts:2-3` |
| 58 | PLAN:27 | AI 제안·설계(사용자 요구 반영) | 뜯어서 꽂기: 여러 방식 미리보기, Mapping 표시, "똑같이 ↔ 매번 새롭게" 노브, 끄기·지우기·Ctrl+Z | 구현됨(일부 짐작) | "새롭게" 노브 `loop/routes.ts`·`loop/fragment.ts`·`app/route-ui.tsx`·`preview-ui.tsx`; Mapping 노드 `links.ts:51`. 세기 우클릭 슬라이더·휠은 미확인 |
| 59 | PLAN:28 | AI 제안·설계(사용자 요구 반영) | 여기서부터 다시: 잡은 순간에서 분기, 나란히 비교, "이것만 가져오기", 버전 나무(평소 숨김) | 구현됨 | `app/version-tree.tsx`, `merge-ui.tsx`, "이것만 가져오기" `App.tsx`·`object-ui.tsx`, `p6.test.ts` |
| 60 | PLAN:29 | AI 제안·설계(사용자 요구 반영) | 왜 이렇게 됐지: 구조 강조 + 매뉴얼/AI 설명, 원인 후보 하나씩 꺼 보기 | 구현됨 | `inspector.tsx:61-72` 하나씩 꺼 보기(계산), `result-stage.tsx:236` 잠깐 꺼 보기, `manual-panel.tsx` |
| 61 | PLAN:30 | 사용자 원문형 수용 기준(PLAN은 PROPOSED) | "바람 데이터 입자+FM에서 멈칫하는 순간을 잡아서…3D 물체에 꽂고…다르게 돌려 보고…마음에 드는 것만 가져올 수 있다." Windows 실행본으로 사용자 확인 | 실제 PC 필요 | 코드 경로는 55~60에 있음(`capture.ts:13-14` 멈칫 판정, `fixtures/benchmarks/B-capture-transplant.v3.json`). 사용자 Windows 확인 여부는 이 조각에 기록 없음 |
| 62 | PLAN:43-45 | AI 제안·설계 | C7~C9 실제 엔진(오디오 RT·GPU 입자·고정 지연 루프·기록 재생·Replay Contract) | 부분 | 실제 Web Audio·WebGL2 그리기·`loop/recording.ts`·`fidelity.ts`는 있음. 네이티브 RT·GPU 입자 계산·물리 지연 측정은 없음 |
| 63 | PLAN:90-97; #7(PLAN:91) | 사용자 원문("깔끔하고 세련되고 섹시하게") / AI 계획 | 트랙 E: 취향 인터뷰→원칙→디자인 시스템→시안 여러 안→적용·검증 | 부분 | E1~E3 `DESIGN_SYSTEM_V1.md`, E4 시안 `design-e4/`(result·structure 각 여러 안·chosen). E5 Windows·공연 환경 검증은 미확인 |
| 64 | DST:13-20,29,56,63 | 운영 규칙(사용자 요청 2026-11-06 "구분해서 저장해줘") | FULL_DESIGN·SUMMARY·DECISION_LOG·축어록 구분, AI 설계를 사용자 승인 로그에 자동으로 올리지 않음, 요약으로 구현 금지 | 보류·범위 밖(문서 운영) | 현재 브랜치에 `docs/working/summaries/` 없음(DOMINO 문서는 dm9 등 다른 브랜치). 제품 코드 대상 아님 |
| 65 | PRIDX:3,52-55,96 | 운영 규칙 | PR 인라인 리뷰 댓글은 별도 확인, closed/merged ≠ 승인 ≠ 구현 | 보류·범위 밖 | 운영 규칙 |
| 66 | HIST:53-55 | 사용자 목표(원문 질문에서 도출)/AI 정리 | "32초의 붕괴 현상을 골라서 새로운 작품으로" — 실제 생성 그래프·파라미터·상태·의존성·궤적 해체, 클립/렌더 한 장은 불충분 | 부분 | 우리 작품 안에서는 잡기=구조+기록 구간(`capture.ts:2`), 뜯기=상태·잘린 입력(PD-04 e2e). 외부 Max/Blender/TD 결과에서는 제한된 구조 스냅샷뿐(GAP:37도 같은 지적). 경계 궤적 없음(#65:22) |
| 67 | A16:53; A17:36 | AI 제안·설계 | 이벤트는 보간 금지, UI 다이얼이 자동화·센서 링크를 조용히 삭제하지 않음 | 부분(짐작) | 결합 정책 event-merge 별도(`types.ts:29`). 자동화 레이어가 없으므로(16) 뒷부분은 판정 불가 |
| 68 | A12:49; A19:65 | AI 제안·설계 | 성능은 p50/p95/p99, FPS 평균만으로 판단 금지 | 부분 | `fast-path.test.ts:16` p95, `loop/frame-times.ts`. 실기기 측정 없음 |

## 상태별 개수 (68개)
- 구현됨: 31 (지켜진 금지 사항 포함)
- 부분: 25 (그중 "실제 PC 필요"를 함께 단 것 5: 10·25·29·34·40)
- 안 됨: 2 (11 시연 비교, 36 소리 고르기·경계 궤적)
- 어긋남: 0 (확정 판정 없음 — 1번은 비중 문제로 판단 보류)
- 보류·범위 밖: 9
- 실제 PC 필요(단독): 1 (61)

## 가장 중요한 문제 (사용자 원문·승인된 결정 중 안 됨/부분, 심각한 순)

1. **DL-069 TIME-01 D+E·DL-068 shadow 경로가 앱에 연결되지 않음** (A19:75, A19:7). `app/src/loop/shadow.ts`는 prepare→arm→commit·late policy를 갖췄지만 import하는 곳이 `shadow.test.ts`뿐. 사용자가 쓰는 화면에서 구조 변경의 적용 시점 선택·공통 발표 시각 조정은 없음. 문서가 CW-402를 이 파일로 가리키면 "단위만 있음"으로 고쳐 적어야 함.
2. **DL-067 파라미터 레이어(base/자동화/모듈레이션/현재값)가 없음** (A17:65). `model/types.ts:82` "모듈레이션/최종값 계산은 이후 Task"라고 남아 있고, 합성은 포트 결합 정책 3종(합)뿐. 승인된 "의미별 레이어 UI + 타입화 합성 그래프"의 레이어 쪽은 안 됨.
3. **사용자 지시 "AI 작품 생성 → Result → 선택·뜯기·재조립"이 앱 안 실제 AI로는 아직 안 됨** (HO:3, PD02:35,56). 재조립 흐름은 e2e로 이어지지만(가짜 모델 답), 앱 안 로컬 4B 모델은 실패했고 실제 성공한 W2는 CLI의 Claude 경로. 결과에서 소리를 직접 고르는 기능·경계 궤적도 없음(#65:22).
4. **DL-066 Smart Connection의 D(AI 후보 매핑)·E(변환 조합 재사용)를 찾지 못함** (A16:79). C(같은 차원 자동 변환, 다른 차원은 Mapping)만 `model/units.ts`에 있음.
5. **PD-08A Live·Max 연동(사용자 "반드시 실행")과 #47 전면 시각 교체는 실제 PC 확인이 없음** (HO:16, #65:72,94; #47:31). 코드는 있으나 실제 Live·Max에서는 "아직 확인 안 됨". 디자인은 v1·시안까지만 있고 Windows before/after 증거가 없음.
