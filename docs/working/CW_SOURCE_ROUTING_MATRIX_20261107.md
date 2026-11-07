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
| OPS | docs/working/DEV_PROCESS.md, TASKS.md, CURRENT_STATE.md, PLAN_20261103.md; prompts/CLAUDE_MASTERPLAN_SESSION.md; PR #50/#61/#62/#63 | 개발·출시·실제 사용자 작품/문서·테스트/성능 |
| ISSUE | docs/working/GITHUB_ISSUE_COMMENT_INDEX_20261107.md, GitHub Issues #1~47 중 확인된 32건 | 151개 댓글과 ID별 정확 링크 |
| ARCH | docs/working/ARCHIVE_SECTION_INDEX_20261107.md | archive 00~28 실제 목차와 정확한 행 번호 |
| SRC | docs/working/GITHUB_SOURCE_INVENTORY_20261107.md; GITHUB_PR_COMMENT_INDEX_20261107.md | 모든 소스 MD/JSON/PNG ref·blob, Draft/PR·토론 |

## B. 제품 납품 단계(PD-00~15)별 필독 원문과 구현 범위

| PD | 착수 시 읽는 자료·구간 | 연결 CW | 실제 수행해야 할 창작 행동 |
|---|---|---|---|
| PD-00 | PHIL·DL·INTR[1/13~16]·CORE·AUD·RUN·SRC·ARCH·ISSUE[#7/#39/#40] | CW-007/300~309 | 진짜 한 작품의 source→Result/소리/3D·AI·해체/조립 구현 경로부터 시작 |
| PD-01 | CORE[archive13~15]·MEDIA[16~21]·NOW[COMBINE-01/VISUAL-01/E4]·INTR[14~16]·UI·VIS[Ref03~05/10~12/18]·RUN | CW-300~309/900~903/100~110 | 한 개의 실제 출력물/합성 결과·동일 graph 시각·PCM·3D |
| PD-02 | AI[Issue #46·PR #48]·INTR[7/13/16/19]·DL[047~053,073]·CORE·DOM[001]·SIX·UI[#33]·RUN | CW-700~707/300/703/800 | 실제 모델 창작 요청→새 graph/code→작품 결과·오류 관찰/수정 |
| PD-03 | CAP[archive24~26, CAP-01]·INTR[3~7/14/16/19]·UI[DL-031~038]·VIS[Ref03~05/13~15]·RUN | CW-500~503/801/805 | Result에서 실제 대상/관계 선택·원인/구조 왕복·직접 조작 |
| PD-04 | CAP[CUT/TRAJ/FRAG/BIND]·INTR[4/5/21]·DL[072]·DOM[004/005/010]·SIX·RUN | CW-502~508/401/407 | 관찰 경계와 의존성 Cut 구별·편집 Closure·진실/추정 |
| PD-05 | CAP[25/26]·MEDIA[16/17]·INTR[2/5/19/21]·DOM[003/009]·BRANCH·SKILL·UI·VIS[Ref19~22] | CW-504~507/604/307/804 | Fragment/생성원리 다른 매체/작품에 실제 재조립·Mapping |
| PD-06 | CAP·BRANCH·CORE·RUN·INTR[2/3/14/19/21]·VIS[Ref20~22]·SIX | CW-306/607/806/1000 | AI 만든 작품 → 선택/뜯기/다른 매체 재조립 → 실제 결과/Undo |
| PD-07 | AI[AI-PRO FULL]·DL[008~023/050~053/073]·DOM[002/003/005]·SIX·SKILL·MEDIA·RUN | CW-703~707/800/605 | 없는 연산 직접 생성/연구/검증과 사용자 정밀 편집 |
| PD-08 | DOM[003/008/009]·SIX·MEDIA[16~21]·CAP[25]·CORE·RUN | CW-307/804/300~309 | 값 복사 아닌 상태·시간·상호작용 법칙의 매체 간 이전 |
| PD-09 | BRANCH·INTR[2/3/8/16/17/20/21]·DL[056/062/063]·DOM[004/006/008/009]·SIX | CW-600~604/802~804 | 분기·동기 비교·부분 채택/충돌·급진 실험/원본 |
| PD-10 | SKILL·INTR[3/5/19/21]·DL[039~046/057~061]·DOM[002/007]·UI·VIS[Ref10~12/18/19] | CW-605/606/805/905 | 사용자 제스처/AI 새 도구·UI 생성·Skill Studio·삭제/복원 |
| PD-11 | VIS[PNG 22장 전부]·UI[Issue #33/#38/#45]·DL[031~046/054/055]·INTR[3~7/13~16/18/21/22]·GATE·PHIL | CW-900~906 및 관련 화면 CW | 기존 배치 유지·전체 외관 교체·작품/AI/뜯기/재조립 실사용 |
| PD-12 | CORE·MEDIA·EXTERNAL·INTR[1/9/10/13~18]·DL[065~071]·AUD·RUN | CW-300~408/100~110 | 전문 DSP/GPU/control/sensor의 실제 통합 실행·실측 |
| PD-13 | AI·EXTERNAL[Issue #29/#30]·DOM[001/002]·CORE·INTR[6~9/13/18/19]·DL[020/064/065]·AUD | CW-100~110/700~707 | 실제 TD/Blender/Max·사용자 AI 기술자·원본 안전 |
| PD-14 | OPS·INTR[8~12/13/15/17~22]·DL[023~030]·EXTERNAL·RUN·AUD·GATE | CW-200~209/1000~1005 | 저장·복구·인플레이스 업데이트·출력/배포·제품화/현장 테스트 |
| PD-15 | INTR[9/10/18/20]·DOM[007/008]·OPS·GATE·PHIL | CW-1100~1105 | 공연·설치·원격·협업은 원문 보존하고 실사용 의존·후순위 구별 |

## C. CW 101개별 원문 라우팅

기존 CW 제목과 의존 관계를 그대로 유지한다. **각 CW 행에는 실제 해당 원문·섹션/결정/인터뷰 라운드를 개별 지정**하며, 분기에서만 존재하는 docs/working 원문은 해당 PR head를 사용한다. 새로운 사용자 정정이 발견되면 해당 행과 실제 구현 범위를 확장하고, 출처를 찾지 못한 부분은 UNREAD/REQUIREMENT-GAP 표기한다.
