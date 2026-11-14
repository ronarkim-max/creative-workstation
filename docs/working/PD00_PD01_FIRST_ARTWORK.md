# PD-00 · PD-01 — 첫 작품(fixture)과 Result의 실제 3D 형태

작성: Claude(Opus 5.5), 2026-11-07 15시 KST, 브랜치 `claude/pd-00-02-first-artwork`(PR #63 `cw/p3-p7` 23d7a692 위). 마스터 플랜: PR #61 `MASTER_EXECUTION_PLAN_20261106.md` 최상단 PRODUCT-FIRST-COMPLETION-20261107의 PD-00 → PD-01 순서.
상태는 칸마다. **PD-01 전체 완료 아님**(아래 "남은 것"). 등급을 섞지 않는다.

## 읽은 원문 (READ-STAGE-01)
| 출처 | 판 | 등급 |
|---|---|---|
| PR #61 `MASTER_EXECUTION_PLAN_20261106.md` 1~290행(PRODUCT-FIRST·COMPLETENESS-SOURCE-GATE·PD-00~15·실패 조건) · `prompts/CLAUDE_FULL_PRODUCT_HANDOFF_20261107.md` · `MASTER_SOURCE_CROSSWALK_20261107.md` PD-00~02 | PR #61 head 5e87f52 | FULL_READ(해당 절) |
| `MASTER_INTERVIEW_90_ITEMS_TRACE` UIR-001~004·027~030·052~059·065~068 · `MASTER_FOUND_REQUIREMENT_GAPS` GAP-004·010·012·013·017·031·042 | 같음 | FULL_READ(해당 줄) |
| `PROJECT_VISION.md` · `OPEN_CREATIVE_SIMPLE_INTERACTION_PRINCIPLE.md` · `CREATIVE_TECHNOLOGY_RESEARCH_PHILOSOPHY.md`(1~6절) · `DECISIONS_CURRENT.md` 1~52행 · `AGENTS.md` | cw/p3-p7 23d7a692 | FULL_READ |
| Issue #40 본문 1~5절 + 댓글 17개 중 3~17번 | 2026-11-07 조회 | FULL_READ |
| archive 22 전문 | main | FULL_READ |
| `BENCHMARK_WORKS_CW007.md` · `P3_UCR_SLICE_CW300.md` · `P7_AI_MAKING_CW700.md` · `DESIGN_SYSTEM_V1.md` · `OPEN_ISSUES.md` · `CONCEPT_MAP.md` | cw/p3-p7 | FULL_READ |
| 코드: result-stage · sim-live · particles · oscillators · control-graph · plan · start · templates · types · App(시작 부분) | cw/p3-p7 | FULL_READ(해당 부분) |
| 아직 안 읽음(이번 범위 밖, PD-02·PD-11에서): archive 14·15·21 전문, `UCR_DESIGN_01.md`, Issue #38, archive 08, AI_PRO_01 문서 4개, Issue #46·#33 댓글, 22장 원본 PNG | — | NOT_READ |

## PD-00 — 첫 작품 fixture (판정: DONE — fixture·첫 코드 커밋)
- **작품 1** `loop/artwork.ts` `firstArtworkProject()` · 파일 `app/fixtures/benchmarks/W1-first-artwork.v3.json`(코드와 글자까지 같음 시험) · 시작 카드 "작품 1" · `?start=work1`.
- 한 그래프·한 결과 바퀴·한 실행 취소: 바람 → Mapper → 입자.force / 3D.push · 입자 자리 → 3D.field · 입자 정렬도 → FM.mod · 발진기 박동 → 3D.pulse · **3D 출렁임 → 발진기 결합**(3D가 원인인 되먹임) · 3D 그림 → Result.image · FM → Result.audio.
- **뜯기/다시 조립 두 대상**(PD-03~06 시험용, `FIRST_ARTWORK_TARGETS`): A = 입자 무리의 정렬 관계, B = 3D 표면 파동 법칙.
- 세 창작 흐름 보존(GAP-004): 직접 조절(값·연결)·규칙 안 생성(입자·표면 법칙)·자율 상호작용(형태↔발진기 되먹임)이 같은 그래프에서 섞임 — 모드 없음.
- 정직: **바람은 여전히 MOCK 신호**(seed). 실제 센서·기록 재생은 바깥 입력 노드(CW-406)로 바꿔 넣을 수 있음 — 이 작품의 기본으로는 아직 아님.

## PD-01 — Result에 실제 생성 작품 (판정: PARTIAL — 첫 실제 3D 조각)
| 무엇 | 상태 | 등급 |
|---|---|---|
| **실제 3D 형태 노드** `loop/form3d.ts`: icosphere 표면, 꼭짓점마다 변위·속도 상태(STATE-01 슬롯 `surface`), 메시 라플라시안 파동 + 복원·감쇠, 구동은 전부 그래프(push·pulse·twist control, field = 이어진 **실제 입자의 자리**), 출력 energy·ripple(다른 매체의 원인) | DONE | unit 15 |
| 같은 결과 바퀴(`SimLive.step`): 입자 → 3D → 발진기 → 상태 식. 발진기 → 3D는 한 바퀴 늦음(같은 순간 서로 기다리지 않음 — 문서화) | DONE | unit |
| 그리기: WebGL2(화면 밖 캔버스 → 결과 2D 캔버스로 옮김, 캔버스 하나라 고르기·시험 그대로) · 없으면 Canvas 2D 점(화면 글이 그렇게 말함) | DONE | e2e(Chromium 1243 SwiftShader) + 스크린샷 직접 확인 |
| plan 실행자 `form`, 구조 화면 노드 머리 "실제 3D 형태", 원인 찾기가 3D·field·발진기를 거슬러 감 | DONE | unit |
| 머리 표시·외부 화면 상태 글: 실제 계산 그림이면 "MOCK"이라 하지 않음 | DONE | e2e |
| 구조 수정 → 실제 픽셀·상태·소리 변화, 실행 취소로 복귀 | DONE(연결 끊기·값) | unit + e2e |
| Result에서 3D 직접 만지기(잡아 돌리기, UIR-056) · 3D 고르기 → 원인 노드 | 없음 → PD-03 | — |
| GPU 계산 · 오디오 샘플 단위 · 실제 센서 바람 · 3D 파일 내보내기 | 없음 | — |
| Windows 실행본에서 직접 보기 · 사용자 귀로 듣기 | 안 함 | — |

### 차용한 기법 (CW-705 표에 더함)
| 기법 | 어디 | 방식 |
|---|---|---|
| 균등 가중 그래프 라플라시안(Taubin 1995 우산 연산자) | 표면 파동 퍼짐 | 원리만, 매끈하게 대신 진동(질량-용수철 변위) |
| icosphere 분할 | 메시 | 널리 쓰는 방법, 직접 구현 |
| 반-암시 오일러 + 하위 단계 | 안정성 | 표준 수치법 |
새 패키지 없음(three.js 등 안 씀 — 그리기는 WebGL2 직접, 셰이더 60줄). **ASSUMPTION(되돌리기 쉬움):** 3D 실행기 1호를 브라우저 WebGL2로 둠. Issue #40 5절 "UCR GPU API는 되돌리기 비싼 결정 → 사용자 확인"과 부딪히지 않게, 이것은 실행기 하나의 그리기 방식이고 엔진 전체 GPU API 확정이 아니다(파일 하나 `form-render.ts`에 갇힘).

### 이번에 찾아 고친 결함
1. 원인 찾기(`traceControl` 상태 거침)가 **결합 발진기 위쪽을 못 봄** — 발진기 종류가 source라 먼저 멈췄음. 순서를 바꿈(시험: 발진기 결합 위쪽에서 3D·입자·바람까지 나옴).
2. 발진기 값을 읽는 노드가 발진기보다 먼저 계산되면 그 바퀴에 0을 읽었음 → 앞 바퀴 값을 먼저 넣음(기존 시험 720개 그대로 통과).

## 검사 (이 브랜치, 이 클라우드)
타입 · 린트(새 경고 0, 기존 14) · 단위 720/720 · 화면 112/112(Chromium 1243 — CI 1248이 최종) · 데스크톱/Python 60 · 시험 목록 943.
스크린샷: 결과 화면(입자 껍질 + 출렁이는 표면), 나란히(구조에 3D 형태·발진기 노드와 되먹임 연결).

## Philosophy fit
넓힘: 결과에 **실제 상태를 가진 3D 물체**가 생겼고, 입자(그림)·3D·발진기·소리가 서로의 원인 — 소리→그림 한 방향이 아님(매체 동등). 3D 출렁임이 다른 매체의 원인으로 꽂힐 수 있음(PD-05 재조립 대상). 직접 편집: 새 노드의 값·연결은 기존 명령·Undo·Inspector 그대로. 줄인 것: 없음(MOCK 큐브·입자 예제는 그대로 남김). 타협: GPU 계산·잡아 돌리기는 아직 없다고 표시.

## 남은 것 (다음)
PD-01 마무리: 3D 직접 만지기·고르기는 PD-03과 함께. → **PD-02**(실제 AI 모델 호출로 작품 생성·수정, NodeKind 밖 새 알고리즘 1건) — 이 클라우드엔 로컬 모델이 없어 사용자 PC/승인된 제공자 경로 확인 필요.
