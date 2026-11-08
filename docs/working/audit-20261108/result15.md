# 조각 15 감사 결과 (읽기 전용)

코드 기준: `/home/claude/cw-dev` 브랜치 `claude/pd-00-02-first-artwork` HEAD `1677c27`. 저장소 수정·시험 실행 없음(grep/sed 읽기만).

## 읽은 파일과 줄 수 (15개, 총 1,455줄 — 모두 처음부터 끝까지 읽음)

| # | 파일 | 줄 수 |
|---|---|---|
| 1 | corpus-docs/docs_master-execution-plan-20261106__EXTERNAL_TOOL_ROLE_DEDUP_20261108.md | 94 |
| 2 | corpus-head/docs_working_BUGFIX_PLAN_20261106.md | 80 |
| 3 | corpus-docs/dm9__CORE_CREATIVE_EXECUTION_ARCHITECTURE_20261106.md | 118 |
| 4 | corpus-head/docs_archive_25_포착부분_자유해체_변형_재조합_이식_창작시스템_연구.md | 105 |
| 5 | corpus/39.md (Issue #39) | 102 |
| 6 | corpus-head/docs_working_REAL_APP_CHECKLIST.md | 84 |
| 7 | corpus-head/docs_archive_23_새로운_창작방식_핵심원리와_작업경험_선언서.md | 112 |
| 8 | corpus-head/docs_archive_09_스킬_제작_테스트_관리_UX_비교연구.md | 107 |
| 9 | corpus/01.md (Issue #1) | 108 |
| 10 | corpus-docs/docs_decision-timing-evidence-20261106__DECISION_TIMING_PLAN_20261106.md | 126 |
| 11 | corpus-docs/docs_master-execution-plan-20261106__REQUIREMENT_GAP_AND_CONFLICT_AUDIT_20261107.md | 50 |
| 12 | corpus-head/docs_working_DOMINO_001_MULTIMODAL_INTENT_GROUNDING_20261105.md | 122 |
| 13 | corpus-head/docs_archive_06_비정형_창작조작_공식선례_탐색.md | 53 |
| 14 | corpus-head/docs_archive_21_통합그래프_컴파일러_메모리_GPU_CPU_저지연_최적화_공식연구.md | 104 |
| 15 | corpus-head/docs_archive_14_오디오_GPU_이벤트_통합그래프_실행모델_공식비교연구.md | 90 |

파일 약칭: EXT=1, BUG=2, CORE=3, A25=4, I39=5, RAC=6, A23=7, A09=8, I01=9, DT=10, GAP=11, DOM=12, A06=13, A21=14, A14=15.

## 항목 표

| 번호 | 출처 파일:줄 | 출처 종류 | 요구(짧은 인용 + 요지) | 상태 | 증거/이유 |
|---|---|---|---|---|---|
| 1 | EXT:6,18-27 | 승인된 결정 | "기본 4개 유지 + 전문 확장 3개 조건부" — Blender·TD·Max·Live가 기본 | 구현됨 | integrations/에 touchdesigner_setup.py, blender_bridge.py, live-max/cw_live.js·cw_max_patch.js 존재. 4개 앱 다리가 모두 있음 |
| 2 | EXT:6,29-35,88 | 승인된 결정 | Houdini·Unreal·Resolume은 "OPTIONAL — 평가 후 채택", 어댑터 구현·비용 지출 안 함 | 보류·범위 밖 (요구대로 안 만듦) | `grep -i houdini/unreal/resolume` app·desktop·integrations에서 0건 — 요구와 맞음 |
| 3 | EXT:39-52 | 승인된 결정 | Bitwig·REAPER·Pd·VCV·Unity·QLab 등은 "기본 연결 목록에서 제외" | 구현됨(안 만듦) | 해당 어댑터 코드 없음 |
| 4 | EXT:12,83 | 승인된 결정 | "외부 프로그램별 독립 UI·에이전트·작품 정본을 만들지 않는다" | 부분 / 짐작 | 외부 앱 구조는 앱 안의 탭·뷰(td-structure-view.tsx, external-panel.tsx)로 들어와 있음. 단 Max MCP 에이전트(integrations/live-max/cw_max_mcp_node.js, MaxMSP-MCP-Server 포크)와 desktop/mcp-hub.cjs가 따로 있음 — 제어 경로(Control Plane) 도구라 "앱 전용 AI 에이전트"는 아니라고 봄(짐작). 렌더러가 코드 못 보내고 정해진 짓기 파일 이름만 고름(mcp-hub.cjs:3) |
| 5 | EXT:16 | 승인된 결정 | 제어 경로(MCP)와 실시간 데이터 경로(OSC/MIDI/프레임)는 별개, "MCP 추가가 오디오 실시간 경로를 대신한다고 판단 금지" | 구현됨 | MCP는 짓기(BACKGROUND-BUILD-01)에만, 그림·값은 기존 TCP/UDP 다리(touchdesigner_setup.py 7421 등)로 유지 |
| 6 | EXT:59,61 | 승인된 결정 | "구현된 작은 커넥터를 새 MCP로 무조건 갈아엎지 않음", 고른 실행기 무단 변경 금지 | 구현됨 | 기존 브리지(cw_max_patch.js, cw_live.js)와 MCP가 함께 있음, 갈아엎지 않음 |
| 7 | EXT:63 | 운영 규칙 | 앱 설치·유료 라이선스·API 과금·main 병합은 기존 승인 정책 | 판단 불가(코드 밖) | 코드로 확인할 대상 아님 |
| 8 | BUG:13 | AI 제안·설계(실제 앱 발견 버그) | TD 이름 `chopexecuteDAT`, `chops` | 구현됨 | touchdesigner_setup.py:99 `base.create(chopexecuteDAT, 'send_from_td')` |
| 9 | BUG:14,28 | AI 제안·설계 | Windows 접속 실패는 select의 예외 목록 → 죽은 소켓 안 기다리기(TD·Blender) | 구현됨 / 실제 PC 필요 | touchdesigner_setup.py:930-934, blender_bridge.py:717-721 `select.select([], [s], [s], 0)` + 3초/2초 시간 초과. Windows 전용이라 Linux 시험 불가(BUG:44) |
| 10 | BUG:15; RAC:36 | AI 제안·설계 | Blender `draw_view3d` 인자 모양 차례로 시도 | 구현됨 | blender_bridge.py:765-772 세 가지 형태 lambda |
| 11 | BUG:16 | AI 제안·설계 | `saveByteArray(".jpg", quality=…)` 이름 붙인 인자 | 구현됨 | touchdesigner_setup.py:869, 992 |
| 12 | BUG:23,39 | 사용자 원문(확인 목록 막힘) | STREAM-PICKER-REACH: 보낼 것 고르기가 꽂힌 것 없이도 늘 보여야 함 | 구현됨 / 실제 PC 필요 | App.tsx:133-135 주석과 조건, stream-ui.tsx:31 "TouchDesigner로 보낼 것". 실제 1.10·1.11 소리 시험은 RAC에서 아직 빈칸 |
| 13 | BUG:24 | 승인된 결정(사용자: 지금 안 고침) | UNDO-TD-EXPLAIN — 기록만 | 보류·범위 밖 | 사용자 결정대로 보류 |
| 14 | BUG:25; RAC:24 | 승인된 결정(안내는 남긴다) | 답 없을 때 3초 뒤 "결과 불명 … '확인 안 됨'" 안내 | 구현됨 / 실제 PC 필요 | external-edits.ts:73 문구, external-undo-unknown.test.ts. TD 쪽은 2026-11-07 재현 안 됨 기록 |
| 15 | BUG:26,54 | AI 제안·설계 | RESUME-FLUSH: 2초마다 + 종료 직전 디스크로 | 구현됨 | desktop/main.cjs:269-271 `flushStorageData` setInterval 2000 + before-quit. 문서 real-app 확인 기록 |
| 16 | BUG:27 | AI 제안·설계 | NODE-DRAG-015: 잰 크기를 `onNodesChange`로 되돌려 줌 | 구현됨 | structure.tsx:78-81, 101 `measured` 상태 |
| 17 | BUG:30,55; RAC:39 | 사용자 원문 | "설정을 안 건드려도 기본으로 다 적용돼야 함"(ROUTE-SEEN) | 구현됨 | route-runner.ts:42,78,109,120-127 — 안 보인 값 2초마다 다시 보냄, 최근 3초 값 비교. BUG:30은 "새 시험 없음"이라 적음 — 단위 시험 증거는 없음, real-app 기록만 |
| 18 | BUG:29,49; RAC:37 | 사용자 원문(나중에 고친다→고침) | BLENDER-UNDO: 앱 실행 취소로 Blender 값 돌아옴 | 구현됨 / real-app 기록 | integrations/tests/test_blender.py:149 "changed in Blender since the app saw it", blender_bridge.py:994. 실행 취소 왕복의 실제 판정은 real-app 기록에 의존 |
| 19 | BUG:51,56; RAC:36 | 사용자 원문("화질이 너무 구려", "프레임도 너무 낮아") | numpy 변환, 960폭 | 구현됨 | blender_bridge.py:173 `PICTURE_WIDTH = 960`, 186-191 numpy |
| 20 | BUG:52 | AI 제안·설계 | Blender 5 시작 스크립트 register() | 구현됨 | blender_autostart.py:43 `def register()` |
| 21 | BUG:53 | AI 제안·설계 | 되돌린 뒤 "다시 실행으로 되돌리기" 문구 | 구현됨 | external-edits.ts:152-153 |
| 22 | BUG:57 | AI 제안·설계 | 이어서 하기 뒤 "무엇으로 시작할까요?" 카드가 남음 — 문서상 "고침 없음" | 구현됨(문서가 옛 상태) | App.tsx:436 `setStartOpen(false)` 주석 "real-app 2026-11-07 … 가렸다". BUGFIX_PLAN 표가 갱신 안 됨 |
| 23 | BUG:58 | 사용자 원문(2026-11-06) | 선 눌러 고르기 + Backspace로 끊기 + Ctrl+Z | 구현됨 | structure.tsx:42-47, 명령 `edge.disconnect` |
| 24 | BUG:63 | AI 제안·설계 | BLENDER-F32-NOISE 7.3588915처럼 | 구현됨 | blender_bridge.py:211 F32-NOISE 처리 |
| 25 | BUG:64 | AI 제안·설계 | PANE-REFIT, e2e 3개 | 구현됨 | app/src/app/pane-refit.ts, pane-refit.test.ts |
| 26 | BUG:65 | AI 제안·설계 | HINT-ON-PICTURE 어두운 받침 | 구현됨 | design.css:36 |
| 27 | BUG:66 | AI 제안·설계 | Esc로 라이브러리·버전 나무·합치기 창 닫기 | 구현됨 / 실제 PC 필요(합치기) | App.tsx:578-580. 합치기 창은 real-app 미확인 |
| 28 | BUG:35; GAP:13; RAC:23 | 사용자 원문(미래 요구) | UNDO-TD-HAND-Q: TD 손 조작까지 되돌리기, 지금은 덮지 않는 보호 유지 | 보류·범위 밖 (현재 보호는 구현됨) | touchdesigner_setup.py:432 "changed in TouchDesigner since the app saw it … not overwritten". TASKS.md:78 `[ ]` |
| 29 | BUG:35 | 사용자 원문 | TD-PAUSED-SYNC: TD 멈춰도 이어지기 | 부분 | TASKS.md:77 `[~]` — 펌프 구현·real-app 01:40 확인 기록, 미완 표시 |
| 30 | BUG:36 | 사용자 원문 | COPY-DELETE: 복사본을 앱에서 지우기 | 구현됨 | TASKS.md:55 `[x]`, app-notice.ts, `/cw_versions` 처리 touchdesigner_setup.py:642-750 |
| 31 | BUG:37 | 사용자 원문 | TIMELINE-UP: 구조 화면 시간 막대 확대·집기·시간 편집, 결과 화면엔 시간 UI 없음 | 부분 | TASKS.md:76 `[~]` 확대·옮기기·집기만, "시간 단위 편집"은 TIMELINE-EDIT-Q 사용자 답 대기. result-stage.tsx에 timeline 글자 0건(결과 화면 시간 UI 없음 유지) |
| 32 | BUG:44 | 운영 규칙 | 가짜 TD가 진짜와 다르면 가짜를 진짜처럼 먼저 고친 뒤 코드 고치기 | 부분 / 짐작 | test_touchdesigner.py 등에 진짜 동작 흉내(FLIP_ROWS·quality) 흔적. ROUTE-SEEN은 새 시험 없음(BUG:30)이라 이 규칙을 다 지키진 않음 |
| 33 | BUG:79-80 | 승인된 결정 | 코드 기준선 `claude/loop-d`, push는 그 브랜치만, 새 브랜치·main 병합 별도 승인 | 판단 불가 / 확인 필요 | 지금 감사 대상 작업 트리 브랜치는 `claude/pd-00-02-first-artwork` — 이후 새 승인이 있었는지는 이 조각에 근거 없음. 다른 조각에서 확인 필요 |
| 34 | RAC:5,18; 코드 | 운영 규칙 | 원래 작품 보호: `/cw_probe`가 이미 있으면 설치 거부 | 구현됨 | touchdesigner_setup.py:51-52 `raise RuntimeError('Existing /cw_probe protected…')` |
| 35 | RAC:25 | AI 제안·설계 | 외부 조각 꽂기: 식 목록 확인 뒤 `/cw_plugged`에만 생김 | 구현됨 / 실제 PC 필요 | touchdesigner_setup.py:520-621 `/cw_plugged/`, `/cw_probe/plug_`. 1.8 결과 칸 빈칸 |
| 36 | RAC:26 | AI 제안·설계 | 여기서부터 다시: `/cw_versions`에 복사본, 원래 OP 그대로 | 구현됨 / 실제 PC 필요 | touchdesigner_setup.py:642-666. 1.9 칸 빈칸 |
| 37 | RAC:29; GAP:18 | 승인된 결정(TD-EXPR-Q) | 안전 목록 밖 식은 실행하지 않고 그때 값 + 알림, 원래 식 보존 | 구현됨 | external-edits.ts:55, external-edits.test.ts:5-9 "안전 목록 밖이라 실행하지 않고 그때 값으로". RAC 1.13 real-app 통과 기록 |
| 38 | RAC:42 | AI 제안·설계 | from_blender 위아래 `FLIP_ROWS` 기본 False | 구현됨 | test_touchdesigner.py:401-403 |
| 39 | RAC:53 | AI 제안·설계 | Inspector "읽는 곳 · 결과까지" | 구현됨 | inspector.tsx:55 |
| 40 | RAC:13 | 운영 규칙 | 표 0: 앱 브랜치 `claude/loop-c` | 어긋남(문서가 옛 값) | 지금 코드 기준선은 BUG:78 `claude/loop-d` 또는 감사 트리 `claude/pd-00-02-first-artwork`. 확인 목록이 갱신 안 됨 |
| 41 | RAC:49; BUG:67 | AI 제안·설계 | 3.1 강제 종료 뒤 이어서 하기 / 1.4~1.9·2.6 순서대로 | 실제 PC 필요 | RAC 1.4~1.11, 3.1, 3.4 결과 칸 비어 있음. BUG:67 "미확인" |
| 42 | RAC:44 | AI 제안·설계 | 2.10 잇기 켜고 Blender CPU 확인 | 실제 PC 필요 | "관리자 권한 창이라 조작 불가"(BUG:69) — 결과 칸 빈칸 |
| 43 | RAC:73 | AI 제안·설계 | L2 Arrangement 빈 자리에만 생김, 겹치면 이유와 거절 / [js] `watch` 자기 키만 | 구현됨 | cw_live.js:190 "overlaps … not overwritten", 229-230 own keys 주석 |
| 44 | RAC:74 | AI 제안·설계 | L3 렌더 볼륨 0.2로 | 구현됨(실행본 배포 미확인) | render-wav.ts:23 주석. TASKS.md:17 "앱 실행본 다시 배포(렌더 볼륨·잇기 글)" `[ ]`, "L3 귀로 듣기" 미완 |
| 45 | RAC:75 | AI 제안·설계 | 두 번 누르면 "이미 이어져 있어요" | 구현됨 | td-structure-view.tsx:393, 436 |
| 46 | RAC:76 | AI 제안·설계 | Live 값 글 자릿수 다듬기 | 안 됨 | TASKS.md:17 `[ ]` |
| 47 | RAC:77 | AI 제안·설계 | LIVE-INPUT-RATE(10초 30개) | 안 됨 | TASKS.md:17 `[ ]` |
| 48 | RAC:78 | AI 제안·설계 | M1 상자 글을 저장된 .maxpat에서 읽고, 모르면 옮기기 거절(말없이 추측 금지) | 구현됨 | cw_max_patch.js:18-19 MAX-FLOAT-TEXT 주석 |
| 49 | RAC:79 | AI 제안·설계 | M2 새 .maxpat 파일(덮지 않음)을 `max-rules/`에 써서 엶 | 구현됨 | desktop/connections.cjs:1368 `maxRulesDir`, bridges.test.cjs:277 |
| 50 | RAC:81 | AI 제안·설계 | MAX-RECONNECT-STORM 다시 보기 | 안 됨 | TASKS.md:17 `[ ]` |
| 51 | RAC:80 | 운영 규칙 | A1 Claude 보정안 — PD-11 전 멈춤 | 보류·범위 밖 | 문서대로 미실시 |
| 52 | I01:15,48,92 | 승인된 결정(MODEL-20261031-001 ①) | 작품 구조 / 화면 배치 / 작업공간 분리 | 구현됨 | model/types.ts:265 `layout: EditorLayout` 분리, Issue #1 T03-1 PR #18 기록 |
| 53 | I01:16,49,92 | 승인된 결정 ② | 0-지연 고리는 편집·저장 허용, 실행 불가 진단, 자동 수정 금지 | 구현됨 | execution.ts:28,342 'zero-delay-cycle', commands.ts:169 "commit 막지 않음", fixes.ts:15 안내 |
| 54 | I01:17,50,55 | 승인된 결정 ③ | 포트 단위 feedthrough + 검증 가능한 Delay 경계, 반례 A→B→A + A→Delay→A 차단 | 구현됨 | execution.ts:217-233 `immediatePairs`, execution.test.ts:165 반례 시험, 235 kind가 delay 아니면 보수적 차단 |
| 55 | I01:18,51 | 승인된 결정 ④ | single 입력 두 번째 연결은 명시 replace만, Undo 1번 | 구현됨 | commands.ts:402-417 `replace !== true`면 거절 |
| 56 | I01:19,52 | 승인된 결정 ⑤ | multi 입력 암묵 합성 없음, 2개 이상은 명시 정책 | 구현됨 | types.ts:19-23,66 "암묵적 기본값 없음 … combine-policy-required", seed.ts:20 `combine: 'control-sum'` 명시 |
| 57 | I01:24,57 | 운영 규칙 | Immer 역패치가 외부 부작용까지 되돌린다고 문서화 금지 | 구현됨 | external-edits.ts:45,133 외부 효과 "확인 안 됨" 별도 기록, 외부 변경은 따로 판정 |
| 58 | I39:12-20 | 승인된 결정(ENGINE-01/02 UCR) | 하나의 Composition Graph + 분야별 실행기, RT 콜백 AI·컴파일 금지 | 부분 | inspector.tsx `EXECUTOR_LABEL` "읽는 곳", ucr-slice.test.ts(plan·실행자), audio-engine.ts AudioWorklet. 그러나 GPU/센서 실행기·브리지 지연 계측은 없음. 문서도 "NOT IMPLEMENTED"·스택 보류(I39:24) |
| 59 | I39:26-34 | 승인된 결정(UX-BOUNDARY-02) | Capture→Investigate→Extract, 관찰 경계와 Dependency Cut 분리, 강제 wizard 아님 | 부분 | cut.ts:1-12 "고르기 경계와 의존성 자르기를 따로", capture.ts 포착 보존. 증거 5단계 표기(직접 추적/격리 실험/상관/AI 가설/미상) 공통 타입은 grep으로 못 찾음 — 일부만(library.ts:48 "직접 추적", groove "측정/해석/모름") |
| 60 | I39:33; GAP:23 | 승인된 결정 | Result View 상시 timeline/playback 금지, Structure 편집 중심, 50:50 | 구현됨(부분 확인) | result-stage.tsx timeline 0건, 시간 막대는 TD 구조 화면 쪽(TASKS:76). 50:50·도킹은 dock-model.ts 존재(세부 미확인) |
| 61 | I39:58,97 | 승인된 결정 | CUT-01 C안 PROPOSED → #40 결정으로 대체 | 판단 불가(#40 조각) | #40 내용이 이 조각에 없음 |
| 62 | I39:46 | 승인된 결정 | Laya는 후보일 뿐 설치 확정 아님 | 구현됨(안 넣음) | 감사 범위에서 Laya 설치 코드 확인 안 함(짐작: 없음) |
| 63 | A25:9-11 | 사용자 원문(DL-072) | "자유롭게 인간이 포착한 부분을 뜯어내고 변형하고 활용이 되야해" — 성질·관계까지 | 부분 | fragment.ts: "움직이는 방식(속도 곡선)"을 뜯어 꽂기, cut.ts 실제 생성 부분 뜯기·상태 스냅샷, closure.ts. 비연속·다매체·관계 포착(예 C)과 블랙박스 영상(예 D)은 코드 근거 없음 |
| 64 | A25:13; A23:17; CORE:98 | 승인된 결정 / 운영 규칙 | AI 근사 재현을 원본 추출로 속이지 않음 | 구현됨(부분 확인) | cut.ts:9 "담지 않으면 '처음부터 다시 생김'이라고 말한다(지어내지 않음)", ucr-slice.test.ts:91 "상태를 거침"이라고 정직하게 |
| 65 | A23:21-36; I39:40 | 승인된 결정 | 자유 실험과 의도 중심 제작은 독립·동등, 취향 자동 수렴 금지 | 부분 / 짐작 | start.ts:168 "실행 불가 후보도 보존(취향으로 거르지 않음)", branch-compare.ts. 두 흐름을 나눈 화면 구조는 이 조각 범위에서 확인 안 함 |
| 66 | GAP:19; 코드 | 승인된 결정(RANDOM-BROKEN-Q) | invalid 구조를 몰래 고치지 않고 가끔 보존·표시 | 구현됨 | start.ts:7,168, start.test.ts, pd09-branch.test.ts |
| 67 | A09:4,67 | 승인된 결정(DL-059/060) | 통합 Skill Studio: 초안→격리 시험→사람 등록 | 구현됨(기본형) | skill.ts:74 state 'draft', 111 dryRun 'test', p6.test.ts:123 "초안 → 격리 시험 통과 → 사람만 등록 · AI 초안도 사람이 등록". 4개 진입점(AI 자동 탐색·명령 검색·맥락 메뉴·즐겨찾기) 전부는 미확인 |
| 68 | A09:101-107 | 승인된 결정(DL-061 D+V-C) | 판 고정(revision pin), 새 판 자동 교체 금지, 한 프로젝트만 업데이트 | 부분 | skill.ts:10,126 FNV 판·`pinMatches`, p6.test.ts:135 "고정한 판은 자동으로 안 바뀜". "두 프로젝트 중 하나만 업데이트" 최소 검증(A09:107)은 시험 이름에서 못 찾음 |
| 69 | A21:100-102 | 승인된 결정(DL-071 PERF-01 D) | 비용·지연 인식 선택적 최적화, 의미 바꾸는 근사는 사용자 검토 | 보류·범위 밖 | 컴파일러·지연 측정 코드 없음(perf-model.test.ts만). 문서도 구현 미확정 |
| 70 | A21:4 | 승인된 결정(DL-070 LAT-01 D) | 실제 출력 지연 실측(루프백·포토다이오드) | 안 됨 / 보류 | 실측 코드 없음, 문서 "프로그램과 실측은 아직 없음" |
| 71 | A14:28; GAP:17 | 승인된 결정 방향 | 센서 원본 값·시각 보존, 기본은 부드러운 보간 | 부분 | sensor-input.ts:1-14 RawSample 원본 보존·'hold'/'linear' 읽기·등급 표시. 실제 장치 연결 없음(G4), 기본값이 보간인지 hold인지 이 조각에서 미확인 |
| 72 | GAP:12 | 사용자 원문(정정) | AI 진입 기본 단위는 의미 있는 기능 묶음 | 부분 | ai-groups.ts: 2개 묶음만 고정('particle-behavior','audio-timbre'), 주석 "Prototype functional groups" |
| 73 | GAP:11 | 사용자 원문(요구 상세 부족) | 기존 Windows 앱 제자리 업데이트(변경 파일만) | 안 됨 | 업데이트 코드 확인 안 됨(desktop/에 updater 없음 — 짐작) |
| 74 | GAP:38 | 승인된 결정(LICENSE-BLENDER-Q) | Blender 스크립트만 GPL, 앱 본체는 별도 프로그램 | 구현됨 | blender_bridge.py:1-2 SPDX GPL-3.0-or-later + 주석 |
| 75 | GAP:34 | 승인된 결정 | 그림 Mock 위 선택/뜯기 완료 주장 금지 — 실제 TD OP/Blender object/PCM으로 교체 전 NOT-DONE | 부분 | fragment.ts:13 `SHAPE_KIND_LABEL = '3D Shape (Mock)'` 아직 Mock 물체. TD 구조 뜯기·꽂기(실제 TD)는 있음 |
| 76 | GAP:46 | 운영 규칙 | W0~W3(한 작품 AI 제작→직접 선택→실제 해체·재조립) 최우선 | 판단 불가 | 순서 규칙이라 코드로 판정 불가. 현재 브랜치 이름(pd-00-02-first-artwork)은 이 방향과 맞음 |
| 77 | CORE:25; A14:25; I39:18 | 승인된 결정 | 실시간 오디오 콜백에서 LLM·컴파일·할당·GPU 대기 금지 | 구현됨(짐작) | audio-engine.ts:19 AudioWorklet은 식 트리 해석기만 — AI 호출 흔적 없음. 정밀 확인은 안 함 |
| 78 | CORE:76-89 | AI 제안·설계 | 바람→입자→실제 DSP 한 바퀴, Faust 등 새 DSP 규칙 | 부분 / 제안 | particles.ts·fm.ts·control-graph.ts 존재. Faust 없음(미승인 후보) |
| 79 | CORE:102-106 | AI 제안·설계 | DOMINO-006/008/010/011 보류, 별도 "AI 창작 모드" 만들지 않음 | 구현됨(안 만듦) | 해당 이름 코드 없음(짐작, invent.ts는 있음 — 내용 미확인) |
| 80 | DOM:3,115-117 | AI 제안·설계 | Intent Anchor(referent/revision/time/space…) | 보류·범위 밖 | PROVISIONAL, 코드에 IntentAnchor 없음 |
| 81 | DT:1-26 | 운영 규칙(사용자 요청) | 설계 축/실현 축 분리, 시험 등급 Mock·fake-sdk·loopback·real-app 구분 | 부분 | RAC·BUG 문서와 TASKS가 real-app/e2e/fake-sdk 등급을 적음. 코드 주석에도 "등급 unit"(ucr-slice.test.ts:2) |
| 82 | DT:89 | 운영 규칙 | 1:1 기능-조작기 전역 매핑 금지, AI가 조용히 기존 도구 변경 금지 | 판단 불가 | 해당 UI 아직 없음 |
| 83 | A06 전체 | AI 제안·설계(미채택) | Synplant식 파생 지도, Morph 지도, 드로잉 제스처, 예시 학습 | 보류·범위 밖 | gesture-control.ts 존재하나 미채택 연구. 판정 대상 아님 |
| 84 | A14:83-90 | AI 제안·설계 → I39 승인 | ENGINE-01 C안 → UCR(B) 승인 | 구현 여부 58번과 같음 | — |

## 상태별 개수 (84항목)
- 구현됨: 47 (그중 "실제 PC 필요"를 함께 단 것 8)
- 부분: 17
- 안 됨: 6 (46, 47, 50, 70, 73 + 짐작 1)
- 어긋남: 1 (40 — 문서 옛 값)
- 보류·범위 밖: 9
- 실제 PC 필요(주 상태): 2 (41, 42)
- 판단 불가: 7 (번호가 겹치는 표기 일부 포함, 근사치)

## 가장 중요한 문제 (사용자 원문·승인된 결정 중 어긋남/안 됨/부분, 심각한 순)

1. **포착한 부분을 자유롭게 뜯기(DL-072, 사용자 원문)가 아직 일부만** — A25:9-11. 움직임 곡선·위쪽 노드·상태 스냅샷 뜯기는 있으나 비연속·다매체 관계 포착과 블랙박스 영상 경로는 코드 근거 없음. 꽂는 대상 물체는 아직 `3D Shape (Mock)`(fragment.ts:13) — GAP:34 "Mock 위 뜯기 완료 주장 금지"와 맞물림.
2. **UX-BOUNDARY-02 증거 5단계 표기 부분** — I39:30. 직접 추적/격리 실험/상관/AI 가설/미상을 구분하는 공통 표시를 찾지 못함. 흩어진 글(직접 추적, 측정/해석/모름)만 있음.
3. **UCR(ENGINE-01/02 승인) 부분** — I39:12-24. 실행자 판정·plan은 있으나 GPU/센서 실행기, 브리지 지연·시간 계측 없음. LAT-01 D(DL-070) 실제 출력 지연 실측은 안 됨(A21:4).
4. **AI 진입 = 의미 있는 기능 묶음(사용자 정정) 부분** — GAP:12. ai-groups.ts에 고정 2묶음만.
5. **문서 상태가 코드와 어긋남** — REAL_APP_CHECKLIST 표 0 브랜치 `claude/loop-c`(RAC:13)는 옛 값; BUGFIX_PLAN:57 "무엇으로 시작할까요? 카드 — 고침 없음"은 코드에서 이미 고침(App.tsx:436). 또 BUGFIX_PLAN:79 기준선 `claude/loop-d` vs 현재 작업 트리 `claude/pd-00-02-first-artwork` — 기준선 변경 승인 근거는 이 조각에 없음(다른 조각 확인 필요).

기타 열린 것: LIVE-INPUT-RATE·MAX-RECONNECT-STORM·Live 값 자릿수(RAC:76-81, TASKS:17 미완), 확인 목록 1.4~1.11·3.1·3.4·2.10 실제 PC 미확인, Skill V-C "두 프로젝트 중 하나만 업데이트" 시험 미확인(A09:107), 앱 제자리 업데이트(GAP:11) 없음.
