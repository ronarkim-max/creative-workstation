# 조각 18 검증 결과 (읽기 전용 감사)

코드 기준: `/home/claude/cw-dev` 브랜치 `claude/pd-00-02-first-artwork` @ 1677c27 (수정·체크아웃 없음, 시험 실행 없음 — grep/읽기만).

## 1. 읽은 파일 (41개, 총 2,354줄 — 모두 처음부터 끝까지 읽음)

| 파일 | 줄 |
|---|---:|
| corpus-head/docs_working_VISUAL01_A_DESIGN.md | 56 |
| corpus-head/docs_working_CONNECTION_STATUS.md | 76 |
| corpus-head/docs_working_evidence_CW-300-408.json | 171 |
| corpus-head/docs_working_evidence_CW-800-806-and-rest.json | 190 |
| corpus/28.md | 44 |
| corpus-head/docs_working_MORNING_20261104.md | 53 |
| corpus/10.md | 53 |
| corpus-head/docs_working_README.md | 64 |
| corpus/09.md | 56 |
| corpus/45.md | 88 |
| corpus-docs/docs_decision-timing-evidence-20261106__DECISION_TIMING_SUMMARY_20261106.md | 46 |
| corpus-head/docs_working_CONTINUOUS_CREATIVE_DESIGN_INDEX_20261105.md | 47 |
| corpus-docs/dm9__CORE_PURPOSE_DRIFT_AUDIT_20261106.md | 50 |
| corpus-head/docs_working_P4_TIME_LATENCY_CW400.md | 32 |
| corpus-head/docs_working_OPEN_ISSUES.md | 50 |
| corpus-head/docs_working_PD07_SOUND_LAW.md | 37 |
| corpus-head/docs_working_GAP_UI28_20261103.md | 51 |
| corpus-docs/codex_ui-detail-references-2026-11-03__RECOVERY_12.md | 42 |
| corpus-docs/codex_ui-detail-references-2026-11-03__MANIFEST.md | 32 |
| corpus-head/docs_working_P7_AI_MAKING_CW700.md | 39 |
| corpus-head/docs_working_P5_CAPTURE_CLOSURE_CW500.md | 29 |
| corpus-head/docs_working_INFRA_PREP_001.md | 61 |
| corpus-head/docs_working_P8_OPEN_RULES_CW800.md | 36 |
| corpus-head/docs_ARCHIVE_INDEX.md | 33 |
| corpus-head/docs_research_R-UI001-T01-stack.md | 43 |
| corpus-head/docs_working_evidence_CW-200-209.json | 121 |
| corpus-head/docs_working_P3_UCR_SLICE_CW300.md | 34 |
| corpus/19.md | 37 |
| corpus-head/docs_working_CONNECT001.md | 33 |
| corpus-docs/dm9__DOMINO_007_SUMMARY.md | 45 |
| corpus-head/docs_working_evidence_CW-500-508.json | 117 |
| corpus-head/docs_working_evidence_CW-600-707.json | 136 |
| corpus-head/docs_working_DESIGN_SYSTEM_V1.md | 43 |
| corpus-head/docs_guides_AI_COLLABORATION_GUIDE.md | 50 |
| corpus-head/docs_working_PD08_RELATION_LINK.md | 33 |
| corpus/08.md | 48 |
| corpus-head/docs_working_LIBRARY_STORE_CW204.md | 41 |
| corpus/54.md | 42 |
| corpus-head/docs_working_PD09_BRANCH_COMPARE.md | 26 |
| corpus/61.md | 32 |
| corpus/22.md | 37 |

## 2. 항목 표

| # | 출처 파일:줄 | 출처 종류 | 요구 (짧은 인용 + 요지) | 상태 | 증거/이유 |
|---|---|---|---|---|---|
| 1 | VISUAL01_A_DESIGN:3,6; MORNING:40,44 | 승인된 결정 (VISUAL-01-Q=A, 11-04 07:4x) | "TD의 OP·Blender의 물체/모디파이어 … 고르고·뜯고·꽂고·되돌린다" — 창작 대상은 픽셀이 아니라 실제 생성 구조 | 구현됨(loopback) / 실제 PC 필요 | `app/src/loop/td-structure.ts`, `app/src/app/td-structure-view.tsx`, `external-fragment.ts`, `external-edits.ts`; STATUS_REGISTRY:26 "A2~A5 구현 · loopback" |
| 2 | VISUAL01:18,28 | 승인된 결정 | A1 "단계별 그림 줄(필름 띠)로 고르고(픽셀 위 클릭으로 OP를 맞히지는 않음)" | 구현됨 | `app/src/app/td-filmstrip.tsx`, design.css `.td-filmstrip`; P5 문서:18 "TD 픽셀 → OP 매핑은 그대로(기존 필름스트립)" |
| 3 | VISUAL01:19,29 | 승인된 결정 (LIB-EXT) | A2 "외부 파일·디컴파일 없음(TD 공개 Python API로 읽은 것만)" 우리 형식 조각으로 라이브러리 저장 | 구현됨 | `loop/external-fragment.ts`(지문 FNV, cleanExternal), loop-ui.tsx "외부 조각" 항목; desktop에 .toe 직접 파싱 코드 없음(grep `toecollapse` 0건) |
| 4 | VISUAL01:20,31; MORNING:45 | 승인된 결정 (TD-WRITE 안전장치) | A4 "우리 전용 COMP(`/cw_plugged/…`) 안에만 새로 만들고 … 원래 네트워크의 기존 OP·값은 바꾸지 않는다", 빼기=실행 취소 | 구현됨(loopback) / 실제 PC 필요 | `desktop/connections.cjs:1011,1042`(cw_plugged 밖 bind 거부), `external-edits.ts:110-124`, `desktop/integrations.test.cjs:70-82`(꽂기·되돌린 뒤 사라짐) |
| 5 | VISUAL01:21 | 승인된 결정 | A3 값 직접 바꾸기 + Undo, "식(expression)인 매개변수는 기본적으로 잠금" | 구현됨 | `td-structure-view.tsx:31,39` `lockedExpr = p.mode === 'expression'`; `touchdesigner_setup.py:429` "expressions are never overwritten" |
| 6 | VISUAL01:22,32 | 승인된 결정 | A5 "여기서부터 다시" = 그 순간 값을 복사본 COMP(`/cw_versions/…`)에, 원본 그대로 | 구현됨(TD·Blender) | `external-edits.ts:186-194`, `td-structure.ts:161-171`, `version-tree.tsx:93-111`(TD /cw_versions · Blender CW_Versions) |
| 7 | VISUAL01:23 | 승인된 결정 | Blender: 꽂기는 "우리 전용 컬렉션(`CW_Plugged`)의 새 물체/모디파이어로만, 원래 물체 불변" | 구현됨(loopback) | `connections.cjs:1158`, `external-edits.ts:198-207`, loop-ui.tsx:243 |
| 8 | VISUAL01:44,56; MORNING:52 | 승인된 결정(사용자 "화면이 비는 기간을 만들지 않는다") | A6 MOCK 제거는 "Windows 실제 확인 직후 실행", 그 전 MOCK 유지·빈 화면 금지 | 부분 | MOCK 아직 있음(`result-stage.tsx:31,347` "MOCK 시각 미리보기 · 바람 신호 MOCK", `cube.ts`) — 빈 화면 금지는 지켜짐. 그러나 CURRENT_STATE:68-72,110에 실제 Windows TD real-app 확인 기록이 있는데 STATUS_REGISTRY:25-26은 여전히 "A6 대기". 착수 조건 충족 여부를 문서가 판정하지 않음. "외부 프로그램을 켜면 실제 결과가 여기에" 빈 화면 안내 문구 없음(grep 0) |
| 9 | VISUAL01:56 | 승인된 결정(운영) | MOCK 제거로 Blender 꽂기·다시·"시작" 대체가 없으면 "줄어드는 창작 행위로 먼저 알린다" | 보류·범위 밖 | A6 미착수라 해당 없음 |
| 10 | MORNING:26 | AI 제안·설계(결함 수정) | TD 설치 스크립트가 Execute DAT 계열에 없는 `callbacks` 사용 → 수정 | 구현됨 / 실제 PC 필요 | `touchdesigner_setup.py:100,233` CHOP Execute/Execute DAT는 text 사용; 남은 `callbacks`는 OSC In DAT(92)·Script TOP(195,206) — 이 OP들은 callbacks 매개변수가 있음(짐작, 실제 TD 확인 필요) |
| 11 | MORNING:16,37 | AI 제안·설계 | TD 화면 품질 선택(낮음) | 구현됨 | `external-panel.tsx:39,72`, `connections.ts:113` |
| 12 | MORNING:47; DECISION_REQUESTS:73 | 승인된 결정(AUTO-PIC 유지) | 독립 실행 프로그램이 켜질 때 TD 화면 받기 자동 시작(루프백만) | 구현됨 | `external-picture.tsx:85` "ASSUMPTION AUTO-PIC", `connections.cjs:10` LOOPBACK |
| 13 | MORNING:23,35 | AI 제안·설계 | TD/Max/Blender 양방향 잇기 + 공통 결함 3개(메아리·마지막 값 유실·다음 변경 삼킴) | 실제 PC 필요 | `app/src/app/route-runner.ts`, `loop/routes.ts`(+routes.test.ts); 실제 3개 프로그램 동시 왕복은 사용자 PC에서 값 따라가기 확인 필요 |
| 14 | MORNING:48; OPEN_ISSUES:12 | 승인된 결정 (MERGE는 Windows 확인 후) | main 병합은 실제 Windows 확인 뒤 / 사용자 승인 | 구현됨(지켜짐) | `git merge-base`: `claude/loop-b`, `cw/p3-p7` 모두 origin/main에 없음; main 최신 c9d75bc(#64) |
| 15 | 28.md:6,15 | 승인된 결정(UI-001 수용조건) | Result/Structure/분할, 노드 드래그/연결/삭제/정밀입력+Undo, Inspector Follow/Pinned, AI diff 적용/거부/충돌, A/B 실험·파라미터 부분 채택, JSON 저장/손상 거부 | 구현됨 | `App.tsx:609`(결과/구조/나란히), `inspector.tsx`(Pinned), `model/session.ts:476,489`(forkExperiment/proposalFromExperiment), `model/format.ts`, `model/commands.ts` |
| 16 | 28.md:41; AGENTS 리마인드 | 사용자 원문 요지(승인) | "현재 인터페이스 구조/조작 흐름을 유지하고, 시각 디자인은 나중에 … 깔끔하고 세련되고 섹시하게", 임시 외관 최종 확정 금지 | 부분 | 디자인 v1 토큰 적용됨(`src/index.css:3,15,17` `--bg #07090d`, 매체 색) — DESIGN_SYSTEM_V1 "최종 아님"; E4 시안 2~3안 비교·E5 Windows 확인 없음 |
| 17 | 28.md:19 | AI 제안(성능 기준) | 60fps 근처 기준 — 당시 33ms 평균으로 "확인 못함" | 보류·범위 밖 | 이후 PERF 기록은 CPU 비용 모델만(P4 CW-405); 실제 PC fps 판정 기록 없음 |
| 18 | DESIGN_SYSTEM_V1:5-9 | 사용자 원문(USER_STATED E1) | "기본은 어두운 스튜디오 장비(1) + 미니멀(2), 세부 수정할 땐 실험실/해커(3)", "결과 탭엔 평소엔 결과만, 구조 탭엔 다 펼쳐져", "매체마다 다른 색", "레퍼런스 사진 22장 꼭 포함" | 부분 | 토큰·매체 색·Pretendard/고정폭(`index.css`, `design.css`), 결과 도구 숨김(`auto-hide.ts`). 링 노브·사건 타임라인 컴포넌트, E4/E5 시안 비교는 없음 |
| 19 | RECOVERY_12:3,42; MANIFEST:3,32 | 운영 규칙 / 승인 아님 | 레퍼런스 원본 22장 보존(미업로드 0), "디자인은 계속 PROPOSED", 저작권 미확인·재배포 승인 아님 | 구현됨 | `git ls-tree origin/codex/ui-detail-references-2026-11-03` originals 22개; main 미병합 |
| 20 | 45.md:11-14 | 사용자 원문 | "결과 탭, 구조 탭, 나란히 탭은 서로 화면 위치를 연동하지 않아요 … 작품(구조) 자체는 하나" | 안 됨 | `StructureView` 마운트는 `App.tsx:649` 한 곳뿐, 화면 위치(viewport) 저장 코드 없음(`structure.tsx:39,60`은 마운트·변경 때 `fitView`), "이 위치로 맞추기" 버튼 없음. 작품 하나 공유는 됨(같은 store) |
| 21 | 45.md:29-31 | 사용자 원문(보관) | 구조 탭을 "엄청 디테일한 것까지" — 지금은 아이디어 보관만 | 보류·범위 밖 | 사용자 스스로 보관 지시. 일부(TD 단계 그림, 식 편집, 점선 관계선)는 생김 |
| 22 | 45.md:46-49,72 | 사용자 원문 | 상단 버튼 "DAW 맨 위 버튼들처럼 작은 버튼 … 한 줄", "Ableton 왼쪽 브라우저처럼 … 라이브러리 시스템" | 안 됨(보류 — 트랙 E, 시안 후 사용자 선택) | `App.tsx:609` 여전히 `workspace-toolbar`+`workspace-viewbar` 두 줄; 왼쪽 브라우저 컴포넌트 없음(grep 0) |
| 23 | DECISION_TIMING:5-14,38-46 | 운영 규칙 | G0~G5 결정 시점; "DEFERRED는 승인 대기가 아니라 선행 증거가 없음", "기존 결정이 확인되면 다시 묻지 않는다" | 보류·범위 밖(코드 판정 대상 아님) | 문서 운영 원칙. P3~P8 문서가 CONDITIONAL(G3/G4) 표기로 따름 |
| 24 | CONT_DESIGN_INDEX:7; 54.md:10 | 사용자 원문("그냥 나랑 같이 하자") | 매시간 자동 연속 설계는 사용자 지시로 일시정지 | 어긋남(문서) | 현재 브랜치·main의 INDEX:7은 여전히 "매시간 반복"만 적고 일시정지 표기 없음(PR #54 미병합 쪽에만). 자동화 실제 상태는 이 환경에서 확인 불가 |
| 25 | CORE_PURPOSE_DRIFT_AUDIT:4-5,26 | 사용자 원문 | "점점 이상한데로 빠지는거같다 좀 더 본질로 돌아와야해" → DOMINO-011 중단, 개념 연쇄 중단 | 구현됨(운영) | 현재 브랜치 docs에 DOMINO 001~003만, 이후 작업은 PD(제품) 단위로 전환(PD00~PD12 문서) |
| 26 | CORE_PURPOSE_DRIFT_AUDIT:30-32 | AI 제안·설계(감사) | 하나의 E2E 창작 시나리오: 바람 → 입자 → 실제 오디오, 특이 순간 포착 → 개인 악기 | 부분 | `?start=sim`(P3 CW-306), 작품 1·W3·W4 fixture(`app/fixtures/benchmarks/`), `e2e/artwork.spec.ts`; 바람은 여전히 MOCK 신호(`result-stage.tsx:347`), 실제 센서 없음, 사용자 작품 시험(CW-806/607) 없음 |
| 27 | P3:18; OPEN_ISSUES:16 | AI 제안(ASSUMPTION) | effect 7항목(pure·stateful·reads-time·random·external-read·external-write·device-output), 보증은 플래너가 계산(Replay Contract REJECTED 반영) | 구현됨 / 승인 대기 | `model/types.ts`, `model/replay.ts`; EFFECT-KINDS가 DECISION_REQUESTS.md에 없음(grep 0) |
| 28 | P3:19; evidence-300:74 | 승인된 결정(LOOP-01) | "숨은 지연 금지 → 0-지연 고리는 막고 보존, 상태를 거친 되먹임만 허용" | 구현됨 | `model/execution.ts:28,41` zero-delay-cycle; PD-08 양방향 고리 통과(`pd08-relation.test.ts`) |
| 29 | P3:24-25,34 | AI 제안·설계 / CORE §2-C | 실제 입자 시뮬레이션, 정렬도 → FM 변조("단순 출력 mix로 축소 금지") | 구현됨(unit+e2e, 장치 없음) | `loop/particles.ts`, `loop/sim-live.ts`, `e2e/sim.spec.ts` |
| 30 | P3:20 | AI 제안·설계 | CW-302 공통 실행기 init/update/dispose 인터페이스 | 안 됨(문서상 PARTIAL로 정직 표기) | 코드에 단일 실행기 타입 없음 — 문서와 일치 |
| 31 | P4:8,19; OPEN_ISSUES:14,37 | 승인된 결정(DL-068/069) + AI ASSUMPTION | Fast Path + Shadow 준비→arm→commit, 충돌 시 사람 조작 우선, "늦으면 원본 유지" — 기본 late=cancel (DL-069 기본 후보는 '연기') | 부분 | `loop/shadow.ts:9-11,32,82`; **앱 코드 어디에서도 shadow.ts를 import하지 않음**(grep 0, 시험만) → UI·AI 적용 경로 연결 없음. SHADOW-LATE 질문이 DECISION_REQUESTS에 없음 |
| 32 | P4:18 | 승인된 결정(DL-068 손 입력 안 늦춤) | 결과 바퀴·소리 엔진이 닿는 파일에 AI·fetch·eval·동적 import 없음 | 구현됨 | `loop/fast-path.test.ts:78-85` 정적 검사 시험 |
| 33 | P4:17,29; OPEN_ISSUES:36 | 승인된 결정(TIME-01) | 시계 이름 붙이고 "같이 잰 짝이 있을 때만" 변환, 다른 시계 숫자를 빼지 않음 | 부분 | `loop/time.ts`(+time.test.ts). 기존 `route-runner.ts`는 Date.now 차이 3초 창 사용(중복 제거용, 문서가 위험으로 명시) |
| 34 | P4:20-21; OPEN_ISSUES:38 | AI 제안(CONDITIONAL) | CW-403/404 실제 TD/Blender 왕복·소리 장치 xrun 실측 | 실제 PC 필요 | 실제 장치 수치 0개(문서 자인) — 사용자 PC에서 p50/p95 왕복·ASIO/WASAPI xrun 측정 필요 |
| 35 | P4:23 | AI 제안 | CW-406 바깥 센서 원본 기록·재생, 실제 장치(Web Serial/MIDI)는 권한·G4 | 부분 | `loop/sensor-input.ts`(+test); 실제 장치 입력 없음 |
| 36 | P5:18-19; evidence-500:43 | 승인된 결정(CAP-01 정정 "물체·움직임·규칙이 기본") + CORE §2-B | 결과의 실제 입자 고르기; "지금 한 번만"(상태)과 "앞으로의 규칙"(구조)을 섞지 않음 | 구현됨(입자·3D) / 부분(소리 구간·AI 지시) | `loop/object.ts`, `app/object-ui.tsx:16,32,41`; 소리 구간 선택·말로 고르기 실제 AI 아님(`object-ui.tsx:163` "규칙 기반 · 실제 AI 아님") |
| 37 | P5:23 | 승인된 결정(CUT-01/FRAG-01) | Closure를 계산(바깥 입력·담지 않는 상태·장치·보증·출처) | 구현됨 | `loop/closure.ts:34,69` |
| 38 | P5:26; P8:20 | AI 제안 + DOMINO-005 배제 | 역발명: "가장 가까운 하나를 원래 원리라 부르지 않음", 구별 불가 표시 | 구현됨 | `loop/inverse.ts:9,50,89` |
| 39 | P5:25; P3:29 | 운영 규칙(정직 표시) | MOCK 아닌데 MOCK/"그대로" 거짓 표시 고침, 상태 거친 것은 "근사" | 구현됨 | `loop/fidelity.ts`, result-stage 라벨 `result-stage.tsx:347` |
| 40 | P5:27; evidence-800:5 | AI 제안 | CW-309 50회 수정 자원 계수기 | 구현됨 | `loop/p5-capture.test.ts:146-147` |
| 41 | P7:17; evidence-600:55 | AI 제안 / AI_PRO "명령 송신 ≠ 수행" | `cw capabilities`: TD/Blender/Max는 CLI에서 "unknown" | 구현됨 | `app/tools/cw.ts:49` |
| 42 | P7:19; evidence-600:95 | AI 제안 | AI 구조 제안: 노드는 목록 종류만, ID는 앱이 만듦, 틀리면 전부 대며 거절, 한 트랜잭션 | 구현됨(가짜 답) | `loop/ai-plan.ts`, `p7.test.ts`; `planWithRepair`는 `panels.tsx`·`merge-ui.tsx`에서 사용 |
| 43 | P7:20; PD07:9,26; OPEN_ISSUES:15 | 운영 규칙(새 보안 경계=사용자 결정) | 임의 코드 노드(JS·GLSL·WASM)는 CODE-NODE-Q 결정 전 넣지 않음 — 식 언어만, eval 없음 | 구현됨(지켜짐) / 결정 질문 미등록 | `model/expr.ts:10`, `loop/expr-voice.ts:130` "eval·new Function 없이"; `new Worker`/WebAssembly 0건. 단 OPEN_ISSUES:5 "질문 원문은 DECISION_REQUESTS.md"인데 CODE-NODE-Q가 DECISION_REQUESTS.md에 없음(grep 0) — 사용자가 답할 정본 질문이 없음 |
| 44 | P8:11,28,36; evidence-800:51,187; OPEN_ISSUES:49; P7:18 | 사용자 원문(인터뷰 7라운드) | "작은 변경은 바로 / 큰 변경 승인 / 급진 실험 중 바로 / 상황별 설정" | 구현됨 / 문서 어긋남 | `loop/ai-apply-policy.ts:1-25`(param.set 8개 이하 바로, 구조 검토, 실험 중 바로, 설정 3종), `panels.tsx:12`. 그러나 OPEN_ISSUES:49는 여전히 "지금은 모두 승인 — CW-701"(낡음), P7:18도 "없음"으로 남음 |
| 45 | CONNECT001:13 | 당시 승인 범위(2026-11-01) | "AI는 수치 제안만 하며 자동 실행하지 않는다" | 폐기·갱신(어긋남 아님) | 인터뷰 7라운드 사용자 변경으로 대체(evidence-800:51). AI 시간 상한도 90초→`connections.cjs:11` 240000ms로 바뀜(기록 동결 문서라 고치지 않음) |
| 46 | P8:17 | AI 제안 | CW-800 상태 식(prev·px), 화면 바퀴와 다시 돌리기 같은 step, ±100만 자르기·NaN 0 | 구현됨 | `model/expr.ts:5,16,35,76-77,115,137` |
| 47 | P8:18; PD08:12-13 | AI 제안 | 입자 관계 규칙 Attract·Lag·Radius·Entrain, 기본값이면 예전과 비트 동일 | 구현됨 | `loop/particles.ts:39-40` |
| 48 | P8:21; PD08:12,33; evidence-800:188 | AI 제안 / CW-804 "단순 매핑 아님" | Vicsek → Kuramoto 관계 법칙 이식, PD-08에서 실제 이웃 그래프로 | 구현됨 | `loop/oscillators.ts:2,26,70`, `model/relation-ports.ts:2,9-10`(domain 'state'), `e2e/artwork.spec.ts:328-346` data-relations |
| 49 | P8:22 | AI 제안 | CW-805 끌기 조작기: 손짓 → 노드 값, 한 번 = 실행 취소 한 칸, 다른 작품에서 다시 묶기 | 구현됨 | `loop/gesture-control.ts:9,12,21` |
| 50 | P8:23,33 | AI 제안(CONDITIONAL G5) | CW-806/607 사용자 실제 작품으로 여섯 능력 섞어 쓰기 | 실제 PC 필요 | 사용자가 한 작품을 만들며 써 봐야 판정 |
| 51 | evidence-800:49-50; P8:26-27; OPEN_ISSUES:21-22; LIBRARY_STORE:35-38 | 승인된 결정(LIB-STORE·PORT-TOKEN "전부 허용할게", WIN-BUILD 11-07 09:14) | 라이브러리 파일 저장(문서/Creative-Workstation/Library, 원자 쓰기, 내용 지문 중복 제거, 옛 키 복사만), 브라우저는 IndexedDB; 켤 때마다 비밀 값 | 구현됨 / 실제 PC 필요 | `desktop/library-store.cjs:3-4,16-19,52`, `app/library-backend.ts:6,21`, `desktop/link-token.cjs:2,10-12`; TD 시작 파일·Blender 자동 시작 재설치는 사용자 PC 필요(OPEN_ISSUES:22) |
| 52 | LIBRARY_STORE:3 | 문서 상태 | 이 문서는 "PROVISIONAL — 구현 안 함"이라고 적음 | 어긋남(문서 낡음, 경미) | 이후 구현됨(#51) — 정본 STATUS가 이김이라 했지만 이 문서 머리는 고쳐지지 않음 |
| 53 | PD07:11-23 | AI 제안(PD-07, PARTIAL) | 식 소리(샘플마다 AudioWorklet), 이름 붙인 상태, 구조에서 110→330 고치면 실제 소리 높이 1.8배, 실행 취소 | 구현됨(e2e, 실제 스피커 아님) | `loop/expr-voice.ts:12,130-186` registerProcessor; `e2e/artwork.spec.ts:305-313`; `docs/working/evidence/PD-07/` |
| 54 | PD07:21,30 | AI 제안 | 실제 AI 제작 W3, 로컬 모델(qwen3)로는 아직 안 돌림 | 부분 | `fixtures/benchmarks/W3-ai-chaos-voice.v3.json` 있음; 사용자 PC 실기 없음 |
| 55 | PD08:20 | AI ASSUMPTION | 단자 종류 `state`를 v3 형식에 추가(새 파일은 옛 앱 못 엶) — 저장 형식 변경 | 부분(승인 확인 없음) | `model/relation-ports.ts`; AGENTS "되돌리기 비싼 결정 = 사용자 확인"인데 저장 형식 변경에 대한 사용자 승인 기록은 이 조각에 없음(짐작: PD-08 자율 진행 중 ASSUMPTION) |
| 56 | PD09:11-18 | 승인된 결정(DL-062/063) + AI 제안 | 버전 나란히 재기 "점수·순위 없음", 고른 것만 원래로(3-way), AI 보정안은 복사본에서 새 버전, 식 변경도 병합 항목 | 구현됨(e2e, 가짜 AI) | `loop/branch-compare.ts:7,18`, `app/merge-ui.tsx:21,29,46`, `loop/merge.ts`, `pd09-branch.test.ts` |
| 57 | 61.md:6,15 | 사용자 원문(PRODUCT-FIRST, 11-07) | "AI가 실제 작품·새 알고리즘을 만들고 … Result 탭에서 하나의 살아 있는 완성 작품 … 해체·변형 … 재조립" — "서류/체크리스트만으로 마감하지 말 것" | 부분 | PD00~PD12 문서·코드(pd02~pd10 시험, W1~W4 fixture). PD-11(디자인)·PD-13~15·UAT-A/B/C 인수시험 기록 없음 |
| 58 | 61.md:24-29; DECISIONS_CURRENT:28 | 승인된 결정(방향만, EPL-01) | 가져온 실제 Max/TD/Blender 프로젝트 파일의 구조·인과 분석 → 지식/Fragment/Skill 축적 | 안 됨(방향 승인, 구현 승인 아님) | 실제 프로젝트 파일을 가져오는 코드 없음(desktop에 .toe/.blend/.maxpat 읽기 0건). 살아 있는 TD/Max 구조 읽기(`td-structure.ts`, `max-to-expr.ts`)만 있음 |
| 59 | 22.md:6 | 승인된 결정(ARCH_T03) | 7개 명령 node.add/remove/move/rename, edge.connect/disconnect, param.set, 하나의 Immer produceWithPatches, 실패 시 흔적 0 | 구현됨 | `model/commands.ts:1,21-29`, `package.json` immer 11.2.9 / fast-check 4.10.2 |
| 60 | 19.md:6 | 승인된 결정(T03-2) | 포트 단위 의존 그래프, zero-delay-cycle, Delay 경로 보존, domain mismatch 자동 변환 없음 | 구현됨 | `model/execution.ts:4,28,218,232` |
| 61 | 19.md:13,21; 22.md:15; CONNECTION_STATUS:22-23 | 운영 규칙(사용자 승인) | Pro 경로, Task당 3회·각 5분(예외 600초는 #19만), 실패 시 STOP·자동 재시도 금지, 모델 fallback 금지 | 구현됨 | `tools/claude-runner/pro-provider.mjs:6-8,34` (MODEL sonnet-5-5, CALL_MS 300000, MAX_CALLS 3, STOP "no automatic retry") |
| 62 | CONNECTION_STATUS:27; 10.md:17 | 운영 규칙 | 소문자 ASCII 경로·최대 10파일/64KiB씩/전체 256KiB, 정해진 경로·내용만 허용 | 구현됨 | `tools/claude-runner/task-artifact.mjs:24,29,80` |
| 63 | 09.md:14-23; INFRA_PREP:14-23 | 승인된 결정(#9 "승인") | runCheck 단일 deadline, async ≤64KiB chunk, O_NOFOLLOW, 취소 뒤 실행기 0회 | 구현됨 | `tools/claude-runner/preparation.mjs:12,15-17,31` |
| 64 | 08.md:6; CONNECTION_STATUS:61 | 운영 규칙 | 미격리 `--once`/`--dry-run` 비활성, `--check-only`만 | 구현됨 | `tools/claude-runner/runner.mjs:8` "--once disabled pending Claude isolation approval" |
| 65 | 10.md:29; 09.md:27; CONNECTION_STATUS:74-76; AI_COLLAB:36 | 운영 규칙(안전) | API 종량제·인증정보 복사/마운트·설치/sudo·서비스·main 병합 금지, .env·키·토큰 Git 금지 | 구현됨(저장소에서 확인 가능한 범위) | `git ls-files`에 .env/키 파일 없음(link-token은 코드만, 값은 사용자 폴더); main 미병합(#14) |
| 66 | CONNECT001:10-12,27 | 당시 승인 범위 | Max 7400·TD 7401·Blender 7402, 세 수신기 loopback만 바인딩 | 구현됨 | `desktop/connections.cjs:10,31,40` |
| 67 | CONNECT001:24; OPEN_ISSUES:33 | AI 제안(정직 표시) | OSC `전송` ≠ 상대 수신 확인; UDP 신호는 여전히 인증 없음 | 부분(정직하게 열림) | PORT-TOKEN은 그림 포트 7421·7422만, OSC는 무인증 — 문서와 일치 |
| 68 | AI_COLLAB:7-8,20,43 | 운영 규칙 | Git이 유일한 정본, ChatGPT 대화가 자동 반영됐다고 보지 않음 → `DECISION_REQUESTS.md`에 기록 | 부분 | CODE-NODE-Q·UNDO-TD-HAND-Q·BLENDER-PIC-INTERACT·SHADOW-LATE·EFFECT-KINDS가 OPEN_ISSUES에만 있고 DECISION_REQUESTS.md에 없음(grep 0) |
| 69 | README:4,6,12-14 | 사용자 원문 요지("먼저 단일 정본과 문서별 역할을 정의") | "한 가지 사실은 한 곳에만", 결정=DECISIONS_CURRENT, 상태=STATUS_REGISTRY | 부분 | 정본 파일 모두 존재(확인). 그러나 같은 상태가 OPEN_ISSUES·P7·LIBRARY_STORE에 다르게 남아 있음(#44, #52) |
| 70 | README:62 | 운영 규칙 | `CURRENT_STATE.md`가 약 200줄이면 오래된 것을 `history/`로 그대로 옮김 | 어긋남(운영) | `docs/working/CURRENT_STATE.md` 331줄; history 마지막 파일은 2026-11-04까지 |
| 71 | README:64 | 운영 규칙 | "새 문서를 만들면 이 지도에 역할을 적는다" | 어긋남(운영) | README에 OPEN_ISSUES·P3~P8·PD07~PD09·LIBRARY_STORE·EVIDENCE_PACKET 언급 0건 |
| 72 | GAP_UI28:46-48 | AI 대조(당시 없음 목록) | 우클릭 메뉴, 소리 미터, 공연·전시 모드, 한/영 전환, 밝은 화면, 보이스 투 텍스트 등 | 부분 | 우클릭(`context-menu.tsx`)·소리 미터(`audio-plug-meter`)는 생김; 공연 모드·한/영·밝은 화면·음성 입력은 없음(grep 0, `object-ui.tsx:163` "음성 입력은 다음 단계") |
| 73 | R-UI001-T01:25,38-39 | AI 제안(Claude 자율 기술 선택) | @xyflow/react 채택, `fitViewOptions maxZoom 1`, 한글 폰트 명시 | 부분 | xyflow 사용(`structure.tsx:134`), 폰트 명시(`index.css:30`); `structure.tsx:134`의 `fitView`에 maxZoom 1 옵션은 안 보임(maxZoom 2.5) — 이후 바뀐 것으로 짐작 |
| 74 | DOMINO_007_SUMMARY:5,39 | AI 제안(PROVISIONAL) | Mutation Event/Transformation Score; 배제: "단순 결과 믹스를 구조 변형이라고 부름" | 보류·범위 밖 | 코드에 Mutation Event 없음(설계만). 배제 조항은 P3 §2-C 판단과 일치 |
| 75 | 54.md:13-17,31-38 | 사용자 원문 | "전문이 저장된거랑 요약본이 저장된게 따로 … 구분해서 저장해줘" | 부분 | PR #54(미병합)에서 분리. 현재 브랜치에 `docs/working/summaries/` 없음, DOMINO 001~003 전문만 |

## 3. 가장 중요한 문제 (사용자 원문·승인된 결정 중 안 됨/부분/어긋남, 심각한 순)

1. **사용자 원문 "보기마다 화면 위치를 따로" — 안 됨** (corpus/45.md:11-14). 구조 보기는 `App.tsx:649` 한 곳에서만 그려지고, 화면 위치를 저장하는 코드도 없음(`structure.tsx:39,60`은 `fitView`만). #45에서 "다음 구현 후보"로 가장 먼저 하기로 한 일인데 시작하지 않음.
2. **승인 VISUAL-01 A6 (MOCK 제거) — 착수 조건 판정이 빠짐** (VISUAL01_A_DESIGN:44). CURRENT_STATE에는 Windows 실제 TD 확인 기록(:68-72, :110)이 있는데 STATUS_REGISTRY:25-26은 계속 "대기". 결과 화면에 MOCK 그림·MOCK 바람이 그대로 남아 있음(`result-stage.tsx:347`). 빈 화면 안내 문구도 없음.
3. **승인 DL-068/069 Shadow(준비→arm→commit, 늦으면 원본 유지) — 모델만 있음** (P4:19, OPEN_ISSUES:37). 앱 코드 어디에서도 `loop/shadow.ts`를 쓰지 않음(시험만 씀). 기본값 cancel(SHADOW-LATE)도 DL-069의 기본 후보(연기)와 다른데 사용자 확인을 받지 않음.
4. **결정 질문이 정본에 없음** (AI_COLLAB:20, OPEN_ISSUES:5). CODE-NODE-Q·UNDO-TD-HAND-Q·BLENDER-PIC-INTERACT·SHADOW-LATE·EFFECT-KINDS가 `DECISION_REQUESTS.md`에 없어, 사용자가 답할 질문 원문이 등록되지 않음. 덧붙여 PD-08이 저장 형식 v3에 `state` 단자를 넣은 것(새 파일은 옛 앱에서 못 엶)도 사용자 승인 기록이 보이지 않음(PD08:20).
5. **사용자 지시 "단일 정본" 운영이 낡음** (README:4,62,64). 새 문서 11개 이상이 문서 지도에 없음. `CURRENT_STATE.md`는 331줄(기준 약 200줄). OPEN_ISSUES:49·P7:18은 "AI 작은 변경 바로 적용"이 아직 없다고 적었지만 실제로는 구현됨(`ai-apply-policy.ts`). 일시정지된 매시간 자동화도 INDEX:7에 반영되지 않음.
6. (부분) **사용자 원문 상단 한 줄 + 왼쪽 브라우저** (45.md:46-49)와 **E1 디자인 취향**(DESIGN_SYSTEM_V1:5-9): 토큰과 매체 색만 적용됨. 상단은 여전히 두 줄이고 왼쪽 브라우저·시안 비교(E4)는 없음. 트랙 E 보류라 어긋남은 아님.
7. (부분) **PRODUCT-FIRST** (61.md:6,15): PD-00~PD-10·PD-12는 조각 단위로 있음. 한 작품 전체 인수시험(UAT-A/B/C)·PD-11·PD-13~15·실제 PC 사용자 작품 시험은 기록이 없음. EPL-01(실제 프로젝트 파일 분석)은 방향만 승인된 상태이고 코드는 없음.
