# 조각 06 검증 결과 (읽기 전용 감사, 2026-11-08)

코드 기준: `/home/claude/cw-dev` 브랜치 `claude/pd-00-02-first-artwork` @ `1677c27` (수정·실행 없음. 시험은 돌리지 않았음).

## 읽은 파일

| 파일 | 줄 수 | 읽은 방식 |
|---|---:|---|
| corpus-docs/docs_master-execution-plan-20261106__GITHUB_SOURCE_INVENTORY_20261107.md (약칭 GSI) | 837 | 1~200줄 전문, 200~837줄은 반복되는 "원문 바로가기/저장된 ref" 줄(각 177개, 개수 확인)을 뺀 나머지 전부를 줄 번호와 함께 읽음 |
| corpus-docs/docs_master-execution-plan-20261106__MASTER_GITHUB_SOURCE_INVENTORY_20261107.md (약칭 MGSI) | 477 | URL만 지우고 1~477줄 전부(잘린 140·169줄은 다시 전문으로 읽음) |
| corpus-head/prompts_CHATGPT_DESIGN_REVIEW.md | 3 | 전부 |
| corpus-docs/claude_issue-3-20261031-144148__runner-e2e-test.md | 1 | 전부 |
| corpus-docs/codex_one-shot-e2e-issue-11__runner-check-only-e2e.md | 1 | 전부 |
| **합계 5개** | **1319** | |

참고: 이 조각에서 GSI·MGSI 두 파일은 출처 목록이다. 요구 사항 대부분은 MGSI §8에 있는 "댓글 첫 문장 색인"과 §10의 "새로 발견한 최신 사용자 요구"에서 나온다. 색인 문장만 보고 판단한 항목에는 "(색인만)"을 붙였다. 원래 댓글 전문은 다른 조각이 맡는다.

## 항목 표

| # | 출처 파일:줄 | 출처 종류 | 요구 (짧은 인용 + 요지) | 상태 | 증거/이유 |
|---|---|---|---|---|---|
| 1 | MGSI:463 | 사용자 원문 | "기존 연결선 끝을 잡아 입력 포트를 다시 꽂거나 빈 곳에 놓으면 제거" (EDGE-VCV). 직접 편집 + 실행 취소 한 번 | 구현됨 | `app/src/app/structure.tsx:114-131` (reconnect = `edge.disconnect`+`edge.connect` 한 거래, reconnectEnd는 빈 곳에 놓을 때만 뺌). e2e `app/e2e/node-tools.spec.ts:87` "EDGE-VCV: 꽂힌 선의 끝을 집어 빈 곳에 놓으면 빠지고…"(빼기, 옮기기, 다른 종류에 꽂기+이유, 찬 입력 교체, 실행 취소 한 번, Ctrl 복제까지 확인). 실제 앱 확인 기록: TASKS.md:91 (2026-11-07 01:04) |
| 1a | MGSI:463 | 사용자 원문 (세부: AI 제안으로 적힘) | "Ctrl-drag 복제·hover 강조·색깔" 상태를 나눠 적을 것 | 부분 | 선 색: 구현됨(`structure.tsx:105`, `design.css:63-67`, e2e `node-tools.spec.ts:73`). Ctrl+끌기 복제: 코드(`structure.tsx:119,124`)와 e2e는 있지만 CURRENT_STATE.md:72에 "Ctrl 끌기 복제는 e2e만"이라고 적혀 있어 실제 앱 확인은 없음. **"포트에 마우스를 올리면 이어진 선 밝히기"는 안 됨**: 단자만 커지고(`design.css:71` `.react-flow__handle:hover { scale:1.5 }`), 이어진 선을 밝히는 코드는 없음 |
| 1b | MGSI:463 | 운영 규칙 (상태 구분) | "제안/이미 구현/미구현 … 상태를 구분" | 어긋남(문서) | `docs/working/BORROWING_LEDGER.md:41`에는 아직도 "아직 안 한 것: Ctrl+끌기로 선 복제, … 선 색"이라고 적혀 있지만 둘 다 이미 구현됨(TASKS.md:91 둘째·셋째 조각). 또 코드 주석 `structure.tsx:114`의 "사용자 2026-11-06"과 원장의 2026-11-07도 날짜가 다름 |
| 2 | MGSI:464 | 사용자 원문 (E1 USER_STATED) | "Result는 어두운 스튜디오 장비+미니멀 … 매체별 의미 있는 색 … Structure 깊이 접근" | 부분 / 실제 PC 필요 | 어두운 바탕과 매체 색 토큰이 있음: `app/src/app/design.css:4,43,48-56` (`--m-audio/--m-image/--m-3d`, `.module-node[data-medium]`, `.port-row[data-domain]`). "실험실/해커 느낌의 깊은 편집"과 "적절한 조작기 안의 실제 파형"이 맞는지는 화면을 직접 봐야 판단 가능. 볼 것: 실제 실행본의 Result 전체 화면과 Structure 화면 |
| 2a | MGSI:464 | 승인된 결정의 경계 | "E2/E3 팔레트 값과 서체 숫자는 Claude 첫 제안이지 최종 사용자 승인 아님" | 구현됨(표시) | `docs/working/DESIGN_SYSTEM_V1.md:3`: "E2·E3 = Claude가 … 정한 첫 판 … 최종 수치 확정 아님" |
| 3 | MGSI:465 | 승인된 결정/원칙 | "모든 리미트는 창작 자유의 영구적 상한이 아님 … 초과 시 정직한 경고" | 구현됨(값 일치) · 부분(문서 위치) | `docs/working/LIMITS.md:3`에 원칙이 있음. 상한 값이 코드와 맞음: `model/format.ts:44` MAX_PROJECT_BYTES=2MiB, `loop/library.ts:17` MAX_ITEMS=200, `model/links.ts:4` MAX_LINK_ROUTES=8, `app/recovery.ts:62` MAX_SAVED_VERSIONS=32, `desktop/connections.cjs:677` maxFrameBytes=4MiB. 다만 LIMITS.md는 MAX_PROJECT_BYTES 위치를 `model/session.ts`라고 적었는데 실제 정의는 `format.ts`에 있음(session.ts:145는 가져다 쓰기만 함). 상한을 넘을 때 나오는 경고 문구를 하나하나 확인하지는 않음 |
| 4 | MGSI:466 | 승인된 결정/안전 | "LGPL/GPL/MIT 등 실제 종속 패키지 고지 … 미확인 부분 완료 주장 금지" | 안 됨 (정직하게 기록됨) | 고지 생성 도구 `app/tools/notices.ts`와 `notices.test.ts`는 있음. 그러나 `desktop-package.ps1`에는 NOTICE를 넣는 부분이 없음(grep 결과 0). BORROWING_LEDGER.md:15에 "아직 패키지 스크립트에 없음"이라고 스스로 적어 두었으므로 어긋남은 아님. 저장소 LICENSE 파일과 Blender 브리지 라이선스(LEDGER:37,44)는 사용자가 결정할 일로 남아 있음 |
| 5 | GSI:836 | 승인된 결정(제품 목표) | "최종 이행은 실제 AI 작품 생성·Result 한 작품·구조/인과 분해·변형·재조립·직접 편집…으로 확인" | 부분 | 한 바퀴 시험 PD-00~PD-09가 있음(`app/e2e/artwork.spec.ts:134,169,208,287,349` 등). 하지만 앱 안 AI 경로 시험의 이름 자체가 "PD-02 앱 안 AI 경로 … 모델 답은 가짜 — 실제 모델 아님"(test-results 폴더 이름으로 확인)이라 실제 AI가 작품을 만드는 것은 e2e에서 증명되지 않음. 실제 PC 필요: 실제 로컬 모델(qwen/ollama, `desktop/connections.cjs`)로 W2 같은 작품이 만들어지는지 |
| 6 | GSI:3, MGSI:3, MGSI:425 | 운영 규칙 | "이 목록만으로 … 전문 정독했다고 주장하지 않는다", "SOURCE_INDEXED를 … IMPLEMENTED로 부르지 않는다" | 보류·범위 밖(운영) | 코드 대상이 아님. 상태 등급을 나누는 `docs/working/STATUS_REGISTRY.md`는 작업 브랜치에 있음 |
| 7 | GSI:833, MGSI:427,431 | 운영 규칙 | "closed·미병합 Draft에도 구상 원문 … main만 읽어 요구를 완성했다고 하지 않는다", 브랜치에만 있는 문서 25개를 같이 조사할 것 | 구현됨(문서 존재) | MGSI §10의 25개 문서가 작업 브랜치 `docs/working/`에 모두 있음(하나씩 존재 확인, 빠진 것 0개) |
| 8 | GSI:837, MGSI:5,427 | 운영 규칙 | "매 CW 시작 시 source inventory diff 확인", 이 인벤토리와 MASTER_SOURCE_CROSSWALK를 먼저 조회 | 부분 | 작업 브랜치에 `GITHUB_SOURCE_INVENTORY_20261107.md`, `MASTER_GITHUB_SOURCE_INVENTORY_20261107.md`, `MASTER_SOURCE_CROSSWALK_20261107.md`, `CW_SOURCE_ROUTING_MATRIX_20261107.md`, `MASTER_EXECUTION_PLAN_20261106.md`, `PRODUCT_COMPLETION_BLUEPRINT_20261107.md`가 **없음**. `origin/docs/master-execution-plan-20261106`에만 있고, 이 브랜치는 작업 브랜치의 조상이 아님. 그런데 작업 브랜치의 PD00_PD01_FIRST_ARTWORK.md, P3/P8/PD07/PD09 문서는 이 계획 문서를 참조함. 또 인벤토리를 만든 뒤에 main에 PR #64가 병합됨(`c9d75bc`, 2026-11-07 15:05) — 인벤토리가 갱신됐는지는 확인 안 됨 |
| 9 | GSI:178-283, MGSI:142,169 | 운영 규칙/사용자 자료 | "실제 픽셀 직접 확인 필수. Atlas 설명·메타데이터로 대체 금지", "원본 이미지는 … 디자인 승인이나 배포 라이선스 보증이 아니다" | 실제 PC 필요 / 부분 | 작업 브랜치에 `docs/references/ui-detail/2026-11-03/`이 없음(README 없음). 원본 22장은 `origin/codex/ui-detail-references-2026-11-03` 계열에만 있음. 디자인 작업에서 실제로 픽셀을 봤는지는 코드로 판단할 수 없음 |
| 10 | MGSI:140 | 승인된 결정(가지치기 원칙) | "가지치기는 삭제가 아니라 CORE 흡수 또는 후순위 구분", 요약본은 전문을 대체하지 못함 | 보류·범위 밖 | `DOMINO_CORE_PRUNING_DECISION_20261106.md`가 작업 브랜치에 없음(Draft PR #58, 미병합) |
| 11 | MGSI:390 | 사용자 원문(정정, 색인만) | "포착 기본 = 화면에서 물체 선택 → 실제 움직임 + 생성 규칙 함께 추출, 연결된 것은 보여 주고 사용자가 선택, 시간 구간 잡기는 우클릭 보조" (CAP-01) | 구현됨 | `app/src/app/App.tsx:214-237` tear: 고른 물체가 없으면 거절, `recorder.window(10)`으로 실제 움직임, `rulesFor`로 규칙, 사람이 고른 `includedIds`만 같이 담음. `App.tsx:259` "보조: … 우클릭 메뉴에서만". e2e `app/e2e/loop.spec.ts:111` "물체 고르기: … 만드는 규칙과 같이 움직이는 소리를 보여 주고 내가 고른 것만 같이 뜯는다", `loop.spec.ts:31` "보조: 우클릭 메뉴로 시간 통째로 잡기" |
| 12 | MGSI:393 | 사용자 원문(색인만, #45 본문으로 보충) | "결과/구조/나란히 탭마다 화면 위치·확대를 따로 기억(작품 내용은 하나로 연동)" | 안 됨 | 구조 편집기는 `App.tsx:649`에 `StructureView` 하나만 있고 구조 탭과 나란히 탭이 같이 씀. 보기마다 viewport를 저장하는 코드는 찾지 못함(grep `getViewport`는 `structure.tsx:67`의 노드 보이기 계산 하나뿐). 칸 크기가 바뀌면 다시 맞추는 PANE-REFIT(TASKS.md:62)만 있음. 작업 문서(TASKS/OPEN_ISSUES/STATUS_REGISTRY)에도 #45 항목이 없음 → 남은 일로도 추적되지 않음. #45 ②(구조 세밀화)는 사용자가 "보관"이라고 했으므로 보류 |
| 13 | MGSI:372-373 | 사용자 원문(정정, 색인만) | "기본 진입점은 작업 영역 단위"(문맥별 AI 호출) | 구현됨(짐작 포함) | `App.tsx:653` 작업 영역별 버튼("생성과 움직임 AI 조정", "FM 음색 AI 조정"). e2e `smoke.spec.ts:150` "기능 묶음 AI는 해당 값만 함께 제안…", `:176` "기능 묶음 밖 AI 변경 거부". 정정 원문 전체는 이 조각에 없음 |
| 14 | MGSI:381 | 사용자 원문(색인만) | "결과 화면 사이드에서 … 도구를 켜고 끄기. 구조에서 분리한 패널을 결과 위 팝업으로" | 구현됨 | `app/src/app/result-tools.tsx`, `App.tsx:646` `<ResultTools/>`. e2e `views.spec.ts:63` "결과 도구는 켜고 끌 수 있고 같은 초안·속성·Undo를 유지한다", `views.spec.ts:7`(속성 패널 분리 → 결과 위에 보임) |
| 15 | MGSI:311 | 사용자 요구(#38, 색인만) | "결과 시간UI 제거·연속흐름, 구조 파티클/오디오 프리뷰 제거(노드/AI 유지), 나란히 50:50" | 구현됨 | `views.spec.ts:7` (미리보기 시간 슬라이더 0개, 편집기 안 canvas/particles/audio 0개), `smoke.spec.ts:105` "나란히는 저장된 과거 비율과 무관하게 반반" |
| 16 | MGSI:301 | AI 제안·설계(Work 구현, 이후 대체됨) | T05 "분할 비율 25~75% 조절" | 보류·범위 밖(대체됨) | #38의 50:50 고정이 나란히에서 대신함(smoke.spec.ts:105). `splitRatio`는 아직 저장됨(`App.tsx` writeViewPreferences) |
| 17 | MGSI:370 | 사용자 요구(#32, 색인만) | "숫자 ↑↓ 및 Shift 미세 조정은 draft만 변경, Enter/blur 확정·Esc 취소·Undo" | 구현됨 | e2e `smoke.spec.ts:133` "정밀 숫자 조절은 확정 전 문서를 보존하고 취소·Undo가 된다" |
| 18 | MGSI:199,368-369 | 사용자 요구(#31, 색인만) | 보기 전환 단축키·작업 화면 기억 | 구현됨(부분 확인) | e2e `smoke.spec.ts:118` "보기 단축키는 입력과 일반 Tab 이동을 보호하고 Undo를 만들지 않는다". 화면 기억은 `writeViewPreferences({view, splitRatio})`(App.tsx:274 근처). 보기마다 viewport를 따로 기억하는 것은 #12 참고 |
| 19 | MGSI:202,377 | 사용자 요구(#34) | 노드 추가·복제·삭제와 저장/Undo 연결 | 구현됨 | e2e `node-tools.spec.ts:4` "노드 생성·독립 복제·삭제를 Undo와 파일 왕복으로 보존한다" |
| 20 | MGSI:205,380 | 사용자 요구(#37) | 결과 전용 화면·구조 편집 분리와 문맥 매뉴얼 패널 | 구현됨 | `views.spec.ts:7`(결과에서는 편집기 숨김), `views.spec.ts:36` "하단 매뉴얼은 클릭·키보드 선택 설명과 실제 목차를 제공한다" |
| 21 | MGSI:413-414 | 승인된 결정 (VISUAL-REDESIGN-01) | "UI의 시각 디자인 전체 교체, 레이아웃·기능 시스템 유지", "정적 이미지 시안 반복을 중단하고 Claude Code가 실제 시제품에서" | 부분 / 실제 PC 필요 | `app/src/app/design.css`가 기존 레이아웃 위에 덧씌우는 디자인 층으로 있음. 시각 디자인이 "전체" 교체됐는지와 22장 원본에 맞는지는 실제 화면을 봐야 판단 가능 |
| 22 | MGSI:256 | 승인된 결정 (#1 USER_APPROVED) | T03-1 작업 시작 승인: 작품 모델·배치·작업공간 분리 | 구현됨 | `project.composition`과 `project.layout`이 나뉘어 있음(`structure.tsx:100`). 모델 코드는 `app/src/model/` |
| 23 | MGSI:259 | 승인된 결정 (#2 비용 정책, 최우선 제약) | 사용자 비용 정책 (API 종량제 금지 등, AGENTS.md와 같음) | 구현됨(없음을 확인) | app/src·desktop·integrations·tools에서 `api.anthropic.com`, `ANTHROPIC_API_KEY`, `api.openai.com`, `OPENAI_API_KEY`를 찾으면 0건. AI는 로컬 모델 경로(`desktop/connections.cjs`, `desktop/local-models.test.cjs`) |
| 24 | MGSI:347,355 | 사용자 원문 (#13 "Sonnet 기본으로 … 제한적 운영 승인", #19 "1회 최대 10분 승인") | 러너 운영의 모델·시간 상한 | 보류·범위 밖 | 러너 인프라 쪽 일(infra/codex 브랜치). 제품 코드 대상 아님 |
| 25 | MGSI:477 | 운영 규칙 | STREAMED_OPUS: "자동 재시도/성공 보장 경계", 구독/인증·토큰 보호 | 부분 | `tools/claude-runner/STREAMED_OPUS.md`는 작업 브랜치에 없음(Draft PR #23 `codex/streamed-opus`에만 있음). 같은 원칙(자동 재시도 금지, 인증정보 복사 금지)은 AGENTS.md에 남아 있음 |
| 26 | MGSI:398-399 / AGENTS | 승인된 결정 | 기존 기술 조사·차용·변형 철학, OPEN-CREATIVE/SIMPLE-INTERACTION | 구현됨(운영 문서 + 실제 적용 예) | `docs/working/CREATIVE_TECHNOLOGY_RESEARCH_PHILOSOPHY.md`, `OPEN_CREATIVE_SIMPLE_INTERACTION_PRINCIPLE.md`가 있음. 적용 예: BORROWING_LEDGER.md:41 (EDGE-VCV — 원리만 빌리고 코드는 가져오지 않음) |
| 27 | MGSI:299 | 사용자 요청 (USER_REQUESTED) | 매 개발 작업 시작 때 철학·필수 요소를 짧게 리마인드 | 구현됨(운영 문서) | AGENTS.md "착수 전 의도 리마인드" 절 |
| 28 | MGSI:400,418 | 사용자 원문 | "내가 다음이라고 하지 않아도 ... 멈추라 할 때까지", 도미노식 연속 기획 | 보류·범위 밖(설계 과정 운영) | 코드 대상 아님 |
| 29 | GSI:835 | 운영 규칙 | "기록이 많다는 이유로 독립 모드·엔진 개수를 늘리지 않는다" | 보류(판단 불가) | 이 조각 범위에서는 코드 전체를 평가할 근거가 부족함 |
| 30 | prompts_CHATGPT_DESIGN_REVIEW.md:3 | 운영 규칙 | "사용자의 승인 전에는 설계를 확정하지 마 … GitHub repo가 자동으로 수정된다고 주장하지 마" | 구현됨(파일 있음) | 작업 브랜치에 `prompts/CHATGPT_DESIGN_REVIEW.md`가 있음. `[REPO_NAME]` 자리표시자가 그대로 남아 있음(쓸 때 채워야 함) |
| 31 | runner-e2e-test.md:1, runner-check-only-e2e.md:1, MGSI:475-476 | 운영 기록 | "safe to delete" 시험 파일, "제품 동작 승인 아님" | 해당 없음 | 요구 사항이 아님. PR #4·#12는 아직 열린 상태(MGSI:218,221). 정리할지는 사용자가 정함 |

## 가장 중요한 문제 (사용자 원문·승인된 결정 중 어긋남/안 됨/부분, 심각한 순)

1. **#45 보기마다 화면 위치·확대 따로 기억 — 안 됨, 추적도 안 됨** (MGSI:393, Issue #45 사용자 요청). 구조 탭과 나란히 탭이 `StructureView` 하나(`App.tsx:649`)를 같이 써서 화면 위치가 공유됨. 작업 문서 어디에도 남은 일로 올라 있지 않음.
2. **실제 AI 작품 생성이 최종 이행 기준인데 e2e는 가짜 모델 답** (GSI:836). PD-02 시험 이름에 "모델 답은 가짜 — 실제 모델 아님"이라고 되어 있음. 실제 PC에서 로컬 모델로 확인해야 함.
3. **EDGE-VCV 일부가 빠지고 문서 상태가 틀림** (MGSI:463). "포트에 마우스를 올리면 이어진 선 밝히기"는 안 됨(단자만 커짐). Ctrl+끌기 복제는 e2e만 있고 실제 앱 확인은 없음. BORROWING_LEDGER.md:41은 이미 된 선 색·Ctrl 복제를 "아직 안 한 것"으로 적고 있음(문서 어긋남).
4. **출처 대장과 계획 정본이 작업 브랜치에 없음** (GSI:837, MGSI:427). MASTER_EXECUTION_PLAN, 인벤토리 두 개, CROSSWALK, ROUTING_MATRIX가 미병합 PR #61 브랜치에만 있음. 그런데 작업 브랜치의 PD 문서들이 이것을 참조함. 인벤토리를 만든 뒤 main에 PR #64가 들어온 것도 반영됐는지 확인되지 않음.
5. **배포 고지 미포함** (MGSI:466) — 안 됨. 다만 BORROWING_LEDGER.md:15에 정직하게 적혀 있음. 배포 전에 `desktop-package.ps1`에 THIRD_PARTY_NOTICES를 넣어야 함. E1 디자인 취향(MGSI:464)과 VISUAL-REDESIGN-01(MGSI:413)은 실제 화면을 봐야 판단 가능.

부가: test-results 폴더에 있는 EDGE-VCV 실패 기록은 이 샌드박스에 Playwright 브라우저가 없어서 생긴 실패(`browserType.launch: Executable doesn't exist`)라서 코드 결함의 증거가 아님.
