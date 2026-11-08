# 조각 16 검증 결과 (읽기 전용 감사)

코드 기준: `/home/claude/cw-dev` 브랜치 `claude/pd-00-02-first-artwork`, HEAD `1677c27`. 저장소 수정·시험 실행 없음(grep/git show/git cat-file만).

## 읽은 파일 (18개, 모두 처음부터 끝까지)

| # | 파일 | 줄 수 |
|---|---|---|
| 1 | corpus/44.md (Issue #44) | 101 |
| 2 | corpus-head/docs_archive_11_호환성_자율성_보장범위_아키텍처_검증연구.md | 98 |
| 3 | corpus-head/docs_working_CONTINUOUS_CREATIVE_DESIGN_CHARTER_20261105.md | 110 |
| 4 | corpus-head/docs_working_USER_REQUIREMENTS_INTERVIEW.md | 144 |
| 5 | corpus-head/docs_working_DOMINO_002_DEMONSTRATION_TO_TOOL_20261105.md | 127 |
| 6 | corpus-docs/docs_decision-timing-evidence-20261106__DECISION_TIMING_SOURCE_RECORD_20261106.md | 105 |
| 7 | corpus-head/docs_working_ROADMAP_UI.md | 109 |
| 8 | corpus-head/docs_working_LIMITS.md | 79 |
| 9 | corpus-head/docs_archive_24_현상포착_원리탐구_새표현도구화_창작UX_연구.md | 114 |
| 10 | corpus-docs/codex_ui-detail-references-2026-11-03__manifest.json | 283 |
| 11 | corpus-docs/codex_ui-detail-references-2026-11-03__REFERENCE_ATLAS_22_20261104.md | 61 |
| 12 | corpus-docs/docs_ai-pro-01-complete-record-20261104__AI_PRO_01_ARCHITECTURE_DRAFT_20261104.md | 124 |
| 13 | corpus-docs/docs_ai-pro-01-complete-record-20261104__AI_PRO_01_EVALUATION_PROTOCOL_20261104.md | 137 |
| 14 | corpus-docs/dm9__DOMINO_010_PHENOMENON_IDENTITY_CONTINUITY_20261106.md | 101 |
| 15 | corpus-head/docs_working_PD08A_LIVE_MAX_BUILD.md | 65 |
| 16 | corpus-head/docs_working_OPEN_CREATIVE_SIMPLE_INTERACTION_PRINCIPLE.md | 83 |
| 17 | corpus-head/docs_archive_20_저지연_출력_실측동기화_캘리브레이션_연구.md | 80 |
| 18 | corpus-head/docs_archive_18_실시간_AI_인간_동시편집_무중단_적용_아키텍처_연구.md | 64 |
| | **합계** | **1,985** |

약칭: 44=#44, A11/A18/A20/A24=archive 11/18/20/24, CH=CHARTER, INT=USER_REQUIREMENTS_INTERVIEW, D002/D010=DOMINO, DTS=DECISION_TIMING_SOURCE_RECORD, RM=ROADMAP_UI, LIM=LIMITS, MAN=manifest.json, ATL=REFERENCE_ATLAS_22, ARCH/EVAL=AI_PRO_01, PD8=PD08A_LIVE_MAX_BUILD, OC=OPEN_CREATIVE_SIMPLE_INTERACTION.

INT(인터뷰 기록)은 사용자 답을 AI가 짧게 정리한 2차 기록이다. 직접 인용은 아니지만 사용자가 한 답으로 기록돼 있어 `사용자 원문(인터뷰 요약)`으로 표시했다.

## 항목 표

| 번호 | 출처 파일:줄 | 출처 종류 | 요구(짧은 인용 + 요지) | 상태 | 증거/이유 |
|---|---|---|---|---|---|
| 1 | 44:15, 44:69-71, ATL:53 | 승인된 결정 | "기존 Result/Structure/50:50/도킹 유지" — 큰 배치·기능 시스템 보존 | 구현됨 | `app/src/app/dock-workspace.tsx`, `dock-model.ts`(+`dock-model.test.ts`), `four-panel.tsx`, `view.ts`; e2e `dock.spec.ts`, `views.spec.ts` |
| 2 | 44:70, ATL:16, ATL:35, ATL:49 | 승인된 결정 | "지속 흐르는 Result(상시 타임라인/재생 버튼 없음)" — 이미지의 시간 블록을 Result에 복제 금지 | 구현됨 (부재로 확인) | `result-stage.tsx`·`control-bar.tsx`에 timeline/play/재생 버튼 grep 결과 0. TD 순간 기록 띠는 Structure 쪽(`td-structure-view.tsx:110`)에 있음 |
| 3 | 44:65-77, 44:90 | 사용자 원문 + 승인된 결정 (VISUAL-REDESIGN-01) | "배치랑 시스템만 냅두고 … 디자인적인 거는 싹 다" — 시각 언어 전체를 통일된 디자인 시스템으로 새로 만듦 | 부분 / 실제 PC 필요 | `app/src/app/design.css` "디자인 시스템 v1 적용"(`docs/working/DESIGN_SYSTEM_V1.md`: E1 사용자 답, E2·E3는 Claude 첫 판, "최종 수치 확정 아님"). 컴포넌트 전부를 새로 그렸는지, Windows에서 어떻게 보이는지는 화면을 직접 봐야 판단 가능 |
| 4 | 44:18, 44:80, ATL:56 | 승인된 결정(미승인 범위 표시) | "NOT APPROVED: 최종 색·글꼴·노브 형태" | 보류·범위 밖 | DESIGN_SYSTEM_V1이 첫 판이라고 스스로 밝힘. 최종 확정으로 표시한 곳은 없음 |
| 5 | 44:23, ATL:8 | 운영 규칙 | "원본을 앱 배포 자산으로 넣지 않는다" — 내부 연구용 | 구현됨 | `app/public`에는 `favicon.svg`만 있음. app/src에서 originals·파일 이름(174313 등)을 참조하는 곳 0 |
| 6 | 44:55, MAN:9-12, MAN:279-282 | 운영 규칙(완료 주장) | "PNG 22장 / 6,723,346 bytes / 고유 SHA-256 22개" | 구현됨 (확인함) | `git ls-tree origin/codex/ui-detail-references-2026-11-03`: originals PNG 22개, 크기 합 6,723,346. 22개 blob을 sha256으로 다시 계산해 manifest.json과 전부 같음(SHA_MATCH) |
| 7 | 44:82, 44:26, 44:43 | 운영 규칙 | "소스 코드 수정·main 병합·PR 생성은 이번 지시만으로 수행하지 않음" | 보류·범위 밖 | 운영 기록일 뿐 코드로 판정할 수 없음 |
| 8 | ATL:19, ATL:24, ATL:28 | AI 제안·설계 | "색으로만 상태 구분 금지", "포트 색/형태만으로 신호 호환성 판단 금지" | 부분 | DESIGN_SYSTEM_V1:26 "색은 매체만, 상태는 밝기·테두리". 포트 호환은 모델의 `domain`·`accepts`로 판정(RM:67 T03-1, `model/types.ts`). 화면에서 색 말고 다른 표시도 함께 나오는지는 직접 보지 않음 |
| 9 | ATL:47-50 | 운영 규칙 | 사용자가 거절한 생성 시안("다 거기서 거기")을 명세로 인용 금지 | 보류·범위 밖 | 문서 규칙. 코드로 판정할 수 없음 |
| 10 | A11:7, A11:8 | 승인된 결정 (DL-063) | 부분 적용 때 "필수 의존성·선택 연결·전파·충돌 … 표시", 충돌이면 AI가 격리 작업본에서 재매핑 제안, 권한·현재 버전 다시 확인 | 부분 | 있음: `loop/merge.ts` 3-way pull(충돌을 나란히 보여 주고 기본은 원래 유지, 노드 보호), `loop/cut.ts` 의존성 자르기, `model/session.ts`·`history.ts` 제안의 baseRevision 다시 확인. 충돌 때 AI가 재매핑·브리지 변경안을 **자동으로** 만들어 주는 기능은 찾지 못함 |
| 11 | A11:8, ARCH:38, ARCH:83 | 승인된 결정 / AI 제안 | 여러 앱 변경을 한 번의 원자적 Undo로 된다고 보장하지 않음. "송신 성공 ≠ 외부 앱 적용" | 구현됨 | `desktop/connections.cjs:697` ackWaitMs 3000 → "결과 불명". `app/src/app/external-undo-unknown.test.ts`, `loop/external-history.ts` |
| 12 | A11:96-97 | 승인된 결정 (DL-065) | 자체 AI-first Max/TD형 재구현을 우선 주개발로, 외부 도구는 옵션 어댑터 | 부분 (뒤 결정으로 바뀜) | 이후 AGENTS.md 2026-11-01(Issue #30)이 "실제 Max/TD/Blender 연결 개발 계속"을 지시함. 지금 코드는 외부 연결(`desktop/connections.cjs`, `integrations/*`)과 자체 계산(`loop/sim-live.ts`, `fm.ts`, `particles.ts`, `form3d.ts`)이 함께 있음. 그 자체로 어긋났다고 보지 않음 |
| 13 | A11:12, A11:35, A18:33 | AI 제안·설계 | GUI·CLI·AI가 같은 명령·상태 경로를 씀 | 부분 | `loop/templates.ts:2` "화면·CLI·AI가 같은 목록", 모든 편집이 `model/commands.ts`의 명령/거래를 거침. 독립 CLI 실행 파일이 있는지는 이 조각에서 확인하지 않음 |
| 14 | A11:40, ARCH:20 | AI 제안·설계 | 외부 앱 기능 탐색, 실패·미지원 경계를 드러냄 | 부분 | `integrations/live-max/cw_live.js:134,194` "this Live may not support …"처럼 미지원을 말로 알림. 앱·버전별 Capability Registry는 없음 |
| 15 | A11:39, PD8:17-19, PD8:27, PD8:44 | AI 제안 / 운영 규칙 | 실제 원본·장치에 자동으로 반영하지 않음. "있는 클립·값은 덮지 않음" | 구현됨 | `cw_live.js:116`(그사이 바뀐 값은 덮지 않음), 빈 칸 검사 `has_clip`(약 132·162줄), 곡 줄 겹침 거절(약 190줄); `cw_max_patch.js:104,106`(범위 밖·그사이 바뀐 값 거절) |
| 16 | A11:90, INT:144 | AI 제안 / 운영 규칙 | Max/TD를 디컴파일·역공학하지 않음. 동작을 관찰해 다시 만듦 | 구현됨 (짐작) | Max 쪽은 공개 [js] Patcher API로만 읽음(`cw_max_patch.js`, `loop/max-to-expr.ts`). 디컴파일 코드는 찾지 못함. 없다는 것을 증명할 수는 없으므로 짐작 |
| 17 | CH:5-9, CH:100, DTS:63 | 사용자 원문 | "내가 다음이라고 하지 않아도 계속 다음걸 구상 … 깃허브에 정리" — 시간당 자동 설계 등록 성공 주장 | 보류·범위 밖 | 외부 예약 작업(ID 6aebe9e7…)이라 코드로 판정할 수 없음 |
| 18 | CH:37-43, CH:3, D002:125 | 사용자 원문에서 나온 운영 규칙 | 의미·미학 축소, 철학 충돌, 비용, main 병합, 예상 못 한 UI 자동 교체 = PENDING-USER. "형식적 '좋아/다음'을 승인 증거로 일반화하지 않음" | 보류·범위 밖 | 운영 규칙. 코드로 판정할 수 없음 |
| 19 | OC:3-5, OC:77, CH:55, D002:15, D010:31 | 사용자 원문 + 승인된 결정 (OPEN-CREATIVE/SIMPLE) | "가능성은 활짝 … 너무 복잡해지게 만들지는 말자" — 이름 붙인 기능마다 새 엔진·DB·패널을 만들지 않음 | 부분 | 좋은 예: Ableton·Max가 TD와 같은 구조 보기·저장소를 다시 씀(`td-structure-view.tsx` `structureStores`, PD8:9). 걱정: 화면 단위가 많이 늘어남(`four-panel`, `mesh-panel`, `fragment-bench`, `picture-mix-ui`, `route-ui`, `stream-ui`, `skill-tools` …). 실제 사용자 조작 비용은 측정한 적 없음(OC:47) |
| 20 | CH:49, OC:46, A24:15, A24:40, EVAL:85, D010:91 | 승인된 결정 | 무목적 실험을 취향·점수로 수렴하거나 삭제하지 않음 | 구현됨 | `loop/branch-compare.ts` "점수·순위·추천 없음", `loop/law-variants.ts` "고르는 기준 없음 … 실행할 수 없는 후보도 남김", `loop/start.ts` "취향으로 거르지 않는다", `loop/ai-observe.ts` "취향·점수 없음" |
| 21 | OC:18, OC:33, CH:50 | 승인된 결정 | 간소화해도 노드·코드·상태 직접 편집을 없애지 않음 | 부분 | Inspector(`inspector.tsx`), 식 노드(`model/expr.ts`), 외부 구조 보기·값 바꾸기, 상태 꺼내기(`loop/cut.ts`). 실제 DSP·셰이더 코드를 노드 안에서 고치는 기능은 아직 없음 |
| 22 | OC:34, ARCH:15, D002:106 | 승인된 결정 | AI를 창작의 필수 관문으로 만들지 않음 | 구현됨 | AI 없이 직접 편집하는 경로: `app/node-tools.tsx`, `model/commands.ts`, 키보드 Delete·Ctrl+Z(`App.tsx:587-588`) |
| 23 | OC:62, CH:53 | AI 제안·설계 | 모델은 필요할 때만 부르고 늘 켜 두지 않음 | 부분 (짐작) | 로컬 AI(Ollama 11434)는 요청할 때만 HTTP로 부름(`desktop/connections.cjs:11`). 여러 모델을 고르고 불러오는 관리 기능은 확인하지 못함 |
| 24 | INT:12 | 사용자 원문(인터뷰 요약) | 끌어다 놓기 기본은 "움직이는 방식"; 장면 그대로·여러 방식 미리보기·연결만도 됨 | 구현됨 | `loop-ui.tsx:164` "장면 그대로 붙이기", `App.tsx:565-567` 여러 방식 미리보기(고르기 전에는 작품을 바꾸지 않음), `preview-ui.tsx` |
| 25 | INT:15 | 사용자 원문(인터뷰 요약) | 공연 중 실행이 안 되면 이전 결과를 유지하고 조용히 알림 | 부분 | `loop/shadow.ts`: prepare가 실패하면 작품은 그대로, 늦으면 기본 'cancel'. 공연 모드, "그 부분만 멈추기"·"깨진 대로" 선택지는 없음 |
| 26 | INT:19 | 사용자 원문(인터뷰 요약) | "왜 이렇게 됐지?" 구조 강조 + AI 설명(매뉴얼/AI 탭), 원인 후보를 하나씩 꺼 보기 | 부분 | `app/cause-probe.ts` 잠깐 꺼 보기 있음. `manual-panel.tsx`·`manual-data.ts` 있음. 구조 강조와 AI 설명이 동시에 나오는지는 확인하지 못함 |
| 27 | INT:21 | 사용자 원문(인터뷰 요약) | AI가 만든 새 도구는 사용자가 "저장"할 때만 남음 | 부분 (확인 안 됨) | `app/skill-tools.tsx`, `loop/skill.ts`가 있음. 저장할 때만 남는지는 이 조각에서 검증하지 못함 |
| 28 | INT:25, 44:70 | 사용자 원문 + 승인된 결정 | "버튼을 늘리기보다 우클릭 메뉴 적극", 우클릭과 단축키를 함께 | 구현됨 | `app/context-menu.tsx`, 라이브러리 우클릭 항목(`loop-ui.tsx:164-174`), 단축키 C(잡기)·L(라이브러리)·Ctrl+Z·Delete·Alt+숫자·Tab(`App.tsx:584-588`, `view-preferences.ts:77`) |
| 29 | INT:27, INT:29 | 사용자 원문(인터뷰 요약) | 잡는 길이를 그때그때 조절(기본값 있음); AI가 이름을 짓고 사용자가 고침 | 부분 | `loop/capture.ts`: `CAPTURE_LENGTHS [5,10,30,60]`, 기본 10. `autoName`은 **규칙 기반이고 AI가 아님**(capture.ts:63에서 그렇다고 밝힘). 이름 고치기(`renameItem`, `nameEdited`) 있음 |
| 30 | INT:32 | 사용자 원문(인터뷰 요약) | 라이브러리; 마우스를 올리면 작은 미리보기 창 | 구현됨 | `loop-ui.tsx:211`(onMouseEnter), `loop-ui.tsx:254-256`(`library-hover` + Sparkline) |
| 31 | INT:33 | 사용자 원문(인터뷰 요약) | 한 조각을 여러 곳에 꽂은 뒤 고치면 기본은 따로, 원하면 묶어서 함께 | 부분 (확인 안 됨) | 꽂은 곳마다 따로 Mapping이 생김(`loop-ui.tsx:273-301`). "묶어서 같이 바꾸기"는 찾지 못함 |
| 32 | INT:34-35 | 사용자 원문(인터뷰 요약) | 세기 조절(우클릭 슬라이더·휠·끌기); Ctrl+Z·우클릭 삭제·잠깐 끄기·끌어내 버리기 | 부분 | 세기 슬라이더, "똑같이↔새롭게", "잠깐 끄기/다시 켜기", 빼기(`loop-ui.tsx:292-301`) 모두 Undo 대상. 우클릭 슬라이더·휠·끌어내 버리기는 확인하지 못함 |
| 33 | INT:47, ARCH:43 | 사용자 원문(인터뷰 요약) | AI 적용: "작은 변경은 바로 / 큰 변경(구조)은 승인, 급진 실험 중에는 바로, 상황별 설정", 되돌리기·기록은 늘 남김 | 구현됨 | `loop/ai-apply-policy.ts`(값만 8개 이하면 바로, 구조는 검토, 실험 복사본에서는 바로, 설정 3가지), `app/panels.tsx:98,183` |
| 34 | INT:48 | 사용자 원문(인터뷰 요약) | AI 말투를 설정에서 고름 | 안 됨 | 말투 설정 코드 없음(grep) |
| 35 | INT:53 | 사용자 원문(인터뷰 요약) | 껐다 켜면 되돌리기 기록은 초기화; 분기와 잡은 것은 남음 | 구현됨 | `app/version-save.ts:1` "버전 안의 실행 취소 기록은 저장하지 않는다"; 버전은 `recovery.ts`로 자동 저장, 라이브러리는 localStorage에 남음 |
| 36 | INT:54 | 사용자 원문(인터뷰 요약) | 자동 저장 + 이름 붙여 저장 + 직접 저장(Ctrl+S) | 부분 | 자동 저장·복구(`recovery-ui.tsx:30-44`)와 파일로 저장 있음. **Ctrl+S 단축키가 없음**: `App.tsx`의 키 처리는 Ctrl+Z만 다루고, `desktop/main.cjs`에도 accelerator가 없음 |
| 37 | INT:58 | 사용자 원문(인터뷰 요약) | 비상 버튼(소리 끄기·화면 검게·안전 상태·장치 멈춤 조합)을 설정 | 안 됨 | 비상/panic/emergency grep 0 |
| 38 | INT:59 | 사용자 원문(인터뷰 요약) | MIDI 연결: 우클릭 후 노브 돌리기(learn), 말로 | 안 됨 | requestMIDIAccess·learn 코드 없음 |
| 39 | INT:77-79 | 사용자 원문(인터뷰 요약) | 어두운/밝은 화면을 설정에서 고름; 한국어/영어 전환; Windows·Mac·Linux | 안 됨 | `app/src/index.css:28`이 `color-scheme: dark`로 고정. i18n이나 언어 전환 없음. Mac·Linux 빌드는 확인하지 못함(`desktop-package.ps1`은 Windows용) |
| 40 | INT:98, INT:101-103 | 사용자 원문(인터뷰 요약) | 처음 켜면 AI 추천이나 랜덤 생성(구조부터 랜덤); 추천 기준은 취향 무관·지금 환경·라이브러리 조합; 다시 굴리기·일부만 다시 | 부분 | `loop/start.ts`: 구조부터 랜덤. 추천은 "규칙 기반이며 실제 AI가 아니다(UI에 표시)". 날씨·센서 같은 환경 반영과 "좋은 부분은 남기고 일부만"은 확인하지 못함 |
| 41 | INT:97 | 사용자 원문(인터뷰 요약) | 단축키는 익숙한 프로그램과 비슷한 것을 기본으로, 사용자가 바꿀 수 있게 | 안 됨 | 단축키가 코드에 고정돼 있음(`view-preferences.ts:77-100`, `App.tsx:584-588`). 사용자가 바꾸는 keymap 없음 |
| 42 | INT:104 | 사용자 원문(인터뷰 요약) | 결과 화면에서 직접 만진 손동작 자체를 재료로 잡아 다른 곳에 꽂음 | 부분 (확인 안 됨) | `loop/gesture-control.ts`가 있음(노브 묶음). 손동작 기록을 조각으로 잡는지는 이 조각에서 검증하지 못함 |
| 43 | INT:107-110 | 사용자 원문(인터뷰 요약) | 장면 저장/전환(즉시·서서히·박자·노브로 섞기), 템포, Ableton Link·MIDI 클록 | 부분 | Live 재생 위치를 따라가는 기능만 있음(`app/transport-follow.ts`, PD8:30이 "Link 아님"이라고 밝힘). 장면 시스템·장면 전환·MIDI 클록은 없음 |
| 44 | INT:119 | 사용자 원문(인터뷰 요약) | 옮긴 움직임: 노브 하나로 "똑같이 따라함 ↔ 같은 성격으로 매번 새롭게" | 구현됨 | `model/types.ts:234` novelty, `loop-ui.tsx:299` 슬라이더(Undo 대상) |
| 45 | INT:125, INT:132 | 사용자 원문(인터뷰 요약) | "막 해 봐"로 펼친 결과 중 고르지 않은 것은 끌 때까지만 남고, **별표 표시한 것만 계속 남음**; 여러 결과를 펼쳤을 때 클릭한 것만 소리 | 어긋남 (경미, 안전한 쪽) | 별표 기능이 없음(별표·starred grep 0). 법칙 후보·버전(`loop/law-variants.ts`, `branch.ts`)은 모두 버전으로 남고, `recovery.ts:62` 기준 최근 32개가 자동 저장됨. 사용자가 정한 "고르지 않은 것은 사라짐 / 별표만 남음" 규칙과 다름. 클릭한 것만 소리는 확인하지 못함 |
| 46 | INT:135 | 사용자 원문(인터뷰 요약) | 패널을 자유롭게 옮기고 배치를 이름 붙여 저장("작업용"·"공연용"), 모니터 여러 대 | 부분 | 자유 이동·도킹 있음(`free-panel.tsx`, `dock-model.ts`). 이름 붙인 배치 프리셋 없음, 여러 모니터(getAllDisplays) 없음 |
| 47 | INT:137 | 사용자 원문(인터뷰 요약) | 갑자기 꺼지면 다시 켤 때 복구하고 **왜 꺼졌는지도** 알려 줌 | 부분 | 복구는 있음(`recovery-ui.tsx:24`). 꺼진 이유 알림은 없음(`main.cjs`에 render-process-gone 같은 처리 없음) |
| 48 | INT:66, INT:72-73 | 사용자 원문(인터뷰 요약) | 무엇을 얼마나 오래 기록할지 사용자가 설정; 공유할 때 녹음·녹화는 기본으로 뺌 | 안 됨 | 기록 설정 UI 없음(LIM:34 MAX_MOMENTS 300 고정). docs `GAP_UI28` 목록도 "기록 설정"을 없는 것으로 적음 |
| 49 | INT:116 | 사용자 원문(인터뷰 요약) | 비싼 AI 요청은 물어봄, 남은 사용량 표시 | 안 됨 | 사용량 표시나 비용 확인 코드를 찾지 못함 |
| 50 | INT:76, INT:143 | 사용자 원문(인터뷰 요약) | Blender 코드를 쓰지 않고 우리 코드로 다시 만듦(배포 자유) | 구현됨 (짐작) | Blender와는 bpy 브리지 스크립트(`integrations/blender_bridge.py`)로만 연결하고, Blender 소스 복사본은 없음 |
| 51 | INT:39, INT:45 | 사용자 원문(해석 확인 중) | 아주 세부적인 조정은 외부 프로그램으로 넘김 ↔ "복제해서 우리 것으로" | 보류·범위 밖 | 문서가 "확인 중"이라고 적음. 이후 #30에서 실제 연결 개발로 이어짐 |
| 52 | DTS:29-35 | 사용자 원문 | AI 호출은 "노드 파라미터같이 … 최소 단위에다가 … 아쉬운" — 파티클·오디오처럼 의미 있는 기능 묶음 안에 넣음 | 구현됨 (시제품 2묶음) | `app/ai-groups.ts`: 'particle-behavior'·'audio-timbre' 묶음, 주석 "not a universal node/parameter-button policy". 실제 묶음 목록과 조작성은 DTS:35가 G2(나중)로 미룸 |
| 53 | DTS:10, DTS:49, DTS:56 | 사용자 원문 | 지금 정하기 어려운 것은 적용 단계에서 결정; "너무 무겁다 싶으면 c로"; "가능성은 활짝 … 복잡하게 만들지는 말자" | 보류·범위 밖 | 운영·계획 원칙. 코드로 판정할 수 없음 |
| 54 | D002 전체(특히 59, 77, 92, 125) | AI 제안·설계 (PROVISIONAL) | 시연을 도구로: 자동 저장 금지, 도구 버전을 올려도 옛 작품에 전파 금지, AI가 추론한 규칙과 사용자 규칙을 분리 | 보류·범위 밖 | 문서가 NOT IMPLEMENTED라고 밝힘. 관련 조각(`pd10-tool.test.ts`, `skill-tools.tsx`)은 있으나 이 설계를 검증한 것은 아님 |
| 55 | D010 전체 | AI 제안·설계 (PROVISIONAL) | 현상 정체성: 출력·인과·계보·의미 네 축을 구분, UNKNOWN과 FALSE를 구분 | 보류·범위 밖 | 문서가 NOT IMPLEMENTED/NOT VERIFIED라고 밝힘 |
| 56 | A24:110-113 | 승인된 결정 (DL-072, UX-PHENOMENON-01 D) | 가벼운 포착 + 선택적 AI 해석 + 증거 수준을 나눈 원인 추적·격리 실험 + 도구화 + 분기/부분 채택; "고정된 도구/프리셋으로 제한하면 안 된다" | 부분 | 있음: `loop/capture.ts`, `loop/fidelity.ts`(deterministic-mock/approximate 등급, "복원하지 않는 것" 명시), `app/cause-probe.ts`, `loop/inverse.ts`·`invent.ts`("원래 원리라고 이름 붙이지 않는다 — 후보"), `loop/cut.ts`, `loop/merge.ts`. 시간주파수 대역·공간 영역 브러시 포착은 찾지 못함 |
| 57 | A24:59, A24:96 | 승인된 결정(DL-072 일부) | '한 픽셀=한 노드'로 가정하지 않음; 인과가 불분명하면 '원본 발견'이라고 주장하지 않음 | 구현됨 | `loop/fidelity.ts:2-8`, `loop/invent.ts:5`, `App.tsx:478`("외부 프로그램·실제 소리 상태는 복원 안 함") |
| 58 | A24:77, ARCH:27, A18:39 | AI 제안 / 승인된 결정(RT-01 D) | 오디오 RT callback 안에 디스크 I/O·AI 분석·GPU readback을 넣지 않고, LLM은 RT 밖에서만 | 구현됨 (구조상, 짐작) | 소리는 Web Audio 매개변수로 내고, AI는 데스크톱 IPC로 따로 비동기 호출함. `loop/shadow.ts:14-16`이 오디오 callback 안 교체를 하지 않는다고 밝힘 |
| 59 | A18:63, A18:26 | 승인된 결정 (DL-068 RT-01 D) | 빠른 값 경로 / 느린 구조 경로 + shadow 준비 + 경계에서 적용 + fallback | 부분 | `loop/shadow.ts`: prepare→arm→commit, 경계·늦음 정책(defer/cancel/asap), 충돌이면 적용하지 않음. `fast-path.test.ts`, `shadow.test.ts`. 실시간 스레드 컴파일, 상태 옮기기·크로스페이드, xrun 측정은 없다고 스스로 밝힘 |
| 60 | A18:47, RM:73 | AI 제안 (RT-01 일부) / 승인된 결정 (MODEL-20261031-001) | 사람과 AI가 같은 곳을 고치면 내 값이 사라지지 않음; 기준 판이 낡으면 거부 | 구현됨 | `shadow.ts:7-8`(겹치면 'conflict', 사람 손 조작을 덮지 않음), `model/session.ts:382-392`(적용 검사), Live·Max의 "changed … since the app saw it" |
| 61 | A18:44, A18:46 | AI 제안·설계 | 실제로 들리거나 보이는 판(revision)을 알려 줌; 이미 나간 빛·소리는 되돌릴 수 없음 | 부분 | `shadow.ts:12` 요청·준비·목표·적용 시각을 시계 이름과 함께 기록. 화면에서 "지금 들리는 판"을 보여 주는지는 확인하지 못함 |
| 62 | A20:78-79 | 승인된 결정 (DL-070 LAT-01 D) | 엔진 추정 + 장치·경로 수동 오프셋 + 필요하면 실측; 추정·측정·더해진 기다림을 따로 공개 | 부분 | LIM:57-67 지연 예산 표가 "코드로 셈/loopback 측정/미확인" 등급을 나눔. `frame-times.ts`(p95, 300바퀴), `external-picture.tsx` p95. 장치 프로필·수동 오프셋·광학/오디오 루프백 실측·Interactive/Sync/Offline 정책은 없음 |
| 63 | A20:10, A20:59 | 승인된 결정(DL-069/070 범위) | 0ms·완벽한 동기를 약속하지 않음; 측정 없이 '측정됨'이라고 쓰지 않음 | 구현됨 | PD8:30 "Link 아님(0.1초 안팎 어긋남)", `shadow.ts:16` "샘플 정확 적용이 아니다", LIM:53 "지연 예산 정하지 않음(측정 전)" |
| 64 | LIM:3, LIM:78 | 운영 규칙 (Claude 작성) | 상한에 닿으면 "말없이 자르지 않고 알림"; "넘으면"이 "말없이 자름"이면 고칠 대상 | 부분 | 알림이 있는 곳: 라이브러리 200(`library.ts:211,248`), 버전 32(`recovery.ts:83`), 목소리 8(`plan.ts:134`), 잇기 8(`route-ui.tsx:58`), 읽을 때 넘친 것은 원래 기록 보관(`library-hooks.ts:25`). 표에 "잘라서 냄/보냄"으로 적힌 곳(FM 변조 지수·깊이, 움직임 배율 16)은 자름. stream은 `capped` 표시가 있으나 FM 자름의 화면 알림은 확인하지 못함. 저장된 라이브러리 이름이 120자를 넘으면 읽을 때 조용히 잘림(`library.ts:145`) |
| 65 | LIM:8-36 | 운영 규칙(완료 주장) | 상한 값과 위치 표 | 구현됨 (작은 위치 오기 1개) | 모두 코드와 값이 같음: MAX_ITEMS 200, MAX_NAME/TAG/TAGS 120/40/16, MAX_EXTERNAL_OPS 120, MAX_THUMB_CHARS 64K, 16MB, 32, MAX_LINK_ROUTES 8, maxFrameBytes 4MiB, maxStructureBytes 2MiB, `_BLENDER_MAX` 1280², ackWaitMs 3000, 30fps, 8192 B/16개, UDP 256 B, MAX_MOMENTS 300, MAX_INDEX 20, MOTION_MAX 16, MAX_VOLUME 0.5, MAX_VOICES 8, 8000 Hz, 깊이 64. **오기:** MAX_PROJECT_BYTES는 `model/session.ts`가 아니라 `model/format.ts:44`에 정의되고 session.ts는 다시 내보내기만 함 |
| 66 | LIM:38-55 | 운영 규칙 / AI 설계 (COMBINE-01) | Blender→데스크톱→TD 그림 계약(CWR1/CWB1, RGBA, 16..1280, 아래 줄부터, 가장 새 것만, screen 합성) | 구현됨 / 실제 PC 필요 | `blender_bridge.py:26,174`, `touchdesigner_setup.py:176`(FLIP_ROWS False), `:196,211`(composite screen), `:274`. 실제 줄 방향과 색이 맞는지는 실제 TD에서 그림이 뒤집히거나 색이 다른지 봐야 함(문서도 "real-app 2.7"이라고 적음) |
| 67 | LIM:63 | 운영 규칙(측정 주장) | 데스크톱→Blender 10ms마다 확인(loopback p50 6~7ms) | 구현됨 / 실제 PC 필요 | `blender_bridge.py:57-58` FAST_TICK_SECONDS 0.01, FAST_FOR_SECONDS 1.0. 실제 Blender 타이머 정밀도는 사용자 PC에서 확인해야 함 |
| 68 | PD8:9, PD8:64 | AI 설계(Claude 결정) + 사용자 원문 "TD·Blender 연결하듯이" | Ableton 7423·Max 7424, TD와 같은 프레임(CWS1/CWV1/CWK1/CWC1), 같은 구조 화면 탭; 인사의 role로 포트마다 맞는 프로그램만 받음 | 구현됨 | `desktop/connections.cjs:1217`(포트), `:859-952`(role 검사·거절 사유), `cw_max_net.js:17,33,56`, `td-structure-view.tsx` `structureStores` |
| 69 | PD8:26 | AI 설계 | 작품 소리 → 16비트 48kHz WAV → 새 파일만 → Live 빈 오디오 칸 | 구현됨 / 실제 PC 필요 | `app/render-wav.ts:48`, `cw_live.js:133-134`. 문서도 "real-app 대기"라고 적음. 실제 Live 12에서 `create_audio_clip`이 되는지 봐야 함 |
| 70 | PD8:28-29 | AI 설계 | Max 계산 상자 → 우리 식, 우리 식 → **새** Max 패치 창(사용자 패치는 그대로) | 구현됨 / 실제 PC 필요 | `loop/max-to-expr.ts` + `max-to-expr.test.ts`. 반대 방향은 문서상 real-app 대기 |
| 71 | PD8:30 | AI 설계 | 결과 시계를 Live 재생 위치에 맞추기(켜고 끔, 0.25초 넘으면 뛰어 맞춤) | 구현됨 / 실제 PC 필요 | `app/transport-follow.ts` + `transport-follow.test.ts` |
| 72 | PD8:2, PD8:46-58 | 운영 규칙(완료 주장) | "NOT COMPLETE — UAT-LIVE-01 미실행"; 실앱 확인표: 클립 만들기·값 왕복·Undo·Max 구조 **됨** | 실제 PC 필요 | 코드는 있음. 노트 하나, 소리 세기, Live 재생 위치, 세트 다시 열기는 문서도 "못 해 봄"이라고 적음. 실제 Live·Max에서 해당 표 항목을 다시 해 봐야 함 |
| 73 | PD8:65 | AI 관찰 | Max를 끌 때 "저장할까요?"가 뜸 → 원본 보호를 위한 "저장 안 함" **안내 필요** | 안 됨 | 앱·README에 그 안내 문구가 없음(grep) |
| 74 | PD8:41, PD8:24-25 | AI 설계(범위 표시) | Live 오디오 입력 분석, VST3 왕복, Link, 그래프 → Live 연속 흐름, UAT-LIVE-01은 아직 없음 | 보류·범위 밖 | 문서가 "아직 없음"이라고 밝힘. 코드에도 없음 |
| 75 | RM:4 | 운영 규칙 | 순서의 정본은 PLAN_20261103(A→B→C→D→E); UI-001 Task 기록은 이력 | 보류·범위 밖 | 계획 문서 |
| 76 | RM:76-109 | 운영 규칙(상태 주장) | T04·T06·T07·T08·T09·T10·T11·T12·T13 = "TODO" | 어긋남 (문서가 낡음) | 코드에는 Inspector Follow/Pinned(`inspector.tsx:93-101`), 실험 분기·부분 채택(`branch.ts`, `merge.ts`), 저장 형식·손상 거부(`model/format.ts` too-large/too-deep), AI 제안 검토·적용(`panels.tsx`)이 있음. 코드가 요구와 어긋난 것이 아니라 **ROADMAP 상태 칸이 갱신되지 않은 것**. 각 Task를 완료 조건대로 검증한 기록은 이 조각에 없음 |
| 77 | RM:82 | 운영 규칙(완료 주장, T05) | Result 기본, Tab/버튼 전환, 분할·비율, 보기 local 저장 | 구현됨 | `view-preferences.ts:77-100`(Tab·Alt+숫자), 저장(`view-preferences.ts:60-66`), e2e `views.spec.ts`, `fit.spec.ts` |
| 78 | RM:55, RM:67 | 승인된 결정(T03 설계) | `src/model`에 React·DOM import 0; single 포트 다중 연결은 구조 오류 | 구현됨 | `app/src/model`에서 react·@xyflow import grep 0(window/document 문자열은 변수 이름일 뿐). 포트 검사는 `model/validate.ts`, `model.test.ts` |
| 79 | RM:73 | 승인된 결정(MODEL-20261031-001) | AI 제안 dryRun, baseRevision, stale read 거부, AI 적용 = Undo 1단계 | 구현됨 | `model/session.ts`·`model/history.ts`(dryRun/baseRevision), `session.test.ts`, `commands.test.ts` |
| 80 | ARCH:20-41 | AI 제안·설계 (PROPOSED) | discover→inspect→plan→preview→apply→observe→validate→revise→record 계약, Capability Registry | 부분 | `loop/templates.ts`(한 출처 capability 목록), `loop/ai-plan.ts`(구조 제안 계약 + 제한된 고치기 반복), `loop/ai-observe.ts`(실제로 돌려 보고 observe→validate). 앱·버전·권한 레지스트리와 외부 앱 공통 계약은 없음 |
| 81 | EVAL 전체 | AI 제안·설계 (PROPOSED) | A/B/C 비교 실험, TEST 01~04, Run Manifest | 보류·범위 밖 | 문서가 "실제 실험 미수행"이라고 밝힘 |
| 82 | ARCH:112, EVAL:119 | 운영 규칙 | "구현/stub tested/real app verified/user observed/independent review"를 나눠 적음; 실제로 확인 안 된 것을 "verified"로 표시하지 않음 | 부분 | PD8, LIMITS는 등급을 나눠 적음(loopback/fake-sdk/real-app 대기). 다른 문서는 이 조각 밖이라 확인하지 않음 |

## 상태별 개수 (82항목)

| 상태 | 개수 |
|---|---|
| 구현됨 (짐작·실제 PC 필요가 같이 붙은 것 포함) | 31 |
| 부분 | 28 |
| 안 됨 | 8 |
| 어긋남 | 2 (#45 별표 보관 규칙 다름, #76 ROADMAP 상태 낡음) |
| 보류·범위 밖 | 12 |
| 실제 PC 필요 (단독) | 1 (#72) |

"구현됨 / 실제 PC 필요"(#66, 67, 69, 70, 71)는 구현됨으로 셌다. 실제 Live·Max·TD·Blender에서 다시 확인해야 한다. 어떤 항목은 두 상태에 걸쳐 있지만, 개수는 각 항목의 첫 상태로 셌다.

## 가장 중요한 문제 (사용자 원문·승인된 결정 중 어긋남/안 됨/부분, 심각한 순)

1. **"막 해 봐" 결과 보관 규칙이 사용자 규칙과 다름** (#45, INT:125). 사용자가 정한 규칙은 "고르지 않은 것은 끌 때 사라지고, 별표 한 것만 남는다"이다. 지금은 별표 기능이 없고, 후보 버전이 최근 32개까지 모두 자동 저장된다(`recovery.ts:62`). 데이터를 지우지 않는 쪽이라 위험은 낮지만, 사용자가 정한 규칙과 다르다.
2. **시각 디자인 전면 교체는 첫 판까지만** (#3, 44:65-77, USER_APPROVED VISUAL-REDESIGN-01). `design.css` 디자인 시스템 v1은 적용됐지만 문서 스스로 "최종 확정 아님"이라고 한다. 노드·포트·노브·메뉴·AI 검토 같은 컴포넌트 전부를 새로 그렸는지, Windows에서 어떻게 보이는지는 실제 화면으로 확인해야 한다.
3. **인터뷰의 공연·환경 요구 다수가 없음** (#37, 38, 39, 41, 43, 46, 47, 48, 49; INT:58·59·77-79·97·107-110·135·137·66·116). 비상 버튼, MIDI learn, 밝은 화면·한/영 전환, 단축키 바꾸기, 장면 시스템·MIDI 클록, 이름 붙인 배치·여러 모니터, 꺼진 이유 알림, 기록 설정, AI 사용량 표시가 없다. 장기 요구이고 계획상 후속일 수 있지만, 코드에는 없다.
4. **DL-063 / DL-070 / DL-068 승인 방향은 일부만 구현됨** (#10, #62, #59). 충돌 때 AI가 격리 작업본에서 재매핑안을 만드는 기능이 없다. 장치 지연 프로필·수동 오프셋·물리 실측이 없다. RT 쪽 상태 옮기기·크로스페이드가 없다. 셋 다 코드 안에서 정직하게 "아직"이라고 표시돼 있다.
5. **Ctrl+S 직접 저장과 AI 자동 이름이 요구와 다름** (#36, #29; INT:54, INT:29). Ctrl+S 단축키가 없다. 잡은 것의 자동 이름은 AI가 아니라 규칙 기반이다(화면에 그렇게 밝힘).
