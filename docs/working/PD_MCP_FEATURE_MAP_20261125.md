# PD-MCP-PORT-01 결과물 2 — Max MCP 전체 기능 대응표 (+ 조사 기록)

정본 가이드: [PD_MCP_PORT_GUIDE_20261125.md](PD_MCP_PORT_GUIDE_20261125.md)(사용자 원문). 상태표: [PD_MCP_PORT_STATUS_20261125.md](PD_MCP_PORT_STATUS_20261125.md).
작성: 작업자 A(claude/pd-survey), 2026-11-25. 같은 시각 B(claude/pd-engine — 공통 조작 계층·Pd 어댑터), C(claude/pd-dsptest — 오디오 피드백·DSP 검증·introspection)가 따로 짓는다.
**이 문서는 조사·대응표다. 여기 적은 "대응 방법"은 설계 제안이며, 진짜 Pd 엔진에서 확인된 것은 "확인" 칸에 따로 적는다(가이드 9절: 코드·Mock만으로 완료 아님).**

분류 번호(가이드 3절): **1** 수정 없이 재사용 · **2** Pd API로 치환 · **3** Pd 구조에 맞게 재설계 · **4** 외부 라이브러리로 가능 · **5** Pd 엔진/전용 External 수정 필요 · **6** 구조 차이로 이전 어려움.
(Pd 쪽이 Max보다 더 할 수 있는 것은 **+** 로 표시 — 가이드 6절.)

---

## 0. 조사한 것 (가이드 2절) — 직접 받아 읽음

모두 `/home/claude/ext-src/<이름>`에 `git clone --depth 1`로 받아 **읽기만** 함(코드 실행 없음). 커밋은 받은 시각(11-25 14:2x KST)의 기본 가지 머리.

| 저장소 | 커밋 · 날짜 | 라이선스(파일로 확인) | 무엇 | 우리에게 쓸모 |
|---|---|---|---|---|
| tiianhk/MaxMSP-MCP-Server | `6d7b716d` 2026-05-12 | MIT (Haokun Tian, Shuoyang Zheng) | Python FastMCP ↔ socket.io(5002) ↔ Max `[node.script]` → `[js max_mcp.js]`. 도구 15개. `docs.json`(Max 물체 문서 묶음) | 원조. 도구 이름·뜻의 기준 |
| ersatzben/maxmsp-mcp (위의 갈래) | `ff70f6ab` 2026-07-10 | MIT (원저작권 그대로) | 같은 구조에 도구 32개(서브패처 드나들기·콘솔 고리 버퍼·연결 조회·인자 바꿔 다시 만들기·이동·`check_signal_safety`·`encapsulate`) | **PC에 설치된 판**(`setup_max_mcp.cmd` 주석 "ersatzben fork"; `desktop/ai-mcp.cjs`가 `check_signal_safety`를 따로 허락) — 정확한 설치 커밋은 저장소에 기록 없음(PC 폴더 `mcp-trial\maxmsp-mcp`의 `git log`로 확인 필요) |
| jfboisvenue/pd-mcp-server | `a4e91438` 2026-06-13 | MIT(pyproject) | Python FastMCP → `[netreceive 3000]` FUDI. **IR(패치 상태)을 서버가 들고** 번호를 스스로 셈. 체크포인트(git)·diff·preset·template·`.pd` 내보내기·python 상자 | **지금 앱이 씀**(고정 커밋·지문 `integrations/pd-mcp/manifest-a4e9143.txt`). 약점: Pd를 다시 읽지 않음(`pd_resync_index`로 수만 맞춤) |
| damagethundercat/PureData-MCP | `5427305` 2026-05-23 | MIT (ikidk) | TypeScript. Pd 프로세스 띄우기·`.pd` 생성·라이브 패치(add/connect/move/remove/update/**replace_graph**)·오디오 장치 목록·미리보기·저장. 시험 vitest(실제 Pd 통합 시험 폴더 있음) | `pd_live_replace_graph`(그래프 한 번에 = 일괄) 발상. 약점: **지우기·옮기기·고치기를 캔버스를 비우고 처음부터 다시 지어서** 함(`livePatch.ts rebuildMessages`) → 위상·지연 버퍼·배열이 리셋되고 소리가 끊김 |
| chrisdonahue/pure-data-mcp | `3ec49b9` 2026-03-08 | **라이선스 파일 없음**(README·pyproject에도 없음) → 코드 재사용 불가, 발상만 | Python. 서버가 모형을 들고 매번 `sync_patch`로 다시 지음. Pd 물체 문서 검색(`docs.py`) | 문서 검색 도구 꼴만 참고 |
| nikmaniatis/Pd-MCP-Server | `6967ccd` 2026-06-02 | README "MIT"(LICENSE 파일은 없음) | OSC 데몬 경유. 도구 9개(create/delete/connect/disconnect/set_param/dsp/save/load) | 얕음 — 새로 배울 것 없음 |
| DashWieland/pdharness | `21aa89b` 2026-10-25 | MIT | MCP+CLI: `render_patch`(머리 없는 렌더)·`probe_patch`·`verify_patch`·`analyze_patch`·`compare_patches`·지식 묶음 | **이미 `.claude/skills/pure-data`로 지식만 들임**(11-23). "귀"(렌더→분석) 발상은 C 몫과 같음 |
| porres/pd-cyclone | `397dc79` 2026-11-24 | BSD-3(LICENSE.txt) | Max 호환 물체 약 190개(도움말 193개 셈) | 객체 DB의 cyclone 칸 이름 검사에 씀 |
| porres/pd-else | `d55f1ae` 2026-11-25 | 여러 라이선스 묶음(`LICENSE/` 폴더: BSD·WTFPL·LGPL·MIT·GNU·FFTEASE·CC — 물체마다 다름) | 물체 약 640개(도움말 641개) | 객체 DB의 ELSE 칸. **재배포 시 물체별 라이선스 확인 필요**(GNU·LGPL 섞임) |
| libpd/libpd | `ba0dc63` 2026-06-21 | BSD-3 | `z_libpd.h` API(공개 함수 ~80): 메시지·리스트·배열 읽고 쓰기·`libpd_openfile`·후킹(print·bang·float·list·MIDI) | **앱 안 Pd(engine/puredata-lite)의 바탕**(같은 커밋) |
| pure-data/pure-data | `5182c4f` 2026-11-18 (0.57.0 개발판) | BSD-3 | 엔진 원본. 앱은 0.56.5(`f009fd8d`)에 고정 | 캔버스 메서드 목록·물체 이름 목록을 여기서 뽑음 |

**더 나은 구현을 찾아봄(WebSearch 11-25):** 검색에 나온 Pd MCP는 위 네 개(+PyPI의 nikmaniatis 재포장)뿐. **진짜 엔진 상태(물체 내부 값·DSP 순서·신호)를 AI에게 주는 공개 구현은 찾지 못함** — 공개 Pd MCP는 모두 "보낸 글을 서버가 기억"하는 방식이고 Pd를 다시 읽지 않는다. 우리 `engine/puredata-lite/pd_engine.c`의 `pde_graph`(앱 안 Pd를 정말로 다시 읽음)가 이미 그보다 앞섬. Max 쪽은 갈래(ersatzben)가 원조보다 많이 앞섬.

### 0.2 공개 Pd MCP 도구 비교 (코드를 읽고 셈 — 실행은 안 함)
| 능력 | jfboisvenue (30개) | damagethundercat (21개) | chrisdonahue (16개) | nikmaniatis (9개) | 우리 앱 지금 |
|---|---|---|---|---|---|
| 물체·메시지·GUI 만들기 | O(종류별 도구) | O(`pd_live_add_object`) | O | O | O(허락 목록) |
| 잇기·끊기 | O | O | O | O | O |
| 지우기·옮기기·글 바꾸기 | 지우기 없음(clear만) | O — **캔버스 비우고 다시 지음** | O — 다시 지음(`sync_patch`) | delete(OSC 데몬 경유 — 데몬이 Pd에 무엇을 보내는지 코드에서 확인 못 함) | 없음 |
| 일괄(그래프 한 번에) | 틀(template)·preset | `pd_live_replace_graph` | — | — | 없음(B) |
| Pd가 정말 가진 구조 읽기 | 없음(서버 기억·`pd_resync_index`) | 없음(서버 기억) | 없음(서버 기억) | 없음 | **O `pde_graph`(못 만든 상자 `ok:0`)** |
| 콘솔 | — | 로그(프로세스 stdout) | — | — | 엔진 print 후킹 있음(`pde_print`·`pde_takelog`) — AI 도구 아직 없음 |
| 되돌리기·이력 | 체크포인트(git)·diff·recover | — | — | — | 작품 명령 실행 취소 한 칸 |
| 저장·내보내기 | `.pd` 내보내기 | `pd_save_patch` | — | save/load | 작품 문서(FUDI) |
| 신호 측정 | 없음 | 없음 | 없음 | 없음 | 없음(C) — pdharness가 렌더 후 분석(별도 프로세스) |
| 문서 검색 | guide | resources | `search_pd_objects`·`get_pd_object_doc` | — | 객체 DB(이번) |
| Pd 프로세스 띄우기·오디오 장치 | — | O | — | — | 앱 안 libpd(프로세스 없음) |
(도구 수 = 각 저장소의 `@mcp.tool`·`registerTool` 수(nikmaniatis는 `mcp_tools.json`). pd-mcp-server 30 = 위 0절 목록 + 체크포인트·프리셋·틀·python 상자 등.)

### 0.1 저장소 안 지금 구조 (전수)
| 자리 | 하는 일 |
|---|---|
| `integrations/live-max/cw_max_mcp_node.js` | 원조 `max_mcp_node.js`의 우리 판 — 127.0.0.1만·Origin 있는 연결 거절·포트 바꾸기 없음. 앱이 켤 때만 |
| `integrations/live-max/make_max_mcp_patch.py` | 빈 작업판 `.maxpat` 생성(다리 + MCP 에이전트 `js max_mcp.js` + `v8 max_mcp_v8_add_on.js`) |
| `integrations/live-max/cw_max_patch.js` · `cw_max_net.js` | **앱 다리**(MCP와 별개): 패치 물체·연결·UI 값 스냅숏(1초)·값 10Hz·`set`만(기대값 검사)·MCP 켜고 끄기. 상자 글은 저장된 파일에서 읽음(Max js가 상자 글을 못 읽어서 — MAX-FLOAT-TEXT) |
| `integrations/mcp_hub.py` | 앱 → MCP 서버들(blender·td·max·pd) 한 줄 JSON 허브. **PK-18 거래**: `unknown`(어디까지 됐는지 모름)과 거절 구분·Max 단계 짓기 중간 실패 시 지운 수 보고·`opId` 멱등(최근 32) |
| `desktop/ai-mcp.cjs` | AI 부름마다 `cw` MCP 서버(프록시) — **정책을 앱이 쥠**: Max 쓰기는 `cwai_` 이름 물체에만·연결은 한쪽이 AI 것일 때만·되돌리기=더한 물체 지움. Pd는 허락 도구 목록·파일 쓰는 도구 막음·되돌리기=부름 시작 때 표시한 Pd 트랙 패치로 |
| `desktop/ai-mcp-pd.cjs` | Pd 도구 이름·인자 검사(`PD_ATOM`)·설치 서버 없을 때 같은 도구를 FUDI로 직접(`pdDirectFudi`) |
| `desktop/mcp-ai-build.cjs` | 선언형 짓기 → Max 단계 목록(`maxBuildPlan`)·Max 정수/실수 인자 처리(`maxArgs`)·앱 시간 OSC(UDP) 안내 |
| `integrations/pd-mcp/fetch-pd-mcp.ps1` + `manifest-a4e9143.txt` | jfboisvenue 서버를 고정 커밋·파일 지문으로 받음 |
| `engine/puredata-lite/*` | libpd 위 얇은 층: `pde_fudi`(`__dsp`·`__send`·나머지 → `pd-canvas`)·`pde_graph`(캔버스 구조 JSON — 못 만든 상자 `ok:0`)·`pde_render`(64프레임 스테레오). native·wasm 빌드, 사인 시험 차 < 1e-6 |
| `app/src/app/pd-bridge.ts` · `pd-panel.tsx` · `pd-wasm-load.ts` · `model/music-pd.ts` | 화면 쪽: FUDI 문장을 작품의 Pd 트랙 패치(작품 명령 `music.set` = 실행 취소 한 칸)에 넣음·`clear`나 길어지면 Pd가 정말 가진 구조로 정본 글 다시 씀(`graphToFudi`) |
| `app/src/loop/maxpat-*.ts` | `.maxpat` 읽기 전용 분석(의존·이름 길·상태·고리·gen~ 글)·값 사슬을 우리 식으로 옮기기·Max 뜻 모형 비교(근거 등급 RECONSTRUCTED 등) — **Max→Pd 변환기가 다시 만들지 말고 써야 할 파서**(결과물 5 메모 참고) |
| `.claude/skills/max-msp-reference` · `.claude/skills/pure-data` | 11-23 들인 외부 스킬(MIT, SOURCE.md에 출처) — Max 문법·Pd 파일 형식·머리 없는 검증 지식 |

---

## 1. Max MCP 도구 전수 대응표 (설치된 갈래 32개)

Max 쪽 이름 = ersatzben/maxmsp-mcp `server.py`의 `@mcp.tool` 함수(AST로 뽑음). "앱 정책"= 지금 `desktop/ai-mcp.cjs`가 AI에게 허락하는지.

| # | Max 도구(인자) | 앱 정책 | 분류 | Pd 대응 방법 | 지금 Pd 쪽 |
|---|---|---|---|---|---|
| 1 | `add_max_object(position, obj_type, varname, args, int_mode, extend, use_live_dial, trigger_rtl, random_bang)` | 쓰기(`cwai_`만) | 2+3 | FUDI `obj x y 이름 인자…;`를 대상 캔버스(`pd-<이름>`)에. **Pd에는 varname이 없다** → 번호(캔버스 안 만든 순서)가 주소. 공통 계층이 안정 id ↔ Pd 번호 표를 들고, 매번 엔진에서 다시 읽어 맞춘다(`pde_graph`). `int_mode`(Max 정수/실수 인자)는 Pd에 없음(Pd 수는 모두 float) → 무시하되 DB의 `semantic_diff`로 경고. `trigger_rtl`·`random_bang` 같은 편의 인자는 Pd 표준 꼴로 펼침 | `pd_create_object`(서버 번호) |
| 2 | `remove_max_object(varname)` | 쓰기(AI 것만) | **5(+)** | Pd vanilla에는 "N번 물체 지우기" 메시지가 없다. 공개 Pd MCP는 전부 **캔버스를 비우고 다시 지음**(소리·상태 리셋). 대안: (a) GUI 흉내 `editmode 1`+`mouse`/`mouseup`으로 고르고 `cut` — 좌표 의존·깨지기 쉬움 (b) **libpd 안이므로 `pd_engine.c`에 `glist_delete(캔버스, 물체)`를 부르는 작은 메시지 추가** — 다른 물체 상태 유지, 번호는 뒤가 하나씩 당겨짐(엔진이 새 번호를 돌려줌). **권장 (b)** — Max보다 정밀(지워진 뒤 번호 재배치를 엔진이 확정) | 없음(clear 후 다시) |
| 3 | `connect_max_objects(src, outlet, dst, inlet)` | 쓰기(한쪽이 AI 것) | 2 | FUDI `connect a o b i;` — 단, Pd는 실패해도 답이 없다(콘솔에 "connection failed"만) → 공통 계층이 연결 뒤 엔진 구조를 다시 읽어 확인. 신호 출구→제어 입구 금지 등 사전 검사는 DB의 inlet/outlet `type`으로 | `pd_connect`(확인 없음) |
| 4 | `disconnect_max_objects(...)` | (허락 안 함) | 2 | FUDI `disconnect a o b i;`(캔버스 메서드 있음 — `g_editor.c canvas_disconnect`) | `pd_disconnect` |
| 5 | `set_object_attribute(varname, attr, value)` | 쓰기(AI 것만) | 3 | Pd에는 Max식 속성(@attr) 체계가 없다. 경우별: 물체가 받는 메시지(예 `[vline~]`에 목록, `[metro]` 오른쪽 입구, IEM GUI의 `range`·`color`·`send`·`receive` 메시지), 아니면 **인자를 바꿔 다시 만들기**(#28과 같은 길). DB의 `max.attributes` → `pd.equivalent_messages` 칸으로 대응 | 없음 |
| 6 | `set_message_text(varname, text_list, not_line_msg)` | 쓰기 | 2 | 메시지 상자에 `set …`을 보내면 내용이 바뀜(Pd도 같음). 상자에 이름이 없으므로 공통 계층이 상자 번호로 `[s]`없이 바꾸려면 엔진 쪽 호출(B: `pde_*`) 필요 → 짧게는 "다시 만들기"(#28) | 없음 |
| 7 | `send_bang_to_object(varname)` | (허락 안 함) | 3 | Pd는 이름 없는 물체에 바깥에서 메시지를 못 보냄 → (a) 상자 옆에 `[r cw_<id>]`를 붙여 `;cw_<id> bang` (b) 엔진 호출로 그 물체 `pd_bang`(libpd 안이므로 가능 — **+**) | `pd_send_message`(이름 있는 `[r]`만) |
| 8 | `send_messages_to_object(varname, message)` | (허락 안 함) | 3 | #7과 같은 두 길. 실시간 값은 앱 정책 PD-SEND-NUM(수만)을 따름 | 위와 같음 |
| 9 | `set_number(varname, num)` | 쓰기 | 3 | floatatom/IEM 숫자: IEM은 `receive` 이름을 주고 `;이름 set n`. floatatom은 `[r]`이름(파일 형식 10번째 칸) | 없음 |
| 10 | `list_all_objects()` | 읽기 | **1+4** | `docs.json` 대신 Pd 물체 목록: vanilla(엔진 `pd_objectmaker` 클래스 목록을 엔진에서 직접 — **+**: 설치된 라이브러리까지 실제 목록) + 우리 DB(`integrations/pd-port/objects.json`) | 없음 |
| 11 | `get_object_doc(name)` | 읽기 | 4 | Pd 도움말은 `*-help.pd`(패치 자체가 문서) + `doc/5.reference`. DB의 `function`·`inlets`·`outlets`·`messages` + 도움말 경로. `chrisdonahue/pure-data-mcp docs.py`의 꼴 참고(라이선스 없어 코드 안 씀) | 없음 |
| 12 | `get_objects_in_patch()` | 읽기 | **2(+)** | `pde_graph`가 이미 Pd가 **정말 가진** 상자·연결·못 만든 상자를 줌. Max는 js가 상자 글을 못 읽어 저장 파일을 읽어야 했음(MAX-FLOAT-TEXT) — Pd는 엔진에서 바로 정확 | `pd_read_canvas`(앱 도구) |
| 13 | `get_objects_in_selected()` | 읽기 | 3 | 앱 안 Pd에는 Pd GUI가 없다 → "선택"은 **앱 구조 화면의 선택**(가이드 8절 선택 동기화). 바깥 Pd GUI라면 캔버스 `selection` 순회(엔진 C 호출) | 없음 |
| 14 | `get_object_attributes(varname)` | 읽기 | 3+5 | Pd 물체는 속성 목록이 없음 → (a) 상자 글(인자) (b) IEM GUI의 저장 칸 (c) **엔진 내부 값**(예 `[float]`의 저장값, `[line~]` 현재값) — t_object 구조를 클래스별로 읽는 introspection은 C 몫(가이드 6-A) | 없음 |
| 15 | `get_avoid_rect_position()` | 읽기 | 1 | 같은 계산(기존 상자 경계)을 공통 계층에서 — 엔진 구조의 x·y로 | 없음 |
| 16 | `create_subpatcher(position, varname, name)` | (허락 안 함) | 2 | FUDI `obj x y pd 이름;` → 안쪽 캔버스는 `pd-이름` 수신자로 주소가 생김(**Pd가 더 쉬움**: 드나들기 없이 이름으로 바로) | 없음 |
| 17 | `enter_subpatcher(varname)` | (허락 안 함) | 3 | "들어가기" 상태 대신 **모든 조작에 대상 캔버스 경로**를 받음(`pd-이름`). 상태 없는 쪽이 일괄·트랜잭션에 안전 | 없음 |
| 18 | `exit_subpatcher()` | (허락 안 함) | 3 | #17과 같음(필요 없어짐) | — |
| 19 | `enter_parent_patcher()` | (허락 안 함) | 3 | 같음 | — |
| 20 | `list_open_patchers()` | 읽기 | 2 | 엔진의 루트 캔버스 목록(`pd_getcanvaslist`) + 하위 `pd`·abstraction 나무. 앱 안 Pd는 트랙마다 캔버스 | 없음 |
| 21 | `switch_to_patcher(name)` | (허락 안 함) | 3 | #17과 같이 대상 경로 인자로 | — |
| 22 | `get_max_console(lines)` | 읽기 | 2 | libpd `libpd_set_printhook`(이미 있는 후킹)로 고리 버퍼 — 오류("… couldn't create", "connection failed", "DSP loop") 줄을 구조화해서. 오디오 스레드에서 문자열 만들지 말 것(가이드 8절) | 없음 |
| 23 | `clear_max_console()` | (허락 안 함) | 1 | 버퍼 비우기 | — |
| 24 | `clear_console_buffer()` | (허락 안 함) | 1 | 같음 | — |
| 25 | `get_patcher_context()` | 읽기 | 3 | 상태 없는 설계라 "지금 대상 캔버스"는 없음 → 캔버스 나무 + `$0` 값 돌려줌 | — |
| 26 | `add_subpatcher_io(position, io_type, varname, comment)` | (허락 안 함) | 2 | 안쪽 캔버스에 `obj x y inlet;`/`inlet~`/`outlet`/`outlet~`. **Pd 규칙: 입출구 순서는 x좌표 순**(만든 순서 아님) — 공통 계층이 x를 정해 줘야 함 | 없음 |
| 27 | `get_object_connections(varname)` | 읽기 | 2 | `pde_graph`의 연결에서 거름 | `pd_read_canvas`에서 직접 |
| 28 | `recreate_with_args(varname, new_args)` | (허락 안 함) | **5(+)** | Pd 엔진 안에는 상자 글을 바꾸면 연결을 지키며 다시 만드는 경로(`text_setto`, `g_canvas.h`에 EXTERN — 편집기가 쓰는 것)가 있다 → libpd 층에서 `text_setto`를 부르는 메시지 하나 추가하면 **다른 물체 상태를 건드리지 않고** 정확히 됨. 공개 Pd MCP는 전부 전체 재구축 | 없음 |
| 29 | `move_object(varname, x, y)` | (허락 안 함) | 5 | 엔진 `gobj_displace`(또는 `text_xpix` 바꿈) — 소리 영향 없음. 화면 없는 앱 안 Pd에선 저장 글·구조 화면 좌표만 바뀌어도 됨 | 없음(재구축) |
| 30 | `autofit_existing(varname)` | (허락 안 함) | 6/불필요 | Pd 상자는 글 길이로 자동 폭(또는 `, f N` 폭 고정) — 해당 없음 | — |
| 31 | `check_signal_safety()` | 읽기(따로 허락) | **3(+)** | Max판은 상자 이름 끝 `~`로 추측·큰 `*~` 인자·`dac~` 앞 리미터 없음을 **글로 짐작**. 그리고 이름 없는 물체에 varname을 **붙여 패치를 바꿈**(읽기 도구인데 씀 — 주의). Pd판: 엔진이 DSP 그래프를 정렬할 때 실제 고리를 "DSP loop"로 알려 줌(짐작 아님) + C의 실제 신호 측정(피크·DC·NaN)으로 확인 — Max보다 정확 | 없음 |
| 32 | `encapsulate(varnames, name, sub_varname)` | (허락 안 함) | 3+5 | Pd vanilla 엔진·Tcl에는 encapsulate가 없음(`pure-data` 5182c4f에서 grep 0건 — `triggerize`만 있음). 공통 계층에서: 선택 물체의 글과 내부 연결을 `pd 이름` 안으로 다시 만들고 경계 연결은 `inlet`/`outlet`(x순)으로 — 트랜잭션 하나로(미리보기 → 적용 → 되돌리기). 상태 있는 물체는 옮기면 상태가 리셋됨을 경고 | 없음 |

### 1.1 MCP 도구 밖의 Max 쪽 기능(앱이 가진 것) 대응
| Max 쪽 기능(자리) | 분류 | Pd 대응 | 지금 |
|---|---|---|---|
| 다리 스냅숏(물체·연결·UI 값 1초/10Hz, `cw_max_patch.js`) | 2(+) | `pde_graph` + 값은 엔진에서 직접(`libpd_float` 후킹·배열 읽기) — 저장 파일 읽기 같은 우회 불필요 | 구조는 있음 |
| `set`만·기대값(`expect`) 검사 쓰기 | 1 | 같은 규칙을 공통 계층에 | 없음 |
| MCP 켜고 끄기(앱이 켤 때만) | 1 | 앱 안 Pd는 이미 "부름 동안만 FUDI 다리 엶" | 있음 |
| 허브 거래(PK-18: unknown·지운 수·opId 멱등) | 1 | 그대로 재사용. Pd는 **엔진 안**이므로 "어디까지 됐는지 모름"이 거의 없어짐(동기 호출) — 롤백을 확정적으로 | Pd는 허브 거치는 길만 |
| 앱 정책(AI 것만 고침·되돌리기) | 1+3 | Max는 이름(`cwai_`)으로 AI 것 구분. Pd는 이름이 없으니 **트랜잭션이 만든 안정 id 목록**으로 구분 | 지금은 트랙 패치 전체 되돌리기 |
| `maxBuildPlan`(선언형 → 단계) · `maxArgs`(정수/실수) | 3 | 선언형 짓기 → **FUDI 한 덩어리**(일괄, 가이드 7절 — 100개 물체 = 1회 호출). Pd엔 정수/실수 구분 없음 | 없음 |
| `.maxpat` 분석(PK-15 `maxpat-analyze.ts`) | 1 | `.pd` 분석기로 같은 꼴(의존: abstraction·`[declare]`·배열·`[s]/[r]`·`[throw~]/[catch~]`·`[value]`) — 근거 등급 그대로 | 없음 |
| 앱 시간 OSC(UDP 7405 → `[udpreceive]`) | 2 | 앱 안 Pd는 소켓 없음(ASSUMPTION PD-LITE-NET) → `[r cw_world_beat]` 등으로 앱이 직접 넣음(이미 `cw_pitch` 방식) | 일부 |

---

## 2. 가이드 3절 필수 검토 목록 → 위 표와 Pd 쪽 길

| 가이드 항목 | 분류 | Pd 쪽 길(누가) |
|---|---|---|
| 패치 생성·열기·저장·관리 | 2 | 새 캔버스 `pd menunew 이름 폴더`·열기 `pd open 파일 폴더`(`glob_pdobject` 메서드 확인: `menunew`·`open`)·저장 `pd-이름 menusave`/`savetofile`. 앱 안 Pd는 작품 문서가 정본(FUDI) — 파일 저장은 내보내기(B) |
| 객체 생성·삭제·복제·이동·수정 | 2/5 | 생성 FUDI·삭제/수정/이동은 엔진 호출 추가 권장(#2·#28·#29)·복제 `duplicate`(캔버스 메서드 있음, 선택 필요) 또는 글 복사(B) |
| Inlet/Outlet 연결·해제 | 2 | `connect`/`disconnect` + 엔진 재확인(B) |
| 메시지 전송·수신 | 2/3 | `;이름 …`(`[r]`), 수신은 libpd `libpd_bind`+후킹(B·C) |
| 인자·파라미터 조회·수정 | 3/5 | #5·#14·#28 |
| 서브패치·Abstraction | 2 | `pd 이름`·abstraction은 `.pd` 파일 + 검색 경로(`[declare -path]`). 앱 안 Pd(wasm)에 파일 체계가 있는지는 B 확인 필요 |
| DSP 그래프 생성·수정 | 2 | 같은 FUDI. **고칠 때마다 Pd는 DSP 체인을 다시 정렬**(물체 추가/삭제 시 `canvas_update_dsp`) — 순간 끊김 가능, C가 측정 |
| DSP 켜기·끄기 | 2 | `;pd dsp 1/0`. 앱 안 Pd는 늘 켜짐(트랙 음소거로) |
| 패치 전체 구조 조회 | 2(+) | `pde_graph`(있음) — 하위 캔버스로 넓혀야 함(B) |
| 선택된 객체·연결 | 3 | 앱 구조 화면 선택 = 공통 선택(#13) |
| 배열·테이블·버퍼 | 2(+) | `[array define]`/`[table]` + `libpd_read_array`/`libpd_write_array`(엔진 직접 — Max `buffer~`보다 바로 읽힘)·`soundfiler` |
| MIDI·OSC | 2/3 | libpd MIDI 후킹(`s_libpdmidi.c`)·`[oscformat]`/`[oscparse]`(vanilla). 앱 안 Pd는 소켓 없음 → 앱이 대신 |
| 콘솔 로그·오류 | 2 | #22 |
| 문서·도움말 검색 | 4 | #10·#11 + 우리 DB |
| 레이아웃 자동 정리 | 1/2 | 공통 계층 배치 계산 + Pd `tidy`(캔버스 메서드 있음 — 선택 정렬만) |
| 외부 라이브러리·External 관리 | 4/5 | `[declare -lib else]`·`-path`. **앱 안 Pd(wasm)는 동적 로딩이 없어 cyclone/ELSE를 쓰려면 함께 빌드해야 함**(B·사용자 승인 — 가이드 6-E와 함께). 바깥 Pd는 deken — PC 설치는 사용자 승인 |
| Undo/Redo·변경 이력 | 1+2 | 앱 작품 명령(실행 취소 한 칸)이 정본. Pd 자체 `undo`/`redo` 캔버스 메서드도 있음(`g_editor.c canvas_undo_redo`) 하지만 앱 이력과 두 개가 되면 안 됨 → **앱 이력이 정본, Pd undo는 쓰지 않음** 권장 |
| 실시간 패치 수정 | 3/5 | 전체 재구축 금지(공개 MCP의 약점) — 부분 수정 엔진 호출(#2·#28) |
| 대규모 일괄 생성·수정 | 3(+) | FUDI 덩어리 하나 = 한 번 호출. 트랜잭션: 미리보기(엔진 사본 인스턴스에 먼저 돌려 `ok:0` 상자·연결 실패 확인) → 적용(B) |

## 3. Pd에서 Max보다 더 할 수 있는 것(가이드 6절 연결 — 구현은 B·C)
- **엔진을 다시 읽음**: 보낸 글이 아니라 Pd가 정말 가진 그래프(이미 `pde_graph`). 공개 Pd MCP 넷 다 못 함.
- **부분 수정**: `glist_delete`·`text_setto`를 libpd 층에서 불러 상태를 지키는 지우기·인자 바꾸기(분류 5지만 우리 엔진이라 작은 C 몇 줄).
- **미리보기 인스턴스**: libpd 다중 인스턴스(`libpd_new_instance` — 단 `PDINSTANCE`로 빌드해야 함. **지금 `engine/puredata-lite/build.sh`에는 `-DPDINSTANCE`가 없음** → 다시 빌드하거나 사본은 둘째 엔진(별도 native 프로세스/worklet)으로)로 사본 캔버스에 먼저 지어 보고 적용 — 트랜잭션 사전 검사.
- **DSP 순서·고리**: 엔진의 `ugen` 정렬 결과를 직접(짐작 아님).
- **가상 프로브**: 그래프 아무 출구에 `[snapshot~]`/`[env~]`/`[tabwrite~]`를 트랜잭션으로 붙였다 떼기 — 또는 C에서 신호 버퍼를 직접 복사(C 몫).

## 4. 하지 않는 것·한계(지금)
- 앱 엔진은 32비트 float(`PD_FLOATSIZE` 지정 없음) — 정수는 2^24까지만 정확(Max 64비트 수와 다름, 긴 카운터 이식 시 주의).
- 이 문서의 대응 방법은 **진짜 Pd 엔진에서 아직 하나도 시험하지 않음**(작업자 A 범위 밖 — B·C가 확인하면 "지금 Pd 쪽" 칸을 고친다).
- PC 설치 Max MCP 정확한 커밋 미확인(위 0절).
- chrisdonahue/pure-data-mcp는 라이선스가 없어 코드 재사용 안 함.
- ELSE는 물체마다 라이선스가 달라 묶어 배포하려면 물체별 확인 필요.

읽은 원문: 가이드 전문 · 상태표 · PROJECT_VISION · AGENTS/CLAUDE · 위 저장소들의 server.py/tools.ts/livePatch.ts/LICENSE · `pure-data/src/g_editor.c` 메서드 목록 · 저장소 Max/Pd 연동 파일 전부(0.1절).
