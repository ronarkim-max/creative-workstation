# 조각 13 감사 결과 (읽기 전용)

코드 기준: `/home/claude/cw-dev` 브랜치 `claude/pd-00-02-first-artwork` HEAD `1677c27`. 저장소 수정·커밋·시험 실행 없음(grep/파일 읽기만).

## 읽은 파일

| # | 파일 (약칭) | 줄 수 | 다 읽음 |
|---|---|---|---|
| F1 | corpus-head/docs_archive_08_AI_스킬_라이브러리_및_AI친화_코드_아키텍처_연구.md | 162 | 예 |
| F2 | corpus-docs/docs_creative-capabilities-six-20261106__OPEN_ENDED_CREATIVE_CAPABILITIES_FULL_20261106.md | 227 | 예 |
| F3 | corpus-head/docs_working_history_TASKS_2026-10-31_to_2026-11-05.md | 183 | 예 |
| F4 | corpus-head/docs_working_DECISION_REQUESTS.md | 165 | 예 |
| F5 | corpus/05.md (Issue #5 + 댓글 4개) | 164 | 예 |
| F6 | corpus-head/docs_archive_15_단일작품_통합실행_저지연_아키텍처_재검토.md | 146 | 예 |
| F7 | corpus-docs/dm9__DOMINO_008_CREATIVE_TEMPORAL_MULTIPLICITY_20261106.md | 182 | 예 |
| F8 | corpus-docs/dm9__DOMINO_005_INVERSE_CREATIVE_DESIGN_20261106.md | 159 | 예 |
| F9 | corpus-docs/dm9__DOMINO_009_TEMPORAL_BRANCH_WEAVING_20261106.md | 172 | 예 |
| F10 | corpus-docs/codex_ui-detail-references-2026-11-03__CLAUDE_VISUAL_REDESIGN_BRIEF.md | 122 | 예 |
| | **합계 10개** | **1682** | |

## 항목 표

| 번호 | 출처 파일:줄 | 출처 종류 | 요구 (짧은 인용 + 요지) | 상태 | 증거/이유 |
|---|---|---|---|---|---|
| 1 | F4:23-30 | 승인된 결정 | "USER_APPROVED 2안 '몰입'" — 결과 화면은 가만히 있으면 그림만, 움직이면 도구가 반투명하게 나왔다가 2초 뒤 사라짐, 입력·메뉴 중엔 계속 보임 | 구현됨 | `app/src/app/auto-hide.ts:10-14` `useAutoHide(…, delay = 2000)`, BUSY·typing 예외; `App.tsx:606` 결과 보기에서만 켬; `auto-hide.test.ts` |
| 2 | F4:32-40 | 승인된 결정 | "USER_APPROVED 2안" 구조 넓게 — 아래 패널 낮게, 매뉴얼 접힘 | 구현됨 | `fit-workspace.tsx:12`(옛 66:34 기본을 새 기본으로, 사람이 바꾼 높이 유지), `manual-panel.tsx:7`(처음 접힘). e2e dock은 실행 안 함 |
| 3 | F4:53-68 | 승인된 결정 | T03 5개 "(2) v0 미지원 순환도 편집/저장 보존, 자동수정 없음 … (4) 명시 교체만 … (5) control 합/event 시간순 merge" | 구현됨 | `model/execution.ts:28,342`(zero-delay-cycle 판정, 커밋은 막지 않음 `commands.ts:169`), `commands.ts:415-417`(single 입력 두 번째 연결은 replace일 때만), `execution.ts:138-164`(combine-policy-required/incompatible, control-sum, event-merge 안정 정렬), `loop/merge.ts:158`(배치는 노드 더할 때만 따라감) |
| 4 | F4:42-51 | 승인된 결정 | CHANGE-20261031-001 "archive 원문 수정 금지 … UI-001에 복잡한 추출 기능 미포함" | 보류·범위 밖 | 문서 결정. 코드로 판정할 대상 아님 |
| 5 | F4:72-80, F3:29,35 | 승인된 결정 | VISUAL-01-Q "A안" — 고르기·뜯기·꽂기·여기서부터 다시를 외부 프로그램 실제 구조 단위로, A6에서 MOCK 완전 제거 | 부분 | A2~A5는 코드 있음(`loop/td-structure.ts`, `app/version-tree.tsx`, `touchdesigner_setup.py` 꽂기/복사본). **A6 MOCK 제거 안 됨**: `model/seed.ts`·`loop/start.ts`·`loop/fragment.ts`·`model/fixes.ts`에 `mock: true` 남음, `docs/working/TASKS.md:18` "[ ] A6". 조건(Windows 실제 TD 확인 뒤)이 걸린 보류라 '어긋남'은 아님 — 실제 PC 필요 |
| 6 | F4:82-87 | 승인된 결정 | REAL-AUDIO-01 "유지" — Web Audio FM 실제 소리, "처음엔 꺼짐 … 음량 최대 0.5, 리미터" | 구현됨 | `app/audio-engine.ts:10` `MAX_VOLUME = 0.5`, `:42` 처음 상태 'off', `:61-72` start()에서만 켜짐, DynamicsCompressor 리미터; `e2e/audio-real.spec.ts`. 실제 스피커 소리는 실제 PC 필요 |
| 7 | F4:89-94 | 승인된 결정 | AUDIO-MIX-Q "여러 개 섞기 … audio-sum(1/√n)" 정책을 구조에 보이게 | 구현됨 | `model/seed.ts:96-97`(결과 소리 입력 multi + audio-sum), `model/types.ts:26-29`, `execution.ts:104`, `audio-engine.ts:139`(1/√n), `model.test.ts:113`, `execution.test.ts:317-318` |
| 8 | F4:96-103 | 승인된 결정 | CI-AUTO-Q "PR·main만 자동" | 구현됨 | `.github/workflows/check.yml` `on: workflow_dispatch, pull_request, push: branches [main]` |
| 9 | F4:105-109, F3:12 | 승인된 결정 | UCR-FORMAT-Q "진행" — 저장 형식 v3, 외부 잇기를 그래프 노드·연결로, 옛 파일 열림·원본 안 덮음 | 구현됨 (문서는 어긋남) | `model/format.ts:2,281-332`(v2→v3 옮김, 이름 충돌 시 "원래 파일은 그대로"). 단 `docs/working/CURRENT_STATE.md:269`에 아직 "UCR-FORMAT-Q 사용자 승인 대기"라고 적혀 있음 → 문서가 낡음 |
| 10 | F4:111-116, F3:16 | 승인된 결정 | LICENSE-BLENDER-Q "`blender_bridge.py`만 GPL-3.0-or-later, 앱 본체는 별도" | 부분 | `integrations/blender_bridge.py:1-2` SPDX 머리말 있음(`blender_autostart.py`, `install_blender_autostart.py`에도). 하지만 ① 저장소에 LICENSE/GPL 전문 파일 없음(`git ls-files`에 LICENSE 없음), ② bpy를 쓰는 `integrations/tree/tree_blender.py`(2026-11-08 TREE-01)는 SPDX 머리말 없음, ③ F3:16 "[ ] 고지 파일을 패키지에(배포 전)" 미완 |
| 11 | F4:118-122 | 승인된 결정 | EXT-ADOPT-Q "값만 허락" — 고정 값만, 바꾸기 전 값 기록 + 실행 취소 + ACK·expect, OP 더하기·빼기 금지 | 구현됨 | `loop/td-structure.ts:208-230` `adoptableChanges`(constant·숫자/불만, 한쪽에만 있는 OP 제외), `app/version-tree.tsx:121-137`(`editExternalValue`에 before/after 넘김, TD·Blender 둘 다), `touchdesigner_setup.py:430-431`·`blender_bridge.py:351` expect 검사, `td-structure.test.ts:80`. 실제 TD/Blender 적용은 실제 PC 필요 |
| 12 | F4:124-128 | 승인된 결정 | TD-EXPR-Q "값으로 넣고 알리기" — 안전 목록 밖 식은 그 순간 값으로, 원래 식은 조각에 보관, 개수 보여 줌 | 구현됨 (알림 화면은 짐작) | `touchdesigner_setup.py:477-500` `_safe_expr`(AST 허용 목록), `:588-591` 꽂기: 목록 밖이면 `par.val` + `frozen` 목록, `:715-718` 여기서부터 다시도 같은 검사. 앱이 frozen 개수를 보여 주는 화면은 확인 안 함 |
| 13 | F4:130-134 | 승인된 결정 | RANDOM-BROKEN-Q "가끔 남기기 … 약 5분의 1에 고리 하나" | 구현됨 | `loop/start.ts:7,168-170` `r() < 0.2`일 때 Delay 없는 고리 남김; `branch-compare.ts:6` 실행 불가 버전도 지우지 않음 |
| 14 | F4:136-141 | 승인된 결정 | WIN-BUILD-Q "원래 같으면 내가 직접 해야 했던 일들도 다 네가" — Windows 러너에서 묶기·켜 보기·화면 시험, PR마다 | 구현됨 | `.github/workflows/windows.yml`(`on: workflow_dispatch, pull_request`, Electron 45.2.1 SHA 고정), `app/e2e-electron/smoke.spec.ts` |
| 15 | F4:143-147 | 승인된 결정 | LIB-STORE-Q "전부 허용" — 데스크톱은 문서/Creative-Workstation/Library 파일, 브라우저는 IndexedDB, 옛 기록은 복사만 | 구현됨 ("복사만"은 짐작) | `desktop/library-store.cjs:3,22`, `app/library-backend.ts:21-39`, 시험 `library-store.test.cjs`, `library-backend.test.ts`. 옛 키를 지우지 않는지는 코드 끝까지 확인 안 함 |
| 16 | F4:149-153 | 승인된 결정 | PORT-TOKEN-Q — 켤 때마다 비밀 값, TD·Blender 시작 스크립트가 처음 붙을 때 보냄, 옛 스크립트는 알림 | 구현됨 (실제 PC 필요) | `desktop/link-token.cjs`, `connections.cjs:833-838`(CWH1 인사·3초), `blender_bridge.py:161,729`, `touchdesigner_setup.py:895,942` `_cw_hello`. 남은 위험: `connections.cjs:938` 비밀 값이 없는 실행(시험·파일 쓰기 실패)에서는 예전처럼 바로 받음. 실제 TD/Blender 다시 설치 뒤 붙는지는 실제 PC로 봐야 함 |
| 17 | F4:155-159 | AI 제안·설계 (답 대기) | TIMELINE-EDIT-Q 시간 막대 "편집" = 새 분기 vs 기록 고치기 | 보류·범위 밖 | 코드는 확대·옮기기·집기만(`td-structure-view.tsx:71`), 기록 고치기 없음 → 답 전에 앞서 만든 것 없음 |
| 18 | F4:161-165 | AI 제안·설계 (답 대기) | ROUTE-UNDO-VALUE-Q 잇기 실행 취소 때 받는 쪽 값 되돌리기 | 보류·범위 밖 | 되돌리는 코드 없음(관련 표지 grep 0건) — 지금 동작 = "지금처럼 두기"이고 답 대기와 맞음 |
| 19 | F4:20-21 (정본 DECISIONS_CURRENT:20-32) | 사용자 원문 | AI-MODELS "Laya 라우팅 → MAP-Elites → DDSP → 추가 재료 모델", 겹치는 모델 제외, 네트워크 무료 먼저 | 안 됨 | app/desktop/integrations에 Laya·MAP-Elites·DDSP 코드 0건(grep). DECISIONS_CURRENT:32 "투입은 다음"이라고 정직하게 적음 — 순서상 아직 시작 전 |
| 20 | F1:7 | 승인된 결정 | DL-056 E안 "AI 자유 실험 원본을 유지하고 변형 분기·동기화 비교·… 부분 채택" | 부분 | `loop/branch.ts`, `loop/merge.ts:150-182`(고른 노드·연결만 가져오기, 의존성 검사), `loop/law-variants.ts`(원래의 복사본으로 후보 생성). '시간 구간만 부분 채택'은 코드에서 못 찾음 |
| 21 | F1:8 | 승인된 결정 | DL-057 "복잡하고 반복적인 작업을 사전 스킬로 충분히 확보", 코드를 AI가 탐색·실행하기 쉽게 | 부분 | AI 친화 쪽: `model/commands.ts:51`(op마다 args/does 설명 표), `app/tools/cw.ts` CLI, `model/format.ts` 모양 검사. **"사전 스킬 충분히 확보"는 안 됨**: 내장 스킬 목록·카탈로그 없음(`loop/skill.ts`는 사람이 기록한 작업을 도구로 만드는 첫 조각만) |
| 22 | F1:10 | AI 제안·설계 | 개발자용 스킬과 앱 내부 창작 스킬은 "별개의 이용자·권한·실행 환경" | 보류·범위 밖 | 개발자용 스킬 체계 없음. 런타임 쪽 `skill.ts`만 있음 |
| 23 | F1:96-99 | 승인된 결정 | DL-058 스킬 3경로 "① 기본 내장 ② 사용자 직접 저장 ③ AI 초안을 검증한 뒤 사용자 승인으로 등록" | 부분 | ② 구현: `skill-tools.tsx:20-29`(최근 변경 → 초안 → 격리 시험 → 저장). ③ 원칙만: `skill.ts:9` origin 'ai'면 등록은 사람만 — AI가 초안을 제안하는 흐름은 못 찾음. ① 내장 스킬 없음 |
| 24 | F1:105-108 | 승인된 결정 | DL-059 "AI 자동 관련 스킬 찾기, 명시적 명령 검색창, … 맥락형 메뉴, 즐겨찾기·작업공간 고정" 4경로 | 부분 | 검색어 상태만 확인(`skill-tools.tsx:17` `query`). AI 자동 찾기·맥락 메뉴(`context-menu.tsx`에 skill 0건)·즐겨찾기/고정 없음 |
| 25 | F1:116-118 | 승인된 결정 | DL-060 "공통 Studio" — AI 대화/실행기록/템플릿/직접 작성, 검토·격리 검증·등록·버전·복원·고급 코드 편집, 지침형/절차형/코드형 | 부분 | `skill.ts:13` 스스로 "범위 밖: 저장소·화면(Skill Studio) 없음, AI 지침형·실행 코드형 스킬 없음". 있는 것: 기록에서 초안, 격리 시험, 등록, 값 고치기→새 판, 휴지통 복원(`skill-tools.tsx:1-6`) |
| 26 | F1:128-133 | 승인된 결정 | DL-061 "단계적 활성화" + V-C "프로젝트가 참조하는 스킬 개정본을 고정; 새 개정본은 … 사용자 선택으로만" | 부분 | 단계: `skill.ts` state draft→tested→registered, 판 = FNV-1a 지문. **프로젝트별 판 고정은 없음**: `pinMatches`(`skill.ts:126`)는 어디에서도 쓰지 않고, 작품에 스킬 판 참조(ProjectSkillBinding)가 저장되지 않음. 지금은 실행할 때 op를 작품에 복사하는 것으로만 '이미 쓴 작품은 그대로' |
| 27 | F1:73,90,99 | 승인된 결정 | "승인 전 자동 등록·자동 실행 금지" | 구현됨 | `skill-tools.tsx:6` "AI는 이 화면·도구를 스스로 바꾸지 않는다(등록·쓰기·버리기 모두 사람이 누름)"; 등록은 tested만 |
| 28 | F1:159-161 | 승인된 결정 (DL-073) | "라우터가 사전에 준비한 후보 스킬만 허용하지 않고 … 새 기능을 코드로 직접 제작하는 자유 보장. 모델 출력으로 permissions 확장 금지" | 부분 | 새 법칙을 쓸 수 있는 길: 식 노드 `loop/expr-voice.ts`(샘플마다 계산), `loop/law-variants.ts`. 라우터(Laya) 없음(#19). 권한 경계는 TD 식 허용 목록 등(#12). 임의 코드 노드(CODE-NODE-Q)는 답 대기 |
| 29 | F1:48-57, F1:136-147 | AI 제안·설계 | AI 친화 최소 계약(단일 명령 모델·타입/단위·자기 기술·plan→validate→apply·버전·로그·보안), COMP-01, ALT-01 경계 | 부분 (미승인) | 단일 명령/원자 트랜잭션 `commands.ts:166`, 모양 검사 `format.ts`, 작품 실행 판정 `execution.ts`, CLI `app/tools/cw.ts`. CapabilityRegistry·ExtensionPackage 같은 이름 붙은 경계는 없음 |
| 30 | F6:7-13 | 사용자 원문(요지) | 성공 기준: "결과의 단일성", 지연은 따로 재고 낮게, "공통 작품 데이터 모델 위에 다른 편집 어댑터", AI 자유, 비용 숫자로 단정 안 함 | 부분 | 단일 결과: 2026-11-08 BACKGROUND-BUILD-01 커밋 `a12eca1`(결과 화면 하나, TD가 합친 최종). 시계 분리 `loop/time.ts:1-12`, `loop/frame-times.ts`. **Max형/TD형 편집 facade 없음**. 실제 지연(xrun·p99) 측정은 실제 PC 필요 |
| 31 | F6:15-41,103-106 | AI 제안·설계 | UCR 채택 권고(하나의 작품 원본 + 통합 실행계획) "사용자 채택 전 미승인" | 부분 | 이후 UCR_DESIGN_01·UCR-SLICE-01(F3:12-13)로 일부 진행: `loop/plan.ts`, `loop/ucr-slice.test.ts`, v3 형식(#9). 통합 실행계획·RT 레인 컴파일러는 없음 |
| 32 | F6:145 | 승인된 결정 | "RT-01 D Fast/Slow path는 승인됨" (DL-068) | 구현됨 (앱 안 범위) | `loop/shadow.ts:1-10` prepare→arm→commit, 겹치면 conflict로 적용 안 함; `fast-path.test.ts`, `shadow.test.ts`. 실제 DSP/GPU 그래프 무중단 교체는 아님 |
| 33 | F6:38,141 | AI 제안·설계 | audio callback에 blocking/alloc/AI compile 금지 | 부분 (짐작) | 식 소리는 AudioWorklet 안 식 트리 해석기(`audio-engine.ts:75-80`, `expr-voice.ts:12`), worklet 모듈은 start 때 한 번 올림. 식 바뀔 때 worklet 안에서 할당이 생기는지는 확인 안 함 |
| 34 | F6:51 | AI 제안·설계 | 최종 출력을 저하시키는 과부하 정책은 사용자 승인 필수 | 보류·범위 밖 | 해당 정책 코드 못 찾음 |
| 35 | F5:13-17,42-52 | 운영 규칙 (사용자 이슈 지시) | 러너: `npm ci`/check **이전**에 위험 변경 차단, -z 경로·symlink, `--ignore-scripts`, 음성 시험 | 구현됨 | `tools/claude-runner/lib.mjs:127-150` RISKY_PATTERNS·`riskyChanges`, `isolation.mjs:83` bwrap `--unshare-all --clearenv`, 시험 `test/lib.test.mjs`·`isolation.test.mjs`·`e2e-fake.test.mjs`. 지금 `runner.mjs:2-8`은 `--check-only`만 되고 `--once`는 막혀 있음(격리 승인 전) |
| 36 | F5:20-25,80,106,150-152 | 운영 규칙 | main 직접 push·자동 merge·API 종량제·Secrets·상시 폴링 금지; "격리 실패 → 작업 실패, 비격리 fallback 금지" | 부분 (짐작) | `runner.mjs`가 에이전트 실행 자체를 막음(위 #35) → 상시 폴링 없음. fallback 금지는 `isolation.mjs:137` "Last gate before spawn"까지만 확인, 실패 경로 끝까지는 안 읽음 |
| 37 | F5:101-113 | AI 제안·설계 | Claude 단계 자격증명 전달·egress 통제 | 보류·범위 밖 | 사용자 결정 필요로 남음. F3:153 "[ ] 자격증명·egress 통합(별도 결정)" |
| 38 | F3:11-22 | 진행 기록의 "완료" 주장 | Q-01 expect, Q-17 CI, Q-26 차용 기록부+제3자 고지, Q-14 CLI, Q-28 상태 등록부, Q-29 상한 목록 "[x]" | 구현됨 | expect `touchdesigner_setup.py:430`; CI `check.yml`; `docs/working/BORROWING_LEDGER.md`, `app/tools/notices.ts`(+test); CLI `app/tools/cw.ts`; `STATUS_REGISTRY.md`, `LIMITS.md` 있음 |
| 39 | F3:22,33,44-47 | 진행 기록 | 외부 연결 2~5단계·VISUAL-01·COMBINE-01 "실제 TD/Blender/Max 확인(사용자)" 미완 | 실제 PC 필요 | 코드는 가짜 SDK+진짜 스크립트+TCP 시험(`integrations/tests/test_touchdesigner.py`, `test_blender.py`). 실제 프로그램에서 `send_from_td` Value Change 콜백이 불리는지(F3:44) 등은 실제 PC로 확인해야 함 |
| 40 | F3:81-82, F10:51,108 | 사용자 원문(정정) + 승인된 결정 | "결과 시간/재생 UI 제거 … 나란히 50:50 고정", Result에 재생/타임라인 금지 | 구현됨, 단 **최신 사용자 지시로 바뀜** | 50:50 `view-preferences.ts:26` `splitRatio: 50`; 결과 화면에 재생 막대 없음(`result-stage.tsx` 재생/일시정지 0건). 그러나 2026-11-08 BACKGROUND-BUILD-01 사용자 원문 "결과 창에 타임라인"(DECISIONS_CURRENT:24-25)이 이 금지를 대체 → `TASKS.md:23` "[ ] 결과 창 타임라인" 미구현. 최신 지시 기준으로는 **안 됨** |
| 41 | F3:173-177 | 운영 규칙 (옛) | "아직 하지 않기: 실시간 엔진, 실제 모델, 원본 프로젝트 호환, 예술성 평가기" | 보류·범위 밖 (대체됨) | Issue #30·2026-11-08 지시로 실제 연결·MCP 짓기가 진행됨(옛 금지는 대체). 예술성 평가기는 없음 — 맞음 |
| 42 | F2:19,197-205; F7:145; F9:32 | AI 제안·설계 | 여섯 능력을 "새 전역 모드·별도 저장소·미학 점수 엔진 여섯 개"로 만들지 않고 기존 CORE 안에서 | 구현됨 (방향 일치) | 역설계·법칙 변형·원인 꺼 보기가 모두 `loop/` 안 작은 파일(`inverse.ts`, `law-variants.ts`, `app/cause-probe.ts`)이고 라이브러리도 같은 저장소(`skill-tools.tsx:2`) |
| 43 | F2:21-64 | AI 제안·설계 | ①고정 노드에 없는 상태 규칙을 "실제 Web Audio 출력"으로, NaN 차단, 수식·노드를 직접 바꾸면 소리가 바뀌어야 | 부분 | `loop/expr-voice.ts:1-31`(샘플마다 식, `prev`·상태 줄, NaN/∞→0 세어 알림, 상한), worklet과 메인 계산 일치 시험 `expr-voice.test.ts`, `e2e/audio-real.spec.ts`. 소리가 실제로 들리는지는 실제 PC 필요 |
| 44 | F2:93-101; F8:101,111,144 | AI 제안·설계 (승인된 철학과 연결) | "자연스러움/예쁨 … 점수로 자동 정렬하거나 … 수렴시키지 않는다", 실행 불가 후보 보존 | 구현됨 | `loop/law-variants.ts:1-4` "고르는 기준(점수·취향) 없음: 실행할 수 없는 후보도 이유와 함께 남긴다", `branch-compare.ts:6` |
| 45 | F2:153-169; F8:19,47,153 | AI 제안·설계 | 관측 / 실제 실행 구조 / 추정 규칙 구별, "원래 원인이라고 주장하지 않음", 반사실 꺼 보기 | 구현됨 | `loop/inverse.ts:1-10`(서로 다른 원리 후보 A/B/C를 실제 돌려 거리 측정, "가장 가까운 후보를 원래 원리라고 부르기·하나만 남기기 절대 안 함", 구별 불가 표시), `app/cause-probe.ts:1-5`(잠깐 0으로, 숨기지 않고 개수 표시), `inverse.test.ts` |
| 46 | F2:108-127; F9:19-27 | AI 제안·설계 | 매체 이식은 "관계식/피드백/조건/시간 구조"를 새 대상 문법으로 — 출력 복사·단순 변조를 관계 이식이라 부르지 않음 | 부분 | `loop/max-to-expr.ts:2`(Max 계산 규칙 → 앱 식, "출력 복사가 아니라 계산 규칙"), `pd08-relation.test.ts`. 입자↔오디오 관계 이식을 실제 시각 실행기에서 확인한 증거는 없음 → 실제 PC 필요 |
| 47 | F2:129-145 | AI 제안·설계 | 시연한 조작을 편집 가능한 사용자 도구로; GUI와 CLI가 같은 작품 변경 | 부분 | `loop/skill.ts:5-8` macro와 tool(역할 변수) 구별, 실행 = 트랜잭션 한 칸. 제스처(드래그) 자체를 도구로 만드는 흐름은 못 찾음(`gesture-control.ts`는 안 읽음 — 짐작) |
| 48 | F7:5-6, F9:5 | 사용자 원문 | "자율성은 높이되 너무 복잡하게는 만들지마. 선택적으로 복잡할수 있게 만들자." → 이후 모든 설계의 검수 조건 | 부분 (원칙 — 코드로 다 판정 못 함) | 단순 기본 + 깊은 편집 공존 예: 결과 몰입 화면(#1)과 구조/Inspector 깊은 편집. 실제 조작 단계 수 측정 같은 검수는 없음 |
| 49 | F9:5,156,170-172 | 사용자 원문 | "앞으로는 마지막에 간단히 이해되게 설명을 추가해주고" | 보류·범위 밖 | 답변·문서 형식 규칙(코드 대상 아님). DOMINO-009 문서 끝에 반영됨 |
| 50 | F7:32-53 | AI 제안·설계 (TIME-01 DL-069는 승인) | 여러 시간 층위를 "하나의 숫자로 오인하지 않기" | 구현됨 | `loop/time.ts:1-12` monotonic/result/audio/frame/control/external 시계 이름 붙임, "관측한 짝이 있을 때만 바꿔 계산", `time.test.ts` |
| 51 | F7:83-85,138-139; F9:65 | AI 제안·설계 | 준비 완료 ≠ 적용, 늦으면 "무단으로 다음 루프에 넘기지 않음" | 구현됨 | `loop/shadow.ts:9-10` late: defer는 경계가 정해진 경우만, cancel, asap은 명시적으로 고른 때만 |
| 52 | F7:104-108 | AI 제안·설계 | AI 패치와 사람 손 조작 충돌 시 덮어쓰기 금지, 충돌 부분만 보류 | 구현됨 | `loop/shadow.ts:7-8` 읽은·쓴 키 ∩ 그 뒤 바뀐 키 → 'conflict', 적용 안 함 |
| 53 | F7:51,93; F9:39,65 | AI 제안·설계 | "다음 붕괴 뒤" 같은 미래 조건부 사건에 연결 | 안 됨 (미승인 제안) | `shadow.ts:5` arm 선택지는 지금/다음 경계/작품 위치/검토 뒤뿐 — 사건 조건 trigger 없음 |
| 54 | F9:30-47 | AI 제안·설계 | Temporal Weave Link — 출처는 고정 snapshot, 대상은 새 분기 C, 5종 이식 구별 | 보류·범위 밖 | PROVISIONAL. 일부(RULE 이식)만 #46 |
| 55 | F8:23-29,58 | AI 제안·설계 | 정밀 재구성/구조적 대안/급진 역발명 구별, "실제로 생성한 후보만 결과로 소개" | 부분 | `inverse.ts` 후보는 실제로 돌려 본 것만. 세 목적 구별 UI·LLM 후보 생성은 없음 |
| 56 | F10:7,60-62,111 | 사용자 원문 | "지금 그 배치랑 시스템만 냅두고 다 바꿀 거야. 디자인적인 거는 싹 다." — 전면 시각 리디자인, 실제 화면 결과가 보여야 | 부분 | E3 토큰 v1 + 앱 1차 적용(`app/src/app/design.css`, `docs/working/DESIGN_SYSTEM_V1.md` — 22장 레퍼런스 반영 주장), E4 결과·구조 배치(#1·#2). **전면 교체 미완**: `TASKS.md:79` "[ ] 링 노브·고정폭 값 행·사건 타임라인 컴포넌트 · E5 Windows 실제 화면", `P8_OPEN_RULES_CW800.md:33` "P9 시각 리디자인" 남음 |
| 57 | F10:18-24 vs 현 문서 | 진행 기록의 주장 | 22장 원본은 GitHub `codex/ui-detail-references-2026-11-03` 브랜치에 있음 | 어긋남 (문서) | 원본 22개가 실제로 그 브랜치 `docs/references/ui-detail/2026-11-03/originals/`에 있음(`git ls-tree` 22개). 그런데 `docs/working/P8_OPEN_RULES_CW800.md:33`은 "P9 시각 리디자인(사용자 원본 22장 필요)"이라고 적어 사용자에게 다시 달라고 할 것처럼 보임 — AGENTS.md "사용자에게 과거 문서 재업로드 요구하지 않는다"와 부딪힘(DESIGN_SYSTEM_V1.md:9는 올바른 경로를 적음) |
| 58 | F10:35,107 | 사용자 원문(반응) | 생성 이미지 시안 "세 개가 다 거의 비슷하다" — 청록/보라 네온 대시보드 반복 금지 | 실제 PC 필요 | 화면을 봐야 판단 가능(이번 감사는 스크린샷 안 봄) |
| 59 | F10:53 | 승인된 결정 (재서술) | Inspector Follow/Pinned 보존 | 구현됨 | `app/inspector.tsx:93-102` pinned 상태, 'Follow · 고정' 단추, 고정한 노드가 지워졌을 때 안내 |
| 60 | F10:52,108; F3:81 | 승인된 결정 | Structure에 Result 파티클/오디오 미리보기 넣지 않음 | 구현됨 (짐작) | `structure.tsx`에 preview/프리뷰 0건(grep). 전체 화면 확인은 안 함 |
| 61 | F10:113 | 운영 규칙 | 레퍼런스 원본은 비공개 연구용, 앱 배포 자산에 넣지 않음 | 구현됨 | 작업 브랜치 HEAD에 `references/ui-detail` 파일 0개(`git ls-files`) |
| 62 | F10:91,110 | 운영 규칙 | 기능 없는 버튼을 가짜로 활성화하지 않음, 없는 기능이 된다고 주장하지 않음 | 보류·범위 밖 (전수 판정 못 함) | 조각 안에서 반례는 #9의 낡은 문서 한 줄 정도. 버튼 전수 조사는 안 함 |

## 상태별 개수 (62항목)

- 구현됨: 27 (#1,2,3,6,7,8,9,11,12,13,14,15,16,27,32,35,38,40,42,44,45,50,51,52,59,60,61 — #40은 옛 규칙 기준으로 구현됨, 최신 지시 기준으로는 미구현)
- 부분: 20 (#5,10,20,21,23,24,25,26,28,29,30,31,33,36,43,46,47,48,55,56)
- 안 됨: 2 (#19, #53)
- 어긋남: 1 (#57, 문서). 그 밖에 #9 문서 낡음, #40은 최신 지시 기준 미구현
- 보류·범위 밖: 10 (#4,17,18,22,34,37,41,49,54,62)
- 실제 PC 필요: 2 (#39, #58) — 이 밖에 #5·#6·#11·#16·#43·#46도 마지막 판정에 실제 PC가 필요

## 가장 중요한 문제 (사용자 원문·승인된 결정 중 어긋남/안 됨/부분, 심각한 순)

1. **결과 창 타임라인 미구현 (사용자 최신 원문)** — 2026-11-08 BACKGROUND-BUILD-01 "결과 창에 타임라인"(DECISIONS_CURRENT:24-25)이 옛 "Result에 재생/타임라인 금지"(F10:51,108; F3:81)를 대체했는데 `TASKS.md:23` "[ ]". 지금 코드는 옛 규칙대로 결과 화면에 시간 UI가 없음(#40). 몰입 자동 숨김(#1)과 어떻게 같이 둘지도 정해야 함.
2. **DL-061 V-C "프로젝트별 스킬 판 고정" 없음** (F1:131) — `pinMatches`(skill.ts:126)는 쓰이지 않고 작품에 판 참조가 저장되지 않음(#26). DL-059 4경로 중 검색 하나만(#24), DL-060 Skill Studio 화면·지침형/코드형 없음(#25, skill.ts:13이 스스로 인정), DL-057/058 "충분한 기본 내장 스킬" 없음(#21, #23).
3. **VISUAL-01 "MOCK 비주얼은 결국 없애야 한다" — A6 미실행** (F4:72-80, F3:29) — `mock: true`가 seed/start/fragment/fixes에 남음(#5). Windows 실제 TD 확인이 선행 조건이라 실제 PC 확인이 먼저 필요.
4. **LICENSE-BLENDER-Q 부분** (F4:111) — SPDX 머리말만 있고 GPL 전문/LICENSE 파일 없음, bpy를 쓰는 `integrations/tree/tree_blender.py`에는 머리말 자체가 없음(#10). 배포 전에 고쳐야 함.
5. **문서 어긋남 2건** — `P8_OPEN_RULES_CW800.md:33` "사용자 원본 22장 필요"(원본은 이미 GitHub 브랜치에 있음, #57) · `CURRENT_STATE.md:269` "UCR-FORMAT-Q 승인 대기"(이미 승인·구현, #9). 그리고 사용자 원문 "다 바꿀 거야" 전면 시각 리디자인은 1차 토큰 적용까지만(#56). AI-MODELS 투입 순서(Laya→MAP-Elites→DDSP)도 아직 코드 0(#19, 정직하게 "다음"으로 적혀 있음).
