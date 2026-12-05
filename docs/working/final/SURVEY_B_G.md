# FINAL-COMPLETION 전수조사 — B. AI 창작 협업 · G. 창작 철학·표현 능력 (2026-11-26)

조사 기준: 브랜치 `claude/ui-r5` HEAD `d7d715f3`. 제품 코드·문서는 고치지 않았다(이 파일만 씀).
읽은 원문(READ-STAGE-01): FINAL_COMPLETION_DIRECTIVE.txt 전문 · SURVEY_COMMON.md · AGENTS.md·CLAUDE.md · PROJECT_VISION · OPEN_CREATIVE_SIMPLE_INTERACTION_PRINCIPLE · CREATIVE_TECHNOLOGY_RESEARCH_PHILOSOPHY · CONTINUOUS_CREATIVE_DESIGN_CHARTER_20261105 (모두 전문) → CORE_REMAINING_DEV_GUIDE_20261125 전문 · HANDOFF_20261126_0915 전문 · CODE_MODE_STATUS_20261125 전문 · AI_EXT_20261125(1~5절·묶음 1~11·정정 절) · AI_EXT_AIX2_PC_20261125 앞부분 · CM07 벤치 결과 요약 4개(pc-real-1·2-cmo·3·vm-3-fake) · DECISION_REQUESTS 11-25~11-26 절 · CORE_GUIDE_STATUS P1-05·P1-06 · USER_ACTION_QUEUE CM-T·AIX·42·46·48·14·70 줄 · CURRENT_STATE 맨 위 · ART_INTERPLAY 1~2절 · PR #121 설계 문서 목차·머리. Notion은 이 세션에 도구를 부르지 않음(총괄 요지만).

**이번에 직접 돌린 시험(증거 등급):**
- 단위(vitest) — loop 쪽 B·G 33파일 286개 통과 + 10파일 63개 통과(causal-intervention·blend-trace·cross-chain·cross-combine·law-transfer·principle-isolate/archive·map-elites·inverse·skill-reuse·port·ai-loop·ai-collab·ai-router·ai-graph-fit·ai-intent·ai-xbuild·ai-build·evidence-observer·ddsp·wek-learn·picture-contribution·library-transfer·cw601/607/506·pd08·pd10·ai-new-work·ai-recipes·branch·branch-compare·adopt·pd02-ai·merge·tools/knowledge-search·tools/semport-skill 등).
- **실제 엔진**(VM pd-serve Pd 0.56.5) — tools/semport·semport-dsp·pd-struct-explore·envelope-judge 4파일 23개 통과(건너뜀 0).
- 데스크톱 node(진짜 bpy `CW_BPY_PYTHON` + pd-serve) — `desktop/cm-*.test.cjs` 전부 + ai-mcp·ai-mcp-btx·ai-parallel·ai-models·pd-port-mcp: 185개 통과·실패 0.
- e2e(e2e-fake, Chrome) — code-mode-adopt·code-mode-candidates·code-mode-write·ai-knowledge-context·ai-collab·blend-trace 통과 · causal-recorded는 다른 조사 에이전트와 동시 부하 중 1회 실패 → 혼자 다시 돌려 통과(시간 기대 흔들림, 아래 결함 D2).
- 실 Windows·실모델·사람 경험: 이번에 하지 않음 — 표의 PC 등급은 기존 기록(evidence·cm-bench-results·AIX2) 인용.

---

## 1. 영역 요약

- **지금 실제로 되는 것:** 구독 Claude CLI + MCP로 Blender·Pd·TD·Max에 짓기/고치기가 되고(PC 실측), AI 제안은 같은 검사·관찰(실제로 돌려 본 사실)·부분 채택·실행 취소 한 칸 길을 탄다. Code Mode(broker·격리 worker·후보·채택·Blender run 트랜잭션·lock)는 진짜 bpy·진짜 Pd 등급까지 통과했고, 실모델 복합 과제에서 토큰 −64~66%·왕복 −62~64%를 한 번씩 재었다. G 쪽은 결과 → 원인 사슬(르네트↔내장 Blender, 진짜 bpy), 개입 실험(빼기·고정·상태 지우기), 원리 지도·최소 원리 잘라 내기·세 프로그램 조각 결합·식 규칙만 다른 매체로·Max→Pd 의미 이식(실 Max 9 대조 포함)·Pd↔앱 안 Blender 고리·Skill 재사용·조건/반례 달린 지식 검색이 코드와 시험으로 있다.
- **가장 큰 구멍 1 — Code Mode가 제품에서 꺼져 있다.** 켜는 길이 환경변수(`CW_CODE_MODE=hybrid-preview`, 쓰기는 `CW_CODE_MODE_WRITE=1`)뿐이고 CM-08(기본값 전환)이 BLOCKED, 실모델 표본은 칸마다 1회, 단순 과제 C+는 여전히 A보다 무겁고, 검색·설명 0회 목표는 FAIL. 작품 후보 부분 채택은 '새 기능'으로 GPT 결정 대기.
- **구멍 2 — "예상 못한 표현의 발견" 도구가 제품 밖에 있다.** 구조 MAP-Elites(`qdSearch`)·Pd 구조 탐색·개입→최소 원리→재조합(SEMPORT-07·08)은 `app/tools/` 시험 도구일 뿐, 사람·제품 AI가 부를 길(MCP 도구·화면)이 없고 성질 축이 소리 두 개뿐이며 앱 Closure와도 안 이어졌다. 외부 앱 개입 실험은 `EXTERNAL_INTERVENTIONS_ENABLED=false`.
- **구멍 3 — AI의 "전체 작품 이해"와 경계 넘는 원인 추적이 반쪽이다.** 첫 짓기는 60,000자 상한(둘레 요약), MCP `app_read_work`는 150,000자에서 **표시 없이 잘림**(결함 D1). 원인 사슬은 르네트↔내장 Blender까지만, TD·Max·Pd·Live 경계를 넘는 사슬은 없다. 창작 가치 비교(CW-1000·창작자 5명·혁신 문턱)는 전혀 재지 않았다.

---

## 2. 항목표

판정: 완료·검증됨 / 구현 완료·검증 필요 / 부분 구현 / 결함 있음 / 미구현 / 사용자 결정·실기기 필요 / 차세대.
증거 등급: 단위 · 가짜 연결 · 실제 엔진(VM bpy·pd-serve·Electron) · 실제 Windows(PC) · 실제 사용자 경험.

### B. AI 창작 협업

| ID | 항목 | 원천 | 판정 | 근거(코드·시험·증거) | 증거 등급 | 남은 일 | 크기 | 의존 |
|---|---|---|---|---|---|---|---|---|
| B01 | MCP·CLI·Code Mode·스킬 최적 조합(Adaptive Context·Router) | 지시 4-B · CORE P1-05 · CODE_MODE_OPTIMIZATION · CMO-3/4 | 부분 구현 | `desktop/cm-context.cjs buildContext`·`cm-context-contract.cjs`·Router `recommendRoute`(cm-route.cjs) · cm-context 14·cm-opt-router 10 통과(이번 실행) · PC 3차 H arm: 단순 B01·B02·B09 = A 효율(+0.1~5.4%), M01에서 모델이 추천 무시(사용자 "그대로 두기") | 단위·실제 엔진·실제 Windows(실모델 n=1) | 표본 n≥3 재측정 · 검색·설명 0회 목표 재측정 · 앱 안 AI가 상황별로 **스킬**을 고르는 길 없음(B24) | M | PC 구독 상한·사용자 |
| B02 | Code Mode broker·registry·journal·공통 정책(CM-01) | CODE_MODE_HYBRID · STATUS | 완료·검증됨 | `cm-broker/registry/journal/policy/contract.cjs` · 직접 MCP 길과 같은 `checkCall` · cm-broker 8 통과 | 단위·가짜 연결·실제 엔진(Pd) | — (계약 1.0.0 고정) | — | — |
| B03 | 격리 worker·façade(CM-02, CM-T04 격리 틈) | STATUS CM-02 · 요청표 CM-T04·T05 | 구현 완료·검증 필요 | `cm-sandbox*.cjs`(QuickJS + `--permission` + 빈 env + Linux `unshare -rn`) · `cm-facade.cjs` · cm-sandbox 공격 시험 통과 | 단위·실제 엔진(VM Linux) | **Windows 격리(namespace 없음) 확인** · 배포본에 QuickJS 있는지 | S | PC(CM-T05) |
| B04 | Code Mode 쓰기·후보·사람 채택·Ctrl+Z 한 칸(CM-03·06·CMO-CAND·BTX) | STATUS · 11-25 18:18 결정 1·2 · 11-26 06:04 | 구현 완료·검증 필요 | `cm-write*.cjs`·`cm-create.cjs`·`cm-candidates.cjs`·`cm-run-tx.cjs`·`cm-adopt-main.cjs`·`app/src/app/cm-adopt-card.tsx` · cm-write 13·cm-create 10·cm-blender-tx 10·cm-candidates 통과 · e2e code-mode-write/adopt/candidates 통과(이번) | 실제 엔진(bpy·pd-serve)·가짜 연결(화면) | 실모델+실앱으로 채택까지 한 바퀴(하네스는 채택 안 함) · Windows Electron · **기본 꺼짐이라 사용자가 못 씀**(B08) | M | PC·B08 |
| B05 | TD·Max Code Mode 어댑터·기본 허락 전수(CM-04·CMO-CAPS) | STATUS · 11-25 18:18 결정 3 | 부분 구현 | `cm-adapters.cjs`(pd.engine.* 9 + port_preview/apply) · cm-caps 8 · PC 실 Max 5002 읽기·쓰기·되돌리기 6/6(벤치 에이전트 패치) | 가짜 연결(TD·Max)·실제 Windows(Max 벤치만) | **TD 실앱 broker 길 0회**(M02 blocked — TD 허브 미구현) · 실 Max·TD readback | M | PC(CM-T06) |
| B06 | lock·revision·reconcile·handle(CM-05) | STATUS CM-05 | 부분 구현 | `cm-lock.cjs`·`cm-route.cjs`·`cm-reconcile.cjs` · cm-route 18 통과 | 실제 엔진(Pd·bpy) | **TD·Max 허브 읽기 지문 미연결 → revision-unknown 경고만**(사람이 TD/Max에서 고친 것을 stale로 못 잡음) · 앱 안 Pd broker 길 revision | M | PC(CM-T07) |
| B07 | 실모델 성능(CM-07·CMO-9) | CM07_BENCH · cm-bench-results 4판 | 부분 구현 | 1차 FAIL(단순 과제 B·C 모두 A보다 −26~−177%) → 2차 C+ M03 토큰 −66.3%·왕복 −62.5%·시간 −57.9% PASS · 3차 실 Max M01 C+ 토큰 −64.6%·왕복 −63.6%·시간 −88.5% PASS · 단순 C+ 여전히 FAIL(−7~−41%) · 검색·설명 중앙값 2 FAIL · B+ 성공률 0.75 | 실제 Windows(실모델) — 칸마다 **n=1** | 같은 과제 n≥3·cold/warm 구분 · TD 포함 복합 과제(M02) · H가 복합에서 추천을 따르게 할지 여부는 결정됨(따르지 않아도 됨) | M | PC 구독 |
| B08 | Code Mode 기본값 전환(CM-08) | STATUS CM-08 | 사용자 결정·실기기 필요 | `codeModeOn(env)` = 환경변수뿐(`cm-facade.cjs:175`) · 화면 설정 없음 | — | 근거(B07 n≥3) 모은 뒤 사용자에게 "H(하이브리드) 기본 켬"을 권장안 하나로 물음 | S | 사용자 |
| B09 | Code Mode 작품 후보 안 그래프·시퀀서·Pd 따로 채택 | 11-26 09:2x 답 2 | 사용자 결정·실기기 필요 | 지금 '작품' 한 몫(cm-candidates) | — | GPT 설계 받은 뒤 구현(그 전 만들지 않음) | M | 사용자·GPT |
| B10 | AI가 전체 작품 구조·매체 관계 이해 | CORE P1-05 · Notion "AI 전체 구조+외부 상태 읽기(부분, 60,000자)" | 결함 있음 | `loop/ai-graph-fit.ts`(60,000자 넘으면 둘레 n단계 전문 + 나머지 요약, `omitted.note`) · `loop/ai-world.ts describeWorld`(외부 앱 받은 값) · **`app/ai-live-work.ts:62` app_read_work = JSON.stringify(...).slice(0, 150_000) — 잘림 표시 없음·깨진 JSON**(D1) · 식 노드 150개 15/15(AI-R4-01 PC) | 단위·실제 Windows(150노드) | D1 고침(같은 둘레 요약 규칙 또는 handle/범위 읽기) · 큰 작품·실외부 상태로 재측정 | S(고침)·M(재측정) | PC |
| B11 | 사진·영상·음원·프로젝트 첨부 이해 | #111 · AI-ATTACH-01 · CORE P1-05 | 구현 완료·검증 필요 | `desktop/ai-attach.cjs` · `loop/ref-analyze*.ts` | 단위·가짜 연결 | 새 설치본 첫 짓기(요청표 70) · 음원 단독 분석 길 확인 · .toe 파일 불가(정직 표시) | S | 사용자(70) |
| B12 | 실제 전문 프로그램 안에 복잡·정교한 구조 생성 | 지시 4-B · CORE P1-05 | 부분 구현 | PC: Max 공명 패치·TD 2개 지음·Blender 고침(CS PC 실측) · `ai-xbuild.ts` · INTERPLAY-01은 **스크립트(build_*.py/ts)로 지음 — 제품 AI가 지은 것 아님** | 실제 Windows | 제품 AI로 INTERPLAY 수준(4앱 고리) 한 작품을 처음부터 짓기 → 막힘 기록 · 품질 판정 기준 없음(사람 판단) | L | PC·실모델·사람 |
| B13 | 여러 매체 동시 창작(앱별 병렬 AI) | SPEED-PAR-01 · AI-EXT 묶음 10 | 구현 완료·검증 필요 | `desktop/ai-parallel.cjs`(앱마다 부름 하나, 같은 신호 이름 계약 ASSUMPTION SPEED-PAR-CONTRACT) · ai-parallel 시험 통과 | 단위·실제 Windows(일부) | 병렬로 지은 TD·Max까지 같은 신호가 실제로 닿는지(교차 관계) 재기 | M | PC(실 TD·Max) |
| B14 | 기존 작품 부분 수정·결과 비교·채택 | CORE P1-05 · 지시 4-B | 구현 완료·검증 필요 | `loop/ai-collab.ts`(항목별 제안·값 고쳐 채택) · `ai-invent.ts`(묶음 부분 채택·invented/corrected 표시) · `branch-compare.ts`·`adopt-*.ts` · e2e ai-collab 통과 | 단위·가짜 연결 | **실제 AI로** 부분 채택(요청표 46) · 조수정에서 '장 III 더 거칠게'(요청표 81⑤ — 작품 수정 아님, 열기·시험만) | S | 사용자(46) |
| B15 | AI가 결과를 평가하고 반복 개선 | CORE P1-05 · CW-704·706·707 · PK-12 | 부분 구현 | `ai-plan.ts planWithRepair`(최대 5회) · `ai-observe.ts`·`ai-code-observe.ts`·`evidence-observer.ts`·`ai-intent.ts`(기술 사실만, 취향 점수 없음) · PK-12 20/20 실모델 | 단위·실제 Windows(PK-12) | 결과 **화면(그림)**을 AI가 보고 고치는 길 PC 확인 · 한 요청 밖 반복은 사람 누름 | M | PC |
| B16 | AI 작업 상태 기록·Undo | 지시 4-B · 11-26 06:04 · UNDO-WHY-01 | 구현 완료·검증 필요 | `ai-run-log.ts`(run manifest) · cm-journal · 직접 MCP 부름 체크포인트(`ai-mcp-btx.test.cjs` 진짜 bpy 11/11) · `desktop/ai-mcp-undo.cjs`(거절·일부 이유를 카드에) | 실제 엔진(bpy) | Windows·실모델 확인 · **AI 짓기 카드 되돌리기를 Ctrl+Z 묶음(UNDO-GROUP)으로**(CORE_GUIDE 4 남은 일 — F와 겹침) · 바깥 앱 자체 Undo 통합(결정) | M | PC·F 영역 |
| B17 | 사람·AI 편집 충돌·유실 방지 | CORE P1-05 | 구현 완료·검증 필요 | AI-BLEND-KEEP-01 · LANE-TOUCH-REST · 사이드카 CAS · CM-05 사람 편집 → stale 거절 | 실제 엔진 | 짓는 도중 사이드카가 죽으면 그때까지의 MCP 고침 잃음(PK18-KEEP-MIDBUILD = 새 기능 결정) · PK-18 T1~T6 실기기 | M | 사용자·PC |
| B18 | 모델 역할별 라우팅(Claude·Codex·Ollama·Laya) | AI-MODELS-02 · AI-ROUTER-01 · CORE P1-05 | 부분 구현 | `desktop/ai-models.cjs`(역할 5개, 실제로 찾은 것만 '설치됨') · `loop/ai-router.ts`(규칙 라우터/Laya) · PC: Claude 4/4·Codex 4/4 · Laya /classify 80 ms | 단위·실제 Windows | 규칙 라우터 vs 실제 Laya 정확도(요청표 48) · 평가 문장 20~40줄(요청표 42 — 지금 묶음 95%가 Claude가 쓴 것) | S | 사용자(42·48) |
| B19 | 지식(원리·도구·이식 규칙)을 AI 문맥에 — 판·조건·반례 | AI-EXT 묶음 10·11·정정 6 | 완료·검증됨 | `loop/knowledge-search.ts`·`app/ai-knowledge.ts`(판은 관측한 것만, 미확인이면 '지금 판 미확인') · tools/knowledge-search 5 · e2e ai-knowledge-context 2 통과(이번) | 단위·가짜 연결 | port_rules는 앱 문맥에 없음(파일 못 읽음) · **Pd 엔진 판 관측 자리 없음** · 실모델이 이 줄을 어떻게 쓰는지 미측정 | S | — |
| B20 | Max→Pd 의미 이식 + Pd MCP 도구(SEMPORT-01~04, AIX-2) | AI_EXT 묶음 1~4 · 정정 1~4 · AIX2 | 완료·검증됨 | `integrations/pd-port/maxpat2pd.py`(fan_out·semantic·semantic_rules·delay_lines·ports) · `objects.json port_rules` 8 · `desktop/pd-mcp-server.cjs pd_port_maxpat` · semport·semport-dsp·pd-port-mcp 통과(이번) · 실 Max 9: event-order·feedback-delay 같음, envelope 재판정 −0.47표본 통과 | 실제 엔진·실제 Windows(Max 9 녹음 1회) | delay-scopes·delay-scopes-sig 실 Max 재녹음(반복·48 kHz·벡터 크기 기록) · 최상위 inlet/poly~/abstraction 바깥 문맥·tapout~ 지연 입력 [p] 출처(남은 제약) | S | PC |
| B21 | 옮긴 Pd 원리 → 앱 안 Blender → 3D 값이 Pd로(SEMPORT-05) | AI_EXT 묶음 5·정정 5 | 완료·검증됨 | `e2e/semport-blend-real.spec.ts`(Electron 45 + bpy 5.3 + Pd wasm, 사건별 결정적 구간) · `BlendLink.feedEvaluated` | 실제 엔진(VM Electron) | Windows Electron·실제 오디오 장치 | S | PC |
| B22 | 앱 화면에서 의미 계약 보이고 이식(AIX-1) | AIX-1 · 정정 1 | 구현 완료·검증 필요 | `app/src/app/pd-port-box.tsx` · `desktop/pd-main.cjs cw:pd-port-maxpat` · e2e semport-port-ui-real | 실제 엔진(VM Electron) | ASSUMPTION AIX1-PY: Windows 배포본 내장 Blender Python으로 변환기가 도는지 | S | PC |
| B23 | 두 길이 한 입력을 몰 때 알림(AIX-3) · Skill Pd 원천 역할(AIX-4) | AIX-3·4 | 구현 완료·검증 필요 | `graphDrivenInputs` · `skill.ts` RoleSpec `pd` · semport-skill 통과(이번) | 단위·실제 엔진 | PC 화면 확인 | S | PC |
| B24 | 앱 안 AI가 등록된 사용자 도구(Skill)·스킬을 상황별로 고르고 쓰기 | CORE P1-05 "MCP·CLI·스킬 적재적소" · CORE_GUIDE_STATUS | 미구현 | `ai-mcp-app.cjs` 도구 4개(read·apply·recipe·music)에 Skill 도구 없음 · 스킬(.claude/skills)은 개발 에이전트용 | — | 사람이 등록한 Skill을 MCP 도구(찾기·쓰기 = 기존 instantiate·검사·실행 취소 한 칸)로 — 새 표면이면 FIX-OR-FEATURE 질문 | M | 사용자(방식) |
| B25 | 실시간 경로의 AI 의존 없음 | PROJECT_VISION 6 | 완료·검증됨 | AI는 계획·후보만, 실시간 경로(노브·잇기·오디오)는 앱 엔진 · Router는 realtime → engine | 단위 | — | — | — |

### G. 창작 철학·표현 능력

| ID | 항목 | 원천 | 판정 | 근거 | 증거 등급 | 남은 일 | 크기 | 의존 |
|---|---|---|---|---|---|---|---|---|
| G01 | 결과에서 실제 생성 구조 추적(르네트↔내장 Blender) | PROJECT_VISION 4 · CORE P1-06 · TRACE-01·CHAIN-01·PK-06 | 완료·검증됨 | `loop/blend-trace.ts`(줄마다 structure/측정/추정 등급) · `cross-chain.ts`(70/70) · `picture-contribution.ts` · `audio-selection.ts` · e2e blend-trace·pick-structure-trace | 실제 엔진(bpy) | PC 실제 뷰포트 클릭(PK-06) | S | PC |
| G02 | 경계 넘는 원인 사슬(TD·Max·Pd·Live 포함) | Notion 혁신 문턱 "경계 넘는 원인 추적" · CORE_GUIDE_STATUS | 미구현 | CHAIN-01은 르네트↔내장 Blender↔르네트만 · TD·Max·Live는 "범위 밖으로 남음" | — | Pd(앱 안 wasm·pd-serve는 개입 가능) → 3D·TD 받은 값 기록으로 사슬 확장 · TD·Max는 받은 값 관찰 등급으로 | L | G03·PC |
| G03 | 개입 실험으로 인과(빼기·고정·값·상태 지우기·사건 빼기) | PK-14 · 연구 보고서 7.5 | 완료·검증됨(앱 그래프) | `loop/causal-intervention.ts`(복제본·궤적 재생 기준 대비) · e2e causal-recorded(혼자 통과) | 단위·가짜 연결 | 외부 앱 개입: `causal-external.ts EXTERNAL_INTERVENTIONS_ENABLED=false`(PK-18 T1~T6 + 사용자 켜기 결정) | M | 사용자·PC |
| G04 | 원리·규칙·신호·구조 추출(원리 지도·최소 원리 잘라 내기·Max 되먹임) | PRINCIPLE-MAP-01 · ISOLATE-01 · MAX-FEEDBACK-01 · PK-15 | 구현 완료·검증 필요 | `principle-map.ts`(141/141)·`principle-isolate.ts`(진짜 bpy 차 0)·`maxpat-rule.ts`·`max-feedback.ts`·`gn-rule.ts` · principle-isolate·archive 통과(이번) | 단위·실제 엔진(bpy) | **사람이 만든 실제 복잡한 작품**으로 재기 · Max 쪽 실행 대조(PC) · TD 추출 없음(.toe 닫힘 — 이어진 TD 스냅숏만) | M | PC |
| G05 | 추출 구조 수정·결합·재조합 | COMBINE-01 · CUT-01 · FRAG-01 · PD-04·05 | 완료·검증됨 | `cross-combine.ts`(단위 검사, 모르면 '모름' 표시)·`principle-split.ts`·`closure.ts`·`cut.ts`·`fragment.ts`·`external-fragment.ts` · 시험 통과(이번) | 단위 | 결합 전용 화면은 필요하면 FIX-OR-FEATURE | — | — |
| G06 | 다른 작품·다른 매체·다른 엔진으로 이식 | PK-10 · LAW-TRANSFER-01 · PRINCIPLE-EXPORT-01 · PHYS-TO-MAX-01 · SEMPORT | 구현 완료·검증 필요 | `port-plan/run/compare/map/state.ts`·`law-transfer.ts`(실제/재구성/추정 표)·`principle-export.ts`(Max는 RECONSTRUCTED)·`phys-to-max.ts` · B20·B21 | 단위·실제 엔진·실제 Windows(Max 일부) | 지은 Max 패치를 실 Max에서 열어 수열 대조 · '단순 복제가 아님' 판정 기준(CW-1000) | M | PC·사용자 |
| G07 | 값 공간 MAP-Elites(음악 파라미터, 취향 점수 없음) | MAP-ELITES-01 · AI-MODELS-20261108 | 완료·검증됨 | `loop/map-elites.ts mapElites·randomSearch` · 화면 `app/ai-router-panel.tsx` · map-elites 시험 통과 | 단위 | 작은 예산에서 이득 없음(20.1 대 18.7)을 화면이 정직하게 보이는지 확인 | S | — |
| G08 | **구조**(연결·상태 규칙) 탐색 — 예상 못한 표현 | AI-EXT 지시 5절 실험 B · SEMPORT-07 · 정정 7 | 부분 구현 | `map-elites.ts qdSearch<G>` + `app/tools/pd-struct-explore.ts`(진짜 Pd · PCM 지문 재현 · 진짜 무음 보존) · 48회×시드3: 구조 무작위 12.0칸·8.7규칙 > 구조 ME 9.3·7.0 > 파라미터만 10.0·1 | 실제 엔진 | **제품 안 길 없음**(tools 전용 — 앱·Pd MCP·Code Mode 어디에도 안 붙음) · 성질 축 소리 둘뿐(다매체·구조 축 없음) · 예산 늘린 비교 | M | (화면이면) 사용자 |
| G09 | 포착 → 개입 → 최소 원리 → 다른 원천에 재조합 | AI-EXT 실험 C · SEMPORT-08 | 부분 구현 | `pd-struct-explore.ts intervene·interventions·extractPrinciple·transplant` · lop~ 계수 잘림을 개입이 찾음 · 새 원천 일반화 '유지 안 됨' 그대로 기록 | 실제 엔진 | 앱 그래프 쪽 같은 흐름(causal-intervention + principle-isolate + closure 잇기) 없음 · 뽑은 원리가 Closure/Skill로 남지 않음(Pd 단 목록뿐) | M~L | — |
| G10 | 원리 수준 자유 실험(법칙이 다른 후보) | CW-802 | 구현 완료·검증 필요 | `loop/law-variants.ts`(값 1 + 법칙 3 · 점수 없음 · 실패 후보도 남김) · App.tsx에서 씀 | 단위 | 사람 실사용 확인 | S | 사용자(14) |
| G11 | 관찰 곡선 → 생성 원리 역발명 후보 | CW-508 · DOMINO-005 | 구현 완료·검증 필요 | `inverse.ts`(기준선·겹친 사인·입자 정렬도 3원리)·`invent.ts`(실제 노드로, '후보' 표시) | 단위 | 후보 원리 종류가 코드에 고정된 3개 — 새 원리(사람·AI가 정의)를 더하는 열린 자리 필요한지 검토(OPEN-CREATIVE 5) | M | — |
| G12 | 직접·규칙·자율 생성의 결합 | 지시 4-G · PROJECT_VISION 창작 방식 1·2 | 부분 구현 | 직접: 모든 편집 명령·실행 취소 · 규칙: 식·WASM·JS-BOX·GN · 자율: `ext-random.ts`(실제 구조로 무작위 그물)·`sim-live.ts`·`wek-learn.ts`(배운 대응)·`ai-invent.ts` · 각각 시험 통과 | 단위·실제 엔진 | 세 방식을 **한 작품 안에서 오가는** 실제 사용 한 바퀴(UAT) — 지금은 기능별 증거뿐 | M | 사용자(14) |
| G13 | 매체 비종속(소리↔3D↔그림↔TD, 순서 강제 없음) | PROJECT_VISION · AGENTS 최우선 | 구현 완료·검증 필요 | Pd↔앱 안 Blender 양방향(B21) · INTERPLAY 4앱 고리(VM 진짜 종단 + PC TD) · `expr-voice/picture.ts` · `mesh*.ts` | 실제 엔진·실제 Windows(일부) | Live 연결은 사용자 "나중에"(11-25 13:42) · TD→3D 값 PC 읽기 | M | PC |
| G14 | 시연 → 재사용 도구(Skill), 사람만 등록 | CW-605·606 · DL-058·060 · SEMPORT-06 | 완료·검증됨 | `skill.ts`(macro/tool 구별 · 역할 · 격리 시험) · skill-reuse·semport-skill 통과(이번) | 단위·가짜 연결 | — | — | — |
| G15 | 생성 원리가 실제 코드/그래프로 남았음을 제3자 검증 | CW-607 | 완료·검증됨 | `generation-proof.ts` · cw607 시험 통과 | 단위 | — | — | — |
| G16 | 소리 → 하모닉+잡음 구조로 뜯기(DDSP, 학습 없음) | DDSP-01 | 구현 완료·검증 필요 | `ddsp.ts`(YIN f0) · ddsp 시험 통과 | 단위 | 실제 녹음 재료로 품질 확인(사람 청음) | S | 사용자 |
| G17 | 앱 안 Pd 글(FUDI)로 하위 패치 짓기 | 11-26 09:15 질문 5 | 미구현 | 지금은 미지원으로 정직하게 보임 | — | 새 기능 — 기록만(묻지 않은 것) | M | 사용자 |
| G18 | Creative Exploration Engine(CE-01 · PR #121 Draft 문서만) | 지시 3 "창작 탐색 시스템" · PR #121 | 사용자 결정·실기기 필요 | 문서 15장·AC 14 · 구현 없음 · CM-06이 Candidate·seed·lineage 모양만 맞춤 | — | 이미 있는 조각(G07~G11·branch·cm-create seed)으로 CE-01 AC 14개를 대조해 **겹친 것/빈 것** 표 → 빈 것 중 기존 목표에 직접 닿는 것만 완성 범위로, 나머지 차세대(사용자 확인) | M | 사용자 |
| G19 | 창작 가치 비교(기존 도구 개별 사용 대비) | PROJECT_VISION 성공 판정 · Notion "기존 방식 비교"·"창작자 검증 5명"·"혁신 문턱" · CW-1000 · 지시 9-6 | 미구현 | 비교 측정 하네스·기록 없음(CM07은 AI 효율 비교이지 창작 가치 비교 아님) | — | 같은 과제(착상→첫 결과→발견→원리→해체→이식→직접 수정)를 기존 도구 조합과 단계·시간·막힘으로 재는 절차 + 사람 한 바퀴 | L | 사용자(창작자) |
| G20 | 정직한 추출(실제/재구성/추정·완전/부분 구분) | PROJECT_VISION 4 · AGENTS | 완료·검증됨 | 등급 낱말이 blend-trace·law-transfer·maxpat-rule·principle-export·semantic 계약(exact/conditional/approximate/unsupported)·knowledge-search에 일관 · 의미 계약 '전체 = 가장 약한 것' | 단위·실제 엔진 | 등급 낱말 두 계통(구조/측정/추정 vs exact/conditional/…)을 사용자 화면에서 같은 말로 보이는지 점검 | S | — |

---

## 3. 결함 목록

- **D1 `app_read_work`가 큰 작품에서 표시 없이 잘린 JSON을 준다.** `app/src/app/ai-live-work.ts:52,62` — `JSON.stringify({...describeGraph, sequencer}).slice(0, 150_000)`. 잘렸다는 표시·요약이 없어 AI가 깨진 JSON(또는 일부 노드가 없는 그림)을 전체라고 믿을 수 있다(정직한 추출·'지어내지 않음' 위반 위험). 첫 짓기 쪽(`ai-graph-fit.ts`)은 60,000자 넘으면 둘레 전문 + 나머지 요약 + `omitted.note`로 정직하게 처리 — MCP 읽기 길만 빠짐. 재현(제안 · 이번에 실행 안 함, 코드 읽기로 확인): 노드 수백 개·식 긴 작품에서 MCP `app_read_work` → 답 길이 150000·`JSON.parse` 실패. 고침 방향(코드로 해결 후보): ai-graph-fit 규칙 재사용 또는 CM-05 run handle 범위 읽기.
- **D2 e2e `causal-recorded.spec.ts`가 동시 부하에서 1회 실패, 혼자 다시 돌리면 통과(48.7 s).** 다른 조사 에이전트들과 같은 VM에서 동시에 돌던 때. 기존 기록의 cm-route·i119-chain·sched-worklet 부하 흔들림과 같은 결일 가능성 — 시간 상한 또는 기록 바퀴 수에 기대는지 원인 확인 필요(기준을 낮추지 말 것).
- **D3 기록 불일치(문서):** USER_ACTION_QUEUE `AIX-2`는 '대기'인데 실 Max 9 대조(event-order·feedback-delay 같음, envelope 재판정 통과)가 AI_EXT_AIX2_PC에 있음 — 남은 것은 delay-scopes·delay-scopes-sig 재녹음뿐으로 고쳐 적어야 함. `CM-T05`도 '열림'인데 PC 실모델 벤치 3판은 돌았음 — 그것이 Windows **격리 worker**를 거쳤는지 기록이 불분명(확인 거리).
- **D4 TD·Max revision 지문 미연결**(CM-05 남은 것) — 사람이 TD/Max에서 직접 고친 뒤 Code Mode run이 쓰면 stale로 못 잡고 경고만. 사람 편집 보호(원본·되돌리기)의 구멍.
- **D5 Code Mode 기능군이 제품에서 닿을 수 없다** — 환경변수로만 켜짐(B08). 결함이라기보다 결정 대기지만, 그동안 BTX·후보 층·채택 카드 등 검증된 기능이 사용자 경험 등급 증거를 전혀 못 얻는다.
- **D6 구조 탐색 이득 미입증** — 같은 예산에서 구조 MAP-Elites < 구조 무작위(9.3 vs 12.0칸). 결함 아님(진 결과 그대로 기록됨). 기본 탐색기를 ME로 고정하면 안 된다는 근거.
- **D7 (남은 제약, AI_EXT 정정)** 변환기: 최상위 캔버스 inlet·poly~/abstraction 바깥 문맥은 안쪽 이웃 규칙 · tapout~ 지연 시간 입력 신호 판정이 [p] 출처를 안 봄.

---

## 4. 바로 개발할 일 순위 10

| 순위 | 일 | 왜(창작 가능성·철학) | 핵심 파일 겹침 |
|---|---|---|---|
| 1 | D1 고침: `app_read_work` 정직한 잘림(둘레 요약 또는 handle 범위 읽기) | AI가 큰 작품 전체 구조를 *안다고 착각*하지 않게 — 정직한 추출·AI 전체 구조 이해의 바닥 | `app/ai-live-work.ts`(작음) |
| 2 | 구조 탐색(qdSearch + Pd 구조 바꾸기 + 개입/최소 원리)을 Pd MCP 도구·Code Mode capability(`pd.engine.explore`, read + 후보)로 제품에 노출 | '예상 못한 표현 발견'이 시험 폴더에 갇혀 있음 — AI·사람이 같은 길로 쓰게(화면은 FIX-OR-FEATURE 질문) | `desktop/pd-mcp-server.cjs`·**`cm-adapters.cjs`(Code Mode 핵심 — 한 작업자만)** |
| 3 | TD·Max 허브 읽기 지문 → CM-05 revision 연결(D4) | 사람이 바깥 앱에서 직접 고친 것을 AI가 덮지 않게 — 직접 편집 자유·원본 보호 | **`cm-route.cjs`·`cm-reconcile.cjs`·`cm-broker.cjs`(핵심)** · 허브 |
| 4 | 구조 탐색 성질 축을 다매체로(3D 면적·그림 밝기·상태 수) + 예산 늘린 비교 | 매체 동등 — 지금 소리 두 축만이라 '음악 중심' 렌즈 | `app/tools/pd-struct-explore.ts`·`loop/map-elites.ts` |
| 5 | 앱 그래프 쪽 포착 → 개입 → 최소 원리 → Closure/Skill 잇기(SEMPORT-08의 앱판) | 원리 추출이 '단 목록'에서 다시 쓸 수 있는 편집 가능한 조각으로 | `loop/causal-intervention.ts`(큰 파일 상한 근처)·`principle-isolate.ts`·`closure.ts` |
| 6 | 경계 넘는 원인 사슬을 Pd(앱 안·pd-serve) → 3D/TD 받은 값까지(CHAIN-01 확장) | Notion 혁신 문턱 "경계 넘는 원인 추적" — 단순 통합을 넘는 가치의 핵심 | `loop/cross-chain.ts`·`blend-trace.ts` |
| 7 | 이식 규칙(port_rules)·Pd 엔진 판 관측을 앱 AI 문맥에(B19 남은 것) | 과거 실패·조건을 다음 작품 재료로 — 판이 다르면 '다시 잴 것' 정직 표시 | `loop/knowledge-search.ts`·`app/ai-knowledge.ts`·`desktop/pd-main.cjs` |
| 8 | 등록된 사용자 Skill을 앱 안 AI가 찾고 쓰는 MCP 도구(B24 — 방식은 질문 먼저) | 사용자가 축적한 자기 도구가 AI 협업의 재료가 됨(Self-Evolving Workstation) | `desktop/ai-mcp-app.cjs`·`loop/skill.ts`·cm-policy |
| 9 | Code Mode 실모델 재벤치 n≥3(B01·B02·B09·M01·M03 · H 포함, 구독 상한 안) → CM-08 권장안 하나로 질문 | 기본값 결정의 근거가 칸마다 1회뿐 — 결정 없이는 B04 기능이 사용자에게 안 감 | 하네스 `tools/cm-bench*`(제품 무변경) |
| 10 | AI 짓기 카드 되돌리기를 UNDO-GROUP Ctrl+Z 한 칸에(B16) | AI와 사람 편집이 같은 Undo 하나로 — F 영역과 함께 | `app/App.tsx`(상한 288바이트 남음 — 자기 파일로) · undo-group · **F 영역 작업자와 겹침** |

---

## 5. 차세대로 분리할 것

- CE-01 Creative Exploration Engine의 독립 화면·세션 흐름 전체(PR #121) — 기존 조각과 대조 후 남는 부분(사용자 확인 전까지).
- 구조 탐색·개입 결과를 보는 **새 화면/패널**(필요해지면 FIX-OR-FEATURE로 묻기, 기본은 기존 MAP-Elites 화면·AI 카드 재사용).
- 앱 안 Pd FUDI로 하위 패치 짓기(G17 — 새 기능).
- 새 모델 설치·fine-tuning·RL·GPU 클라우드(AI-EXT 원문이 '하지 않음'으로 둠 · 병목 증거 없음).
- 라우터 추천을 강제하는 방식(도구 노출 줄이기) — 사용자가 "그대로 두기"로 정함.
- 짓는 도중 사이드카가 죽었을 때 MCP 고침 되살리기(PK18-KEEP-MIDBUILD — 새 기능 결정 대기).

## 6. 사용자만 할 수 있는 것(USER_ACTION_QUEUE 후보)

- **CM-08 Code Mode 기본값**(H 하이브리드 켤지) — 순위 9의 재벤치 뒤 권장안 하나로.
- **B09 작품 후보 부분 채택** 설계(GPT 상의 — 이미 '새 기능'으로 답함, 대기).
- **외부 앱 개입 실험 켜기**(`EXTERNAL_INTERVENTIONS_ENABLED`) — PK-18 T1~T6 실기기 뒤.
- **PR #121 CE-01 범위** — 완성 범위에 넣을 부분 확인.
- **B24 Skill을 AI 도구로** — 코드로/기능으로(FIX-OR-FEATURE-01).
- PC 실기기: CM-T05(Windows 격리 worker — 기록 확인 포함, D3) · CM-T06(TD·Max broker 길) · CM-T07(lock·취소 실앱) · AIX-2 남은 delay-scopes·delay-scopes-sig 실 Max 재녹음 · AIX1-PY(배포본 Python) · 병렬 지은 TD·Max 교차 관계(B13).
- 자료·체험: 요청표 42(라우터 평가 문장) · 46(실제 AI로 부분 채택) · 48(Laya vs 규칙 라우터) · 70(첨부 첫 짓기) · 14(UAT — 직접·규칙·자율을 한 작품에서 오가기, AI 없이 한 작품) · 창작 가치 비교·창작자 5명(G19) · 사람 청음(DDSP·이식 소리).
- 기록 고침(총괄 몫, D3): USER_ACTION_QUEUE AIX-2·CM-T05 상태 줄.

---
- Implemented by: 없음(조사만) · Verified with: 위 '직접 돌린 시험' · Reviewed by: 없음(Codex 독립 검토 안 함)
- Philosophy fit: 조사 판정에서 '문서 완료'를 그대로 쓰지 않고 코드·시험으로 확인함. 줄이자고 권한 기능 없음 — 순위 2·4·5·6은 발견·매체 동등·경계 넘는 추적을 *넓히는* 일. 구조 탐색에서 진 결과(ME < 무작위)를 근거로 탐색기를 하나로 고정하지 말 것을 권함(두 작업 흐름·급진 실험 보호).
- 스킬·부가기능: 이번 조사는 코드 읽기·시험 실행만이라 Blender·TD·Max·Pd 스킬을 부르지 않음(SKILLS-ADDONS-01 — 쓸 단계 아님).
