# BRIDGE-LOG Completion / 2026-11-09 / `claude/bridge-log` (기준 `claude/pk-00-20-build` d5a3af6, 결정 문서는 6e63ca5에서 읽음) — 다리 기록 창(1단계) + 스크립트 콘솔(2단계)

상태: 1단계 **IMPLEMENTED (fake-sdk · loopback · unit · e2e-fake)** · 2단계 **IMPLEMENTED (같은 등급)** · 앱 실행본 연결은 **요청 대기**(`requests/BRIDGE-LOG-console.md`) · real-app **UNVERIFIED**.

## 읽은 원문
common.md 전문 · AGENTS.md(PHILOSOPHY-OPS-01·READ-STAGE-01)·CLAUDE.md 전문 · PROJECT_VISION 전문 · OPEN_CREATIVE_SIMPLE_INTERACTION_PRINCIPLE 전문 · PARALLEL_PLAN_20261109 전체(4절 소유권·5절 실기기·6절 게이트) · 통합 브랜치 6e63ca5의 DECISIONS_CURRENT **SCRIPT-CONSOLE-01 절 전체(18:24 넓힘 줄 포함)** · DECISION_REQUESTS **SCRIPT-CONSOLE-Q 전문** · TRUST_BOUNDARY_CW207.md · BUILD_SPEC §31(보고 형식) · `pk-reports/PK-06.md` 머리(형식) · 코드: `blender_bridge.py`(print 덮개·Breaker·PictureSender 전체 경로·read_commands·run·answer·tick·draw)·`blender_autostart.py`·`install_blender_autostart.py`·`touchdesigner_setup.py`(send_picture 글 전체 중 명령·연결·_drop·_optional·_run·_ack·pick_code 설치)·`touchdesigner_refresh_bridge.py`·`live-max/cw_max_net.js` 전체·`cw_max_patch.js`(command·connected·start)·`creative_workstation_bridge.maxpat` 상자·선·`desktop/connections.cjs`(makePictureServer·checkHello·FrameParser ack·blenderPictureStatus·askLocalAIPlan·bridgeSet)·`main.cjs` IPC 고리·`preload.cjs`·`link-token.cjs`·`trust.test.cjs`·`bridges.test.cjs` 적재 방법·`app/src/app/{connections.ts,bridges.ts,external-panel.tsx}`·`tests/{run,fake_bpy,fake_td,loopback_peer,test_blender,test_touchdesigner,test_autostart}.py`·`e2e/{fixtures,loop,bridges}.spec.ts`.
Issue #40 본문·CREATIVE_TECHNOLOGY_RESEARCH_PHILOSOPHY·CONTINUOUS_CREATIVE_DESIGN_CHARTER는 이번 세션에 다시 읽지 않음(총괄 지시의 필독 목록 밖 — 판단이 갈린 곳은 아래 ASSUMPTION으로 총괄에게).

## User scenario
1단계: 앱이 켠 Blender(콘솔 없음)에서 그림 경로가 계속 실패 → 외부 연결 패널 → "다리 기록 · 스크립트 콘솔" → Blender 탭에 `CW bridge: picture work in the timer failed … OSError(22…)` 빨간 줄(다리) · "Blender 다리가 기록 요청에 3초 안에 답하지 않음 — … 다리 타이머가 멈춤"(앱) · 다리 상태 사실(Breaker fails·error·timerStale) → "기록 복사"로 붙여 넣기. 타이머가 죽어도 3D 화면이 다시 그려지는 동안은 그리기 처리기가 기록 요청에 답한다("the bridge timer has not run for N s").
2단계: 같은 칸에서 Blender/TD 탭은 Python, Max 탭은 JS — 쳐서 "실행 (되돌리기 안 됨)" → 출력·오류·마지막 식의 값 · 다리 기록에 한 줄. AI: "AI에게 쓰게 하기" → 글이 보임(실행 안 됨) → "이 글자 그대로 실행 허락…" → 데스크톱 허락 창(그 글자 그대로) → 실행. "AI 콘솔 자유 사용"을 켜면(허락 창에서 사람만) AI가 쓴 것을 바로 실행, 모든 실행이 결과·기록·`console-log.jsonl`에. "멈추기"는 대기열을 비우고 도는 것에 멈추라고 알림.

## 구현 (바뀐 파일)
**1단계 — 다리 기록**
- `integrations/blender_bridge.py`(B 소유 — 총괄 지시로 최소 추가): `print` 덮개가 모든 줄을 `BridgeLog`(300줄·400자·제어 문자 지움, `bpy.app.driver_namespace`에 둬 다리를 다시 켜도 이어짐)에도 넣음 · `{"v":1,"log":{"since":n}}` → CWK1 data `{lines,next,dropped,facts=status()}` · `status()`에 `timerStale`·`console` · **타이머 멈춤 감지**: 3초 동안 tick이 없으면 그리기 처리기가 `read_commands`를 돌려 기록/상태 요청에만 답하고 그 밖의 명령은 "timer has stopped … nothing was run"으로 거절(실행하지 않음).
- `integrations/touchdesigner_setup.py`(A2 소유 — 최소 추가): send_picture 글에 같은 기록(`_log_add`·`print` 덮개·연결/끊김 줄) · `log` 명령(facts: connected·switchedOff·sentPictures·picksWaiting·console).
- `integrations/live-max/cw_max_net.js`(C 소유 — 최소 추가): 같은 기록(모든 post·[js]가 보내는 'log'), `log` 명령은 Node가 직접 답(facts: port·accepted·refusedTotal) — Max와 Live 장치 둘 다.
- `desktop/bridge-console.cjs`(새, 이 작업 소유): 프로그램마다 앱 쪽 고리(500줄, 앱 번호로 다시 매김 — 다리를 다시 켜도 이어짐) · 다리 답 모양 검사(틀리면 통째로 버림) · 앱이 본 사실 줄: 연결(몇 번째)·끊김·받지 않은 연결(이유)·기록 요청에 답 없음/다시 답함(바뀔 때만 한 줄) · 응답 시간(replyMs) · facts는 평평한 값만(`__proto__` 등 버림).
- `app/src/app/bridge-console-model.ts`·`bridge-console.tsx`(새): 외부 연결 패널 안 한 칸(`external-panel.tsx`에 한 줄 — 새 패널 없음). 프로그램 탭 · 상태 줄 · 경고·오류만 · 기록 복사 · 다리 상태 사실. 밖의 글은 React 글자로만(HTML 아님), 데스크톱 답도 다시 검사.

**2단계 — 스크립트 실행**
- `integrations/cw_console.py`(새): 서명 확인 `HMAC-SHA256(link-token, "cw-console-v1\nid\nby\nlimit\ncode")`(compare_digest) · 같은 id 다시 실행 거절(256개 기억) · 비밀 값 파일 없으면 닫힘 · 주 스레드에서 실행(Blender 타이머·TD onFrameEnd 안) · stdout/stderr를 상한 32000자로 잡음(콘솔이 깨진 프로그램에서도 print가 안 던짐) · 마지막 식의 값(파이썬 콘솔처럼) · 이름 공간은 실행 사이에 남음 · **시간 한도·멈추기**: `sys.settrace`로 줄마다 시계, 0.2초마다 `console-stop` 파일(그 id) 확인, BaseException 계열로 끊어 `except Exception:`이 삼키지 않음 · `SystemExit`도 프로그램을 끄지 않음.
- Blender: 다리 옆 `cw_console.py`를 읽음(이름 공간 bpy·C·D·Vector) · 설치 스크립트가 같이 복사(`install_blender_autostart.py`) · 실행 뒤 구조를 곧 다시 보냄. UDP 값 포트(7402)에는 실행 길이 없음(시험).
- TD: `/cw_probe/console_code` Text DAT = cw_console.py(설치·`touchdesigner_refresh_bridge.py` 둘 다) · 이름 공간 op·ops·project·td·run·tdu·absTime… · console은 `_run`(실패하면 기능을 영영 끄는 길)을 쓰지 않고 요청마다 따로 지킴.
- Max: `cw_max_net.js`가 서명·다시 보내기·모양을 확인하고 맞는 것만 `[js]`로 `cwrun` · Live(7423)는 거절("아직") · `cw_max_patch.js` `cwrun`: 함수 몸통으로 실행(patcher·post/say=출력·scope=실행 사이에 남는 객체·box), return 값, 오류, 실행 뒤 구조 다시 읽기.
- `desktop/bridge-console.cjs`: `consoleRun`(사람=바로 · AI=자유 사용 중이면 바로, 아니면 `confirm({kind:'ai-run', code: 그 글자 그대로, sha256})`이 true일 때만 그 한 번) · 서명 · 프로그램마다 한 줄 차례 · 기다림 = 한도+5초(답 없으면 unknown, 성공으로 치지 않음) · `consoleAiFree`(켜기는 `confirm({kind:'ai-free'})`만, 끄기는 바로) · `consoleStop`(대기열 비움 + 도는 것의 id를 `console-stop`에, 끝나면 지움) · `consoleState` · `consoleAskAI`(로컬 AI가 **쓰기만**, 실행 안 함) · 실행 기록(누가·허락 방식·전체 글·sha256·어디·결과·출력·시각) 메모리 100개 + `문서/Creative-Workstation/console-log.jsonl`(2MB 넘으면 .1로).
- 화면: 프로그램별 칸 · "되돌리기 안 됨 … 시험 사본에서 먼저" 항상 보임 + 프로그램별 정직한 한계 · 시간 한도 · 실행/멈추기 · AI 칸(자유 사용 스위치·AI에게 쓰게 하기·"이 글자 그대로 실행 허락…"·"내 칸으로 옮겨 고치기") · 결과(누가·결과·출력·오류·값·복사).

**총괄 소유 파일(고치지 않음 — 요청)**: `requests/BRIDGE-LOG-console.md` — connections.cjs(모듈을 기존 서버·link-token·로컬 AI에 잇기)·main.cjs(IPC 6개 + **Electron 기본 허락 창**)·preload.cjs·connections.ts. 그 diff를 이 브랜치에 적용한 상태로 `trust.test.cjs` 통과를 확인하고 되돌렸다.

## 원인과 해결(이번 결함과의 관계)
4cf58fd·692f45f가 "print가 던져 타이머가 죽음"을 고쳤다. 남은 문제는 **그런 일이 다시 생겨도 아무 데도 안 보인다**는 것 — 이제 (1) 다리가 하는 모든 말이 콘솔 유무와 상관없이 다리 기록에 남고 앱이 가져가며, (2) 타이머가 죽으면 그리기 처리기가 그 사실과 기록을 앱에 답하고, (3) 다리가 아예 답하지 않으면 앱이 그 사실을 한 줄로 적는다.

## Tests
| 시험 | 등급 | 결과 |
|---|---|---|
| `integrations/tests/test_console.py` 18개: 실행기(값·출력·이어지는 변수·오류·SyntaxError·출력 상한·시간 한도(`except Exception` 통과)·멈추기 파일·서명 틀림/다른 비밀 값/글자 바꿈/by 바꿈 거절·다시 보내기 거절·비밀 값 없음·모양·SystemExit) · **Blender: print가 OSError(22)를 던지는 중에도 오류 줄·"다시 됨" 줄이 앱 기록 답에 옴** · since/dropped/제어 문자 · **타이머 죽음: 그리기 처리기가 기록에 답하고 콘솔은 거절** · 서명된 스크립트가 장면을 바꿈/서명 틀린 것은 안 바꿈 · UDP 포트로는 실행 안 됨 · TD: 기록·facts · 서명된 스크립트가 op 값을 바꿈/틀린 것 거절 · console_code 없을 때 이유 | fake-sdk | PASS |
| `test_touchdesigner.py`·`test_autostart.py` 기대값 갱신(새 DAT console_code·새 파일 cw_console.py 하나씩 — 그 밖은 그대로임을 계속 확인) | fake-sdk | PASS |
| `desktop/bridge-console.test.cjs` unit 10: 모양 검사·HTML 글자 그대로·전역 안 더럽힘 · 번호 이어 붙임·연결/끊김/답 없음 한 번·다시 답함·다시 켜진 다리·받지 않은 연결 · 500줄 상한 · 사람 실행·기록 파일 · **서명이 Python mac_of와 같음** · **AI 꺼짐: 허락 없이 거절(보내지도 않음)·허락 창에 그 글자 그대로·허락은 한 번·글자 바뀌면 다시 물음·허락 창 없으면 거절** · **자유 사용: 허락 창 없이는 못 켬(AI·화면 코드만으로는 불가)·켜 있으면 AI 바로(허락 창 안 뜸)·끄면 다시 허락·켜고 끈 것도 기록** · **멈추기: 대기열 비움·도는 것 id를 멈추기 파일에·끝나면 지움** · 거절/답 없음/연결 없음/결과 모양 틀림 · AI는 쓰기만 | unit | PASS 10/10 |
| 같은 파일 loopback 2: 진짜 TCP ↔ 진짜 `blender_bridge.py`(가짜 bpy, `loopback_peer.py`): 사람 스크립트가 bpy로 실행·출력·값·시간 한도로 끊기·서명 틀린 것 거절·다리 기록에 실행/거절 줄 · 진짜 `cw_max_net.js`+`cw_max_patch.js`(가짜 max-api): 실행·scope·오류·서명 틀린 것 거절·Node가 기록에 답함 | loopback | PASS 2/2 |
| `trust.test.cjs` — 요청 diff를 적용한 상태에서 3/3 | unit | PASS(적용 상태) |
| `app/src/app/bridge-console-model.test.ts` 3 | unit | PASS |
| `app/e2e/bridge-console.spec.ts`: 기록 줄이 보임(OSError 줄)·`<img onerror>`/`<b>`/`<script>`가 글자로만(요소 0개, 전역 플래그 없음)·상태 줄·facts·복사·경고만·중복 없이 이어 묻기·TD/Live 탭·"되돌리기 안 됨/시험 사본" 표시·사람 실행·AI는 쓰기만→허락 단추로 by:'ai'·자유 사용 켜면 바로·끄기·결과 복사 | e2e-fake | PASS 1/1 (8.8s) |
| 전체 `vitest run` 134 파일 1198 · `tsc -b` · `npm run lint`(새 경고 없음) | unit | PASS |
| 진짜 Blender·TD·Max·Live, Electron 허락 창 | real-app | **UNVERIFIED** |

RUNS(이 클라우드, flock 아래): python test_console·test_touchdesigner·test_blender·test_autostart 136 OK · desktop bridge-console 12/12 · trust 3/3(요청 diff 적용 상태) · vitest 1198 · e2e bridge-console 1/1 · 화면 캡처 확인(외부 연결 칸 안 — 그 칸이 작아 펼쳐 써야 함).
**돌리지 못한 것(총괄 지시로 멈춤 18:5x)**: 데스크톱 전체 `desktop/*.test.cjs`·`integrations/tests/run.py` 전체·로컬 CI 전체 — 시작했다가 멈춤. 통합 전에 총괄이 돌려야 함.

새 시험 이름(총괄이 `app/test-inventory.json`에): `integrations/tests/test_console.py`의 ConsoleRunner·BlenderBridge·TouchDesignerConsole 전부 · `desktop/bridge-console.test.cjs` 12개 · `app/src/app/bridge-console-model.test.ts` 3개 · `app/e2e/bridge-console.spec.ts` 1개.

## Permissions, external changes
- 새 포트·새 프로토콜 없음: 기존 그림/다리 TCP의 CWC1 명령 → CWK1 답(data)을 그대로 씀. 새 패키지 없음.
- 새 파일 쓰기(앱): `문서/Creative-Workstation/console-stop`(멈추기 때만, 끝나면 지움) · `console-log.jsonl`(실행 기록). link-token과 같은 폴더.
- 외부 쓰기: **사람이 실행을 누르거나, AI 실행을 사람이 허락하거나, 사람이 켠 자유 사용 중일 때만**. 자동 쓰기·`LIVE_WRITE_SAFE`는 그대로(바꾸지 않음). 실행 = 그 프로그램에서 임의 코드 → **되돌리기 없음**(화면·허락 창이 실행 전에 말함). PK-18 거래(원본 보호)와 다른 길이라는 점을 총괄이 판단해야 함(아래 질문).

## Known limitations (정직하게)
- 시간 한도·멈추기는 Python 줄 사이에서만: 긴 C 호출(렌더 한 번, 큰 bpy.ops, TD의 무거운 cook) 안에서는 끝난 뒤 멈춤 · 스크립트의 맨 `except:`는 막지 못함 · 줄마다 확인이라 Python 코드가 느려짐(측정 안 함).
- Max [js]: 시간 한도·멈추기 없음(끝없는 반복 = Max 멈춤) — 화면이 실행 전에 말함. Live 장치: 기록만, 콘솔 없음.
- 실행 중에는 그 프로그램의 화면·다리가 멈춤(주 스레드). 앱 쪽은 한도+5초 뒤 unknown.
- 타이머 죽음 감지는 3D 화면이 다시 그려질 때만(그리기 처리기) — Blender가 아무것도 다시 그리지 않으면 앱은 "답 없음" 줄만.
- 기록 수준(info/warn/error)은 낱말로 추정(ASSUMPTION).
- 같은 사용자 계정의 다른 프로그램은 link-token 파일을 읽을 수 있어 서명을 만들 수 있다(PORT-TOKEN-Q와 같은 경계 — 막는 것은 "파일을 모르는 프로그램·다른 계정").

## ASSUMPTION / 총괄에게 질문
1. **"사람이 명령하면 AI도 사용"(18:22)의 구현**: 꺼져 있을 때는 AI 실행마다 허락 창(그 글자 그대로). "AI에게 '콘솔로 해'라고 말한 것"을 글에서 알아내 허락으로 치지는 않음(글 해석이 틀리면 허락 없는 실행이 되므로) — 사람이 명령으로 맡기려면 "자유 사용"을 켬(18:24 넓힘). 넓히려면 다시 묻기.
2. **허락 창 = Electron 기본 창**(화면 코드·AI가 대신 누를 수 없음): 긴 글은 3000자까지 창에, 전체는 앱 화면에(창에 "전체 N자 — 앱 화면에서 전부 보임"·sha256 앞 16자).
3. 자유 사용 스위치는 앱을 다시 켜면 꺼짐(저장 안 함) · "멈추기"는 스위치를 끄지 않음(따로).
4. 콘솔 실행은 PK-18 외부 거래(원본 보호·CAS·되돌리기)를 거치지 않는 길 — 사용자 결정이 "되돌리기 안 됨을 분명히"이므로 그대로 둠. 실기기 순서는 시험 사본에서만.
5. Max 콘솔 이름 공간(patcher·post·scope·box)·TD 이름 공간 목록은 내가 고름.
6. Blender·TD·Max 다리 파일은 각 작업자(B·A2·C) 소유 — 총괄 지시로 최소 추가만. 같은 파일을 동시에 고치는 작업자(PK-16 B3 등)와 겹치면 합치기 필요.

## 실기기 순서(승인 뒤 — REAL-APP-INSTALL-01 범위, 시험 사본에서만, 총괄이)
0. 요청 diff 적용 실행본 · Blender: `install_blender_autostart.py` 다시(새 `cw_console.py` 복사 확인) · TD: 새 프로젝트에 `touchdesigner_refresh_bridge.py` · Max: 다리 패치 다시 열기.
1. **기록(Blender 콘솔 없음)**: 앱이 켠 Blender(공장 장면)에서 외부 연결 → 다리 기록 → Blender: "연결됨(연결 1번째)"·답 ms가 보임. Blender Python 콘솔에서 `bpy.app.driver_namespace['cw_bridge'].picture.draw_breaker.trip('test', 0)` 같은 실패를 일부러 → 앱에 warn/error 줄. 통과 = 콘솔 없이 줄이 앱에 보임.
2. **타이머 죽음**: `bpy.app.timers.unregister(bpy.app.driver_namespace['cw_bridge'].tick)`(시험 창에서만) → 3D 화면을 움직이면 앱에 "timer has not run for N s" · 값 고치기는 "timer has stopped"로 거절 · Blender를 다시 켜면 이어짐.
3. **사람 실행**: Blender `len(D.objects)` → 값 · `print(...)` → 출력 · `while True: pass`(한도 2초) → timeout, Blender 살아 있음 · 멈추기(한도 30초) → stopped. TD `op('/cw_probe/amount').par.value0 = 0.3` → TD 값 바뀜. Max `return patcher.filepath`.
4. **AI**: 꺼짐 상태에서 AI에게 쓰게 하기 → 실행 안 됨 → 허락 → 기본 창에 그 글자 그대로 → 취소 = 실행 안 됨 / 허락 = 실행. 자유 사용 켜기(기본 창) → AI가 쓰고 바로 → 결과·기록·`console-log.jsonl`. 끄기 → 다시 허락 창.
5. **신뢰 경계**: 다른 프로그램에서 7421/7422에 붙어 서명 없는 `console` → 거절(앱 연결은 그대로).
통과 기준: 위 각 줄의 결과가 앱 화면·기록 파일과 일치 · 시험 사본 밖은 바뀌지 않음.

## Philosophy fit
넓힌 것: 사람이 Blender·TD·Max의 **실제 실행 환경에 직접 코드로** 들어갈 수 있게 됨(직접 편집 자유의 끝 — 노드·값을 넘어 그 프로그램의 코드 자체) · AI도 같은 길을 씀(사람이 허락하거나 켠 자유 사용 — AI가 스스로 켜는 길 없음) · 다리가 무엇을 겪는지 숨기지 않음(정직한 추출: 다리 말/앱이 본 사실을 구분해 보임). 새 패널·새 포트·새 엔진 없이 기존 외부 연결 칸·기존 연결에 붙임(열린 창작·단순한 조작). 줄인 것: 없음 — 단, 콘솔 실행은 되돌리기가 없다(원본·되돌리기 항목과 부딪힘)는 것을 실행 전에 말하고 시험 사본을 권함(사용자 결정 그대로, 타협해 숨기지 않음). Max 콘솔은 멈출 수 없다는 한계를 말함.

## 멈춤 시점 상태(총괄 지시 — 플랜 수정 예정)
- 1·2단계 코드·시험은 커밋·push됨. 남은 일: ① 전체 데스크톱·run.py·로컬 CI 실행 ② 요청 diff(`requests/BRIDGE-LOG-console.md`) 승인·적용 ③ 실기기(위 순서, 시험 사본) ④ 외부 연결 칸이 좁아 콘솔이 답답함 — 칸 크기·배치는 PK-19/총괄 판단.
- 다른 작업자 파일(blender_bridge.py·touchdesigner_setup.py·cw_max_net.js·cw_max_patch.js·관련 시험)을 총괄 지시로 최소 추가 — 합칠 때 겹침 확인 필요.

## 구현 완료 vs 검증 완료
구현: 1·2단계 모두 IMPLEMENTED. 검증: fake-sdk·loopback·unit·e2e-fake까지. **real-app(진짜 Blender·TD·Max, Electron 허락 창) UNVERIFIED** · 독립 검토 없음 · 실행본 연결은 요청 승인 대기.
