# PK-00~20 병렬 개발 구조 (2026-11-09, 사용자 지시 09:14)

사용자 원문 요지: "PK 번호를 나눠 동시에 개발하지 말고 파일 충돌·공통 계약·기능 의존성·실제 프로그램 검증을 고려해 병렬 구조를 구성 … 총괄 1 + 개발 A(PK-01)·B(PK-02)·C(PK-03)·D(PK-08) … 별도 worktree·브랜치, 같은 SHA에서 시작 … 공통 파일·데이터 계약은 단일 작성자 … PK-18 전까지 위험한 자동 쓰기 금지 … 끝난 작업자는 의존성이 풀린 다음 PK로 … 실제 프로그램 공유 시험은 순차 … 구현 완료와 검증 완료 구분 … main 병합 금지 … 기능 수·시험 수로 완성도를 판단하지 않음."

정본: 스펙 `CREATIVE_WORKSTATION_BUILD_SPEC_20261109.md`(계획 브랜치) · 상태는 `STATUS_REGISTRY.md` BUILD_SPEC 절 · 이 문서는 **분배·소유권·게이트·현황판**.

> **2026-11-09 최신 사용자 개발 방향 (CW-ITERATIVE-WHOLE-01, 이전 배정표보다 우선):** [통합 시연 우선·모든 기능군 반복 고도화 계획](../ITERATIVE_WHOLE_PRODUCT_DEMO_PLAN_20261109.md). 이 문서 아래의 날짜/담당/다음 PK 표는 당시 개발 스냅숏이며 **PK 번호별 완성을 강제하는 최신 우선순위가 아님**. R0~R1 실제 창작 흐름을 먼저 이어 붙이고 DEMO-00~04 기능군별로 2~3개 독립 스트림에 동적 배정. **브랜치/공통 파일 단일 소유/실제 앱 순차 시험/PR 통합/보안 규칙은 유지**. 변경된 소유권은 명시적으로 기록. 현황은 최신 SHA와 열린 PR을 항상 재확인.

## 1. 브랜치와 기준
- 통합 브랜치(총괄만 씀): `claude/pk-00-20-build`. 모든 작업 브랜치의 기준 SHA = 아래 "기준 SHA"(같은 커밋).
- 작업 브랜치: `claude/pk-01-windows`(A) · `claude/pk-02-blender`(B) · `claude/pk-03-live`(C) · `claude/pk-08-audio-select`(D). PR은 통합 브랜치로(main 아님).
- PK-01·02·03의 **첫 구현은 이미 통합 브랜치에 있음**(병렬 지시 전 총괄이 순차로 한 것 — `pk-reports/PK-0{1,2,3}.md`). A·B·C는 그 위에서 남은 일(검증·결함·실기기 준비)을 이어 PR로 낸다.

## 2. 의존성 그래프(스펙 §18 WAVE + 패킷 파일·계약 기준)
```
PK-00 ──▶ 전부
W0: PK-01(CI·exe)  PK-02(Blender 그림)  PK-03(Live/Max)   ← 서로 독립 · 실기기만 순차
PK-04 공통 실행 계약 ──┬─▶ PK-05 선택 계약 ──┬─▶ PK-06 Blender 물체 선택 (+PK-02 다리)
                      │                     ├─▶ PK-07 TD 합성 선택
                      │                     └─▶ PK-08 소리 선택 ─┐
                      ├─▶ PK-09 Fragment 상태·궤적 ◀──────────────┘(소리 구간·궤적)
                      │        └─▶ PK-10 다른 작품 이식 ─▶ PK-11 분기·부분 채택 ─▶ PK-17 Skill
                      ├─▶ PK-12 AI 관찰 루프(PK-05·08 증거)
                      ├─▶ PK-14 기여·인과 검증(PK-05~07·12)
                      └─▶ PK-18 외부 쓰기 트랜잭션 ─┬─▶ (PK-03 Live 쓰기 켜기 결정)
                                                     ├─▶ PK-15 .maxpat(PK-03·10)
                                                     └─▶ PK-16 .blend/.toe(PK-02·07)
PK-13 새 계산법: ADR-02 사용자 확인(임의 코드 실행 방식) 전 **설계·IR까지만**
PK-19 UI 일체(P2, 대부분 뒤) · PK-20 검증·배포(마지막, CI 부분은 A가 이어감)
```
- 위험 없는 읽기 전용 프로토타입은 선행 패킷이 100% 끝나기 전에도 시작(§18 "워터폴 금지") — 단 **외부 쓰기를 새로 켜지 않음**(PK-18 전).

## 3. 다음 배정(끝난 작업자 → 의존성이 풀린 다음 일, 차수 전체를 기다리지 않음)
| 작업자 | 지금 | 다음(조건) | 그다음 |
|---|---|---|---|
| A | PK-01 | PK-07 TD 선택(PK-05 v0 계약 있음) | PK-20 CI·증거 묶음 |
| B | PK-02 | PK-06 Blender 물체 선택(PK-05 v0) | PK-16 .blend 분석(PK-18 뒤 쓰기) |
| C | PK-03 | PK-18 외부 쓰기 트랜잭션(PK-04 있음) | PK-15 .maxpat |
| D | PK-08 | PK-09 Fragment 상태·궤적 | PK-10 이식 |
| 총괄 | PK-04 · PK-05 계약 v0 · 통합 | PK-05 결과 화면 연결(선택 UI의 공통 부분) · PK-12 | PK-11·14·17·19 분배 |

## 4. 파일 소유권(단일 작성자)
**총괄만 고침(공통 파일·계약)** — 작업자가 바꿔야 하면 `docs/working/parallel/requests/PK-NN-<짧은이름>.md`에 정확한 변경(diff 또는 함수 시그니처)과 이유를 적어 PR에 넣고, 총괄이 승인해 통합 브랜치에 반영한다:
- `app/src/model/**` · `app/src/loop/executor-contract.ts` · `app/src/loop/selection-contract.ts` · `app/src/loop/result-selection.ts` · `app/src/loop/external-transaction.ts`(PK-18 거래 계약 v0 — C가 이 상태 기계에 맞춰 구현) · `app/src/app/object-ui.tsx`
- `desktop/connections.cjs` · `desktop/main.cjs` · `desktop/preload.cjs` · `app/src/app/connections.ts` · `app/src/app/App.tsx` · `app/src/app/result-stage.tsx`
- `app/test-inventory.json`(통합 때 총괄이 갱신) · `app/package.json`·`package-lock.json`(새 패키지 = 설치 승인 대상)
- `docs/working/{STATUS_REGISTRY,CURRENT_STATE,TASKS,DECISIONS_CURRENT,DECISION_REQUESTS,README,REAL_APP_CHECKLIST,DEV_CHECKS}.md` · `docs/working/parallel/**`(requests/ 아래 새 파일은 작업자도 만듦) · `docs/working/source-gate/**` · `AGENTS.md`·`CLAUDE.md`
- `app/src/loop/mesh.ts`의 `LIVE_WRITE_SAFE`(쓰기 켜기 = PK-18 뒤 사용자 결정)

**작업자 소유(그 작업자만)**
| 작업자 | 파일 |
|---|---|
| A PK-01 | `.github/workflows/**` · `desktop-package.ps1` · `tools/package-*.sh` · `app/e2e-electron/**` · `desktop/boot-log.cjs` · `desktop/package-files.test.cjs` · `app/vite.config.ts`(build 절) · `app/tools/notices.ts` |
| B PK-02 | `integrations/blender_bridge.py` · `integrations/blender_autostart.py`·`install_blender_autostart.py`·`blender-start.ps1` · `integrations/tree/tree_blender*.py` · `integrations/tests/test_blender.py`·`fake_bpy.py`·`loopback_peer.py` · `desktop/picture-health.test.cjs` · `app/src/app/external-picture.tsx` · `app/src/app/picture-note.test.ts` |
| C PK-03 | `integrations/live-max/**` · `desktop/live-writes.test.cjs` · `desktop/bridges.test.cjs` · `app/src/app/mesh-runner.ts` · `app/src/loop/live-input.ts`(+시험) |
| D PK-08 | 새 `app/src/loop/audio-selection.ts`(+시험) · `app/src/app/audio-engine.ts` · `app/src/loop/expr-voice.ts` · `app/src/loop/recording.ts` · `app/src/loop/ai-observe.ts`(소리 증거 부분) · 새 `app/src/app/audio-select*.tsx` · `app/e2e/audio-select*.spec.ts` |
| B2 PK-06 (2차 배정 09:5x) | B 파일 그대로 + 새 `integrations/blender_pick.py` · `app/src/app/object-ui.tsx`(총괄에게서 넘김 — PK-05 '누가 만들었나' 줄은 지킴) · 새 `app/src/loop/blender-pick*.ts` |
| C2 PK-18 (2차 배정 09:5x) | C 파일 그대로 + `desktop/mcp-hub.cjs` · `integrations/mcp_hub.py` · `app/src/app/external-edits.ts` · `app/src/loop/external-history.ts`(+시험) · 새 `app/src/app/external-tx*.ts`. 계약 `loop/external-transaction.ts`·`connections.cjs`는 총괄(요청으로) |
| A2 PK-07 (2차 배정 10:2x) | A 파일 그대로 + `integrations/touchdesigner_setup.py`·`touchdesigner_refresh_bridge.py`·`touchdesigner_autostart.py` · 새 `integrations/td_pick.py` · `integrations/tests/test_touchdesigner.py`·`fake_td.py` · `app/src/loop/td-structure.ts`(+시험) · 새 `app/src/loop/td-pick*.ts` |
| D2 PK-09 (2차 배정 10:2x) | D 파일 그대로 + `app/src/loop/{cut,closure,trace,sim-live,fidelity,recording}.ts`(+시험) · `app/src/app/fragment-bench.tsx` · 새 `app/src/loop/trajectory.ts` · `app/src/loop/library.ts`(PK-08-library-audio 요청 포함 — D2가 정함, 저장 형식 변경은 총괄 승인) |
| 모두 | 자기 `docs/working/pk-reports/PK-NN.md` · `docs/working/parallel/requests/PK-NN-*.md` |
- 다른 작업자 파일을 고쳐야 하면 그 작업자 몫이 아니라 **총괄에게 요청**(requests/).
- `integrations/tests/run.py`는 총괄(여러 작업자가 시험을 더함 — 파일만 더하면 자동으로 잡히는지 먼저 확인).

## 5. 실제 프로그램 시험(공유 자원 — 순차)
- 사용자 PC의 Blender·TD·Max·Live·Creative Workstation 실행본은 **총괄만 차례로** 쓴다(agent-desktop). 작업자는 실기기 순서·통과 기준을 자기 보고서에 쓰고 "UNVERIFIED(real-app 대기)"로 둔다.
- 사용자 PC에 새 실행본·새 다리 스크립트를 까는 일은 사용자 승인 대상(설치·사용자 환경 변경). 승인 전에는 하지 않음.
- **클라우드 안에서도 공유 자원**: 데스크톱 node 시험·`integrations/tests/run.py`는 고정 포트(7421~7424 등)를 써서 worktree끼리 동시에 돌면 서로 깨진다(2026-11-09 실제로 겪음) → 반드시 `flock /tmp/cw-desktop-tests.lock <명령>`.
- 순서(승인 뒤): ① PK-01 ZIP 열림 → ② PK-02 Blender 2B → ③ PK-03 Live 3A-PK03(빈 시험 세트) → ④ PK-06/07 선택.

## 6. 통합 게이트(PR 하나를 통합 브랜치에 넣기 전, 총괄이 독립 확인)
1. 작업자 소유 파일만 바뀜(아니면 requests/로 돌려보냄).
2. 그 PK 원문(스펙 절·사용자 원문 결정)을 총괄이 다시 대조 — 요구를 줄였거나 사용자 승인 없이 정한 것이 없는가(ASSUMPTION 표시).
3. Philosophy fit: 창작 가능성·직접 편집·두 작업 흐름·매체 동등·정직한 추출·원본/Undo·타협(AGENTS PHILOSOPHY-OPS-01 표). 기능 수·시험 수로 판단하지 않음.
4. 시험: 작업자가 돌린 범위 + 총괄이 통합 브랜치에서 `npm run check`와 같은 범위(CI `check` 작업 = typecheck·lint·vitest·check:outside·playwright·시험 목록)와 `windows` 작업. 시험을 지우거나 줄여 통과시키지 않음.
5. 위험 쓰기: 새 외부 쓰기·자동 쓰기를 켜지 않았는가(PK-18 전).
6. 상태: 구현(IMPLEMENTED) ≠ 검증(VERIFIED). real-app·독립 검토 없으면 그대로 UNVERIFIED.

## 7. 현황판 (총괄이 갱신 — 여기 한 곳)
기준 SHA: (아래 첫 줄 커밋 — 통합 브랜치에 이 문서가 들어간 커밋)

| PK | 담당 | 브랜치 | 구현 | 검증 | PR | CI(로컬 CI = `app/tools/local-ci.ts`, Actions는 무료 몫 소진) | 실기기 | Blocker |
|---|---|---|---|---|---|---|---|---|
| PK-00 | 총괄 | 통합 | IMPLEMENTED | 독립 검토 UNVERIFIED | — | check 대기 | — | Codex 없음 |
| PK-01 | A | claude/pk-01-windows | IMPLEMENTED — **#67 통합** | **windows 같은 SHA 3연속 통과(a8c8c1c)** · 그 뒤 main-start 판정은 Windows UNVERIFIED(Actions 몫 소진) | #67 | 로컬 CI(Linux) | ZIP 열림 UNVERIFIED | REAL-APP-INSTALL-Q · FUSE-Q |
| PK-02 | B | claude/pk-02-blender | IMPLEMENTED — **#69 통합(d2e0dd4)** | fake-sdk 77·loopback | #69 merged | windows ✓ · check 결제로 안 돎 | 2B UNVERIFIED | REAL-APP-INSTALL-Q |
| PK-03 | C | claude/pk-03-live | PARTIAL — **#68 통합(c56b40e)** | fake-scheduler·loopback | #68 merged | windows ✓ · check 결제로 안 돎 | 3A-PK03 UNVERIFIED | REAL-APP-INSTALL-Q · MESH-RESTORE-Q · AUTOMATION-WRITE-Q |
| PK-06 | B2 | claude/pk-06-blender-pick | IMPLEMENTED — **#72 통합(00f4062) + 요청 a~e 반영(c1503b1)** | python 98 · vitest · desktop 3(모양·세션 거절·seq 루프백) · e2e external-pick | #72 merged | 로컬 CI(아래 RUNS) | 실기기 대기(REAL-APP-INSTALL-01 승인) | A-PK06-API 가정 실기기 |
| PK-18 | C2 | claude/pk-18-transactions | IMPLEMENTED — **#71 통합 + 계약 v0.1·요청 A~C(81e4596)** | vitest 963 · desktop 124 | #71 merged | 로컬 CI | — | 쓰기 켜기는 T1~T6 뒤(사용자 결정) |
| PK-04 | 총괄 | 통합 | IMPLEMENTED(계약 v0, 저장 형식 불변) | unit 8 | — | — | — | — |
| PK-05 | 총괄 | 통합 | 계약 v0 + 결과 화면 1단계(고른 물체 패널에 누가 만들었나·근거) | unit 5 · e2e 1줄 | — | 통합 브랜치 CI | — | TD 장 번호·받은 시각 = B에게 요청 |
| PK-08 | D | claude/pk-08-audio-select | IMPLEMENTED — **#70 통합 + 결과 화면에 붙임** | unit 26·jsdom·e2e(로컬 CI로 확인 중) | #70 | 로컬 CI | 귀로 듣기 UNVERIFIED | — |
| PK-07 | A2 | claude/pk-07-td-pick | IMPLEMENTED — **#73 통합(7ea109d) + IPC·결과 화면 반영(c1503b1)** | python Pick 11·Contrib 3·loopback · vitest 11 · e2e external-pick(TD→Blender 이어 고르기) | #73 merged | 로컬 CI | 실기기 대기 | 우회 실험(contrib) 단추는 아직(PK-18 뒤·총괄 판단) |
| PK-09 | D2 | claude/pk-09-trajectory | IMPLEMENTED — **#74 통합(8158b31) + mount·라이브러리 모양 승인(7aaeb1d)** + PK-08 tap 버린 샘플 결함 고침 | vitest 32 · e2e trajectory-mount(결과에서 뜯은 표면 전 구간 EXACT) | #74 merged | 로컬 CI | 사람 청취 남음 | STATE-DEFAULT-Q(사용자) |
| PK-18 | 총괄(계약)·C(구현 예정) | 통합 | 계약 v0 `external-transaction.ts`(답 없으면 committed 아님·CAS·멱등·원본 파일은 승인+사본 먼저·되돌리기도 CAS) | unit 5 | — | — | — | C가 PK-03 뒤 구현 |
| PK-12 | 총괄 | 통합 | 1단계(고치기 반복에 실행 계약 근거) | unit 3 | — | — | 실제 AI 비교 UNVERIFIED | PCM·선택 증거는 PK-08 뒤 |
| 독립 검토 | 검토 에이전트(이 코드를 안 만든) | 통합 | PK-00~05 1차 완료 — 9건 처리(`reviews/INDEPENDENT_REVIEW_PK00-05_20261109.md`) | — | — | — | — | Codex: 사용 한도로 11-10 17:15까지 못 씀 |
| PK-20 | A3 | claude/pk-20-release | 시작(ee42a67) — 시험용/배포용 묶음 나누기(FUSE-01) | — | — | — | — | 새 패키지 설치는 승인 밖 |
| PK-15 | C3 | claude/pk-15-maxpat | 시작(ee42a67) | — | — | — | — | — |
| PK-16 | B3 | claude/pk-16-blend-toe | 시작(c1503b1) | — | — | — | — | — |
| PK-10 | D3 | claude/pk-10-port | 시작(7aaeb1d) | — | — | — | — | STATE-DEFAULT-Q 답 전엔 기본 안 바꿈 |
| 실기기 | 총괄 | 통합 SHA | REAL-APP-INSTALL-01 승인(10:54) — 옛 CW만 닫고 새 TD·Blender 창에서(사용자 11:3x 선택) | — | — | — | 진행 중 | — |
| PK-11·13·14·17·19 | 배정 표 | — | NOT STARTED | — | — | — | — | 의존성(2절) |
