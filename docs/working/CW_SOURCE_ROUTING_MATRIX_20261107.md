# Creative Workstation — 전 PD·CW 원문 연결·실행 책임표 (2026-11-07)

> **작업 방법:** 이 문서의 A절 소스 별칭은 실제 파일·Issue·PR 및 찾을 절/ID를 뜻한다. B절 16개 PD와 C절 101개 CW 모두에서 해당 원문 전문과 최신 정정을 읽고 실제 코드를 구현해야 한다. 요약·테스트 개수만 읽고 DONE 금지. 이 표를 **개발의 출처 라우팅 지도**로 쓰고 세부 원문을 잘라 버리거나 기각 대안을 새 기능으로 구현하지 않는다.

> `archive/NN_*`의 단일 실제 파일명·원문 섹션과 고정 SHA 행번호는 [ARCHIVE_SECTION_INDEX_20261107.md](ARCHIVE_SECTION_INDEX_20261107.md), 원본 파일과 ref는 [GITHUB_SOURCE_INVENTORY_20261107.md](GITHUB_SOURCE_INVENTORY_20261107.md), 151개 이슈 댓글 ID는 [GITHUB_ISSUE_COMMENT_INDEX_20261107.md](GITHUB_ISSUE_COMMENT_INDEX_20261107.md), PR 댓글은 [GITHUB_PR_COMMENT_INDEX_20261107.md](GITHUB_PR_COMMENT_INDEX_20261107.md). **Source를 찾아 기록한 것과 모든 문장을 최종 확정·구현했다는 것은 다르다.**

## A. 출처 별칭: 실제 자료·읽을 부분

| 별칭 | 정확한 원본 자료·섹션 | 반드시 파악할 내용 |
|---|---|---|
| PHIL | docs/working/PROJECT_VISION.md; AGENTS.md; docs/working/OPEN_CREATIVE_SIMPLE_INTERACTION_PRINCIPLE.md; docs/archive/22_*,23_* | 사용자 철학·예술적 목적·최신 수정 원문 |
| DL | docs/archive/03_의사결정기록_연대기_채택보류폐기.md 의 DL-001~063,065~073; docs/archive/00_새대화_인계안내.md 의 DL-064 | 73개 ID 당시 승인/기각/유예; 최신 #40과 비교 |
| INTR | docs/working/USER_REQUIREMENTS_INTERVIEW.md, Issue #40 comment 6591988840 | 22개 라운드 원문 및 최신 정정 |
| NOW | docs/working/DECISIONS_CURRENT.md, DESIGN_CLAUDE_20261103.md, DECISION_REQUESTS.md, Issue #40 본문/댓글 | 최근 사용자 결정/보류/철회·설계 상태 |
| PAST | docs/archive/00~28 (29개 원문), Issue #7의 댓글 68개 | 과거 구상·대안·반론·실제 검증 |
| CORE | Issue #39/#40, docs/working/UCR_DESIGN_01.md (PR #63), docs/archive/13_*,14_*,15_* | UCR·typed 실행기·한 작품·외부 경계 |
| MEDIA | docs/archive/16_*,17_*,18_*,19_*,20_*,21_* | 매체 간 연결·타입/시간·Fast/Shadow·latency·성능 |
| CAP | Issue #39/#40 CUT/TRAJ/CAP, docs/archive/24_*,25_*,26_*, docs/working/VISUAL01_A_DESIGN.md (PR #63) | 실제 결과 선택·관찰 경계·의존성 Cut·Closure |
| BRANCH | docs/archive/10_*, Issue #40 인터뷰 2·3·8·17·20·21라운드, PR #54/#57/#58 | 브랜치·A/B·부분 채택/의존성·시점 |
| SKILL | docs/archive/08_*,09_*, DL-057~061, PR #51 DOMINO-002 원문 | 스킬 추출/Skill Studio·등록·버전 정책 |
| AI | Issue #46, PR #48 AI_PRO_01_* INDEX/DISCUSSION_HISTORY/ARCHITECTURE/EVALUATION_PROTOCOL/TOOL_CAPABILITY_MATRIX/REPO_GAP, docs/archive/27_*,28_* | 실제 AI 전문 제작/연구·AI 제공자·기기 |
| DOM | PR #51 DOMINO-001~003, Draft PR #54~58 DOMINO-004~010, CORE_PURPOSE_DRIFT_AUDIT, CORE_CREATIVE_EXECUTION_ARCHITECTURE, DOMINO_CORE_PRUNING_DECISION | 새 창작 원리·핵심 CORE/보류 기능 구분 |
| SIX | Draft PR #59 OPEN_ENDED_CREATIVE_CAPABILITIES_FULL_20261106.md | 열린 창작 6개 상세 연구 방향 |
| UI | Issue #33/#35/#36/#37/#38/#45, docs/working/UX_V0_SPEC.md, ROADMAP_UI.md, UI003_*; DL-031~046 | 보기·도킹·정밀 입력·의미 단위 AI 문맥 |
| VIS | Issue #44 comment 6600378614, Issue #47; branch codex/ui-detail-references-2026-11-03의 docs/references/ui-detail/2026-11-03/VISUAL_REDESIGN_MASTER_RECORD_20261104.md §2~10, REFERENCE_ATLAS_22_20261104.md #1~22, CLAUDE_VISUAL_REDESIGN_BRIEF.md §0~6, originals PNG 22장, MANIFEST.md | 전체 시각 재설계·사진 개별 직접 관찰·사용자 거부 시안 |
| GATE | Draft PR #53 DECISION_TIMING_SOURCE_RECORD_20261106.md, DECISION_TIMING_PLAN_20261106.md G0~G5, docs/working/DECISION_REQUESTS.md | 지금 결정/측정·시제품·사용 경험 이후에 판단 |
| AUD | Draft PR #50 COMPREHENSIVE_QUALITY_AND_PHILOSOPHY_AUDIT_20261105.md Q 항목, PR #62/#63 evidence/STATUS_REGISTRY/OPEN_ISSUES | 실제 구현·Mock·코드·테스트·사용자 실기기 구별 |
| RUN | PR #43/#52/#62/#63 changed files 및 cw/p3-p7 docs/working/P3_UCR_SLICE_CW300.md, P4_TIME_LATENCY_CW400.md, P5_CAPTURE_CLOSURE_CW500.md, P6_BRANCH_SKILL_CW600.md, P7_AI_MAKING_CW700.md, P8_OPEN_RULES_CW800.md | 현재 실행코드·실제 결함과 구현 조각 |
| EXTERNAL | Issue #7/#29/#30, docs/working/CONNECT001.md, CONNECTION_STATUS.md, VISUAL01_A_DESIGN.md (PR #63), PR #43/#52/#63, docs/archive/11_*,12_*,13_* | 실제 TD/Blender/Max/DAW/Windows·원본 보호·ACK/Undo |
| EPL | [EXTERNAL_PROJECT_PRINCIPLE_LEARNING_20261108.md](EXTERNAL_PROJECT_PRINCIPLE_LEARNING_20261108.md) §0~10, USER_APPROVED-DIRECTION 2026-11-08; 현재 MASTER_EXECUTION_PLAN의 EPL-01/UAT-EPL-01 | 외부 실물 Max/TD/Blender 프로젝트 보존→구조/실행/인과 실험→Knowledge/Fragment/Skill/새 생성 능력 추출→다른 작품 적용/변형, 원본 확인·가설·미지원 분리 |
| OPS | docs/working/DEV_PROCESS.md, TASKS.md, CURRENT_STATE.md, PLAN_20261103.md; prompts/CLAUDE_MASTERPLAN_SESSION.md; PR #50/#61/#62/#63 | 개발·출시·실제 사용자 작품/문서·테스트/성능 |
| ISSUE | docs/working/GITHUB_ISSUE_COMMENT_INDEX_20261107.md, GitHub Issues #1~47 중 확인된 32건 | 151개 댓글과 ID별 정확 링크 |
| ARCH | docs/working/ARCHIVE_SECTION_INDEX_20261107.md | archive 00~28 실제 목차와 정확한 행 번호 |
| SRC | docs/working/GITHUB_SOURCE_INVENTORY_20261107.md; GITHUB_ALL_BRANCH_SOURCE_DELTA_20261107.md (36개 브랜치 추가/수정 원문); GITHUB_PR_COMMENT_INDEX_20261107.md; GITHUB_PR_CODE_REVIEW_INDEX_20261107.md | 모든 소스 MD/JSON/PNG ref·blob, Draft/PR·토론 |

**EPL-01 신규 원문 라우팅 규칙:** 해당 파일을 PD-04/05/07/10/13 및 CW-205/207/503/507/508/604/605/606/700/703/704/705/1000에서 반드시 직접 열어 §2~5(원리/축적/생성), §7~10(기존 아키텍처·실행 단계/실증/권한)을 검토한다. PD/CW 간 협업은 마스터플랜의 UAT-EPL-01에 따라 추적한다. 정본 파일/설계 링크를 더 이상 구버전 PLAN_20261103만으로 대체하지 않는다.

## B. 제품 납품 단계(PD-00~15)별 필독 원문과 구현 범위

| PD | 착수 시 읽는 자료·구간 | 연결 CW | 실제 수행해야 할 창작 행동 |
|---|---|---|---|
| PD-00 | PHIL·DL·INTR[1/13~16]·CORE·AUD·RUN·SRC·ARCH·ISSUE[#7/#39/#40] | CW-007/300~309 | 진짜 한 작품의 source→Result/소리/3D·AI·해체/조립 구현 경로부터 시작 |
| PD-01 | CORE[archive13~15]·MEDIA[16~21]·NOW[COMBINE-01/VISUAL-01/E4]·INTR[14~16]·UI·VIS[Ref03~05/10~12/18]·RUN | CW-300~309/900~903/100~110 | 한 개의 실제 출력물/합성 결과·동일 graph 시각·PCM·3D |
| PD-02 | AI[Issue #46·PR #48]·INTR[7/13/16/19]·DL[047~053,073]·CORE·DOM[001]·SIX·UI[#33]·RUN | CW-700~707/300/703/800 | 실제 모델 창작 요청→새 graph/code→작품 결과·오류 관찰/수정 |
| PD-03 | CAP[archive24~26, CAP-01]·INTR[3~7/14/16/19]·UI[DL-031~038]·VIS[Ref03~05/13~15]·RUN | CW-500~503/801/805 | Result에서 실제 대상/관계 선택·원인/구조 왕복·직접 조작 |
| PD-04 | CAP[CUT/TRAJ/FRAG/BIND]·INTR[4/5/21]·DL[072]·DOM[004/005/010]·SIX·RUN · **EPL** | CW-502~508/401/407 | 관찰 경계와 의존성 Cut 구별·편집 Closure·진실/추정 |
| PD-05 | CAP[25/26]·MEDIA[16/17]·INTR[2/5/19/21]·DOM[003/009]·BRANCH·SKILL·UI·VIS[Ref19~22] · **EPL** | CW-504~507/604/307/804 | Fragment/생성원리 다른 매체/작품에 실제 재조립·Mapping |
| PD-06 | CAP·BRANCH·CORE·RUN·INTR[2/3/14/19/21]·VIS[Ref20~22]·SIX | CW-306/607/806/1000 | AI 만든 작품 → 선택/뜯기/다른 매체 재조립 → 실제 결과/Undo |
| PD-07 | AI[AI-PRO FULL]·DL[008~023/050~053/073]·DOM[002/003/005]·SIX·SKILL·MEDIA·RUN · **EPL** | CW-703~707/800/605 | 없는 연산 직접 생성/연구/검증과 사용자 정밀 편집 · [MCP/Tripo/vork 도입·비중복 설계](MCP_TRIPO_VORK_INTEGRATION_REVISION_20261107.md) §5 P-MCP-00/B/Tripo |
| PD-08 | DOM[003/008/009]·SIX·MEDIA[16~21]·CAP[25]·CORE·RUN | CW-307/804/300~309 | 값 복사 아닌 상태·시간·상호작용 법칙의 매체 간 이전 |
| PD-08A (PD-08 직후) | **사용자 2026-11-07 직접 긴급 요청** · PD-08/PD-13 · CONNECT001 · integrations/Max · INTERVIEW 17 · MEDIA[16/17/19/20] · [상세 실행 정본](PD08A_ABLETON_MAX_INTEGRATION_20261107.md) · 공식 Live LOM/M4L/Link | CW-100~110/307/400~408/804 + PD-12/13 의존 | **Ableton 최우선**: Live MIDI·Clip·Arrangement·Parameter 양방향, 실제 Audio(VST3 별도), Link/Latency + Max 독립패치 왕복. A0~A7 실앱 인수. 기존 PD-00~15/101 CW 번호 보존 · [MCP Live/Max 후보 선정 및 A0~A6 수정](MCP_TRIPO_VORK_INTEGRATION_REVISION_20261107.md) §3/§5 |
| PD-09 | BRANCH·INTR[2/3/8/16/17/20/21]·DL[056/062/063]·DOM[004/006/008/009]·SIX | CW-600~604/802~804 | 분기·동기 비교·부분 채택/충돌·급진 실험/원본 |
| PD-10 | SKILL·INTR[3/5/19/21]·DL[039~046/057~061]·DOM[002/007]·UI·VIS[Ref10~12/18/19] · **EPL** | CW-605/606/805/905 | 사용자 제스처/AI 새 도구·UI 생성·Skill Studio·삭제/복원 |
| PD-11 | VIS[PNG 22장 전부]·UI[Issue #33/#38/#45]·DL[031~046/054/055]·INTR[3~7/13~16/18/21/22]·GATE·PHIL | CW-900~906 및 관련 화면 CW | 기존 배치 유지·전체 외관 교체·작품/AI/뜯기/재조립 실사용 |
| PD-12 | CORE·MEDIA·EXTERNAL·INTR[1/9/10/13~18]·DL[065~071]·AUD·RUN | CW-300~408/100~110 | 전문 DSP/GPU/control/sensor의 실제 통합 실행·실측 · [vork 실험적 GPU backend/라이선스·성능 게이트](MCP_TRIPO_VORK_INTEGRATION_REVISION_20261107.md) §5 |
| PD-13 | AI·EXTERNAL[Issue #29/#30]·DOM[001/002]·CORE·INTR[6~9/13/18/19]·DL[020/064/065]·AUD · **EPL** | CW-100~110/700~707 | 실제 TD/Blender/Max·사용자 AI 기술자·원본 안전 · [Blender MCP 필수 평가, TDMCP·Tripo·Max/Live MCP, vork](MCP_TRIPO_VORK_INTEGRATION_REVISION_20261107.md) §2~6 |
| PD-14 | OPS·INTR[8~12/13/15/17~22]·DL[023~030]·EXTERNAL·RUN·AUD·GATE | CW-200~209/1000~1005 | 저장·복구·인플레이스 업데이트·출력/배포·제품화/현장 테스트 |
| PD-15 | INTR[9/10/18/20]·DOM[007/008]·OPS·GATE·PHIL | CW-1100~1105 | 공연·설치·원격·협업은 원문 보존하고 실사용 의존·후순위 구별 |

## C. CW 101개별 원문 라우팅

기존 CW 제목과 의존 관계를 그대로 유지한다. **각 CW 행에는 실제 해당 원문·섹션/결정/인터뷰 라운드를 개별 지정**하며, 분기에서만 존재하는 docs/working 원문은 해당 PR head를 사용한다. 새로운 사용자 정정이 발견되면 해당 행과 실제 구현 범위를 확장하고, 출처를 찾지 못한 부분은 UNREAD/REQUIREMENT-GAP 표기한다.


### CW-000~209 (P0·P1·P2): 출처/구체 작업

| CW | 반드시 직접 읽을 정본 구간·결정·이슈/PR | 작업의 실제 필수 결과 |
|---|---|---|
| CW-000 | SRC(전체 ref/문서 blob); ISSUE(#7 전 인계 댓글/#40); AUD(PR #50); RUN(PR #62/#63 현재 head) | main과 실제 Windows·개발 브랜치 SHA/Mock·Unit·Real grade 대조, 사용자 작품 코드 진입점 고정 |
| CW-001 | SRC(원문 177경로 인벤토리); ISSUE(전체 151댓글); ARCH(00~28); DL(001~073); DOM(PR #51/#54~58); VIS(22 PNG) | 과거 논의·보류·기각·설계/코드 branch의 원문 경로 연결, 후속 소스 미등록 금지 ; GITHUB_ALL_BRANCH_SOURCE_DELTA: GitHub 36개 브랜치의 고유 문서/변경 원문을 추가로 대조 |
| CW-002 | PHIL(READ-STAGE-01/PHILOSOPHY-OPS-01); Issue #7 comment 6672920991; NOW; GATE | 각 CW 시작할 때 관련 FULL 원문/사용자 정정 전문 정독·동일 SHA 재사용 및 기록 |
| CW-003 | DL(73개); INTR(22라운드); NOW(결정·정정); GATE(G0~G5); AUD(Q항목) | 승인/제안/미정/기각/코드/자동시험/실기기 판정 분리, 누락 요구 작업에 추가 |
| CW-004 | OPS(DEV_PROCESS.md); ISSUE(#7 검사 병목·댓글 6659116990/6660788433); RUN(브랜치 CI/실앱); AUD | 실제 타입/유닛/E2E/Windows 테스트 로그와 변동 시간 측정, 테스트 자체가 목적 아님 ; docs/research/runner-e2e-test.md, docs/research/runner-check-only-e2e.md의 실제 격리검사 원문과 코드 |
| CW-005 | AUD(PR #50 test inventory); OPS(DEV_PROCESS); ISSUE(#7 검사속도/수동 TD·Blender script); RUN | 검사 커버리지·상태기반 조건 대기·재사용 가능 전문 앱 스크립트·회귀 보전 |
| CW-006 | CORE(UCR_DESIGN_01/plan); AUD(Q-06/Q-25); RUN(src/loop/model); NOW | 복수 작품 상태/실행 계획/화면 Mock와 외부 연동을 하나의 인과 정본에 연결 |
| CW-007 | PHIL(archive22/23); INTR(1/14/16/19); CAP(archive24~26); DOM(003/005); AI(PR #48) | 생성→한 작품 Result→선택/분해→타 매체 재조립 첫 실제 기준 작품 두 개와 수용 시험 |
| CW-008 | SRC; ARCH; DL(029/030); NOW; OPS(TASKS/CURRENT_STATE/DECISIONS_CURRENT) | 오래된 ‘완료’·상태표·원문 요약 정합화, 구상 삭제/새로운 대안 무단 승인 금지 |
| CW-009 | OPS(OPERATING_HANDOFF/DEV_PROCESS); ISSUE(#7 운영 모델 댓글 6554157739/6554321880); GATE; AUD; RUN | CW별 모델/effort·기술 조사·원문→코드→실제 결과→ChatGPT 리뷰/PR 인계 ; prompts/CODEX_INDEPENDENT_REVIEW.md, prompts/CLAUDE_MASTERPLAN_SESSION.md와 Issue #7 운영 최신 결정 |
| CW-100 | EXTERNAL(Issue #29/#30); RUN(PR #43/#52); GATE; OPS | Windows EXE 빌드·설치·추가 비용/외부 권한/병합 허가 범위 확인 |
| CW-101 | EXTERNAL(Issue #29/30 실 Windows); INTR(12/22); RUN; OPS(릴리스) | 깨끗한 실행본에서 Result·Structure·AI/Undo 실제 동작·예제/오류 검사 |
| CW-102 | EXTERNAL(VISUAL01_A_DESIGN); NOW(VISUAL-01-Q/AUTO-PIC); Issue #40 comment 6617347663; INTR(14); RUN | 실제 TouchDesigner 영상/OP 구조가 동일 Result에 연결, Mock/가짜 SDK 차이 · [공식 TDMCP: 노드 AI 편집과 기존 TD 실시간 브리지 분리](MCP_TRIPO_VORK_INTEGRATION_REVISION_20261107.md) |
| CW-103 | EXTERNAL(TD-WRITE/TD-EXPR-Q); NOW(UNDO-TD-HAND-Q); Issue #7 TD 실측; MEDIA(16/17); RUN | TD write/ACK/식 안전/복구, 손수 TD 조작 Undo 확장은 결정 게이트로 보전 · [TDMCP Undo/원본·외부 수동 편집 Undo 경계](MCP_TRIPO_VORK_INTEGRATION_REVISION_20261107.md) |
| CW-104 | EXTERNAL(Blender 실제 object/modifier); NOW(LICENSE-BLENDER-Q); CAP(CUT/Closure); INTR(18); RUN | Blender 실제 구조 읽기/쓰기/화면·원본 안전, 자체 엔진 GPL 경계 · [Blender MCP community/Lab 비교·Tripo 중복 방지·실앱](MCP_TRIPO_VORK_INTEGRATION_REVISION_20261107.md) |
| CW-105 | NOW(COMBINE-01/BLENDER-TD-ONE-WORK); EXTERNAL(VISUAL01_A_DESIGN); CORE; INTR(14); RUN | Blender 영상→TD 실제 합성작품 하나로 Result 표시, 별도 화면 겹치기로 대체 금지 |
| CW-106 | EXTERNAL(Max 9/Issue #30 실 수신); AI(PR #48 tool capability); INTR(7/13); RUN | Max patch·숫자·오디오/MIDI·OSC 양방향 ACK/원본 보호 가능한 범위 · [Max MCP AI patch 수정·Live MCP vs M4L·OSC·PCM 구분](MCP_TRIPO_VORK_INTEGRATION_REVISION_20261107.md) |
| CW-107 | INTR(8/11/22); NOW(저장·복구 정책); BRANCH; OPS; RUN | 작품/라이브러리/분기·장치 불연결 후에도 실제 결과 복구·재열기 |
| CW-108 | MEDIA(14/19/20/21 음향 지연); INTR(14/15/18); EXTERNAL(실장치); RUN | 실제 Windows audio DAC/driver·부하/xrun 계측, unit PASS와 분리 |
| CW-109 | AUD(PR #50 Q 항목); EXTERNAL; OPS; RUN; GATE(main 병합) | 실앱 재현 결함 수정의 결과·증거/원본 보전, PR 병합 금지 |
| CW-110 | NOW(VISUAL-01-Q/A); EXTERNAL(TD·Blender OP/Modifier); CAP; UI(Result/Structure); RUN | Mock 제거 전에 실구조 대상 선택·뜯기·꽂기·여기서부터 다시 전부 실제 대체 |
| CW-200 | CORE(UCR + 명령 타입); DL(025); NOW(UCR-FORMAT-Q); RUN(PR #62/#63) | GUI·CLI·AI 동일 command/core·typed composition·원본/Undo |
| CW-201 | CORE(공통 API); AI(작업/권한); UI(문맥); INTR(7); RUN | GUI/CLI/AI 동일 작업 결과·dry-run/apply/Undo·동일 artwork/실제 runtime |
| CW-202 | NOW(UCR-FORMAT-Q v2→v3); EXTERNAL(UCR_DESIGN_01 §7); INTR(8/22); RUN | v2 원본 보존 + v3 external/mapping node 이전·이전 파일 지원 |
| CW-203 | NOW(Undo·수동 TD 손수 변경 유예); INTR(5/8/22); BRANCH; OPS | 실패 시 원본 복구·Undo 세션 생명주기와 영속 분기/조각 분리 |
| CW-204 | CAP(한 라이브러리); INTR(3/5/11/21); SKILL; RUN(LIBRARY_STORE_CW204) | 이름/태그/폴더/최근·호버 미리보기·의미검색/정확 자산 |
| CW-205 | INTR(11/13 공유·내보내기); CAP(원본/Closure); OPS(저장); RUN · **EPL** | 가져오기/내보내기/공유 및 사용자 사진·마이크 동의·무단 유출 방지 |
| CW-206 | NOW(TD 손수 조작 Undo; EXT-ADOPT-Q); EXTERNAL(TD/Blender ACK); CORE; BRANCH; RUN | 외부 수정 전값·사용자 보호·ACK 기반 되돌리기, 미승인 확장 보류 |
| CW-207 | AI(실행 코드 권한); EXTERNAL(보안/비밀); AUD(PR #50); Issue #2 비용/권한; INTR(7/18) · **EPL** | sandbox·임의 코드/장치/파일 쓰기·이용료/최소권한·원본 안전 ; GITHUB_PR_CODE_REVIEW_INDEX에서 inline 코드 리뷰 존재 여부 및 권한/보안 원문 대조 |
| CW-208 | CORE(실행 지원 등급); AUD(PR #50); CAP(provenance); GATE; RUN | 가짜 응답/Mock/코드 존재/실앱 성공/추정·미지원 화면·AI에 정직 노출 |
| CW-209 | AUD(PR #50 전체); OPS(DEV_CHECKS/TEST INVENTORY); ISSUE(#7); RUN | 사용자 실제 작품을 손상시키지 않는 회귀/보안/품질 규칙 |


### CW-300~408 (P3·P4): 실제 다매체 엔진·신호·실시간 원문

| CW | 반드시 읽을 원문 자료·기술 계약 | 해당 CW의 실제 작품 기여 |
|---|---|---|
| CW-300 | CORE(archive13~15/UCR_DESIGN_01); DL(065); PHIL; RUN(P3_UCR_SLICE_CW300) | typed composition graph·state/effect/feedback/time/resource/source 확장 |
| CW-301 | CORE(작품→실행계획); RUN(plan.ts/PR #63); AUD(Q-06/25) | Structure·CLI/AI 변경이 실제 DSP/GPU/외부 실행으로 이어짐 |
| CW-302 | CORE(archive14·15 domain executors); MEDIA(14/21); AI(code nodes); RUN | audio/video/3D/event/sensor 실제 실행 도메인 공통 node/port/clock 계약 |
| CW-303 | MEDIA(archive16·17 Smart Connection); INTR(1/13/14); RUN | 자연 데이터/센서/이벤트 실제 제어신호·상태·원본 기록 |
| CW-304 | MEDIA(archive14/15/17/21 DSP); CORE; AI(새 DSP); RUN(audio-engine/fm) | FM 이후 실제 PCM/DSP graph·새 코드 알고리즘 연동/안전 |
| CW-305 | MEDIA(archive14/15/21 GPU·geometry); INTR(14); VIS(Ref03~05/18/19); RUN(sim-live/result-stage) | 실제 생성 graph가 3D/visual/particle GPU 또는 정확히 표시된 fallback 픽셀에 반영 |
| CW-306 | PHIL(archive22/23); CORE; INTR(14/16); DOM(003); RUN | 하나의 wind→particle→FM 상호작용 결과, 결과/구조/소리·영상 동시 변화 |
| CW-307 | MEDIA(archive16/17 타입·단위·모듈레이션); DL(066/067); DOM(003); INTR(19); RUN | port/domain/rate/time/feedback 변환을 눈에 보이는 Mapping으로 실제 연결 |
| CW-308 | CORE(UCR 출처·실행 계획); INTR(14); CAP(provenance); RUN | 노드/코드/관계 수정→동일 작품 Result 출력 변화·Undo·저장/재현 |
| CW-309 | MEDIA(archive18/20/21 RT+GPU 수명); DL(071); RUN | sample callback·GPU buffer·state 재사용/실패 롤백과 음악적 정확성 |
| CW-400 | MEDIA(archive19 TIME-01); DL(069); INTR(17); RUN(P4_TIME_LATENCY_CW400) | 입력 시각/ready/commit/실제 물리 출력/beat/cue/scene 전환의 정확한 계약 |
| CW-401 | MEDIA(archive18 RT-01); DL(068); INTR(16/18); RUN | 센서·MIDI·노브 Fast Path와 code graph revision 편집 분리 |
| CW-402 | MEDIA(archive18/19 Shadow·schedule); DL(068/069); AI; INTR(17); RUN | prepare→arm→commit이 실제 소리/영상 domain에 연결되고 안전 rollback |
| CW-403 | MEDIA(archive20 LAT-01); DL(070); EXTERNAL; INTR(9/14); RUN | 경로별 p50/p95/latency/skew/drift loopback/photodiode 보정·한계 표기 |
| CW-404 | MEDIA(archive14·20 실제 DSP/driver); INTR(14/15/18); RUN | Windows 실제 오디오 장치·ASIO/driver/버퍼/xrun 측정, 단순 브라우저 실험 구별 |
| CW-405 | MEDIA(archive21 성능·GPU); DL(071); CORE; INTR(15); RUN | GPU/시각 실제 자원·성능·품질 우선 미리보기와 공연 최종 품질 분리 |
| CW-406 | MEDIA(archive16·20 sensor/control); INTR(1/9/13/18); EXTERNAL; RUN | 실제 자연 데이터·센서/MIDI/Arduino/카메라 입력 연결·원본 보존 |
| CW-407 | CAP(archive24~26 TRAJ-01/02); MEDIA(archive19); INTR(4/16); RUN | raw sensor·seed·timestamp·state·실행 trace/예산·gap·등급 기록 |
| CW-408 | MEDIA(archive21 PERF-01); DL(071); INTR(14/15); RUN | typed 실행계획 memory/CPU-GPU cost 최적화, 예술적 표현·지연/결정성 보존 |


### CW-500~707 (P5·P6·P7): 선택/분해·재조립·AI 제작 원문

| CW | 읽어야 할 원문·정정·아이디어 상세 위치 | 실제 도달해야 하는 창작 행동 |
|---|---|---|
| CW-500 | CAP(archive24~26 CAP-01 최신, Issue #40); INTR(4/14/16); UI(Result), VIS(Ref03~05/13); RUN(P5_CAPTURE_CLOSURE_CW500) | 진짜 작품의 object/particle/3D/audio/relationship selection과 producer identity |
| CW-501 | CAP(Selection Expression/UX-BOUNDARY-02); INTR(4/19); DL(034~036); DOM(001); UI | 시각·구간·사건·구성요소 목록·텍스트/AI 다중 선택 입구, 비시각 대상 보전 |
| CW-502 | CAP(Observation vs Dependency Cut/TRAJ); INTR(4/21); MEDIA(archive19 timestamp); RUN | 객체 실제 움직임+생성 규칙 기본 선택, N초 소급·비연속 구간은 요청 시 보조 |
| CW-503 | CAP(Investigate/원인 탐색); INTR(3); DOM(004/010); AI(원인 설명); RUN · **EPL** | 원인 후보+하이라이트/개입 실험, 검증된 source vs 상관/가설/unknown |
| CW-504 | CAP(FRAG-01/Closure); DOM(003/005); INTR(2/5/21); RUN | 현상·필드·피드백·조건·state·수식·오디오/3D까지 조각으로 직접 정의 |
| CW-505 | CAP(CUT-01 Interface+Bindings+Lineage / TRAJ-02 / BIND-01); INTR(5/19/21); GATE; RUN | 편집·실행·replay 독립 등급, 외부 의존성·state/effect·원본 lineage 보존 |
| CW-506 | CAP(CUT-02/Extraction Cut Inspector); UI(DL-031~046); VIS(Ref13~15); RUN | 사용자가 원리/원본/외부 입력을 펼쳐 자르거나 추출 방식 선택, 단계적 깊이/시각 UX |
| CW-507 | CAP(실제 원본 증거/trace); DOM(010); INTR(3/21); RUN · **EPL** | baked/snapshot/live source/AI hypothesis/unknown 상태를 거짓 없이 표시·검증 |
| CW-508 | CAP(결과 기반 재생); DOM(005 반사실/역발명); SIX; AI; RUN · **EPL** | 블랙박스 관찰에서 서로 다른 생성 원리 후보 실제 만들어 실행/비교 |
| CW-600 | BRANCH(archive10 DL-056); INTR(8/17/20/21); DOM(009); RUN(P6_BRANCH_SKILL_CW600) | 원본 보호·branch tree/list/중간 시점·시드 및 원치 않는 후보의 세션 수명 |
| CW-601 | BRANCH(DL-063, 3-way/partial adopt); CAP(dependencies); MEDIA(state/effect); RUN | 관계/그룹/상태/외부 바인딩의 충돌 분석·bridge/Undo/부분병합 |
| CW-602 | BRANCH(DL-062, 후보 비교); INTR(3/21); VIS(Ref20~22); RUN | 같은 시간 기준 실제 소리/영상/3D A/B·교대/나란히·미사용 후보 기본 침묵 |
| CW-603 | BRANCH(부분 채택/시점); DOM(009); INTR(16/20); CAP; RUN | 선택한 실험의 결과 특성만 source graph/state 관계까지 원본 편입 |
| CW-604 | CAP(Closure/Fragment); BRANCH; INTR(2/5/19); DOM(003); RUN · **EPL** | 움직이는 방식 기본/장면 그대로/연결만 여러 미리보기와 타 매체·타 작품 독립 인스턴스 |
| CW-605 | SKILL(DL-057~059); DOM(002 시연→도구/007 선택); INTR(16/19); UI; RUN · **EPL** | 시연·손동작/AI 제스처를 수정 가능한 일반화된 새 창작 도구로 만들기 |
| CW-606 | SKILL(DL-060/061 Skill Studio); UI(Custom Tool), INTR(3/19); RUN · **EPL** | 스킬 작성/샌드박스 시험/사용자 저장 승인/프로젝트별 버전 고정·삭제/복원 |
| CW-607 | CAP+BRANCH+SKILL; INTR(2/3/19); DOM(002/003); RUN | 실제 하나의 작품에서 뜯기→매체 이식→재조립→도구화 전체 사용자 행동 시연 |
| CW-700 | AI(PR #48 TOOL_CAPABILITY_MATRIX); EXTERNAL; DL(050~053); INTR(7/13); RUN(P7_AI_MAKING_CW700) · **EPL** | 실제 로컬/클라우드 AI 모델·전문 프로그램/기술 capability와 현재 버전/권한 discovery · [MCP tool registry permission/original/asset provenance](MCP_TRIPO_VORK_INTEGRATION_REVISION_20261107.md) |
| CW-701 | AI(PR #48 DISCUSSION_HISTORY/ARCHITECTURE), DL(047~053); INTR(7); Issue #33 comment 6557897267/6557927113; UI; RUN | 작업의 의미 있는 기능 묶음 기반 AI 맥락·전역 채팅·risk/권한·실제 모델 호출 · [의미 있는 AI 액션·MCP 배치/도구 선택](MCP_TRIPO_VORK_INTEGRATION_REVISION_20261107.md) |
| CW-702 | AI(PR #48 tool execution); CORE(typed command); DL(048/049); INTR(7/19); RUN | 새 graph/code/모듈 실제 생성·적용, scope/dryrun/Undo/에러 계측 |
| CW-703 | AI(PR #48 sandbox/architecture), CORE(typed node); DL(065); MEDIA(archive18 RT); RUN · **EPL** | 기존 수식 언어 밖 코드/알고리즘의 안전 실행, 실제 PCM/픽셀 변화와 인간 소스 편집 · [MCP 기존 능력 재사용 vs AI 새 알고리즘 작성 구분](MCP_TRIPO_VORK_INTEGRATION_REVISION_20261107.md) |
| CW-704 | AI(PR #48 evaluation/observe-repair); DOM(005); SIX; INTR(16); RUN · **EPL** | 실제 모델의 생성→실제 출력 관찰→반례/오류 수정→다른 구조 재제작 · [MCP 실제 readback·관찰·검증](MCP_TRIPO_VORK_INTEGRATION_REVISION_20261107.md) |
| CW-705 | AI(PR #48 조사/재사용), PHIL(PR #49 / 전문기술 조사 차용 변형 재발명), DL(050/052); OPS; RUN · **EPL** | 기술 선례 공식 문서·코드/논문을 구조/신호로 이해한 후 적합하게 차용·변형 · [MCP security/approval/iteration budget](MCP_TRIPO_VORK_INTEGRATION_REVISION_20261107.md) |
| CW-706 | AI(PR #48 평가 프로토콜), INTR(1/7/13); SIX; RUN | 단일 AI 및 전문 도구/복수 모델/직접 조작 비교, 사용자 작품의 질과 한계 |
| CW-707 | AI(archive27/28 Laya/Jev 비LLM 모델), DL(073); SKILL; INTR(13/18); GATE | 로컬/클라우드·전문 모델 협업은 실제 이점·지연·비용이 입증될 때, 선호≠기본 확정 |


### CW-800~1105 (P8~P11): 열린 창작·디자인/UX·제품·미래확장 원문

| CW | 실작업 전에 반드시 확인할 사용자 구상·디자인 원본·PR/Issue | 실제 창작 결과·지원 범위 |
|---|---|---|
| CW-800 | PHIL(archive22/23/기능 아닌 창작 자유); AI(PR #48 새 계산); SIX(PR #59); DOM(CORE 1~3); INTR(16/19); RUN(P8_OPEN_RULES_CW800) | 기존 NodeKind/프리셋 밖 사용자 정의 생성 규칙을 AI·직접 코드로 실제 실행 |
| CW-801 | PHIL(직접 관계 수정); DOM(CORE 1); CAP(archive25/관계); INTR(14/19); RUN | Result에서 개체 간 상호작용 법칙/피드백/조건을 실제로 수정, 원본 구조 왕복 |
| CW-802 | DOM(006/007/008+CORE_PRUNING); BRANCH; DL(022); PHIL; RUN | 무목적 급진 실험은 취향 평가 없이 서로 다른 구조/규칙 생성, 미선택 일부만 보존 |
| CW-803 | DOM(005 inverse creative design); SIX; CAP(black box); AI(PR #48); RUN | 결과만 남았을 때 서로 다른 실제 생성원리 후보를 발명·실행·직접 비교 |
| CW-804 | DOM(003 cross-media semantic transfer); MEDIA(archive16/19); CAP(관계); SIX; RUN | 단순 값 모듈레이션 아닌 생성 인과법칙을 소리↔시각/3D로 이전 |
| CW-805 | DOM(002/007); DL(039~046,054~055); SKILL; INTR(16/19); VIS(Ref19 HEX); GATE(G2/G5) | 제스처/관계에서 새로운 실제 컨트롤을 만들고 기본 UI와 비교·전환·삭제/복원 |
| CW-806 | DOM(001~010 가운데 활성 CORE); SIX(6개); PHIL; INTR(2/14/16/19); RUN | 한 개의 실제 작품에서 6개 자유 창작 능력, AI/인간의 결과→해체→재조립 반복 통합 |
| CW-900 | VIS(브랜치 원본 PNG 01~22+Atlas+Manifest+MASTER_RECORD); UI(Issue #44/#47); DL(054/055); GATE(G2/G5) | 이미지 22장 실제 픽셀 직접 관찰·각 사진의 개별 장점/권리/적합성·불채택 시안 분리 |
| CW-901 | VIS(MASTER_RECORD §4~8); UI(Result/Structure/Inspector 기존 배치/Issue #38); DL(031~046); INTR(4/6/14/22) | 현재 배치·기능 유지하며 색·폰트·패널·node/port/선·아트 디렉션 실제 UI 기반 전면 교체 |
| CW-902 | VIS(CLAUDE_VISUAL_REDESIGN_BRIEF §0~6), UI(Issue #38/#45), INTR(14/15); RUN | Result/Structure/Inspector 실제 코드 시각 파일럿·전후 화면·직접 조작 |
| CW-903 | VIS(MASTER_RECORD §6/8), UI(Inspector/Mapping/AI/Library/Branch), INTR(4/5/7/21); RUN | 노브/수치/port/edge/popup/AI diff/Library/Skill 등 모든 실제 컴포넌트 디자인·상태 구현 |
| CW-904 | UI(Issue #45·#38, 최신 view state); INTR(22); VIS(MASTER_RECORD §4); RUN | Result/Structure/Split 각각 pan/zoom 분리, 같은 artwork·선택/Undo 공유 |
| CW-905 | VIS(Ref10~12/18/19), DL(039~046/054/055), GATE(G2/G5), INTR(5/19), SKILL | 특이한 노브/슬라이더/XY/제스처·시간/관계 편집은 실제 대상에서 테스트 후 배치 |
| CW-906 | VIS(BRIEF/MASTER 상태표), INTR(12/18/22), UI, OPS | 한/영 UI, 키보드/수치/스크린리더/터치/고DPI/다중 모니터·접근성·조작 정확성 |
| CW-1000 | PHIL(archive22/23), DOM(CORE+선택적), SIX, INTR(1/14/16), OPS · **EPL** | 같은 실제 과제에서 Max/TD/Blender/Ableton+AI보다 새 창작 행동이 가능한지 비교 |
| CW-1001 | INTR(1/9/10/14/19), CAP, AI, EXTERNAL, OPS | 음악·3D/영상·설치/급진 창작 실사용 시나리오 수행·정직한 부족한 범위 |
| CW-1002 | MEDIA(archive20/21), INTR(9/10/22), OPS, EXTERNAL, RUN | 실시간/장시간 공연·장치 장애·원본 저장/복원·자원 안전/메모리/지연 |
| CW-1003 | INTR(11/12/13), OPS(릴리스/배포·업데이트), EXTERNAL(라이선스), GATE | Windows/Mac/Linux 패키징, 사용자 본기기 업데이트·저작권/원본 보호, 오디오/영상/3D export |
| CW-1004 | INTR(3/11/15), OPS(매뉴얼/샘플 작품), UI(설명 탭), AI | 실제 지원 기능·미지원과 발생 원인 기록, 사용자 원리/구조/기능 도움말 |
| CW-1005 | GATE, PHIL, DOM, OPS, AUD | 실제 사용자 작품에서 새 창작 가능성/장벽·제품 안정성 확인 후 다음 마일스톤 |
| CW-1100 | DOM(007), INTR(9/17), MEDIA(실시간), OPS | 구조 변형 자체를 공연 연주에 적용할 실제 니즈·안전/시간 조건 후 진행 |
| CW-1101 | INTR(9/10/20), MEDIA(센서), OPS, EXTERNAL | 설치 무인 운전/센서·AI 변주·원격 복구/긴급 상태 (나중 현장 결정) |
| CW-1102 | INTR(3/11/18/20), OPS, GATE | 공유/다자 공동 편집 권한·충돌·원본 보호, 후순위지만 설계 원문 보존 |
| CW-1103 | AI(도구/SDK), EXTERNAL, CORE, OPS | 서드파티 플러그인·실행기 확장, 파일/프로세스/권한/저작권 경계 |
| CW-1104 | SKILL, INTR(3/11), OPS, BRANCH | 사용자가 발명·기록한 개인적 창작 기술/도구 장기 보존·재사용·내보내기 |
| CW-1105 | PHIL, DOM(핵심 vs 후순위), SIX, GATE | 미래 DOMINO·새 모듈·연구는 독립 목적이 충분할 때만 채택하고 본질에서 벗어나지 않기 |


## D. 추가 감사에서 발견한 15개 요구와 11개 충돌을 CW에 강제 연결

원문·세부 수용 조건 정본: [REQUIREMENT_GAP_AND_CONFLICT_AUDIT_20261107.md](REQUIREMENT_GAP_AND_CONFLICT_AUDIT_20261107.md). 아래는 위 101개 CW의 구현 필수 조건을 확대하는 것이며, 미래 결정 유예 항목은 해당 상황에서만 실행 승인한다.

| GAP | 원문·정정 | 담당 PD/CW | 필수 구현·보존 조건 |
|---|---|---|---|
| GAP-001 | 이전 사용자 대화 11/06: 기존 설치본 제자리 업데이트 | PD-14 / CW-1001,1002,1003 | 차등 업데이트/작품 보존/실패 복구·개인 GitHub 인증 보호 |
| GAP-002 | Issue #33 comments 6557897267·6557927113 | PD-02,11 / CW-701,901,903 | AI 기본 호출은 의미 있는 기능 묶음, 노드/파라미터마다 버튼 강제 금지 |
| GAP-003 | DECISIONS_CURRENT UNDO-TD-HAND-Q | PD-13,14 / CW-103,107,206 | 현재 TD 외부 값 보호 유지, 손수 바꾼 값 Undo는 사용자 결정 후 |
| GAP-004 | 이전 대화: 자연 제어 A/B/C 창작 흐름 | PD-00,01,09,12 / CW-303,306,700,800~802,806 | 직접 제어/규칙 기반 생성/자율 상호작용 모두 동일 작품에서 가능 |
| GAP-005 | archive/07 Value Ladder·Ref18/19 | PD-10,11 / CW-805,903,905 | 특수 조작기는 실제 적용 과제 시연 후 매핑, G2/G5 유예 |
| GAP-006 | Issue #7 comments 6659116990·6660788433 | PD-14 / CW-004,005,009,209 | 테스트 조건 대기, 전문 앱 스크립트 자산화, 속도 vs 품질 검증 |
| GAP-007 | 이전 대화 raw sensor 보존·archive/02 | PD-12 / CW-303,307,401,407,905 | 일반 보간 기본/Raw Step 고급 DSP 경로/원본 보전 |
| GAP-008 | DECISIONS_CURRENT TD-EXPR-Q, Issue #7 6674875919 | PD-13 / CW-103,110,206,207 | 안전 목록 밖 외부 식은 값만 전송+알림, 식 원본 보관 |
| GAP-009 | DECISIONS_CURRENT RANDOM-BROKEN-Q, Issue #7 6673573710 | PD-09 / CW-208,301,600,802 | 실행 안 되는 랜덤 구조도 보존하고 이유 표시 |
| GAP-010 | 이전 대화: 협의 원문 기록/자동 인계 요구 | PD-00 / CW-001,002,008,009 | 권한 안에서 대화 원본/결정 누락 탐지·원문 저장; 자동화 검증 전 완료 주장 금지 |
| GAP-011 | Issue #40 인터뷰 4/16/19, DOMINO-001/002 | PD-02,03,10 / CW-501,605,700,805 | AI 이름 제안 + 사용자가 내용·구조를 수정 가능 |
| GAP-012 | Issue #40 COMBINE-01/VISUAL-01, archive 11~15 | PD-01,12,13 / CW-102,105,110,300~309 | 외부 중계/단순 두 그림 겹치기와 진짜 생성 인과 합성 엄격 구별 |
| GAP-013 | Issue #40 13→16라운드, CAP-01, Issue #38 | PD-00,01,03,11 / CW-500,502,902,903 | 시작·포착 기본 최신 정정과 Result 상시 타임라인 금지 |
| GAP-014 | Issue #7/PR #53/AGENTS READ-STAGE | PD-00,14 / CW-001~009,1004 | 원문→결정→구현→증거→후속 보류 연결 |
| GAP-015 | Issue #2 비용 정책 / Issue #46 전문 AI / archive 27~28 | PD-02,07,14 / CW-207,700~707,1003 | 로컬/클라우드 선택·추가 비용 승인·실제 모델 평가 |

**코드·운영 원문도 필수:** [GITHUB_IMPLEMENTATION_AND_PROMPT_INVENTORY_20261107.md](GITHUB_IMPLEMENTATION_AND_PROMPT_INVENTORY_20261107.md)는 기존 실제 구현 파일·작업 프롬프트·CI·도구의 검증된 ref를 정리한다. 현재 HEAD를 재확인하여 각 CW가 실제 수정하는 파일·테스트 경로로 연결하라.

## E. CW 완료 전 누락/정정 검산

1. 담당 PD/CW의 Issue 댓글·Draft HEAD FULL_DESIGN·DOMINO 원문·Archive 장/절을 읽고 최신 사용자 승인/정정/기각과 구현 상태를 구별했는가?
2. 이 CW에 연결된 GAP-001~015와 CONF-01~011의 구현/금지/결정 유예 조건이 관련 테스트·사용자 작품으로 반영됐는가?
3. 원문에 있는 세부가 어떤 CW에도 대응되지 않으면 REQUIREMENT-GAP으로 추가하고 실제 작업/인수 기준을 보완했는가?
4. 제품의 실제 Result/AI/해체·재조립 시나리오가 작동하는지, 코드/PCM·영상/AI call/Undo/실앱으로 검증했는가? 문서·CI 숫자만으로 완료 금지.
5. 소스가 불명확하면 UNREAD / UNVERIFIED를 적되 다른 확정 범위 개발을 중지하지 않는다.

## F. 모든 브랜치·코드 리뷰 누락 방지

- [GITHUB_ALL_BRANCH_SOURCE_DELTA_20261107.md](GITHUB_ALL_BRANCH_SOURCE_DELTA_20261107.md): 2026-11-07 접근 가능한 36개 GitHub branch의 main 대비 설계·프롬프트 변경 파일/ref/SHA. 신규 문서가 이전 인벤토리에 없는 경우 담당 CW로 추가.
- [GITHUB_PR_CODE_REVIEW_INDEX_20261107.md](GITHUB_PR_CODE_REVIEW_INDEX_20261107.md): PR 31건의 inline review 댓글 조사. 이번 조사 시점 0건 확인. Issue/PR 본문·일반 댓글과 diff 조사 의무는 남는다.
