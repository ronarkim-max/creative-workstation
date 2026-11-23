# 조각 02 감사 결과 — MASTER_SOURCE_CROSSWALK_20261107 (브랜치 docs/master-execution-plan-20261106)

코드 기준: `/home/claude/cw-dev` HEAD `1677c27`(claude/pd-00-02-first-artwork), 읽기만 함. 시험 실행 안 함(파일·시험 이름 대조만).

## 읽은 파일

| 파일 | 줄 수 | 읽음 |
|---|---|---|
| corpus-docs/docs_master-execution-plan-20261106__MASTER_SOURCE_CROSSWALK_20261107.md | 2873 (wc -l; 마지막 줄 2874까지) | 1~2874 전부(9번 나눠 읽음) |

**문서 성격:** AI(작성자 표기 없음, Work/Claude 계열)가 만든 **읽기 색인**이다. PD 16개·CW 101개마다 "작업명 / 대조 주제 / 필독 링크 / 완료 전 확인" 틀이 같다. 사용자 원문 인용은 직접 없고, 사용자 승인은 링크 이름표(예: "Issue #44 댓글 … 배치 유지/시각 전면 교체 확정")로만 가리킨다. 문서 스스로 "원문 인덱스나 기술 제안은 자동 사용자 승인 아님"(5줄)이라 적었으므로, 아래에서 PD/CW 작업 정의는 `AI 제안·설계`로 분류하고, 링크 이름표가 승인을 가리키는 것만 `승인된 결정(링크 이름표만 — 원문은 다른 조각)`으로 표시했다.

**주의(이 조각 밖의 더 새 결정과 충돌):** 이 색인(11-07)이 PD-01·CW-305·306 등의 중심으로 둔 "앱 안 입자·3D·FM 작품"은 이후 사용자 결정 MESH-01(2026-11-08 16:36 "앱 입자라는 걸 없애고 모든 거를 맥스, TD, 블렌더, 에이블톤으로", `app/src/loop/mesh.ts:2`)과 BACKGROUND-BUILD-01(11-08 19:16, `DECISIONS_CURRENT.md:24-25`)로 방향이 바뀌었다. 또 이 색인의 Issue #38 "Result 시간선 없음"(77줄 등)은 11-08 사용자 확정 "결과 화면에 작품 시간 타임라인"(`DECISIONS_CURRENT.md:25`)으로 뒤집혔다. 아래 판정에 그 사정을 적었다.

## 항목 표

상태 약어: 구현됨 / 부분 / 안 됨 / 어긋남 / 보류·범위 밖 / 실제 PC 필요

### A. 이 문서가 정한 운영 규칙

| # | 출처 | 종류 | 요구 | 상태 | 증거/이유 |
|---|---|---|---|---|---|
| A1 | 5 | 운영 규칙 | "원문 인덱스나 기술 제안은 자동 사용자 승인 아님" | 구현됨(문서 운영) | 코드 주석이 ASSUMPTION(Claude)을 따로 표시: `loop/mesh.ts:13`, `loop/tree-work.ts:11`, `app/form-render.ts:8`("사용자 최종 확정 아님") |
| A2 | 5, 2869 | 운영 규칙 | 101개 밖 새 구상 발견 시 REQUIREMENT-GAP에 추가·담당 CW 갱신 | 부분 | `MASTER_FOUND_REQUIREMENT_GAPS_20261107.md`는 브랜치 docs/master-execution-plan-20261106에만 있음. 작업 브랜치(cw-dev) `docs/working`에는 MASTER_* 문서가 없음 → 이 색인이 가리키는 상대 링크(`MASTER_FOUND_REQUIREMENT_GAPS…`, `MASTER_INTERVIEW_90…`)가 작업 브랜치에서 깨짐 |
| A3 | 7 | 운영 규칙 | 각 CW는 지정 원문 섹션 직접 읽기, 요약만 읽고 작업 금지, 전문 1회 이상, 같은 SHA 재사용만 기록 인정 | 부분 | PD 문서마다 "읽은 원문" 절 있음(`PD06_ONE_LOOP.md:5`, `PD07_SOUND_LAW.md:5`). SHA 단위 재사용 기록은 확인 못 함 |
| A4 | 7 | 운영 규칙 | "DONE이 목적이 아니라 실제 Result에서 완성된 작품을 AI와 만들고 뜯고 재조립해 새 결과" | 부분 | 한 바퀴 e2e 있음 `e2e/artwork.spec.ts:208` "PD-06 한 작품 한 바퀴"(모델 답 가짜). 실제 PC: TREE-01/MESH-01(CURRENT_STATE) — 사람 확인 일부만 |
| A5 | 11 | 운영 규칙 | 새 세션마다 AGENTS·CLAUDE·VISION·archive 03 전체·#40·DECISIONS 최근 정정 확인 | 보류·범위 밖 | 코드로 판정 불가(세션 행동) |
| A6 | 12 | 운영 규칙 | PR #62·#63·main·loop-d·사용자 PC 앱과 diff 확인. 테스트·코드 증거 없으면 완료 판정 불가 | 부분 | `app/test-inventory.json`(952개, 빠지면 check 실패 — note), `tools/passed.ts --mark`. PR 비교는 코드로 판정 불가 |
| A7 | 13, 2873 | 운영 규칙 | GitHub에 없는 대화/사진/미push 원본은 NOT_CAPTURED, 확인한 척 금지 · 미보존 대화까지 100% 확보라 말하지 말 것 | 보류·범위 밖 | 문서 규칙. 코드 대상 아님 |
| A8 | 46 외 PD마다 | 운영 규칙 | "이미지/기기/AI 실환경 항목은 실제로 실행한 것만 검증 처리" | 부분 | 시험 이름에 가짜 표시함: `e2e/artwork.spec.ts:69` "(모델 답은 가짜 — 실제 모델 아님)". 화면에도 "바람 신호 MOCK" 표시(`app/result-stage.tsx:347`). 다만 CURRENT_STATE "앱 버튼(McpBuildRow)… 사람이 눌러 본 확인은 아직"처럼 미확인 남음 |
| A9 | 535 외 CW마다(101회) | 운영 규칙 | 완료 전: 원문·승인·기각안→실제 호출 경로→사용자가 보는 결과/편집→시험/실앱 등급→미구현 기록. "사용자 작품에 실질적으로 연결되지 않는 코드만으로 전체 완료 판정 금지" | 부분 | 증거 패킷 `docs/working/evidence/CW-300-408.json`·`CW-500-508.json`·`CW-800-806-and-rest.json`, 검사기 `app/tools/evidence.ts`. 등급(unit/e2e/real-app) 표기 있음 |
| A10 | 2868 | 운영 규칙 | PD 16·CW 101 출처 맵 전부 존재 자동 검사 | 구현됨(이 문서 자체) | 본 파일에 PD 16개·CW 101개 모두 있음(직접 셈: 000~009 10, 100~110 11, 200~209 10, 300~309 10, 400~408 9, 500~508 9, 600~607 8, 700~707 8, 800~806 7, 900~906 7, 1000~1005 6, 1100~1105 6 = 101) |
| A11 | 2869 | 운영 규칙 | archive 03 DL-001~073 각 항목을 적용·폐기·추가 보류로 연결 | 부분 | 다른 브랜치에 `MASTER_DECISION_BY_DECISION_TRACE_20261107.md` 있음. 작업 브랜치 `STATUS_REGISTRY.md`에는 DL- 번호가 0개. 코드 주석은 일부만(`loop/shadow.ts:2` "DL-068", `loop/fast-path.test.ts:2`) |
| A12 | 2870 | 운영 규칙 | 미승인 기술·UX는 최종 고정 피하고 실사용에서 시안 검증. 단 AI/완성품/분해·조립 구현 자체를 검토만 하다 미루기 금지 | 부분 | 구현은 진행됨(PD-00~10 첫 판). 임의 코드 노드는 CODE-NODE-Q 사용자 결정 대기로 미룸(`PD07_SOUND_LAW.md` "결정 없이 넣지 않았다") — 규칙상 정당한 보류 |
| A13 | 2871 | 운영 규칙 | 각 CW source_register에 FULL_READ/REUSED/INDEXED_ONLY/UNAVAILABLE, 판단 불가 선택은 PROPOSED | 부분 | FULL_READ 등 표기는 P3~P8·PD00 문서와 evidence JSON 3개에만(`grep` 결과 8파일). PD02~PD12 문서엔 없음 |
| A14 | 2872 | 운영 규칙(기각안 재도입 금지) | 기각한 ontology / 현상·관계 별도 엔진 / 시각 네온 대시보드 / 숨은 AI 미학 점수 / 원본 무단 변경 / 기술적 과도 단순화 금지 | 구현됨(위반 흔적 없음) | 점수·순위 없음 명시: `loop/branch-compare.ts:7,18`, `loop/ai-plan.ts:14,134`, `loop/ai-observe.ts:5`, `loop/law-variants.ts:3`, `loop/preview.ts:8`, `app/fragment-bench.tsx:13`. ontology/neon 문자열 0건. 원본 보호: TD `tree_*`만·되돌림 스크립트, Blender 새 장면·저장 안 함, Max 같은 이름 물체 있으면 안 지음(CURRENT_STATE 11-08) — 실제 동작은 `실제 PC 필요` |

### B. PD 16개

| # | 출처 | 종류 | 요구(작업명·확인 세부) | 상태 | 증거/이유 |
|---|---|---|---|---|---|
| PD-00 | 17-46 | AI 제안·설계 | 실제 코드 기준선과 첫 작품 시나리오 확정 · 소리/화면/AI 진실 대조 | 구현됨(첫 판) | `docs/working/PD00_PD01_FIRST_ARTWORK.md`, e2e `artwork.spec.ts:61` "PD-00 처음 화면의 '작품 1'로 시작하면 같은 작품이 돈다". 단 11-08 MESH-01로 "작품" 정의가 앱 밖 네 프로그램 그물로 바뀜 |
| PD-01 | 48-79 | AI 제안·설계 | Result에 하나의 실제 완성 생성 작품 · 구조↔소리/3D | 부분(방향 바뀜) | e2e `artwork.spec.ts:25,44`(실제 3D 표면+입자, 연결 끊으면 사라지고 Undo). CPU 입자·WebGL2/Canvas 2D 표면, 바람은 MOCK(`result-stage.tsx:347` 화면 글). 11-08 사용자 MESH-01("앱 입자 없애고")·BACKGROUND-BUILD-01("결과 화면 = 하나의 완성 결과")로 앱 안 작품은 옛 경로. 새 경로(TD·Blender·Max MCP 짓기)는 실제 PC 확인 일부 |
| PD-01-a | 77, 1003, 2479, 2556 | 승인된 결정(링크 이름표만) | Issue #38 "Result 시간선 없음·50:50" | 부분(일부 뒤집힘) | 50:50: `app/view-preferences.ts:26` splitRatio 50, `fit-workspace.tsx:10`. "시간선 없음"은 11-08 사용자 확정 "결과 화면에 작품 시간 타임라인"(`DECISIONS_CURRENT.md:25`)으로 바뀜 → 그 타임라인은 아직 없음(`TASKS.md:23` 미완) |
| PD-02 | 81-110 | AI 제안·설계 | 실제 AI가 작품 생성·수정 · 실제 모델→graph/code→관찰·수정 | 부분 / 실제 PC 필요 | 계획·관찰·고침 반복: `loop/ai-plan.ts:131`(최대 tries), `loop/ai-observe.ts`, `loop/pd02-ai.test.ts`, `loop/ai-new-work.test.ts`. e2e는 가짜 답(`artwork.spec.ts:69`). 모델 고르기: 구독 CLI(Claude·Codex)+Ollama(`app/panels.tsx:212`). 실제 Claude로 4노드 작품 만든 기록은 CURRENT_STATE 11-08 15:15(문서 주장, 화면 시험 아님) |
| PD-02-a | 108, 360, 1049, 2144 | 승인된 결정(링크 이름표만) | Issue #33 댓글 6557927113 "최소 노브/파라미터도 아닌 의미 있는 기능 묶음 최종 정정" | 부분 | `app/ai-groups.ts:4-9`: 묶음이 고정 2개(파티클 움직임·FM 음색)뿐, 주석 "Prototype functional groups, not a universal … policy". 작품마다 의미 묶음을 찾는 일반 구조는 없음 |
| PD-03 | 112-137 | AI 제안·설계 | Result에서 구성요소·관계 직접 선택·제어 | 구현됨(앱 안 작품) / 실제 PC 필요(외부) | e2e `artwork.spec.ts:105` PD-03, `e2e/sim.spec.ts:52`(입자 끌어 고르기→만든 노드), `loop/pd03-pick.test.ts`, `app/cause-probe.ts`. 외부(TD 합성 화면에서 고르기)는 FOUR-01 실제 PC 기록만 |
| PD-03-a | 134, 1004, 1706, 1752 | 승인된 결정(링크 이름표만) | Issue #40 댓글 6600051884 "기본 포착: 물체·실제 움직임·생성 원리" | 구현됨(앱 안) | `loop/capture.ts`, `p5-capture.test.ts:70` "CW-502 기록 → 고른 실제 입자의 움직임", `loop/closure.ts` |
| PD-04 | 139-166 | AI 제안·설계 | 완성품 실제 생성 부분 뜯기/해체 · 생성 법칙/Closure | 구현됨(앱 안) | e2e `artwork.spec.ts:134` PD-04, `loop/cut.ts`, `loop/closure.ts`, `loop/pd04-cut.test.ts`. 외부 프로그램 구조 뜯기는 `loop/external-fragment.ts`(+test) — 실제 PC 필요 |
| PD-04-a | 161, 1023 외 | 승인된 결정(링크 이름표만) | HANDOFF(DESIGN_CLAUDE_20261103) "CUT/TRAJ/FRAG/MAP/BIND 승인" | 부분 | CUT `loop/cut.ts`, TRAJ `loop/recording.ts`·`model/replay.ts`, FRAG `loop/fragment.ts`, BIND `loop/bindings.ts` 있음. MAP(매체간 대응 규칙 고르기)는 PD-08 "대응 규칙 고르기" 남음(`TASKS.md:37`) |
| PD-05 | 168-193 | AI 제안·설계 | 뜯은 조각을 다른 부분과 실제 재조립 · 매체간 이식 | 구현됨(앱 안) | e2e `artwork.spec.ts:169` PD-05, `loop/pd05-assemble.test.ts`, `loop/paste.ts`, `p6.test.ts:68` CW-604 |
| PD-06 | 195-217 | AI 제안·설계 | 한 작품에서 창작 전 과정 E2E 사용자 통합 시연 | 부분 | e2e `artwork.spec.ts:208`. `PD06_ONE_LOOP.md:3` 스스로 "PARTIAL". 실제 모델·실제 PC 사람 시연 아님 |
| PD-07 | 219-248 | AI 제안·설계 | 새 계산 원리·코드·도구를 AI가 실제 발명/실행 | 부분 / 보류 | 식 언어로 소리 법칙(`model/expr.ts:2`, `loop/expr-voice.ts`, `loop/invent.ts`). `PD07_SOUND_LAW.md:3` "PARTIAL(그림·3D 쪽, 임의 코드 아직)". 임의 코드는 CODE-NODE-Q 사용자 결정 대기 |
| PD-08 | 250-274 | AI 제안·설계 | 값 복사 아닌 생성 원리의 매체간 변환 | 부분 | `loop/pd08-relation.test.ts`, `p8.test.ts:116,121` "값 복사가 아니라 보존된 구조". `TASKS.md:37` "남은 것: 다른 노드·소리 샘플·사건 관계, 대응 규칙 고르기" |
| PD-09 | 276-302 | AI 제안·설계 | 급진 실험·분기·A/B·부분 채택 | 구현됨(첫 판) | `loop/branch.ts`, `loop/branch-compare.ts`(같은 시계·점수 없음), `loop/law-variants.ts`, `app/version-tree.tsx:15`, `loop/pd09-branch.test.ts` |
| PD-10 | 304-329 | AI 제안·설계 | 개인 창작 도구·Skill Studio·AI UI 생성 | 부분 | `loop/skill.ts`, `app/skill-tools.tsx:2`, `e2e/node-tools.spec.ts:210`, `loop/pd10-tool.test.ts`, `PD10_PERSONAL_TOOLS.md`. "AI가 UI 생성"은 없음(제스처 조작기 `loop/gesture-control.ts`만) |
| PD-11 | 331-362 | AI 제안·설계 | 사진 22장 기반 Result/Structure/AI/조각 전면 시각 디자인 | 안 됨(시작 전) | `app/design.css`는 DESIGN_SYSTEM_V1 토큰 적용(Claude 임시 시안, `form-render.ts:8` "사용자 최종 확정 아님"). 사용자 "PD 11번 들어가기 전에 멈춰"(CURRENT_STATE 11-08 14:05). 22장 원본 PNG는 작업 브랜치에 없음(다른 브랜치) |
| PD-11-a | 358, 2450, 2453 | 승인된 결정(링크 이름표만) | Issue #44 / 댓글 6600378614 "디자인 22장 보존·시각 전면 교체 승인", "배치 유지/시각 전면 교체 확정" | 안 됨 | 배치는 유지되고 있으나 시각 전면 교체 자체는 PD-11 미착수. e4 시안 PNG 10장(`docs/working/design-e4/`)만 |
| PD-11-b | 359, 2480, 2555 | 승인된 결정(링크 이름표만) | Issue #45 "독립 view pan/zoom·얇은 상단/브라우저" | 부분(짐작) | 구조 화면 자체 viewport(`app/structure.tsx:67`, React Flow), e2e `views.spec.ts:7` "나란히는 편집 상태를 보존". 결과 화면 독립 pan/zoom 증거 못 찾음 |
| PD-12 | 364-401 | AI 제안·설계 | UCR·실행기·실시간·센서/자연 데이터 확장 | 부분 | `model/execution.ts`, `loop/control-graph.ts`, `loop/sensor-input.ts`(+test), `loop/live-input.ts`, PD-12 기록 노드 `PD12_RECORDED_INPUT.md`. 실제 자연 데이터/센서 원천 없음(바람 MOCK) |
| PD-13 | 403-438 | AI 제안·설계 | 외부 전문 프로그램 실제 연동·AI 기술자/안전 | 실제 PC 필요 | 다리: `integrations/blender_bridge.py`, `touchdesigner_*.py`, `max_receiver.js`, `live-max/`, `mcp_hub.py`, `desktop/mcp-hub.cjs`. 가짜 SDK 시험 `integrations/tests/test_blender.py`·`test_touchdesigner.py`, `desktop/max.test.cjs`. 실제 PC 기록(MCP 짓기 Blender 20.4초·TD 7.4초·Max 8.1초)은 문서 주장. 보려면: 앱 McpBuildRow 버튼을 사람이 눌러 세 프로그램에 구조가 생기는지 |
| PD-14 | 440-485 | AI 제안·설계 | 제품화·저장·복구·성능·배포·비교 | 부분 | 저장·복구 `app/recovery.ts`(+bounds test), `desktop/library-store.cjs`(+test), 배포 `tools/package-windows.sh`·`desktop-package.ps1`, 고지 `app/tools/notices.ts`, 소크 `app/tools/soak.mjs`. "기존 도구와 같은 과제 비교"(CW-1000)는 없음 |
| PD-14-a | 447, 612, 734 | 운영 규칙(링크 이름표: 사용자 명시) | STREAMED_OPUS "사용자 명시 속도·품질·구독/인증·토큰 보호, 자동 재시도/성공 보장 경계" | 부분(짐작) | 모델 고르기가 구독 CLI·Ollama만, "종량제 API 아님"(`app/panels.tsx:212`). 자동 재시도 상한은 AI 고치기 tries(`loop/ai-plan.ts:131`). runner 쪽은 이 조각에서 미확인 |
| PD-15 | 487-508 | AI 제안·설계 | 선택적 확장 — "당장 본체 완료 요건 아님" | 보류·범위 밖 | 문서가 스스로 후순위로 둠 |

### C. CW 101개 (작업명 + "대조할 주제")

| # | 출처 줄 | 종류 | 요구 | 상태 | 증거/이유 |
|---|---|---|---|---|---|
| CW-000 | 515 | AI 제안 | 저장소 HEAD·미병합 브랜치·실제 실행 상태 기준선 | 부분 | `CURRENT_STATE.md`·`STATUS_REGISTRY.md` 있음. 이 색인 자체가 작업 브랜치에 없음(A2) |
| CW-001 | 537 | AI 제안 | 원문·요약·Issue/PR·PNG 한 출처 목록 | 부분 | 인벤토리는 다른 브랜치만, 작업 브랜치 `docs/ARCHIVE_INDEX.md`만 |
| CW-002 | 560 | 운영 규칙 | READ-STAGE-01 실제 준수(철학 전문 우선) | 보류·범위 밖 | 세션 행동 — 코드 판정 불가 |
| CW-003 | 581 | AI 제안 | 승인/제안/구현/실앱 재분류 | 구현됨(문서) | `docs/working/STATUS_REGISTRY.md` |
| CW-004 | 606 | AI 제안 | 자동·수동 검사 기준선 실제 실행 | 구현됨 | `app/package.json` check = typecheck+lint+vitest+outside(node·python)+playwright+inventory+passed |
| CW-005 | 634 | AI 제안 | TEST-INVENTORY와 CI 커버리지 무결성·Mock 분리 | 구현됨 | `app/test-inventory.json`(952), `app/tools/test-inventory.ts`; 빠지면 실패(note) |
| CW-006 | 657 | AI 제안 | graph/state/command 단일화·중복 지도 | 부분 | `docs/working/CONCEPT_MAP.md`. 앱 안 그래프와 네 프로그램 그물(`loop/mesh.ts`)·세계수(`loop/tree-work.ts`)가 새 경로로 늘어남 — 단일화 판정은 짐작 불가 |
| CW-007 | 676 | AI 제안 | 두 종단간 기준 작품 고정(AI 제작→완성→추출→재조립) | 구현됨(unit) | `loop/benchmarks.test.ts:2` "기준 작품 두 개", 7개 it(재현·이식·MOCK 정직 표시) |
| CW-008 | 701 | AI 제안 | 문서 진실성·오래된 안내 정리 | 부분 | `app/manual-truth.test.ts:1`(매뉴얼 진실성). 이 색인의 Issue #38 "시간선 없음" 같은 뒤집힌 안내는 그대로(색인 갱신 안 됨) |
| CW-009 | 727 | AI 제안 | Claude→ChatGPT 검증 인계 자동 형식 | 구현됨 | `app/tools/evidence.ts:2`(+`evidence.test.ts`), `docs/working/EVIDENCE_PACKET.md` |
| CW-100 | 757 | AI 제안 | Windows 빌드 경로와 승인 게이트 | 구현됨 / 실제 PC 필요 | `tools/package-windows.sh`, `desktop-package.ps1` |
| CW-101 | 772 | AI 제안 | 깨끗한 Windows 시제품 실행 | 실제 PC 필요 | 사용자 PC 실행본 제자리 갱신 기록(CURRENT_STATE 11-07). 깨끗한 PC 설치 시험 기록은 못 봄 |
| CW-102 | 795 | AI 제안 | TD 설치·화면 실시간 수신 | 실제 PC 필요 | `integrations/touchdesigner_setup.py`·`_autostart.py`, `app/td-filmstrip.tsx`, `loop/td-link.ts`(+test). 프레임 드랍·화질은 11-08 사용자 지적 결함으로 남음 |
| CW-103 | 819 | AI 제안 | TD 쓰기·Undo·신호 왕복·식 안전 | 부분 / 실제 PC 필요 | `app/external-edits.ts:96`(CW-206), `app/external-undo-unknown.test.ts`, `integrations/tests/test_touchdesigner.py` |
| CW-104 | 843 | AI 제안 | Blender object/modifier·값·실시간 화면 | 실제 PC 필요 | `integrations/blender_bridge.py`, `test_blender.py`(fake_bpy) |
| CW-105 | 869 | AI 제안 | Blender 영상→TD 합성·COMBINE-01 | 실제 PC 필요 | `app/picture-mix-ui.tsx`, `loop/picture-mix.ts`(+test); 실제 합성 기록 CURRENT_STATE 11-07 "2.7·2.8" |
| CW-106 | 894 | AI 제안 | Max 9 양방향 | 실제 PC 필요 | `integrations/max_receiver.js`, `desktop/max.test.cjs`, `loop/max-to-expr.ts`(+test). M1·M2 실제 통과 기록(11-08 14:40) |
| CW-107 | 916 | AI 제안 | 작품 저장·라이브러리·버전 Windows 복구 | 부분 / 실제 PC 필요 | `desktop/library-store.cjs`(+test), `app/recovery.ts`, `app/version-save.ts` |
| CW-108 | 940 | AI 제안 | Windows 장치 오디오 부하·레이턴시·xrun 계측 | 안 됨 | xrun/underrun 측정 코드 없음. `loop/shadow.ts:15` "xrun 측정은 하지 않는다 … 실제 장치 측정은 사용자 PC — G3" |
| CW-109 | 961 | AI 제안 | 실앱 결함 수정 패킷·본류 병합 후보 | 부분 | `BUGFIX_PLAN_20261106.md`, `REAL_APP_CHECKLIST.md`. main 병합은 사용자 승인 대상 |
| CW-110 | 984 | AI 제안 | 시각 MOCK 제거 시 실제 TD/Blender 구조 기반 선택·해체 유지 | 부분 | `app/td-structure-view.tsx`, `loop/td-structure.ts`(+test), `loop/external-fragment.ts`. 화면에 "바람 신호 MOCK" 여전(`result-stage.tsx:347`) |
| CW-200 | 1008 | AI 제안 | typed 단일 Command·원본 보호 | 구현됨 | `model/commands.ts:230`, `model/format.ts:3,380`, `model/commands.test.ts`, `model/types-contract.test.ts` |
| CW-201 | 1032 | AI 제안 | GUI·CLI·AI 같은 작업 명령 | 구현됨 | `app/tools/cw.ts:2`("GUI와 같은 함수"), `tools/equivalence.test.ts`·`equivalence-ui.test.ts`, `p8.test.ts:86` 사람·AI 같은 param.set |
| CW-202 | 1053 | AI 제안 | v2→v3/외부 노드 migration·손상 방지 | 구현됨 | `model/format.ts:340` v2Clash, `benchmarks.test.ts:58` "v3로 열리고 다시 저장하면 글자까지 같다" |
| CW-203 | 1069 | AI 제안 | Undo 세션/버전/백업/원본 유지 | 구현됨(unit) | `app/recovery-bounds.test.ts:2`, `model/history.ts`(+test), `model/session.ts`(+test) |
| CW-204 | 1090 | AI 제안 | Fragment/asset 영속 저장(Windows/IndexedDB) | 구현됨(unit) / 실제 PC 필요 | `desktop/library-store.cjs`, `app/library-backend.ts`(+test) |
| CW-205 | 1113 | AI 제안 | 라이브러리 파일 import/export·다른 작품 재사용 | 구현됨(unit) | `loop/library-transfer.test.ts:2` |
| CW-206 | 1138 | AI 제안 | 외부 ACK/Undo·TD 수동조작·ROUTE-UNDO-VALUE | 부분 | `app/external-edits.ts:96,133`. ROUTE-UNDO-VALUE-Q는 "새 질문"으로 남음(CURRENT_STATE 11-07) |
| CW-207 | 1157 | AI 제안 | port token·스크립트·파일 접근 보안 | 구현됨(unit) | `desktop/trust.test.cjs:2`(모든 IPC에 엉뚱한 값·__proto__), `desktop/link-token.cjs`(+test), MCP 허브는 짓기 이름만(코드 못 보냄 — CURRENT_STATE 11-08) |
| CW-208 | 1181 | AI 제안 | 원본/외부·Mock·실제 실행/편집 가능 범위 표시 | 구현됨 | `app/structure.tsx:16`, `loop/plan.ts:111`, `benchmarks.test.ts:64` "MOCK인지 계획이 정직하게" |
| CW-209 | 1204 | AI 제안 | 안전/원본 보호 회귀 세트 | 구현됨(unit) | `loop/regression-cw209.test.ts:2` |
| CW-300 | 1221 | AI 제안 | UCR 작품·상태·effect·타입 계약 | 구현됨(unit) | `model/units.ts:2`, `model/types.ts`, `model/contract.test.ts` |
| CW-300-a | 1243 | 승인된 결정(링크 이름표만) | Issue #7 댓글 6565324159 "UCR+B 사용자 승인" | 구현됨(앱 안) | UCR 슬라이스 `loop/ucr-slice.test.ts` |
| CW-301 | 1247 | AI 제안 | 그래프→실행 계획 단일 인과 | 구현됨(unit) | `loop/ucr-slice.test.ts:2`, `model/execution.ts`(+test) |
| CW-302 | 1270 | AI 제안 | 분야별 실행기 공통 스키마/비용·레이트 | 부분 | `model/execution.ts`; 비용 모델 `loop/perf-model.test.ts`. 실행기 공통 스키마 문서화 증거 약함(짐작) |
| CW-303 | 1292 | AI 제안 | 센서/자연 원본 신호·제어 실행기 | 부분 | `ucr-slice.test.ts:45` "제어 실행기는 그래프대로". 실제 자연 원천 없음(MOCK 바람) |
| CW-304 | 1318 | AI 제안 | 진짜 DSP/FM PCM·계산 코드/실측 | 부분 | `loop/fm.ts`(+test), `app/audio-engine.ts`(Web Audio), `app/render-wav.ts`, 식 소리 샘플마다(`loop/expr-voice.ts`). 실측(장치)은 없음 |
| CW-305 | 1341 | AI 제안 | 실제 GPU 입자/비주얼 첫 조각·정직한 CPU fallback | 부분 | 입자는 CPU(`result-stage.tsx:347` "실제 입자 시뮬레이션(CPU)"), 3D 표면 그리기만 WebGL2/Canvas 2D(`app/form-render.ts`). GPU 입자 없음 — 정직 표시는 됨. 11-08 MESH-01로 앱 입자 방향 자체가 뒤로 밀림 |
| CW-306 | 1368 | AI 제안 | 바람↔입자↔FM 실제 상호작용 한 작품 | 구현됨(앱 안, 바람 MOCK) | `loop/particles.ts:179`, `app/loop-ui.tsx:321`, `app/App.tsx:93`. MESH-01 이후 새 작품 경로 아님 |
| CW-307 | 1396 | AI 제안 | domain·unit·rate bridge·실제 의미 관계 이식 | 부분 | `ucr-slice.test.ts:67` "단위·되먹임", `model/units.ts:4`, `model/relation-ports.ts`. "의미 관계 이식"은 PD-08 남은 것 |
| CW-308 | 1424 | AI 제안 | graph/AI/GUI 수정이 실제 소리·영상에 적용 | 구현됨(unit/e2e) | `ucr-slice.test.ts:77`, `benchmarks.test.ts:84`, `artwork.spec.ts:44` |
| CW-309 | 1447 | AI 제안 | RT/GPU 자원·수명·실행 안전 | 부분 | `p5-capture.test.ts:146` "CW-309 자원 수명". RT 스레드·GPU 수명은 해당 없음(CPU·Web Audio) |
| CW-400 | 1471 | AI 제안 | 시간계약 edit/ready/comp/presentation/actual | 부분 | `loop/time.ts`(+test) 시계 종류·변환. 물리 출력 시각은 "CW-403/404 따로"(`time.ts:18`) |
| CW-401 | 1496 | 승인된 결정(DL-068 표기) | Fast Path·사용자 조작 스트림 | 구현됨(unit) | `loop/fast-path.test.ts:2` "RT-01 D 승인 DL-068" |
| CW-402 | 1518 | 승인된 결정(DL-068 표기) / 미확정 | Shadow prepare/arm/commit 및 late 정책 미확정 | 구현됨(unit) / late 정책 보류 | `loop/shadow.ts:2`, `shadow.test.ts:14` |
| CW-403 | 1542 | AI 제안 | 실제 DAC/화면/장치 지연 측정 | 안 됨 / 실제 PC 필요 | `time.ts:18` "LAT-01 실측(사용자 PC, CW-403/404)이 따로 채운다" |
| CW-404 | 1565 | AI 제안 | 음향 장치·RT/xrun 검증 | 안 됨 | CW-108과 같음 |
| CW-405 | 1585 | AI 제안 | GPU/CPU 실제 cost·리소스 경계 | 부분 | `loop/perf-model.test.ts:9,14`. 실제 장치 비용 아님 |
| CW-406 | 1608 | AI 제안 | MIDI·센서·외부 입력 장치 | 부분 | `loop/sensor-input.test.ts:27` "바깥 입력", MIDI 문자열은 `loop/sensor-input.ts` 등. 실제 장치 확인 기록 못 봄 |
| CW-407 | 1633 | AI 제안 | TRAJ raw input/seed/event/order/checkpoint/replay | 구현됨(unit) | `loop/recording.ts`(+test), `model/replay.ts`, `p5-capture.test.ts:134` "다시 돌리기 보증" |
| CW-408 | 1656 | AI 제안 | 실행 계획 최적화·직접 편집 자유 유지 | 부분 | `perf-model.test.ts:21` "CW-408 무손실 확인", `particles.ts:86` |
| CW-500 | 1683 | AI 제안 | Result 대상→실제 source/producer | 구현됨(앱 안) | `loop/object.ts:22`, `loop/sim-live.ts:4`, `e2e/sim.spec.ts:52` |
| CW-501 | 1710 | AI 제안 | selection expression·목록/AI/사건 경로 | 구현됨(앱 안) | `app/object-ui.tsx:15,102`, `app/list-selection.ts`(+test) |
| CW-501-a | 1729 | 승인된 결정(링크 이름표만) | Issue #7 댓글 6565352059 "관찰→증거→편집 가능한 추출 승인" | 구현됨(앱 안) | 포착→Closure→조각: `p5-capture.test.ts`(13 it) |
| CW-502 | 1733 | AI 제안 | 객체 기본 CAP·선택적 retroactive time | 구현됨(unit) | `p5-capture.test.ts:70`, PD-12 "최근 10초 기록 잡기" |
| CW-503 | 1756 | AI 제안 | 확정 원인/기여/AI 추정/반사실 관찰 분리 | 부분 | `loop/trace.ts`, `app/inspector.tsx:65`, `sim-live.ts:10,235`. 반사실 관찰(DM4)은 짐작상 일부 |
| CW-504 | 1781 | AI 제안 | 관계·상태·임의 새 원리까지 Fragment 허용 | 부분 | `loop/fragment.ts`, `p5-capture.test.ts:91`. "임의 새 원리"는 식 언어 한도 안 |
| CW-505 | 1804 | AI 제안 | Closure/Interface/Bindings/Lineage/Trace 참조 | 구현됨(unit) | `loop/closure.ts`, `loop/bindings.ts`, `loop/library.ts:54` |
| CW-506 | 1827 | AI 제안 | 의존성 Cut inspector 최소 상호작용·선택식과 분리 | 구현됨(앱 안) | `loop/cut.ts`, `app/object-ui.tsx:124` "CW-506 최소" |
| CW-507 | 1850 | AI 제안 | 재현 exact/equivalent/diverged/unknown | 구현됨(unit) | `loop/fidelity.ts`(+test), `p5-capture.test.ts:134` |
| CW-508 | 1870 | AI 제안 | 원리 모를 때 AI로 생성 알고리즘 새 발명(후보) | 부분 | `loop/inverse.ts`(+test `:8`), `loop/invent.ts:2`("후보", 원래 원리라 부르지 않음). 후보 2종(사인 바람·입자 정렬)뿐 |
| CW-600 | 1891 | AI 제안 | 분기/트리/원본 보호·세션 수명 | 구현됨(unit) | `p6.test.ts:22`, `loop/branch.ts`, `app/version-tree.tsx` |
| CW-601 | 1915 | AI 제안 | 부분 병합 code·state/effect conflict | 구현됨(unit) | `p6.test.ts:36`, `loop/merge.ts`(+test), `app/merge-ui.tsx` |
| CW-602 | 1935 | AI 제안 | A/B/원본 비교 출력·시간 동기 | 구현됨(unit) | `loop/branch-compare.ts:2,18` 같은 시계·seed |
| CW-603 | 1959 | AI 제안 | 결과 일부 선택→구조까지 부분 채택 | 구현됨(unit) | `p6.test.ts:49` |
| CW-604 | 1981 | AI 제안 | 독립 조각·live binding·다매체 이식 | 구현됨(unit) | `p6.test.ts:68` |
| CW-605 | 2004 | AI 제안 | 사용자 시연→Skill 일반화 | 구현됨(unit/e2e) | `p6.test.ts:84`, `e2e/node-tools.spec.ts:210` |
| CW-606 | 2028 | AI 제안 | Skill Studio 등록·테스트·버전 고정 | 부분 | `app/skill-tools.tsx:2`, `PD10_PERSONAL_TOOLS.md`(값 고치기 = 새 판). "권한" 부분 증거 못 찾음 |
| CW-607 | 2051 | AI 제안 | 시험 B capture→transfer→custom tool 종단간 | 구현됨(unit) | `benchmarks.test.ts:108,116,129` |
| CW-700 | 2074 | AI 제안 | 전문 앱/엔진 capability 탐색 | 부분 | `app/ai-groups.ts:15`(고정 2묶음), `desktop/mcp-hub.cjs` BUILDS 목록. 앱별 능력 자동 탐색 없음 |
| CW-701 | 2099 | AI 제안 | 실제 모델과 안전 plan/execute/observe | 부분 / 실제 PC 필요 | `loop/ai-observe.ts:2`, `loop/ai-plan.ts`, `loop/ai-apply-policy.ts`. 사용자 결정 "앱 안 AI는 제안만"(11-08 09:25)과 맞음 |
| CW-702 | 2123 | AI 제안 | AI read-scope/write-scope/의미 묶음 UI | 부분 | `connections.test.tsx:17`(가짜 AI), `p7.test.ts`. 의미 묶음은 PD-02-a와 같이 2개 고정 |
| CW-703 | 2148 | AI 제안 | 새 사용자 코드 계산 노드/격리/실시간 | 부분 / 보류 | `model/expr.ts:2` "글로 쓴 계산 규칙"(바깥 접근 불가 식 언어). 임의 코드(JS·GLSL·WASM)는 CODE-NODE-Q 사용자 결정 대기 |
| CW-704 | 2175 | AI 제안 | AI가 결과 관찰→실패 수정→새 규칙 | 구현됨(unit, 가짜 답) | `p7.test.ts:89` "제한된 고치기 반복", `ai-plan.ts:131` |
| CW-705 | 2198 | AI 제안 | 외부 기술 조사·차용·변형/이유 | 구현됨(문서) | `docs/working/BORROWING_LEDGER.md`, 코드 주석 차용 출처(`loop/time.ts` GStreamer·NTP) |
| CW-706 | 2222 | AI 제안 | 실제 모델 비교+전문 앱 benchmark | 안 됨 | 모델 A/B/C 비교 코드·기록 못 찾음 |
| CW-707 | 2245 | AI 제안 | 특화 AI/로컬·클라우드 다중 모델 실익 | 부분 | 모델 고르기(Claude·Codex CLI·Ollama, `panels.tsx:212`). 특화 모델(Laya·DDSP·RAVE)은 "다음"(CURRENT_STATE 11-08 15:15) |
| CW-800 | 2268 | AI 제안 | 원래 지원 안 되는 새 생성법을 AI 코드로 | 부분 | `model/expr.ts:5,76`, `loop/invent.ts`, `p8.test.ts:22-54`. 식 언어 한도 안(임의 코드 보류) |
| CW-801 | 2293 | AI 제안 | 개체 간 생성 관계 직접 편집 | 구현됨(unit) | `p8.test.ts:66,72,79`(Attract·Lag·Radius) |
| CW-802 | 2318 | AI 제안 | 원리 수준 자유 실험·취향 중립 | 구현됨(unit) | `loop/law-variants.ts:3`, `app/panels.tsx:198`, `p8.test.ts:96,108` |
| CW-803 | 2342 | AI 제안 | 관찰 출력에서 새 알고리즘 역발명 | 부분 | `loop/inverse.ts`(CW-508과 같음, 후보 2종) |
| CW-804 | 2364 | AI 제안 | 신호값 아닌 생성법/관계 매체간 이전 | 부분 | `p8.test.ts:116,121,126`. 앱 안 입자→FM 한 쌍. PD-08 남은 것 그대로 |
| CW-805 | 2386 | AI 제안 | 사용자 gesture에서 제어 UI 생성 | 구현됨(unit) | `loop/gesture-control.ts:2`, `p8.test.ts:146,153`, `App.tsx:150` |
| CW-806 | 2409 | AI 제안 | 6개 열린 능력을 하나의 실제 사용자 작품에서 | 부분 | `p8.test.ts`는 능력별 시험. 한 작품에 여섯을 묶은 시험 못 찾음 |
| CW-900 | 2431 | AI 제안 | 22장 PNG 직접 관찰·컴포넌트 연결 | 부분 | `DESIGN_SYSTEM_V1.md:9-22` 22장 번호로 원리 표. 원본 PNG는 작업 브랜치에 없음 |
| CW-901 | 2457 | 승인된 결정(Issue #44 이름표) | 배치/행동 유지, 외관 전면 교체 | 안 됨 | PD-11 미착수 |
| CW-902 | 2484 | AI 제안 | 새 디자인 한 화면 파일럿·거절 시안 배제 | 부분 | e4 시안 `docs/working/design-e4/*`(결과 몰입 2안 채택 — `e2e/views.spec.ts:91` "E4-RESULT-Q 2안") |
| CW-903 | 2509 | AI 제안 | 노브/포트/파라미터/인스펙터/라이브러리/AI 총체 컴포넌트 | 안 됨 | 링 노브 등 "이후: 노브 컴포넌트(E3 후속)"(`DESIGN_SYSTEM_V1.md:22`) |
| CW-904 | 2537 | 승인된 결정(Issue #45 이름표) | 보기별 독립 pan/zoom, 작품 정본 공유 | 부분(짐작) | PD-11-b와 같음 |
| CW-905 | 2562 | AI 제안 | 특이 노브/XY/제스처 — 실제 적용 시 결정 | 보류·범위 밖 | 문서가 "실제 적용 시 결정"으로 둠. 제스처 조작기만 있음(CW-805) |
| CW-906 | 2589 | AI 제안 | 한영/고DPI/키보드/dual-monitor | 부분(짐작) | aria-label·키보드 선택 매뉴얼 e2e(`views.spec.ts:35`). 한국어만, 영어 전환 증거 없음 |
| CW-1000 | 2615 | AI 제안 | Max/TD/Blender/ossia 대비 같은 예술 과제 비교 | 안 됨 | 코드·기록 못 찾음 |
| CW-1001 | 2632 | AI 제안 | AI 작품/급진 실험/해체 재구성 실제 시나리오 | 부분 | 앱 안 시나리오 e2e(PD-06). 실제 사용자 수용 시나리오 기록 없음 |
| CW-1002 | 2651 | AI 제안 | 장시간 실행/복구/리소스/공연 안전 | 부분 | `app/tools/soak.mjs`(화면 메모리 400초, CURRENT_STATE 11-07). 장시간 외부 프로그램 포함 시험 없음 |
| CW-1003 | 2678 | AI 제안 | 라이선스·GPL 범위/멀티 플랫폼/배포 | 부분 | `app/tools/notices.ts`, `package-windows.sh:48` THIRD_PARTY_NOTICES. GPL 범위 판정·mac 배포(`tools/package-mac.sh` 있음) 실제 확인 못 함 |
| CW-1004 | 2706 | AI 제안 | 매뉴얼/샘플 작품·정직한 feature label | 부분 | `app/manual-data.ts`·`manual-truth.test.ts`, 샘플 `app/fixtures` |
| CW-1005 | 2731 | AI 제안 | 기능 추가보다 실제 작품 기준 개선 우선 | 보류·범위 밖 | 계획 판단 — 코드 판정 불가 |
| CW-1100 | 2756 | AI 제안(선택 확장) | 구조 변형을 공연 제스처로 | 보류·범위 밖 | PD-15 후순위 |
| CW-1101 | 2776 | AI 제안(선택 확장) | 전시 무인 운영·센서·원격 복구 | 보류·범위 밖 | PD-15 후순위 |
| CW-1102 | 2796 | AI 제안(선택 확장) | 동시 공동 편집·퍼블리싱 "현재 후순위" | 보류·범위 밖 | 문서가 후순위로 둠 |
| CW-1103 | 2814 | AI 제안(선택 확장) | 서드파티 플러그인·전문 실행기 확장 | 보류·범위 밖 | 후순위 |
| CW-1104 | 2831 | AI 제안(선택 확장) | 개인 기술·Skill 버전 장기 보존 | 보류·범위 밖 | 후순위(Skill 판 고정은 PD-10에 일부) |
| CW-1105 | 2848 | 운영 규칙 | 후속 가설 채택 조건·과한 기능 증식 방지 | 보류·범위 밖 | 계획 규칙 |

### 상태별 개수 (A 14 + B 24 + C 102 = 140행, 스크립트로 셈)

| 상태 | 개수 |
|---|---|
| 구현됨 (첫 판·unit·앱 안 포함) | 51 |
| 부분 | 62 |
| 안 됨 | 9 |
| 어긋남 | 0 |
| 보류·범위 밖 | 12 |
| 실제 PC 필요(단독 판정) | 6 |

(겹쳐 표시한 칸 — "구현됨 / 실제 PC 필요", "부분 / 보류" 등 — 은 앞쪽 상태로 셈.)

## 가장 중요한 문제 (사용자 원문·승인된 결정 중 안 됨·부분, 심각한 순)

1. **PD-11-a / CW-901 — Issue #44·댓글 6600378614 "디자인 22장 보존·시각 전면 교체 확정"(승인, 358·2450·2453줄): 안 됨.** 시각 전면 교체는 미착수이고, 지금 외관은 Claude 임시 시안(DESIGN_SYSTEM_V1, `form-render.ts:8` "사용자 최종 확정 아님")이다. 22장 원본 PNG는 작업 브랜치에 없다. 사용자가 "PD 11번 들어가기 전에 멈춰"라고 했으니 보류 상태가 정당하지만, 승인된 요구로는 아직 열려 있다.
2. **PD-01-a — Issue #38 "Result 시간선 없음"(77·1003·2479·2556줄)이 11-08 사용자 확정 "결과 화면에 작품 시간 타임라인"(`DECISIONS_CURRENT.md:25`)으로 뒤집혔는데, 이 색인은 갱신되지 않았다. 새 요구(타임라인)도 아직 구현되지 않았다(`TASKS.md:23`).** 이 색인을 따라 읽는 에이전트는 옛 결정을 따르게 된다.
3. **PD-02-a / CW-702 — Issue #33 댓글 6557927113 "의미 있는 기능 묶음 최종 정정"(108·360·1049·2144줄): 부분.** `app/ai-groups.ts:4-9`에 고정 묶음 2개(파티클 움직임·FM 음색)만 있고, 주석 스스로 "Prototype … not a universal policy"라고 적었다. 네 프로그램 그물이나 세계수 작품에는 이 묶음이 없다.
4. **PD-11-b / CW-904 — Issue #45 "보기별 독립 pan/zoom"(359·2480·2555줄): 부분(짐작).** 구조 화면 viewport가 따로 있는 것(`structure.tsx:67`)만 확인했고, 결과 화면이 독립 pan/zoom을 갖는다는 증거는 찾지 못했다.
5. **PD-04-a — HANDOFF "CUT/TRAJ/FRAG/MAP/BIND 승인": 부분.** MAP(매체 사이 대응 규칙 고르기)이 PD-08의 남은 일로 남아 있다(`TASKS.md:37`). 함께 확인된 것: CW-108·403·404(실제 장치 지연·xrun)는 코드가 없고, 코드 주석이 사용자 PC 단계로 미뤘다고 밝혀 둔다(`shadow.ts:15`, `time.ts:18`).

참고(심각도 낮음, 운영 규칙): 이 색인과 MASTER_* 문서 6개는 `docs/master-execution-plan-20261106` 브랜치에만 있다. 작업 브랜치에서는 상대 링크가 깨진다(A2). DL-001~073을 하나씩 연결한 기록도 작업 브랜치 STATUS_REGISTRY에는 없다(A11).
