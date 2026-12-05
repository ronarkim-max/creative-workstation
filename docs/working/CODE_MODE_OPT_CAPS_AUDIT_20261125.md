# CMO-CAPS — Code Mode 기본 허락 전수 조사(Blender·TD·Max·Pd·Renat 그래프) · bpy 일괄·Max 쓰기 기본 허용
작성: 2026-11-25 KST · Claude(claude/ui-r5 — 18:18 서브에이전트 브랜치 claude/cmo-caps는 GitHub에 올라오지 않아 처음부터 다시 함) · main 병합 없음

## 사용자 결정(DECISION_REQUESTS.md 11-25 18:18 — 요지)
1. AI가 쓴 Blender bpy 일괄 실행을 Code Mode 쓰기 **기본 허용** — 기존 MCP와 같은 코드·권한·소유권 검사·원본 보호, 사람 채택 전 후보, 공통 broker·변경 기록 우회 금지.
3. Max 쓰기를 Code Mode 기본 허용 + 5매체의 기존 허용 기능 중 Code Mode 누락 **전수 조사** — 권한 확대·검사 완화 금지, 연결·소유권·기록·revision·Undo·복구 확인.

읽은 원문(이 단계): 위 결정 · CODE_MODE_OPTIMIZATION 정본 전문(3·5·10절) · 코드: cm-policy(toolList·checkCall — 직접 길 허락의 정본)·cm-registry(BUILTIN·familyCap)·cm-write(WRITE_CAPS)·cm-run-tx(begin 기본 허락)·cm-write-facade(aiMcpWriteHook)·ai-mcp(call·direct·undoOne)·ai-mcp-td·connections-mcp(Max 짓기 readback)·cm-adopt-main·cm-work·undo-group·pd-bridge(mark·revert).

## 1. 조사 방법
직접 MCP 길이 AI에게 주는 도구 = `toolList(av)`(다섯 매체 모두 붙은 av로 계산) → 각 도구의 capability(등록부 `forTool` · Code Mode 판 `withWrites`) → Code Mode run 기본 허락(`cm-run-tx begin`: 읽기 + `WRITE_CAPS` + `DEFAULT_EXTRA`). 계산 스크립트로 뽑음(이 문서 2절 표 = 그 출력).

## 2. 결과 표 — 직접 길이 허락하는 쓰기 중 Code Mode 기본 허락에 없던 것
| 매체 | 직접 도구 → capability | 전(18:18) | 지금 | 근거·방법 |
|---|---|---|---|---|
| Blender | blender_execute_code → `blender.code.execute` | 기본 밖 | **기본 허락** | 결정 1. `blender.batch.exec`와 같은 도구·같은 검사(공통 정책 → 사이드카 check_code·제한 builtins) · Code Mode run 체크포인트(CMO-BTX)에 들어감 · 후보까지 |
| Blender | (batch.exec·batch.set_transform·set_transform) | 기본 허락 | 그대로 | CMO-5 |
| Renat 그래프 | app_apply_steps → `app.work.apply` | 기본 밖(mcp — 바로 넣음) | **기본 허락(후보로)** | Code Mode 안에서는 같은 단계 말을 **run 후보**로(`routes:['native']` · `ownership app:work-candidate` · 같은 planFromAI 미리 보기 · 채택 = 작품 명령 한 칸). 바로 넣는 mcp 길은 Code Mode에서 안 씀(사람 채택 전 반영 금지) |
| Renat 그래프 | app_recipe → `app.recipe.apply` · app_music → `app.music.apply` | 기본 밖 | **11-26 기본 허락(후보로) — 7절** | (11-25 당시) 둘 다 작품에 바로 넣는 길뿐(후보 미리 보기 질문 `cm-preview`는 단계 말만 받음). 후보로 만들려면 레시피 펼치기·시퀀서 연산의 미리 보기 층이 새로 필요 — FIX-OR-FEATURE-01 |
| Max | max_add_max_object·connect·set_number·set_message_text·set_object_attribute·remove → `max.object.*` 6개 | 기본 밖 | **기본 허락** | 결정 3. mcp 길 = 그 AI 부름의 **같은 call**(공통 정책 checkCall · 소유권 `cwai_` + 이번 부름에 AI가 더한 것만 · 호출 상한 공유) · run이 더한 varname을 **보내기 전에** 기록 · 실패·취소·버림 = 직접 길 AI 카드와 같은 `undoOne`(허브 remove) → `get_objects_in_patch` 다시 읽어 `"varname"` 남았는지 확인(못 읽거나 남으면 blocked) · 채택 = Ctrl+Z 한 칸의 `cm-ext` 걸음 |
| TD | td_build → `td.network.build` | 기본 밖 | **기본 허락** | 같은 call(앱이 검토한 틀 코드 · /cw_ai 안만) · run이 만든 경로 기록 · 되돌리기 = 같은 `tdUndoCode` → 앱이 쓴 존재 확인 글(`tdExistsCode`)로 readback · 채택 = `cm-ext` 걸음 · **TD 임의 Python 실행 금지 그대로**(td_execute_code는 직접 길에도 없음) |
| Pd(앱 안) | pd_create_*·pd_connect·pd_disconnect·pd_clear_canvas → `pd.mcp.*` · pd_apply·pd_run_code → `pd.patch.*` | 기본 밖 | **11-26 기본 허락(후보로) — 7절** | (11-25 당시) 앱 안 Pd 쓰기는 부를 때마다 **작품 문서(Pd 트랙 패치)에 바로 커밋**(pd-bridge set/commit) — Code Mode 후보 규칙과 맞지 않음. 후보로 하려면 패치 사본에 쌓고(probe) 채택 때 `set`(expect) 한 번 — 새 층 · FIX-OR-FEATURE-01. 따로 도는 Pd 엔진(`pd.engine.*`, CM-04·06)은 이미 Code Mode에 있음 |
| Pd(앱 안) | pd_send_message·pd_set_dsp → `pd.mcp.send_message`·`set_dsp` | 기본 밖 | **그대로 밖** | 효과가 `external-side-effect`(소리가 바로 나감 — 되돌릴 수 없음) · 후보 개념이 없음 |
읽기(blender·app·max·pd·td 읽기 도구)는 모두 전부터 기본 허락 — 변화 없음.

## 3. 같이 고친 결함(조사 중 발견 · 코드로)
- **제품 Code Mode 쓰기가 Max·TD·Pd에 아예 닿지 못했음**: `aiMcpWriteHook`이 run에 native 길만 주고 연결 상태를 `{blender, app}`로 잘라 넘김 → 그 부름의 실제 연결(av 전체) + mcp 길(그 부름의 같은 `session().call`)을 넘김. 벤치 하네스만 mcp 길을 따로 붙여 왔음.
- **run 기본 앱 목록이 `['blender','app']`로 고정**: Max·TD capability가 허락돼도 앱 단계에서 빠짐 → 기본 = 지금 붙은 앱.
- 고치는 중 제가 낸 결함(시험이 잡음): ai-mcp 한 줄을 고치다 쓰기 façade 답 뒤의 `return`이 주석 안으로 들어가 읽기 façade가 한 번 더 돎 → 고침(cm-caps 시험 · 이것 없이는 첫 run이 두 번 돌았음).

## 4. 화면·IPC(새 패널 없음 — 기존 AI 카드·Ctrl+Z 재사용)
- `cw:cm-adopt`에 `undo-ext` 한 동작 — 화면은 **runId만** 보냄(신뢰 프레임만) → 데스크톱이 그 run이 채택한 Max·TD만 지우고 readback. 부분 채택 `parts`에 `max`·`td`.
- 실행 취소 걸음 `cm-ext`(app/src/app/cm-ext-port.ts) — 앞으로 = 이미 있음 · 되돌리기 = undo-ext · 다시 실행 = 정직하게 못 함(cm-blender와 같은 꼴).

## 5. 시험(증거 등급)
| 시험 | 결과 | 등급 |
|---|---|---|
| `node --test desktop/cm-caps.test.cjs` | **8/8** — 더한 것 = 직접 길 도구만(새 도구·이름 없음) · 남의 Max 물체 set_number / cwai_ 아닌 이름 = 같은 소유권 거절 · 중간 실패 → Max 1·TD 1 지우고 readback · 사람 것 그대로 · 세션 기록에서도 뺌 · 미리 보기 → 사람 채택 → Ctrl+Z 한 번 = 지움(readback) · 다시 실행 안 함 · 부분 채택(Max만 → TD 지움) · 지우기가 실제로 안 되면 blocked(되돌렸다고 말하지 않음) · blender.code.execute 기본 허락 | **제품 길 그대로(createAiMcp → 쓰기 고리 → 진짜 broker·QuickJS worker → 같은 call · 화면 진짜 TS)** · Max·TD는 **상태 있는 가짜 허브** — 실 Max·TD 아님 |
| 회귀(cm-*·ai-mcp*·shell·blender-sidecar) | 아래 상태표에 적음 | 진짜 bpy·진짜 pd-serve 포함 |
실 Max(127.0.0.1:5002)에서의 readback 꼴(`get_objects_in_patch` 답에 `"varname"`)은 connections-mcp 짓기가 이미 PC에서 쓰는 판정과 같음 — PC 실연결 확인은 3차 벤치 전 단계(아래 상태표 CMO-MAX).

## 6. Philosophy fit · Remaining risks · 질문 거리
**Philosophy fit**: 넓힌 것 — 한 Code Mode 프로그램 안에서 Blender 측정 → 작품 식 → Max 소리 → TD 화면까지 이어 짓는 다매체 실험을 같은 안전(소유권·후보·되돌리기·Ctrl+Z 한 칸) 아래에서 할 수 있음(매체 동등 · 직접 길과 같은 힘). 줄인 것: 없음 — 권한은 직접 길이 이미 준 것만, 검사는 같은 함수, 새 패널 없음. 넣지 않은 것(앱 안 Pd 쓰기·레시피·시퀀서)은 지금 넣으면 '채택 전 작품 반영'이 돼서 넣지 않았음(타협하지 않음 — 이유를 적음).
**Remaining risks**: ① 실 Max·TD에서 run 되돌리기·readback 미실측(가짜 허브) · ② 사람이 채택 뒤 우리 cwai_ 물체에 자기 물체를 이으면 Ctrl+Z가 우리 물체와 함께 그 연결도 지움(Max는 사본이 없음 — 직접 길 AI 카드 되돌리기와 같은 경계) · ③ Max·TD는 revision 공급자가 없어 broker가 `revision-unknown` 경고(CM-04·05 그대로) · ④ Max·TD 다시 실행(redo) 못 함 · ⑤ Windows·Electron 미검증.
**질문 거리(FIX-OR-FEATURE-01)**: 앱 안 Pd 쓰기(`pd.mcp.*`·`pd.patch.*`)와 `app.recipe.apply`·`app.music.apply`를 Code Mode 후보로 넣으려면 '후보 미리 보기 층'이 새로 필요 — 코드로(기존 probe·set·planFromAI 재사용 설계) / 새 기능으로.

## 7. 11-26 후속 — 앱 안 Pd 쓰기·recipe·music을 Code Mode 후보로(CMO-CAND · 사용자 11-26 06:0x "코드로 (권장)")
작성: 2026-11-26 KST · Claude(claude/ui-r5) · main 병합 없음.
사용자 답 원문(DECISION_REQUESTS.md 11-26 06:04~06:10): "앱 안 Pd 쓰기·recipe·music을 Code Mode 후보로 = '코드로 (권장)' — 기존 app.work.apply 후보 구조를 넓힘(권한·검사 그대로)."
읽은 원문(이 단계): 위 답 · 11-25 18:18 결정 · 11-26 01:10 질문 3번 · 이 문서 1~6절 · CODE_MODE_STATUS 전문 · AI_EXT 묶음 9 · 철학 4문서(PROJECT_VISION·OPEN_CREATIVE·RESEARCH·CHARTER)·Issue #40 1절 · 코드: cm-write·cm-write-facade·cm-run-tx·cm-broker·cm-policy·cm-registry·cm-create(runView)·ai-mcp(앱·Pd 길)·ai-mcp-app·ai-mcp-pd·pd-app-tx·pd-bridge(.cjs·.ts)·cm-work·cm-adopt(-card)·undo-group·ai-live-work·ai-recipes·ai-music-ops · 스킬 pure-data(렌더해서 수치로 확인 — 후보에도 같은 소리 검사 유지).

### 7.1 설계(새 엔진·새 권한·새 도구 이름 없음)
| 직접 길 도구 → capability | Code Mode 판 | 같은 것(검사·함수) | 후보·채택 |
|---|---|---|---|
| app_recipe → `app.recipe.apply` | native · `app:work-candidate` · copy-only | lower → 공통 정책 checkCall(appArgsProblem) · 화면이 recipeSteps(직접 길과 같은 단계)로 펼쳐 planFromAI | 후보 단계 `{recipe}` · `as` = 별명 앞말(`$a-law` — 두 번 넣어도 안 겹침, 답 `aliases`) |
| app_music → `app.music.apply` | 같음 | checkCall · 화면 applyMusicOps(직접 길·사람 편집과 같은 편집 함수 — `cm-candidates.ts musicTxOps`로 직접 길과 한 함수) | run 안 연산이 이어짐(`$별명` 유지) · 한 run 256연산 |
| pd_apply·pd_run_code → `pd.patch.apply`·`pd.patch.code` | native · `pd:track-candidate` · copy-only · `revisionApp: 'app'` | **같은 거래 함수** pd-app-tx `appPdTx`(사전 검사 진짜 Pd·전후 비교·dsptest 소리 검사) — 화면에 묻는 'patch'·'set'만 이 run의 **후보 글**로 돌림 | 후보 글(시작 글 base 고정) · 실시간 `__send` 안 보냄(되돌릴 수 없음) |
| pd_create_*·pd_connect·pd_disconnect·pd_clear_canvas → `pd.mcp.*` | 같음(그 부름 Pd 도구 목록에 있을 때만 — 직접 길과 같게) | pdDirectFudi 검사 → pdLegacyOps(직접 길과 같은 연산) → 같은 거래 · clear = 후보 글 상자를 뒤에서부터 지우는 같은 거래 | 같음 |
- 기본 허락 = 읽기 + WRITE_CAPS(이 판들이 들어감) — DEFAULT_EXTRA(바로 쓰는 Max·TD)에는 Pd 없음. `pd_send_message`·`pd_set_dsp`는 **그대로 밖**(external-side-effect).
- 미리 보기·채택: 데스크톱 run이 후보 셋(단계·시퀀서 연산·Pd 후보 글)을 **한꺼번에** 화면 `cm-preview`·`cm-commit`에 보냄 → 화면 `cm-work.ts build`가 planFromAI 연산 + music.set(시퀀서 결과 위에 Pd 트랙 글 · Pd 트랙이 없었으면 'Pd · AI' 트랙 — 앱 안 Pd 다리와 같은 `addPdTrack`)을 **작품 명령 하나**로 만들고 executeTransaction으로 돌려 봄. 채택 = runGrouped 한 칸(Blender·Max·TD 걸음과 같은 칸) = Ctrl+Z 한 번.
- stale(사람 편집 보호): ① 앱 안 Pd 트랙 글은 작품 문서 안 → broker가 Pd 후보 쓰기를 **작품 revision**으로 검사(capability `revisionApp` — broker 1.0.0 더하기만) ② **고친 결함(코드로 · 이 작업 안)**: broker가 쓰기 뒤 기준 revision을 지금 값으로 옮기던 것을 후보 쓰기(copy-only — 앱을 안 바꿈)에서는 안 옮김 — 전에는 run 도중 사람 편집이 '우리 쓰기'로 흡수돼 다음 후보 쓰기가 통과했음(채택 때 baseRevision 검사가 막아 작품이 덮이지는 않았음) ③ 채택 때 baseRevision + Pd 트랙 지금 글 = 시작 글(CAS) — 다르면 'stale'로 거절(덮지 않음).
- 카드: 새 패널 없음 — 기존 AI 카드 '작품 후보: …' 줄에 `시퀀서: …`·`앱 안 Pd 패치(N자)`가 붙음 · 시퀀서·Pd만 있는 run도 채택 몫에 '작품'(cm-create runView 고침).
- 파일: 새 `desktop/cm-candidates.cjs`·`app/src/app/cm-candidates.ts`·`app/src/app/music-id.ts`(newMusicId를 소리 처리기 없이 — music-shared는 다시 내보냄) · 고침 cm-write·cm-run-tx·cm-write-facade·cm-broker·cm-create·ai-mcp(pd 한 낱말)·cm-work·ai-live-work(music 같은 함수)·pd-bridge.ts(같은 addPdTrack).

### 7.2 시험(증거 등급)
| 시험 | 결과 | 등급 |
|---|---|---|
| `node --test desktop/cm-candidates.test.cjs` | **8/8** — 후보 판 = 직접 길 도구만·native·copy-only·send/dsp 밖·같은 checkCall 거절 · 중간 실패 → 후보 모두 버림(작품·Pd 트랙 그대로 · 화면 Pd 'set' 0) · 미리 보기(revision·그래프·시퀀서 그대로) → 채택 = 한 칸 → 노드·킥 트랙/클립·Pd 트랙(osc~·noise~)이 작품에 → Ctrl+Z 한 번에 모두 원래 · 없는 상자 잇기 = 같은 사전 검사로 거절 · 후보 글 소리 검사(dsptest healthy pass) · 미리 보기 뒤 사람 편집 → 채택 stale 거절 · run 도중 사람 편집 → 다음 Pd 후보 쓰기 stale-revision · 시퀀서만 run도 parts ['app'] → 채택 → Ctrl+Z · send_message 기본 밖 | **제품 길 그대로**(createAiMcp → 쓰기 고리 → 진짜 broker·QuickJS worker → 공통 정책 → 진짜 appPdTx·**진짜 pd-serve**·진짜 dsptest · 화면 진짜 TS: cm-work·planFromAI·applyMusicOps·DocumentStore·runGrouped·makeUnifiedUndo) · 화면 Pd 질문 'patch'만 작품 문서를 읽는 대역(앱 안 Pd wasm은 Node에서 못 실음) |
| e2e `code-mode-candidates.spec.ts` (CW_PW_CHROMIUM=/usr/bin/google-chrome) | **1/1** — AI 후보(시작 조각·킥·Pd 글) 미리 보기 = 작품 그대로 → 기존 AI 카드에 '시퀀서:'·'앱 안 Pd 패치' → 사람 '채택' → 노드 늘고·킥 트랙·Pd 트랙(화면 Pd 다리 answerAsk 'patch'가 osc~ 220을 읽음) → Ctrl+Z 한 번에 노드·트랙·Pd 글 원래 · stale Pd CAS 거절 · 스크린샷 직접 확인(카드 미리 보기·채택 뒤) | **e2e-fake** — 진짜 화면·카드·Pd 다리·Ctrl+Z / 가짜 데스크톱(후보 질문을 시험이 같은 모양으로 보냄) |
| 회귀 `node --test desktop/*.test.cjs` | 523개 중 510 통과·**실패 0**·건너뜀 13(이 VM에 bpy 없음 등) | 진짜 pd-serve 포함 · 진짜 bpy 시험은 건너뜀(이 판 VM) |
| `cd app && npm run check:changed` | 타입 통과 · 관련 vitest 111개 중 110 통과 · 1 시간 초과(ai-loop-panel — 같은 때 데스크톱 시험이 돌던 부하) → 그 시험만 다시 3/3 통과 · arch 층 위반 0·값 순환 0 | 단위·구조 |
전체 `npm run check`는 돌리지 않음(CHECK-BATCH-01 — 부모가 하루 끝에). Codex 독립 검증(codex-verify 스킬)은 이 VM에 codex CLI가 없어 못 함.

### 7.3 Philosophy fit · Remaining risks · 질문 거리
**Philosophy fit**: 넓힌 것 — Code Mode 프로그램 하나 안에서 그래프·시작 조각·시퀀서·앱 안 Pd를 같이 짓고(매체 동등 — 음악→영상 순서 강제 없음), 사람이 카드에서 한꺼번에 보고 채택·버림(Ctrl+Z 한 칸) · 채택 뒤 노드·식·트랙·Pd 상자는 사람이 그대로 직접 고침. 줄인 것: 없음 — 권한은 직접 길이 이미 준 도구만, 검사는 같은 함수, 새 패널·새 엔진 없음(OPEN-CREATIVE/SIMPLE-INTERACTION). 정직: 후보에서는 실시간 `__send`를 보내지 않는다고 답에 적음(채택 뒤에도 자동으로 안 보냄).
**Remaining risks**: ① 미리 보기 노드 id(UUID)와 채택 때 id가 다름 — 같은 run 안 다음 부름은 `$별명`으로 불러야 함(app.work.apply와 같은 기존 경계 · 시퀀서도 같음) ② (11-26 8절에서 고침) 설치한 Pd MCP 길(installed-mcp)에서 채택 뒤 그 서버의 상자 번호 세기(pd_resync_index)를 다시 맞추지 않음 — 직접 길은 거래마다 맞춤. 채택 뒤 같은 부름에서 설치 MCP 도구로 상자를 더 만들면 번호가 어긋날 수 있음(앱 Code Mode는 patch-control 길이라 영향 없음) ③ 부분 채택 단위가 '작품' 하나 — 그래프·시퀀서·Pd 글을 따로 고를 수 없음(셋 다 작품 문서 한 명령) · 'pd' 몫은 따로 도는 Pd 엔진(cm-create) 뜻 그대로 ④ Windows·Electron·실모델·화면 앱 안 Pd wasm probe 길(pd-serve 없는 배포본)은 미검증 — 배포본에 pd-serve가 없으면 사전 검사가 화면 probe로 가고 신호→제어 규칙은 못 봄(직접 길과 같은 경계).
**질문 거리(FIX-OR-FEATURE-01 — 고치지 않고 기록)**: ③ 작품 후보 안에서 그래프·시퀀서·Pd 글을 따로 채택하게 할지(카드에 몫이 늘어남 — 조작 비용 vs 부분 채택 자유) · ② 채택 뒤 설치 Pd MCP 번호 맞추기를 run 채택에 넣을지(허브 연결이 run 상태 기계에 들어가야 함).

## 8. 11-26 후속 — 채택 뒤 설치한 Pd MCP 번호 맞추기(사용자 11-26 09:2x 답 4 "코드로 (권장)")
작성: 2026-11-26 KST · Claude(claude/pd-resync — origin/claude/ui-r5 f6aae683 위) · main 병합 없음.
사용자 답 원문(DECISION_REQUESTS.md 11-26 09:2x · 09:15 목록 3번): "채택 뒤 Pd MCP 번호 맞추기 = '코드로 (권장)'" — 7.3 Remaining risks ②를 고침. 사람 조작 변화 없음(같은 '채택' 단추·같은 카드).
읽은 원문(이 단계): DECISION_REQUESTS 끝(09:15 목록·09:2x 답) · 이 문서 7절 전체 · 코드: cm-candidates·cm-run-tx·cm-adopt-main·cm-write(writeRoute)·cm-write-facade(hook)·cm-ext-undo·cm-create(commit)·ai-mcp(servers·Pd 직접 길)·ai-mcp-pd·pd-mcp-server(pd_resync_index)·pd-app-tx(serveEngine)·화면 pd-bridge(answerAsk)·cm-adopt·ai-mcp-report · 스킬 pure-data(상자 번호 = 캔버스 안 만든 차례 — 진짜 Pd로 세어 확인).

### 8.1 무엇이 문제였나
설치한 Pd MCP(jfboisvenue/pd-mcp-server)는 Pd를 다시 읽지 않고 **제가 만든 상자 수만 세어** 다음 번호를 정함. 그래서 앱은 부름 시작·직접 길 거래 뒤에 `pd_resync_index(next_index = 지금 상자 수)`를 불러 맞춰 왔음. Code Mode 후보 채택(7절)은 작품 Pd 트랙 글을 한 번에 바꾸는데 그 뒤 번호를 안 맞춤 → 같은 부름에서 AI가 설치 MCP 도구로 상자를 더 만들거나 이으면 번호가 어긋남. 같은 문제(직접 길): 거래 뒤 번호 맞추기가 실패해도 `.catch(() => null)`로 삼켜 카드에 안 보였음.

### 8.2 고친 것(새 권한·새 도구 이름·새 패널 없음)
- 한 함수 `ai-mcp-pd.cjs pdResyncIndex(hub, n)` — 부름 시작·직접 길 거래 뒤·Code Mode 채택 뒤가 모두 이것(실패면 `{ok:false, why}` — 삼키지 않음).
- **run 채택**(`cm-run-tx commit`): 화면이 채택(cm-commit)을 받아들였고 **작품 몫에 Pd 후보 글이 있었을 때만** → `cm-candidates pdResyncAfterAdopt`: 화면에서 지금 Pd 트랙 글을 다시 읽음(readback 'patch') → 직접 길 거래와 같은 진짜 Pd로 상자 수를 셈(pd-serve가 있으면 그것, 없으면 화면 앱 안 Pd probe) → `ext.pdResync(수)`(그 부름의 허브 — `cm-ext-undo makeExtUndo`, Max·TD 되돌리기와 같은 주입).
  - 앱 안 Pd만 쓰는 부름(route `direct` — 설치한 Pd MCP 없음): 부르지 않음(`pdResync.status = 'not-needed'` · 카드 글 그대로).
  - 실패: **채택은 그대로**(되돌리지 않음 — 작품은 이미 맞게 바뀜) · 답 `pdResync {status:'failed', detail:'번호 맞추기 실패 — 이유'}` + `notes` · 카드(cm-adopt.ts) 채택 글 뒤에 같은 글 · 그 부름 기록 `pdResync`에도(직접 길 카드 줄과 같은 칸).
  - Pd 후보가 없거나 작품 몫을 안 채택(parts에 app 없음): 부르지 않음.
- **직접 길**: 거래(pd_apply·pd_run_code) 뒤와, 설치 MCP 부름이 실패해 앱이 같은 도구를 바로 넣은 거래(direct-tx) 뒤에도 같은 함수 → 실패면 도구 답 `pdResync`(AI가 앎) + 부름 기록 → AI 카드 줄(ai-mcp-report)에 '번호 맞추기 실패 — 이유'. 다음 맞추기가 성공하면 기록에서 지움(지금 상태만).

### 8.3 시험(증거 등급)
| 시험 | 결과 | 등급 |
|---|---|---|
| `node --test desktop/cm-pd-resync.test.cjs` (새 · 먼저 실패 확인 — 구현 전 6개 중 5 실패, 남은 1·뒤에 더한 1은 '안 부름' 경계) | **7/7** — 설치 MCP 길: 후보 동안 번호 안 바꿈 → 채택 끝에 한 번 · `next_index` = 작품 Pd 트랙 글을 **진짜 pd-serve**로 따로 센 수(4 — osc~·*~·dac~·noise~) · 카드 글 덧붙임 없음 / 실패: 채택 그대로·Pd 트랙 바뀐 그대로·`번호 맞추기 실패 — …`가 답·notes·카드 글(화면 진짜 TS cm-adopt)에 / 앱 안 Pd만: 안 부름 / Pd 후보 없음·작품 몫 안 채택: 안 부름 / 직접 길: 번호 = 실제 상자 수 · 실패가 도구 답·부름 기록에 · 성공이면 아무 말 없음 | **제품 길 그대로**(createAiMcp → 쓰기 고리 → 진짜 broker·QuickJS worker → 후보 길 → 진짜 appPdTx·**진짜 pd-serve** · 화면 진짜 TS cm-work·cm-adopt) · 설치 Pd MCP 허브 = **번호 세기만 흉내 내는 가짜**(실 jfboisvenue 서버 아님) · 화면 Pd 질문 'patch'·'set' = 작품 문서 대역 |
| vitest `ai-mcp-report.test.ts` | 6/6(새 1 — 실패면 줄에 이유·성공이면 없음) | 단위(화면 진짜 함수) |
| e2e `code-mode-candidates.spec.ts` (CW_PW_CHROMIUM=/usr/bin/google-chrome) | **1/1** — 같은 '채택' 단추 → 카드에 '작품에 넣었어요 — 실행 취소 한 칸(Ctrl+Z) · 번호 맞추기 실패 — Pd MCP 답 없음' · 작품은 채택된 그대로(Ctrl+Z 한 번 그대로) · 스크린샷 직접 확인(cmcand-committed.png) | **e2e-fake** — 진짜 화면·카드 / 가짜 데스크톱이 cm-run-tx와 같은 모양 결과를 보냄 |
| 회귀 `node --test desktop/*.test.cjs` | 533개 중 520 통과·**실패 0**·건너뜀 13(이 VM에 bpy 없음 등) | 진짜 pd-serve 포함 |
| `cd app && npm run check:changed` | 통과(타입·관련 vitest·arch) | 단위·구조 |
전체 `npm run check`는 돌리지 않음(CHECK-BATCH-01). Codex 독립 검증은 이 VM에 codex CLI가 없어 못 함.

### 8.4 Philosophy fit · Remaining risks
**Philosophy fit**: 넓힌 것 — Code Mode로 앱 안 Pd를 채택한 뒤에도 같은 부름에서 AI가 설치 Pd MCP 도구로 그 패치를 이어 고칠 수 있음(번호가 실제 패치와 맞음 · 매체 사이 이어 짓기 유지). 정직 — 번호 맞추기 실패를 삼키지 않고 카드·도구 답에 이유. 줄인 것: 없음 — 권한·도구·검사·채택 단위·Ctrl+Z 그대로, 사람 조작 변화 없음, 실패해도 사람 채택을 되돌리지 않음(사람 결정 보호).
**Remaining risks**: ① 실 jfboisvenue 서버·PC(Windows·Electron)에서 채택 뒤 맞추기 미실측(가짜 허브) · ② 상자 수는 주 캔버스만 셈(그 서버 번호 세기도 주 캔버스 — 하위 패치는 앱 안 Pd 글로 못 지음, 09:15 목록 5번) · ③ 번호 맞추기가 실패하면 그 부름 안에서 다음 설치 MCP 쓰기 번호가 어긋날 수 있음 — 다음 부름 시작에 다시 맞춤(전부터) · 지금은 알림만(자동 재시도 없음 — 자동 재시도 금지 규칙).
