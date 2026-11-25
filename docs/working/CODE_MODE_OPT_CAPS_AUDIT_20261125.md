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
| Renat 그래프 | app_recipe → `app.recipe.apply` · app_music → `app.music.apply` | 기본 밖 | **그대로 밖 — 질문 거리** | 둘 다 작품에 바로 넣는 길뿐(후보 미리 보기 질문 `cm-preview`는 단계 말만 받음). 후보로 만들려면 레시피 펼치기·시퀀서 연산의 미리 보기 층이 새로 필요 — FIX-OR-FEATURE-01 |
| Max | max_add_max_object·connect·set_number·set_message_text·set_object_attribute·remove → `max.object.*` 6개 | 기본 밖 | **기본 허락** | 결정 3. mcp 길 = 그 AI 부름의 **같은 call**(공통 정책 checkCall · 소유권 `cwai_` + 이번 부름에 AI가 더한 것만 · 호출 상한 공유) · run이 더한 varname을 **보내기 전에** 기록 · 실패·취소·버림 = 직접 길 AI 카드와 같은 `undoOne`(허브 remove) → `get_objects_in_patch` 다시 읽어 `"varname"` 남았는지 확인(못 읽거나 남으면 blocked) · 채택 = Ctrl+Z 한 칸의 `cm-ext` 걸음 |
| TD | td_build → `td.network.build` | 기본 밖 | **기본 허락** | 같은 call(앱이 검토한 틀 코드 · /cw_ai 안만) · run이 만든 경로 기록 · 되돌리기 = 같은 `tdUndoCode` → 앱이 쓴 존재 확인 글(`tdExistsCode`)로 readback · 채택 = `cm-ext` 걸음 · **TD 임의 Python 실행 금지 그대로**(td_execute_code는 직접 길에도 없음) |
| Pd(앱 안) | pd_create_*·pd_connect·pd_disconnect·pd_clear_canvas → `pd.mcp.*` · pd_apply·pd_run_code → `pd.patch.*` | 기본 밖 | **그대로 밖 — 질문 거리** | 앱 안 Pd 쓰기는 부를 때마다 **작품 문서(Pd 트랙 패치)에 바로 커밋**(pd-bridge set/commit) — Code Mode 후보 규칙과 맞지 않음. 후보로 하려면 패치 사본에 쌓고(probe) 채택 때 `set`(expect) 한 번 — 새 층 · FIX-OR-FEATURE-01. 따로 도는 Pd 엔진(`pd.engine.*`, CM-04·06)은 이미 Code Mode에 있음 |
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
