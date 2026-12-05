# CODE-MODE-OPTIMIZATION-01 · CMO-4 Adaptive Execution Router · CMO-5 실행 계층 최적화 (+ 6절 절차 확장 설계 메모)
작성: 2026-11-25 KST · Claude(브랜치 `claude/cmo-router`, 기반 d382fcb6 + `claude/cmo-context` 계약 200db49d) · main 병합 없음 · **기본 꺼짐 그대로**(Code Mode는 `CW_CODE_MODE=hybrid-preview` + 쓰기 `CW_CODE_MODE_WRITE=1`일 때만 — 라우터는 추천만 내고 어떤 길도 막지 않음)
정본(사용자 원문): [CODE_MODE_OPTIMIZATION_20261125.md](CODE_MODE_OPTIMIZATION_20261125.md) **4절·5절**(6절은 설계 메모만 — "3절 효과 확인 뒤 확장") · 10절 절대 조건 · 계약: `desktop/cm-context-contract.cjs`(CONTEXT_VERSION 1.0.0 — 상태표 "CMO 계약")
앞 단계: [CM-05](CODE_MODE_CM05_20261125.md)(chooseRoute·lock·handle) · [CM-07](CODE_MODE_CM07_BENCH_20261125.md)(첫 실모델 판 — 목표 미달) · 설계 [HYBRID](CODE_MODE_HYBRID_ARCHITECTURE_20261125.md)
파일 소유(겹침 없음): 이 브랜치 = `desktop/cm-route.cjs`·`cm-write.cjs`·`cm-run-tx.cjs`·`cm-broker.cjs`(artifact 인자)·`cm-write-facade.cjs`(기록 자리·설명 한 줄)·`cm-reconcile.cjs`(한 줄) · claude/cmo-context = context·검색·ai-mcp note · claude/cmo-bench = tools/cm-bench*. **예외 하나**: `desktop/cm-bench.test.cjs` 한 줄(아래 5절 — 이 브랜치 고침이 그 시험의 기대를 바꿈).

읽은 원문(이 단계): AGENTS.md·CLAUDE.md 전문 · CODE_MODE_OPTIMIZATION_20261125.md 전문(정본) · CODE_MODE_HYBRID_ARCHITECTURE 전문 · CM05 전문 · CM07_BENCH 전문(첫 실모델 판 절 포함) · CODE_MODE_STATUS 전문 · cm-bench-results/2026-11-25-pc-real-1 summary.md·runs.jsonl 9줄 전부 · CM06 문서 1~5절(6절 메모용) · cmo-context 계약 파일 전문 · 코드: cm-route·cm-write·cm-run-tx·cm-registry·cm-broker·cm-write-facade·cm-adapters·cm-lock·cm-policy(checkCall)·cm-reconcile(runner)·ai-mcp(direct 길) · integrations/blender_mcp_socket.py(check_code·McpJournal·MAX_ENTRIES) · tools/cm-bench-host(B·C arm 배선).
(철학 묶음 PROJECT_VISION 등 4개와 Issue #40/#7은 이 하위 작업에서 다시 전문으로 읽지 않았다 — 부른 총괄 세션이 읽은 것에 기댐. 아래 Philosophy fit은 AGENTS.md 표로 평가.)

## 1. 새로 되는 것(쉬운 말)
- **길 추천이 일의 구조를 본다**: "물체 100개"처럼 수가 많아도 한 프로그램 안 코드 한 번으로 끝나면 **그 프로그램의 기존 코드 실행**(Blender `blender_execute_code` · Pd `pd_apply`/`pd_run_code` · TD `td_build`)을 추천한다. 여러 프로그램이 값을 주고받거나 · 결과를 보고 다음을 정하거나 · 독립 후보를 여럿 만들어 재고 가를 때만 Code Mode. 실시간은 기존 엔진. 추천만 — 다른 길도 그대로 열려 있고(escapeHatch), 왜 그 길인지와 다른 길의 이유·비용 추정이 같이 나온다.
- **Code Mode 안에서도 반복은 그 프로그램 안에서**: `blender.batch.set_transform`(물체 여럿의 위치·회전·크기를 앱이 쓴 bpy 글 하나로) · `blender.batch.exec`(bpy 글 하나). 둘 다 **기존 `blender_execute_code`와 같은 검사 차례**(공통 정책 checkCall → 사이드카 check_code·제한 builtins·실행 전 장면 사본·작업 줄 하나)를 지나고, run 후보(사람 채택 전)로만 남으며 **run 되돌리기에 들어간다**.
- **MCP 길로 보낸 Blender 쓰기도 run이 되돌린다**(CM-07 B09-B: B arm에서 `blender.code.execute`가 mcp 길로 가면 run 되돌리기가 그 쓰기를 몰라 `blocked`이던 것). 보내기 전에 code_sha를 적어 답이 사라져도 사이드카 기록에서 알아봄 → readback = 시작 확인.
- **큰 중간 결과를 다시 옮기지 않음**: 64KiB 넘는 답은 이미 run handle로 남는데(CM-05), 이제 다음 부름 인자에 `{ $artifact: handle }`로 그대로 넘긴다 — host 안에서 풀고 같은 크기·schema·정책 검사를 지남(worker·모델로 안 돌아감).
- **고른 길·맞았던 길·실제 결과가 기록된다**(계약 RouteRecord, journal note `route-record`): 예) Code Mode로 Blender 물체를 하나씩 100번 고친 run은 "맞는 길 = app-code(그 프로그램 배치)", agree=false로 남는다 — 다음 개선의 근거.

## 2. 라우터 — `desktop/cm-route.cjs`
`recommendRoute(TaskShape, CapabilityContext?, { codeMode? }) → RouteRecommendation`(계약 꼴 + 더한 칸 `inner`·`perApp`·`estimate`·`apps`·`searchFirst`·`blocked`) — **순수 함수**, 모델 호출 0. Context 쪽 끼움 자리 `buildContext({ recommend })`에 그대로 들어감(서명 `(task, ctx)`). `chooseRoute(옛 칸)`은 CM-05 호출자용 호환(옛 칸 → TaskShape, `prefer` = 사람·AI가 고른 길: route는 그것, recommended는 추천 그대로 + 경고).

차례(앞에서 걸리면 그 길):
| # | 조건 | 추천 | 비고 |
|---|---|---|---|
| ⓪ | 요청 앱이 이 부름에 하나도 안 붙음(Context `connection`) | direct·도구 없음·`blocked` | 안 붙은 앱 도구를 추천하지 않음(사용할 수 없는 것 추천 0) |
| ① | `realtime` | engine | 모델/worker를 sample callback에 안 넣음 |
| ② | `experiment`(독립 후보·측정·분기) | code-mode | inner = 앱마다 그 프로그램 배치 |
| ③ | 앱 둘 이상 + 교환·의존(`cross-app`·`crossApp` · **모르면 의존으로 봄**) | code-mode | 앱 단위 lock · inner = 앱 안 일은 배치 |
| ③' | 앱 둘 이상 + `crossApp:false` | 앱마다 제 길(perApp — 한 왕복에 나란히) | 하나라도 code-mode면 code-mode |
| ④ | `conditional`(결과로 다음을 정함) | code-mode · 단 `inApp:true`이고 그 프로그램 코드가 판단까지 하면(Blender bpy · Pd pd_run_code 구조 그래프) app-code | TD 틀·Max·작품 단계는 판단 못 함 → code-mode |
| ⑤ | `unknown`(앱·쓰기·반복도 모름) | code-mode + searchFirst | Code Mode **안에서** capabilities.search(모델 왕복 없이) |
| ⑥ | 한 앱 안 반복·대량·변환(`in-app-batch`·`loop`·`bulk>1`·`transform`) | **app-code**(그 프로그램 배치 도구) | 배치 한도(작품 단계 64 · Pd 연산 2만) 넘거나 배치 길이 없으면(지금 Max) 비용 추정으로 direct vs code-mode |
| ⑦ | 단일 조회·수정 | direct | Context가 추천한 그 앱 도구 이름을 `tool`로 |
- **수만으로 code-mode 금지**: ⑥이 개수를 그 프로그램 배치로 보냄. Max처럼 배치 길이 없을 때만 비용 비교(30개 → code-mode ≈4왕복 vs direct ≈31왕복 · 1개 → direct).
- `codeMode:false`(이 부름에 cm_execute가 꺼짐 — 지금 기본) → code-mode를 추천하지 않고 열린 길 중 다음(단일 앱이면 app-code, 아니면 direct) + alternatives 맨 앞에 "code-mode: 꺼져 있음".
- **비용 칸은 추정**(`cost.note`에 그렇게 씀): 왕복 1번 ≈ 입력 25.5k 토큰·4.6 s(CM-07 PC 판 A 평균 76,641/3 · 13.9 s/3) · worker ≈ 0.2 s(CM-02/05) · broker→사이드카 부름 ≈ 25 ms(아래 3절 실측: 개별 쓰기 100번 2.97 s) · Context 없으면 발견 왕복 +2(CM-07: cm_search·describe 먼저). 실제 토큰은 CLI usage로만(벤치).
- 기록: `noteRoute`(route — chosen·recommended·agree·why·cost) · `noteRunRoute(journal, runId, chosen, {status, ms, context})` = 끝난 run의 실제 부름으로 "맞았던 길"을 다시 보고 route + **route-record**(계약 `routeRecord` — usedIds·result{status,toolCalls,ms}·unavailableRecommended[Context가 있을 때 거절 수]). 부르는 곳: 쓰기 façade execute(이제 finish **뒤** — 상태·시간 포함) · CM-05 runner(worker 결과).

## 3. 실행 계층 최적화 — 무엇을 바꿨나 + 측정
| 파일 | 바꾼 것 |
|---|---|
| `desktop/cm-write.cjs` | capability 둘 더함: `blender.batch.set_transform`{items[≤1000]} → 앱이 쓴 bpy 글 하나(모두 먼저 찾고 없으면 아무것도 안 바꾸고 KeyError · 답은 개수만 · 글이 60KB 넘으면 나누라고 거절 — 사이드카 64KB 한도 안) · `blender.batch.exec`{code} → 그 글 그대로. 둘 다 tool=`blender_execute_code`(새 도구 아님) · routes `native`(사이드카 바로) → 없으면 `mcp`(직접 길 같은 call) · rollback snapshot |
| `desktop/cm-run-tx.cjs` | mcp 길 감싸기(`trackMcp`): `blender_execute_code`로 가는 부름은 보내기 전 code_sha를 run 기록에, 답의 기록 번호를 run 쓰기 목록에 → rollback·commit·preview가 native 길과 같게 셈 · 낮춘 인자(lower)는 낮춘 글을 보냄 · 기본 허락 주석 고침(WRITE_CAPS = 좁은 write + batch) |
| `desktop/cm-broker.cjs` | 인자 칸 값이 정확히 `{ $artifact, as? }`면 **같은 run** handle을 host에서 풀어 넣음 → 그다음 크기·schema·공통 정책 그대로 · journal `artifact-arg` · 다른 run·위조 handle = 거절 |
| `desktop/cm-write-facade.cjs` | route 기록을 finish 뒤로(실제 결과 포함) · cm_execute 설명에 "반복은 그 프로그램 안 배치로 · 큰 결과는 handle로" 한 문장 |
| `desktop/cm-reconcile.cjs` | runner 기록에 worker 결과(한 줄) |
| `tools/cm-opt-measure.cjs` (새) | 아래 측정 — `node tools/cm-opt-measure.cjs 3` |
Pd(`pd.engine.apply` 연산 목록 한 거래)·TD(`td.network.build` 선언형만 — 임의 Python 금지 그대로)·Max(기존 패처 도구 — 배치·JS 실행 도구 없음, 지어내지 않음)·작품(`app.work.apply` 단계 64)은 **이미 있던 배치 길**을 라우터가 inner로 가리키게만 함(새 길 없음).

**측정**(이 VM: linux, node 22.23, 진짜 bpy Blender 5.3 모듈 + 진짜 사이드카 · 진짜 QuickJS worker · 진짜 broker/journal/run 상태 기계 · 진짜 pd-serve 0.56 · 3회 p50(범위) · 모델 호출 0 — 모델 왕복·토큰은 여기서 안 잼). 원자료: [cmo-router-results/2026-11-25-vm-batch-measure.json](cmo-router-results/2026-11-25-vm-batch-measure.json)
| 같은 일 | 방법 | 벽 시간 p50 | capability 부름 | 프로그램 쪽 IPC | 되돌리기 |
|---|---|---|---|---|---|
| Blender 물체 100개 위치 | Code Mode 안 `blender.object.set_transform` ×100 | **2968 ms**(2742~3083) | 100 | 사이드카 305(execute_code 100 + 기록·지문 읽기 205) | **blocked** — 사이드카 실행 전 사본 기록이 32칸(`MAX_ENTRIES`)이라 첫 68개 사본이 사라져 시작으로 못 감(정직하게 blocked, 거짓 rolled-back 없음) |
| 〃 | Code Mode 안 `blender.batch.set_transform` ×1 | **193 ms**(160~198) | 1 | 8(execute_code 1) | rolled-back · readback = 시작 · 34 ms |
| 〃 | Code Mode 안 `blender.batch.exec` ×1 | **154 ms**(127~170) | 1 | 8(execute_code 1) | rolled-back · readback = 시작 |
| 〃 | Code Mode 없이 사이드카 execute_code ×1(직접 길 꼴) | **18 ms**(17~25) | — | 1 | (run 밖 — 사이드카 기록 한 칸 · 사람 되돌리기) |
| Pd 상자 100개 | Code Mode 안 `pd.engine.apply` ×100(연산 하나씩) | **291 ms**(271~302) | 100 | 엔진 301(쓰기 100 + revision 읽기) | 엔진 실행 취소 **100칸** |
| 〃 | Code Mode 안 `pd.engine.apply` ×1(연산 100) | **141 ms**(133~203) | 1 | 4 | 엔진 실행 취소 **1칸** |
읽는 법: 같은 Code Mode 안에서 배치 한 번이 개별 100번보다 Blender 15~19배·Pd 2배 빠르고 IPC는 38~75배 적다. Code Mode 자체의 고정비(worker 띄우기 + run baseline·미리 보기 readback)는 이 VM에서 ≈135~175 ms — 단순 단일 앱 일에서 직접 길(18 ms)을 이기지 못하므로 라우터는 그 일을 app-code로 보냄(4절 원칙과 같은 결론). 모델 왕복 절감은 **이 표로 말할 수 없음**(벤치 실모델 판 몫 — CMO 9절).

## 4. 시험 — 실제 실행 결과
`node --test desktop/cm-opt-router.test.cjs` **10/10**(약 25 s) · `cm-route.test` 18/18(표 시험 기대를 4절로 고침 · 5a 기록 기대 = app-code·agree=false·route-record) · 회귀 `cm-write`·`cm-create`·`cm-broker`·`cm-adapters`·`cm-sandbox`·`ai-mcp`·`cm-bench` 통과 · `node --test desktop/*.test.cjs` 501개 중 495 통과·4 건너뜀(원래)·실패 2 → 하나는 이 브랜치(port-table: 상수 `20000`을 포트로 봄 → `2e4`로 고침, 다시 통과) · 하나는 **기반 d382fcb6에서도 같은 실패**(`shell.test` "IPC rejects … cw:cm-adopt" — 따로 worktree로 확인, 이 브랜치와 무관) · oxlint 바꾼 파일 경고 0 · `npm run arch` 층 위반 0·값 순환 0(새 파일 모두 40KB 아래) · `test-inventory.json` 손으로(옛 표 시험 이름 1줄 → 새 이름 11줄). 전체 `npm run check`는 지시대로 안 돌림.
| # | 시험 | 결과 | 등급 |
|---|---|---|---|
| 1 | 라우팅 표: 물체 100개 단일 앱 → app-code `blender_execute_code` · Blender→Max→TD → code-mode(inner: blender.batch.exec · td.network.build · Max 없음) · 단일 → direct · 조건 → code-mode(inApp Blender → app-code · inApp TD → code-mode) · 실험 → code-mode · 실시간 → engine · 모름 → code-mode+search · Pd 100 → pd_apply · TD 40 → td_build · 작품 200(한도 64 넘음) → app-code 아님 · Max 30 → 비용 비교 code-mode · Max 1 → direct · 독립 앱 → perApp · 모든 답 `routeErrors` 0·escapeHatch·alternatives≥1·결정적 | 통과 | 단위 |
| 2 | 쓸 수 없는 길 추천 0: Code Mode 꺼짐 → code-mode 추천 없음 · 안 붙은 Blender → 도구 추천 없음(blocked) · 뺀 앱 · prefer는 막지 않음(경고) · Context가 있으면 발견 왕복 추정 줄어듦 | 통과 | 단위 |
| 3 | artifact 인자: 4000줄 답 = handle → 다음 쓰기 인자 `{ $artifact }` → host에서 풀어 4000줄 그대로 · 기록 · 다른 run handle 거절 · `as:'text'`로 풀면 schema(array)에 걸림(검사 안 건너뜀) | 통과 | 단위(메모리 route) |
| 4 | batch capability 모양: 도구 = blender_execute_code · rollback snapshot · lower · 빈 목록·줄바꿈 이름·1001개·64KB 넘는 글 거절 | 통과 | 단위 |
| 5a | **진짜 bpy** batch.set_transform 100개 = 사이드카 쓰기 1번 · 미리 보기 diff 100 · 후보는 관리 사본에(작품 반영 아님) · route-record recommended=app-code · rollback readback = 시작 | 통과 | 진짜 bpy·사이드카·worker |
| 5b | batch.exec → rollback = 시작 · `import os` → 사이드카 check_code 거절·장면 그대로 · 없는 물체 섞이면 아무것도 안 바꿈 | 통과 | 같음 |
| 5c | 개별 set_transform 100번 → 기록 recommended=app-code·agree=false · rollback = **blocked**(readback ≠ 시작 — 32칸 한계를 정직하게) | 통과 | 같음 |
| 5d | **mcp 길**(진짜 ai-mcp.cjs 직접 길 `blender_execute_code`)로 보낸 `blender.code.execute` + 답 유실 주입 → 프로그램 throw → **rolled-back · readback = 시작**. 대조: 고침(trackMcp)을 빼고 돌리면 같은 시험이 `blocked`("이 run의 Blender 기록이 없는데…") — 고침이 실제로 그 차이를 만든 것을 확인 | 통과 | 진짜 bpy · 진짜 ai-mcp |
| 5e | 원본 .blend sha256 그대로 | 통과 | 같음 |
| 6 | **진짜 pd-serve**: Code Mode 안 pd.engine.apply 한 번(연산 100) → 상자 100 · 엔진 부름 ≤6 · route-record app-code · 엔진 실행 취소 한 칸에 시작 글 바이트 같음 | 통과 | 진짜 Pd 엔진·worker |
등급 경계: 프로그램은 시험이 쓴 JS(**실모델 아님**) · Blender는 bpy 모듈(창 있는 blender.exe 아님) · TD·Max 실앱·Windows·Electron 미검증 · 라우터가 실제 모델 왕복을 줄였는지는 미측정.

## 5. 설계 판단(ASSUMPTION — 사용자 승인 아님)
- **CMO4-UNKNOWN-DEP**: 앱이 둘 이상인데 교환 여부를 모르면 의존으로 보고 code-mode(섞임·순서 오류보다 낫다고 봄). Context가 `crossApp:false`를 주면 앱마다.
- **CMO4-COST**: 비용 상수는 CM-07 PC 1회 판 평균과 이 VM 실측에서 — 표본이 작아 순위 판단(같은 조건 비교)용일 뿐 절대값 주장 아님. 원칙(①~⑦)이 비용보다 먼저이고, 비용은 배치 길이 없을 때(⑥ 뒤쪽)만 길을 가른다.
- **CMO4-CODEMODE-FLAG**: `codeMode` 열림 여부는 opts로만 받음(계약에 칸 없음) — Context의 `recommend(task, ctx)` 자리에서 부르면 기본 true(열림으로 봄). 꺼진 부름에서 정확하려면 Context가 opts를 넘기거나 계약에 칸을 **더해야** 함(cmo-context와 맞출 일).
- **CMO5-BATCH-EXEC**: `blender.batch.exec`(AI가 쓴 bpy 글)를 쓰기 run 기본 허락에 넣음. 근거: 사용자 원문 5절("Code Mode 내부에서도 기존 프로그램의 배치 실행 기능을 호출") + 같은 글을 AI가 이미 직접 MCP `blender_execute_code`로 보낼 수 있고 검사 차례가 같음(새 위험 경로 아님) · 후보(사람 채택 전)·run rollback 안. CM-03의 "raw bpy는 이 run에 없음" 판단을 이 점에서 바꿈 — 승인 필요하면 이것만 빼면 됨(WRITE_CAPS 한 줄).
- **CMO5-BLENDER-JOURNAL-32**: 개별 쓰기 32번 넘으면 run rollback이 시작으로 못 감(사이드카 `MAX_ENTRIES=32` — 실행 전 사본 파일 수 한도). 이번에는 **고치지 않고** 배치를 권하는 근거로 기록만(사이드카 한도를 올리면 디스크·시간이 늘고, 그것은 사이드카 정책 변경 — FIX-OR-FEATURE-01로 물을 일).
- **CMO5-ARTIFACT-ARG**: `{ $artifact }`는 인자 **맨 위 칸**만 풂(깊은 곳은 안 봄 — 놀람 줄이기) · 풀어 낸 뒤 maxArgBytes(256KiB) 그대로라 그보다 큰 것은 여전히 거절(한도는 안 넓힘).
- **CMO5-MCP-TRACK**: mcp 길 추적은 사이드카 기록(code_sha)이 있는 Blender에만. 사용자 설치 Blender MCP(installed-mcp — 같은 앱 안 사이드카 소켓)에 글을 그대로 넘긴다고 봄(PC 미확인). 글을 바꿔 넘기면 기록이 안 맞아 rollback이 blocked로 멈춤(덮지 않음).

## 6. 6절 "재사용 가능한 창작 절차" 확장 — 설계 메모(구현 안 함 · 3절 효과 확인 뒤)
정본 6절: 검증된 절차를 이름 있는 함수로 저장·조합 · 고정 절차 강제 금지 · 절차 안 코드·구조를 열어 보고 고치고 해체·재조합 · **3절(Context) 독립 효과를 먼저 확인한 뒤 확장**. 지금 있는 것: CM-06 `createCreative` 절차 후보(성공 run 저장 → 자동 검증 → 사람만 등록 · 등록해도 실행 안 됨 · AI는 `cm_procedures`로 코드를 읽어 `cm_execute`에 다시 넣음 · 메모리뿐).
제안(미확정 — 사람·총괄 판단 대기):
1. **절차 = 코드 그대로**(숨은 엔진 없음): 등록 절차는 JS 함수 글 + 서명(인자 schema) + 그 안에서 부르는 capability 목록(정적 추출) + 출처 run(lineage). 사람·AI가 글을 열어 고치면 새 버전(옛 것 유지 — 해체·재조합 자유).
2. **Code Mode 안 조합**: worker SDK에 `procedures.get(id)`(글만 돌려줌) · 실행은 host가 고른 절차 글을 프로그램 앞에 붙여 **같은 QuickJS run**에서 → 프로그램이 `await measureShape(...)`처럼 부름. 절차 안의 부름도 **같은 broker·같은 run·같은 허락**(권한을 절차가 넓히지 못함).
3. **라우터와 이음**: 절차 안 반복도 이번 원칙대로 그 프로그램 배치(`blender.batch.*` · `pd.engine.apply`)를 쓰게 검증 단계에서 "개별 부름 N번(같은 앱·같은 capability)"을 경고(막지 않음) · route-record에 절차 id.
4. **6절 예시의 첫 후보**(모두 기존 capability 조합 — 새 capability 아님): 실제 형상·물리량 측정(blender.batch.exec 읽기 글 → 숫자 표 handle) · 매체 간 신호 매핑(handle → app.graph.set_value/pd.engine.apply) · 오디오 패치 검증(pd.engine.render_check) · 후보 생성·비교(cm_explore와 같은 seed·lineage) · 실패 후 상태 재조회(scene.inspect·pd.engine.save readback) · 다매체 기술 유효성 검사(각 앱 readback 묶음).
5. **저장 자리**: 메모리 → 기존 Skill Studio/프로젝트 파일 중 하나(새 저장소를 만들면 사용자 확인 — CM-06 미결 그대로).
6. **효과 측정 먼저**: Context(3절)만 켠 판 vs Context+절차 판을 같은 과제(M01·M03)로 — 절차가 모델 왕복·토큰을 실제로 줄이는지 본 뒤에만 기본 후보로.
위험: 절차가 "고정된 흐름 강제"가 되지 않게 — 안내에 "쓰지 않아도 됨"·글 열람·수정 길을 같이 · 자동 등록·자동 실행 없음(CM-06 규칙 그대로).

## 7. Philosophy fit · Remaining risks
**Philosophy fit**: 넓힌 것 — 한 프로그램의 전체 표현력(bpy 글 하나로 반복·측정·조건)을 Code Mode 안에서도 그대로 쓰게 함(창작 가능성 · Code Mode가 기존 프로그램 능력을 대체하지 않고 조합) · MCP 길 쓰기도 되돌림이 확인됨(원본·되돌리기) · 되돌리지 못하는 경우(개별 32번 넘음)를 거짓 없이 blocked로(정직) · 큰 실제 구조를 요약하지 않고 handle로 이어 씀(정직한 추출 · 실제 구조 보존) · 라우터는 추천만 — 어떤 길·capability도 막지 않음(직접 편집·자유 실험 그대로) · 매체 순서 강제 없음(앱 차례 없음 · 실험은 취향 점수 없이 code-mode로) · 새 패널·새 엔진 없음(기존 AI 카드·broker·사이드카·엔진 재사용). 줄인 것: 없음(직접 길·기존 capability·기본 꺼짐 그대로). 바꾼 판단 하나: CMO5-BATCH-EXEC(raw bpy를 쓰기 run 기본 허락에 — 같은 검사 · 승인 필요하면 한 줄로 되돌림).
**Remaining risks**:
- **실모델에서 라우터가 왕복·토큰을 줄이는지 미검증** — 이 브랜치는 추천·기록·배치 길만. 수용 기준(복합 −30% 토큰·−50% 왕복 등)은 cmo-bench 실모델 판 몫. Context 없이 이 라우터만으로는 모델이 추천을 보지 못함(Context `text`·ai-mcp note가 실어야 함 — cmo-context 몫).
- 라우터 입력(TaskShape)의 질은 Context가 요청 글에서 뽑는 것에 달림(crossApp·inApp·bulk 오판이면 추천도 틀림 — 그래도 막지 않으니 모델이 다른 길을 고를 수 있음).
- 비용 상수는 표본 작음(PC 1회 판 · VM 3회) · Windows·PC Blender(blender.exe 사이드카)에서 사이드카 부름 비용 미측정.
- `cm-bench.test.cjs` B09 기대를 `blocked` → `rolled-back`으로 바꿈(이 브랜치 고침 때문 — cmo-bench와 합칠 때 그쪽 하네스 요약·문서의 "B blocked" 서술도 맞춰야 함).
- TD·Max 배치·rollback은 기존 그대로(가짜 허브 등급) · Max 배치 도구 없음 — 많은 Max 물체는 여전히 하나씩(비용 비교로 code-mode 루프).
- `shell.test`의 cw:cm-adopt IPC 실패는 기반에서도 남(이 브랜치 밖 — 따로 볼 일).

Implemented by: Claude(claude/cmo-router) · Reviewed by: 없음(독립 검토 전) · Verified with: 4절 명령 + `node tools/cm-opt-measure.cjs 3` · 증거 등급: 단위 + 진짜 bpy·진짜 사이드카·진짜 ai-mcp 직접 길·진짜 pd-serve·진짜 worker — 실모델·Windows·실 TD/Max 없음 · 쓴 스킬·부가기능: 없음(프로그램 기능 · 시험 장면 gn-a.blend 사본만) · Approval pending: main 병합 · CMO5-BATCH-EXEC · 사이드카 32칸 한도(FIX-OR-FEATURE 질문 거리) · 기본값(꺼짐 유지) · 다음: cmo-context가 `recommend: recommendRoute`를 끼우고 Context text에 route·inner를 실음 → cmo-bench A/B+/C+/H 판.

---

## D5 / FC-10 과제별 라우터(2026-12-02 · 사용자 승인 '과제별 라우터' · 정본 `docs/working/spec/D1-D9_APPROVED_20261202.html` D5)

읽은 원문: D5 사양 전문 · `CODE_MODE_CM08_REBENCH_20261202.md` 전문 · DECISION_REQUESTS CM-08 사용자 답 · 재벤치 `cm-bench-results/2026-12-02-pc-cm08-rebench/summary.md`.

**바뀐 것(위 4절 Router와의 관계):** 위 `recommendRoute`(cm-route.cjs)는 그대로 둔다(벤치 H·옛 시험). 제품 AI 부름은 새 `desktop/cm-task-route.cjs`가 **추천 대신 그 부름의 도구 묶음을 고른다** — Direct = 직접 도구만(재벤치 A), Code Mode = cm_*만(재벤치 C+). H(둘 다 + 추천 글)는 재벤치에서 B09 오추천·M01 무시(3/3)가 나와 제품 길에서 뺐다.

| 근거(사양: 의존 왕복·중간 데이터·후보 반복) | 길 |
|---|---|
| 후보 반복(독립 후보 여럿 생성·측정·보관) | Code Mode |
| 여러 엔진 사이 중간 값 의존(한 앱에서 잰 값으로 다른 앱을 지음) | Code Mode |
| 한 앱 결과로 다음을 정하는데 그 앱에 논리 배치 도구 없음(Max) | Code Mode |
| 단일 변경 · 기존 일괄 도구(물체 100개도) · 단일 앱 복구 · 값 의존 없는 여러 앱 · 요청 없음 | Direct |

- 글 길이·물체 수만으로 고르지 않음(시험: 긴 단일 요청 = Direct · B02 100개 = Direct). B09의 "if"·verify는 복구(Direct)로 봄.
- 실측 피드백: 재벤치 n=3 기준값(PRIORS — summary.md와 같은 값인지 시험이 대조)을 이유 글에 보임 · 이 실행의 부름(도구 수·시간·복구) 양쪽 n≥3이고 다른 길이 정규화 비용 0.8배 미만·성공률 같거나 높을 때만 Auto가 뒤집음. 창작 품질·취향 점수 없음.
- 지원 능력·권한 먼저(T04): 사람이 고른 길이 그 부름에 없으면(cm_execute 없음·capability 없는 앱·쓰기 꺼짐·직접 도구 없음) **막음**(부름 안 함, 이유) · Auto는 되는 길로(status switched). 부름 중에도 그 길 밖 도구는 거절.
- 결과 불명 쓰기(T05): '보냈는데 답 없음'이 남은 앱은 다음 부름에서 읽기 도구로 확인하기 전까지 그 앱 쓰기를 거절(다시 안 보냄) · 그동안 Auto는 Direct · 사람이 고른 Code Mode는 막음.
- 전환(T06): AI 카드 '다음 부름은 Direct/Code Mode로' = 다음 부름 한 번(설정 그대로) · 앞 부름의 미채택 후보 id를 전환 기록에 남기고 취소·되돌리기를 부르지 않음.
- 설정: 같은 줄·같은 통로(`cw:code-mode-set`)에 `mode`(auto·direct·code-mode)·`next` 더함. 옛 `{on:false}` 기억 = Direct · 옛 켬 = Auto. 환경변수는 Code Mode를 쓸 수 있게 할 뿐 길을 정하지 않음.
- TaskRoute(실행 기록 — 작품 Undo 아님): requestedMode · selectedRoute · reasons · capabilities · policyVersion(`d5-route-1`) · transactionId(부름 id) · status · metrics(routerMs·routerTokens 0·toolCalls·rejected·unknown·reads·ms) + class·signals·held·switch·candidates·estimate.
- 벤치 arm `R`(tools/cm-bench-host.cjs): 같은 규칙으로 과제마다 A 또는 C+ · runs.jsonl `taskRoute`에 고른 길·라우터 ms·토큰 0.

**ASSUMPTION D5-SWITCH-BOUNDARY:** 부름 안에서 도구 목록을 바꾸지 않음(프록시에 list_changed 없음 · CLI `--allowedTools` 시작 때 고정) — 전환은 부름 경계. **ASSUMPTION D5-FEEDBACK-MEM:** 실측 피드백은 데스크톱 실행 동안 메모리만. **ASSUMPTION D5-COST-TEXT:** 제품 부름은 CLI `--output-format text`라 실제 토큰 수가 없음 — 카드는 '추정(재벤치)'과 '이번 실측(도구 수·시간)'을 나눠 씀.

**시험 등급:** `desktop/cm-task-route.test.cjs` — T01·T02·T03·T04 규칙 = 단위(재벤치 실제 프롬프트) · T03·T04·T05·T06 부름 = 진짜 createAiMcp·쓰기 façade·QuickJS + 상태 있는 가짜 Max 허브 · T07 = 재벤치 실측을 라우터가 고른 칸으로 다시 셈(복합 M01·M03 평균 입력 토큰·왕복 A 대비 절반 미만 · 단순 과제 A 그대로 · 성공률 같음 · 전체 평균 H보다 낮음) — **새 측정 아님**. 화면 = `code-mode-setting.test.ts`·`ai-route-line.test.tsx`(단위) · `e2e/code-mode-setting.spec.ts`·`e2e/d5-route-card.spec.ts`(e2e-fake 다리). 벤치 arm R 배선 = 가짜 CLI + 진짜 pd-serve(B04 Direct·B06 Code Mode).

**남은 것:** D5-T08(라우터 비용 포함 PC 실모델 재벤치 · 새 과제·Pd·TD) — 구독 한도 안·종량제 0·자동 재시도 0, PC 에이전트와 겹치지 않게 총괄 확인 뒤. 실측 피드백 디스크 보관. 부름 안 전환(list_changed 확인 뒤). TD 과제(B03·M02)는 하네스에 TD가 없어 미측정.

### D5 검토 1차 고침(REVIEW_CLAUDE_D4D5_1_20261202 · REVISE)
- E1: 결과 불명 쓰기를 **그 부름에도 바로** held에 넣음(같은 부름 안 재전송 거절 · 허브 1번). Code Mode 안쪽 부름(broker mcp 길 → ai-mcp session().call)도 같은 규칙(`TR.inner`). cm_execute 답에 unknown·blocked가 보이고 앱을 모르면(Blender native 길 등) 보수적으로 그 부름의 다음 cm_execute를 거절하고 다음 부름은 모든 앱 읽기 먼저('*').
- E2: 성공 = 도구 오류·결과 불명 없이 끝난 부름(status done) — 오류 부름은 failed/done-with-errors. 비용은 성공 부름만으로 비교(빨리 실패해도 싸 보이지 않음). 뒤집기는 다른 길 성공률 1·마지막 부름 성공일 때만, 다른 길의 최근 부름이 실패하면 규칙 길로 돌아감(고착 없음).
- E5: '→·보내' 낱말 + 엔진 둘만으로는 의존 아님 — 한 곳에서 읽거나 잰 값을 다른 곳에 쓰는 말이 있어야 Code Mode. 정해진 값 한 번 보내기·사람이 의존 없다고 적은 요청은 Direct.
- 2차 N1: 앱 모르는 결과 불명('*')은 그 부름의 앱으로 펼쳐 held(any) — 그 앱들을 모두 읽어 확인하면 '*'를 지움(예전엔 영원히 남아 그 실행 동안 Code Mode가 막힘). 시험 R4.
- 3차 N1(부류 전체 — 결과 불명 기록이 '확인되지 않은 쓰기 대상'보다 일찍 풀리는 모든 길):
  - '*' 없앰: 앱 모르는 결과 불명은 그 부름에서 닿던 앱 **모두**(요청 앱 ∪ 직접 도구 앱 ∪ Code Mode capability 앱 · 없으면 다섯 앱)를 앱마다 기록. 그 앱을 읽어 확인해야만 그 앱만 풀림.
  - held = 이 부름에서 어떤 길로든 닿는 앱의 기록 전부(요청 글이 말하지 않아도). 쓰기 거절은 그 부름 held뿐 아니라 남은 기록 전부(동시 부름이 남긴 것 포함). 기록이 남은 동안 cm_execute 거절.
  - 확인 = 오류·답 없음이 아닌 읽기 도구(pd_init·max_check_*는 확인 아님).
  - 재시작: Electron userData/cm-pending.json에 바뀔 때마다 씀(작품 데이터 아님) · 다시 켜면 되살림(카드에 '다시 켜기 전 기록') · 파일이 깨지면 모든 앱 확인 먼저. Electron 밖(시험·벤치)은 메모리만(view persist:false).
  - 재연결: 안 붙은 앱의 기록은 그 부름을 막지 않고(닿지 않음) 다시 붙으면 held.
  - 공격 시나리오 A1~A9 = desktop/cm-task-route.test.cjs '검토 3차'.
- 4차(PASS · P3 둘):
  - D5-4-1: 저장(cm-pending.json) 실패를 기록에 반영 — `persist`는 마지막 저장이 됐을 때만 true, 실패면 `saveFailed`. 카드: "결과 불명 기록을 디스크에 못 씀 — 지금은 막지만 데스크톱을 다시 켜면 이 기록을 잃어요". 실행 중에는 메모리 기록이 그대로 막음.
  - **D5-4-2 한계(앱 단위 확인)**: 결과 불명 쓰기의 '확인'은 **앱 단위**다 — 그 앱의 읽기 도구가 한 번 정상으로 답하면 풀린다. 쓰기가 바꾼 물체를 골라 읽었는지는 보지 않는다(엉뚱한 물체를 읽어도 풀림). 맹목 재실행(확인 없이 같은 쓰기를 다시 보냄)은 막지만, 읽은 내용을 보고 다시 쓸지 정하는 것은 모델·사람 몫이다. 카드에도 "확인은 앱 단위"를 보인다. 물체 단위 확인은 쓰기 도구마다 대상 꼴을 알아야 해 다음 작업(새 기능 — 필요하면 사용자 확인).
