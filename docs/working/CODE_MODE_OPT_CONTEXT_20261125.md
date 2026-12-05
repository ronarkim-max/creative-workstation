# CODE-MODE-OPTIMIZATION-01 · CMO-3 — Adaptive Capability Context (브랜치 claude/cmo-context · main 병합 없음)
정본(사용자 원문): [CODE_MODE_OPTIMIZATION_20261125.md](CODE_MODE_OPTIMIZATION_20261125.md) 3절 · 계약: [상태표 'CMO 계약' 절](CODE_MODE_STATUS_20261125.md) · `desktop/cm-context-contract.cjs`(CONTEXT_VERSION 1.0.0).
읽은 원문(READ-STAGE-01): AGENTS.md·CLAUDE.md · CODE_MODE_OPTIMIZATION_20261125.md 전문 · CODE_MODE_HYBRID_ARCHITECTURE_20261125.md 전문 · CODE_MODE_CM07_BENCH_20261125.md 첫 실모델 판 절 · CODE_MODE_STATUS_20261125.md · cm-bench-results/2026-11-25-pc-real-1 summary.md·runs.jsonl(B01-B·C 줄) · PROJECT_VISION.md · 코드 cm-registry·cm-write·cm-write-facade·cm-facade·cm-broker(createRun·search)·cm-route·ai-mcp prepare·tools/cm-bench-host.cjs.

## 1. 실제 원인(runs.jsonl로 확인)
- **B01-B**: B arm 허락(`tools/cm-bench-host.cjs` — `blender.scene.inspect`·`object.inspect`·`code.execute`만, MCP 길만)인데 **cm_execute 고정 설명이 `blender.object.set_transform`을 이름으로 권함**(native 전용 · 이 run 허락 밖) → 모델이 그것을 불러 broker가 `capability-not-allowed`로 거절 → 모델은 "허락이 필요"하다며 멈춤(Z 그대로, 판정 FAIL). 첫 cm_search `object transform location set`류는 낱말 AND 일치라 빈 답(answerBytes 2).
- 발견 비용: B·C 모두 cm_search(빈 답 포함)·cm_describe를 3~5번 먼저 부름 — 왕복 +3~5.

## 2. 만든 것
| 파일 | 무엇 |
|---|---|
| `desktop/cm-context-contract.cjs` | 공통 계약(고정 · 세 브랜치가 씀): TASK_KINDS·ROUTE_KINDS·PATH_MODES·UNAVAILABLE · CapabilityContext·CapabilityHint·UnavailableHint·Alternative·TaskShape·RouteRecommendation·RouteRecord(JSDoc) · `contextErrors`·`routeErrors`·`routeRecord` · `estimateTokens`(근사) |
| `desktop/cm-context.cjs` | `buildContext`(계약 서명) · `analyzeTask`(요청 글 → 작업 꼴, 따옴표 안 이름 제외) · 동의어 사전 `CONCEPTS`·`APP_WORDS` · `matchCaps`·`searchList`(registry 배열 표면)·`searchCaps`(대체 포함) · 대체 표 `ALT` · 앱별 한 번에 길 `BATCH` · `adaptExecuteTool` · `contextFor`(ai-mcp 이음새) |
| `desktop/cm-registry.cjs`·`cm-write.cjs` | `search` 몸통만 `searchList`로(표면·범위 = 등록 ∩ 연결 ∩ only 그대로) |
| `desktop/ai-mcp.cjs`(+약 400 B, 38.1KB < 40KB) | `prepare({ …, request })` → codeMode일 때 `contextFor` → **note 끝에 Context 글** + 반환 `context` 칸 · cm_execute 설명의 고정 capability 이름 목록 뺌 |
| `desktop/ai-mcp-cli.cjs`·`connections.cjs`(+6 B) | 부름 body의 사용자 몫(system 아님) 글 끝 4000자를 `request`로 넘김 |

규칙(구현으로 지킨 것):
- 추천 = **등록 ∩ 연결 ∩ 이 run 허락 ∩ 이 부름에 열린 길**. 탈 길(route) = broker가 `cap.routes` 앞에서 고를 길과 같은 규칙. MCP 전용이면 native 전용은 `route-unavailable`로 빠짐.
- 못 쓰는 것은 추천에 안 넣고 `unavailable{code, reason, alternative}` — 대체는 **이 부름에서 실제로 쓸 수 있을 때만**(capability = 같은 허락·길 검사, tool = 모델에게 보이는 직접 MCP 도구일 때만). 쓰기 대체 capability는 추천에도 "instead of …"로 올림.
- ai-mcp 길: 쓰기 façade 켜짐 = 그 façade 길(native · av = Blender 사본·작품, cm-write-facade와 같음) · 꺼짐 = 읽기 façade(mcp · run 허락 = 읽기만, brokerFacade와 같음).
- 겹치는 길은 하나만(`batch.exec`가 되면 `code.execute` 뺌 · 단일 작업에서 `set_transform`이 되면 `batch.*` 뺌) — 빠진 것도 search/describe·tools.call로 그대로.
- 예산: 기본 1,500 근사 토큰. 넘으면 뒤쪽 추천부터 예시 없이 이름·인자만으로, **앞 2개는 전부 유지** · 그래도 넘으면 `overBudget:true`(숫자 맞추려 필요한 정보를 깎지 않음).
- Router(claude/cmo-router `recommendRoute`)가 있으면 `recommend(task, ctx, { codeMode })`로 끼워 `route`·`inner`(프로그램 안에서 쓸 길)를 안내 글 "Route hint"에 실음 — 힌트일 뿐(escapeHatch). 계약 꼴이 아니거나 throw면 route:null.
- 검색: 낱말마다 개념 무리로 펼쳐(위치=location=transform=이동=회전=scale … · 재질=material=shader … · 노드=node=graph … · 소리=audio=pd=max …) AND → 없으면 부분 일치(match:'partial') → 없으면 쓸 수 있는 관련 기능(related:true, 그 앱의 코드·배치 길 먼저). `only`(run 허락)가 뺀 것과 맞으면 대체 capability에 `alternativeFor`. 빈 질의 = 전부(예전).

## 3. 시험(증거 등급)
- 단위(순수 함수 · 모델 0): `node --test desktop/cm-context.test.cjs` **14/14** — 계약 모양·근사 토큰 · B01-B 재현 꼴(MCP 전용 + B 허락 → set_transform 추천 0, not-allowed + 대체 code.execute; 혼합 길이면 native로 추천) · **불변식**(14요청 × 4연결 × 6설정: 추천은 늘 연결·허락·열린 길 안, MCP 전용에서 native 전용 0, 대체도 쓸 수 있는 것만) · 작업 꼴 8가지 · 한/영 동의어 · 빈 결과·허락 밖 대체(searchCaps·registry.search 둘 다) · 예산(흔한 요청 ≤1,500, 빡빡하면 overBudget + 앞 2개 온전) · Router 끼움(진짜 recommendRoute: B02 → app-code blender_execute_code, codeMode 꺼짐이면 code-mode 아님, batch.set_transform 대체) · 실측 판 과제 글 그대로(B01 single-write · B02 in-app-batch · B09 conditional, B 허락에서 set_transform 0).
- 배선(가짜 CLI · 모델 0 · 가짜 사이드카): 진짜 `ai-mcp prepare(request)` → 진짜 `ai-mcp-proxy.cjs` stdio에 initialize·tools/list — note에 Context, cm_execute 설명에 고정 목록 없음, 기존 직접 MCP·검색 도구 그대로(쓰기 façade 꺼짐/켜짐 둘 다) · codeMode 꺼짐이면 예전 그대로.
- 회귀: desktop 관련 39파일 346개 중 344 통과 · 1 실패 = `shell.test` "IPC rejects … cw:cm-adopt"(이 브랜치 전 HEAD를 따로 풀어 돌려도 같은 실패 — CMO-3 무관) · `local-models.test` PICK-APPS-01은 prepare 인자에 `request`가 더해져 기대를 손으로 고침(요청 글이 넘어가는지도 확인). arch: 층 위반 0·값 순환 0. `npm run check:changed`는 이 VM에서 500초 안에 안 끝나 멈춤(미완 — 전체 check는 지시대로 안 돌림).
- 근사 토큰(ascii/4 + 그 밖 1자 1 — **실측 아님**): 실측 판 과제 글 B01/B02/B09 → B 꼴 445/456/458 · C 꼴(Router 포함) 약 900~970. 고정 cm_execute 설명은 약 168.
- **실모델 효과(모델 쪽 search·describe 0회 목표·왕복·토큰)는 미측정** — 벤치(claude/cmo-bench)가 host에 Context를 끼운 뒤 재야 함. 이 문서는 성능 향상을 주장하지 않음.

## 4. 벤치(claude/cmo-bench)가 쓸 것
`tools/cm-bench-host.cjs`의 B·C arm에서: `const ctx = require(D('cm-context.cjs')).buildContext({ request: task.prompt, av: av(), registry: f.tx.registry, allowed: caps, routes: arm === 'B' ? { mcp: true } : { mcp: true, native: true }, apps, recommend: require(D('cm-route.cjs')).recommendRoute })` → 도구 목록의 cm_execute를 `adaptExecuteTool(tool, ctx)`로 바꾸기(또는 프롬프트에 ctx.text) · runs.jsonl에 `routeRecord({ context: ctx, chosen, usedIds, unavailableRecommended, result })`. host의 cm_search/cm_describe는 broker.search를 그대로 부르므로 동의어·대체 개선은 자동.

## 5. Philosophy fit · Remaining risks
- **Philosophy fit**: 넓힌 것 — AI가 지금 실제로 쓸 수 있는 길을 처음부터 알고(못 쓰는 것은 이유·대체까지) 창작 작업에 바로 들어감, 한국어 요청으로 찾기. 줄인 것 없음 — 추천은 권한이 아니며(broker 판정 그대로) 추천 안 한 capability·직접 MCP 도구·검색 모두 그대로, 기존 MCP 기능 축소 없음, 새 패널 없음, 사람 채택·원본·Undo·broker·QuickJS·TD 정책 무변경, 종량제 없음. 작업 꼴 판단(실험/의도)은 추천 순서에만 쓰고 결과를 걸러내지 않음.
- **Remaining risks**: ① 동의어·작업 꼴은 규칙(낱말·정규식) — 오판하면 추천이 덜 맞을 수 있음(그래도 허락 밖 추천은 구조적으로 0, 검색은 열림). ② 근사 토큰은 실제 토큰화와 다름. ③ 실모델에서 search·describe가 실제로 줄어드는지 미측정. ④ 요청 글은 사용자 몫 끝 4000자만. ⑤ ALT·RETURNS 표는 손으로 — capability가 늘면 같이 늘려야 함(빠지면 대체 없음으로 정직하게 나옴). ⑥ Windows·Electron UNVERIFIED.
- Implemented by Claude(이 세션) · Reviewed by: 독립 검토 없음(대기) · Approval pending: 없음(main 병합은 별도).
