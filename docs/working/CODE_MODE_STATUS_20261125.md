# CODE-MODE-HYBRID-01 상태표 (정본: CODE_MODE_HYBRID_ARCHITECTURE_20261125.md · 구현 프롬프트 CODE_MODE_IMPLEMENTATION_PROMPT_20261125.md)
사용자 지시 11-25 15:17: "Renat Table의 Code Mode 중심 하이브리드 AI 실행 시스템을 구현하라 … CM-00부터 착수 … 병렬로 돌려". 문서는 docs/code-mode-hybrid-20261125(e35f9de5)에서 가져옴.
기반: claude/ui-r5. 작업 브랜치 claude/cm-* (main 병합 없음).

| 단계 | 상태 | 증거 |
|---|---|---|
| CM-00 인벤토리·기준선·위협 모델·ADR | **PARTIAL**(claude/cm-core) — 인벤토리·클라우드 기준선·위협 모델·ADR 후보·AC 끝. 빠진 것: 이 세션의 PC 실앱 기준선(TD/Max 왕복은 11-25 PC 기록 인용) · 모델 토큰/왕복 수(CM-07) · Electron 안 `--permission` 확인(PC) | [CODE_MODE_CM00_INVENTORY_20261125.md](CODE_MODE_CM00_INVENTORY_20261125.md) · 요청표 CM-T04(격리 프로세스 env·네트워크 — FIX-OR-FEATURE-01 질문) |
| CM-01 broker·registry·결과·journal | **PASS(단위·가짜 허브 + 진짜 Pd 엔진 등급)** — 계약 고정(아래) · 직접 MCP 길 정책을 cm-policy로 뽑아 두 길이 같은 함수 · patch-control runTx·Code Mode를 native route로 감쌈. 실Claude CLI·실앱 경유 broker는 미검증(CM-02/03) | `node --test desktop/cm-broker.test.cjs` 8/8 · 회귀 `ai-mcp`·`patch-control`·`pd-app-tx`·`mcp-ai-build`·`mcp-hub`·`mcp-build-picture`·`app-work-main`·`package-files`·`ai-apps`·`connections` 96/96 · responsibility 6/6 · arch 위반 0 |
| CM-02 worker+façade(읽기) | **PARTIAL**(claude/cm-worker) — 격리 worker(QuickJS-wasm + `node --permission` + Linux `unshare -rn`, 새 설치 없음)·façade 4도구(기본 꺼짐 `CW_CODE_MODE=hybrid-preview`, 진짜 CM-01 broker 위)·공격 시험 PASS · **실제 구독 CLI 호출 UNVERIFIED**(이 VM CLI 인증 실패 → 요청표 CM-T05) · Windows/Electron UNVERIFIED | [CODE_MODE_CM02_WORKER_20261125.md](CODE_MODE_CM02_WORKER_20261125.md) · `desktop/cm-sandbox*.cjs`·`cm-facade.cjs`·`cm-sandbox.test.cjs` |
| CM-03 Blender+Renat write 수직 | **PARTIAL**(claude/cm-write) — 게이트 5개(실제 bpy·원본 보호·diff·후보 채택/Undo·실패 주입)는 **진짜 bpy 노드 통합 등급 PASS**: 측정 → 작품 값(후보) → Blender 값 → preview diff → 부분 채택 → runGrouped 한 칸 → Ctrl+Z 한 번에 둘 다 원래(지문 readback) · 원본 sha256 그대로 · 중간 실패/무한 루프/worker crash/응답 유실/권한 밖/stale(작품·Blender) 모두 rollback 확인 또는 BLOCKED. 빠진 것: **화면 승인 단추 미연결**(commit은 host 함수까지 — 그래서 플래그 꺼짐) · Blender 다시 실행 없음 · 실CLI·Windows·Electron UNVERIFIED | [CODE_MODE_CM03_20261125.md](CODE_MODE_CM03_20261125.md) · `node --test desktop/cm-write.test.cjs` 13/13 · e2e `code-mode-write.spec.ts` 1/1(e2e-fake) · 회귀 78/78 · vitest 44/44 |
| CM-04 Pd/TD/Max 어댑터 | **PARTIAL**(claude/cm-adapt) — Pd: 따로 도는 엔진 `pd.engine.*` 9개 등록(직접 길과 같은 callTool) · **진짜 pd-serve 위 Code Mode run**(상자 102·연결 102 → render_check 판정 → 실행 취소 바이트 같음) · 동등성 19건 PASS(실엔진). TD·Max: CM-01 등록 그대로 + 동등성 23건 · 쓰기 답 없음 = unknown — **가짜 허브만, PC 실앱 UNVERIFIED**(절차 문서 5절). CM-T04 코드로 처리(Pd Code Mode → CM-02 worker, env 0·네트워크 막힘 실측) · 앱 부름에 pd.engine 배선은 아직(ASSUMPTION CM04-ENGINE-WIRE) | [CODE_MODE_CM04_20261125.md](CODE_MODE_CM04_20261125.md) · `node --test desktop/cm-adapters.test.cjs` 9/9 · 회귀 157/157 · arch 위반 0 |
| CM-05 router·lock·handle·reconcile | **PARTIAL**(claude/cm-route) — 게이트 5개(동일 앱 경쟁·세션 오염·사용자 동시 편집·타임아웃·크래시)는 **진짜 pd-serve·진짜 bpy 등급 PASS**: 같은 엔진 두 run = 기다렸다 이어 감(상자 순서 섞이지 않음)·한도 넘으면 locked·lock 없이 들면 stale · 다른 엔진 병렬 · 같은 Blender 후보 동안 다른 run·**직접 MCP 쓰기**도 locked · ai-mcp `session()` 여럿이면 null + 쓰기 façade 부름마다(나중 부름이 앞 부름 Blender를 지우던 오염 고침) · 사람 직접 편집 → stale 거절·blocked(사람 것 안 지움) · 시간 초과(재시도 0·늦은 답 기다림)·취소·밖에서 SIGKILL·throw 뒤 시작 저장 글 **바이트 같음** · 64KiB 넘는 결과 = run handle 범위 읽기(위조·남의 handle 거절) · 경로 고르기 순수 함수 + journal · worker RPC fd 직접(stdout 소켓 길 막음). 빠진 것: **TD·Max 실앱 lock·revision**(가짜 허브만 · 허브 읽기 지문 미연결 → revision-unknown 경고) · 앱 안 Pd broker 길 revision · Windows · 실CLI | [CODE_MODE_CM05_20261125.md](CODE_MODE_CM05_20261125.md) · `node --test desktop/cm-route.test.cjs` 18/18 · 회귀 `desktop/*.test.cjs` 475 통과·0 실패 · arch 위반 0 · main.cjs 무변경 · 요청표 CM-T07 |
| CM-06 창작 경로 통합 | 미착수 | |
| CM-07 A/B/C 비교·Windows | 미착수 | |
| CM-08 기본값 전환 제안 | 미착수 | |

판정 등급: PASS/PARTIAL/FAIL/BLOCKED/UNVERIFIED. fake CLI·가짜 앱은 실모델·실앱 증거 아님.

## CM-01 계약 (고정 — CM-02 worker가 기대는 것) · 계약 VERSION 1.0.0
파일 자리: 지시는 `desktop/cm/` 새 폴더였으나 **포장 스크립트(desktop-package.ps1 — `desktop/*.cjs`만, 하위 폴더 안 봄)와 바깥 시험(`check:outside` — `desktop/*.test.cjs`)이 한 층만 봐서** 저장소 관례대로 평평하게 둔다(ASSUMPTION CM-FLAT).
- `desktop/cm-contract.cjs` — 자료형(Capability·RunContext·CallResult JSDoc) · 상수(EFFECTS·ROUTES·APPS·ROLLBACKS·THREADS·CODES·DEFAULT_RUN_LIMITS) · `validate(schema, value)` · 결과 만들기(ok/rejected/failed/unknown/fromLegacy) · `argDigest`.
- `desktop/cm-policy.cjs` — ai-mcp.cjs에서 뽑은 공통 정책(`toolList(av)` 노출 · `checkCall(name, args, ctx)` 인자·권한·소유권 · `MAX_CALLS`). 직접 MCP 길(ai-mcp.cjs call)과 broker가 **같은 함수**.
- `desktop/cm-registry.cjs` — `createRegistry()` · `register(cap)` · `connected(av)`(등록 정책 ∩ 실제 연결) · `search(q,{app,effect,limit}, av)` · `describe(ids, av)` · `BUILTIN`.
- `desktop/cm-journal.cjs` — `createJournal()` · `begin(run)` · `call(runId, entry)` → callId · `settle(callId, result)` · `get(runId)` · `list()` · `last()`(legacy 뷰).
- `desktop/cm-broker.cjs` — `createBroker({ registry, journal, routes, session, revisionOf, now })`.

worker(CM-02)가 쓰는 표면 — 이것만:
```js
const run = await broker.createRun({ intent, baseRevision, apps, capabilities, limits }); // 서버가 runId·한도를 정함(요청 한도는 기본값보다 낮게만)
//   → RunContext { runId, projectId, branchId, baseRevision, allowedApps, allowedCapabilities, deadlineMs, maxCalls, maxOutputBytes, seed } | { status:'rejected', error }
const r = await broker.call(run.runId, 'blender.scene.inspect', {});            // → CallResult { status, callId, route, data?, text?, error?, revision? }
broker.search(query, { app, effect, limit });  // → [{ id, app, effect, description }] — 등록 ∩ 지금 연결만
broker.describe([ids]);                        // → [Capability(공개 칸)]
broker.inspect(runId);                         // → { run, calls[] } (journal)
broker.endRun(runId);                          // 끝 → 그 뒤 call은 run-ended
```
만들기(호스트 쪽 — worker는 안 함): `createBroker({ registry: createRegistry(), journal: createJournal(), routes: { mcp: mcpRoute(), native: patchControlRoute({ adapterFor }) }, session: aiMcp.session, revisionOf })` · `aiMcp.session()`(desktop/ai-mcp.cjs) = 지금 AI 부름(끝났으면 null) — broker의 mcp route가 직접 길과 같은 `call`을 부름.
CM-05 더하기(1.0.0 모양 그대로 · 모두 선택 칸): `createBroker({ locks, resourceOf, lockWaitMs, unknownRevision:'warn'|'block', artifacts, callTimeoutMs })` · `createRun({ …, lock: true|[자원] })`(baseline 전에 lock) · `cancel(runId)` · `settled(runId, ms)` · `releaseLocks(runId)` · `endRun(runId, {keepLocks})` · `runInfo(runId)` · `readArtifact(runId, handle, {offset, limit})` · CallResult 더한 칸 `artifact{handle,bytes,json}`·`artifactIds`·`preview`·`warnings` · CODES `locked`·`timeout`·`cancelled`·`revision-unknown` · journal `note`·`late`·보기 `notes` · `ai-mcp.session(id)`(인자 없으면 도는 부름이 하나일 때만) · `sessions()`.
`revisionOf('*')` = run 시작 때 프로젝트 기준 · `revisionOf(app)` = 쓰기 전 그 앱 — **CM-03부터 앱마다 run 시작 때 baseline 고정**(Blender = 사이드카 장면 지문, app = 작품 revision · cm-run-tx.cjs가 공급) · capability `lower(args)`가 있으면 공통 정책은 낮춘 기존 도구 인자로 봄(계약 1.0.0 더하기만). 결과가 maxOutputBytes를 넘으면 `status` 그대로 + `truncated`(큰 결과 handle은 CM-05).
규칙: runId·권한·한도는 worker가 못 정함 · 모든 write는 broker 경유 · 반환 글·도구 설명은 믿지 않는 데이터 · `unknown` 결과는 다시 보내지 말고 readback.
