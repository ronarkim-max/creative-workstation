# CODE-MODE-HYBRID-01 · CM-00 — 기존 capability 인벤토리 · 기준선 · 신뢰 경계·위협 모델 · 격리 ADR 후보 · 수용 기준
작성 2026-11-25 KST · Claude(claude/cm-core) · 기반 claude/ui-r5(f0f5ac34) · 정본 설계: [CODE_MODE_HYBRID_ARCHITECTURE_20261125.md](CODE_MODE_HYBRID_ARCHITECTURE_20261125.md) 1·3·6·7·10절.
상태: 조사·측정 기록. 구현 완료나 실앱 검증 주장이 아니다. 증거 등급: **코드**(최신 HEAD에서 읽음) · **단위/가짜**(이 저장소 시험 — 가짜 허브·가짜 Max·fake CLI) · **실엔진**(pd-serve 진짜 Pd C 엔진, 클라우드 리눅스) · **PC 실측**(Windows PC, 다른 세션 기록) · **미검증**.

## 1. 설계 1절 근거 재확인(최신 HEAD)
| 근거 | 설계 1절 관찰 | 최신 HEAD에서 확인한 것 | 차이 |
|---|---|---|---|
| desktop/ai-mcp-cli.cjs | Claude만 MCP, Codex는 이유 | 그대로: `prepareFor`는 `cli:claude`만, Codex는 "아직 MCP를 붙이지 않았어요(Claude만)". Claude 인자 `--strict-mcp-config --allowedTools mcp__cw__* --disallowedTools Bash,Edit,Write,MultiEdit,NotebookEdit,WebFetch,WebSearch,Task --permission-mode default` | 없음. 플래그는 ASSUMPTION AI-MCP-CLI-FLAGS(PC `claude --help` 확인 전) |
| desktop/ai-mcp.cjs | 세션별 정책·MAX_CALLS=120·fallback·기록·Undo | 그대로. **오늘 바뀜**: Pd `pd_apply`/`pd_run_code` + 옛 Pd 만들기·잇기 도구가 patch-control 거래로(route `patch-control`/`direct-tx`). PC-CARD-01 `parts`(앱별 부름 칸)로 동시 부름 기록 분리 | CM-01에서 정책을 `cm-policy.cjs`로 뽑음(동작 그대로) |
| desktop/ai-mcp-proxy.cjs | stdio→일회용 토큰 localhost, text 중심 | 그대로(`content:[{type:'text'}]`, `isError`) | 구조화 결과는 broker `CallResult`로(프록시 글은 호환 유지) |
| desktop/mcp-ai-build.cjs | TD 틀+선언형, Max 제한 오브젝트·float | 그대로(`validTdBuild`·`maxArgs`·`MAX_OBJ_TYPES`) | 없음 |
| desktop/ai-mcp-pd.cjs | allowlist·FUDI 검사·params 변환 | 그대로 + `pdLegacyOps`(옛 도구 → patch-control 연산) | 없음 |
| integrations/blender_sidecar.py · blender_mcp_socket.py | 내장 Blender 경로 | 9876 소켓은 앱이 부름 동안만 엶 · `execute_code`는 `check_code`(ALLOWED_MODULES bpy·mathutils·bmesh·math·random) + 제한 builtins · 실행 전 장면 기록(journal) → `revert(entry)` · bpy는 사이드카 작업 줄 하나 | 없음 |
| desktop/mcp-hub.cjs · integrations/mcp_hub.py | 설치 서버 허브 | 그대로: 짓기 파일은 `into:'own'`만, Max 짓기 실패 시 이번 짓기 것만 지움(`roll_back`) | 없음 |
| **새**: desktop/patch-control*.cjs | (설계 시점 없음) | 엔진 중립 연산 8종 + `runTx`(사전 검사 → dryRun 미리 보기 → 적용 → 구조 비교 → 실패 시 snapshot 복원 · `rollback.exact`) · Pd/Max 어댑터 | CM-04 Pd·Max의 기반 — 다시 만들지 않음 |
| **새**: patch-control-code.cjs | — | Code Mode: vm 문맥 + **따로 프로세스**(`node --permission`, fs 읽기=자기 파일만, 쓰기·자식·worker 막힘, 128MB, 시간 넘으면 SIGKILL) → **연산 목록(데이터)만** 돌려줌 | 아래 4절 T-03·T-04(실측 틈) |
| **새**: pd-mcp-server.cjs · pd-app-tx.cjs · app/tools/pd-dsptest | — | 독립 Pd MCP(41 도구, 메모리 undo/redo·기준점) · 앱 안 Pd 거래(CAS `expect` · 작품 명령 한 번 = 실행 취소 한 칸 · dsptest 따로 프로세스) | CM-04 Pd route |
| app/src/app/undo-group.ts · external-tx.ts · ext-state* | — | `runGrouped`(여러 앱 걸음 = 실행 취소 한 칸, 실패 시 보상, needs-person) · PK-18 외부 쓰기 거래(CAS·unconfirmed) · EXT-STATE(저장 시 바깥 상태 · 다시 열면 차이만 고르기) | Broker의 commit/rollback은 이것에 잇는다(새 Undo 금지) — CM-05 |
| PR #121 | Creative Exploration Engine | **Draft·문서만**(구현 없음) | 계약 연결만 후속(CM-06) |

## 2. 기존 capability 인벤토리(직접 MCP 길 `mcp__cw__*` — 앱·도구별)
route 표기: **hub** = 사용자가 설치한 MCP(허브) · **direct** = 앱이 바로(같은 이름·인자) · **pc** = patch-control 거래. Undo = `undoLast`(AI 부름 단위) 또는 앱 실행 취소.

| 앱 | 도구(=CM capability id) | 기능 / 입력 | effect · 소유권 | 권한 검사(이제 cm-policy) | Undo 방식 | route | 증거 등급 |
|---|---|---|---|---|---|---|---|
| blender | blender_get_scene_info (`blender.scene.inspect`) | 장면 정보 / {} | read · 앱 관리 장면 사본 | 열린 장면 있어야 노출 | — | hub → direct | 코드·단위(가짜 사이드카) · 실bpy는 sidecar 시험 · PC 실측 미확인(이번) |
| blender | blender_get_object_info (`blender.object.inspect`) | 물체 하나 / {name} | read | name 글 | — | hub → direct | 같음 |
| blender | blender_execute_code (`blender.code.execute`) | bpy 코드 / {code} | write-owned · 앱 관리 사본 | code 글 · 사이드카 `check_code`·제한 builtins | **snapshot**(실행 전 장면 journal → revert entry) · PK-18 실행기 멈춤이면 lost 표시 | hub → direct | 코드·단위 · 실bpy(사이드카 시험) |
| app | app_read_work (`app.work.read`) | 작품 노드·연결 읽기 | read | 짓는 중일 때만 노출 | — | direct(app-work-main) | 단위(가짜 화면) · e2e 일부 |
| app | app_apply_steps (`app.work.apply`) | steps 1~64 | write-owned · 작품 문서 | steps 1~64(appArgsProblem) · 화면 planFromAI 검사 | **inverse**(작품 실행 취소 한 칸) | direct | 단위·e2e |
| app | app_recipe (`app.recipe.apply`) | 시작 조각 4종 | write-owned | name ∈ RECIPES | inverse(한 칸) | direct | 단위 |
| app | app_music (`app.music.apply`) | 시퀀서 ops 1~64 | write-owned | ops 1~64 | inverse(한 칸) | direct | 단위 |
| max | max_get_* / list_* 등 읽기 (`max.mcp.<tool>`) | 설치 maxmsp-mcp 읽기 | read | 읽기 접두 + 서버가 실제로 가진 도구 | — | hub | 단위(가짜 Max) · PC 실측: Max 왕복 p50 1.3/p95 2.9 ms(CURRENT_STATE 11-25) |
| max | max_check_signal_safety (`max.signal.check`) | 신호 안전 | read | — | — | hub | 가짜 Max |
| max | max_add_max_object (`max.object.add`) | 물체 더하기 | write-owned · varname `cwai_` | varname 꼴·중복 · float 인자 보존(maxArgs) | **inverse**(더한 varname 지움) | hub | 가짜 Max · 실Max 일부(PC, 이전 세션) |
| max | max_connect_max_objects (`max.object.connect`) | 잇기 | write-owned | 한쪽은 이번에 더한 것 | inverse(물체 지우면 선도 사라짐) | hub | 가짜 Max |
| max | max_set_number·set_message_text·set_object_attribute (`max.object.set_*`) | 값 | write-owned | 이번에 더한 것만 | **none**(값 되돌림 없음 — 물체째 지움으로만) | hub | 가짜 Max |
| max | max_remove_max_object (`max.object.remove`) | 지우기 | write-owned | 이번에 더한 것만 | 기록에서 뺌 | hub | 가짜 Max |
| td | td_get_*/list_*… (`td.mcp.<tool>`) | TDMCP 읽기 | read | 읽기 접두 + 서버 도구 | — | hub | 가짜 허브 · PC 실측: TD 왕복 p50 7.6/p95 10.3 ms(11-25) |
| td | td_build (`td.network.build`) | 선언형 nodes/connect | write-owned · `/cw_ai` | `validTdBuild`(종류·이름·식) · AI 코드 직접 금지 | **inverse**(만든 경로 지움 tdUndoCode) · 답 없음이면 unknown 표시 | hub(execute_code에 틀 코드) | 단위 · PC 일부 |
| pd | pd_read_canvas (`pd.canvas.read`) | 앱 안 Pd 다시 읽기 | read | — | — | direct | 단위·실엔진 |
| pd | pd_apply (`pd.patch.apply`) | 연산 목록 거래 · dryRun · spec | write-owned · 앱 Pd 트랙 | patch-control shapeErrors+preflight(진짜 Pd로 상자·입출구) · CAS | **snapshot/inverse**(작품 set 한 번 = 실행 취소 한 칸 · 실패면 안 넣음) | pc | 실엔진(pd-serve) · dsptest |
| pd | pd_run_code (`pd.patch.code`) | JS → 연산 목록 → 같은 거래 | write-owned | 위 + 격리 프로세스 | 같음 | pc | 실엔진 |
| pd | pd_init·pd_create_*·pd_connect·pd_disconnect·pd_set_dsp·pd_send_message·pd_clear_canvas·pd_resync_index·pd_get_state (`pd.mcp.<tool>`) | jfboisvenue 이름 | create/connect → write-owned · send → **external-side-effect**(실시간 값) | PD_TOOLS ∩ 서버 · x·y ≤ 10000 · FUDI 낱말 꼴 · pd_init project_dir 뺌 | 부름 전 mark로 revert · send는 되돌리지 않음 | hub → direct-tx → direct | 단위·실엔진 |

모두 공통: 세션(=CLI 부름 하나) 상한 MAX_CALLS=120 · 일회용 토큰 · 사람이 뺀 앱은 묻지도 켜지도 않음(PICK-APPS-01) · 답 글 10만 자 자름.
따로 도는 Pd MCP 서버(pd-mcp-server.cjs, 41 도구 — 기준점·undo/redo·배열·로그)는 앱 부름 'cw'에 붙지 않는 독립 길(Claude Code가 직접 붙임) — CM-04에서 registry에 등록 후보.

## 3. 현행 기준선(이 세션 실측 · 클라우드 리눅스 Node 22.23.4)
| 항목 | 값 | 등급 |
|---|---|---|
| 노출 도구 수(모든 앱 켬, 표본 서버 Max 6·TD 2 도구) | 34(blender 3 · app 4 · max 6 · pd 19 · td 2) — 실제 Max/TD는 서버 도구 수에 따라 늘어남 | 코드 |
| 세션 호출 상한 | MAX_CALLS = 120 | 코드 |
| 정책 판정 비용 `checkCall` | 0.64 µs/호출 | 단위 |
| 프록시 띄우기 + initialize | 37 ms | 단위(진짜 프록시 프로세스·가짜 다리) |
| 프록시 tools/call 왕복(가짜 다리, 200회) | p50 0.08 ms · p95 0.36 ms | 단위 |
| Code Mode 격리 프로세스(상자 100 + 연결 99 → 연산 목록, 5회) | p50 67 ms · 최대 132 ms (같은 vm 프로세스 안 2.0 ms → 비용 대부분이 프로세스 띄우기) | 단위 |
| broker 경유 vs 직접 길 같은 읽기 도구(가짜 허브, 55회) | 직접 p50 0.002/p95 0.018 ms · broker p50 0.013/p95 0.29 ms(run 확인·schema·정책·journal 포함 — 더해지는 것 ≈ 0.01 ms) | 단위 |
| TD / Max 실제 왕복 | TD p50 7.6/p95 10.3 ms · Max p50 1.3/p95 2.9 ms (각 20/20) | PC 실측(11-25 12:35 CURRENT_STATE — 이 세션이 잰 것 아님) |
| 모델 토큰·왕복 수 | 미측정(CLI usage 필요 — CM-07) | 미검증 |
재현: `/tmp`의 일회용 측정 스크립트(저장소에 안 넣음) — 같은 수치는 `node --test desktop/cm-broker.test.cjs`의 시간 줄로 일부 다시 확인 가능.

## 4. 신뢰 경계 · 위협 모델
경계(바깥 → 안): ① 모델이 쓴 글/코드(믿지 않음) → ② Claude CLI(strict MCP·도구 허락 목록) → ③ 프록시 stdio(아무 권한 없음, 토큰 전달만) → ④ 앱 본체 다리(토큰·run 확인) → ⑤ **cm-policy + broker**(유일한 판정) → ⑥ route(허브·사이드카·FUDI·patch-control) → ⑦ 진짜 앱(Blender 사본·TD /cw_ai·Max cwai_·Pd 트랙). 렌더러는 코드를 못 보냄(기존). 도구 답·설명·레퍼런스 글은 ⑤에서 권한 근거가 되지 않음.

| # | 위협 | 지금 막는 것 | 남은 틈 · 다음 |
|---|---|---|---|
| T-01 | 다른 로컬 프로그램이 다리 포트에 붙음 | 127.0.0.1 · 일회용 토큰 · 부름 끝나면 닫음 | — |
| T-02 | 위조·남의 runId / 끝난 run으로 call | (CM-01) broker run 표 — 모르는 id = run-unknown · 끝남 = run-ended · 시한 | 시험 cm-broker.test.cjs |
| T-03 | **vm 탈출**(호스트 함수의 constructor로 호스트 Function) | 바깥 프로세스가 경계(`--permission`) — 실측: 탈출은 **된다**(process 얻음) · 그러나 파일 읽기/쓰기·자식 프로세스는 ERR_ACCESS_DENIED | 결과가 연산 목록(데이터)뿐이고 사전 검사를 거침 |
| T-04 | **격리 프로세스의 네트워크·환경변수**(실측 11-25): 탈출한 코드가 `net.connect` 가능 · `process.env` 전부(228개) 읽힘 — `opsFromCodeIsolated`가 `env: {...process.env}`로 띄움 | Node 22 권한 모델은 네트워크를 안 막음(파일 머리말에 적힌 한계) — env 상속은 적혀 있지 않던 것 | **결함 후보**: 비밀이 env에 있으면 밖으로 샐 수 있음. FIX-OR-FEATURE-01로 사용자에게 물음(권장: "코드로" — 격리 프로세스를 최소 env(PATH 없음·ELECTRON_RUN_AS_NODE만)로 · 네트워크는 OS 격리 ADR에서). CM-02 worker는 처음부터 최소 env |
| T-05 | 권한 밖 앱(사람이 뺀 앱) 호출 | PICK-APPS-01(묻지도 켜지도 않음) · toolList에 없음 · checkCall '쓸 수 없는 도구' | broker는 run.allowedApps로 한 번 더(app-not-allowed) |
| T-06 | 사람 소유물 덮어쓰기 | Max cwai_만 · TD /cw_ai만 · Blender 사본 · Pd CAS · app 작품 명령 검사 | 사용자 직접 편집 경쟁 = revision 검사(broker STALE_REVISION, CM-05에서 앱별 revision 공급) |
| T-07 | 무한 루프·메모리 폭증 | vm timeout · 128MB · SIGKILL · 연산 2만 · 출력 64MB 끊음 | worker CPU/RAM 한도는 CM-02 |
| T-08 | 거대 출력·거대 인자 | 답 글 10만 자 · 프록시 1MiB 줄 | broker maxOutputBytes(64KiB 기본)·maxArgBytes(256KiB) → output-too-big/args-too-big |
| T-09 | prototype pollution(`__proto__` 칸) | JSON.parse는 자기 칸으로 둠 | validate가 `__proto__`·constructor 칸 거절 |
| T-10 | 응답을 통한 지시 삽입 | 정책은 글을 해석하지 않음 | broker는 답 글을 data로만(권한 바꾸지 않음) |
| T-11 | 동시 run 기록 덮어쓰기(옛 global last) | PC-CARD-01 parts | journal: runId/callId 별, last()는 뷰 |
| T-12 | 타임아웃 뒤 재시도로 두 번 쓰기 | TD 답 없음 → unknown 기록 | broker는 자동 재시도 없음 · `unknown` 상태 · readback은 CM-05 |
| T-13 | 경로 탈출·명령 주입 | Pd 낱말 꼴·receiver 꼴 · TD 이름 꼴 · 셸 없음 | CLI route는 아직 없음(argv allowlist는 CM-04 이후) |

## 5. 격리 기술 ADR 후보(결정은 CM-02 · 새 설치가 필요한 것은 BLOCKED)
| 후보 | Windows 패키징 | CPU·RAM 강제 종료 | 파일·자식·네트워크 | 호스트 API 노출 | 라이선스·설치 | 판정 |
|---|---|---|---|---|---|---|
| A. Node `vm` 단독 | 그대로 | timeout만(비동기 무한대기 못 끊음) · RAM 없음 | 막지 못함(탈출 실측) | 탈출 시 전부 | 없음 | **불가**(보안 경계 아님 — 설계 6절) |
| B. 별도 Node 프로세스 + `--permission`(지금 patch-control-code) | Electron을 `ELECTRON_RUN_AS_NODE=1`로(새 설치 없음) · PC 실측 필요 | SIGKILL·`--max-old-space-size` | 파일·자식·worker 막음 · **네트워크 안 막음** · env는 넘기는 것만 | stdin/stdout JSON | 없음 | **권장 출발점**(+ 최소 env · 출력 상한 · 동시 2) — 네트워크 틈은 C/D로 보완 또는 한계 명시 · Electron 안 `--permission` 동작은 **미검증(PC)** |
| C. B + QuickJS/WASM(quickjs-emscripten 등) | wasm 파일 동봉 | 인터프리터 수준 중단·메모리 상한 | 엔진에 호스트 객체가 없음 → 네트워크도 없음 | 넘긴 함수만 | **npm 새 패키지 설치 필요 → BLOCKED**(승인 전) · MIT 계열 확인 필요 | 승인되면 가장 강한 언어 경계 후보 |
| D. OS 격리(Windows Job Object·AppContainer / 리눅스 seccomp·네임스페이스) | 앱 권한·서명 영향 · 네이티브 코드 필요 | 강함 | 네트워크까지 | — | 네이티브 모듈·권한 → **BLOCKED** | 장기 후보 |
| E. Node `worker_threads` | 그대로 | resourceLimits · terminate | 같은 프로세스 권한(막지 못함) | 같음 | 없음 | 경계 아님(B 안에서 보조로만) |
| F. WSL2/컨테이너 | 사용자 PC 설치 의존 | 강함 | 강함 | — | 설치 필요 → **BLOCKED** | 범위 밖 |
권장(제안, 미확정): **B를 기본**으로 하고 `env`를 비우고 네트워크 틈은 "worker 코드는 연산·capability 호출 요청(데이터)만 돌려주고 실제 효과는 호스트 broker가" 구조로 줄인다. C는 설치 승인 요청 대상(USER_ACTION_QUEUE에 올릴 것 — CM-02 몫).

## 6. 테스트 가능한 수용 기준(CM-01 — 이 브랜치에서 시험으로)
- AC-01-1 기존 MCP 시험 회귀 0: `node --test desktop/ai-mcp.test.cjs desktop/patch-control.test.cjs desktop/pd-app-tx.test.cjs desktop/mcp-ai-build.test.cjs desktop/mcp-hub.test.cjs` 전부 통과.
- AC-01-2 같은 인자·권한 검사가 두 경로에 동일: 같은 (도구, 인자, 세션 상태) 표에 대해 직접 길(ai-mcp `_call`)의 거절 글 = broker `error.detail`, 통과 여부도 같음.
- AC-01-3 권한 밖 앱 거절: run.allowedApps 밖 · 사람이 뺀 앱 · 연결 안 된 앱 → rejected(app-not-allowed / capability-unknown), 프로그램에 아무것도 안 감.
- AC-01-4 위조 runId 거절: 만들지 않은 id · 끝난 run · 시한 지난 run → rejected, route 안 부름.
- AC-01-5 journal 동시성: 두 run을 섞어 돌려도 각자 call 목록이 자기 것만 · callId 겹침 없음 · last()는 마지막으로 끝난 run 뷰.
- AC-01-6 registry: 등록 ∩ 연결만 search/describe에 나옴 · 서버가 광고한 schema로 권한이 생기지 않음 · 틀린 capability 등록 거절.
- AC-01-7 patch-control route: broker → runTx(사전 검사·dryRun·적용·rollback) 그대로 · Code Mode는 opsFromCodeIsolated 그대로.
- AC-01-8 한도: run maxCalls · 세션 MAX_CALLS · maxOutputBytes · maxArgBytes · schema 위반 → rejected.

## 7. 기존 규칙과 충돌(표시만)
- 지시의 `desktop/cm/` 하위 폴더 ↔ 포장(desktop-package.ps1 한 층)·바깥 시험 glob(한 층): **평평한 `desktop/cm-*.cjs`로**(ASSUMPTION CM-FLAT).
- 11-18 "항상 MCP" ↔ Code Mode 기본: 설계 1절 해석(MCP 유지 + Code Mode 조합 계층) 그대로 — CM-01은 MCP 길을 바꾸지 않음.
- T-04(격리 프로세스 env·네트워크)는 PD-MCP-PORT-01 작업물의 한계로, 고치기 전에 FIX-OR-FEATURE-01 질문 필요.
