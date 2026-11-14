# 조각 05 감사 결과 (읽기 전용)

코드 기준: `/home/claude/cw-dev` 브랜치 `claude/pd-00-02-first-artwork` HEAD `1677c27`. 시험 실행 없음(코드·문서 읽기만).

## 읽은 파일

| 파일 | 줄 수 | 읽음 |
|---|---|---|
| corpus-docs/docs_master-execution-plan-20261106__GITHUB_ALL_BRANCH_SOURCE_DELTA_20261107.md | 552 | 전부(1~140 원문, 141~547 링크 줄은 URL·blob 해시만 걸러 경로·크기 전부 확인, 548~553 원문) |
| corpus-docs/docs_comprehensive-audit-20261105__COMPREHENSIVE_QUALITY_AND_PHILOSOPHY_AUDIT_20261105.md | 569 | 전부(1~569) |
| corpus/58.md (#58 DOMINO-009) | 37 | 전부 |
| **합계** | **1158** | |

참고: GITHUB_ALL_BRANCH_SOURCE_DELTA는 거의 전부 "브랜치별 바뀐 문서 경로 목록"이라 요구 항목은 마지막 4줄(548~553)뿐이다. COMPREHENSIVE AUDIT(CW-AUDIT-20261105)는 AI 감사 문서(PR #50 계열)이며 1절·11절에 사용자 승인 결정 인용이 섞여 있다.

## 항목 표

출처 약어: **AUD** = COMPREHENSIVE_QUALITY_AND_PHILOSOPHY_AUDIT_20261105.md, **DELTA** = GITHUB_ALL_BRANCH_SOURCE_DELTA_20261107.md, **#58** = corpus/58.md.

| # | 출처 파일:줄 | 출처 종류 | 요구(짧은 인용 + 요지) | 상태 | 증거/이유 |
|---|---|---|---|---|---|
| 1 | #58:5, AUD 없음 | 사용자 원문 | "마지막에 간단히 이해되게 설명을 추가해주고 다음 가자" — 이후 모든 설계 답변·전문·요약 끝에 쉬운 설명 | **안 됨(현재 브랜치)** | 이 규칙은 `origin/docs/domino-009-temporal-branch-weaving-20261106:AGENTS.md` 32줄에만 있음. 현재 작업 브랜치 `AGENTS.md`·`CLAUDE.md`·`CONTINUOUS_CREATIVE_DESIGN_CHARTER_20261105.md`에 "쉬운 설명/이해되게" 없음(grep 0건). origin/main에도 없음 |
| 2 | #58:6 | 승인된 결정 | "높은 AI 자율성·기본 사용 간결함·원할 때 전문적 깊이" | 부분 | AGENTS.md 상단(Issue #40, OPEN-CREATIVE/SIMPLE-INTERACTION)에 같은 취지 있음. 제품 측면은 아래 Q 항목들로 부분 구현 |
| 3 | #58:9,21-22 | AI 제안·설계 (PROVISIONAL) | DOMINO-009 Temporal Weave Link: 과거 분기 A의 생성 규칙·상태·관계를 미래 분기 C의 조건부 event에 연결, 원본 A/B pinned 보존 | 보류·범위 밖 | #58:22 "PROVISIONAL-AI-DESIGN", :23 "NOT IMPLEMENTED". 코드에 Weave/조건부 분기 이식 없음(`app/src/loop` grep 0건). 설계 문서 `DOMINO_009_*`·`summaries/`도 현재 브랜치에 없음(다른 브랜치에만) |
| 4 | #58:25 | 승인된 결정 | "초기 원본 A/B 보존, C 독립 실행; 출처의 실제 원인과 추정 구분" | 부분 | 분기 원본 보존은 `loop/branch.ts versionFromCapture`·`merge.ts`(원래 유지 기본)로 구현. 원인/추정 구분은 `loop/fidelity.ts`·CAUSE-PROBE(STATUS_REGISTRY). 분기 간 원리 이식은 없음 |
| 5 | #58:24 | 운영 규칙 | DOC-ONLY: main 직접 변경/병합·제품 코드·사용자 작품 수정·유료 API 없음 | 구현됨(문서 PR 범위) | 현재 브랜치에 DOMINO-009 코드 변경 없음 |
| 6 | #58:30-31 | AI 제안·설계 | 다음 DOMINO-010 Phenomenon Identity & Continuity | 보류·범위 밖 | 문서만(다른 브랜치) |
| 7 | DELTA:550-553 | 운영 규칙 | "Draft PR이 미병합이라고 해서 무시하지 않는다… 누락 0을 절대 단정하지 않는다" — 다른 브랜치에만 있는 문서도 읽어 최신 결정 찾기 | 부분 | 현재 브랜치에 DOMINO_004~010, summaries/, MASTER_EXECUTION_PLAN, PRODUCT_COMPLETION_BLUEPRINT, CORE_CREATIVE_EXECUTION_ARCHITECTURE 등이 없음(docs/working 목록 확인). 그중 사용자 원문 규칙(#1)이 실제로 빠져 있음 |
| 8 | AUD:48 | 승인된 결정(철학) | "Max/TD/Blender를 한곳에서 조작하는 편리한 래퍼의 제작이 최종 목표가 아니다" | 부분 | 자체 그래프·FM 소리·UCR v3(`model/format.ts` v2→v3 이전)로 독립 모델 존재. 범용 다매체 executor는 없음(F-01) |
| 9 | AUD:52 | 승인된 결정 | 무목적 급진 실험과 의도 중심 발전은 독립 병렬, 취향 점수로 수렴 금지 | 부분 | `loop/start.ts` 랜덤 4모양·GROWN-01·RANDOM-BROKEN(STATUS_REGISTRY 86~98줄), `branch-compare.ts` "점수·순위 없음". 새 노드 종류·원리 발명은 없음(레지스트리 스스로 "남은 것") |
| 10 | AUD:54 | 승인된 결정 | 실제 생성 코드·상태·원인 후보까지 추적, 모르는 것은 추정 표시 | 부분 | `loop/fidelity.ts`(deterministic-mock/approximate), `external-fragment.ts fragmentFidelity`, `loop/closure.ts`. 외부 실행 상태 복원은 없음(파일 머리말에 명시) |
| 11 | AUD:56,68 | 승인된 결정 (TD-WRITE) | 전용 TD COMP·Blender 컬렉션, 원래 OP 보호, 기존 값 기록, expression 기본 잠금 | 구현됨 + 실제 PC 일부 | `external-edits.ts plugExternal`(/cw_plugged 안에만), `touchdesigner_setup.py:481` ast 검사(EXPR-SAFE-01), REAL_APP_CHECKLIST 1.13 "통과 2026-11-07 실제 TD 2025.33230" |
| 12 | AUD:58 | 승인된 결정 | 매체 동등성, 음악→영상 단방향 강제 금지 | 부분 | Blender→TD 프레임, TD→Blender 값, 앱→TD(`app-to-td.ts`) 경로 있음. 범용 상호 모듈레이션 그래프는 아님 |
| 13 | AUD:60 | 승인된 결정 | GUI/CLI/API/AI가 같은 원본·명령·Undo | 구현됨(unit 등급) | `app/tools/cw.ts`(check·plan·apply), `app/tools/equivalence.test.ts`, `model/commands.ts:42` capability 설명. 실제 앱 등가성은 미확인 |
| 14 | AUD:61 | 승인된 결정 | 새 개념마다 엔진·패널·DB 추가 금지 | 부분 | Q-25 정리·`CONCEPT_MAP.md` 존재. links→그래프 통합(v3). 그러나 `Project`에 `pictures` 칸 등 별도 칸 남음(`format.ts:290`) — 짐작 |
| 15 | AUD:66 | 승인된 결정 (CAP-01) | 기본은 화면에서 물체를 골라 움직임·규칙을 뜯기, 시간 구간 잡기는 우클릭 보조 | 실제 PC 필요 | 이 조각에서 UI 코드 상세 미확인(PD03_RESULT_PICK 등 다른 조각 범위). 판단하려면 결과 화면 클릭→뜯기, 우클릭 메뉴 확인 |
| 16 | AUD:67 | 승인된 결정 (VISUAL-01-Q A안, LIB-EXT) | 실제 TD OP·Blender 물체/모디파이어를 고르고 뜯고 꽂고 분기 | 구현됨(일부 실제 PC) | `external-fragment.ts tearExternal`, `plugExternal`/`plugBlender`, REAL_APP_CHECKLIST 1.13·2.3 |
| 17 | AUD:69 | 승인된 결정 | AUTO-PIC, E4 결과 2안 몰입, 구조 2안 넓게, 사람 설정 기억 | 실제 PC 필요 | `view-preferences.ts`(설정 기억) 존재. 2안 화면 일치 여부는 스크린샷 비교 필요 |
| 18 | AUD:69 | 승인된 결정 | "VISUAL-01 실제 외부 화면 먼저 확인 후 MOCK 제거" | 부분 | `App.tsx:608` 아직 'MOCK 미리보기' 배지 유지(외부 화면 있을 때 실제 화면 표기). MOCK 제거는 아직 — 승인 순서와 맞음 |
| 19 | AUD:69 | 승인된 결정 / 안전 | "main 병합은 Windows 실앱 확인 후" | 구현됨(규칙 지킴) | 현재 작업은 claude/pd-00-02-first-artwork 브랜치, CI는 PR·main만(`check.yml`) |
| 20 | AUD:70 | 승인된 결정 (COMBINE-01) | CSS로 두 화면 겹친 것을 최종 결합이라 부르지 않음, 실제 데이터 연결 결과 | 구현됨 + 실제 PC 필요 | `App.tsx:608` 배지가 겹침은 "겹친 실제 화면", TD 안 합성은 "(Blender 화면이 TD 안에서 합쳐짐)"으로 구분. Blender→TD Script TOP 경로(`touchdesigner_setup.py`)·MEDIA-CONTRACT-01. 실제 TD에서 픽셀 확인 기록은 이 조각에서 못 찾음 |
| 21 | AUD:71 | 승인된 결정 | Laya는 후보, 설치·채택 아님 | 구현됨(안 함) | 코드 grep에서 Laya 연결 없음(짐작: 미검색 범위는 다른 조각) |
| 22 | AUD:72 | 승인된 결정 | 사용자에게 "무엇을" 중심으로 묻고 구현 방식은 Claude/Codex가 결정 | 운영 규칙 지킴 | AGENTS.md 상단에 같은 내용 |
| 23 | AUD:151-157 (Q-01) | AI 제안·설계(P0) | 외부 명령 전송≠적용; sent/applied/rejected/unknown 분리, ACK·revision | 구현됨(loopback) + 실제 PC 필요 | `desktop/connections.cjs:695-794` ACK 메시지(`{"v":1,"ack":id,"status":"applied"\|"rejected"}`), `external-edits.ts:32-50` 'sent'→'unknown', applied만 기록. TD 1.5/1.6 실앱 칸 비어 있음(REAL_APP_CHECKLIST:22-23) |
| 24 | AUD:159-165 (Q-02) | AI 제안·설계(P0) | 외부 Undo는 ACK 뒤에만 기록 이동, 대기 중 다른 Undo 금지 | 구현됨 + 실제 PC 일부 | `external-edits.ts makeUnifiedUndo` busy 잠금·applied/unknown 후 이동·거절 시 기록 그대로. Blender 2.3 "고침 확인 2026-11-07", TD 1.5 미기입 |
| 25 | AUD:167-173 (Q-03) | AI 제안·설계(P0) | dirty guard·자동 저장·비정상 종료 복원 | 구현됨(최소) / 근본 부분 | `app/src/app/recovery.ts`(cw.autosave.v1, 직전 작업, 깨진 기록 보존), `App.tsx` "저장 •"·"직전 작업" 버튼, REAL_APP_CHECKLIST 3.2 통과. append-only 저널·원자적 파일 저장은 없음(localStorage) |
| 26 | AUD:176-184 (Q-04) | AI 제안·설계(P0) | 포착 재생의 보증 수준 표시, 근사를 복원이라 하지 않음 | 구현됨 | `loop/fidelity.ts`, `App.tsx:478` "외부 프로그램·실제 소리 상태는 복원 안 함", `fidelity.test.ts` |
| 27 | AUD:190-195 (Q-05) | AI 제안·설계 | 내구성 있는 라이브러리·자산 저장소 | 부분 | `desktop/library-store.cjs`(LIB-STORE-Q 승인, 파일+blobs sha256, 원자적 쓰기), `library-store.test.cjs`. DB·참조 무결성·마이그레이션은 없음 |
| 28 | AUD:192,194 (Q-29) | AI 제안·설계 | 임시 상한을 영구 창작 상한으로 고착하지 말 것 | 부분 / 문서 어긋남 | `library.ts:17 MAX_ITEMS=200`, `external-fragment.ts:10 MAX_EXTERNAL_OPS=120` 그대로. `LIMITS.md:10` 이유를 "localStorage 크기"로 적었는데 라이브러리는 이미 파일 저장(library-store.cjs)으로 옮겨 이유가 낡음 |
| 29 | AUD:197-203 (Q-06) | AI 제안·설계 | 구조 편집이 실제 출력에 반영, 미지원은 명시 | 부분 | `loop/control-graph.ts`(실제 소리 조절을 연결대로), `ucr-slice.test.ts`, 레지스트리 "Q-06 최소 수정". MOCK 그림은 그물을 따르지 않음(레지스트리 87줄 자인) |
| 30 | AUD:205-210 (Q-07) | 승인된 결정(UCR-FORMAT-Q) | 외부 links를 공통 그래프로 | 구현됨 | `model/format.ts:281-328` v2 links→v3 그래프 노드(`migrateLinksIntoGraph`), `types.ts:261 schemaVersion: 3`. STATUS_REGISTRY 73줄 "2단계는 승인 뒤" 표기는 낡음(DECISIONS_CURRENT:14 승인됨) |
| 31 | AUD:212-217 (Q-08) | AI 제안·설계 | 매체 다리 계약(타입·색·방향·시간·실패) + 실제 앱 E2E | 부분 + 실제 PC 필요 | MEDIA-CONTRACT-01(LIMITS.md·레지스트리), CI에서 numpy로 from_blender 콜백 시험(`check.yml`). 범용 다리는 "남은 것" |
| 32 | AUD:219-223 (Q-09/Q-19) | AI 제안·설계 / 운영 규칙 | Mock 통과를 실앱 성공으로 확대 금지; 버전·OS 명시 smoke | 부분 | `REAL_APP_CHECKLIST.md`(실제 TD 2025.33230 등 일부 통과 기록), `check.yml` 주석 "이 검사가 통과해도 실앱 검증이 아님". 다수 칸 미기입, Max 실앱 기록은 이 조각에서 확인 못 함 |
| 33 | AUD:225-230 (Q-10) | 승인된 결정(CUT-01 정밀화) 기반 | Fragment/Interface/Bindings/Lineage 분리, 관찰/근사 표시 | 부분 | `loop/closure.ts`, `external-fragment.ts externalClosure`, `loop-ui.tsx FragmentFidelityNote`, BIND-EDIT-01. 상태 슬롯·Replay Contract 전체는 없음 |
| 34 | AUD:232-237 (Q-11) | AI 제안·설계 | 외부 포함 분기·부분 채택 | 부분 | `loop/merge.ts mergePlan/mergeOps/mergeNeeds`, 레지스트리 "외부 복사본→원래 프로그램은 보류". EXT-ADOPT-Q(값만) 승인 — 구현 여부는 이 조각에서 미확인 |
| 35 | AUD:246-252 (Q-13) | AI 제안·설계 | AI inspect→plan→apply→observe→verify→repair | 부분 | `loop/ai-plan.ts`, `ai-observe.ts`, `ai-apply-policy.ts` 존재. 레지스트리 100줄 "Q-13(전체) NOT STARTED". 실제 TD/Max 코드·패치 작성 반복은 없음 |
| 36 | AUD:261-266 (Q-15) | 승인된 결정(RT-01/TIME-01/LAT-01, DL-068~070) | fast path·shadow·공통 시계·지연 | 부분 | `loop/shadow.ts`(prepare→arm→commit), `loop/time.ts`, `fast-path.test.ts`, LAT-STAGE-01. 실제 센서→출력 지연 측정 없음 |
| 37 | AUD:268-273 (Q-16) | AI 제안·설계 | Web Audio FM을 전문 오디오와 구분, 실제 스피커 측정 | 부분 | `audio-engine.ts`, `e2e/audio-real.spec.ts`(OfflineAudioContext, Chowning 공식 2% 이내). 장치·ASIO·xrun 측정 없음. AUDIO-MIX-Q는 사용자 선택 대기(AUD:489) |
| 38 | AUD:275-279 (Q-17) | 승인된 결정(CI-AUTO-Q) | PR·main 자동 검사, 기존 Draft PR 임의 닫기·병합 금지 | 구현됨 | `.github/workflows/check.yml`(pull_request·push main·workflow_dispatch, `npm run check`), `windows.yml`. 브랜치 보호 설정은 GitHub 쪽이라 미확인 |
| 39 | AUD:281-286 (Q-18) | AI 제안·설계 | 외부 식·스크립트·로컬 포트 신뢰 경계 | 부분 | EXPR-SAFE-01(`touchdesigner_setup.py:481` ast), loopback 출발지 검사(`connections.cjs:540,604,652`), `link-token.cjs`, `trust.test.cjs`, TRUST_BOUNDARY_CW207. 레지스트리 "Q-18 격리"는 남음 |
| 40 | AUD:292-296 (Q-20) | AI 제안·설계 | 강조만으로 원인 발견 완료라 표시 금지 | 부분 | CAUSE-PROBE-01("빼면 소리가 … 달라짐" 실제 계산), `app/cause-probe.ts`. 픽셀→원인 없음 |
| 41 | AUD:298-303 (Q-21) | 승인된 결정(E3/E4 보존) + 제안 | 고 DPI·멀티모니터·접근성 | 부분 + 실제 PC 필요 | 레지스트리 Q-21은 화면 읽기 프로그램 처리만. 고 DPI·다중 모니터 검증 기록 없음 |
| 42 | AUD:305-309 (Q-22) | AI 제안·설계 | connect/sent/applied/refused/unknown 분리, 재연결 재동기화 | 부분 | 레지스트리 "Q-22 구현 e2e-fake", `connections.cjs:478` 'sent-unconfirmed'. route-runner 쪽 applied revision은 이 조각에서 미확인 |
| 43 | AUD:311-315 (Q-23) | AI 제안·설계 | 장시간 soak, p95/p99, 자원 | 부분 | 버린 장·지연 표시(레지스트리), 1/8/24h soak 기록 없음 |
| 44 | AUD:317-324 (Q-24) | AI 제안·설계 | MIDI/OSC/Link/센서/공연 모드 등 후보 | 보류·범위 밖 | 레지스트리 "Q-24 NOT STARTED"(`sensor-input.ts`는 있음) |
| 45 | AUD:332-337 (Q-26) | 승인된 결정(PR #49 철학) | 차용 출처·라이선스 기록, GPL 무단 포함 금지 | 구현됨 | `BORROWING_LEDGER.md`, `tools/package-windows.sh:48` THIRD_PARTY_NOTICES 생성 |
| 46 | AUD:339-349 (Q-27) | AI 제안·설계 | 5개 실제 과제로 존재 이유 검증 | 부분 | 5항 등가성만 `equivalence.test.ts`(unit). 기존 도구+AI 비교 없음 |
| 47 | AUD:351-355 (Q-28) | AI 제안·설계 | 결정·구현·시험 등급 단일 registry | 구현됨(낡은 줄 있음) | `STATUS_REGISTRY.md`. 단 #30처럼 UCR 2단계 줄이 승인 뒤에도 "승인 뒤"로 남음 |
| 48 | AUD:357-359 (Q-30) | AI 제안·설계 | 프로토타입≠배포 제품 | 보류·범위 밖 | `tools/package-windows.sh` 패키지만, 서명·배포 없음 |
| 49 | AUD:448 | 운영 규칙 | 기존 3-way merge·TD 합성·외부 조각·FM 오디오 재구현 금지, 가짜 SDK로 완료 선언 금지 | 구현됨 | 해당 파일 그대로 존재, check.yml이 fake-sdk 등급 명시 |
| 50 | AUD:471-479 | 운영 규칙 | 완료 보고 5필드(Implemented/Reviewed/Verified/Remaining/Approval) | 운영 규칙 | AGENTS.md에도 같은 규칙. 코드 판단 대상 아님 |
| 51 | AUD:487-491 | 운영 규칙 | 남은 사용자 결정: runtime SLA, Cut Inspector 세부, AUDIO-MIX-Q, 안전·범위, 품질 대 자유도 | 보류·범위 밖 | 결정 대기 항목 |
| 52 | AUD:522 | 운영 규칙 | VISUAL-01-Q·TD-WRITE·LIB-EXT·AUTO-PIC·E4를 미승인 질문으로 재제출 금지 | 운영 규칙 | 이 조각에서 위반 흔적 못 찾음(짐작) |
| 53 | AUD:523 | 운영 규칙 | "UCR native 고성능 엔진이 있다"고 주장 금지 | 구현됨(지킴) | `model/execution.ts`는 구조 판정, 소리는 Web Audio |
| 54 | AUD:525 | 안전 | 감사 문서로 과금·설치·권한·병합 승인 확대 금지 | 운영 규칙 | — |

## 가장 중요한 문제 (사용자 원문·승인된 결정 중 안 됨/부분, 심각한 순)

1. **#1 안 됨 — 사용자 원문 "마지막에 간단히 이해되게 설명을 추가"(#58:5)** 규칙이 현재 작업 브랜치 AGENTS.md·CHARTER에 반영되지 않았다(domino-009 브랜치 AGENTS.md:32에만). 이 브랜치에서 일하는 에이전트는 이 규칙을 모른다.
2. **#7 부분 — 다른 브랜치에만 있는 설계·규칙 문서**(DOMINO_004~010, summaries, MASTER_EXECUTION_PLAN, PRODUCT_COMPLETION_BLUEPRINT, CORE_CREATIVE_EXECUTION_ARCHITECTURE 등)가 현재 브랜치에 없다. DELTA:550-553 규칙상 읽고 최신 결정을 반영해야 하는데, #1 같은 누락이 실제로 생겼다.
3. **#23/#24 부분 — Q-01/Q-02 (TD-WRITE 승인 안전장치의 핵심)**: 코드는 ACK·Undo 대기까지 구현됐지만 REAL_APP_CHECKLIST 1.5/1.6(TD 실행 취소, TD에서 손으로 바꾼 뒤 덮지 않기) 실앱 칸이 비어 있다. 실제 TD에서 확인 필요.
4. **#20 실제 PC 필요 — COMBINE-01 (승인)**: Blender→TD Script TOP 합성 코드는 있으나, 이 조각 범위에서 실제 TD 안 합성 픽셀 확인 기록을 찾지 못했다.
5. **#28 부분/문서 어긋남 — Q-29 상한**: 라이브러리는 파일 저장으로 바뀌었는데 MAX_ITEMS=200의 이유가 여전히 "localStorage 크기"(LIMITS.md:10). OPEN-CREATIVE 승인("인위적인 상한을 두지 않고")에 비추어 상한의 근거를 갱신하거나 풀어야 한다.
