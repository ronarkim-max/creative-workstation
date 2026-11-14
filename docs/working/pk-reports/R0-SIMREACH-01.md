# R0-SIMREACH-01 제출 보고 / 2026-11-11 / worktree `r0-first-fable52`(갈래 `ronarkim-max/r0-first-fable52`)

계약: `R0-SIMREACH-01-CONTRACT.md` v1(Codex가 고정, SHA256 `35515FF4…DF11AE5F` — 받은 값과 직접 계산한 값이 같음). 기준 커밋은 계약의 Baseline 줄 그대로(작업 시작 때 HEAD가 그 값인지 확인함).
소유 보충: `R0-SIMREACH-01-OWNERSHIP-ADDENDUM.md`(Codex, 내 질문 `msg_bae256a10fcb`의 답 — 수용 기준은 안 바뀜, 첫 제출 진행 중 repair_count 0/3).
**독립 판정(2026-11-11): Codex PASS — 이 좁은 계약(R0-SIMREACH-01)에 한해서.** R0 전체·PK 완료·출시·전체 CI 승인이 아니다. 판정문: `R0-SIMREACH-01-REVIEW.md`(Codex 감독 폴더, 저장소 밖). 고쳐 다시 낸 횟수 0/3. 아래 "수용 기준별 증거"부터는 구현자가 제출 때 쓴 그대로이고(구현자 자체 확인), Codex가 따로 확인한 것은 바로 아래 절에 있다. 판정 뒤 이 worktree 갈래에 로컬 커밋 하나(위치는 `node app/tools/where.ts R0-SIMREACH-01`) — push·병합 안 함.

## Codex 독립 판정 (판정문에서 옮김)
- **AC-01~AC-06 모두 PASS.** Codex가 직접 돌린 것: 고치기 전 재현(실패) → 고친 뒤 제품 함수 진단 exit 0 · unit 7개 파일 62/62(`plan`·`ucr-slice`·`particles`·`control-graph`·`support-line`·`pd05-assemble`·`port`) · typecheck · lint(exit 0, 있던 경고) · **계약 글자 그대로의 브라우저 명령**(설치된 Chrome, 추적 설정) 6/6 통과(13.1초) · 1440×900·900×700 화면 확인 · 고치기 전후 덤프 해시 비교(그림만 끊은 작품의 `plan` 하나만 다르고 시뮬레이션 덤프 6개는 바이트 같음) · 소유 파일 diff와 package·lock·설정·`tools/notices*`·시험 목록이 안 바뀐 것 · `git diff --check` 깨끗.
- 구현자 쪽 증거로 받아들인 것: 관련 unit 24개 파일 272개 통과, `npm run build` exit 0. 처음의 서버 시작 시간 초과 실패는 로그에 그대로 남아 있고, 마지막에는 계약 명령이 설정 바꿈 없이 통과.
- **이 판정이 말하지 않는 것(그대로 남는 한계):**
  - 전체 unit·전체 CI·출시는 **PASS 아님.** 전체 unit은 1257 통과 / 1 실패(`tools/notices.test.ts`). Codex가 재현: `node app/tools/notices.ts`가 exit 1 — 이 환경에 `npm.cmd`가 없고 `npm.exe`만 있음. 그 도구·시험·package·lock은 기준 커밋과 같고 이번에 바꾼 모듈을 읽지 않는다 → 전부터 있던 실행 파일 찾기 문제, 이 좁은 계약은 막지 않음. 고치지 않았다(범위 밖).
  - 새 시험 7개는 `test-inventory.json`에 아직 없다(이번 편집 범위 밖 — 나중 정리). 시험 목록 전체 검사를 돌린 증거는 없다.
  - 전체 e2e · 외부 앱(Max/TouchDesigner/Blender) 연동 시험 · Electron 실행본 · 실제 스피커 · 사람 확인은 이 고침에 대해 하지 않았다.

## 무엇이 문제였나 (사용자 눈으로)
입자 예제에서 입자의 **그림 연결만** 끊고 "정렬도 → 소리" 연결은 남기면 입자는 계속 계산된다(소리가 그 값을 따라감). 그런데 구조 화면은 Sensor/Noise·Mapper에 **"결과에 아직 반영 안 됨"** 딱지를 붙였고, 입자에는 "실제 소리 조절에 쓰임"만 적어 입자 계산이 돌고 있다는 사실이 안 보였다. 소리를 실제로 만드는 줄기를 조사·편집하려는 사람에게 거짓 표시.

원인: 실행하는 쪽(`SimLive.sync`)은 `liveSimIds`(그림 길 + 결과에 닿는 모든 길)로 입자를 고르는데, 설명하는 쪽(`plan`)은 `resultSimIds`(그림 길만)로 골랐다. 같은 결함의 3D 형태 쪽은 `PK-10-plan-form-reach`에서 이미 같은 방식으로 고쳐져 있었다(선례).

## 바꾼 것 (전부)
| 파일 | 바꾼 것 |
|---|---|
| `app/src/loop/sim-live.ts` | 있던 `liveSimIds`에 `export`만 붙임(한 낱말). 계산·판정 안 바꿈 |
| `app/src/loop/plan.ts` | 입자 반복을 `resultSimIds` → `liveSimIds`로. `resultSimIds`는 "그림에 그리는가"를 가르는 데만 씀. 그림에 이은 입자의 설명 글은 글자 하나 안 바꿈. 그림에 안 이은 입자는 "결과에 (소리 등으로) 닿음 → 실제 입자 시뮬레이션이 상태를 계산(그림에는 안 그림)" |
| `app/src/loop/plan.test.ts` | 시험 6개 추가(`R0-SIMREACH-01 …` 묶음) + import |
| `app/e2e/sim.spec.ts` | 브라우저 시험 1개 추가(AC-03) |
| `app/src/loop/ucr-slice.test.ts` | **보충 문서로 이 시험 본문 하나만 소유 확장.** "그래프를 고치면 계획이 바로 바뀐다(입자 → 결과 끊기 → sim 실행자 사라짐)" — 제목 그대로, 본문만: 그림 연결만 끊으면 `sim` 남음(주석으로 두 길 설명) → 소리 연결까지 끊으면 `sim` 사라짐. 지우거나 건너뛰지 않음(확인 하나가 늘어남) |
| `docs/working/CURRENT_STATE.md` · `TASKS.md` | 이 고침 한 줄씩 |
| 이 보고서 | 새 파일 |

화면 부품·CSS·저장·실행 취소·그리기·시뮬레이션 코드는 안 건드림. package·lock·설정·`test-inventory.json` 안 건드림(lock·package.json SHA256 설치 전후 같음 — `logs/00`, `logs/02`).

## 수용 기준별 증거 (구현자 자체 확인 — 등급 구분)
증거 폴더: `outputs/r0-first/simreach/`(저장소에 안 들어가는 작업 증거). 로그마다 명령과 `exit=` 줄이 있다.

| AC | 한 일 | 증거 | 등급 |
|---|---|---|---|
| AC-01 | 고치기 전 빨강: 진단 exit 1(`logs/04`), vitest 2개 실패(`logs/05` — 실행자 `['web-audio']`, `liveSimIds is not a function`). 고친 뒤 초록: 진단 exit 0(`logs/07`), vitest 11/11(`logs/06`). 시험이 `plan`의 입자 실행자 = `liveSimIds` = `new SimLive().sync()`를 작품 여섯 상태에서 비교하고, 실제 `SimLive` 장부에 입자가 있는지 봄 | `logs/04`~`07` | unit(제품 함수 직접 호출) |
| AC-02 | 두 연결 다 끊으면 입자·Mapper·Sensor/Noise 그대로 "반영 안 됨"(시험). 고치기 전에 떠 둔 `plan` 전체 JSON(작품 6종) vs 고친 뒤: **`B-minus-picture-edge.plan.json` 하나만 다름**, 원래 예제(A)·둘 다 끊음(C)·그림만(D)·씨앗(E)·첫 작품(F, 3D 형태 포함)은 바이트 같음(`logs/09`). 계산 못 하는 입력은 그림에 이은 때와 같은 판정(시험) | `baseline/` · `patched/` · `logs/09` | unit + 파일 비교 |
| AC-03 | 실제 앱(빌드본)에서 평소 쓰는 "연결 편집"의 해제 버튼·실행 취소 버튼으로: 그림 연결 해제 → 세 노드에 딱지 없음 + 지원 줄 글 + Inspector "읽는 곳"에 "그림에는 안 그림" → 결과 화면에서 입자 그림 없음(`data-sim` 빈 값)인데 소리 변조 지수는 0보다 큼 → 소리 연결 해제 → 세 노드 딱지 + Inspector "없음" → 실행 취소 두 번으로 차례로 복귀. 1440×900·900×700 화면 5장 | `logs/24`(계약 명령) · `logs/15b`·`22` · `screenshots/`(마지막 실행 것) | e2e(설치된 Chrome headless) — 소리는 브라우저 Web Audio가 낸 값이고 **스피커에서 들었다는 증거 아님** |
| AC-04 | 시험: `plan` 전후 `serializeProject` 같음 · 얼린 문서 저장소 스냅숏에 `plan`을 돌려도 안 던지고 스냅숏·revision 그대로 · `plan`을 매 바퀴 부른 실행과 안 부른 실행의 `SimLive` 120바퀴 출력·입자 x/y/각도 배열 같음. 고치기 전후 `SimLive` 120바퀴 덤프 6종 모두 바이트 같음(`logs/09`의 `*.simlive.json`) | `logs/06` · `logs/09` · diff | unit + 파일 비교 |
| AC-05 | 아래 "명령과 결과" | `logs/05`~`24` | — |
| AC-06 | 이 보고서 · `diff/`(최종 `git status`·`git diff`) · `playwright-config-difference.md` | — | — |

### 명령과 결과 (모두 `app/`에서, 한 번에 하나씩)
| # | 명령 | 결과 |
|---|---|---|
| 05 | `npm exec --no -- vitest run src/loop/plan.test.ts src/loop/sim-live.test.ts`(고치기 전) | exit 1 — 2 실패 / 9 통과 |
| 06 | 같은 명령(고친 뒤) | exit 0 — 11 통과 |
| 10 | `npm run typecheck` | exit 0 |
| 11 | `npm run lint` | exit 0(경고 35개 — 바꾼 파일에는 없음) |
| 12 | `npm run build` | exit 0 |
| 13 | `CW_PW_CHROMIUM=<설치된 Chrome> npm exec --no -- playwright test e2e/sim.spec.ts` | **exit 1 — 시험이 하나도 안 돎**: `Timed out waiting 60000ms from config.webServer` |
| 14 | `npx vite build`(원인 재기) | exit 0, 벽시계 54초(빌드 24.9초 + npx 뜨는 시간) → 60초 안에 preview까지 못 뜸 |
| 15a | 작업 증거용 설정(`.ts`)으로 재시도 | exit 1 — 내 설정 파일이 안 읽힘(시험 안 돎) |
| 15b | `… playwright test -c ../outputs/r0-first/simreach/playwright.slow-machine.config.mts e2e/sim.spec.ts` | exit 0 — **6 통과**(기존 5 + 새 AC-03) |
| 16 | `npm exec --no -- vitest run`(보조 — 계약 명령 아님, `ucr-slice` 고치기 전) | **exit 1 — 1256 통과 / 2 실패**(`ucr-slice.test.ts` 1 + `tools/notices.test.ts` 1) |
| 17 | `node tools/notices.ts`(16의 두 번째 실패 원인 보기) | 실패 — `Command failed: npm.cmd ls --omit=dev --all --parseable` |

**아래는 마지막 상태(보충 문서에 따라 `ucr-slice.test.ts` 본문을 고친 뒤)에서 다시 돌린 것:**

| # | 명령 | 결과 |
|---|---|---|
| 18 | `npm exec --no -- vitest run` + 파일 24개: `plan` · `ucr-slice` · `SimLive`/`sim-live`를 쓰는 기존 시험 파일 전부(검색으로 찾은 21개 중 나머지 19개) · `particles` · `support-line` · `control-graph` | exit 0 — **24 파일 / 272 통과** |
| 19 | `npm run typecheck` · `npm run lint` | 둘 다 exit 0(경고 35개 그대로) |
| 20 | `npm exec --no -- vitest run`(보조 — 전체 unit) | **exit 1 — 138 파일 중 1 실패, 1257 통과 / 1 실패** — 남은 실패는 `tools/notices.test.ts` 하나 |
| 21 | `npm run build` | exit 0(빌드 1.06초) |
| 22 | 15b와 같은 명령(작업용 설정) | exit 0 — 6 통과 |
| 23 | 안 바꾼 것 확인(`git diff --stat` — playwright·vite 설정, package, lock, 시험 목록, `tools/notices*`) | 모두 변경 없음, lock SHA256 같음 |
| 24 | **계약 글자 그대로**: `CW_PW_CHROMIUM=<설치된 Chrome> npm exec --no -- playwright test e2e/sim.spec.ts`(추적 설정, `-c` 없음) | **exit 0 — 6 통과**(기존 5 + 새 AC-03) |

- **브라우저 명령에 대해 정직하게:** 계약 명령은 처음(13)에 실패했고(시험이 돌기도 전에 서버 대기 60초 초과 — 그때 `vite build`가 벽시계 54초, `npm ci` 직후 첫 빌드), 마지막(24)에 같은 명령이 통과했다(그때 빌드 1초). 그 사이 15b·22는 서버 기다리는 시간만 60초 → 240초로 늘린 작업용 설정(보충 문서가 허용)으로 돌렸다. 추적 설정·시험·단언·시험별 시간 제한·재시도는 안 바꿈. 설정의 정확한 차이는 `outputs/r0-first/simreach/playwright-config-difference.md`.
- 18의 파일 목록은 `logs/18` 첫 줄에 그대로 있다. `src/loop/sim-live.test.ts`는 **그 목록에 없다 — 없는 파일이고 돌리지 않았다**(아래 2).

## 막힌 것 · 빠진 전제 (PASS라고 하지 않는 것)
1. **(풀림) 기존 시험 하나가 계약 AC-01과 부딪혔던 것:** `app/src/loop/ucr-slice.test.ts`의 "그래프를 고치면 계획이 바로 바뀐다(…)"가 `edge-sim-result`만 끊고 `'sim'`이 **없기를** 기대했다 — 계약이 결함이라고 한 바로 그 동작(`logs/16`에서 실패). 허용 목록 밖이라 고치지 않고 멈춰 총괄에게 물었고(`msg_bae256a10fcb`), 총괄이 직접 확인한 뒤 **그 시험 본문 하나만** 소유를 넓혔다(보충 문서). 제목 그대로 두고 본문만 고침 → `logs/18`·`20`에서 통과.
2. 계약 명령의 `src/loop/sim-live.test.ts`는 **없는 파일**이다(보충 문서: 총괄의 명령 경로 실수 — 파일을 만들지 않았고, 돌았다고 하지 않는다). `logs/05`·`06`에서 vitest가 실제로 돌린 것은 `plan.test.ts`뿐. `SimLive`를 실제로 시험하는 기존 파일들은 `logs/18`에서 돌림.
3. **전체 unit은 초록이 아니다:** `tools/notices.test.ts` 하나가 실패(`logs/20`). 그 시험은 `node tools/notices.ts`를 띄우고, 그 도구가 이 PC에서 `npm.cmd ls …`를 못 띄운다(`logs/17`). 도구·시험 소스는 안 바꿈(`logs/23`), `plan`·`sim-live`를 읽지 않는 파일. **기준 커밋을 따로 받아 "원래도 실패"까지 재현하지는 않았다**(다른 worktree와 stash를 같이 쓰는 곳이라 안전하게 할 방법이 없었음). 범위 밖이라 고치지도 숨기지도 않음 — 이 좁은 작업을 막는지는 독립 검토가 정함.
4. 전체 검사(`npm run check`)·전체 e2e는 돌리지 않음(계약 범위 = `sim.spec.ts`) — **전체 검사·CI가 통과한다고 말하지 않는다.** `edge-sim-result`를 쓰는 다른 화면 시험은 없음(검색으로 확인: `sim.spec.ts`뿐).
5. 새 시험 7개(unit 6 + e2e 1)는 `test-inventory.json`에 없다(계약이 그 파일 편집을 금지). `ucr-slice` 시험은 제목이 그대로라 목록과 어긋나지 않는다. `tools/test-inventory.ts` 설명대로면 새 시험은 "알리기만" 한다 — 직접 돌려 확인하지는 않음.
6. 브라우저 시험의 고치기 전 빨강 기록은 없다(빨강/초록은 진단·unit으로만). 실제 앱(Electron 실행본)·사람 확인 없음.

## 알아 둘 동작 차이 (의도한 범위 안, 글자 수준)
- 그림에 안 이은 입자 S1이 **그림에 이은 다른 입자 S2의 force**로만 쓰이던 경우: 전에는 S1의 설명이 "…force 입력 위쪽(연결대로 계산)"이었고, 이제 S1이 S2보다 앞 순서면 "결과에 … 닿음 → …상태를 계산(그림에는 안 그림)"이 먼저 붙는다(실행자는 전과 같이 `sim`). 예제·씨앗·첫 작품에는 이런 연결이 없어 덤프는 같음. 따로 시험하지 않음.
- 900×700에서는 노드 카드의 지원 줄이 기존 CSS대로 말줄임(…)된다 — 전체 글은 `title`에 있고 시험은 DOM 글로 확인. 레이아웃은 안 바꿈.

## 읽은 원문 (READ-STAGE-01)
- **전문:** 계약(이어받은 뒤 다시 한 번) · 소유 보충 문서 · 총괄 답 메일 · `ucr-slice.test.ts` · `AGENTS.md` · `CLAUDE.md` · `PROJECT_VISION.md` · `OPEN_CREATIVE_SIMPLE_INTERACTION_PRINCIPLE.md` · `CREATIVE_TECHNOLOGY_RESEARCH_PHILOSOPHY.md` · `CONTINUOUS_CREATIVE_DESIGN_CHARTER_20261105.md` · `DECISIONS_CURRENT.md` · `DECISION_REQUESTS.md` · `USER_REQUIREMENTS_INTERVIEW.md`(관련: 3회 "왜 이렇게 됐지?", 14회 여러 매체, 21회 정직성 표시) · `DESIGN_CLAUDE_20261103.md` · `ORCA_AUTONOMOUS_DEVELOPMENT_PROTOCOL_20261110.md` · `USER_ACTION_QUEUE.md` · `ITERATIVE_WHOLE_PRODUCT_DEMO_PLAN_20261109.md` · `pk-reports/PK-10.md` · `parallel/requests/README.md` · `parallel/requests/PK-10-plan-form-reach.md` · 코드 `plan.ts`·`sim-live.ts`·`plan.test.ts`·`e2e/sim.spec.ts`·`playwright.config.ts`·`e2e/fixtures.ts`·`e2e/wait.ts`.
- **해당 절만(계획 갈래 `origin/docs/master-execution-plan-20261106`):** MASTER_EXECUTION_PLAN의 CW-208·CW-503·PD-03 · MASTER_SOURCE_CROSSWALK의 PD-03·CW-208·CW-503 항목(머리와 읽을 목록 약 20줄씩) · BUILD_SPEC의 PK-04·PK-08·PK-09·PK-10 절 · 코드 `particles.ts`(155~197)·`control-graph.ts`(54~72, 100~149)·`structure.tsx`(22~36)·`inspector.tsx`(55~75)·`view.ts`의 `resultCoverage`.
- **빈 곳(읽지 않았거나 없던 것):** `DESIGN_CLAUDE_20261103.md`는 Issue #40 본문의 **보존 사본**이다 — 살아 있는 Issue #40·#7(댓글의 인터뷰 원문 포함)은 이번 작업에서 다시 받아 읽지 않음 · crosswalk에 PK-04/08/10 제목 절은 없음(검색으로 못 찾음) · BUILD_SPEC에 PD-03 절 못 찾음 · crosswalk 항목이 가리키는 원문들(LIMITS.md·UCR_DESIGN_01.md·P5_CAPTURE_CLOSURE_CW500.md·Archive 11/23/24/25/26·GAP-043/005)은 읽지 않음 · `CURRENT_STATE.md`는 1~70행만.
- 기준 판단에 쓴 원문 줄: CW-208 "…의미상 정확히 표시 … 한 연결 제거 시 실제 출력·표시 변화", "동일 노드라도 소리만 실제/그림은 Mock일 수 있음을 유지" · CW-503 "실제로 읽은 node/edge/state와 검증되지 않은 추론을 구별".

## 다음 후보 (이번에 하지 않음 — NEXT-CANDIDATES로)
- C2: 붙여 넣은 상태가 실행 취소 → 다시 실행 뒤 돌아오지 않음(`diag-state-redo.ts`, 재고 조사 보고에 있음).
- C3: 상태를 가진 식 노드의 같은 종류 표시 점검.
- AI가 첫 번째 입자 시뮬레이션만 읽는 곳들.
- 이 PC에서 첫 빌드가 느릴 때 Playwright 서버 대기 60초가 모자람(13 실패 → 24 통과) · `tools/notices.ts`의 `npm.cmd` 실행.

## 결과 요약
- **Implemented by:** Claude(Fable 5.2, Orca 작업자) — 이 worktree에서만.
- **Reviewed by:** Codex — 독립 판정 PASS(이 좁은 계약만, 위 "Codex 독립 판정").
- **Verified with:** 위 표(unit 24 파일 272개 · 설치된 Chrome headless e2e 6개 — 계약 명령 그대로 한 번 통과 · typecheck · lint · build · 고치기 전후 파일 비교). 전체 unit은 `tools/notices.test.ts` 하나 실패, 전체 검사·전체 e2e는 안 돌림. 실제 앱·사람·스피커 확인 없음.
- **Philosophy fit:** 정직한 추출을 넓힘 — 소리만 만드는 계산도 그림 계산과 똑같이 "실제로 도는 구조"로 보이게 함(매체 동등). 창작 행위·직접 편집·Undo·원본은 그대로, 새 조작·새 패널 없음, 실행을 표시에 맞춰 바꾸지 않음. 줄인 것 없음.
- **Remaining risks:** `tools/notices.test.ts` 실패(환경으로 판단, 기준 커밋 재현은 안 함) · 이 PC에서 첫 빌드가 느리면 계약 브라우저 명령이 서버 대기 60초를 넘길 수 있음(13 실패 / 24 통과) · S1→S2 글자 차이는 시험 없음 · 새 시험이 시험 목록 파일에 없음.
- **Approval pending:** 없음(이 작업). push·main 병합은 하지 않았고 따로 승인 대상. 이어서 하는 개발은 켜져 있지 않다.
- **사용자 다음 행동:** 없음.
