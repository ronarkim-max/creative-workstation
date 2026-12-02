# 진짜 Pd 엔진 돌리기 · 공통 조작 계층 (PD-MCP-PORT-01, 브랜치 claude/pd-engine)

정본 가이드: [PD_MCP_PORT_GUIDE_20261125.md](PD_MCP_PORT_GUIDE_20261125.md) 4·6C·7절. 상태: [PD_MCP_PORT_STATUS_20261125.md](PD_MCP_PORT_STATUS_20261125.md).

## 1. 엔진(pd-serve) — 패치를 실제로 실행하는 시험 기반

- 무엇: 앱 안 Pd와 **같은 C**(Pure Data 0.56.5 `f009fd8` + libpd `ba0dc63` + `engine/puredata-lite/pd_engine.c`)에 `pd_serve.c`를 더한 네이티브 프로그램. 오래 켜 두고 표준 입출력으로 조작한다. Mock 아님 — Pd 자신이 상자를 만들고 DSP를 돈다.
- 짓기(새 시스템 패키지 없음, gcc만, 산출물은 저장소 밖):
  ```
  OUT=/home/claude/pd-native bash engine/puredata-lite/build-serve.sh   # → /home/claude/pd-native/pd-serve (약 25초, 소스는 sources.sh가 /home/claude/ext에)
  ```
  `pd_engine.c`·`build.sh`는 고치지 않았다(앱 wasm과 같은 판 유지).
  External(.pd_linux)을 받는 판(PD-EXT-GEN): `OUT=/home/claude/pd-native-ext PD_SERVE_DLOPEN=1 bash engine/puredata-lite/build-serve.sh` — Pd 로더를 `HAVE_LIBDL`로 다시 짓고 `-rdynamic`(기본 판은 로더가 꺼져 External을 못 받음). 쓰는 법·격리: [PD_EXT_GEN_20261125.md](PD_EXT_GEN_20261125.md).
- 말하는 법: 요청 `"<명령> <바이트 수>\n<본문>"` → 답 `"OK <n>\n<본문>"` / `"ERR <n>\n<이유>"`.

| 명령 | 본문 | 답 |
|---|---|---|
| FUDI | FUDI 글(`__send pd-canvas obj 10 10 osc~ 440;` · `__dsp 1;` · `__send freq 880;`) | 처리한 문장 수 |
| GRAPH | 캔버스 이름(빈 = `pd-canvas`, 하위 패치 `pd-voice`) | JSON: 상자 `{i,kind,cls,x,y,in,out,ok,sigin[],sigout[],text,sub?}` + connections `[a,출구,b,입구]` |
| SAVE | 캔버스 이름 | Pd가 .pd 파일에 쓰는 그 글(canvas `saveto`, 하위 패치·배열 포함 — 파일은 안 씀) |
| LOAD | `캔버스\n저장 글` | 비우고 그 글로 다시 지음(되돌리기) |
| DEL / MOVE | `캔버스 차례` / `캔버스 차례 x y` | 제자리 지우기(뒤 번호 당겨짐)·옮기기 |
| PROBE | 상자 글 | 숨은 캔버스에 만들어 본 JSON(입출구·신호 여부·ok) 뒤 지움 |
| CANON | `obj·msg·text·floatatom` 중 하나 + 글 | 그 꼴 하나를 만들어 본 JSON — Pd가 바로잡은 글(`440.0`→`440`, 빈칸 하나, `$1`→`\$1`) |
| RENDER | 프레임 수(64의 배수) | float32 스테레오 교차 바이트 |
| FLOAT / LISTEN / TAKE | `이름 값` / `cw_out_이름` / — | [r]에 수 · [s cw_out_…] 받기 · 받은 값 |
| ARRAY | 배열 이름 | 값들(빈칸 구분) |
| LOG | — | Pd 콘솔 글(오류 포함) |
| INTROSPECT | `초 [채널 수]` | (PD-INTEG) 지금 pd-canvas를 계측하며 그림: 보고 JSON 한 줄(실제 DSP 순서 `dspOrder`·객체별 `ns/calls`·RSS·정렬/그리기 ns·로그) + `\n` + float32 교차(채널 수). 끝나면 계측 끔·채널 2·원래 DSP 상태. 앞 `dsptest_host.c`의 `hook_class`·`__wrap_dsp_add(v)`·`patch_chain`을 옮김(링크 `--wrap=dsp_add,dsp_addv`) |

- node에서: `const { PdServe } = require('desktop/patch-control-pd.cjs'); const pd = new PdServe(); await pd.fudi('…'); const { left, right } = await pd.render(48000)` (환경 `PD_SERVE`로 경로 바꿈). **C 에이전트(pd-dsptest)는 이 `render`·`graph`·`probe`를 그대로 쓰면 된다** — 오디오 분석·DSP 검증 코드는 그쪽 몫.
- 오디오 스레드: pd-serve는 한 스레드에서 조작과 그리기를 차례로 한다(조작이 블록 도중에 끼지 않음). AI·네트워크·파일 I/O는 그리기 안에 없다.

## 2. 공통 조작 계층 (가이드 4절)

```
AI ─ MCP(desktop/pd-mcp-server.cjs) ─┐
   ─ Code Mode(patch-control-code.cjs)┼─ runTx(patch-control.cjs) ─┬─ Pd 어댑터(patch-control-pd.cjs) ─ pd-serve / FUDI만 되는 길
   ─ 프로그램 API(require)          ─┘                            └─ Max 어댑터(patch-control-max.cjs) ─ 기존 maxmsp-mcp 도구(ai-mcp.cjs max_*)
```
- 구조 꼴은 새 IR이 아니라 앱의 `PdGraph`(app/src/model/music-pd.ts, pde_graph JSON)를 넓힌 것(cls·sigin·sigout·sub 추가).
- 연산: `create{id?,kind?,text,x?,y?,canvas?}` `delete{ref}` `move{ref,x,y}` `edit{ref,text,dropInvalid?}` `connect/disconnect{from,outlet,to,inlet}` `send{receiver,atoms}` `dsp{on}`. ref = 거래 **시작 때** 차례 번호 또는 이 거래에서 만든 id. canvas = 하위 패치 이름(`pd-voice`) 또는 만든 `[pd voice]`의 id.
- 의미 차이는 숨기지 않음: Pd는 신호 출구 → 제어 입구 금지(Pd `canvas_connect` 규칙), Max 어댑터는 그 규칙 없음(`signalRule:'none'`). Max는 DSP 켬/끔·옮기기 도구가 없어 `caps`로 거절 이유를 말함. 엔진 고유: Pd `adapter.pd`(SAVE·PROBE·ARRAY·RENDER), Max `adapter.call(도구, 인자)`.
- 기존 Max 길(ai-mcp.cjs·cw_max_patch.js·connections-mcp.cjs)은 하나도 고치거나 지우지 않았다 — Max 어댑터는 감싸기만.

## 3. 거래 (가이드 6C)

`runTx(adapter, ops, {dryRun, check, faultAfter, verbose})`:
1. **사전 검사**: 모양 → 상자마다 진짜 엔진 CANON(없는 이름 거절, 입출구 수·신호 여부, Pd가 바로잡은 글을 예상 글로) → 출구/입구 범위 · 신호→제어 · 이미 있는 연결 · 없는 연결 끊기 · 하위 패치 안 inlet/outlet이 바뀌면 바깥 `[pd]` 입출구를 x 순서로 다시 셈(신호 여부는 엔진 class 정보 — inlet~의 sigout[0]·outlet~의 sigin[0], 11-25 결함 1 고침).
2. **미리 보기**: 예상 모델과 시작 모델의 diff(더함·지움·옮김·고침·연결 더함/끊음 수). `dryRun`이면 여기서 끝(엔진 안 바뀜).
3. **적용**: FUDI 문장은 모아 한 번에, 지우기·옮기기 앞에서 비움.
4. **전후 비교**: 적용 뒤 각 캔버스 GRAPH가 예상 모델과 같은지(kind·글·연결·ok). 다르면 실패.
5. **되돌림**: 적용 전 기준 = SAVE 글 + 배열 값(저장 글에 값이 안 남는 `[array define]`·`[table]`도) → LOAD + 값 다시 씀 → 다시 저장해 **바이트 비교**(`rollback.exact`).
- 답은 요약만(`ok·phase·errors·diff 수·created·ms`) + `snapshot{before,after}` = 실행 취소 한 칸(MCP 서버 `pd_undo/pd_redo`가 씀).
- 앱과 이을 자리(아직 안 이음): `snapshot.before/after`가 `loop/external-history.ts`의 외부 변경 한 칸·`app/external-tx.ts`(PK-18 거래)와 같은 역할이고, 여러 프로그램 묶음은 `app/undo-group.ts` `runGrouped`(UNDO-GROUP-01)의 외부 걸음 하나로 넣으면 된다 — 되돌릴 때 CAS = "지금 저장 글이 after와 같을 때만 before로"(사람이 그새 Pd에서 고쳤으면 덮지 않음). `send`(이미 나간 메시지)는 그 엔진의 once(되돌리지 않음)로 적는다. App.tsx는 건드리지 않았다. 앱 안 Pd 트랙(pd-bridge.ts — 패치 글이 작품에 있음)에는 FUDI만 되는 길(`pdAdapter(pd, {fudiOnly:true})` — 지우기는 구조에서 다시 짓기, 옮기기 없음)을 wasm `pde_fudi/pde_graph` 위에 붙이면 된다.

## 4. MCP·Code Mode (가이드 7절)

- 서버: `node desktop/pd-mcp-server.cjs` (stdio JSON-RPC, 요청은 받은 순서대로). 도구 35개: jfboisvenue/앱 직접 길 이름 16개(`pd_create_object`… `{params:{…}}`도 받음) + jfboisvenue 기준점 4개(`pd_snapshot pd_restore pd_list_checkpoints pd_diff` — 그쪽은 git 폴더에 쓰지만 여기는 메모리) + `pd_get_graph pd_probe_object pd_delete_object pd_move_object pd_edit_object pd_apply pd_run_code pd_save_patch pd_restore_patch pd_undo pd_redo pd_read_array pd_set_value pd_log pd_render_check`(11-25 — 패치·지금 캔버스 사본을 새 pd-serve/wasm에서 그려 dsptest 판정만, `desktop/pd-render-check.cjs`).
  호환 이름도 사전 검사를 거친다(다른 점 — 없는 상자는 엔진에 닿기 전에 거절).
- 대량: `pd_apply {ops:[…]}` 또는 `pd_run_code {code}` — 상자 100 + 연결 100 = **도구 부름 1번**, 답 4KB 미만. Code Mode 스크립트는 `node --permission` 따로 프로세스(파일 쓰기·자식 프로세스 막힘, 128MB, 시간 넘으면 죽임) 안 vm에서 돌아 **연산 목록만** 낸다.
- CLI(MCP 없이 같은 백엔드): `node desktop/pd-cli.cjs [--patch a.pd] [--dry] [--save] [--render 초] <ops.json|script.js|->` → 요약 JSON 한 줄(+ `--save`면 패치 글, `--render`면 RMS·Peak). 파일은 읽기만. jfboisvenue의 `pd_export_pd`(파일 쓰기)·presets·templates·py4pd는 아직 없음.
- Claude Code에 붙이기 예: `claude mcp add renat-pd -e PD_SERVE=/home/claude/pd-native/pd-serve -- node /path/desktop/pd-mcp-server.cjs`. 유료 LLM API 없음.

## 5. 시험(진짜 엔진) — `node --test desktop/patch-control.test.cjs`

| 시험 | 결과(11-25 VM) |
|---|---|
| 상자 100 + 연결 100 한 거래 → GRAPH·저장 글 일치 | 통과(수십 ms) · 1000+1000 = 117ms |
| 신호→제어·없는 입구 연결 → 사전 거절, 패치 바이트 그대로 | 통과 |
| 80개 중 50번째 뒤 일부러 실패 → 되돌림, 원래 저장 글과 바이트 같음(하위 패치·배열 값 포함) | 통과 |
| 사전 검사 끄고 잘못된 연결 → 엔진 거절을 전후 비교로 잡아 되돌림 | 통과 |
| 실행 중 `send freq 880` → 실제 출력 주파수 440→880(영점 교차 ±2Hz) · 고치기·옮기기·지우기 제자리, 연결 유지, 진폭 0.25 | 통과 |
| FUDI만 되는 길의 지우기 = 제자리 지우기와 같은 구조 | 통과 |
| MCP: 호환 이름·pd_run_code 100+100 1번·undo/redo 바이트 같음·미리 보기는 안 바꿈 | 통과 |
| 엔진이 바로잡는 글(440.0·빈칸·$1·`\;` 메시지)도 예상과 일치 · LOAD가 `\$1`을 0으로 바꾸지 않음(고친 결함) | 통과 |
| CLI: .pd 열기 → 연산 JSON → RMS = 0.5/√2(진짜 소리), 원본 .pd 그대로 | 통과 |
| Max 어댑터(가짜 call): 같은 연산 → add_max_object/connect_max_objects · 보상 되돌림 | 통과(가짜 — 실제 Max 미확인) |

## 6. 한계(정직하게)

- 되돌림은 **구조 + 배열 값**까지. 상자 안 실행 상태(osc~ 위상, [f]·[delay] 안 값)는 처음으로 돌아간다. 보낸 메시지(`send`)는 되돌리지 않는다. `$0`이 든 배열 이름은 값 복원에서 빠진다.
- 하위 패치 상자의 글 고치기는 거절(안 내용이 사라짐). 하위 패치를 지우면 그 안 캔버스 추적도 지움.
- PROBE는 상자를 잠깐 진짜로 만든다 — `[netreceive 3000]` 같은 상자는 그 순간 포트를 연다.
- Code Mode 격리: Node 22 권한 모델은 네트워크를 막지 않는다. 스크립트는 사용자의 구독 AI가 쓴 것만 받는 전제(ASSUMPTION PD-CODE-ISO).
- Max 어댑터는 가짜 call로만 시험 — 실제 Max 9 + maxmsp-mcp에서 `get_objects_in_patch` 답 모양 확인 필요(PC). 상자 글 고치기는 Max에서 아직 안 함.
- Windows: pd-serve는 Linux VM에서만 지어 봤다. Windows용은 같은 C를 MinGW/MSVC로 짓거나 앱 안 wasm 길(fudiOnly)을 쓴다 — 미확인.
- 앱 화면과 이음(11-25 PD-INTEG — 상태표 6행): 앱 안 Pd 트랙 거래 `desktop/pd-app-tx.cjs` · 구조 칸 선택 맞춤 · 넣은 뒤 소리 검사.
- 주의(11-25 실제로 겪음): `/home/claude/pd-native/pd-serve`는 여러 갈래가 같이 쓰는 자리라 다른 갈래가 옛 `build-serve.sh`로 다시 지으면 INTROSPECT가 사라진다 → `build-serve.sh`를 이 판으로 다시 돌리면 됨(dsptest는 옛 판을 알아보고 옛 계측 주인으로 물러남).

## 7. 앱 안 Pd 트랙 — 보이스·샘플 정확 음 시작·재생 중 다시 짓기 (W1 FX-07·08·09, 11-26 · 사용자 13:3x "모두 코드로")

원천: [SURVEY_C](final/SURVEY_C.md) D-C3·D-C4·D-C5 (C-26·C-30·C-31). 시험: `app/tools/pd-voices.test.ts`(진짜 libpd wasm, 고치기 전 코드에서 6개 모두 실패 확인 → 고친 뒤 통과).

| 결함 | 원인 | 고침 |
|---|---|---|
| FX-07 화음 → 마지막 음만 | 커널이 음 id 하나 · `cw_pitch`/`cw_vel`/`cw_gate` 수 하나씩만 | 음마다 `[r cw_note]`에 목록 `보이스 음높이 세기`(보이스 1..32, 앱이 배정: 빈 가장 작은 번호 · 다 차면 가장 오래된 것을 `v p 0`으로 놓고 씀) · 놓으면 `보이스 음높이 0`. [poly] 출력 꼴이라 `[route 1 2 3]`·`[unpack]`·`[clone -s 1 …]`로 받음. 단음 계약은 그대로(마지막 음 · 단음 패치 소리 같음) |
| FX-08 음 시작이 블록 경계로 밀림(6000→6016) | 커널이 64프레임을 미리 그린 뒤에 음이 옴 → 다음 블록 처음에 Pd에 닿음 | music-dsp가 큐에서 그 트랙의 다음 블록 안 음 켬/끔을 미리 보여 줌(`rackTr.ahead`) → 커널이 블록을 그리기 **전에** 오프셋과 함께 `pde_at`(Pd 시계)로 보냄 → 그 프레임에 music-dsp가 다시 부르면 건너뜀. **표본 정확은 `[vline~]`처럼 Pd 논리 시간을 쓰는 패치만**: `[vline~]` = 정확한 표본(6000·18000·30000, 끝 9000…) · `[sig~]`·`[line~]` = Pd 규칙대로 블록 단위(D-C4 원래 재현 패치 `[sig~]`는 6000이 아니라 5952 — 고친 것이 아니라 Pd 규칙으로 한정)(진짜 Pd 시계 `[del 125]`로 낸 것과 표본까지 같음 — 6000이 든 블록 처음 5952). 기본 패치의 엔벨로프는 `line~`→`vline~`(새 Pd 트랙부터 표본 정확 — 저장된 작품 글은 그대로) |
| FX-09 재생 중 다시 짓기가 오디오 스레드에서 wasm 인스턴스를 새로 만듦 | build가 패치가 바뀌면 `new WebAssembly.Instance` + `pde_init`(VM 인스턴스 ~5 ms + init ~5 ms, 부하 때 20~130 ms) | 처음 한 번만 인스턴스. 통째로 바뀌면 같은 Pd에서: PD_FADE 128프레임 줄임 → 블록 경계에서 `__dsp 0`·`clear` → 블록마다 16문장씩 지음(DSP 끈 채 — 상자마다 DSP 다시 짜지 않게) → `__dsp 1` → 128프레임 키움. 엔진이 받을 수 없는 글(ASCII 밖·256 KB 넘음)이면 앞 그래프 그대로 + 이유(`note`) |

- 왜 인스턴스를 처리기 밖에서 미리 만들어 넘기지 않았나: wasm 인스턴스·메모리(공유 아님)는 postMessage로 옮길 수 없고, AudioWorklet 범위는 Worker를 못 띄운다. 그래서 '만들기'를 없애고 같은 인스턴스를 다시 씀(조사 표의 다른 안 '두 벌 교차'는 인스턴스를 하나 더 만들어야 해서 같은 비용).
- VM 측정(11-26 13:50, 부하 평균 16 — 2코어에 에이전트 여섯, 거친 값 · 처리기 호출 128프레임 = 예산 2.667 ms): 예전 새로 짓기 중앙 20.8 ms(최대 43.8) → 기본 패치 바꿔 끼우기 호출당 중앙 0.021 · p95 0.11 · 최대 0.42 ms. 상자 801개 패치 짓기 호출당 중앙 0.26 · p95 0.88 · 최대 3.2 ms(208호출 ≈ 0.55 s 조용). **남은 한 번 비용**: 큰 앞 패치 지우기(`clear`, 상자 800개 12~37 ms)와 큰 패치 DSP 켜기 정렬(2~17 ms) — Pd에 상자 하나씩 지우는 메시지가 없어 쪼개지 못함.
- 정직하게(바뀐 동작): 다시 짓기 동안 그 트랙은 짧게 조용(기본 패치 ≈ 128+64+128 프레임 ≈ 7 ms) · 새 상자의 상태(위상·[f] 값)는 처음부터(예전과 같음) · 걸려 있던 음은 새 패치에 다시 보내지 않음(예전 새 인스턴스와 같음) · `[random]`·`[noise~]` 씨앗은 Pd 정적 계수라 새 인스턴스와 다를 수 있음(재생 중 고친 소리는 원래 WAV로 다시 만들 수 없는 것이라 '실시간 = WAV' 약속 밖).
- 미리 볼 수 없는 음(블록을 그린 뒤 큐에 들어온 음)은 예전처럼 다음 블록 처음 — 재생기는 PLAN_REFILL 1024프레임 앞까지 계획하므로 보통은 없음.
- `[clone voice 4]` 실패 원인: 추상화 `voice.pd` 파일이 앱 안 Pd에 없음(WASI `path_open` = NOSYS, 작품에는 pd-canvas 글 하나만 있음). 파일 길을 여는 것은 '작품에 추상화 글을 담는 자리'라는 새 저장 형식·편집 길이 필요해 **고치지 않고 질문 거리로 남김**(11-26 09:2x "FUDI로 하위 패치를 짓는 길은 새 기능" 과 같은 결). 그동안 보이스는 `[route]`·ELSE/cyclone 물체로 받음.
- PC 확인 목록(요청표 32에 덧붙일 줄): ① 재생 중 Pd 패치 글을 앞부분부터 고치기·실행 취소 30회 → xrun 0·딸깍 없음(귀) ② 상자 수백 개 패치로 바꾸기/되돌리기 → xrun 세기(남은 `clear` 비용) ③ 화음 스텝 → 세 음이 들림 ④ `[vline~]` 패치와 체인 트랙을 같은 박에 → 플램 없음(귀).

### 7-1. Codex 검토(FAIL, [REVIEW_CODEX_W1_PD](final/REVIEW_CODEX_W1_PD.md)) 뒤 고침 — 11-26 오후

먼저 실패하는 시험을 더하고(`pd-voices.test.ts` '검토 ①~⑩' 6개 — 고치기 전 코드에서 6개 모두 실패: 음 100개에서 표본 106 = 66(기대 68) 등) 고쳤다.

| 검토 | 고침 |
|---|---|
| ① 시계 넘침(2)을 JS가 무시 → 순서·시각 깨짐 | 시계 256 → 2048칸 · `pde_at_free()`로 남은 칸을 보고 음 하나에 5칸이 안 되면 **그 음과 그 블록 뒤 음은 미리 보내지 않음** → music-dsp가 그 프레임에 차례대로 보냄(다음 블록 처음, 순서 지킴) · 늦은 수(`late`)·넘침 수(`overflow`)를 처리기 보고 `pdHealth`로 → Pd 구조 칸에 한 줄(`Pd 처리기 상태`) |
| ② 미리 보낸 칸 64 넘침 | 칸을 없앰: 미리 보낸 **사건 자체**에 표(`d = 1`, music-ahead.ts)를 붙여 music-dsp가 그 프레임에 커널을 다시 부르지 않음(id·종류 짝 맞추기 없음 → 프레임·세대 어긋남도 없음) |
| ③⑤ 다시 짓는 중 음이 받는 곳 없이 사라짐 · 교체 뒤 커널 보이스 상태와 그래프가 어긋남 | 다시 짓는 동안은 미리 보내지 않고 상태(보이스·단음)만 갱신 → 다 지은 뒤 **지금 걸린 음을 새 그래프에 다시 보냄**(단음 cw_pitch·cw_vel·cw_gate 1 · 보이스마다 cw_note). 비우는 대신 다시 보내 커널 상태 = 그래프(끔도 짝이 맞음) |
| ④ 나눠 짓다 거절되면 앞 그래프를 못 지킴 | 들어올 때 ASCII·길이 검사(그 전에는 지우지 않음) + 조각이 거절되면 **앞 패치 글로 다시 지음**(`NOTE_FAIL` '다시 짓기 실패 → 앞 패치 글로 되돌림' · 되돌리기도 실패하면 `NOTE_FAIL2`) · `p.patch`는 다 지은 뒤에만 바뀜 · status는 엔진 상태(ok) 그대로, 실패는 `health().note`·보고·화면 |
| ⑥ 시험이 제자리 비교 | 같은 트랙에 `[sig~ 1]` 기준을 따로 렌더해 출력/기준 = 67 |
| ⑦ 이어 붙이기는 한 번에 | 16문장 이하만 예전처럼 바로(MCP 한 줄씩 — 소리 안 줄임) · 그보다 크면 통째 다시 짓기와 같은 길(줄이고·DSP 끄고·나눠서) |
| ⑧ 소리 스레드 JS 할당 | 입력 칸에 글 범위를 바로 씀(`fudiRange` — `t.slice`·`ascii` 배열 없음) · 메모리 보기는 메모리가 자랄 때만 새로 · `render` 보기 재사용 · `hear`는 정규식 없이 훑음(새 이름만 글) · 이유 글은 고정 글. **남은 것**: `take()`가 보고마다 작은 객체(예전부터) · build(메시지 때)의 이어 붙이기 검사 정규식 · 새 [s cw_out_] 이름 글 |
| ⑨ 기본 패치가 단음 | 새 기본 패치 = `[r cw_note]` → `[route 1 2 3 4]` → 보이스 넷(사인 둘 + `vline~` 엔벨로프) — 화음 [60,64,67] 세 음 확인(PCM). 상자 47개·선 61개(e2e pd-track·pd-integ 기대값을 새 번호로). 단음 계약은 커널이 그대로 보냄 · 저장된 작품 글은 안 바꿈 · 보이스 5번부터는 소리 없음(route를 늘려 고침) |
| ⑩ clear·DSP 켜기 한 번 정지 | `pde_clear_some(n)`(C, `glist_delete` — glist_clear와 같은 길)로 블록마다 32상자씩 지움. **DSP 켜기 정렬은 쪼갤 수 없음**(Pd `canvas_start_dsp`가 사슬 전체를 한 번에 짬) — 한계 |

- VM 측정(15:47, 부하 평균 0.8 — 낮을 때, 처리기 호출 128프레임 = 2.667 ms): 기본 패치 바꿔 끼우기 호출당 중앙 0.058 · p95 0.19 · 최대 1.3 ms · 상자 800개 뒤 지우기 최대 **1.5 ms**(예전 한 번에 12~37 ms) · 상자 801개 짓기 중앙 0.26 · p95 1.0 · **최대 3.9 ms**(마지막 `__dsp 1` 정렬 — 예산 넘음, 남은 한계) · 평소 호출 최대 0.7 ms.
- 아직 확인 못 함(검토 불확실성): 실제 PC xrun·딸깍 · 오디오 스레드 GC 정지 · audible 바뀜·되감기·되풀이에서 미리 보낸 표의 정합(사건마다 표라 큐에서 지워지면 함께 사라짐 — 시험은 정상 큐만).

### 7-2. Codex 2차 검토(FAIL, [REVIEW_CODEX_W1_PD_2](final/REVIEW_CODEX_W1_PD_2.md)) 뒤 고침 — 11-26 저녁
고치기 전 코드(1e681b19^)에서 새 시험 7개가 실패하는 것을 먼저 확인(`app/tools/pd-voices.test.ts` "2차 …") → 고친 뒤 통과. 코드: `app/src/worklets/pd-kernel.ts` · `engine/puredata-lite/pd_engine.c` · `app/src/model/music-pd.ts` · `app/src/app/pd-health-text.ts`(새 — 상태 줄 글) · `pd-panel.tsx` · `rack-extras.ts`.

| 지적 | 고침 |
|---|---|
| P1 되돌리기도 실패 → 반쯤 지은 그래프를 켜고 '빈 그래프' | `halt`: DSP 꺼진 채 멈춤(소리 0) · 이유 "다시 짓기·되돌리기 모두 실패 — 반쯤 지은 그래프라 조용히 멈춤" · `stale` 표시. 같은 글을 다시 넣어도 다시 지음(`dead`) |
| P1 실패 갈래가 최신 편집(C)을 덮음 | 실패 때 대기 글(`want`)이 있으면 그것을 지음(사람의 마지막 편집이 이김). 대기 없이 앞 글로 되돌리면 `req ≠ patch` → 상태 줄 "저장 글과 도는 그래프가 달라요" |
| P1 `__dsp 1` 동기 · 지우기 훑기 | C `pde_clear_some`이 남은 목록을 세지 않음(1 더 있음 · 0 끝 · −1 캔버스 없음). 커널이 지우기 한 번을 재어 0.5 ms 넘으면 개수 반, 0.125 ms 밑이면 두 배(1..32) — 상자마다 선 수가 달라 개수로는 시간이 안 정해짐. `__dsp 1`은 Pd `canvas_start_dsp`라 쪼갤 수 없음 → 재어서 처리기 보고 `pdHealth.dspMs`·화면 "DSP 다시 짜기 N ms"(처리기 범위에 `performance`가 없으면 ms 단위 Date — 0이면 "1 ms 미만"), 짓는 중 "다시 짓는 중(소리 줄임)" |
| 예전 wasm(pde_at_free 없음) atFree=Infinity | 0 → 미리 보내지 않음(블록 처음 · 늦음으로 셈 — 순서를 깨지 않음). 시험: Instance에서 두 함수를 뺀 채 100음 |
| P2 clearSome −1 | 끝난 것으로 치지 않음 → 조용 + "앞 그래프 지우기 실패" |
| P2 바꿔 끼우기 전 Undo | 줄이는 중(지우기 전)에 앞 글로 돌아오면 대기만 취소 — 상자 상태 그대로([f]가 기억한 7) |
| P2 17번째 `;` 경계 | `smallAppend`: 16문장 뒤 남은 것이 빈칸뿐일 때만 바로 |
| P2 busy 중 stop | 앞 그래프가 살아 있으면(줄이는 중) gate·보이스 끔 · 지우는/짓는 중이면 상태만 비움 |
| P2 resend 정직 | 주석·문서: "걸린 음 **다시 시작**"(엔벨로프·메시지가 다시 돎). 시험: 보이스 여럿·짓는 중 끈 음 안 감·짓는 중 정지 뒤 안 감·33번째 음이 보이스 1을 훔치고 옛 id 끔이 새 음을 끄지 않음 |
| P2 기본 패치 보이스 4 vs 커널 32 | 기본 패치를 **여덟** 보이스로(`PD_DEFAULT_VOICES`, 상자 91·선 121 — 두 손 화음·패드 겹침이 대개 8음 안, 상자 수·다시 짓기 시간을 키우지 않음). 9번째 동시 음부터는 상태 줄이 "기본 패치는 보이스 8까지 소리…"(커널이 쓴 가장 큰 보이스 번호 `maxVoice`). 저장된 작품 글은 바꾸지 않음 |

- 측정 방법: `pdEngine`(같은 wasm)에 패치를 넣고 `__dsp 1` 한 번을 `performance.now()`로 7번 — Node, VM 부하 평균 9~15(다른 에이전트 다섯과 같이 — 흔들림 큼). 기본 패치(91상자) 중앙 0.08~0.10 · 최대 0.7~0.8 ms · 신호 상자 400개 중앙 0.7~2.7 · 800개 2.8~6.9 · 1600개 25~36 ms. 처리기 호출 128프레임 = 2.667 ms이므로 **신호 상자 수백 개를 넘는 패치는 다 지은 그 한 블록에서 끊길 수 있다**(쪼갤 수 없음 — 화면에 그 ms를 보임). 지우기 1600상자 1개씩: 대개 0.0~0.3 ms, 부하 튐 3~7 ms.
- wasm 다시 지음(새 OUT `/tmp/pdw-w1pd`, wasi-sdk 34): 2,427,373 → 2,427,339바이트 · sha256 `9b670c73927c4fcf14a5b6ff273bdd7e128d69318f43e59dde391c1b3c4d3179`.
- 시험: 단위 pd-voices 22 · pd-engine 9 · music-worklet·pd-out·pd-libs·artwork-tidewell · arch·responsibility 통과(가짜 큐로 커널 직접 + 진짜 wasm). e2e pd-track(상태 줄 "DSP 다시 짜기" 확인·스크린샷)·pd-integ·pd-out·sched-worklet 통과 — pd-track·pd-out은 VM 부하(평균 13~15)에서 시험 30 s 상한을 넘어 실패했고 `--timeout 120000`으로 혼자 다시 돌려 통과(27.9 s·39.1 s).
- 남은 것: 실제 PC xrun·딸깍(사람) · `__dsp 1` 자체의 상한은 없음(Pd 구조) · 한 블록 600음 같은 시계 칸 초과는 여전히 늦음으로 셈(표본 정확 아님 — 표시됨) · sig~ 6000 표본은 Pd 규칙상 블록 단위 · clone 추상화 파일 제공은 범위 밖.

### 7-3. Codex 3차 검토(FAIL, [REVIEW_CODEX_W1_PD_3](final/REVIEW_CODEX_W1_PD_3.md)) 뒤 고침 — 11-26 밤
고치기 전 커널(이 절 앞 커밋)에서 새 시험 4개 실패 확인 → 고친 뒤 pd-voices 25 통과.

| 지적 | 고침 |
|---|---|
| P1(새) 바꿔 끼우기 대기 중(지우기 전) 끈 음이 Undo 취소 뒤에도 gate 1로 계속 울림 | 원인: 대기(줄이는 중)도 "짓는 중"으로 쳐서 음 메시지를 생략. 고침: `alive` = 지우는/짓는 중·멈춤이 아닐 때 — 대기 중에는 앞 그래프가 살아 있으니 켬·끔·미리 보내기를 그대로 보냄. 취소하면 앞 그래프 = 커널 상태, 실제로 바꿔 끼우면 resend가 새 그래프에 맞춤. 시험: 검토 재현 순서(A 켬 → B 요청 → 끔 → Undo → 계속 = 조용) + 켬 쪽(대기 중 켬 → Undo → 울림) |
| P1(잔존) `__dsp 1` 예산 | **코드 그대로**(사용자 대기 — DECISION_REQUESTS 11-26 19:18 · 메모 `final/PD_REBUILD_GLITCH_MEMO_20261126.md`). 측정·표시는 유지 |
| P2 maxVoice가 줄지 않음 · 기본 패치와 같은 글일 때만 알림 | 커널은 **지금 걸린 보이스**(비트 `held`)를 보고. 화면은 구조에서 `[r cw_note]` → 수만 든 `[route …]`의 번호를 읽어(`routedVoices` — 기본 8·예전 4·좌표만 고친 기본·사람이 만든 같은 꼴) "이 패치는 보이스 번호 1~8만 받음 — 지금 걸린 보이스 9번은 안 들림". 다 놓으면 사라짐 |
| P2 '1 ms 미만' 단정 | `dspRes`(performance 0.001 · Date 1 ms) 보고 → 음수 "측정 안 됨" · 해상도 밑 "N ms 미만(시계 해상도)" · 그 밖 "N ms". 처음 켬·바꿔 끼움·작은 이어 짓기(DSP 켠 채 문장 넣기 전체)도 재고 어느 것인지 표시(`dspWhat`) |
| P2 멈춤(dead)에 음 메시지 | `alive`에 멈춤 포함 → 상태만 · 다시 지으면 걸린 음만 보냄(시험: 반쯤 지은 그래프에 [print]가 있어도 아무것도 안 찍힘) |
| 시험 약점 | resend·훔치기를 `[print]` 인쇄 기록으로 **보낸 메시지 전부** 차례대로 확인("1 41 0" 놓기 → "1 90 0.25") · `run`이 반복 상한에 닿으면 실패 · 시간 정규식이 "미만"·"측정 안 됨"을 받음 |

- 측정 환경(다음 검토에 이 절과 함께 보냄): Node 22.23.5 · 2 vCPU Intel Xeon 2.1 GHz VM · 다른 에이전트 다섯과 공유(부하 평균 9~15) · 같은 `pd-lite.wasm`(sha256 `9b670c73…3179`, 이번에 C 바뀜 없음 → 다시 짓지 않음) · `pdEngine`에 패치 넣고 `__dsp 1` 한 번을 `performance.now()`로 7번(중앙·최대). 처리기(AudioWorklet)에는 `performance`가 없어 앱 화면 값은 Date(1 ms 해상도).
- 시험: 단위 pd-voices 25(고치기 전 4 실패) · e2e pd-track(상태 줄 "· 바꿔 끼울 때")·pd-integ 통과(VM 부하로 `--timeout 120000`).

### 7-4. Codex 4차 검토(PASS, [REVIEW_CODEX_W1_PD_4](final/REVIEW_CODEX_W1_PD_4.md)) 남은 P2 셋 — 11-26 밤
고치기 전 코드에서 새 시험 3개 실패 확인 → 고친 뒤 pd-voices 28 통과.
- **받는 보이스(routedVoices)**: `[route]`의 불일치(마지막) 출구가 어디든 이어져 있으면 받는 번호를 **모름**(null) → "안 들림"이라 하지 않음. 시험에 **진짜 예전 4보이스 기본 패치**(1e681b19^ 생성식 그대로)를 넣어 1~4 · 보이스 5 알림 확인.
- **DSP 시간 표시**: 해상도 가정(`dspRes`)을 없앰. 0이면 "측정값 0 — 시계 정밀도로 구분 안 됨"(미만이라 단정하지 않음), 음수(아주 작은 것 포함 — 보고에서 반올림하지 않음)는 "측정 안 됨", 그 밖은 잰 값(유효 숫자 셋). 7-2·7-3절의 "1 ms 미만"·"해상도 미만" 표시는 이것으로 바뀜.
- **멈춘 뒤 다시 짓기 요청 직후**: `dead`를 build에서 풀지 않고 지우기를 시작할 때 풂 → 요청과 첫 process 사이 켬·끔도 반쯤 지은 그래프에 안 감(시험: [print]가 남은 부분 그래프 · 요청 직후 켬 둘·끔 하나 → 아무것도 안 찍힘 → 다 지은 뒤 걸린 음 하나만). 정상 그래프의 교체 대기는 그대로 앞 그래프에 보냄(3차 고침).
- 끊김 없는 재빌드는 손대지 않음(사용자 대기).

## 8. RUE P1-msg 메시지 형식화 — 11-26 밤 (RUE-13 사용자 승인 · 계획 `PD_UNIFIED_ENGINE_PLAN_20261126.md` §10, 브랜치 `claude/rue-p1-msg`)
먼저 시험 `app/tools/pd-msg.test.ts`(진짜 libpd wasm)를 쓰고, 고치기 전 코드에서 10개 모두 실패하는 것을 확인했다(symbol·list·bang 길이 없고 [s cw_out_…]는 수만 받음) → 고친 뒤 11개 통과.

| 방향 | 무엇 | 어디 |
|---|---|---|
| 앱 → Pd | `{ send, atoms: (수\|글)[], at? }` — 원자 [] = bang · 첫 원자가 글이면 선택자(`['symbol','x']`·`['set',3]`·`['foo',1]`) · 수 하나 = float · 그 밖 = list. 뜻은 FUDI `; 이름 원자…`(pde_fudi `__send`)와 같음. `at`(엔진 프레임 = 처리기 currentFrame)이 있으면 커널 큐(256칸, 시각 차례 · 같은 시각은 넣은 차례)에 두었다가 그 블록을 그리기 **전에** 블록 안 오프셋으로 Pd 시계에(`pde_msg` — `pde_at`과 같은 꼴: [vline~]은 그 표본). 지난 시각은 블록 처음(`msgLate`) · 큐가 차면 거절(`msgDrop`) · 예약 칸이 모자라면 그 블록 것을 모두 바로(차례 지킴, 늦음으로 셈). 지우는/짓는 중이면 다 지은 뒤 | C `pde_msg`·`pde_msgmeta`·`pde_msgnum`·`pde_msg_free` · `app/src/worklets/pd-msg.ts`(새) · `pd-kernel.ts` message · `cw-music.ts` 'pd-send'(atoms 있으면 새 꼴) · 메인 `app/src/app/pd-msg-send.ts`(새) |
| Pd → 앱 | 듣는 `[s cw_out_…]`의 bang·float·symbol·list·anything 하나하나를 C 사건 큐(1024칸)에 **시각(엔진 프레임 — 이 그리기 첫 프레임 + 지난 Pd 논리 시간)·순번**과 함께. 넘치면 앞 것을 지키고 새 것을 버리며 셈(`drop` → 보고 · `pdHealth.evDrop` · Pd 칸 상태 줄). 원자 32개 넘는 목록은 앞 32개 + 원래 길이(`more`). **연속 값**(이름별 마지막 수 `trackOut`)은 예전 그대로 따로 | C 훅 `banghook·symbolhook·messagehook`·listhook(여럿) · `pde_ev_*` · `pde_frame` · 커널 `events()` → `rack-extras` 보고 `trackOut[트랙]['@ev']` → 메인 `pd-out.ts` `pdOut.events(경로, since, chan?)`·`eventLoss()`(메인은 트랙마다 최근 512개, 밀어낸 수 따로) |
| FUDI·MCP `__send` | PD-SEND-NUM(수만) 풂: `__send x` = bang · `__send x symbol a` · `__send x 1 two .5` · `__send x hello` 모두 실시간으로. 수 하나는 예전 길(pdSend) 그대로. 버림: `$`로 시작하는 낱말 · 원자 32개 넘음 · ASCII 밖(버린 수를 이유와 함께 돌려줌) | `pd-bridge.ts` nextPatch · `pd-mcp-server.cjs` 설명 · `integrations/pd-port/skill/SKILL.md` |

- **상한(미리 잡은 칸)**: 메시지 원자 32 · 글 127바이트(ASCII 보이는 글자, 빈칸 없음) · 시각 메시지 큐 256(JS)·예약 시계 256(C, 같은 수라 한 블록 것이 다 들어감) · 사건 큐 1024 · 사건 원자 32. 음 예약(`pde_at` 2048칸)은 따로·그대로.
- **할당**: C는 위 칸만 씀. 시험이 Pd `getbytes`·`resizebytes` 수를 셈(wasm 링크 `--wrap` + `-DPDE_COUNT_ALLOC` → `pde_allocs()`; Pd 원본은 그대로) — 데운 뒤 50바퀴(블록마다 시각 symbol·list 40개 보내고 사건 받기) **0**. 처음 보는 글은 Pd 기호표에 한 번 들어감(같은 글 반복은 0). JS는 블록 길(큐 넣기·꺼내기·칸 쓰기)이 미리 만든 배열만 쓴다(재지는 않음 — V8 할당 계수 없음 [추정]). 사건을 JS 객체로 만드는 것은 보고(약 4096프레임) 때만.
- **시각 맞춤**: Pd 논리 시간은 블록마다 (64/표본율)×TIMEUNITPERSECOND를 더해(이진수로 안 떨어짐 — `m_sched.c` SYSTIMEPERTICK) 블록 경계가 1e-6 표본쯤 어긋났다(처음 시험에서 640 대신 639.9999993) → 정수 표본에 1e-4보다 가까우면 정수로(분수 시계 시각은 그대로).
- **기존 길 비트 같음**: 예전 wasm(`9b670c73…3179`)과 새 wasm으로 기본 패치(8보이스)·Tidewell 패치·LFO([snapshot~] → [s cw_out_lfo] + osc~)를 WAV(2마디, 화음 포함)와 커널 직접(1024프레임 47번 · 켬/끔 · 매번 outputs) 둘 다 그려 **PCM sha·trackOut 모두 같음**(처음엔 일회 비교 → 뒤에 `app/tools/pd-bitsame.test.ts`로 남김: 옛 커널 + 옛 wasm으로 잰 WAV·커널 지문을 고정값으로 두고 지금 판이 같아야 통과 — 옛 커널+옛 wasm · 새 커널+옛 wasm · 새 커널+새 wasm 셋 다 같은 값). 커널 `outputs()` 꼴은 그대로(사건은 따로 `events()`) — 기존 시험이 정확히 비교하는 꼴이라.
- **커널 호출 크기 동등성**(1차 검토 9로 표현을 좁힘 — 처리기 경로와 renderMusic WAV 경로의 메시지 비교는 아님): 같은 시각 메시지(`go 0.5`@1000·`go 0.25`@1001·@3333·@6000 → [route go] → [vline~])를 처리기 128프레임과 WAV 4096프레임으로 그려 PCM 전부·사건 같음, 그 표본에서 값이 바뀜(L[999]=0, L[1000]=0.5, L[1001]=0.25 …).
- **wasm 다시 지음**: `OUT=/tmp/pdw-rue-p1msg bash engine/puredata-lite/build.sh wasm`(wasi-sdk 34, Pd·cyclone·ELSE 오브젝트는 /tmp/pdw-w1pd에서 복사해 다시 쓰고 pd_engine.c만 다시) — 2,427,339 → **2,431,485바이트 · sha256 `ffa77cd0d2ef4c89bd3600204e0c35398c4c4e1e071fb87d4bb32cc96ed0e5a1`**. build.sh: 내보내기 정규식에 `double`(사건 시각) · 같은 이름 한 번(`sort -u`) · wasm만 `--wrap=getbytes,resizebytes`. 네이티브(pd-serve·host)는 계수 없이 그대로 지어짐(gcc로 pd_engine.c 컴파일 확인 · pd-serve 자체는 다시 짓지 않음 — 여러 갈래가 같이 쓰는 `/home/claude/pd-native`).
- **시험(VM, Node 22.23.5 · 2 vCPU · 부하 평균 7~19)**: 단위 `pd-msg` 11 · `pd-voices` 28 · `pd-engine` · `pd-out`(tools·loop) · `pd-libs` · `pd-latency` · `pd-dsptest-engine` · `artwork-tidewell(-project)` · `music-worklet` · `pd-bridge`(바뀐 기대: 수가 아닌 `__send`도 보냄) 모두 통과(13파일 113개) · desktop `pd-bridge`·`pd-app-tx` 통과 · `tsc -b` 통과. ui-r5 병합 뒤(부하 평균 2~8): e2e pd-track·pd-integ·pd-out 통과 · seq-out-pd(@realtime)는 네 개 같이 돌릴 때 한 번 실패, 혼자 다시 돌려 통과 · 단위 전체 3400개 중 실패 4 — music-parity(pd-kernel `clock` 줄이 허용 목록에 없음)·notices는 **ui-r5에서도 같은 실패**, js-box 둘은 혼자 다시 돌려 통과 · check:outside는 shell.test 한 개 실패(ui-r5에서도 같음), 나머지 desktop·python 통과 · `check:changed`는 wasm·C가 바뀌어 전체 검사로 넓어졌는데, ui-r5에 합쳐진 e2e 24개가 시험 목록(test-inventory)에 없어 긴 검사 전에 멈춤(남의 시험 목록이라 고치지 않음).
- **ASSUMPTION PD-OUT-EV**: 수(float)도 사건 큐에 들어간다(사건처럼 쓰는 수 — 음 켬 신호 등 — 를 마지막 값 덮기로 잃지 않게). 연속 값 장부는 수만(글·목록의 '마지막 값'은 만들지 않음).
- **남은 것·한계**: 메인 쪽 시각 붙여 보내는 손잡이(`pdSendAtoms(…, { at })`)는 있으나 지금 부르는 곳은 MCP `__send`(바로)뿐 — 시각 있는 앱 원천(월드 시계·잇기)은 다음 · Pd → 앱 안 시각 연결은 범위 밖(P1-io) · `handPdSent`(WAV 경고 표시)는 ui-r5 병합(w1-music) 뒤 Map 꼴 하나로 — pdSend('hand')와 같은 값(`pd-msg-send.test.ts`) · FUDI 낱말 안 `,`는 Pd에서 문장 나눔인데 다리는 글로 둠(예전부터, ai-mcp-pd PD_ATOM이 허용) · 실제 PC 확인 없음(소리 스레드 GC·xrun).

### 8-1. Codex 1차 검토(FAIL, [REVIEW_CODEX_RUE_P1MSG_1](final/REVIEW_CODEX_RUE_P1MSG_1.md)) 뒤 고침 — 11-26 밤
먼저 시험을 더하고(`pd-msg.test.ts` '검토 고침' 6개 · `pd-msg-gc.test.ts` · `pd-bitsame` 확장 · `pd-bridge.test` 무한 수·이름·반환값) 고쳤다. 완료 기준은 낮추지 않았다.

| 지적 | 고침 |
|---|---|
| 1 사건 시각 기준 | `pde_frame(f)`가 **지금** Pd 논리 시간 = 엔진 프레임 f로 맞춤(기준 프레임·기준 시각 둘 다) · 커널은 블록마다 그리기와 시각 메시지 보내기 **전에** 부름. 시험: 첫 process가 frame0 = 48000 · 48704 → 200000 건너뜀 · 지난 시각 · 블록 사이 바로 보냄(= 그린 블록 끝 200064) |
| 2 seq 커서 | 커널 엔진마다 세대(raw gen) · 메인 `pd-out.ts`가 트랙마다 세대를 매김(raw gen이 바뀌거나 순번이 앞으로 돌아가면 +1 — 처리기 다시 켬도) → `pdOut.events(경로, {gen, seq})`. 시험: 엔진 둘(seq 1부터 다시) — 새 사건이 커서 뒤로 보임 |
| 3 전달 실패 | C `pde_msg` 돌려줌을 나눔(0 받는 곳 없음 · −1 잘못 · −2 준비 안 됨) → 커널 셈 `msgNoRecv`·`msgBad` · 예약 칸이 모자라 시각 전에 보낸 것은 `msgEarly`(늦음과 따로 — 화면 줄도 따로). 시험: 없는 [r]에 미래 메시지 · 무한 수 · C 칸을 다 채운 뒤 미래 메시지 |
| 4 PD-OUT-EV | C 칸 둘: 사건(bang·symbol·list·anything) 1024 · 수 1024 따로(순번은 같이 — 읽을 때 순번 차례로 합침) · 버린 수도 칸마다(`drop`·`fdrop`). 이름별 마지막 수는 그대로. 시험: 수 1030개 뒤 bang·symbol 둘 다 남음 · 수만 6 버림 |
| 5 할당 | 보고 꼴을 바꿈(`app/src/worklets/pd-ev.ts`): 트랙마다 미리 만든 Float64Array 둘을 돌려 씀 → 보고에 **옮겨(transfer)** 보내고 메인이 다 읽은 뒤 `pd-ev-back`으로 돌려줌(cw-music·music-transport). 묶음 객체는 트랙마다 하나를 고쳐 씀 · 사건 글은 소리 스레드에서 안 만듦(기호는 주소, 글은 **그 엔진에서 처음 본 기호만** 한 번 — 상한 4096, 넘으면 `symOver`). 칸이 안 돌아왔으면 사건은 C에서 기다림(넘치면 C가 셈). 메모리 보기는 엔진을 만들 때 한 번 · wasm 메모리가 자랄 때만 다시. **JS 직접 잼**: `tools/pd-msg-gc.ts`를 `--trace-gc --max-semi-space-size=1`로 — 데운 뒤 60000블록(블록마다 시각 list·symbol 2개 + 32블록마다 묶음 받기·돌려주기) Scavenge **0** · 바탕(예전 길) 0 · 대조(블록마다 작은 객체) 2(재는 법이 잡음). 한계: 블록당 수 바이트 밑은 못 잡음 · 메인 풀기는 범위 밖. **C**: 같은 글 반복 getbytes 0 · 처음 보는 글은 기호 하나당 Pd 기호표에 한 번(시험: 새 글 10개 → 20 이하 · 같은 10개 다시 → 0). 기존 보고 길의 할당(trackOut 객체 등, music-dsp.ts:16 예외)은 그대로 |
| 6 입력 검증 | `liveAtoms` 무한 수 버림 · 예전 수 길에도 이름·유한 검사 · `applyFudi`가 버린 수와 못 보낸 수(처리기 없음)를 돌려줌(삼키지 않음) |
| 7 1e-4 맞춤 | 1e-6으로 좁힘. 근거: 시각 기준을 블록마다 다시 잡은 뒤 1분(45000블록) 동안 정수 표본 시각 사건의 맞추기 전 어긋남 **최대 0**(시험이 잼, < 1e-7 확인). 남은 맞춤은 여러 블록을 한 번에 그릴 때를 위한 것. 분수 시각(0.25 · 0.001 · 1e-5 표본)은 그대로 — Pd 시계 자체 정밀도로 1분 뒤 약 4e-7 표본 어긋남(그보다 고운 분수는 Pd도 구분 못 함) |
| 8 비트 같음 보강 | `pd-bitsame`: [snapshot~] → [s] 바로(SNAP) · 미리 보낸 음(tr.ahead → pde_at 오프셋 예약, 화음 켬 2050·2050·2101 / 끔 9300·9300·9301 — cw_note 보이스 + cw_pitch·vel·gate) · 사건 수(새 판 기준 고정: 기본 0 · Tidewell 0 · LFO 94 · SNAP 94). 옛 커널 + 옛 wasm과 새 판이 모두 같은 지문 |
| 9 WAV 일치 | 그 시험 이름·기록을 '커널 호출 크기 동등성'으로 좁힘. renderMusic WAV는 pd-bitsame(기존 길)만 — 시각 메시지를 WAV에 넣는 길은 아직 없음(만들면 새 기능) |

- wasm 다시 지음: 2,431,485 → **2,431,577바이트 · sha256 `dce6c2514c00f478d8f16c0119b845cdcb042214f695de5bde34e60fabf0a507`**(같은 build.sh · OUT=/tmp/pdw-rue-p1msg · pd_engine.c 네이티브 gcc 컴파일도 확인).
- 시험(VM, 부하 평균 2~7): 단위 pd 관련 15파일(pd-msg 17 · pd-msg-gc · pd-bitsame 4 · pd-msg-send · pd-bridge · pd-voices · pd-engine · pd-out · pd-libs · pd-latency · pd-dsptest-engine · artwork-tidewell(-project) · music-worklet) 통과 · `tsc -b` 통과 · desktop pd-bridge·pd-app-tx 통과 · **e2e pd-track·pd-integ·pd-out·seq-out-pd 넷을 같이 5개 통과**(CW_PW_PORT 4391). music-parity 하나는 ui-r5와 같은 실패(pd-kernel `clock` 줄 — 하루 끝 검사 몫).
- e2e에서 잡은 것(고침): 처음엔 pd-out·seq-out-pd가 실패했다 — 메인 보고(`transport.report.trackOut`)에 사건 묶음(돌려줘서 비어 있는 칸)이 남아 화면·시험이 읽는 trackOut 꼴(이름 → 수)이 바뀜. `pdOut.receive`가 다 읽은 뒤 '@ev'를 지워 예전 꼴로 남김. 실제 Chrome에서 보고 8번 중 여러 번 '@ev'가 이어서 온 것으로 칸이 돌아가는 것도 봄(돌아오지 않으면 두 번 뒤 끊김).

### 8-2. Codex 2차 검토(FAIL, [REVIEW_CODEX_RUE_P1MSG_2](final/REVIEW_CODEX_RUE_P1MSG_2.md)) 뒤 고침 — 11-27
ui-r5를 먼저 합치고, 시험을 먼저 썼다(`pd-msg.test.ts` '2차' 6개 — 고치기 전 코드에서 6개 실패 확인 · `pd-msg-gc`를 실제 전송 길로 바꿈 · 새 `pd-rt-wav.test.ts`). 완료 기준은 낮추지 않았다.

| 지적 | 고침 |
|---|---|
| 1 할당 | ① 처음 본 기호: 소리 스레드는 글을 만들지 않는다 — 기호 글자 코드를 수로 그 칸 뒤 이름 자리(16384칸)에 바로 씀, 메인이 글을 만듦. 처음 본 표는 미리 만든 Int32Array(열린 주소 해시, 상한 4096) — Set·배열·글 없음(`pd-ev.ts`). ② cw-music: 받은 'pd-send'(atoms)·'pd-ev-back'을 커널에 전할 객체를 한 벌 고쳐 씀(받은 메시지 자체의 역직렬화는 플랫폼 몫). ③ rack-extras: 사건만 있는 보고의 trackOut 겉(`evOut`)과 트랙 겉(`evWrap`, 엔진 만들 때 한 번)을 고쳐 씀. 연속 값이 있는 보고의 객체는 **기존 보고 길 예외**(music-dsp.ts 머리말 — 이번에 바꾸지 않음, 범위 밖으로 명시). ④ C 새 기호: 앱이 보낸 글로 Pd 기호표에 새로 만드는 것은 엔진마다 **4096개 상한**(넘으면 그 메시지 거절 −4 → `msgSymCap`·화면 줄) — 새 기호 하나 = getbytes 둘(t_symbol 12 B + 글 ≤ 128 B) → 상한까지 많아야 약 573 KB. 이미 있는 기호인지는 Pd 표를 같은 djb2 해시로 찾기만(만들지 않음 — m_class.c dogensym, Pd 판 f009fd8 고정). 받는 이름도 찾기만(없으면 받는 곳 없음). ⑤ **잼**: `tools/pd-msg-gc.ts` — Worker + 진짜 MessagePort + 배포본과 같은 묶음 cw-music + 메인 `pdOut.receive`·'pd-ev-back'(옮김). 할당 바이트 = 사용량 차이 + GC가 비운 양(v8 GCProfiler). 차례 A(바탕) B(새 길: 보고마다 시각 'pd-send' atoms 8개 → 사건 → 묶음 옮김·돌려받음) C(대조: 같은 수·꼴 메시지를 처리기가 모르는 kind로 + 같은 크기 칸 옮김) B C B C S(감도: 블록마다 약 1 KB). 3000블록 결과(VM, 11-27): A 29.54 MB · B 31.48(첫 번 — 데우기) · C 29.34 · B 29.28 · C 29.24 · B 29.14 · C 29.36 · S 31.29 → **데운 뒤 B − C = +0.04 · −0.22 MB(잡음 안)** · S − C = +1.93 MB(감도 대조 잡힘). 시험 기준: B − C < 0.4 MB, S − C > 1.5 MB. **한계**: 바탕(기존 길 — 재생기·보고 등, 이 일꾼에서)이 블록마다 약 10 KB를 할당해 잡음이 ±0.25 MB/3000블록(블록당 ~80 B) — 그 밑은 '0'이라 말하지 못함. 기존 길의 블록당 10 KB는 따로 볼 거리(이번 범위 밖) |
| 2 GEN | 처리기 시작 id(`boot` = cw-music epoch — 메인이 처리기를 새로 띄울 때마다 +1, `setPdEvBoot`) + 엔진 세대. 메인(`pdEvReader`)은 (boot, gen)이 바뀌면 세대 +1. 시험: 엔진 세대 1 그대로 · 순번이 더 큰(10 > 5) 새 처리기 묶음도 새 세대로 |
| 3 기호 상한 | 상한을 넘거나 이번 칸 이름 자리가 모자란 기호는 이름 없이 감 → 메인은 사건을 버리지 않고 '?'로 두고 `unnamed`를 셈(듣는 이름 거르기에서도 빠지지 않음) · 커널 `evSymOver` → 화면 줄 "이름표가 넘쳐…". 시험: 서로 다른 기호 5000개 → 사건 5000개 그대로(뒤쪽 원자 '?') · 상한 뒤 처음 듣는 이름 → '?' 사건 1 · unnamed 1 |
| 4 메인 512 | 메인도 사건·수 목록을 따로(각각 최근 512) · 상한은 **지난** 묶음에만(방금 받은 묶음은 통째로 — 알림 받은 소비자가 다 읽게) · (gen, seq) 차례로 합쳐 읽음. 시험: bang 하나 뒤 수 1024개 → bang 남음 · 다음 묶음 뒤에도 bang 둘 · 수만 밀려남(fevicted) |
| 5 evDrop | health가 C가 **지금** 버린 수(아직 안 읽은 것)를 바로 더함 · 칸이 안 돌아와 기다리면 `evWait` → 화면 줄. 시험: 칸 둘을 안 돌려주고 1100개 → evDrop 76 · evWait · 줄 |
| 6 msgEarly | 늦음·앞당김은 **보낸 것만** 셈. 받는 곳 없음·잘못·기호 상한·엔진 없음(준비 안 됨·예전 wasm — `msgNoEngine`)은 따로. 시험: 예약 칸이 찬 상태에서 없는 [r]로 → msgEarly 0 · msgNoRecv 1 |
| 7 실시간 = WAV | 범위를 좁히지 않고 맞춤: `renderMusic`에 `pdMessages`(실시간 'pd-send' {atoms, at}와 같은 꼴 · at = 그리기 프레임 · 블록마다 그 블록 것을 커널 큐에 — 같은 블록 오프셋) · 결과에 `pdEvents`·`pdEvLoss`(WAV도 보고마다 사건 칸을 읽고 돌려줌 — 전에는 WAV에서 칸이 둘 뒤 안 돌아와 사건이 C에 쌓였음). 새 사용자 기능(화면)은 없음 — WAV 길이 실시간과 같은 메시지를 받게 한 것. 시험 `pd-rt-wav.test.ts`: 묶음 cw-music(가짜 AudioWorklet 전역 · 진짜 wasm) + 'pd-send' atoms·at vs renderMusic pdMessages → **PCM 96000표본 모두 같음 · 사건 7개(프레임·차례·내용) 같음** · 그 표본에서 소리가 바뀜 |
| (1차 덧) pd-bitsame | 사건 수 검사는 사건 길이 있는 판(evCap > 0)에서만 — 옛 wasm으로 잴 때 PCM 지문 실패와 사건 길 없음을 섞지 않음 |

- wasm 다시 지음: **2,431,972바이트 · sha256 `c08f4602a3212f14c3527268a39eaf2be8a3c995ea8cce058ca93b53a4ba1c7c`**.
- 시험(VM, 부하 평균 5~9): 단위 pd 관련 19파일 148개 통과(pd-msg 23 · pd-msg-gc · pd-rt-wav · pd-bitsame 4 · pd-msg-send · pd-bridge · pd-voices · pd-engine · pd-out(tools·loop) · pd-libs · pd-latency · pd-dsptest-engine · artwork-tidewell(-project) · music-worklet · music-render · music-export) · `tsc -b` · desktop pd-bridge·pd-app-tx · **e2e pd-track·pd-integ·pd-out·seq-out-pd 5개 통과**.
- 남은 것: 실제 PC(xrun·Chrome GC) · 메인 쪽 풀기 할당은 범위 밖 · 순번 int 넘침(약 2^31 사건) 미시험 · 1e-6보다 고운 분수 시각.

### 8-3. Codex 3차 검토(FAIL, [REVIEW_CODEX_RUE_P1MSG_3](final/REVIEW_CODEX_RUE_P1MSG_3.md)) 뒤 고침 — 11-27
ui-r5를 먼저 합치고 시험을 먼저 썼다(`pd-msg.test.ts` '3차' 6개 · `pd-rt-wav` 둘 더 — 고치기 전 코드에서 7개 실패 확인(이름 찾기 시험 하나는 성질 확인이라 전에도 통과)).

| 지적 | 고침 |
|---|---|
| 1 GC 시험 | 진짜 사건 칸은 **어느 구간이든 늘 돌려줌**(대조 C도) · 보낸 메시지 수 = 받은 사건 수를 **전체로 정확히** 단언(일꾼이 사람 시간보다 빨리 돌아 늦게 닿은 메시지가 이웃 구간으로 밀려서 구간별로는 ±) · B 구간마다 사건 흐름·칸 돌려받음·끝 health 손실 0·기다림 아님 · 짝 셋 평균 **|B − C| < 0.8 MB/6000블록**(양쪽) · 감도 S − C > 2.5 MB. 잰 값(11-27): B − C = +0.37·+0.46·+0.22(평균 +0.35 MB ≈ 보고 187개당 약 1.9 KB) · S − C = +4.35 MB |
| 2 새 기호 | §10 문구 그대로 풀이를 계획 문서 §10에 적음: **평상시 경로(이미 있는 기호 다시 쓰기) 할당 0 · 첫 등장 기호는 엔진당 상한 4096 · 최대 약 573 KB**. 첫 등장 등록을 **준비 단계로 분리**: 커널이 시각 메시지를 **받을 때**(처리기 메시지 처리 — 그리기 밖) `pde_presym`으로 미리 등록 → 그리기 안 보내기는 늘 있는 기호만 찾음. (패치 글의 기호는 Pd가 패치를 지을 때 이미 등록함.) 시험 따로: 받을 때 기호당 getbytes 2(둘이면 4 이하) · 그리기 안 0(다섯 번 되풀이). 기존 보고 길 예외: **커널 JS** — [snapshot~] 수 사건 묶음을 받고 돌려줘도 안 할 때와 차이 16 KB/60000블록(< 0.05 MB — `tools/pd-msg-alloc-cont.ts`, 따로 프로세스) |
| 3 1000자 | 1000자를 넘는 기호는 앞 1000자 + 이름 자리 길이를 음수로(잘림) → 메인 `eventLoss().symCut` · 커널 `evSymCut` · 화면 줄. 시험: [list tosymbol]로 1500자 기호 → 1000자 + symCut 1 |
| 4 WAV 보고 주기 | WAV도 실시간처럼 **4096프레임마다** 사건 칸을 읽음(전에는 64블록 = 8192). 시험: 4096마다 1024 안 · 8192 안 1800개 — 실시간·WAV 모두 잃지 않고 같은 사건·같은 PCM |
| 5 WAV 큐 | 블록마다 그 블록 메시지를 **목록 차례대로**(그 블록 직전에 처리기에 닿은 것과 같음) 넣음 · 거절 수(`pdMsgLoss.rejected`)·시각이 수가 아닌 수(`badTime`)를 결과에 · NaN은 그 메시지만 빼고 뒤를 막지 않음. 실시간 커널도 시각이 있는데 수가 아니면 '바로'로 바꾸지 않고 거절(msgBad). 시험: 한 블록에 300개 → WAV 거절 44 · 실시간 msgDrop 44 · 사건 256 · PCM 같음 |
| 6 pd-rt-wav | 양 채널 · 길이(WAV 96000 · 실시간 비교 길이) 단언 |
| 7 BOOT | 처리기마다: `pdKernel(SR, getModule, boot)`(cw-music이 epoch를 줌) → 그 커널의 엔진 묶음은 그 boot. 시험: 처리기 둘을 만든 뒤 앞 처리기에서 새 엔진 → boot 그대로 |
| (덧) | 사건 묶음을 연속 값(trackOut)에 섞지 않고 보고의 **trackEv**로 따로(연속 값 객체 꼴·할당 그대로 — 메인 '@ev' 지우기 없어짐) · 수 사건은 선택자 주소(fsel)로 가름(이름을 몰라도) · 같은 칸 두 번 돌려받기 거절 · 이름 찾기 시험(있는 이름 · 없는 이름은 만들지 않음 · djb2 같은 칸 두 이름) · 돌려받은 뒤 버린 수 두 번 안 셈 |

- **사용자 승인 11-27**(DECISION_REQUESTS 끝 "예외 승인 (권장)" · USER_ACTION_QUEUE FC-9): 같은 기호 재사용 할당 0 · 처음 보는 기호 엔진당 4096 상한 · **숫자 사건 보고는 보고 1회(약 85 ms)당 ≤ 2.3 KB**(postMessage 플랫폼 몫, 커널 JS 몫 ≈ 0)를 승인된 예외로 둔다. 시험 허용치는 8-4에서 승인값 그대로로 맞춤.
- **(그 판단 전 기록) 남은 판단(총괄·사용자)**: 연속 값 길 전체(일꾼 + 실제 전송)로 옛 판(ui-r5) vs 새 판을 재면(lfo 패치 6000블록, 데운 뒤 두 번) 옛 57.29·57.21 MB · 새 57.84·57.53 MB → **보고당 약 2.3 KB 더 듦**. 커널 JS 몫은 위처럼 ~0이고, 나머지는 수 사건 묶음을 보고에 실어 **옮기는(직렬화·transfer) 몫과 돌려받는 메시지 역직렬화**(플랫폼 postMessage — 실험: 돌려받지 않고 복사로 보내면 +0.2 MB · 돌려받는 메시지만 따로 +0.15~0.3 MB). 수(float)도 사건으로 보내는 한(ASSUMPTION PD-OUT-EV) 보고마다 묶음이 오가므로 0으로 만들 수 없다 — 이것을 "기존 보고 길(postMessage) 예외" 안으로 볼지, 수 사건을 이름별로 골라 받게(새 기능) 할지는 결정 필요. 시험은 이 수치를 숨기지 않고 ①에 허용 차이로 둠.
- wasm 다시 지음: **2,432,300바이트 · sha256 `debb80e2c5ac728b2780a521e5ff9f25f1c1ca8fdf1f256fd599690a159ef295`** (`pde_presym`·`pde_sfloat` 더함).
- 시험(VM, 부하 평균 7~9): 단위 pd 관련 18파일 155개 + pd-msg-gc 2 통과 · `tsc -b` · desktop pd-bridge·pd-app-tx · **e2e pd-track·pd-integ·pd-out·seq-out-pd 5개 통과**.


### 8-4. Codex 4차 검토(FAIL, [REVIEW_CODEX_RUE_P1MSG_4](final/REVIEW_CODEX_RUE_P1MSG_4.md))·사용자 승인 11-27 뒤 고침 — 12-02
ui-r5를 먼저 합치고(USER_ACTION_QUEUE 충돌 — 저쪽 FC-8과 번호가 겹쳐 이 항목을 FC-9로) 시험을 먼저 썼다(`pd-msg.test.ts` '4차' 2개 · `pd-msg-gc.test.ts` ①② 새로 — 고치기 전 코드에서 4차 둘 실패 · ②는 옛 보고 꼴에서 보고당 3.0·2.5·2.1 KB라 2.3 KB 넘음).

| 지적 | 고침 |
|---|---|
| 1 기록 | 계획 §10 · 이 절 위(8-3) · FC-9를 "사용자 승인 11-27"로. "기준을 넓히지 않는다" 같은 문장은 지움 |
| 2 허용치 = 승인값 | ① 짝마다(평균 아님) \|B − C\| ≤ 2.3 KB × 보고 수(6000블록 = 187.5 → 0.43 MB) · ② 옛 판(ui-r5, 시험이 임시 git worktree를 만듦) 대비 구간마다 새 − 옛 ≤ 2.3 KB × 보고 수. **여유 없이 승인값 그대로**: `node --single-threaded`(V8 최적화를 같은 차례로)로 돌리면 되풀이해도 같은 바이트였다(12-02 네 번 같음 — 전에는 동시 최적화 시점에 따라 바탕이 57/106 MB로 갈려 비교가 흔들렸음). 시험 러너 환경(NODE_ENV 등)도 빼고 띄움 |
| (2를 맞추려 바꾼 것) | 보고 칸을 **돌려받지 않음**: 엔진마다 읽기 자리 하나 → 보고마다 **쓴 만큼만** 새 칸 하나에 담아 옮김(transfer). 돌려받는 'pd-ev-back' 메시지(역직렬화 비용)와 칸 두 벌 돌려쓰기·기다림(evWait)이 없어짐. 잰 값(12-02, --single-threaded): ② 새 − 옛 = **2.0 · 0.83 · 0.84 KB/보고**(첫 구간은 데우기) — 승인값 안. 전에는 3.0 · 2.5 · 2.1 · ① 짝 B − C = +0.42 · +0.02 · −0.10 MB(한계 0.43) |
| 3 presym | 큐 남은 칸 → 받는 [r]가 있나 → 새 기호 수가 상한 안인가를 **먼저** 본 뒤에만 등록(C `pde_symknown`·`pde_hasrecv` — 만들지 않고 찾기만). 거절될 메시지는 기호 예산을 쓰지 않고, 상한을 넘을 메시지는 하나도 등록하지 않음. 받는 곳 없는 미래 메시지는 바로 보낼 때처럼 msgNoRecv로 바로 거절 |
| 4 evOut | 사건만 있는 보고의 겉 키가 트랙 수 + 8을 넘으면 빈 자리를 지움(시험: 트랙 id를 100번 바꿔도 키 ≤ 9) |
| 5 사건 정체 | 메시지마다 고유 번호 → 받은 사건의 번호로 **빠짐 0 · 겹침 0 · 엉뚱함 0**을 따로 셈(① — 6256개) |
| 6 ② 범위 | 커널 직접이 아니라 rack-extras·보고·실제 전송(Worker + MessagePort + 묶음 cw-music)을 거친 옛 판 vs 새 판 비교로 바꿈 |

- wasm 다시 지음: **2432822바이트 · sha256 `d707732120e17bb7eee5b94570a3e8747427c83f36b8a5efa7956d1c9fd748e6`**(C `pde_symknown`·`pde_hasrecv` 더함).
- 시험(VM, 부하 평균 1~2): 단위 pd 관련 18파일 157개 + pd-msg-gc 2 · `tsc -b` · oxlint 0 · arch · desktop pd-bridge·pd-app-tx · **e2e pd-track·pd-integ·pd-out·seq-out-pd 5개 통과**(CW_PW_PORT 4393 — 4391은 다른 갈래가 쓰는 중).
- 남은 것: ① 첫 짝 B − C(+0.42 MB)는 한계(0.43 MB)에 가깝다(되풀이해도 같은 값 — 흔들려서 깨지지는 않지만, 새 길에 할당이 조금만 늘어도 실패). 실제 PC·Chrome 오디오 스레드 측정 없음.

### 8-5. Claude 5차 독립 검토(FAIL, [REVIEW_CLAUDE_RUE_P1MSG_5](final/REVIEW_CLAUDE_RUE_P1MSG_5.md)) 뒤 고침 — 12-02 (ponytail: 가장 작은 완전한 변경)
먼저 시험 둘(`pd-msg.test.ts` '5차' D1·D2)이 고치기 전 코드에서 실패하는 것을 확인했다.
- **D1**(P1 회귀): 다시 짓는 중(alive 아님)에는 받는 [r]가 잠깐 없으므로 미래 메시지를 거절하지 않고 큐에 둔다 — 받는 곳은 배달할 때 이미 셈(`pd-kernel.ts`). 시험: `/tmp/rv-scripts/rebuild.mts`를 옮긴 것 — 짓는 중 보낸 메시지가 거절 0·모두 배달·msgNoRecv 0.
- **D2**(P2): 보고 칸의 **수 사건 몫을 승인값(2.3 KB/보고 — `PD_EV_REPORT_BYTES`) 안으로**: 진짜 사건(bang·symbol·list·anything)과 이름 자리를 먼저 세고 남는 만큼만 수 사건을 싣는다. 넘는 수는 이름별 마지막 값(trackOut)으로 남고 fdrop(→ health evDrop)으로 셈. 진짜 사건은 줄이지 않음(그 보고는 2.3 KB를 넘을 수 있음). 시험: 줄기 16개([snapshot~] → [s]) 패치 20보고 모두 새 칸 바이트(만든 크기 그대로) ≤ 2300 · 연속 값 16개 · fdrop > 0 · 같은 패치의 bang 300개는 다 옴. (전에는 9,704 B/보고)
- 이 바뀜으로 예전 시험 넷을 새 계약에 맞춤: 사건 칸 순서·넘침 시험은 진짜 사건(symbol)으로 · 수 1030개·bang 시험은 '수는 보고 칸 상한 안 · 나머지는 마지막 값' · WAV 큐 시험의 메시지는 list(진짜 사건)로.
- 힙 시험(`pd-msg-gc.test.ts`)은 재는 법을 바꾸지 않고, 판정을 데운 뒤 구간만으로(① 5B·6C, 7B·8C · ② 2A·3A — 값은 모두 찍음): 앞 구간은 새 길 함수가 최적화 전이라 코드를 조금 바꿔도 값이 옮겨 감(같은 일꾼에서 고치기 전 판과 비교: 5B·7B·C 구간은 바이트까지 같고 3B만 +0.47 MB). 이 힙 측정은 64바이트 넘는 ArrayBuffer 내용을 못 본다는 한계도 머리말에 적음 — 보고 칸 바이트는 D2 시험이 직접 셈.
- 기록: presym 돌림값을 버리는 까닭(옛 wasm 캐시일 때만 0) 한 줄 주석 · 시험·코드 주석의 'pd-ev-back' 두 곳 지움(쓰지 않던 `back()`도 지움).
- 시험: 단위 pd 관련 19파일 161개 · `tsc -b` · oxlint 0 · e2e pd-track·pd-integ·pd-out·seq-out-pd 5개 통과(CW_PW_PORT 4393). wasm은 그대로(C 바뀜 없음 — sha256 `d7077321…48e6`).

### 8-6. Claude 6차 독립 검토(FAIL, [REVIEW_CLAUDE_RUE_P1MSG_6](final/REVIEW_CLAUDE_RUE_P1MSG_6.md))·사용자 답 12-02 뒤 고침 — 12-02 (ponytail)
먼저 새 시험 다섯(`pd-msg.test.ts` '4' 둘·D2·floatloss·경고 문구)이 고치기 전 코드에서 실패하는 것을 확인했다(5 실패).
- **이름별 공평 분배**(사용자 "이름별 공평 분배 (권장)"): `pd-ev.ts` take()가 수 사건을 이름별로 세어 2.3 KB(35개) 안에서 라운드로빈으로 고름(이름마다 차례 유지) · 남길 사건을 칸 안에서 앞으로 당김(새 칸은 보고당 `slice` 하나) · 줄인 수를 이름별로 칸 끝에 실음(`fcut`·`nc`). 진짜 사건은 자르지 않음("사건 수만큼 허용 (권장)"). 시험: floatloss(`/tmp/rv-scripts/floatloss.mts`) — 줄기 16개 + `cw_out_note` 20개 → 20/20 · 보고당 수 몫 ≤ 2.3 KB · 줄인 수는 줄기 이름에만.
- **경고 문구 둘로**(`pd-health-text.ts`): "사건 큐(칸 1024)가 넘쳐 버린 사건"(C 칸 넘침 — evDrop)과 "보고 크기 상한(2.3 KB/보고)으로 줄인 수 사건 — 이름마다 고르게 · 마지막 값은 그대로 (이름 수 · …)"(evCut, 이름별은 `pdOut.eventLoss().cut`). 줄기 4개(큐 안 넘침)면 둘째 줄만.
- **예전 시험 뜻 되돌림**: '2차 4' 수 홍수가 메인 사건 목록을 밀지 않음(fevicted 단언 되살림) · 순서·넘침 시험은 `PD_FEV_CAP`을 바로 넘김(fdrop 6, evCut 989) · WAV 시험에 수 메시지 길을 다시 넣음.
- **데우기 3B도 같은 한계**(`pd-msg-gc.test.ts` ① |3B−4C| ≤ 0.43 MB): 처음엔 0.68 MB로 넘음. 원인 — 최적화 전 take()에서 Float64Array 칸을 읽을 때마다 수 상자가 생기는데 새 분배가 사건마다 칸을 두 번 더 읽음(이름 해시가 아님: 바꿔도 그대로였음). 고침 — 칸은 기존 이름 훑기에서 한 번만 읽고 크기·이름 자리·차례를 미리 둔 Int32 표(사건 2048 = C 칸 둘)에 둠. 뒤: |3B−4C| 0.36 MB · ② 옛 판 대비 2A·3A 1,886·1,173 B/보고.
- 시험: 단위 pd 관련 22파일 197개(+ 힙 2) · `tsc -b` · oxlint 0 · e2e pd-track·pd-integ·pd-out·seq-out-pd 5개 통과(CW_PW_PORT 4393) · desktop pd-bridge·pd-app-tx 9개. wasm 그대로(C 바뀜 없음 — sha256 `d7077321…48e6`).

### 8-7. Claude 7차 독립 검토(FAIL, [REVIEW_CLAUDE_RUE_P1MSG_7](final/REVIEW_CLAUDE_RUE_P1MSG_7.md)) 뒤 고침 — 12-02 (ponytail · 결함이라 코드로)
먼저 새 시험 셋(`pd-msg.test.ts` '7차 D4' — floatloss-n 36·40, starve 40)이 고치기 전 코드에서 실패하는 것을 확인했다(음 번호 0/20 · `cw_out_s0`~`s4` 사건 0).
- **D4**: 이름이 상한(35)보다 많으면 남는 몫(R번째 차례)을 보고 안에서 먼저 나온 사건부터 주어 매번 같은 이름이 빠졌다. 고침(`pd-ev.ts` take()): 남는 몫은 **사건이 적은 이름부터**(드물게 바뀌는 값은 다 감) 주고, 같은 수인 이름끼리는 **커서 `cur`부터 돌아가며**(트랙마다 미리 둔 수 하나 + 이름 표시 칸 `PK` 1024). 커서만으로는 이름 41개에 자리 35라 음 번호가 약 6/41 보고에서 빠지므로 사건 수 순서를 함께 씀. 뒤: floatloss-n 34·36·40 → 20/20 · starve 40 → 사건 0인 이름 없음. 화면 문구도 사실대로: "드물게 바뀌는 이름은 다 보내고 나머지는 이름마다 돌아가며 줄임 · 마지막 값은 그대로".
- **D5**: 힙 시험 ①이 회마다 흔들렸다(같은 도구 3회: 3B−4C 0.36·0.54·0.92 MB). "되풀이해도 같은 바이트"는 사실이 아니어서 머리말을 고침. 잡음은 할당을 더하는 쪽으로만 생기므로 ①은 같은 측정을 3번 돌려 **짝마다(같은 회 안의 B·C) |B − C|의 최솟값**으로 판정(한계 0.43 MB 그대로). 구간을 따로 최소로 하는 첫 시도는 C가 낮게 나온 회와 섞여 10회 중 1회 실패해 버림. 감도(S − C > 2.5 MB)와 빠짐·겹침 0은 회마다 확인. 시험 파일 한 번 약 90 s(부하 때 140~190 s, 전 약 45 s) — `npm run check`에 그대로 둠.
  - 13회 돌림(시험 파일 전체): **12회 통과 · 1회 ① 실패**(8회째 — 클라우드 환경 재시작 직후 부하 평균 ≈ 9, 세 측정 모두 3B−4C 0.76~0.88 MB). 데우기 구간이 두 갈래로 나뉨(보통 3B 59.213 · 4C 58.849 / 갈린 쪽 3B ≈ 59.47 · 4C ≈ 58.59 — 둘의 합은 거의 같음). 메시지 도착 차례(부하)에 따라 갈리며, 부하가 크면 세 측정이 모두 갈린 쪽으로 갈 수 있음. **흔들림 0은 아직 못 보였다**(남은 일 — 원인은 일꾼의 메시지 도착 차례, 고치려면 측정 방식을 바꿔야 함).
  - 같은 때 ②가 실패한 3회는 측정과 무관: 재시작으로 `/tmp/pd-bitsame-old-app`이 반쯤 지워진 채 git worktree 등록만 남아 지우기가 실패 → 시험이 폴더를 지우고 `git worktree prune`하게 고침.
- **기록할 것 — 이름별 '줄인 수' 자리는 2.3 KB 밖**: 줄인 이름 하나에 2칸 = 16 B. 줄기 16개면 256 B(보고 칸 2,240 + 256 = 2,496 B), 40개면 640 B(2,880 B), 이름 표 상한 1024개면 최대 16 KB. 사용자 12-02 답 1("줄인 수를 이름별로 화면에 보인다")을 따르는 몫으로 수 사건 몫(≤ 2.3 KB)과 따로 센다 — 시험 `pd-msg.test.ts` D2가 `2300 + 이름 자리 + 줄인 수 자리`로 허용.
- **끝 넘침 확인(코드)**: 줄인 수 사건 하나가 8칸을 비우고 그 이름의 줄인 수 자리는 2칸이므로 `o + nn + 2·(줄인 이름) ≤ k + nn ≤ cap + PD_EV_NAMES` — 넘지 않는다(take()에 한 줄 주석).
- 시험: 단위 pd 관련 21파일 172개 · `tsc -b` · oxlint 0 · e2e pd-track·pd-integ·pd-out·seq-out-pd — 부하(평균 7~13) 때 @realtime 둘(pd-out·pd-track)이 30 s 시간 넘김으로 가끔 실패. 같은 부하에서 고치기 전 판(7e1ced7c)도 같은 식으로 실패했고 걸린 시간도 비슷했음(12.9~31.8 s) → 이번 바뀜 때문이 아니라 부하 탓. 부하가 낮을 때는 5개 모두 통과. wasm 그대로(sha256 `d7077321…48e6`).

### 8-8. 힙 시험 차례 고정 · B 길 할당 줄임 — 12-02 (총괄 ① 결정 · 결함 고침 · ponytail)
- **옛 판정이 낮게 잡았던 것(정직하게)**: 8-7의 '3회 짝 최솟값' 판정은 메시지가 일꾼에 닿는 차례가 부하에 따라 갈려(두 갈래) 운이 좋은 갈래를 고르는 셈이었다. 하네스를 차례 고정으로 바꾸자 결과는 회마다 같아졌지만(부하와 무관), 그 상태의 0cc38801은 **7B−8C 0.44 MB로 한계 0.431 MB를 넘었다**(데우기 20000블록 · 두 번 0.440·0.445 · 인공 부하 0.442). 즉 B 길 정상 상태 비용이 보고당 약 2.35 KB로 승인값(2.3 KB)을 넘었는데, 옛 판정은 이것을 보지 못했다(5B·7B를 0.05~0.2 MB로 봄).
- **하네스(`tools/pd-msg-gc.ts`·`pd-msg-gc-worker.ts`)**: 부모가 보고마다 메시지 8개 뒤 같은 포트로 `gc-ack`(처리기는 모르는 kind — 모든 구간 같음) · 일꾼은 처리기가 보낸 보고 수를 세어 블록마다 그 보고들의 ack를 약속 하나로 기다림(돌며 묻는 기다림은 그 자체가 수백 MB 할당이라 버림) · 국면 바꿈은 부모가 모드를 바꾼 뒤 · 데우기 400 → 20000블록(메시지 없음 — 메시지와 무관한 시퀀서 함수가 3B에서 처음 컴파일되던 것). 판정 구간·한계·3회 짝 최솟값은 그대로.
- **원인(잼)**: 힙 공간별로 거의 다 new space(짧게 사는 객체). take()를 건너뛰면 7B−8C가 약 0.2 MB 줄어듦 · 보고에 싣지 않아도 거의 그대로 → take() 안. V8 추적: **take()·see()·slot()은 보고마다 한 번이라 끝까지 최적화되지 않음**(evTake는 3B에 최적화). 최적화 전 코드는 Float64Array 칸을 읽을 때마다 수 상자를 만든다(정수 값도 — 작은 시험으로 확인: Float64 10만 번 읽기 약 590 KB, Int32는 0).
- **고침(제품, 가장 작게)**: `pd-msg.ts` evTake가 칸을 옮기는 고리(최적화됨)에서 정수 칸 `I`(Int32Array, 트랙마다 한 번 — 읽기 칸과 같은 길이)에도 함께 씀 → `pd-ev.ts` take()는 이름·선택자·원자 수·종류·기호 주소를 `I`에서 읽음. see()의 이름 해시도 작은 정수만(`Math.imul … >>> 0`은 Smi 밖이라 최적화 전에 상자). 
- **뒤**: 7B−8C **0.30~0.36 MB**(한계 0.431 — 여유 약 0.07~0.13 MB = 보고당 0.4~0.7 KB, 약 17~30 %) · 3B−4C ≈ 0 · 5B−6C 0.08~0.12 · ② 옛 판 대비 2A·3A 841·845 B/보고. take()를 아예 빼면 7B−8C ≈ 0.16 — 남은 약 0.18 MB는 보고 칸(slice)·묶음·옮김 몫.
- **10회(시험 파일 전체 — 3회 측정·짝 최솟값 그대로)**: 10/10 통과 · 그중 3회(8~10)는 인공 부하(바쁜 node 4개, 부하 평균 ≈ 3~5.4)와 겹침. 판정값 최댓값 3B−4C 0.014 · 5B−6C 0.095 · **7B−8C 0.306 MB → 한계 0.431까지 여유 0.125 MB(보고당 약 0.67 KB, 29 %)**. 한 파일 약 180 s(데우기 20000블록 × 3회 + ②) — `npm run check`에 그대로 둠.
- 그 밖 시험: 단위 pd 관련 21파일 172개 · `tsc -b` · oxlint 0 · e2e pd-track·pd-integ·pd-out 통과. seq-out-pd는 부하(≈ 6~8) 때 20 s 값 표집(trackOut 마지막 값을 엿봄 — 이번에 바꾸지 않은 길)이 가끔 넘김: 새 판 11회 중 2 실패 · 고치기 전 판(0cc38801) 7회 중 1 실패 → 부하 탓으로 봄. wasm 그대로(C 바뀜 없음 — sha256 `d7077321…48e6`).
- **첫 메시지 구간(1B)은 판정 밖**(Claude 8차 검토): 1B − 2C ≈ 1.73 MB(보고당 약 9 KB) — 메시지 없는 데우기 뒤 처음 B 길을 도는 구간(최적화 전). 승인값(보고당 ≤ 2.3 KB)은 **정상 상태로 풀이**한다(사용자에게 알릴 거리 — USER_ACTION_QUEUE FC-9 옆 줄).
