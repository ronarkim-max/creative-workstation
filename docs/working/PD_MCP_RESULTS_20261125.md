# PD-MCP-PORT-01 결과물 8·9·11·12 — 진짜 엔진 실행·성능 결과 / 비교표 / 미구현·한계 / 후속 계획

정본 가이드: [PD_MCP_PORT_GUIDE_20261125.md](PD_MCP_PORT_GUIDE_20261125.md) 9·11절(사용자 원문). 상태표: [PD_MCP_PORT_STATUS_20261125.md](PD_MCP_PORT_STATUS_20261125.md). 설치·사용(결과물 10): [PD_MCP_GUIDE_INSTALL_20261125.md](PD_MCP_GUIDE_INSTALL_20261125.md).
브랜치 `claude/pd-verify`(11-25, `claude/ui-r5`의 pd-integ까지 합친 뒤 다시 돌림). 모든 수치는 **VM Linux에서 진짜 Pd 0.56.5 엔진**(pd-serve = 앱과 같은 C, 신호 판정은 dsptest wasm = 앱이 쓰는 `pd-lite.wasm`)으로 잰 값이다. Mock 없음. 다시 재기:
```
cd app
node tools/pd-dsptest/verify-db.ts --write      # 객체 DB 엔진 확인   → integrations/pd-port/engine-check/db-engine-check.json
node tools/pd-dsptest/convert-check.ts --write  # 변환기 엔진 확인    → …/convert-check.json
node tools/pd-dsptest/bench.ts --write          # 9절 과제 실측       → …/bench.json
node tools/pd-dsptest/wintest-analyze.ts --vm   # Windows 시험 패치의 VM 기대값(PC wav는 폴더 경로를 줌)
```

## 8-A. 객체 호환 DB(결과물 3)를 엔진에 대 봄 — `verify-db.ts`
- **입출구**: Pd vanilla 상자 글 틀이 하나짜리인 104개를 pd-serve `PROBE`(진짜로 만들어 보고 지움)·`CANON`(msg·floatatom 꼴)으로 만듦 → **102개 만들어짐**, 그중 38개는 DB의 Pd 입출구 수와 같음, 63개는 DB가 비어 있어(`pd.inlets/outlets = null`) **엔진이 잰 수·신호 여부로 채움**(역할 글은 "미기입"으로 표시), 1개(`in~`→`inlet~`: 엔진 1입구/2출구, DB 0/1)는 손으로 고침 → **`io_basis: "engine"` 102개**(나머지 66개 `belief`: cyclone/ELSE만·`none`·여러 상자 틀).
  - 못 만든 2개: `poly~`의 틀 `clone 1`(abstraction 파일 필요) · `iter`의 틀 `[list split 1] loop`(상자 하나가 아니라 설명 글).
  - 신호 여부 차이 4개(`*~ +~ -~ /~`): DB는 오른쪽 입구 `signal/float`, 엔진은 **인자를 주고 만들면 제어만** — Skill 4절의 규칙이 엔진으로 확인됨(DB 수는 같아 engine 유지).
- **예제 152개**(`examples[].verified` + `verified_level` + `verified_by`):

| 결과 | 수 | 뜻 |
|---|---|---|
| intent(의도 측정 통과) | **44** | 신호 22(예: `cycle~` 440Hz 사인 배음 −145dB·rms 0.0707 · `noise~` rms 0.577 · `mtof~` sig 69 → 440 · `onepole~`(lop~ 500) 5kHz 감쇠 · `gen~`(fexpr~ 한 극) 정상 상태 1 · `delta~`(rzero~ 1) 피크 = 2·sin(π·220/48000)) + 제어 22(`[r cw_in]→상자→[s cw_out_o]`, 예: `mtof` 69→440, `int` 5.7→5, `%` 5→0) |
| signal-finite | 12 | 만들어짐·연결·로그 정상 + 끝 신호 출구 값이 유한(의도 표 없음 — 예 `vline~` 메시지 클릭 필요, `adc~` 입력은 오프라인 0) |
| structure | 41 | 제어 상자: 만들어짐·연결 수·로그 오류 없음(의도 측정 표 없음) |
| 엔진 없음 | **54** | cyclone/ELSE 상자 — 앱 wasm·VM pd-serve에 그 라이브러리를 함께 빌드하지 않았고 PC 설치는 승인 대상 → `verified=false` + `engine_note` |
| 파일 필요 | 1 | `poly~` 예제 `clone voice 8` — `voice.pd`가 예제에 없음(폴리포닉은 아래 8-C에서 하위 패치로 따로 확인) |
| 실패 | 0 | (첫 돌림에서 `phasor~` 1Hz를 1초로 재 DC 0.525 → 4초로 늘림: 검사 설계 문제였음) |

- `verified_by` 예: `pd-serve(Pd 0.56.5 f009fd8, 앱과 같은 C)+dsptest wasm · 저장소 <커밋> · 의도 측정 통과 · 증거 …db-engine-check.json#cycle~`. 스키마에 `verified_level`·`engine_note`·`engine_check` 칸을 더함(시험 `test_pd_port_objects.py` 5 통과).

## 8-B. 변환기(maxpat2pd.py)를 엔진에 대 봄 — `convert-check.ts`
저장소의 `.maxpat` 18개(`git ls-files`) → `maxpat2pd.py` → pd-serve `LOAD`(하위 패치까지 다시 읽음) → dsptest wasm 2초(loadbang 보냄).

| 파일 | 변환/못 옮김/버린 선 | 엔진 상자 | 못 만든 상자(자리 max/… + 그 밖) | 연결 엔진/파일 | Pd 로그 오류(자리 제외) | 소리(out0) | 점검(lint) | 의도 검사 |
|---|---|---|---|---|---|---|---|---|
| e2e ref/a (cycle~ 220 × cycle~ 2) | 4/0/0 | 4 | 0+0 | 4/4 | 없음 | rms 0.5 | — | **통과** — 엔벨로프 초당 4.5번(링, 기대 4)·rms 0.5 |
| e2e ref/b (cycle~ 3 ×100 +440 → cycle~) | 5/0/0 | 5 | 0+0 | 5/5 | 없음 | rms 0.7071 | — | **통과** — 330–550Hz 띠 몫 0.997·rms 0.7071 |
| fixtures A-irregular | 37/13/1 | 50 | 13+0 | 37/37 | 없음 | ~~무음~~ → **rms 0.27**(11-25 결함 4 고친 뒤 — 변환기가 단 주석의 `—`가 wasm 길 전체를 무음으로 만들고 있었음) | 지연 없는 고리 1(재구성 휴리스틱 — 확인 필요) | — |
| fixtures C-saved-before-edit | 3/0/0 | 3 | 0+0 | 2/2 | 없음 | 무음 | dac~ 없음 | — |
| fixtures broken | ~~변환기가 죽음(traceback)~~ → **고침**: 종료 코드 2 + 보고 JSON `{ok:false, error:{code:'bad-json', message:'… line 4 column 76 …'}}`, .pd 안 씀 | | | | | | | |
| fixtures voice | 5/1/0 | 6 | 1+~~2~~ **0**(고침: `in 1`→`inlet`·`out~ 1`→`outlet~`, 번호는 x 순서로) | 4/4 | ~~bad arguments~~ 없음 | 무음(입력 없는 목소리 — 정상) | — | — |
| PHYS2MAX 7개(coupled·driven·fall·leaky·pendulum·routed·spring) | 각 4/1/0 | 각 5 | 각 1(`gen~`)+0 | 각 4/4 | 없음 | 무음(gen~가 핵심) | dac~ 없음 | — |
| sound_test | 25/6/0 | 31 | 6+0 | 32/32 | 없음 | 무음(UDP 7405 입력이 있어야 소리) | — | 불가(입력 필요) |
| tidewell_fdn | 206/23/30 | 229 | 23+0(line~ 18·gate 2·tanh~ 2·udpreceive 1) | 269/269 | 없음 | 무음(line~ 18개가 자리) | — | 불가 |
| creative_workstation 3개 | 6/1 · 9/6 · 6/5 | 7·15·11 | 1·6·5 + 0 | 7/7·16/16·13/13 | 없음 | 무음(다리 패치 — 소리 없음이 정상) | — | — |

요약(11-25 결함 고친 뒤 다시 잼 — `convert-check.json`): 18개 중 **17개 열림**(broken은 정직한 오류 보고), 상자 396개 중 변환기 자리(`max/…`) 62개 말고 못 만든 상자 **0개**(전: voice의 `inlet 1`·`outlet~ 1` 2개), Pd 로그 오류 0, **연결은 17개 모두 파일과 엔진이 같음**(자리 상자도 선을 받음 — Pd 규칙 확인), 의도 검사 가능한 2개 **2/2 통과**, 소리 나는 것 2 → **3**(A-irregular). 찾은 결함(아래 11절): ~~① `in N`/`out~ N` 인자~~ ~~② 깨진 `.maxpat`에서 죽음~~(둘 다 고침) ③ `tanh~`는 DB에서 exact(`expr~ tanh($v1)`)인데 변환기가 틀을 못 써 못 옮김 ④ `line~` 18개가 못 옮김 — 소리 나는 큰 작품(tidewell) 변환이 막히는 주원인.

## 8-C. 가이드 9절 과제 실측 — `bench.ts`
방법: `createServer()`(= `desktop/pd-mcp-server.cjs`의 stdio 서버가 부르는 **같은 도구 처리기**)로 과제를 도구 부름으로 수행 → **실행 중인 그 엔진에서** RENDER → dsptest 검사기(`checks.ts judge`, 이번에 더함)로 판정. "검증 부름" = MCP에 아직 그리기·판정 도구가 없어 AI가 dsptest CLI/변환 CLI를 따로 부르는 횟수. CPU: pd-serve `/proc` utime+stime(해상도 10ms — 대부분 0으로 나옴, 그래서 **그리기 ms/오디오 1초**를 따로 적음). 토큰: AI를 이 안에서 부르지 않아 못 잼 → 도구 답 바이트로 대신.
stdio 왕복(진짜 서버 프로세스, `pd_get_state` 50번): p50 **0.14ms** · p95 0.79ms · 최대 1.28ms · FM `pd_run_code` 37ms(격리 프로세스 띄우기 포함) · 도구 34개(11-25 `pd_render_check` 더해 35개 — 다시 잰 값 p50 0.16ms, FFT 줄만 이 표에서 새 값).

| 과제(가이드 9절) | 성공 | MCP 부름 + 검증 부름 | 전체 ms | 부름 지연 평균/최대 ms | 답 바이트 | 그리기 ms/오디오 1s | pd-serve RSS kB | 오류/복구 | 실제 DSP 측정(판정) |
|---|---|---|---|---|---|---|---|---|---|
| 기본 FM(fc 1000·fm 200·β 1) | O | 1 + 1 | 90 | 44/44 | 251 | 5.2 | 4152 | 0/0 | fm: fc±k·fm(k≤2) 측대역 모두 −40dB 위·사이 비어 있음 · healthy |
| 폴리포닉(poly 4 + 목소리 하위 패치 4, 연산 98) | O | 5 + 2 | 69 | 10/48 | 1333 | 3.8 | 4048 | 0/0 | 60·64·67 → 262·330·392Hz 모두(0.3/0.5/0.3dB) · 64 끔 → 330Hz −87dB, 나머지 유지(목소리 할당·해제 실제) |
| 그래뉼러(낟알 20/s, 낟알마다 samphold~ 음높이) | O | 1 + 1 | 66 | 37/37 | 299 | 3.8 | 4564 | 0/0 | 초당 20낟알 · 주 성분 822Hz(600–1000 안) · healthy |
| 피드백(100ms 고리·이득 0.5) | O | 2 + 1 | 66 | 22/43 | 481 | 4.7 | 5076 | 0/0 | T60 0.997s(기대 ≈1s) · healthy |
| FFT 스펙트럼(rfft~ 마스크, block~ 1024) | **O(우회 없음)** | 2 + 1 | 699 | 304/512 | 853 | 9.1 | 5024 | 0/0 | −3dB **1987Hz**(마스크 43칸 × 46.9Hz = 2015) · 16kHz −67dB. 11-25 결함 1 고친 뒤 **첫 `pd_run_code`가 그대로 받아들여짐**(전: 사전 거절 → `.pd` 글로 우회). 부름 2번째 = `pd_render_check`(지금 캔버스 사본 + mask 배열 값, 새 pd-serve 프로세스) 509ms — 같은 판정 −3dB 1986.8Hz·8배 −72dB(실행 중 엔진 판정과 일치) |
| 대규모 1000상자·1000연결(신호 사슬) | O | 2 + 1 | 168 | 71/138 | 2271 | 9.7(실시간 100배 빠름) | 5192 | 0/0 | 엔진 다시 읽기 1000/1000 · 440Hz 사인 배음 −145dB · 거래 68ms |
| 같은 짓기를 낱개 도구로(200상자·199연결) | O | **401** + 0 | **699** | 1.7/6.6 | **80275** | — | 4020 | 0/0 | (구조만) — 1000상자 한 번 부름보다 상자 5분의 1인데 시간 4배·답 35배 |
| 실시간 파라미터 수정 | O | 4 + 3 | 55 | 10/36 | 1028 | 2.3 | 3840 | 0/0 | 440 → `pd_set_value` **1.6ms** → 880Hz · `pd_edit_object`(*~ 0.25→0.1) 제자리 → 피크 0.100, osc~ 그대로 |
| 오류 삽입 → 진단 → 복구 | O | 11 + 2 | 21 | 0.4/2.4 | 2439 | 3.0 | 4156 | **5/5** | 진단: 못 만든 상자 `oscc~`(엔진 ok:0)·지연 없는 고리·dac~ 안 이어짐·엔진 로그 → 복구 거래 1번 → 440·220Hz 둘 다·점검 0건. 사전 검사가 신호→제어·없는 이름 거절 → 패치 바이트 그대로 |
| Max 패치 변환(ref/b → `--ops` → `pd_apply`) | O | 3 + 2 | 151 | 5/12 | 1916 | 3.7 | 4524 | 0/0 | 330–550Hz 띠 0.997 · 주 성분 348Hz. 큰 것(tidewell): 사전 검사가 `max/…` 자리 30개를 **거래째 거절**(엔진 안 바뀜 — 안전하지만 부분 적용 길 없음) |
| Renat Table ↔ 외부 엔진 상호작용 | 이 몫에서 안 함 | | | | | | | | 앱 연결은 `claude/pd-integ`(상태표 6행): Blender/TD → Pd는 있음, Pd → TD/Blender 없음 |

실시간 DSP 안정성: 모든 과제에서 NaN·Inf 0, 클리핑 0(원본이 풀 스케일인 Max 패치 변환 1샘플 제외), 실행 중 값 바꾸기·제자리 고치기 뒤에도 연결·다른 상자 유지. **오프라인 그리기**라 오디오 장치의 끊김(xrun)은 재지 않았다(한계).
사용자 의도 충족: 과제마다 위 "실제 DSP 측정" 칸이 의도(주파수·측대역·화음·밀도·T60·차단 주파수·지연) 그대로를 재어 판정 — 상자가 생겼다는 사실로 판정한 것은 없음.

## 8-D. Windows 실기기
- 이미 확인(상태표): PC Pd 0.57-0 `pd.com -nogui -batch`로 `sine440.pd` → wav → 440.04Hz·rms 0.35355.
- 이번에 준비(부모가 PC에서 돌림): `integrations/pd-port/wintest/` — `sine440.pd`·`fm.pd`·`lowpass.pd`(L=lop~ 1000, R=입력 잡음)·`delay.pd`(L=250ms 지연, R=원음) + `run-wintest.ps1`(Documents\Creative-Workstation\pd-wintest 기준, pd.com 찾기, 패치마다 30초 제한, wav·stderr·로그) + 분석 `app/tools/pd-dsptest/wintest-analyze.ts <wav 폴더>`(float32/PCM wav 읽기 → sine·fm·filter·delay·healthy).
- VM 기대값(`--vm`, 같은 .pd에서 writesf~만 dac~로): **4/4 통과** — 440.04Hz · FM 측대역 · lop~ −3dB 1074Hz · 지연 250ms. **PC 결과: 아직 없음(돌리면 여기에 적음).**

## 9. 비교표 — 우리 Pd MCP · 공개 Pd MCP · 기존 Max MCP
**"같은 AI 모델·같은 프롬프트로 조작 환경만 바꿔 비교"는 하지 못했다**: 이 VM에는 다른 MCP를 붙일 진짜 Pd(GUI·`[netreceive]` 있는 Pd 프로세스)와 Max가 없고, AI를 시험 안에서 부르는 길(종량제 API)은 금지다. 그래서 우리 것은 **실측**, 나머지는 **소스 코드를 읽어 같은 과제에 드는 부름 수·되읽기·측정 가능 여부를 추정**(표의 ‘추정’)했다. Max MCP는 PC 실측도 안 함.

| 과제·능력 | 우리 Pd MCP(실측) | jfboisvenue/pd-mcp-server `a4e9143` (추정·소스) | damagethundercat/PureData-MCP `5427305` (추정·소스) | ersatzben/maxmsp-mcp `ff70f6ab` (추정·소스, PC 실측 안 함) |
|---|---|---|---|---|
| FM 6상자·6선 | 1(+판정 1) · 측대역 실측 | ≈13(상자 6·선 6·dsp 1) · 소리 측정 없음 | 1(`pd_live_replace_graph`) · 측정 없음 | ≈12(`add_max_object` 6·`connect_max_objects` 6) · 측정 없음 |
| 폴리포닉(하위 패치 4) | 1 + 음 3 · 화음·음 끄기 실측 | 하위 패치 도구 없음(소스에 subpatch 없음) → 불가/틀(template) 의존 | 그래프에 하위 패치 꼴 있는지 소스로 확인 못 함(?) | `create_subpatcher`·`enter/exit`·상자마다 → 100+ |
| 1000상자·1000선 | 1(68ms 거래) · 엔진이 1000/1000 확인 | ≈2000 · 되읽기 없음(서버 기억) | 1 · 캔버스 비우고 다시 지음 | ≈2000 |
| 같은 서버 낱개 200+199 | 401부름·699ms(1번 부름의 4배 시간·35배 답) | (이 방식이 기본) | — | (이 방식이 기본) |
| 실시간 값 바꾸기 | `pd_set_value` 1.6ms · 소리로 확인 | `pd_send_message` 1 · 확인 없음 | `pd_send_control` 1 · 확인 없음 | `send_messages_to_object`·`set_number` 1 · 확인 없음 |
| 상자 글 고치기(소리 나는 중) | 제자리 1(다른 상자 상태 유지, 실측) | 고치기 도구 없음 → clear 후 다시 | `pd_live_update_object` = 캔버스 다시 지음(위상·지연 버퍼 리셋) | `recreate_with_args` 1(Max 안 제자리) |
| 지우기 | 제자리(`DEL`) | 없음(clear만) | 다시 지음 | `remove_max_object` 1 |
| 엔진 되읽기(못 만든 상자·연결) | O(GRAPH, `ok:0`) | X(`pd_resync_index`는 수만) | X(서버 기억) | O(`get_objects_in_patch`, 상자 글은 못 읽음 — MAX-FLOAT-TEXT) |
| 오류 진단 | 엔진 ok·로그·DSP 고리·끊긴 입구(실측 5/5 복구) | 로그 없음 | 프로세스 stdout 로그 | `get_max_console`·`check_signal_safety`(이름 짐작, 패치에 varname을 씀) |
| 사전 검사·실패 되돌림 | O(CANON·신호→제어·바이트 같은 되돌림) | X | X | X(앱 허브 PK-18이 보상만) |
| 실제 소리 측정·의도 판정 | O(MCP `pd_render_check` 1부름 — 11-25 더함 · 판정·측정값·이유만) | X | X | X |
| Code Mode(스크립트 → 거래 하나) | O(격리 프로세스) | X | 그래프 JSON 1번(코드 아님) | X |
| 파일 쓰기 | 없음(앱 정책) | `.pd` 내보내기·git 체크포인트 | `.pd` 저장 | Max 저장 |
토큰 대리값(답 바이트): FM 251B·1000상자 2.3KB(우리) vs 같은 서버 낱개 200상자 80KB — 공개 MCP의 낱개 방식은 이 낱개 열과 같은 꼴이라 상자 수에 비례해 늘어난다(추정).

## 11. 미구현 기능과 기술적 한계 (이 몫에서 찾은 것 포함)
**이번에 진짜 엔진으로 찾은 결함 1–4 — 사용자 결정(11-25 15:13) "코드로 해결" → 고침(브랜치 `claude/pd-fix`, 회귀 시험은 진짜 엔진)**
1. ~~공통 계층 사전 검사가 `[pd 이름]`의 신호 입출구를 제어로 셈~~ → **고침**: `desktop/patch-control.cjs syncParent`가 이름 끝 `~` 대신 엔진 GRAPH/CANON의 class 정보로 판정(`[inlet~]` = 자기 sigout[0], `[outlet~]` = 자기 sigin[0], 엔진 정보 없는 어댑터만 글 첫 낱말로 물러남). 시험 `PD-FIX-01`(진짜 Pd: noise~ → [pd spec] → dac~ 한 거래 통과·소리 rms, 엔진 sigin [1,0] 일치, 제어 입구에 신호는 여전히 거절 — 옛 코드로 돌리면 실패 확인). bench FFT 과제가 **우회 없이 첫 시도 성공**.
2. ~~변환기 `in N`/`out~ N` 인자 → bad arguments~~ → **고침**: `maxpat2pd.py`가 `in/in~/out/out~`의 번호 인자를 버리고, 번호 순서 = Pd x 순서가 되게 x를 정함(원래 x 값들을 번호 순서로 다시 나눔 — 자리 모음은 그대로, 같은 x는 1 띄움). **원래 x가 번호 순서와 어긋나면 x를 옮기고 보고 `port_moves`(x_from→x_to)와 경고에 적음**(원래 x 보존 못 함 — Pd 규칙상 불가피). 번호 빠짐(in 1·in 3)·겹침(in 1 + in~ 1 — Max는 바깥 입구 하나, Pd는 둘)은 경고. 시험 `test_poly_ports_drop_number_and_order_x_by_number` + `PD-FIX-02`(진짜 Pd: voice.maxpat 자리 말고 다 만들어짐·로그 bad arguments 없음, `[p v]` 안 in~ 1(x 200)·in 2(x 10) → Pd `[pd v]` sigin [1,0]).
3. ~~깨진 `.maxpat`에서 traceback~~ → **고침**: 종료 코드 2 + 보고 JSON `{ok:false, error:{code, message, file}}`(stdout, `--report`면 그 파일에도), .pd는 안 씀. 코드: `bad-json`(줄·칸) · `no-patcher` · `bad-structure`(모양이 다른 상자·선) · `read-failed` · `not-utf8`. 성공 보고에도 `ok:true`. 시험 `test_broken_maxpat_reports_json_error_not_traceback`.
4. ~~dsptest wasm 길이 ASCII 밖 글이 든 패치를 조용히 무음으로~~ → **고침**: `patch.ts asciiPrep`가 엔진 전에 주석의 ASCII 밖 글자를 `U+00B7` 꼴로 바꾼 **사본**을 만들고(두 엔진 같은 사본 → 비트 같음, 바꾼 것은 `commentsEscaped`), 상자·메시지 글에 있으면 바꾸지 않고 경로·글을 말하는 오류(wasm 길 — pd-serve 길은 UTF-8을 받음). `engine.ts drawWasm`은 `fudi()`가 −1이면(ASCII 밖·너무 긴 글) 오류를 던짐. 시험 `PD-FIX-04` 2개. **덤으로 드러난 것**: 변환기가 다는 주석(`max2pd: not converted — see report`)의 `—` 때문에 A-irregular 변환 결과가 그동안 dsptest에서 무음으로 나왔음 → 지금 rms 0.27(8-B 표).
5. 변환기: `tanh~`(DB exact)·`line~`(partial) 틀을 못 써서 tidewell 같은 큰 작품 변환이 소리까지 못 감. 사전 검사는 `max/…` 자리가 든 거래를 통째로 거절(안전) — "옮길 수 있는 것만 적용"은 없음(새 기능 여부는 사용자 결정).

**구조·환경 한계**
- cyclone·ELSE: 엔진에 없음 → DB 예제 54개·변환 자리 상당수가 미확인. 함께 빌드하거나 PC 설치는 승인 대상.
- 비교는 우리 것만 실측, 다른 MCP는 소스 추정. 같은 AI 모델·프롬프트 비교와 토큰 실측은 못 함(AI를 시험 안에서 부르는 길 없음 — 종량제 금지).
- 오프라인 그리기만 — 오디오 장치 실시간 끊김·지연(라운드트립)은 안 잼. CPU는 /proc 10ms 해상도라 짧은 과제는 0으로 나옴(그리기 ms로 대신).
- ~~MCP 도구 목록에 그리기·판정 도구가 없음~~ → `pd_render_check` 더함(11-25, 사용자 결정): 패치 또는 지금 캔버스 사본(SAVE 글 + 배열 값)을 새 pd-serve 프로세스(없으면 wasm)에서 그려 판정만. 한계: 사본에는 위상·`[f]` 안 값·이미 보낸 메시지 같은 실행 상태가 없음(답 `basis`에 적음, 필요하면 `spec.before`) · 부름 하나에 node 시작 포함 약 0.3–0.5초 · 시간 상한 기본 30초(최대 120초)·오디오 30초까지 · 재블록 하위 패치 안 프로브는 dsptest 한계 그대로 · bench의 다른 과제는 아직 실행 중 엔진 RENDER + 판정(검증 부름 칸)으로 잼.
- Windows: pd-serve(MCP 엔진)는 Linux에서만 지음. PC에서는 `pd.com -batch` 시험(결과 대기)과 앱 wasm 길뿐.
- Max MCP: PC 실측 안 함. Max 어댑터는 가짜 call 시험만.
- DB 입출구 63개의 역할 글은 "미기입"(수·신호 여부만 엔진 값).
- 객체 내부 상태·메시지 경로 추적·External 생성(가이드 6A 나머지·6E)은 이 몫 밖.

## 12. 후속 개선 계획(권장 순서 — 사용자 결정 필요한 것 표시)
1. ~~위 결함 1–4 고치기~~ — **완료**(11-25, 사용자 "코드로 해결", `claude/pd-fix`).
2. PC에서 `run-wintest.ps1` 돌려 4개 wav 분석 → 이 문서 8-D와 상태표에 적기(부모/사용자 PC).
3. ~~MCP에 `pd_render_check`~~ — **더함**(11-25 사용자 결정). 남은 것: bench 나머지 과제를 이 도구로 옮겨 검증 부름 칸을 0으로(지금은 FFT만 둘 다 잼).
4. 변환기 `line~`·`tanh~`·`gate` 기계 틀 + "옮길 수 있는 것만 적용" 선택(후자는 **새 기능 결정**).
5. cyclone/ELSE를 엔진에 함께 빌드(라이선스 물체별 확인) — **사용자 승인 대상**. 그 뒤 `verify-db.ts`가 54개를 그대로 다시 잰다.
6. 같은 모델 비교: 사용자 PC에서 Claude Code 구독으로 같은 프롬프트를 (a) 우리 MCP (b) jfboisvenue(설치된 판) (c) Max MCP에 주고 부름 수·시간·소리 판정을 `bench.ts` 판정기로 맞춤 — PC 시간·승인 필요.
7. 실시간 경로(앱 AudioWorklet)에서 값 바꾸기 지연·끊김 측정(e2e), DB 역할 글 63개 채우기.

## 읽은 원문(READ-STAGE-01)
AGENTS.md·CLAUDE.md · 가이드 전문(9·11절) · 상태표(Windows 절 포함) · PD_MCP_FEATURE_MAP · PD_ENGINE_RUN · PD_DSP_TEST 전문 · integrations/pd-port/README.md · skill/SKILL.md · PROJECT_VISION · OPEN_CREATIVE_SIMPLE_INTERACTION_PRINCIPLE(앞부분) · 공개 MCP 소스(jfboisvenue server.py·damagethundercat tools.ts/prompts.ts·ersatzben server.py 도구 목록).
결함 고침(11-25 `claude/pd-fix`): PD_MCP_RESULTS 전문(결함 서술·9절 FFT) · PD_ENGINE_RUN · PD_DSP_TEST 전문 · AGENTS.md·CLAUDE.md(FIX-OR-FEATURE-01·PHILOSOPHY-OPS-01).
